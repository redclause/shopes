import http from "node:http";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { once } from "node:events";
import { createServer } from "node:net";
import { encode, decode } from "next-auth/jwt";
const origin = "https://shopes.example";
const secret = randomBytes(48).toString("base64url");
const probe = createServer();
probe.listen(0, "127.0.0.1");
await once(probe, "listening");
const { port } = probe.address();
await new Promise((resolve) => probe.close(resolve));
const server = spawn(
  process.execPath,
  [
    "--require",
    fileURLToPath(new URL("./meta-mock.cjs", import.meta.url)),
    createRequire(import.meta.url).resolve("next/dist/bin/next"),
    "start",
    "-H",
    "127.0.0.1",
    "-p",
    String(port),
  ],
  {
    env: {
      PATH: process.env.PATH,
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      SHOPES_CLOUDFLARE_RUNTIME: "1",
      AUTH_SECRET: secret,
      AUTH_URL: origin,
      SHOPES_META_ENABLED: "true",
      META_APP_ID: "123",
      META_APP_SECRET: "mock",
      META_LOGIN_CONFIG_ID: "456",
      GOOGLE_CLIENT_ID: "google-mock",
      GOOGLE_CLIENT_SECRET: "mock",
      SHOPES_LOCAL_TEST: "1",
    },
    stdio: ["ignore", "pipe", "inherit"],
  },
);
let jar = {};
async function call(path, action, body, source = origin) {
  const data = body?.toString();
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path,
        method: action || body ? "POST" : "GET",
        headers: {
          host: "shopes.example",
          "x-forwarded-host": "shopes.example",
          "x-forwarded-proto": "https",
          origin: source,
          "x-shopes-meta": action || "",
          "x-shopes-catalog": "987",
          cookie: Object.entries(jar)
            .map(([k, v]) => k + "=" + v)
            .join("; "),
          ...(data
            ? {
                "content-type": "application/x-www-form-urlencoded",
                "content-length": Buffer.byteLength(data),
              }
            : {}),
        },
      },
      (res) => {
        for (const entry of res.headers["set-cookie"] || []) {
          const [k, v] = entry.split(";")[0].split("=");
          jar[k] = v;
        }
        let text = "";
        res.setEncoding("utf8");
        res.on("data", (s) => (text += s));
        res.on("end", () => {
          if (text.includes("SIMULATED_PRIVATE"))
            return reject(Error("Unexpected credential in response"));
          console.log(
            path.split("?")[0],
            action || "",
            res.statusCode,
            res.headers.location?.split("?")[0] || "",
          );
          resolve({
            text,
            json: () => JSON.parse(text),
            location: res.headers.location,
            status: res.statusCode,
          });
        });
      },
    );
    req.setTimeout(15000, () => req.destroy(Error("Local request timed out")));
    req.on("error", reject);
    req.end(data);
  });
}
try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Error("Next.js did not become ready")),
      20000,
    );
    const done = (fn) => {
      clearTimeout(timer);
      fn();
    };
    server.stdout.on("data", (chunk) => {
      if (chunk.toString().includes("Ready in")) done(resolve);
    });
    server.once("exit", () =>
      done(() => reject(Error("Start failed. Build the isolated app first."))),
    );
  });
  assert.equal((await call("/api/meta", "scan")).status, 401);
  assert.match((await call("/login")).text, /Continue with Facebook/);
  async function facebookLogin(code) {
    const { csrfToken } = (await call("/api/auth/csrf")).json();
    const u = new URL(
      (
        await call(
          "/api/auth/signin/facebook",
          null,
          new URLSearchParams({
            csrfToken,
            callbackUrl: origin + "/dashboard",
          }),
        )
      ).location,
    );
    assert.equal(u.searchParams.get("config_id"), "456");
    assert.equal(
      u.searchParams.get("scope"),
      "public_profile,catalog_management",
    );
    assert.equal(
      u.searchParams.get("redirect_uri"),
      origin + "/api/auth/callback/facebook",
    );
    assert.ok(!u.searchParams.get("scope").includes("business_management"));
    const r = await call(
      "/api/auth/callback/facebook?code=" +
        code +
        "&state=" +
        encodeURIComponent(u.searchParams.get("state")),
    );
    assert.equal(r.location, origin + "/dashboard");
    assert.equal(
      (await call("/api/auth/session")).json().loginProvider,
      "facebook",
    );
  }
  assert.equal((await call("/api/workspace")).status,401);
  const listing="/api/product-intelligence",referrals="/api/backlink-maker/discover";
  const analyze=(path,body)=>call(path,"",JSON.stringify(body));
  assert.equal((await analyze(listing,{})).status,401);
  assert.equal((await analyze(referrals,{})).status,401);
  await facebookLogin("profile-only");
  const fixture="https://shopes-fixture.com";
  const analysis=(await analyze(listing,{url:fixture,competitors:[fixture+"/missing"]})).json();
  assert.equal(analysis.product?.price,30,JSON.stringify(analysis));
  assert.match(analysis.competitors[0].error,/404/);
  const report=(await analyze(referrals,{source:fixture+"/review",domains:["brand.com"]})).json();
  assert.equal(report.hits[0].anchorText,"Trial item");
  assert.equal(report.hits[0].isNofollow,true);
  assert.equal((await analyze(referrals,{source:"http://localhost/",domains:["brand.com"]})).status,400);
  const owner = (await call("/api/auth/session")).json().workspace;
  assert.match(owner,/^[0-9a-f]{64}$/);
  assert.equal((await call("/dashboard")).status, 200);
  assert.equal((await call("/api/meta", "discover")).json().denied, true);
  const optional = new URL((await call("/api/meta", "connect")).json().url);
  assert.equal(optional.searchParams.get("config_id"), "456");
  assert.match(optional.searchParams.get("scope"), /catalog_management/);
  const cancel = await call(
    "/api/meta?error=access_denied&state=" +
      encodeURIComponent(optional.searchParams.get("state")),
  );
  assert.match(cancel.location, /meta=cancelled/);
  assert.equal(
    (await call("/api/auth/session")).json().loginProvider,
    "facebook",
  );
  assert.equal((await call("/dashboard")).status, 200);
  jar = {};
  await facebookLogin("mock");
  assert.equal((await call("/api/auth/session")).json().workspace,owner);
  assert.equal((await call("/api/meta")).json().connected, true);
  assert.equal(
    (await call("/api/meta", "discover")).json().match.catalogs[0].id,
    "987",
  );
  assert.equal((await call("/api/meta", "scan")).json().rows.length, 10);
  assert.equal((await call("/api/meta", "disconnect")).status, 200);
  assert.equal((await call("/api/meta")).json().connected, false);
  const salt = "__Secure-authjs.session-token";
  jar = {
    [salt]: await encode({
      salt,
      secret,
      token: { sub: "legacy", name: "Legacy" },
    }),
  };
  assert.equal((await call("/dashboard")).status, 200);
  assert.equal((await call("/api/auth/session")).status, 200);
  const migrated = (await decode({ salt, secret, token: jar[salt] }))
    ?.shopesSession;
  assert.ok(migrated);
  assert.equal(
    (await call("/api/auth/session")).json().shopesSession,
    migrated,
  );
  assert.equal((await call("/api/meta")).json().connected, false);
  const legacy = new URL((await call("/api/meta", "connect")).json().url);
  const result = await call(
    "/api/meta?code=mock&state=" +
      encodeURIComponent(legacy.searchParams.get("state")),
  );
  assert.equal(result.location, origin + "/dashboard?meta=connected#meta");
  assert.equal((await call("/api/meta")).json().connected, true);
  jar = {
    [salt]: await encode({
      salt,
      secret,
      token: {
        name: "Test",
        sub: "123",
        shopesSession: "test-google",
        loginProvider: "google",
      },
    }),
  };
  assert.equal(
    (await call("/api/meta", "connect", null, "https://other.example")).status,
    403,
  );
  const rejected = await call("/api/meta", "connect");
  assert.equal(rejected.status, 200);
  assert.match(
    (await call("/api/meta?code=mock&state=wrong")).location,
    /meta=cancelled/,
  );
  assert.equal((await call("/api/meta")).json().connected, false);
  const connect = new URL((await call("/api/meta", "connect")).json().url);
  assert.equal(connect.searchParams.get("redirect_uri"), origin + "/api/meta");
  const callback = await call(
    "/api/meta?code=mock&state=" +
      encodeURIComponent(connect.searchParams.get("state")),
  );
  assert.equal(callback.location, origin + "/dashboard?meta=connected#meta");
  assert.equal(
    (await call("/api/auth/session")).json().loginProvider,
    "google",
  );
  assert.equal((await call("/api/meta", "lookup")).json().name, "Test");
  assert.equal((await call("/api/meta", "scan")).json().rows.length, 10);
  assert.match(
    (
      await call(
        "/api/meta?code=mock&state=" +
          encodeURIComponent(connect.searchParams.get("state")),
      )
    ).location,
    /meta=cancelled/,
  );
  console.log("Meta integration checks passed");
} finally {
  server.kill();
}
