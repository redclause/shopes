import { extractProduct } from "./product-page.ts";
export function listingSnapshot(html: string) {
  if (
    !html ||
    html.length > 5242880 ||
    !/<(?:html|head|meta|script)\b/i.test(html)
  )
    throw Error("Choose a saved HTML product page up to 5 MB.");
  const product = extractProduct(html, "");
  if (
    !product.title ||
    /^(access denied|forbidden|just a moment|attention required|robot check|captcha|403\b|sign in\b)/i.test(
      product.title,
    ) ||
    (!product.productSchema &&
      !product.price &&
      !(product.description && (product.imageCount || product.htmlImages)))
  )
    throw Error(
      "This file lacks product details. Save the visible listing, not a sign-in or access screen.",
    );
  if (product.canonical) {
    try {
      const u = new URL(product.canonical);
      if (/^https?:$/.test(u.protocol) && !u.username && !u.password)
        product.url = u.origin + u.pathname;
    } catch {}
  }
  return product;
}
