/**
 * IX03 item 3 (contract B.9) — break-mode target provenance, frozen against
 * the PURE functions that produce it (no database):
 *
 *   - learnerSessionProvenance (services/holiday-target.ts) is what every
 *     learner-reachable session read returns in place of the stored blob; on
 *     a break day its `breakTarget` / `breakPreview` must carry exactly the
 *     learner fixture's keys and no level field (previewBand, deliveryLevel,
 *     enrolledGrade, capped, basis) — the copy rule's "no grade gap"; no
 *     class goal and no class claim on any break day, whatever the binding
 *     (IX03 product decision); no grade field (gradeLevel,
 *     upcomingGradeLevel, planGradeLevel) on any day;
 *   - breakTargetProvenance is the adult record lesson_sessions persists
 *     (brain-svc _BREAK_TARGET_PROVENANCE_KEYS), with or without the
 *     resolver's own provenance block;
 *   - the break-day goal line is the fixture's prefix (breakPreviewGoal).
 *
 * The learner-copy WIRING in sessions.ts / lesson-shell.ts belongs to a
 * concurrent workflow; pinning the functions here means a landing that
 * changes the copy fails this suite instead of drifting silently.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  breakTargetFrom,
  breakTargetProvenance,
  learnerSessionProvenance,
} from "../src/services/holiday-target.js";
import { breakPreviewGoal } from "../src/services/adaptive-lesson-planner.js";
import {
  BREAK_LEVEL_FIELDS,
  BREAK_PREVIEW_GOAL_PREFIX,
  BREAK_TARGET_MODES,
  FIXTURE_BREAK_TARGET_PROVENANCE_ADULT,
  FIXTURE_LESSON_BREAK_PROVENANCE,
  NEXT_TERM_SOURCES,
  PREVIEW_BASES,
} from "../../../packages/ui-state-contracts/src/payloads.ts";

/** The resolver context brain-svc serves on a break day (contract B.1 shape). */
function breakDayContext(opts: { withResolverProvenance?: boolean } = {}): Record<string, unknown> {
  const breakTarget = {
    mode: "holiday_prep",
    subject: "math",
    breakId: "77777777-7777-4777-8777-777777777777",
    breakName: "Winter Break",
    breakKind: "holiday",
    breakStart: "2026-12-21",
    breakEnd: "2026-12-29",
    firstSchoolDay: "2026-12-30",
    calendarId: "12345678-1234-4123-8123-123456789abc",
    timezone: "America/Chicago",
    previewBand: "4",
    deliveryLevel: "3",
    enrolledGrade: "5",
    capped: false,
    basis: "delivery_level",
    nextTermSource: "teacher_syllabus",
    objectives: [{ id: "o-1", text: "Add fractions with unlike denominators", skillRefs: ["ccss-math.5.NF.A.1"], mappingStatus: "confirmed" }],
    summerBridgeOptIn: false,
  };
  return {
    curriculumSource: "teacher_uploaded_plan",
    breakTarget,
    ...(opts.withResolverProvenance
      ? {
          provenance: {
            breakTarget: Object.fromEntries(
              Object.keys(FIXTURE_BREAK_TARGET_PROVENANCE_ADULT).map((k) => [k, (breakTarget as Record<string, unknown>)[k]]),
            ),
          },
        }
      : {}),
  };
}

/** The blob lesson-shell persists on a break day (resolver provenance + the planner's records). */
function persistedBreakDayBlob(binding: Record<string, unknown> | null): Record<string, unknown> {
  return {
    curriculumSource: "teacher_uploaded_plan",
    unit: "Fractions, term 2",
    objectiveText: "Add fractions with unlike denominators",
    gradeLevel: "5",
    upcomingGradeLevel: "6",
    breakTarget: { ...FIXTURE_BREAK_TARGET_PROVENANCE_ADULT },
    breakPreview: {
      mode: "holiday_prep",
      previewBand: "4",
      deliveryLevel: "3",
      enrolledGrade: "5",
      capped: false,
      basis: "delivery_level",
      nextTermSource: "teacher_syllabus",
      classClaimAllowed: true,
    },
    ...(binding ? { objectiveBinding: binding } : {}),
  };
}

const LEVEL_WORDS = /below grade|grade \d+ level|behind/i;

test("learner copy on a break day: breakTarget / breakPreview carry exactly the fixture keys and no level field", () => {
  const stored = persistedBreakDayBlob({ state: "bound", classClaimAllowed: true, objectiveId: "o-1" });
  const copy = learnerSessionProvenance(stored)!;
  assert.deepEqual(Object.keys(copy.breakTarget as object).sort(), Object.keys(FIXTURE_LESSON_BREAK_PROVENANCE.breakTarget).sort());
  assert.deepEqual(Object.keys(copy.breakPreview as object).sort(), Object.keys(FIXTURE_LESSON_BREAK_PROVENANCE.breakPreview!).sort());
  const serialized = JSON.stringify({ breakTarget: copy.breakTarget, breakPreview: copy.breakPreview });
  for (const field of BREAK_LEVEL_FIELDS) assert.ok(!serialized.includes(`"${field}"`), `learner copy leaked ${field}`);
  assert.doesNotMatch(JSON.stringify(copy), LEVEL_WORDS);
  // The stored blob is never mutated (the adult record keeps every level field).
  assert.equal((stored.breakTarget as Record<string, unknown>).previewBand, "4");
  for (const field of ["gradeLevel", "upcomingGradeLevel"]) assert.equal(field in copy, false, `learner copy leaked ${field}`);
  // IX03: no class goal on any break day, even under a class-claiming
  // binding (the BX08 pin kept `unit` here): the class is on break, so next
  // term's unit is not what it is working on now. Both learner verdicts say so.
  assert.equal("unit" in copy, false);
  assert.equal("objectiveText" in copy, false);
  assert.deepEqual(copy.objectiveBinding, { state: "bound", classClaimAllowed: false });
  assert.equal((copy.breakPreview as Record<string, unknown>).classClaimAllowed, false);
  assert.equal((stored.breakPreview as Record<string, unknown>).classClaimAllowed, true, "the adult record keeps the planner's verdict");
  assert.ok((BREAK_TARGET_MODES as readonly string[]).includes(String((copy.breakTarget as any).mode)));
  assert.ok((NEXT_TERM_SOURCES as readonly string[]).includes(String((copy.breakTarget as any).nextTermSource)));
});

test("learner copy on a break day without a class-claiming binding: no class goal (unit / objectiveText dropped)", () => {
  for (const binding of [null, { state: "unbound", classClaimAllowed: false }, { state: "bridge", classClaimAllowed: false }]) {
    const copy = learnerSessionProvenance(persistedBreakDayBlob(binding))!;
    assert.equal("unit" in copy, false, JSON.stringify(binding));
    assert.equal("objectiveText" in copy, false, JSON.stringify(binding));
    assert.deepEqual(Object.keys(copy.breakTarget as object).sort(), ["breakId", "firstSchoolDay", "mode", "nextTermSource"]);
  }
});

test("a school-day blob gains no break block, a class-claiming binding keeps the class goal, and no grade field survives", () => {
  const stored = {
    curriculumSource: "teacher_uploaded_plan",
    unit: "Place value",
    gradeLevel: "4",
    upcomingGradeLevel: "5",
    planGradeLevel: "4",
    objectiveBinding: { state: "bound", classClaimAllowed: true },
  };
  const copy = learnerSessionProvenance(stored)!;
  assert.equal("breakTarget" in copy, false);
  assert.equal("breakPreview" in copy, false);
  assert.equal(copy.unit, "Place value");
  assert.equal((copy.objectiveBinding as { classClaimAllowed?: unknown }).classClaimAllowed, true);
  // IX03: the grade fields are adult provenance on school days too.
  for (const field of ["gradeLevel", "upcomingGradeLevel", "planGradeLevel"]) assert.equal(field in copy, false, field);
  assert.equal(stored.gradeLevel, "4", "the stored blob keeps the grade for adult reads");
  assert.equal(learnerSessionProvenance(null), null);
});

test("adult record: breakTargetProvenance carries the nine persisted keys, from the resolver or rebuilt", () => {
  for (const withResolverProvenance of [true, false]) {
    const context = breakDayContext({ withResolverProvenance });
    const bt = breakTargetFrom(context);
    assert.ok(bt, "the break block parses");
    const record = breakTargetProvenance(context, bt!);
    assert.deepEqual(Object.keys(record).sort(), Object.keys(FIXTURE_BREAK_TARGET_PROVENANCE_ADULT).sort(), `resolver provenance: ${withResolverProvenance}`);
    assert.deepEqual(record, { ...FIXTURE_BREAK_TARGET_PROVENANCE_ADULT }, `resolver provenance: ${withResolverProvenance}`);
    assert.ok((PREVIEW_BASES as readonly string[]).includes(String(record.basis)));
  }
});

test("the break-day goal line starts with the frozen prefix and names no level", () => {
  const goal = breakPreviewGoal("Add fractions with unlike denominators");
  assert.ok(goal.startsWith(BREAK_PREVIEW_GOAL_PREFIX), goal);
  assert.doesNotMatch(goal, LEVEL_WORDS);
});
