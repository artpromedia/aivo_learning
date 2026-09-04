import { describe, expect, it } from "vitest";
import {
  LEARNER_MISCONCEPTION_HYPOTHESIS_STATUSES,
  MISCONCEPTION_EVIDENCE_SPECIFICITIES,
  learnerMisconceptionEvidence,
  learnerMisconceptionHypotheses,
  learnerMisconceptionHypothesisEvents,
} from "../schema/adaptive.js";

describe("learner misconception hypothesis schema (Day-One Workstream 4)", () => {
  it("exposes the three tables", () => {
    expect(learnerMisconceptionHypotheses).toBeDefined();
    expect(learnerMisconceptionEvidence).toBeDefined();
    expect(learnerMisconceptionHypothesisEvents).toBeDefined();
  });

  it("closed status vocabulary matches @aivo/aivo-intelligence-contracts' LearnerMisconceptionHypothesis shape", () => {
    expect(LEARNER_MISCONCEPTION_HYPOTHESIS_STATUSES).toEqual([
      "considered",
      "suspected",
      "supported-by-evidence",
      "refuted",
      "remediation-active",
      "resolved",
      "recurring",
    ]);
  });

  it("closed evidence-specificity vocabulary", () => {
    expect(MISCONCEPTION_EVIDENCE_SPECIFICITIES).toEqual(["low", "medium", "high"]);
  });

  it("learner_misconception_hypotheses carries every contract field (snake_case columns)", () => {
    const columns = Object.keys(learnerMisconceptionHypotheses);
    for (const col of [
      "id",
      "tenantId",
      "learnerId",
      "subjectId",
      "skillId",
      "standardRefs",
      "misconceptionId",
      "status",
      "confidence",
      "calibrationVersion",
      "supportingEvidenceIds",
      "contradictingEvidenceIds",
      "firstObservedAt",
      "lastObservedAt",
      "detectorVersions",
      "reasonCodes",
      "remediationRecipeId",
      "remediationVersion",
      "verificationDueAt",
      "resolutionEvidenceIds",
      "resolvedAt",
      "observedStateVersion",
      "createdAt",
      "updatedAt",
    ]) {
      expect(columns).toContain(col);
    }
  });

  it("learner_misconception_evidence carries the detector ingestion fields", () => {
    const columns = Object.keys(learnerMisconceptionEvidence);
    for (const col of [
      "id",
      "tenantId",
      "learnerId",
      "hypothesisId",
      "misconceptionId",
      "skillId",
      "evidenceId",
      "sessionId",
      "sourceService",
      "reasonCode",
      "detectorVersion",
      "specificity",
      "isContradiction",
      "isAccessBarrier",
      "acceptedAsEvidence",
      "observedAt",
    ]) {
      expect(columns).toContain(col);
    }
  });

  it("learner_misconception_hypothesis_events carries the transition audit fields", () => {
    const columns = Object.keys(learnerMisconceptionHypothesisEvents);
    for (const col of [
      "id",
      "tenantId",
      "learnerId",
      "hypothesisId",
      "fromStatus",
      "toStatus",
      "reasonCodes",
      "evidenceIds",
      "detectorVersion",
      "occurredAt",
    ]) {
      expect(columns).toContain(col);
    }
  });
});
