"use client";
import { useState } from "react";
import { discover, defaults } from "../lib/keyword-discovery";
import type { Plan } from "../lib/ads-planner";
import { Selection } from "./KeywordLibrary";
import { useScope } from "./Scope";
import {Clusters} from "./ResearchTools";
import KeywordTable from "./KeywordTable";
import { Drawer } from "./DataTable";
const display = (value: number | null) =>
  value === null
    ? "N/A"
    : value.toLocaleString("en-US", { maximumFractionDigits: 6 });
export default function DiscoverResults({
  plan,
  seed,
  reuse,
}: {
  plan: Plan;
  seed: string;
  reuse: (keys: string[]) => void;
}) {
  const {
    state: { project },
  } = useScope();
  const [keys, pick] = useState<string[]>([]),
    [f, set] = useState(defaults);
  const { matched, groups } = discover(plan.rows, seed, f);
  const update = (key: keyof typeof f, value: string) =>
    set({ ...f, group: "", [key]: value });
  const [detail, open] = useState<Plan["rows"][number]>();
  const volumes = matched.flatMap((r) => (r.volume === null ? [] : [r.volume]));

  return (
    <>
      <div className="line tabs">
        {[
          "All ideas",
          ...(seed.trim() ? ["Matching terms", "Phrase match"] : []),
          "Questions",
        ].map((m) => (
          <button
            key={m}
            aria-pressed={f.mode === m}
            onClick={() => update("mode", m)}
          >
            {m}
          </button>
        ))}
      </div>
      <div className="line kwFilters">
        {(
          [
            "include",
            "exclude",
            "minimum",
            "maximum",
            "price",
            "words",
          ] as const
        ).map((k, i) => (
          <label key={k}>
            {
              [
                "Include",
                "Exclude",
                "Min volume",
                "Max volume",
                "Max CPC · " + plan.currency,
                "Min words",
              ][i]
            }
            <input
              type={i < 2 ? "search" : "number"}
              min={i < 2 ? undefined : 0}
              step={i === 4 ? "any" : undefined}
              placeholder={i < 2 ? "term, term" : "Any"}
              value={f[k]}
              onChange={(e) => update(k, e.target.value)}
            />
          </label>
        ))}
        <label>
          Paid competition
          <select
            value={f.competition}
            onChange={(e) => update("competition", e.target.value)}
          >
            <option value="">All</option>
            {["LOW", "MEDIUM", "HIGH"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <button onClick={() => set(defaults)}>Reset filters</button>
      </div>
      {!!groups.length && (
        <div className="line">
          <strong>Common terms</strong>
          {groups.map(([term, n]) => (
            <button
              key={term}
              aria-pressed={f.group === term}
              onClick={() => update("group", term === f.group ? "" : term)}
            >
              {term} · {n}
            </button>
          ))}
        </div>
      )}
      <div className="line">
        <strong>
          {matched.length} of {plan.rows.length} ideas
        </strong>
        <span title="Sum of available monthly estimates. Similar phrases may overlap.">
          Monthly volume ·{" "}
          {volumes.length ? display(volumes.reduce((a, b) => a + b, 0)) : "N/A"}
        </span>
        <span className="push" />
        <small>
          Paid search estimates ·{" "}
          {new Date(plan.checkedAt).toLocaleDateString()}
        </small>
      </div>
      <Clusters ideas={matched} seed={seed} select={pick}/>
      <KeywordTable plan={plan}
        name="shopes-discover"
        selectionState={{ keys, set: pick }}
        columns={[
          "Keyword",
          "Paid competition",
          "Low bid",
          "High bid",
          "Trend",
        ]}
        rows={matched.map((r) => {
          const max = Math.max(1, ...r.history.map((h) => h.searches || 0));
          return [
            <button
              key="phrase"
              className="kwPhrase"
              onClick={() => {
                open(r);
              }}
            >
              {r.keyword}
            </button>,
            r.competition ?? "N/A",
            display(r.low),
            display(r.high),
            r.history.some((h) => h.searches !== null) ? (
              <span key="trend" className="kwBars">
                {r.history.map((h) => (
                  <i
                    key={h.date}
                    title={h.date + " · " + display(h.searches)}
                    style={{ height: ((h.searches || 0) * 100) / max + "%" }}
                  >
                    {h.date + " " + display(h.searches) + " "}
                  </i>
                ))}
              </span>
            ) : (
              "N/A"
            ),
          ];
        })}
      />
      {!!keys.length && (
        <Selection
          key={project?.id || "none"}
          keys={keys}
          clear={() => pick([])}
          reuse={reuse}
        />
      )}
      {!matched.length && <p>No matches. Try broader filters.</p>}
      {detail && (
        <Drawer title={detail.keyword} close={() => open(undefined)}>
          <p>
            Volume · {display(detail.volume)}　CPC · {display(detail.cpc)}{" "}
            {plan.currency}
          </p>
          <button
            onClick={() => {
              open(undefined);
              reuse([detail.keyword]);
            }}
          >
            Explore this keyword
          </button>
          <h3>Monthly searches</h3>
          {detail.history.length ? (
            detail.history.map((h) => (
              <div key={h.date} className="line">
                <span>{h.date}</span>
                {h.searches !== null && (
                  <meter
                    style={{ flex: 1 }}
                    max={Math.max(
                      1,
                      ...detail.history.map((v) => v.searches || 0),
                    )}
                    value={h.searches}
                  />
                )}
                <strong>{display(h.searches)}</strong>
              </div>
            ))
          ) : (
            <p>Monthly history unavailable.</p>
          )}
        </Drawer>
      )}
    </>
  );
}
