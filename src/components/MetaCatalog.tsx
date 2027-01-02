"use client";
import { useEffect, useState, useMemo } from "react";
import type { Choice } from "../lib/meta-catalog";
import type { Listing } from "../lib/channel-listings";
import { reportCsv, reportRows } from "../lib/meta-report";
import { getSession, signIn } from "next-auth/react";
import { Download, Search, Infinity as MetaIcon } from "lucide-react";
import s from "./MetaCatalog.module.css";
class Expired extends Error {}

export async function call(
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
  if (res.status === 401) throw new Expired();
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
  const [revision, refresh] = useState(0);
  const [denied, setDenied] = useState(false);

  const [catalogQuery,findCatalog]=useState("")
  const [order, sort] = useState(0);
  async function login() {
    await signIn("facebook", { redirectTo: "/dashboard#meta" });
  }
  const [query, search] = useState("");
  const [filter, show] = useState("all");
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    setBusy(true);
    setNote("");
    setCatalogs([]);findCatalog("");
    setBusiness("");
    setBusinesses([]);
    setCatalog("");
    setItems(null);
    setDenied(false);
    async function load() {
      const status = await call("", "", "", signal);
      if (signal.aborted) return;
      setSigned(status.signedIn);
      setConnected(status.connected);
      const result = new URLSearchParams(location.search).get("meta");
      if (result === "failed" || result === "cancelled")
        setNote("Connection was not completed. Try again when ready.");
      if (status.connected) {
        const data = await call("discover", "", "", signal);
        if (signal.aborted) return;
        setBusinesses(data.choices || []);
        if (data.denied) {
          setDenied(true);
          if (result === "connected")
            setNote(
              "Catalog access was not granted. You can keep using Shopes.",
            );
          return;
        }
        if (data.match) {
          setBusiness(data.match.id);
          setCatalogs(data.match.catalogs);
          if (data.preferred) setCatalog(data.preferred);
          else if (data.match.catalogs.length === 1)
            setCatalog(data.match.catalogs[0].id);
        }
        if (!data.match && !data.choices?.length)
          setNote(
            data.partial
              ? "Meta could not list your catalogs. Check catalog access or refresh."
              : "No catalogs shared with Shopes. Review access in Meta and select a catalog.",
          );
        else if (data.partial && data.match)
          setNote("Some catalogs could not be listed.");
      }
    }
    load()
      .catch((err) => {
        if (signal.aborted) return;
        if (err instanceof Expired) setConnected(false);
        else setNote("Could not load catalog details.");
      })
      .finally(() => {
        if (!signal.aborted) setBusy(false);
      });
    function restore(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload();
    }
    window.addEventListener("pageshow", restore);
    return () => {
      controller.abort();
      window.removeEventListener("pageshow", restore);
    };
  }, [revision]);
  async function run(action: string, id = business) {
    setBusy(true);
    setNote("");
    setItems(null);
    page(0);
    try {
      if (action === "connect") {
        if (!signed) return await login();
        // Persist a legacy session's key before binding the OAuth state to it.
        if (!(await getSession({ broadcast: false }))) {
          const current = await call();
          if (!current.signedIn) return await login();
          throw Error("Could not refresh the connection. Try again.");
        }
      }
      const data = await call(action, id, action === "scan" ? catalog : "");
      if (action === "connect") {
        window.location.assign(data.url);
        return;
      }
      if (action === "disconnect") {
        setConnected(false);
        setDenied(false);
        setBusinesses([]);
        setBusiness("");
        setCatalogs([]);findCatalog("");
        setCatalog("");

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
      if (e instanceof Expired) {
        setConnected(false);
        if (action === "connect")
          await login().catch(() => setNote("Connection failed."));
      } else setNote(message(e));
    } finally {
      setBusy(false);
    }
  }
  const {
    visible: matches,
    available,
    sold,
    flagged,
  } = useMemo(
    () => reportRows(items || [], query, filter),
    [items, query, filter],
  );
  const visible = useMemo(
    () =>
      order
        ? [...matches].sort(
            (a, b) =>
              order *
              a.row.title.localeCompare(b.row.title, undefined, {
                numeric: true,
              }),
          )
        : matches,
    [matches, order],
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
  const ready = connected && !denied;

  return (
    <section id="meta" aria-busy={busy} className={s.panel}>
      <header className={s.line}>
        <MetaIcon color="#1267de" size={26} />
        <strong>Facebook &amp; Instagram</strong>
        {ready && <span className={s.badge}>Connected</span>}
        {ready&&catalogs.length>0&&<small>{catalogs.length} available</small>}

        <div className={s.end}>
          {connected && denied && (
            <button disabled={busy} onClick={() => run("disconnect")}>
              Disconnect
            </button>
          )}
          {ready ? (
            <button onClick={() => run("disconnect")} disabled={busy}>
              Disconnect
            </button>
          ) : busy ? (
            <span role="status">Checking…</span>
          ) : (
            <button className={s.connect} onClick={() => run("connect")}>
              {denied ? "Grant access" : "Connect"}
            </button>
          )}
        </div>
      </header>
      {ready && (!busy || catalogs.length > 0) && (
        <div className={s.line}>
          {businesses.length > 0 && (
            <select
              aria-label="Business"
              disabled={busy}
              value={business}
              onChange={(e) => {
                const id = e.target.value;
                setBusiness(id);findCatalog("");
                setCatalog("");
                setCatalogs([]);findCatalog("");
                setItems(null);
                setNote("");
                if (id) void run("catalogs", id);
                else refresh((v) => v + 1);
              }}
            >
              <option value="">All loaded businesses</option>
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} · {b.id}
                </option>
              ))}
            </select>
          )}
          {catalogs.length > 0 ? (
            <>
              {catalogs.length>4&&<input type="search" aria-label="Search available catalogs" placeholder="Search available catalogs" value={catalogQuery} onChange={e=>{findCatalog(e.target.value);setCatalog("");setItems(null)}}/>}
              <select
                aria-label="Catalog"
                className={s.picker}
                value={catalog}
                disabled={busy}
                onChange={(e) => {
                  setCatalog(e.target.value);
                  setItems(null);
                  setNote("");
                  page(0);
                }}
              >
                <option value="" disabled>
                  Choose catalog
                </option>
                {catalogs.filter(c=>(c.name+" "+c.id).toLowerCase().includes(catalogQuery.trim().toLowerCase())).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.id}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={s.primary}
                disabled={busy || !catalog}
                onClick={() => run("scan")}
              >
                {items ? "Rescan" : "Scan catalog"}
              </button>
              {catalog && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(catalog);
                      setNote("Catalog ID copied.");
                    } catch {
                      setNote("Catalog ID · " + catalog);
                    }
                  }}
                >
                  Copy ID
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              className={s.primary}
              disabled={busy}
              onClick={() => run("connect")}
            >
              Review access
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => refresh((v) => v + 1)}
          >
            Refresh catalogs
          </button>
        </div>
      )}
      {(note || (busy && connected)) && (
        <div className={s.line} role="status">
          {busy ? "Loading…" : note}
        </div>
      )}
      {items && (
        <>
          <div className={s.metrics}>
            {(
              [
                ["all", "Products", items.length],
                ["in stock", "In stock", available],
                ["out of stock", "Out of stock", sold],
                ["issues", "Needs review", flagged],
              ] as const
            ).map(([key, label, count]) => (
              <button
                key={key}
                aria-pressed={filter === key}
                onClick={() => {
                  show(key);
                  page(0);
                }}
              >
                {label}
                <b>{count}</b>
                <span>
                  <i
                    style={{
                      width:
                        (items.length ? (100 * count) / items.length : 0) + "%",
                    }}
                  />
                </span>
              </button>
            ))}
          </div>
          <div className={s.line}>
            <label>
              <Search size={15} />
              <input
                type="search"
                placeholder="Search product or SKU"
                aria-label="Search products"
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  page(0);
                }}
              />
            </label>
            <span>
              {visible.length} of {items.length}
            </span>
            <button
              className={s.end}
              onClick={download}
              disabled={!visible.length}
            >
              <Download size={14} />
              Export CSV
            </button>
          </div>
          <div className={s.scroll}>
            <table>
              <thead>
                <tr>
                  <th
                    aria-sort={
                      order === 1
                        ? "ascending"
                        : order === -1
                          ? "descending"
                          : "none"
                    }
                  >
                    <button
                      onClick={() => {
                        sort(order === 1 ? -1 : 1);
                        page(0);
                      }}
                    >
                      Product {order === 1 ? "↑" : order === -1 ? "↓" : "↕"}
                    </button>
                  </th>
                  <th>SKU / ID</th>
                  <th>Price</th>
                  <th>Availability</th>
                  <th>Checks</th>
                </tr>
              </thead>
              <tbody>
                {visible
                  .slice(offset, offset + 50)
                  .map(({ row, stock, warnings }, i) => (
                    <tr key={row.sku + i}>
                      <td>{row.title || "—"}</td>
                      <td>{row.sku}</td>
                      <td>{row.price || "—"}</td>
                      <td data-stock={stock}>{stock || "Unknown"}</td>
                      <td>{warnings.join(", ") || "Complete"}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {!visible.length && (
            <div className={s.line}>
              {items.length
                ? "No matching products."
                : "This catalog is empty."}
            </div>
          )}
          {visible.length > 50 && (
            <div className={s.line}>
              <button disabled={!offset} onClick={() => page(offset - 50)}>
                Previous
              </button>
              {offset + 1}–{Math.min(offset + 50, visible.length)}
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
    </section>
  );
}
