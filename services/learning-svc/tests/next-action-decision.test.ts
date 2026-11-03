/**
 * Workstream A7 — decisions are data. The sequencer's decision record must
 * carry the complete evaluated candidate set, complete exclusion tallies,
 * machine reason codes, and a selection consistent with its own record; the
 * persisted row must be built from exactly that record with pins passed
 * through, never fabricated.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  decideNextSkill,
  pickNextSkill,
  SEQUENCER_VERSION,
} from "../src/services/skill-sequencer.js";
import {
  persistAdaptiveLessonPlan,
  planAdaptiveLesson,
} from "../src/services/adaptive-lesson-planner.js";
import { SELECTION_METHODS, ACTION_KINDS } from "@aivo/aivo-intelligence-contracts";

const BASE = {
  subject: "Mathematics",
  deliveryLevel: "2",
  gradeTarget: "4",
  masteredSkillIds: new Set<string>(),
} as const;

test("decideNextSkill returns the full record and pickNextSkill matches it", () => {
  const decision = decideNextSkill(BASE);
  assert.equal(decision.sequencerVersion, SEQUENCER_VERSION);
  assert.ok(decision.selected, "math 2..4 must select a skill");
  assert.ok(decision.totalConsidered > 0);
  assert.ok(decision.candidates.length > 0);
  assert.ok(decision.candidates.every((c) => c.eligible));
  // The selected skill is a member of its own candidate record (or the
  // record is explicitly truncated).
  const inRecord = decision.candidates.some((c) => c.skillId === decision.selected!.skillId);
  assert.ok(inRecord || decision.candidateDetailTruncated);
  // pickNextSkill is exactly the decision's selection.
  const pick = pickNextSkill(BASE);
  assert.equal(pick?.skillId, decision.selected!.skillId);
});

test("exclusion tallies are complete: counts + eligible = considered", () => {
  const first = decideNextSkill(BASE);
  const decision = decideNextSkill({
    ...BASE,
    masteredSkillIds: new Set([first.selected!.skillId]),
  });
  const excluded = Object.values(decision.excludedCounts).reduce((a, b) => a + b, 0);
  const eligibleCount = decision.candidateDetailTruncated
    ? decision.totalConsidered - excluded
    : decision.candidates.length;
  assert.equal(excluded + eligibleCount, decision.totalConsidered);
  assert.equal(decision.excludedCounts["already-mastered"], 1);
});

test("no-graph subjects produce an honest empty decision, not a throw", () => {
  const decision = decideNextSkill({ ...BASE, subject: "underwater-basket-weaving" });
  assert.equal(decision.selected, null);
  assert.deepEqual(decision.selectionReasonCodes, ["no-graphs-for-subject"]);
  assert.equal(decision.totalConsidered, 0);
});

test("selection reason codes name the strategy that fired", () => {
  const normal = decideNextSkill(BASE);
  assert.ok(
    normal.selectionReasonCodes.includes("topological-order-first-eligible") ||
      normal.selectionReasonCodes.includes("nearest-band-fallback"),
  );
});

test("decision vocabulary literals stay inside the frozen contract enums", () => {
  assert.ok((SELECTION_METHODS as readonly string[]).includes("deterministic-scorer"));
  assert.ok((ACTION_KINDS as readonly string[]).includes("lesson"));
});

test("planAdaptiveLesson carries the decision and persist writes it with pins", async () => {
  const plan = planAdaptiveLesson({
    learnerId: "l1",
    tenantId: "t1",
    tutorSlug: "nova",
    subject: "Mathematics",
    alignment: { grade_band: "4", delivery_level: "2" },
    learnerGradeLevel: "4",
    functioningLevel: "STANDARD",
    activeAccommodations: [],
    scaffoldLevels: null,
    masteredSkillIds: new Set<string>(),
    recentSkillIds: new Set<string>(),
  });
  assert.ok(plan, "grade context resolves");
  assert.ok(plan!.skillDecision.selected, "decision selects a skill");
  assert.equal(plan!.skill?.skillId, plan!.skillDecision.selected!.skillId);

  // Mock drizzle-ish db capturing inserted values per table.
  const inserts: Array<{ values: any }> = [];
  const db = {
    insert(_table: unknown) {
      const record: { values: any } = { values: null };
      inserts.push(record);
      const chain = {
        values(v: any) {
          record.values = v;
          return {
            returning: async () => [{ id: "dec_00000000-0000-0000-0000-000000000001" }],
            then: (resolve: any) => resolve(undefined),
          };
        },
      };
      return chain;
    },
  };

  const receipt = await persistAdaptiveLessonPlan(db as any, {
    plan: plan!,
    lessonSessionId: "s1",
    learnerId: "l1",
    tenantId: "t1",
    tutorSlug: "nova",
    subject: "math",
    profileVersion: 3,
    profileRevisionId: "9a4d2f6e-1b0c-4e8a-b7d3-5c9f20ab41ee",
    adaptationsApplied: [],
    brainStateId: "bs_1",
    brainVersion: 7,
    brainApprovalStatus: "approved",
    accessPlanVersion: "ap_v1",
  });

  assert.equal(receipt.planPersisted, true);
  assert.equal(receipt.decisionId, "dec_00000000-0000-0000-0000-000000000001");

  const decisionInsert = inserts.find((r) => r.values && "selectionMethod" in r.values);
  assert.ok(decisionInsert, "decision row must be inserted");
  const v = decisionInsert!.values;
  assert.equal(v.selectionMethod, "deterministic-scorer");
  assert.equal(v.actionKind, "lesson");
  assert.equal(v.sequencerVersion, SEQUENCER_VERSION);
  assert.equal(v.selectedSkillId, plan!.skillDecision.selected!.skillId);
  assert.deepEqual(v.candidates, plan!.skillDecision.candidates);
  assert.deepEqual(v.excludedCounts, plan!.skillDecision.excludedCounts);
  assert.equal(v.brainStateId, "bs_1");
  assert.equal(v.brainVersion, 7);
  assert.equal(v.brainApprovalStatus, "approved");
  assert.equal(v.accessPlanVersion, "ap_v1");
  // Pins that had no producer stay NULL — never invented.
  assert.equal(v.observedStateVersion, null);
});

test("D10: the plan pins brain state_seq (moves on every inbox apply) and never fabricates a profile version", async () => {
  const { brainStateSeqOf } = await import("../src/services/adaptive-lesson-planner.js");
  const plan = planAdaptiveLesson({
    learnerId: "l1",
    tenantId: "t1",
    tutorSlug: "nova",
    subject: "Mathematics",
    alignment: { grade_band: "4", delivery_level: "2" },
    learnerGradeLevel: "4",
    functioningLevel: "STANDARD",
    activeAccommodations: [],
    scaffoldLevels: null,
    masteredSkillIds: new Set<string>(),
    recentSkillIds: new Set<string>(),
  });
  assert.ok(plan);
  const inserts: Array<{ values: any }> = [];
  const db = {
    insert(_table: unknown) {
      const record: { values: any } = { values: null };
      inserts.push(record);
      return {
        values(v: any) {
          record.values = v;
          return {
            returning: async () => [{ id: "dec_00000000-0000-0000-0000-000000000002" }],
            then: (resolve: any) => resolve(undefined),
          };
        },
      };
    },
  };
  // Same reviewed brain revision (version 1), two different applied-command
  // horizons: the pins must differ, or apply lag is invisible.
  const pinsFor = async (brainRow: { id: string; version: number; stateSeq: number }) => {
    inserts.length = 0;
    await persistAdaptiveLessonPlan(db as any, {
      plan: plan!,
      lessonSessionId: "s1",
      learnerId: "l1",
      tenantId: "t1",
      tutorSlug: "nova",
      subject: "math",
      // No approved governing profile on file.
      profileRevisionId: null,
      profileVersion: null,
      adaptationsApplied: [],
      brainStateId: brainRow.id,
      brainVersion: brainRow.version,
      brainStateSeq: brainStateSeqOf(brainRow),
      brainApprovalStatus: "approved",
    });
    const planRow = inserts.find((r) => r.values && "plannerVersion" in r.values && "targetStandard" in r.values)!.values;
    const decisionRow = inserts.find((r) => r.values && "selectionMethod" in r.values)!.values;
    return { planRow, decisionRow };
  };
  const before = await pinsFor({ id: "bs_1", version: 1, stateSeq: 4 });
  const after = await pinsFor({ id: "bs_1", version: 1, stateSeq: 5 });
  assert.equal(before.decisionRow.brainVersion, after.decisionRow.brainVersion, "the reviewed version did not move");
  assert.equal(before.decisionRow.brainStateSeq, 4);
  assert.equal(after.decisionRow.brainStateSeq, 5, "an applied inbox command moves the plan's pin");
  // No approved revision → NULL on both rows, never the fabricated 1.
  assert.equal(before.planRow.profileVersion, null);
  assert.equal(before.planRow.profileRevisionId, null);
  assert.equal(before.decisionRow.profileVersion, null);
  // The pin helper reads both drizzle and raw-SQL row shapes, and never invents.
  assert.equal(brainStateSeqOf({ state_seq: "7" }), 7);
  assert.equal(brainStateSeqOf({}), null);
  assert.equal(brainStateSeqOf(null), null);
});
