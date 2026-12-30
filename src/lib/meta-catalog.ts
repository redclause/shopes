import { read, meta, scanListings } from "./channel-listings.ts";
const graph = "https://graph.facebook.com/v25.0/";
const valid = (id: string) => /^\d{1,32}$/.test(id);
export type Choice = { id: string; name: string };
export async function listAssets(token: string, business?: string) {
  if (!token || (business !== undefined && !valid(business))) throw Error();
  const signal = AbortSignal.timeout(15000);
  const found = new Map<string, Choice>();
  const edges = business
    ? [
        business + "/owned_product_catalogs",
        business + "/client_product_catalogs",
      ]
    : ["me/businesses"];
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
// Bound automatic discovery. Other portfolios remain available in the picker.
export async function discover(token: string) {
  const { choices, partial } = await listAssets(token);
  const batch = choices.slice(0, 3);
  const results = await Promise.allSettled(
    batch.map((b) => listAssets(token, b.id)),
  );
  let match: { id: string; catalogs: Choice[] } | undefined;
  for (const [i, result] of results.entries()) {
    if (result.status === "fulfilled" && result.value.choices.length) {
      match = { id: batch[i].id, catalogs: result.value.choices };
      break;
    }
  }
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
  if (!valid(id) || !valid(business)) throw Error();
  const { choices } = await listAssets(token, business);
  if (!choices.some((x) => x.id === id)) throw Error();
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
