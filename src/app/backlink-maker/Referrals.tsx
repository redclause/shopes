"use client";
import {SaveObservation} from "../../components/History";
import DataTable from "../../components/DataTable";
import { useEffect, useRef, useState } from "react";
import { domain, type BacklinkEvidence } from "./verification";
import { internal, permitted } from "../../lib/crawl";
import { download } from "../../components/Comparison";
import s from "../../components/Analysis.module.css";
type Row = {
  url: string;
  checked: string;
  hits: (BacklinkEvidence & { host: string })[];
  error?: string;
};
const split = (v: string) => v.split(/[\s,]+/).filter(Boolean);
async function post(path: string, body: unknown, signal: AbortSignal) {
  const r = await fetch("/api/" + path, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    signal,
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.error || "Page unavailable");
  return data;
}
export default function Referrals() {
  const [store, setStore] = useState(""),
    [others, edit] = useState(""),
    [sources, change] = useState(""),
    [follow, enable] = useState(false),
    [message, say] = useState(""),
    [busy, wait] = useState(false),
    [rows, set] = useState<Row[]>([]),
    [filter, show] = useState("All"),
    [hosts, target] = useState<string[]>([]);
  const task = useRef<AbortController | null>(null);
  useEffect(() => {
    if (location.hash.startsWith("#domains="))
      try {
        const [own, ...rest] = split(decodeURIComponent(location.hash.slice(9)))
          .slice(0, 5)
          .map(domain);
        setStore(own || "");
        edit(rest.join(", "));
      } catch {}
    return () => task.current?.abort();
  }, []);
  async function scan() {
    const controller = new AbortController();
    task.current = controller;
    const signal = controller.signal;
    wait(true);
    set([]);
    say("");
    show("All");
    try {
      const domains = [
        ...new Set([domain(store), ...split(others).map(domain)]),
      ];
      if (domains.length > 5) throw Error("Use up to four competitor domains.");
      target(domains);
      const queue = new Set<string>();
      for (const raw of sources.trim().split(/\s+/)) {
        const url = raw.includes("://") ? raw : "https://" + raw;
        const input = internal(url, url);
        if (!input || domains.includes(domain(input)))
          throw Error(
            "Enter third-party public URLs without query parameters.",
          );
        queue.add(input);
      }
      if (queue.size > 25) throw Error("Use up to 25 source URLs.");
      const policies = new Map<string, string[] | null>(),
        results: Row[] = [];
      for (const source of queue) {
        if (signal.aborted) break;
        const origin = new URL(source).origin;
        say(
          "Checking " +
            (results.length + 1) +
            " of " +
            queue.size +
            " · " +
            source,
        );
        try {
          if (!policies.has(origin)) {
            policies.set(origin, null);
            const p = await post(
              "audit",
              { url: source, mode: "robots" },
              signal,
            );
            policies.set(origin, p.deny);
          }
          const rules = policies.get(origin);
          if (!rules || !permitted(source, rules))
            throw Error(
              rules ? "Excluded by robots.txt" : "Could not read robots.txt",
            );
          const { links, ...row } = await post(
            "backlink-maker/discover",
            { source, domains },
            signal,
          );
          results.push(row);
          if (follow)
            for (const href of links) {
              if (queue.size >= 25) break;
              const url = internal(href, source);
              if (url && permitted(url, rules)) queue.add(url);
            }
        } catch (e) {
          if (signal.aborted) break;
          const error = e instanceof Error ? e.message : "Unavailable";
          results.push({
            url: source,
            checked: new Date().toISOString(),
            hits: [],
            error,
          });
          if (error.includes("429")) policies.set(origin, null);
          if (error.includes("Sign in")) {
            set([...results]);
            throw e;
          }
        }
        set([...results]);
        if (results.length < queue.size)
          await new Promise((r) => setTimeout(r, 550));
      }
      say(
        (signal.aborted ? "Stopped" : "Finished") +
          " · " +
          results.length +
          " of " +
          queue.size +
          " pages",
      );
    } catch (e) {
      say(e instanceof Error ? e.message : "Check your URLs.");
    } finally {
      wait(false);
    }
  }
  const status = (r: Row) =>
    r.error
      ? "Unavailable"
      : r.hits.some((x) => x.host === hosts[0])
        ? "Linked"
        : r.hits.length
          ? "Competitors only"
          : "No match";
  const gapSources=new Map<string,Set<string>>()
  for(const row of rows)if(status(row)==="Competitors only"){
    const source=domain(row.url)
    const set=gapSources.get(source)||new Set<string>()
    for(const hit of row.hits)set.add(hit.host)
    gapSources.set(source,set)
  }
  const subset = rows.filter((r) => filter === "All" || status(r) === filter);
  const options = [
    "All",
    "Linked",
    "Competitors only",
    "No match",
    "Unavailable",
  ];
  function exportRows() {
    download("referrals", [
      [
        "Source",
        "Status",
        "Domain",
        "Destination",
        "Anchor",
        "Rel",
        "Checked",
        "Error",
      ],
      ...subset.flatMap((r) =>
        (r.hits.length ? r.hits : [null]).map((x) => [
          r.url,
          status(r),
          x?.host || "",
          x?.resolvedUrl || "",
          x?.anchorText || "",
          x?.rel.join(" ") || "",
          r.checked,
          r.error || "",
        ]),
      ),
    ]);
  }
  return (
    <section id="referrals" className={s.box}>
      <h2>Referring pages & competitor gaps</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) void scan();
        }}
      >
        <div className={s.grid}>
          <label>
            Your store domain
            <input
              required
              disabled={busy}
              value={store}
              onChange={(e) => setStore(e.target.value)}
              placeholder="store.com"
            />
          </label>
          <label>
            Competitor domains · optional
            <input
              disabled={busy}
              value={others}
              onChange={(e) => edit(e.target.value)}
              placeholder="rival.com, another.com"
            />
          </label>
        </div>
        <label>
          Referring pages
          <textarea
            required
            value={sources}
            disabled={busy}
            rows={3}
            onChange={(e) => change(e.target.value)}
            placeholder="Paste up to 25 public pages to inspect, one URL per line"
          />
        </label>
        <div className={s.bar}>
          <button type="submit" disabled={busy}>
            Check links
          </button>
          {busy && (
            <button type="button" onClick={() => task.current?.abort()}>
              Stop
            </button>
          )}
          <label>
            <input
              type="checkbox"
              disabled={busy}
              checked={follow}
              onChange={(e) => enable(e.target.checked)}
            />{" "}
            Follow internal links · 25 pages total
          </label>
        </div>
      </form>
      <p role="status">{message}</p>
      {!!rows.length && (
        <>
          <div className={s.stats}>
            {options.slice(1).map((o) => (
              <span key={o}>
                <strong>{rows.filter((r) => status(r) === o).length}</strong>
                {o}
              </span>
            ))}
          </div>
          <div className={s.bar}>
            <b>{hosts[0]}</b>
            <a href="/dashboard#monitors">Monitor a referring page →</a>
            <select
              aria-label="Result filter"
              value={filter}
              onChange={(e) => show(e.target.value)}
            >
              {options.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
            <button disabled={!subset.length} onClick={exportRows}>
              Export CSV
            </button>
          </div>
          {hosts.length>1&&<details><summary>Link gap · {gapSources.size} referring hosts with competitor-only pages</summary><p>Only successfully checked pages are compared. A host may link to your site on another page.</p>
            {!!gapSources.size&&<DataTable name="link-gap" columns={["Source host","Competitors linked","Domains","Example page"]} rows={[...gapSources].map(([host,set])=>[host,set.size,[...set].join(", "),rows.find(r=>status(r)==="Competitors only"&&domain(r.url)===host)?.url||""])}/>}</details>}
          {!busy&&rows.some(r=>!r.error)&&<SaveObservation kind="links" host={hosts[0]} data={{pages:rows.filter(r=>!r.error).map(r=>{const x=r.hits.find(v=>v.host===hosts[0]);return {source:r.url,url:x?.resolvedUrl||"",anchor:x?.anchorText||"",rel:x?.rel.join(" ")||""}})}}/>}
          <DataTable columns={["Source","Result","Destination","Anchor","Rel","Checked"]} rows={subset.flatMap(r=>(r.hits.length?r.hits:[null]).map(x=>[r.url,r.error||status(r),x?.resolvedUrl||"—",x?.anchorText||"—",x?.rel.join(", ")||"—",r.checked]))}/>
        </>
      )}
      <p>
        First matching link per domain in each page’s HTML. Matches include www,
        exclude other subdomains and cover only the pages checked.
      </p>
    </section>
  );
}
