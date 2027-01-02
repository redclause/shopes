import test from "node:test";
import assert from "node:assert/strict";
import { payload, generate } from "../src/lib/ai-generation.ts";
const input = {
  format: "SEO titles",
  topic: "sand core",
  facts: "robotic",
  account: "secret",
};
const run = (send) =>
  generate(
    payload(input),
    "a".repeat(32),
    "test",
    new AbortController().signal,
    send,
  );
test("only approved AI fields and bounded formats", () => {
  for (const invalid of [
    null,
    {},
    { ...input, topic: " " },
    { ...input, format: "chat" },
    { ...input, facts: "x".repeat(1201) },
  ])
    assert.equal(payload(invalid), null);
  assert.ok(!JSON.stringify(payload(input)).includes("secret"));
});
test("no inference on paid, ambiguous, or unreadable accounts", async () => {
  for (const plan of [
    {},
    { success: true, result: [{ rate_plan: { id: "workers_paid" } }] },
    { success: true, result: [{}] },
    { success: true, result: [], result_info: { total_pages: 2 } },
    { success: false, result: [] },
  ]) {
    assert.equal(
      await run(async (url) => {
        assert.ok(url.endsWith("/subscriptions"));
        return Response.json(plan);
      }),
      null,
    );
  }
});
test("free account uses fixed Workers AI model and no retry on throttle", async () => {
  for (const status of [200, 429]) {
    let calls = 0;
    const out = await run(async (url, options) => {
      calls++;
      if (calls === 1) return Response.json({ success: true, result: [] });
      assert.ok(url.endsWith("/ai/run/@cf/meta/llama-3.1-8b-instruct"));
      assert.equal(options.redirect, "error");
      return Response.json(
        { success: true, result: { response: "Sand Core" } },
        { status },
      );
    });
    assert.equal(calls, 2);
    assert.deepEqual(
      out,
      status === 200 ? { text: "Sand Core" } : { limited: true },
    );
  }
});
