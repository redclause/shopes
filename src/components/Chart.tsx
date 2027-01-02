"use client";
import { useRef, useState } from "react";
import { combine, organic, type Metric, type Point } from "../lib/trends";
import { exportCSV } from "./DataTable";
import { Expand,saveChart } from "./ReportControls";
import { Download, Undo2 } from "lucide-react";
export function fmt(n: unknown, unit = "") {
  return typeof n === "number" && Number.isFinite(n)
    ? n.toLocaleString("en-US", { maximumFractionDigits: 2 }) + unit
    : "N/A";
}
const x = (i: number, n: number) => (n <= 1 ? 500 : (1000 * i) / (n - 1));
function marks(points: Point[], m: Metric, max: number, dash = false) {
  const commands: string[] = [];
  let pen = false;
  const coords = points.map((p, i) => {
    const n = p[m.key];
    if (typeof n !== "number") {
      pen = false;
      return null;
    }
    const y =
      m.key === "position" ? 8 + (184 * n) / max : 192 - (184 * n) / max;
    commands.push((pen ? "L" : "M") + x(i, points.length) + " " + y);
    pen = true;
    return { x: x(i, points.length), y };
  });
  return (
    <g key={m.key} opacity={dash ? 0.55 : 1}>
      <path
        d={commands.join(" ")}
        stroke={m.color}
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
        fill="none"
        strokeDasharray={dash ? "5 5" : undefined}
      />
      {coords.map((p, i) =>
        p && (coords.length <= 15 || (!coords[i - 1] && !coords[i + 1])) ? (
          <circle key={i} cx={p.x} cy={p.y} r={3.3} fill={m.color} />
        ) : null,
      )}
    </g>
  );
}
export function Tile({
  metric: m,
  points,
  value,
  previous,
  href,
}: {
  metric: Metric;
  points: Point[];
  value: unknown;
  previous?: unknown;
  href?: string;
}) {
  const vs = points.filter((p) => typeof p[m.key] === "number");
  const d =
    typeof value === "number" && typeof previous === "number"
      ? value - previous
      : null;
  return (
    <a
      className="tile"
      href={href}
      onClick={
        href === "#data"
          ? (e) => {
              e.preventDefault();
              document.getElementById("data")?.scrollIntoView();
            }
          : undefined
      }
      title={m.label + " · Previous " + fmt(previous, m.unit)}
    >
      <span>{m.label}</span>
      <strong>{fmt(value, m.unit)}</strong>
      <small
        className={
          d === null || d === 0
            ? ""
            : (m.key === "position" ? d < 0 : d > 0)
              ? "gain"
              : "loss"
        }
      >
        {d === null
          ? "—"
          : (d > 0 ? "+" : "") +
            fmt(d) +
            (typeof previous === "number" && previous
              ? " (" + fmt((100 * d) / previous, "%") + ")"
              : "")}
      </small>
      {vs.length > 1 && (
        <svg
          viewBox="0 0 1000 200"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {marks(vs, m, Math.max(1, ...vs.map((p) => Number(p[m.key]))))}
        </svg>
      )}
    </a>
  );
}
export default function Chart({
  points,
  previous = [],
  metrics = organic,
  title = "Search performance",
}: {
  points: Point[];
  previous?: Point[];
  metrics?: Metric[];
  title?: string;
}) {
  const [caption,annotate]=useState(""),[adding,ask]=useState(false);
  const [keys, select] = useState(metrics.slice(0, 2).map((m) => m.key)),
    [unit, group] = useState("Daily"),
    [compare, set] = useState(false),
    [hover, focus] = useState(-1),
    [zoom, crop] = useState<number[]>([]),
    [drag, begin] = useState(-1);
  const ref = useRef<HTMLDivElement>(null);
  const full = combine(points, unit),
    prev = combine(previous, unit);
  const cut = (p: Point[]) => (zoom.length ? p.slice(zoom[0], zoom[1] + 1) : p);
  const rows = cut(full),
    old = compare ? cut(prev) : [],
    active = metrics.filter((m) => keys.includes(m.key));
  const maximum = (m: Metric) =>
    Math.max(1, ...[...rows, ...old].map((p) => Number(p[m.key] || 0)));
  function locate(clientX: number) {
    const b = ref.current!.getBoundingClientRect();
    return Math.min(
      rows.length - 1,
      Math.max(
        0,
        Math.round(((clientX - b.left) * (rows.length - 1)) / b.width),
      ),
    );
  }
  const pct = (i: number) => x(i, rows.length) / 10;
  function reset() {
    crop([]);
    focus(-1);
    begin(-1);
  }
  return (
    <section className="chart">
      <div className="line">
        <h2>{title}</h2>
        <span className="push" />
        {previous.length > 0 && (
          <label>
            <input
              type="checkbox"
              checked={compare}
              onChange={(e) => set(e.target.checked)}
            />{" "}
            Previous period
          </label>
        )}
        <select
          aria-label="Chart interval"
          value={unit}
          onChange={(e) => {
            group(e.target.value);
            reset();
          }}
        >
          {["Daily", "Weekly", "Monthly"].map((u) => (
            <option key={u}>{u}</option>
          ))}
        </select>
        <Expand type="chart"/>
        <button type="button" aria-pressed={adding} disabled={!rows.length} onClick={()=>ask(!adding)}>{adding?"Done":"Annotate"}</button>
        <button type="button" disabled={!rows.length} onClick={()=>saveChart(title,rows,old,active,caption)}>PNG</button>
        {!!zoom.length && (
          <button onClick={reset}>
            <Undo2 size={13} /> Reset
          </button>
        )}
        <button
          disabled={!rows.length}
          onClick={() =>
            exportCSV("performance", [
              ["Period", "Date", ...active.map((m) => m.label)],
              ...[rows, old].flatMap((list, i) =>
                list.map((p) => [
                  i ? "Previous" : "Current",
                  p.date,
                  ...active.map((m) => p[m.key] ?? "N/A"),
                ]),
              ),
            ])
          }
        >
          <Download size={13} /> CSV
        </button>
      </div>
      {adding?<input aria-label="Chart annotation" value={caption} maxLength={160} onChange={e=>annotate(e.target.value)} placeholder="Add a note for this chart and PNG export"/>:caption&&<p className="annotation">{caption}</p>}
      <div className="line legend">
        {metrics.map((m) => (
          <button
            key={m.key}
            aria-pressed={keys.includes(m.key)}
            onClick={() =>
              select(
                keys.includes(m.key)
                  ? keys.length > 1
                    ? keys.filter((k) => k !== m.key)
                    : keys
                  : [...keys, m.key],
              )
            }
          >
            <i style={{ background: m.color }} />
            {m.label}
          </button>
        ))}
      </div>
      {!rows.length ? (
        <p className="emptyNote">No measurements in this period.</p>
      ) : (
        <>
          <div
            className="plot"
            ref={ref}
            tabIndex={0}
            role="group"
            aria-label={title + ". Drag to zoom or use arrow keys to inspect."}
            onKeyDown={(e) => {
              if (["ArrowRight", "ArrowLeft"].includes(e.key)) {
                e.preventDefault();
                focus(
                  Math.max(
                    0,
                    Math.min(
                      rows.length - 1,
                      hover + (e.key === "ArrowLeft" ? -1 : 1),
                    ),
                  ),
                );
              }
              if (e.key === "Escape") reset();
            }}
            onPointerMove={(e) => focus(locate(e.clientX))}
            onPointerLeave={() => {
              if (drag < 0) focus(-1);
            }}
            onPointerCancel={() => begin(-1)}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              begin(locate(e.clientX));
              focus(locate(e.clientX));
            }}
            onPointerUp={(e) => {
              const end = locate(e.clientX);
              if (drag >= 0 && Math.abs(end - drag) > 1) {
                const offset = zoom[0] || 0;
                crop([
                  offset + Math.min(drag, end),
                  offset + Math.max(drag, end),
                ]);
                focus(-1);
              }
              begin(-1);
            }}
          >
            <svg viewBox="0 0 1000 200" preserveAspectRatio="none">
              {[8, 54, 100, 146, 192].map((i) => (
                <path
                  key={i}
                  d={"M0 " + i + "H1000"}
                  stroke="#dee6ef"
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {active.map((m) => marks(rows, m, maximum(m)))}
              {old.length > 0 &&
                active.map((m) => marks(old, m, maximum(m), true))}
            </svg>
            {drag >= 0 && (
              <div
                className="brush"
                style={{
                  left: Math.min(pct(hover), pct(drag)) + "%",
                  width: Math.abs(pct(hover) - pct(drag)) + "%",
                }}
              />
            )}
            {rows[hover] && (
              <>
                <div className="cross" style={{ left: pct(hover) + "%" }} />
                <div
                  role="status"
                  className="tip"
                  style={
                    pct(hover) > 50
                      ? { right: 100 - pct(hover) + "%" }
                      : { left: pct(hover) + "%" }
                  }
                >
                  <b>{rows[hover].date}</b>
                  {old[hover] && " / " + old[hover].date}
                  {active.map((m) => (
                    <div key={m.key}>
                      {m.label} <b>{fmt(rows[hover][m.key], m.unit)}</b>
                      {compare && " / " + fmt(old[hover]?.[m.key], m.unit)}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
          <div className="axis">
            {rows
              .filter(
                (_, i) =>
                  i === 0 ||
                  i === rows.length - 1 ||
                  (rows.length > 3 && i === Math.floor(rows.length / 2)),
              )
              .map((r, i) => (
                <span key={i}>{r.date}</span>
              ))}
          </div>
          <small>
            Independent scales ·{" "}
            {active
              .map((m) => m.label + " 0–" + fmt(maximum(m), m.unit))
              .join(" · ")}
            {compare ? " · Dashed lines show previous observations" : ""} · Drag
            to zoom
          </small>
        </>
      )}
    </section>
  );
}
