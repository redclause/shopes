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
import DataTable, { Drawer } from "./DataTable";
import { Selection, useLists } from "./KeywordLibrary";
import { useScope, countries } from "./Scope";
import { api } from "./AccountProjects";
import { keywordKey, type Plan } from "../lib/ads-planner";
import { classifyIntent } from "../app/keyword-research/engine";
import InfoTip from "./InfoTip";

type Entry = Plan["rows"][number] & { currency: string };
type Account = { customer: string; manager: string; name: string };
type Props = ComponentProps<typeof DataTable> & { plan?: Plan };
export const KeywordNav = createContext({
  connected: false,
  write: (_k: string) => {},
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
    "N/A"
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
  const [stored, save] = useState(new Map<string, Entry>());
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
  const pop = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = () => open(null);
    function outside(e: Event) {
      if (!pop.current?.contains(e.target as Node)) close();
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    window.addEventListener("scroll", outside, true);
    window.addEventListener("resize", close);
    pop.current?.querySelector("button")?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("scroll", outside, true);
      window.removeEventListener("resize", close);
    };
  }, [menu]);
  async function enrich(keys: string[]) {
    if (busy || !nav.connected) return;
    const missing = [...new Set(keys.map(keywordKey))].filter(
      (k) => !metrics.has(k),
    );
    const keywords = missing
      .filter(
        (k) =>
          k.length <= 80 &&
          k.split(" ").length <= 10 &&
          !/[@<>]|https?:|site:|\d{8}/i.test(k),
      )
      .slice(0, 100);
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
      say(e instanceof Error ? e.message : "Unable to load volume.");
    } finally {
      wait(false);
    }
  }
  const toolbar = (keys: string[]) => (
    <div className="line kwTools">
      {nav.connected ? (
        <>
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
        </>
      ) : (
        <a href="/dashboard#integrations">
          Connect Shopes Discover for volume →
        </a>
      )}
      <span>
        {countries[country as keyof typeof countries]} · Monthly searches
      </span>
      <InfoTip title="Keyword metrics">
        Submit up to 100 public keywords from selected rows or this page. Close
        variants can share volume. CPC is cost per click in the account
        currency. PD is the paid competition index, 0–100. Organic difficulty
        requires independent ranking data. Intent is estimated from wording.
      </InfoTip>
      <small>Public phrases only · up to 100</small>
    </div>
  );
  const currency = plan?.currency || metrics.values().next().value?.currency;
  const expanded = useMemo(
    () =>
      rows.map((row) => {
        const cells = typeof row === "function" ? row() : row,
          k = text(cells[0]),
          m = metrics.get(keywordKey(k));
        return [
          cells[0],
          intent(k),
          m?.volume ?? "N/A",
          m?.cpc == null ? "N/A" : Number(m.cpc.toFixed(6)),
          m?.paidIndex ?? "N/A",
          "N/A",
          ...cells.slice(1),
        ];
      }),
    [rows, metrics],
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
    "SEO Difficulty",
    ...columns.slice(1),
  ];
  const action = (keyword: string) => (
    <button
      type="button"
      className="kwAdd"
      aria-label={"Actions for " + keyword}
      aria-expanded={menu?.keyword === keyword}
      onClick={(e) => {
        const b = e.currentTarget.getBoundingClientRect();
        open({
          keyword,
          left: Math.max(8, Math.min(innerWidth - 252, b.left)),
          top: Math.max(8, Math.min(innerHeight - 300, b.bottom + 4)),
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
    if (kind === "write") return nav.write(keyword);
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
      <DataTable
        {...props}
        columns={headers}
        rows={expanded}
        rowAction={action}
        toolbar={plan ? undefined : toolbar}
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
            <button onClick={() => choose("ideas")}>
              <Lightbulb />
              Find related ideas
            </button>
          </div>,
          document.body,
        )}
      {detail && (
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
              {!m && !plan && toolbar([k])}
              {message && <p role="status">{message}</p>}
              {found && (
                <dl className="kwDetails">
                  {headers.slice(1).map((h, i) => (
                    <div key={h}>
                      <dt>{h}</dt>
                      <dd>{text(found[i + 1])}</dd>
                    </div>
                  ))}
                </dl>
              )}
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
      )}
    </>
  );
}
