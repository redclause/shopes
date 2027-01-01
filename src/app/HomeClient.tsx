"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import GoogleOneTapButton from "./components/GoogleOneTapButton";
import UserMenu from "../components/UserMenu";
import { SiteHeader, SiteFooter } from "../components/SiteChrome";
import {
  ArrowRight,
  ArrowUpRight,
  FileSearch,
  Search,
  PackageSearch,
  Link2,
  Store,
  ChartColumn,
  Globe2,
  ScanText,
} from "lucide-react";
import s from "./home.module.css";
const features = [
  [
    "/audit",
    "Site Audit",
    "Inspect titles, links, indexing signals and structured data on a public page.",
    FileSearch,
  ],
  [
    "/keyword-research",
    "Keywords Explorer",
    "See which searches bring people to your store with Google Search Console.",
    Search,
  ],
  [
    "/product-intelligence",
    "Product Intelligence",
    "Review prices, images and product descriptions alongside up to four competitors.",
    PackageSearch,
  ],
  [
    "/backlink-maker",
    "Backlinks",
    "Check a referring page for a link to your store and review its anchor text.",
    Link2,
  ],
  [
    "/dashboard#meta",
    "Facebook & Instagram",
    "Check stock levels and find incomplete listings in a connected Meta catalog.",
    Store,
  ],
  [
    "/ai-small",
    "Snippet Preview",
    "Draft a title and description and preview how they could look in search.",
    ScanText,
  ],
] as const;
type HomeClientProps = {
  user?: { name: string; email: string; image?: string | null } | null;
  signOutAction?: () => Promise<void>;
};

export default function Home({ user, signOutAction }: HomeClientProps) {
  const router = useRouter();

  const [siteUrl, setSiteUrl] = useState("");

  const [message, setMessage] = useState("");

  function startAudit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = siteUrl.trim();
    try {
      const hasProtocol =
        value.startsWith("https://") || value.startsWith("http://");
      const parsed = new URL(hasProtocol ? value : "https://" + value);
      if (!parsed.hostname.includes(".")) throw new Error("Invalid host");
      router.push("/audit?url=" + encodeURIComponent(parsed.toString()));
    } catch {
      setMessage(
        value
          ? "Enter a valid store domain, such as yourstore.com."
          : "Enter your store URL to begin.",
      );
    }
  }

  return (
    <>
      <SiteHeader
        active="/"
        menu={
          user && signOutAction ? (
            <UserMenu
              name={user.name}
              email={user.email}
              image={user.image}
              signOutAction={signOutAction}
            />
          ) : (
            <a className="account-link" href="/login">
              Sign in
            </a>
          )
        }
      />
      <main>
        <section id="hero" className={s.hero}>
          <div className="wrap">
            <div className={s.copy}>
              <h1>
                Search intelligence <br />for <span>online stores.</span>
              </h1>
              <p>
                Discover search opportunities, compare listings and fix technical issues across your storefront.
              </p>
              <form onSubmit={startAudit}>
                <Globe2 size={20} />
                <input
                  aria-label="Your store URL"
                  inputMode="url"
                  value={siteUrl}
                  onChange={(e) => {
                    setSiteUrl(e.target.value);
                    setMessage("");
                  }}
                  placeholder="Enter a domain or page URL"
                  required
                  maxLength={2048}
                />
                <button type="submit">
                  Start audit <ArrowRight size={17} />
                </button>
              </form>
              {message && <p role="alert">{message}</p>}
              <div className={s.shortcuts}>
                <Link href="/dashboard">
                  Open dashboard <ArrowUpRight size={16} />
                </Link>
                <Link href="/shops">
                  Browse shops <ArrowUpRight size={16} />
                </Link>
              </div>
            </div>
            <nav className={s.jump} aria-label="Start exploring"><h2>Explore your store</h2>{[["/dashboard#explorer","Inspect a domain"],["/dashboard#rank","Track your rankings"],["/product-intelligence#compare","Compare product pages"],["/backlink-maker","Verify referring pages"]].map(([url,txt])=><a href={url} key={url}>{txt}<ArrowRight size={15}/></a>)}</nav>
          </div>
        </section>
        <section className="wrap" id="platform">
          <div id="features" className={s.title}>
            <h2>Store tools</h2>
            <Link href="/blog">Shopping guides →</Link>
          </div>
          <div className={s.features} id="integrations">
            {features.map(([href, title, copy, Icon]) => (
              <Link href={href} key={href}>
                <Icon size={23} />
                <h3>{title}</h3>
                <ArrowUpRight size={16} />
                <p>{copy}</p>
              </Link>
            ))}
          </div>
          <div className={s.bottom}>
            <ChartColumn size={21} />
            <Link href="/dashboard#search">Search performance →</Link>
            {!user && (
              <GoogleOneTapButton
                className={s.google}
                label="Continue with Google"
                fallbackHref="/login"
              />
            )}
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
