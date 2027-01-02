"use client";
import { useState } from "react";
import { entitlement } from "../lib/entitlements";
function measure() {
  const calls = performance.getEntriesByType(
    "resource",
  ) as PerformanceResourceTiming[];
  const groups = new Map<
    string,
    { bytes:number; calls: number; ms: number; read: number; write: number; metered: boolean }
  >();
  const names: Record<string, string> = {
    "/api/connections": "Connections & reports",
    "/api/monitors":"Monitor settings",
    "/api/backlink-maker/discover":"Link discovery",
    "/api/workspace": "Workspace",
    "/api/ads-plan": "Keyword research",
    "/api/meta": "Catalog",
    "/api/generate": "AI access & requests",
    "/api/product-intelligence": "Listing analysis",
    "/api/audit": "Audits",
    "/api/backlink-maker/verify": "Backlinks",
  };
  for (const call of calls) {
    const url = new URL(call.name);
    if (url.origin !== location.origin || !names[url.pathname]) continue;
    const name = names[url.pathname],
      stat = groups.get(name) || {
        bytes:0,calls: 0,
        ms: 0,
        read: 0,
        write: 0,
        metered: false,
      };
    stat.calls++;stat.bytes+=call.transferSize||0;
    stat.ms += call.duration;
    for (const value of call.serverTiming || [])
      if (value.name === "read" || value.name === "write") {
        stat[value.name] += Number(value.description) || 0;
        stat.metered = true;
      }
    groups.set(name, stat);
  }
  return [...groups];
}
export default function Usage({ projects }: { projects: number }) {
  const [rows, set] = useState<ReturnType<typeof measure>>([]);
  return (
    <details
      className="paper"
      onToggle={(e) => {
        if (e.currentTarget.open) set(measure());
      }}
    >
      <summary>
        Workspace usage · {entitlement("Free", "projects", projects).used}{" "}
        projects
      </summary>
      <p>
        Requests captured in this page’s browser timing buffer. Database counts
        cover instrumented workspace calls only. Refreshing this list makes no
        network requests.
      </p>
      <div className="matrixScroll">
        <table>
          <thead>
            <tr>
              <th>Feature</th>
              <th>Requests</th>
              <th>Avg. latency</th><th>Transferred</th>
              <th>Rows read</th>
              <th>Rows written</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, v]) => (
              <tr key={name}>
                <td>{name}</td>
                <td>{v.calls}</td>
                <td>{Math.round(v.ms / v.calls)} ms</td>
                <td>{(v.bytes/1024).toFixed(1)} KiB</td><td>{v.metered ? v.read : "—"}</td>
                <td>{v.metered ? v.write : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button onClick={() => set(measure())}>Refresh usage</button>
    </details>
  );
}
