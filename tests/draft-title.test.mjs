import test from "node:test";
import assert from "node:assert/strict";
import { draftTitle } from "../src/lib/draft-title.ts";
test("reject extra claims and invented brands in generated titles", () => {
  assert.equal(
    draftTitle(
      "Title: Water Bottle Review and Comparison\nBlueBottles 700 ml",
      "Water bottle",
      "500 ml",
    ).fallback,
    true,
  );
  assert.deepEqual(
    draftTitle(
      'Title: "Blue Water Bottle"\nIntroduction: New brand',
      "Water bottle",
      "Blue",
    ),
    { text: "Blue Water Bottle", fallback: false },
  );
  assert.equal(draftTitle("1. ლურჯი ბოთლი", "ბოთლი", "ლურჯი").fallback, false);
});
