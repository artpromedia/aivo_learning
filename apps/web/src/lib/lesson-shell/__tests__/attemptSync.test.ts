/**
 * D01 §1 — the pure evidence → state → presentation mapping behind the
 * lesson evidence sync card (contract C04). Every claim traces to a server
 * field; nothing renders success from a click.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DEFINITIVE_ANSWER_REFUSALS,
  UNSCORED_HERE_REFUSALS,
  answerFailureCode,
  answerFailureCurrent,
  answerFailureRetryable,
  attemptSyncDiagnostic,
  attemptSyncFromFailure,
  attemptSyncFromVerdict,
  attemptSyncPresentation,
  canSeeInfrastructureDiagnostics,
  isAttemptKeyRefusal,
  isAttemptUnsynced,
  isUnscoredHereRefusal,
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

  it("F3: never credits a pass the server classified as guided practice (C03), whatever result/eventType/masteryDelta say", () => {
    const narrated = { result: "correct", masteryDelta: 8, advance: true, practice: "guided" as const, receipt: receipt("answer_correct") };
    expect(attemptSyncFromVerdict(narrated, ATTEMPT)).toMatchObject({ phase: "committed", credited: false, guided: true, receiptId: "row-1" });
    // The classification is the server's field alone: absent / null / "independent" credit as before.
    for (const practice of [undefined, null, "independent"] as const) {
      expect(attemptSyncFromVerdict({ ...narrated, practice }, ATTEMPT)).toMatchObject({ credited: true, guided: false });
    }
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

  it("reads the current saved work reference from a stale-revision refusal", () => {
    expect(answerFailureCurrent({
      code: "SVC_409",
      message: "stale_work_revision",
      details: { error: "stale_work_revision", current: { workStepId: "hw-attempt", revision: 4 } },
    })).toEqual({ workStepId: "hw-attempt", revision: 4 });
    expect(answerFailureCurrent({ code: "SVC_409", message: "stale_work_revision", details: { error: "stale_work_revision" } })).toBeNull();
  });

  it("F1: the web-local envelope (no status prefix) is classified from the runtime's own reason codes and its top-level retryable", () => {
    for (const code of DEFINITIVE_ANSWER_REFUSALS) {
      expect(answerFailureRetryable({ code, message: "x" }), code).toBe(false);
    }
    expect(answerFailureRetryable({ code: "NOT_FOUND", message: "Session not found" })).toBe(false);
    expect(answerFailureRetryable({ code: "FORBIDDEN", message: "No access to this learner" })).toBe(false);
    expect(answerFailureRetryable({ code: "step_out_of_order", message: "x" })).toBe(false);
    // The web-local 409 / 500 bodies carry `retryable` on the error itself.
    expect(answerFailureRetryable({ code: "attempt_key_collision", message: "x", retryable: false })).toBe(false);
    expect(answerFailureRetryable({ code: "answer_not_saved", message: "x", retryable: true })).toBe(true);
    // A code the runtimes never send stays retryable (a transport we cannot classify is a loss, not a refusal).
    expect(answerFailureRetryable({ code: "SOMETHING_NEW", message: "x" })).toBe(true);
    expect(isAttemptKeyRefusal("idempotency_key_reused")).toBe(true);
    expect(isAttemptKeyRefusal("attempt_key_collision")).toBe(true);
    expect(isAttemptKeyRefusal("NOT_FOUND")).toBe(false);
    expect(isAttemptKeyRefusal(null)).toBe(false);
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

  it("F1: a definitive refusal is 'unavailable' — alert, no retry, the exit action — never offline, never scene-owned", () => {
    const refused = { phase: "failed" as const, ...ATTEMPT, savedOnDevice: false, code: "NOT_FOUND", retryable: false };
    const p = attemptSyncPresentation(refused);
    expect(p).toMatchObject({ tone: "unavailable", role: "alert", glyph: "✕", labelKey: "unavailableTitle", bodyKey: "unavailableBody", retry: false, leave: true, pulse: false });
    expect(attemptSyncPresentation(refused, { offline: true })).toMatchObject({ tone: "unavailable" });
    expect(attemptSyncPresentation(refused, { sceneOwnsFailure: true })).toMatchObject({ tone: "unavailable" });
    expect(attemptSyncPresentation(refused, { sceneOwnsFailure: "offline", offline: true })).toMatchObject({ tone: "unavailable" });
  });

  it("F1: a 409 key refusal keeps the alert + retry (a fresh key goes out) under its own honest copy", () => {
    for (const code of ["idempotency_key_reused", "attempt_key_collision"]) {
      const p = attemptSyncPresentation({ phase: "failed", ...ATTEMPT, savedOnDevice: false, code, retryable: false });
      expect(p, code).toMatchObject({ tone: "failed", role: "alert", labelKey: "keyRefusedTitle", bodyKey: "keyRefusedBody", retry: true, leave: false });
      // The server answered: a native outbox depth does not turn it into "awaiting".
      expect(attemptSyncPresentation({ phase: "failed", ...ATTEMPT, savedOnDevice: false, code, retryable: false }, { offline: true })).toMatchObject({ tone: "failed", labelKey: "keyRefusedTitle" });
    }
  });

  it("F2: sceneOwnsFailure 'offline' hands the scene only the offline awaiting state; the online loss is the card's", () => {
    const lost = { phase: "failed" as const, ...ATTEMPT, savedOnDevice: true, code: "NETWORK", retryable: true };
    expect(attemptSyncPresentation(lost, { sceneOwnsFailure: "offline" })).toMatchObject({ tone: "failed", role: "alert", retry: true });
    expect(attemptSyncPresentation(lost, { sceneOwnsFailure: "offline", offline: true })).toBeNull();
    expect(attemptSyncPresentation({ phase: "awaiting", ...ATTEMPT, savedOnDevice: true, code: "NETWORK" }, { sceneOwnsFailure: "offline" })).toBeNull();
    // `true` keeps the C03 rule for code / rhythm / band renderers: every recoverable failure is theirs.
    expect(attemptSyncPresentation(lost, { sceneOwnsFailure: true })).toBeNull();
    expect(attemptSyncPresentation({ ...lost, code: "attempt_key_collision", retryable: false }, { sceneOwnsFailure: true })).toBeNull();
  });

  it("F5: awaiting claims 'Saved on this device' only when the device record was read back", () => {
    expect(attemptSyncPresentation({ phase: "awaiting", ...ATTEMPT, savedOnDevice: true, code: "NETWORK" })).toMatchObject({ bodyKey: "awaitingBody" });
    expect(attemptSyncPresentation({ phase: "awaiting", ...ATTEMPT, savedOnDevice: false, code: "NETWORK" })).toMatchObject({ tone: "awaiting", bodyKey: "awaitingMemoryBody" });
    expect(attemptSyncPresentation({ phase: "failed", ...ATTEMPT, savedOnDevice: false, code: "NETWORK", retryable: true }, { offline: true })).toMatchObject({ tone: "awaiting", bodyKey: "awaitingMemoryBody" });
  });

  it("F3: a committed guided pass reads 'Saved · practice' (no pulse), and a replayed one keeps the practice label with the replayed body", () => {
    const base = { phase: "committed" as const, ...ATTEMPT, receiptId: "row-1", eventType: "answer_correct", recordedAt: "t", credited: false, guided: true, advance: true };
    expect(attemptSyncPresentation({ ...base, replayed: false })).toMatchObject({ tone: "saved", role: "status", labelKey: "savedPracticeLabel", bodyKey: "savedPracticeBody", pulse: false, retry: false });
    expect(attemptSyncPresentation({ ...base, replayed: true })).toMatchObject({ tone: "saved", labelKey: "savedPracticeLabel", bodyKey: "savedReplayedBody", pulse: false });
  });

  it("committed → saved (with the honest body) or verified (pulse) from `credited` alone", () => {
    const base = { phase: "committed" as const, ...ATTEMPT, receiptId: "row-1", eventType: "answer_correct", recordedAt: "t", guided: false };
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

describe("isAttemptUnsynced (fix 6 — the header chip's honest 'Saved · syncing' fold)", () => {
  it("is true only while a same-key resend is still to come: awaiting, a retryable loss, or that resend on the wire", () => {
    expect(isAttemptUnsynced(null)).toBe(false);
    expect(isAttemptUnsynced({ phase: "awaiting", ...ATTEMPT, savedOnDevice: true, code: "NETWORK" })).toBe(true);
    expect(isAttemptUnsynced({ phase: "awaiting", ...ATTEMPT, savedOnDevice: false, code: null })).toBe(true);
    expect(isAttemptUnsynced({ phase: "failed", ...ATTEMPT, savedOnDevice: true, code: "NETWORK", retryable: true })).toBe(true);
    expect(isAttemptUnsynced({ phase: "failed", ...ATTEMPT, savedOnDevice: true, code: "answer_not_saved", retryable: true })).toBe(true);
    // The resend of a lost attempt is on the wire: still unsynced (never "✓ Saved" in between).
    expect(isAttemptUnsynced({ phase: "pending", ...ATTEMPT, retries: 1 })).toBe(true);
  });

  it("is false for a first send, a key refusal, a definitive refusal and a committed receipt", () => {
    // A click is never a claim either way: the chip does not flip on a first send.
    expect(isAttemptUnsynced({ phase: "pending", ...ATTEMPT, retries: 0 })).toBe(false);
    // The card's own alert carries a refusal; nothing is "syncing" any more.
    expect(isAttemptUnsynced({ phase: "failed", ...ATTEMPT, savedOnDevice: false, code: "idempotency_key_reused", retryable: true })).toBe(false);
    expect(isAttemptUnsynced({ phase: "failed", ...ATTEMPT, savedOnDevice: false, code: "attempt_key_collision", retryable: false })).toBe(false);
    expect(isAttemptUnsynced({ phase: "failed", ...ATTEMPT, savedOnDevice: true, code: "session_not_found", retryable: false })).toBe(false);
    expect(
      isAttemptUnsynced({ phase: "committed", ...ATTEMPT, receiptId: "row-1", eventType: "answer_correct", recordedAt: "t", replayed: false, credited: true, guided: false, advance: true }),
    ).toBe(false);
  });
});

describe("restored attempt (fix 7 — verify-6 F1: no renderer can own a snapshot it never made)", () => {
  const restoredAwaiting = { phase: "awaiting" as const, ...ATTEMPT, savedOnDevice: true, code: null, restored: true };
  const restoredFailed = { phase: "failed" as const, ...ATTEMPT, retries: 1, savedOnDevice: true, code: "NETWORK", retryable: true, restored: true };

  it("the card presents a restored awaiting attempt whatever the scene's ownership (Stage 'offline', code grid / pads / band `true`)", () => {
    for (const sceneOwnsFailure of [true, "offline", false] as const) {
      expect(attemptSyncPresentation(restoredAwaiting, { sceneOwnsFailure, offline: true })).toMatchObject({
        tone: "awaiting",
        role: "status",
        glyph: "◔",
        labelKey: "awaitingLabel",
        bodyKey: "awaitingBody",
        retry: false,
        leave: false,
        pulse: false,
      });
    }
    // Control: the same state WITHOUT the mark still yields to the renderer that holds the snapshot.
    expect(attemptSyncPresentation({ ...restoredAwaiting, restored: undefined }, { sceneOwnsFailure: "offline", offline: true })).toBeNull();
    expect(attemptSyncPresentation({ ...restoredAwaiting, restored: undefined }, { sceneOwnsFailure: true, offline: true })).toBeNull();
  });

  it("a restored attempt presented while ONLINE says 'Checking it now', never 'once you're back online'; offline keeps the device-save promise", () => {
    expect(attemptSyncPresentation(restoredAwaiting, { offline: false })).toMatchObject({ tone: "awaiting", bodyKey: "awaitingRestoredBody" });
    expect(attemptSyncPresentation(restoredAwaiting, { sceneOwnsFailure: true, offline: false })).toMatchObject({ tone: "awaiting", bodyKey: "awaitingRestoredBody" });
    expect(attemptSyncPresentation(restoredAwaiting, { offline: true })).toMatchObject({ tone: "awaiting", bodyKey: "awaitingBody" });
    // A restored attempt always came from the device record, but the body rule stays honest if it ever did not.
    expect(attemptSyncPresentation({ ...restoredAwaiting, savedOnDevice: false }, { offline: false })).toMatchObject({ bodyKey: "awaitingMemoryBody" });
    // An ordinary (not restored) awaiting attempt is unchanged.
    expect(attemptSyncPresentation({ ...restoredAwaiting, restored: undefined }, { offline: false })).toMatchObject({ bodyKey: "awaitingBody" });
  });

  it("the hook's own resend of a restored attempt that is lost ONLINE renders the card's alert + 'Try again' even on a self-retrying scene; offline it reads awaiting", () => {
    expect(attemptSyncPresentation(restoredFailed, { sceneOwnsFailure: true, offline: false })).toMatchObject({ tone: "failed", role: "alert", retry: true, labelKey: "failedTitle" });
    expect(attemptSyncPresentation(restoredFailed, { sceneOwnsFailure: "offline", offline: false })).toMatchObject({ tone: "failed", role: "alert", retry: true });
    expect(attemptSyncPresentation(restoredFailed, { sceneOwnsFailure: true, offline: true })).toMatchObject({ tone: "awaiting", bodyKey: "awaitingBody", retry: false });
    expect(attemptSyncPresentation(restoredFailed, { sceneOwnsFailure: "offline", offline: true })).toMatchObject({ tone: "awaiting", bodyKey: "awaitingBody" });
    // Control: without the mark the self-retrying renderer owns the online loss and the Stage the offline one.
    expect(attemptSyncPresentation({ ...restoredFailed, restored: undefined }, { sceneOwnsFailure: true, offline: false })).toBeNull();
    expect(attemptSyncPresentation({ ...restoredFailed, restored: undefined }, { sceneOwnsFailure: "offline", offline: true })).toBeNull();
    // A key refusal / definitive refusal keep their own copy — the mark changes nothing there.
    expect(attemptSyncPresentation({ ...restoredFailed, code: "attempt_key_collision", retryable: false }, { sceneOwnsFailure: true })).toMatchObject({ labelKey: "keyRefusedTitle", retry: true });
    expect(attemptSyncPresentation({ ...restoredFailed, code: "session_not_found", retryable: false }, { sceneOwnsFailure: true, offline: true })).toMatchObject({ tone: "unavailable", leave: true });
  });

  it("attemptSyncFromFailure carries the mark only when the hook says so, and never onto an ordinary attempt's shape", () => {
    const err = { code: "NETWORK", message: "Network error" };
    expect(attemptSyncFromFailure(err, { ...ATTEMPT, online: false, savedOnDevice: true, restored: true })).toEqual({
      phase: "awaiting",
      attemptKey: "k-1",
      stepId: "n5",
      retries: 0,
      savedOnDevice: true,
      code: "NETWORK",
      restored: true,
    });
    expect(attemptSyncFromFailure(err, { ...ATTEMPT, online: true, savedOnDevice: true, restored: true })).toMatchObject({ phase: "failed", retryable: true, restored: true });
    expect(attemptSyncFromFailure(err, { ...ATTEMPT, online: true, savedOnDevice: true, restored: false })).not.toHaveProperty("restored");
    expect(attemptSyncFromFailure(err, { ...ATTEMPT, online: false, savedOnDevice: true })).not.toHaveProperty("restored");
  });

  it("a restored attempt is unsynced like any other (the header chip reads 'Saved · syncing') and the diagnostic ignores the mark", () => {
    expect(isAttemptUnsynced(restoredAwaiting)).toBe(true);
    expect(isAttemptUnsynced(restoredFailed)).toBe(true);
    expect(isAttemptUnsynced({ phase: "pending", ...ATTEMPT, retries: 1, restored: true })).toBe(true);
    expect(attemptSyncDiagnostic(restoredAwaiting, { sessionId: "sess-1", outboxPending: 0 })).toEqual({ session: "sess-1", attempt: "k-1", receipt: "", outbox: 0, state: "awaiting", code: "" });
  });
});

/**
 * BH-10 — the web-local runtime's typed 409 for a domain-task answer
 * (`domain_task_requires_learning_svc`): no domain scorer lives there, so it
 * scored nothing and recorded nothing. The card says "not checked here" as a
 * calm status and keeps the learner's work: never a wrong verdict, never the
 * sync-loss alert, never the exit path, never a same-key retry into the same
 * refusal.
 */
describe("BH-10: a domain-task refusal from the web-local runtime reads 'not checked here'", () => {
  const CODE = "domain_task_requires_learning_svc";
  /** The web-local envelope verbatim: `retryable` on the error itself. */
  const LOCAL = { code: CODE, message: "This runtime does not score domain tasks", ref: `AIVO-409-${CODE}`, retryable: false };
  const NEUTRAL = { tone: "awaiting", role: "status", glyph: "◔", labelKey: "unscoredHereLabel", bodyKey: "unscoredHereBody", retry: false, leave: false, pulse: false };

  it("is its own category: not a key refusal, not a definitive refusal, never retryable with the same key", () => {
    expect(UNSCORED_HERE_REFUSALS).toEqual([CODE]);
    expect(isUnscoredHereRefusal(CODE)).toBe(true);
    expect(isUnscoredHereRefusal("attempt_key_collision")).toBe(false);
    expect(isUnscoredHereRefusal("NOT_FOUND")).toBe(false);
    expect(isUnscoredHereRefusal(null)).toBe(false);
    expect(isAttemptKeyRefusal(CODE)).toBe(false);
    expect(DEFINITIVE_ANSWER_REFUSALS as readonly string[]).not.toContain(CODE);
    expect(answerFailureRetryable(LOCAL)).toBe(false);
    // The code alone decides it, with or without the envelope's flag.
    expect(answerFailureRetryable({ code: CODE, message: "x" })).toBe(false);
    expect(answerFailureCode(LOCAL)).toBe(CODE);
  });

  it("maps to a failed, non-retryable state that is not 'unsynced' (the header chip never says syncing)", () => {
    const state = attemptSyncFromFailure(LOCAL, { ...ATTEMPT, online: true, savedOnDevice: true });
    expect(state).toEqual({ phase: "failed", ...ATTEMPT, savedOnDevice: true, code: CODE, retryable: false });
    expect(isAttemptUnsynced(state)).toBe(false);
  });

  it("renders the neutral status on the card under every scene ownership and connectivity — never the alert, never the exit, never the offline promise", () => {
    const failed = { phase: "failed" as const, ...ATTEMPT, savedOnDevice: true, code: CODE, retryable: false };
    for (const sceneOwnsFailure of [true, "offline", false] as const) {
      for (const offline of [true, false]) {
        const p = attemptSyncPresentation(failed, { sceneOwnsFailure, offline });
        expect(p, JSON.stringify({ sceneOwnsFailure, offline })).toEqual(NEUTRAL);
        expect(attemptSyncPresentation({ ...failed, savedOnDevice: false }, { sceneOwnsFailure, offline })).toEqual(NEUTRAL);
        expect(attemptSyncPresentation({ ...failed, restored: true }, { sceneOwnsFailure, offline })).toEqual(NEUTRAL);
      }
    }
    // Only the failed phase carries the code into this state: an offline
    // send that never reached the server stays an ordinary awaiting state.
    expect(attemptSyncFromFailure(LOCAL, { ...ATTEMPT, online: false, savedOnDevice: true })).toMatchObject({ phase: "awaiting", code: CODE });
    expect(attemptSyncPresentation({ phase: "awaiting", ...ATTEMPT, savedOnDevice: true, code: CODE })).toMatchObject({ labelKey: "awaitingLabel" });
  });

  it("the two copy keys exist in all ten catalogs, carry no placeholders, and stay distinct from the states they must never be confused with", () => {
    const LOCALES = ["en", "es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"];
    for (const locale of LOCALES) {
      const copy = (
        JSON.parse(readFileSync(new URL(`../../../../messages/${locale}.json`, import.meta.url), "utf8")) as {
          learner: { lesson: { attemptSync: Record<string, string> } };
        }
      ).learner.lesson.attemptSync;
      for (const key of ["unscoredHereLabel", "unscoredHereBody"]) {
        expect(typeof copy[key], `${locale}: ${key}`).toBe("string");
        expect(copy[key].trim().length, `${locale}: ${key} empty`).toBeGreaterThan(0);
        expect(copy[key], `${locale}: ${key} placeholders`).not.toMatch(/\{\w+\}/);
      }
      expect(copy.unscoredHereLabel, locale).not.toBe(copy.awaitingLabel);
      expect(copy.unscoredHereLabel, locale).not.toBe(copy.unavailableTitle);
      expect(copy.unscoredHereLabel, locale).not.toBe(copy.failedTitle);
      expect(copy.unscoredHereLabel, locale).not.toBe(copy.savedLabel);
      expect(copy.unscoredHereBody, locale).not.toBe(copy.awaitingBody);
      expect(copy.unscoredHereBody, locale).not.toBe(copy.awaitingMemoryBody);
      expect(copy.unscoredHereBody, locale).not.toBe(copy.unavailableBody);
      expect(copy.unscoredHereBody, locale).not.toBe(copy.failedBody);
    }
  });
});
