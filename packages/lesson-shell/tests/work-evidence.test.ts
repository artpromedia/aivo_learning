/**
 * work-evidence/v1: the receipt's evidence block, the outcome a status and
 * a reason amount to, the approved scorer pairs, and the mark a missed keyed
 * criterion points to.
 *
 * The answer transaction that uses these is exercised over Postgres in
 * learning-svc (`tests/c17-work-evidence.integration.test.ts`).
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  LEARNER_WORK_EVIDENCE_OUTCOMES,
  classifyLearnerWork,
  learnerWorkEvidenceOutcome,
  learnerWorkReceiptSchema,
  type LearnerWorkVerdictFacts,
} from "../src/learner-work.js";
import { studioDispositionOf } from "../src/studio-response.js";
import { KEYED_STEP_SCORER, activityGuidedByDesign, approvedActivityScorer, evidenceBindingOf, hasEvidenceBinding, keyedMissTarget, workEvidenceSchema } from "../src/work-evidence.js";
import { projectEvidenceForm } from "../src/constructed-response-scoring.js";
import { FIXTURE_EVIDENCE_EXPLAIN } from "../src/constructed-response-fixtures.js";
import type { Step } from "../src/types.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const SAMPLES = JSON.parse(readFileSync(resolve(HERE, "../fixtures/work-evidence-samples.json"), "utf8")) as {
  contract: string;
  samples: Record<string, { status: number; body: { workReceipt: unknown; workEvidence?: unknown; result?: string } }>;
};

const facts = (over: Partial<LearnerWorkVerdictFacts>): LearnerWorkVerdictFacts => ({
  result: "correct", masteryDelta: 8, hintsUsed: 0, priorAttempts: 0, answerExposed: false, practiceOnly: false, disposition: "response", ...over,
});

/** The parts of a realized activity block these functions read. */
const activity = (over: { id?: string; version?: number; scoring?: "keyed" | "unscored"; role?: string; carrier?: string; modes?: string[] } = {}) =>
  ({
    template: { id: over.id ?? "find-the-evidence", version: over.version ?? 1 },
    role: over.role ?? "independent_check",
    responseBinding: { surfaceId: "s7:choices", carrier: over.carrier ?? "mcq", partKinds: ["selection"], modes: over.modes ?? ["tap", "aac", "switch", "partner", "look"], preferredMode: null, keyboardOperable: true, scoring: over.scoring ?? "keyed", skip: false },
    accessibleEquivalent: { form: "same_controls", modes: ["type", "voice", "aac"], preferredMode: null, prompt: null },
    rubric: { id: `${over.id ?? "find-the-evidence"}@${over.version ?? 1}/independent_check`, criteria: [{ id: "keyed", text: "server-held" }], feedback: { met: null, notYet: null } },
    starter: { contractVersion: "learner-work/v1", parts: [] },
  }) as unknown as NonNullable<Step["activity"]>;

const step = (over: Partial<Step>): Step => ({ id: "s7", stage: "show", kind: "mcq", prompt: "p", hints: [], ...over }) as Step;

describe("the evidence outcome is a reading of status and reason", () => {
  it("names the six outcomes the order asks to tell apart, and the rest", () => {
    const outcome = (status: string, reasonCode: string | null = null) => learnerWorkEvidenceOutcome({ status: status as never, reasonCode });
    expect(outcome("submitted")).toBe("accepted_attempt");
    expect(outcome("submitted", "criterion_not_met")).toBe("accepted_attempt");
    expect(outcome("supported", "hint_used")).toBe("supported_success");
    expect(outcome("independent")).toBe("independent_demonstration");
    for (const reason of ["blank_response", "unchanged_starter", "incomplete_response", "one_choice_needed", "response_not_on_served_task", "form_response_required"]) {
      expect(outcome("unassessed", reason), reason).toBe("clarification_requested");
    }
    expect(outcome("submitted", "outside_rubric_review")).toBe("outside_rubric_review");
    expect(outcome("unassessed", "capture_denied")).toBe("non_assessable_access");
    expect(outcome("unassessed", "required_support_unavailable")).toBe("non_assessable_access");
    // The rest.
    expect(outcome("submitted", "rubric_review_pending")).toBe("review_pending");
    expect(outcome("submitted", "scorer_unavailable")).toBe("review_pending");
    expect(outcome("supported", "adult_observation")).toBe("observed");
    expect(outcome("unassessed", "studio_practice")).toBe("practice");
    expect(outcome("unassessed", "practice_only")).toBe("practice");
    expect(outcome("unassessed", "observation_declined")).toBe("not_assessed");
    expect(outcome("skipped", "learner_skipped")).toBe("skipped");
    expect(new Set(LEARNER_WORK_EVIDENCE_OUTCOMES).size).toBe(LEARNER_WORK_EVIDENCE_OUTCOMES.length);
  });

  it("the classifier never calls kept or observed work a miss or an independent success", () => {
    const kept = (reasonCode: string) => classifyLearnerWork(facts({ result: "recorded", masteryDelta: 0, validity: "unscored", reasonCode, countsTowardMastery: false }));
    for (const reason of ["outside_rubric_review", "rubric_review_pending", "scorer_unavailable", "adult_review_pending"]) {
      expect(kept(reason), reason).toEqual({ status: "submitted", countsTowardMastery: false, reasonCode: reason });
    }
    expect(kept("adult_observation")).toEqual({ status: "supported", countsTowardMastery: false, reasonCode: "adult_observation" });
    expect(kept("partner_observation").status).toBe("supported");
    expect(kept("observation_declined").status).toBe("unassessed");
    expect(kept("studio_practice")).toEqual({ status: "unassessed", countsTowardMastery: false, reasonCode: "studio_practice" });
    expect(kept("unchanged_starter").status).toBe("unassessed");
    // An unaided, counted, first-try success is the only independent one.
    expect(classifyLearnerWork(facts({})).status).toBe("independent");
    expect(classifyLearnerWork(facts({ hintsUsed: 1 }))).toMatchObject({ status: "supported", reasonCode: "hint_used" });
    expect(classifyLearnerWork(facts({ practice: "guided" }))).toMatchObject({ status: "supported", reasonCode: "guided_practice" });
    // A criterion that was not met is an accepted attempt, with its reason.
    expect(classifyLearnerWork(facts({ result: "incorrect", masteryDelta: 0, validity: "valid", reasonCode: "criterion_not_met" }))).toEqual({ status: "submitted", countsTowardMastery: false, reasonCode: "criterion_not_met" });
  });
});

describe("the binding names what the submission was read against", () => {
  it("a keyed generated activity: template, rubric id, scorer and method", () => {
    const keyed = step({ activity: activity() });
    expect(hasEvidenceBinding(keyed)).toBe(true);
    expect(evidenceBindingOf(keyed, { inputMode: "tap" })).toEqual({
      content: { kind: "generated_activity", id: "find-the-evidence@1", version: 1 },
      rubricId: "find-the-evidence@1/independent_check",
      scorer: KEYED_STEP_SCORER,
      method: { surfaceId: "s7:choices", carrier: "mcq", mode: "tap", route: "primary" },
    });
  });

  it("a studio task is bound by its content-hashed id", () => {
    const studio = step({ activity: activity(), studioTask: { taskId: "find-the-evidence.s7.0a1b2c3d", version: 1 } as Step["studioTask"] });
    expect(evidenceBindingOf(studio, { inputMode: "switch" })!.content).toEqual({ kind: "studio_task", id: "find-the-evidence.s7.0a1b2c3d", version: 1 });
  });

  it("an evidence form is bound by form id and version, and names a scorer only when the caller says one read it", () => {
    const form = step({ evidenceForm: projectEvidenceForm(FIXTURE_EVIDENCE_EXPLAIN) });
    expect(evidenceBindingOf(form, { inputMode: "type" })).toEqual({
      content: { kind: "evidence_form", id: "fixture.evidence-explain", version: 1 },
      rubricId: "fixture.evidence-explain@1",
      scorer: null,
      method: { surfaceId: "s7:form", carrier: "form", mode: "type", route: "primary" },
    });
    expect(evidenceBindingOf(form, { inputMode: "type", formScorer: "constructed-response-scorer/1" })!.scorer).toBe("constructed-response-scorer/1");
  });

  it("records the access route without judging it, and binds nothing on an ordinary step", () => {
    const keyed = step({ activity: activity({ carrier: "order", modes: ["tap"] }) });
    expect(evidenceBindingOf(keyed, { inputMode: "tap" })!.method.route).toBe("primary");
    expect(evidenceBindingOf(keyed, { inputMode: "aac" })!.method.route).toBe("accessible");
    expect(evidenceBindingOf(keyed, { inputMode: "pen" })!.method.route).toBe("other");
    expect(evidenceBindingOf(keyed, { inputMode: "telepathy" })!.method.mode).toBeNull();
    expect(evidenceBindingOf(step({}), { inputMode: "tap" })).toBeNull();
    expect(hasEvidenceBinding(step({}))).toBe(false);
  });

  it("a scored claim rests only on a registered keyed template", () => {
    expect(approvedActivityScorer(step({ activity: activity() }))).toBe(KEYED_STEP_SCORER);
    expect(approvedActivityScorer(step({ activity: activity({ id: "explain-your-thinking", scoring: "unscored" }) }))).toBeNull();
    // A stored block that calls itself keyed under a version this build does not hold, or under an unscored template.
    expect(approvedActivityScorer(step({ activity: activity({ version: 7 }) }))).toBeNull();
    expect(approvedActivityScorer(step({ activity: activity({ id: "explain-your-thinking", scoring: "keyed" }) }))).toBeNull();
    expect(approvedActivityScorer(step({}))).toBeNull();
  });

  it("the modelled example is guided by design", () => {
    expect(activityGuidedByDesign(step({ activity: activity({ id: "work-it-together", role: "guided" }) }))).toBe(true);
    expect(activityGuidedByDesign(step({ activity: activity({ role: "practice" }) }))).toBe(false);
    expect(activityGuidedByDesign(step({}))).toBe(false);
  });
});

describe("a missed keyed criterion points to the learner's own mark", () => {
  it("a choice: the option the learner marked, never the keyed one", () => {
    const choices = step({ choices: [{ t: "A" }, { t: "B", correct: true }, { t: "C" }] });
    expect(keyedMissTarget(choices, { choiceIndex: 2 })).toEqual({ kind: "option", id: "option:2" });
    expect(keyedMissTarget(choices, { choiceIndex: 0 })).toEqual({ kind: "option", id: "option:0" });
    expect(keyedMissTarget(choices, { choiceIndex: 9 })).toBeNull();
    expect(keyedMissTarget(choices, {})).toBeNull();
  });

  it("an order: the first item of the learner's order that is out of place", () => {
    const order = step({ kind: "order", items: [{ t: "c" }, { t: "a" }, { t: "b" }], answer: [1, 2, 0] });
    expect(keyedMissTarget(order, { order: [1, 0, 2] })).toEqual({ kind: "item", id: "item:0" });
    expect(keyedMissTarget(order, { order: [2, 1, 0] })).toEqual({ kind: "item", id: "item:2" });
    expect(keyedMissTarget(order, { order: [1, 2, 0] })).toBeNull();
  });

  it("a placement: an item not placed yet, else the first one resting where it does not belong", () => {
    const scene = {
      primitive: "manipulate",
      sources: [{ label: "pump", category: "p0" }, { label: "pipe", category: "p1" }, { label: "tank", category: "p2" }],
      zones: [{ accepts: "p1", capacity: 1, label: "carries" }, { accepts: "p2", capacity: 1, label: "stores" }, { accepts: "p0", capacity: 1, label: "moves" }],
      answer: { kind: "placement" },
    };
    const model = step({ kind: "manipulate", scene: scene as never });
    expect(keyedMissTarget(model, { sceneResponse: { placements: [2, 0, -1] } })).toEqual({ kind: "source", id: "source:2" });
    expect(keyedMissTarget(model, { sceneResponse: { placements: [0, 2, 1] } })).toEqual({ kind: "source", id: "source:0" });
    expect(keyedMissTarget(model, { sceneResponse: { placements: [2, 0, 1] } })).toBeNull();
    expect(keyedMissTarget(model, { sceneResponse: {} })).toEqual({ kind: "source", id: "source:0" });
  });
});

describe("versioned sample receipts (fixtures/work-evidence-samples.json)", () => {
  it("accepts snapshotted scratch-pad turn-in presence alongside the existing evidence block", () => {
    expect(
      workEvidenceSchema.parse({
        contractVersion: "work-evidence/v1",
        outcome: "accepted_attempt",
        rubricId: null,
        criteria: [],
        feedback: null,
        status: "attached",
        workMode: "show_work",
      }),
    ).toMatchObject({ status: "attached", workMode: "show_work" });
  });

  it("every sample is a valid learner-work/v1 receipt whose evidence outcome is what its status says", () => {
    expect(SAMPLES.contract).toBe("work-evidence/v1");
    const names = Object.keys(SAMPLES.samples);
    expect(names.length).toBeGreaterThanOrEqual(12);
    for (const name of names) {
      const { body } = SAMPLES.samples[name]!;
      const receipt = learnerWorkReceiptSchema.parse(body.workReceipt);
      expect(receipt.evidence, name).toBeDefined();
      expect(receipt.evidence!.outcome, name).toBe(learnerWorkEvidenceOutcome(receipt));
      // A scorer is named only beside a scored claim.
      if (!["accepted_attempt", "supported_success", "independent_demonstration"].includes(receipt.evidence!.outcome)) expect(receipt.evidence!.scorer, name).toBeNull();
      if (receipt.status === "independent") expect(receipt.evidence!.scorer, name).not.toBeNull();
      if (body.workEvidence) {
        const evidence = workEvidenceSchema.parse(body.workEvidence);
        expect("outcome" in evidence ? evidence.outcome : undefined, name).toBe(receipt.evidence!.outcome);
        if ("studio" in evidence && evidence.studio) expect(evidence.studio.disposition, name).toBe(studioDispositionOf(receipt));
      }
    }
  });

  it("covers every outcome the order names", () => {
    const seen = new Set(Object.values(SAMPLES.samples).map((sample) => learnerWorkReceiptSchema.parse(sample.body.workReceipt).evidence!.outcome));
    for (const outcome of ["accepted_attempt", "supported_success", "independent_demonstration", "clarification_requested", "outside_rubric_review", "non_assessable_access"]) expect(seen.has(outcome as never), outcome).toBe(true);
  });

  it("receipts written before the evidence block existed still parse", () => {
    const historical = {
      contractVersion: "learner-work/v1", status: "independent", lessonSessionId: "8b1f4c0e-2a1d-4f5e-9c3b-0d6e7f8a9b10", stepId: "s5",
      binding: { itemKey: null, itemVersion: null, planVersion: 0 }, revision: 1, workDigest: "sha256:" + "a".repeat(64), stimulus: null, attemptKey: "k1",
      revisedFrom: null, countsTowardMastery: true, reasonCode: null, recordedAt: "2026-10-01T10:00:00.000Z",
    };
    const parsed = learnerWorkReceiptSchema.parse(historical);
    expect(parsed.evidence).toBeUndefined();
    expect(parsed.assistance).toBeUndefined();
    // With the CR-A fields and no evidence block.
    expect(learnerWorkReceiptSchema.safeParse({ ...historical, assistance: "cue", inputMode: "aac", status: "supported", reasonCode: "hint_used" }).success).toBe(true);
    // Its outcome can still be read off its status.
    expect(learnerWorkEvidenceOutcome(parsed)).toBe("independent_demonstration");
  });
});
