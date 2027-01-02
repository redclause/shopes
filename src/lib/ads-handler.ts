import { planRequest, report, demandRequest,historicalReport } from "./ads-planner.ts";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
function failure(status: number, message: string) {
  return Response.json({ message }, { status, headers });
}

export async function handlePlan(
  request: Request,
  enabled: boolean,
  authorized: () => Promise<boolean>,
  savedAccess?: () => Promise<string>,
) {
  if (!enabled) return failure(404, "Shopes Discover is unavailable.");
  if (
    request.headers.get("origin") !== new URL(request.url).origin ||
    request.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return failure(403, "Use the Shopes dashboard.");
  if (!(await authorized())) return failure(401, "Sign into Shopes again.");
  // Keep the original NextRequest stream. Workers need not clone or transfer it.
  const bearer = savedAccess
    ? "Bearer " + (await savedAccess())
    : (request.headers.get("authorization") ?? "");
  if (!/^Bearer [\w.~+/-]{1,4096}={0,2}$/.test(bearer))
    return failure(401, "Reconnect advertising.");
  let plan: ReturnType<typeof planRequest>|ReturnType<typeof demandRequest>;
  try {
    if (Number(request.headers.get("content-length")) > 16384)
      return failure(413, "Input too large.");
    const reader = request.body?.getReader();
    if (!reader) return failure(400, "Missing plan.");
    let size = 0,
      content = "";
    const decoder = new TextDecoder();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 16384) {
        await reader.cancel();
        return failure(413, "Input too large.");
      }
      content += decoder.decode(value, { stream: true });
    }
    const input = JSON.parse(content + decoder.decode());
    if (input?.action === "accounts") return accounts(bearer);
    plan = input?.action==="volume"?demandRequest(input):planRequest(input);
  } catch {
    return failure(400, "Check the account, seed and targeting fields.");
  }
  const { customer, manager, body } = plan;
  const endpoint = "https://googleads.googleapis.com/v26/customers/" + customer;
  const signal = AbortSignal.timeout(20000);
  async function query(operation: string, data: object) {
    const result = await fetch(endpoint + operation, {
      method: "POST",
      signal,
      // Older Workers reject redirect: "error" before sending the request.
      redirect: "manual",
      credentials: "omit",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Authorization: bearer,
        ...(manager ? { "login-customer-id": manager } : {}),
      },
      body: JSON.stringify(data),
    });
    if (result.status >= 300 && result.status < 400) {
      throw failure(502, "Provider redirect blocked.");
    }
    if (!result.ok) {
      const errors: Record<number, string> = {
        400: "The provider rejected the input. Check account IDs, phrases and targeting.",
        401: "advertising access expired. Reconnect.",
        403: "Check advertising account access and app permissions.",
        429: "Provider quota or request limit reached. Try later.",
      };
      throw failure(
        errors[result.status] ? result.status : 502,
        errors[result.status] || "advertising is unavailable.",
      );
    }
    return result.json();
  }
  try {
    const account = await query("/googleAds:search", {
      query:
        "SELECT customer.currency_code, customer.manager FROM customer LIMIT 1",
    });
    const customerData = account.results?.[0]?.customer;
    if (
      customerData?.manager ||
      !/^[A-Z]{3}$/.test(customerData?.currencyCode ?? "")
    )
      return failure(
        400,
        "Select an advertiser account with a billing currency.",
      );
    if("keywords" in body){
      const metrics=await query(":generateKeywordHistoricalMetrics",body)
      return Response.json(historicalReport(metrics.results??[],body.keywords,customerData.currencyCode),{headers})
    }
    const ideas = await query(":generateKeywordIdeas", body);
    return Response.json(
      report(ideas.results ?? [], customerData.currencyCode),
      { headers },
    );
  } catch (e) {
    return e instanceof Response
      ? e
      : failure(502, "Could not load advertising ideas. Try again.");
  }
}

// Discover only accounts granted to this session. Never persist the access token.
async function accounts(bearer: string) {
  const root = "https://googleads.googleapis.com/v26/customers";
  const signal = AbortSignal.timeout(20000);
  const items = new Map<
    string,
    { name: string; customer: string; manager: string }
  >();
  async function read(path: string, query?: string) {
    const res = await fetch(root + path, {
      method: query ? "POST" : "GET",
      headers: {
        Authorization: bearer,
        ...(query ? { "Content-Type": "application/json" } : {}),
      },
      body: query ? JSON.stringify({ query }) : undefined,
      redirect: "manual",
      credentials: "omit",
      cache: "no-store",
      signal,
    });
    if (!res.ok)
      throw failure(
        [401, 403, 429].includes(res.status) ? res.status : 502,
        res.status === 429
          ? "advertising quota reached. Try later."
          : res.status === 401
            ? "Advertiser access expired. Reconnect in Settings → Integrations."
            : res.status === 403
              ? "Advertiser access denied. Check account permissions."
              : "Unable to load advertisers. Please retry.",
      );
    return res.json();
  }
  try {
    const list = await read(":listAccessibleCustomers");
    const ids: string[] = (list.resourceNames || [])
      .map((v: string) => /^customers\/(\d{10})$/.exec(v)?.[1])
      .filter(Boolean);
    const roots = ids.slice(0, 15);
    let incomplete = ids.length > roots.length;
    const add = (customer: string, name: string, manager = "") => {
      if (/^\d{10}$/.test(customer) && (!manager || !items.has(customer)))
        items.set(customer, { customer, manager, name: name || "Advertiser" });
    };
    for (let i = 0; i < roots.length; i += 3)
      await Promise.all(
        roots.slice(i, i + 3).map(async (id) => {
          try {
            const path = "/" + id + "/googleAds:search";
            const data = await read(
              path,
              "SELECT customer.manager, customer.descriptive_name, customer.status, customer.test_account FROM customer LIMIT 1",
            );
            const account = data.results?.[0]?.customer;
            if (!account || account.status !== "ENABLED" || account.testAccount)
              return;
            if (!account.manager) {
              add(id, account.descriptiveName);
              return;
            }
            const clients = await read(
              path,
              "SELECT customer_client.id, customer_client.descriptive_name FROM customer_client WHERE customer_client.manager = FALSE AND customer_client.test_account = FALSE AND customer_client.status = 'ENABLED' LIMIT 501",
            );
            if (clients.results?.length > 500) incomplete = true;
            for (const row of (clients.results || []).slice(0, 500))
              add(
                String(row.customerClient.id),
                row.customerClient.descriptiveName,
                id,
              );
          } catch {
            incomplete = true;
          }
        }),
      );
    if (!items.size)
      return failure(
        400,
        incomplete
          ? "Could not read advertiser accounts. Check account permissions."
          : "No active advertiser account found. Connect a Google account with advertiser access.",
      );
    return Response.json(
      {
        accounts: [...items.values()].sort(
          (a, b) =>
            a.name.localeCompare(b.name) ||
            a.customer.localeCompare(b.customer),
        ),
        incomplete,
      },
      { headers },
    );
  } catch (e) {
    return e instanceof Response
      ? e
      : failure(502, "Unable to retrieve accounts. Please retry.");
  }
}
