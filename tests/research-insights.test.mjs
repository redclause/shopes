import test from "node:test"
import assert from "node:assert/strict"
import {publicBatch,answerGaps,referringDomains} from "../src/lib/research-insights.ts"
test("Volume excludes private-looking strings, duplicates and already checked nulls",()=>{
 assert.deepEqual(publicBatch(["Red Bag","red   bag","blue","test@example.org","site:shop.com","+995 77 44 00 00","<test>","password 12","https://example.org",""],new Map([["blue",null]])),["red bag"])
 assert.equal(publicBatch(Array.from({length:300},(_,i)=>"bag "+i),new Map()).length,100)
})
test("Compare complete brand names per answer, excluding co-mentions",()=>{
 assert.deepEqual(answerGaps("Bay, Bayou, Lake","Bayou and Lake\n---\nBay and Lake\n---\nBeach").map(x=>[x.number,x.others]),[[1,["bayou","lake"]]])
})
test("A later missing link supersedes earlier evidence while unchecked pages remain",()=>{
 const a={source:"https://one.test/a",url:"https://shop.test"}, b={...a,source:"https://one.test/b"}
 assert.deepEqual(referringDomains([[{...a,url:""}],[a,b,b]]),[{domain:"one.test",count:1,example:b.source}])
})
