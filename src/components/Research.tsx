"use client";
import { useState, useRef } from "react";
import { Comparison } from "./Comparison";
import Grid from "./DataTable";
import InfoTip from "./InfoTip";
import { targets, pageAddress, related } from "../lib/product-research";
import type { ProductData } from "../lib/product-intelligence";
type Report = {
  product: ProductData;
  competitors: ProductData[];
  checkedAt: string;
};
type Preview = {
  rows: {
    title: string;
    price: string;
    id: string;
    currency: string;
    url?: string;
    availability: string;
  }[];
};
async function read<T>(route: string, body: string): Promise<T> {
  const res = await fetch("/api/" + route, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    signal: AbortSignal.timeout(45000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data)
    throw Error(
      data?.error || "Could not read this page. Try a public product link.",
    );
  return data;
}
export function Research({
  tab,
  own,
  items,
}: {
  tab: number;
  own: string;
  items: ProductData[];
}) {
  const [mine, setMine] = useState<string | null>(null),
    [urls, setUrls] = useState([""]),
    [busy, setBusy] = useState(false),
    [error, warn] = useState(""),
    [report, show] = useState<Report | null>(null);
  const cache = useRef<{ key: string; time: number; value: Report } | null>(
    null,
  );
  function reset() {
    warn("");
    show(null);
  }
  async function compare() {
    reset();
    setBusy(true);
    try {
      const key = JSON.stringify(targets(mine ?? own, urls));
      setMine(mine ?? own);
      if (
        cache.current?.key === key &&
        Date.now() - cache.current.time < 120000
      ) {
        show(cache.current.value);
        return;
      }
      const value = await read<Report>("product-intelligence", key);
      if (!value.competitors.some((p) => p.error))
        cache.current = { key, time: Date.now(), value };
      show(value);
    } catch (e) {
      warn(e instanceof Error ? e.message : "Comparison failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div hidden={tab !== 1}>
        <form
          className="paper research"
          onSubmit={(e) => {
            e.preventDefault();
            void compare();
          }}
        >
          <h2>
            Competitor Analysis{" "}
            <InfoTip title="Compare product pages">
              Use the same variant and pack size. Price differences require
              matching currencies. Page keywords come from titles and
              descriptions, weighted 3 to 1. They do not measure search volume.
            </InfoTip>
          </h2>
          <label>
            Your product URL
            <input
              disabled={busy}
              required
              value={mine ?? own}
              placeholder="store.com/product"
              onChange={(e) => {
                reset();
                setMine(e.target.value);
              }}
            />
          </label>
          {urls.map((url, i) => (
            <div key={i} className="line">
              <label>
                Competitor {i + 1}
                <input
                  required
                  disabled={busy}
                  placeholder="competitor.com/product"
                  value={url}
                  onChange={(e) => {
                    reset();
                    setUrls(urls.map((x, j) => (i === j ? e.target.value : x)));
                  }}
                />
              </label>
              {urls.length > 1 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    reset();
                    setUrls(urls.filter((_, j) => i !== j));
                  }}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
          <div className="line">
            <button className="research-run" disabled={busy}>
              {busy ? "Comparing…" : "Compare pages"}
            </button>
            {urls.length < 4 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  reset();
                  setUrls([...urls, ""]);
                }}
              >
                + Add competitor
              </button>
            )}
          </div>
          {error && <span role="alert">{error}</span>}
        </form>
        {report && <Comparison {...report} checked={report.checkedAt} />}
      </div>
      <div hidden={tab !== 3}>
        <Discovery
          items={items}
          disabled={busy}
          pick={(url) => {
            reset();
            setUrls(
              [url, ...urls.filter((u) => u && pageAddress(u) !== url)].slice(
                0,
                4,
              ),
            );
            location.hash = "compare";
          }}
        />
      </div>
    </>
  );
}
function Discovery({
  items,
  disabled,
  pick,
}: {
  items: ProductData[];
  disabled: boolean;
  pick: (url: string) => void;
}) {
  const [query, type] = useState(""),
    [site, setSite] = useState(""),
    [error, warn] = useState(""),
    [loading, wait] = useState(false),
    [result, show] = useState<ProductData[] | null>(null);
  const saved = useRef<{
    url: string;
    time: number;
    items: ProductData[];
  } | null>(null);
  function reset() {
    warn("");
    show(null);
  }
  async function search() {
    reset();
    wait(true);
    try {
      const url = pageAddress(site);
      if (site.trim() && !url)
        throw Error("Enter a public product or collection URL.");
      let pages: ProductData[] = [];
      if (url) {
        if (
          saved.current?.url === url &&
          Date.now() - saved.current.time < 120000
        )
          pages = saved.current.items;
        else {
          const data = await read<Preview>(
            "audit",
            JSON.stringify({ mode: "catalog", discovery: true, url }),
          );
          pages = data.rows.map((r) => ({
            title: r.title,
            sku: r.id,
            url: r.url,
            price: r.price ? Number(r.price) : null,
            currency: r.currency,
            availability: r.availability,
            source: "url",
          }));
          saved.current = { url, time: Date.now(), items: pages };
        }
      }
      show(related([...pages, ...items], query));
    } catch (e) {
      warn(e instanceof Error ? e.message : "Search failed.");
    } finally {
      wait(false);
    }
  }
  const q = encodeURIComponent(query.trim());
  return (
    <section className="paper research">
      <h2>
        Product Discovery{" "}
        <InfoTip title="Search coverage">
          Search up to 100 structured products on one public page and your
          imported catalog. Matches prioritize names, brands and SKUs over
          descriptions. External searches open separately.
        </InfoTip>
      </h2>
      <form
        className="line"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <label>
          Product name or SKU
          <input
            required
            maxLength={120}
            disabled={loading}
            placeholder="Running shoes"
            value={query}
            onChange={(e) => {
              reset();
              type(e.target.value);
            }}
          />
        </label>
        <label>
          Collection or product URL (optional)
          <input
            disabled={loading}
            value={site}
            placeholder="store.com/collection"
            onChange={(e) => {
              reset();
              setSite(e.target.value);
            }}
          />
        </label>
        <button className="research-run" disabled={loading || !q}>
          {loading ? "Searching…" : "Find products"}
        </button>
      </form>
      <div className="line">
        <a href="#catalog">Import catalog</a>
        <span>{items.length} local products</span>
      </div>
      {error && <span role="alert">{error}</span>}
      {result && (
        <>
          <div className="line">
            Search externally{" "}
            {Object.entries({
              "Google Shopping": "https://www.google.com/search?tbm=shop&q=",
              Amazon: "https://www.amazon.com/s?k=",
              eBay: "https://www.ebay.com/sch/i.html?_nkw=",
            }).map(([name, base]) => (
              <a key={name} href={base + q} target="_blank" rel="noreferrer">
                {name} ↗
              </a>
            ))}
          </div>
          {result.length ? (
            <Grid
              name="discovery"
              columns={["Product", "Source", "Price", "Availability", "Action"]}
              rows={result.map((p) => {
                const href = pageAddress(p.url || "");
                return [
                  p.title || p.sku || "N/A",
                  href
                    ? new URL(href).hostname
                    : p.source === "catalog"
                      ? "Import"
                      : "Public page",
                  p.price != null ? [p.price, p.currency].join(" ") : "N/A",
                  p.availability || "N/A",
                  href ? (
                    <button disabled={disabled} onClick={() => pick(href)}>
                      Compare
                    </button>
                  ) : (
                    "No product URL"
                  ),
                ];
              })}
            />
          ) : (
            <p role="status">
              {site.trim() || items.length
                ? "No matching products. Try another term or a page with product data."
                : "Add a public page or import a catalog for results here."}
            </p>
          )}
        </>
      )}
    </section>
  );
}
