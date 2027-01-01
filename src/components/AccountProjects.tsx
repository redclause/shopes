"use client";
import { useEffect, useState } from "react";
import {
  matches,
  projectUrl,
  type Project,
  type Snapshot,
  type QueryRow,
  type AuditRow,
} from "../lib/workspace";
import s from "./AccountProjects.module.css";
async function api<T>(body?: unknown, query = ""): Promise<T> {
  const res = await fetch("/api/workspace" + query, {
    cache: "no-store",
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Could not load workspace.");
  return data;
}
const error = (e: unknown) =>
  e instanceof Error ? e.message : "Request failed.";
function useProjects() {
  const [projects, set] = useState<Project[]>([]),
    [notice, warn] = useState(""),
    [ready, done] = useState(false);
  async function reload() {
    try {
      set(await api<Project[]>());
      warn("");
      done(true);
    } catch (e) {
      warn(error(e));
    }
  }
  useEffect(() => {
    void reload();
    window.addEventListener("projects:update", reload);
    return () => window.removeEventListener("projects:update", reload);
  }, []);
  return { projects, notice, ready, reload };
}
function Notice({ text }: { text: string }) {
  return (
    <span role="status">
      {text}{" "}
      {text.includes("Sign in once") && (
        <a href="/login?callbackUrl=%2Fdashboard">Sign in</a>
      )}
    </span>
  );
}
export function SaveReport({
  kind,
  property,
  items,
  period,
}: {
  kind: "audit" | "search";
  property: string;
  items: AuditRow[] | QueryRow[];
  period?: string;
}) {
  const { projects, notice, ready } = useProjects();
  const choices = projects.filter((p) => matches(p.origin, property));
  const [id, select] = useState(""),
    [msg, status] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => status(""), [items]);
  const project = choices.find((x) => x.id === id) || choices[0];
  async function save() {
    wait(true);
    status("");
    try {
      await api({
        action: "save",
        project: project.id,
        kind,
        data: { property, period, items: items.slice(0, 100) },
      });
      status("Saved to " + project.name);
      window.dispatchEvent(new Event("projects:update"));
    } catch (e) {
      status(error(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className={s.actions}>
      {notice ? (
        <Notice text={notice} />
      ) : ready && !project ? (
        <a href="/dashboard#projects">
          Add a matching account project to save this report →
        </a>
      ) : project ? (
        <>
          <select
            aria-label="Save to project"
            value={project.id}
            onChange={(e) => {
              select(e.target.value);
              status("");
            }}
          >
            {choices.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button disabled={!items.length || busy} onClick={save}>
            Save {Math.min(items.length, 100)}{" "}
            {kind === "audit" ? "pages" : "queries"} to account
          </button>
          <span role="status">{msg}</span>
        </>
      ) : null}
    </div>
  );
}
type Payload = {
  items: QueryRow[] | AuditRow[];
  period?: string;
  property?: string;
};
function History({
  project,
  refresh,
}: {
  project: Project;
  refresh: () => Promise<void>;
}) {
  const [list, set] = useState<Snapshot[]>([]),
    [id, select] = useState(""),
    [msg, warn] = useState(""),
    [data, show] = useState<Payload>(),
    [before, prior] = useState<Payload>();
  const base = "?project=" + encodeURIComponent(project.id);
  const current = list.find((x) => x.id === id);
  const previous = list
    .slice(list.findIndex((x) => x.id === id) + 1)
    .find((x) => x.kind === current?.kind);
  async function load() {
    const rows = await api<Snapshot[]>(undefined, base);
    set(rows);
    select(rows[0]?.id || "");
  }
  useEffect(() => {
    load().catch((e) => warn(error(e)));
  }, [project.id]);
  useEffect(() => {
    let alive = true;
    show(undefined);
    prior(undefined);
    if (!id) return;
    const get = async (key: string) =>
      JSON.parse(
        (
          await api<Snapshot[]>(
            undefined,
            base + "&id=" + encodeURIComponent(key),
          )
        )[0].payload,
      ) as Payload;
    Promise.all([get(id), previous ? get(previous.id) : undefined])
      .then(([a, b]) => {
        if (alive) {
          show(a);
          prior(b);
        }
      })
      .catch(() => {
        if (alive) warn("Report unavailable.");
      });
    return () => {
      alive = false;
    };
  }, [id, previous?.id]);
  async function remove() {
    if (!confirm("Delete this saved report?")) return;
    try {
      await api({ action: "deleteReport", project: project.id, id });
      await load();
      await refresh();
    } catch (e) {
      warn(error(e));
    }
  }
  const ranks = new Map(
    ((before?.items as QueryRow[]) || []).map((r) => [r.query, r.position]),
  );
  return (
    <section className={s.history}>
      <div className={s.actions}>
        <strong>{project.name}</strong>
        {list.length ? (
          <>
            <select
              aria-label="Saved report"
              value={id}
              onChange={(e) => select(e.target.value)}
            >
              {list.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.kind === "audit" ? "Site audit" : "Search Console"} ·{" "}
                  {new Date(r.saved).toLocaleString()}
                </option>
              ))}
            </select>
            <button onClick={remove}>Delete report</button>
          </>
        ) : (
          <span>No saved reports</span>
        )}
        {msg}
      </div>
      {data && current && (
        <>
          <p>
            {current.kind === "audit"
              ? "Checks passed: " + current.score + "%"
              : data.property + " · " + data.period}{" "}
            {previous &&
              " · Previous: " +
                (current.kind === "audit"
                  ? previous.score + "% across " + previous.rows + " pages"
                  : before?.period || "—")}
          </p>
          <div className={s.scroll}>
            <table>
              {current.kind === "audit" ? (
                <>
                  <thead>
                    <tr>
                      <th>URL</th>
                      <th>HTTP</th>
                      <th>Errors</th>
                      <th>Warnings</th>
                      <th>Issues</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.items as AuditRow[]).map((r, i) => (
                      <tr key={i}>
                        <td>{r.url}</td>
                        <td>{r.status || "—"}</td>
                        <td>{r.errors}</td>
                        <td>{r.warnings}</td>
                        <td>{r.issues || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </>
              ) : (
                <>
                  <thead>
                    <tr>
                      <th>Query</th>
                      <th>Clicks</th>
                      <th>Impressions</th>
                      <th>Position</th>
                      <th>Previous position</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.items as QueryRow[]).map((r, i) => (
                      <tr key={i}>
                        <td>{r.query}</td>
                        <td>{r.clicks}</td>
                        <td>{r.impressions}</td>
                        <td>{r.position?.toFixed(1) ?? "—"}</td>
                        <td>
                          {data.property === before?.property &&
                          data.period?.split(" ")[3] ===
                            before?.period?.split(" ")[3]
                            ? (ranks.get(r.query)?.toFixed(1) ?? "—")
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </>
              )}
            </table>
          </div>
        </>
      )}
    </section>
  );
}
export default function AccountProjects() {
  const { projects, notice, ready, reload } = useProjects();
  const [adding, toggle] = useState(false),
    [opened, open] = useState(""),
    [msg, warn] = useState(""),
    [busy, wait] = useState(false);
  const active = projects.find((p) => p.id === opened);
  async function change(body: unknown) {
    wait(true);
    warn("");
    try {
      await api(body);
      toggle(false);
      await reload();
    } catch (e) {
      warn(error(e));
    } finally {
      wait(false);
    }
  }
  return (
    <section className={s.panel}>
      <div className={s.head}>
        <h2>Account projects {ready && <small> · {projects.length}</small>}</h2>
        {ready && (
          <button onClick={() => toggle(!adding)}>
            {adding ? "Cancel" : "+ New project"}
          </button>
        )}
      </div>
      {adding && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const v = Object.fromEntries(new FormData(e.currentTarget));
            try {
              projectUrl(String(v.url));
              void change({ action: "create", ...v });
            } catch {
              warn("Enter a valid store domain.");
            }
          }}
        >
          {["name", "url", "market", "language"].map((n, i) => (
            <label key={n}>
              {["Project", "Website", "Market", "Language"][i]}
              <input
                name={n}
                required
                maxLength={n === "url" ? 2048 : 80}
                placeholder={
                  ["Store name", "example.com", "Georgia", "Georgian"][i]
                }
              />
            </label>
          ))}
          <button disabled={busy}>Save project</button>
        </form>
      )}
      <Notice text={msg || notice} />
      {ready && (
        <div className={s.scroll}>
          <table>
            <thead>
              <tr>
                {[
                  "Store",
                  "Market",
                  "Last audit",
                  "Checks passed",
                  "Saved queries",
                  "Actions",
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.name}</strong>
                    <br />
                    {p.origin}
                  </td>
                  <td>
                    {p.market} · {p.language}
                  </td>
                  <td>
                    {p.audited ? new Date(p.audited).toLocaleDateString() : "—"}
                  </td>
                  <td>{p.score === null ? "—" : p.score + "%"}</td>
                  <td>{p.keywords ?? "—"}</td>
                  <td>
                    <div className={s.actions}>
                      <a
                        href={
                          "/audit?url=" +
                          encodeURIComponent(p.origin) +
                          "&mode=site"
                        }
                      >
                        Audit
                      </a>
                      <a href="#search">Search Console</a>
                      <button onClick={() => open(p.id === opened ? "" : p.id)}>
                        History
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => {
                          if (
                            confirm(
                              "Delete " + p.name + " and all saved reports?",
                            )
                          )
                            void change({
                              action: "deleteProject",
                              project: p.id,
                            });
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {active && (
        <History
          project={active}
          key={active.id + ":" + active.audited + ":" + active.keywords}
          refresh={reload}
        />
      )}
      <p>
        Save up to 20 reports per type per project. The oldest is replaced when
        you reach the limit.
      </p>
    </section>
  );
}
