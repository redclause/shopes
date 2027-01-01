import test from "node:test";
import assert from "node:assert/strict";
import {
  clickLab,
  opportunities,
  brandReport,
} from "../src/lib/search-opportunities.ts";
import { performanceReport } from "../src/lib/search-console.ts";
const row = (query, clicks = 0, impressions = 100, position = 4) => ({
  query,
  clicks,
  impressions,
  position,
  ctr: clicks / impressions,
});
test("Click Lab excludes self, different positions and thin samples", () => {
  const peers = Array.from({ length: 5 }, (_, i) => row("q" + i, 2, 20));
  assert.equal(
    clickLab([row("x"), ...peers.slice(1), row("other", 80, 100, 3)]).length,
    0,
  );
  assert.equal(
    clickLab([row("x"), ...peers.map((r) => ({ ...r, impressions: 19 }))])
      .length,
    0,
  );
  const [result] = clickLab([row("x", 1), ...peers, row("other", 80, 100, 3)]);
  assert.equal(result.gain, 9);
  assert.equal(result.reference, 0.1);
  assert.equal(result.count, 5);
});
test("unavailable history is not a decline", () => {
  assert.equal(opportunities([row("x", 1)], null).length, 0);
  assert.equal(opportunities([row("x", 1)], [row("x", 4)])[0].change, -3);
  assert.equal(
    opportunities([row("x", 0, 12, 14)], null)[0].reason,
    "Near page one",
  );
});
test("brand terms use word boundaries and count each supplied answer once", () => {
  const [a, b] = brandReport(
    [row("shopping"), row("Shop NOW"), row("ტესტი!")],
    "Shop,ტესტი,SHOP",
    ["Shop shop", "shopping", "ტესტი", ""],
  );
  assert.equal(a.matching.length, 1);
  assert.equal(a.mentioned, 1);
  assert.equal(a.samples, 3);
  assert.equal(b.matching.length, 1);
});
test("device and exact page breakdowns preserve filters", async (t) => {
  const bodies = [];
  t.mock.method(globalThis, "fetch", async (_, o) => {
    bodies.push(JSON.parse(o.body));
    return Response.json({ rows: [] });
  });
  await performanceReport(
    "test",
    "sc-domain:store.com",
    28,
    "bag",
    "geo",
    undefined,
    "device",
  );
  await performanceReport(
    "test",
    "sc-domain:store.com",
    28,
    "bag",
    "geo",
    undefined,
    "query",
    false,
    "https://store.com/bag",
  );
  assert.deepEqual(bodies[0].dimensions, ["device"]);
  assert.deepEqual(
    bodies[1].dimensionFilterGroups[0].filters.map((x) => x.dimension),
    ["query", "country", "page"],
  );
  assert.equal(
    bodies[1].dimensionFilterGroups[0].filters[2].operator,
    "equals",
  );
});
