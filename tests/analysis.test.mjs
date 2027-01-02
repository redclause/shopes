import { test } from "node:test";
import assert from "node:assert/strict";
import {
  discover,
  domain,
  extractBacklinkEvidence,
} from "../src/app/backlink-maker/verification.ts";
import { extractProduct, gap, csvText } from "../src/lib/product-page.ts";
const url = "https://press.example/story/";
const read = (p) =>
  extractProduct(
    '<script type="application/ld+json">' +
      JSON.stringify({
        "@graph": [{ "@type": "Product", name: "Shoes", ...p }],
      }) +
      "</script>",
    url,
  );
test("graph offers preserve schema signals and missing reviews", () => {
  const p = read({
    sku: "abc",
    gtin13: "1234567890123",
    offers: {
      price: "11.25",
      priceCurrency: "gel",
      availability: "https://schema.org/InStock",
    },
  });
  assert.deepEqual(
    [
      p.title,
      p.price,
      p.currency,
      p.availability,
      p.sku,
      p.gtin,
      p.reviewCount,
    ],
    ["Shoes", 11.25, "GEL", "InStock", "abc", "1234567890123", undefined],
  );
  assert.equal(read({ aggregateRating: { reviewCount: 0 } }).reviewCount, 0);
});
test("ignore lists, comments, multiple variants and price ranges", () => {
  assert.equal(
    extractProduct(
      '<!-- <meta property="product:price:amount" content="14"> --><script type="application/ld+json">{"@type":"ItemList","itemListElement":[{"item":{"@type":"Product","name":"Wrong"}}]}</script>',
      url,
    ).title,
    undefined,
  );
  assert.equal(read({ offers: [{ price: 6 }, { price: 8 }] }).price, null);
  assert.equal(read({ offers: { price: "6–8" } }).price, null);
});
test("compare same currencies, guard mismatched identifiers", () => {
  const own = { price: 100, currency: "GEL", gtin: "1234567890123" };
  assert.equal(gap(own, { ...own, price: 110 }), 10);
  assert.equal(gap(own, { ...own, currency: "USD" }), null);
  assert.equal(gap(own, { ...own, gtin: "6234567890123" }), null);
  assert.equal(gap(own, { ...own, price: 0 }), null);
});
test("referring pages use actual links, unique hosts and HTML base", () => {
  const html =
    '<base href="/guide/"><a href="next/">More</a><a title=" href=https://fake.example/" href="https://www.shop.example/a/" rel="ugc sponsored"><img alt="Bag"></a><a href="https://shop.example/b">B</a><a href="//other.example/">Other</a><a href="//other.example.evil.com/">Wrong</a>';
  const result = discover(html, url, [
    "fake.example",
    "shop.example",
    "other.example",
  ]);
  assert.deepEqual(result.links, ["https://press.example/guide/next/"]);
  assert.deepEqual(
    result.hits.map((x) => [x.host, x.anchorText, x.isNofollow]),
    [
      ["shop.example", "Bag", true],
      ["other.example", "Other", false],
    ],
  );
  assert.equal(domain("WWW.Shop.example/p"), "shop.example");
});
test("exclude internal domains, credentials and inert HTML", () => {
  const html =
    '<a href="/">self</a><template><a href="//shop.example">X</a></template><a href="https://user:secret@shop.example">Bad</a>';
  assert.equal(
    discover(html, url, ["press.example", "shop.example"]).hits.length,
    0,
  );
  assert.equal(
    extractBacklinkEvidence(html, url, "https://shop.example/"),
    null,
  );
});
test("quote CSV and neutralize formulas", () =>
  assert.equal(csvText([[" =cmd", 'A"B']]), '"\' =cmd","A""B"'));
test("equal variant prices are usable without fabricating SKU or discount",()=>{
 const offers=["S","M","L","XL"].map(name=>({price:"230.0",priceCurrency:"EUR",availability:"https://schema.org/InStock",itemOffered:{name,sku:""}}))
 const p=read({offers})
 assert.deepEqual([p.price,p.currency,p.sku,p.originalPrice,p.availability,p.offerCount],[230,"EUR",undefined,undefined,"InStock",4])
 assert.equal(p.offers[1].name,"M")
})
test("different offers show ranges only for complete prices in a single currency",()=>{
 const a={price:12,priceCurrency:"USD",availability:"InStock",sku:"S"}
 const b={price:19,priceCurrency:"USD",availability:"OutOfStock",sku:"M"}
 const p=read({offers:[a,b]})
 assert.deepEqual(p.priceRange,{min:12,max:19})
 assert.equal(p.availability,"Varies by offer")
 assert.equal(p.sku,undefined)
 assert.equal(gap(p,{price:17,currency:"USD"}),null)
 for(const row of [null,{...b,priceCurrency:"EUR"},{...b,price:""}]){
 const bad=read({offers:[a,row]})
 assert.equal(bad.price,null)
 assert.equal(bad.priceRange,undefined)
 }
})
