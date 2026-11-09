/**
 * Unit tests for the AdaptationExplanation mapper: persisted decision rows
 * map to the closed 12-code contract honestly — codes only when data supports
 * them, freshness from real timestamps, no fabricated explanation when no
 * decision exists.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildAdaptationExplanation,
  type DecisionRowLike,
  type ExplainabilityEventLike,
} from "../src/services/adaptation-explanation.js";

const NOW = new Date("2026-08-15T12:00:00Z");

function decision(overrides: Partial<DecisionRowLike> = {}): DecisionRowLike {
  return {
    id: "dec-1",
    learnerId: "lrn-1",
    lessonSessionId: "ses-1",
    selectionReasonCodes: ["selected"],
    usedNearestBandFallback: false,
    selectedSkillId: "skill-fractions-equiv",
    sequencerVersion: "skill-sequencer/2",
    plannerVersion: "adaptive-lesson-planner/3",
    profileRevisionId: "11111111-1111-1111-1111-111111111111",
    accessPlanVersion: "ap-v3",
    gradeTarget: "4",
    decidedAt: "2026-08-15T11:00:00Z",
    ...overrides,
  };
}

function event(overrides: Partial<ExplainabilityEventLike> = {}): ExplainabilityEventLike {
  return {
    decision: "curriculum target: grade 4 standard 4.NF.1",
    reason: "enrolled grade delivery",
    evidenceSources: [{ source: "baseline", detail: "curriculum_alignment", at: "2026-08-10T00:00:00Z" }],
    confidence: 0.85,
    learnerFacingSummary: "Today we're working on: equivalent fractions.",
    parentFacingSummary: "This lesson teaches the grade-4 objective (CCSS 4.NF.1).",
    createdAt: "2026-08-15T11:00:00Z",
    ...overrides,
  };
}

test("no decision row -> null, never a fabricated explanation", () => {
  assert.equal(buildAdaptationExplanation({ decision: null, events: [], plan: null, now: NOW }), null);
});

test("in-window selection maps to MASTERY_GAP with fresh evidence and high confidence", () => {
  const e = buildAdaptationExplanation({ decision: decision(), events: [event()], plan: { targetStandard: { standardCode: "4.NF.1", lessonObjective: "equivalent fractions" }, adaptationsApplied: [] }, now: NOW })!;
  assert.ok(e.reasonCodes.includes("MASTERY_GAP"));
  assert.equal(e.freshness, "fresh");
  assert.equal(e.confidence, "high_confidence");
  assert.equal(e.uncertainty, null);
  assert.equal(e.curriculumTarget, "4.NF.1");
  assert.equal(e.profileRevision, "11111111-1111-1111-1111-111111111111");
  assert.equal(e.modelVersion, "skill-sequencer/2+adaptive-lesson-planner/3");
});

test("nearest-band fallback and bridge events map to PREREQ_BRIDGE", () => {
  const e = buildAdaptationExplanation({
    decision: decision({ usedNearestBandFallback: true }),
    events: [event(), event({ decision: "prerequisite bridge added", confidence: 0.75 })],
    plan: null,
    now: NOW,
  })!;
  assert.ok(e.reasonCodes.includes("PREREQ_BRIDGE"));
  assert.deepEqual(e.evidenceChannels, ["independent", "supported"]);
});

test("no eligible skill maps to CURRICULUM_ASSIGN (authored path), stated honestly", () => {
  const e = buildAdaptationExplanation({
    decision: decision({ selectionReasonCodes: ["no-eligible-skill"], selectedSkillId: null }),
    events: [event()],
    plan: null,
    now: NOW,
  })!;
  assert.ok(e.reasonCodes.includes("CURRICULUM_ASSIGN"));
  assert.ok(!e.reasonCodes.includes("MASTERY_GAP"));
});

test("evidence older than six weeks -> aging + EVIDENCE_STALE + uncertainty", () => {
  const e = buildAdaptationExplanation({
    decision: decision(),
    events: [event({ evidenceSources: [{ source: "baseline", at: "2026-06-01T00:00:00Z" }], confidence: 0.6 })],
    plan: null,
    now: NOW,
  })!;
  assert.equal(e.freshness, "aging");
  assert.ok(e.reasonCodes.includes("EVIDENCE_STALE"));
  assert.equal(e.confidence, "early_signal");
  assert.ok(e.uncertainty && e.uncertainty.length > 0);
});

test("no evidence at all -> insufficient + EVIDENCE_LOW", () => {
  const e = buildAdaptationExplanation({
    decision: decision(),
    events: [event({ evidenceSources: [], confidence: 0.3 })],
    plan: null,
    now: NOW,
  })!;
  assert.equal(e.freshness, "insufficient");
  assert.ok(e.reasonCodes.includes("EVIDENCE_LOW"));
  assert.equal(e.confidence, "needs_more_evidence");
});

test("applied accommodations with an access-plan pin map to ACCOM_APPROVED", () => {
  const e = buildAdaptationExplanation({
    decision: decision(),
    events: [event()],
    plan: { targetStandard: null, adaptationsApplied: ["read_aloud", "reduced_motion"] },
    now: NOW,
  })!;
  assert.ok(e.reasonCodes.includes("ACCOM_APPROVED"));
});

test("learner copy stays learner-safe (contract validation would throw otherwise)", () => {
  assert.throws(() =>
    buildAdaptationExplanation({
      decision: decision(),
      events: [event({ learnerFacingSummary: "Your score was 42% which shows a deficit." })],
      plan: null,
      now: NOW,
    }),
  );
});
