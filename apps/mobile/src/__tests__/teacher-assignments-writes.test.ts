import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

/**
 * Regression locks for the TeacherAssignments write-parity rewrite. Same
 * static source-contract style as therapist-teacher-fixes.test.ts (the RN
 * component harness is dep-gated), pinning the invariants the rewrite
 * depends on:
 *
 *   a. The screen drives the FULL family-svc gradebook write surface —
 *      category add/edit/delete, assignment create/edit/delete, per-learner
 *      score read + bulk save, and the computed points gradebook.
 *   b. Success copy is SERVER-CONFIRMED: the saved-count string is produced
 *      only inside a `res.status === "success"` branch (never optimistic).
 *   c. A dirty score draft arms the shared unsaved-changes nav guard.
 *   d. Score validation is bounded by the assignment's REAL maxPoints.
 *   e. The old read-only deferral ("creation/grading stays on the richer web
 *      surface") is gone for good — not swapped for other edit-on-web copy.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../.."); // apps/mobile/src/__tests__ → repo root
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");
const src = read("apps/mobile/src/screens/TeacherAssignments.tsx");

test("(a) TeacherAssignments calls every gradebook read+write the web page owns", () => {
  for (const call of [
    // reads (REQUIRED_READS in read-parity.test.ts + the categories list)
    "api.listGradeCategories(",
    "api.listGradeAssignments(",
    "api.getAssignmentScores(",
    "api.getPointsGradebook(",
    // category writes
    "api.createGradeCategory(",
    "api.updateGradeCategory(",
    "api.deleteGradeCategory(",
    // assignment writes
    "api.createGradeAssignment(",
    "api.updateGradeAssignment(",
    "api.deleteGradeAssignment(",
    // bulk score save
    "api.saveAssignmentScores(",
  ]) {
    assert.ok(src.includes(call), `TeacherAssignments must call ${call}...)`);
  }
});

test("(b) saved-count success copy renders only after the server confirms", () => {
  const idx = src.indexOf('t("savedCount"');
  assert.ok(idx > -1, "the score save must surface the server's saved count");
  // The savedCount string is built inside the success branch of the bulk
  // save: the gate must appear immediately before it in source.
  const before = src.slice(Math.max(0, idx - 500), idx);
  assert.match(before, /res\.status === "success"/, "savedCount must sit inside a res.status success branch");
  // And it is the ONLY place the success string is produced — no second,
  // ungated claim elsewhere in the file.
  assert.equal(src.split('t("savedCount"').length - 1, 1, "exactly one savedCount producer");
  // The failure path keeps the draft: the error branch stores the envelope
  // message and never touches the draft state.
  const failIdx = src.indexOf("setSaveErr(errorText(res.error");
  assert.ok(failIdx > -1, "failures must surface through the localized error adapter");
  const failBranch = src.slice(failIdx, failIdx + 200);
  assert.ok(!failBranch.includes("setDraft("), "the failure branch must not roll back or clear the draft");
});

test("(c) a dirty score draft arms the shared unsaved-changes guard", () => {
  assert.ok(src.includes("useUnsavedChanges("), "must register the nav guard while the draft is dirty");
  assert.match(src, /useUnsavedChanges\("teacher-assignment-scores", dirty/);
});

test("(d) score validation is bounded by the assignment's maxPoints", () => {
  // 0 <= points <= maxPoints, blank → null (ungraded), enforced with FieldError.
  assert.match(src, /n < 0 \|\| n > maxPoints/, "the range check must reference the real maxPoints");
  assert.match(src, /t\("scoreRange", \{ max: maxPoints \}\)/);
  assert.ok(src.includes("<FieldError>{rowErr}</FieldError>"), "violations must render a FieldError on the row");
  // The save button is blocked while any row is invalid.
  assert.match(src, /disabled=\{saving \|\| invalid\}/);
});

test("(e) the read-only web deferral is gone for good", () => {
  assert.ok(!src.includes("stays on the richer web surface"), "the old deferral comment must be gone");
  assert.ok(!src.includes("richer web surface"), "no rephrased richer-web deferral");
  assert.ok(!/editOnWeb/i.test(src), "no editOnWeb-style key or copy");
  assert.ok(!/web[- ]only/i.test(src), "no web-only copy may remain");
});

test("read parity stays intact (REQUIRED_READS for TeacherAssignments.tsx)", () => {
  // read-parity.test.ts lists these reads for this screen; keep them present
  // so the strict parity audit stays green.
  for (const call of ["api.listGradeAssignments", "api.getPointsGradebook", "api.getAssignmentScores"]) {
    assert.ok(src.includes(call), `${call} must remain in the screen`);
  }
});
