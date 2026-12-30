export type Row = Record<string, string>;
const key = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
export function readRows(input: string): Row[] {
  const text = input.trim();
  if (!text || text.length > 5_000_000)
    throw Error("Choose a nonempty file up to 5 MB.");
  if (text.startsWith("[") || text.startsWith("{")) {
    const json = JSON.parse(text);
    const items = Array.isArray(json) ? json : (json.products ?? json.items);
    if (!Array.isArray(items) || items.length > 25000)
      throw Error("Expected up to 25,000 flat products.");
    return items.map((item) =>
      Object.fromEntries(
        Object.entries(item)
          .filter(
            ([, v]) =>
              typeof v === "string" ||
              typeof v === "number" ||
              typeof v === "boolean",
          )
          .map(([k, v]) => [key(k), String(v).trim()]),
      ),
    );
  }
  const first = text.split(/\r?\n/, 1)[0];
  const sep = first.includes("\t") ? "\t" : first.includes(",") ? "," : ";";
  const rows: Row[] = [];
  let header: string[] = [],
    cells: string[] = [],
    field = "",
    quoted = false;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? "\n";
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === sep || c === "\n" || c === "\r")) {
      cells.push(field.trim());
      field = "";
      if (cells.length > 256) throw Error("Too many columns.");
      if (c === sep) continue;
      if (cells.some(Boolean)) {
        if (!header.length) header = cells.map(key);
        else {
          if (cells.length !== header.length)
            throw Error("Column count differs on row " + (rows.length + 2));
          if (rows.length >= 25000)
            throw Error("Split the export into files of 25,000 rows or fewer.");
          rows.push(Object.fromEntries(header.map((h, j) => [h, cells[j]])));
        }
      }
      cells = [];
    } else field += c;
  }
  if (quoted || !rows.length)
    throw Error("Check the file headers, quotes and data rows.");
  return rows;
}
function metric(s: string | undefined) {
  if (!s?.trim()) return null;
  const n = Number(s.replace(/,/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : null;
}
export function queries(rows: Row[]) {
  const data = rows.map((r) => {
    const query = r.topqueries || r.query || r.keyword;
    const clicks = metric(r.clicks),
      impressions = metric(r.impressions);
    if (
      !query ||
      clicks === null ||
      impressions === null ||
      clicks > impressions ||
      !Number.isInteger(clicks) ||
      !Number.isInteger(impressions)
    )
      throw Error(
        "Use Queries.csv with English headers Query or Top queries, Clicks and Impressions.",
      );
    return {
      query,
      clicks,
      impressions,
      ctr: impressions ? clicks / impressions : null,
      position: metric(r.position || r.averageposition),
    };
  });
  return data.sort((a, b) => b.impressions - a.impressions);
}
export function httpUrl(raw: string) {
  try {
    const u = new URL(raw);
    if (/^https?:$/.test(u.protocol) && !u.username && !u.password) {
      u.hash = "";
      return u.href;
    }
  } catch {}
  return "";
}
export function links(rows: Row[]) {
  const seen = new Map<
    string,
    { source: string; target: string; date: string }
  >();
  for (const r of rows) {
    const source = httpUrl(
      r.linkingpage ||
        r.linkingurl ||
        r.sourceurl ||
        r.source ||
        r.page ||
        r.url ||
        r.linkingpages,
    );
    const raw = r.targeturl || r.target || r.targetpage || r.linkedpage;
    const target = httpUrl(raw);
    if (!source || (raw && !target))
      throw Error(
        "Use a linking page URL export, not a list of domain names. Check source and target URLs.",
      );
    seen.set(JSON.stringify([source, target]), {
      source,
      target,
      date: r.lastcrawled || r.discovered || r.firstdiscovered || "",
    });
  }
  return Array.from(seen.values());
}
function money(input: string, currency: string) {
  if (!input) return null;
  const match = /^(?:([a-z]{3})\s*)?(\d+(?:\.\d+)?)\s*([a-z]{3})?$/i.exec(
    input,
  );
  if (!match) return null;
  const code = (match[1] || match[3] || currency || "").toUpperCase();
  if (!/^[A-Z]{3}$/.test(code) || !Number.isFinite(+match[2])) return null;
  return { amount: +match[2], code };
}
export function catalog(rows: Row[], currency = "") {
  const products = new Map<
    string,
    { title: string; price: ReturnType<typeof money>; stock: boolean | null }
  >();
  for (const r of rows) {
    const id =
      r.variantsku ||
      r.sellersku ||
      r.sku ||
      r.retailerid ||
      r.skuid ||
      r.itemid ||
      r.offerid ||
      r.id ||
      r.gtin ||
      r.ean ||
      r.upc;
    if (!id || products.has(id))
      throw Error(
        "Each row needs a unique shared SKU or product ID. Check duplicates and blank IDs.",
      );
    const stock = key(
      r.availability || r.instock || r.stockstatus || r.inventorystatus || "",
    );
    const count = metric(
      r.variantinventoryqty ||
        r.inventoryquantity ||
        r.availablequantity ||
        r.stockquantity ||
        r.quantity ||
        r.stock ||
        r.inventory,
    );
    products.set(id, {
      title: r.title || r.name || r.productname || r.producttitle || "",
      price: money(
        r.variantprice ||
          r.price ||
          r.regularprice ||
          r.retailprice ||
          r.sellingprice,
        r.currency || r.currencycode || currency,
      ),
      stock: ["instock", "available", "true", "1", "yes"].includes(stock)
        ? true
        : ["outofstock", "soldout", "false", "0", "no"].includes(stock)
          ? false
          : count !== null
            ? count > 0
            : null,
    });
  }
  if (!products.size) throw Error("No products found.");
  return products;
}
export function compare(
  a: ReturnType<typeof catalog>,
  b: ReturnType<typeof catalog>,
) {
  return [...new Set([...a.keys(), ...b.keys()])].map((id) => {
    const left = a.get(id),
      right = b.get(id),
      notes: string[] = [];
    if (!left || !right)
      notes.push(!left ? "Only in channel export" : "Only in store export");
    else {
      if (!left.price || !right.price) notes.push("Price or currency missing");
      else if (left.price.code !== right.price.code)
        notes.push("Different currencies");
      else if (left.price.amount !== right.price.amount)
        notes.push("Price mismatch");
      if (left.stock === null || right.stock === null)
        notes.push("Availability unknown");
      else if (left.stock !== right.stock) notes.push("Availability mismatch");
      if (!left.title || !right.title) notes.push("Title missing");
      else if (left.title !== right.title) notes.push("Title differs");
    }
    return { id, left, right, notes };
  });
}

export function queryTotals(rows: ReturnType<typeof queries>) {
  let clicks = 0,
    impressions = 0;
  for (const row of rows) {
    clicks += row.clicks;
    impressions += row.impressions;
  }
  return {
    clicks,
    impressions,
    ctr: impressions ? clicks / impressions : null,
  };
}

export function auditCatalog(products: ReturnType<typeof catalog>) {
  return Array.from(products, ([id, product]) => {
    const issues: string[] = [];
    if (!product.title.trim()) issues.push("Missing title");
    if (!product.price) issues.push("Check price and currency");
    else if (product.price.amount === 0) issues.push("Review zero price");
    if (product.stock === null) issues.push("Unknown availability");
    return { id, product, issues };
  });
}

export function compareListings(
  store: ReturnType<typeof catalog>,
  listings: { sku: string; title: string }[],
) {
  const bySku = new Map(listings.map((item) => [item.sku, item.title]));
  return Array.from(new Set([...store.keys(), ...bySku.keys()]), (sku) => {
    const product = store.get(sku);
    const listed = bySku.get(sku);
    const check = !product
      ? "Only in channel response"
      : listed === undefined
        ? "Only in store data"
        : !product.title || !listed
          ? "Missing title"
          : product.title !== listed
            ? "Title differs"
            : "Matched";
    return { sku, store: product?.title, listed, check };
  });
}
