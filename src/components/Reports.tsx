"use client";
import { SaveReport } from "./AccountProjects";
import { useState, useRef, useMemo, useEffect, type ReactNode } from "react";
import {
  catalog,
  queryTotals,
  auditCatalog,
  compareListings,
  compare,
  links,
  queries,
  readRows,
  httpUrl,
  type Row,
} from "../lib/store-reports";
import {
  properties,
  performanceReport,
  scope,
  queryPages,
} from "../lib/search-console";
import { storefront } from "../lib/storefront";
import { AdsPlanner } from "./AdsPlanner";
import s from "./Reports.module.css";

function Grid({
  columns,
  rows,
}: {
  columns: string[];
  rows: (ReactNode[] | (() => ReactNode[]))[];
}) {
  const [offset, set] = useState(0);
  const start = offset < rows.length ? offset : 0;
  return (
    <>
      <div className={s.scroll}>
        <table>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(start, start + 50).map((r, i) => (
              <tr key={i}>
                {(typeof r === "function" ? r() : r).map((v, j) => (
                  <td key={j}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={s.tools}>
        {rows.length ? start + 1 : 0}–{Math.min(start + 50, rows.length)} of{" "}
        {rows.length}
        <button disabled={!start} onClick={() => set(start - 50)}>
          Previous
        </button>
        <button
          disabled={start + 50 >= rows.length}
          onClick={() => set(start + 50)}
        >
          Next
        </button>
      </div>
    </>
  );
}
function Upload({
  label,
  load,
  feeds = false,
  disabled = false,
}: {
  label: string;
  load: (rows: Row[], name: string) => void;
  feeds?: boolean;
  disabled?: boolean;
}) {
  const [error, set] = useState("");
  const [reading, wait] = useState(false);
  return (
    <label>
      {label}
      <input
        type="file"
        disabled={reading || disabled}
        accept={feeds ? ".csv,.tsv,.json,.xml" : ".csv,.tsv"}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          set("");
          wait(true);
          try {
            if (f.size > 5000000) throw Error("Maximum file size is 5 MB.");
            const data = await f.text();
            if (feeds && data.trim().startsWith("<")) {
              if (/<!DOCTYPE|<!ENTITY/i.test(data))
                throw Error("Unsupported XML declarations.");
              const doc = new DOMParser().parseFromString(
                data,
                "application/xml",
              );
              const nodes = Array.from(doc.getElementsByTagNameNS("*", "item"));
              if (!nodes.length)
                nodes.push(
                  ...Array.from(doc.getElementsByTagNameNS("*", "entry")),
                );
              if (
                !nodes.length ||
                nodes.length > 25000 ||
                doc.querySelector("parsererror")
              )
                throw Error("Expected RSS items or Atom entries.");
              load(
                readRows(
                  JSON.stringify(
                    nodes.map((n) =>
                      Object.fromEntries(
                        Array.from(n.children).map((c) => [
                          c.localName,
                          c.textContent,
                        ]),
                      ),
                    ),
                  ),
                ),
                f.name,
              );
            } else load(readRows(data), f.name);
          } catch (err) {
            set(err instanceof SyntaxError ? "Invalid JSON." : String(err));
          } finally {
            wait(false);
          }
        }}
      />
      {error && <span role="alert">{error}</span>}
    </label>
  );
}
type GoogleOAuth = {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    include_granted_scopes: boolean;
    prompt?:string; callback: (value: { access_token?: string;scope?:string }) => void;
    error_callback: () => void;
  }) => { requestAccessToken: () => void };
};
function googleAuth(): GoogleOAuth | undefined {
  return (
    window as unknown as { google?: { accounts?: { oauth2?: GoogleOAuth } } }
  ).google?.accounts?.oauth2;
}
export function QueryReport({ dashboard = false }: { dashboard?: boolean }) {
  const detailRef = useRef<HTMLDivElement>(null);
  const [segment, setSegment] = useState("all");
  const [country,target]=useState("");
  const [dates, setDates] = useState<{
    startDate: string;
    endDate: string;
  } | null>(null);
  const [detail, setDetail] = useState<{
    query: string;
    pages: Awaited<ReturnType<typeof queryPages>>;
  } | null>(null);
  useEffect(() => {
    if (detail) detailRef.current?.focus();
  }, [detail]);
  async function inspect(query: string) {
    if (!dates || !site || busy) return;
    wait(true);
    warn("");
    setDetail(null);
    try {
      const pages = await queryPages(token.current, site, dates, query,country);
      setDetail({ query, pages });
    } catch (e) {
      warn(e instanceof Error?e.message:String(e));
    } finally {
      wait(false);
    }
  }
  function clearDetails() {
    setSegment("all");
    setDates(null);
    setDetail(null);
  }
  const [ads, enableAds] = useState(false);
  const [id, setId] = useState(""),
    [sites, setSites] = useState<string[]>([]),
    [site, select] = useState("");
  const token = useRef("");
  const [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [days, period] = useState(28),
    [seed, term] = useState("");
  const [rows, show] = useState<ReturnType<typeof queries>>([]),
    [source, describe] = useState(""),
    [filter, search] = useState("");
  useEffect(() => {
    let active = true;
    const fail = () => {
      if (active)
        warn(
          "Google connection unavailable. Check client configuration or import Queries.csv in Keyword Research.",
        );
    };
    fetch("/api/google-client-config", { cache: "no-store" })
      .then((r) => r.json())
      .then(({ clientId, adsPlanner }) => {
        if (!active) return;
        if (!clientId) return fail();
        enableAds(adsPlanner === true);
        const ready = () => {
          if (active && googleAuth()) setId(clientId);
          else fail();
        };
        if (googleAuth()) return ready();
        const script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.onload = ready;
        script.onerror = fail;
        document.head.appendChild(script);
      })
      .catch(fail);
    return () => {
      active = false;
      token.current = "";
    };
  }, []);
  function reset() {
    clearDetails();
    token.current = "";
    term("");
    setSites([]);
    select("");
    show([]);
    describe("");
    search("");
    warn("");
  }
  function connect() {
    reset();
    wait(true);
    const fail = () => {
      wait(false);
      warn(
        "Google authorization was not completed. Try again or use CSV in Keyword Research.",
      );
    };
    try {
      const oauth = googleAuth();
      if (!oauth) return fail();
      oauth
        .initTokenClient({
          client_id: id,
          scope,
          prompt:"select_account consent",
          include_granted_scopes: false,
          error_callback: fail,
          callback: async (result) => {
            if (!result.access_token) return fail();
            if(result.scope&&!result.scope.split(/\s+/).some(v=>v===scope||v==="https://www.googleapis.com/auth/webmasters")){
             wait(false);warn("Reconnect and grant read-only Search Console access.");return
            }
            try {
              const list = await properties(result.access_token);
              if (!list.length)
                throw Error("No accessible Search Console properties.");
              token.current = result.access_token;
              setSites(list);
              select(list[0]);
              await run(list[0], days, "");
            } catch (e) {
              warn(e instanceof Error?e.message:String(e));
            } finally {
              wait(false);
            }
          },
        })
        .requestAccessToken();
    } catch {
      fail();
    }
  }
  async function run(property = site, windowDays = days, phrase = seed.trim(),market=country) {
    wait(true);
    warn("");
    clearDetails();
    show([]);
    describe("");
    search("");
    try {
      const report = await performanceReport(
        token.current,
        property,
        windowDays,
        phrase,market,
      );
      setDates({ startDate: report.startDate, endDate: report.endDate });
      show(report.rows);
      describe(
        [
          "Google Search Console",
          property,market,
          report.startDate + " – " + report.endDate,
          phrase,
          new Date().toISOString(),
        ]
          .filter(Boolean)
          .join(" · "),
      );
    } catch (e) {
      warn(e instanceof Error?e.message:String(e));
    } finally {
      wait(false);
    }
  }
  const visible = useMemo(
    () =>
      rows.filter(
        (r) =>
          r.query.toLowerCase().includes(filter.trim().toLowerCase()) &&
          (segment === "all" ||
            (segment === "no-clicks"
              ? r.clicks === 0 && r.impressions > 0
              : r.position !== null && r.position >= 4 && r.position <= 20)),
      ),
    [rows, filter, segment],
  );
  const totals = queryTotals(visible);
  return (
    <>
      {ads && id && (
        <AdsPlanner
          authorize={(requested, done) => {
            try {
              const oauth = googleAuth();
              if (!oauth) return done();
              oauth
                .initTokenClient({
                  client_id: id,
                  scope: requested,
                  include_granted_scopes: false,
                  error_callback: () => done(),
                  callback: (result) => done(result.access_token),
                })
                .requestAccessToken();
            } catch {
              done();
            }
          }}
        />
      )}
      <section className={s.panel}>
        <h2>Top keywords · Google Search Console</h2>
        <p>
          See the searches that surfaced your store in Google web results.
          Read-only access ends when you leave this view or the token expires.
          Google may omit queries. Up to 25,000 top rows, sorted here by
          impressions.
        </p>
        <div className={s.tools}>
          <button disabled={!id || busy} onClick={connect}>
            {site ? "Reconnect" : "Connect Search Console"}
          </button>
          {!dashboard && (
            <Upload
              label="Or import Queries.csv · English headers"
              disabled={busy}
              load={(data, name) => {
                const q = queries(data);
                reset();
                show(q);
                describe(
                  "Local export · " +
                    name +
                    " · imported " +
                    new Date().toISOString(),
                );
              }}
            />
          )}
          {(site || source) && (
            <button disabled={busy} onClick={reset}>
              Clear session
            </button>
          )}
        </div>
        {site && (
          <div className={s.tools}>
            <label>
              Property
              <select
                value={site}
                disabled={busy}
                onChange={(e) => {
                  select(e.target.value);
                  void run(e.target.value);
                }}
              >
                {sites.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              Period
              <select
                disabled={busy}
                value={days}
                onChange={(e) => {
                  period(+e.target.value);
                  void run(site, +e.target.value);
                }}
              >
                {[7, 28, 90].map((n) => (
                  <option key={n} value={n}>
                    {n} days
                  </option>
                ))}
              </select>
            </label>
            <label>Country<select disabled={busy} value={country} onChange={e=>{target(e.target.value);void run(site,days,seed.trim(),e.target.value)}}>{Object.entries({"":"All countries",geo:"Georgia",usa:"United States",gbr:"United Kingdom",can:"Canada",aus:"Australia",deu:"Germany",fra:"France",esp:"Spain"}).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
            <label>
              Query contains
              <input
                disabled={busy}
                maxLength={120}
                placeholder="Optional"
                value={seed}
                onChange={(e) => term(e.target.value)}
              />
            </label>
            <button disabled={busy} onClick={() => run()}>
              Load queries
            </button>
          </div>
        )}
        {busy && <p role="status">Waiting for Google…</p>}
        {error && <p role="alert">{error}</p>}
        {source && (
          <>
            <p>{source}</p>
            {site&&dates&&visible.length>0&&<SaveReport property={site} kind="search" items={visible} period={dates.startDate+" – "+dates.endDate+(country?" "+country:"")}/>}
            {dates && rows.length > 0 && (
              <p>Select a query to see its landing pages for this period.</p>
            )}
            {!rows.length && (
              <p>
                No queries returned. Check the selected site, period and query
                filter.
              </p>
            )}
            <div className={s.tools}>
              <label>
                Filter loaded queries
                <input
                  disabled={busy}
                  value={filter}
                  onChange={(e) => {
                    search(e.target.value);
                    setDetail(null);
                  }}
                />
              </label>
              <label>
                Show
                <select
                  disabled={busy}
                  value={segment}
                  onChange={(e) => {
                    setSegment(e.target.value);
                    setDetail(null);
                  }}
                >
                  <option value="all">All queries</option>
                  <option value="no-clicks">Impressions without clicks</option>
                  <option value="positions">Average position 4–20</option>
                </select>
              </label>
            </div>
            <p aria-live="polite">
              Filtered rows · {visible.length.toLocaleString()} queries ·{" "}
              {totals.clicks.toLocaleString()} clicks ·{" "}
              {totals.impressions.toLocaleString()} impressions ·{" "}
              {totals.ctr === null
                ? "N/A"
                : (100 * totals.ctr).toFixed(2) + "%"}{" "}
              CTR
            </p>
            {detail && (
              <div
                ref={detailRef}
                tabIndex={-1}
                role="region"
                aria-label="Landing pages"
              >
                <div className={s.tools}>
                  <strong>Landing pages for “{detail.query}”</strong>
                  <button onClick={() => setDetail(null)}>Close</button>
                </div>
                {detail.pages.length ? (
                  <Grid
                    columns={[
                      "Page (up to 25)",
                      "Clicks",
                      "Impressions",
                      "Avg. position",
                    ]}
                    rows={detail.pages.map((r) => [
                      httpUrl(r.page) ? (
                        <a
                          key="page"
                          href={httpUrl(r.page)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {r.page}
                        </a>
                      ) : (
                        r.page
                      ),
                      r.clicks,
                      r.impressions,
                      r.position?.toFixed(2) ?? "N/A",
                    ])}
                  />
                ) : (
                  <p>Google returned no pages for this query in this period.</p>
                )}
              </div>
            )}
            <Grid
              key={source + filter + segment}
              columns={[
                "Search query",
                "Clicks",
                "Impressions",
                "CTR",
                "Avg. position",
              ]}
              rows={visible.map((r) => () => [
                dates ? (
                  <button
                    className={s.query}
                    disabled={busy}
                    key="query"
                    onClick={() => void inspect(r.query)}
                  >
                    {r.query}
                  </button>
                ) : (
                  r.query
                ),
                r.clicks,
                r.impressions,
                r.ctr === null ? "N/A" : (100 * r.ctr).toFixed(2) + "%",
                r.position?.toFixed(2) ?? "N/A",
              ])}
            />
          </>
        )}
      </section>
    </>
  );
}
export function LinkReport() {
  const [rows, show] = useState<ReturnType<typeof links>>([]),
    [file, name] = useState(""),
    [target, set] = useState(""),
    [filter, search] = useState("");
  const [manual, editSource] = useState("");
  const [destinationInput, editDestination] = useState("");
  const manualSource = httpUrl(manual);
  const manualTarget = httpUrl(destinationInput);
  const [results, save] = useState<Record<string, string>>({}),
    [busy, wait] = useState(false);
  async function verify(source: string, destination: string) {
    wait(true);
    try {
      const response = await fetch("/api/backlink-maker/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateUrl: source, targetUrl: destination }),
      });
      const data = await response.json();
      const info = data.evidence;
      save((old) => ({
        ...old,
        [source + " " + destination]: info
          ? [
              "Found",
              info.resolvedUrl,
              info.anchorText,
              info.rel.join(", "),
              data.checkedAt,
            ]
              .filter(Boolean)
              .join(" · ")
          : data.message || "Unavailable",
      }));
    } catch {
      save((old) => ({
        ...old,
        [source + " " + destination]: "Could not check page.",
      }));
    } finally {
      wait(false);
    }
  }
  const visible = useMemo(
    () =>
      rows.filter((r) => r.source.toLowerCase().includes(filter.toLowerCase())),
    [rows, filter],
  );
  return (
    <section className={s.panel}>
      <h2>Backlink checker</h2>
      <p>
        Check a public page for a link to your exact destination. Only the
        fetched HTML is checked. Use public URLs without private parameters.
      </p>
      <div className={s.tools}>
        <label>
          Source page
          <input
            type="url"
            disabled={busy}
            value={manual}
            onChange={(e) => editSource(e.target.value)}
            placeholder="https://publisher.com/article"
          />
        </label>
        <label>
          Destination on your site
          <input
            type="url"
            disabled={busy}
            value={destinationInput}
            onChange={(e) => editDestination(e.target.value)}
            placeholder="https://store.com/product"
          />
        </label>
        <button
          disabled={busy || !manualSource || !manualTarget}
          onClick={() => void verify(manualSource, manualTarget)}
        >
          Check link
        </button>
      </div>
      <p role="status">
        {busy ? "Checking page…" : results[manualSource + " " + manualTarget]}
      </p>
      <p>
        Export Latest links or More sample links from{" "}
        <a
          href="https://search.google.com/search-console/links"
          target="_blank"
          rel="noreferrer"
        >
          Search Console → Links
        </a>
        . The export is a sample. Verify sends the selected source and target to
        Shopes for a public HTML check. A missing match alone cannot prove a
        lost link.
      </p>
      <div className={s.tools}>
        <Upload
          label="Linking page CSV · up to 25,000 rows"
          disabled={busy}
          load={(data, f) => {
            const list = links(data);
            show(list);
            name(f);
            save({});
            search("");
            set("");
          }}
        />
        <label>
          Fallback target for rows without a destination
          <input
            type="url"
            placeholder="https://store.com/product"
            disabled={busy}
            value={target}
            onChange={(e) => set(e.target.value)}
          />
        </label>
      </div>
      {file && (
        <>
          <p>
            {file} · {rows.length} unique entries ·{" "}
            {new Set(rows.map((r) => new URL(r.source).hostname)).size}{" "}
            referring hosts
          </p>
          <button
            disabled={busy}
            onClick={() => {
              show([]);
              name("");
              save({});
              set("");
              search("");
            }}
          >
            Clear import and checks
          </button>
          <label>
            Filter source pages
            <input value={filter} onChange={(e) => search(e.target.value)} />
          </label>
          <Grid
            key={file + filter}
            columns={[
              "Source",
              "Export date field",
              "Exact target",
              "Live check",
            ]}
            rows={visible.map((r) => () => {
              const destination = r.target || httpUrl(target);
              return [
                <a key="link" href={r.source} target="_blank" rel="noreferrer">
                  {r.source}
                </a>,
                r.date || "N/A",
                destination || "Enter target",
                <div key="check">
                  <button
                    disabled={busy || !destination}
                    onClick={() => verify(r.source, destination)}
                  >
                    Verify
                  </button>
                  <p role="status">
                    {results[r.source + " " + destination] || "Unchecked"}
                  </p>
                </div>,
              ];
            })}
          />
        </>
      )}
    </section>
  );
}
const channels = [
  "Website",
  "Shopify",
  "WooCommerce",
  "Facebook Marketplace",
  "Facebook Shops",
  "Instagram Shopping",
  "TikTok Shop",
  "Google Merchant Center",
  "Amazon",
  "Etsy",
  "eBay",
  "Pinterest",
  "Wix",
  "Magento",
  "Other",
];
type Feed = { products: ReturnType<typeof catalog>; file: string };
function FeedInput({
  label,
  update,
}: {
  label: string;
  update: (value: Feed | null) => void;
}) {
  const [currency, change] = useState("");
  return (
    <div className={s.tools}>
      <label>
        {label} currency if absent
        <input
          placeholder="USD"
          maxLength={3}
          value={currency}
          onChange={(e) => {
            change(e.target.value.toUpperCase());
            update(null);
          }}
        />
      </label>
      <Upload
        label={label + " export"}
        feeds
        load={(rows, file) =>
          update({ products: catalog(rows, currency), file })
        }
      />
    </div>
  );
}
function describeProduct(
  product: ReturnType<ReturnType<typeof catalog>["get"]>,
) {
  if (!product) return "—";
  return [
    product.title || "Untitled",
    product.price
      ? product.price.amount + " " + product.price.code
      : "Price unknown",
    product.stock === null
      ? "Stock unknown"
      : product.stock
        ? "In stock"
        : "Out of stock",
  ].join(" · ");
}
function PublicStore({ set }: { set: (data: Feed | null) => void }) {
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const [platform, choose] = useState("WooCommerce"),
    [url, edit] = useState(""),
    [busy, wait] = useState(false),
    [error, warn] = useState("");
  async function read() {
    wait(true);
    warn("");
    set(null);
    try {
      const items = await storefront(url, platform);
      if (active.current)
        set({
          file:
            platform +
            " · " +
            new URL(url).hostname +
            " · " +
            new Date().toISOString(),
          products: catalog(items),
        });
    } catch (e) {
      warn(
        e instanceof TypeError
          ? "Check the URL and browser access permissions. If cross-origin requests are blocked, import an export."
          : String(e),
      );
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <div className={s.tools}>
        <label>
          Public store API
          <select
            disabled={busy}
            value={platform}
            onChange={(e) => choose(e.target.value)}
          >
            <option>WooCommerce</option>
            <option>Shopify</option>
          </select>
        </label>
        <label>
          Store URL
          <input
            type="url"
            placeholder={
              platform === "Shopify"
                ? "https://name.myshopify.com"
                : "https://store.com"
            }
            disabled={busy}
            value={url}
            onChange={(e) => edit(e.target.value)}
          />
        </label>
        <button disabled={busy || !url} onClick={read}>
          {busy ? "Reading…" : "Read public catalog"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
function ListingCheck({
  provider,
  store,
}: {
  provider: string;
  store: Feed | null;
}) {
  const [enabled, enable] = useState(false);
  const [items, show] = useState<{ sku: string; title: string }[] | null>(null);
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  const [issues, only] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/channel-listings", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!controller.signal.aborted)
          enable(data?.enabled?.includes(provider) === true);
      })
      .catch(() => {});
    return () => {
      controller.abort();
      pending.current?.abort();
    };
  }, [provider]);
  async function scan() {
    const controller = new AbortController();
    pending.current = controller;
    wait(true);
    warn("");
    show(null);
    only(false);
    try {
      const response = await fetch("/api/channel-listings", {
        method: "POST",
        cache: "no-store",
        signal: controller.signal,
        headers: { "x-shopes-channel": provider },
      });
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok || !Array.isArray(data.rows))
        return warn(data.message || "Unable to read the catalog.");
      show(data.rows);
    } catch {
      if (!controller.signal.aborted)
        warn("Could not load listings. Retry or use a file.");
    } finally {
      if (!controller.signal.aborted) wait(false);
    }
  }
  const results = useMemo(
    () =>
      items?.length && store ? compareListings(store.products, items) : [],
    [store, items],
  );
  if (!enabled) return null;
  const name =
    provider === "meta" ? "Meta catalog" : "Active TikTok Shop listings";
  return (
    <section aria-label={name}>
      <h3>{name}</h3>
      <p>
        {provider === "meta"
          ? "Reads the shared Meta catalog. It cannot confirm publication on Facebook or Instagram."
          : "Reads active products and their seller SKUs."}{" "}
        Compare identifiers and titles with your store. Price and stock checks
        require a file.
      </p>
      <div className={s.tools}>
        <button disabled={busy} onClick={scan}>
          {busy
            ? "Reading…"
            : provider === "meta"
              ? "Read Meta catalog"
              : "Read TikTok Shop listings"}
        </button>
        {items && <button onClick={() => show(null)}>Clear live data</button>}
      </div>
      {error && <p role="alert">{error}</p>}
      {items && (
        <p role="status">
          {items.length} channel IDs returned.{" "}
          {items.length === 0
            ? "No comparison performed."
            : store
              ? results.filter((r) => r.check !== "Matched").length +
                " differences across both sources. Check coverage before changing listings."
              : "Load store data above to compare."}
        </p>
      )}
      {!!results.length && (
        <>
          <label>
            <span>
              <input
                type="checkbox"
                checked={issues}
                onChange={(e) => only(e.target.checked)}
              />{" "}
              Show differences only
            </span>
          </label>
          <Grid
            key={String(issues) + store?.file}
            columns={["SKU or ID", "Store title", name, "Check"]}
            rows={results
              .filter((r) => !issues || r.check !== "Matched")
              .map((r) => () => [
                r.sku,
                r.store || "—",
                r.listed || "—",
                r.check,
              ])}
          />
        </>
      )}
      {!!items?.length && !store && (
        <Grid
          columns={["SKU or ID", name]}
          rows={items.map((r) => () => [r.sku, r.title || "Untitled"])}
        />
      )}
    </section>
  );
}

export function ChannelReport() {
  const [auditOnly, setAuditOnly] = useState(true);
  const [live, toggle] = useState(false);
  const [a, first] = useState<Feed | null>(null),
    [b, second] = useState<Feed | null>(null),
    [channel, select] = useState(channels[3]),
    [issues, only] = useState(true);
  const audit = useMemo(() => (b ? auditCatalog(b.products) : []), [b]);
  const rows = useMemo(
    () => (a && b ? compare(a.products, b.products) : []),
    [a, b],
  );
  return (
    <section className={s.panel}>
      <h2>Compare listings by SKU or ID</h2>
      <details><summary>Supported formats and limits</summary>
      <p>
        Upload just a channel export to check titles, prices and stock. Live
        catalog checks appear separately for configured merchant accounts.
      </p>
      <p>
        Compare a store with a channel export by shared SKU or ID. CSV, TSV,
        flat JSON or RSS/Atom product feeds · 5 MB and 25,000 rows per file. Use
        the same identifier in both exports. Public reads require browser access
        and cover up to 10 pages. No background sync.
      </p>
      <p>
        Columns: SKU, title, price, currency, availability. Use decimal points
        and ISO currency codes. Changing a currency clears that upload.
      </p>
      </details>
      <div className={s.tools}>
        <button
          onClick={() => {
            toggle(!live);
            first(null);
          }}
        >
          {live
            ? "Switch to file import"
            : "Use public store URL"}
        </button>
      </div>
      {live ? (
        <PublicStore set={first} />
      ) : (
        <FeedInput label="Store" update={first} />
      )}
      <label>
        Compare with
        <select
          value={channel}
          onChange={(e) => {
            select(e.target.value);
            second(null);
          }}
        >
          {channels.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      {["Facebook Shops", "Instagram Shopping", "TikTok Shop"].includes(
        channel,
      ) && (
        <ListingCheck
          key={"live-" + channel}
          provider={channel === "TikTok Shop" ? "tiktok" : "meta"}
          store={a}
        />
      )}
      <FeedInput key={channel} label={channel} update={second} />
      <p>
        {a?.file || "Waiting for store"} · {b?.file || "Waiting for channel"}
      </p>
      {b && (
        <details key={channel + b.file + Boolean(a)} open={!a}>
          <summary>
            {channel} · {audit.filter((r) => r.issues.length).length} of{" "}
            {audit.length} products to review
          </summary>
          <label>
            <span>
              <input
                type="checkbox"
                checked={auditOnly}
                onChange={(e) => setAuditOnly(e.target.checked)}
              />{" "}
              Show flagged products only
            </span>
          </label>
          <Grid
            key={String(auditOnly)}
            columns={["ID", channel, "Catalog checks"]}
            rows={audit
              .filter((r) => !auditOnly || r.issues.length)
              .map((r) => [
                r.id,
                describeProduct(r.product),
                r.issues.join(" · ") || "No issues detected",
              ])}
          />
        </details>
      )}
      {a && b && (
        <>
          <div className={s.tools}>
            <strong>
              {rows.filter((r) => r.left && r.right).length} matched IDs ·{" "}
              {rows.filter((r) => r.notes.length).length} to review
            </strong>
            <label>
              <input
                type="checkbox"
                checked={issues}
                onChange={(e) => only(e.target.checked)}
              />{" "}
              Show issues only
            </label>
          </div>
          <Grid
            key={a.file + b.file + issues}
            columns={["ID", "Store", channel, "Checks"]}
            rows={rows
              .filter((r) => !issues || r.notes.length)
              .map((r) => [
                r.id,
                describeProduct(r.left),
                describeProduct(r.right),
                r.notes.join(" · ") || "Matched",
              ])}
          />
        </>
      )}
    </section>
  );
}
