import type { Plan } from "./ads-planner";
type Row = Plan["rows"][number];
export const defaults = {
  mode: "All ideas",
  include: "",
  exclude: "",
  minimum: "",
  maximum: "",
  price: "",
  words: "",
  competition: "",
  group: "",
};
const split = (s: string) =>
  s
    .toLowerCase()
    .split(/[,\n]/)
    .map((v) => v.trim())
    .filter(Boolean);
const tokens = (s: string): string[] =>
  s.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
const question =
  /^(?:what|which|where|when|who|why|how|can|does|do|is|are|should|will|რა|რას|რისი|როგორ|სად|რატომ|რომელი|ვინ|როდის|რამდენი|რა ღირს|wie|wo|was|wer|comment|quel|quelle|quand|pourquoi|qué|cómo|dónde)(?:\s|$)|[?？]$/iu;
export function discover(rows: Row[], seed: string, f: typeof defaults) {
  const seeds = split(seed),
    inc = split(f.include),
    exc = split(f.exclude);
  const groups = new Map<string, number>(),
    omit = new Set([
      ...tokens(seed),
      "and",
      "the",
      "for",
      "with",
      "from",
      "are",
      "how",
      "what",
      "your",
      "და",
    ]);
  const matched = rows.filter((r) => {
    const k = r.keyword.toLowerCase(),
      words = tokens(k);
    if (f.mode === "Questions" && !question.test(k)) return false;
    if (
      f.mode === "Matching terms" &&
      !seeds.some(
        (s) => tokens(s).length && tokens(s).every((t) => words.includes(t)),
      )
    )
      return false;
    if (
      f.mode === "Phrase match" &&
      !seeds.some((s) =>
        (" " + words.join(" ") + " ").includes(" " + tokens(s).join(" ") + " "),
      )
    )
      return false;
    if (
      (inc.length && !inc.some((t) => k.includes(t))) ||
      exc.some((t) => k.includes(t))
    )
      return false;
    if (
      (f.minimum && (r.volume === null || r.volume < +f.minimum)) ||
      (f.maximum && (r.volume === null || r.volume > +f.maximum))
    )
      return false;
    if (
      (f.price && (r.cpc === null || r.cpc > +f.price)) ||
      (f.words && words.length < +f.words) ||
      (f.competition && r.competition !== f.competition)
    )
      return false;
    for (const t of new Set(words))
      if (t.length > 1 && !omit.has(t)) groups.set(t, (groups.get(t) || 0) + 1);
    return !f.group || words.includes(f.group);
  });
  return {
    matched,
    groups: [...groups]
      .filter(([, count]) => count > 1)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10),
  };
}
