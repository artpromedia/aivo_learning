/**
 * learner-work/v1: the shared work envelope, its identity, and the receipt
 * classifier. The route behaviour (authorization, revisions, replay) is
 * tested against Postgres in learning-svc
 * (`tests/learner-work-routes.test.ts`); this file pins the contract both
 * runtimes and both clients import.
 */
import { describe, it, expect } from "vitest";
import {
  LEARNER_WORK_CONTRACT_VERSION,
  LEARNER_WORK_STATUSES,
  canonicalLearnerWorkResponse,
  canonicalLearnerWorkStimulus,
  classifyLearnerWork,
  learnerWorkArtifactRefs,
  learnerWorkBindingSchema,
  learnerWorkReceiptSchema,
  learnerWorkSchema,
  learnerWorkShape,
  learnerWorkSubmissionSchema,
  unconfirmedLearnerWork,
  type LearnerWorkVerdictFacts,
} from "../src/learner-work.js";
import { taskDraftRequestSchema } from "../src/task-support/schemas.js";
import { answerRequestSchema } from "../src/types.js";
import * as client from "../src/client.js";

const UUID_A = "11111111-1111-4111-8111-111111111111";
const UUID_B = "22222222-2222-4222-8222-222222222222";
const DIGEST = "a".repeat(64);

const envelope = (over: Record<string, unknown> = {}) => ({
  contractVersion: LEARNER_WORK_CONTRACT_VERSION,
  parts: [
    { kind: "typed_step", id: "s1", text: "12 - 5 = 7" },
    { kind: "edit", id: "e1", targetId: "starter", text: "The dog ran because it was late." },
    { kind: "placement", id: "p1", surfaceId: "number-line", operations: [{ kind: "place", objectId: "dot", targetId: "tick-7" }, { kind: "order", objectIds: ["a", "b"] }] },
    { kind: "selection", id: "sel1", surfaceId: "aac-board", ids: ["more", "less"] },
    { kind: "artifact", id: "ink1", ref: { kind: "ink", scratchPadSessionId: "pad-1", artifactId: "art-1", artifactRevision: 2 }, interpretation: { status: "confirmed", text: "7" } },
    { kind: "artifact", id: "voice1", ref: { kind: "voice", attemptId: UUID_A, digest: DIGEST }, interpretation: { status: "unconfirmed", text: "seven" } },
  ],
  ...over,
});

describe("learner-work/v1 envelope", () => {
  it("carries typed steps, edits, placements, selections and artifact references, and fills its defaults", () => {
    const work = learnerWorkSchema.parse(envelope());
    expect(work.disposition).toBe("response");
    expect(work.stimulus).toBeNull();
    expect(work.parts.map((p) => p.kind)).toEqual(["typed_step", "edit", "placement", "selection", "artifact", "artifact"]);
    expect(learnerWorkArtifactRefs(work).map((r) => r.where)).toEqual(["ink1", "voice1"]);
  });

  it("has no field raw media or a stroke list can ride in", () => {
    const withMedia = (extra: Record<string, unknown>) =>
      learnerWorkSchema.safeParse(envelope({ parts: [{ kind: "artifact", id: "a", ref: { kind: "voice", attemptId: UUID_A, digest: DIGEST, ...extra }, interpretation: { status: "confirmed", text: "x" } }] }));
    expect(withMedia({}).success).toBe(true);
    expect(withMedia({ audioBase64: "AAAA" }).success).toBe(false);
    expect(learnerWorkSchema.safeParse(envelope({ parts: [{ kind: "artifact", id: "a", ref: { kind: "photo", artifactId: UUID_A, contentBase64: "AAAA" }, interpretation: { status: "confirmed", text: null } }] })).success).toBe(false);
    expect(learnerWorkSchema.safeParse(envelope({ parts: [{ kind: "artifact", id: "a", ref: { kind: "ink", scratchPadSessionId: "p", artifactId: "x", artifactRevision: 1 }, interpretation: { status: "confirmed", text: null }, strokes: [] }] })).success).toBe(false);
    expect(learnerWorkSchema.safeParse(envelope({ media: "AAAA" })).success).toBe(false);
  });

  it("refuses duplicate part ids, a focus that names no part, and an oversized part list", () => {
    expect(learnerWorkSchema.safeParse(envelope({ parts: [{ kind: "typed_step", id: "s", text: "a" }, { kind: "typed_step", id: "s", text: "b" }] })).success).toBe(false);
    expect(learnerWorkSchema.safeParse(envelope({ focusPartId: "nope" })).success).toBe(false);
    expect(learnerWorkSchema.safeParse(envelope({ focusPartId: "e1", responseMode: "aac" })).success).toBe(true);
    expect(learnerWorkSchema.safeParse(envelope({ parts: Array.from({ length: 65 }, (_, i) => ({ kind: "typed_step", id: `s${i}`, text: "x" })) })).success).toBe(false);
    expect(learnerWorkSchema.safeParse(envelope({ parts: [{ kind: "typed_step", id: "s", text: "x".repeat(2001) }] })).success).toBe(false);
  });

  it("keeps the confirmed source stimulus apart from the response", () => {
    const stimulus = { revision: 2, ref: { kind: "photo", artifactId: UUID_B }, interpretation: { status: "confirmed", text: "What is 12 - 5?" } };
    const base = learnerWorkSchema.parse(envelope());
    const withSource = learnerWorkSchema.parse(envelope({ stimulus }));
    // The response is the same piece of work with or without the source...
    expect(canonicalLearnerWorkResponse(withSource)).toBe(canonicalLearnerWorkResponse(base));
    expect(canonicalLearnerWorkResponse(withSource)).not.toContain("What is 12 - 5?");
    // ...and the source has its own identity.
    expect(canonicalLearnerWorkStimulus(base)).toBeNull();
    expect(canonicalLearnerWorkStimulus(withSource)).toContain("What is 12 - 5?");
    const corrected = learnerWorkSchema.parse(envelope({ stimulus: { ...stimulus, revision: 3, interpretation: { status: "confirmed", text: "What is 12 + 5?" } } }));
    expect(canonicalLearnerWorkStimulus(corrected)).not.toBe(canonicalLearnerWorkStimulus(withSource));
    expect(canonicalLearnerWorkResponse(corrected)).toBe(canonicalLearnerWorkResponse(base));
    // A typed-in source has no artifact.
    expect(learnerWorkSchema.safeParse(envelope({ stimulus: { revision: 1, ref: null, interpretation: { status: "unconfirmed", text: "typed" } } })).success).toBe(true);
  });

  it("identifies the work by its parts and disposition, not by view state or key order", () => {
    const a = learnerWorkSchema.parse(envelope({ responseMode: "type", focusPartId: "s1" }));
    const b = learnerWorkSchema.parse(envelope({ responseMode: "voice", focusPartId: "e1" }));
    expect(canonicalLearnerWorkResponse(a)).toBe(canonicalLearnerWorkResponse(b));
    const edited = learnerWorkSchema.parse(envelope({ parts: [{ kind: "typed_step", id: "s1", text: "12 - 5 = 8" }] }));
    expect(canonicalLearnerWorkResponse(edited)).not.toBe(canonicalLearnerWorkResponse(a));
    const skipped = learnerWorkSchema.parse(envelope({ disposition: "skipped" }));
    expect(canonicalLearnerWorkResponse(skipped)).not.toBe(canonicalLearnerWorkResponse(a));
  });

  it("names every interpretation that is still a guess", () => {
    const work = learnerWorkSchema.parse(envelope({ stimulus: { revision: 1, ref: null, interpretation: { status: "unconfirmed", text: "?" } } }));
    expect(unconfirmedLearnerWork(work)).toEqual(["voice1", "stimulus"]);
  });

  it("a denied capture is a part with no artifact, and the disposition needs one", () => {
    const denied = { kind: "capture_denied", id: "d1", mode: "voice", reason: "permission_denied" };
    expect(learnerWorkSchema.safeParse(envelope({ parts: [denied], disposition: "capture_denied" })).success).toBe(true);
    expect(learnerWorkSchema.safeParse(envelope({ parts: [{ kind: "typed_step", id: "s", text: "x" }], disposition: "capture_denied" })).success).toBe(false);
    expect(learnerWorkSchema.safeParse(envelope({ parts: [{ ...denied, ref: { kind: "voice", attemptId: UUID_A, digest: DIGEST } }] })).success).toBe(false);
  });

  it("describes itself for a log with counts and modes only", () => {
    const work = learnerWorkSchema.parse(envelope({ stimulus: { revision: 1, ref: null, interpretation: { status: "confirmed", text: "SECRET SOURCE TEXT" } } }));
    const shape = learnerWorkShape(work);
    expect(shape).toEqual({
      disposition: "response",
      responseMode: null,
      partCount: 6,
      partKinds: { typed_step: 1, edit: 1, placement: 1, selection: 1, artifact: 2 },
      artifactModes: ["ink", "voice"],
      captureDenied: [],
      unconfirmed: 1,
      hasStimulus: true,
    });
    const text = JSON.stringify(shape);
    for (const leak of ["12 - 5", "The dog ran", "SECRET", "seven", "pad-1", "art-1", UUID_A, DIGEST]) expect(text).not.toContain(leak);
  });
});

describe("learner-work/v1 extends the existing draft and attempt requests", () => {
  const draft = { stepId: "n5", binding: { itemKey: "nova.wp.x", itemVersion: 1, planVersion: 0 }, baseRevision: 0, stage: "understand", draft: { understand: { choiceId: "q1" } } };

  it("a draft request from before the contract still parses unchanged", () => {
    const parsed = taskDraftRequestSchema.parse(draft);
    expect(parsed.work).toBeUndefined();
    expect(parsed.draft).toEqual({ understand: { choiceId: "q1" } });
  });

  it("a draft may carry work, and a step with no banked item binds on the plan alone", () => {
    const parsed = taskDraftRequestSchema.parse({ stepId: "n2", binding: { planVersion: 3 }, baseRevision: 4, work: envelope() });
    expect(parsed.draft).toEqual({});
    expect(parsed.stage).toBeNull();
    expect(parsed.work?.parts).toHaveLength(6);
    expect(learnerWorkBindingSchema.safeParse({ itemKey: "k", planVersion: 0 }).success).toBe(false);
    expect(learnerWorkBindingSchema.safeParse({ itemVersion: 1, planVersion: 0 }).success).toBe(false);
    expect(taskDraftRequestSchema.safeParse({ ...draft, extra: true }).success).toBe(false);
  });

  it("an answer request without work is unchanged, and with work carries binding and base revision", () => {
    const plain = answerRequestSchema.parse({ stepId: "n5", response: { choiceIndex: 1 }, clientEventId: "evt-1" });
    expect(plain.work).toBeUndefined();
    const withWork = answerRequestSchema.parse({ stepId: "n5", response: {}, clientEventId: "evt-2", work: { binding: { planVersion: 0 }, baseRevision: 2, value: envelope() } });
    expect(withWork.work?.baseRevision).toBe(2);
    expect(learnerWorkSubmissionSchema.safeParse({ binding: { planVersion: 0 }, value: envelope() }).success).toBe(false);
  });

  it("is exported from the client-safe entry", () => {
    expect(client.learnerWorkSchema).toBe(learnerWorkSchema);
    expect(client.classifyLearnerWork).toBe(classifyLearnerWork);
    expect(client.LEARNER_WORK_STATUSES).toEqual(["draft", "submitted", "supported", "independent", "skipped", "unassessed", "conflict"]);
  });
});

describe("classifyLearnerWork", () => {
  const facts = (over: Partial<LearnerWorkVerdictFacts> = {}): LearnerWorkVerdictFacts => ({
    result: "correct",
    masteryDelta: 8,
    practice: null,
    validity: null,
    reasonCode: null,
    hintsUsed: 0,
    priorAttempts: 0,
    answerExposed: false,
    practiceOnly: false,
    disposition: "response",
    ...over,
  });

  it("independent only for a counted, unassisted, first-try success", () => {
    expect(classifyLearnerWork(facts())).toEqual({ status: "independent", countsTowardMastery: true, reasonCode: null });
    expect(classifyLearnerWork(facts({ countsTowardMastery: true, masteryDelta: 0 })).status).toBe("independent");
  });

  it("any help makes a success supported, whatever the client sent", () => {
    expect(classifyLearnerWork(facts({ hintsUsed: 1 }))).toMatchObject({ status: "supported", reasonCode: "hint_used" });
    expect(classifyLearnerWork(facts({ priorAttempts: 1 }))).toMatchObject({ status: "supported", reasonCode: "revised_after_feedback" });
    expect(classifyLearnerWork(facts({ answerExposed: true }))).toMatchObject({ status: "supported", reasonCode: "answer_exposed_by_support" });
    expect(classifyLearnerWork(facts({ practice: "guided", countsTowardMastery: false, reasonCode: "task_support_assistance" }))).toEqual({
      status: "supported",
      countsTowardMastery: false,
      reasonCode: "task_support_assistance",
    });
    expect(classifyLearnerWork(facts({ result: "support", masteryDelta: 2 }))).toEqual({ status: "supported", countsTowardMastery: false, reasonCode: "solve_together" });
  });

  it("a miss or work waiting for review is submitted, never a success", () => {
    expect(classifyLearnerWork(facts({ result: "incorrect", masteryDelta: 0 }))).toEqual({ status: "submitted", countsTowardMastery: false, reasonCode: null });
    expect(classifyLearnerWork(facts({ result: "recorded", masteryDelta: 0, validity: "unscored", reasonCode: "adult_review_pending" }))).toMatchObject({ status: "submitted", countsTowardMastery: false });
  });

  it("anything the runtime did not assess is unassessed and never counts", () => {
    for (const over of [
      { result: "recorded" as const, masteryDelta: 0, validity: "unscored", reasonCode: "scorer_pending" },
      { result: "recorded" as const, masteryDelta: 0, validity: "access_barrier" },
      { result: "accepted" as const, masteryDelta: 0, validity: "inconclusive", reasonCode: "low_confidence" },
      { result: "accepted" as const, masteryDelta: 0 },
      { practiceOnly: true },
      { masteryDelta: 0 },
      { countsTowardMastery: false },
    ]) {
      const out = classifyLearnerWork(facts(over));
      expect(out.status, JSON.stringify(over)).toBe("unassessed");
      expect(out.countsTowardMastery).toBe(false);
      expect(out.reasonCode).toBeTruthy();
    }
  });

  it("a skip and a denied capture never count, even over a correct result", () => {
    expect(classifyLearnerWork(facts({ disposition: "skipped" }))).toEqual({ status: "skipped", countsTowardMastery: false, reasonCode: "learner_skipped" });
    expect(classifyLearnerWork(facts({ result: "accepted", masteryDelta: 0, validity: "unscored", reasonCode: "task_not_attempted" }))).toMatchObject({ status: "skipped", countsTowardMastery: false });
    expect(classifyLearnerWork(facts({ disposition: "capture_denied" }))).toEqual({ status: "unassessed", countsTowardMastery: false, reasonCode: "capture_denied" });
  });

  it("the receipt schema holds identifiers and digests, and refuses anything else", () => {
    const receipt = {
      contractVersion: LEARNER_WORK_CONTRACT_VERSION,
      status: "draft",
      lessonSessionId: UUID_A,
      stepId: "n5",
      binding: { itemKey: null, itemVersion: null, planVersion: 0 },
      revision: 3,
      workDigest: `sha256:${DIGEST}`,
      stimulus: { revision: 1, digest: `sha256:${DIGEST}`, confirmed: true },
      attemptKey: null,
      revisedFrom: { attemptKey: "evt-1", revision: 2, workDigest: null },
      countsTowardMastery: false,
      reasonCode: null,
      recordedAt: "2026-01-01T00:00:00.000Z",
    };
    expect(learnerWorkReceiptSchema.safeParse(receipt).success).toBe(true);
    expect(learnerWorkReceiptSchema.safeParse({ ...receipt, text: "12 - 5 = 7" }).success).toBe(false);
    expect(learnerWorkReceiptSchema.safeParse({ ...receipt, status: "mastered" }).success).toBe(false);
    expect([...LEARNER_WORK_STATUSES].sort()).toEqual(["conflict", "draft", "independent", "skipped", "submitted", "supported", "unassessed"]);
  });
});
