export type SearchRow = {
  query: string;
  clicks: number;
  impressions: number;
  position: number | null;
  ctr: number | null;
};
export function opportunities(rows: SearchRow[], prior: SearchRow[] | null) {
  const past = new Map(prior?.map((r) => [r.query, r.clicks]));
  return rows.flatMap((row) => {
    const old = past.get(row.query),
      change = old === undefined ? null : row.clicks - old;
    const pos = row.position;
    const reason =
      change !== null && change < 0
        ? "Fewer clicks"
        : pos !== null && pos > 10 && pos <= 20
          ? "Near page one"
          : row.impressions > 0 && !row.clicks && pos !== null && pos <= 10
            ? "No clicks in top 10"
            : "";
    const action =
      reason === "Fewer clicks"
        ? "Compare rankings and landing pages"
        : reason === "Near page one"
          ? "Review intent and internal links"
          : "Check the title and search snippet";
    return reason ? [{ row, reason, action, change }] : [];
  });
}
export function clickLab(rows: SearchRow[]) {
  const bucket = (r: SearchRow) => {
    const p = r.position;
    return p === null || p < 1 || p > 20 || !r.impressions
      ? ""
      : p <= 3
        ? "1–3"
        : p <= 5
          ? "4–5"
          : p <= 10
            ? "6–10"
            : "11–20";
  };
  const totals = new Map<
    string,
    { n: number; clicks: number; impressions: number }
  >();
  for (const r of rows) {
    const k = bucket(r);
    if (!k) continue;
    const t = totals.get(k) || { n: 0, clicks: 0, impressions: 0 };
    t.n++;
    t.clicks += r.clicks;
    t.impressions += r.impressions;
    totals.set(k, t);
  }
  return rows
    .flatMap((row) => {
      const group = bucket(row),
        t = totals.get(group);
      if (!t || t.n < 6 || t.impressions - row.impressions < 100) return [];
      const reference =
        (t.clicks - row.clicks) / (t.impressions - row.impressions);
      const gain = Math.round(reference * row.impressions - row.clicks);
      return gain > 0 ? [{ row, group, count: t.n - 1, reference, gain }] : [];
    })
    .sort((a, b) => b.gain - a.gain);
}
const normalized = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
export function brandReport(
  rows: SearchRow[],
  names: string,
  answers: string[],
) {
  const queries = rows.map((r) => " " + normalized(r.query) + " ");
  const samples = answers
    .map(normalized)
    .filter(Boolean)
    .map((s) => " " + s + " ");
  const brands = [
    ...new Set(names.split(",").map(normalized).filter(Boolean)),
  ].slice(0, 8);
  return brands.map((brand) => {
    const has = (s: string) => s.includes(" " + brand + " ");
    const matching = rows.filter((_, i) => has(queries[i]));
    const clicks = matching.reduce((n, r) => n + r.clicks, 0),
      impressions = matching.reduce((n, r) => n + r.impressions, 0);
    return {
      brand,
      matching,
      clicks,
      impressions,
      mentioned: samples.filter(has).length,
      samples: samples.length,
    };
  });
}
