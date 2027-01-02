import { test } from "node:test";
import assert from "node:assert/strict";
import {
  groupIdeas,
  gap,
  internalIdeas,
  linkBenchmark,
} from "../src/lib/opportunities.ts";
test("clusters omit seeds, preserve no data and count each row once", () => {
  const rows = ["red bag", "red bag online", "blue bag"].map((keyword, i) => ({
    keyword,
    volume: i === 2 ? null : 10,
  }));
  const groups = groupIdeas(rows, "bag");
  assert.equal(groups[0].name, "red");
  assert.equal(groups[0].volume, 20);
  assert.equal(groups[1].volume, null);
  assert.equal(groups.flatMap((x) => x.keywords).length, 3);
});
test("gap normalizes whitespace and does not assert loss with no current data", () => {
  const rows = gap("TOP   shoes", "top shoes\nshoes", "top shoes\nbags");
  assert.deepEqual(
    rows.map((x) => [x.change, x.coverage]),
    [
      ["Retained", "Shared"],
      ["New", "Gap"],
      ["Lost", "Outside both"],
    ],
  );
  assert.equal(gap("", "", "bags")[0].change, "No comparison");
});
test("internal linking excludes known links, unavailable targets and truncated pages", () => {
  const pages = ["Red silk dresses", "Red silk care", "Red silk scarves"].map(
    (title, i) => ({
      url: "https://a.test/" + i,
      title,
      description: "",
      status: i === 2 ? 404 : 200,
    }),
  );
  const graph = new Map(pages.map((p) => [p.url, new Set()]));
  graph.get(pages[1].url).add(pages[0].url);
  assert.equal(internalIdeas(pages, graph).length, 1);
  graph.set(
    pages[0].url,
    new Set(Array.from({ length: 150 }, (_, i) => String(i))),
  );
  assert.equal(internalIdeas(pages, graph).length, 0);
});
test("difficulty requires complete distinct organic observations, preserves real zero", () => {
  const ten = (term, n) =>
    Array.from({ length: 10 }, (_, i) =>
      [term, i + 1, "https://s.test/" + i, n].join("\t"),
    ).join("\n");
  const r = linkBenchmark(
    ten("a", 0) +
      "\n" +
      ten("b", 12) +
      "\nc\t1\thttps://b.test\t3\nc\t1\thttps://c.test\t9",
  );
  assert.deepEqual(
    r.rows.map((x) => x.percentile),
    [0, 100],
  );
  assert.equal(r.incomplete, 1);
  assert.equal(r.skipped, 1);
  assert.equal(linkBenchmark(ten("a", 1)).rows[0].percentile, null);
});
test("domain coverage and URL overlap only consider complete result sets", () => {
  const rows = ["a", "b"].flatMap((k) =>
    Array.from({ length: 10 }, (_, i) =>
      [k, i + 1, "https://shop.test/" + (i < 4 ? "same" : k) + i, i].join("\t"),
    ),
  );
  const data = linkBenchmark(
    rows.join("\n") + "\nc\t1\thttps://other.test\t30",
  );
  assert.equal(data.domains.length, 1);
  assert.equal(data.domains[0].coverage, 2);
  assert.equal(data.domains[0].top3, 6);
  assert.equal(data.overlap[0].shared, 4);
  assert.equal(data.rankings.length, 20);
});
