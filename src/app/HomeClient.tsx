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
    "Keyword Research",
    "See which searches bring people to your store with Google Search Console.",
    Search,
  ],
  [
    "/product-intelligence",
    "Product Intelligence",
    "Review prices, images and product descriptions alongside two competitors.",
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
                Find what’s holding <br />
                your store <span>back.</span>
              </h1>
              <p>
                Check your storefront, research keywords and fix gaps in your
                product listings.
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
            <svg
              aria-hidden="true"
              className={s.art}
              viewBox="0 0 440 335"
              fill="none"
            >
              <defs>
                <pattern
                  id="grid"
                  width="27"
                  height="27"
                  patternUnits="userSpaceOnUse"
                >
                  <circle cx="2" cy="2" r="1.4" fill="#8db5d9" opacity=".5" />
                </pattern>
              </defs>
              <rect width="432" height="325" fill="url(#grid)" />
              <g
                transform="rotate(-9 209 179)"
                stroke="#0c2846"
                strokeWidth="5"
                strokeLinejoin="round"
              >
                <path fill="#338cb0" d="M102 88H308L349 297H125Z" />
                <path fill="#49ddf5" d="M102 88H285L301 290H72Z" />
                <path
                  d="M139 116V70a49 49 0 0 1 98 0v46"
                  stroke="#0c2846"
                  strokeWidth="16"
                />
                <path
                  d="M139 116V70a49 49 0 0 1 98 0v46"
                  stroke="#fff"
                  strokeWidth="8"
                />
                <path d="M108 253h159" strokeWidth="4" />
                <path
                  d="M116 252v-42h27v42m22 0v-70h27v70m22 0V148h27v104"
                  fill="#fff"
                />
              </g>
              <g stroke="#0c2846" strokeWidth="6" strokeLinejoin="round">
                <path
                  d="M323 203l77 69q11 11-2 24t-24 1l-73-76"
                  fill="#ff8b3d"
                />
                <circle cx="268" cy="153" r="89" fill="#fff" />
                <circle cx="268" cy="153" r="74" fill="#d7f9ff" />
                <path
                  d="M216 185l36-37 23 15 43-54m-33 4 33-4-1 33"
                  stroke="#1363ac"
                  strokeWidth="10"
                />
              </g>
              <path
                d="M57 50v38M38 69h38m302 0v34m-17-17h34M39 196v24m-12-12h24"
                stroke="#ff994f"
                strokeWidth="6"
              />
            </svg>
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
