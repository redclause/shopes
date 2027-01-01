"use client";
import { useState, useEffect, type ReactNode } from "react";
import { SiteHeader, SiteFooter } from "../../components/SiteChrome";
import { Connections } from "../../components/Connections";
import History from "../../components/History";
import { useScope } from "../../components/Scope";

export default function Workspace({
  keywords,
  account,
  menu,
  children,
  projects,
  search,
  meta,
}: {
  keywords: string;
  account: ReactNode;
  menu: ReactNode;
  children: ReactNode;
  projects: ReactNode;
  search: ReactNode;
  meta: ReactNode;
}) {
  const { state } = useScope();
  const titles: Record<string, string> = {
    overview: "Dashboard",
    projects: "Projects",
    meta: "Meta catalog",
    search: "Search Console",
    rank: "Rank Tracker",
    explorer: "Site Explorer",
    integrations: "Settings / Integrations",
    account: "My account",
    audits: "Scan a store",
    history: "Project history",
  };
  const view = Object.hasOwn(titles, state.hash) ? state.hash : "overview";
  useEffect(() => {
    function scan() {
      window.location.hash = "audits";
    }
    window.addEventListener("shopes:scan-project", scan);
    return () => window.removeEventListener("shopes:scan-project", scan);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
    if (view === "explorer" && state.domain)
      window.dispatchEvent(
        new CustomEvent("shopes:fill", { detail: state.domain }),
      );
  }, [view, state.domain]);
  return (
    <>
      <SiteHeader active="/dashboard" menu={menu} keywords={keywords} />
      <main className="work">
        <h1>{titles[view]}</h1>
        {["overview", "explorer", "rank", "history"].includes(view) && (
          <History key={state.project?.id || "none"} view={view} />
        )}
        {view === "explorer" && (
          <div className="line">
            <a href="/product-intelligence#compare">Compare listings →</a>
            <a href="/backlink-maker">Referring pages →</a>
            <a href="/dashboard#projects">Technical issues →</a>
          </div>
        )}
        <div hidden={!["audits", "explorer"].includes(view)}>{children}</div>
        <div hidden={view !== "projects"}>{projects}</div>
        <div
          hidden={!["search", "overview", "rank", "explorer"].includes(view)}
        >
          {search}
        </div>
        <div hidden={view !== "meta"}>
          {meta || <p>Catalog connection is unavailable.</p>}
        </div>
        {view === "integrations" && <Connections />}
        {view === "account" && (
          <section className="paper">
            {account}
            <div className="line">
              <a href="#integrations">Manage integrations</a>
              <a href="#projects">Your projects</a>
              <a href="/privacy">Privacy</a>
            </div>
          </section>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
