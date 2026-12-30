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
  discover,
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
const callback = (req: NextRequest) => new URL("/api/meta", req.url).href;
export async function GET(req: NextRequest) {
  const config = metaConfig();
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
      new URL("/dashboard?meta=" + status + "#meta", req.url),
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
      callback(req),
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
    req.headers.get("origin") !== req.nextUrl.origin ||
    req.nextUrl.protocol !== "https:"
  )
    return json({ message: "Unavailable." }, 403);
  const key = sessionKey(await auth());
  if (!key) return json({ message: "Sign in to Shopes again." }, 401);
  const action = req.headers.get("x-shopes-meta");
  if (action === "connect") {
    const state = crypto.randomUUID();
    const url = new URL("https://www.facebook.com/v25.0/dialog/oauth");
    url.search = new URLSearchParams({
      client_id: config.id,
      redirect_uri: callback(req),
      response_type: "code",
      ...config.params,
      state,
    }).toString();
    const res = json({ url: url.href });
    res.cookies.set(await seal(flowCookie, key, state, 600));
    return res;
  }
  if (action === "disconnect") {
    const res = json({ connected: false });
    for (const name of [metaCookie, flowCookie])
      res.cookies.set(name, "", { ...cookieOptions, maxAge: 0 });
    return res;
  }
  const token = await open(metaCookie, key, req.cookies.get(metaCookie)?.value);
  if (!token) return json({ message: "Connect Facebook again." }, 401);
  const business = req.headers.get("x-shopes-business") || "";
  try {
    if (action === "discover") return json(await discover(token));
    if (action === "catalogs") return json(await listAssets(token, business));
    if (action === "scan")
      return await scanMeta(
        token,
        business,
        req.headers.get("x-shopes-catalog") || "",
      );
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
