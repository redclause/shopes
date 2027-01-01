"use client";
import { useRef, useState, useEffect } from "react";
import {
  adsScope,
  markets,
  languages,
  planRequest,
  type Plan,
  type PlanInput,
} from "../lib/ads-planner";
import s from "./Reports.module.css";

type Authorize = (scope: string, done: (token?: string) => void) => void;
export function AdsPlanner({ authorize }: { authorize: Authorize }) {
  const [accounts, setAccounts] = useState<
    { customer: string; manager: string; name: string }[]
  >([]);
  const [partial, setPartial] = useState(false);
  const token = useRef("");
  const current = useRef(0);
  const [connected, connect] = useState(false),
    [busy, wait] = useState(false),
    [error, warn] = useState("");
  const [filter, search] = useState(""),
    [order, sort] = useState("volume");
  const [plan, show] = useState<Plan | null>(null),
    [chosen, pick] = useState<string[]>([]);
  const [input, edit] = useState<PlanInput>({
    customer: "",
    manager: "",
    seed: "",
    url: "",
    market: "2840",
    language: "1000",
  });
  useEffect(
    () => () => {
      current.current++;
      token.current = "";
    },
    [],
  );
  function clear() {
    current.current++;
    token.current = "";
    connect(false);
    setAccounts([]);
    setPartial(false);
    wait(false);
    warn("");
    show(null);
    search("");
    pick([]);
    edit((old) => ({ ...old, customer: "", manager: "", url: "", seed: "" }));
  }
  function change(key: keyof PlanInput, value: string) {
    edit((old) => ({ ...old, [key]: value }));
    show(null);
    search("");
    pick([]);
    warn("");
  }
  function consent() {
    const id = ++current.current;
    wait(true);
    warn("");
    authorize(adsScope, async (access) => {
      if (id !== current.current) return;
      wait(false);
      if (!access) {
        warn("Google Ads permission was not granted.");
        return;
      }
      wait(true);
      try {
        const response = await fetch("/api/ads-plan", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + access,
          },
          body: JSON.stringify({ action: "accounts" }),
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(25000),
        });
        const data = await response.json();
        if (id !== current.current) return;
        if (!response.ok || !data.accounts?.length) {
          warn(data.message || "No advertisers found.");
          return;
        }
        token.current = access;
        setAccounts(data.accounts);
        setPartial(data.incomplete);
        const selected = data.accounts.length === 1 ? data.accounts[0] : null;
        edit((old) => ({
          ...old,
          customer: selected?.customer || "",
          manager: selected?.manager || "",
        }));
        connect(true);
      } catch {
        if (id === current.current)
          warn("Unable to list advertisers. Reconnect Google Ads.");
      } finally {
        if (id === current.current) wait(false);
      }
    });
  }
  async function run() {
    const id = ++current.current;
    warn("");
    show(null);
    search("");
    pick([]);
    try {
      planRequest(input);
    } catch (e) {
      warn(e instanceof Error ? e.message : "Check your entries.");
      return;
    }
    wait(true);
    try {
      const res = await fetch("/api/ads-plan", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token.current,
        },
        body: JSON.stringify(input),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(25000),
      });
      const data = await res.json();
      if (id !== current.current) return;
      if (res.status === 401) {
        token.current = "";
        connect(false);
      }
      if (!res.ok) {
        warn(data.message || "Check Google Ads access.");
        return;
      }
      show(data);
    } catch {
      if (id === current.current) warn("Unable to load ideas. Try again.");
    } finally {
      if (id === current.current) wait(false);
    }
  }
  const ideas = (plan?.rows || [])
    .filter((r) =>
      r.keyword.toLowerCase().includes(filter.trim().toLowerCase()),
    )
    .sort((a, b) =>
      order === "name"
        ? a.keyword.localeCompare(b.keyword)
        : order === "cpc"
          ? (b.cpc ?? -1) - (a.cpc ?? -1)
          : (b.volume ?? -1) - (a.volume ?? -1),
    );
  const price = (value: number | null) =>
    value === null
      ? "N/A"
      : value.toLocaleString("en-US", { maximumFractionDigits: 6 });
  return (
    <section className={s.panel}>
      <h2>Plan a Google Search campaign</h2>
      <p>
        Find keyword ideas for an advertiser account, even before your store
        appears in Search Console. Google requests permission to manage ads.
        Shopes uses the token on its server to list accessible advertisers and
        check currency and request keyword ideas. This tool cannot create ads or
        change budgets.
      </p>
      <div className={s.tools}>
        {!connected && (
          <button disabled={busy} onClick={consent}>
            Connect Google Ads
          </button>
        )}
        {(connected || busy) && (
          <button onClick={clear}>Clear Ads session</button>
        )}
      </div>
      {connected && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run();
          }}
        >
          <fieldset
            disabled={busy}
            style={{ border: 0, padding: 0, minWidth: 0 }}
          >
            <div className={s.tools}>
              {accounts.length > 1 ? (
                <label>
                  Advertiser account
                  <select
                    required
                    value={input.customer}
                    onChange={(e) => {
                      const a = accounts.find(
                        (x) => x.customer === e.target.value,
                      );
                      change("customer", a?.customer || "");
                      change("manager", a?.manager || "");
                    }}
                  >
                    <option value="">Choose an advertiser</option>
                    {accounts.map((a) => (
                      <option key={a.customer} value={a.customer}>
                        {a.name} · …{a.customer.slice(-4)}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <span>
                  {accounts[0]?.name} · …{input.customer.slice(-4)}
                </span>
              )}
              {partial && <p>Some accounts could not be listed.</p>}
              <label>
                Target country
                <select
                  value={input.market}
                  onChange={(e) => change("market", e.target.value)}
                >
                  {Object.entries(markets).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Ad language
                <select
                  value={input.language}
                  onChange={(e) => change("language", e.target.value)}
                >
                  {Object.entries(languages).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Products or services (up to 20, comma separated)
              <input
                value={input.seed}
                maxLength={1800}
                onChange={(e) => change("seed", e.target.value)}
              />
            </label>
            <label>
              Public landing page (optional with phrases)
              <input
                type="url"
                placeholder="https://store.example/shoes"
                value={input.url}
                maxLength={2048}
                onChange={(e) => change("url", e.target.value)}
              />
            </label>
            <p>
              Only submit public product information. Leave out customer details
              and tracking parameters.
            </p>
            <button>Find campaign keywords</button>
          </fieldset>
        </form>
      )}
      {busy && <p role="status">Waiting for Google Ads…</p>}
      {error && <p role="alert">{error}</p>}
      {plan && (
        <>
          <p>
            Google Ads · {plan.checkedAt} · Google Search · up to 100 ideas.
            Monthly searches are estimates. Competition refers to advertisers.
            Top-of-page bids are historical estimates in {plan.currency}.
          </p>
          {!plan.rows.length ? (
            <p>Google returned no ideas. Try another phrase or market.</p>
          ) : (
            <>
              <div className={s.tools}>
                <label>
                  Filter ideas
                  <input
                    type="search"
                    value={filter}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
                <label>
                  Sort by
                  <select value={order} onChange={(e) => sort(e.target.value)}>
                    <option value="volume">Monthly searches</option>
                    <option value="cpc">Average CPC</option>
                    <option value="name">Keyword</option>
                  </select>
                </label>
                <span>{ideas.length} ideas</span>
              </div>
              <div className={s.scroll}>
                <table>
                  <thead>
                    <tr>
                      {[
                        "Add",
                        "Keyword",
                        "Avg. monthly searches",
                        "Ad competition",
                        "Avg. CPC (" + plan.currency + ")",
                        "Low bid",
                        "High bid",
                        "Monthly history",
                      ].map((label) => (
                        <th key={label}>{label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {ideas.map((r) => (
                      <tr key={r.keyword}>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={"Select " + r.keyword}
                            checked={chosen.includes(r.keyword)}
                            onChange={(e) =>
                              pick(
                                e.target.checked
                                  ? [...chosen, r.keyword]
                                  : chosen.filter((k) => k !== r.keyword),
                              )
                            }
                          />
                        </td>
                        <td>{r.keyword}</td>
                        <td>{r.volume ?? "N/A"}</td>
                        <td>{r.competition ?? "N/A"}</td>
                        <td>{price(r.cpc)}</td>
                        <td>{price(r.low)}</td>
                        <td>{price(r.high)}</td>
                        <td>
                          {r.history.length ? (
                            <details>
                              <summary>View months</summary>
                              {r.history.map((h) => (
                                <p key={h.date}>
                                  {h.date} · {h.searches ?? "N/A"}
                                </p>
                              ))}
                            </details>
                          ) : (
                            "N/A"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {chosen.length > 0 && (
                <label>
                  Campaign shortlist ({chosen.length})
                  <textarea
                    readOnly
                    onFocus={(e) => e.target.select()}
                    value={chosen.join("\n")}
                  />
                </label>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
