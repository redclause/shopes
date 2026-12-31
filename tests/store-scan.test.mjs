import test from "node:test";
import assert from "node:assert/strict";
import {
  publicCatalog,
  productLinks,
  productChecks,
} from "../src/lib/store-page.ts";
import {
  channelUrl,
  scanPages,
  storeUrl,
  catalogTasks,
  prioritize,
  exportTasks,
  pageTasks,
} from "../src/lib/scan-report.ts";
import { readRows } from "../src/lib/store-reports.ts";
const base = "https://shop.example/";
test("store sample is bounded, unique and same-origin", () => {
  assert.throws(() => storeUrl("https://name:password@shop.example"));
  assert.equal(storeUrl("shop.example#fragment").href, base);
  assert.deepEqual(
    productLinks(
      [
        "//third.example/p/a",
        "/p/a?delete=1",
        "/p/a",
        "/p/a#1",
        "/products/b",
        "/en/product/c",
        "/p/d",
        "/p/e",
      ],
      base,
    ),
    ["p/a", "products/b", "en/product/c", "p/d"].map((s) => base + s),
  );
});
test("product checks resolve linked offers and images", () => {
  const data = {
    "@graph": [
      {
        "@type": "Product",
        name: "Lamp",
        image: { "@id": "img" },
        offers: { "@id": "offer" },
      },
      { "@id": "img", url: base + "lamp.jpg" },
      {
        "@id": "offer",
        lowPrice: 12,
        priceCurrency: "GEL",
        availability: "OutOfStock",
      },
    ],
  };
  const items = productChecks([JSON.stringify(data)], "/products/lamp");
  assert.equal(items.length, 4);
  assert.ok(items.every((x) => x.status === "pass"));
  assert.equal(productChecks(["{"], "/p/a")[0].id, "product-schema");
  assert.deepEqual(productChecks([], "/"), []);
  assert.equal(
    productChecks(['{"@type":"Product"}'], "/p/a").filter(
      (x) => x.status === "warning",
    ).length,
    4,
  );
});
test("partial results survive failed child requests, cancellation stops requests", async (t) => {
  let seen = [];
  t.mock.method(globalThis, "fetch", async (path, init) => {
    assert.equal(path, "/api/audit");
    const { url, store } = JSON.parse(init.body);
    assert.equal(store, true);
    seen.push(url);
    if (url === base + "p/b")
      return Response.json({ error: "timeout" }, { status: 504 });
    return Response.json({
      url,
      findings: [],
      productPages: [
        base + "p/a",
        base + "p/b",
        "https://external.example/p/c",
      ],
    });
  });
  const res = await scanPages(
    new URL(base),
    true,
    new AbortController().signal,
    () => {},
  );
  assert.deepEqual(res.checked, [base, base + "p/a"]);
  assert.match(res.errors[0], /timeout/);
  await assert.rejects(
    scanPages(new URL(base), true, AbortSignal.abort(), () => {}),
    { name: "AbortError" },
  );
  assert.equal(seen.length, 3);
});
test("one actionable heading finding when H1 is absent", () => {
  const findings = ["h1", "heading-content"].map((id) => ({
    id,
    title: id,
    status: "warning",
    detail: "Found 0 headings",
  }));
  assert.equal(pageTasks({ url: base, findings }).length, 1);
});
test("catalog flags individual duplicates and missing fields, allows sold out items", () => {
  const tasks = prioritize(
    catalogTasks(
      readRows(
        "SKU,Title,Price,Availability\nA,Lamp,10 GEL,out_of_stock\nA,,bad,unknown\n,Hat,0,in stock",
      ),
    ),
  );
  assert.equal(tasks.filter((t) => t.issue === "Duplicate ID").length, 2);
  assert.equal(new Set(tasks.map((t) => t.id)).size, tasks.length);
  for (const issue of [
    "Missing ID",
    "Missing product title",
    "Check product price",
    "Zero price",
    "Check availability",
  ])
    assert.ok(
      tasks.some((t) => t.issue === issue),
      issue,
    );
  assert.equal(tasks.filter((t) => t.subject.includes("Lamp")).length, 1);
  assert.equal(tasks[0].priority, "High");
  assert.equal(tasks.at(-1).priority, "Medium");
  assert.throws(() => catalogTasks([{ color: "Blue" }]));
});
test("Shopify variant rows inherit parent content and ignore gallery rows", () => {
  assert.deepEqual(
    catalogTasks(
      readRows(
        "Handle,Title,Variant SKU,Variant Price,Variant Inventory Qty,Image Src\nlamp,Lamp,A,10 GEL,0,l.jpg\nlamp,,B,11 GEL,3,\nlamp,,,,,extra.jpg",
      ),
    ),
    [],
  );
});
test("export quotes spreadsheet formulas and tracks reviewed tasks", () => {
  const [task] = catalogTasks([
    { sku: "=1+1", title: "Hat", price: "-1", stock: "yes" },
  ]);
  const csv = exportTasks([task], new Set([task.id]));
  assert.ok(csv.includes("'=1+1"));
  assert.ok(csv.includes("'-1"));
  assert.match(csv, /Reviewed/);
});
test("website scan recognizes custom Shopify domains and WooCommerce without guessing untrusted API hosts", () => {
  assert.deepEqual(
    publicCatalog(
      '<script>Shopify.shop = "demo-store.myshopify.com";</script>',
      base,
    ),
    { platform: "Shopify", origin: "https://demo-store.myshopify.com" },
  );
  assert.deepEqual(publicCatalog("", "https://demo.myshopify.com/"), {
    platform: "Shopify",
    origin: "https://demo.myshopify.com",
  });
  assert.deepEqual(
    publicCatalog(
      '<link href="/wp-content/plugins/woocommerce/item.css">',
      base,
    ),
    { platform: "WooCommerce", origin: "https://shop.example" },
  );
  assert.equal(
    publicCatalog('Shopify.shop="demo.myshopify.com.evil.com"', base),
    undefined,
  );
  assert.equal(publicCatalog("<!-- /wp-json/wc/store/ -->", base), undefined);
  assert.equal(
    publicCatalog("/wp-json/wc/store/", base + "product/lamp"),
    undefined,
  );
});
test("marketplace modes accept public product domains and reject lookalikes", () => {
  assert.equal(
    channelUrl("www.amazon.co.uk/dp/example", "Amazon").hostname,
    "www.amazon.co.uk",
  );
  assert.equal(
    channelUrl("shop.tiktok.com/view/product/123", "TikTok Shop").hostname,
    "shop.tiktok.com",
  );
  assert.throws(() => channelUrl("amazon.com.example.org", "Amazon"));
  assert.throws(() => channelUrl("faketiktok.com", "TikTok Shop"));
});
