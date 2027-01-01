"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { duplicates, internal, permitted } from "../../lib/crawl";
import { score, type AuditRow } from "../../lib/workspace";
import { SaveReport } from "../../components/AccountProjects";
import s from "./page.module.css";
type Meta = { deny: string[]; maps: string[] };
type MapData = { index: boolean; links: string[] };
type Fetched = { row: AuditRow; links: string[] };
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
  const [limit, size] = useState(25),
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
          const { row, links } = await read<Fetched>(link, "crawl", signal);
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
    Duplicates: report.filter((r) => r.issues.includes("Duplicate ")),
    "Needs review": report.filter((r) => r.errors + r.warnings > 0),
  };
  return (
    <section className={s.formCard}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) void run();
        }}
      >
        <label htmlFor="site-start">Starting URL</label>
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
            {[10, 25, 50, 100].map((n) => (
              <option value={n} key={n}>
                {n} pages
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
      <p>Same origin · Public HTML and XML sitemaps · Keep this tab open</p>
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
              <Vitals key={start} url={start} />
            </>
          )}
          <div className={s.reportActions}>
            {Object.entries(groups).map(([name, list]) => (
              <button
                key={name}
                aria-pressed={name === filter}
                onClick={() => change(name)}
              >
                {name} ({list.length})
              </button>
            ))}
          </div>
          <div className={s.crawl}>
            <table>
              <thead>
                <tr>
                  <th>Page</th>
                  <th>HTTP</th>
                  <th>Errors</th>
                  <th>Warnings</th>
                  <th>Issues</th>
                </tr>
              </thead>
              <tbody>
                {groups[filter as keyof typeof groups].map((r) => (
                  <tr key={r.url}>
                    <td>
                      <a
                        href={"/audit?url=" + encodeURIComponent(r.url)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {r.url}
                      </a>
                      {r.from && r.status >= 400 && <p>Linked from {r.from}</p>}
                    </td>
                    <td>{r.status}</td>
                    <td>{r.errors}</td>
                    <td>{r.warnings}</td>
                    <td>{r.issues || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
