import { describe, expect, it } from "vitest";
import {
  D11_ACTIVITY_KINDS,
  D11_EVIDENCE_MAP,
  TEACHING_EVIDENCE_KINDS,
  classifyTeachingOutcome,
  type D11ActivityKind,
} from "../src/teaching/evidence.js";

describe("D11 evidence map", () => {
  it("maps all seven D11 activity kinds and uses each runtime evidence kind", () => {
    expect(Object.keys(D11_EVIDENCE_MAP)).toEqual(D11_ACTIVITY_KINDS);
    const mappedEvidence = new Set(
      Object.values(D11_EVIDENCE_MAP)
        .map((entry) => entry.evidenceKind)
        .filter((kind): kind is NonNullable<typeof kind> => kind !== null),
    );
    for (const evidenceKind of TEACHING_EVIDENCE_KINDS) {
      expect(mappedEvidence.has(evidenceKind)).toBe(true);
    }
  });

  it("marks only independent assessment as mastery eligible", () => {
    expect(
      D11_ACTIVITY_KINDS.filter((kind) => D11_EVIDENCE_MAP[kind].masteryEligible),
    ).toEqual(["independent_assessment"]);
  });

  it("agrees with the runtime classifier for each row that is an outcome kind", () => {
    const examples = {
      instructional_exposure: {
        step: { kind: "teach", stage: "learn", purpose: "teaching" },
        outcome: { result: "accepted", attempts: 0, hintsUsed: 0, practice: null, masteryDelta: 0 },
      },
      participation: {
        step: { kind: "reflect", stage: "reflect", purpose: "reflection" },
        outcome: { result: "recorded", attempts: 1, hintsUsed: 0, practice: null, masteryDelta: 0 },
      },
      guided_practice: {
        step: { kind: "mcq", stage: "guided", purpose: "practice" },
        outcome: { result: "correct", attempts: 1, hintsUsed: 0, practice: null, masteryDelta: 1 },
      },
      supported_practice: {
        step: { kind: "mcq", stage: "practice", purpose: "practice" },
        outcome: { result: "incorrect", attempts: 2, hintsUsed: 1, practice: null, masteryDelta: 0 },
      },
      independent_assessment: {
        step: { kind: "mcq", stage: "practice", purpose: "independent_check" },
        outcome: { result: "correct", attempts: 1, hintsUsed: 0, practice: null, masteryDelta: 1 },
      },
    } as const;

    for (const kind of Object.keys(examples) as Array<keyof typeof examples>) {
      const actual = classifyTeachingOutcome(examples[kind].step, examples[kind].outcome);
      const mapped = D11_EVIDENCE_MAP[kind];
      expect(actual).toEqual({
        kind: mapped.evidenceKind,
        masteryEligible: mapped.masteryEligible,
      });
    }
  });

  it("keeps exploration and confirmed response as non-outcome/precondition rows", () => {
    const nullEvidenceRows = D11_ACTIVITY_KINDS.filter(
      (kind): kind is Extract<D11ActivityKind, "exploration" | "confirmed_response"> =>
        D11_EVIDENCE_MAP[kind].evidenceKind === null,
    );
    expect(nullEvidenceRows).toEqual(["exploration", "confirmed_response"]);
    expect(nullEvidenceRows.every((kind) => D11_EVIDENCE_MAP[kind].evidenceKind === null)).toBe(true);
  });
});
