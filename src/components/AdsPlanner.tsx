"use client";
import { useRef, useState, useEffect } from "react";
import {
  markets,
  languages,
  planRequest,
  type Plan,
  type PlanInput,
} from "../lib/ads-planner";
import DataTable from "./DataTable";
import s from "./Reports.module.css";

export function AdsPlanner() {
  const [accounts, setAccounts] = useState<
    { customer: string; manager: string; name: string }[]
  >([]);
  const [partial, setPartial] = useState(false);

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
    },
    [],
  );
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
    void (async () => {
      try {
        const response = await fetch("/api/ads-plan", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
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
          warn("Unable to list advertisers. Reconnect advertiser.");
      } finally {
        if (id === current.current) wait(false);
      }
    })();
  }
  useEffect(() => {
    consent();
  }, []);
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
        },
        body: JSON.stringify(input),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(25000),
      });
      const data = await res.json();
      if (id !== current.current) return;
      if (res.status === 401) {
        connect(false);
      }
      if (!res.ok) {
        warn(data.message || "Check advertiser access.");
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
      <div className="line">
        <h2>Campaign keyword planner</h2>
        <span className="push" />
        <a href="/dashboard#integrations">Manage connection</a>
      </div>
      {!connected && !busy && <button onClick={consent}>Retry</button>}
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
      {busy && <p role="status">Waiting for advertiser…</p>}
      {error && <p role="alert">{error}</p>}
      {plan && (
        <>
          <p>
            {plan.checkedAt} · Campaign estimates · up to 100 ideas. Monthly
            searches are estimates. Competition refers to advertisers.
            Top-of-page bids are historical estimates in {plan.currency}.
          </p>
          {!plan.rows.length ? (
            <p>No ideas returned. Try another phrase or market.</p>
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
              <DataTable
                name="campaign-ideas"
                columns={[
                  "Keyword",
                  "Add",
                  "Monthly volume",
                  "Ad competition",
                  "CPC (" + plan.currency + ")",
                  "Low bid",
                  "High bid",
                  "Monthly history",
                ]}
                rows={ideas.map((r) => [
                  r.keyword,
                  <input
                    key="add"
                    type="checkbox"
                    aria-label={"Add " + r.keyword}
                    checked={chosen.includes(r.keyword)}
                    onChange={(e) =>
                      pick(
                        e.target.checked
                          ? [...chosen, r.keyword]
                          : chosen.filter((k) => k !== r.keyword),
                      )
                    }
                  />,
                  r.volume ?? "N/A",
                  r.competition ?? "N/A",
                  price(r.cpc),
                  price(r.low),
                  price(r.high),
                  r.history.length ? (
                    <details key="history">
                      <summary>By month</summary>
                      {r.history.map((h) => (
                        <p key={h.date}>
                          {h.date} · {h.searches ?? "N/A"}
                        </p>
                      ))}
                    </details>
                  ) : (
                    "N/A"
                  ),
                ])}
              />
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
