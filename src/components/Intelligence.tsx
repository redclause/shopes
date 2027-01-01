"use client";
import { useMemo, useState } from "react";
import { brandReport, type SearchRow } from "../lib/search-opportunities";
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
        <small>Only pasted samples are counted. No external monitoring.</small>
      </details>
      {!loaded && (
        <p>
          Load a Search Console property to see search metrics. You can analyze
          pasted answers independently.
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
              <DataTable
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
type Generate = (
  messages: { role: string; content: string }[],
  options: Record<string, unknown>,
) => Promise<
  { generated_text: string | { role: string; content: string }[] }[]
>;
let model: Promise<Generate> | undefined;
async function loadModel() {
  const lib = await import("@huggingface/transformers");
  lib.env.allowLocalModels = false;
  lib.env.useBrowserCache = true;
  const create = lib.pipeline as unknown as (
    task: string,
    model: string,
    options: object,
  ) => Promise<Generate>;
  return create("text-generation", "HuggingFaceTB/SmolLM2-360M-Instruct", {
    device: "wasm",
    dtype: "q8",
  });
}
const formats = [
  "SEO titles",
  "Meta description",
  "Product description",
  "FAQ outline",
  "Content brief",
];
export function Writer({ rows }: { rows: SearchRow[] }) {
  const [topic, type] = useState(""),
    [facts, edit] = useState(""),
    [format, choose] = useState(formats[0]),
    [output, show] = useState(""),
    [busy, wait] = useState(false),
    [note, say] = useState("");
  const prompt =
    "Write " +
    format +
    " about " +
    topic.trim() +
    ". Use only the following verified details: " +
    facts.trim() +
    ". Avoid unsupported claims, numbers or prices.";
  async function generate() {
    wait(true);
    show("");
    say(model ? "Generating…" : "Loading local model…");
    try {
      const run = await (model ??= loadModel().catch((e) => {
        model = undefined;
        throw e;
      }));
      say("Generating…");
      const result = await run(
        [
          {
            role: "system",
            content:
              "You are an ecommerce editor. Write clear, concise copy in the language of the topic. Return only the draft.",
          },
          { role: "user", content: prompt },
        ],
        { max_new_tokens: 200, do_sample: false, repetition_penalty: 1.15 },
      );
      const raw = result[0]?.generated_text;
      const text =
        typeof raw === "string"
          ? raw
          : raw?.find((r) => r.role === "assistant")?.content;
      if (!text?.trim()) throw Error();
      show(text.trim());
      say("Review all facts before publishing.");
    } catch {
      say(
        "Local generation unavailable. Check device memory and network access, or copy the prompt.",
      );
    } finally {
      wait(false);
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
      <h2>Generative AI</h2>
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
          maxLength={1200}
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
        Runs on your device. First use downloads a model of several hundred MB.
        Drafts are not published automatically.
      </small>
      <div className="line">
        <button
          className="intelRun"
          disabled={busy || !topic.trim()}
          onClick={generate}
        >
          Generate draft
        </button>
        <button disabled={!topic.trim()} onClick={() => copy(prompt)}>
          Copy prompt
        </button>
      </div>
      <span role="status">{note}</span>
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
          <button onClick={() => copy(output)}>Copy draft</button>
        </>
      )}
    </section>
  );
}
