import { test } from "node:test";
import assert from "node:assert/strict";
import { aacBoardLocale } from "../src/routes/language-profile.js";

test("an inherited AAC preference uses the saved family language, even without a learner row", () => {
  assert.equal(aacBoardLocale(undefined, "es"), "es");
  assert.equal(aacBoardLocale({ communication: null, preferred: null, primary: "en" }, "es"), "es");
});

test("AAC respects stored communication and instructional overrides before the family default", () => {
  assert.equal(aacBoardLocale({ communication: "German", preferred: "fr" }, "es"), "de");
  assert.equal(aacBoardLocale({ communication: null, preferred: "French" }, "es"), "fr");
  assert.equal(aacBoardLocale({ communication: "es", preferred: "de" }, "fr"), "es");
});
