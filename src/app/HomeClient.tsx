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
    "See which searches bring people to your store.",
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
                Find what’s holding <br />your <span>store back.</span>
              </h1>
              <p>
                See which searches lead to your products, compare listings and turn technical issues into a clear plan of action.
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
            <div className={s.visual}>
<svg aria-hidden="true" viewBox="0 0 480 344" fill="none" strokeWidth="1.6" strokeLinejoin="round">
<defs><pattern id="dots" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#42708d"/></pattern></defs>
<rect width="480" height="344" fill="url(#dots)"/>
<g stroke="#527f9d"><path d="m28 233 216 97 207-102-212-93z"/><path d="m28 219 216 97 207-102-212-93z" fill="#143a58"/><path d="m89 219 155 70 146-75-151-66z" strokeDasharray="5 6"/></g>
<g stroke="#7ce3ef"><path d="m161 106 101 43 72-34 14 103-90 47-116-49z" fill="#1d6cab"/><path d="m161 106 101 43-4 116-116-49z" fill="#35c7df"/><path d="m161 106 73-34 100 43-72 34z" fill="#104467"/>
<path d="m181 115 6-33c6-45 52-27 50 17l-2 38m-10-57c14-52 62-17 57 19" strokeWidth="7" strokeLinecap="round"/>
<path d="m169 165 68 30m-70-14 48 22" stroke="#103759" strokeWidth="6"/></g>
<g className={s.beam} stroke="#9ef8ff"><path d="m87 170 158 66 150-75-153-63z" fill="#48efff" fillOpacity=".18"/><path d="m87 170 158 66 150-75" strokeWidth="3"/></g>
<path d="M97 104V60h49m187 0h49v44M97 236v39h49m187 0h49v-39" stroke="#77c9fb" strokeWidth="3"/>
</svg>
{[["/dashboard#explorer","Site Explorer",Globe2],["/product-intelligence","Products",PackageSearch],["/dashboard#rank","Rank Tracker",ChartColumn]].map(([href,label,I])=>{const Icon=I as typeof Globe2;return <a key={String(href)} href={String(href)}><Icon size={16}/>{String(label)}</a>})}
</div>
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
