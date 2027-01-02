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
export function observation(kind: string, input: unknown, origin: string) {
  if (!input || typeof input !== "object") throw Error();
  const data = input as Record<string, unknown>;
  if (
    kind === "list" &&
    Array.isArray(data.keywords) &&
    data.keywords.length &&
    data.keywords.length <= 250
  ) {
    const name = str(data.name, 80).trim();
    if (!name) throw Error();
    return {
      name,
      keywords: [...new Set(data.keywords.map((v) => str(v, 512)))],
    };
  }
  if (kind === "product") {
    const price = data.price;
    if (
      price !== null &&
      (typeof price !== "number" || !Number.isFinite(price) || price < 0)
    )
      throw Error();
    return {
      url: path(data.url, origin),
      price,
      currency: str(data.currency, 8),
      availability: str(data.availability, 90),
      issues: count(data.issues),
      score: count(data.score),
      title: str(data.title, 500),
    };
  }
  if (
    kind === "links" &&
    Array.isArray(data.pages) &&
    data.pages.length &&
    data.pages.length <= 25
  ) {
    const host = (u: URL) => u.hostname.replace(/^www\./, "");
    const target = host(new URL(origin));
    return {
      pages: data.pages.map((r) => {
        const a = new URL(str(r.source, 2048));
        if (
          !/^https?:$/.test(a.protocol) ||
          a.username ||
          a.password ||
          host(a) === target ||
          a.search
        )
          throw Error();
        const b = r.url ? new URL(str(r.url, 2048)) : null;
        if (
          b &&
          (!/^https?:$/.test(b.protocol) ||
            b.username ||
            b.password ||
            host(b) !== target)
        )
          throw Error();
        return {
          source: a.origin + a.pathname,
          url: b ? b.origin + b.pathname : "",
          anchor: str(r.anchor, 500),
          rel: str(r.rel, 128),
        };
      }),
    };
  }
  throw Error();
}

// A parent domain covers other stores too. Never silently substitute it
// or a path-specific property for the project's own site.
export function projectProperty(origin: string, sites: string[]) {
  let target: URL;
  try {
    target = new URL(origin);
  } catch {
    return undefined;
  }
  const exact = sites.find(
    (site) => site.toLowerCase() === "sc-domain:" + target.hostname,
  );
  return exact ?? sites.find((site) => {
    if (!/^https?:\/\//i.test(site)) return false;
    try {
      return new URL(site).href === target.origin + "/";
    } catch {
      return false;
    }
  });
}
