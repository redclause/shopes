"use client";
import {referringDomains} from "../lib/research-insights";
import { useEffect, useState } from "react";
import { useScope } from "./Scope";
import { api } from "./AccountProjects";
import { type QueryRow, type Snapshot, type AuditRow } from "../lib/workspace";
import { range, changes, type Metric, type Point } from "../lib/trends";
import Chart, { Tile, fmt } from "./Chart";
import {actions,comparable} from "../lib/actions";
import DataTable,{exportCSV} from "./DataTable";
type Page = { source: string; url: string; anchor: string; rel: string };
type RecordData = {
  id: string;
  kind: string;
  saved: number;
  payload: string;
  score?: number;
  rows: number;
};
type Payload = {
  title: string;
  url: string;
  issues: number;
  score: number;
  price: number | null;
  currency: string;
  availability: string;
  pages: Page[];
  name: string;
  keywords: string[];
  period: string;
  property: string;
  items: QueryRow[];
};
type Report = { history: RecordData[]; events: RecordData[] };
const metrics: Metric[] = [
  { key: "links", label: "Verified backlinks", color: "#193655" },
  { key: "domains", label: "Referring domains", color: "var(--blue)" },
  { key: "health", label: "Site health", color: "#0b9284", unit: "%" },
  { key: "products", label: "Tracked products", color: "#7652c8" },
  { key: "issues", label: "Product issues", color: "#ce4959" },
];
const date = (d: number) => new Date(d).toISOString().slice(0, 10);
const cache = new Map<string, { time: number; result: Report }>();
function decode(x: RecordData) {
  return { ...x, data: JSON.parse(x.payload || "{}") as Payload };
}
export function SaveObservation({
  kind,
  data,
  host,
}: {
  kind: string;
  data: unknown;
  host: string;
}) {
  const {
    state: { project },
  } = useScope();
  const [message, say] = useState(""),
    [busy, wait] = useState(false);
  if (
    !project ||
    new URL(project.origin).hostname.replace(/^www\./, "") !==
      host.replace(/^www\./, "")
  )
    return (
      <a href="/dashboard#projects">Add or select a matching project to save</a>
    );
  async function save() {
    if (!project) return;
    wait(true);
    try {
      await api({ action: "observe", kind, project: project.id, data });
      say("Saved to " + project.name);
      window.dispatchEvent(new Event("projects:update"));
    } catch (e) {
      say(e instanceof Error ? e.message : "Save failed");
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <button type="button" disabled={busy} onClick={save}>
        Save to history
      </button>
      <span role="status">{message}</span>
    </>
  );
}
export default function History({ view }: { view: string }) {
  const { state } = useScope(),
    { project, domain, days, country, start, end } = state;
  const [urgent,onlyUrgent]=useState(false)
  const [records, set] = useState<Report>(),
    [error, warn] = useState(""),
    [tab, choose] = useState(0),
    [version, bump] = useState(0);
  useEffect(() => {
    function refresh() {
      cache.clear();
      bump((i) => i + 1);
    }
    window.addEventListener("projects:update", refresh);
    return () => window.removeEventListener("projects:update", refresh);
  }, []);
  useEffect(() => {
    if (!project) return;
    let active = true;
    const cached = cache.get(project.id);
    if (cached && Date.now() - cached.time < 45000) {
      set(cached.result);
      return;
    }
    api<Report>(
      undefined,
      "?view=overview&project=" + encodeURIComponent(project.id),
    )
      .then((result) => {
        if (active) {
          set(result);
          cache.set(project.id, { time: Date.now(), result });
          warn("");
        }
      })
      .catch((e) => {
        if (active) warn(e.message);
      });
    return () => {
      active = false;
    };
  }, [project?.id, version]);
  async function forget(id: string) {
    if (!confirm("Remove this saved entry?")) return;
    try {
      await api({ action: "forget", project: project?.id, id });
      window.dispatchEvent(new Event("projects:update"));
    } catch (e) {
      warn(e instanceof Error ? e.message : "Failed to remove");
    }
  }
  if (!project)
    return (
      <div className="paper">
        <div className="onboarding"><a href="#projects"><strong>01</strong> Add a project</a><a href="#integrations"><strong>02</strong> Connect your data</a><a href="/audit"><strong>03</strong> Run a site audit</a></div>
        <h2>
          {domain ? "Public domain · " + domain : "Set up your workspace"}
        </h2>
        <p>
          {domain
            ? "Audit public HTML or connect a verified property for private search data."
            : "Add a store to track product, audit and referring page history."}
        </p>
        <div className="line">
          <a className="primary" href="/dashboard#projects">
            Manage projects
          </a>
          {domain && (
            <a href={"/audit?mode=site&url=" + encodeURIComponent(domain)}>
              Audit domain →
            </a>
          )}
          <a href="/dashboard#integrations">Connect a data source →</a>
        </div>
      </div>
    );
  if (error) return <p role="alert">{error}</p>;
  if (!records) return <div className="skeleton">Loading project history…</div>;
  let period;
  try {
    period = range(days, start, end);
  } catch {
    return <p>Choose start and end dates up to 366 days apart.</p>;
  }
  const first = days
      ? Date.now() - days * 86400000
      : Date.parse(period.startDate),
    last = days ? Date.now() + 1000 : Date.parse(period.endDate) + 86400000;
  const keep = (x: RecordData) => x.saved >= first && x.saved < last;
  const all = records.events.map(decode),
    events = all.filter(keep),
    lists = all.filter((x) => x.kind === "list");
  const searches = records.history
    .filter(keep)
    .filter((x) => x.kind === "search")
    .map(decode)
    .filter((x) => (x.data.period.split(" ")[3] || "") === country);
  const a = searches[0],
    b = searches
      .slice(1)
      .find(
        (x) =>
          x.data.property === a.data.property &&
          comparable(a.data.period,x.data.period),
      );
  const audit = records.history
    .filter(keep)
    .filter((x) => x.kind === "audit")
    .reverse()
    .map((x) => ({ date: date(x.saved), health: x.score }));
  const product = events.filter((e) => e.kind === "product");
  const links = events.filter((e) => e.kind === "links");
  const backlinks = links
    .slice()
    .reverse()
    .map((e) => {
      const matches = e.data.pages.filter((x) => x.url);
      return {
        date: date(e.saved),
        links: matches.length,
        domains: new Set(matches.map((p) => new URL(p.source).hostname)).size,
      };
    });
  const byUrl = new Map<string, number>();
  const products = product
    .slice()
    .reverse()
    .map((e) => {
      byUrl.set(e.data.url, e.data.issues);
      return {
        date: date(e.saved),
        products: byUrl.size,
        issues: [...byUrl.values()].reduce((n, x) => n + x, 0),
      };
    });
  const series: Point[][] = [backlinks, backlinks, audit, products, products];
  const group = [0, 0, 1, 2, 2];
  const observed = links[0]?.data.pages || [],
    older = links[1]?.data.pages || [];
  const rows = observed.map((r) => {
    const previous = older.find((x) => x.source === r.source);
    return [
      r.source,
      r.url || "—",
      r.anchor,
      r.rel || (r.url ? "Unqualified" : "—"),
      !previous
        ? "First check"
        : r.url && !previous.url
          ? "New"
          : !r.url && previous.url
            ? "Missing"
            : r.url
              ? "Linked"
              : "No match",
    ];
  });
  const now = a?.data.items || [],
    past = b?.data.items || [];
  const diff = changes(now, past);
  const remove = (id: string) => (
    <button onClick={() => forget(id)}>Remove</button>
  );
  const tasks=actions(now,past,product.map(x=>x.data),audit.map(x=>x.health).filter((v):v is number=>typeof v==="number").reverse(),rows.filter(r=>r[4]==="Missing").length)
  const domains=referringDomains(links.map(x=>x.data.pages))
  const alerts=tasks.filter(t=>t.priority==="High")
  const shown=urgent&&alerts.length?alerts:tasks
  const dashboard=<section className="paper actions">
    <div className="line"><h2>Priority actions</h2><small>{tasks.length} findings</small><span className="push"/>{view!=="actions"&&<a href="#actions">View all →</a>}</div>
    {alerts.length>0&&<div className="line"><button aria-pressed={urgent} onClick={()=>onlyUrgent(x=>!x)}>{urgent?"Show all findings":"High priority alerts · "+alerts.length}</button><small>Based on saved reports in the selected period</small></div>}
    {tasks.length?<DataTable name="actions" columns={["Focus","Priority","Signal","Evidence","Next step"]} rows={shown.slice(0,view==="actions"?tasks.length:4).map(t=>[t.subject,<span key="p" className={t.priority==="High"?"loss":""}>{t.priority}</span>,t.area,t.evidence,<a key="a" href={t.href} rel="noreferrer">{t.next} ↗</a>])}/>:<p>{!now.length&&!events.length&&!audit.length?"Save a report to see changes and opportunities.":"No actionable changes in the available observations."} <a href="#search">Review search activity →</a></p>}
    {domains.length>0&&<details><summary>Referring domains · {domains.length}</summary><p>Latest saved check per source page in this period. Only pages with a recorded link are included.</p><DataTable name="referring-hosts" columns={["Domain","Linking pages","Example page"]} rows={domains.map(d=>[d.domain,d.count,d.example])}/></details>}
    <details><summary>How priorities are assigned</summary><p>High priority includes fewer clicks in comparable saved periods, missing links, declining health and stock risks. Search impressions belong to the site. A stock match requires at least two significant query terms in a saved product title. Confirm the ranking URL before taking action.</p></details>
    </section>
  if(view==="actions")return dashboard
  if (view === "rank")
    return (
      <section className="paper">
        <div className="line"><h2>Saved keyword lists</h2><a href="#monitors">Track daily positions →</a></div>
        <p>
          Save selected queries from organic search. Movement compares saved
          reports for the same property and country, up to 100 queries per
          report.
        </p>
        {lists.map((x) => (
          <details key={x.id}>
            <summary>
              {x.data.name} · {x.data.keywords.length}
            </summary>
            <DataTable
              columns={["Keyword", "Latest position", "Earlier position"]}
              rows={x.data.keywords.map((k) => [
                k,
                fmt(now.find((r) => r.query === k)?.position),
                fmt(past.find((r) => r.query === k)?.position),
              ])}
            />
            {remove(x.id)}
          </details>
        ))}
        {a && (
          <>
            <h3>
              {a.data.period} {b && " vs " + b.data.period}
            </h3>
            <DataTable
              columns={["Keyword", "Position", "Change", "Impressions"]}
              rows={[
                ...now.map((r, i) => [
                  r.query,
                  fmt(r.position),
                  b ? diff.deltas[i] : "N/A",
                  r.impressions,
                ]),
                ...diff.lost.map((r) => [r.query, "N/A", "Missing", "N/A"]),
              ]}
            />
          </>
        )}
      </section>
    );
  return (
    <>
      <div className="line">
        <h2>{project.name}</h2>
        <a href={project.origin} target="_blank" rel="noreferrer">
          {project.origin} ↗
        </a>
        <span className="push" />
        <a href={"/audit?mode=site&url=" + encodeURIComponent(project.origin)}>
          Run site audit →
        </a>
      </div>
      <div className="tiles">
        {metrics.map((m, i) => (
          <div key={m.key} onClick={() => choose(group[i])}>
            <Tile
              metric={m}
              points={series[i]}
              value={series[i].at(-1)?.[m.key]}
              previous={series[i].at(-2)?.[m.key]}
              href="#history"
            />
          </div>
        ))}
      </div>
      {view==="overview"&&<div className="paper line"><a href="#monitors">Daily monitoring →</a><a href="#research">Competitor research →</a><a href="#history">Client report →</a></div>}
      {view==="overview"&&dashboard}
      {view==="history"&&<section className="paper"><div className="line"><h2>Client report</h2>
       <button disabled={!events.length&&!records.history.some(keep)} onClick={()=>exportCSV("project-report",[
         ["Project","Site","Saved from","Saved through","Country filter for search"],[project.name,project.origin,date(first),date(last-1),country||"All"],[],
         ["Metric","Last observation","Previous observation"],...metrics.map((m,i)=>[m.label,String(series[i].at(-1)?.[m.key]??""),String(series[i].at(-2)?.[m.key]??"")]),[],
         ["Priority","Issue","Page or query","Evidence","Recommendation"],...tasks.map(x=>[x.priority,x.area,x.subject,x.evidence,x.next]),[],
         ["Search property","Report period","Query","Clicks","Impressions","Position"],...now.map(q=>[a.data.property,a.data.period,q.query,q.clicks,q.impressions,q.position??""]),[],
         ["Referring host","Verified source pages","Example"],...domains.map(d=>[d.domain,d.count,d.example])
       ])}>Export client CSV</button></div><p>Latest saved observations for this project and date range. Query metrics cover only the saved rows.</p><h2>Recent activity</h2>
       <DataTable name="activity" columns={["Report","Saved","Details"]} rows={[...events,...records.history.filter(keep).map(decode)].sort((a,b)=>b.saved-a.saved).map(x=>[x.kind,new Date(x.saved).toLocaleString(),x.data.title||x.data.name||x.data.period||(x.rows?x.rows+" pages":x.data.pages?.length+" sources")])}/>
       {searches.length>0&&<><h2>Organic search reports</h2>{searches.map(x=><details key={x.id}><summary>{x.data.property} · {x.data.period} · {x.data.items.length} queries</summary><DataTable name="organic" columns={["Query","Clicks","Impressions","Position"]} rows={x.data.items.map(q=>[q.query,q.clicks,q.impressions,fmt(q.position)])}/></details>)}</>}
      </section>}
      <details
        className="paper"
        open={view === "explorer" || view === "history"}
        id="history"
      >
        <summary>Project history · saved observations</summary>
        <div className="line">
          {["Backlink growth", "Site health", "Product performance"].map(
            (label, i) => (
              <button
                key={label}
                onClick={() => choose(i)}
                aria-pressed={tab === i}
              >
                {label}
              </button>
            ),
          )}
        </div>
        <Chart
          key={tab}
          title={
            ["Verified referring pages", "Audit history", "Tracked listings"][
              tab
            ]
          }
          points={[backlinks, audit, products][tab]}
          metrics={
            [metrics.slice(0, 2), metrics.slice(2, 3), metrics.slice(3)][tab]
          }
        />
        {tab === 0 && (
          <>
            <p>
              One link per checked source. Missing means the link was absent on
              a repeated check. Coverage can vary by scan.
            </p>
            <DataTable
              columns={["Source", "Target", "Anchor", "Rel", "Change"]}
              rows={rows}
            />
          </>
        )}
        {tab === 1 && (
          <>
            <a href="#projects">Open audit issues and affected pages →</a>
            <DataTable
              columns={["Checked", "Pages", "Health"]}
              rows={records.history
                .filter(keep)
                .filter((x) => x.kind === "audit")
                .map((x) => [
                  new Date(x.saved).toLocaleString(),
                  x.rows,
                  fmt(x.score, "%"),
                ])}
            />
          </>
        )}
        {tab === 2 && (
          <DataTable
            columns={[
              "Product",
              "Checked",
              "Price",
              "Stock",
              "Issues",
              "Score",
              "Manage",
            ]}
            rows={product.map((x) => [
              x.data.url,
              new Date(x.saved).toLocaleString(),
              fmt(x.data.price) + " " + x.data.currency,
              x.data.availability || "N/A",
              x.data.issues,
              x.data.score,
              remove(x.id),
            ])}
          />
        )}
        {tab === 0 &&
          links.map((x) => (
            <div className="line" key={x.id}>
              {new Date(x.saved).toLocaleString()} · {x.data.pages.length} pages{" "}
              {remove(x.id)}
            </div>
          ))}
        <p>
          Latest 20 saved entries per type. Charts use snapshot dates. Weekly
          and monthly show the last observation. Country filters apply to search
          reports.
        </p>
      </details>
    </>
  );
}
