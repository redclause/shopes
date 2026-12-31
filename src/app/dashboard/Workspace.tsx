"use client";
import { useState, useEffect, type ReactNode } from "react";
import ShopesBrand from "../../components/ShopesBrand";
import s from "./page.module.css";

export default function Workspace({
  keywords,
  menu,
  children,
  projects,
  search,
  meta,
}: {
  keywords: string;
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
  const tabs = [
    ["overview", "Overview"],
    ["projects", "Projects"],
    ["search", "Search Console"],
    ...(meta ? [["meta", "Meta catalog"]] : []),
  ];
  return (
    <main className={s.shell}>
      <header className={s.bar}>
        <div className={s.row}>
          <ShopesBrand />
          <nav aria-label="Tools">
            <a href="#overview" aria-current="page">
              Dashboard
            </a>
            <a href="/audit">Site Audit</a>
            <a href="/keyword-research">{keywords}</a>
            <a href="/product-intelligence">Product Intelligence</a>
            <a href="/backlink-maker">Backlinks</a>
          </nav>
          <div className={s.user}>{menu}</div>
        </div>
      </header>
      <div className={s.sub}>
        <nav className={s.row} aria-label="Workspace">
          {tabs.map(([key, label]) => (
            <a
              key={key}
              href={"#" + key}
              aria-current={view === key ? "page" : undefined}
            >
              {label}
            </a>
          ))}
        </nav>
      </div>
      <div className={s.body}>
        <h1>
          {view === "overview"
            ? "Dashboard"
            : tabs.find(([key]) => key === view)?.[1]}
        </h1>
        <div hidden={view !== "overview"}>{children}</div>
        <div
          className={s.projects}
          hidden={view !== "projects" && view !== "overview"}
        >
          {projects}
        </div>
        <div className={s.search} hidden={view !== "search"}>
          {search}
        </div>
        <div hidden={view !== "meta"}>{meta}</div>
        <footer className={s.footer}>
          <a href="/blog">Blog</a>
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
        </footer>
      </div>
    </main>
  );
}
