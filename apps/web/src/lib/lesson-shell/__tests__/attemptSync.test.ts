/**
 * D01 §1 — the pure evidence → state → presentation mapping behind the
 * lesson evidence sync card (contract C04). Every claim traces to a server
 * field; nothing renders success from a click.
 */
import { describe, expect, it } from "vitest";
import {
  answerFailureCode,
  answerFailureRetryable,
  attemptSyncDiagnostic,
  attemptSyncFromFailure,
  attemptSyncFromVerdict,
  attemptSyncPresentation,
  canSeeInfrastructureDiagnostics,
} from "../attemptSync";

const ATTEMPT = { attemptKey: "k-1", stepId: "n5", retries: 0 };
const receipt = (eventType: string) => ({ receiptId: "row-1", stepId: "n5", attemptKey: "k-1", eventType, recordedAt: "2026-09-22T00:00:00.000Z" });

describe("attemptSyncFromVerdict", () => {
  it("is null without a receipt: a verdict alone proves nothing about durability", () => {
    expect(attemptSyncFromVerdict({ result: "correct", masteryDelta: 8, advance: true }, ATTEMPT)).toBeNull();
    expect(attemptSyncFromVerdict({ result: "correct", masteryDelta: 8, advance: true, receipt: null }, ATTEMPT)).toBeNull();
    expect(attemptSyncFromVerdict({ result: "correct", masteryDelta: 8, advance: true, receipt: { ...receipt("answer_correct"), receiptId: "" } }, ATTEMPT)).toBeNull();
  });

  it("credits mastery only from result=correct + eventType=answer_correct + masteryDelta>0", () => {
    const credited = attemptSyncFromVerdict({ result: "correct", masteryDelta: 8, advance: true, receipt: receipt("answer_correct") }, ATTEMPT);
    expect(credited).toMatchObject({ phase: "committed", credited: true, receiptId: "row-1", replayed: false, advance: true });
    expect(attemptSyncFromVerdict({ result: "correct", masteryDelta: 0, advance: true, receipt: receipt("answer_correct") }, ATTEMPT)).toMatchObject({ credited: false });
    expect(attemptSyncFromVerdict({ result: "correct", masteryDelta: 8, advance: true, receipt: receipt("scaffold_applied") }, ATTEMPT)).toMatchObject({ credited: false });
    expect(attemptSyncFromVerdict({ result: "support", masteryDelta: 4, advance: true, receipt: receipt("answer_correct") }, ATTEMPT)).toMatchObject({ credited: false });
    expect(attemptSyncFromVerdict({ result: "incorrect", masteryDelta: 0, advance: false, receipt: receipt("answer_incorrect") }, ATTEMPT)).toMatchObject({ credited: false, advance: false });
  });

  it("carries the server's replayed flag verbatim", () => {
    expect(attemptSyncFromVerdict({ result: "correct", masteryDelta: 8, advance: true, replayed: true, receipt: receipt("answer_correct") }, ATTEMPT)).toMatchObject({ replayed: true });
  });
});

describe("attemptSyncFromFailure", () => {
  it("offline → awaiting; online → failed; the attempt key is kept for the same-key retry", () => {
    const err = { code: "NETWORK", message: "Network error" };
    expect(attemptSyncFromFailure(err, { ...ATTEMPT, online: false, savedOnDevice: true })).toMatchObject({ phase: "awaiting", attemptKey: "k-1", code: "NETWORK", savedOnDevice: true });
    expect(attemptSyncFromFailure(err, { ...ATTEMPT, online: true, savedOnDevice: true })).toMatchObject({ phase: "failed", attemptKey: "k-1", code: "NETWORK", retryable: true });
  });

  it("reads the server's own code and retryability from the body", () => {
    const notSaved = { code: "SVC_500", message: "answer_not_saved", details: { error: "answer_not_saved", retryable: true } };
    expect(answerFailureCode(notSaved)).toBe("answer_not_saved");
    expect(answerFailureRetryable(notSaved)).toBe(true);
    const collision = { code: "SVC_409", message: "attempt_key_collision", details: { error: "attempt_key_collision", retryable: false } };
    expect(answerFailureRetryable(collision)).toBe(false);
    expect(answerFailureRetryable({ code: "SVC_404", message: "x" })).toBe(false);
    expect(answerFailureRetryable({ code: "SVC_503", message: "x" })).toBe(true);
    expect(answerFailureRetryable({ code: "SVC_429", message: "x" })).toBe(true);
  });
});

describe("attemptSyncPresentation", () => {
  it("pending and null render nothing", () => {
    expect(attemptSyncPresentation(null)).toBeNull();
    expect(attemptSyncPresentation({ phase: "pending", ...ATTEMPT })).toBeNull();
  });

  it("failed is the one alert with a retry; awaiting is polite with a static glyph and no retry", () => {
    const failed = attemptSyncPresentation({ phase: "failed", ...ATTEMPT, savedOnDevice: true, code: "NETWORK", retryable: true });
    expect(failed).toMatchObject({ tone: "failed", role: "alert", retry: true, glyph: "↻" });
    const awaiting = attemptSyncPresentation({ phase: "awaiting", ...ATTEMPT, savedOnDevice: true, code: "NETWORK" });
    expect(awaiting).toMatchObject({ tone: "awaiting", role: "status", retry: false, glyph: "◔", pulse: false });
    // A failure while the surface reads offline is presented as awaiting.
    expect(attemptSyncPresentation({ phase: "failed", ...ATTEMPT, savedOnDevice: true, code: "NETWORK", retryable: true }, { offline: true })).toMatchObject({ tone: "awaiting" });
    // Scene renderers own the failure state (C03): nothing here.
    expect(attemptSyncPresentation({ phase: "failed", ...ATTEMPT, savedOnDevice: true, code: "NETWORK", retryable: true }, { sceneOwnsFailure: true })).toBeNull();
  });

  it("committed → saved (with the honest body) or verified (pulse) from `credited` alone", () => {
    const base = { phase: "committed" as const, ...ATTEMPT, receiptId: "row-1", eventType: "answer_correct", recordedAt: "t" };
    expect(attemptSyncPresentation({ ...base, replayed: false, credited: true, advance: true })).toMatchObject({ tone: "verified", role: "status", pulse: true, retry: false });
    expect(attemptSyncPresentation({ ...base, replayed: false, credited: false, advance: true })).toMatchObject({ tone: "saved", bodyKey: "savedBody", pulse: false });
    expect(attemptSyncPresentation({ ...base, replayed: false, credited: false, advance: false })).toMatchObject({ tone: "saved", bodyKey: "savedRetryBody" });
    expect(attemptSyncPresentation({ ...base, replayed: true, credited: false, advance: true })).toMatchObject({ tone: "saved", bodyKey: "savedReplayedBody" });
  });
});

describe("operator diagnostic", () => {
  it("prints identifiers only", () => {
    const d = attemptSyncDiagnostic({ phase: "failed", ...ATTEMPT, savedOnDevice: true, code: "answer_not_saved", retryable: true }, { sessionId: "sess-1", outboxPending: 3 });
    expect(d).toEqual({ session: "sess-1", attempt: "k-1", receipt: "", outbox: 3, state: "failed", code: "answer_not_saved" });
    expect(attemptSyncDiagnostic(null, { sessionId: null, outboxPending: 0 })).toEqual({ session: "", attempt: "", receipt: "", outbox: 0, state: "idle", code: "" });
  });

  it("is gated to SUPPORT / PLATFORM_ADMIN", () => {
    expect(canSeeInfrastructureDiagnostics({ role: "learner" })).toBe(false);
    expect(canSeeInfrastructureDiagnostics({ role: "parent" })).toBe(false);
    expect(canSeeInfrastructureDiagnostics({ rawRole: "SUPPORT" })).toBe(true);
    expect(canSeeInfrastructureDiagnostics({ role: "platform_admin" })).toBe(true);
    expect(canSeeInfrastructureDiagnostics({ role: "learner", impersonatorRole: "platform_admin" })).toBe(true);
  });
});
