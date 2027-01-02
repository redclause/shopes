"use client";
import { useState, useEffect, useRef } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import type { Point, Metric } from "../lib/trends";
export function Expand({ type }: { type: "chart" | "matrix" }) {
  const [active, set] = useState(false),
    button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!active) return;
    const el = button.current?.closest("." + type);
    if (!el) return;
    el.classList.add("enlarged");
    const leave = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        set(false);
        button.current?.focus();
      }
    };
    window.addEventListener("keydown", leave);
    return () => {
      el.classList.remove("enlarged");
      window.removeEventListener("keydown", leave);
    };
  }, [active, type]);
  return (
    <button
      ref={button}
      type="button"
      aria-label={(active ? "Exit fullscreen " : "Fullscreen ") + type}
      aria-pressed={active}
      title={active ? "Exit fullscreen" : "Fullscreen"}
      onClick={() => set(!active)}
    >
      {active ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
    </button>
  );
}
export function saveChart(
  title: string,
  rows: Point[],
  previous: Point[],
  metrics: Metric[],
  caption: string,
) {
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = 780;
  const c = canvas.getContext("2d");
  if (!c) return;
  c.fillStyle = "white";
  c.fillRect(0, 0, 1600, 780);
  c.fillStyle = "#122c48";
  c.font = "bold 34px sans-serif";
  c.fillText("shopes.    " + title, 64, 70, 1460);
  c.font = "23px sans-serif";
  c.fillText(
    rows[0].date +
      "  –  " +
      rows[rows.length - 1].date +
      (previous.length ? "   ·   Dashed lines: previous period" : ""),
    64,
    112,
  );
  c.strokeStyle = "#dae4ef";
  for (let j = 0; j <= 4; j++) {
    c.beginPath();
    c.moveTo(64, 224 + j * 108);
    c.lineTo(1536, 224 + j * 108);
    c.stroke();
  }
  metrics.forEach((m, i) => {
    const max = Math.max(
      1,
      ...rows.concat(previous).map((p) => Number(p[m.key] || 0)),
    );
    c.fillStyle = c.strokeStyle = m.color.startsWith("var")
      ? "#1066bc"
      : m.color;
    c.font = "bold 19px sans-serif";
    c.fillText(
      m.label + " · 0–" + max.toLocaleString() + (m.unit || ""),
      64 + (i * 1472) / metrics.length,
      174,
      1440 / metrics.length,
    );
    for (const [index, values] of [rows, previous].entries()) {
      c.beginPath();
      c.setLineDash(index ? [9, 7] : []);
      c.lineWidth = 3;
      let start = true;
      values.forEach((v, j) => {
        const n = v[m.key];
        if (typeof n !== "number") {
          start = true;
          return;
        }
        const x =
            values.length === 1 ? 800 : 64 + (j * 1472) / (values.length - 1),
          y =
            m.key === "position"
              ? 224 + (432 * n) / max
              : 656 - (432 * n) / max;
        if (start) c.moveTo(x, y);
        else c.lineTo(x, y);
        c.fillRect(x - 2, y - 2, 4, 4);
        start = false;
      });
      c.stroke();
    }
  });
  c.fillStyle = "#39536e";
  c.font = "22px sans-serif";
  c.fillText(caption, 64, 738, 1472);
  const a = document.createElement("a");
  a.download = "shopes-performance.png";
  a.href = canvas.toDataURL();
  a.click();
}
