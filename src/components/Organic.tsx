"use client";
import { useEffect, useState, useRef, useMemo } from "react";
import { opportunities, clickLab } from "../lib/search-opportunities";
import Chart, { Tile, fmt } from "./Chart";
import DataTable, { Drawer } from "./DataTable";
import { organic, changes, combine, type Point } from "../lib/trends";
import { performanceReport, queryPages } from "../lib/search-console";
import { classifyIntent } from "../app/keyword-research/engine";
import { useScope } from "./Scope";
import { matches } from "../lib/workspace";
import { SaveReport, api } from "./AccountProjects";
type Rows = Awaited<ReturnType<typeof performanceReport>>["rows"];
type Period = {
  startDate: string;
  endDate: string;
  prevStart: string;
  prevEnd: string;
};
export type Source = Period & { site: string; country: string; phrase: string };
function series(rows: Rows): Point[] {
  return rows
    .map(({ query, ctr, ...r }) => ({
      ...r,
      date: query,
      ctr: ctr === null ? null : ctr * 100,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}
export function Performance({
  rows,
  report,
  access,
}: {
  rows: Rows;
  report: Source | null;
  access: () => string;
}) {
  const { state } = useScope();
  const [prior, old] = useState<Rows | null>(null),
    [daily, chart] = useState<Point[]>([]),
    [prev, baseline] = useState<Point[]>([]),
    [segment, filter] = useState("All"),
    [detail, open] = useState<Rows[number] | null>(null),
    [pages, landing] = useState<Awaited<ReturnType<typeof queryPages>>>([]),
    [trend, draw] = useState<Point[]>([]),
    [view, tab] = useState("Queries"),
    [extra, load] = useState<Rows | null>(null),
    [note, info] = useState(""),
    [message, warn] = useState(""),
    [progress, wait] = useState(false),
    [issue, error] = useState(""),
    [reading, spin] = useState(false);
  const token = useRef(access);
  token.current = access;
  useEffect(() => {
    if (!report) return;
    let active = true;
    const { site, country, phrase, prevStart, prevEnd, startDate, endDate } =
      report;
    const current = { startDate, endDate },
      past = { startDate: prevStart, endDate: prevEnd };
    const get = (period: typeof current, d: "query" | "date") =>
      performanceReport(
        token.current(),
        site,
        28,
        phrase,
        country,
        period,
        d,
      ).then((x) => x.rows);
    wait(true);
    Promise.allSettled([
      get(current, "date"),
      get(past, "date"),
      get(past, "query"),
    ]).then(([a, b, c]) => {
      if (!active) return;
      if (a.status === "fulfilled") chart(series(a.value));
      if (b.status === "fulfilled") baseline(series(b.value));
      if (c.status === "fulfilled") old(c.value);
      if ([a, b, c].some((x) => x.status === "rejected"))
        warn(
          "Some history could not be loaded. Only available observations are shown.",
        );
      wait(false);
    });
    return () => {
      active = false;
    };
  }, [report]);
  useEffect(() => {
    if (!report || !detail) return;
    let active = true;
    const { site, startDate, endDate, country } = report;
    const dates = { startDate, endDate };
    spin(true);
    error("");
    landing([]);
    draw([]);
    Promise.allSettled([
      queryPages(token.current(), site, dates, detail.query, country),
      performanceReport(
        token.current(),
        site,
        28,
        detail.query,
        country,
        dates,
        "date",
        true,
      ),
    ]).then(([a, b]) => {
      if (!active) return;
      if (a.status === "fulfilled") landing(a.value);
      if (b.status === "fulfilled") draw(series(b.value.rows));
      if (a.status === "rejected" || b.status === "rejected")
        error("Google could not return all details. Try reconnecting.");
      spin(false);
    });
    return () => {
      active = false;
    };
  }, [detail, report]);
  const cache = useRef(new Map<string, Promise<Rows>>());
  const [pageUrl, inspect] = useState("");
  const [failure, failed] = useState(false);
  const [retry, again] = useState(0);
  const remote = ["Top pages", "Countries", "Devices"].includes(view);
  useEffect(() => {
    if (!report || !remote) return;
    const { site, country, phrase, startDate, endDate } = report;
    let active = true;
    failed(false);
    load(null);
    const key = JSON.stringify([report, view, pageUrl]);
    let pending = cache.current.get(key);
    if (!pending) {
      const dim = pageUrl
        ? "query"
        : view === "Top pages"
          ? "page"
          : view === "Devices"
            ? "device"
            : "country";
      pending = performanceReport(
        token.current(),
        site,
        28,
        phrase,
        country,
        { startDate, endDate },
        dim,
        false,
        pageUrl,
      ).then((d) => d.rows);
      if (cache.current.size >= 10)
        cache.current.delete(cache.current.keys().next().value!);
      cache.current.set(key, pending);
    }
    pending
      .then((r) => {
        if (active) load(r);
      })
      .catch(() => {
        cache.current.delete(key);
        if (active) failed(true);
      });
    return () => {
      active = false;
    };
  }, [view, report, pageUrl, retry, remote]);
  const lab = useMemo(
    () => (view === "Click Lab" ? clickLab(rows) : []),
    [rows, view],
  );
  const actions = useMemo(
    () => (view === "Opportunities" ? opportunities(rows, prior) : []),
    [rows, prior, view],
  );
  function queryCell(r: Rows[number]) {
    return report ? (
      <button
        className="textBtn"
        key="query"
        onClick={() => {
          filter("All");
          open(r);
        }}
      >
        {r.query}
      </button>
    ) : (
      r.query
    );
  }
  const { deltas, lost } = useMemo(
    () => changes(rows, prior || []),
    [rows, prior],
  );
  const selected = useMemo(
    () =>
      segment === "Lost"
        ? lost
        : rows.filter((r, i) => {
            const n = deltas[i];
            switch (segment) {
              case "Questions":
                return /^(who|how|why|where|which|can|when|what|is|does|რა|როგორ|რატომ|სად|როდის|რომელი)\s|\?$/iu.test(
                  r.query,
                );
              case "No clicks":
                return !r.clicks && r.impressions > 0;
              case "Positions 4–20":
                return (
                  r.position !== null && r.position >= 4 && r.position <= 20
                );
              case "Improved":
                return typeof n === "number" && n > 0;
              case "Declined":
                return typeof n === "number" && n < 0;
              case "New":
                return n === "New";
              default:
                return true;
            }
          }),
    [rows, segment, lost, deltas],
  );
  const table = useMemo(() => {
    const delta = new Map(rows.map((r, i) => [r.query, deltas[i]]));
    return selected.map((r) => {
      const n = prior ? delta.get(r.query) : null;
      return [
        report ? (
          <button key="k" className="textBtn" onClick={() => open(r)}>
            {r.query}
          </button>
        ) : (
          r.query
        ),
        r.clicks,
        r.impressions,
        r.ctr === null ? "N/A" : fmt(r.ctr * 100, "%"),
        fmt(r.position),
        typeof n === "number" ? (
          <span key="d" className={n > 0 ? "gain" : n < 0 ? "loss" : ""}>
            {n > 0 ? "+" : ""}
            {n}
          </span>
        ) : (
          (n ?? "N/A")
        ),
        classifyIntent(r.query, /[ა-ჰ]/.test(r.query) ? "Georgian" : "English"),
        "N/A",
        "N/A",
        "N/A",
        "N/A",
        report ? (
          <button className="textBtn" key="u" onClick={() => open(r)}>
            View pages ↗
          </button>
        ) : (
          "N/A"
        ),
      ];
    });
  }, [rows, selected, prior, deltas, report]);
  async function save(keys: string[]) {
    const p = state.project;
    if (!p || (report && !matches(p.origin, report.site))) {
      info("Select a matching project first.");
      return;
    }
    const name = prompt("Keyword list name", "Tracked keywords")?.trim();
    if (!name) return;
    try {
      await api({
        action: "observe",
        kind: "list",
        project: p.id,
        data: { name, keywords: keys },
      });
      info("Saved to Rank Tracker · " + p.name);
      window.dispatchEvent(new Event("projects:update"));
    } catch (e) {
      info(e instanceof Error ? e.message : "Could not save list");
    }
  }
  const aggregate = combine(
    rows.map((r) => ({
      ...r,
      ctr: r.ctr === null ? null : r.ctr * 100,
      date: "2000-01-01",
    })),
    "Monthly",
  )[0];
  const buckets = [
    [1, 3],
    [4, 10],
    [11, 20],
    [21, 50],
    [51, 100],
    [101, Infinity],
  ];
  const now = combine(
      daily.map((p) => ({ ...p, date: "2000-01-01" })),
      "Monthly",
    )[0],
    before = combine(
      prev.map((p) => ({ ...p, date: "2000-01-01" })),
      "Monthly",
    )[0];
  return (
    <>
      {!report && rows.length > 0 && (
        <div className="tiles">
          {organic.map((m) => (
            <Tile
              key={m.key}
              metric={m}
              points={[]}
              value={aggregate?.[m.key]}
            />
          ))}
          <Tile
            metric={{
              key: "queries",
              label: "Imported queries",
              color: "#276cde",
            }}
            value={rows.length}
            points={[]}
          />
        </div>
      )}
      {report && (
        <>
          <div className="tiles">
            {organic.map((m) => (
              <Tile
                key={m.key}
                metric={m}
                points={daily}
                value={now?.[m.key]}
                previous={before?.[m.key]}
                href="#data"
              />
            ))}
            <Tile
              metric={{
                key: "queries",
                label: "Organic keywords",
                color: "#276cde",
              }}
              value={rows.length}
              previous={prior?.length}
              points={[]}
              href="#data"
            />
          </div>
          {progress ? (
            <div className="skeleton" role="status">
              Loading performance…
            </div>
          ) : (
            <Chart points={daily} previous={prev} />
          )}
        </>
      )}
      {message && <p role="alert">{message}</p>}
      <div className="distribution">
        <strong>Ranking distribution</strong>
        {buckets.map(([a, b]) => {
          const count = rows.filter(
            (r) =>
              r.position !== null &&
              Math.ceil(r.position) >= a &&
              Math.ceil(r.position) <= b,
          ).length;
          return (
            <span key={a}>
              {b === Infinity ? "100+" : a + "–" + b} <b>{count}</b>
              <i
                style={{
                  width: (100 * count) / Math.max(1, rows.length) + "%",
                }}
              />
            </span>
          );
        })}
      </div>
      <div className="line" id="data">
        {[
          "Queries",
          "Opportunities",
          "Click Lab",
          ...(report ? ["Top pages", "Countries", "Devices"] : []),
        ].map((t) => (
          <button
            key={t}
            aria-pressed={t === view}
            onClick={() => {
              if (t !== view || pageUrl) {
                load(null);
                failed(false);
                inspect("");
                tab(t);
              }
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {view === "Opportunities" ? (
        <>
          <p>
            Review lost clicks, positions 11–20 and top 10 queries without
            clicks. Click changes use matching queries from the previous period.
          </p>
          <DataTable
            name="opportunities"
            key="opportunities"
            bulk={save}
            columns={[
              "Query",
              "Signal",
              "Next step",
              "Clicks",
              "Click change",
              "Impressions",
              "Position",
            ]}
            rows={actions.map(({ row: r, reason, action, change }) => [
              queryCell(r),
              reason,
              action,
              r.clicks,
              change ?? "N/A",
              r.impressions,
              fmt(r.position),
            ])}
          />
        </>
      ) : view === "Click Lab" ? (
        <>
          <p>
            What if each query matched the CTR of other queries in its position
            range? Estimates use at least five other queries and 100 peer
            impressions in this report. Actual results can differ.
          </p>
          {lab.length ? (
            <DataTable
              name="click-lab"
              key="lab"
              bulk={save}
              columns={[
                "Query",
                "Est. extra clicks",
                "Actual clicks",
                "Impressions",
                "Actual CTR",
                "Peer CTR",
                "Position range",
                "Peers",
              ]}
              rows={lab.map(({ row: r, gain, reference, group, count }) => [
                queryCell(r),
                gain,
                r.clicks,
                r.impressions,
                fmt(100 * r.ctr!, "%"),
                fmt(100 * reference, "%"),
                group,
                count,
              ])}
            />
          ) : (
            <p role="status">
              No measurable gap with sufficient data. Try a longer date range or
              remove the query filter.
            </p>
          )}
        </>
      ) : remote ? (
        <>
          {pageUrl && (
            <div className="line">
              <button
                onClick={() => {
                  inspect("");
                  load(null);
                }}
              >
                ← Top pages
              </button>
              <span style={{ overflowWrap: "anywhere" }}>
                {pageUrl} · Up to 250 queries
              </span>
            </div>
          )}
          {failure ? (
            <button onClick={() => again((n) => n + 1)}>Retry report</button>
          ) : extra ? (
            <DataTable
              key={pageUrl || view}
              name={pageUrl ? "page-queries" : view}
              bulk={pageUrl ? save : undefined}
              columns={[
                pageUrl ? "Query" : view,
                "Clicks",
                "Impressions",
                "CTR",
                "Position",
                ...(view === "Top pages" && !pageUrl ? ["Breakdown"] : []),
              ]}
              rows={extra.map((r) => [
                r.query,
                r.clicks,
                r.impressions,
                r.ctr === null ? "N/A" : fmt(100 * r.ctr, "%"),
                fmt(r.position),
                ...(view === "Top pages" && !pageUrl
                  ? [
                      <button
                        key="inspect"
                        className="textBtn"
                        onClick={() => {
                          load(null);
                          inspect(r.query);
                        }}
                      >
                        View queries
                      </button>,
                    ]
                  : []),
              ])}
            />
          ) : (
            <p role="status">Loading…</p>
          )}
        </>
      ) : (
        <>
          <div className="line">
            {[
              "All",
              "Questions",
              "No clicks",
              "Positions 4–20",
              ...(prior ? ["New", "Lost", "Improved", "Declined"] : []),
            ].map((x) => (
              <button
                key={x}
                aria-pressed={segment === x}
                onClick={() => filter(x)}
              >
                {x}
              </button>
            ))}
          </div>
          <small>
            {segment === "Lost"
              ? "Previous period values · Missing in this report does not prove a lost ranking. "
              : ""}
            {selected.length.toLocaleString()} queries · Intent estimated from
            wording.
            {report ? " Select a query for its trend and ranking URLs." : ""}
          </small>
          {report && selected.length > 0 && segment !== "Lost" && (
            <SaveReport
              property={report.site}
              kind="search"
              items={selected}
              period={
                report.startDate +
                " – " +
                report.endDate +
                (report.country ? " " + report.country : "")
              }
            />
          )}

          <DataTable
            columns={[
              "Search query",
              "Clicks",
              "Impressions",
              "CTR",
              "Avg. position",
              "Change",
              "Intent",
              "Volume",
              "Difficulty",
              "CPC",
              "Ads competition",
              "Ranking URL",
            ]}
            rows={table}
            bulk={save}
          />
        </>
      )}
      {note && <p role="status">{note}</p>}
      {detail && (
        <Drawer title={detail.query} close={() => open(null)}>
          <p>
            {segment === "Lost" ? "Previous period" : "Report"} ·{" "}
            {detail.clicks} clicks · {detail.impressions} impressions · Position{" "}
            {fmt(detail.position)}
          </p>
          {reading ? (
            <div className="skeleton">Loading query details…</div>
          ) : (
            <>
              {issue && <p role="alert">{issue}</p>}
              <Chart points={trend} title="Query history" />
              <h3>Landing pages · current period</h3>
              {pages.length ? (
                <DataTable
                  columns={["Ranking URL", "Clicks", "Impressions", "Position"]}
                  rows={pages.map((r) => [
                    r.page,
                    r.clicks,
                    r.impressions,
                    fmt(r.position),
                  ])}
                />
              ) : (
                <p>No landing pages returned.</p>
              )}
            </>
          )}
        </Drawer>
      )}
    </>
  );
}
