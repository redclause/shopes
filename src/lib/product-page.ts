import type { ProductData } from "./product-intelligence";
function attrs(tag: string): Record<string, string> {
  const result: Record<string, string> = {};
  const pattern = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(tag)) !== null)
    result[match[1].toLowerCase()] = (
      match[2] ??
      match[3] ??
      match[4] ??
      ""
    ).trim();
  return result;
}

function clean(value: string): string {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function readProductJsonLd(html: string): Record<string, unknown> | null {
  const scripts =
    html.match(
      /<script\b[^>]*type\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json')[^>]*>[\s\S]*?<\/script\s*>/gi,
    ) || [];
  for (const script of scripts) {
    const body = script
      .replace(/^<[\s\S]*?>/, "")
      .replace(/<\/script\s*>$/i, "")
      .trim();
    try {
      const root = JSON.parse(body) as unknown;
      const queue: unknown[] = Array.isArray(root) ? [...root] : [root];
      for (let i = 0; i < queue.length; i++) {
        const item = queue[i];
        if (!item || typeof item !== "object") continue;
        const record = item as Record<string, unknown>;
        if (Array.isArray(record["@graph"])) queue.push(...record["@graph"]);
        const type = record["@type"];
        if (
          (typeof type === "string" && /(?:^|\/)product$/i.test(type)) ||
          (Array.isArray(type) &&
            type.some(
              (v) => typeof v === "string" && /(?:^|\/)product$/i.test(v),
            ))
        )
          return record;
        if (record.mainEntity) queue.push(record.mainEntity);
      }
    } catch {
      /* Ignore invalid structured data; the page can still be inspected. */
    }
  }
  return null;
}

function textValue(value: unknown): string {
  if (typeof value === "string" || typeof value === "number")
    return String(value).trim();
  if (value && typeof value === "object" && "name" in value)
    return textValue((value as { name?: unknown }).name);
  return "";
}

function amount(raw:string) {
 const value=/^\d+(?:\.\d+|,\d{1,2})?$/.test(raw)?Number(raw.replace(",", ".")):NaN
 return Number.isFinite(value)&&value>0?value:undefined
}
function multipleOffers(raw:unknown) {
 if(!Array.isArray(raw)||raw.length<2)return undefined
 const offers=raw.slice(0,500).map((entry,i)=>{
  const offer=entry&&typeof entry==="object"?entry:{}
  const item=offer.itemOffered
  const currency=textValue(offer.priceCurrency).toUpperCase()
  return {
   name:(textValue(item?.name)||textValue(offer.name)||"Offer "+(i+1)).slice(0,140),
   price:amount(textValue(offer.price)),
   currency:/^[A-Z]{3}$/.test(currency)?currency:undefined,
   sku:(textValue(item?.sku)||textValue(offer.sku)).slice(0,100)||undefined,
   availability:textValue(offer.availability).split("/").pop()?.slice(0,60)||undefined
  }
 })
 const complete=offers.length===raw.length
 const first=offers[0]
 const currency=complete&&offers.every(x=>x.currency===first.currency)?first.currency:undefined
 const prices=offers.flatMap(x=>x.price===undefined?[]:[x.price])
 const min=Math.min(...prices),max=Math.max(...prices)
 const priced=currency&&prices.length===raw.length
 return {
  offers:offers.slice(0,100),offerCount:raw.length,currency,
  price:priced&&min===max?min:null,
  priceRange:priced&&min!==max?{min,max}:undefined,
  sku:complete&&offers.every(x=>x.sku===first.sku)?first.sku:undefined,
  availability:complete&&offers.every(x=>x.availability===first.availability)?first.availability:
    complete&&offers.every(x=>x.availability)?"Varies by offer":undefined
 }
}
export function listingPrice(p: ProductData) {
 if(p.priceRange)return [p.currency,p.priceRange.min+"–"+p.priceRange.max].filter(Boolean).join(" ")
 return p.price?[p.currency,p.price].filter(Boolean).join(" "):undefined
}
export function extractProduct(html: string, url: string): ProductData {
  html = html.replace(/<!--[\s\S]*?-->/g, "");
  const schema = readProductJsonLd(html);
  html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, " ");
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i);
  const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
  const linkTags = html.match(/<link\b[^>]*>/gi) || [];
  const imageTags = html.match(/<img\b[^>]*>/gi) || [];
  const meta: Record<string, string> = {};
  for (const tag of metaTags) {
    const a = attrs(tag);
    const key = (a.property || a.name || a.itemprop || "").toLowerCase();
    if (key && a.content) meta[key] = a.content;
  }

  const offersRaw = schema?.offers;
  const multi=multipleOffers(offersRaw);
  const offer = Array.isArray(offersRaw)
    ? offersRaw.length === 1
      ? offersRaw[0]
      : null
    : offersRaw;
  const offerObj =
    offer && typeof offer === "object"
      ? (offer as Record<string, unknown>)
      : {};
  const aggregate =
    schema?.aggregateRating && typeof schema.aggregateRating === "object"
      ? (schema.aggregateRating as Record<string, unknown>)
      : {};
  const description =
    textValue(schema?.description) ||
    meta.description ||
    meta["og:description"] ||
    meta["product:description"] ||
    "";
  const title =
    textValue(schema?.name) || meta["og:title"] || clean(titleMatch?.[1] || "");
  const priceRaw =
    textValue(offerObj.price) ||
    meta["product:price:amount"] ||
    textValue(schema?.price);
  const parsedPrice = /^\d+(?:\.\d+|,\d{1,2})?$/.test(priceRaw)
    ? Number(priceRaw.replace(",", "."))
    : NaN;
  const currency =
    textValue(offerObj.priceCurrency) || meta["product:price:currency"] || "";
  const specs = Array.isArray(offerObj.priceSpecification) ? offerObj.priceSpecification : [offerObj.priceSpecification];
  const previous = specs.find(spec => spec && /^(?:https?:\/\/schema\.org\/)?StrikethroughPrice$/i.test(textValue(spec.priceType)) && textValue(spec.priceCurrency).toUpperCase()===currency.toUpperCase());
  const prior = Number(textValue(previous?.price));
  const image = schema?.image;
  const platform=/cdn\.shopify\.com|Shopify\.theme/i.test(html)?"Shopify":/woocommerce|wp-content\/plugins\/woocommerce/i.test(html)?"WooCommerce":/wp-content\//i.test(html)?"WordPress":undefined
  const pathOf=(src:string)=>{if(!src?.trim())return "";try{const a=new URL(src,url||undefined);if(a.protocol==="https:"&&!a.port&&!a.username&&!a.password&&!/(?:^|[_.\/-])(?:logo|icon|avatar|placeholder|pixel|banner)(?:[_.\/-]|$)/i.test(a.pathname))return a.origin+a.pathname}catch{}return ""}
  const rawImages=(Array.isArray(image)?image:[image]).map(x=>typeof x==="string"?x:textValue(x?.contentUrl||x?.url))
  if(!rawImages.some(Boolean)&&schema&&meta["og:image"])rawImages.push(meta["og:image"]);const imagePaths=new Set(rawImages.map(pathOf).filter(Boolean))
  const photo=[...imagePaths][0]
  const related=imageTags.filter(tag=>{const a=attrs(tag);return imagePaths.has(pathOf(a.src||a["data-src"]||""))})

  const imageCount = imagePaths.size || 0;
  const imagesWithAlt = new Set(related.filter((tag) =>
    Boolean(attrs(tag).alt?.trim()),
  ).map(tag=>pathOf(attrs(tag).src||attrs(tag)["data-src"]))).size;
  let canonical = "";
  for (const tag of linkTags) {
    const a = attrs(tag);
    if ((a.rel || "").toLowerCase().split(/\s+/).includes("canonical"))
      canonical = a.href || "";
  }
  const ratingValue = Number(
    textValue(aggregate.ratingValue) || meta["product:rating"] || "",
  );
  const reviews =
    textValue(aggregate.reviewCount) ||
    textValue(aggregate.ratingCount) ||
    meta["product:review_count"] ||
    "";
  const reviewCount = /^\d+$/.test(reviews) ? Number(reviews) : NaN;
  const availability =
    multi?.availability || textValue(offerObj.availability) || textValue(schema?.availability) || meta["product:availability"] || "";
  const brand = textValue(schema?.brand) || "";
  const category = textValue(schema?.category) || "";
  return {
    url,
    offers:multi?.offers,offerCount:multi?.offerCount,priceRange:multi?.priceRange,
    sku: (textValue(schema?.sku)||multi?.sku||textValue(offerObj.sku)).slice(0, 100) || undefined,
    gtin: [
      schema?.gtin,
      schema?.gtin13,
      schema?.gtin14,
      schema?.gtin12,
      schema?.gtin8,
    ]
      .map(textValue)
      .find((x) => /^(?:\d{8}|\d{12,14})$/.test(x)),
    originalPrice: /^[a-z]{3}$/i.test(currency) && parsedPrice>0 && prior>parsedPrice && Number.isFinite(prior) ? prior : undefined,
    htmlImages:imageTags.length,photo,platform,
    seoTitle:clean(titleMatch?.[1]||"").slice(0,500)||undefined,
    metaDescription:clean(meta.description||"").slice(0,1200)||undefined,
    id:textValue(schema?.productID).slice(0,120)||undefined,
    color:textValue(schema?.color).slice(0,100)||undefined,
    size:textValue(schema?.size).slice(0,100)||undefined,
    title: clean(title).slice(0, 500) || undefined,
    description: clean(description).slice(0, 5000) || undefined,
    price: multi ? multi.price : Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : null,
    currency: multi ? multi.currency : /^[a-z]{3}$/i.test(currency) ? currency.toUpperCase() : undefined,
    brand: brand || undefined,
    category: category || undefined,
    imageCount,
    imagesWithAlt,
    canonical: canonical || undefined,
    productSchema: Boolean(schema),
    availability: availability ? availability.split("/").pop() : undefined,
    rating:
      Number.isFinite(ratingValue) && ratingValue > 0 && ratingValue <= 5
        ? ratingValue
        : undefined,
    reviewCount:
      Number.isFinite(reviewCount) && reviewCount >= 0
        ? reviewCount
        : undefined,
    source: "url",
  };
}

export function gap(own: ProductData, other: ProductData) {
  if (
    own.error ||
    other.error ||
    !own.price ||
    !other.price ||
    !own.currency ||
    own.currency !== other.currency
  )
    return null;
  if (
    own.gtin &&
    other.gtin &&
    own.gtin.padStart(14, "0") !== other.gtin.padStart(14, "0")
  )
    return null;
  return Math.round(((other.price - own.price) * 1000) / own.price) / 10;
}
export function csvText(rows: (string | number)[][]) {
  return rows
    .map((row) =>
      row
        .map((x) => {
          const v = String(x);
          return (
            '"' +
            (/^[\s\u0000-\u001f]*[=+@-]/.test(v) ? "'" : "") +
            v.replaceAll('"', '""') +
            '"'
          );
        })
        .join(","),
    )
    .join("\r\n");
}
