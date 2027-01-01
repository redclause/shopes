// Supplement the existing HTML audit without making additional network requests.
export function productLinks(hrefs: string[], base: string) {
  const { origin, pathname } = new URL(base);
  const pages = new Set<string>();
  for (const raw of hrefs) {
    if (!raw || raw.length > 2048) continue;
    try {
      const url = new URL(raw, base);
      if (
        url.origin !== origin ||
        url.username ||
        url.password ||
        url.search ||
        url.pathname === pathname
      )
        continue;
      if (!/\/(?:products?|p)\/[^/]+\/?$/i.test(url.pathname)) continue;
      url.hash = "";
      pages.add(url.href);
      if (pages.size === 4) break;
    } catch {
      continue;
    }
  }
  return [...pages];
}
type Obj = Record<string, unknown>;
const array = (x: unknown) => (Array.isArray(x) ? x : [x]);
const object = (x: unknown): x is Obj =>
  !!x && typeof x === "object" && !Array.isArray(x);
const present = (x: unknown) => typeof x === "string" && !!x.trim();
function productGraph(blocks: string[]) {
  const products: Obj[] = [];
  const ids = new Map<string, Obj>();
  for (const block of blocks) {
    let root: unknown;
    try {
      root = JSON.parse(block);
    } catch {
      continue;
    }
    const stack: unknown[] = [root];
    while (stack.length) {
      const item = stack.pop();
      if (Array.isArray(item)) {
        for (const child of item) stack.push(child);
        continue;
      }
      if (!object(item)) continue;
      if (typeof item["@id"] === "string" && Object.keys(item).length > 1)
        ids.set(item["@id"], item);
      if (
        array(item["@type"]).some(
          (t) => typeof t === "string" && /(^|\/)Product$/i.test(t),
        )
      )
        products.push(item);
      for (const child of Object.values(item))
        if (child && typeof child === "object") stack.push(child);
    }
  }
  return { products, ids };
}
export function productChecks(blocks: string[], path: string) {
  const { products, ids } = productGraph(blocks);
  const checks: {
    id: string;
    title: string;
    detail: string;
    status: "pass" | "warning";
  }[] = [];
  if (!products.length) {
    if (/\/(?:products?|p)\/[^/]+\/?$/i.test(path))
      checks.push({
        id: "product-schema",
        title: "Product markup",
        detail:
          "This looks like a product URL. No Product object was found in the initial JSON-LD.",
        status: "warning",
      });
    return checks;
  }
  function check(id: string, title: string, test: (p: Obj) => boolean) {
    const missing = products.filter((p) => !test(p)).length;
    checks.push({
      id,
      title,
      status: missing ? "warning" : "pass",
      detail:
        missing +
        " of " +
        products.length +
        " Product objects need review for " +
        title.toLowerCase() +
        ".",
    });
  }
  function resolve(v: unknown) {
    return object(v) && typeof v["@id"] === "string"
      ? (ids.get(v["@id"]) ?? v)
      : v;
  }
  function offers(p: Obj) {
    return array(p.offers).map(resolve).filter(object);
  }
  check("product-name", "Product name", (p) => present(p.name));
  check("product-image", "Product image", (p) =>
    array(p.image)
      .map(resolve)
      .some(
        (img) =>
          present(img) ||
          (object(img) && (present(img.url) || present(img.contentUrl))),
      ),
  );
  check("product-offer", "Offer price and currency", (p) => {
    const list = offers(p);
    return (
      !!list.length &&
      list.every((o) =>
        [o, ...array(o.priceSpecification).map(resolve).filter(object)].some(
          (spec) => {
            const price = spec.price ?? spec.lowPrice,
              currency = spec.priceCurrency ?? o.priceCurrency;
            return (
              (typeof price === "number" || present(price)) &&
              /^\d+(\.\d+)?$/.test(String(price)) &&
              typeof currency === "string" &&
              /^[A-Z]{3}$/.test(currency)
            );
          },
        ),
      )
    );
  });
  check(
    "product-stock",
    "Offer availability",
    (p) =>
      offers(p).length > 0 && offers(p).every((o) => present(o.availability)),
  );
  return checks;
}

// Use explicit platform markers from a successful homepage only.
export function publicCatalog(html: string, address: string) {
  const url = new URL(address);
  if (
    url.protocol !== "https:" ||
    url.pathname !== "/" ||
    url.port ||
    url.username ||
    url.password
  )
    return;
  const source = html.replace(/<!--[\s\S]*?-->/g, "");
  const shop = url.hostname.endsWith(".myshopify.com")
    ? url.hostname
    : source.match(
        /\bShopify\.shop\s*=\s*["']([a-z0-9-]+\.myshopify\.com)["']/i,
      )?.[1];
  if (shop && /^[a-z0-9-]+\.myshopify\.com$/i.test(shop))
    return { platform: "Shopify", origin: "https://" + shop.toLowerCase() };
  if (
    /\/wp-content\/plugins\/woocommerce\/|\/wp-json\/wc\/store\/|<body\b[^>]*\bwoocommerce-no-js\b/i.test(
      source,
    )
  )
    return { platform: "WooCommerce", origin: url.origin };
}

// Read only explicit Product records. A generic web page need not expose a catalog.
export function catalogPreview(blocks: string[], discoveryBase="") {
  const { products, ids } = productGraph(blocks);
  const text = (v: unknown) =>
    typeof v === "string"
      ? v.trim().slice(0, 256)
      : typeof v === "number" && Number.isFinite(v)
        ? String(v)
        : "";
  const resolve = (v: unknown) =>
    object(v) ? ids.get(text(v["@id"])) || v : undefined;
  const rows: Record<string, string>[] = [];
  const seen = new Set<string>();
  let missing = 0,
    duplicates = 0;
  for (const p of products) {
    const offers = array(p.offers).map(resolve).filter(object);
    const offer = offers.length === 1 ? offers[0] : undefined;
    const id = [
      p.sku,
      p.productID,
      p.gtin,
      p.gtin13,
      p.gtin14,
      p.gtin12,
      p.gtin8,
      offer?.sku,
    ]
      .map(text)
      .find(Boolean);
    let url="";
    if(discoveryBase){
      const raw=p.url || offer?.url;
      if(typeof raw==="string" && raw.trim() && raw.length<=2048){
        try{
          const u=new URL(raw,discoveryBase);
          if(/^https?:$/.test(u.protocol)&&!u.username&&!u.password)url=u.href;
        }catch{}
      }
    }
    if (!id && !(discoveryBase && text(p.name))) {
      missing++;
      continue;
    }
    const key=id || url || text(p.name);
    if (seen.has(key)) {
      duplicates++;
      continue;
    }
    seen.add(key);
    if (rows.length >= 100) continue;
    const spec = resolve(offer?.priceSpecification);
    const price = text(offer?.price ?? spec?.price);
    const currency = text(
      offer?.priceCurrency ?? spec?.priceCurrency,
    ).toUpperCase();
    rows.push({
      id:id||"",
      ...(discoveryBase?{url}:{}),
      title: text(p.name),
      price: /^\d+(\.\d+)?$/.test(price) ? price : "",
      currency: /^[A-Z]{3}$/.test(currency) ? currency : "",
      availability: text(offer?.availability).split("/").pop() || "",
    });
  }
  return {
    rows,
    found: products.length,
    missing,
    duplicates,
    limited: seen.size > 100,
  };
}
