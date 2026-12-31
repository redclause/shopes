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
  storeUrl,
  prioritize,
  exportTasks,
  type Report,
} from "../lib/scan-report";
import { readRows } from "../lib/store-reports";
import { storefront } from "../lib/storefront";
import ScanArt from "./ScanArt";
import s from "./StoreScan.module.css";

const modes = ["Website", "Shopify", "WooCommerce", "Catalog file"];
type Source = { mode: string; address: string; follow: boolean; file?: File };
type Result = Report & { input: Source; previous?: number; checked: string[] };
export default function StoreScan() {
  const [mode, choose] = useState(modes[0]),
    [address, edit] = useState(""),
    [follow, check] = useState(true);
  const [file, pick] = useState<File>(),
    [report, show] = useState<Result>(),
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
  const upload = mode === "Catalog file";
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
      if (input.mode === "Catalog file") {
        const f = input.file;
        if (!f || f.size > 5000000)
          throw Error("Choose a CSV, TSV or JSON file up to 5 MB.");
        const rows = readRows(await f.text());
        products = rows.length;
        source = f.name;
        tasks = catalogTasks(rows);
      } else {
        const url = storeUrl(input.address);
        source = url.href;
        if (input.mode === "Website") {
          const result = await scanPages(
            url,
            input.follow,
            controller.signal,
            progress,
          );
          checked = result.checked;
          tasks = result.tasks;
          pages = result.pages;
          errors = result.errors;
        } else {
          progress("Reading public catalog…");
          const rows = await storefront(
            url.href,
            input.mode,
            controller.signal,
          );
          products = rows.length;
          tasks = catalogTasks(rows);
        }
      }
      controller.signal.throwIfAborted();
      archive();
      show({
        checked,
        input: { ...input, file: undefined },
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
            ? "Unable to read the store. Check the address or try a catalog export."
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
            void run({ mode, address, follow, file });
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
                    pick(undefined);
                  }
                }}
              >
                {m}
              </button>
            ))}
          </div>
          <div className={s.entry}>
            {upload ? (
              <label className={s.grow}>
                <span>Product export</span>
                <input
                  type="file"
                  required
                  accept=".csv,.tsv,.json"
                  disabled={!!status}
                  onChange={(e) => pick(e.target.files?.[0])}
                />
              </label>
            ) : (
              <label className={s.grow}>
                <span>
                  {mode === "Website"
                    ? "Store or product URL"
                    : "Store homepage"}
                </span>
                <input
                  ref={field}
                  required
                  maxLength={2048}
                  type="text"
                  inputMode="url"
                  placeholder={
                    mode === "Shopify"
                      ? "your-store.myshopify.com"
                      : "Enter a public store or product URL"
                  }
                  disabled={!!status}
                  value={address}
                  onChange={(e) => edit(e.target.value)}
                />
              </label>
            )}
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
                Scan {upload ? "file" : "store"} <ArrowRight size={16} />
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
              Include up to four linked product pages on this site
            </label>
          ) : (
            <p>
              {upload
                ? "CSV, TSV or flat JSON · 5 MB, 25,000 rows. Include SKU or ID, title, price, currency and availability. Files stay in this tab."
                : "Public HTTPS catalog · up to 10 pages. If browser access or product variants prevent a full read, use Catalog file."}
            </p>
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
                {report.time} ·{" "}
                {report.pages
                  ? report.pages + " pages checked"
                  : report.products + " catalog rows checked"}
                {report.errors.length > 0 ? " · Partial scan" : ""}
              </p>
            </div>
            {report.input.mode !== "Catalog file" && (
              <button
                type="button"
                disabled={!!status}
                onClick={() => run(report.input, true)}
              >
                <RotateCw size={14} /> Recheck
              </button>
            )}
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
            {report.pages
              ? "Only initial HTML and recognized product links are checked. Review markup and indexing guidance against your store’s intended behavior."
              : "Checks use the supplied fields. No stock or price data is inferred."}
          </p>
        </div>
      )}
    </section>
  );
}
