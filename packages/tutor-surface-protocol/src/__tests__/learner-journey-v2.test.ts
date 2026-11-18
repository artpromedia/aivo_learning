import { describe, expect, it } from "vitest";
import {
  CompletionReceiptSchema,
  CompletionReceiptV2Schema,
  FIXTURE_ALTERNATIVE_INPUT_AND_OFFLINE_PENDING,
  FIXTURE_DISCOVERY_HOLD_AWAITING_ADULT,
  FIXTURE_DISCOVERY_PAUSED_RESUMABLE,
  FIXTURE_DURABLE_REPLAY_IDS,
  FIXTURE_PLAN_DAY_COMPLETED_WITH_ENRICHMENT,
  FIXTURE_PLAN_PARTIALLY_KNOWN,
  FIXTURE_PLAN_REST_DAY,
  FIXTURE_PLAN_UNAVAILABLE,
  FIXTURE_RECEIPT_DELAYED_PENDING,
  FIXTURE_RECEIPT_PRACTICE_ONLY_ASSISTED,
  FIXTURE_RECEIPT_QUALIFYING_MASTERY,
  FIXTURE_RECEIPT_SUBCRITERION_PROGRESS_20_TO_21,
  FIXTURE_TWO_SAME_TUTOR_TASKS,
  FIXTURE_UNCERTAIN_INK_RECOURSE,
  ResolvedItemAccessPolicySchema,
  ScratchPadAttemptReceiptSchema,
  StageCommandSchema,
  TodayTasksV2Schema,
  TodayTasksVMSchema,
  deriveCompletionId,
  deriveRetentionReplayOpId,
  deriveTaskActivationCommandId,
  deriveTaskOccurrenceId,
  mapEvidenceOutcomeToV1MasteryStatus,
  parseTodayTasksNegotiated,
  projectCompletionReceiptV2ToV1,
  projectTodayTasksV2ToV1,
  sanitizeLearnerJourneyTelemetry,
} from "../index.js";

describe("G1-G9 learner journey protocol v2, v1 compatibility, and telemetry rules", () => {
  it("projects all Today v2 fixtures cleanly into strict Today v1 payloads for older clients", () => {
    const v2Fixtures = [
      FIXTURE_DISCOVERY_HOLD_AWAITING_ADULT,
      FIXTURE_DISCOVERY_PAUSED_RESUMABLE,
      FIXTURE_PLAN_UNAVAILABLE,
      FIXTURE_PLAN_PARTIALLY_KNOWN,
      FIXTURE_PLAN_REST_DAY,
      FIXTURE_TWO_SAME_TUTOR_TASKS,
      FIXTURE_PLAN_DAY_COMPLETED_WITH_ENRICHMENT,
      FIXTURE_ALTERNATIVE_INPUT_AND_OFFLINE_PENDING,
    ];
    for (const fixture of v2Fixtures) {
      expect(TodayTasksV2Schema.safeParse(fixture).success).toBe(true);
      expect(parseTodayTasksNegotiated(fixture)?.schemaVersion).toBe(2);
      const projectedV1 = projectTodayTasksV2ToV1(fixture);
      expect(TodayTasksVMSchema.parse(projectedV1)).toEqual(projectedV1);
      expect(parseTodayTasksNegotiated(projectedV1)?.schemaVersion).toBe(1);
    }
  });

  it("derives deterministic occurrence, activation, completion, and retention replay IDs bound to tenant & learner", () => {
    const occA = deriveTaskOccurrenceId({
      tenantId: "tenant-1",
      learnerId: "learner-1",
      planId: "plan-1",
      slotKey: "build:1",
      targetKey: "ccss-math.3.NF.A.3a",
      versionKey: "v2",
    });
    const occSame = deriveTaskOccurrenceId({
      tenantId: "tenant-1",
      learnerId: "learner-1",
      planId: "plan-1",
      slotKey: "build:1",
      targetKey: "ccss-math.3.NF.A.3a",
      versionKey: "v2",
    });
    const occOtherLearner = deriveTaskOccurrenceId({
      tenantId: "tenant-1",
      learnerId: "learner-2",
      planId: "plan-1",
      slotKey: "build:1",
      targetKey: "ccss-math.3.NF.A.3a",
      versionKey: "v2",
    });
    expect(occA).toBe(occSame);
    expect(occA).not.toBe(occOtherLearner);

    const cmd1 = deriveTaskActivationCommandId({
      tenantId: "tenant-1",
      learnerId: "learner-1",
      occurrenceId: occA,
      attemptOrdinal: 1,
    });
    const cmd2 = deriveTaskActivationCommandId({
      tenantId: "tenant-1",
      learnerId: "learner-1",
      occurrenceId: occA,
      attemptOrdinal: 2,
    });
    expect(cmd1).not.toBe(cmd2);

    const retOp1 = deriveRetentionReplayOpId({
      tenantId: "tenant-1",
      learnerId: "learner-1",
      checkId: "chk-1",
      attempt: 1,
      choiceId: "c0",
    });
    const retOpConflict = deriveRetentionReplayOpId({
      tenantId: "tenant-1",
      learnerId: "learner-1",
      checkId: "chk-1",
      attempt: 1,
      choiceId: "c1",
    });
    expect(retOp1).not.toBe(retOpConflict);
    expect(FIXTURE_DURABLE_REPLAY_IDS.completionId).toBe(
      deriveCompletionId("tenant-synth-01", "learner-synth-01", "sess-nova-fractions-01"),
    );
  });

  it("maps governed G3 evidence outcomes accurately and prevents 20->21 sub-criterion mastery inflation", () => {
    expect(FIXTURE_RECEIPT_SUBCRITERION_PROGRESS_20_TO_21.evidenceOutcome).toBe("progress");
    expect(FIXTURE_RECEIPT_SUBCRITERION_PROGRESS_20_TO_21.masteryStatus).toBe("practice-completed");
    expect(FIXTURE_RECEIPT_SUBCRITERION_PROGRESS_20_TO_21.masteryCardEligible).toBe(false);
    expect(FIXTURE_RECEIPT_SUBCRITERION_PROGRESS_20_TO_21.effortEligible).toBe(true);

    expect(FIXTURE_RECEIPT_QUALIFYING_MASTERY.masteryStatus).toBe("mastered");
    expect(FIXTURE_RECEIPT_QUALIFYING_MASTERY.masteryCardEligible).toBe(true);

    expect(FIXTURE_RECEIPT_PRACTICE_ONLY_ASSISTED.evidenceOutcome).toBe("supported_practice");
    expect(FIXTURE_RECEIPT_PRACTICE_ONLY_ASSISTED.masteryCardEligible).toBe(false);

    expect(FIXTURE_RECEIPT_DELAYED_PENDING.receipt.masteryStatus).toBe("pending");
    expect(mapEvidenceOutcomeToV1MasteryStatus("retained_learning")).toBe("practice-completed");
    expect(mapEvidenceOutcomeToV1MasteryStatus("mastered")).toBe("mastered");
    expect(mapEvidenceOutcomeToV1MasteryStatus("pending_evidence")).toBe("pending");

    for (const receiptV2 of [
      FIXTURE_RECEIPT_QUALIFYING_MASTERY,
      FIXTURE_RECEIPT_SUBCRITERION_PROGRESS_20_TO_21,
      FIXTURE_RECEIPT_PRACTICE_ONLY_ASSISTED,
    ]) {
      expect(CompletionReceiptV2Schema.safeParse(receiptV2).success).toBe(true);
      const v1 = projectCompletionReceiptV2ToV1(receiptV2);
      expect(CompletionReceiptSchema.parse(v1)).toEqual(v1);
    }
  });

  it("accepts pen inputMode on StageCommand and validates G6/G7 access & scratch-pad contracts", () => {
    const cmd = StageCommandSchema.parse({
      commandId: "cmd-pen-1",
      ref: { sessionId: "sess-1", problemId: "prob-1", revision: 1 },
      authority: { planVersion: 1, hintsUsed: 0, inputMode: "pen" },
      payload: {
        kind: "attempt",
        response: {
          kind: "ink-ref",
          surfaceId: "ink-1",
          attemptId: "att-1",
          digest: "a".repeat(64),
        },
      },
    });
    expect(cmd.authority?.inputMode).toBe("pen");

    expect(FIXTURE_UNCERTAIN_INK_RECOURSE.marksWrong).toBe(false);
    expect(FIXTURE_UNCERTAIN_INK_RECOURSE.draftRetained).toBe(true);

    expect(
      ScratchPadAttemptReceiptSchema.safeParse({
        version: "scratch-pad-attempt-receipt@v1",
        scratchPadSessionId: "sp-1",
        artifactId: "art-1",
        artifactRevision: 2,
        lessonSessionId: "sess-1",
        stepId: "step-1",
        operationId: "op-1",
        scoringConstruct: "math_expression",
        resolutionMode: "recognized_confident",
        interpretedValue: "3/4",
        digest: "b".repeat(64),
      }).success,
    ).toBe(true);

    expect(
      ResolvedItemAccessPolicySchema.safeParse({
        itemId: "item-1",
        construct: "reading_decoding",
        supportedModes: ["tap", "switch", "aac"],
        preferredMode: "switch",
        readAloudMode: "construct_restricted",
        audioOff: false,
        relaxablePacing: true,
        reducedMotion: true,
        accommodationTreatment: "construct_preserving",
        equivalentApprovedOptionAvailable: true,
        hardwareCertification: {
          pen: "device-proof-pending",
          voice: "device-proof-pending",
          switch: "certified",
          aac: "certified",
        },
      }).success,
    ).toBe(true);
  });

  it("enforces telemetry admissibility and rejects PII, text answers, ink, audio, and clinical notes", () => {
    const valid = sanitizeLearnerJourneyTelemetry({
      schema: 2,
      surface: "ios-tablet",
      runtime: "today-v2",
      eventKind: "task_activated",
      occurrenceId: FIXTURE_DURABLE_REPLAY_IDS.occurrenceId,
      commandId: FIXTURE_DURABLE_REPLAY_IDS.activationCommandId,
      deviceClass: "tablet",
      network: "online",
      inputMode: "switch",
      result: "ok",
      elapsedMs: 124,
    });
    expect(valid?.elapsedMs).toBe(120);

    for (const forbidden of [
      { answerText: "my secret answer" },
      { strokes: [{ x: 1, y: 2 }] },
      { audioBase64: "AAAA" },
      { clinicalNotes: "IEP note" },
      { learnerName: "Ada" },
      { transcript: "hello" },
    ]) {
      expect(
        sanitizeLearnerJourneyTelemetry({
          schema: 2,
          surface: "next-web",
          runtime: "lesson-shell",
          eventKind: "step_submitted",
          deviceClass: "desktop",
          network: "online",
          result: "ok",
          elapsedMs: 100,
          ...forbidden,
        }),
      ).toBeNull();
    }
  });
});
