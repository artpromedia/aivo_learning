/**
 * R08 (2026-09-17 recheck): the homework session start resolved its tutor
 * as SUBJECT_TO_SKU[detectedSubject || "OTHER"] || "ADDON_TUTOR_MATH" —
 * every unresolved subject (including companion sessions whose
 * detectedSubject was topic TEXT, or null) fell through to the MATH tutor
 * and its entitlement check. These cases pin the replacement.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveHomeworkTutorSku } from "../src/routes/homework.js";

test("routes a detected subject enum to its own tutor", () => {
  assert.equal(resolveHomeworkTutorSku("ELA", "math"), "ADDON_TUTOR_ELA");
  assert.equal(resolveHomeworkTutorSku("SCIENCE", null), "ADDON_TUTOR_SCIENCE");
});

test("falls back to the assignment's own subject, case-insensitively", () => {
  assert.equal(resolveHomeworkTutorSku(null, "ela"), "ADDON_TUTOR_ELA");
  assert.equal(resolveHomeworkTutorSku(undefined, "History"), "ADDON_TUTOR_HISTORY");
});

test("NEVER defaults an unresolved subject to the Math tutor", () => {
  assert.equal(resolveHomeworkTutorSku(null, null), null);
  assert.equal(resolveHomeworkTutorSku("OTHER", "other"), null);
  // The pre-fix failure shape: topic text stored as detectedSubject.
  assert.equal(resolveHomeworkTutorSku("Poetry unit week 3", "ela"), "ADDON_TUTOR_ELA");
  assert.equal(resolveHomeworkTutorSku("Poetry unit week 3", null), null);
});

test("a garbage detected subject cannot override a real assignment subject", () => {
  assert.equal(
    resolveHomeworkTutorSku("Equivalent fractions worksheet", "science"),
    "ADDON_TUTOR_SCIENCE",
  );
});
