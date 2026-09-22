/**
 * D01 §1 — lesson evidence sync states on the Expo stage (contract C04).
 *
 * The native `TutorStage` renders the SAME server facts the web shell
 * renders — the shared hook's `attemptSync` view, decided from
 * `AnswerResponse.receipt` / `result` / `masteryDelta` / `replayed` and from
 * the lost-response error — through the ONE pure mapper (the mobile twin
 * `lib/attemptSync.ts`, pinned byte-identical to the web module) and the
 * same reviewed copy (`learner.lesson.attemptSync.*`, read from the shared
 * catalogs). These cases pin (a) the twin's source and behaviour against
 * the web module over the state space, (b) that no state ever claims
 * "saved" without a receipt or "verified" without the server's credit
 * fields, (c) that the screen wires the hook's state and retry (same key)
 * and never renders the operator diagnostic, and (d) that every catalog key
 * the card renders exists in English and in all nine other locales with
 * identical ICU placeholders.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  answerFailureCode,
  answerFailureRetryable,
  attemptSyncDiagnostic,
  attemptSyncFromFailure,
  attemptSyncFromVerdict,
  attemptSyncPresentation,
  canSeeInfrastructureDiagnostics,
  type AnswerFailureEvidence,
  type AnswerVerdictEvidence,
  type AttemptSyncState,
} from "../lib/attemptSync.ts";
import {
  answerFailureCode as webAnswerFailureCode,
  answerFailureRetryable as webAnswerFailureRetryable,
  attemptSyncDiagnostic as webAttemptSyncDiagnostic,
  attemptSyncFromFailure as webAttemptSyncFromFailure,
  attemptSyncFromVerdict as webAttemptSyncFromVerdict,
  attemptSyncPresentation as webAttemptSyncPresentation,
  canSeeInfrastructureDiagnostics as webCanSeeInfrastructureDiagnostics,
} from "../../../web/src/lib/lesson-shell/attemptSync.ts";

// Anchored to this file so the suite runs identically from the repo root and from apps/mobile.
const read = (rel: string) => readFileSync(new URL(`../../../../${rel}`, import.meta.url), "utf8");

/** Everything after the header comment: the executable contract. */
function body(source: string): string {
  const marker = "/** The shape of an answer verdict as far as sync evidence is concerned. */";
  const idx = source.indexOf(marker);
  assert.ok(idx >= 0, "module body marker present");
  return source.slice(idx);
}

test("source pin: the mobile twin's body is byte-identical to the web module", () => {
  const web = read("apps/web/src/lib/lesson-shell/attemptSync.ts");
  const mobile = read("apps/mobile/src/lib/attemptSync.ts");
  assert.equal(body(mobile), body(web));
});

const ATTEMPT = { attemptKey: "k-1", stepId: "n5", retries: 0 };
const receipt = (eventType: string, receiptId = "row-1") => ({ receiptId, stepId: "n5", attemptKey: "k-1", eventType, recordedAt: "2026-09-22T00:00:00.000Z" });

test("received/saved and verified are decided ONLY from the server's fields, identically on both platforms", () => {
  const results = ["correct", "incorrect", "support", "accepted"];
  const eventTypes = ["answer_correct", "answer_incorrect", "scaffold_applied", "response_submitted"];
  for (const result of results) {
    for (const eventType of eventTypes) {
      for (const masteryDelta of [0, 4, 8]) {
        for (const withReceipt of [true, false]) {
          for (const replayed of [true, false, undefined]) {
            for (const advance of [true, false]) {
              const verdict: AnswerVerdictEvidence = {
                result,
                masteryDelta,
                advance,
                replayed,
                receipt: withReceipt ? receipt(eventType) : null,
              };
              const m = attemptSyncFromVerdict(verdict, ATTEMPT);
              assert.deepEqual(m, webAttemptSyncFromVerdict(verdict, ATTEMPT), JSON.stringify(verdict));
              if (!withReceipt) {
                assert.equal(m, null, "no receipt → no claim at all");
                continue;
              }
              assert.ok(m && m.phase === "committed");
              assert.equal(m.receiptId, "row-1");
              assert.equal(m.replayed, replayed === true);
              const shouldCredit = result === "correct" && eventType === "answer_correct" && masteryDelta > 0;
              assert.equal(m.credited, shouldCredit, JSON.stringify(verdict));
            }
          }
        }
      }
    }
  }
  // An empty receipt id is not a receipt.
  assert.equal(attemptSyncFromVerdict({ result: "correct", masteryDelta: 8, advance: true, receipt: receipt("answer_correct", "") }, ATTEMPT), null);
});

const FAILURES: Array<[string, AnswerFailureEvidence | undefined]> = [
  ["network", { code: "NETWORK", message: "Network error" }],
  ["unreachable", { code: "SERVICE_UNREACHABLE", message: "x" }],
  ["answer_not_saved", { code: "SVC_500", message: "answer_not_saved", details: { error: "answer_not_saved", retryable: true, attemptKey: "k-1" } }],
  ["collision", { code: "SVC_409", message: "attempt_key_collision", details: { error: "attempt_key_collision", retryable: false } }],
  ["reused", { code: "SVC_409", message: "idempotency_key_reused", details: { error: "idempotency_key_reused" } }],
  ["429", { code: "SVC_429", message: "x" }],
  ["404", { code: "SVC_404", message: "not_found", details: { error: "session_not_found" } }],
  ["bare", undefined],
];

test("a lost response is awaiting offline and a retryable failure online — code, retryability and phase agree with the web module", () => {
  for (const [name, error] of FAILURES) {
    assert.equal(answerFailureCode(error), webAnswerFailureCode(error), name);
    assert.equal(answerFailureRetryable(error), webAnswerFailureRetryable(error), name);
    for (const online of [true, false]) {
      for (const savedOnDevice of [true, false]) {
        const ctx = { ...ATTEMPT, online, savedOnDevice };
        const m = attemptSyncFromFailure(error, ctx);
        assert.deepEqual(m, webAttemptSyncFromFailure(error, ctx), name);
        assert.equal(m.phase, online ? "failed" : "awaiting", name);
        assert.equal(m.attemptKey, "k-1", "the SAME key is what a retry resends");
      }
    }
  }
  assert.equal(answerFailureCode(FAILURES[2][1]), "answer_not_saved", "the server's own word wins over the transport code");
  assert.equal(answerFailureRetryable(FAILURES[2][1]), true);
  assert.equal(answerFailureRetryable(FAILURES[3][1]), false, "the server's retryable:false is honoured");
  assert.equal(answerFailureRetryable(FAILURES[6][1]), false, "a 4xx that names no retryability is not retryable");
});

test("presentation: pending renders nothing, no tone renders success without the server's fields, failure is the ONE alert with a retry", () => {
  const states: Array<AttemptSyncState | null> = [
    null,
    { phase: "pending", ...ATTEMPT },
    { phase: "awaiting", ...ATTEMPT, savedOnDevice: true, code: "NETWORK" },
    { phase: "failed", ...ATTEMPT, savedOnDevice: true, code: "NETWORK", retryable: true },
    { phase: "failed", ...ATTEMPT, savedOnDevice: false, code: "attempt_key_collision", retryable: false },
    { phase: "committed", ...ATTEMPT, receiptId: "row-1", eventType: "answer_incorrect", recordedAt: "t", replayed: false, credited: false, advance: false },
    { phase: "committed", ...ATTEMPT, receiptId: "row-1", eventType: "answer_correct", recordedAt: "t", replayed: true, credited: false, advance: true },
    { phase: "committed", ...ATTEMPT, receiptId: "row-1", eventType: "scaffold_applied", recordedAt: "t", replayed: false, credited: false, advance: true },
    { phase: "committed", ...ATTEMPT, receiptId: "row-1", eventType: "answer_correct", recordedAt: "t", replayed: false, credited: true, advance: true },
  ];
  for (const state of states) {
    for (const sceneOwnsFailure of [true, false]) {
      for (const offline of [true, false]) {
        const p = attemptSyncPresentation(state, { sceneOwnsFailure, offline });
        assert.deepEqual(p, webAttemptSyncPresentation(state, { sceneOwnsFailure, offline }), JSON.stringify({ state, sceneOwnsFailure, offline }));
        if (!state || state.phase === "pending") {
          assert.equal(p, null, "a tap is never a claim");
          continue;
        }
        if (state.phase === "committed") {
          assert.ok(p);
          assert.equal(p.role, "status");
          assert.equal(p.retry, false);
          assert.equal(p.tone, state.credited ? "verified" : "saved");
          assert.equal(p.pulse, state.credited);
          if (!state.credited) {
            assert.equal(p.bodyKey, state.replayed ? "savedReplayedBody" : state.advance ? "savedBody" : "savedRetryBody");
          }
          continue;
        }
        if (sceneOwnsFailure) {
          assert.equal(p, null, "the scene renderer owns the failure: one message per tap");
          continue;
        }
        assert.ok(p);
        assert.notEqual(p.tone, "verified");
        assert.notEqual(p.tone, "saved");
        if (state.phase === "awaiting" || offline) {
          assert.equal(p.tone, "awaiting");
          assert.equal(p.role, "status");
          assert.equal(p.retry, false, "no retry button while offline: the reconnect resends the same key");
          assert.equal(p.glyph, "◔", "a static glyph, never a spinner");
        } else {
          assert.equal(p.tone, "failed");
          assert.equal(p.role, "alert");
          assert.equal(p.retry, true);
        }
      }
    }
  }
});

test("the operator diagnostic and its role gate agree with the web module, and the gate refuses every learner/family role", () => {
  const states: Array<AttemptSyncState | null> = [
    null,
    { phase: "failed", ...ATTEMPT, savedOnDevice: true, code: "answer_not_saved", retryable: true },
    { phase: "committed", ...ATTEMPT, receiptId: "row-1", eventType: "answer_correct", recordedAt: "t", replayed: true, credited: true, advance: true },
  ];
  for (const state of states) {
    const ctx = { sessionId: "sess-1", outboxPending: 2 };
    assert.deepEqual(attemptSyncDiagnostic(state, ctx), webAttemptSyncDiagnostic(state, ctx));
  }
  for (const role of ["learner", "parent", "caregiver", "teacher", "therapist", "district_admin", "school_admin", "sped_lead", "SALES", "", null, undefined]) {
    assert.equal(canSeeInfrastructureDiagnostics({ role }), false, String(role));
    assert.equal(canSeeInfrastructureDiagnostics({ role }), webCanSeeInfrastructureDiagnostics({ role }));
  }
  for (const viewer of [{ role: "platform_admin" }, { rawRole: "PLATFORM_ADMIN" }, { rawRole: "SUPPORT" }, { role: "learner", impersonatorRole: "platform_admin" }]) {
    assert.equal(canSeeInfrastructureDiagnostics(viewer), true, JSON.stringify(viewer));
    assert.equal(canSeeInfrastructureDiagnostics(viewer), webCanSeeInfrastructureDiagnostics(viewer));
  }
});

test("the native stage wires the shared hook's attempt state and same-key retry, and never mounts the operator diagnostic", () => {
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  const card = read("apps/mobile/src/components/AttemptSyncCard.tsx");
  // The card renders the hook's state and the hook's retry (same response ⇒ same key).
  assert.match(stage, /<AttemptSyncCard\b/);
  assert.match(stage, /state=\{session\.attemptSync\}/);
  assert.match(stage, /onRetry=\{\(\) => void session\.retryAnswer\(\)\}/);
  assert.match(stage, /sceneOwnsFailure=\{sceneOwnsAnswerFailure\}/, "the scene renderers keep their own awaiting state (C03)");
  assert.match(stage, /offline=\{offline\}/, "the screen's honest offline signal decides awaiting vs failed");
  // The reconnect resends the waiting attempt through the hook (same key), never a new answer() with a fresh key.
  assert.match(stage, /if \(attemptSyncPhase !== "awaiting" && attemptSyncPhase !== "failed"\) return;\s*void retryAnswerRef\.current\(\);/);
  // The legacy one-line answer error does not double up with the card.
  assert.match(stage, /!\(session\.errorCode === "answer" && attemptCardCoversFailure\)/);
  // The card: role=alert only for the failure; polite otherwise; a ≥44pt retry; reader focus moves to it.
  assert.match(card, /accessibilityRole=\{presentation\.role === "alert" \? "alert" : undefined\}/);
  assert.match(card, /accessibilityLiveRegion=\{presentation\.role === "alert" \? "assertive" : "polite"\}/);
  assert.match(card, /minHeight: 44/);
  assert.match(card, /minWidth: 44/);
  assert.match(card, /AccessibilityInfo\.setAccessibilityFocus\(tag\)/);
  // The pulse dot is hidden from readers and static (no Animated import at all).
  assert.match(card, /testID="attempt-sync-pulse"/);
  assert.doesNotMatch(card, /Animated/);
  // Copy comes from the shared catalog namespace only; the diagnostic never renders on this app.
  assert.match(card, /useTranslations\("learner\.lesson\.attemptSync"\)/);
  assert.doesNotMatch(card, /AttemptSyncDiagnostic|attemptSyncDiagnostic|diagnosticTitle|diagnosticLine/);
  assert.doesNotMatch(stage, /AttemptSyncDiagnostic|attemptSyncDiagnostic|infrastructureDiagnostics/);
  // Nothing on the card says "saved"/"verified" from anything but the mapper's presentation.
  assert.doesNotMatch(card, /savedLabel|verifiedLabel/, "labels are chosen by the mapper, never hard-wired in the card");
});

const LOCALES = ["en", "es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"] as const;
const KEYS = [
  "savedLabel",
  "savedBody",
  "savedRetryBody",
  "savedReplayedBody",
  "awaitingLabel",
  "awaitingBody",
  "failedTitle",
  "failedBody",
  "retry",
  "verifiedLabel",
  "verifiedBody",
  "diagnosticTitle",
  "diagnosticLine",
  "diagnosticNone",
] as const;

function placeholders(s: string): string[] {
  return [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

test("every attemptSync copy key exists in all ten catalogs with identical ICU placeholders, and the states stay distinct in every language", () => {
  const catalogs = Object.fromEntries(
    LOCALES.map((l) => [l, (JSON.parse(read(`apps/web/messages/${l}.json`)) as { learner: { lesson: { attemptSync: Record<string, string> } } }).learner.lesson.attemptSync]),
  ) as Record<(typeof LOCALES)[number], Record<string, string>>;
  for (const locale of LOCALES) {
    for (const key of KEYS) {
      const value = catalogs[locale][key];
      assert.equal(typeof value, "string", `${locale}: ${key}`);
      assert.ok(value.trim().length > 0, `${locale}: ${key} empty`);
      assert.deepEqual(placeholders(value), placeholders(catalogs.en[key]), `${locale}: ${key} placeholders`);
    }
    // awaiting ≠ verified ≠ saved: three different words in every locale.
    const c = catalogs[locale];
    assert.notEqual(c.awaitingLabel, c.verifiedLabel, locale);
    assert.notEqual(c.savedLabel, c.verifiedLabel, locale);
    assert.notEqual(c.awaitingLabel, c.savedLabel, locale);
    assert.notEqual(c.failedTitle, c.savedBody, locale);
  }
  assert.deepEqual(placeholders(catalogs.en.verifiedBody), ["tutor"]);
  assert.deepEqual(placeholders(catalogs.en.diagnosticLine), ["attempt", "code", "outbox", "receipt", "session", "state"]);
});
