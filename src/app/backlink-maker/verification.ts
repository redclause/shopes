export type BacklinkEvidence = {
  anchorText: string;
  href: string;
  resolvedUrl: string;
  rel: string[];
  isNofollow: boolean;
};

function decodeHtml(value: string) {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#x2f;/gi, "/")
    .replace(/&#47;/g, "/")
    .replace(/&#x([\da-f]{1,6});/gi, (_, code: string) =>
      String.fromCodePoint(Math.min(0x10ffff, Number.parseInt(code, 16))),
    )
    .replace(/&#(\d+);/g, (_, code: string) =>
      String.fromCodePoint(Math.min(0x10ffff, Number.parseInt(code, 10))),
    );
}

function attribute(tag: string, name: string): string | null {
  for (const m of tag.matchAll(
    /\s+([^\s"'<>/=]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g,
  )) {
    if (m[1].toLowerCase() === name)
      return decodeHtml(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return null;
}

export function comparableUrl(value: string, base?: string): string | null {
  try {
    const url = base ? new URL(value, base) : new URL(value);
    if (url.username || url.password) return null;
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    url.hash = "";
    url.hostname = url.hostname.toLowerCase();
    if (
      (url.protocol === "https:" && url.port === "443") ||
      (url.protocol === "http:" && url.port === "80")
    )
      url.port = "";
    if (url.pathname.length > 1)
      url.pathname = url.pathname.replace(/\/+$/, "");
    return url.toString();
  } catch {
    return null;
  }
}

export function domain(value: string) {
  const raw = value.trim();
  if (!raw || raw.length > 2048) throw Error("Enter a valid store domain.");
  const url = new URL(raw.includes("://") ? raw : "https://" + raw);
  if (
    !/^https?:$/.test(url.protocol) ||
    url.username ||
    url.password ||
    !url.hostname.includes(".")
  )
    throw Error("Enter a valid store domain.");
  return url.hostname.replace(/^www\./, "").replace(/\.$/, "");
}
function* anchors(html: string, pageUrl: string): Generator<BacklinkEvidence> {
  const source = html.replace(
    /<!--[\s\S]*?-->|<(script|style|template|textarea|title)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
    " ",
  );
  const baseTag = source.match(/<base\s[^>]*>/i)?.[0];
  let base = pageUrl;
  if (baseTag) {
    const href = attribute(baseTag, "href");
    if (href && comparableUrl(href, pageUrl))
      base = new URL(href, pageUrl).href;
  }
  for (const match of source.matchAll(/<a\s(?:[^"'>]|"[^"]*"|'[^']*')*>/gi)) {
    const tag = match[0];
    const href = attribute(tag, "href");
    if (!href || href.length > 2048) continue;
    if (!comparableUrl(href, base)) continue;
    const resolvedUrl = new URL(href, base).href;
    const rel = (attribute(tag, "rel") || "")
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    const start = match.index! + tag.length;
    const inner = source
      .slice(start, start + 2000)
      .split(/<\/a\s*>|<a\s/i, 1)[0];
    const text = inner
      .replace(/<img\b[^>]*>/gi, (t) => attribute(t, "alt") || "")
      .replace(/<[^>]*>/g, " ");
    const anchorText = decodeHtml(text)
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 500);
    yield {
      href,
      resolvedUrl,
      rel,
      anchorText,
      isNofollow: rel.some((t) => ["nofollow", "ugc", "sponsored"].includes(t)),
    };
  }
}
export function extractBacklinkEvidence(
  html: string,
  pageUrl: string,
  targetUrl: string,
) {
  const expected = comparableUrl(targetUrl);
  if (expected)
    for (const link of anchors(html, pageUrl))
      if (comparableUrl(link.resolvedUrl) === expected)
        return { ...link, resolvedUrl: expected };
  return null;
}
export function discover(html: string, pageUrl: string, domains: string[]) {
  const page = new URL(pageUrl),
    own = domain(pageUrl);
  const hits = new Map<string, BacklinkEvidence & { host: string }>();
  const links = new Set<string>();
  for (const entry of anchors(html, pageUrl)) {
    const url = new URL(entry.resolvedUrl);
    if (url.origin === page.origin && links.size < 100)
      links.add(entry.resolvedUrl);
    const host = url.hostname.replace(/^www\./, "").replace(/\.$/, "");
    if (host === own || !domains.includes(host) || hits.has(host)) continue;
    hits.set(host, { ...entry, host });
  }
  return { hits: [...hits.values()], links: [...links] };
}
export function extractCanonicalUrl(
  html: string,
  pageUrl: string,
): string | null {
  const source = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ");
  const links = source.match(/<link\b[^>]*>/gi) ?? [];
  for (const tag of links) {
    const rel = (attribute(tag, "rel") ?? "").toLowerCase().split(/\s+/);
    if (!rel.includes("canonical")) continue;
    const href = attribute(tag, "href");
    if (!href) continue;
    return comparableUrl(href, pageUrl);
  }
  return null;
}
