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
import {useScope} from "./Scope";
import {FolderOpen,ScanSearch,Clock3,Trash2,ChartNoAxesCombined,ClipboardList} from "lucide-react";
import {exportCSV} from "./DataTable";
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
function useProjects(){
  const {state:{projects,projectError,ready}}=useScope();
  async function reload(){window.dispatchEvent(new Event("projects:update"))}
  return {projects,notice:projectError||"",ready,reload};
}
function Notice({ text }: { text: string }) {
  return (
    <span role="status">
      {text}{" "}
      {text.includes("Sign in once") && (
        <a href="/login?callbackUrl=%2Fdashboard%23projects">Sign in</a>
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
                  {r.kind === "audit" ? "Site audit" : "Organic Search"} ·{" "}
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
    "aa ab ae af am an ar as av ay az ba be bg bh bi bm bn bo br bs ca ce ch co cr cs cu cv cy da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu hy hz ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb lg li ln lo lt lu lv mg mh mi mk ml mn mr ms mt my na nb nd ne ng nl nn no nr nv ny oc oj om or os pa pi pl ps pt qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt tw ty ug uk ur uz ve vi vo wa wo xh yi yo za zh zu";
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
  // Several language codes can resolve to the same display name and React key.
  const list = [...new Set((name === "market" ? regions : langs)
    .split(" ")
    .map((code) => names.of(code) || code))].filter(x=>name!=="language"||x!=="Akan").sort();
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
            .filter((x) => x.toLowerCase().includes(filter.trim().toLowerCase()))
            .map((x) => (
              <label key={name+"-"+x}>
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
  const {state,choose}=useScope()
  const [query,search]=useState(""),[filter,setFilter]=useState("all"),[sort,order]=useState("recent")
  const groups=[
    {key:"all",label:"All projects",icon:FolderOpen,test:()=>true},
    {key:"audit",label:"Awaiting audit",icon:ScanSearch,test:(p:Project)=>!p.audited},
    {key:"issues",label:"Checks to review",icon:ClipboardList,test:(p:Project)=>p.score!=null&&p.score<100},
    {key:"search",label:"With search reports",icon:ChartNoAxesCombined,test:(p:Project)=>p.keywords!=null}
  ]
  const visible=projects.filter(groups.find(g=>g.key===filter)!.test).filter(p=>[p.name,p.origin,p.market,p.language].join(" ").toLowerCase().includes(query.trim().toLowerCase()))
  if(sort==="name")visible.sort((a,b)=>a.name.localeCompare(b.name))
  if(sort==="audit")visible.sort((a,b)=>(b.audited??0)-(a.audited??0))
  if(sort==="score")visible.sort((a,b)=>(a.score??101)-(b.score??101))
  if(sort==="queries")visible.sort((a,b)=>(b.keywords??-1)-(a.keywords??-1))
  async function change(body: unknown) {
    wait(true);
    warn("");
    try {
      await api(body);
      if((body as {action:string}).action==="create")warn("Project saved to your account.");
      toggle(false);search("");setFilter("all");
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
        {ready && !notice && (
          <button onClick={() => {warn("");toggle(!adding)}}>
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
          <button disabled={busy||!!notice}>{busy?"Saving…":"Save to account"}</button>
        </form>
      )}
      <Notice text={notice || msg} />
      {!ready && <p role="status">Loading projects…</p>}
      {notice && <button onClick={reload}>Retry</button>}
      {ready && !notice && !projects.length && !adding && (
        <div className={s.start}>
          <FolderOpen size={30}/>
          <h3>Track your first store</h3>
          <p>Add a website and choose its markets and languages. Save an audit or search report to start comparing results here.</p>
          <button onClick={()=>toggle(true)}>Create your first project</button>
          <a href="#integrations">Manage integrations →</a>
        </div>
      )}
      {ready && projects.length>0 && <>
        <div className={s.stats}>
          {groups.map(({key,label,icon:Icon,test})=><button key={key} aria-pressed={filter===key} onClick={()=>setFilter(filter===key?"all":key)}>
            <Icon size={17}/><span>{label}</span><strong>{projects.filter(test).length}</strong>
          </button>)}
        </div>
        <div className={s.tools}>
          <input type="search" aria-label="Search projects" placeholder="Search by name, domain, market or language" value={query} onChange={e=>search(e.target.value)}/>
          <select aria-label="Sort projects" value={sort} onChange={e=>order(e.target.value)}>
            <option value="recent">Newest projects</option>
            <option value="name">Name A–Z</option>
            <option value="audit">Latest audit</option>
            <option value="score">Lowest pass rate</option>
            <option value="queries">Most saved queries</option>
          </select>
          <span aria-live="polite">{visible.length} of {projects.length}</span>
          <button disabled={!visible.length} onClick={()=>exportCSV("portfolio",[["Project","Website","Markets","Languages","Last audit","Checks passed (%)","Saved queries"],...visible.map(p=>[p.name,p.origin,p.market,p.language,p.audited?new Date(p.audited).toISOString():"",p.score??"",p.keywords??""])])}>Export portfolio</button>
          {(query || filter!=="all")&&<button onClick={()=>{search("");setFilter("all")}}>Clear filters</button>}
        </div>
        {!visible.length && <p>No matching projects. Try another search or clear filters.</p>}
        {visible.map(p=><article key={p.id} className={s.store} aria-label={p.name} data-active={state.project?.id===p.id}>
          <div className={s.info}>
            <div>
              <h3><a href="#overview" onClick={()=>choose(p.id)}>{p.name}</a>{state.project?.id===p.id&&<small>Selected</small>}</h3>
              <a href={p.origin} target="_blank" rel="noopener noreferrer">{p.origin.replace(/^https?:\/\//,"")} ↗</a>
              <div>{[p.market,p.language].filter(Boolean).join(" · ")}</div>
            </div>
            <div>Last audit<strong>{p.audited? new Date(p.audited).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"}):"No audit saved"}</strong></div>
            <div>Checks passed<strong>{p.score==null?"No score":p.score+"%"}</strong>{p.score!=null&&<progress aria-label="Checks passed" value={p.score} max={100}/>}</div>
            <div>Saved queries<strong>{p.keywords==null?"No report":p.keywords.toLocaleString("en-US")}</strong></div>
          </div>
          <div className={s.links}>
            <a href={"/audit?url="+encodeURIComponent(p.origin)+"&mode=site"} onClick={()=>choose(p.id)}><ScanSearch size={15}/>{p.audited?"Run audit":"Start audit"}</a>
            <a href="#search" onClick={()=>choose(p.id)}>Organic Search</a>
            <a href="#rank" onClick={()=>choose(p.id)}>Rank Tracker</a>
            <a href="#monitors" onClick={()=>choose(p.id)}>Monitors</a><a href="#history" onClick={()=>choose(p.id)}>Client report</a><a href="#actions" onClick={()=>choose(p.id)}>Action Center</a>
            <button aria-expanded={opened===p.id} onClick={()=>open(opened===p.id?"":p.id)}><Clock3 size={14}/> {opened===p.id?"Hide history":"History"}</button>
            <button aria-label={"Delete project "+p.name} title="Delete project" disabled={busy} onClick={()=>{if(confirm("Delete "+p.name+" and all saved reports?"))void change({action:"deleteProject",project:p.id})}}><Trash2 size={15}/></button>
          </div>
          {opened===p.id && <History project={p} key={p.id+":"+p.audited+":"+p.keywords} refresh={reload}/>}
        </article>)}
        <p>Each project keeps the latest 20 reports of each type.</p>
      </>}
    </section>
  );
}
