import { internal, permitted, rules } from "./crawl.ts";
import { projectProperty } from "./workspace.ts";
import { extractProduct } from "./product-page.ts";
import { discover } from "../app/backlink-maker/verification.ts";
import type { fetchPublicHtml } from "./audit/cloudflare-transport.ts";
export type Job = {
  owner: string;
  project: string;
  id: string;
  origin: string;
  kind: string;
  target: string;
  revision: string;
  due: number;
  history: string;
};
export type Reading = {
  at: number;
  value: string;
  link?: { anchor: string; destination: string; nofollow: boolean };
  price?: number;
  currency?: string;
  stock?: string;
  terms?: string[];
  date?: string;
  position?: number;
  impressions?: number;
  clicks?: number;
};
export const day = 86400000;
export function monitorTarget(kind: string, raw: string, origin: string) {
  if (typeof raw !== "string" || raw.length > 1500 || !raw.trim())
    throw Error("Input");
  if (kind === "rank") {
    const term = raw.trim().toLowerCase().replace(/\s+/g, " ");
    if (term.length > 100 || /[@<>]|https?:|\d{8}/i.test(term))
      throw Error("Input");
    return term;
  }
  if (!["page", "product", "link"].includes(kind)) throw Error("Input");
  const u = new URL(raw.trim());
  const host = (name: string) => name.replace(/^www\./, "");
  if (
    u.protocol !== "https:" ||
    u.port ||
    !u.hostname.includes(".") ||
    u.hash ||
    !internal(u.href, u.href) ||
    (kind === "link" && host(u.hostname) === host(new URL(origin).hostname))
  )
    throw Error("Input");
  return u.href;
}
export function pageTerms(html: string) {
  const clean = html.replace(
    /<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi,
    " ",
  );
  const text = [
    ...clean.matchAll(/<(title|h[123])\b[^>]*>([^]{0,600}?)<\/\1>/gi),
  ]
    .slice(0, 60)
    .map((m) => m[2].replace(/<[^>]*>|&[\w#]+;/g, " "))
    .join(" ");
  return [
    ...new Set(text.toLowerCase().match(/[\p{L}\p{M}\p{N}]{3,40}/gu) || []),
  ]
    .filter(
      (x) =>
        ![
          "and",
          "the",
          "for",
          "from",
          "with",
          "your",
          "our",
          "are",
          "this",
          "that",
          "shop",
          "და",
          "არის",
        ].includes(x),
    )
    .sort()
    .slice(0, 120);
}
export async function readPublic(
  job: Job,
  read: typeof fetchPublicHtml,
): Promise<Reading> {
  const url = monitorTarget(job.kind, job.target, job.origin);
  const robots = await read(new URL("/robots.txt", url).href, "robots");
  if (!permitted(url, rules(robots.html).deny)) throw Error("Robots");
  const page = await read(url, "crawl");
  if (page.status !== 200 || page.finalUrl !== url) throw Error("Unavailable");
  const at = Date.now();
  if (job.kind === "link") {
    const hit = discover(page.html, url, [
      new URL(job.origin).hostname.replace(/^www\./, ""),
    ]).hits[0];
    return {
      at,
      link: hit
        ? {
            anchor: hit.anchorText.slice(0, 180),
            destination: hit.resolvedUrl.split(/[?#]/)[0].slice(0, 1024),
            nofollow: hit.isNofollow,
          }
        : undefined,
      value: hit
        ? "Linked · " + (hit.isNofollow ? "nofollow" : "no nofollow attribute")
        : "No link detected",
    };
  }
  if (job.kind === "page") {
    const terms = pageTerms(page.html);
    if (!terms.length) throw Error("Unavailable");
    return { at, terms, value: terms.length + " title and heading terms" };
  }
  const p = extractProduct(page.html, url);
  const price =
    typeof p.price === "number" && Number.isFinite(p.price) && p.price >= 0
      ? p.price
      : undefined;
  const stock = p.availability?.slice(0, 65);
  if (price === undefined && !stock) throw Error("Unavailable");
  const currency = p.currency?.slice(0, 8);
  return {
    at,
    price,
    currency,
    stock,
    value: [
      price === undefined ? "" : (currency || "Currency unknown") + " " + price,
      stock,
    ]
      .filter(Boolean)
      .join(" · "),
  };
}
export async function readRank(
  job: Job,
  access: string,
  send = fetch,
): Promise<Reading> {
  const base = "https://www.googleapis.com/webmasters/v3/sites";
  async function request(path: string, body?: unknown) {
    const response = await send(base + path, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + access,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      cache: "no-store",
    });
    if (!response.ok)
      throw Error(response.status === 401 ? "Reconnect" : "Unavailable");
    return response.json();
  }
  const sites = (await request("")).siteEntry || [];
  const property = projectProperty(
    job.origin,
    sites
      .filter(
        (s: { permissionLevel: string }) =>
          s.permissionLevel !== "siteUnverifiedUser",
      )
      .map((s: { siteUrl: string }) => s.siteUrl),
  );
  if (!property) throw Error("Property");
  const date = new Date(Date.now() - 3 * day).toISOString().slice(0, 10);
  const report = await request(
    "/" + encodeURIComponent(property) + "/searchAnalytics/query",
    {
      startDate: date,
      endDate: date,
      dimensions: ["query"],
      dimensionFilterGroups: [
        {
          filters: [
            { dimension: "query", operator: "equals", expression: job.target },
          ],
        },
      ],
      rowLimit: 1,
    },
  );
  const r = report.rows?.[0];
  if (!r) return { at: Date.now(), date, value: "No reported data" };
  if (
    r.keys?.[0]?.toLowerCase() !== job.target ||
    !Number.isFinite(r.position) ||
    r.position <= 0 ||
    !Number.isInteger(r.impressions) ||
    !Number.isInteger(r.clicks)
  )
    throw Error("Unavailable");
  return {
    at: Date.now(),
    date,
    value: "Position " + r.position.toFixed(2),
    position: r.position,
    clicks: r.clicks,
    impressions: r.impressions,
  };
}
export function changes(now: Reading, before?: Reading) {
  if (!before) return [];
  const notes: string[] = [];
  if (now.terms && before.terms) {
    const added = now.terms.filter((x) => !before.terms!.includes(x)),
      lost = before.terms.filter((x) => !now.terms!.includes(x));
    if (added.length) notes.push("Added terms · " + added.join(", "));
    if (lost.length) notes.push("Removed terms · " + lost.join(", "));
  } else if (now.date) {
    if (
      now.date !== before.date &&
      now.position != null &&
      before.position != null &&
      Math.abs(before.position - now.position) >= 0.01
    )
      notes.push(
        (now.position < before.position ? "Improved " : "Declined ") +
          Math.abs(before.position - now.position).toFixed(2) +
          " positions",
      );
  } else if (
    now.stock ||
    before.stock ||
    now.price != null ||
    before.price != null
  ) {
    if (now.stock && before.stock && now.stock !== before.stock)
      notes.push(before.stock + " → " + now.stock);
    if (
      now.price != null &&
      before.price != null &&
      now.currency &&
      now.currency === before.currency &&
      now.price !== before.price
    )
      notes.push(now.currency + " " + before.price + " → " + now.price);
  } else if (now.link && before.link) {
    if (now.link.anchor !== before.link.anchor)
      notes.push("Anchor text changed");
    if (now.link.destination !== before.link.destination)
      notes.push("Destination changed");
    if (now.link.nofollow !== before.link.nofollow)
      notes.push("Link attributes changed");
  } else if (now.value !== before.value)
    notes.push(before.value + " → " + now.value);
  return notes;
}
