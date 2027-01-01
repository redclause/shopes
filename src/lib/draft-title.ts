const words = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .match(/[\p{L}\p{M}\p{N}]+/gu) || [];
export function draftTitle(raw: string, topic: string, facts: string) {
  const allowed = new Set(words(topic + " " + facts));
  const relevant = new Set(words(topic));
  const lines = raw
    .split(/\r?\n/)
    .slice(0, 10)
    .map((line) =>
      line
        .replace(
          /^(?:[\s#*-]*\d+[.)]\s+|[\s#*-]*(?:SEO )?Title:\s*|[-*]\s+)/i,
          "",
        )
        .trim()
        .replace(/^["“]|["”]$/g, ""),
    );
  const titles = [
    ...new Set(
      lines.filter((line) => {
        const tokens = words(line);
        return (
          line.length <= 90 &&
          tokens.some((w) => relevant.has(w)) &&
          tokens.every((w) => allowed.has(w))
        );
      }),
    ),
  ].slice(0, 3);
  if (titles.length) return { text: titles.join("\n"), fallback: false };
  const detail = facts.split(/[.\n]/)[0].trim();
  const title = topic.trim();
  return {
    text:
      detail && title.length + detail.length < 86
        ? title + " · " + detail
        : title,
    fallback: true,
  };
}
