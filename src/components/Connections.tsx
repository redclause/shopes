"use client";
import { useState, useEffect } from "react";
import { scope } from "../lib/search-console";
import { adsScope } from "../lib/ads-planner";
type Service = "search" | "ads";
type Status = { ads: boolean; search: boolean };
type Client = {
  initCodeClient: (options: {
    client_id: string;
    scope: string;
    ux_mode: "popup";
    include_granted_scopes: boolean;
    select_account: boolean;
    callback: (reply: { code?: string }) => void;
    error_callback: () => void;
  }) => { requestCode: () => void };
};
const google = () =>
  (window as unknown as { google?: { accounts?: { oauth2?: Client } } }).google
    ?.accounts?.oauth2;
async function call(action: string, service?: Service, code?: string) {
  const r = await fetch("/api/connections", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopes-Connect": "1" },
    body: JSON.stringify({ action, service, code }),
    cache: "no-store",
  });
  const d = await r.json();
  if (!r.ok) throw Error(d.message || "Could not load connections.");
  return d;
}
export function ConnectionNotice({ error }: { error: string }) {
  if (error !== "Sign in to Shopes again.") return <p role="alert">{error}</p>;
  const target = encodeURIComponent(location.pathname + location.hash);
  return (
    <div role="alert" className="searchGrant">
      <a className="primary" href={"/login?callbackUrl=" + target}>
        Sign in again
      </a>
      <span>Use the same Shopes account to restore workspace access.</span>
    </div>
  );
}
export function useConnections(enabled = true) {
  const [status, set] = useState<Status | null>(null),
    [error, warn] = useState("");
  useEffect(() => {
    if (!enabled) {
      set(null);
      return;
    }
    let active = true;
    function reload() {
      call("status")
        .then((d) => {
          if (active) {
            set(d);
            warn("");
          }
        })
        .catch((e) => {
          if (active) {
            set(null);
            warn(e.message);
          }
        });
    }
    reload();
    window.addEventListener("connections:update", reload);
    return () => {
      active = false;
      window.removeEventListener("connections:update", reload);
    };
  }, [enabled]);
  return { status, error };
}
export function useConsent() {
  const [message, say] = useState(""),
    [client, ready] = useState(""),
    [busy, wait] = useState(false),
    [enabled, enable] = useState(false);
  useEffect(() => {
    let active = true;
    fetch("/api/google-client-config")
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        if (!d.clientId) return say("Connection unavailable.");
        enable(!!d.adsPlanner);
        if (google()?.initCodeClient) {
          ready(d.clientId);
          return;
        }
        const script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.onload = () => {
          if (active) ready(d.clientId);
        };
        script.onerror = () => say("The sign-in window could not load.");
        document.head.appendChild(script);
      })
      .catch(() => say("Connection unavailable."));
    return () => {
      active = false;
    };
  }, []);
  async function change(action: string, s: Service, code?: string) {
    wait(true);
    try {
      await call(action, s, code);
      say(
        action === "disconnect"
          ? "Disconnected from this workspace."
          : "Connection saved.",
      );
      window.dispatchEvent(
        new CustomEvent("connections:update", { detail: s }),
      );
    } catch (e) {
      say(e instanceof Error ? e.message : "Please try again.");
    } finally {
      wait(false);
    }
  }
  function connect(s: Service) {
    const fail = () => {
      say("Connection cancelled or blocked.");
      wait(false);
    };
    wait(true);
    say("");
    try {
      const sdk = google();
      if (!sdk) return fail();
      sdk
        .initCodeClient({
          client_id: client,
          scope: s === "ads" ? adsScope : scope,
          ux_mode: "popup",
          include_granted_scopes: false,
          select_account: true,
          callback: (d) =>
            d.code ? void change("connect", s, d.code) : fail(),
          error_callback: fail,
        })
        .requestCode();
    } catch {
      fail();
    }
  }
  return { message, client, busy, enabled, connect, change };
}

export function DiscoverGrant(){
 const [opened,set]=useState(false)
 return opened?<ConsentButton/>:<button className="demandRun" onClick={()=>set(true)}>Connect Shopes Discover</button>
}
function ConsentButton(){
 const {message,client,busy,enabled,connect}=useConsent()
 return <div className="line"><button type="button" disabled={!client||busy||!enabled} onClick={()=>connect("ads")}>{busy?"Connecting…":"Allow access"}</button>
 <small role="status">{message||(client&&!enabled?"Discover is unavailable.":"Request keyword metrics and read account details. No changes will be made.")}</small></div>
}
export function SearchGrant({ renew = false }: { renew?: boolean }) {
  const { message, client, busy, connect } = useConsent();
  return (
    <div className="searchGrant">
      <button
        type="button"
        disabled={!client || busy}
        onClick={() => connect("search")}
      >
        {busy ? "Connecting…" : renew ? "Renew access" : "Show my sites"}
      </button>
      <span role="status">
        {message || "Allow read-only access to your sites and search performance."}
      </span>
    </div>
  );
}

export function Connections() {
  const { status, error } = useConnections();
  const { message, client, busy, enabled, connect, change } = useConsent();
  if (error)
    return (
      <section className="paper">
        <ConnectionNotice error={error} />
      </section>
    );
  return (
    <div className="paper">
      <h2>Workspace connections</h2>
      <p>
        Connect once to keep access between visits. Shopes encrypts credentials
        for up to 180 days and refreshes access when you use a report.
        Disconnect to remove the stored credentials.
      </p>
      {(["search", "ads"] as const).map((s) => (
        <div className="integration" key={s}>
          <div>
            <b>{s === "search" ? "Organic Search" : "Shopes Discover"}</b>
            <p>
              {s === "search"
                ? "View search queries, rankings and traffic for your sites."
                : "Explore keyword ideas, demand and paid competition. Requires management permission. Shopes only reads account details and keyword ideas."}
            </p>
          </div>
          <span className={status?.[s] ? "gain" : ""}>
            {status?.[s] ? "Connected" : "Not connected"}
          </span>
          <button
            disabled={!client || busy || (s === "ads" && !enabled)}
            onClick={() => connect(s)}
          >
            {status?.[s] ? "Reconnect" : "Connect"}
          </button>
          {status?.[s] && (
            <button disabled={busy} onClick={() => change("disconnect", s)}>
              Disconnect
            </button>
          )}
        </div>
      ))}
      <div className="integration">
        <b>Facebook & Instagram</b>
        <a href="/dashboard#meta">Manage catalog →</a>
      </div>
      <p role="status">{message || error}</p>
      <a
        href="https://myaccount.google.com/connections"
        target="_blank"
        rel="noreferrer"
      >
        Manage account permissions ↗
      </a>
    </div>
  );
}
