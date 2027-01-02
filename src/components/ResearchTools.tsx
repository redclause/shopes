"use client";
import { useState, useMemo } from "react";
import { gap, groupIdeas, linkBenchmark, terms } from "../lib/opportunities";
import DataTable from "./DataTable";
import s from "./Insights.module.css";
import { permitted } from "../lib/crawl";
import { useScope } from "./Scope";
import { Search, Layers } from "lucide-react";

export function Clusters({
  ideas,
  seed,
  select,
}: {
  ideas: { keyword: string; volume: number | null }[];
  seed: string;
  select: (keys: string[]) => void;
}) {
  const grouped = useMemo(() => groupIdeas(ideas, seed), [ideas, seed]);
  if (!ideas.length) return null;
  return (
    <details className={s.panel}>
      <summary>
        <Layers size={15} /> Topic clusters · {grouped.length}
      </summary>
      <small>
        Groups use shared words outside your seed. Each phrase appears once.
        Close variants can share demand.
      </small>
      <DataTable
        name="clusters"
        columns={[
          "Topic",
          "Phrases",
          "Monthly volume sum",
          "Leading phrase",
          "Selection",
        ]}
        rows={grouped.map((g) => [
          g.name,
          g.keywords.length,
          g.volume ?? "—",
          g.keywords[0],
          <button key={g.name} onClick={() => select(g.keywords)}>
            Select group
          </button>,
        ])}
      />
    </details>
  );
}
function Keywords() {
  const [own, set] = useState(""),
    [current, update] = useState(""),
    [prior, past] = useState(""),
    [filter, choose] = useState("All");
  const results = useMemo(
    () => gap(own, current, prior),
    [own, current, prior],
  );
  const show = results.filter(
    (r) => filter === "All" || r.change === filter || r.coverage === filter,
  );
  return (
    <>
      <small>
        Paste one keyword per line from comparable organic reports for the same
        market. Up to 1,000 unique phrases per list. Changes describe the
        supplied lists only.
      </small>
      <div className={s.duo}>
        <label>
          Your keywords
          <textarea
            rows={6}
            maxLength={80000}
            value={own}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <label>
          Competitor · current
          <textarea
            rows={6}
            maxLength={80000}
            value={current}
            onChange={(e) => update(e.target.value)}
          />
        </label>
      </div>
      <label>
        Competitor · previous period (optional)
        <textarea
          rows={3}
          maxLength={80000}
          value={prior}
          onChange={(e) => past(e.target.value)}
        />
      </label>
      {results.length > 0 && (
        <>
          <div className="line">
            {["All", "Gap", "Shared", "New", "Lost", "Retained"].map((f) => (
              <button
                key={f}
                aria-pressed={filter === f}
                onClick={() => choose(f)}
              >
                {f} ·{" "}
                {
                  results.filter(
                    (r) => f === "All" || r.change === f || r.coverage === f,
                  ).length
                }
              </button>
            ))}
          </div>
          <DataTable
            name="keyword-gap"
            columns={["Keyword", "Coverage", "Competitor change"]}
            rows={show.map((x) => [x.keyword, x.coverage, x.change])}
          />
        </>
      )}
    </>
  );
}
function Benchmark() {
  const [input, set] = useState("");
  const [view, change] = useState("Difficulty");
  const result = useMemo(() => linkBenchmark(input), [input]);
  return (
    <>
      <p>
        Compare organic difficulty by link competition. Paste four tab-separated
        columns from the same market and date. Each keyword needs 10 distinct
        organic results ranked 1–10.
      </p>
      <label>
        Keyword · Rank · Ranking URL · Referring domains to the page
        <textarea
          rows={6}
          maxLength={125000}
          value={input}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <small>
        The relative score is the percentage of other complete keyword groups
        with fewer median referring domains. It requires at least two complete
        groups and does not predict ranking probability. First 1,000 rows only.
      </small>
      {input && (
        <>
          <small>
            {result.rows.length} complete · {result.incomplete} incomplete ·{" "}
            {result.skipped} invalid or duplicate rows
          </small>
          <div className="line">
            {[
              "Difficulty",
              "Competing domains",
              "SERP overlap",
              "Ranking pages",
            ].map((k) => (
              <button
                key={k}
                aria-pressed={view === k}
                onClick={() => change(k)}
              >
                {k}
              </button>
            ))}
          </div>
          {view === "Competing domains" ? (
            <DataTable
              key={view}
              name="serp-domains"
              columns={[
                "Domain",
                "Keywords in top 10",
                "Top 3 results",
                "Best rank",
                "Listings",
              ]}
              rows={result.domains.map((d) => [
                d.domain,
                d.coverage,
                d.top3,
                d.best,
                d.entries,
              ])}
            />
          ) : view === "SERP overlap" ? (
            <>
              <small>
                Pairs with at least one identical ranking URL. High overlap may
                indicate a shared search intent.
              </small>
              <DataTable
                key={view}
                name="serp-overlap"
                columns={["Keyword", "Other keyword", "Shared URLs", "Overlap"]}
                rows={result.overlap.map((d) => [
                  d.keyword,
                  d.peer,
                  d.shared,
                  d.shared * 10 + "%",
                ])}
              />
            </>
          ) : view === "Ranking pages" ? (
            <DataTable
              key={view}
              name="serp-pages"
              columns={[
                "Keyword",
                "Rank",
                "Ranking URL",
                "Domain",
                "Referring domains",
              ]}
              rows={result.rankings.map((d) => [
                d.keyword,
                d.rank,
                d.url,
                d.domain,
                d.rd,
              ])}
            />
          ) : (
            <DataTable
              key={view}
              name="organic-link-difficulty"
              columns={[
                "Keyword",
                "Relative link difficulty",
                "Median domains",
                "Minimum",
                "Maximum",
              ]}
              rows={result.rows.map((x) => [
                x.keyword,
                x.percentile == null ? "—" : x.percentile + "%",
                x.median,
                x.min,
                x.max,
              ])}
            />
          )}
        </>
      )}
    </>
  );
}
type Site = {
  url: string;
  title: string;
  description: string;
  errors: number;
  warnings: number;
  terms: string[];
};
async function audit(url: string, mode: string) {
  const res = await fetch("/api/audit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url, mode, store: true }),
    signal: AbortSignal.timeout(18000),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Page unavailable");
  return data;
}
function Compare() {
  const { state } = useScope();
  const [mine, set] = useState(state.domain || ""),
    [peer, other] = useState(""),
    [pair, show] = useState<Site[]>([]),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const [cache] = useState(() => new Map<string, { at: number; site: Site }>());
  async function read(raw: string) {
    const u = new URL(raw.includes("://") ? raw : "https://" + raw);
    if (
      u.search ||
      u.hash ||
      u.username ||
      u.password ||
      !/^https?:$/.test(u.protocol)
    )
      throw Error("Use a public website without tracking parameters.");
    const old = cache.get(u.href);
    if (old && Date.now() - old.at < 300000) return old.site;
    const robots = await audit(u.origin, "robots");
    if (!permitted(u.href, robots.deny)) throw Error("Excluded by robots.txt.");
    const data = await audit(u.href, "crawl");
    if (data.row.status !== 200)
      throw Error(u.hostname + " · HTTP " + data.row.status);
    const site = {
      ...data.row,
      terms: terms(data.row.title + " " + data.row.description),
    };
    cache.set(u.href, { at: Date.now(), site });
    return site;
  }
  async function run() {
    wait(true);
    warn("");
    show([]);
    try {
      const first = await read(mine),
        second = await read(peer);
      if (first.url === second.url) throw Error("Choose two different URLs.");
      show([first, second]);
    } catch (e) {
      warn(e instanceof Error ? e.message : "Comparison unavailable");
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <form
        className={s.panel}
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <div className={s.duo}>
          <label>
            Your public page
            <input
              required
              value={mine}
              disabled={busy}
              onChange={(e) => {
                set(e.target.value);
                show([]);
              }}
            />
          </label>
          <label>
            Competitor page
            <input
              required
              placeholder="competitor.com/category"
              disabled={busy}
              value={peer}
              onChange={(e) => {
                other(e.target.value);
                show([]);
              }}
            />
          </label>
        </div>
        <div className="line">
          <button className="primary" disabled={busy}>
            <Search size={15} /> {busy ? "Checking pages…" : "Compare pages"}
          </button>
          <small>
            Public title and description terms only. Results reused for five
            minutes.
          </small>
        </div>
      </form>
      {error && <p role="alert">{error}</p>}
      {pair.length === 2 && (
        <>
          <DataTable
            name="compare-public"
            columns={["Page", "Title", "Description", "Errors", "Warnings"]}
            rows={pair.map((p) => [
              p.url,
              p.title,
              p.description,
              p.errors,
              p.warnings,
            ])}
          />
          <div className={s.duo}>
            {["Missing from your metadata", "Only in your metadata"].map(
              (label, i) => (
                <div key={label} className={s.note}>
                  <strong>{label}</strong>
                  <p>
                    {pair[1 - i].terms
                      .filter((x) => !pair[i].terms.includes(x))
                      .join(", ") || "None"}
                  </p>
                </div>
              ),
            )}
          </div>
          <a href="#monitors">Monitor changes in page headings →</a>
        </>
      )}
    </>
  );
}
export default function ResearchTools() {
  const [tab, set] = useState(0);
  const { state } = useScope();
  return (
    <section className={"paper " + s.panel}>
      <div className="line tabs">
        {["Compare pages", "Keyword gap", "Organic difficulty"].map((v, i) => (
          <button key={v} aria-pressed={tab === i} onClick={() => set(i)}>
            {v}
          </button>
        ))}
      </div>
      <div hidden={tab !== 0}>
        <div className={s.panel}>
          <Compare key={state.project?.id || state.domain} />
        </div>
      </div>
      <div hidden={tab !== 1}>
        <div className={s.panel}>
          <Keywords />
        </div>
      </div>
      <div hidden={tab !== 2}>
        <div className={s.panel}>
          <Benchmark />
        </div>
      </div>
    </section>
  );
}
