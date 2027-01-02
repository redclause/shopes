"use client";
import { useMemo, useState, useEffect, useRef } from "react";
import { brandReport, type SearchRow } from "../lib/search-opportunities";
import { requestDraft } from "../lib/request-draft";
import { draftTitle } from "../lib/draft-title";
import {answerGaps} from "../lib/research-insights";
import {citations} from "../lib/actions";
import KeywordTable from "./KeywordTable";
import DataTable from "./DataTable";
import InfoTip from "./InfoTip";

export function BrandRadar({
  rows,
  project,
  loaded,
}: {
  rows: SearchRow[];
  project: string;
  loaded: boolean;
}) {
  const [brands, edit] = useState(project),
    [input, paste] = useState(""),
    [active, select] = useState("");
  const report = useMemo(
    () => brandReport(rows, brands, input.split(/^---\s*$/m)),
    [rows, brands, input],
  );
  const current = report.find((x) => x.brand === active) || report[0];
  const gaps=useMemo(()=>answerGaps(brands,input),[brands,input])
  const [previous,compare]=useState("")
  const previousReport=useMemo(()=>brandReport([],brands,previous.split(/^---\s*$/m)),[brands,previous])
  const hosts=useMemo(()=>citations(input),[input]);
  const total = rows.reduce((n, r) => n + r.impressions, 0);
  return (
    <section className="paper intel">
      <h2>
        Brand Radar{" "}
        <InfoTip title="Coverage">
          Counts exact phrases in your site's reported queries and answers you
          provide. Each answer counts once per brand. Brands may overlap. This
          is not a web-wide share of voice.
        </InfoTip>
      </h2>
      <label>
        Brands to compare · up to 8
        <input
          value={brands}
          maxLength={240}
          placeholder="Your brand, competitor, alternative spelling"
          onChange={(e) => edit(e.target.value)}
        />
      </label>
      <details>
        <summary>Analyze AI answers</summary>
        <label>
          Paste answers, separated by a line containing ---
          <textarea
            rows={5}
            maxLength={50000}
            value={input}
            onChange={(e) => paste(e.target.value)}
          />
        </label>
        <label>Previous answers (optional)<textarea rows={3} maxLength={50000} value={previous} onChange={e=>compare(e.target.value)}/></label>
        <small>Compare equivalent prompts from the same service. Only pasted samples are counted. No external monitoring.</small>
      </details>
      {!!report[0]?.samples&&!!previousReport[0]?.samples&&<DataTable name="visibility-change" columns={["Brand","Previous mention rate","Current mention rate","Change (pp)"]} rows={report.map((r,i)=>{
        const before=100*previousReport[i].mentioned/previousReport[i].samples,after=100*r.mentioned/r.samples
        return [r.brand,before.toFixed(1)+"%",after.toFixed(1)+"%",Number((after-before).toFixed(1))]
      })}/>}
      {report.length>1&&input.trim()&&<details open><summary>Competitor mentions without {report[0].brand} · {gaps.length}</summary>
        <small>First brand compared with the other brands across the first 100 supplied answers.</small>
        {gaps.length>0&&<DataTable name="answer-gaps" columns={["Answer","Competitors mentioned","Excerpt"]} rows={gaps.map(g=>[g.number,g.others.join(", "),g.answer.slice(0,200)])}/>}
      </details>}
      {hosts.length>0&&<details><summary>Cited domains · {hosts.length}</summary><DataTable name="citations" columns={["Domain","Supplied answers containing URL"]} rows={hosts}/></details>}
      {current&&loaded&&<div className="splitStats"><span>Branded queries <b>{current.matching.length}</b></span><span>Other queries <b>{rows.length-current.matching.length}</b></span><span>Branded clicks <b>{current.clicks}</b></span>{!!current.samples&&<span>Provided answers with brand <b>{current.mentioned} / {current.samples}</b></span>}</div>}
      {!loaded && (
        <p>
          Choose a verified site to see search metrics. You can analyze pasted
          answers independently.
        </p>
      )}
      {current && (
        <>
          <DataTable
            name="brand-radar"
            columns={[
              "Brand",
              "Queries",
              "Clicks",
              "Impressions",
              "Impression share",
              "AI answers mentioning brand",
            ]}
            rows={report.map((r) => [
              <button
                className="textBtn"
                key={r.brand}
                onClick={() => select(r.brand)}
              >
                {r.brand}
              </button>,
              loaded ? r.matching.length : "N/A",
              loaded ? r.clicks : "N/A",
              loaded ? r.impressions : "N/A",
              total ? ((100 * r.impressions) / total).toFixed(2) + "%" : "N/A",
              r.samples ? r.mentioned + " / " + r.samples : "N/A",
            ])}
          />
          {loaded && (
            <>
              <h3>Matching searches · {current.brand}</h3>
              <KeywordTable
                key={current.brand}
                name="brand-searches"
                columns={["Query", "Clicks", "Impressions", "CTR", "Position"]}
                rows={current.matching.map((r) => [
                  r.query,
                  r.clicks,
                  r.impressions,
                  r.ctr === null ? "N/A" : (100 * r.ctr).toFixed(2) + "%",
                  r.position ?? "N/A",
                ])}
              />
            </>
          )}
        </>
      )}
    </section>
  );
}
const formats = [
  "SEO titles",
  "Meta description",
  "Product description",
  "FAQ outline",
  "Content brief","Article draft","Category description","Content optimization",
];
export function Writer({
  rows,
  seed,
}: {
  rows: SearchRow[];
  seed?: { keyword: string; notes?:string };
}) {
  const [tone,voice]=useState("Clear"),[language,lang]=useState("Match topic"),[length,size]=useState("Concise")
  const options="Tone: "+tone+". Language: "+language+". Length: "+length+". "
  const [topic, type] = useState(""),
    [facts, edit] = useState(""),
    [format, choose] = useState(formats[0]),
    [output, show] = useState(""),
    [busy, wait] = useState(false),
    [note, say] = useState("");
  useEffect(() => {
    if (seed) {
      wait(false);
      type(seed.keyword);
      edit(seed.notes||"");if(seed.notes)choose("Content brief");
      show("");
      say("");
    }
  }, [seed]);
  const prompt =
    (format === "SEO titles"
      ? "Write three short SEO titles, one per line. Only use words present in the topic and facts. No introduction. Topic"
      : "Write " + format) +
    " about " +
    topic.trim() +
    ". Use only the following verified details: " +
    facts.trim() +
    ". Avoid unsupported claims, numbers or prices.";
  const active = useRef<AbortController | null>(null);
  function stop(reason: string) {
    active.current?.abort();
    active.current = null;
    wait(false);
    say(reason);
  }
  useEffect(
    () => () => {
      active.current?.abort();
      active.current = null;
    },
    [seed],
  );
  async function generate() {
    if (active.current) return;
    const task = new AbortController();
    active.current = task;
    wait(true);
    show("");
    say("Generating…");
    const timeout = setTimeout(() => {
      if (active.current === task) stop("Generation timed out.");
    }, 45000);
    try {
      const text = await requestDraft(format, topic, format==="SEO titles"?facts:options+facts, task.signal);
      if (active.current !== task) return;
      const result =
        format === "SEO titles"
          ? draftTitle(text, topic, facts)
          : { text, fallback: false };
      if (result.fallback)
        throw Error(
          "No title matched the supplied facts. Add details and try again.",
        );
      show(result.text);
      say("Review all facts before publishing.");
    } catch (e) {
      if (active.current === task)
        say(e instanceof Error ? e.message : "Generation failed.");
    } finally {
      clearTimeout(timeout);
      if (active.current === task) {
        active.current = null;
        wait(false);
      }
    }
  }
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      say("Copied.");
    } catch {
      window.prompt("Copy text", text);
    }
  }
  return (
    <section className="paper intel">
      <h2>Content editor</h2>
      <div className="line">
        <label>
          Format
          <select
            disabled={busy}
            value={format}
            onChange={(e) => {
              choose(e.target.value);
              show("");
              say("");
            }}
          >
            {formats.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
        <label>
          Topic or keyword
          <input
            disabled={busy}
            maxLength={180}
            placeholder="Product or search query"
            value={topic}
            onChange={(e) => {
              type(e.target.value);
              show("");
              say("");
            }}
          />
        </label>
      </div>
      {format!=="SEO titles"&&<div className="line">
      <label>Tone<select disabled={busy} value={tone} onChange={e=>voice(e.target.value)}>{["Clear","Friendly","Technical","Editorial","Persuasive"].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Language<select disabled={busy} value={language} onChange={e=>lang(e.target.value)}>{["Match topic","English","Georgian","French","German","Spanish","Italian","Portuguese","Japanese","Polish","Turkish"].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Length<select disabled={busy} value={length} onChange={e=>size(e.target.value)}>{["Concise","Standard","Detailed"].map(x=><option key={x}>{x}</option>)}</select></label>
      </div>}
      {!!rows.length && (
        <div className="line">
          From this report{" "}
          {rows.slice(0, 4).map((r) => (
            <button
              key={r.query}
              disabled={busy}
              onClick={() => {
                type(r.query.slice(0, 180));
                show("");
                say("");
              }}
            >
              {r.query}
            </button>
          ))}
        </div>
      )}
      <label>
        Product facts or source notes
        <textarea
          disabled={busy}
          maxLength={1100}
          rows={4}
          value={facts}
          onChange={(e) => {
            edit(e.target.value);
            show("");
            say("");
          }}
        />
      </label>
      <small>
        Use public information only. Generating sends the topic and notes for
        server AI processing. Drafts are not published automatically.
      </small>
      <div className="line">
        <button
          className="intelRun"
          disabled={busy || !topic.trim()}
          onClick={generate}
        >
          Generate draft
        </button>
        {busy && (
          <button type="button" onClick={() => stop("Stopped.")}>
            Stop
          </button>
        )}
        <button disabled={!topic.trim()} onClick={() => copy((format==="SEO titles"?"":options)+prompt)}>
          Copy prompt
        </button>
      </div>
      <span role="status">{note}</span>
      {!output&&!busy&&<button type="button" disabled={!topic.trim()} onClick={()=>{show("# "+topic.trim()+"\n\n"+facts);say("Manual draft. No AI request was made.")}}>Start manual draft</button>}
      {!!output && (
        <>
          <label>
            Draft
            <textarea
              rows={8}
              value={output}
              onChange={(e) => show(e.target.value)}
            />
          </label>
          <div className="line"><button onClick={() => copy(output)}>Copy draft</button>
          <button onClick={()=>{const a=document.createElement("a");a.download=(topic.trim().replace(/[^\p{L}\p{N}]+/gu,"-").slice(0,80)||"draft")+".md";a.href=URL.createObjectURL(new Blob([output],{type:"text/markdown;charset=utf-8"}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)}}>Save Markdown</button>
          {format==="Content brief"&&<button disabled={output.length>1100} onClick={()=>{edit(output);choose("Article draft");show("");say("Review the brief before generating the article.")}}>Use brief for article</button>}
          <small>{output.trim().split(/\s+/).length} words</small></div>
        </>
      )}
    </section>
  );
}
