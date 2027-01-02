"use client";
import {
  useState,
  useEffect,
  createContext,
  useContext,
  useRef,
  type ReactNode,
} from "react";
import { api } from "./AccountProjects";
import { useScope } from "./Scope";
import DataTable, { exportCSV } from "./DataTable";
type List = { id: string; saved: number; name: string; keywords: string[] };
type Saved = { id: string; saved: number; payload: string }[];
const ListContext = createContext<((project: string) => Promise<Saved>) | null>(
  null,
);
export function ListCache({ children }: { children: ReactNode }) {
  const cache = useRef<{
    project: string;
    at: number;
    request: Promise<Saved>;
  } | null>(null);
  useEffect(() => {
    const clear = () => {
      cache.current = null;
    };
    window.addEventListener("projects:update", clear);
    window.addEventListener("shopes:lists", clear, true);
    return () => {
      window.removeEventListener("projects:update", clear);
      window.removeEventListener("shopes:lists", clear, true);
    };
  }, []);
  function read(project: string) {
    const previous = cache.current;
    if (previous?.project === project && Date.now() - previous.at < 60000)
      return previous.request;
    const request = api<Saved>(
      undefined,
      "?view=lists&project=" + encodeURIComponent(project),
    );
    cache.current = { project, at: Date.now(), request };
    request.catch(() => {
      if (cache.current?.request === request) cache.current = null;
    });
    return request;
  }
  return <ListContext.Provider value={read}>{children}</ListContext.Provider>;
}
export function useLists(project: string | undefined) {
  const read = useContext(ListContext)!;
  const [lists, set] = useState<List[]>([]),
    [error, warn] = useState(""),
    [loading, wait] = useState(true);
  useEffect(() => {
    let version = 0;
    async function load() {
      const n = ++version;
      set([]);
      warn("");
      wait(!!project);
      if (!project) return;
      try {
        const rows = await read(project);
        if (n === version)
          set(rows.map((r) => ({ ...r, ...JSON.parse(r.payload) })));
      } catch (e) {
        if (n === version)
          warn(e instanceof Error ? e.message : "Could not load lists.");
      } finally {
        if (n === version) wait(false);
      }
    }
    void load();
    window.addEventListener("shopes:lists", load);
    return () => {
      version++;
      window.removeEventListener("shopes:lists", load);
    };
  }, [project]);
  return { lists, error, loading };
}
function Transfers({ keys }: { keys: string[] }) {
  const [msg, set] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(keys.join("\n"));
      set("Copied " + keys.length);
    } catch {
      window.prompt("Copy keywords", keys.join("\n"));
    }
  }
  return (
    <>
      <button type="button" onClick={copy}>
        Copy keywords
      </button>
      <button
        type="button"
        onClick={() =>
          exportCSV("shopes-keywords", [["Keyword"], ...keys.map((k) => [k])])
        }
      >
        Download CSV
      </button>
      <span role="status">{msg}</span>
    </>
  );
}
function ProjectLink() {
  return (
    <>
      <a href="/dashboard#projects" target="_blank" rel="noopener">
        Create project ↗
      </a>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event("projects:update"))}
      >
        Refresh projects
      </button>
    </>
  );
}
export function Selection({
  keys,
  clear,
  reuse,
}: {
  keys: string[];
  clear: () => void;
  reuse: (keys: string[]) => void;
}) {
  const {
    state: { project },
  } = useScope();
  const { lists, error, loading } = useLists(project?.id);
  const [id, select] = useState(""),
    [name, edit] = useState(""),
    [msg, set] = useState(""),
    [busy, wait] = useState(false);
  async function save() {
    if (!project || busy) return;
    wait(true);
    set("");
    try {
      await api(
        id
          ? { action: "appendList", project: project.id, id, keywords: keys }
          : {
              action: "observe",
              kind: "list",
              project: project.id,
              data: { name: name.trim(), keywords: keys },
            },
      );
      set("Saved to " + project.name);
      edit("");
      window.dispatchEvent(new Event("shopes:lists"));
    } catch (e) {
      set(e instanceof Error ? e.message : "Could not save keywords.");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="kwSelection">
      <div className="line">
        <strong>{keys.length} selected</strong>
        <Transfers keys={keys} />
        <button
          type="button"
          disabled={keys.length > 20}
          title="Use up to 20 phrases"
          onClick={() => reuse(keys)}
        >
          Explore selection
        </button>
        <button type="button" onClick={clear}>
          Clear
        </button>
      </div>
      <div className="line">
        {project ? (
          <>
            <span>{project.name}</span>
            <select
              aria-label="Destination list"
              value={id}
              onChange={(e) => {
                select(e.target.value);
                set("");
              }}
            >
              <option value="">New list</option>
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.keywords.length})
                </option>
              ))}
            </select>
            {!id && (
              <input
                aria-label="List name"
                placeholder="List name"
                maxLength={80}
                value={name}
                onChange={(e) => edit(e.target.value)}
              />
            )}
            <button
              type="button"
              disabled={busy || loading || (!id && !name.trim())}
              onClick={save}
            >
              {id ? "Add to list" : "Save list"}
            </button>
          </>
        ) : (
          <>
            <span>Select a project to save</span>
            <ProjectLink />
          </>
        )}
        <span role="status">{msg || error}</span>
        <a href="/keyword-research#library">Keyword Library →</a>
      </div>
      <details>
        <summary>Selected keywords</summary>
        <div style={{ overflowWrap: "anywhere" }}>{keys.join(", ")}</div>
      </details>
    </section>
  );
}
function Collection({
  list,
  project,
  reuse,
}: {
  list: List;
  project: string;
  reuse: (keys: string[]) => void;
}) {
  const [selected, pick] = useState<string[]>([]),
    [error, warn] = useState("");
  const keys = selected.length ? selected : list.keywords;
  async function remove() {
    if (!confirm("Remove this keyword list?")) return;
    try {
      await api({ action: "forget", project, id: list.id });
      window.dispatchEvent(new Event("shopes:lists"));
    } catch {
      warn("Could not remove list.");
    }
  }
  return (
    <details>
      <summary>
        {list.name} · {list.keywords.length} keywords ·{" "}
        {new Date(list.saved).toLocaleDateString()}
      </summary>
      <div className="line">
        <strong>
          {selected.length ? selected.length + " selected" : "All keywords"}
        </strong>
        <Transfers keys={keys} />
        <button
          type="button"
          disabled={keys.length > 20}
          onClick={() => reuse(keys)}
        >
          {keys.length > 20 ? "Select up to 20 to explore" : "Explore keywords"}
        </button>
        <button type="button" onClick={remove}>
          Remove list
        </button>
        {error}
      </div>
      <DataTable
        name="shopes-keywords"
        columns={["Keyword"]}
        rows={list.keywords.map((k) => [k])}
        selectionState={{ keys: selected, set: pick }}
      />
    </details>
  );
}
export function KeywordLibrary({ reuse }: { reuse: (keys: string[]) => void }) {
  const {
    state: { project },
  } = useScope();
  const { lists, error, loading } = useLists(project?.id);
  return (
    <section className="paper">
      <h2>Keyword Library{project ? " · " + project.name : ""}</h2>
      {!project ? (
        <div className="line">
          Select a project to view lists. <ProjectLink />
        </div>
      ) : loading ? (
        <p>Loading lists…</p>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : (
        <>
          <p>
            {lists.length
              ? "Latest 20 lists per project · up to 250 keywords each."
              : "Select keywords in Discover or Organic search to save a list."}
          </p>
          {lists.map((l) => (
            <Collection
              reuse={reuse}
              key={l.id}
              list={l}
              project={project.id}
            />
          ))}
        </>
      )}
    </section>
  );
}
