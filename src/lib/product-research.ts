import type { ProductData } from "./product-intelligence";

export function pageAddress(input: string) {
  const value = input.trim();
  if (!value || value.length > 2048) return "";
  try {
    const u = new URL(value.includes("://") ? value : "https://" + value);
    if (
      !/^https?:$/.test(u.protocol) ||
      u.username ||
      u.password ||
      !u.hostname.includes(".") ||
      u.port
    )
      return "";
    u.hash = "";
    return u.href;
  } catch {
    return "";
  }
}
export function targets(own: string, others: string[]) {
  const url = pageAddress(own),
    competitors = others.filter((x) => x.trim()).map(pageAddress);
  if (!url || competitors.some((x) => !x))
    throw Error("Enter valid public product URLs.");
  if (!competitors.length || competitors.length > 4)
    throw Error("Add one to four competitor pages.");
  if (new Set([url, ...competitors]).size !== competitors.length + 1)
    throw Error("Use a different page for each listing.");
  return { url, competitors };
}
const words = (v: string) =>
  v
    .normalize("NFKC")
    .toLowerCase()
    .match(/[\p{L}\p{M}\p{N}]+/gu) || [];
export function terms(p: ProductData) {
  const skip = new Set([
    "with",
    "from",
    "your",
    "that",
    "the",
    "for",
    "this",
    "and",
    "our",
    "are",
    "you",
    "has",
    "will",
    "can",
    "its",
    "და",
    "არის",
  ]);
  const counts = new Map<string, number>();
  for (const [text, weight] of [
    [p.title, 3],
    [p.description, 1],
  ] as const)
    for (const w of words(text || ""))
      if (w.length > 2 && !skip.has(w))
        counts.set(w, (counts.get(w) || 0) + weight);
  return [...counts.keys()]
    .sort((a, b) => counts.get(b)! - counts.get(a)!)
    .slice(0, 8);
}
export function related<T extends ProductData>(items: T[], query: string) {
  const q = [...new Set<string>(words(query))];
  if (!q.length) return [];
  return items
    .map((item) => {
      const title = new Set<string>(
          words([item.title, item.sku, item.brand].join(" ")),
        ),
        extra = new Set<string>(
          words([item.category, item.description].join(" ")),
        );
      const score = q.reduce(
        (sum, w) => sum + (title.has(w) ? 3 : extra.has(w) ? 1 : 0),
        0,
      );
      return { item, score };
    })
    .filter((r) => r.score)
    .sort((a, b) => b.score - a.score)
    .slice(0, 100)
    .map((r) => r.item);
}
