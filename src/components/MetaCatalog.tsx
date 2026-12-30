"use client";
import { useEffect, useState } from "react";
import type { Choice } from "../lib/meta-catalog";
import type { Listing } from "../lib/channel-listings";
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
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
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
        setBusinesses(data.choices);
        if (!data.choices.length)
          setNote(
            "No businesses found. Check your Meta business access and reconnect.",
          );
        else {
          if (data.match) {
            setBusiness(data.match.id);
            setCatalogs(data.match.catalogs);
            if (data.match.catalogs.length === 1)
              setCatalog(data.match.catalogs[0].id);
          }
          if (data.partial)
            setNote(
              "Some results may be missing. Choose a business to check it directly.",
            );
          else if (!data.match)
            setNote("No accessible catalogs found for these businesses.");
        }
      }
    }
    load()
      .catch((e) => {
        if (!signal.aborted) setNote(message(e));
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
      const data = await call(action, id, catalog);
      if (action === "connect") {
        window.location.assign(data.url);
        return;
      }
      if (action === "disconnect") {
        setConnected(false);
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
      } else setItems(data.rows);
    } catch (e) {
      setNote(message(e));
    } finally {
      setBusy(false);
    }
  }
  const stock = (r: Listing) =>
    r.availability?.toLowerCase().replace(/_/g, " ");
  const available = items?.filter((r) => stock(r) === "in stock").length || 0;
  const sold = items?.filter((r) => stock(r) === "out of stock").length || 0;
  return (
    <section className={s.panel} id="meta" aria-busy={busy}>
      <h2>Facebook &amp; Instagram</h2>
      <p>
        Read products from a shared Meta catalog. This scan cannot confirm
        whether an item is published on either platform or on Marketplace.
      </p>
      {!connected && signed && (
        <p>
          Continue with Facebook to check which catalogs you can access. Your
          Shopes sign-in stays the same.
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
              {connected ? "Reconnect Facebook" : "Check for Meta catalogs"}
            </button>
            {connected && (
              <button disabled={busy} onClick={() => run("disconnect")}>
                Disconnect Meta
              </button>
            )}
          </div>
          {connected && businesses.length > 0 && (
            <div className={s.tools}>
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
              {catalogs.length > 0 && (
                <>
                  {" "}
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
      <p role="status">{busy ? "Loading…" : note}</p>
      {items && (
        <>
          <p>
            <strong>{items.length} products</strong> · {available} in stock ·{" "}
            {sold} out of stock · {items.length - available - sold} other or
            unknown
          </p>
          {items.length > 0 && (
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
                  {items.slice(offset, offset + 50).map((r) => (
                    <tr key={r.sku}>
                      <td>{r.sku}</td>
                      <td>{r.title || "—"}</td>
                      <td>{r.price || "—"}</td>
                      <td>{r.availability || "—"}</td>
                      <td>
                        {[
                          !r.title && "Missing title",
                          !r.price && "Missing price",
                          !r.availability && "Missing availability",
                        ]
                          .filter(Boolean)
                          .join(", ") || "Complete"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {items.length > 50 && (
            <div className={s.tools}>
              <button disabled={!offset} onClick={() => page(offset - 50)}>
                Previous
              </button>
              <span>
                {offset + 1}–{Math.min(offset + 50, items.length)}
              </span>
              <button
                disabled={offset + 50 >= items.length}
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
