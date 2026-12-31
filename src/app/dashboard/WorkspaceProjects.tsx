"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Download, Globe2, Plus, ScanSearch, Trash2 } from "lucide-react";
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
  const [adding, toggle] = useState(false);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [market, setMarket] = useState("US");
  const [language, setLanguage] = useState("English");
  const [message, setMessage] = useState("");

  useEffect(() => {
    setProjects(safeRead<Project>(PROJECTS_KEY));
    setAudits(safeRead<SavedAudit>(AUDITS_KEY));
    setKeywordSets(safeRead<SavedKeywordSet>("shopes:keyword-sets:v1"));
  }, []);

  function persist(next: Project[]) {
    setProjects(next);
    try {
      window.localStorage.setItem(PROJECTS_KEY, JSON.stringify(next));
      setMessage("Saved in this browser.");
    } catch {
      setMessage(
        "Browser storage is unavailable or full. Changes may not persist.",
      );
    }
  }

  function addProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = name.trim();
    let parsed: URL;
    try {
      parsed = new URL(
        url.trim().includes("://") ? url.trim() : "https://" + url.trim(),
      );
      if (
        !["http:", "https:"].includes(parsed.protocol) ||
        !parsed.hostname.includes(".")
      )
        throw new Error();
    } catch {
      setMessage(
        "Enter a valid public website URL, such as https://example.com.",
      );
      return;
    }
    if (!cleanName) return;
    const project: Project = {
      id: crypto.randomUUID(),
      name: cleanName.slice(0, 80),
      url: parsed.origin,
      market,
      language,
      createdAt: new Date().toISOString(),
    };
    persist([project, ...projects].slice(0, 100));
    setName("");
    setUrl("");
    toggle(false);
  }

  function removeProject(id: string) {
    persist(projects.filter((project) => project.id !== id));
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

  return (
    <div className={styles.workspace}>
      <div className={styles.panel}>
        <div className={styles.panelHead}>
          <h3>
            Projects <span>{projects.length}</span>
          </h3>
          <button
            aria-expanded={adding}
            onClick={() => {
              toggle(!adding);
              setMessage("");
            }}
          >
            {adding ? (
              "Cancel"
            ) : (
              <>
                <Plus size={14} />
                New project
              </>
            )}
          </button>
        </div>
        {adding && (
          <form className={styles.form} onSubmit={addProject}>
            <label>
              Project name
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={80}
                placeholder="My online store"
                required
              />
            </label>
            <label>
              Website URL
              <input
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                maxLength={2048}
                inputMode="url"
                placeholder="https://example.com"
                required
              />
            </label>
            <div className={styles.selects}>
              <label>
                Target market
                <select
                  value={market}
                  onChange={(event) => setMarket(event.target.value)}
                >
                  <option value="US">United States</option>
                  <option value="GB">United Kingdom</option>
                  <option value="CA">Canada</option>
                  <option value="AU">Australia</option>
                  <option value="GE">Georgia</option>
                  <option value="GLOBAL">Global</option>
                </select>
              </label>
              <label>
                Research language
                <select
                  value={language}
                  onChange={(event) => setLanguage(event.target.value)}
                >
                  {[
                    "English",
                    "Spanish",
                    "French",
                    "German",
                    "Portuguese",
                    "Italian",
                    "Dutch",
                    "Russian",
                    "Ukrainian",
                    "Turkish",
                    "Arabic",
                    "Hindi",
                    "Chinese",
                    "Japanese",
                    "Korean",
                    "Indonesian",
                    "Vietnamese",
                    "Polish",
                    "Swedish",
                    "Georgian",
                  ].map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
            </div>
            <button type="submit" disabled={projects.length >= 100}>
              <Plus size={16} /> Add project
            </button>
          </form>
        )}
        {message && (
          <p className={styles.message} role="status">
            {message}
          </p>
        )}
        <div className={styles.scroll}>
          <table>
            <thead>
              <tr>
                <th>Website</th>
                <th>Market</th>
                <th>Language</th>
                <th>Last saved audit</th>
                <th>Errors</th>
                <th>Warnings</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((project) => {
                const audit = audits.find((a) => {
                  try {
                    return new URL(a.url || "").origin === project.url;
                  } catch {
                    return false;
                  }
                });
                const date = audit?.checkedAt || audit?.savedAt;
                return (
                  <tr key={project.id}>
                    <td>
                      <strong>{project.name}</strong>
                      <a href={project.url} target="_blank" rel="noreferrer">
                        {project.url}
                      </a>
                    </td>
                    <td>{project.market}</td>
                    <td>{project.language}</td>
                    <td>{date ? new Date(date).toLocaleDateString() : "—"}</td>
                    <td>{audit?.summary?.errors ?? "—"}</td>
                    <td>{audit?.summary?.warnings ?? "—"}</td>
                    <td>
                      <div className={styles.actions}>
                        <button
                          type="button"
                          className={styles.iconButton}
                          aria-label={"Scan " + project.name}
                          title="Scan store"
                          onClick={() =>
                            window.dispatchEvent(
                              new CustomEvent("shopes:scan-project", {
                                detail: project.url,
                              }),
                            )
                          }
                        >
                          <ScanSearch size={16} />
                        </button>
                        <button
                          className={styles.iconButton}
                          type="button"
                          onClick={() => removeProject(project.id)}
                          aria-label={"Delete " + project.name}
                          title="Delete project"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!projects.length && (
          <div className={styles.empty}>
            <Globe2 size={17} /> No projects yet
          </div>
        )}
      </div>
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
      <p className={styles.storageNote}>
        Projects and saved reports are stored in this browser only.
      </p>
    </div>
  );
}
