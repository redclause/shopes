// Server-only. Shared listing readers and a separately gated single-merchant pilot.
import { createHmac } from "node:crypto";
type Config = Record<string, string | undefined>;
export type Listing = {
  sku: string;
  title: string;
  price?: string;
  availability?: string;
};
type Page = { items: Listing[]; cursor?: string };
const fields = {
  meta: ["META_CATALOG_ID", "META_CATALOG_TOKEN"],
  tiktok: [
    "TIKTOK_SHOP_APP_KEY",
    "TIKTOK_SHOP_APP_SECRET",
    "TIKTOK_SHOP_CIPHER",
    "TIKTOK_SHOP_TOKEN",
  ],
};
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
const reply = (status: number, message: string) =>
  Response.json({ message }, { status, headers });
class InvalidFeed extends Error {}
function identifier(input: unknown) {
  if (typeof input !== "string" || !input.trim() || input.length > 256)
    throw new InvalidFeed(
      "A listing has no usable seller SKU or retailer ID. Check the catalog or use an export.",
    );
  return input.trim();
}
function title(input: unknown) {
  return typeof input === "string" ? input.trim().slice(0, 1000) : "";
}
export async function read(
  url: URL,
  options: RequestInit,
  signal: AbortSignal,
) {
  const response = await fetch(url, {
    ...options,
    signal,
    credentials: "omit",
    cache: "no-store",
    // Workers must never forward seller credentials to a redirect destination.
    redirect: "manual",
  });
  if (!response.ok || !response.body) throw Error();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0,
    content = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 2_000_000) throw Error();
      content += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return JSON.parse(content + decoder.decode());
}
export async function meta(
  env: Config,
  cursor: string,
  signal: AbortSignal,
): Promise<Page> {
  const url = new URL(
    "https://graph.facebook.com/v25.0/" + env.META_CATALOG_ID + "/products",
  );
  url.searchParams.set("fields", "retailer_id,name,price,availability");
  url.searchParams.set("limit", "100");
  if (cursor) url.searchParams.set("after", cursor);
  const result = await read(
    url,
    { headers: { Authorization: "Bearer " + env.META_CATALOG_TOKEN!.trim() } },
    signal,
  );
  if (result.error || !Array.isArray(result.data)) throw Error();
  // Never follow paging.next, which may carry a token or a different origin.
  const after = result.paging?.cursors?.after;
  if (result.paging?.next && !after) throw Error();
  return {
    items: result.data.map(
      (row: {
        retailer_id: string;
        name: string;
        price?: string;
        availability?: string;
      }) => ({
        sku: identifier(row.retailer_id),
        title: title(row.name),
        ...(typeof row.price === "string" ? { price: title(row.price) } : {}),
        ...(typeof row.availability === "string"
          ? { availability: title(row.availability) }
          : {}),
      }),
    ),
    cursor: result.paging?.next ? after : undefined,
  };
}
async function tiktok(
  env: Config,
  cursor: string,
  signal: AbortSignal,
): Promise<Page> {
  const url = new URL(
    "https://open-api.tiktokglobalshop.com/product/202309/products/search",
  );
  const params = url.searchParams;
  params.set("app_key", env.TIKTOK_SHOP_APP_KEY!);
  params.set("timestamp", String(Math.floor(Date.now() / 1000)));
  params.set("shop_cipher", env.TIKTOK_SHOP_CIPHER!);
  params.set("page_size", "100");
  if (cursor) params.set("page_token", cursor);
  params.sort();
  const body = JSON.stringify({ status: "ACTIVATE" });
  const secret = env.TIKTOK_SHOP_APP_SECRET!;
  const input =
    url.pathname + Array.from(params, ([k, v]) => k + v).join("") + body;
  params.set(
    "sign",
    createHmac("sha256", secret)
      .update(secret + input + secret)
      .digest("hex"),
  );
  const result = await read(
    url,
    {
      method: "POST",
      body,
      headers: {
        "Content-Type": "application/json",
        "x-tts-access-token": env.TIKTOK_SHOP_TOKEN!,
      },
    },
    signal,
  );
  if (result.code !== 0 || !Array.isArray(result.data?.products)) throw Error();
  const items: Listing[] = [];
  for (const product of result.data.products) {
    if (!Array.isArray(product.skus) || !product.skus.length)
      throw new InvalidFeed(
        "A TikTok product has no variants to compare. Use an export.",
      );
    for (const variant of product.skus) {
      items.push({
        sku: identifier(variant.seller_sku),
        title: title(product.title),
      });
      if (items.length > 5000)
        throw new InvalidFeed("Too many variants. Use an export.");
    }
  }
  return { items, cursor: result.data.next_page_token };
}
export async function channelListings(
  request: Request,
  env: Config,
  sessionEmail: () => Promise<string | null | undefined>,
) {
  if (env.SHOPES_CHANNEL_PILOT !== "true" || !env.SHOPES_CHANNEL_OWNER?.trim())
    return reply(404, "Unavailable.");
  if (
    request.method !== "GET" &&
    (request.method !== "POST" ||
      request.headers.get("origin") !== new URL(request.url).origin)
  )
    return reply(403, "Use Shopes.");
  const email = await sessionEmail();
  if (
    !email ||
    email.toLowerCase() !== env.SHOPES_CHANNEL_OWNER.trim().toLowerCase()
  )
    return reply(404, "Unavailable.");
  const enabled = Object.entries(fields)
    .filter(
      ([name, keys]) =>
        keys.every((k) => env[k]?.trim()) &&
        (name !== "meta" || /^\d{1,32}$/.test(env.META_CATALOG_ID!)),
    )
    .map(([name]) => name);
  if (request.method === "GET") return Response.json({ enabled }, { headers });
  const channel = request.headers.get("x-shopes-channel");
  if (!channel || !enabled.includes(channel))
    return reply(400, "Choose a configured channel.");
  const load = channel === "meta" ? meta : tiktok;
  return scanListings(load, env);
}

export async function scanListings(load: typeof meta, env: Config) {
  const signal = AbortSignal.timeout(20000);
  const seen = new Set<string>(),
    cursors = new Set<string>();
  const rows: Listing[] = [];
  let cursor = "";
  try {
    for (let i = 0; i < 10; i++) {
      const page = await load(env, cursor, signal);
      for (const item of page.items) {
        if (seen.has(item.sku))
          throw new InvalidFeed(
            "Duplicate SKU or retailer ID. Resolve duplicates before comparing.",
          );
        if (rows.length >= 5000)
          throw new InvalidFeed("Too many variants. Use an export.");
        seen.add(item.sku);
        rows.push(item);
      }
      if (!page.cursor) return Response.json({ rows }, { headers });
      if (
        typeof page.cursor !== "string" ||
        page.cursor.length > 4096 ||
        cursors.has(page.cursor)
      )
        throw Error();
      cursor = page.cursor;
      cursors.add(cursor);
    }
    return reply(422, "More than ten pages. Use a complete export instead.");
  } catch (e) {
    if (e instanceof InvalidFeed) return reply(422, e.message);
    return reply(
      502,
      "Channel unavailable. Check seller authorization and try again or use an export.",
    );
  }
}
