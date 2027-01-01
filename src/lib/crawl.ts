import type { AuditRow } from "./workspace";
export function internal(raw: string, base: string) {
  try {
    const u = new URL(raw.trim().replaceAll("&amp;", "&"), base);
    if (
      !/^https?:$/.test(u.protocol) ||
      !raw.trim() ||
      u.origin !== new URL(base).origin ||
      u.username ||
      u.password ||
      u.search ||
      u.href.length > 2048 ||
      /\.(?:css|js|avif|png|gif|jpe?g|webp|svg|pdf|zip|mp[34]|woff2?|gz)$/i.test(
        u.pathname,
      ) ||
      /\/(?:logout|signout|cart|checkout|admin|wp-admin|api|account)(?:\/|$)/i.test(
        u.pathname,
      )
    )
      return "";
    u.hash = "";
    return u.href;
  } catch {
    return "";
  }
}
export function sitemap(xml: string, base: string) {
  const links = new Set<string>();
  for (const m of xml.matchAll(/<loc\b[^>]*>\s*([^<]+)<\/loc\s*>/gi)) {
    const u = internal(m[1], base);
    if (u) links.add(u);
    if (links.size === 300) break;
  }
  return { index: /<sitemapindex\b/i.test(xml), links: [...links] };
}
export function rules(txt: string) {
  let agents: string[] = [],
    started = false;
  const groups: { agents: string[]; deny: string[] }[] = [],
    maps: string[] = [];
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.split("#")[0],
      i = line.indexOf(":");
    if (i < 0) continue;
    const key = line.slice(0, i).trim().toLowerCase(),
      val = line.slice(i + 1).trim();
    if (key === "sitemap") {
      maps.push(val);
      continue;
    }
    if (key === "user-agent") {
      if (started || !agents.length) {
        agents = [];
        groups.push({ agents, deny: [] });
        started = false;
      }
      agents.push(val.toLowerCase());
    } else if (agents.length && (key === "disallow" || key === "allow")) {
      started = true;
      if (val.startsWith("/"))
        groups[groups.length - 1].deny.push((key === "allow" ? "+" : "") + val);
    }
  }
  const specific = groups.filter((g) =>
    g.agents.includes("shopestechnicalaudit"),
  );
  const chosen = specific.length
    ? specific
    : groups.filter((g) => g.agents.includes("*"));
  return { maps: maps.slice(0, 4), deny: chosen.flatMap((g) => g.deny) };
}
export function permitted(url: string, deny: string[]) {
  const path = new URL(url).pathname;
  let best = -1,
    allowed = true;
  for (const directive of deny) {
    const allow = directive.startsWith("+");
    const pattern = allow ? directive.slice(1) : directive;
    const exact = pattern.endsWith("$");
    const chunks = (exact ? pattern.slice(0, -1) : pattern).split("*");
    const first = chunks.shift()!;
    if (!path.startsWith(first)) continue;
    let cursor = first.length;
    const end = exact && chunks.length ? chunks.pop()! : "";
    if (exact && !path.endsWith(end)) continue;
    let match = true;
    for (const part of chunks) {
      if (!part) continue;
      const pos = path.indexOf(part, cursor);
      if (pos < 0) {
        match = false;
        break;
      }
      cursor = pos + part.length;
    }
    if (
      !match ||
      cursor > path.length - end.length ||
      (exact && !pattern.includes("*") && path !== first)
    )
      continue;
    const weight = pattern.length;
    if (weight > best || (weight === best && allow)) {
      best = weight;
      allowed = allow;
    }
  }
  return allowed;
}
export function duplicates(rows: AuditRow[]) {
  const fields = ["title", "description"] as const;
  const counts = {
    title: new Map<string, number>(),
    description: new Map<string, number>(),
  };
  for (const row of rows)
    if (row.status === 200)
      for (const key of fields) {
        const value = row[key].trim().toLowerCase();
        if (value) counts[key].set(value, (counts[key].get(value) || 0) + 1);
      }
  return rows.map((row) => {
    const repeats = fields.filter(
      (key) =>
        row.status === 200 &&
        (counts[key].get(row[key].trim().toLowerCase()) || 0) > 1,
    );
    return {
      ...row,
      warnings: row.warnings + repeats.length,
      issues: [row.issues, ...repeats.map((key) => "Duplicate " + key)]
        .filter(Boolean)
        .join(", ")
        .slice(0, 500),
    };
  });
}
