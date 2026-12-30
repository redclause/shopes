import { encode, decode } from "next-auth/jwt";

export const metaCookie = "__Host-shopes-meta";
export const flowCookie = "__Host-shopes-meta-flow";
export const cookieOptions = {
  path: "/",
  secure: true,
  httpOnly: true,
  sameSite: "lax" as const,
};
export const permissions =
  "public_profile,business_management,catalog_management";
export function metaConfig() {
  const {
    SHOPES_META_ENABLED,
    META_APP_ID,
    META_APP_SECRET,
    META_LOGIN_CONFIG_ID,
    AUTH_SECRET,
    NEXTAUTH_SECRET,
  } = process.env;
  const secret = AUTH_SECRET || NEXTAUTH_SECRET;
  if (
    SHOPES_META_ENABLED !== "true" ||
    !META_APP_ID ||
    !/^\d+$/.test(META_APP_ID) ||
    !META_APP_SECRET ||
    !secret ||
    (META_LOGIN_CONFIG_ID && !/^\d+$/.test(META_LOGIN_CONFIG_ID))
  )
    return null;
  const params: Record<string, string> = { scope: permissions };
  if (META_LOGIN_CONFIG_ID) params.config_id = META_LOGIN_CONFIG_ID;
  return { id: META_APP_ID, appSecret: META_APP_SECRET, secret, params };
}
export async function seal(
  salt: string,
  session: string,
  value: string,
  seconds: number,
) {
  const secret = metaConfig()?.secret;
  if (!secret || !session || !value || !Number.isFinite(seconds) || seconds < 1)
    throw Error("Invalid connection");
  const maxAge = Math.min(3600, Math.floor(seconds));
  const token = await encode({
    salt,
    secret,
    maxAge,
    token: { session, value, until: Date.now() + maxAge * 1000 },
  });
  if (token.length > 3800) throw Error("Connection too large");
  return { name: salt, value: token, ...cookieOptions, maxAge };
}
export async function open(salt: string, session: string, token?: string) {
  const secret = metaConfig()?.secret;
  if (!secret || !session || !token) return;
  try {
    const data = await decode({ salt, secret, token });
    if (
      data?.session === session &&
      typeof data.until === "number" &&
      data.until > Date.now() &&
      typeof data.value === "string"
    )
      return data.value;
  } catch {
    return;
  }
}
export function sessionKey(session: unknown) {
  const key = (session as { shopesSession?: unknown } | null)?.shopesSession;
  return typeof key === "string" ? key : "";
}
