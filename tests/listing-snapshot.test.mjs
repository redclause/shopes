import test from "node:test";
import assert from "node:assert/strict";
import { listingSnapshot } from "../src/lib/listing-snapshot.ts";
test("saved listings use actual fields and omit tracking params", () => {
  const p = listingSnapshot(
    '<html><link rel="canonical" href="https://example.org/items/1?tracking=123"><script>throw Error()</script><script type="application/ld+json">{"@type":"Product","name":"Print","offers":{"price":12,"priceCurrency":"USD"}}</script></html>',
  );
  assert.equal(p.url, "https://example.org/items/1");
  assert.equal(p.title, "Print");
  assert.equal(p.price, 12);
});
test("do not issue product reports for access challenges or invalid files", () => {
  for (const html of [
    "",
    "plain text",
    "<html><title>Access denied</title></html>",
    "<html><title>Shop</title></html>",
    "x".repeat(5242881),
  ])
    assert.throws(() => listingSnapshot(html));
});
