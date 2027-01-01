import { encode, decode } from "next-auth/jwt";
export type Service = "ads" | "search";
export const permissions = {
  ads: "https://www.googleapis.com/auth/adwords",
  search: "https://www.googleapis.com/auth/webmasters.readonly",
};
type Stored = { sealed: string; expires: number };
export type DB = {
  prepare: (q: string) => {
    bind: (...args: unknown[]) => {
      first: () => Promise<Stored | null>;
      run: () => Promise<{ meta: { changes: number } }>;
    };
  };
};
export async function connectionDB(): Promise<DB> {
  // @ts-ignore Provided by Cloudflare Workers
  const { env } = await import(/* webpackIgnore: true */ "cloudflare:workers");
  return env.SHOPES_DB;
}
export async function limit(
  db: DB,
  owner: string,
  service: string,
  cap: number,
) {
  const minute = Math.floor(Date.now() / 60000);
  const result = await db
    .prepare(
      "INSERT INTO service_limits(owner,service,minute,uses) VALUES(?,?,?,1) ON CONFLICT(owner,service) DO UPDATE SET uses=CASE WHEN minute=excluded.minute THEN uses+1 ELSE 1 END,minute=excluded.minute WHERE minute<>excluded.minute OR uses<?",
    )
    .bind(owner, service, minute, cap)
    .run();
  return !!result.meta.changes;
}
export function connection(db: DB, owner: string, service: Service) {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  const client_id = (
    process.env.GOOGLE_CLIENT_ID_RUNTIME || process.env.GOOGLE_CLIENT_ID
  )?.trim();
  const client_secret = (
    process.env.CLIENT_SECRET_ID_GOOGLE ||
    process.env.GOOGLE_CLIENT_SECRET_ID ||
    process.env.GOOGLE_CLIENT_SECRET
  )?.trim();
  if (
    !secret ||
    !client_id ||
    !client_secret ||
    !owner ||
    !Object.hasOwn(permissions, service)
  )
    throw Error("Configuration");
  const salt =
    "shopes:integration:v1:" + owner + ":" + service + ":" + client_id;
  const statement = (q: string, ...args: unknown[]) =>
    db.prepare(q).bind(owner, service, ...args);
  const read = () =>
    statement(
      "SELECT sealed,expires FROM integrations WHERE owner=? AND service=?",
    ).first();
  const remove = async () => {
    await statement(
      "DELETE FROM integrations WHERE owner=? AND service=?",
    ).run();
  };
  async function exchange(
    fields: Record<string, string>,
    existing?: Stored,
    refresh?: string,
  ) {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
      body: new URLSearchParams({
        client_id: client_id!,
        client_secret: client_secret!,
        ...fields,
      }),
    });
    const data = await response.json();
    if (!response.ok || !data.access_token) {
      if (existing && data.error !== "invalid_grant") throw Error("Retry");
      if (existing && data.error === "invalid_grant")
        await statement(
          "DELETE FROM integrations WHERE owner=? AND service=? AND sealed=?",
          existing.sealed,
        ).run();
      throw Error("Reconnect");
    }
    if (
      (!existing || data.scope) &&
      !String(data.scope).split(" ").includes(permissions[service])
    )
      throw Error("Permission");
    const key = data.refresh_token || refresh;
    if (!key) throw Error("Consent");
    const expires = existing?.expires ?? Date.now() + 180 * 86400000;
    const sealed = await encode({
      secret: secret!,
      salt,
      maxAge: Math.max(1, Math.floor((expires - Date.now()) / 1000)),
      token: {
        refresh: key,
        access: data.access_token,
        until: Date.now() + (Number(data.expires_in) - 120) * 1000,
      },
    });
    if (existing) {
      const r = await db
        .prepare(
          "UPDATE integrations SET sealed=? WHERE owner=? AND service=? AND sealed=?",
        )
        .bind(sealed, owner, service, existing.sealed)
        .run();
      if (!r.meta.changes) return await get(false);
    } else
      await statement(
        "INSERT INTO integrations(owner,service,sealed,expires) VALUES(?,?,?,?) ON CONFLICT(owner,service) DO UPDATE SET sealed=excluded.sealed,expires=excluded.expires",
        sealed,
        expires,
      ).run();
    return String(data.access_token);
  }
  async function get(allowRefresh = true): Promise<string> {
    const existing = await read();
    if (!existing || existing.expires <= Date.now()) throw Error("Reconnect");
    const saved = await decode({
      secret: secret!,
      salt,
      token: existing.sealed,
    });
    if (typeof saved?.access !== "string" || typeof saved.refresh !== "string")
      throw Error("Reconnect");
    if (Number(saved.until) > Date.now()) return saved.access;
    if (!allowRefresh) throw Error("Retry");
    return exchange(
      { refresh_token: saved.refresh, grant_type: "refresh_token" },
      existing,
      saved.refresh,
    );
  }
  return {
    remove,
    get,
    connect: (code: string, origin: string) =>
      exchange({
        grant_type: "authorization_code",
        redirect_uri: origin,
        code,
      }),
    active: async () => {
      const entry = await read();
      if (!entry) return false;
      if (entry.expires <= Date.now()) {
        await statement(
          "DELETE FROM integrations WHERE owner=? AND service=? AND sealed=?",
          entry.sealed,
        ).run();
        return false;
      }
      return true;
    },
  };
}
