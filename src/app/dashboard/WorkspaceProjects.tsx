"use client";

import { useEffect, useState } from "react";
import { api } from "../../components/AccountProjects";
import { useScope } from "../../components/Scope";
import { projectUrl } from "../../lib/workspace";
import { Download, Trash2 } from "lucide-react";
import styles from "./WorkspaceProjects.module.css";

type Project = {
  id: string;
  name: string;
  url: string;
  market: string;
  language: string;
  createdAt: string;
};
type SavedAudit = {
  url?: string;
  checkedAt?: string;
  savedAt?: string;
  status?: number;
  summary?: { errors?: number; warnings?: number };
  findings?: unknown[];
};
type SavedKeywordSet = {
  id?: string;
  seed?: string;
  country?: string;
  language?: string;
  savedAt?: string;
  keywords?: unknown[];
};

const PROJECTS_KEY = "shopes:projects:v1";
const AUDITS_KEY = "shopes:audit-history:v1";

function safeRead<T>(key: string): T[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? (value as T[]) : [];
  } catch {
    return [];
  }
}

export default function WorkspaceProjects() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [audits, setAudits] = useState<SavedAudit[]>([]);
  const [keywordSets, setKeywordSets] = useState<SavedKeywordSet[]>([]);
  const {state}=useScope()
  const [pending,wait]=useState("")
  const [message, setMessage] = useState("");

  useEffect(() => {
    setProjects(safeRead<Project>(PROJECTS_KEY).filter(p=>{
      try {return !!p && [p.name,p.market,p.language,p.url,p.id].every(x=>typeof x==="string"&&!!x.trim())&&!!projectUrl(p.url)}
      catch{return false}
    }));
    setAudits(safeRead<SavedAudit>(AUDITS_KEY));
    setKeywordSets(safeRead<SavedKeywordSet>("shopes:keyword-sets:v1"));
  }, []);

  async function transfer(p:Project) {
    if(pending || state.projectError || !state.ready)return
    wait(p.id)
    setMessage("")
    try {
      await api({action:"create",name:p.name,url:projectUrl(p.url),market:p.market,language:p.language})
      setMessage(p.name+" saved to your account. The original copy is still on this device.")
      window.dispatchEvent(new Event("projects:update"))
    } catch(e){setMessage(e instanceof Error?e.message:"Could not save to account.")}
    finally{wait("")}
  }
  function removeProject(id:string){
    if(!confirm("Remove only the original browser copy? Your account project will stay intact."))return
    try{
      const source=JSON.parse(localStorage.getItem(PROJECTS_KEY)||"[]")
      if(!Array.isArray(source))throw Error()
      localStorage.setItem(PROJECTS_KEY,JSON.stringify(source.filter(p=>p?.id!==id)))
      setProjects(items=>items.filter(p=>p.id!==id))
      setMessage("Browser copy removed.")
    }catch{setMessage("Cannot update browser storage.")}
  }

  function downloadAudit(audit: SavedAudit) {
    const blobUrl = URL.createObjectURL(
      new Blob([JSON.stringify(audit, null, 2)], { type: "application/json" }),
    );
    const anchor = document.createElement("a");
    anchor.href = blobUrl;
    anchor.download = "shopes-audit-report.json";
    anchor.click();
    URL.revokeObjectURL(blobUrl);
  }

  function downloadKeywordSet(item: SavedKeywordSet) {
    const blobUrl = URL.createObjectURL(
      new Blob([JSON.stringify(item, null, 2)], { type: "application/json" }),
    );
    const anchor = document.createElement("a");
    anchor.href = blobUrl;
    anchor.download = "shopes-keyword-set.json";
    anchor.click();
    URL.revokeObjectURL(blobUrl);
  }

  if(!projects.length&&!audits.length&&!keywordSets.length)return null
  return (
    <details className={styles.workspace}>
      <summary>Import previous projects ({projects.length}) &amp; export local reports</summary>
      {projects.length>0&&<div className={styles.panel}>
        <p>Save your own projects to the signed-in account. Local audit and keyword exports stay on this device.</p>
        {projects.map(p=>{
          const saved=state.projects.some(item=>item.origin===projectUrl(p.url))
          return <div className={styles.panelHead} key={p.id}>
            <div><strong>{p.name}</strong> · {projectUrl(p.url)} · {p.market} · {p.language}</div>
            {saved?<span>Domain already in account</span>:<button disabled={!!pending||!state.ready||!!state.projectError} onClick={()=>transfer(p)}>{pending===p.id?"Saving…":"Save to account"}</button>}
            <button disabled={!!pending} aria-label={"Remove browser copy of "+p.name} onClick={()=>removeProject(p.id)}><Trash2 size={14}/></button>
          </div>
        })}
      </div>}
      <p role="status">{message}</p>
      <div className={styles.saved}>
        <div className={styles.panel}>
          <div className={styles.panelHead}>
            <div>
              <h3>Saved audit reports</h3>
            </div>
            <span>{audits.length} reports</span>
          </div>
          {audits.length === 0 ? (
            <div className={styles.empty}>
              <a href="/audit">Run a site audit →</a>
            </div>
          ) : (
            <ul className={styles.auditList}>
              {audits.slice(0, 10).map((audit, index) => (
                <li key={(audit.checkedAt || "") + index}>
                  <div>
                    <strong>{audit.url || "Website audit"}</strong>
                    <small>
                      {audit.savedAt
                        ? new Date(audit.savedAt).toLocaleString()
                        : audit.checkedAt
                          ? new Date(audit.checkedAt).toLocaleString()
                          : "Saved report"}{" "}
                      · {audit.summary?.errors ?? "—"} errors ·{" "}
                      {audit.summary?.warnings ?? "—"} warnings
                    </small>
                  </div>
                  <button type="button" onClick={() => downloadAudit(audit)}>
                    <Download size={15} /> Export
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={styles.panel}>
          <div className={styles.panelHead}>
            <div>
              <h3>Saved keyword sets</h3>
            </div>
            <span>{keywordSets.length} sets</span>
          </div>
          {keywordSets.length === 0 ? (
            <div className={styles.empty}>
              <a href="/keyword-research">Find keywords →</a>
            </div>
          ) : (
            <ul className={styles.auditList}>
              {keywordSets.slice(0, 10).map((item, index) => (
                <li key={(item.id || item.savedAt || "") + index}>
                  <div>
                    <strong>{item.seed || "Keyword set"}</strong>
                    <small>
                      {item.country || "Market not set"} ·{" "}
                      {item.language || "Language not set"} ·{" "}
                      {item.keywords?.length || 0} ideas ·{" "}
                      {item.savedAt
                        ? new Date(item.savedAt).toLocaleString()
                        : "Saved locally"}
                    </small>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadKeywordSet(item)}
                  >
                    <Download size={15} /> Export
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </details>
  );
}
