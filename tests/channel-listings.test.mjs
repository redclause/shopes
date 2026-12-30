import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { channelListings } from "../src/lib/channel-listings.ts";
import { catalog, compareListings } from "../src/lib/store-reports.ts";

const origin = "https://shopes.example";
const env = {
  SHOPES_CHANNEL_PILOT: "true",
  SHOPES_CHANNEL_OWNER: "owner@example.org",
  META_CATALOG_ID: "123",
  META_CATALOG_TOKEN: "meta-secret",
  TIKTOK_SHOP_APP_KEY: "key",
  TIKTOK_SHOP_APP_SECRET: "test-secret",
  TIKTOK_SHOP_CIPHER: "cipher",
  TIKTOK_SHOP_TOKEN: "tiktok-secret",
};
const request = (
  channel,
  config = env,
  owner = env.SHOPES_CHANNEL_OWNER,
  from = origin,
) =>
  channelListings(
    new Request(
      origin + "/api/channel-listings",
      channel
        ? {
            method: "POST",
            headers: { origin: from, "x-shopes-channel": channel },
          }
        : {},
    ),
    config,
    async () => owner,
  );
test("private access, same-origin requests and disabled defaults", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", () => {
    throw Error();
  });
  assert.equal((await request("meta", {})).status, 404);
  assert.equal((await request("meta", env, "other@example.org")).status, 404);
  assert.equal((await request(null, env, null)).status, 404);
  assert.equal(
    (
      await request(
        "meta",
        env,
        env.SHOPES_CHANNEL_OWNER,
        "https://example.com",
      )
    ).status,
    403,
  );
  assert.equal((await request("other")).status, 400);
  const r = await request(null, { ...env, TIKTOK_SHOP_TOKEN: undefined });
  assert.deepEqual(await r.json(), { enabled: ["meta"] });
  assert.match(r.headers.get("cache-control"), /no-store/);
  assert.equal(mock.mock.callCount(), 0);
});
test("Meta never follows arbitrary next URLs or passes through fields", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url.origin, "https://graph.facebook.com");
    assert.equal(url.pathname, "/v25.0/123/products");
    assert.equal(init.headers.Authorization, "Bearer meta-secret");
    assert.equal(init.redirect, "manual");
    if (!url.searchParams.has("after"))
      return Response.json({
        data: [{ retailer_id: "a", name: "A", extra: "secret" }],
        paging: { next: "https://elsewhere.example/", cursors: { after: "c" } },
      });
    assert.equal(url.searchParams.get("after"), "c");
    return Response.json({ data: [{ retailer_id: "b", name: "B" }] });
  });
  assert.deepEqual(await (await request("meta")).json(), {
    rows: [
      { sku: "a", title: "A" },
      { sku: "b", title: "B" },
    ],
  });
  assert.equal(mock.mock.callCount(), 2);
});
test("TikTok requests active products and expands variants with seller IDs", async (t) => {
  t.mock.method(Date, "now", () => 1790000000000);
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url.origin, "https://open-api.tiktokglobalshop.com");
    assert.equal(init.headers["x-tts-access-token"], "tiktok-secret");
    assert.equal(init.body, '{"status":"ACTIVATE"}');
    const canonical =
      'test-secret/product/202309/products/searchapp_keykeypage_size100shop_cipherciphertimestamp1790000000{"status":"ACTIVATE"}test-secret';
    assert.equal(
      url.searchParams.get("sign"),
      createHmac("sha256", "test-secret").update(canonical).digest("hex"),
    );
    return Response.json({
      code: 0,
      data: {
        products: [
          { title: "Cap", skus: [{ seller_sku: "01" }, { seller_sku: "02" }] },
        ],
      },
    });
  });
  assert.deepEqual(await (await request("tiktok")).json(), {
    rows: [
      { sku: "01", title: "Cap" },
      { sku: "02", title: "Cap" },
    ],
  });
});
test("duplicate IDs, missing IDs and provider errors cannot produce misleading comparisons", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: [{ retailer_id: "a" }, { retailer_id: "a" }] }),
  );
  assert.equal((await request("meta")).status, 422);
  mock.mock.mockImplementation(async () =>
    Response.json({ code: 0, data: { products: [{ skus: [{}] }] } }),
  );
  assert.equal((await request("tiktok")).status, 422);
  mock.mock.mockImplementation(async () =>
    Response.json({ code: 123, message: "secret" }),
  );
  const r = await request("tiktok");
  assert.equal(r.status, 502);
  assert.doesNotMatch(await r.text(), /secret/);
});
test("repeated cursors fail without a partial catalog", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ code: 0, data: { products: [], next_page_token: "loop" } }),
  );
  const r = await request("tiktok");
  assert.equal(r.status, 502);
  assert.equal((await r.json()).rows, undefined);
});
test("listing coverage is independent of price and quantity", () => {
  const store = catalog([
    { sku: "01", title: "A" },
    { sku: "02", title: "B" },
    { sku: "03", title: "C" },
  ]);
  assert.deepEqual(
    compareListings(store, [
      { sku: "01", title: "A" },
      { sku: "02", title: "B2" },
      { sku: "04", title: "D" },
    ]).map((x) => x.check),
    [
      "Matched",
      "Title differs",
      "Only in store data",
      "Only in channel response",
    ],
  );
});

test("seller requests reject redirects before reading any product data", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(init.redirect, "manual");
    assert.equal(init.credentials, "omit");
    return Response.redirect("https://elsewhere.example/", 307);
  });
  for (const provider of ["meta", "tiktok"]) {
    const result = await request(provider);
    assert.equal(result.status, 502);
    assert.doesNotMatch(await result.text(), /secret|elsewhere/);
  }
  assert.equal(mock.mock.callCount(), 2);
});

test("an authorized empty Meta catalog is a successful read", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(init.headers.Authorization, "Bearer meta-secret");
    return Response.json({ data: [] });
  });
  const result = await request("meta", { ...env, META_CATALOG_TOKEN: " meta-secret " });
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { rows: [] });
  assert.equal(mock.mock.callCount(), 1);
});
