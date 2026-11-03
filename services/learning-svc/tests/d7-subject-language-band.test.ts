/**
 * D7 — access-plan language and reading demand follow the SUBJECT's delivery
 * band, not the baseline's global band.
 *
 * Every baseline revision used to store its global θ band as
 * accessProfile.languageComplexityLevel, and the resolver preferred it over
 * the subject's delivery band: with an approved revision, every subject's
 * language (and the reading demand floored from it) was frozen at that global
 * band — neither the subject's own placement nor a parent-approved delivery
 * change on it moved them. Pure planner tests (no DB): the approved
 * revision's accessProfile is passed exactly as lesson-shell passes it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { planAdaptiveLesson } from "../src/services/adaptive-lesson-planner.js";

const REVISION = { id: "11111111-1111-1111-1111-111111111111", profileVersion: 3 };

function plan(alignment: Record<string, unknown>, accessProfile: Record<string, unknown> | null, accommodations: string[] = []) {
  const out = planAdaptiveLesson({
    learnerId: "00000000-0000-0000-0000-000000000001",
    tenantId: "00000000-0000-0000-0000-000000000002",
    tutorSlug: "nova",
    subject: "Mathematics",
    alignment,
    learnerGradeLevel: "5",
    functioningLevel: "STANDARD",
    activeAccommodations: accommodations,
    scaffoldLevels: null,
    baseline: null,
    masteredSkillIds: new Set<string>(),
    recentSkillIds: new Set<string>(),
    accessProfile: accessProfile as never,
    profileRevision: accessProfile ? REVISION : null,
  });
  assert.ok(out, "planner produced a plan");
  return out;
}

// What a pre-D7 baseline revision stored: the GLOBAL θ band (2) as
// languageComplexityLevel, no source — plus the same value as the reading
// level when no reading subject was placed.
const LEGACY_BASELINE_ACCESS = { languageComplexityLevel: "2", responseMode: "touch" };
// What the baseline writer stores now: the global measure under its own key.
const BASELINE_ACCESS = { baselineLanguageLevel: "2", responseMode: "touch" };

test("(a) approved revision with a baseline-derived language level 2, math delivery band 4 → language 4", () => {
  for (const accessProfile of [LEGACY_BASELINE_ACCESS, BASELINE_ACCESS]) {
    const p = plan({ grade_band: "5", delivery_level: "2", delivery_levels: { math: "4" } }, accessProfile);
    assert.equal(p.targets.deliveryLevel, "4");
    assert.equal(p.accessPlan.languageComplexity, "4", JSON.stringify(accessProfile));
    assert.equal(p.accessPlan.readingDemand, "4", JSON.stringify(accessProfile));
    assert.equal(p.targets.gradeTarget, "5", "(e) the target grade is unchanged");
  }
});

test("(b) a parent-approved delivery change on math moves math's language and reading demand", () => {
  const before = plan({ grade_band: "5", delivery_level: "2", delivery_levels: { math: "3" } }, LEGACY_BASELINE_ACCESS);
  const approved = plan({ grade_band: "5", delivery_level: "2", delivery_levels: { math: "4" } }, LEGACY_BASELINE_ACCESS);
  assert.equal(before.accessPlan.languageComplexity, "3");
  assert.equal(before.accessPlan.readingDemand, "3");
  assert.equal(approved.accessPlan.languageComplexity, "4");
  assert.equal(approved.accessPlan.readingDemand, "4");
  for (const p of [before, approved]) assert.equal(p.targets.gradeTarget, "5", "(e) target unchanged");
});

test("(b) a real reading-access measure still floors reading demand for access — never language or target", () => {
  const p = plan(
    { grade_band: "5", delivery_level: "2", delivery_levels: { math: "4" } },
    { ...LEGACY_BASELINE_ACCESS, readingAccessLevel: "3" },
  );
  assert.equal(p.accessPlan.languageComplexity, "4");
  assert.equal(p.accessPlan.readingDemand, "3");
  assert.equal(p.targets.gradeTarget, "5");
});

test("(c) an adult-set simplified-language cap still caps the subject band", () => {
  const p = plan(
    { grade_band: "5", delivery_level: "4", delivery_levels: { math: "4" } },
    { languageComplexityLevel: "2", languageComplexitySource: "iep", responseMode: "touch" },
  );
  assert.equal(p.accessPlan.languageComplexity, "2");
  assert.equal(p.accessPlan.readingDemand, "2");
  assert.equal(p.targets.deliveryLevel, "4", "the cap is access — the delivery band is untouched");
  assert.equal(p.targets.gradeTarget, "5", "(e) target unchanged");
});

test("(d) an AAC need never lowers the language band", () => {
  const p = plan(
    { grade_band: "5", delivery_level: "2", delivery_levels: { math: "4" } },
    { ...LEGACY_BASELINE_ACCESS, requiresAAC: true },
    ["Augmentative communication"],
  );
  assert.equal(p.accessPlan.responseMode, "aac");
  assert.equal(p.accessPlan.languageComplexity, "4");
  assert.equal(p.accessPlan.readingDemand, "4");
  assert.equal(p.targets.gradeTarget, "5");
});
