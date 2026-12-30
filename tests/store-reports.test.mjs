import test from "node:test";
import assert from "node:assert/strict";
import {
  readRows,
  queries,
  links,
  compare,
  catalog,
} from "../src/lib/store-reports.ts";
import { performanceReport, properties } from "../src/lib/search-console.ts";
import { storefront } from "../src/lib/storefront.ts";

test("GSC export keeps phrases, computes CTR and omits unavailable positions", () => {
  const [a, b] = queries(
    readRows(
      '\ufeffTop queries,Clicks,Impressions,CTR,Position\r\n"red, shoes",3,"1,200",0.25%,4.6\r\nboots,0,0,,',
    ),
  );
  assert.deepEqual(a, {
    query: "red, shoes",
    clicks: 3,
    impressions: 1200,
    ctr: 0.0025,
    position: 4.6,
  });
  assert.equal(b.ctr, null);
  assert.equal(b.position, null);
  assert.throws(() => queries(readRows("Query,Clicks,Impressions\na,2,1")));
});
test("rejects malformed and excessive uploads", () => {
  for (const text of [
    'a,b\n"open,b',
    "id,name\nx",
    "x".repeat(5000001),
    "x\n" + "a\n".repeat(25001),
  ])
    assert.throws(() => readRows(text));
});
test("links export deduplicates pages and rejects non-web links", () => {
  assert.deepEqual(
    links(
      readRows(
        "Linking page,Last crawled\nhttps://a.com/p#1,2026\nhttps://a.com/p,2026",
      ),
    ),
    [{ source: "https://a.com/p", date: "2026", target: "" }],
  );
  assert.throws(() => links([{ source: "javascript:alert(1)" }]));
  assert.throws(() =>
    links([{ source: "https://a.com", target: "ftp://example.org" }]),
  );
});
test("matches variant SKU, reports gaps, never treats unknown as sold out", () => {
  const a = catalog(
    readRows(
      "Variant SKU,Title,Variant Price,Variant Inventory Qty\n001,Shoes,50,3\n002,Hat,25,0",
    ),
    "USD",
  );
  const b = catalog(
    readRows(
      '[{"seller_sku":"001","title":"Shoes","price":"45 USD","availability":"out of stock"},{"seller_sku":"003"}]',
    ),
  );
  assert.deepEqual(
    compare(a, b).map((x) => x.notes),
    [
      ["Price mismatch", "Availability mismatch"],
      ["Only in store export"],
      ["Only in channel export"],
    ],
  );
  assert.equal(b.get("003").stock, null);
  assert.throws(() => catalog([{ sku: "a" }, { sku: "a" }]));
});
test("currency differences are not price comparisons", () => {
  const make = (currency) =>
    catalog([
      { id: "1", price: "9", currency, availability: "unknown", title: "x" },
    ]);
  assert.deepEqual(compare(make("USD"), make("EUR"))[0].notes, [
    "Different currencies",
    "Availability unknown",
  ]);
});
test("Google client uses authorized properties and a bounded filtered query", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(init.headers.Authorization, "Bearer temporary");
    assert.equal(init.redirect, "error");
    if (init.method === "GET")
      return Response.json({
        siteEntry: [
          { siteUrl: "a", permissionLevel: "siteOwner" },
          { siteUrl: "b", permissionLevel: "siteUnverifiedUser" },
        ],
      });
    assert.ok(url.endsWith("/sc-domain%3Aexample.org/searchAnalytics/query"));
    const body = JSON.parse(init.body);
    assert.equal(body.rowLimit, 25000);
    assert.equal(body.dimensionFilterGroups[0].filters[0].expression, "hat");
    assert.equal(
      Date.parse(body.endDate) - Date.parse(body.startDate),
      27 * 86400000,
    );
    return Response.json({
      rows: [{ keys: ["hat"], clicks: 1, impressions: 8, position: 3 }],
    });
  });
  assert.deepEqual(await properties("temporary"), ["a"]);
  assert.equal(
    (await performanceReport("temporary", "sc-domain:example.org", 28, "hat"))
      .rows[0].ctr,
    0.125,
  );
});
test("expired access does not fall back to invented results", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 401 }),
  );
  await assert.rejects(properties("expired"), /expired/);
});
test("WooCommerce uses minor units and omits credentials", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(init.credentials, "omit");
    assert.match(url, /wc\/store\/v1\/products/);
    return Response.json([
      {
        type: "simple",
        id: 42,
        name: "coat",
        prices: { price: "2100", currency_minor_unit: 2, currency_code: "USD" },
        is_in_stock: false,
      },
    ]);
  });
  const data = catalog(
    await storefront("https://shop.example.org", "WooCommerce"),
  );
  assert.equal(data.get("42").price.amount, 21);
  assert.equal(data.get("42").stock, false);
});
test("Shopify checks domain and refuses truncated variants", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      data: {
        products: {
          nodes: [{ variants: { pageInfo: { hasNextPage: true } } }],
        },
      },
    }),
  );
  await assert.rejects(
    storefront("https://bad.example.org", "Shopify"),
    /myshopify/,
  );
  await assert.rejects(
    storefront("https://shop.myshopify.com", "Shopify"),
    /variants/,
  );
});
