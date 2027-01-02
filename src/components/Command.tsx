"use client";
import { useRef, useEffect, useState } from "react";
import {
  Search,
  Star,
  ArrowUpRight,
  X,
  CornerDownLeft,
  Compass,
  Folder,
  Command as Keys,
} from "lucide-react";
import { tools, useScope } from "./Scope";
const pages = [
  ...tools,["/dashboard#monitors","Daily monitoring"],["/dashboard#research","Competitor research"],
  ["/dashboard#search", "Organic Search"],
  ["/dashboard#projects", "Projects"],
  ["/dashboard#history", "Reports"],
  ["/dashboard#actions", "Action Center"],
  ["/dashboard#brand", "Brand Radar"],
  ["/dashboard#ai", "AI Studio"],
  ["/keyword-research#discover", "Shopes Discover"],
  ["/keyword-research#library", "Keyword Library"],
  ["/dashboard#integrations", "Integrations"],
  ["/dashboard#meta", "Meta catalog"],
  ["/dashboard#account", "My account"],
  ["/product-intelligence#compare", "Competitor analysis"],
  ["/product-intelligence#sync", "Channel sync"],
  ["/ai-small", "Snippet preview"],
  ["/blog", "Blog"],
  ["/shops", "Shop directory"],
];
function read(key: string): string[] {
  try {
    const data = JSON.parse(localStorage.getItem("shopes:" + key) || "[]");
    if (Array.isArray(data))
      return data.filter((x) => pages.some(([url]) => url === x));
  } catch {}
  return [];
}
function write(key: string, values: string[]) {
  try {
    localStorage.setItem("shopes:" + key, JSON.stringify(values));
  } catch {}
}
export default function Command() {
  const dialog = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null);
  const { state, choose } = useScope();
  const [term, search] = useState(""),
    [stars, star] = useState<string[]>([]),
    [recent, visit] = useState<string[]>([]),
    [index, pick] = useState(0);
  function open() {
    search("");
    star(read("pins"));
    visit(read("recent"));
    pick(0);
    dialog.current?.showModal();
    input.current?.focus();
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (dialog.current?.open) dialog.current.close();
        else if (!document.querySelector("dialog[open]")) open();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const priority = (url: string) =>
    stars.includes(url)
      ? -100
      : recent.includes(url)
        ? recent.indexOf(url)
        : 20;
  const matches = [...pages]
    .sort(([a], [b]) => priority(a) - priority(b))
    .concat(
      state.projects.map((p) => ["project:" + p.id, p.name + " · " + p.origin]),
    )
    .filter(([, name]) =>
      name.toLowerCase().includes(term.trim().toLowerCase()),
    );
  function go(url: string) {
    dialog.current?.close();
    if (url.startsWith("project:")) {
      choose(url.slice(8));
      location.assign("/dashboard#overview");
      return;
    }
    write("recent", [url, ...recent.filter((x) => x !== url)].slice(0, 5));
    location.assign(url);
  }
  return (
    <>
      <button
        type="button"
        className="launchCommand"
        aria-label="Search tools and projects"
        onClick={open}
      >
        <Search size={16} />
        <kbd>⌘ K</kbd>
      </button>
      <dialog
        ref={dialog}
        className="commands"
        aria-label="Find tools and projects"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div>
          <header>
            <Search size={18} />
            <input
              ref={input}
              aria-label="Search commands"
              placeholder="Find a tool or project…"
              value={term}
              onChange={(e) => {
                search(e.target.value);
                pick(0);
              }}
              onKeyDown={(e) => {
                if (!matches.length) return;
                if (e.key === "Enter") {
                  e.preventDefault();
                  go(matches[index]?.[0] || matches[0][0]);
                }
                if (["ArrowDown", "ArrowUp"].includes(e.key)) {
                  e.preventDefault();
                  const n =
                    (index +
                      (e.key === "ArrowDown" ? 1 : -1) +
                      matches.length) %
                    matches.length;
                  pick(n);
                  document
                    .getElementById("jump-" + n)
                    ?.scrollIntoView({ block: "nearest" });
                }
              }}
            />
            <button
              onClick={() => dialog.current?.close()}
              aria-label="Close search"
            >
              <X size={18} />
            </button>
          </header>
          <section>
            {!matches.length && <p>No matching tools or projects.</p>}
            {matches.map(([url, name], i) => (
              <div
                id={"jump-" + i}
                key={url}
                className={index === i ? "current" : ""}
              >
                <button onClick={() => go(url)}>
                  {url.startsWith("project:") ? (
                    <Folder size={16} />
                  ) : (
                    <Compass size={16} />
                  )}
                  {name}
                  {!stars.includes(url) && recent.includes(url) && (
                    <small>Recent</small>
                  )}
                  {index === i ? (
                    <CornerDownLeft size={14} />
                  ) : (
                    <ArrowUpRight size={14} />
                  )}
                </button>
                {!url.startsWith("project:") && (
                  <button
                    aria-label={"Favorite " + name}
                    aria-pressed={stars.includes(url)}
                    onClick={() => {
                      const v = stars.includes(url)
                        ? stars.filter((x) => x !== url)
                        : [url, ...stars];
                      star(v);
                      write("pins", v);
                      pick(0);
                    }}
                  >
                    <Star
                      size={15}
                      fill={stars.includes(url) ? "currentColor" : "none"}
                    />
                  </button>
                )}
              </div>
            ))}
          </section>
          <footer>
            <Keys size={13} /> Ctrl / ⌘ K to search · ↑ ↓ to navigate · Enter to
            open
          </footer>
        </div>
      </dialog>
    </>
  );
}
