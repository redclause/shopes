import test from "node:test";
import assert from "node:assert/strict";
import { starterIdeas, parseIdeas } from "../src/lib/content-ideas.ts";
import { payload } from "../src/lib/ai-generation.ts";
test("angles follow the topic, incomplete phrases get a prompt", () => {
  assert.ok(starterIdeas("photo to").short);
  assert.match(starterIdeas("best gifts").ideas[0].title, /compare/);
  assert.match(
    starterIdeas("როგორ შევარჩიოთ").ideas[0].description,
    /მაგალითი/,
  );
  const ideas = starterIdeas("how to convert a photo?").ideas;
  assert.equal(new Set(ideas.map((i) => i.description)).size, 3);
  assert.deepEqual(parseIdeas(JSON.stringify(ideas)), ideas);
  assert.ok(
    payload({ format: "Article ideas", topic: "sand core", facts: "" }),
  );
});
test("invalid or duplicated server ideas are rejected", () => {
  const item = { title: "one", description: "two" };
  for (const value of [null, [], [item, item, item], [item, item, {}]])
    assert.throws(() => parseIdeas(JSON.stringify(value)));
});
