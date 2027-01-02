import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { manage, tick } from "../src/lib/monitor-store.ts";
import {
  monitorTarget,
  readPublic,
  readRank,
  changes,
  day,
} from "../src/lib/monitoring.ts";
function setup() {
  const conn = new DatabaseSync(":memory:");
  for (const name of ["0001_workspace", "0004_monitors"])
    conn.exec(
      readFileSync(
        new URL("../migrations/" + name + ".sql", import.meta.url),
        "utf8",
      ),
    );
  conn.exec(
    "INSERT INTO projects VALUES ('a','1','https://a.test','a','US','English',1),('b','1','https://b.test','b','US','English',2)",
  );
  return {
    conn,
    prepare(sql) {
      const q = conn.prepare(sql);
      return {
        bind(...args) {
          return {
            async run() {
              return { meta: q.run(...args) };
            },
            async all() {
              return { results: q.all(...args) };
            },
            async first() {
              return q.get(...args);
            },
          };
        },
      };
    },
  };
}
const add = {
  action: "create",
  kind: "product",
  target: "https://a.test/item",
};
const list = { action: "list" };
test("monitors isolate tenants, deduplicate, pause and cascade with their project", async () => {
  const db = setup(),
    [item] = await manage(db, "a", "1", add);
  assert.equal(await manage(db, "a", "1", add), false);
  assert.deepEqual(await manage(db, "b", "1", list), []);
  assert.equal(
    await manage(db, "b", "1", { action: "remove", id: item.id }),
    false,
  );
  await manage(db, "a", "1", { action: "pause", id: item.id });
  await tick(db, async () => assert.fail("paused job ran"));
  assert.equal((await manage(db, "a", "1", list))[0].due, 0);
  db.conn.exec("DELETE FROM projects WHERE owner='a'");
  assert.deepEqual(await manage(db, "a", "1", list), []);
});
test("competing ticks claim a job once, preserve history on error, and ignore stale completion", async () => {
  const db = setup(),
    [row] = await manage(db, "a", "1", add);
  let n = 0;
  const read = async () => {
    n++;
    return { at: row.due, value: "EUR 25" };
  };
  await Promise.all([tick(db, read, row.due), tick(db, read, row.due)]);
  assert.equal(n, 1);
  await tick(
    db,
    async () => {
      throw Error("private details");
    },
    row.due + day,
  );
  const [result] = await manage(db, "a", "1", list);
  assert.equal(JSON.parse(result.history).length, 1);
  assert.ok(!result.issue.includes("private"));
  await tick(
    db,
    async () => {
      await manage(db, "a", "1", { action: "pause", id: row.id });
      return { at: 2, value: "Other" };
    },
    row.due + day * 2,
  );
  assert.equal((await manage(db, "a", "1", list))[0].history, result.history);
});
test("daily history is capped and date revisions replace rather than duplicate", async () => {
  const db = setup(),
    [r] = await manage(db, "a", "1", add);
  for (let i = 0; i < 35; i++)
    await tick(
      db,
      async () => ({ date: String(Math.min(i, 33)), at: i, value: String(i) }),
      r.due + i * day,
    );
  const items = JSON.parse((await manage(db, "a", "1", list))[0].history);
  assert.equal(items.length, 30);
  assert.equal(items[1].at, 32);
});
test("reject unsafe URL shapes, respect robots and ignore unrelated pages", async () => {
  for (const target of [
    "https://a.test/cart",
    "https://user@a.test",
    "https://a.test/?token=1",
    "http://a.test/",
  ])
    assert.throws(() => monitorTarget("page", target, "https://b.test"));
  const job = {
    origin: "https://b.test",
    kind: "link",
    target: "https://a.test/post",
  };
  await assert.rejects(
    readPublic(job, async () => ({ html: "User-agent: *\nDisallow: /post" })),
    /Robots/,
  );
  const read = async (url) => ({
    status: 200,
    finalUrl: url,
    html: url.endsWith("robots.txt")
      ? ""
      : '<a href="https://b.test/">Shop</a>',
  });
  assert.match((await readPublic(job, read)).value, /Linked/);
  assert.deepEqual(
    changes(
      { value: "EUR 3", price: 3, currency: "EUR" },
      { value: "USD 2", price: 2, currency: "USD" },
    ),
    [],
  );
  assert.deepEqual(changes({ terms: ["apples"] }, { terms: ["shoes"] }), [
    "Added terms · apples",
    "Removed terms · shoes",
  ]);
});
test("rank reads only exact matching property and keyword, missing observations are not rank losses", async () => {
  const job = { origin: "https://stock.example.com", target: "test" };
  const send = async (url, options) => {
    if (!options.body)
      return Response.json({
        siteEntry: [
          { siteUrl: "sc-domain:example.com" },
          { siteUrl: "sc-domain:stock.example.com" },
        ],
      });
    assert.match(url, /stock.example.com/);
    assert.equal(
      JSON.parse(options.body).dimensionFilterGroups[0].filters[0].expression,
      "test",
    );
    return Response.json({});
  };
  const result = await readRank(job, "test", send);
  assert.equal(result.value, "No reported data");
  assert.deepEqual(changes(result, { position: 1 }), []);
});
