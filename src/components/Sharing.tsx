"use client";
import { useState } from "react";
import DataTable from "./DataTable";
import { useScope } from "./Scope";
type Reader = { viewer: string; label: string; expires: number };
type Summary = {
  origin: string;
  name: string;
  market: string;
  language: string;
  health: number | null;
  audited: number | null;
  queries: number | null;
  searched: number | null;
  active: number;
  issues: number;
  expires: number;
};
const date = (t: number | null) => (t ? new Date(t).toLocaleDateString() : "—");
export default function Sharing() {
  const {
    state: { project },
  } = useScope();
  return (
    <Panel key={project?.id} id={project?.id || ""} site={project?.origin} />
  );
}
function Panel({ id, site }: { id: string; site?: string }) {
  const [readers, set] = useState<Reader[]>(),
    [reports, list] = useState<Summary[]>(),
    [code, mine] = useState(""),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [label, name] = useState(""),
    [viewer, edit] = useState("");
  async function run(action: string, member?: string) {
    wait(true);
    warn("");
    try {
      const res = await fetch("/api/monitors", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          project: id,
          viewer: member,
          label: action === "grant" ? label : undefined,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw Error(d.message || "Unable to open reports.");
      if (d.code) {
        mine(d.code);
        list(d.reports);
      } else set(d.readers);
      if (action === "grant") {
        name("");
        edit("");
      }
    } catch (e) {
      warn(e instanceof Error ? e.message : "Please retry.");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="paper">
      <div className="line">
        <h2>Team reports</h2>
        <span className="push" />
        <button disabled={busy} onClick={() => run("shared")}>
          Shared with me
        </button>
        {id && (
          <button disabled={busy} onClick={() => run("readers")}>
            Manage readers
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">Updating access…</p>}
      {reports && (
        <>
          <label>
            Your member code
            <input readOnly value={code} onFocus={(e) => e.target.select()} />
          </label>
          <small>
            Give this code to the project owner. Refresh Shared with me to check
            for updates.
          </small>
          {reports.length ? (
            <DataTable
              name="shared-summaries"
              columns={[
                "Project",
                "Website",
                "Market",
                "Language",
                "Health",
                "Last audit",
                "Search rows",
                "Last report",
                "Active checks",
                "Check errors",
                "Expires",
              ]}
              rows={reports.map((r) => [
                r.name,
                r.origin,
                r.market,
                r.language,
                r.health ?? "—",
                date(r.audited),
                r.queries ?? "—",
                date(r.searched),
                r.active,
                r.issues,
                date(r.expires),
              ])}
            />
          ) : (
            <p>No active shared reports.</p>
          )}
        </>
      )}
      {readers && (
        <>
          <h3>Read-only access · {site}</h3>
          <p>
            Share the project name, site, market, language, latest saved audit
            score, search row count, dates and monitoring counts for 30 days.
            Ask the recipient for their member code under Reports → Shared with
            me.
          </p>
          <form
            className="line"
            onSubmit={(e) => {
              e.preventDefault();
              if (
                confirm(
                  "Share the summary for " +
                    site +
                    " with " +
                    label +
                    " (" +
                    viewer +
                    ") for 30 days?",
                )
              )
                void run("grant", viewer);
            }}
          >
            <label>
              Reader label
              <input
                required
                maxLength={48}
                value={label}
                onChange={(e) => name(e.target.value)}
              />
            </label>
            <label>
              Member code
              <input
                required
                pattern="[a-f0-9]{32}"
                value={viewer}
                onChange={(e) => edit(e.target.value.trim())}
              />
            </label>
            <button
              className="primary"
              disabled={busy || !label.trim() || viewer.length !== 32}
            >
              Grant read access
            </button>
          </form>
          {readers.map((r) => (
            <div key={r.viewer} className="line">
              <strong>{r.label}</strong>
              <small>
                …{r.viewer.slice(-6)} · expires {date(r.expires)}
              </small>
              <button disabled={busy} onClick={() => run("revoke", r.viewer)}>
                Revoke
              </button>
            </div>
          ))}
          {!readers.length && <p>No readers for this project.</p>}
        </>
      )}
    </section>
  );
}
