import type { Row } from "./store-reports";
export type Task = {
  id: string;
  priority: "High" | "Medium" | "Low";
  subject: string;
  issue: string;
  detail: string;
  fix: string;
};
type Finding = {
  id: string;
  title: string;
  detail: string;
  status: "pass" | "error" | "warning";
};
export type Page = {
  url: string;
  findings: Finding[];
  productPages?: string[];
  catalog?: { platform: "Shopify" | "WooCommerce"; origin: string };
};
export type Report = {
  source: string;
  time: string;
  pages: number;
  products: number;
  tasks: Task[];
  errors: string[];
};
const fixes: Record<string, string> = {
  "http-status":
    "Check the route and redirects. Ensure a live storefront page returns HTTP 200.",
  title:
    "Write a distinct page title with the product or category and its main differentiator.",
  description:
    "Describe the offer in a clear sentence. Include a concrete product benefit.",
  canonical: "Set one absolute canonical link pointing to the preferred URL.",
  "canonical-count": "Keep one consistent canonical link in the page head.",
  h1: "Use one visible main heading that identifies this page.",
  "heading-content": "Give the main heading readable product or category text.",
  "images-alt":
    "Describe the visible product and variant. Keep decorative images empty.",
  links:
    "Link to relevant categories and products with descriptive anchor text.",
  robots: "Confirm this page should be searchable before removing noindex.",
  viewport: "Set a device-width viewport and test the page on a phone.",
  "open-graph":
    "Add og:title, og:description and a shareable og:image in the page head.",
  "structured-data":
    "Add or correct JSON-LD describing the content visible on this page.",
  "product-schema":
    "If this is a product page, add Product JSON-LD to its initial HTML.",
  "product-name": "Use the visible product title as the Product name.",
  "product-image": "Supply an accessible URL for the main product image.",
  "product-offer":
    "Check each offer against checkout and provide a numeric price and three-letter currency.",
  "product-stock": "Set each offer’s availability to the current stock status.",
};
export function pageTasks(p: Page): Task[] {
  const failed = p.findings.filter((f) => f.status !== "pass");
  return failed
    .filter(
      (f) =>
        f.id !== "heading-content" ||
        !failed.some((x) => x.id === "h1" && x.detail.startsWith("Found 0 ")),
    )
    .map((f) => ({
      id: JSON.stringify([p.url, f.id]),
      priority:
        f.status === "error" ||
        ["http-status", "robots", "product-offer"].includes(f.id)
          ? "High"
          : ["images-alt", "open-graph"].includes(f.id)
            ? "Low"
            : "Medium",
      subject: p.url,
      issue: f.title,
      detail: f.detail,
      fix: fixes[f.id] || "Review the affected page and retest it.",
    }));
}
export function storeUrl(input: string) {
  const value = input.trim();
  if (!value || value.length > 2048) throw Error("Enter a store URL.");
  let url: URL;
  try {
    url = new URL(value.includes("://") ? value : "https://" + value);
  } catch {
    throw Error("Enter a valid store URL.");
  }
  if (
    !/^https?:$/.test(url.protocol) ||
    url.username ||
    url.password ||
    !url.hostname.includes(".")
  )
    throw Error("Enter a public HTTP or HTTPS URL without credentials.");
  url.hash = "";
  return url;
}
export function channelUrl(input: string, mode: string) {
  const url = storeUrl(input);
  const host = url.hostname.toLowerCase();
  if (
    mode === "Amazon" &&
    !/(^|\.)amazon\.(com|ca|co\.uk|de|fr|es|it|nl|se|pl|ie|com\.be|com\.mx|com\.br|com\.au|com\.tr|co\.jp|in|sg|ae|sa|eg|co\.za)$/.test(
      host,
    ) &&
    !["a.co", "amzn.to", "amzn.eu", "amzn.asia"].includes(host)
  )
    throw Error("Enter a public Amazon product or storefront link.");
  if(mode==="Etsy"&&!/(^|\.)etsy\.com$/.test(host))throw Error("Enter a public Etsy URL.");
  if(mode==="eBay"&&!/(^|\.)ebay\.(com|co\.uk|de|fr|ca|it|es|com\.au|nl|ie|at|ch|be|pl)$/.test(host))throw Error("Enter a public eBay URL.");
  if (mode === "TikTok Shop" && !/(^|\.)(tiktok|tiktokshop)\.com$/.test(host))
    throw Error("Enter a public TikTok Shop link.");
  return url;
}
export async function scanPages(
  url: URL,
  follow: boolean,
  signal: AbortSignal,
  progress: (message: string) => void,
) {
  const pages: Page[] = [],
    errors: string[] = [];
  const queue = [url.href];
  for (let i = 0; i < queue.length; i++) {
    signal.throwIfAborted();
    progress(
      "Checking page " +
        (i + 1) +
        " of " +
        queue.length +
        " · " +
        new URL(queue[i]).pathname,
    );
    try {
      const r = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: queue[i], store: true }),
        cache: "no-store",
        signal,
      });
      const page = await r.json();
      if (!r.ok || !Array.isArray(page.findings))
        throw Error(page.error || "Scan unavailable.");
      if (!pages.some((p) => p.url === page.url)) pages.push(page);
      if (!i && follow) {
        const base = new URL(page.url);
        for (const link of (page.productPages || []).slice(0, 4)) {
          const target = new URL(link);
          if (
            target.origin === base.origin &&
            !queue.includes(target.href) &&
            target.href !== base.href
          )
            queue.push(target.href);
        }
      }
    } catch (e) {
      signal.throwIfAborted();
      const message = e instanceof Error ? e.message : "Request failed";
      if (!i) throw Error(message);
      errors.push(queue[i] + " · " + message);
    }
  }
  return {
    catalog: pages[0]?.catalog,
    tasks: pages.flatMap(pageTasks),
    pages: pages.length,
    errors,
    checked: pages.map((p) => p.url),
  };
}
const pick = (r: Row, keys: string[]) =>
  keys.map((k) => r[k]?.trim()).find(Boolean) || "";
const fields = {
  id: [
    "variantsku",
    "sku",
    "sellersku",
    "retailerid",
    "id",
    "itemid",
    "offerid",
    "variantid",
    "productid",
    "gtin",
  ],
  title: ["title", "name", "productname", "producttitle"],
  price: [
    "variantprice",
    "price",
    "regularprice",
    "retailprice",
    "sellingprice",
    "priceasdisplayed",
  ],
  stock: [
    "availability",
    "instock",
    "stockstatus",
    "inventorystatus",
    "stock",
    "inventoryquantity",
    "variantinventoryqty",
    "quantity",
  ],
  image: ["image", "imagelink", "images", "imagesrc", "imageurl"],
  description: ["description", "bodyhtml", "shortdescription"],
};
export function catalogTasks(rows: Row[]) {
  if (!rows.length)
    throw Error("No products found. Check the selected catalog.");
  const columns = new Set(rows.flatMap((r) => Object.keys(r)));
  const has = (names: string[]) => names.some((k) => columns.has(k));
  if (!has(fields.id) && !has(fields.title))
    throw Error("Include SKU, ID, title or name columns.");
  const tasks: Task[] = [];
  const ids = rows.map((r) => pick(r, fields.id));
  const counts = new Map<string, number>();
  ids.forEach((id) => counts.set(id, (counts.get(id) || 0) + 1));
  const images = has(fields.image),
    descriptions = has(fields.description);
  const byHandle = new Map<string, Row>();
  for (const row of rows) {
    if (row.handle && (row.title || row.imagesrc || row.bodyhtml)) {
      const parent = byHandle.get(row.handle) || {};
      for (const k of ["title", "imagesrc", "bodyhtml"])
        if (row[k] && !parent[k]) parent[k] = row[k];
      byHandle.set(row.handle, parent);
    }
  }
  const seen = new Map<string, number>();
  for (const [i, r] of rows.entries()) {
    const parent = byHandle.get(r.handle);
    if (
      parent &&
      r.imagesrc &&
      !r.title &&
      !ids[i] &&
      !pick(r, fields.price) &&
      !pick(r, fields.stock) &&
      (columns.has("variantprice") || columns.has("variantsku"))
    )
      continue;
    const sku = ids[i],
      title = pick(r, fields.title) || parent?.title || "",
      price = pick(r, fields.price),
      stock = pick(r, fields.stock);
    const occurrence = (seen.get(sku) || 0) + 1;
    seen.set(sku, occurrence);
    const subject =
      (sku || "No ID").slice(0, 160) +
      " · " +
      (title || "Untitled").slice(0, 120) +
      " · row " +
      (i + 1);
    function add(
      priority: Task["priority"],
      issue: string,
      detail: string,
      fix: string,
    ) {
      tasks.push({
        id: JSON.stringify([sku, occurrence, issue]),
        subject,
        issue,
        priority,
        detail: detail.slice(0, 200),
        fix,
      });
    }
    if (!sku)
      add(
        "High",
        "Missing ID",
        "No SKU or product ID supplied.",
        "Assign a stable identifier shared with your sales channels.",
      );
    else if ((counts.get(sku) || 0) > 1)
      add(
        "High",
        "Duplicate ID",
        counts.get(sku) + " rows use this ID.",
        "Check duplicate rows and give each variant its own SKU.",
      );
    if (!title)
      add(
        "High",
        "Missing product title",
        "The title is empty.",
        "Add a product name with the distinguishing variant.",
      );
    if (
      !/^(?:(?:[a-z]{3}|[$€£₾¥])\s*)?\d+(?:[.,]\d+)?(?:\s*(?:[a-z]{3}|[$€£₾¥]))?$/i.test(
        price,
      ) ||
      !Number.isFinite(
        Number(price.replace(/[a-z$€£₾¥\s]/gi, "").replace(",", ".")),
      )
    )
      add(
        "High",
        "Check product price",
        price || "Price missing.",
        "Supply the current non-negative selling price.",
      );
    else if (!/[1-9]/.test(price))
      add(
        "Medium",
        "Zero price",
        price,
        "Confirm this item is free or correct its price.",
      );
    else if (
      !/^[A-Z]{3}$/i.test(r.currency || r.currencycode || "") &&
      !/[a-z]{3}|[$€£₾¥]/i.test(price)
    )
      add(
        "Medium",
        "Missing currency",
        price,
        "Include an ISO currency code with the price.",
      );
    if (
      !/^(?:true|false|yes|no|in stock|out of stock|instock|outofstock|sold out|available|unavailable|preorder|backorder|onbackorder|discontinued|available for order|\d+)$/i.test(
        stock.replace(/[_-]/g, " "),
      )
    )
      add(
        "Medium",
        "Check availability",
        stock || "Availability missing.",
        "Supply a stock count or a recognized availability value.",
      );
    if (images && !pick(r, fields.image) && !parent?.imagesrc)
      add(
        "Medium",
        "Missing image",
        "No image supplied.",
        "Add the primary image for this product.",
      );
    if (
      descriptions &&
      !(pick(r, fields.description) || parent?.bodyhtml || "")
        .replace(/<[^>]+>/g, "")
        .trim()
    )
      add(
        "Low",
        "Missing description",
        "Description is empty.",
        "Describe features, materials or sizing specific to the product.",
      );
  }
  return tasks;
}
const rank = { High: 0, Medium: 1, Low: 2 };
export function prioritize(tasks: Task[]) {
  return [...tasks].sort((a, b) => rank[a.priority] - rank[b.priority]);
}
export function exportTasks(tasks: Task[], done: Set<string>) {
  function cell(v: string) {
    return (
      '"' +
      (/^[\s\u0000-\u001f]*[=+\-@]/u.test(v) ? "'" : "") +
      v.replaceAll('"', '""') +
      '"'
    );
  }
  return (
    "\uFEFF" +
    [
      [
        "Priority",
        "Page or product",
        "Issue",
        "Evidence",
        "Suggested fix",
        "Status",
      ],
      ...tasks.map((t) => [
        t.priority,
        t.subject,
        t.issue,
        t.detail,
        t.fix,
        done.has(t.id) ? "Reviewed" : "Open",
      ]),
    ]
      .map((row) => row.map(cell).join(","))
      .join("\r\n")
  );
}
