export type Project = {
  id: string;
  name: string;
  origin: string;
  market: string;
  language: string;
  score: number | null;
  keywords: number | null;
  audited: number | null;
};
export type AuditRow = {
  url: string;
  status: number;
  title: string;
  description: string;
  errors: number;
  warnings: number;
  passed: number;
  issues: string;
  from: string;
};
export type QueryRow = {
  query: string;
  position: number | null;
  impressions: number;
  clicks: number;
};
export type Snapshot = {
  id: string;
  saved: number;
  kind: "audit" | "search";
  rows: number;
  score: number | null;
  payload: string;
};
export function score(rows: AuditRow[]) {
  const total = rows.reduce((n, r) => n + r.passed + r.errors + r.warnings, 0);
  return total
    ? Math.round((100 * rows.reduce((n, r) => n + r.passed, 0)) / total)
    : null;
}
export function projectUrl(raw: string) {
  const u = new URL(raw.includes("://") ? raw : "https://" + raw);
  if (
    !/^https?:$/.test(u.protocol) ||
    u.username ||
    u.password ||
    !u.hostname.includes(".") ||
    u.port
  )
    throw Error("Enter a store domain.");
  return u.origin;
}
export function matches(origin: string, property: string) {
  try {
    const u = new URL(origin);
    if (property.startsWith("sc-domain:")) {
      const host = property.slice(10).toLowerCase();
      return u.hostname === host || u.hostname.endsWith("." + host);
    }
    return new URL(property).origin === u.origin;
  } catch {
    return false;
  }
}
function count(x: unknown) {
  if (typeof x !== "number" || !Number.isSafeInteger(x) || x < 0) throw Error();
  return x;
}
function str(x: unknown, max: number) {
  if (typeof x !== "string" || x.length > max) throw Error();
  return x;
}
function path(x: unknown, origin: string) {
  const u = new URL(str(x, 2048));
  if (u.origin !== origin || u.username || u.password || u.search || u.hash)
    throw Error();
  return u.href;
}
export function clean(kind: string, data: unknown, origin: string) {
  if (
    !data ||
    typeof data !== "object" ||
    !("items" in data) ||
    !Array.isArray(data.items) ||
    !data.items.length
  )
    throw Error();
  if (kind === "audit" && data.items.length <= 100) {
    const items: AuditRow[] = data.items.map((r) => ({
      url: path(r.url, origin),
      from: r.from ? path(r.from, origin) : "",
      status: count(r.status),
      title: str(r.title, 180),
      description: str(r.description, 180),
      passed: count(r.passed),
      errors: count(r.errors),
      warnings: count(r.warnings),
      issues: str(r.issues, 500),
    }));
    return { items, score: score(items) };
  }
  if (
    kind === "search" &&
    data.items.length <= 100 &&
    "property" in data &&
    "period" in data
  ) {
    const property = str(data.property, 512),
      period = str(data.period, 32);
    if (
      !matches(origin, property) ||
      !/^\d{4}-\d\d-\d\d – \d{4}-\d\d-\d\d( [a-z]{3})?$/.test(period)
    )
      throw Error();
    const items: QueryRow[] = data.items.map((r) => {
      const { position } = r;
      if (
        position !== null &&
        (typeof position !== "number" ||
          !Number.isFinite(position) ||
          position <= 0)
      )
        throw Error();
      if (count(r.clicks) > count(r.impressions)) throw Error();
      return {
        query: str(r.query, 512),
        position,
        impressions: r.impressions,
        clicks: r.clicks,
      };
    });
    return { items, property, period, score: null };
  }
  throw Error();
}
