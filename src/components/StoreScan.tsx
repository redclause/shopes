"use client";
import { useState, useMemo, useEffect, useRef } from "react";
import {
  Download,
  ScanLine,
  ArrowRight,
  RotateCw,
  CheckCircle2,
} from "lucide-react";
import {
  catalogTasks,
  scanPages,
  channelUrl,
  prioritize,
  exportTasks,
  type Report,
} from "../lib/scan-report";

import { storefront } from "../lib/storefront";
import ScanArt from "./ScanArt";
import s from "./StoreScan.module.css";

const modes = ["Website", "Facebook", "Amazon", "TikTok Shop"];
type Source = { mode: string; address: string; follow: boolean };
type Result = Report & {
  input: Source;
  platform?: string;
  previous?: number;
  checked: string[];
};
export default function StoreScan({
  metaEnabled = false,
}: {
  metaEnabled?: boolean;
}) {
  const [mode, choose] = useState(modes[0]),
    [address, edit] = useState(""),
    [follow, check] = useState(true);
  const [report, show] = useState<Result>(),
    [status, progress] = useState(""),
    [error, warn] = useState("");
  const [history, remember] = useState<{ report: Result; done: Set<string> }[]>(
    [],
  );
  const [filter, setFilter] = useState("All"),
    [search, query] = useState(""),
    [offset, page] = useState(0);
  const [done, mark] = useState(new Set<string>());
  const active = useRef<AbortController | null>(null),
    field = useRef<HTMLInputElement>(null);
  const facebook = mode === "Facebook";
  useEffect(() => {
    function select(event: Event) {
      if (active.current) return;
      const value = (event as CustomEvent).detail;
      if (typeof value !== "string") return;
      choose("Website");
      edit(value);
      warn("");
      document.getElementById("audits")?.scrollIntoView({ block: "start" });
      requestAnimationFrame(() =>
        field.current?.focus({ preventScroll: true }),
      );
    }
    window.addEventListener("shopes:scan-project", select);
    return () => {
      window.removeEventListener("shopes:scan-project", select);
      active.current?.abort();
    };
  }, []);
  function archive() {
    if (report) remember((old) => [{ report, done }, ...old].slice(0, 3));
  }
  function restore(index: number) {
    const entry = history[index];
    remember((old) => [
      ...(report ? [{ report, done }] : []),
      ...old.filter((_, i) => i !== index),
    ]);
    show(entry.report);
    mark(entry.done);
    page(0);
    query("");
    setFilter("All");
    warn("");
  }
  async function run(input: Source, repeat = false) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    progress("Preparing scan…");
    warn("");
    try {
      let source = "",
        checked: string[] = [],
        tasks: Report["tasks"] = [],
        pages = 0,
        products = 0,
        errors: string[] = [];
      const url = channelUrl(input.address, input.mode);
      const website = input.mode === "Website";
      source = url.href;
      const result = await scanPages(
        url,
        website && input.follow,
        controller.signal,
        progress,
      );
      checked = result.checked;
      tasks = result.tasks;
      pages = result.pages;
      errors = result.errors;
      const catalog = website ? result.catalog : undefined;
      if (catalog && input.follow) {
        progress("Checking " + catalog.platform + " products…");
        try {
          const rows = await storefront(
            catalog.origin,
            catalog.platform,
            controller.signal,
          );
          tasks.push(...catalogTasks(rows));
          products = rows.length;
        } catch {
          controller.signal.throwIfAborted();
          errors.push(
            catalog.platform +
              " catalog unavailable or incomplete. Only the public page results are shown.",
          );
        }
      }
      controller.signal.throwIfAborted();
      archive();
      show({
        checked,
        input,
        platform: catalog?.platform,
        source,
        time: new Date().toLocaleString(),
        tasks: prioritize(tasks),
        pages,
        products,
        errors,
        previous:
          repeat &&
          report &&
          !report.errors.length &&
          !errors.length &&
          report.platform === catalog?.platform &&
          report.pages === pages &&
          checked.every((url) => report.checked.includes(url)) &&
          report.products === products
            ? report.tasks.length
            : undefined,
      });
      mark(new Set());
      page(0);
      query("");
      setFilter("All");
    } catch (e) {
      if (!controller.signal.aborted)
        warn(
          (e instanceof TypeError
            ? "Unable to read this public page. Check the address and try again."
            : e instanceof Error
              ? e.message
              : "Scan failed.") +
            (report ? " The last successful report is still shown." : ""),
        );
    } finally {
      active.current = null;
      progress("");
    }
  }
  const visible = useMemo(
    () =>
      report?.tasks.filter(
        (t) =>
          (filter === "All" ||
            (filter === "Reviewed"
              ? done.has(t.id)
              : filter === "Open"
                ? !done.has(t.id)
                : t.priority === filter)) &&
          (t.subject + " " + t.issue + " " + t.detail + " " + t.fix)
            .toLowerCase()
            .includes(search.trim().toLowerCase()),
      ) || [],
    [report, search, filter, done],
  );
  const start = offset >= visible.length ? 0 : offset;
  function download() {
    const link = document.createElement("a");
    link.download = "shopes-fixes.csv";
    link.href = URL.createObjectURL(
      new Blob([exportTasks(visible, done)], {
        type: "text/csv;charset=utf-8",
      }),
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <section className={s.panel} id="audits" aria-labelledby="scan-heading">
      <div className={s.hero}>
        <div className={s.art}>
          <ScanArt />
        </div>
        <div className={s.eyebrow}>
          <ScanLine size={17} /> Store scanner
        </div>
        <h2 id="scan-heading">What needs fixing?</h2>
        <p>Scan your storefront or catalog for issues, ranked by priority.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!facebook) void run({ mode, address, follow });
          }}
        >
          <div role="group" className={s.modes} aria-label="Scan source">
            {modes.map((m) => (
              <button
                key={m}
                type="button"
                disabled={!!status}
                aria-pressed={mode === m}
                onClick={() => {
                  if (mode !== m) {
                    choose(m);
                    warn("");
                    edit("");
                  }
                }}
              >
                {m}
              </button>
            ))}
          </div>
          {facebook ? (
            <div className={s.social}>
              {metaEnabled ? (
                <>
                  <a href="#meta">
                    Open Meta catalog <ArrowRight size={16} />
                  </a>
                  <p>
                    Connect Facebook or choose a shared Facebook and Instagram
                    catalog.
                  </p>
                </>
              ) : (
                <p>
                  Facebook catalog connections are currently unavailable. You
                  can still scan a public store website.
                </p>
              )}
            </div>
          ) : (
            <>
              <div className={s.entry}>
                <label className={s.grow}>
                  <span>{mode} URL</span>
                  <input
                    ref={field}
                    required
                    maxLength={2048}
                    type="text"
                    inputMode="url"
                    placeholder={
                      mode === "Website"
                        ? "Enter a store or product URL"
                        : mode === "Amazon"
                          ? "Paste an Amazon product or store link"
                          : "Paste a TikTok Shop product link"
                    }
                    disabled={!!status}
                    value={address}
                    onChange={(e) => edit(e.target.value)}
                  />
                </label>
                {status ? (
                  <button
                    key="cancel"
                    type="button"
                    onClick={() => active.current?.abort()}
                  >
                    Cancel
                  </button>
                ) : (
                  <button key="run" type="submit" className={s.primary}>
                    Scan {mode === "Website" ? "store" : "page"}{" "}
                    <ArrowRight size={16} />
                  </button>
                )}
              </div>
              {mode === "Website" ? (
                <label className={s.option}>
                  <input
                    type="checkbox"
                    checked={follow}
                    disabled={!!status}
                    onChange={(e) => check(e.target.checked)}
                  />{" "}
                  Include up to 4 product pages and any detected Shopify or
                  WooCommerce catalog
                </label>
              ) : (
                <p>
                  Public page only. Seller account connection is unavailable.
                  Sign-in or verification may block this scan.
                </p>
              )}
            </>
          )}
        </form>
        {status && <p role="status">{status}</p>}
        {error && <p role="alert">{error}</p>}
      </div>
      {!!history.length && (
        <details>
          <summary>Recent reports in this tab ({history.length})</summary>
          <div className={s.line}>
            {history.map(({ report: r }, i) => (
              <button key={i} disabled={!!status} onClick={() => restore(i)}>
                {r.source} · {r.time} · {r.tasks.length} issues
              </button>
            ))}
            <button disabled={!!status} onClick={() => remember([])}>
              Clear history
            </button>
          </div>
        </details>
      )}
      {report && (
        <div className={s.report}>
          <div className={s.line}>
            <div className={s.grow}>
              <strong>
                {report.input.mode} · {report.source}
              </strong>
              <p>
                {report.time} · {report.platform ? report.platform + " · " : ""}
                {report.pages} {report.pages === 1 ? "page" : "pages"} checked
                {report.products > 0 &&
                  " · " + report.products + " catalog rows checked"}
                {report.errors.length > 0 ? " · Partial scan" : ""}
              </p>
            </div>
            {
              <button
                type="button"
                disabled={!!status}
                onClick={() => run(report.input, true)}
              >
                <RotateCw size={14} /> Recheck
              </button>
            }
          </div>
          {report.checked.length > 0 && (
            <details>
              <summary>Pages checked ({report.checked.length})</summary>
              {report.checked.map((url) => (
                <p key={url}>{url}</p>
              ))}
            </details>
          )}
          {report.errors.map((msg) => (
            <p key={msg} role="alert">
              {msg}
            </p>
          ))}
          <div className={s.metrics}>
            {["All", "High", "Medium", "Low"].map((f) => (
              <button
                type="button"
                key={f}
                aria-pressed={filter === f}
                onClick={() => {
                  setFilter(f);
                  page(0);
                }}
              >
                <span>{f === "All" ? "All issues" : f + " priority"}</span>
                <b>
                  {f === "All"
                    ? report.tasks.length
                    : report.tasks.filter((t) => t.priority === f).length}
                </b>
              </button>
            ))}
          </div>
          {report.previous !== undefined && (
            <p>
              Previous scan · {report.previous} issues. Current scan ·{" "}
              {report.tasks.length}.
            </p>
          )}
          {!report.tasks.length ? (
            <p>
              <CheckCircle2 size={16} /> No issues found in the checks
              completed.
            </p>
          ) : (
            <>
              <div className={s.line}>
                <label className={s.grow}>
                  Search issues
                  <input
                    type="search"
                    value={search}
                    placeholder="Page, SKU or issue"
                    onChange={(e) => {
                      query(e.target.value);
                      page(0);
                    }}
                  />
                </label>
                <label>
                  Filter
                  <select
                    value={filter}
                    onChange={(e) => {
                      setFilter(e.target.value);
                      page(0);
                    }}
                  >
                    {["All", "High", "Medium", "Low", "Open", "Reviewed"].map(
                      (f) => (
                        <option key={f}>{f}</option>
                      ),
                    )}
                  </select>
                </label>
                <button disabled={!visible.length} onClick={download}>
                  <Download size={15} /> Export CSV ({visible.length})
                </button>
              </div>
              <p>
                {done.size} of {report.tasks.length} reviewed in this report.
                Review marks do not change your store.
              </p>
              {!visible.length && (
                <p>No matching issues. Change the filter or search.</p>
              )}
              {visible.slice(start, start + 15).map((t) => (
                <article key={t.id} className={s.card}>
                  <div className={s.line}>
                    <span data-priority={t.priority}>{t.priority}</span>
                    <strong className={s.grow}>{t.issue}</strong>
                    <label className={s.option}>
                      <input
                        type="checkbox"
                        checked={done.has(t.id)}
                        onChange={(e) => {
                          const next = new Set(done);
                          if (e.target.checked) next.add(t.id);
                          else next.delete(t.id);
                          mark(next);
                          page(start);
                        }}
                      />
                      Reviewed
                    </label>
                  </div>
                  <p>{t.subject}</p>
                  <p>{t.detail}</p>
                  <div className={s.action}>{t.fix}</div>
                </article>
              ))}
              {visible.length > 15 && (
                <div className={s.line}>
                  <button disabled={!start} onClick={() => page(start - 15)}>
                    Previous
                  </button>
                  <span>
                    {start + 1}–{Math.min(start + 15, visible.length)} of{" "}
                    {visible.length}
                  </span>
                  <button
                    disabled={start + 15 >= visible.length}
                    onClick={() => page(start + 15)}
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
          <p>
            Page checks use initial HTML. Catalog checks cover only publicly
            available product data.
          </p>
        </div>
      )}
    </section>
  );
}
