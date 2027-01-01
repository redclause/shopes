import test from "node:test";
import assert from "node:assert/strict";
import { defaults, discover } from "../src/lib/keyword-discovery.ts";
const rows = [
  "red shoes",
  "how to buy red kids shoes",
  "როგორ ვიყიდო",
  "red shoes sale",
].map((keyword, i) => ({
  keyword,
  volume: i === 1 ? null : i * 100,
  cpc: i === 0 ? null : i,
  competition: i ? "HIGH" : "LOW",
}));
const matches = (f) =>
  discover(rows, "red shoes", { ...defaults, ...f }).matched.map(
    (x) => x.keyword,
  );
test("exact word matches, phrases and question filters", () => {
  assert.equal(matches({ mode: "Matching terms" }).length, 3);
  assert.deepEqual(matches({ mode: "Phrase match" }), [
    "red shoes",
    "red shoes sale",
  ]);
  assert.deepEqual(matches({ mode: "Questions" }), [
    "how to buy red kids shoes",
    "როგორ ვიყიდო",
  ]);
});
test("combined filters exclude missing estimates and retain measured zero", () => {
  assert.deepEqual(matches({ maximum: "0" }), ["red shoes"]);
  assert.deepEqual(
    matches({ price: "2", competition: "HIGH", exclude: "kids" }),
    ["როგორ ვიყიდო"],
  );
  assert.deepEqual(
    matches({ include: "blue,red", words: "3", minimum: "20" }),
    ["red shoes sale"],
  );
});
