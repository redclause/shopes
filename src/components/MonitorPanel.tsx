"use client";
import { useEffect, useState } from "react";
import { BellRing, CalendarClock, Trash2 } from "lucide-react";
import { changes, type Reading } from "../lib/monitoring";
import Chart from "./Chart";
import DataTable from "./DataTable";
import { useScope } from "./Scope";
import s from "./Insights.module.css";
const labels = {
  rank: "Organic position",
  product: "Price & stock",
  page: "Competitor page",
  link: "Referring page",
};
type Watch = {
  id: string;
  kind: keyof typeof labels;
  target: string;
  due: number;
  last_check: number | null;
  issue: string | null;
  history: string;
};
const date = (at: number) => new Date(at).toLocaleString();
const samples = (w: Watch) => JSON.parse(w.history) as Reading[];
function updates(w: Watch) {
  const [now, prior] = samples(w);
  return w.issue ? [w.issue] : now ? changes(now, prior) : [];
}
export default function MonitorPanel() {
  const {
    state: { project },
  } = useScope();
  return project ? (
    <Board
      key={project.id}
      project={project.id}
      host={new URL(project.origin).hostname}
    />
  ) : (
    <section className="paper">
      <a href="#projects">Select a project to track daily changes →</a>
    </section>
  );
}
function Board({ project, host }: { project: string; host: string }) {
  const [rows, set] = useState<Watch[]>([]),
    [kind, choose] = useState<Watch["kind"]>("rank"),
    [target, edit] = useState(""),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [alerts, only] = useState(false);
  async function load(action: string, id?: string, signal?: AbortSignal) {
    if (
      action === "remove" &&
      !confirm("Remove this monitor and its saved checks?")
    )
      return;
    wait(true);
    warn("");
    try {
      const r = await fetch("/api/monitors", {
        method: "POST",
        cache: "no-store",
        signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          project,
          id,
          ...(action === "create" ? { kind, target } : {}),
        }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.message || "Unable to load monitors.");
      if (signal?.aborted) return;
      set(d.rows);
      if (action === "create") {
        edit("");
        only(false);
      }
    } catch (e) {
      if (!signal?.aborted)
        warn(e instanceof Error ? e.message : "Check failed.");
    } finally {
      if (!signal?.aborted) wait(false);
    }
  }
  useEffect(() => {
    const c = new AbortController();
    void load("list", undefined, c.signal);
    return () => c.abort();
  }, [project]);
  const flagged = rows.filter((x) => updates(x).length);
  const links = rows
    .filter((w) => w.kind === "link")
    .map((w) => {
      const [a, b] = samples(w);
      const linked = a?.value.startsWith("Linked");
      const state = !w.due
        ? "Paused"
        : w.issue
          ? "Check failed"
          : !a
            ? "Pending"
            : linked
              ? b?.value === "No link detected"
                ? "New"
                : "Verified"
              : b?.value.startsWith("Linked")
                ? "Lost"
                : "Not detected";
      return {
        state,
        source: w.target,
        domain: new URL(w.target).hostname.replace(/^www\./, ""),
        a,
      };
    });
  const current = links.filter((l) => ["New", "Verified"].includes(l.state));
  return (
    <section className={"paper " + s.panel}>
      <div className="line">
        <h2>Daily checks · {host}</h2>
        <span className="push" />
        <button disabled={busy} onClick={() => load("list")}>
          Refresh results
        </button>
      </div>
      <form
        className={s.collect}
        onSubmit={(e) => {
          e.preventDefault();
          void load("create");
        }}
      >
        <label>
          Monitor
          <select
            value={kind}
            onChange={(e) => {
              choose(e.target.value as Watch["kind"]);
              edit("");
            }}
          >
            {Object.entries(labels).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          {kind === "rank" ? "Public keyword" : "Public HTTPS URL"}
          <input
            value={target}
            maxLength={kind === "rank" ? 100 : 1500}
            required
            onChange={(e) => edit(e.target.value)}
            placeholder={
              kind === "rank"
                ? "Enter a search phrase"
                : "https://store.example/products/item"
            }
          />
        </label>
        <button className="primary" disabled={busy || !target.trim()}>
          <CalendarClock size={16} /> Start daily checks
        </button>
      </form>
      <small>
        {
          {
            rank: "Uses the exact verified site, all countries and the reporting day three days earlier. Missing data is not a lost rank.",
            page: "Compares terms in public titles and headings. These are content edits, not observed rankings.",
            product:
              "Checks the main public offer and availability. Use a stable product URL without parameters.",
            link: "Supply an external page to check for a link to this project’s host.",
          }[kind]
        }{" "}
        The queue runs hourly. Each monitor retains up to 30 readings. Up to 12
        monitors per account.
      </small>
      {links.length > 0 && (
        <>
          <h3>
            Backlink index · {current.length} verified pages ·{" "}
            {new Set(current.map((l) => l.domain)).size} referring domains
          </h3>
          <small>
            First matching link per monitored page. Evidence shows the last
            successful check.
          </small>
          <DataTable
            name="monitored-links"
            columns={[
              "Referring page",
              "Status",
              "Domain",
              "Anchor",
              "Destination",
              "Attributes",
              "Last evidence",
            ]}
            rows={links.map(({ source, state, domain, a }) => [
              source,
              state,
              domain,
              a?.link?.anchor || "—",
              a?.link?.destination || "—",
              a?.link
                ? a.link.nofollow
                  ? "Nofollow / UGC / sponsored"
                  : "No nofollow"
                : "—",
              a ? date(a.at) : "—",
            ])}
          />
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="line">
        <button aria-pressed={!alerts} onClick={() => only(false)}>
          All · {rows.length}
        </button>
        <button aria-pressed={alerts} onClick={() => only(true)}>
          <BellRing size={15} /> Alerts · {flagged.length}
        </button>
        {busy && <span role="status">Updating…</span>}
      </div>
      {!busy && !error && !(alerts ? flagged : rows).length && (
        <p>
          {alerts
            ? "No changes or errors in the latest checks."
            : "Start a check to collect your first reading. Daily changes appear here after the second reading."}
        </p>
      )}
      {(alerts ? flagged : rows).map((w) => {
        const history = samples(w),
          latest = history[0],
          rank = w.kind === "rank";
        const plotted = history
          .slice()
          .reverse()
          .map((x) => ({
            date: x.date || new Date(x.at).toISOString().slice(0, 10),
            position: x.position,
            impressions: x.impressions,
            price:
              x.currency && x.currency === latest?.currency
                ? x.price
                : undefined,
          }));
        return (
          <article key={w.id} className={s.entry}>
            <div className="line">
              <strong>{w.target}</strong>
              <span className={s.tag}>{labels[w.kind]}</span>
              <span className="push" />
              <button
                disabled={busy}
                onClick={() => load(w.due ? "pause" : "resume", w.id)}
              >
                {w.due ? "Pause" : "Resume"}
              </button>
              <button
                disabled={busy}
                aria-label={"Remove " + w.target}
                onClick={() => load("remove", w.id)}
              >
                <Trash2 size={15} />
              </button>
            </div>
            <div className="line">
              <b>{latest?.value || "Awaiting first reading"}</b>
              <small>
                {w.last_check ? "Last check " + date(w.last_check) : ""} ·{" "}
                {!w.due
                  ? "Paused"
                  : w.due <= Date.now()
                    ? "Queued"
                    : "Due " + date(w.due)}
              </small>
            </div>
            {updates(w).map((note) => (
              <p key={note} className={s.note}>
                {note}
              </p>
            ))}
            {history.length > 0 && (
              <details>
                <summary>History · {history.length}</summary>
                {plotted.filter((x) =>
                  rank ? x.position != null : x.price != null,
                ).length > 1 && (
                  <Chart
                    points={plotted}
                    title={w.target}
                    metrics={
                      rank
                        ? [
                            {
                              key: "position",
                              label: "Avg. position",
                              color: "#175ba0",
                            },
                          ]
                        : [
                            {
                              key: "price",
                              label: "Price · " + latest.currency,
                              color: "#128069",
                            },
                          ]
                    }
                  />
                )}
                <DataTable
                  name={"monitor-" + w.kind}
                  columns={[
                    "Date",
                    "Reading",
                    ...(rank
                      ? ["Clicks", "Impressions"]
                      : w.kind === "page"
                        ? ["Terms"]
                        : []),
                  ]}
                  rows={history.map((h) => [
                    h.date || date(h.at),
                    h.value,
                    ...(rank
                      ? [h.clicks ?? "—", h.impressions ?? "—"]
                      : w.kind === "page"
                        ? [h.terms?.join(", ") || "—"]
                        : []),
                  ])}
                />
              </details>
            )}
          </article>
        );
      })}
    </section>
  );
}
