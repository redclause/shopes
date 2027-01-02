import test from "node:test";
import assert from "node:assert/strict";
import { actions, comparable, citations } from "../src/lib/actions.ts";
test("match periods only within the same market and non-overlapping duration", () => {
  const a = "2026-12-08 – 2026-12-14 usa";
  assert.ok(comparable(a, "2026-12-01 – 2026-12-07 usa"));
  for (const b of [
    "2026-12-07 – 2026-12-13 usa",
    "2026-12-01 – 2026-12-07 geo",
    "2026-12-01 – 2026-12-06 usa",
  ])
    assert.ok(!comparable(a, b));
});
test("action engine checks stock, repeated prices and measured declines", () => {
  const q = { query: "blue boots", clicks: 0, impressions: 12, position: 18 };
  const p = {
    url: "https://example.com/a",
    title: "Blue leather boots",
    issues: 0,
    price: 30,
    currency: "USD",
    availability: "OutOfStock",
  };
  const rows = actions(
    [q],
    [{ ...q, clicks: 2 }],
    [p, { ...p, price: 22 }],
    [80, 90],
    1,
  );
  assert.deepEqual(
    rows.map((x) => x.area),
    [
      "Click recovery",
      "Stock risk",
      "Technical",
      "Link recovery",
      "Price change",
    ],
  );
  assert.equal(
    actions(
      [{ ...q, query: "blue" }],
      [],
      [p, { ...p, currency: "EUR", price: 22 }],
      [],
      0,
    ).length,
    1,
  );
  assert.deepEqual(actions([], [], [], [], 0), []);
});
test("citation counts distinct supplied answers per hostname", () =>
  assert.deepEqual(
    citations("https://a.org https://www.a.org/b\n---\nhttps://a.org/"),
    [["a.org", 2]],
  ));
import { extractProduct } from "../src/lib/product-page.ts";
test("product images exclude page controls and unrelated product cards", () => {
  const item = extractProduct(
    '<title>Sample page</title><img src="/logo.jpg" alt="logo"><img src="/other.jpg"><img src="/main.jpg?size=20" alt="Shoes"><script type="application/ld+json">{"@type":"Product","name":"Shoes","image":["/logo.jpg","/main.jpg","/main.jpg?size=234"]}</script>',
    "https://store.example/shoes",
  );
  assert.equal(item.imageCount, 1);
  assert.equal(item.imagesWithAlt, 1);
  assert.equal(item.photo, "https://store.example/main.jpg");
  assert.equal(item.seoTitle, "Sample page");
});
import { features, tiers, entitlement } from "../src/lib/entitlements.ts";
test("future tiers impose no billing or feature restrictions", () => {
  for (const tier of tiers)
    for (const feature of features)
      assert.deepEqual(entitlement(tier, feature, 9999), {
        allowed: true,
        over: false,
        limit: null,
        used: 9999,
      });
});
