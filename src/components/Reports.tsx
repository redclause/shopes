"use client";
import { useState, useRef, useMemo, useEffect, type ReactNode } from "react";
import {
  catalog,
  compare,
  links,
  queries,
  readRows,
  httpUrl,
  type Row,
} from "../lib/store-reports";
import { properties, performanceReport, scope } from "../lib/search-console";
import { storefront } from "../lib/storefront";
import {AdsPlanner} from "./AdsPlanner"
import s from "./Reports.module.css";

function Grid({ columns, rows }: { columns: string[]; rows: ReactNode[][] }) {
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
                {r.map((v, j) => (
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
    callback: (value: { access_token?: string }) => void;
    error_callback: () => void;
  }) => { requestAccessToken: () => void };
};
function googleAuth(): GoogleOAuth | undefined {
  return (
    window as unknown as { google?: { accounts?: { oauth2?: GoogleOAuth } } }
  ).google?.accounts?.oauth2;
}
export function QueryReport({ dashboard = false }: { dashboard?: boolean }) {
  const [ads,enableAds]=useState(false)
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
        enableAds(adsPlanner===true);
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
    token.current = "";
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
          include_granted_scopes: false,
          error_callback: fail,
          callback: async (result) => {
            if (!result.access_token) return fail();
            try {
              const list = await properties(result.access_token);
              if (!list.length)
                throw Error("No accessible Search Console properties.");
              token.current = result.access_token;
              setSites(list);
              select(list[0]);
              await run(list[0]);
            } catch (e) {
              warn(String(e));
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
  async function run(property = site, windowDays = days) {
    wait(true);
    warn("");
    show([]);
    describe("");
    search("");
    try {
      const report = await performanceReport(
        token.current,
        property,
        windowDays,
        seed.trim(),
      );
      show(report.rows);
      describe(
        [
          "Google Search Console",
          property,
          report.startDate + " – " + report.endDate,
          seed.trim(),
          new Date().toISOString(),
        ]
          .filter(Boolean)
          .join(" · "),
      );
    } catch (e) {
      warn(String(e));
    } finally {
      wait(false);
    }
  }
  const visible = useMemo(
    () =>
      rows.filter((r) =>
        r.query.toLowerCase().includes(filter.trim().toLowerCase()),
      ),
    [rows, filter],
  );
  return (
    <>
    {ads && id && <AdsPlanner authorize={(requested,done)=>{
      try{
        const oauth=googleAuth()
        if(!oauth)return done()
        oauth.initTokenClient({client_id:id,scope:requested,include_granted_scopes:false,error_callback:()=>done(),callback:result=>done(result.access_token)}).requestAccessToken()
      }catch{done()}
    }}/>}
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
          {!rows.length && (
            <p>
              No queries returned. Check the selected site, period and query
              filter.
            </p>
          )}
          <label>
            Filter loaded queries
            <input value={filter} onChange={(e) => search(e.target.value)} />
          </label>
          <Grid
            key={source + filter}
            columns={[
              "Search query",
              "Clicks",
              "Impressions",
              "CTR",
              "Avg. position",
            ]}
            rows={visible.map((r) => [
              r.query,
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
            rows={visible.map((r) => {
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
export function ChannelReport() {
  const [live, toggle] = useState(false);
  const [a, first] = useState<Feed | null>(null),
    [b, second] = useState<Feed | null>(null),
    [channel, select] = useState(channels[3]),
    [issues, only] = useState(true);
  const rows = useMemo(
    () => (a && b ? compare(a.products, b.products) : []),
    [a, b],
  );
  return (
    <section className={s.panel}>
      <h2>Compare sales channels</h2>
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
      <div className={s.tools}>
        <button
          onClick={() => {
            toggle(!live);
            first(null);
          }}
        >
          {live
            ? "Switch to file import"
            : "Connect public Shopify or WooCommerce store"}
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
      <FeedInput key={channel} label={channel} update={second} />
      <p>
        {a?.file || "Waiting for store"} · {b?.file || "Waiting for channel"}
      </p>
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
