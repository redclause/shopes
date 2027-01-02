"use client";
import {internalIdeas} from "../../lib/opportunities";
import InfoTip from "../../components/InfoTip";
import {
  type Finding,
  recommendation,
  severity,
} from "../../lib/audit-guidance";
import DataTable, { Drawer, exportCSV } from "../../components/DataTable";
import { useEffect, useMemo, useRef, useState } from "react";
import { duplicates, internal, permitted } from "../../lib/crawl";
import { score, type AuditRow } from "../../lib/workspace";
import { SaveReport } from "../../components/AccountProjects";
import s from "./page.module.css";
type Meta = { deny: string[]; maps: string[] };
type MapData = { index: boolean; links: string[] };
type Fetched = { row: AuditRow; links: string[]; problems: Finding[] };
async function read<T>(
  url: string,
  mode: string,
  signal: AbortSignal,
): Promise<T> {
  const r = await fetch("/api/audit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url, mode, store: true }),
    signal,
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.error || "Unavailable");
  return data;
}
function Vitals({ url }: { url: string }) {
  const [result, set] = useState(""),
    [busy, wait] = useState(false);
  async function measure() {
    wait(true);
    set("");
    try {
      const query = new URLSearchParams({
        url,
        strategy: "mobile",
        fields: "loadingExperience,lighthouseResult(audits)",
      });
      const res = await fetch(
        "https://www.googleapis.com/pagespeedonline/v5/runPagespeed?" + query,
        {
          signal: AbortSignal.timeout(60000),
          credentials: "omit",
          referrerPolicy: "no-referrer",
        },
      );
      if (!res.ok) throw Error();
      const data = await res.json(),
        m = data.loadingExperience?.metrics,
        a = data.lighthouseResult?.audits;
      const cls = m?.CUMULATIVE_LAYOUT_SHIFT_SCORE?.percentile;
      const field = m
        ? "Field data (p75) · LCP " +
          (m.LARGEST_CONTENTFUL_PAINT_MS?.percentile ?? "—") +
          " ms · INP " +
          (m.INTERACTION_TO_NEXT_PAINT?.percentile ?? "—") +
          " ms · CLS " +
          (typeof cls === "number" ? cls / 100 : "—")
        : "No field data available.";
      set(
        field +
          " · Mobile lab · LCP " +
          (a?.["largest-contentful-paint"]?.displayValue ?? "—") +
          " · CLS " +
          (a?.["cumulative-layout-shift"]?.displayValue ?? "—"),
      );
    } catch {
      set("PageSpeed is unavailable. Open the Google report for this page.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className={s.reportActions}>
      <button disabled={busy} onClick={measure}>
        {busy ? "Measuring…" : "Check mobile vitals with Google"}
      </button>
      <a
        target="_blank"
        rel="noreferrer"
        href={
          "https://pagespeed.web.dev/analysis?url=" + encodeURIComponent(url)
        }
      >
        PageSpeed Insights ↗
      </a>
      <span role="status">{result}</span>
    </div>
  );
}
export default function SiteAudit({
  url,
  edit,
}: {
  url: string;
  edit: (url: string) => void;
}) {
  const [resolved,mark]=useState(new Set<string>())
  const graph=useRef(new Map<string,Set<string>>())
  const findings = useRef(new Map<string, Finding[]>());
  const [detail, inspect] = useState<{ url: string; status: string }>();
  const [issue, focus] = useState("");
  const [limit, size] = useState(10),
    [busy, wait] = useState(false),
    [message, say] = useState(""),
    [rows, set] = useState<AuditRow[]>([]),
    [start, remember] = useState(""),
    [filter, change] = useState("All");
  const task = useRef<AbortController | null>(null);
  useEffect(() => () => task.current?.abort(), []);
  async function run() {
    const controller = new AbortController();
    task.current = controller;
    const signal = controller.signal;
    graph.current.clear();findings.current.clear();mark(new Set());
    inspect(undefined);
    focus("");
    set([]);
    remember("");
    change("All");
    wait(true);
    say("Reading robots.txt…");
    try {
      const u = new URL(
        url.trim().includes("://") ? url.trim() : "https://" + url.trim(),
      );
      const seed = internal(u.href, u.href);
      if (!seed || !/^https?:$/.test(u.protocol))
        throw Error("Use a public store URL without tracking parameters.");
      const { maps, deny } = await read<Meta>(seed, "robots", signal);
      if (!permitted(seed, deny))
        throw Error("The starting page is excluded by robots.txt.");
      remember(seed);
      const queue = new Map<string, string>([[seed, ""]]),
        visited = new Set<string>();
      function add(link: string, from: string) {
        if (queue.size < 500 && permitted(link, deny) && !queue.has(link))
          queue.set(link, from);
      }
      const files = new Set(
        [...maps, u.origin + "/sitemap.xml"]
          .map((m) => internal(m, seed))
          .filter(Boolean),
      );
      let tried = 0,
        found = 0;
      for (const file of files) {
        if (limit === 1 || queue.size >= limit) break;
        if (++tried > 5 || signal.aborted) break;
        if (!permitted(file, deny)) continue;
        try {
          const map = await read<MapData>(file, "sitemap", signal);
          if (map.links.length) found++;
          for (const link of map.links) {
            if (map.index) files.add(link);
            else add(link, "sitemap");
          }
        } catch {
          if (signal.aborted) break;
        }
      }
      const results: AuditRow[] = [];
      let failures = 0;
      for (const [link, from] of queue) {
        if (signal.aborted || visited.size >= limit) break;
        visited.add(link);
        say("Checking " + visited.size + " of up to " + limit + " · " + link);
        try {
          const { row, links, problems } = await read<Fetched>(
            link,
            "crawl",
            signal,
          );
          graph.current.set(row.url,new Set(links));
          findings.current.set(row.url, problems || []);
          results.push({ ...row, from: from === "sitemap" ? "" : from });
          for (const next of links) {
            add(next, link);
            if (queue.get(next) === "sitemap") queue.set(next, link);
          }
          set([...results]);
        } catch (e) {
          if (signal.aborted) break;
          if (
            !results.length ||
            String(e).includes("HTTP 429") ||
            String(e).includes("Sign in")
          )
            throw e;
          failures++;
        }
        if (visited.size < Math.min(queue.size, limit))
          await new Promise((resolve) => setTimeout(resolve, 500));
      }
      say(
        [
          signal.aborted
            ? "Stopped"
            : queue.size > visited.size
              ? "Page limit reached"
              : "Queue finished",
          results.length + " pages checked",
          found + " sitemaps read",
          failures + " unavailable",
        ].join(" · "),
      );
    } catch (e) {
      say(
        signal.aborted
          ? "Stopped"
          : e instanceof Error
            ? e.message
            : "Unable to start crawl.",
      );
    } finally {
      wait(false);
    }
  }
  const report = useMemo(() => duplicates(rows), [rows]);
  const groups = {
    All: report,
    "Broken URLs": report.filter((r) => r.status >= 400),
    Errors: report.filter((r) => r.errors),
    Warnings: report.filter((r) => r.warnings),
    Duplicates: report.filter((r) => r.issues.includes("Duplicate ")),
    "Needs review": report.filter((r) => r.errors + r.warnings > 0),
  };
  const byPage = useMemo(
    () =>
      new Map(
        report.map((row) => {
          const items = [...(findings.current.get(row.url) || [])];
          for (const field of ["title", "description"] as const) {
            if (row.issues.includes("Duplicate " + field))
              items.push({
                id: "duplicate-" + field,
                title: "Duplicate " + field,
                status: "warning",
                detail: row[field],
              });
          }
          return [row.url, items] as const;
        }),
      ),
    [report],
  );
  const selected = report.find((r) => r.url === detail?.url);
  const counts = new Map<string, { name: string; count: number }>();
  for (const items of byPage.values())
    for (const item of items)
      counts.set(item.id, {
        name: item.title,
        count: (counts.get(item.id)?.count || 0) + 1,
      });
  const suggestions=useMemo(()=>busy?[]:internalIdeas(report,graph.current),[busy,report])
  const shown = groups[filter as keyof typeof groups].filter(
    (r) => !issue || byPage.get(r.url)?.some((f) => f.id === issue),
  );
  function review(row: AuditRow, status: string, label: string | number) {
    return (
      <button
        type="button"
        className="issueBtn"
        aria-label={"View " + status + " · " + row.url}
        onClick={() => inspect({ url: row.url, status })}
      >
        {label}
      </button>
    );
  }
  return (
    <section className={s.formCard}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) void run();
        }}
      >
        <label htmlFor="site-start">Starting URL</label><InfoTip title="Crawl limits"><p>Checks public HTML on this domain. Multi-page scans can use XML sitemaps. Keep this tab open until the scan finishes.</p></InfoTip>
        <div className={s.inputRow}>
          <input
            id="site-start"
            value={url}
            onChange={(e) => edit(e.target.value)}
            required
            disabled={busy}
            placeholder="https://example.com"
            maxLength={2048}
          />
          <select
            aria-label="Crawl limit"
            value={limit}
            disabled={busy}
            onChange={(e) => size(Number(e.target.value))}
          >
            {[1, 5, 10, 25, 50, 100].map((n) => (
              <option value={n} key={n}>
                {n} {n === 1 ? "page" : "pages"}
              </option>
            ))}
          </select>
          {busy ? (
            <button
              type="button"
              key="stop"
              onClick={() => task.current?.abort()}
            >
              Stop
            </button>
          ) : (
            <button type="submit" key="run">
              Run site audit
            </button>
          )}
        </div>
      </form>

      <p role="status">{message}</p>
      {!!report.length && (
        <>
          <div className={s.summaryGrid}>
            <div className={s.summaryCard}>
              Checks passed<strong>{score(report)}%</strong>
            </div>
            <div className={s.summaryCard}>
              Pages<strong>{report.length}</strong>
            </div>
            <div className={s.summaryCard}>
              Broken URLs<strong>{groups["Broken URLs"].length}</strong>
            </div>
          </div>
          {!busy && (
            <>
              <SaveReport property={start} items={report} kind="audit" />
              {report.length>1&&<details><summary>Internal linking opportunities · {suggestions.length}</summary>
              <p>Suggestions require at least two shared terms and no observed direct link. Pages with 150 extracted links are excluded as sources. Review the context before adding a link.</p>
              {suggestions.length>0&&<DataTable name="internal-assistant" columns={["Link from","Link to","Candidate anchor","Shared words"]} rows={suggestions.map(x=>[x.source,x.target,x.anchor,x.shared.join(", ")])}/>}</details>}
              <Vitals key={start} url={start} />
            </>
          )}
          <div className={s.reportActions}>
            {Object.entries(groups).map(([name, list]) => (
              <button
                key={name}
                aria-pressed={name === filter}
                onClick={() => {
                  change(name);
                  focus("");
                }}
              >
                {name} ({list.length})
              </button>
            ))}
          </div>
          <div className="line">
            <select
              aria-label="Filter by finding"
              value={issue}
              onChange={(e) => {
                change("All");
                focus(e.target.value);
              }}
            >
              <option value="">All findings</option>
              {[...counts]
                .sort((a, b) => b[1].count - a[1].count)
                .map(([id, v]) => (
                  <option value={id} key={id}>
                    {v.name} ({v.count})
                  </option>
                ))}
            </select>
            <button
              type="button"
              disabled={!counts.size}
              onClick={() =>
                exportCSV("audit-findings", [
                  [
                    "Page",
                    "Status",
                    "Priority",
                    "Finding",
                    "Evidence",
                    "Recommendation",
                  ],
                  ...shown.flatMap((r) =>
                    byPage
                      .get(r.url)!
                      .filter((f) =>
                        issue
                          ? f.id === issue
                          : filter === "Warnings"
                            ? f.status === "warning"
                            : filter === "Errors"
                              ? f.status === "error"
                              : filter === "Duplicates"
                                ? f.id.startsWith("duplicate-")
                                : true,
                      )
                      .map((f) => [
                        r.url,
                        f.status,
                        severity(f),
                        f.title,
                        f.detail,
                        recommendation(f),
                      ]),
                  ),
                ])
              }
            >
              Export findings
            </button>
          </div>
          <DataTable
            columns={[
              "Page",
              "Errors",
              "Warnings",
              "Findings",
              "HTTP",
              "Priority",
              "Linked from",
              "Details",
            ]}
            rows={shown.map((r) => [
              r.url,
              r.errors ? review(r, "error", r.errors) : 0,
              r.warnings ? review(r, "warning", r.warnings) : 0,
              r.issues ? review(r, "all", r.issues) : "—",
              r.status,
              r.errors ? "High" : r.warnings ? "Review" : "Clear",
              r.from || "—",
              review(r, "all", "View details"),
            ])}
          />
          {detail && selected && (
            <Drawer title="Page findings" close={() => inspect(undefined)}>
              <p style={{ overflowWrap: "anywhere" }}>{selected.url}</p>
              <div className="line"><a href={"/audit?mode=page&url="+encodeURIComponent(selected.url)} target="_blank" rel="noreferrer">Recheck this page ↗</a><small>Review marks apply to this scan only and do not change its score.</small></div>
              <p>
                HTTP {selected.status} · {selected.passed} checks passed
              </p>
              <div className="line">
                {["all", "error", "warning"].map((status, i) => (
                  <button
                    key={status}
                    aria-pressed={detail.status === status}
                    onClick={() => inspect({ ...detail, status })}
                  >
                    {
                      [
                        "All findings",
                        "Errors · " + selected.errors,
                        "Warnings · " + selected.warnings,
                      ][i]
                    }
                  </button>
                ))}
              </div>
              {byPage
                .get(selected.url)!
                .filter(
                  (f) => detail.status === "all" || f.status === detail.status,
                )
                .map((f) => (
                  <article
                    key={f.id}
                    className="paper"
                    style={{ overflowWrap: "anywhere" }}
                  >
                    <strong>{f.title}</strong>
                    <p>
                      {f.status} · {severity(f)} priority
                    </p>
                    <p>{f.detail}</p>
                    <h3>How to fix</h3>
                    <p>{recommendation(f)}</p>
                    {f.status!=="pass"&&<label><input type="checkbox" checked={resolved.has(selected.url+" "+f.id)} onChange={e=>{const next=new Set(resolved),id=selected.url+" "+f.id;if(e.target.checked)next.add(id);else next.delete(id);mark(next)}}/> Mark as resolved for review</label>}
                    {f.status!=="pass"&&["title","description","canonical","duplicate-title","duplicate-description"].includes(f.id)&&<details><summary>Markup example</summary><code>{f.id.includes("title")?"<title>Product name – Brand</title>":f.id.includes("description")?'<meta name="description" content="Describe this specific product and its use.">':'<link rel="canonical" href="'+selected.url+'">'}</code></details>}
                    {f.id.startsWith("duplicate-") && (
                      <details>
                        <summary>Other affected URLs</summary>
                        {report
                          .filter(
                            (r) =>
                              r.url !== selected.url &&
                              r.status === 200 &&
                              (["title", "description"] as const).some(
                                (k) =>
                                  f.id === "duplicate-" + k &&
                                  r[k].trim().toLowerCase() ===
                                    selected[k].trim().toLowerCase(),
                              ),
                          )
                          .map((r) => (
                            <p key={r.url}>{r.url}</p>
                          ))}
                      </details>
                    )}
                  </article>
                ))}
              {((!selected.errors &&
                detail.status !== "warning" &&
                !selected.warnings) ||
                (detail.status === "error" && !selected.errors) ||
                (detail.status === "warning" && !selected.warnings)) && (
                <p>No matching findings.</p>
              )}
            </Drawer>
          )}
        </>
      )}
    </section>
  );
}
