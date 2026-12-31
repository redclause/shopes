import { planRequest, report } from "./ads-planner.ts";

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
) {
  if (!enabled) return failure(404, "Campaign planning is unavailable.");
  if (
    request.headers.get("origin") !== new URL(request.url).origin ||
    request.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return failure(403, "Use the Shopes dashboard.");
  if (!(await authorized())) return failure(401, "Sign into Shopes again.");
  const bearer = request.headers.get("authorization") ?? "";
  if (!/^Bearer [\w.~+/-]{1,4096}={0,2}$/.test(bearer))
    return failure(401, "Reconnect Google Ads.");
  let plan: ReturnType<typeof planRequest>;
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
    plan = planRequest(JSON.parse(content + decoder.decode()));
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
      throw failure(502, "Google Ads redirect blocked.");
    }
    if (!result.ok) {
      const errors: Record<number, string> = {
        400: "Google rejected the input. Check account IDs, phrases and targeting.",
        401: "Google Ads access expired. Reconnect.",
        403: "Check Google Ads account access and app permissions.",
        429: "Google quota or request limit reached. Try later.",
      };
      throw failure(
        errors[result.status] ? result.status : 502,
        errors[result.status] || "Google Ads is unavailable.",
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
    const ideas = await query(":generateKeywordIdeas", body);
    return Response.json(
      report(ideas.results ?? [], customerData.currencyCode),
      { headers },
    );
  } catch (e) {
    return e instanceof Response
      ? e
      : failure(502, "Could not load Google Ads ideas. Try again.");
  }
}
