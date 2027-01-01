"use client";
import { useEffect, useState, useRef } from "react";
import {
  matches,
  projectUrl,
  type Project,
  type Snapshot,
  type QueryRow,
  type AuditRow,
} from "../lib/workspace";
import s from "./AccountProjects.module.css";
export async function api<T>(body?: unknown, query = ""): Promise<T> {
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
const regions =
    "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW",
  langs =
    "aa ab ae af ak am an ar as av ay az ba be bg bh bi bm bn bo br bs ca ce ch co cr cs cu cv cy da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu hy hz ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb lg li ln lo lt lu lv mg mh mi mk ml mn mr ms mt my na nb nd ne ng nl nn no nr nv ny oc oj om or os pa pi pl ps pt qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt tw ty ug uk ur uz ve vi vo wa wo xh yi yo za zh zu";
function ProjectOptions({
  name,
  label,
}: {
  name: "market" | "language";
  label: string;
}) {
  const [selected, set] = useState<string[]>([]),
    [filter, search] = useState("");
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (event: Event) => {
      if (box.current && !box.current.contains(event.target as Node))
        box.current.open = false;
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  const names = new Intl.DisplayNames(["en"], {
    type: name === "market" ? "region" : "language",
  });
  const list = (name === "market" ? regions : langs)
    .split(" ")
    .map((code) => names.of(code) || code)
    .sort();
  return (
    <div className={s.picker}>
      <span>{label}</span>
      <input type="hidden" name={name} value={selected.join(", ")} />
      <details
        ref={box}
        onKeyDown={(e) => {
          if (e.key === "Escape") e.currentTarget.open = false;
        }}
      >
        <summary>
          {selected.length
            ? selected.slice(0, 2).join(", ") +
              (selected.length > 2 ? " +" + (selected.length - 2) : "")
            : "Select " + label.toLowerCase()}
        </summary>
        <div className={s.choice}>
          <input
            type="search"
            aria-label={"Search " + label}
            placeholder="Search"
            value={filter}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
            }}
          />
          {list
            .filter((x) => x.toLowerCase().includes(filter.toLowerCase()))
            .map((x) => (
              <label key={x}>
                <input
                  type="checkbox"
                  checked={selected.includes(x)}
                  onChange={(e) =>
                    set(
                      e.target.checked
                        ? [...selected, x]
                        : selected.filter((v) => v !== x),
                    )
                  }
                />
                {x}
              </label>
            ))}
        </div>
      </details>
    </div>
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
              if (!v.market || !v.language) {
                warn("Choose at least one market and language.");
                return;
              }
              projectUrl(String(v.url));
              void change({ action: "create", ...v });
            } catch {
              warn("Enter a valid store domain.");
            }
          }}
        >
          {["name", "url"].map((n, i) => (
            <label key={n}>
              {["Project", "Website"][i]}
              <input
                name={n}
                required
                maxLength={n === "url" ? 2048 : 80}
                placeholder={["Store name", "example.com"][i]}
              />
            </label>
          ))}
          <ProjectOptions name="market" label="Markets" />
          <ProjectOptions name="language" label="Languages" />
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
