"use client";
import { call as metaRequest } from "./MetaCatalog";
import { BrandRadar, Writer } from "./Intelligence";
import {KeywordNav} from "./KeywordTable";
import InfoTip from "./InfoTip";
import { ConnectionNotice, DiscoverGrant, SearchGrant, useConnections } from "./Connections";
import Grid from "./DataTable";
import { Performance, type Source } from "./Organic";
import { useScope } from "./Scope";
import { range } from "../lib/trends";
import { matches } from "../lib/workspace";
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
import { KeywordLibrary, ListCache } from "./KeywordLibrary";
import { AdsPlanner } from "./AdsPlanner";
import s from "./Reports.module.css";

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
function PropertyGuide({ empty }: { empty: boolean }) {
  return (
    <details className="propertyGuide" open={empty}>
      <summary>
        {empty
          ? "No verified sites available · Add a site to Search Console"
          : "How to add a site to Search Console"}
      </summary>
      <ol>
        <li>
          Open{" "}
          <a
            href="https://search.google.com/search-console/welcome"
            target="_blank"
            rel="noreferrer"
          >
            Search Console ↗
          </a>{" "}
          with the same Google account. Choose <b>Add property</b> in the site
          menu.
        </li>
        <li>
          Choose <b>Domain</b> for all subdomains and protocols, or{" "}
          <b>URL prefix</b> for an exact address such as https://example.com/.
        </li>
        <li>
          Verify a domain with the DNS record Google provides. For a URL prefix,
          use an available method such as an HTML tag.{" "}
          <a
            href="https://support.google.com/webmasters/answer/34592"
            target="_blank"
            rel="noreferrer"
          >
            Verification guide ↗
          </a>
        </li>
        <li>
          Return to Shopes and choose{" "}
          <b>{empty ? "Refresh sites" : "Show my sites"}</b>. If someone else
          manages the site, ask them to grant your Google account access.
        </li>
      </ol>
    </details>
  );
}

export function QueryReport({ dashboard = false }: { dashboard?: boolean }) {
  const { state } = useScope();
  const { days, country, start, end, project, hash } = state;
  const [snapshot, store] = useState<Source | null>(null);
  function clearDetails() {
    store(null);
  }
  const [local, setLocal] = useState("organic");
  useEffect(() => {
    if (hash === "brand" || hash === "ai") setLocal("organic");
  }, [hash]);
  const panel =
    hash === "brand" || hash === "ai"
      ? hash
      : dashboard
        ? local
        : hash === "ads"
          ? "discover"
          : hash === "library" || hash === "discover"
            ? hash
            : "organic";
  const [research, explore] = useState<string[]>();
  const [opened, remember] = useState(false);
  const inView =
    !dashboard ||
    ["overview", "search", "explorer", "rank", "", "brand", "ai"].includes(
      hash,
    );
  const { status, error: connectionError } = useConnections(
    state.ready && inView && panel !== "ai" && (panel !== "library" || opened),
  );
  const [sites, setSites] = useState<string[]>([]),
    [site, select] = useState("");
  const token = useRef("");
  const [sitesState, setSitesState] = useState<
    "idle" | "loading" | "ready" | "empty" | "failed"
  >("idle");
  const [revision, refresh] = useState(0);
  const [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [seed, term] = useState("");
  const [rows, show] = useState<ReturnType<typeof queries>>([]),
    [source, describe] = useState(""),
    [filter, search] = useState("");
  const generation = useRef(0);
  const [openedReport, markOpened] = useState("");
  useEffect(() => {
    if (!source) markOpened("");
    else if (panel === "organic") markOpened(source);
  }, [panel, source]);
  function reset() {
    generation.current++;
    clearDetails();
    token.current = "";
    setSitesState("idle");
    term("");
    setSites([]);
    select("");
    show([]);
    describe("");
    warn("");
    wait(false);
  }
  const visible =
    state.ready && inView && (panel === "organic" || panel === "brand");
  function refreshSites() {
    reset();
    refresh((v) => v + 1);
  }
  useEffect(() => {
    function invalidate(e: Event) {
      if ((e as CustomEvent).detail === "search") reset();
    }
    window.addEventListener("connections:update", invalidate);
    return () => window.removeEventListener("connections:update", invalidate);
  }, []);
  useEffect(() => {
    if (!status || !state.ready) return;
    if (!status.search) {
      if (source.startsWith("Local export")) return;
      reset();
      return;
    }
    if (
      !visible ||
      token.current ||
      sitesState === "empty" ||
      source.startsWith("Local export")
    )
      return;
    setSitesState("loading");
    const id = ++generation.current;
    wait(true);
    properties("stored")
      .then(async (list) => {
        if (id !== generation.current) return;
        setSitesState(list.length ? "ready" : "empty");
        if (!list.length) return;
        setSites(list);
        token.current = "stored";
        const choice = state.domain
          ? list.find((x) => matches(state.domain, x))
          : list[0];
        if (!choice) {
          warn(
            "No access to this domain. Select a verified property.",
          );
          return;
        }
        select(choice);
        await run(choice, days, "");
      })
      .catch((e) => {
        if (id === generation.current) {
          setSitesState("failed");
          warn(e.message);
        }
      })
      .finally(() => {
        if (id === generation.current) wait(false);
      });
  }, [status, visible, state.ready, revision]);
  async function run(
    property = site,
    windowDays = days,
    phrase = seed.trim(),
    market = country,
  ) {
    if (!property || !token.current) return;
    const attempt = ++generation.current;
    wait(true);
    warn("");
    clearDetails();
    show([]);
    describe("");
    search("");
    try {
      const period = range(windowDays, start, end);
      const report = await performanceReport(
        token.current,
        property,
        windowDays,
        phrase,
        market,
        { startDate: period.startDate, endDate: period.endDate },
      );
      if (attempt !== generation.current) return;
      store({ ...period, site: property, country: market, phrase });
      show(report.rows);
      describe(
        [
          "Organic Search",
          property,
          market,
          report.startDate + " – " + report.endDate,
          phrase,
        ]
          .filter(Boolean)
          .join(" · "),
      );
    } catch (e) {
      if (attempt === generation.current)
        warn(e instanceof Error ? e.message : String(e));
    } finally {
      if (attempt === generation.current) wait(false);
    }
  }
  const selection = [days, start, end, country, state.domain].join("|");
  const seen = useRef(selection);
  useEffect(() => {
    if (!visible || seen.current === selection || busy) return;
    seen.current = selection;
    if (!token.current) return;
    const next = sites.find((x) => state.domain && matches(state.domain, x));
    if (state.domain && !next) {
      select("");
      show([]);
      describe("");
      store(null);
      warn(
        "No matching property. Choose a site or use the setup guide.",
      );
      return;
    }
    if (next) select(next);
    if (days || (start && end)) void run(next || site);
    else {
      describe("");
      store(null);
    }
  }, [selection, busy, visible]);
  useEffect(() => {
    if (panel === "discover") remember(true);
  }, [panel]);
  const [draft,write]=useState<{keyword:string,notes?:string}>();
  function choose(tab: string) {
    if (tab === "brand" || tab === "ai") {
      location.hash = tab;
      return;
    }
    if (dashboard) {
      setLocal(tab);
      if (hash === "brand" || hash === "ai") location.hash = "search";
    } else location.hash = tab;
  }
  return (
    <>
      <div className="line tabs">
        {["organic", "discover", "library", "brand", "ai"].map((tab, i) => (
          <button
            key={tab}
            aria-pressed={panel === tab}
            onClick={() => choose(tab)}
          >
            {
              [
                "Organic search",
                "Shopes Discover",
                "Keyword Library",
                "Brand Radar",
                "Generative AI",
              ][i]
            }
          </button>
        ))}
      </div>
      <ListCache>
      <KeywordNav.Provider value={{connected:!!status?.ads,checking:!status&&!connectionError,error:connectionError,write:(keyword,notes)=>{write({keyword,notes});choose("ai");window.scrollTo(0,0)},research:keyword=>{explore([keyword]);choose("discover");window.scrollTo(0,0)}}}>
        {panel === "library" && (
          <KeywordLibrary
            key={project?.id}
            reuse={(keys) => {
              explore(keys);
              choose("discover");
            }}
          />
        )}
        <div hidden={panel !== "discover"}>
          {(opened || panel === "discover") &&
            (status?.ads ? (
              <AdsPlanner research={research} />
            ) : (
              <div className="paper">
                {status?<DiscoverGrant/>:connectionError?<ConnectionNotice error={connectionError}/>:<span>Checking access…</span>}
              </div>
            ))}
        </div>

      <div hidden={panel !== "ai"}>
        <Writer key={project?.id || "no-project"} rows={rows} seed={draft}/>
      </div>
      <section
        hidden={panel !== "organic" && panel !== "brand"}
        className={s.panel}
      >
        <div className="line">
          <h2>Search performance</h2>
          <span className="push" />
          {status?.search && (
            <button type="button" disabled={busy} onClick={refreshSites}>
              Refresh sites
            </button>
          )}
          <a href="/dashboard#integrations">Manage connection</a>
        </div>
        {connectionError && <ConnectionNotice error={connectionError} />}
        {!status && !connectionError && !source && (
          <p role="status">Checking site access…</p>
        )}
        {visible &&
          status &&
          !source &&
          (!status.search ||
            /expired|grant read-only|reconnect/i.test(error)) && (
            <SearchGrant renew={status.search} />
          )}
        {status &&
          !source &&
          (!status.search ||
            sitesState === "empty" ||
            (sites.length > 0 && !site)) && (
            <PropertyGuide key={sitesState} empty={sitesState === "empty"} />
          )}
        <div className={s.tools}>
          {!dashboard && !site && (
            <Upload
              label="Import query data"
              disabled={busy}
              load={(data, name) => {
                const q = queries(data);
                reset();
                show(q);
                describe("Local export · " + name);
              }}
            />
          )}
          {!site && source && (
            <button disabled={busy} onClick={refreshSites}>
              Clear import
            </button>
          )}
        </div>
        {!!sites.length && (
          <div className={s.tools}>
            <label>
              Websites · {sites.length}
              <select
                aria-label="Verified websites"
                value={site}
                disabled={busy}
                onChange={(e) => {
                  select(e.target.value);
                  void run(e.target.value);
                }}
              >
                {!site && (
                  <option value="" disabled>
                    Select a property
                  </option>
                )}
                {sites.map((v) => (
                  <option key={v} value={v}>
                    {v.startsWith("sc-domain:") ? v.slice(10) + " · Domain" : v}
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
            <button disabled={busy || !site} onClick={() => run()}>
              Load queries
            </button>
          </div>
        )}
        {busy && <p role="status">Loading search data…</p>}
        {error && <p role="alert">{error}</p>}
        {source && (
          <>
            <p>
              {source}
              {snapshot
                ? " · Up to 25,000 queries. Some searches may be omitted."
                : ""}
            </p>
            <div hidden={panel !== "organic"}>
              {(panel === "organic" || openedReport === source) && (
                <Performance
                  key={source}
                  report={snapshot}
                  rows={rows}
                  access={() => token.current}
                />
              )}
            </div>
          </>
        )}
      </section>
      <div hidden={panel !== "brand"}>
        <BrandRadar
          key={project?.id || "none"}
          project={project?.name || ""}
          rows={panel === "brand" ? rows : []}
          loaded={!!source}
        />
      </div>
      </KeywordNav.Provider></ListCache>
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
      <h2 id="checker">Backlink checker</h2>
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
type Preview = {
  rows: Row[];
  found: number;
  missing: number;
  duplicates: number;
  limited: boolean;
  platform?: { origin: string; platform: string };
};
function PublicStore({ set }: { set: (data: Feed | null) => void }) {
  const [url, edit] = useState(""),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [preview, show] = useState<Preview>(),
    [count, total] = useState(0);
  const task = useRef<AbortController | null>(null);
  const cached = useRef<
    { address: string; time: number; result: Preview } | undefined
  >(undefined);
  useEffect(() => () => task.current?.abort(), []);
  async function read(full = false) {
    if (task.current) return;
    const address = httpUrl(
      url.trim().includes("://") ? url.trim() : "https://" + url.trim(),
    );
    if (!address || new URL(address).search) {
      warn("Enter a public website or product URL without query parameters.");
      return;
    }
    const controller = new AbortController();
    task.current = controller;
    wait(true);
    warn("");
    try {
      if (full && preview?.platform) {
        const rows = await storefront(
          preview.platform.origin,
          preview.platform.platform,
          controller.signal,
        );
        controller.signal.throwIfAborted();
        set({
          products: catalog(rows),
          file: preview.platform.platform + " · " + rows.length + " products",
        });
        total(rows.length);
        return;
      }
      let data: Preview;
      if (
        cached.current?.address === address &&
        Date.now() - cached.current.time < 120000
      )
        data = cached.current.result;
      else {
        const r = await fetch("/api/audit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "catalog", url: address }),
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(25000),
          ]),
        });
        const response = await r.json();
        if (!r.ok) throw Error(response.error || "Could not read this page.");
        data = response;
        cached.current = { address, time: Date.now(), result: data };
      }
      controller.signal.throwIfAborted();
      show(data);
      total(data.rows.length);
      set(
        data.rows.length
          ? {
              products: catalog(data.rows),
              file:
                new URL(address).hostname +
                " · " +
                data.rows.length +
                " on this page",
            }
          : null,
      );
    } catch (e) {
      if (!controller.signal.aborted)
        warn(
          full
            ? "The store did not provide its full catalog. Page results are unchanged."
            : e instanceof Error && !(e instanceof TypeError)
              ? e.message
              : "Could not read this website. Check the address or try a direct product page.",
        );
    } finally {
      task.current = null;
      if (!controller.signal.aborted) wait(false);
    }
  }
  return (
    <>
      <form
        className={s.tools}
        onSubmit={(e) => {
          e.preventDefault();
          void read();
        }}
      >
        <label style={{ flex: "1 1 230px", minWidth: 0 }}>
          Website or product URL
          <input
            type="text"
            inputMode="url"
            placeholder="example.com or a product link"
            maxLength={2048}
            disabled={busy}
            required
            value={url}
            onChange={(e) => {
              edit(e.target.value);
              set(null);
              warn("");
              show(undefined);
              total(0);
            }}
          />
        </label>
        <button type="submit" disabled={busy || !url.trim()}>
          {busy ? "Reading…" : "Read public catalog"}
        </button>
        <InfoTip title="Website coverage">
          <p>
            Works with custom websites and any CMS. Reads up to 100 unique
            products from this page’s public Product JSON-LD. Comparison
            requires matching SKUs, product IDs or GTINs.
          </p>
          <p>
            On supported stores you can request more listings separately. A
            public API may restrict access.
          </p>
        </InfoTip>
      </form>
      {error && <p role="alert">{error}</p>}
      {preview && (
        <div role="status">
          {preview.platform && (
            <div className="line">
              <strong>{preview.platform.platform} detected</strong>
              <button
                type="button"
                disabled={busy}
                onClick={() => void read(true)}
              >
                Read store API
              </button>
            </div>
          )}
          {count > 0 ? (
            <p>{count} products ready to compare.</p>
          ) : (
            <p>
              {preview.found
                ? "Products found, but no shared SKU, GTIN or product ID is available."
                : "No structured product listings found on this page. Try a direct product URL."}{" "}
              <a
                href={"/audit?mode=page&url=" + encodeURIComponent(url.trim())}
              >
                Open page audit →
              </a>
            </p>
          )}
          {preview.limited && (
            <p>Showing the first 100 unique products on this page.</p>
          )}
          {!!(preview.missing + preview.duplicates) && (
            <p>
              Skipped on this page · {preview.missing} missing identifiers ·{" "}
              {preview.duplicates} duplicate IDs
            </p>
          )}
        </div>
      )}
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

function ConnectedCatalog({ update }: { update: (feed: Feed | null) => void }) {
  const [busy, setBusy] = useState(false),
    [note, setNote] = useState("");
  const [options, list] = useState<{ id: string; name: string }[]>([]),
    [choice, choose] = useState("");
  const business = useRef(""),
    active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  async function load() {
    const ctrl = new AbortController();
    active.current = ctrl;
    setBusy(true);
    update(null);
    setNote("");
    try {
      let id = choice;
      if (!options.length) {
        const data = await metaRequest("discover", "", "", ctrl.signal);
        ctrl.signal.throwIfAborted();
        const catalogs = data.match?.catalogs;
        if (!catalogs?.length)
          throw Error("No catalogs available. Review access in Meta catalog.");
        list(catalogs);
        business.current = data.match.id;
        id = data.preferred || (catalogs.length === 1 ? catalogs[0].id : "");
        choose(id);
        if (!id) return;
      }
      const data = await metaRequest("scan", business.current, id, ctrl.signal);
      ctrl.signal.throwIfAborted();
      if (!data.rows?.length)
        throw Error("No products returned for this catalog.");
      update({
        products: catalog(data.rows),
        file: "Meta · " + id + " · " + data.rows.length + " products",
      });
      setNote(
        "Only returned items are compared. Channel publication is not verified.",
      );
    } catch (e) {
      if (!ctrl.signal.aborted)
        setNote(
          e instanceof Error && e.message
            ? e.message
            : "Check your Meta connection.",
        );
    } finally {
      if (!ctrl.signal.aborted) setBusy(false);
    }
  }
  return (
    <div>
      <div className={s.tools}>
        {!!options.length && (
          <select
            aria-label="Meta catalog"
            disabled={busy}
            value={choice}
            onChange={(e) => {
              choose(e.target.value);
              update(null);
              setNote("");
            }}
          >
            <option value="">Select catalog</option>
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.id}
              </option>
            ))}
          </select>
        )}
        <button disabled={busy || (!!options.length && !choice)} onClick={load}>
          {busy
            ? "Loading…"
            : options.length
              ? "Read catalog"
              : "Use connected catalog"}
        </button>
        <a href="/dashboard#meta">Meta catalog ↗</a>
      </div>
      <p role="status">{note}</p>
    </div>
  );
}

export function ChannelReport() {
  const [auditOnly, setAuditOnly] = useState(true);
  const [live, toggle] = useState(true);
  const [a, first] = useState<Feed | null>(null),
    [b, second] = useState<Feed | null>(null),
    [channel, select] = useState(channels[4]),
    [issues, only] = useState(true);
  const audit = useMemo(() => (b ? auditCatalog(b.products) : []), [b]);
  const rows = useMemo(
    () => (a && b ? compare(a.products, b.products) : []),
    [a, b],
  );
  return (
    <section className={s.panel}>
      <h2>
        Channel Sync Audit{" "}
        <InfoTip title="Supported formats and limits">
          <p>
            Use CSV, TSV, flat JSON or RSS/Atom feeds. Each file can contain up
            to 25,000 rows and 5 MB.
          </p>
          <p>
            Match listings using the same SKU or ID. Include title, price,
            currency and availability. Use decimal points and ISO currency
            codes. Changing currency clears the upload.
          </p>
          <p>
            Optional store API reads cover up to 10 pages. There is no
            background sync.
          </p>
        </InfoTip>
      </h2>
      <p>
        Match your store and sales channel by shared SKU or ID to check price,
        stock and title differences.
      </p>
      <h3>1. Your store</h3>
      <div className={s.tools}>
        <button
          onClick={() => {
            toggle(!live);
            first(null);
          }}
        >
          {live ? "Switch to file import" : "Use public store URL"}
        </button>
      </div>
      {live ? (
        <PublicStore set={first} />
      ) : (
        <FeedInput label="Store" update={first} />
      )}
      {live && a && (
        <Grid
          name="public-products"
          columns={["SKU or ID", "Product", "Price", "Availability"]}
          rows={[...a.products].map(([id, p]) => [
            id,
            p.title || "N/A",
            p.price ? p.price.amount + " " + p.price.code : "N/A",
            p.stock === null ? "N/A" : p.stock ? "In stock" : "Out of stock",
          ])}
        />
      )}
      <label>
        2. Your sales channel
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
      {["Facebook Shops", "Instagram Shopping"].includes(channel) ? (
        <MetaMethod key={channel} update={second} channel={channel} store={a} />
      ) : (
        <>
          {channel === "TikTok Shop" && (
            <ListingCheck provider="tiktok" store={a} />
          )}
          <FeedInput key={channel} label={channel} update={second} />
        </>
      )}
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

function MetaMethod({
  update,
  channel,
  store,
}: {
  update: (feed: Feed | null) => void;
  channel: string;
  store: Feed | null;
}) {
  const [mode, setMode] = useState("connected");
  return (
    <>
      <label>
        Catalog source
        <select
          value={mode}
          onChange={(e) => {
            update(null);
            setMode(e.target.value);
          }}
        >
          <option value="connected">Connected Meta catalog</option>
          <option value="file">Upload export</option>
          <option value="server">Server connection</option>
        </select>
      </label>
      {mode === "connected" ? (
        <ConnectedCatalog update={update} />
      ) : mode === "file" ? (
        <FeedInput label={channel} update={update} />
      ) : (
        <ListingCheck provider="meta" store={store} />
      )}
    </>
  );
}
