"use client";
import {
  createContext,
  useContext,
  useState,
  useMemo,
  useEffect,
  useRef,
  isValidElement,
  type ReactNode,
  type ComponentProps,
} from "react";
import { createPortal } from "react-dom";
import {
  Plus,
  Copy,
  Sparkles,
  Search,
  ListPlus,
  TrendingUp,
  ChartColumn,
  Lightbulb,
} from "lucide-react";
import DataTable, { Drawer,exportCSV } from "./DataTable";
import { Selection, useLists } from "./KeywordLibrary";
import { useScope, countries } from "./Scope";
import { api } from "./AccountProjects";
import { keywordKey, type Plan } from "../lib/ads-planner";
import { classifyIntent } from "../app/keyword-research/engine";
import ContentIdeas from "./ContentIdeas";
import { DiscoverGrant, ConnectionNotice } from "./Connections";
import {publicBatch} from "../lib/research-insights";
import InfoTip from "./InfoTip";

function AutoVolume({keys,paused,run}:{keys:string[];paused:boolean;run:(keys:string[])=>void}){
  const ref=useRef<HTMLLabelElement>(null)
  const [enabled,toggle]=useState(false)
  const signature=JSON.stringify(keys)
  const last=useRef("")
  useEffect(()=>{
    const element=ref.current
    if(!element||!enabled||paused||signature==="[]"||last.current===signature)return
    let timer:number|undefined
    function schedule(){
      window.clearTimeout(timer)
      if(document.hidden||!element?.getClientRects().length)return
      timer=window.setTimeout(()=>{
        if(!document.hidden&&element.getClientRects().length&&last.current!==signature){
          last.current=signature
          run(JSON.parse(signature))
        }
      },850)
    }
    const observer=new ResizeObserver(schedule)
    observer.observe(element)
    document.addEventListener("visibilitychange",schedule)
    schedule()
    return ()=>{observer.disconnect();window.clearTimeout(timer);document.removeEventListener("visibilitychange",schedule)}
  },[signature,enabled,paused,run])
  return <label ref={ref} style={{display:"inline-flex",gap:6,alignItems:"center"}}><input type="checkbox" checked={enabled} onChange={e=>{last.current="";toggle(e.target.checked)}}/> Auto-load volume for public phrases</label>
}

type Entry = Plan["rows"][number] & { currency: string };
type Account = { customer: string; manager: string; name: string };
type Props = ComponentProps<typeof DataTable> & { plan?: Plan };
export const KeywordNav = createContext({
  connected: false,
  checking: false,
  error: "",
  write: (_k: string, _notes?: string) => {},
  research: (_k: string) => {},
});
function text(cell: ReactNode): string {
  if (isValidElement<{ children?: ReactNode }>(cell))
    return text(cell.props.children);
  if (Array.isArray(cell)) return cell.map(text).join("");
  return String(cell ?? "");
}
function Track({ keyword }: { keyword: string }) {
  const {
    state: { project },
  } = useScope();
  const { lists, loading, error } = useLists(project?.id);
  const [note, say] = useState(""),
    [busy, wait] = useState(false);
  const list = lists.find((l) => l.name === "Tracked keywords");
  async function save() {
    if (!project || loading || busy) return;
    wait(true);
    try {
      await api(
        list
          ? {
              action: "appendList",
              project: project.id,
              id: list.id,
              keywords: [keyword],
            }
          : {
              action: "observe",
              kind: "list",
              project: project.id,
              data: { name: "Tracked keywords", keywords: [keyword] },
            },
      );
      window.dispatchEvent(new Event("shopes:lists"));
      window.dispatchEvent(new Event("projects:update"));
      say("Saved to Rank Tracker.");
    } catch (e) {
      say(e instanceof Error ? e.message : "Could not save keyword.");
    } finally {
      wait(false);
    }
  }
  if (!project)
    return (
      <a href="/dashboard#projects">
        Select or create a project to track rankings →
      </a>
    );
  return (
    <>
      <p>Track in {project.name} using saved search reports.</p>
      <button
        className="primary"
        disabled={
          busy ||
          loading ||
          !!error ||
          !!note ||
          !!list?.keywords.includes(keyword)
        }
        onClick={save}
      >
        {list?.keywords.includes(keyword)
          ? "Already tracked"
          : "Add to rank tracking"}
      </button>
      <p role="status">{error || note}</p>
      <a href="/dashboard#rank">Open Rank Tracker →</a>
    </>
  );
}
async function request(body: object) {
  const r = await fetch("/api/ads-plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  const d = await r.json();
  if (!r.ok) throw Error(d.message || "Could not read metrics.");
  return d;
}
function intent(k: string) {
  const value = classifyIntent(k, /[ა-ჰ]/.test(k) ? "Georgian" : "English");
  return value === "Unclassified" ? (
    <span title="Not enough context to determine search intent">—</span>
  ) : (
    <span key="intent" className="kwIntent" title={value} aria-label={value}>
      {value[0]}
    </span>
  );
}
export default function KeywordTable(props: Props) {
  const {
    state: { country, project },
  } = useScope();
  return (
    <KeywordView
      key={country + "-" + project?.id}
      {...props}
      country={country}
    />
  );
}
function KeywordView({
  country,
  plan,
  columns,
  rows,
  ...props
}: Props & { country: string }) {
  const nav = useContext(KeywordNav);
  const [menu, open] = useState<{
    keyword: string;
    left: number;
    top: number;
  } | null>(null);
  const [detail, inspect] = useState<{ keyword: string; kind: string } | null>(
    null,
  );
  const [message, say] = useState(""),
    [busy, wait] = useState(false);
  const [accounts, list] = useState<Account[]>([]),
    [account, pick] = useState("");
  const [basket,collect]=useState<string[]>([]),[compare,review]=useState(false)
  const [segment, filter] = useState("All");
  const [stored, save] = useState(new Map<string, Entry>());
  const revision=useRef(0)
  useEffect(() => {
    function invalidate(e: Event) {
      if ((e as CustomEvent).detail === "ads") {
        revision.current++;save(new Map());
        list([]);
        pick("");
        say("");
      }
    }
    window.addEventListener("connections:update", invalidate);
    return () => window.removeEventListener("connections:update", invalidate);
  }, []);
  const metrics = useMemo(
    () =>
      plan
        ? new Map(
            plan.rows.map((r) => [
              keywordKey(r.keyword),
              { ...r, currency: plan.currency },
            ]),
          )
        : stored,
    [plan, stored],
  );
  const anchor = useRef<HTMLButtonElement | null>(null);
  const pop = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = () => open(null);
    function outside(e: Event) {
      if (
        !pop.current?.contains(e.target as Node) &&
        !anchor.current?.contains(e.target as Node)
      )
        close();
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        close();
        anchor.current?.focus({ preventScroll: true });
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    function reposition() {
      const button = anchor.current;
      if (!button?.isConnected) return close();
      const b = button.getBoundingClientRect();
      if (
        b.bottom < 0 ||
        b.top > innerHeight ||
        b.right < 0 ||
        b.left > innerWidth
      )
        return close();
      if (pop.current) {
        pop.current.style.left =
          Math.max(8, Math.min(innerWidth - 252, b.left)) + "px";
        pop.current.style.top =
          Math.max(8, Math.min(innerHeight - 390, b.bottom + 4)) + "px";
      }
    }
    window.addEventListener("scroll", reposition, true);
    window.addEventListener("resize", close);
    pop.current?.querySelector("button")?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("scroll", reposition, true);
      window.removeEventListener("resize", close);
    };
  }, [menu]);
  async function enrich(keys: string[],retry=false) {
    if (busy || !nav.connected) return;
    const missing = [...new Set(keys.map(keywordKey))].filter(
      (k) => retry ? metrics.has(k)&&metrics.get(k)?.volume==null : !metrics.has(k),
    );
    const version=revision.current
    const keywords = publicBatch(missing,retry?new Map():metrics)
    if (!keywords.length)
      return say(
        missing.length
          ? "No eligible phrases. Select shorter public keywords."
          : "These keywords are already checked.",
      );
    wait(true);
    say("");
    try {
      const choices: Account[] = accounts.length
        ? accounts
        : (await request({ action: "accounts" })).accounts || [];
      if(version!==revision.current)return
      list(choices);
      if (!choices.length)
        throw Error("No eligible research account. Check Integrations.");
      const selected =
        choices.length === 1
          ? choices[0]
          : choices.find((a) => a.customer === account);
      if (!selected) {
        say("Choose a research account, then load volume.");
        return;
      }
      const result: Plan = await request({
        action: "volume",
        customer: selected.customer,
        manager: selected.manager,
        market: country,
        keywords,
      });
      if(version!==revision.current)return
      save((old) => {
        const next = new Map(old);
        for (const row of result.rows)
          next.set(keywordKey(row.keyword), {
            ...row,
            currency: result.currency,
          });
        return next;
      });
      say(
        result.rows.filter((r) => r.volume !== null).length +
          " of " +
          keywords.length +
          " checked phrases have volume." +
          (missing.length > keywords.length
            ? " Other phrases were not submitted."
            : ""),
      );
    } catch (e) {
      if(version===revision.current)say(e instanceof Error ? e.message : "Unable to load volume.");
    } finally {
      wait(false);
    }
  }
  const toolbar = (keys: string[],auto=false) => (
    <div className="line kwTools">
      {nav.connected ? (
        <>
          {auto && <AutoVolume keys={keys.slice(0,100)} paused={busy||accounts.length>1&&!account} run={batch=>{if(publicBatch(batch,metrics).length)void enrich(batch)}}/>}
          {accounts.length > 1 && (
            <select
              value={account}
              disabled={busy}
              aria-label="Research account"
              onChange={(e) => {
                pick(e.target.value);
                save(new Map());
                say("");
              }}
            >
              <option value="">Choose account</option>
              {accounts.map((a) => (
                <option key={a.customer} value={a.customer}>
                  {a.name} · {a.customer}
                </option>
              ))}
            </select>
          )}
          <button
            className="demandRun"
            type="button"
            disabled={!keys.length || busy}
            onClick={() => enrich(keys)}
          >
            {busy ? "Loading…" : "Load volume"}
          </button>
          {keys.some(k=>metrics.has(keywordKey(k))&&metrics.get(keywordKey(k))?.volume==null)&&<button type="button" disabled={busy} onClick={()=>enrich(keys,true)}>Retry missing volume</button>}
        </>
      ) : nav.checking ? (
        <span>Checking access…</span>
      ) : nav.error ? (
        <ConnectionNotice error={nav.error} />
      ) : (
        <DiscoverGrant />
      )}
      <span>
        {countries[country as keyof typeof countries]} · Monthly searches
      </span>
      <InfoTip title="Keyword metrics">
        Auto-load sends up to 100 public phrases when the selection or page changes. Only enable it for public queries. Submit up to 100 public keywords from selected rows or this page. Close
        variants can share volume. CPC is cost per click in the account
        currency. PD is the paid competition index, 0–100. Organic difficulty
        requires independent ranking data. Intent is estimated from wording.
      </InfoTip>
      {nav.connected && (
        <small>
          {Math.min(keys.length, 100)} public{" "}
          {keys.length === 1 ? "phrase" : "phrases"}
        </small>
      )}
    </div>
  );
  const currency = plan?.currency || metrics.values().next().value?.currency;
  const details = useMemo(
    () =>
      rows.map((row) => {
        const cells = typeof row === "function" ? row() : row,
          k = text(cells[0]);
        return { cells, k, key: keywordKey(k), label: intent(k) };
      }),
    [rows],
  );
  const hasDemand = metrics.size > 0 || !!plan;
  const expanded = useMemo(
    () =>
      details
        .filter(({ k, key }) => {
          if (segment === "Questions")
            return /[?？]$|^(how|what|where|why|who|when|which|can|is|does|are|როგორ|რა|როდის|რატომ|სად|რომელი|ვინ)\s/iu.test(
              k,
            );
          if (segment === "Long tail") return k.trim().split(/\s+/).length >= 4;
          if (segment === "With volume")
            return metrics.get(key)?.volume != null;
          return true;
        })
        .map(({ cells, key, label }) => {
          const m = metrics.get(key);
          return [
            cells[0],
            label,
            m?.volume ?? "—",
            m?.cpc == null ? "—" : Number(m.cpc.toFixed(6)),
            m?.paidIndex ?? "—",
            ...cells.slice(1),
          ];
        }),
    [details, metrics, segment, hasDemand],
  );
  const k = detail?.keyword || "",
    m = metrics.get(keywordKey(k));
  const found = useMemo(
    () => (detail ? expanded.find((r) => text(r[0]) === k) : null),
    [expanded, detail, k],
  );
  const headers = [
    columns[0],
    "Intent",
    "Volume",
    currency ? "CPC (" + currency + ")" : "CPC",
    "PD",
    ...columns.slice(1),
  ];
  const quick = (
    <div className="kwQuick">
      {[
        ...(plan || columns.includes("Ranking URL")
          ? []
          : ["All", "Questions"]),
        "Long tail",
        ...(hasDemand ? ["With volume"] : []),
      ].map((x) => (
        <button
          type="button"
          aria-pressed={segment === x}
          key={x}
          onClick={() => filter(segment === x ? "All" : x)}
        >
          {x}
        </button>
      ))}
      {segment !== "All" && <small>{expanded.length} keywords</small>}
    </div>
  );
  useEffect(() => {
    if (!hasDemand && segment === "With volume") filter("All");
  }, [segment, hasDemand]);
  const action = (keyword: string) => (
    <button
      type="button"
      className="kwAdd"
      aria-label={"Actions for " + keyword}
      aria-expanded={menu?.keyword === keyword}
      onClick={(e) => {
        if (menu?.keyword === keyword) {
          open(null);
          return;
        }
        anchor.current = e.currentTarget;
        const b = e.currentTarget.getBoundingClientRect();
        open({
          keyword,
          left: Math.max(8, Math.min(innerWidth - 252, b.left)),
          top: Math.max(8, Math.min(innerHeight - 390, b.bottom + 4)),
        });
      }}
    >
      <Plus size={14} />
    </button>
  );
  function choose(kind: string) {
    if (!menu) return;
    const { keyword } = menu;
    open(null);

    if(kind==="compare"){collect(old=>[...new Set([...old,keyword])].slice(0,5));return}
    if(kind==="export"){const row=expanded.find(r=>text(r[0])===keyword);if(row)exportCSV("keyword",[headers,row.map(text)]);return}
    if (kind === "ideas") return nav.research(keyword);
    if (kind === "copy") {
      if (!navigator.clipboard) return window.prompt("Copy keyword", keyword);
      void navigator.clipboard
        .writeText(keyword)
        .then(() => say("Keyword copied."))
        .catch(() => window.prompt("Copy keyword", keyword));
      return;
    }
    inspect({ kind, keyword });
  }
  return (
    <>
      {message && !detail && <p role="status">{message}</p>}
      {quick}
      {basket.length>0&&<div className="kwQuick"><button disabled={basket.length<2} onClick={()=>review(true)}>Compare ({basket.length}/5)</button>{basket.map(value=><button key={value} onClick={()=>collect(basket.filter(v=>v!==value))}>{value} ×</button>)}<button onClick={()=>collect([])}>Clear</button></div>}
      {compare&&<Drawer title="Compare keywords" close={()=>review(false)}><DataTable name="comparison" columns={["Metric",...basket]} rows={headers.slice(1).map((h,i)=>[h,...basket.map(k=>{const row=details.find(x=>x.k===k);const m=metrics.get(keywordKey(k));if(!row)return "—";return [text(row.label),m?.volume??"—",m?.cpc??"—",m?.paidIndex??"—",...row.cells.slice(1).map(text)][i]})])}/></Drawer>}
      <DataTable
        unavailable={hasDemand ? [] : [2, 3, 4]}
        {...props}
        columns={headers}
        rows={expanded}
        rowAction={action}
        toolbar={plan ? undefined : keys=>toolbar(keys,true)}
      />
      {menu &&
        createPortal(
          <div
            ref={pop}
            className="kwActions"
            style={{ left: menu.left, top: menu.top }}
          >
            <button onClick={() => choose("write")}>
              <Sparkles />
              Generate content
            </button>
            <button onClick={() => choose("copy")}>
              <Copy />
              Copy keyword
            </button>
            <a
              href={
                "https://www.google.com/search?q=" +
                encodeURIComponent(menu.keyword)
              }
              rel="noreferrer"
              target="_blank"
              onClick={() => open(null)}
            >
              <Search />
              Search results ↗
            </a>
            <button onClick={() => choose("list")}>
              <ListPlus />
              Add to keyword list
            </button>
            <button onClick={() => choose("track")}>
              <TrendingUp />
              Add to rank tracking
            </button>
            <button onClick={() => choose("overview")}>
              <ChartColumn />
              Keyword overview
            </button>
            <button disabled={basket.includes(menu.keyword)||basket.length>=5} onClick={()=>choose("compare")}><ChartColumn/>Add to comparison</button>
            <button onClick={()=>choose("export")}><ListPlus/>Export keyword</button>
            <button onClick={() => choose("ideas")}>
              <Lightbulb />
              Find related ideas
            </button>
          </div>,
          document.body,
        )}
      {detail?.kind === "write" ? (
        <ContentIdeas
          keyword={k}
          volume={m?.volume}
          close={() => inspect(null)}
          write={(title, description) => {
            inspect(null);
            nav.write(title, description);
          }}
        />
      ) : (
        detail && (
          <Drawer title={k} close={() => inspect(null)}>
            {detail.kind === "track" ? (
              <Track keyword={k} />
            ) : detail.kind === "list" ? (
              <Selection
                keys={[k]}
                clear={() => inspect(null)}
                reuse={(keys) => {
                  inspect(null);
                  nav.research(keys[0]);
                }}
              />
            ) : (
              <>
                <div className="kwQuick">
                  <button
                    type="button"
                    onClick={() => inspect({ keyword: k, kind: "write" })}
                  >
                    Generate content
                  </button>
                  <button onClick={() => inspect({ keyword: k, kind: "list" })}>
                    Save keyword
                  </button>
                  <button
                    onClick={() => {
                      inspect(null);
                      nav.research(k);
                    }}
                  >
                    Related ideas
                  </button>
                </div>
                {found && (
                  <dl className="kwFacts">
                    {headers.slice(1).map((h, i) => {
                      const cell = found[i + 1],
                        v = text(cell);
                      if (!v || v === "—" || v === "N/A") return null;
                      return (
                        <div key={h}>
                          <dt>{h}</dt>
                          <dd>
                            {h === "Intent" &&
                            isValidElement<{ title: string }>(cell) ? (
                              cell.props.title
                            ) : h === "Ranking URL" && isValidElement(cell) ? (
                              <span onClick={() => inspect(null)}>{cell}</span>
                            ) : (
                              v
                            )}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                )}
                <div className="kwSource">
                  <strong>Search demand</strong>
                  {!m && !plan && toolbar([k])}
                  {!m && !plan && !nav.connected && (
                    <p>
                      Connect to check monthly volume, cost per click and paid
                      competition.
                    </p>
                  )}
                  {m?.volume == null && m && (
                    <p>
                      No monthly volume was returned for this phrase and market.
                      Try a broader term.
                    </p>
                  )}
                  {m && (
                    <small>
                      {m.cpc == null || m.paidIndex == null
                        ? "Some bid or competition data is unavailable. "
                        : ""}
                      PD measures paid competition.
                    </small>
                  )}
                  <small>
                    Organic difficulty needs independent ranking data.
                  </small>
                </div>
                {message && <p role="status">{message}</p>}
                {m?.group && keywordKey(m.group) !== keywordKey(k) && (
                  <p>Grouped with {m.group}</p>
                )}
                {m && m.history.length > 0 && (
                  <DataTable
                    columns={["Month", "Searches"]}
                    rows={m.history.map((h) => [h.date, h.searches ?? "N/A"])}
                  />
                )}
              </>
            )}
          </Drawer>
        )
      )}
    </>
  );
}
