/**
 * k-lesson/1 learner work: the kindergarten answer, draft and receipt
 * extension. The route behaviour (authorization, attempt keys, drafts,
 * mastery) is tested against Postgres in tutor-svc
 * (`tests/c13-k-learner-work.test.ts`); this file pins the contract the
 * service and both clients import.
 */
import { describe, it, expect } from "vitest";
import {
  K_LESSON_WORK_CONTRACT,
  K_OBSERVATION_LEVELS,
  K_RESPONSE_MODES,
  kAnswerWorkSchema,
  kDispositionOf,
  kDraftWorkSchema,
  kEvidenceKind,
  kLearnerWorkValue,
  kStepWorkReceiptSchema,
  type KStepWorkReceipt,
} from "../src/k-lesson-work.js";
import { LEARNER_WORK_CONTRACT_VERSION, learnerWorkSchema, type LearnerWorkStatus } from "../src/learner-work.js";
import * as client from "../src/client.js";

const DIGEST = "a".repeat(64);
const INK = { kind: "ink", scratchPadSessionId: "pad-1", artifactId: "art-1", artifactRevision: 1 } as const;
const VOICE = { kind: "voice", attemptId: "11111111-1111-4111-8111-111111111111", digest: DIGEST } as const;
const PHOTO = { kind: "photo", artifactId: "22222222-2222-4222-8222-222222222222" } as const;
const CONFIRMED = { status: "confirmed", text: null } as const;
const key = "k-attempt-1";

const receipt = (status: LearnerWorkStatus, over: Partial<KStepWorkReceipt> = {}, counts = false): KStepWorkReceipt => ({
  contract: K_LESSON_WORK_CONTRACT,
  work: {
    contractVersion: LEARNER_WORK_CONTRACT_VERSION,
    status,
    lessonSessionId: "s1",
    stepId: "seg-1:act-1",
    binding: { itemKey: "act-1", itemVersion: 1, planVersion: 1 },
    revision: 0,
    workDigest: `sha256:${DIGEST}`,
    stimulus: null,
    attemptKey: key,
    revisedFrom: null,
    countsTowardMastery: counts,
    reasonCode: null,
    recordedAt: "2026-11-24T00:00:00.000Z",
  },
  attemptNo: 1,
  responseMode: "choice",
  disposition: "response",
  artifact: null,
  observation: null,
  captureDenied: null,
  review: "none",
  retryAvailable: false,
  ...over,
});

describe("k-lesson/1 learner work", () => {
  it("has one response-mode vocabulary: the original responses, the six the K screens asked for, and the access failure", () => {
    expect([...K_RESPONSE_MODES]).toEqual(["choice", "placements", "touch", "symbol", "ink", "voice", "photo", "observation", "defer", "capture_denied"]);
    expect([...K_OBSERVATION_LEVELS]).toEqual(["independent", "prompted", "partner_assisted", "not_observed"]);
    // The clients read it from the client-safe entry point.
    expect(client.kAnswerWorkSchema).toBe(kAnswerWorkSchema);
    expect(client.kEvidenceKind).toBe(kEvidenceKind);
  });

  it("accepts each mode with exactly the fields it needs", () => {
    const ok = [
      { responseMode: "choice" },
      { responseMode: "placements" },
      { responseMode: "touch" },
      { responseMode: "symbol" },
      { responseMode: "symbol", symbolIds: ["sym-dog", "sym-run"] },
      { responseMode: "ink", artifactRef: INK, interpretation: CONFIRMED },
      { responseMode: "voice", artifactRef: VOICE, interpretation: CONFIRMED },
      { responseMode: "photo", artifactRef: PHOTO, interpretation: { status: "unconfirmed", text: null } },
      { responseMode: "observation", observation: { level: "prompted" } },
      { responseMode: "defer" },
      { responseMode: "capture_denied", captureDenied: { mode: "voice", reason: "permission_denied" } },
    ];
    for (const fields of ok) expect(kAnswerWorkSchema.safeParse({ attemptKey: key, ...fields }).success, JSON.stringify(fields)).toBe(true);
    const bad = [
      { responseMode: "ink" },
      { responseMode: "ink", artifactRef: INK },
      { responseMode: "ink", artifactRef: VOICE, interpretation: CONFIRMED },
      { responseMode: "ink", artifactRef: INK, interpretation: { status: "confirmed", text: "a cat" } },
      { responseMode: "choice", artifactRef: INK, interpretation: CONFIRMED },
      { responseMode: "defer", interpretation: CONFIRMED },
      { responseMode: "choice", symbolIds: ["sym-dog"] },
      { responseMode: "observation" },
      { responseMode: "defer", observation: { level: "prompted" } },
      { responseMode: "observation", observation: { level: "mastered" } },
      { responseMode: "capture_denied" },
      { responseMode: "capture_denied", captureDenied: { mode: "voice", reason: "did_not_feel_like_it" } },
      { responseMode: "telepathy" },
    ];
    for (const fields of bad) expect(kAnswerWorkSchema.safeParse({ attemptKey: key, ...fields }).success, JSON.stringify(fields)).toBe(false);
    // An attempt key is required, and carries no ':' (it shares the speech attempt key's rule).
    expect(kAnswerWorkSchema.safeParse({ responseMode: "defer" }).success).toBe(false);
    expect(kAnswerWorkSchema.safeParse({ attemptKey: "a:b", responseMode: "defer" }).success).toBe(false);
  });

  it("has no field raw media can ride in", () => {
    const smuggled = [
      { responseMode: "ink", artifactRef: INK, interpretation: CONFIRMED, strokes: [[0, 0]] },
      { responseMode: "ink", artifactRef: { ...INK, svg: "<svg/>" }, interpretation: CONFIRMED },
      { responseMode: "voice", artifactRef: { ...VOICE, audioBase64: "AAAA" }, interpretation: CONFIRMED },
      { responseMode: "photo", artifactRef: { ...PHOTO, contentBase64: "AAAA" }, interpretation: CONFIRMED },
      { responseMode: "observation", observation: { level: "prompted", note: "said it twice" } },
    ];
    for (const fields of smuggled) {
      expect(kAnswerWorkSchema.safeParse({ attemptKey: key, ...fields }).success, JSON.stringify(fields)).toBe(false);
      expect(kDraftWorkSchema.safeParse({ baseRevision: 0, ...fields }).success, JSON.stringify(fields)).toBe(false);
    }
  });

  it("a draft needs a base revision and may hold a capture nobody has confirmed yet", () => {
    expect(kDraftWorkSchema.safeParse({ baseRevision: 0, responseMode: "ink", artifactRef: INK }).success).toBe(true);
    expect(kDraftWorkSchema.safeParse({ baseRevision: 3, responseMode: "voice", artifactRef: VOICE, interpretation: { status: "unconfirmed", text: null } }).success).toBe(true);
    expect(kDraftWorkSchema.safeParse({ responseMode: "ink", artifactRef: INK }).success).toBe(false);
    expect(kDraftWorkSchema.safeParse({ baseRevision: 0, attemptKey: key, responseMode: "defer" }).success).toBe(false);
  });

  it("maps every mode onto the learner-work/v1 envelope and dispositions; it defines no second one", () => {
    expect(kDispositionOf("defer")).toBe("skipped");
    expect(kDispositionOf("capture_denied")).toBe("capture_denied");
    for (const mode of ["choice", "placements", "touch", "symbol", "ink", "voice", "photo", "observation"] as const) expect(kDispositionOf(mode)).toBe("response");
    const ink = kLearnerWorkValue({ responseMode: "ink", artifactRef: INK, interpretation: CONFIRMED })!;
    expect(ink.parts).toEqual([{ kind: "artifact", id: "response", ref: INK, interpretation: CONFIRMED }]);
    // A capture saved without a confirmation is unconfirmed, never assumed confirmed.
    expect(kLearnerWorkValue({ responseMode: "voice", artifactRef: VOICE })!.parts[0]).toMatchObject({ interpretation: { status: "unconfirmed", text: null } });
    expect(kLearnerWorkValue({ responseMode: "symbol", symbolIds: ["sym-dog"] })!.parts).toEqual([{ kind: "selection", id: "response", surfaceId: "symbols", ids: ["sym-dog"] }]);
    const denied = kLearnerWorkValue({ responseMode: "capture_denied", captureDenied: { mode: "ink", reason: "unavailable" } })!;
    expect(denied.disposition).toBe("capture_denied");
    expect(denied.parts).toEqual([{ kind: "capture_denied", id: "capture", mode: "ink", reason: "unavailable" }]);
    expect(kLearnerWorkValue({ responseMode: "defer" })).toMatchObject({ disposition: "skipped", parts: [] });
    for (const mode of ["choice", "placements", "touch", "symbol"] as const) expect(kLearnerWorkValue({ responseMode: mode })).toBeNull();
    for (const value of [ink, denied, kLearnerWorkValue({ responseMode: "observation" })!]) expect(learnerWorkSchema.safeParse(value).success).toBe(true);
  });

  it("tells reviewable work, supported work and independent evidence apart from the receipt alone", () => {
    expect(kEvidenceKind(receipt("independent", {}, true))).toBe("independent");
    // A status alone is not credit: an uncounted record is never independent evidence.
    expect(kEvidenceKind(receipt("independent"))).toBe("none");
    expect(kEvidenceKind(receipt("supported", { observation: { level: "independent", observedByRole: "PARENT" } }))).toBe("supported");
    expect(kEvidenceKind(receipt("unassessed", { responseMode: "ink", artifact: { kind: "ink", interpretation: "confirmed" }, review: "available" }))).toBe("reviewable");
    expect(kEvidenceKind(receipt("submitted", { review: "pending" }))).toBe("reviewable");
    expect(kEvidenceKind(receipt("skipped", { responseMode: "defer", disposition: "skipped", retryAvailable: true }))).toBe("none");
    expect(kEvidenceKind(receipt("unassessed", { responseMode: "capture_denied", disposition: "capture_denied", captureDenied: { mode: "voice", reason: "no_consent" }, retryAvailable: true }))).toBe("none");
    expect(kEvidenceKind(receipt("draft", { attemptNo: null, retryAvailable: true }))).toBe("none");
    expect(kEvidenceKind(receipt("submitted"))).toBe("none");
    // The receipt is strict and names no artifact.
    expect(kStepWorkReceiptSchema.safeParse(receipt("unassessed", { artifact: { kind: "ink", interpretation: "confirmed" }, review: "available" })).success).toBe(true);
    expect(kStepWorkReceiptSchema.safeParse({ ...receipt("unassessed"), artifactRef: INK }).success).toBe(false);
    expect(kStepWorkReceiptSchema.safeParse({ ...receipt("unassessed"), artifact: { kind: "ink", interpretation: "confirmed", artifactId: "art-1" } }).success).toBe(false);
  });
});
