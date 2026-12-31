import type { Row } from "./store-reports";
type WooProduct = {
  id: number;
  sku: string;
  name: string;
  images?: { src: string }[];
  description?: string;
  is_in_stock: boolean;
  prices: { currency_code: string; price: string; currency_minor_unit: number };
  type: string;
};
type ShopifyProduct = {
  title: string;
  featuredImage?: { url: string } | null;
  description?: string;
  variants: {
    nodes: {
      id: string;
      sku: string;
      availableForSale: boolean;
      price: { amount: string; currencyCode: string };
    }[];
    pageInfo: { hasNextPage: boolean };
  };
};
const query = `query Catalog($after:String) {
 products(first:20,after:$after){
 pageInfo{hasNextPage endCursor}
 nodes{title featuredImage{url} description(truncateAt:500) variants(first:15){pageInfo{hasNextPage} nodes{id sku availableForSale price{amount currencyCode}}}}
 }
}`;
async function request(url: string, body?: object, signal?: AbortSignal) {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
    headers: body ? { "Content-Type": "application/json" } : {},
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    cache: "no-store",
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(12000)])
      : AbortSignal.timeout(12000),
  });
  if (!response.ok || !response.body)
    throw Error("Store API unavailable. Use a catalog export.");
  const reader = response.body.getReader(),
    decoder = new TextDecoder();
  let bytes = 0,
    text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.length;
    if (bytes > 2000000) {
      await reader.cancel();
      throw Error("Store response too large. Use a catalog export.");
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}
export async function storefront(
  url: string,
  platform: string,
  signal?: AbortSignal,
) {
  const root = new URL(url);
  if (
    root.protocol !== "https:" ||
    root.username ||
    root.password ||
    root.port ||
    root.search ||
    root.hash ||
    root.pathname !== "/" ||
    !/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(root.hostname) ||
    /\.(local|internal|localhost)$/.test(root.hostname)
  )
    throw Error("Use the HTTPS store origin without a path.");
  const rows: Row[] = [];
  let after: string | null = null;
  for (let page = 1; page <= 10; page++) {
    if (platform === "Shopify") {
      if (!root.hostname.endsWith(".myshopify.com"))
        throw Error("Enter your https://name.myshopify.com store address.");
      const result = await request(
        root.origin + "/api/2026-10/graphql.json",
        {
          query,
          variables: { after },
        },
        signal,
      );
      if (result.errors?.length || !result.data?.products)
        throw Error("Public Storefront API unavailable. Use a Shopify export.");
      const products = result.data.products;
      for (const product of products.nodes as ShopifyProduct[]) {
        if (product.variants.pageInfo.hasNextPage)
          throw Error("More than 15 variants. Import a full Shopify export.");
        for (const v of product.variants.nodes)
          rows.push({
            sku: v.sku,
            id: v.id,
            title: product.title,
            image: product.featuredImage?.url || "",
            description: product.description || "",
            availability: String(v.availableForSale),
            price: v.price.amount,
            currency: v.price.currencyCode,
          });
      }
      if (!products.pageInfo.hasNextPage) return rows;
      after = products.pageInfo.endCursor;
    } else if (platform === "WooCommerce") {
      const items: WooProduct[] = await request(
        root.origin + "/wp-json/wc/store/v1/products?per_page=50&page=" + page,
        undefined,
        signal,
      );
      if (!Array.isArray(items)) throw Error("Invalid Store API response.");
      for (const p of items) {
        if (p.type !== "simple")
          throw Error(
            "For variable or grouped products use a full WooCommerce export.",
          );
        const { price, currency_minor_unit: digits, currency_code } = p.prices;
        rows.push({
          sku: p.sku,
          id: String(p.id),
          title: p.name,
          image: p.images?.[0]?.src || "",
          description: p.description || "",
          availability: String(p.is_in_stock),
          price:
            /^\d+$/.test(price) &&
            Number.isInteger(digits) &&
            digits >= 0 &&
            digits <= 6
              ? (Number(price) / 10 ** digits).toFixed(digits)
              : "",
          currency: currency_code,
        });
      }
      if (items.length < 50) return rows;
    } else throw Error("Unsupported store type.");
  }
  throw Error("Store exceeds the ten-page limit. Use a full export.");
}
