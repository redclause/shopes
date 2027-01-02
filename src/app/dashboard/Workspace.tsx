"use client";
import { useState, useEffect, type ReactNode } from "react";
import { SiteHeader, SiteFooter } from "../../components/SiteChrome";
import { Connections } from "../../components/Connections";
import dynamic from "next/dynamic";
const Sharing=dynamic(()=>import("../../components/Sharing"))
const MonitorPanel=dynamic(()=>import("../../components/MonitorPanel"),{loading:()=> <p role="status">Loading monitors…</p>})
const ResearchTools=dynamic(()=>import("../../components/ResearchTools"),{loading:()=> <p role="status">Loading research…</p>})
import Usage from "../../components/Usage";
import History from "../../components/History";
import { useScope } from "../../components/Scope";

export default function Workspace({
  keywords,
  account,
  menu,
  children,
  projects,
  search,
}: {
  keywords: string;
  account: ReactNode;
  menu: ReactNode;
  children: ReactNode;
  projects: ReactNode;
  search: ReactNode;
}) {
  const { state } = useScope();
  const titles: Record<string, string> = {
    overview: "Dashboard",monitors:"Daily monitoring",research:"Competitor research",
    projects: "Projects",
    meta: "Meta catalog",
    search: "Organic Search",
    brand: "Brand Radar",
    ai: "AI Studio",actions:"Action Center",
    rank: "Rank Tracker",
    explorer: "Site Explorer",
    integrations: "Settings / Integrations",
    account: "My account",
    audits: "Scan a store",
    history: "Reports",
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
        <div className="workHeading" key={view}><div>{view!=="overview"&&<nav aria-label="Breadcrumb"><a href="#overview">Dashboard</a> / {state.project?.name||"Workspace"}</nav>}<h1>{titles[view]}</h1></div><div><a href={view==="actions"?"#overview":"#actions"}>{view==="actions"?"Overview":"Action Center"}</a><a href={view==="history"?"#projects":"#history"}>{view==="history"?"Projects":"Reports"}</a></div></div>
        {view==="history"&&<Sharing/>}
        {view==="monitors"&&<MonitorPanel/>}
        {view==="research"&&<ResearchTools key={state.project?.id}/>}
        {["overview", "explorer", "rank", "history","actions"].includes(view) && (
          <History key={state.project?.id || "none"} view={view} />
        )}
        {view === "explorer" && (
          <div className="line">
            <a href="#research">Compare domains →</a><a href="#monitors">Monitor a page →</a><a href="/product-intelligence#compare">Competitor Analysis →</a>
            <a href="/backlink-maker">Referring pages →</a>
            <a href="/dashboard#projects">Technical issues →</a>
          </div>
        )}
        <div hidden={!["audits", "explorer", "meta"].includes(view)}>{children}</div>
        <div hidden={view !== "projects"}>{projects}</div>
        <div
          hidden={!["search", "overview", "rank", "explorer", "brand", "ai"].includes(view)}
        >
          {search}
        </div>
        {view === "integrations" && <Connections />}
        {view === "account" && (
          <section className="paper">
            {account}
            <Usage projects={state.projects.length}/>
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
