"use client";
import { SiteHeader, SiteFooter } from "../components/SiteChrome";
export default function PageError({ reset }: { reset: () => void }) {
  return (
    <>
      <SiteHeader active="" />
      <main className="work"><section className="paper recovery"><small>SHOPES · REQUEST FAILED</small>
        <h1>This page couldn’t load</h1>
        <p>Try again or return to your workspace.</p><a href="/dashboard">Dashboard</a> <button className="primary" onClick={reset}>Try again</button>
      </section></main>
      <SiteFooter />
    </>
  );
}
