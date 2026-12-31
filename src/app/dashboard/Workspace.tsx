"use client";
import { useState, useEffect, type ReactNode } from "react";
import {
  PanelsTopLeft,
  Folder,
  ChartNoAxesCombined,
  Store,
  ArrowUpRight,
} from "lucide-react";
import s from "./page.module.css";

export default function Workspace({
  home,
  menu,
  children,
  projects,
  search,
  meta,
}: {
  home: string;
  menu: ReactNode;
  children: ReactNode;
  projects: ReactNode;
  search: ReactNode;
  meta: ReactNode;
}) {
  const [view, setView] = useState("overview");
  useEffect(() => {
    function navigate() {
      const hash = window.location.hash.slice(1);
      setView(
        hash === "projects" || hash === "search" || (hash === "meta" && meta)
          ? hash
          : "overview",
      );
      window.scrollTo(0, 0);
    }
    function scan() {
      window.location.hash = "audits";
      setView("overview");
    }
    navigate();
    window.addEventListener("hashchange", navigate);
    window.addEventListener("shopes:scan-project", scan);
    return () => {
      window.removeEventListener("hashchange", navigate);
      window.removeEventListener("shopes:scan-project", scan);
    };
  }, [meta]);
  const pages = [
    ["overview", "Overview", PanelsTopLeft, children],
    ["projects", "Projects", Folder, projects],
    ["search", "Search performance", ChartNoAxesCombined, search],
    ["meta", "Meta catalog", Store, meta],
  ] as const;
  return (
    <main className={s.shell}>
      <header className={s.bar}>
        <div className={s.row}>
          <a className={s.brand} href="/" aria-label={home}>
            <svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true">
              <rect width="40" height="40" rx="12" fill="#342455" />
              <path
                d="M30 9H16a7 7 0 0 0-7 7h14zM10 31h14a7 7 0 0 0 7-7H17z"
                fill="#dcff83"
              />
              <path d="M9 18h16l6 4H15z" fill="#c2a7ff" />
            </svg>
            shopes
          </a>
          <nav aria-label="Workspace">
            {pages.map(
              ([id, label, Icon, node]) =>
                node && (
                  <a
                    key={id}
                    aria-current={view === id ? "page" : undefined}
                    href={"#" + id}
                  >
                    <Icon size={16} />
                    <span className={s.full}>{label}</span>
                    <span className={s.short}>
                      {id === "search"
                        ? "Search"
                        : id === "meta"
                          ? "Meta"
                          : label}
                    </span>
                  </a>
                ),
            )}
          </nav>
          <div className={s.user}>{menu}</div>
        </div>
      </header>
      <div className={s.body}>
        {pages.map(
          ([id, label, , node]) =>
            node && (
              <div key={id} hidden={view !== id}>
                <div className={s.heading}>
                  <h1>{id === "overview" ? "Store overview" : label}</h1>
                  {id === "overview" ? (
                    <a href="#projects">
                      My projects <ArrowUpRight size={16} />
                    </a>
                  ) : (
                    <a href="#overview">
                      Scan a store <ArrowUpRight size={16} />
                    </a>
                  )}
                </div>
                {node}
              </div>
            ),
        )}
        <footer className={s.footer}>
          <a href="/#platform">Explore Shopes</a>
          <a href="/privacy">Privacy</a>
          <a href="/blog">Blog</a>
        </footer>
      </div>
    </main>
  );
}
