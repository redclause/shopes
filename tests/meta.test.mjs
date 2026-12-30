import { test } from "node:test";
import assert from "node:assert/strict";
import {
  discover,
  scanMeta,
  listAssets,
  exchangeCode,
} from "../src/lib/meta-catalog.ts";
import {
  metaConfig,
  metaCookie,
  flowCookie,
  seal,
  open,
} from "../src/lib/meta-session.ts";
const env = {
  SHOPES_META_ENABLED: "true",
  AUTH_URL: "https://shopes.example",
  META_APP_ID: "123",
  META_APP_SECRET: "test-only",
  AUTH_SECRET: "test-only-secret-12345678900000555",
};
Object.assign(process.env, env);
delete process.env.META_LOGIN_CONFIG_ID;
test("disabled by default and rejects invalid configuration", () => {
  delete process.env.SHOPES_META_ENABLED;
  assert.equal(metaConfig(), null);
  Object.assign(process.env, env);
  assert.equal(
    metaConfig().params.scope,
    "public_profile,catalog_management",
  );
});
test("encrypted connection is bound to one sign-in and purpose", async (t) => {
  const cookie = await seal(metaCookie, "account1", "private-token", 8000);
  assert.equal(cookie.maxAge, 3600);
  assert.ok(
    cookie.secure && cookie.httpOnly && !cookie.value.includes("private-token"),
  );
  assert.equal(
    await open(metaCookie, "account1", cookie.value),
    "private-token",
  );
  assert.equal(await open(metaCookie, "account2", cookie.value), undefined);
  assert.equal(await open(flowCookie, "account1", cookie.value), undefined);
  assert.equal(
    await open(metaCookie, "account1", cookie.value + "!x"),
    undefined,
  );
  const future = Date.now() + 3601000;
  t.mock.method(Date, "now", () => future);
  assert.equal(await open(metaCookie, "account1", cookie.value), undefined);
});
test("discovers the first portfolio with catalogs and deduplicates shared assets", async (t) => {
  t.mock.method(globalThis, "fetch", async (u, opts) => {
    assert.equal(u.origin, "https://graph.facebook.com");
    assert.equal(opts.headers.Authorization, "Bearer current");
    assert.equal(opts.redirect, "manual");
    const data = u.pathname.endsWith("/businesses")
      ? [{ id: "1" }, { id: "2" }]
      : u.pathname.includes("/2/")
        ? [{ id: "45", name: "Test", token: "private" }]
        : [];
    return Response.json({ data });
  });
  const result = await discover("current");
  assert.deepEqual(result.match, {
    id: "2",
    catalogs: [{ id: "45", name: "Test" }],
  });
  assert.equal(result.partial, false);
});
test("no assets, denied access and partial access are distinct", async (t) => {
  t.mock.method(globalThis, "fetch", async (u) => {
    if (u.pathname.includes("/1/owned"))
      return Response.json({ data: [{ id: "5" }] });
    if (u.pathname.endsWith("/businesses")) return Response.json({ data: [] });
    return Response.json({ error: "private" }, { status: 403 });
  });
  assert.equal((await discover("t")).match, undefined);
  assert.equal((await listAssets("t", "1")).partial, true);
  await assert.rejects(listAssets("t", "2"));
});
test("rejects arbitrary IDs and unauthorized catalogs before fetching products", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: [] }),
  );
  await assert.rejects(scanMeta("a", "1", "../me"));
  assert.equal(mock.mock.callCount(), 0);
  await assert.rejects(scanMeta("a", "1", "2"));
  assert.equal(mock.mock.callCount(), 2);
});
test("scan only returns product fields from the selected catalog", async (t) => {
  t.mock.method(globalThis, "fetch", async (u) =>
    Response.json({
      data: u.pathname.endsWith("/5/products")
        ? [
            {
              retailer_id: "sku",
              name: "Book",
              price: "$4.20",
              availability: "out of stock",
              private: "hidden",
            },
          ]
        : [{ id: "5" }],
    }),
  );
  const response = await scanMeta("a", "1", "5");
  assert.deepEqual(await response.json(), {
    rows: [
      {
        sku: "sku",
        title: "Book",
        price: "$4.20",
        availability: "out of stock",
      },
    ],
  });
  assert.match(response.headers.get("cache-control"), /no-store/);
});
test("authorization code exchange never puts secrets in URL", async (t) => {
  t.mock.method(globalThis, "fetch", async (u, o) => {
    assert.equal(u.href, "https://graph.facebook.com/v25.0/oauth/access_token");
    assert.equal(o.method, "POST");
    assert.equal(o.body.get("client_secret"), "private");
    assert.equal(o.redirect, "manual");
    return Response.json({ access_token: "token", expires_in: 900 });
  });
  assert.deepEqual(
    await exchangeCode(
      "code",
      "https://shopes.example/api/meta",
      "123",
      "private",
    ),
    { token: "token", ttl: 900 },
  );
});
