"use client";
import { useRef, useState, useEffect } from "react";
import {
  markets,
  languages,
  planRequest,
  type Plan,
  type PlanInput,
} from "../lib/ads-planner";
import DiscoverResults from "./DiscoverResults";
import s from "./Reports.module.css";

export function AdsPlanner({ research }: { research?: string[] }) {
  const [accounts, setAccounts] = useState<
    { customer: string; manager: string; name: string }[]
  >([]);
  const [partial, setPartial] = useState(false);

  const current = useRef(0);
  const [connected, connect] = useState(false),
    [busy, wait] = useState(false),
    [error, warn] = useState("");
  const [plan, show] = useState<Plan | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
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
  useEffect(() => {
    if (!research) return;
    edit((old) => ({ ...old, seed: research.join("\n"), url: "" }));
    show(null);
  }, [research]);
  function change(key: Exclude<keyof PlanInput,"extraMarkets">, value: string) {
    edit((old) => ({ ...old, [key]: value,...(key==="market"?{extraMarkets:old.extraMarkets?.filter(m=>m!==value)}:{}) }));
    show(null);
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
          warn(data.message || "No eligible accounts found.");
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
          warn("Unable to load accounts. Please retry.");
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
        warn(data.message || "Check account access.");
        return;
      }
      show(data);
    } catch {
      if (id === current.current) warn("Unable to load ideas. Try again.");
    } finally {
      if (id === current.current) wait(false);
    }
  }
  return (
    <section className={s.panel}>
      <div className="line">
        <h2>Shopes Discover</h2>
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
            className="kwSearch"
            disabled={busy}
            style={{ border: 0, padding: 0, minWidth: 0 }}
          >
            <div className="kwTarget">
              {accounts.length > 1 ? (
                <label>
                  Research account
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
                    <option value="">Choose an account</option>
                    {accounts.map((a) => (
                      <option key={a.customer} value={a.customer}>
                        {a.name} · …{a.customer.slice(-4)}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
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
                Language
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
            <details className="marketList"><summary>Additional markets · {input.extraMarkets?.length||0}</summary>
              <small>Results combine all selected markets in one search.</small>
              <div className="line">{Object.entries(markets).filter(([id])=>input.market!==id).map(([id,label])=><label key={id}><input type="checkbox" checked={input.extraMarkets?.includes(id)||false} onChange={e=>{const values=new Set(input.extraMarkets);if(e.target.checked)values.add(id);else values.delete(id);edit({...input,extraMarkets:[...values]});show(null)}}/>{label}</label>)}</div>
            </details>
            <label>
              Keywords
              <textarea
                ref={field}
                rows={1}
                placeholder="Up to 20 phrases, separated by commas or new lines"
                value={input.seed}
                maxLength={1800}
                onChange={(e) => change("seed", e.target.value)}
              />
            </label>
            <label>
              Public URL (optional)
              <input
                type="url"
                placeholder="https://store.example/shoes"
                value={input.url}
                maxLength={2048}
                onChange={(e) => change("url", e.target.value)}
              />
            </label>

            <button>Find keywords</button>
          </fieldset>
        </form>
      )}
      {busy && <p role="status">Loading Discover…</p>}
      {error && <p role="alert">{error}</p>}
      {plan &&
        (plan.rows.length ? (
          <DiscoverResults
            plan={plan}
            seed={input.seed}
            reuse={(keys) => {
              edit((old) => ({ ...old, seed: keys.join("\n"), url: "" }));
              show(null);
              warn("");
              field.current?.focus();
              field.current?.scrollIntoView({ block: "center" });
            }}
          />
        ) : (
          <p>No ideas returned. Try another phrase or market.</p>
        ))}
    </section>
  );
}
