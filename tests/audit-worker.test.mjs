import { test } from "node:test";
import assert from "node:assert/strict";
import dns from "node:dns/promises";
import { syncBuiltinESMExports } from "node:module";
import { fetchPublicHtml } from "../src/lib/audit/cloudflare-transport.ts";

const url = "https://www.amazon.com/dp/EXAMPLE123";
function worker(t, respond) {
  const old = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", {
    value: { userAgent: "Cloudflare-Workers" },
    configurable: true,
  });
  t.mock.method(dns, "resolve4", async (host) =>
    host === "private.site" ? ["10.0.0.1"] : ["54.239.28.85"],
  );
  t.mock.method(dns, "resolve6", async () => []);
  syncBuiltinESMExports();
  t.after(() => {
    t.mock.restoreAll();
    syncBuiltinESMExports();
    if (old) Object.defineProperty(globalThis, "navigator", old);
    else delete globalThis.navigator;
  });
  return t.mock.method(globalThis, "fetch", respond);
}
const html = (body) =>
  new Response(body, { headers: { "content-type": "text/html" } });
test("Workers use native fetch even for non-Cloudflare DNS; redirects are manual", async (t) => {
  const f = worker(t, (target, init) => {
    assert.equal(init.redirect, "manual");
    assert.ok(init.signal);
    return target.pathname === "/item"
      ? html("<title>Item</title>")
      : Response.redirect("https://www.amazon.com/item", 302);
  });
  const result = await fetchPublicHtml(url);
  assert.equal(result.finalUrl, "https://www.amazon.com/item");
  assert.equal(result.html, "<title>Item</title>");
  assert.equal(f.mock.callCount(), 2);
});
test("no request to private redirects, IPs or nonstandard ports", async (t) => {
  const f = worker(t, () => Response.redirect("https://private.site/"));
  await assert.rejects(fetchPublicHtml(url), /public IP/);
  await assert.rejects(fetchPublicHtml("https://127.0.0.1/"));
  await assert.rejects(fetchPublicHtml("https://www.amazon.com:8080/"));
  assert.equal(f.mock.callCount(), 1);
});
test("Amazon robot checks, challenges and access denials do not yield audits", async (t) => {
  const cases = [
    html("<title>Robot Check</title>"),
    html('<form action="/errors/validateCaptcha">'),
    new Response("", { headers: { "cf-mitigated": "challenge" } }),
    ...[401, 403, 429, 503].map((status) => new Response("", { status })),
  ];
  worker(t, () => cases.shift());
  while (cases.length)
    await assert.rejects(
      fetchPublicHtml(url),
      /verification|restricted access/,
    );
});
test("redirect and streamed size limits enforced; proxy details stay private", async (t) => {
  const f = worker(t, () => Response.redirect(url));
  await assert.rejects(fetchPublicHtml(url), /too many/);
  assert.equal(f.mock.callCount(), 4);
  f.mock.mockImplementation(() => html("x".repeat(1000001)));
  await assert.rejects(fetchPublicHtml(url), /1 MB/);
  f.mock.mockImplementation(() => {
    throw Error("proxy request failed");
  });
  await assert.rejects(
    fetchPublicHtml(url),
    /^Error: Could not reach the website/,
  );
});
