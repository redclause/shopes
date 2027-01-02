import type { QueryRow } from "./workspace";
export type Listing = {
  url: string;
  title: string;
  availability: string;
  price: number | null;
  currency: string;
  issues: number;
};
export function comparable(current: string, previous: string) {
  const [a, , b, c] = current.split(" "),
    [x, , y, z] = previous.split(" ");
  return (
    c === z &&
    y < a &&
    Date.parse(b) - Date.parse(a) === Date.parse(y) - Date.parse(x)
  );
}
const words = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .normalize("NFKC")
      .split(/[^\p{L}\p{N}]+/u)
      .filter(
        (w) =>
          w.length > 1 &&
          ![
            "the",
            "and",
            "for",
            "with",
            "from",
            "how",
            "to",
            "of",
            "in",
            "on",
          ].includes(w),
      ),
  );
export function actions(
  current: QueryRow[],
  previous: QueryRow[],
  products: Listing[],
  health: number[],
  missing: number,
) {
  const tasks: {
    priority: string;
    area: string;
    subject: string;
    evidence: string;
    next: string;
    href: string;
  }[] = [];
  function add(
    priority: string,
    area: string,
    subject: string,
    evidence: string,
    next: string,
    href: string,
  ) {
    tasks.push({ priority, area, subject, evidence, next, href });
  }
  const prior = new Map(previous.map((x) => [x.query, x]));
  const latest = new Map<string, Listing>(),
    older = new Map<string, Listing>();
  for (const p of products) {
    if (!latest.has(p.url)) latest.set(p.url, p);
    else if (!older.has(p.url)) older.set(p.url, p);
  }
  const titles = [...latest.values()].map((p) => ({
    p,
    terms: words(p.title),
  }));
  for (const q of current) {
    const last = prior.get(q.query);
    if (last && q.clicks < last.clicks)
      add(
        "High",
        "Click recovery",
        q.query,
        last.clicks + " → " + q.clicks + " clicks",
        "Compare ranking pages",
        "/dashboard#search",
      );
    else if (
      q.impressions &&
      q.position != null &&
      q.position > 10 &&
      q.position <= 20
    )
      add(
        "Medium",
        "Near top 10",
        q.query,
        q.impressions + " impressions · #" + q.position.toFixed(1),
        "Review the landing page",
        "/dashboard#search",
      );
    else if (
      q.impressions &&
      q.clicks === 0 &&
      q.position != null &&
      q.position <= 10
    )
      add(
        "Medium",
        "No clicks",
        q.query,
        q.impressions + " impressions · 0 clicks",
        "Review the snippet",
        "/ai-small",
      );
    const terms = [...words(q.query)];
    if (terms.length < 2 || !q.impressions) continue;
    const hits = titles.filter((t) => terms.every((w) => t.terms.has(w)));
    if (hits.length > 1)
      add(
        "Review",
        "Listing overlap",
        q.query,
        hits.length + " matching titles",
        "Check which pages rank",
        "/dashboard#search",
      );
    for (const { p } of hits)
      if (
        /outofstock|soldout|unavailable/.test(
          p.availability.toLowerCase().replace(/[\s_-]/g, ""),
        )
      )
        add(
          "High",
          "Stock risk",
          p.title,
          q.query + " · " + q.impressions + " impressions · " + p.availability,
          "Check alternatives",
          p.url,
        );
  }
  for (const p of latest.values()) {
    const last = older.get(p.url);
    if (p.issues > 0)
      add(
        "Medium",
        "Product",
        p.title || p.url,
        p.issues + " findings",
        "Inspect the listing",
        "/product-intelligence",
      );
    if (
      last &&
      p.currency &&
      p.currency === last.currency &&
      p.price != null &&
      last.price != null &&
      last.price !== p.price
    )
      add(
        "Review",
        "Price change",
        p.title || p.url,
        p.currency + " " + last.price + " → " + p.price,
        "Check price and markup",
        p.url,
      );
    if (
      last &&
      p.availability &&
      last.availability &&
      last.availability !== p.availability
    )
      add(
        "Review",
        "Availability",
        p.title || p.url,
        last.availability + " → " + p.availability,
        "Check stock",
        p.url,
      );
  }
  if (health.length > 1 && health[0] < health[1])
    add(
      "High",
      "Technical",
      "Health score fell",
      health[1] + " → " + health[0],
      "Review audits",
      "/dashboard#projects",
    );
  if (missing)
    add(
      "High",
      "Link recovery",
      "Previously verified links",
      missing + " missing on recheck",
      "Review sources",
      "/dashboard#history",
    );
  return tasks.sort(
    (a, b) =>
      ["High", "Medium", "Review"].indexOf(a.priority) -
      ["High", "Medium", "Review"].indexOf(b.priority),
  );
}
export function citations(text: string) {
  const hosts = new Map<string, number>();
  for (const block of text.split(/^---\s*$/m)) {
    const seen = new Set<string>();
    for (const [v] of block.matchAll(/https?:\/\/[^\s<>()"\]]+/gi))
      try {
        const h = new URL(v).hostname.replace(/^www\./, "").replace(/\.$/, "");
        if (h) seen.add(h);
      } catch {}
    for (const h of seen) hosts.set(h, (hosts.get(h) || 0) + 1);
  }
  return [...hosts].sort((a, b) => b[1] - a[1]);
}
