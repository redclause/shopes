"use client";
import { SiteHeader, SiteFooter } from "../components/SiteChrome";
export default function PageError({ reset }: { reset: () => void }) {
  return (
    <>
      <SiteHeader active="" />
      <main className="work">
        <h1>This page couldn’t load</h1>
        <button onClick={reset}>Try again</button>
      </main>
      <SiteFooter />
    </>
  );
}
