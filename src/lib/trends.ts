export type Point = {
  date: string;
  [key: string]: number | string | null | undefined;
};
export type Metric = {
  key: string;
  label: string;
  color: string;
  unit?: string;
};
export const organic: Metric[] = [
  { key: "clicks", label: "Organic clicks", color: "#193655" },
  { key: "impressions", label: "Impressions", color: "var(--blue)" },
  { key: "ctr", label: "CTR", color: "#008579", unit: "%" },
  { key: "position", label: "Avg. position", color: "#8955cb" },
];
export function range(days: number, start = "", end = "") {
  const day = 86400000;
  const dayText = (n: number) => new Date(n).toISOString().slice(0, 10);
  const b = days
    ? new Date(
        new Intl.DateTimeFormat("sv-SE", {
          timeZone: "America/Los_Angeles",
        }).format(new Date(Date.now() - 3 * day)),
      ).getTime()
    : Date.parse(end);
  const a = days ? b - (days - 1) * day : Date.parse(start);
  if (!Number.isFinite(a + b) || a > b || b - a >= 366 * day)
    throw Error("Choose a valid period up to 366 days.");
  return {
    startDate: dayText(a),
    endDate: dayText(b),
    prevStart: dayText(a - (b - a + day)),
    prevEnd: dayText(a - day),
  };
}
export function combine(points: Point[], unit: string): Point[] {
  if (unit === "Daily") return points;
  const group = new Map<string, Point[]>();
  for (const p of points) {
    const date = new Date(p.date + "T00:00:00Z");
    date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
    const k =
      unit === "Weekly" ? date.toISOString().slice(0, 10) : p.date.slice(0, 7);
    if (!group.has(k)) group.set(k, []);
    group.get(k)!.push(p);
  }
  return [...group].map(([date, series]) => {
    const last = series.at(-1)!;
    if (!series.some((x) => typeof x.impressions === "number"))
      return { ...last, date };
    const clicks = series.reduce((a, b) => a + Number(b.clicks || 0), 0),
      impressions = series.reduce((a, b) => a + Number(b.impressions || 0), 0);
    const ranked = series.filter((x) => typeof x.position === "number");
    const weight = ranked.reduce((a, b) => a + Number(b.impressions || 0), 0);
    return {
      ...last,
      date,
      clicks,
      impressions,
      ctr: impressions ? (100 * clicks) / impressions : null,
      position: weight
        ? ranked.reduce(
            (a, b) => a + (Number(b.position) * Number(b.impressions)) / weight,
            0,
          )
        : null,
    };
  });
}
export function changes<T extends { query: string; position: number | null }>(
  now: T[],
  before: T[],
) {
  const old = new Map(before.map((r) => [r.query, r.position])),
    current = new Set(now.map((r) => r.query));
  return {
    deltas: now.map((r) => {
      const last = old.get(r.query);
      return last === undefined
        ? "New"
        : last === null || r.position === null
          ? "N/A"
          : +(last - r.position).toFixed(2);
    }),
    lost: before.filter((r) => !current.has(r.query)),
  };
}
