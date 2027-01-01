import { connectionDB } from "../../../lib/connections";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "../../../../auth";
import {
  sessionKey,
  metaConfig,
  metaCookie,
  flowCookie,
  cookieOptions,
  open,
  seal,
} from "../../../lib/meta-session";
import {
  findCatalogs,
  selectedCatalogs,
  checkCatalog,
  exchangeCode,
  listAssets,
  scanMeta,
} from "../../../lib/meta-catalog";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
};
const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers });
const callback = (origin: string) => new URL("/api/meta", origin).href;
function onSite(req: NextRequest, origin: string) {
  return req.headers.get("host")?.toLowerCase() === new URL(origin).host;
}
export async function GET(req: NextRequest) {
  const config = metaConfig();
  if (!config || !onSite(req, config.origin))
    return json({ message: "Unavailable." }, 403);
  const origin = config.origin;
  const key = sessionKey(await auth());
  const query = req.nextUrl.searchParams;
  if (!query.size) {
    const token =
      config &&
      key &&
      (await open(metaCookie, key, req.cookies.get(metaCookie)?.value));
    return json({ enabled: !!config, signedIn: !!key, connected: !!token });
  }
  function finish(status: string) {
    const res = NextResponse.redirect(
      new URL("/dashboard?meta=" + status + "#meta", origin),
      { status: 303, headers },
    );
    res.cookies.set(flowCookie, "", { ...cookieOptions, maxAge: 0 });
    return res;
  }
  const state = await open(flowCookie, key, req.cookies.get(flowCookie)?.value);
  const code = query.get("code");
  if (
    !config ||
    !state ||
    state !== query.get("state") ||
    !code ||
    query.has("error")
  )
    return finish("cancelled");
  try {
    const { token, ttl } = await exchangeCode(
      code,
      callback(config.origin),
      config.id,
      config.appSecret,
    );
    const res = finish("connected");
    res.cookies.set(await seal(metaCookie, key, token, ttl));
    return res;
  } catch {
    return finish("failed");
  }
}
export async function POST(req: NextRequest) {
  const config = metaConfig();
  if (
    !config ||
    !onSite(req, config.origin) ||
    req.headers.get("origin") !== config.origin
  )
    return json({ message: "Unavailable." }, 403);
  const session = await auth();
  const key = sessionKey(session);
  const owner = (session as { workspace?: string } | null)?.workspace;
  async function remember(id: string) {
    if (!owner) return;
    try {
      const db = await connectionDB();
      if (id)
        await db
          .prepare(
            "INSERT INTO catalog_preferences(owner,catalog) VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET catalog=excluded.catalog",
          )
          .bind(owner, id)
          .run();
      else
        await db
          .prepare("DELETE FROM catalog_preferences WHERE owner=?")
          .bind(owner)
          .run();
    } catch {
      /* Catalog checks remain usable without workspace storage. */
    }
  }
  if (!key) return json({ message: "Sign in to Shopes again." }, 401);
  const action = req.headers.get("x-shopes-meta");
  if (action === "connect") {
    const state = crypto.randomUUID();
    const url = new URL("https://www.facebook.com/v25.0/dialog/oauth");
    url.search = new URLSearchParams({
      client_id: config.id,
      redirect_uri: callback(config.origin),
      response_type: "code",
      ...config.params,
      state,
    }).toString();
    const res = json({ url: url.href });
    res.cookies.set(await seal(flowCookie, key, state, 600));
    return res;
  }
  if (action === "disconnect") {
    await remember("");
    const res = json({ connected: false });
    for (const name of [metaCookie, flowCookie])
      res.cookies.set(name, "", { ...cookieOptions, maxAge: 0 });
    return res;
  }
  const token = await open(metaCookie, key, req.cookies.get(metaCookie)?.value);
  if (!token) return json({ message: "Connect Facebook again." }, 401);
  const business = req.headers.get("x-shopes-business") || "";
  try {
    const id = req.headers.get("x-shopes-catalog") || "";
    if (action === "discover") {
      const data = await findCatalogs(token);
      if ("denied" in data && data.denied) return json(data);
      const match = "match" in data ? data.match : undefined;
      if (owner) {
        try {
          const db = await connectionDB();
          const last = (await db
            .prepare("SELECT catalog FROM catalog_preferences WHERE owner=?")
            .bind(owner)
            .first()) as unknown as { catalog: string } | null;
          if (last?.catalog) {
            if (match?.catalogs.some((c) => c.id === last.catalog))
              return json({ ...data, preferred: last.catalog });
            if (!match?.catalogs.length) {
              const verified = await checkCatalog(token, last.catalog);
              return json({
                ...data,
                match: { id: "", catalogs: [verified] },
                preferred: verified.id,
                restored: true,
              });
            }
          }
        } catch {
          /* Never disclose an unverified ID. */
        }
      }
      if (!match?.catalogs.length) {
        const selected = await selectedCatalogs(token, config.id, config.appSecret).catch(() => null);
        if (selected?.catalogs.length) {
          const catalogs = selected.catalogs;
          if (catalogs.length === 1) await remember(catalogs[0].id);
          return json({...data, match: {id: "", catalogs}, partial: selected.partial});
        }
      }
      if (match?.catalogs.length === 1) await remember(match.catalogs[0].id);
      return json(data);
    }
    if (action === "lookup") {
      const info = await checkCatalog(token, id);
      await remember(info.id);
      return json(info);
    }
    if (action === "catalogs") return json(await listAssets(token, business));
    if (action === "scan") {
      const response = await scanMeta(token, business, id);
      if (response.ok) await remember(id);
      return response;
    }
    return json({ message: "Unknown action." }, 400);
  } catch {
    return json(
      {
        message:
          "Cannot read this selection. Check Meta permissions or reconnect Facebook.",
      },
      502,
    );
  }
}
