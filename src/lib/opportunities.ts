import type { AuditRow } from "./workspace";
const norm = (s: string) =>
  s.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");
const ignored = new Set(
  "with the and for this you from your our are buy what shop about online free page home website best how new sale products store და რომ არის როგორ".split(
    " ",
  ),
);
export function terms(text: string) {
  return [
    ...new Set(
      (norm(text).match(/[\p{L}\p{N}\p{M}]{2,50}/gu) || []).filter(
        (x) => !ignored.has(x),
      ),
    ),
  ];
}
export function groupIdeas(
  ideas: { keyword: string; volume: number | null }[],
  seed: string,
) {
  const base = new Set(terms(seed));
  const values = ideas.map((i) => ({
    ...i,
    tokens: terms(i.keyword).filter((t) => !base.has(t)),
  }));
  const count = new Map<string, number>();
  for (const v of values)
    for (const t of v.tokens) count.set(t, (count.get(t) || 0) + 1);
  const grouped = new Map<string, typeof values>();
  for (const v of values) {
    const common =
      v.tokens
        .filter((t) => count.get(t)! > 1)
        .sort(
          (a, b) => count.get(b)! - count.get(a)! || a.localeCompare(b),
        )[0] || "Other phrases";
    const cluster = grouped.get(common) || [];
    cluster.push(v);
    grouped.set(common, cluster);
  }
  return [...grouped]
    .map(([name, items]) => {
      const ranked = items
        .slice()
        .sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1));
      return {
        name,
        keywords: ranked.map((i) => i.keyword),
        volume: items.every((i) => i.volume == null)
          ? null
          : items.reduce((n, i) => n + (i.volume ?? 0), 0),
      };
    })
    .sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1));
}
const lines = (input: string) =>
  [...new Set(input.split(/\r?\n/).map(norm).filter(Boolean))].slice(0, 1000);
export function gap(own: string, current: string, previous: string) {
  const mine = new Set(lines(own)),
    now = new Set(lines(current)),
    past = new Set(lines(previous));
  return [...new Set([...now, ...past])].map((keyword) => ({
    keyword,
    coverage: !mine.size
      ? "Uncompared"
      : mine.has(keyword)
        ? "Shared"
        : now.has(keyword)
          ? "Gap"
          : "Outside both",
    change:
      !past.size || !now.size
        ? "No comparison"
        : !now.has(keyword)
          ? "Lost"
          : !past.has(keyword)
            ? "New"
            : "Retained",
  }));
}
export function internalIdeas(
  rows: AuditRow[],
  outgoing: Map<string, Set<string>>,
) {
  const pages = rows
    .filter((r) => r.status === 200 && r.title)
    .map((r) => ({
      ...r,
      words: terms(r.title + " " + r.description),
      titleWords: terms(r.title),
    }));
  const count = new Map<string, number>();
  for (const p of pages)
    for (const t of p.titleWords) count.set(t, (count.get(t) || 0) + 1);
  return pages.flatMap((source) => {
    const edges = outgoing.get(source.url);
    if (!edges || edges.size >= 150) return [];
    return pages
      .filter((p) => source.url !== p.url && !edges.has(p.url))
      .map((target) => {
        const shared = target.titleWords.filter(
          (t) =>
            source.words.includes(t) &&
            (!source.titleWords.includes(t) ||
              pages.length < 4 ||
              count.get(t)! < pages.length * 0.8),
        );
        return {
          source: source.url,
          target: target.url,
          anchor: target.title,
          shared,
        };
      })
      .filter((x) => x.shared.length >= 2)
      .sort((a, b) => b.shared.length - a.shared.length)
      .slice(0, 3);
  });
}
// No score is calculated from ad bids, volume or incomplete SERPs.
export function linkBenchmark(input: string) {
  const map = new Map<string, Map<number, { url: string; rd: number }>>();
  let skipped = 0;
  for (const line of input.split(/\r?\n/).slice(0, 1000)) {
    if (!line.trim()) continue;
    const [term, rank, url, rd, ...extra] = line.trim().split("\t");
    const k = norm(term);
    try {
      const u = new URL(url);
      const group =
        map.get(k) || new Map<number, { url: string; rd: number }>();
      if (
        !k ||
        extra.length ||
        !/^https?:$/.test(u.protocol) ||
        u.username ||
        u.password ||
        !/^([1-9]|10)$/.test(rank) ||
        !/^\d{1,10}$/.test(rd) ||
        group.has(+rank) ||
        [...group.values()].some((x) => x.url === u.href)
      )
        throw Error();
      group.set(+rank, { url: u.href, rd: +rd });
      map.set(k, group);
    } catch {
      skipped++;
    }
  }
  const complete = [...map.entries()]
    .filter(([, g]) => g.size === 10)
    .map(([keyword, g]) => {
      const r = [...g.values()].map((x) => x.rd).sort((a, b) => a - b);
      return { keyword, median: (r[4] + r[5]) / 2, min: r[0], max: r[9] };
    });
  const rankings = complete.flatMap(({ keyword }) =>
    [...map.get(keyword)!].map(([rank, { url, rd }]) => ({
      keyword,
      rank,
      url,
      rd,
      domain: new URL(url).hostname.replace(/^www\./, ""),
    })),
  );
  const domains = new Map<
    string,
    { positions: number[]; keywords: Set<string> }
  >();
  for (const row of rankings) {
    const d = domains.get(row.domain) || {
      positions: [],
      keywords: new Set<string>(),
    };
    d.positions.push(row.rank);
    d.keywords.add(row.keyword);
    domains.set(row.domain, d);
  }
  const overlap = complete
    .flatMap(({ keyword }, i) => {
      const urls = new Set([...map.get(keyword)!.values()].map((x) => x.url));
      return complete
        .slice(i + 1)
        .map(({ keyword: peer }) => ({
          keyword,
          peer,
          shared: [...map.get(peer)!.values()].filter((x) => urls.has(x.url))
            .length,
        }))
        .filter((r) => r.shared > 0);
    })
    .sort((a, b) => b.shared - a.shared);
  return {
    rankings,
    overlap,
    domains: [...domains]
      .map(([domain, d]) => ({
        domain,
        coverage: d.keywords.size,
        best: Math.min(...d.positions),
        top3: d.positions.filter((p) => p <= 3).length,
        entries: d.positions.length,
      }))
      .sort((a, b) => b.coverage - a.coverage || b.top3 - a.top3),
    skipped,
    incomplete: map.size - complete.length,
    rows: complete.map((row) => ({
      ...row,
      percentile:
        complete.length >= 2
          ? Math.round(
              (100 * complete.filter((x) => x.median < row.median).length) /
                (complete.length - 1),
            )
          : null,
    })),
  };
}
