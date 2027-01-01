import { test } from "node:test";
import assert from "node:assert/strict";
import { catalogPreview } from "../src/lib/store-page.ts";
import { catalog } from "../src/lib/store-reports.ts";
test("CMS independent product extraction resolves referenced offers and preserves zero", () => {
  const item = {
    "@type": "Product",
    sku: "S-1",
    name: "Example",
    offers: { "@id": "#offer" },
  };
  const data = catalogPreview([
    JSON.stringify({
      "@graph": [
        item,
        {
          "@id": "#offer",
          price: 0,
          priceCurrency: "USD",
          availability: "https://schema.org/InStock",
        },
        item,
        { "@type": "Product" },
      ],
    }),
  ]);
  assert.equal(data.missing, 1);
  assert.equal(data.duplicates, 1);
  assert.equal(data.rows.length, 1);
  const product = catalog(data.rows).get("S-1");
  assert.equal(product.stock, true);
  assert.equal(product.price.amount, 0);
});
test("generic websites and malformed markup do not create catalog items", () => {
  assert.deepEqual(
    catalogPreview([
      "broken",
      JSON.stringify({ "@type": "WebSite", name: "Web" }),
    ]).rows,
    [],
  );
  const data = catalogPreview([
    JSON.stringify(
      Array.from({ length: 101 }, (_, i) => ({
        "@type": "Product",
        productID: i,
      })),
    ),
  ]);
  assert.equal(data.rows.length, 100);
  assert.equal(data.limited, true);
});
