/**
 * CC-08: the stage runtime submits observations, never mastery.
 *
 * The payload builder is shared by web and mobile (mobile reuses it via the
 * `@/lib` alias). Pins: no mastery/scaffold/accommodation field can exist on
 * the payload (by type AND by runtime shape), the hash is the contract's
 * canonical digest (so the server verifies it), duplicates and impossible
 * per-beat times are bounded before sending, response keys never carry free
 * text, and the attempt id is well-formed and unique.
 */
import { describe, expect, it } from "vitest";
import {
  CLIENT_MASTERY_FORBIDDEN_KEYS,
  computeObservationEvidenceHash,
} from "@aivo/aivo-intelligence-contracts";
import { lessonCompletionObservationSchema } from "@aivo/aivo-intelligence-contracts/schema";
import {
  buildCompletionObservationPayload,
  buildCompletionRequestBody,
  legacyStatsFromCaptures,
  newAttemptId,
  responseKeyOf,
  responseKindOf,
  type CapturedBeat,
} from "../completionObservation";

const CAPTURES: CapturedBeat[] = [
  { beatId: "check-1", responseKind: "choice", responseKey: "b", correct: true, responseMs: 8_200, capturedAt: "2026-03-01T10:04:10.000Z" },
  { beatId: "check-2", responseKind: "math", responseKey: "3/4", correct: false, responseMs: 14_900, capturedAt: "2026-03-01T10:09:40.000Z" },
  { beatId: "teach-1", responseKind: "voice", responseMs: 2_000, capturedAt: "2026-03-01T10:02:00.000Z" },
];

function build(overrides: Partial<Parameters<typeof buildCompletionObservationPayload>[0]> = {}) {
  return buildCompletionObservationPayload({
    sessionId: "11111111-1111-4111-8111-111111111111",
    attemptId: "attempt-0f0f0f0f-0f0f-0f0f-0f0f-0f0f0f0f0f0f",
    contentVersion: `cv1:${"a".repeat(64)}`,
    curriculumVersionId: null,
    startedAt: "2026-03-01T10:00:00.000Z",
    completedAt: "2026-03-01T10:12:30.000Z",
    activeMs: 600_000,
    captures: CAPTURES,
    ...overrides,
  });
}

describe("buildCompletionObservationPayload", () => {
  it("produces a contract-valid payload with the canonical evidence hash and no mastery field", () => {
    const payload = build();
    expect(lessonCompletionObservationSchema.safeParse(payload).success).toBe(true);
    expect(payload.evidenceHash).toBe(computeObservationEvidenceHash(payload));
    for (const key of CLIENT_MASTERY_FORBIDDEN_KEYS) {
      expect(Object.prototype.hasOwnProperty.call(payload, key)).toBe(false);
    }
    expect(payload.contractVersion).toBe("2");
    expect(payload.observations.map((o) => o.itemId)).toEqual(["check-1", "check-2", "teach-1"]);
    // Ungraded process evidence carries no `correct` claim at all.
    expect("correct" in payload.observations[2]!).toBe(false);
  });

  it("de-duplicates replayed captures and bounds impossible per-beat times / active time", () => {
    const payload = build({
      captures: [...CAPTURES, { ...CAPTURES[0]! }, { ...CAPTURES[1]!, responseMs: 99_999_999_999 }],
      activeMs: 99_999_999,
    });
    expect(payload.observations.length).toBe(3);
    expect(payload.observations.every((o) => o.responseMs <= 6 * 60 * 60 * 1000)).toBe(true);
    // activeMs never exceeds the wall-clock span (12m30s).
    expect(payload.timings.activeMs).toBe(750_000);
    expect(lessonCompletionObservationSchema.safeParse(payload).success).toBe(true);
  });

  it("changes the hash when any observation changes (tamper evidence)", () => {
    const a = build();
    const b = build({ captures: CAPTURES.map((c, i) => (i === 1 ? { ...c, correct: true } : c)) });
    expect(a.evidenceHash).not.toBe(b.evidenceHash);
  });

  it("response keys carry answer identity only — never free text or transcripts", () => {
    expect(responseKeyOf({ kind: "choice", choiceId: "b" })).toBe("b");
    expect(responseKeyOf({ kind: "math", value: 42 })).toBe("42");
    expect(responseKeyOf({ kind: "free_text", value: "my essay about frogs" })).toBeUndefined();
    expect(responseKeyOf({ kind: "voice", value: "transcript" })).toBeUndefined();
    expect(responseKindOf("choice")).toBe("choice");
    expect(responseKindOf("weird")).toBe("none");
  });

  it("the request body never carries client correctness counts next to an observation (CC-08 P0)", () => {
    const observation = build();
    const body = buildCompletionRequestBody(
      { beatsCompleted: 3, beatsTotal: 3, correctAnswers: 100, attemptedAnswers: 100 },
      observation,
    );
    expect(body).not.toHaveProperty("correctAnswers");
    expect(body).not.toHaveProperty("attemptedAnswers");
    expect(body.beatsCompleted).toBe(3);
    expect(body.contractVersion).toBe("2");
    expect(body.evidenceHash).toBe(observation.evidenceHash);
    for (const key of ["masteryUpdates", "masteryScore", "masteryLevels", "masteryAfter"]) {
      expect(body).not.toHaveProperty(key);
    }
    // Without an observation (pre-contract session) the deprecated counts still travel — XP only.
    const legacy = buildCompletionRequestBody({ beatsCompleted: 3, beatsTotal: 3, correctAnswers: 2, attemptedAnswers: 3 });
    expect(legacy).toEqual({ beatsCompleted: 3, beatsTotal: 3, correctAnswers: 2, attemptedAnswers: 3 });
  });

  it("attempt ids are well-formed and unique; legacy stats derive from the same captures", () => {
    const ids = new Set(Array.from({ length: 50 }, () => newAttemptId()));
    expect(ids.size).toBe(50);
    for (const id of ids) expect(id).toMatch(/^attempt-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(legacyStatsFromCaptures(CAPTURES)).toEqual({ correctAnswers: 1, attemptedAnswers: 2 });
  });
});
