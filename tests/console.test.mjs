import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { connection, limit, permissions } from "../src/lib/connections.ts";
import { range, combine, changes } from "../src/lib/trends.ts";
import { observation } from "../src/lib/workspace.ts";
function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec(
    readFileSync(
      new URL("../migrations/0003_connections.sql", import.meta.url),
      "utf8",
    ),
  );
  const store = {
    prepare: (q) => ({
      bind: (...args) => ({
        first: () => db.prepare(q).get(...args),
        run: () => ({ meta: db.prepare(q).run(...args) }),
      }),
    }),
  };
  process.env.AUTH_SECRET = randomUUID();
  process.env.GOOGLE_CLIENT_ID = "test-client";
  process.env.GOOGLE_CLIENT_SECRET = randomUUID();
  return { db, store };
}
test("encrypted per owner and service, renews only when expired, disconnect removes access", async (t) => {
  const { db, store } = fixture();
  const client = connection(store, "owner", "search");
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url, o) => {
    assert.equal(url, "https://oauth2.googleapis.com/token");
    const first = calls++ === 0;
    if (!first) assert.equal(o.body.get("refresh_token"), "SIMULATED_REFRESH");
    return Response.json({
      scope: permissions.search,
      refresh_token: first ? "SIMULATED_REFRESH" : undefined,
      access_token: first ? "SIMULATED_FIRST" : "SIMULATED_NEXT",
      expires_in: first ? 30 : 3600,
    });
  });
  await client.connect("TEST", "https://shopes.online");
  assert.equal(await client.active(), true);
  assert.equal(await connection(store, "second", "search").active(), false);
  assert.equal(await connection(store, "owner", "ads").active(), false);
  assert.doesNotMatch(
    db.prepare("SELECT sealed FROM integrations").get().sealed,
    /SIMULATED/,
  );
  assert.equal(await client.get(), "SIMULATED_NEXT");
  assert.equal(await client.get(), "SIMULATED_NEXT");
  assert.equal(calls, 2);
  await client.remove();
  await assert.rejects(client.get());
});
test("missing scope or refresh token never creates a persistent grant", async (t) => {
  const { store } = fixture();
  const client = connection(store, "owner", "ads");
  let scope = permissions.search;
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ scope, access_token: "tmp" }),
  );
  await assert.rejects(
    client.connect("code", "https://shopes.online"),
    /Permission/,
  );
  scope = permissions.ads;
  await assert.rejects(
    client.connect("code", "https://shopes.online"),
    /Consent/,
  );
  assert.equal(await client.active(), false);
});
test("usage counters are independent for each account and service", async () => {
  const { store } = fixture();
  assert.ok(await limit(store, "a", "ads", 1));
  assert.equal(await limit(store, "a", "ads", 1), false);
  assert.ok(await limit(store, "b", "ads", 1));
  assert.ok(await limit(store, "a", "search", 1));
});
test("custom comparison date boundaries and weighted CTR, rankings", () => {
  assert.equal(range(0, "2026-03-01", "2026-03-07").prevStart, "2026-02-22");
  assert.throws(() => range(0, "", ""));
  const [p] = combine(
    [
      { date: "2026-12-21", clicks: 1, impressions: 10, position: 3 },
      { date: "2026-12-22", clicks: 1, impressions: 90, position: 13 },
    ],
    "Weekly",
  );
  assert.equal(p.position, 12);
  assert.equal(p.ctr, 2);
  const diff = changes(
    [{ query: "A", position: 2 }],
    [
      { query: "A", position: 4 },
      { query: "B", position: 5 },
    ],
  );
  assert.deepEqual(diff.deltas, [2]);
  assert.equal(diff.lost[0].query, "B");
});
test("history strips query parameters from destinations, rejects other domains", () => {
  const page = {
    source: "https://outside.com/post",
    url: "https://shop.com/p?ref=test",
    anchor: "Brand",
    rel: "",
  };
  assert.equal(
    observation("links", { pages: [page] }, "https://shop.com").pages[0].url,
    "https://shop.com/p",
  );
  assert.throws(() =>
    observation("links", { pages: [page] }, "https://wrong.com"),
  );
});

test("temporary provider outages do not require renewed consent", async (t) => {
  const { store } = fixture();
  const client = connection(store, "owner", "ads");
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    if (++calls === 2)
      return Response.json(
        { error: "temporarily_unavailable" },
        { status: 503 },
      );
    return Response.json({
      scope: permissions.ads,
      refresh_token: "temporary",
      access_token: "access",
      expires_in: 60,
    });
  });
  await client.connect("test", "https://shopes.online");
  await assert.rejects(client.get(), /Retry/);
  assert.equal(await client.active(), true);
  assert.equal(await client.get(), "access");
});
