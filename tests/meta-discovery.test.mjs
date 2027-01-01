import test from "node:test";
import assert from "node:assert/strict";
import {
  checkCatalog,
  findCatalogs,
  scanMeta,
} from "../src/lib/meta-catalog.ts";
import { reportCsv, reportRows } from "../src/lib/meta-report.ts";
import {
  metaConfig,
  metaOrigin,
  metaCookie,
  open,
  seal,
} from "../src/lib/meta-session.ts";

function graph(t, reply) {
  return t.mock.method(globalThis, "fetch", async (u, options) => {
    assert.equal(u.origin, "https://graph.facebook.com");
    assert.equal(options.headers.Authorization, "Bearer current");
    assert.equal(options.redirect, "manual");
    assert.equal(options.method || "GET", "GET");
    return Response.json(reply(u.pathname.slice(7), u.searchParams));
  });
}
const permissions = {
  data: [{ permission: "catalog_management", status: "granted" }],
};
test("catalog-only login reads assigned catalog pages without requesting business management", async (t) => {
  const log = graph(t, (path, q) => {
    if (path === "me/permissions") return permissions;
    assert.equal(path, "me/assigned_product_catalogs");
    return q.has("after")
      ? { data: [{ id: "2", name: "Two" }] }
      : {
          data: [{ id: "1", name: "One" }],
          paging: {
            next: "https://example.org/ignored",
            cursors: { after: "safe" },
          },
        };
  });
  const result = await findCatalogs("current");
  assert.deepEqual(result.match.catalogs, [
    { id: "1", name: "One" },
    { id: "2", name: "Two" },
  ]);
  assert.equal(log.mock.callCount(), 3);
});
test("denied catalog permission is distinct from an empty list", async (t) => {
  const log = graph(t, () => ({
    data: [{ permission: "catalog_management", status: "declined" }],
  }));
  assert.equal((await findCatalogs("current")).denied, true);
  assert.equal(log.mock.callCount(), 1);
});
test("catalog-only discovery handles no assignments", async (t) => {
  graph(t, (path) => (path === "me/permissions" ? permissions : { data: [] }));
  assert.deepEqual(await findCatalogs("current"), {
    choices: [],
    match: undefined,
    partial: false,
  });
});
test("keep business picker if assigned catalog edge fails", async (t) => {
  graph(t, (path) => {
    if (path === "me/permissions")
      return {
        data: [
          ...permissions.data,
          { permission: "business_management", status: "granted" },
        ],
      };
    if (path === "me/businesses") return { data: [{ id: "123", name: "A" }] };
    if (path === "me/assigned_product_catalogs")
      return { error: "unavailable" };
    return { data: [] };
  });
  const result = await findCatalogs("current");
  assert.equal(result.partial, true);
  assert.equal(result.choices[0].id, "123");
});
test("manual catalog lookup rejects mismatched IDs, non-catalogs and paths", async (t) => {
  const mock = graph(t, (path) =>
    path === "5"
      ? { id: "6", name: "Catalog", product_count: 0 }
      : { id: path, name: "Not a catalog" },
  );
  await assert.rejects(checkCatalog("current", "../me"));
  await assert.rejects(checkCatalog("current", "5"));
  await assert.rejects(scanMeta("current", "", "6"));
  assert.equal(mock.mock.callCount(), 2);
});
test("direct scans confirm access on every scan including empty catalogs", async (t) => {
  const mock = graph(t, (path) =>
    path === "5"
      ? { id: "5", name: "Catalog", product_count: 0 }
      : { data: [] },
  );
  assert.deepEqual(await checkCatalog("current", "5"), {
    id: "5",
    name: "Catalog",
  });
  assert.deepEqual(await (await scanMeta("current", "", "5")).json(), {
    rows: [],
  });
  assert.equal(mock.mock.callCount(), 3);
});
test("ten item report filters by name, SKU, stock and warnings without changing totals", () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({
    sku: "ID-" + i,
    title: i === 1 ? "" : "Blue",
    price: i === 3 ? "$0.00" : "$1.25",
    availability: i < 7 ? "IN_STOCK" : "out of stock",
  }));
  const r = reportRows(rows, "blue", "out of stock");
  assert.deepEqual(
    [r.available, r.sold, r.flagged, r.visible.length],
    [7, 3, 2, 3],
  );
  assert.equal(
    reportRows(rows, "id-3", "issues").visible[0].warnings[0],
    "Review zero price",
  );
  assert.equal(reportRows(rows, "id-4", "issues").visible.length, 0);
});
test("CSV quotes controls and neutralizes spreadsheet formulas", () => {
  const r = reportRows(
    [
      {
        sku: "+1",
        title: ' =HYPERLINK("x")',
        price: "$3.00",
        availability: "in stock",
      },
    ],
    "",
    "all",
  );
  const csv = reportCsv(r.visible);
  assert.ok(csv.includes(`"'+1"`));
  assert.ok(csv.includes(`"' =HYPERLINK(""x"")"`));
});
test("pin HTTPS callback origin, configuration ID and app-bound cookie", async () => {
  Object.assign(process.env, {
    SHOPES_META_ENABLED: "true",
    META_APP_ID: "1",
    META_APP_SECRET: "fake",
    AUTH_SECRET: "test-key",
    META_LOGIN_CONFIG_ID: "234",
    AUTH_URL: "http://shopes.example",
  });
  assert.equal(metaConfig(), null);
  process.env.AUTH_URL = "https://shopes.example/api/auth";
  assert.equal(metaOrigin(), "https://shopes.example");
  assert.equal(metaConfig().params.config_id, "234");
  const cookie = await seal(metaCookie, "s", "secret", 45);
  process.env.META_APP_ID = "2";
  assert.equal(await open(metaCookie, "s", cookie.value), undefined);
});

test("failed catalog enumeration still allows a manual access check", async (t) => {
  graph(t, (path) => {
    if (path === "me/permissions") return permissions;
    if (path === "987")
      return { id: "987", name: "My shop", product_count: 10 };
    return { error: "unavailable" };
  });
  assert.deepEqual(await findCatalogs("current"), {
    choices: [],
    partial: true,
  });
  assert.equal((await checkCatalog("current", "987")).name, "My shop");
});

test("all loaded portfolios contribute to a single deduplicated picker", async t=>{
  graph(t,path=>{
    if(path==="me/permissions")return {data:[...permissions.data,{permission:"business_management",status:"granted"}]};
    if(path==="me/businesses")return {data:[{id:"1"},{id:"2"}]};
    return {data:[{id:"7"},{id:path.startsWith("1/")?"8":"9"}]};
  });
  const result=await findCatalogs("current");
  assert.deepEqual(result.match.catalogs.map(c=>c.id),["7","8","9"]);
  assert.equal(result.match.id,"");
});

test("selected grants are verified with the user's token and limited to this app", async t=>{
  const {selectedCatalogs}=await import("../src/lib/meta-catalog.ts");
  let app_id="123";
  const mock=t.mock.method(globalThis,"fetch",async (url,options)=>{
    assert.equal(url.origin,"https://graph.facebook.com");
    assert.equal(url.searchParams.has("input_token"),false);
    if(options.method==="POST"){
      assert.equal(options.redirect,"manual");
      assert.equal(options.headers.Authorization,"Bearer 123|secret");
      const [req]=JSON.parse(options.body.get("batch"));
      assert.equal(req.relative_url,"debug_token?input_token=sample%26token");
      const data={app_id,is_valid:true,granular_scopes:[
        {scope:"other",target_ids:["1"]},
        {scope:"catalog_management",target_ids:["2","2","3","../me"]},
      ]};
      return Response.json([{code:200,body:JSON.stringify({data})}]);
    }
    assert.equal(options.headers.Authorization,"Bearer sample&token");
    return Response.json(url.pathname.endsWith("/2")?{id:"2",name:"Shoes",product_count:0}:{error:"denied"});
  });
  assert.deepEqual(await selectedCatalogs("sample&token","123","secret"),{catalogs:[{id:"2",name:"Shoes"}],partial:true});
  assert.equal(mock.mock.callCount(),3);
  app_id="456";
  await assert.rejects(selectedCatalogs("sample&token","123","secret"));
  assert.equal(mock.mock.callCount(),4);
});
