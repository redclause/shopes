"use client";
import { useEffect, useState, useMemo } from "react";
import type { Choice } from "../lib/meta-catalog";
import type { Listing } from "../lib/channel-listings";
import { reportCsv, reportRows } from "../lib/meta-report";
import s from "./Reports.module.css";

async function call(
  action = "",
  business = "",
  catalog = "",
  signal?: AbortSignal,
) {
  const res = await fetch("/api/meta", {
    method: action ? "POST" : "GET",
    cache: "no-store",
    signal,
    headers: {
      "x-shopes-meta": action,
      "x-shopes-business": business,
      "x-shopes-catalog": catalog,
    },
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.message || "Cannot reach Meta. Try again.");
  return data;
}
function message(err: unknown) {
  return err instanceof Error ? err.message : "Connection failed.";
}
export default function MetaCatalog() {
  const [connected, setConnected] = useState(false),
    [signed, setSigned] = useState(true);
  const [busy, setBusy] = useState(true),
    [note, setNote] = useState("");
  const [businesses, setBusinesses] = useState<Choice[]>([]),
    [business, setBusiness] = useState("");
  const [catalogs, setCatalogs] = useState<Choice[]>([]),
    [catalog, setCatalog] = useState("");
  const [items, setItems] = useState<Listing[] | null>(null),
    [offset, page] = useState(0);
  const [manual, setManual] = useState("");
  const [denied, setDenied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    function openCatalog() {
      if (location.hash === "#meta") setExpanded(true);
    }
    openCatalog();
    window.addEventListener("hashchange", openCatalog);
    return () => window.removeEventListener("hashchange", openCatalog);
  }, []);
  const [query, search] = useState("");
  const [filter, show] = useState("all");
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    async function load() {
      const status = await call("", "", "", signal);
      if (signal.aborted) return;
      setSigned(status.signedIn);
      setConnected(status.connected);
      const result = new URLSearchParams(location.search).get("meta");
      if (["connected", "failed", "cancelled"].includes(result || ""))
        setExpanded(true);
      if (result === "failed" || result === "cancelled")
        setNote("Connection was not completed. Try again when ready.");
      if (status.connected) {
        const data = await call("discover", "", "", signal);
        if (signal.aborted) return;
        setBusinesses(data.choices);
        if (data.denied) {
          setDenied(true);
          if (result === "connected")
            setNote(
              "Catalog access was not granted. You can keep using Shopes.",
            );
          return;
        }
        if (data.match) {
          setExpanded(true);
          setBusiness(data.match.id);
          setCatalogs(data.match.catalogs);
          if (data.match.catalogs.length === 1)
            setCatalog(data.match.catalogs[0].id);
        }
        if (data.partial)
          setNote(
            "Meta could not list all catalogs. You can still check a catalog ID from Commerce Manager.",
          );
        else if (!data.match)
          setNote(
            "No catalogs found. You can connect one later or check a catalog ID.",
          );
      }
    }
    load()
      .catch(() => {
        if (!signal.aborted)
          setNote(
            "Catalog discovery is unavailable. You can still use your workspace or check a catalog ID.",
          );
      })
      .finally(() => {
        if (!signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, []);
  async function run(action: string, id = business) {
    setBusy(true);
    setNote("");
    setItems(null);
    page(0);
    try {
      const data = await call(
        action,
        id,
        action === "lookup" ? manual.trim() : catalog,
      );
      if (action === "lookup") {
        setCatalogs([data]);
        setBusiness("");
        setCatalog(data.id);
        setNote("Catalog found. Check the name before scanning.");
        return;
      }
      if (action === "connect") {
        window.location.assign(data.url);
        return;
      }
      if (action === "disconnect") {
        setConnected(false);
        setDenied(false);
        setManual("");
        setBusinesses([]);
        setBusiness("");
        setCatalogs([]);
        setCatalog("");
        setNote(
          "Disconnected on this device. Manage permissions in Meta Business Integrations.",
        );
        return;
      }
      if (action === "catalogs") {
        setCatalogs(data.choices);
        if (data.choices.length === 1) setCatalog(data.choices[0].id);
        if (!data.choices.length)
          setNote("No accessible catalogs for this business.");
        else if (data.partial)
          setNote("Some catalogs could not be loaded. Check permissions.");
      } else {
        search("");
        show("all");
        setItems(data.rows);
      }
    } catch (e) {
      setNote(message(e));
    } finally {
      setBusy(false);
    }
  }
  const { visible, available, sold, flagged } = useMemo(
    () => reportRows(items || [], query, filter),
    [items, query, filter],
  );
  function download() {
    const href = URL.createObjectURL(
      new Blob([reportCsv(visible)], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = href;
    link.download = "shopes-meta-" + catalog + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }
  return (
    <section className={s.panel} id="meta" aria-busy={busy}>
      <details
        open={expanded}
        onToggle={(e) => setExpanded(e.currentTarget.open)}
      >
        <summary>
          Facebook &amp; Instagram ·{" "}
          {catalogs.length ? "Review catalogs" : "Connect a catalog (optional)"}
        </summary>
        <p>
          Read products from a shared Meta catalog. This scan cannot confirm
          whether an item is published on either platform or on Marketplace.
        </p>
        {(!connected || denied) && signed && (
          <p>
            Connect only if you manage a Meta catalog. Facebook will ask for
            catalog management permission. Shopes only reads product data.
          </p>
        )}
        {!signed ? (
          <a href="/login?callbackUrl=%2Fdashboard">
            Sign in again to connect Meta
          </a>
        ) : (
          <>
            <div className={s.tools}>
              <button disabled={busy} onClick={() => run("connect")}>
                {connected && !denied
                  ? "Reconnect Facebook"
                  : "Connect a catalog"}
              </button>
              {connected && !denied && (
                <button disabled={busy} onClick={() => run("disconnect")}>
                  Disconnect Meta
                </button>
              )}
            </div>
            {connected && !denied && (
              <div className={s.tools}>
                {businesses.length > 0 && (
                  <label>
                    Business
                    <select
                      disabled={busy}
                      value={business}
                      onChange={(e) => {
                        const id = e.target.value;
                        setBusiness(id);
                        setCatalog("");
                        setCatalogs([]);
                        setItems(null);
                        setNote("");
                        if (id) void run("catalogs", id);
                      }}
                    >
                      <option value="">Choose a business</option>
                      {businesses.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} · {b.id}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {catalogs.length > 0 && (
                  <>
                    <label>
                      Catalog
                      <select
                        disabled={busy || !catalogs.length}
                        value={catalog}
                        onChange={(e) => {
                          setCatalog(e.target.value);
                          setItems(null);
                        }}
                      >
                        <option value="">Choose a catalog</option>
                        {catalogs.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} · {c.id}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      disabled={busy || !catalog}
                      onClick={() => run("scan")}
                    >
                      {items ? "Scan again" : "Connect & scan catalog"}
                    </button>
                  </>
                )}
              </div>
            )}
          </>
        )}
        {connected && !denied && (
          <details>
            <summary>Find a catalog by ID</summary>
            <p>
              In Commerce Manager, open your catalog and copy its numeric ID.
              Only catalogs this Facebook account can read are available.
            </p>
            <form
              className={s.tools}
              onSubmit={(e) => {
                e.preventDefault();
                if (!busy && /^\d{1,32}$/.test(manual.trim()))
                  void run("lookup", "");
              }}
            >
              <label>
                Catalog ID
                <input
                  disabled={busy}
                  inputMode="numeric"
                  maxLength={32}
                  value={manual}
                  onChange={(e) => setManual(e.target.value)}
                />
              </label>
              <button disabled={busy || !/^\d{1,32}$/.test(manual.trim())}>
                Check access
              </button>
            </form>
          </details>
        )}
        <p role="status">{busy ? "Loading…" : note}</p>
        {items && (
          <>
            <p>
              <strong>{items.length} products</strong> · {available} in stock ·{" "}
              {sold} out of stock · {items.length - available - sold} other or
              unknown · {flagged} with issues
            </p>
            {items.length > 0 && (
              <div className={s.tools}>
                <label>
                  Search products
                  <input
                    type="search"
                    placeholder="SKU or title"
                    value={query}
                    onChange={(e) => {
                      search(e.target.value);
                      page(0);
                    }}
                  />
                </label>
                <label>
                  Show
                  <select
                    value={filter}
                    onChange={(e) => {
                      show(e.target.value);
                      page(0);
                    }}
                  >
                    <option value="all">All products</option>
                    <option value="issues">Needs review</option>
                    <option value="in stock">In stock</option>
                    <option value="out of stock">Out of stock</option>
                  </select>
                </label>
                <button onClick={download} disabled={!visible.length}>
                  Export CSV ({visible.length})
                </button>
              </div>
            )}
            {!items.length ? (
              <p>This catalog is empty.</p>
            ) : !visible.length ? (
              <p>No matching products.</p>
            ) : null}
            {visible.length > 0 && (
              <div className={s.scroll}>
                <table>
                  <thead>
                    <tr>
                      {[
                        "SKU / ID",
                        "Product",
                        "Price",
                        "Availability",
                        "Checks",
                      ].map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visible
                      .slice(offset, offset + 50)
                      .map(({ row: r, warnings }) => (
                        <tr key={r.sku}>
                          <td>{r.sku}</td>
                          <td>{r.title || "—"}</td>
                          <td>{r.price || "—"}</td>
                          <td>{r.availability || "—"}</td>
                          <td>{warnings.join(", ") || "Complete"}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
            {visible.length > 50 && (
              <div className={s.tools}>
                <button disabled={!offset} onClick={() => page(offset - 50)}>
                  Previous
                </button>
                <span>
                  {offset + 1}–{Math.min(offset + 50, visible.length)}
                </span>
                <button
                  disabled={offset + 50 >= visible.length}
                  onClick={() => page(offset + 50)}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </details>
    </section>
  );
}
