import { read, meta, scanListings } from "./channel-listings.ts";
const graph = "https://graph.facebook.com/v25.0/";
const valid = (id: string) => /^\d{1,32}$/.test(id);
export type Choice = { id: string; name: string };
export async function listAssets(token: string, business?: string) {
  if (!token || (business !== undefined && !valid(business))) throw Error();
  return readChoices(
    token,
    business
      ? [
          business + "/owned_product_catalogs",
          business + "/client_product_catalogs",
        ]
      : ["me/businesses"],
  );
}
async function readChoices(token: string, edges: string[]) {
  const signal = AbortSignal.timeout(15000);
  const found = new Map<string, Choice>();
  const results = await Promise.allSettled(
    edges.map(async (edge) => {
      const url = new URL(graph + edge);
      url.searchParams.set("fields", "id,name");
      url.searchParams.set("limit", "100");
      const cursors = new Set<string>();
      for (let page = 0; page < 10; page++) {
        const data = await read(
          url,
          { headers: { Authorization: "Bearer " + token } },
          signal,
        );
        if (data.error || !Array.isArray(data.data)) throw Error();
        for (const row of data.data) {
          if (typeof row.id !== "string" || !valid(row.id)) throw Error();
          found.set(row.id, {
            id: row.id,
            name:
              typeof row.name === "string" ? row.name.slice(0, 200) : row.id,
          });
        }
        if (!data.paging?.next) return;
        const cursor = data.paging.cursors?.after;
        if (
          typeof cursor !== "string" ||
          !cursor ||
          cursor.length > 4096 ||
          cursors.has(cursor)
        )
          throw Error();
        cursors.add(cursor);
        url.searchParams.set("after", cursor);
      }
      throw Error();
    }),
  );
  const partial = results.some((x) => x.status === "rejected");
  if (partial && !found.size) throw Error();
  return { choices: Array.from(found.values()), partial };
}
// Catalog-only consent may not allow enumerating business portfolios.
export async function findCatalogs(token: string) {
  if (!token) throw Error();
  const permissions = await read(
    new URL(graph + "me/permissions"),
    { headers: { Authorization: "Bearer " + token } },
    AbortSignal.timeout(10000),
  );
  if (permissions.error || !Array.isArray(permissions.data)) throw Error();
  const granted = new Set(
    permissions.data
      .filter((p: { status: string }) => p.status === "granted")
      .map((p: { permission: string }) => p.permission),
  );
  if (!granted.has("catalog_management")) return { denied: true, choices: [] };
  if (granted.has("business_management")) {
    try {
      const result = await discover(token);
      if (result.match) return result;
      const assigned = await assignedCatalogs(token).catch(() => null);
      if (!assigned) return { ...result, partial: true };
      return {
        ...result,
        match: assigned.match,
        partial: result.partial || assigned.partial,
      };
    } catch {
      /* An assigned catalog may still be readable. */
    }
  }
  // Some user tokens allow reading a known catalog but cannot enumerate assignments.
  return assignedCatalogs(token).catch(() => ({ choices: [], partial: true }));
}
async function assignedCatalogs(token: string) {
  const { choices, partial } = await readChoices(token, [
    "me/assigned_product_catalogs",
  ]);
  return {
    choices: [],
    match: choices.length ? { id: "", catalogs: choices } : undefined,
    partial,
  };
}
// Some business logins expose selected assets only as granular permission targets.
// Keep the user credential inside the request body, never in a logged request URL.
export async function selectedCatalogs(
  token: string,
  appId: string,
  secret: string,
) {
  if (!token || !secret || !valid(appId)) throw Error();
  const batch = await read(
    new URL(graph),
    {
      method: "POST",
      headers: { Authorization: "Bearer " + appId + "|" + secret },
      body: new URLSearchParams({
        batch: JSON.stringify([
          {
            method: "GET",
            relative_url:
              "debug_token?input_token=" + encodeURIComponent(token),
          },
        ]),
      }),
    },
    AbortSignal.timeout(8000),
  );
  if (!Array.isArray(batch) || batch[0]?.code !== 200) throw Error();
  const data = JSON.parse(batch[0].body).data;
  if (data?.is_valid !== true || String(data.app_id) !== appId) throw Error();
  const targets = new Set<string>();
  for (const grant of data.granular_scopes || []) {
    if (
      grant?.scope !== "catalog_management" ||
      !Array.isArray(grant.target_ids)
    )
      continue;
    for (const id of grant.target_ids)
      if (typeof id === "string" && valid(id)) targets.add(id);
  }
  // Only return assets independently verified with this user's own permissions.
  const ids = [...targets].slice(0, 8);
  const verified = await Promise.allSettled(
    ids.map((id) => checkCatalog(token, id)),
  );
  const catalogs = verified.flatMap((result) =>
    result.status === "fulfilled" ? [result.value] : [],
  );
  return { catalogs, partial: catalogs.length < targets.size };
}

export async function checkCatalog(token: string, id: string): Promise<Choice> {
  if (!token || !valid(id)) throw Error();
  const url = new URL(graph + id);
  url.searchParams.set("fields", "id,name,product_count");
  const info = await read(
    url,
    { headers: { Authorization: "Bearer " + token } },
    AbortSignal.timeout(10000),
  );
  if (
    info.error ||
    info.id !== id ||
    typeof info.name !== "string" ||
    !Number.isSafeInteger(info.product_count) ||
    info.product_count < 0
  )
    throw Error();
  return { id, name: info.name.slice(0, 200) };
}
// Bound automatic discovery. Other portfolios remain available in the picker.
export async function discover(token: string) {
  const { choices, partial } = await listAssets(token);
  const batch = choices.slice(0, 3);
  const results = await Promise.allSettled(
    batch.map((b) => listAssets(token, b.id)),
  );
  const catalogs = new Map<string, Choice>();
  const portfolios = new Set<string>();
  for (const [i, result] of results.entries()) {
    if (result.status !== "fulfilled" || !result.value.choices.length) continue;
    portfolios.add(batch[i].id);
    for (const item of result.value.choices) catalogs.set(item.id, item);
  }
  const match = catalogs.size
    ? {
        id: portfolios.size === 1 ? [...portfolios][0] : "",
        catalogs: [...catalogs.values()],
      }
    : undefined;
  return {
    choices,
    match,
    partial:
      partial ||
      choices.length > batch.length ||
      results.some((r) => r.status === "rejected" || r.value.partial),
  };
}
export async function scanMeta(token: string, business: string, id: string) {
  if (!valid(id) || !token) throw Error();
  if (!business) {
    await checkCatalog(token, id);
  } else {
    if (!valid(business)) throw Error();
    const { choices } = await listAssets(token, business);
    if (!choices.some((x) => x.id === id)) throw Error();
  }
  return scanListings(meta, { META_CATALOG_ID: id, META_CATALOG_TOKEN: token });
}
export async function exchangeCode(
  code: string,
  redirect: string,
  id: string,
  secret: string,
) {
  const result = await read(
    new URL(graph + "oauth/access_token"),
    {
      method: "POST",
      body: new URLSearchParams({
        code,
        redirect_uri: redirect,
        client_id: id,
        client_secret: secret,
      }),
    },
    AbortSignal.timeout(12000),
  );
  if (
    result.error ||
    typeof result.access_token !== "string" ||
    !result.access_token
  )
    throw Error();
  return {
    token: result.access_token as string,
    ttl: Number(result.expires_in ?? 3600),
  };
}
