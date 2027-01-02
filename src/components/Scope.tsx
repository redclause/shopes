"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { type Project, projectUrl } from "../lib/workspace";
import { PanelLeft, LayoutGrid,FolderOpen,Search as Glass,ScanSearch,Boxes,Activity,PenLine,ChartNoAxesCombined,ClipboardList,UserCircle,Target,Globe, Search, Folder, Settings, CalendarDays } from "lucide-react";
export const countries = {
  "": "All countries",
  geo: "Georgia",
  usa: "United States",
  gbr: "United Kingdom",
  can: "Canada",
  aus: "Australia",
  deu: "Germany",
  fra: "France",
  esp: "Spain",
  ita: "Italy",
  ind: "India",
  tur: "Turkey",
  pol: "Poland",
  nld: "Netherlands",
  jpn: "Japan",
  bra: "Brazil",
  ukr: "Ukraine",
  mex: "Mexico",
};
export const tools = [
  ["/dashboard", "Dashboard"],
  ["/dashboard#explorer", "Site Explorer"],
  ["/keyword-research", "Keywords Explorer"],
  ["/audit", "Site Audit"],
  ["/product-intelligence", "Product Intelligence"],
  ["/backlink-maker", "Backlinks"],
  ["/dashboard#rank", "Rank Tracker"],
];
type State = {
  projectError?:string;
  projects: Project[];
  project?: Project;
  country: string;
  days: number;
  start: string;
  end: string;
  hash: string;
  domain: string;
  ready: boolean;
};
const initial: State = {
  projects: [],
  country: "",
  days: 28,
  start: "",
  end: "",
  hash: "",
  domain: "",
  ready: false,
};
const Context = createContext({
  state: initial,
  update: (v: Partial<State>) => {},
  choose: (id: string) => {},
});
export function useScope() {
  return useContext(Context);
}
export function Scope({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [state, set] = useState(initial);
  const update = useCallback(
    (v: Partial<State>) => set((s) => ({ ...s, ...v })),
    [],
  );
  function choose(id: string) {
    const project = state.projects.find((p) => p.id === id);
    sessionStorage.setItem("shopes:project", id);
    update({ project, domain: project?.origin || "" });
  }
  useEffect(() => {
    if (!tools.some(([url]) => url === path)) return;
    let alive = true,
      seq = 0;
    function route() {
      update({ hash: location.hash.slice(1) });
      if (location.hash === "#ideas") {
        const block = document.getElementById("ideas");
        if (block instanceof HTMLDetailsElement) block.open = true;
      }
    }
    function load() {
      const n = ++seq;
      fetch("/api/workspace", { cache: "no-store" })
        .then(async r=>{const response=await r.json();if(!r.ok)throw Error(response.error||"Unable to load projects.");return response})
        .then((projects: Project[]) => {
          if (!alive || seq !== n) return;
          const id = sessionStorage.getItem("shopes:project");
          const project = projects.find((p) => p.id === id) || projects[0];
          const raw = new URLSearchParams(location.search).get("domain");
          let domain = project?.origin || "";
          try {
            if (raw) domain = projectUrl(raw);
          } catch {}
          update({
            projects,projectError:"",
            project: raw ? projects.find((p) => p.origin === domain) : project,
            domain,
            ready: true,
          });
        })
        .catch((e) => {
          if (alive&&seq===n) update({ ready:true, projects:[],project:undefined,projectError:e.message });
        });
    }
    route();
    load();
    try {
      const { country, days, start, end } = JSON.parse(
        sessionStorage.getItem("shopes:range") || "{}",
      );
      if (
        Object.hasOwn(countries, country) &&
        [0, 7, 28, 90, 180, 365].includes(days)
      )
        update({ country, days, start, end });
    } catch {}
    window.addEventListener("hashchange", route);
    window.addEventListener("projects:update", load);
    return () => {
      alive = false;
      window.removeEventListener("hashchange", route);
      window.removeEventListener("projects:update", load);
    };
  }, [path, update]);
  useEffect(() => {
    const { country, days, start, end, ready } = state;
    if (ready)
      sessionStorage.setItem(
        "shopes:range",
        JSON.stringify({ country, days, start, end }),
      );
  }, [state]);
  return (
    <Context.Provider value={{ state, update, choose }}>
      {children}
    </Context.Provider>
  );
}
const workspace = [
  ["#overview", "Overview"],
  ["#projects", "Projects"],
  ["#search", "Organic Search"],
  ["#brand","Brand Radar"],
  ["#ai","AI Studio"],["#actions","Action Center"],["#history","Reports"],
  ["#explorer", "Site Explorer"],
  ["#rank", "Rank Tracker"],
  ["#audits", "Scan a store"],
  ["#meta", "Meta catalog"],["#monitors","Daily monitoring"],["#research","Competitor research"],
];
const side: Record<string, string[][]> = {
  "/dashboard": workspace,
  "/keyword-research": [
    ["#organic", "Organic keywords"],
    ["#discover", "Shopes Discover"],
    ["#library", "Keyword Library"],
    ["#ideas", "Keyword groups"],["/dashboard#research","Competitor research"],["/dashboard#monitors","Daily monitoring"],
    ["/dashboard#rank", "Rank Tracker"],
  ],
  "/audit": [
    ["/audit", "Site crawl"],
    ["/audit?mode=page", "Single page"],
    ["/dashboard#projects", "Audit history"],
  ],
  "/product-intelligence": [
    ["/dashboard#projects","Projects"],
    ["/dashboard#search","Organic Search"],
    ["/dashboard#brand","Brand Radar"],
    ["/keyword-research#discover","Shopes Discover"],
    ["/audit?mode=page","Single page audit"],
  ],
  "/backlink-maker": [
    ["#referrals", "Competitor gaps"],
    ["#checker", "Verify backlinks"],
    ["#outreach", "Link outreach"],
    ["#opportunities-title", "Opportunities"],
  ],
};
export function Controls({ active }: { active: string }) {
  const { state, choose, update } = useScope();
  const { hash, domain, project, projects, country, days, start, end } = state;
  const [url, edit] = useState(""),
    [error, warn] = useState("");
  useEffect(() => {
    edit(domain);
    warn("");
  }, [domain]);
  const links = side[active];
  if (!links) return null;
  const route =
    active === "/dashboard"
      ? "#" + (hash || "overview")
      : hash
        ? hash==="ads"?"#discover":"#" + hash
        : links[0][0];
  return (
    <>
      <div className="contextBar">
        <label>
          <Folder />
          <select
            aria-label="Project"
            value={project?.id || ""}
            onChange={(e) => {
              if (e.target.value === "new") {
                location.href = "/dashboard#projects";
                return;
              }
              choose(e.target.value);
              if (location.search.includes("domain="))
                history.replaceState(
                  null,
                  "",
                  location.pathname + location.hash,
                );
            }}
          >
            {!project && <option value="">Select project</option>}
            {projects.map((p) => (
              <option value={p.id} key={p.id}>
                {p.name}
              </option>
            ))}
            <option value="new">+ Manage projects</option>
          </select>
        </label>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            try {
              location.href =
                "/dashboard?domain=" +
                encodeURIComponent(projectUrl(url.trim())) +
                "#explorer";
            } catch {
              warn("Check the domain");
            }
          }}
        >
          <Globe />
          <input
            required
            aria-label="Explore domain"
            placeholder="Explore a domain"
            value={url}
            onChange={(e) => {
              edit(e.target.value);
              warn("");
            }}
          />
          <button aria-label="Explore">
            <Search />
          </button>
        </form>
        <label>
          <Globe />
          <select
            value={country}
            aria-label="Search country"
            onChange={(e) => update({ country: e.target.value })}
          >
            {Object.entries(countries).map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <CalendarDays />
          <select
            value={days}
            aria-label="Report period"
            onChange={(e) => update({ days: +e.target.value })}
          >
            {[7, 28, 90, 180, 365, 0].map((d, i) => (
              <option key={d} value={d}>
                {
                  [
                    "7 days",
                    "28 days",
                    "3 months",
                    "6 months",
                    "12 months",
                    "Custom",
                  ][i]
                }
              </option>
            ))}
          </select>
        </label>
        {!days && (
          <div className="customRange">
            <input
              aria-label="Start date"
              type="date"
              value={start}
              max={end}
              onChange={(e) => update({ start: e.target.value })}
            />
            <input
              aria-label="End date"
              type="date"
              min={start}
              value={end}
              onChange={(e) => update({ end: e.target.value })}
            />
          </div>
        )}
        {error && <small role="alert">{error}</small>}
      </div>
      <aside className="rail"><Collapse/>
        <strong>{active==="/product-intelligence"?"Related tools":tools.find((x) => x[0] === active)?.[1]}</strong>
        {links.map(([href, name],i) => {const Icon=([LayoutGrid,FolderOpen,Glass,ScanSearch,PenLine,Target,ClipboardList,Globe,ChartNoAxesCombined,Activity,Boxes][i]||LayoutGrid);return (
          <a
            key={href} title={name} aria-label={name}
            href={href}
            aria-current={active!=="/product-intelligence"&&href === route ? "page" : undefined}
          >
            <Icon size={15}/><span>{name}</span>
          </a>
        )})}
        <strong>Settings</strong>
        <a
          href="/dashboard#integrations" aria-label="Integrations" title="Integrations"
          aria-current={hash === "integrations" ? "page" : undefined}
        >
          <Settings size={15} /><span>Integrations</span>
        </a>
        <a
          href="/dashboard#account" aria-label="Account" title="Account"
          aria-current={hash === "account" ? "page" : undefined}
        >
          <UserCircle size={15}/><span>My account</span>
        </a>
      </aside>
    </>
  );
}
export function Collapse() {
  const [small, set] = useState(false);
  useEffect(() => {
    try {
      set(localStorage.getItem("shopes:compact") === "1");
    } catch {}
  }, []);
  return (
    <button
      className="collapseRail"
      aria-label={small ? "Expand sidebar" : "Collapse sidebar"}
      aria-pressed={small}
      onClick={() => {
        set(!small);
        try {
          localStorage.setItem("shopes:compact", small ? "0" : "1");
        } catch {}
      }}
    >
      <PanelLeft size={16} />
    </button>
  );
}
