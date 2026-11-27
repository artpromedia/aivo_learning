/**
 * BX02 — placement for every subject a tutor teaches (pure, no DB):
 *   1. the run guarantees the per-subject floor for EVERY academic subject
 *      the bank can measure, inside a reported item budget;
 *   2. the alignment patch writes a band + honest status per tutor subject
 *      (science grade 2 / math grade 4 split; enrolled-grade backfills for
 *      the rest; SEL/Speech observation/not_measured, never a band);
 *   3. delivery-policy/2 behind AIVO_DELIVERY_POLICY=2: uncapped
 *      below-grade placement with BOTH policies' bands recorded;
 *   4. the env-aware grade window;
 *   5. the v2 bank tabulation the empty-subject pipeline starts from.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { subjectBalanceForBank, ACADEMIC_PLACEMENT_KEYS, PLACEMENT_RUN_ITEM_CAP_MAX } from "../src/services/adaptive-baseline-runner.js";
import {
  ACADEMIC_PLACEMENT_SUBJECT_KEYS,
  buildBaselineAlignmentPatch,
} from "../src/services/curriculum-alignment.js";
import { baselineGradeWindow, withinBaselineGradeWindow } from "../src/services/baseline-grade-window.js";
import { BASELINE_CORE_V2_GRADE_LADDER } from "@aivo/scoring";
import type { BaselineItem } from "@aivo/adaptive-baseline";

const bankItem = (id: string, subjectId: string): BaselineItem =>
  ({ id, subjectId, skillId: `${subjectId}.${id}`, difficulty: 0, discrimination: 1, guessing: 0.2, modalities: ["visual"] }) as never;

test("subject balance guarantees EVERY academic subject the bank can measure, inside a reported budget", () => {
  const bank: BaselineItem[] = [
    ...Array.from({ length: 6 }, (_, i) => bankItem(`m${i}`, "math")),
    ...Array.from({ length: 6 }, (_, i) => bankItem(`r${i}`, "reading")),
    ...Array.from({ length: 5 }, (_, i) => bankItem(`w${i}`, "writing")),
    ...Array.from({ length: 5 }, (_, i) => bankItem(`s${i}`, "science")),
    ...Array.from({ length: 4 }, (_, i) => bankItem(`ss${i}`, "social_studies")),
    // Below the floor: never guaranteed (it would hold the run hostage).
    ...Array.from({ length: 2 }, (_, i) => bankItem(`g${i}`, "geography")),
    // SEL: no academic placement, but its SERVING floor is guaranteed so the
    // observation sections aren't starved out by the academic floors.
    ...Array.from({ length: 6 }, (_, i) => bankItem(`sel${i}`, "sel")),
  ];
  const sb = subjectBalanceForBank(bank);
  assert.deepEqual(
    [...sb.coreSubjects].sort(),
    ["math", "reading", "science", "sel", "social_studies", "writing"],
    "five measurable academic subjects + the SEL observation section guaranteed; geography (2 items) excluded",
  );
  // 6 floors × 4 + 8 headroom = 32, within the hard time budget.
  assert.equal(sb.maxItems, 32);
  assert.ok((sb.maxItems ?? 0) <= PLACEMENT_RUN_ITEM_CAP_MAX);
  // The full tutor vocabulary is the guarantee's domain.
  assert.ok(ACADEMIC_PLACEMENT_KEYS.has("geography"));
  assert.ok(!ACADEMIC_PLACEMENT_KEYS.has("social"));
  assert.ok(!ACADEMIC_PLACEMENT_KEYS.has("speech"));
});

test("science at grade-2 level and math at grade-4 level → delivery_levels {science: 2, math: 4} with statuses", () => {
  // Grade-4 learner, delivery-policy/1 offsets: θ 0.5 → on grade; θ −0.5 →
  // two bands below.
  const r = buildBaselineAlignmentPatch({
    currentAlignment: { grade_band: "4" },
    gradeLevel: "4",
    theta: 0.1,
    subjectThetas: { science: -0.5, math: 0.5 },
    placement: {
      bankSubjectItemCounts: { math: 20, science: 10, reading: 2 },
      placementFloor: 4,
      observationSubjects: ["social"],
    },
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.patch.deliveryLevels?.science, "2");
  assert.equal(r.patch.deliveryLevels?.math, "4");
  const levels = r.patch.alignment.delivery_levels as Record<string, string>;
  const statuses = r.patch.alignment.delivery_levels_status as Record<string, string>;
  assert.equal(statuses.science, "sufficient");
  assert.equal(statuses.math, "sufficient");
  // Items existed but below the floor → insufficient; band = enrolled grade.
  assert.equal(statuses.reading, "insufficient_items");
  assert.equal(levels.reading, "4");
  const reasons = r.patch.alignment.delivery_levels_reason as Record<string, string | null>;
  assert.equal(reasons.reading, "below_min_items");
  // No items at all → not_measured; band = enrolled grade.
  assert.equal(statuses.coding, "not_measured");
  assert.equal(levels.coding, "4");
  // Every academic tutor subject answers.
  for (const key of ACADEMIC_PLACEMENT_SUBJECT_KEYS) {
    assert.ok(statuses[key], `status for ${key}`);
    assert.ok(typeof levels[key] === "string", `band for ${key}`);
  }
  // SEL: observation (governed evidence), Speech: not measured — never a band.
  assert.equal(statuses.social, "observation");
  assert.equal(statuses.speech, "not_measured");
  assert.equal(levels.social, undefined);
  assert.equal(levels.speech, undefined);
});

test("C5: provisional, insufficient with reason, not_measured, deferred and sufficient stay distinct on write", () => {
  const r = buildBaselineAlignmentPatch({
    currentAlignment: { grade_band: "5" },
    gradeLevel: "5",
    theta: 0.1,
    subjectThetas: { math: 0.4, science: -0.5 },
    placement: {
      bankSubjectItemCounts: { math: 20, science: 10, reading: 8, writing: 8 },
      placementFloor: 4,
      subjectSufficiency: {
        math: { level: "sufficient", reasons: [], independentCount: 7 },
        science: { level: "provisional", reasons: ["se_above_stop"], independentCount: 4 },
        reading: { level: "insufficient", reasons: ["below_min_items"], independentCount: 2 },
        writing: { level: "not_assessed", reasons: ["no_independent_evidence"], independentCount: 0 },
      },
      subjectDetails: {
        writing: { state: "insufficient", reason: "skip_streak", itemsIndependent: 0 },
        speech: { state: "deferred", reason: "awaiting_external_evidence", itemsIndependent: 0 },
      },
    },
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const statuses = r.patch.alignment.delivery_levels_status as Record<string, string>;
  const reasons = r.patch.alignment.delivery_levels_reason as Record<string, string | null>;
  assert.equal(statuses.math, "sufficient");
  assert.equal(reasons.math, null);
  assert.equal(statuses.science, "provisional");
  assert.equal(reasons.science, "se_above_stop");
  assert.equal(statuses.reading, "insufficient_items");
  assert.equal(reasons.reading, "below_min_items");
  assert.equal(statuses.writing, "insufficient_items");
  assert.equal(reasons.writing, "skip_streak");
  assert.equal(statuses.coding, "not_measured");
  assert.equal(reasons.coding, "no_items_in_bank");
  assert.equal(statuses.speech, "deferred");
  assert.equal(reasons.speech, "awaiting_external_evidence");
});

test("a probe/previous placement is never downgraded to a backfill on the next finalize", () => {
  const first = buildBaselineAlignmentPatch({
    currentAlignment: { grade_band: "4" },
    gradeLevel: "4",
    theta: 0,
    subjectThetas: { science: -0.5 },
    placement: {
      bankSubjectItemCounts: { science: 10 },
      placementFloor: 4,
      subjectSufficiency: { science: { level: "provisional", reasons: ["se_above_stop"], independentCount: 4 } },
    },
  });
  assert.equal(first.ok, true);
  if (!first.ok) return;
  // Re-finalize measuring only math: science must stay provisional at its band.
  const second = buildBaselineAlignmentPatch({
    currentAlignment: first.patch.alignment,
    gradeLevel: "4",
    theta: 0,
    subjectThetas: { math: 0.5 },
    placement: { bankSubjectItemCounts: { math: 10 }, placementFloor: 4 },
  });
  assert.equal(second.ok, true);
  if (!second.ok) return;
  const statuses = second.patch.alignment.delivery_levels_status as Record<string, string>;
  const levels = second.patch.alignment.delivery_levels as Record<string, string>;
  assert.equal(statuses.science, "provisional");
  assert.equal(levels.science, "2");
});

test("AIVO_DELIVERY_POLICY=2 serves the uncapped ladder placement and records BOTH policies", () => {
  // Grade-7 learner whose ladder ability is grade 3: θ = (3−4)·0.55.
  const theta = (3 - 4) * 0.55;
  const v1 = buildBaselineAlignmentPatch({
    currentAlignment: { grade_band: "7" },
    gradeLevel: "7",
    theta,
    subjectThetas: { math: theta },
    ladder: BASELINE_CORE_V2_GRADE_LADDER,
    env: {},
  });
  assert.equal(v1.ok, true);
  if (!v1.ok) return;
  // v1 serves grade 5 (the misread) and records the v2 band as the shadow.
  assert.equal(v1.patch.deliveryLevel, "5");
  assert.equal(v1.patch.alignment.delivery_level_policy, "delivery-policy/1");
  assert.equal(v1.patch.alignment.delivery_level_shadow, "3");
  assert.equal((v1.patch.alignment.delivery_levels_shadow as Record<string, string>).math, "3");

  const v2 = buildBaselineAlignmentPatch({
    currentAlignment: { grade_band: "7" },
    gradeLevel: "7",
    theta,
    subjectThetas: { math: theta },
    ladder: BASELINE_CORE_V2_GRADE_LADDER,
    env: { AIVO_DELIVERY_POLICY: "2" },
  });
  assert.equal(v2.ok, true);
  if (!v2.ok) return;
  assert.equal(v2.patch.deliveryLevel, "3", "the flag serves the learner at their measured grade");
  assert.equal(v2.patch.alignment.delivery_level_policy, "delivery-policy/2");
  assert.equal(v2.patch.alignment.delivery_level_shadow, "5");
  assert.equal((v2.patch.alignment.delivery_levels as Record<string, string>).math, "3");

  // D-05: baseline finalize holds delivery-policy/2 bands in shadow until D2
  // parent consent is approved — never served immediately at finalize.
  const held = buildBaselineAlignmentPatch({
    currentAlignment: { grade_band: "7" },
    gradeLevel: "7",
    theta,
    subjectThetas: { math: theta },
    ladder: BASELINE_CORE_V2_GRADE_LADDER,
    env: { AIVO_DELIVERY_POLICY: "2" },
    holdPolicyV2ForConsent: true,
  });
  assert.equal(held.ok, true);
  if (!held.ok) return;
  assert.equal(held.patch.deliveryLevel, "5", "served band stays on v1 until parent approves D2 consent");
  assert.equal(held.patch.alignment.delivery_level_policy, "delivery-policy/1");
  assert.equal(held.patch.alignment.delivery_level_shadow, "3");
  assert.equal(held.patch.alignment.delivery_level_shadow_policy, "delivery-policy/2");
  assert.equal(held.patch.alignment.delivery_level_v2_pending_consent, true);
  assert.equal((held.patch.alignment.delivery_levels as Record<string, string>).math, "5");
  assert.equal((held.patch.alignment.delivery_levels_shadow as Record<string, string>).math, "3");
  assert.equal(held.patch.alignment.delivery_levels_v2_pending_consent, true);
});

test("no ladder → v1 always serves, nothing is shadowed, whatever the flag says", () => {
  const r = buildBaselineAlignmentPatch({
    currentAlignment: { grade_band: "7" },
    gradeLevel: "7",
    theta: -0.55,
    env: { AIVO_DELIVERY_POLICY: "2" },
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.patch.alignment.delivery_level_policy, "delivery-policy/1");
  assert.equal(r.patch.alignment.delivery_level_shadow, undefined);
});

test("the grade window widens DOWNWARD under delivery-policy/2 and stays ±3 otherwise", () => {
  assert.deepEqual(baselineGradeWindow({}), { below: 3, above: 3 });
  assert.deepEqual(baselineGradeWindow({ AIVO_DELIVERY_POLICY: "2" }), { below: 12, above: 3 });
  assert.deepEqual(baselineGradeWindow({ AIVO_BASELINE_GRADE_WINDOW: "5" }), { below: 5, above: 3 });
  // Legacy: a grade-3 item does not reach a grade-7 learner.
  assert.equal(withinBaselineGradeWindow(3, 7, {}), false);
  // Policy 2: it does (how else could their grade-3 ability be measured) —
  // while a grade-11 item still never reaches them.
  assert.equal(withinBaselineGradeWindow(3, 7, { AIVO_DELIVERY_POLICY: "2" }), true);
  assert.equal(withinBaselineGradeWindow(11, 7, { AIVO_DELIVERY_POLICY: "2" }), false);
});

test("v2 bank tabulation: the six measured subjects and the nine empty ones", () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const bank = JSON.parse(
    readFileSync(resolve(here, "../../../packages/item-bank/data/assessment-bank-v2.json"), "utf8"),
  ) as { items: Array<{ subject: string }> };
  const counts = new Map<string, number>();
  for (const it of bank.items) counts.set(it.subject, (counts.get(it.subject) ?? 0) + 1);
  assert.deepEqual(Object.fromEntries([...counts.entries()].sort()), {
    math: 82,
    reading: 81,
    science: 50,
    sel: 22,
    social_studies: 41,
    writing: 45,
  });
  for (const empty of ["geography", "coding", "world_languages", "stem_engineering", "executive_function", "life_skills", "creative_arts", "music", "physical_education"]) {
    assert.equal(counts.get(empty), undefined, `${empty} has no items yet (candidate pipeline input)`);
  }
});
