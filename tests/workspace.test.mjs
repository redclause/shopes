import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { workspaceRequest } from "../src/lib/workspace-api.ts";
import {
  duplicates,
  internal,
  permitted,
  rules,
  sitemap,
} from "../src/lib/crawl.ts";
import { report } from "../src/lib/ads-planner.ts";
import { performanceReport, queryPages } from "../src/lib/search-console.ts";
import { clean, matches, projectProperty } from "../src/lib/workspace.ts";
const url = "https://store.example.com";
function storage() {
  const conn = new DatabaseSync(":memory:");
  conn.exec(
    readFileSync(
      new URL("../migrations/0001_workspace.sql", import.meta.url),
      "utf8",
    ),
  );
  conn.exec(readFileSync(new URL("../migrations/0002_observations.sql",import.meta.url),"utf8"));
  const db = {
    prepare(sql) {
      const p = conn.prepare(sql);
      return {
        bind(...args) {
          return {
            first: () => p.get(...args),
            run: () => ({ meta: p.run(...args) }),
            all: () => ({ results: p.all(...args) }),
          };
        },
      };
    },
    batch: (arr) => arr.map((q) => q.run()),
  };
  return async (owner, body, suffix = "", origin = "https://shopes.online") => {
    const req = new Request("https://shopes.online/api/workspace" + suffix, {
      method: body ? "POST" : "GET",
      headers: {
        host: "shopes.online",
        origin,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const response = await workspaceRequest(req, owner, async () => db);
    return { status: response.status, data: await response.json() };
  };
}
const create = {
  action: "create",
  url,
  name: "Shop",
  market: "GE",
  language: "Georgian",
};
const item = {
  url,
  from: "",
  status: 200,
  title: "Shoes",
  description: "Fine shoes",
  passed: 8,
  warnings: 1,
  errors: 1,
  issues: "Title",
};
test("accounts cannot read, write or remove each other's records", async () => {
  const call = storage();
  assert.equal((await call(undefined, create)).status, 401);
  assert.equal(
    (await call("a", create, "", "https://other.example")).status,
    403,
  );
  const { id: project } = (await call("a", create)).data;
  assert.ok(project);
  assert.equal((await call("a", create)).status, 409);
  assert.equal((await call("b", create)).status, 200);
  const save = {
    action: "save",
    project,
    kind: "audit",
    data: { items: [item] },
  };
  assert.equal((await call("b", save)).status, 404);
  for (let i = 0; i < 21; i++)
    assert.equal((await call("a", save)).status, 200);
  const snapshots = "?project=" + project;
  assert.equal((await call("a", undefined, snapshots)).data.length, 20);
  assert.equal((await call("b", undefined, snapshots)).data.length, 0);
  await call("b", { action: "deleteProject", project });
  assert.equal((await call("a")).data[0].score, 80);
  const data = {
    items: [
      {
        query: "shoes",
        clicks: 3,
        impressions: 30,
        position: 5,
        token: "excluded",
      },
    ],
    property: "sc-domain:example.com",
    period: "2026-11-01 – 2026-11-30 geo",
  };
  const { id } = (await call("a", { ...save, kind: "search", data })).data;
  assert.ok(id);
  assert.equal((await call("a")).data[0].keywords, 1);
  const saved = (await call("a", undefined, snapshots + "&id=" + id)).data[0];
  assert.ok(!saved.payload.includes("excluded"));
  await call("a", { action: "deleteReport", project, id });
  assert.equal((await call("a")).data[0].keywords, null);
  await call("a", { action: "deleteProject", project });
  assert.deepEqual((await call("a", undefined, snapshots)).data, []);
});
test("rejects unrelated domains, credential URLs and invalid reports", () => {
  assert.equal(matches(url, "sc-domain:ample.com"), false);
  for (const u of [
    "https://wrong.com",
    url + "?private=1",
    "https://user:password@store.example.com",
  ])
    assert.throws(() => clean("audit", { items: [{ ...item, url: u }] }, url));
  assert.throws(() => clean("audit", { items: Array(101).fill(item) }, url));
});
test("crawl discovery, exclusions and duplicate counts", () => {
  const policy = rules(
    "User-agent: *\nDisallow: /account\nSitemap: " + url + "/catalog.xml",
  );
  assert.equal(permitted(url + "/account/profile", policy.deny), false);
  assert.deepEqual(policy.maps, [url + "/catalog.xml"]);
  assert.equal(internal("../item#details", url + "/shop/"), url + "/item");
  for (const path of [
    "//foreign.com",
    "/login?x=1",
    "/admin",
    "/cart",
    "mailto:x@example.com",
  ])
    assert.equal(internal(path, url), "");
  assert.deepEqual(
    sitemap(
      "<sitemapindex><loc>/shoes.xml</loc><loc>https://foreign.com</loc></sitemapindex>",
      url,
    ),
    { index: true, links: [url + "/shoes.xml"] },
  );
  const rows = duplicates([item, { ...item, url: url + "/2" }]);
  assert.equal(rows[0].warnings, 3);
  assert.equal(item.warnings, 1);
});
test("Google metrics preserve missing CPC and target the same country for detail queries", async (t) => {
  const { rows } = report(
    [
      { text: "a", keywordIdeaMetrics: { averageCpcMicros: "250000" } },
      { text: "b" },
    ],
    "USD",
  );
  assert.equal(rows[0].cpc, 0.25);
  assert.equal(rows[1].cpc, null);
  const bodies = [];
  t.mock.method(globalThis, "fetch", async (_, options) => {
    bodies.push(JSON.parse(options.body));
    return Response.json({ rows: [] });
  });
  const dates = await performanceReport("test", url, 28, "shoes", "geo");
  await queryPages("test", url, dates, "shoes", "geo");
  for (const b of bodies)
    assert.ok(
      b.dimensionFilterGroups[0].filters.some(
        (f) => f.dimension === "country" && f.expression === "geo",
      ),
    );
});
test("robots wildcard matches and allow overrides", () => {
  const { deny } = rules(
    "User-agent: *\nDisallow: /*?*\nDisallow: /*.pdf$\nDisallow: /private/\nAllow: /private/store/",
  );
  for (const path of ["/", "/catalog.pdf/page", "/private/store/item"])
    assert.equal(permitted(url + path, deny), true);
  for (const path of ["/private/item", "/catalog.pdf"])
    assert.equal(permitted(url + path, deny), false);
});
test("Search Console distinguishes API, consent and property permissions",async t=>{
 const {properties,performanceReport}=await import("../src/lib/search-console.ts");
 let reason="SERVICE_DISABLED";
 t.mock.method(globalThis,"fetch",async()=>Response.json({error:{details:[{reason}]}},{status:403}));
 await assert.rejects(properties("test"),/disabled/);
 reason="ACCESS_TOKEN_SCOPE_INSUFFICIENT";
 await assert.rejects(properties("test"),/read-only/);
 reason="forbidden";
 await assert.rejects(performanceReport("test","sc-domain:example.com",28,""),/selected property/);
});
test("observation history and deletion respect project ownership",async()=>{
 const call=storage();const project=(await call("a",create)).data.id;
 const input={action:"observe",project,kind:"list",data:{name:"Orders",keywords:["shoes","shoes"]}};
 const suffix="?view=overview&project="+project;
 const first=await call("a",input);assert.equal(first.status,200);
 assert.equal((await call("b",input)).status,404);
 assert.equal((await call("b",undefined,suffix)).data.events.length,0);
 await call("b",{action:"forget",id:first.data.id,project});
 assert.equal((await call("a",undefined,suffix)).data.events.length,1);
 await call("a",{action:"deleteProject",project});
 assert.equal((await call("a",undefined,suffix)).data.events.length,0);
});

test("keyword library deduplicates additions and isolates projects and owners",async()=>{
 const call=storage(), project=(await call("a",create)).data.id;
 const id=(await call("a",{action:"observe",project,kind:"list",data:{name:"Ideas",keywords:["blue"]}})).data.id;
 const change={action:"appendList",project,id,keywords:["blue","red"]};
 assert.equal((await call("b",change)).status,404);
 assert.equal((await call("a",{...change,project:"wrong"})).status,404);
 assert.equal((await call("a",change)).status,200);
 const path="?view=lists&project="+project;
 assert.deepEqual((await call("b",undefined,path)).data,[]);
 assert.deepEqual(JSON.parse((await call("a",undefined,path)).data[0].payload).keywords,["blue","red"]);
 assert.equal((await call("a",{...change,keywords:Array.from({length:250},(_,i)=>String(i))})).status,400);
});

test("a store picks its own domain regardless of property order", () => {
  const exact = "sc-domain:store.example.com";
  const list = ["sc-domain:example.com", url + "/sale/", url + "/", exact];
  assert.equal(projectProperty(url, list), exact);
  assert.equal(projectProperty(url, list.reverse()), exact);
  assert.equal(projectProperty(url, list.slice(1)), url + "/");
});

test("a store does not silently report parent, path or sibling traffic", () => {
  const sites = ["sc-domain:example.com", url + "/sale/", "https://other.example.com/", "sc-creator-profile:youtube.com/a"];
  assert.equal(projectProperty(url, sites), undefined);
  assert.equal(projectProperty("", sites), undefined);
  assert.equal(matches(url, sites[0]), true);
});
