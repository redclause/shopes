import test from "node:test";
import assert from "node:assert/strict";
import {
  targets,
  terms,
  related,
  pageAddress,
} from "../src/lib/product-research.ts";
import { catalogPreview } from "../src/lib/store-page.ts";
import { extractProduct } from "../src/lib/product-page.ts";

test("compare distinct public pages only", () => {
  assert.equal(pageAddress("javascript:alert(1)"), "");
  assert.equal(pageAddress("https://a:b@shop.com"), "");
  assert.throws(() => targets("a.com", ["https://A.com/#review"]));
  assert.throws(() => targets("a.com", []));
  assert.throws(() => targets("a.com", Array(5).fill("b.com")));
  assert.equal(targets("a.com", ["b.com"]).competitors[0], "https://b.com/");
});
test("search prioritizes titles, keeps Georgian and excludes unrelated products", () => {
  const p = { title: "წითელი ჩანთა", description: "with leather" };
  assert.deepEqual(terms(p), ["წითელი", "ჩანთა", "leather"]);
  assert.deepEqual(
    related([{ description: "ჩანთა" }, p, { title: "belt" }], "ჩანთა"),
    [p, { description: "ჩანთა" }],
  );
});
test("discovery accepts missing SKU and resolves product links without changing sync", () => {
  const blocks = [
    JSON.stringify([
      { "@type": "Product", name: "Shoe", url: "/shoe" },
      { "@type": "Product", name: "Belt", url: "javascript:alert(1)" },
    ]),
  ];
  assert.equal(catalogPreview(blocks).rows.length, 0);
  assert.deepEqual(
    catalogPreview(blocks, "https://a.com/list").rows.map((p) => p.url).sort(),
    ["", "https://a.com/shoe"],
  );
});
test("only same currency explicit higher strikethrough prices count", () => {
  const parse = (price, priceCurrency, priceType = "StrikethroughPrice") =>
    extractProduct(
      '<script type="application/ld+json">' +
        JSON.stringify({
          "@type": "Product",
          name: "Bag",
          offers: {
            price: 50,
            priceCurrency: "USD",
            priceSpecification: [{ price, priceCurrency, priceType }],
          },
        }) +
        "</script>",
      "https://a.com",
    ).originalPrice;
  assert.equal(parse(75, "USD"), 75);
  assert.equal(parse(75, "EUR"), undefined);
  assert.equal(parse(45, "USD"), undefined);
  assert.equal(parse(75, "USD", "ListPrice"), undefined);
});
