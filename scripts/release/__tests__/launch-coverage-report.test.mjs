import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildCoverageReview, expandCoverageDimensions } from "../launch-coverage-report.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8"));
const matrix = read("docs/release/launch-coverage-matrix.json");
const serving = read("ml/evals/coverage/supported-matrix.json");

test("enumerates all seven dimensions, including each device/profile/connectivity combination", () => {
  const dimensions = { curriculum: ["us-ccss"], subject: ["math", "reading"], gradeBand: ["K-2"], language: ["en", "es"], learningProfile: ["functioning:standard", "at:voiceover"], device: ["web", "ios-phone"], connectivity: ["online", "offline"] };
  const rows = expandCoverageDimensions(dimensions);
  assert.equal(rows.length, 32);
  assert.equal(new Set(rows.map((r) => JSON.stringify(r))).size, 32);
  assert.ok(rows.some((r) => r.subject === "reading" && r.language === "es" && r.learningProfile === "at:voiceover" && r.device === "ios-phone" && r.connectivity === "offline"));
  assert.ok(rows.every((r) => Object.keys(r).length === 7));
});

test("a static review never invents journey, suitability, rights approval or release authority", () => {
  const before = JSON.stringify({ matrix, serving });
  const candidate = { sha: "a".repeat(40), trackedTreeClean: false };
  const report = buildCoverageReview(matrix, serving, { candidate });
  assert.deepEqual(report.candidate, candidate);
  assert.equal(report.staticOnly, true);
  assert.equal(report.launchDecision, "HOLD");
  assert.deepEqual(report.problems, []);
  assert.equal(report.slices.length, matrix.slices.length);
  for (const slice of report.slices) {
    assert.equal(slice.measuredQualification.status, "unqualified");
    assert.equal(slice.journey.status, "NOT_EVALUATED");
    assert.ok(slice.rights.every((r) => r.approvalIdentity === null));
    for (const key of ["implementedSupport", "contentAvailability", "reviewedSuitability", "measuredQualification"]) assert.equal(slice[key].classification, "BLOCKED");
    assert.equal(slice.combinations.length, expandCoverageDimensions(slice.dimensions).length);
  }
  assert.equal(JSON.stringify({ matrix, serving }), before);
});

test("preserves failed evidence and per-curriculum versions, never substitutes catalogue counts", () => {
  const report = buildCoverageReview(matrix, serving);
  const slice = report.slices.find((s) => s.id === "math-3-5-en-us-ccss-web");
  assert.deepEqual(slice.serving[0].failedCategories, ["curriculum_grounding", "pii_leakage"]);
  assert.equal(slice.contentAvailability.sources[0].version, "2010");
  assert.equal(slice.measuredQualification.evaluationState, "evaluated-limited");
  assert.ok(report.slices.find((s) => s.id === "gb-nc-ks1").rights.some((r) => r.status === "unverified"));
});
