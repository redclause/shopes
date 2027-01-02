import test from "node:test";
import assert from "node:assert/strict";
import { planRequest, report } from "../src/lib/ads-planner.ts";
import { handlePlan } from "../src/lib/ads-handler.ts";
const input = {
  customer: "123-456-7890",
  manager: "111-222-3333",
  market: "2268",
  language: "1000",
  seed: "running shoes, running shoes",
  url: "",
};
const origin = "https://shopes.online";
function req(data = input, headers = {}) {
  return new Request(origin + "/api/ads-plan", {
    method: "POST",
    headers: {
      origin,
      "content-type": "application/json",
      authorization: "Bearer ephemeral",
      ...headers,
    },
    body: JSON.stringify(data),
  });
}
const allow = async () => true;
test("one seed type per request, no duplicate phrases", () => {
  const url = "https://example.org/product";
  assert.deepEqual(planRequest(input).body.keywordSeed, {
    keywords: ["running shoes"],
  });
  assert.deepEqual(planRequest({ ...input, url, seed: "" }).body.urlSeed, {
    url,
  });
  assert.deepEqual(planRequest({ ...input, url }).body.keywordAndUrlSeed, {
    keywords: ["running shoes"],
    url,
  });
});
test("rejects empty input, private parameters, invalid customer IDs and targets", () => {
  for (const changes of [
    { seed: "" },
    { seed: Array.from({ length: 21 }, (_, i) => i).join(",") },
    { url: "https://example.org/?secret=a" },
    { url: "http://example.org/" },
    { customer: "123/../123" },
    { manager: "x" },
    { market: "__proto__" },
    { language: "999" },
  ])
    assert.throws(() => planRequest({ ...input, ...changes }));
});
test("preserves zeros, unavailable metrics, month order and micros", () => {
  const [x, y] = report(
    [
      {
        text: "a",
        keywordIdeaMetrics: {
          competition: "UNSPECIFIED",
          avgMonthlySearches: "0",
          highTopOfPageBidMicros: "1750000",
          monthlySearchVolumes: [
            { month: "MARCH", year: 2026, monthlySearches: "34" },
            { month: "JANUARY", year: "2026" },
          ],
        },
      },
      { text: "b" },
    ],
    "USD",
  ).rows;
  assert.equal(x.volume, 0);
  assert.equal(y.volume, null);
  assert.equal(x.high, 1.75);
  assert.equal(x.low, null);
  assert.equal(x.competition, null);
  assert.deepEqual(x.history, [
    { date: "2026-01", searches: null },
    { date: "2026-03", searches: 34 },
  ]);
});
test("disabled, cross-site, oversized and unauthorized requests never reach Google", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => {
    throw Error();
  });
  for (const [r, status] of [
    [await handlePlan(req(), false, allow), 404],
    [await handlePlan(req(), true, async () => false), 401],
    [
      await handlePlan(
        req(input, { origin: "https://other.example" }),
        true,
        allow,
      ),
      403,
    ],
    [await handlePlan(req(input, { authorization: "" }), true, allow), 401],
    [
      await handlePlan(req({ ...input, seed: "x".repeat(17000) }), true, allow),
      413,
    ],
    [await handlePlan(req({}), true, allow), 400],
  ])
    assert.equal(r.status, status);
  assert.equal(fetch.mock.callCount(), 0);
});
test("only reads customer metadata and keyword ideas, strips extra data", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push([url, init]);
    return Response.json({
      results:
        calls.length === 1
          ? [{ customer: { currencyCode: "EUR" } }]
          : [{ text: "shoe", private: "secret" }],
    });
  });
  const r = await handlePlan(
    req({ ...input, operation: "mutate", query: "malicious" }),
    true,
    allow,
  );
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(
    calls.map((c) => c[0]),
    ["/googleAds:search", ":generateKeywordIdeas"].map(
      (p) => "https://googleads.googleapis.com/v26/customers/1234567890" + p,
    ),
  );
  for (const [, init] of calls) {
    assert.equal(init.headers.Authorization, "Bearer ephemeral");
    assert.equal(init.headers["login-customer-id"], "1112223333");
    assert.equal(init.redirect, "manual");
    assert.doesNotMatch(init.body, /mutate|malicious/);
  }
  assert.deepEqual(JSON.parse(calls[1][1].body).geoTargetConstants, [
    "geoTargetConstants/2268",
  ]);
  const data = await r.json();
  assert.equal(data.currency, "EUR");
  assert.equal(data.rows[0].keyword, "shoe");
  assert.doesNotMatch(JSON.stringify(data), /secret|ephemeral/);
});
test("manager account cannot be used as advertiser", async (t) => {
  const f = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      results: [{ customer: { manager: true, currencyCode: "USD" } }],
    }),
  );
  assert.equal((await handlePlan(req(), true, allow)).status, 400);
  assert.equal(f.mock.callCount(), 1);
});
test("quota and OAuth errors are sanitized and not retried", async (t) => {
  let status = 401;
  const f = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("sensitive", { status }),
  );
  for (status of [401, 403, 429, 500]) {
    const r = await handlePlan(req(), true, allow);
    assert.equal(r.status, status === 500 ? 502 : status);
    assert.doesNotMatch(await r.text(), /sensitive/);
  }
  assert.equal(f.mock.callCount(), 4);
});
test("blocks redirects on both Google endpoints without exposing a destination or retrying", async (t) => {
  for (const redirectAt of [1, 2]) {
    let calls = 0;
    const f = t.mock.method(globalThis, "fetch", async (_, init) => {
      assert.equal(init.redirect, "manual");
      if (++calls === redirectAt) {
        return Response.redirect("https://other.example/private", 307);
      }
      return Response.json({ results: [{ customer: { currencyCode: "EUR" } }] });
    });
    const res = await handlePlan(req(), true, allow);
    assert.equal(res.status, 502);
    assert.deepEqual(await res.json(), { message: "Provider redirect blocked." });
    assert.equal(calls, redirectAt);
    f.mock.restore();
  }
});
test("discover direct and managed advertisers without user-entered IDs",async t=>{
 const direct="1111111111",manager="2222222222",child="3333333333";
 t.mock.method(globalThis,"fetch",async (url,opts)=>{
 assert.equal(opts.headers.Authorization,"Bearer ephemeral");
 if(url.endsWith(":listAccessibleCustomers"))return Response.json({resourceNames:["customers/"+direct,"customers/"+manager]});
 if(opts.body.includes("FROM customer_client"))return Response.json({results:[{customerClient:{id:child,descriptiveName:"Child"}},{customerClient:{id:direct}}]});
 return Response.json({results:[{customer:{status:"ENABLED",manager:url.includes(manager),descriptiveName:"Direct"}}]});
 });
 const response=await handlePlan(req({action:"accounts"}),true,allow);
 assert.equal(response.status,200);
 assert.deepEqual((await response.json()).accounts,[{customer:child,name:"Child",manager},{customer:direct,name:"Direct",manager:""}]);
});
test("account listing does not send tokens cross-site or leak Google errors",async t=>{
 const f=t.mock.method(globalThis,"fetch",async()=>new Response("private error",{status:403}));
 assert.equal((await handlePlan(req({action:"accounts"},{origin:"https://invalid.test"}),true,allow)).status,403);
 assert.equal(f.mock.calls.length,0);
 const result=await handlePlan(req({action:"accounts"}),true,allow);
 assert.doesNotMatch(await result.text(),/private error|ephemeral/);
});

test("planner uses saved access for discovery and ideas without rebuilding the incoming request",async t=>{
 const calls=[];
 t.mock.method(globalThis,"fetch",async (url,init)=>{
   calls.push(init.headers.Authorization);
   if(url.endsWith(":listAccessibleCustomers"))return Response.json({resourceNames:["customers/1234567890"]});
   if(url.endsWith(":generateKeywordIdeas"))return Response.json({results:[]});
   return Response.json({results:[{customer:{manager:false,status:"ENABLED",currencyCode:"USD"}}]});
 });
 const saved=async()=>"saved-token";
 for(const data of [{action:"accounts"},input]){
   const request=req(data);
   request.headers.delete("authorization");
   const response=await handlePlan(request,true,allow,saved);
   assert.equal(response.status,200);
   assert.equal(request.headers.has("authorization"),false);
   assert.doesNotMatch(await response.text(),/saved-token/);
 }
 assert.deepEqual(calls,Array(4).fill("Bearer saved-token"));
 await assert.rejects(handlePlan(req(),true,allow,async()=>{throw Error("Retry")}),/Retry/);
 assert.equal(calls.length,4);
});

test("historical metrics preserve exact zero, grouped variants, missing data and paid index",async t=>{
 const calls=[]
 t.mock.method(globalThis,"fetch",async (url,init)=>{
  calls.push([url,JSON.parse(init.body)])
  return Response.json({results:calls.length===1?[{customer:{currencyCode:"USD"}}]:[{text:"boots",closeVariants:["boot"],keywordMetrics:{avgMonthlySearches:"0",averageCpcMicros:"1500000",competitionIndex:"41"}}]})
 })
 const request={action:"volume",customer:input.customer,manager:"",market:"geo",keywords:["Boots","boot","coat"]}
 const r=await handlePlan(req(request),true,allow)
 const data=await r.json()
 assert.equal(r.status,200)
 assert.equal(data.rows[0].volume,0)
 assert.equal(data.rows[1].group,"boots")
 assert.equal(data.rows[1].cpc,1.5)
 assert.equal(data.rows[1].paidIndex,41)
 assert.equal(data.rows[2].volume,null)
 assert.match(calls[1][0],/:generateKeywordHistoricalMetrics$/)
 assert.deepEqual(calls[1][1].geoTargetConstants,["geoTargetConstants/2268"])
 assert.equal((await handlePlan(req({...request,keywords:Array(101).fill("term")}),true,allow)).status,400)
 assert.equal(calls.length,2)
})
test("additional countries share one plan and reject invalid IDs",()=>{
 const p=planRequest({...input,extraMarkets:["2840","2268","2840"]})
 assert.deepEqual(p.body.geoTargetConstants,["geoTargetConstants/2268","geoTargetConstants/2840"])
 assert.throws(()=>planRequest({...input,extraMarkets:["bad"]}))
})
