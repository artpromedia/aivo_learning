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
  isAttemptKeyRefusal,
  isAttemptUnsynced,
  type AnswerFailureEvidence,
  type AnswerVerdictEvidence,
  type AttemptSyncState,
  type SceneFailureOwnership,
} from "../lib/attemptSync.ts";
import {
  answerFailureCode as webAnswerFailureCode,
  answerFailureRetryable as webAnswerFailureRetryable,
  attemptSyncDiagnostic as webAttemptSyncDiagnostic,
  attemptSyncFromFailure as webAttemptSyncFromFailure,
  attemptSyncFromVerdict as webAttemptSyncFromVerdict,
  attemptSyncPresentation as webAttemptSyncPresentation,
  canSeeInfrastructureDiagnostics as webCanSeeInfrastructureDiagnostics,
  isAttemptKeyRefusal as webIsAttemptKeyRefusal,
  isAttemptUnsynced as webIsAttemptUnsynced,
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
  const practices = [undefined, null, "independent", "guided"] as const;
  for (const result of results) {
    for (const eventType of eventTypes) {
      for (const masteryDelta of [0, 4, 8]) {
        for (const withReceipt of [true, false]) {
          for (const replayed of [true, false, undefined]) {
            for (const advance of [true, false]) {
              for (const practice of practices) {
                const verdict: AnswerVerdictEvidence = {
                  result,
                  masteryDelta,
                  advance,
                  replayed,
                  practice,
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
                // F3: the server's own classification is the only thing that can withhold credit from a correct pass.
                const guided = practice === "guided";
                assert.equal(m.guided, guided, JSON.stringify(verdict));
                const shouldCredit = !guided && result === "correct" && eventType === "answer_correct" && masteryDelta > 0;
                assert.equal(m.credited, shouldCredit, JSON.stringify(verdict));
              }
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
  // The web-local runtime's envelope: the reason code IS `code`, no status prefix; `retryable` on the error.
  ["local-404", { code: "NOT_FOUND", message: "Session not found" }],
  ["local-403", { code: "FORBIDDEN", message: "No access to this learner" }],
  ["local-409-cursor", { code: "step_out_of_order", message: "x" }],
  ["local-collision", { code: "attempt_key_collision", message: "x", retryable: false }],
  ["local-not-saved", { code: "answer_not_saved", message: "x", retryable: true }],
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
  // F1: the web-local envelope is classified from the runtime's own reason codes / top-level retryable.
  assert.equal(answerFailureRetryable(FAILURES[8][1]), false, "NOT_FOUND is definitive");
  assert.equal(answerFailureRetryable(FAILURES[9][1]), false, "FORBIDDEN is definitive");
  assert.equal(answerFailureRetryable(FAILURES[10][1]), false, "step_out_of_order is definitive");
  assert.equal(answerFailureRetryable(FAILURES[11][1]), false, "the web-local collision's own retryable:false");
  assert.equal(answerFailureRetryable(FAILURES[12][1]), true, "the web-local answer_not_saved's own retryable:true");
  assert.equal(isAttemptKeyRefusal("attempt_key_collision"), webIsAttemptKeyRefusal("attempt_key_collision"));
  assert.equal(isAttemptKeyRefusal("idempotency_key_reused"), true);
  assert.equal(isAttemptKeyRefusal("NOT_FOUND"), false);
});

test("presentation: pending renders nothing, no tone renders success without the server's fields, a recoverable failure is the ONE alert with a retry, a definitive refusal the ONE alert with the exit", () => {
  const states: Array<AttemptSyncState | null> = [
    null,
    { phase: "pending", ...ATTEMPT },
    { phase: "awaiting", ...ATTEMPT, savedOnDevice: true, code: "NETWORK" },
    { phase: "awaiting", ...ATTEMPT, savedOnDevice: false, code: "NETWORK" },
    { phase: "failed", ...ATTEMPT, savedOnDevice: true, code: "NETWORK", retryable: true },
    { phase: "failed", ...ATTEMPT, savedOnDevice: false, code: "answer_not_saved", retryable: true },
    { phase: "failed", ...ATTEMPT, savedOnDevice: false, code: "attempt_key_collision", retryable: false },
    { phase: "failed", ...ATTEMPT, savedOnDevice: true, code: "idempotency_key_reused", retryable: true },
    { phase: "failed", ...ATTEMPT, savedOnDevice: false, code: "NOT_FOUND", retryable: false },
    { phase: "failed", ...ATTEMPT, savedOnDevice: true, code: "forbidden", retryable: false },
    { phase: "committed", ...ATTEMPT, receiptId: "row-1", eventType: "answer_incorrect", recordedAt: "t", replayed: false, credited: false, guided: false, advance: false },
    { phase: "committed", ...ATTEMPT, receiptId: "row-1", eventType: "answer_correct", recordedAt: "t", replayed: true, credited: false, guided: false, advance: true },
    { phase: "committed", ...ATTEMPT, receiptId: "row-1", eventType: "scaffold_applied", recordedAt: "t", replayed: false, credited: false, guided: false, advance: true },
    { phase: "committed", ...ATTEMPT, receiptId: "row-1", eventType: "answer_correct", recordedAt: "t", replayed: false, credited: true, guided: false, advance: true },
    { phase: "committed", ...ATTEMPT, receiptId: "row-1", eventType: "answer_correct", recordedAt: "t", replayed: false, credited: false, guided: true, advance: true },
    { phase: "committed", ...ATTEMPT, receiptId: "row-1", eventType: "answer_correct", recordedAt: "t", replayed: true, credited: false, guided: true, advance: true },
  ];
  const ownerships: SceneFailureOwnership[] = [true, "offline", false];
  for (const state of states) {
    for (const sceneOwnsFailure of ownerships) {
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
          assert.equal(p.leave, false);
          assert.equal(p.tone, state.credited ? "verified" : "saved");
          assert.equal(p.pulse, state.credited);
          if (state.guided) {
            // F3: a guided pass is saved practice, never "counts toward mastery".
            assert.equal(p.labelKey, "savedPracticeLabel");
            assert.equal(p.bodyKey, state.replayed ? "savedReplayedBody" : "savedPracticeBody");
          } else if (!state.credited) {
            assert.equal(p.labelKey, "savedLabel");
            assert.equal(p.bodyKey, state.replayed ? "savedReplayedBody" : state.advance ? "savedBody" : "savedRetryBody");
          }
          continue;
        }
        const keyRefusal = state.phase === "failed" && isAttemptKeyRefusal(state.code);
        const definitive = state.phase === "failed" && !keyRefusal && !state.retryable;
        if (definitive) {
          // F1: the server answered for good — never offline, never the scene's, never a same-key loop.
          assert.ok(p, "a definitive refusal always renders");
          assert.equal(p.tone, "unavailable");
          assert.equal(p.role, "alert");
          assert.equal(p.retry, false);
          assert.equal(p.leave, true);
          assert.equal(p.glyph, "✕");
          continue;
        }
        if (sceneOwnsFailure === true) {
          assert.equal(p, null, "the scene renderer owns every recoverable failure: one message per tap");
          continue;
        }
        if (keyRefusal) {
          if (sceneOwnsFailure === "offline" && offline) {
            assert.equal(p, null);
            continue;
          }
          assert.ok(p);
          assert.equal(p.tone, "failed");
          assert.equal(p.role, "alert");
          assert.equal(p.retry, true, "a fresh key goes out on retry");
          assert.equal(p.labelKey, "keyRefusedTitle");
          continue;
        }
        if (state.phase === "awaiting" || offline) {
          if (sceneOwnsFailure === "offline") {
            assert.equal(p, null, "the Stage owns the offline awaiting state");
            continue;
          }
          assert.ok(p);
          assert.equal(p.tone, "awaiting");
          assert.equal(p.role, "status");
          assert.equal(p.retry, false, "no retry button while offline: the reconnect resends the same key");
          assert.equal(p.glyph, "◔", "a static glyph, never a spinner");
          // F5: the device claim only when the record was read back.
          assert.equal(p.bodyKey, state.savedOnDevice ? "awaitingBody" : "awaitingMemoryBody");
        } else {
          assert.ok(p);
          assert.equal(p.tone, "failed");
          assert.equal(p.role, "alert");
          assert.equal(p.retry, true);
          assert.equal(p.labelKey, "failedTitle");
        }
      }
    }
  }
});

test("the operator diagnostic and its role gate agree with the web module, and the gate refuses every learner/family role", () => {
  const states: Array<AttemptSyncState | null> = [
    null,
    { phase: "failed", ...ATTEMPT, savedOnDevice: true, code: "answer_not_saved", retryable: true },
    { phase: "committed", ...ATTEMPT, receiptId: "row-1", eventType: "answer_correct", recordedAt: "t", replayed: true, credited: true, guided: false, advance: true },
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
  // F1: the exit for a definitive refusal is the screen's save-and-leave path.
  assert.match(stage, /onLeave=\{exitAndSave\}/);
  // F6: the screen's honest connectivity signal is INJECTED into the shared hook (the C04 seam), so
  // awaiting-vs-failed for a lost answer is decided in one place. Fix 2 (verify-1 R1): the reconnect
  // resend rule lives in the hook for BOTH surfaces — a waiting attempt (`awaiting`) OR a retryable
  // loss (`failed`, retryable, not a 409 key refusal) is resent with the same key on the flip; the
  // screen keeps NO second copy of the rule (one flip, one resend), and a server refusal (a 409 key
  // refusal, a definitive 404 / 403 / 400) is never auto-resent.
  assert.match(stage, /connectivity: \{ online: queuedWrites === 0 \}/, "the outbox-depth signal feeds the hook's `online`");
  assert.doesNotMatch(stage, /attemptSyncResendable/, "the screen no longer duplicates the hook's reconnect resend");
  assert.doesNotMatch(stage, /void retryAnswerRef\.current\(\)/, "no screen-level auto resend (the hook owns it)");
  assert.doesNotMatch(stage, /attemptSync\?\.phase === "awaiting" \|\|/, "the awaiting resend belongs to the hook, not the screen");
  assert.doesNotMatch(stage, /attemptSyncPhase !== "awaiting" && attemptSyncPhase !== "failed"/);
  const hook = read("apps/web/src/lib/lesson-shell/useLessonSession.ts");
  assert.match(hook, /connectivity\?: \{ online: boolean \};/);
  assert.match(hook, /if \(injectedOnline === undefined\) return;\s*setOnline\(injectedOnline\);/);
  assert.match(hook, /if \(hasInjectedConnectivity\) return;\s*setOnline\(navigator\.onLine !== false\);/, "an injected signal replaces the window events");
  assert.match(
    hook,
    /if \(!online\) return;\s*const sync = attemptSyncRef\.current;\s*const resendable =\s*sync\?\.phase === "awaiting" \|\|\s*\(sync\?\.phase === "failed" && sync\.retryable && !isAttemptKeyRefusal\(sync\.code\)\);\s*if \(!resendable\) return;\s*void retryAnswerRef\.current\(\);/,
    "the hook resends a waiting attempt or a retryable loss on the flip, never a key refusal or a definitive refusal",
  );
  // T1 (verify-1): the transport both surfaces consume by alias keeps a gateway-lost response
  // (502/503/SERVICE_UNREACHABLE) as the transient when the local mirror answers 404 for a session
  // it never owned — so the device, too, offers the same-key "Try again", never "unavailable".
  const transport = read("apps/web/src/lib/api/lesson-shell.ts");
  assert.match(transport, /TRANSIENT_SETUP_CODES = new Set\(\["SERVICE_UNREACHABLE", "SVC_502", "SVC_503"\]\)/);
  assert.match(transport, /FALLBACK_NOT_OWNED_CODES = new Set\(\["NOT_FOUND", "SVC_404"\]\)/);
  assert.match(
    transport,
    /TRANSIENT_SETUP_CODES\.has\(viaSvc\.error\.code\) &&\s*FALLBACK_NOT_OWNED_CODES\.has\(viaLocal\.error\.code\)/,
    "a lost response on a learning-svc session is never turned into the mirror's 404",
  );
  assert.match(stage, /from "@\/lib\/api\/lesson-shell"/, "the native screen consumes the same transport module by alias");
  // F2: the Stage owns only the OFFLINE awaiting state; the online loss is the card's, and the Stage renders
  // the verdict the host's resend lands (`hostVerdict`), discarding the resend on "Change my answer".
  assert.match(stage, /step\.kind === "manipulate" && !!step\.scene && !step\.scene\.bandActivity\s*\?\s*"offline"/);
  assert.match(stage, /online=\{!offline\}/);
  assert.match(stage, /hostVerdict=\{session\.lastAnswer\}/);
  assert.match(stage, /onDiscardUnverified=\{session\.discardAttempt\}/);
  const shell = read("apps/mobile/src/components/lessonShell.tsx");
  assert.match(shell, /online=\{props\.online\}\s*hostVerdict=\{props\.hostVerdict\}\s*onDiscardUnverified=\{props\.onDiscardUnverified\}/);
  const scene = read("apps/mobile/src/components/stage/StageSceneNative.tsx");
  assert.match(scene, /online === true \? t\("stage\.unverifiedOnline"\) : t\("stage\.unverified"\)/);
  assert.match(scene, /\{online !== true \? \(\s*<ScanTarget onActivate=\{retryUnverified\}/, "the Stage's own resend only offline: one retry per tap");
  // (fix 8 reshaped the effect: the held-snapshot branch now applies and returns first, then the restored branch.)
  assert.match(scene, /if \(held\.phase === "awaiting" && held\.unverified\) \{\s*renderLandedVerdictRef\.current\(hostVerdict\.verdict, held\.attempts\);\s*return;\s*\}/);
  assert.match(scene, /const discardUnverified = \(\) => \{\s*setState\(\(s\) => resumeWorking\(s\)\);\s*onDiscardUnverified\?\.\(\);/);
  // The legacy one-line answer error does not double up with the card.
  assert.match(stage, /!\(session\.errorCode === "answer" && attemptCardCoversFailure\)/);
  // Fix 3 (verify-2 F1): the self-retrying native renderers (rhythm pads, code grid) get the seam the
  // Stage received in fix 1 — the screen passes `online` / `hostVerdict` / `hostUnavailable` through the
  // native StepActivity; each renderer applies a host-landed verdict ONCE per attempt key and only while
  // it holds an unverified submission (so the hook's reconnect resend never leaves a stale "Send it
  // again" that would score the same work under a second key), picks the online copy for an online
  // loss, and offers no resend into a definitive refusal.
  assert.match(stage, /hostUnavailable=\{attemptUnavailable\}/);
  assert.match(
    stage,
    /const attemptUnavailable =\s*session\.attemptSync\?\.phase === "failed" && !session\.attemptSync\.retryable && !isAttemptKeyRefusal\(session\.attemptSync\.code\);/,
  );
  assert.match(shell, /hostUnavailable\?: boolean;/);
  assert.match(
    shell,
    /<CodeGridNative[\s\S]*?online=\{props\.online\}\s*hostVerdict=\{props\.hostVerdict\}\s*hostUnavailable=\{props\.hostUnavailable\}\s*onDiscardUnverified=\{props\.onDiscardUnverified\}/,
  );
  assert.match(
    shell,
    /<RhythmPadsNative[\s\S]*?online=\{props\.online\}\s*hostVerdict=\{props\.hostVerdict\}\s*hostUnavailable=\{props\.hostUnavailable\}/,
  );
  for (const [name, source] of [
    ["RhythmPadsNative", read("apps/mobile/src/components/stage/RhythmPadsNative.tsx")],
    ["CodeGridNative", read("apps/mobile/src/components/stage/CodeGridNative.tsx")],
  ] as const) {
    assert.match(source, /hostVerdict\?: \{ attemptKey: string; verdict: /, `${name}: hostVerdict prop`);
    assert.match(source, /hostUnavailable\?: boolean;/, `${name}: hostUnavailable prop`);
    assert.match(
      source,
      /const unverifiedCopy = hostUnavailable \? tStage\("unverifiedOnline"\) : online === true \? t\("unverifiedOnline"\) : t\("unverified"\);/,
      `${name}: the copy follows the cause (definitive refusal / online loss / offline loss)`,
    );
    assert.match(
      source,
      /if \(!hostVerdict \|\| !hostKey \|\| appliedHostKeyRef\.current === hostKey\) return;\s*appliedHostKeyRef\.current = hostKey;\s*if \(!unverifiedRef\.current\) return;\s*renderVerdictRef\.current\(hostVerdict\.verdict\);/,
      `${name}: a host-landed verdict is applied once per key and only while an unverified submission is held`,
    );
    assert.match(source, /if \(rerun\) \{|if \(resend\) \{/, `${name}: a host-refused resend keeps the submission unverified for the host's verdict`);
  }
  const padsNative = read("apps/mobile/src/components/stage/RhythmPadsNative.tsx");
  assert.match(padsNative, /\{unverified && !hostUnavailable \? \(/, "pads: no 'Send it again' into a definitive refusal");
  assert.match(padsNative, /onPress=\{\(\) => submitEcho\(unverified, true\)\}/);
  const codeNative = read("apps/mobile/src/components/stage/CodeGridNative.tsx");
  assert.match(codeNative, /disabled=\{awaitingNext \|\| running \|\| plan\.length === 0 \|\| !!hostUnavailable \|\| !!hostPending\}/, "code grid: Go closed under a definitive refusal and while the host's resend is on the wire");
  assert.match(codeNative, /if \(rerun && appliedHostKeyRef\.current !== hostKeyAtRun\) return;\s*submitPlan\(ran, rerun\);/, "code grid: a rerun overlapping the host's resend never submits a second time");
  assert.match(codeNative, /const discardUnverified = \(\) => \{\s*if \(!unverifiedRef\.current\) return;\s*setUnverified\(null\);\s*setCoachLine\(scene\.prompt\);\s*onDiscardUnverified\?\.\(\);/, "code grid: editing the unverified plan forgets the resend");
  // The web renderers carry the same seam (the two platforms agree on the rule).
  for (const file of ["apps/web/src/components/learner/stage/RhythmPads.tsx", "apps/web/src/components/learner/stage/CodeGrid.tsx", "apps/web/src/components/learner/stage/band/useSupportLadderCore.ts"]) {
    const web = read(file);
    assert.match(web, /appliedHostKeyRef\.current = hostKey;/, `${file}: once per key`);
    assert.match(web, /hostUnavailable \? tStage\("unverifiedOnline"\) : online === true \? t\("unverifiedOnline"\) : t\("unverified"\)/, `${file}: copy per cause`);
  }
  // The card: role=alert only for the failure; polite otherwise; a ≥44pt retry; reader focus moves to it.
  assert.match(card, /accessibilityRole=\{presentation\.role === "alert" \? "alert" : undefined\}/);
  assert.match(card, /accessibilityLiveRegion=\{presentation\.role === "alert" \? "assertive" : "polite"\}/);
  assert.match(card, /minHeight: 44/);
  assert.match(card, /minWidth: 44/);
  assert.match(card, /AccessibilityInfo\.setAccessibilityFocus\(tag\)/);
  // F1: the unavailable state's exit is a real ≥44pt control that takes the reader's focus, rendered only from the mapper.
  assert.match(card, /testID="attempt-sync-leave"/);
  assert.match(card, /tone === "failed" \? retryRef\.current : tone === "unavailable" \? leaveRef\.current : null/);
  assert.match(card, /presentation\.leave && onLeave/);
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

test("fix 4 (verify-3 F1/F2/F3): the host's in-flight resend locks the native renderers' own resend, the hook honours a discard while pending, and the renderer-owned retry takes the reader's focus on an online loss", () => {
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  const shell = read("apps/mobile/src/components/lessonShell.tsx");
  const hook = read("apps/web/src/lib/lesson-shell/useLessonSession.ts");
  // F1: the screen surfaces the hook's in-flight state (`attemptSync.phase === "pending"`) and the
  // native StepActivity hands it to both self-retrying renderers (the web shell does the same).
  assert.match(stage, /const attemptPending = session\.attemptSync\?\.phase === "pending";/);
  assert.match(stage, /hostPending=\{attemptPending\}/);
  assert.match(shell, /hostPending\?: boolean;/);
  assert.match(shell, /<CodeGridNative[\s\S]*?onDiscardUnverified=\{props\.onDiscardUnverified\}\s*hostPending=\{props\.hostPending\}/);
  assert.match(shell, /<RhythmPadsNative[\s\S]*?hostUnavailable=\{props\.hostUnavailable\}\s*hostPending=\{props\.hostPending\}/);
  const webShell = read("apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx");
  assert.match(webShell, /const attemptPending = view\.attemptSync\?\.phase === "pending";/);
  assert.match(webShell, /hostPending=\{attemptPending\}/);
  // F2: the shared hook (one module for both platforms) honours "change my answer" while the
  // attempt's resend is still on the wire — the failed send then clears the state instead of
  // re-arming the reconnect with abandoned work; a landed verdict stays committed.
  assert.match(hook, /const discardedKeyRef = React\.useRef<string \| null>\(null\);/);
  assert.match(
    hook,
    /if \(!sync \|\| \(sync\.phase !== "failed" && sync\.phase !== "awaiting" && sync\.phase !== "pending"\)\) return;\s*lastAnswerArgsRef\.current = null;\s*if \(sync\.phase === "pending"\) \{\s*discardedKeyRef\.current = sync\.attemptKey;\s*return;\s*\}/,
    "discardAttempt() acts on a pending attempt too",
  );
  assert.match(
    hook,
    /if \(discardedKeyRef\.current === clientEventId\) \{\s*discardedKeyRef\.current = null;\s*setAttemptSync\(null\);\s*return null;\s*\}/,
    "a failed send of a discarded attempt leaves nothing to resend",
  );
  assert.match(hook, /if \(discardedKeyRef\.current === clientEventId\) discardedKeyRef\.current = null;\s*setErrorCode\(null\);/, "a landed verdict of a discarded attempt stays committed");
  for (const [name, source, control] of [
    ["RhythmPadsNative", read("apps/mobile/src/components/stage/RhythmPadsNative.tsx"), "retryRef"],
    ["CodeGridNative", read("apps/mobile/src/components/stage/CodeGridNative.tsx"), "goRef"],
  ] as const) {
    assert.match(source, /hostPending\?: boolean;/, `${name}: hostPending prop`);
    // F3: the reader's focus moves to the renderer-owned retry once per held submission, only on an
    // ONLINE loss with a resend on offer (never offline, never under a definitive refusal).
    assert.match(
      source,
      new RegExp(
        `if \\(!unverified \\|\\| online !== true \\|\\| hostUnavailable\\) return;\\s*const tag = ${control}\\.current \\? findNodeHandle\\(${control}\\.current\\) : null;\\s*if \\(tag\\) AccessibilityInfo\\.setAccessibilityFocus\\(tag\\);`,
      ),
      `${name}: focus lands on the renderer-owned retry on an online loss`,
    );
    assert.match(source, new RegExp(`ref=\\{${control}\\}`), `${name}: the retry control carries the focus ref`);
  }
  const padsNative = read("apps/mobile/src/components/stage/RhythmPadsNative.tsx");
  assert.match(padsNative, /disabled=\{awaitingNext \|\| !!hostPending\}/, "pads: 'Send it again' is disabled while the host's resend is on the wire");
  const codeNative = read("apps/mobile/src/components/stage/CodeGridNative.tsx");
  assert.match(codeNative, /if \(awaitingNext \|\| running \|\| plan\.length === 0 \|\| resolvedRef\.current \|\| hostUnavailable \|\| hostPending\) return;/, "code grid: no run while the host's resend is on the wire");
  // The web twins agree (same rule on both platforms).
  const padsWeb = read("apps/web/src/components/learner/stage/RhythmPads.tsx");
  assert.match(padsWeb, /disabled=\{awaitingNext \|\| !!hostPending\}/);
  assert.match(padsWeb, /if \(!unverified \|\| online !== true \|\| hostUnavailable\) return;\s*const retry = retryRef\.current;\s*if \(!retry \|\| retry\.disabled\) return;\s*retry\.focus\(\);/);
  const codeWeb = read("apps/web/src/components/learner/stage/CodeGrid.tsx");
  assert.match(codeWeb, /\|\| !!hostUnavailable \|\| !!hostPending\}/);
  const ladder = read("apps/web/src/components/learner/stage/band/useSupportLadderCore.ts");
  assert.match(ladder, /if \(resolvedRef\.current \|\| pendingRef\.current \|\| hostPendingRef\.current\) return "dropped";/, "band ladder: nothing is sent (or released) while the host's resend is on the wire");
  assert.match(ladder, /unverifiedRef\.current = resendOfHeld \? \{ response, opts \} : previouslyHeld;/, "band ladder: a host-refused different response restores the held one");
  assert.match(ladder, /pending: pending \|\| hostPending === true,/);
  const rail = read("apps/web/src/components/learner/stage/band/BandSupportRail.tsx");
  assert.match(rail, /min-h-11 min-w-11/, "band rail: the retry is a ≥44px target");
  assert.match(rail, /if \(!unverifiedSeq \|\| online !== true\) return;\s*const retry = retryRef\.current;\s*if \(!retry \|\| retry\.disabled\) return;\s*retry\.focus\(\);/);
});

test("fix 5 (verify-4 F1/F2): a resend on the wire is never a second 'did not save' alert on either surface, and a discard inside the pre-pending window of the resend is honoured by the shared hook", () => {
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  const webShell = read("apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx");
  const hook = read("apps/web/src/lib/lesson-shell/useLessonSession.ts");
  // F1 (native): the legacy assertive `lesson-session-error` line yields to the card whenever the
  // hook describes the attempt AT ALL — `pending` included (the card renders nothing on purpose
  // while a resend is on the wire; the learner's retry or the reconnect's is never a second alert).
  assert.match(stage, /const attemptCardCoversFailure = !sceneOwnsAnswerFailure && session\.attemptSync != null;/);
  assert.doesNotMatch(
    stage,
    /session\.attemptSync\?\.phase === "failed" \|\| session\.attemptSync\?\.phase === "awaiting"/,
    "the native screen no longer keeps the line for the pending window",
  );
  assert.match(stage, /!\(session\.errorCode === "answer" && attemptCardCoversFailure\)/);
  assert.match(stage, /accessibilityRole="alert" accessibilityLiveRegion="assertive" testID="lesson-session-error"/, "the line itself is unchanged for a lost SAVE");
  // F1 (web twin): the same rule on the web shell.
  assert.match(webShell, /!\(view\.errorCode === "answer" && view\.attemptSync != null\) && \(/);
  assert.doesNotMatch(webShell, /view\.attemptSync\?\.phase === "failed" \|\| view\.attemptSync\?\.phase === "awaiting"/);
  // F1 (shared hook): a new send supersedes the stale answer failure the moment it starts, so the
  // code the shells render is never "answer" while the attempt is `pending` (a lost send re-sets
  // it; a landed verdict clears it as before).
  assert.match(
    hook,
    /setErrorCode\(\(code\) => \(code === "answer" \? null : code\)\);\s*setAttemptSync\(\{ phase: "pending", attemptKey: clientEventId, stepId: step\.id, retries, \.\.\.\(restored \? \{ restored: true \} : \{\}\) \}\);/,
    "the pending state starts with no stale answer failure (fix 7: and carries a restored attempt's mark)",
  );
  // F2 (shared hook): every discard bumps a generation; `answer()` snapshots it on entry and, after
  // the awaited device record (real SecureStore I/O on the device) and before `pending`, treats a
  // bumped generation as a discard of THIS key — the send goes out under the same key, a lost send
  // then leaves nothing to resend, a landed verdict stays committed.
  assert.match(hook, /const discardGenRef = React\.useRef\(0\);/);
  assert.match(hook, /const discardAttempt = React\.useCallback\(\(\) => \{\s*(\/\/[^\n]*\n\s*)*discardGenRef\.current \+= 1;\s*const sync = attemptSyncRef\.current;/, "every branch of discardAttempt() bumps the generation");
  assert.match(hook, /busyRef\.current = true;\s*(\/\/[^\n]*\n\s*)*const discardGen = discardGenRef\.current;\s*try \{/, "answer() snapshots the generation on entry");
  assert.match(
    hook,
    /if \(discardGenRef\.current !== discardGen\) \{\s*discardedKeyRef\.current = clientEventId;\s*lastAnswerArgsRef\.current = null;\s*\}/,
    "a discard inside the pre-pending window marks this key discarded and forgets the exact send",
  );
  // The check sits AFTER the device read-back and BEFORE the pending state (the window it closes).
  const readBack = hook.indexOf("(await readPendingAttemptSafely(pendingStoreRef.current, sessionId))?.clientEventId === clientEventId;");
  const genCheck = hook.indexOf("if (discardGenRef.current !== discardGen) {");
  const pendingSet = hook.indexOf('setAttemptSync({ phase: "pending", attemptKey: clientEventId, stepId: step.id, retries, ...(restored ? { restored: true } : {}) });');
  assert.ok(readBack >= 0 && genCheck > readBack && pendingSet > genCheck, "generation check between the device read-back and the pending state");
});

test("fix 6 (verify-5 F1/F2/F3): focus continuity after a recovery, the honest header chip beside an unsynced attempt, and the awaiting state surviving a restart — same rule on both surfaces", () => {
  // F2 (mapper twin): the chip's fold is decided by ONE pure rule, identical on both platforms over the state space.
  const base = { attemptKey: "k-1", stepId: "s-1" };
  const unsyncedCases: Array<AttemptSyncState | null> = [
    null,
    { phase: "pending", ...base, retries: 0 },
    { phase: "pending", ...base, retries: 1 },
    { phase: "awaiting", ...base, retries: 0, savedOnDevice: true, code: "NETWORK" },
    { phase: "awaiting", ...base, retries: 0, savedOnDevice: false, code: null },
    { phase: "failed", ...base, retries: 0, savedOnDevice: true, code: "NETWORK", retryable: true },
    { phase: "failed", ...base, retries: 2, savedOnDevice: true, code: "answer_not_saved", retryable: true },
    { phase: "failed", ...base, retries: 0, savedOnDevice: false, code: "idempotency_key_reused", retryable: true },
    { phase: "failed", ...base, retries: 0, savedOnDevice: false, code: "attempt_key_collision", retryable: false },
    { phase: "failed", ...base, retries: 0, savedOnDevice: true, code: "session_not_found", retryable: false },
    { phase: "committed", ...base, retries: 1, receiptId: "row-1", eventType: "answer_correct", recordedAt: "t", replayed: true, credited: false, guided: false, advance: true },
  ];
  const expected = [false, false, true, true, true, true, true, false, false, false, false];
  unsyncedCases.forEach((state, i) => {
    assert.equal(isAttemptUnsynced(state), expected[i], `mobile isAttemptUnsynced case ${i}`);
    assert.equal(webIsAttemptUnsynced(state), expected[i], `web isAttemptUnsynced case ${i}`);
  });

  // F2 (native screen + W2 chip): the screen folds the unsynced attempt into the chip's honest
  // "saving" treatment with the "Saved · syncing" label; the W2 chip renders that label.
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  const w2 = read("apps/mobile/src/components/lessonShellW2.tsx");
  assert.match(stage, /deriveSessionChipState\(\{ offline, status: session\.status, resumedFlash, attemptUnsynced: isAttemptUnsynced\(session\.attemptSync\) \}\)/);
  assert.match(stage, /const chipLabel = chipState === "saving" && session\.status !== "saving" \? t\("session\.syncing"\) : undefined;/);
  assert.match(stage, /sessionLabel=\{chipLabel\}/);
  assert.match(w2, /attemptUnsynced\?: boolean;/);
  assert.match(w2, /if \(args\.resumedFlash\) return "resumed";\s*if \(args\.attemptUnsynced\) return "saving";\s*return "saved";/, "offline / saving / complete / resumed still win; an unsynced attempt reads 'saving', never 'saved'");
  assert.match(w2, /\{label \?\? t\(`session\.\$\{state\}`\)\}/, "the chip renders the honest label when the screen hands one");
  assert.match(w2, /<SessionChip state=\{sessionState\} label=\{sessionLabel\} \/>/);
  // The web shell's twin rule.
  const webShell = read("apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx");
  assert.match(webShell, /const attemptUnsynced = isAttemptUnsynced\(view\.attemptSync\);/);
  assert.match(webShell, /view\.syncState === "syncing" \|\| attemptUnsynced\s*\? "saving"/);
  // The label the chip uses exists in every catalog (mobile now renders it too).
  for (const locale of LOCALES) {
    const session = (JSON.parse(read(`apps/web/messages/${locale}.json`)) as { learner: { lesson: { session: Record<string, string> } } }).learner.lesson.session;
    assert.equal(typeof session.syncing, "string", `${locale}: session.syncing`);
    assert.notEqual(session.syncing, session.saved, `${locale}: syncing ≠ saved`);
  }

  // F1 (native card): after a recovery control took the reader's focus, a status tone that unmounts it
  // moves the focus onto the card (kept open across `awaiting`, concluded by a landed receipt); a
  // passive flow (no recovery control ever focused) moves nothing.
  const card = read("apps/mobile/src/components/AttemptSyncCard.tsx");
  assert.match(card, /const cardRef = React\.useRef<View \| null>\(null\);/);
  assert.match(card, /const recoveringRef = React\.useRef\(false\);/);
  assert.match(card, /if \(tone === "failed" \|\| tone === "unavailable"\) \{\s*recoveringRef\.current = true;/);
  assert.match(card, /else if \(tone === null \|\| !recoveringRef\.current\) \{\s*return;/, "pending / scene-owned / passive: nothing moves");
  assert.match(card, /if \(tone !== "awaiting"\) recoveringRef\.current = false;\s*target = cardRef\.current;/);
  assert.match(card, /ref=\{cardRef\}/);
  assert.match(card, /\}, \[tone, attemptKey, retries, phase\]\);/);
  // The web card's twin: the same rule, focus reclaimed only when it really fell to the document start.
  const webCard = read("apps/web/src/components/learner/lesson-shell/AttemptSyncStatus.tsx");
  assert.match(webCard, /tabIndex=\{-1\}/, "web: the card is focusable by script only");
  assert.match(webCard, /if \(!active \|\| active === document\.body\) cardRef\.current\?\.focus\(\{ preventScroll: true \}\);/);
  assert.match(webCard, /if \(tone !== "awaiting"\) recoveringRef\.current = false;/);

  // F3 (shared hook + C04 record): the device record carries the request metadata, prepare/resume
  // re-presents a remembered attempt for the step on stage as `awaiting` and the reconnect rule runs
  // on that hydration too (the hook may have mounted online), so the SAME key is resent by the hook.
  const store = read("apps/web/src/lib/lesson-shell/pendingAttemptStore.ts");
  assert.match(store, /inputMode\?: string;\s*hintsUsed\?: number;/, "additive record fields");
  assert.match(store, /if \(attempt\.inputMode !== undefined\) rec\.inputMode = attempt\.inputMode;\s*if \(attempt\.hintsUsed !== undefined\) rec\.hintsUsed = attempt\.hintsUsed;/, "the native per-session record carries them");
  const hook = read("apps/web/src/lib/lesson-shell/useLessonSession.ts");
  assert.match(hook, /pendingAttemptRef\.current = \{\s*stepId: step\.id,\s*input,\s*clientEventId,\s*inputMode,\s*hintsUsed: Math\.max\(revealedHints\.length, opts\?\.hintsUsed \?\? 0\),\s*\.\.\.\(opts\?\.work \? \{ work: opts\.work \} : \{\}\),\s*\.\.\.\(opts\?\.studio \? \{ studio: opts\.studio \} : \{\}\),\s*\};/);
  assert.match(hook, /function pendingAttemptAnswerArgs\(/);
  assert.match(hook, /if \(typeof record\.inputMode !== "string"\) return null;/, "a record without the metadata is never resent on the learner's behalf");
  assert.match(hook, /answerRequestSchema\.shape\.inputMode\.safeParse\(record\.inputMode\)/, "the input mode is validated against the wire schema");
  assert.match(hook, /if \(cancelled \|\| !record \|\| record\.stepId !== rememberedStepId \|\| record\.refused\) return;\s*if \(busyRef\.current \|\| attemptEpochRef\.current !== rememberedEpoch\) return;/, "only the step on stage, never a refused record, never over live work");
  // A definitive refusal is remembered ON the record (the key stays bound — C04's rebind probe holds).
  assert.match(hook, /else if \(!answerFailureRetryable\(result\.error\) && pendingAttemptRef\.current\) \{\s*(\/\/[^\n]*\n\s*)*pendingAttemptRef\.current = \{ \.\.\.pendingAttemptRef\.current, refused: true \};/);
  assert.match(store, /refused\?: boolean;/);
  assert.match(
    hook,
    /setAttemptSync\(\{\s*phase: "awaiting",\s*attemptKey: record\.clientEventId,\s*stepId: record\.stepId,\s*retries: 0,\s*savedOnDevice: true,\s*code: null,\s*(\/\/[^\n]*\n\s*)*restored: true,\s*\}\);\s*setAttemptResendTick\(\(n\) => n \+ 1\);/,
    "the hydrated attempt is re-presented as awaiting, saved on device, and (fix 7) marked restored",
  );
  assert.match(hook, /void retryAnswerRef\.current\(\);\s*\}, \[online, attemptResendTick\]\);/, "the reconnect rule re-runs on hydration");
  // The epoch is bumped by every send, advance and re-prepare.
  assert.match(hook, /try \{\s*(\/\/[^\n]*\n\s*)*attemptEpochRef\.current \+= 1;/, "answer() bumps the epoch on entry");
  assert.match(hook, /pendingAttemptRef\.current = null;\s*attemptEpochRef\.current \+= 1;/, "advanceTo bumps it");
  assert.match(hook, /discardedKeyRef\.current = null;\s*attemptEpochRef\.current \+= 1;/, "the re-prepare reset bumps it");
});

test("fix 7 (verify-6 F1): an attempt rebuilt from the device record is presented by the card whatever the scene's ownership — no renderer can own a snapshot it never made — identically on both platforms", () => {
  const base = { attemptKey: "k-1", stepId: "s-1" };
  const restoredAwaiting: AttemptSyncState = { phase: "awaiting", ...base, retries: 0, savedOnDevice: true, code: null, restored: true };
  const restoredFailed: AttemptSyncState = { phase: "failed", ...base, retries: 1, savedOnDevice: true, code: "NETWORK", retryable: true, restored: true };
  const restoredKeyRefused: AttemptSyncState = { phase: "failed", ...base, retries: 1, savedOnDevice: false, code: "attempt_key_collision", retryable: false, restored: true };
  const restoredUnavailable: AttemptSyncState = { phase: "failed", ...base, retries: 1, savedOnDevice: true, code: "session_not_found", retryable: false, restored: true };
  const plainAwaiting: AttemptSyncState = { phase: "awaiting", ...base, retries: 0, savedOnDevice: true, code: null };
  const plainFailed: AttemptSyncState = { phase: "failed", ...base, retries: 1, savedOnDevice: true, code: "NETWORK", retryable: true };
  const ownerships: SceneFailureOwnership[] = [true, "offline", false];
  for (const sceneOwnsFailure of ownerships) {
    for (const offline of [true, false]) {
      for (const state of [restoredAwaiting, restoredFailed, restoredKeyRefused, restoredUnavailable, plainAwaiting, plainFailed]) {
        assert.deepEqual(
          attemptSyncPresentation(state, { sceneOwnsFailure, offline }),
          webAttemptSyncPresentation(state, { sceneOwnsFailure, offline }),
          JSON.stringify({ state, sceneOwnsFailure, offline }),
        );
      }
      const label = JSON.stringify({ sceneOwnsFailure, offline });
      // A restored awaiting attempt is ALWAYS the card's: polite status, static glyph, no retry; the body is the
      // device-save promise offline and "checking it now" online (never "once you're back online" to a learner online).
      const a = attemptSyncPresentation(restoredAwaiting, { sceneOwnsFailure, offline });
      assert.ok(a, `restored awaiting renders for ${label}`);
      assert.equal(a.tone, "awaiting");
      assert.equal(a.role, "status");
      assert.equal(a.glyph, "◔");
      assert.equal(a.retry, false);
      assert.equal(a.bodyKey, offline ? "awaitingBody" : "awaitingRestoredBody", label);
      // The hook's own resend of a restored attempt, lost ONLINE, is the card's alert + retry even on a self-retrying scene;
      // offline it reads awaiting.
      const f = attemptSyncPresentation(restoredFailed, { sceneOwnsFailure, offline });
      assert.ok(f, `restored failed renders for ${label}`);
      if (offline) {
        assert.equal(f.tone, "awaiting", label);
        assert.equal(f.bodyKey, "awaitingBody", label);
      } else {
        assert.equal(f.tone, "failed", label);
        assert.equal(f.role, "alert", label);
        assert.equal(f.retry, true, label);
        assert.equal(f.labelKey, "failedTitle", label);
      }
      // Refusals keep their own honest copy; the mark changes nothing there.
      assert.equal(attemptSyncPresentation(restoredKeyRefused, { sceneOwnsFailure, offline })?.labelKey, "keyRefusedTitle", label);
      assert.equal(attemptSyncPresentation(restoredUnavailable, { sceneOwnsFailure, offline })?.tone, "unavailable", label);
    }
  }
  // Control: WITHOUT the mark the renderer that holds the snapshot still owns the state (unchanged since fix 1).
  assert.equal(attemptSyncPresentation(plainAwaiting, { sceneOwnsFailure: "offline", offline: true }), null);
  assert.equal(attemptSyncPresentation(plainAwaiting, { sceneOwnsFailure: true, offline: true }), null);
  assert.equal(attemptSyncPresentation(plainFailed, { sceneOwnsFailure: true, offline: false }), null);
  assert.equal(attemptSyncPresentation(plainAwaiting, { sceneOwnsFailure: false, offline: false })?.bodyKey, "awaitingBody", "an ordinary attempt never reads 'checking it now'");
  // The mark rides on the failure state only when the hook says so, and never onto an ordinary attempt's shape.
  const err = { code: "NETWORK", message: "Network error" };
  for (const online of [true, false]) {
    const ctx = { ...ATTEMPT, online, savedOnDevice: true, restored: true };
    assert.deepEqual(attemptSyncFromFailure(err, ctx), webAttemptSyncFromFailure(err, ctx));
    assert.equal(attemptSyncFromFailure(err, ctx).restored, true);
    assert.equal("restored" in attemptSyncFromFailure(err, { ...ATTEMPT, online, savedOnDevice: true }), false);
    assert.equal("restored" in attemptSyncFromFailure(err, { ...ATTEMPT, online, savedOnDevice: true, restored: false }), false);
  }
  // A restored attempt is unsynced like any other: the header chip reads "Saved · syncing" on both surfaces.
  assert.equal(isAttemptUnsynced(restoredAwaiting), true);
  assert.equal(isAttemptUnsynced(restoredFailed), true);

  // The shared hook: the hydration marks the attempt; `retryAnswer` (the reconnect, the card's "Try again") flags its
  // one `answer()` call as the hook's own resend, which keeps the mark for the same key; any other send drops it.
  const hook = read("apps/web/src/lib/lesson-shell/useLessonSession.ts");
  assert.match(hook, /const hookResendRef = React\.useRef\(false\);/);
  assert.match(hook, /const hookResend = hookResendRef\.current;\s*hookResendRef\.current = false;/, "consumed on entry, whatever happens next");
  assert.match(hook, /const restored = hookResend && !!previousSync && previousSync\.attemptKey === clientEventId && previousSync\.restored === true;/);
  assert.match(hook, /setAttemptSync\(\{ phase: "pending", attemptKey: clientEventId, stepId: step\.id, retries, \.\.\.\(restored \? \{ restored: true \} : \{\}\) \}\);/);
  assert.match(hook, /savedOnDevice: savedOnDevice && !isAttemptKeyReused\(result\.error\),\s*restored,\s*\}\),/, "the failure state carries the mark");
  assert.match(hook, /hookResendRef\.current = true;\s*return answer\(args\.response, args\.inputMode, args\.opts\);/, "retryAnswer is the hook's own resend");
  // Both cards hand the mapper the scene's ownership and let the mapper decide (the rule lives in ONE place).
  const card = read("apps/mobile/src/components/AttemptSyncCard.tsx");
  const webCard = read("apps/web/src/components/learner/lesson-shell/AttemptSyncStatus.tsx");
  assert.match(card, /const presentation = attemptSyncPresentation\(state, \{ sceneOwnsFailure, offline \}\);/);
  assert.match(webCard, /const presentation = attemptSyncPresentation\(state, \{ sceneOwnsFailure, offline: !online \}\);/);
  // The one new copy key exists in every catalog and stays distinct from the offline promise (checked per locale below too).
  for (const locale of LOCALES) {
    const copy = (JSON.parse(read(`apps/web/messages/${locale}.json`)) as { learner: { lesson: { attemptSync: Record<string, string> } } }).learner.lesson.attemptSync;
    assert.equal(typeof copy.awaitingRestoredBody, "string", `${locale}: awaitingRestoredBody`);
    assert.notEqual(copy.awaitingRestoredBody, copy.awaitingBody, `${locale}: 'checking it now' ≠ 'once you're back online'`);
    assert.notEqual(copy.awaitingRestoredBody, copy.awaitingMemoryBody, `${locale}: distinct from the memory-only body`);
  }
});

test("fix 8 (verify-7 F1): the verdict the hook's own resend lands for a RESTORED attempt is rendered by the Stage on both platforms — applied to the fresh board once the learner is working, never skipping the beats, once per key; an unmarked verdict still needs a held snapshot", () => {
  // The shared hook (consumed by the native stage by alias) marks exactly that verdict.
  const hook = read("apps/web/src/lib/lesson-shell/useLessonSession.ts");
  assert.match(hook, /lastAnswer: \{ (?:submittedAt\?: number; )?attemptKey: string; verdict: AnswerResponse; restored\?: boolean \} \| null;/, "the view type carries the mark");
  assert.match(
    hook,
    /setLastAnswer\(\{ (?:\.\.\.\(!restored && !hookResend \? \{ submittedAt \} : \{\}\), )?attemptKey: clientEventId, verdict, \.\.\.\(restored \? \{ restored: true \} : \{\}\) \}\);/,
    "the landed verdict carries the fix-7 mark only when the hook resent a restored attempt itself",
  );
  const screen = read("apps/mobile/src/screens/TutorStage.tsx");
  assert.match(screen, /hostVerdict=\{session\.lastAnswer\}/, "the native screen hands the shell the hook's verdict, mark included");
  assert.match(read("apps/mobile/src/components/lessonShell.tsx"), /hostVerdict\?: \{ attemptKey: string; verdict: AnswerResponse; restored\?: boolean \} \| null;/);
  assert.match(read("apps/web/src/components/learner/lesson-shell/StepActivity.tsx"), /hostVerdict\?: \{ attemptKey: string; verdict: AnswerResponse; restored\?: boolean \} \| null;/);

  // Both Stage twins: the fix-1 branch (held snapshot → apply) is kept; a restored verdict is applied at once
  // while working, parked through loading / instruction and applied by the phase effect; an unmarked verdict
  // on a board without a snapshot is still not applied; a cleared host verdict drops the parked one.
  const stages: Array<[string, string]> = [
    ["web", read("apps/web/src/components/learner/stage/StageScene.tsx")],
    ["native", read("apps/mobile/src/components/stage/StageSceneNative.tsx")],
  ];
  for (const [label, src] of stages) {
    assert.match(src, /hostVerdict\?: \{ attemptKey: string; verdict: [^}]*; restored\?: boolean \} \| null;/, `${label}: prop type carries the mark`);
    assert.match(src, /const deferredRestoredVerdictRef = React\.useRef<.+ \| null>\(null\);/, `${label}: the parked restored verdict`);
    assert.match(src, /if \(!hostVerdict\) \{\s*(?:\/\/[^\n]*\n\s*)?deferredRestoredVerdictRef\.current = null;\s*return;\s*\}/, `${label}: a cleared host verdict drops the parked one`);
    assert.match(src, /if \(!hostKey \|\| appliedHostKeyRef\.current === hostKey\) return;\s*appliedHostKeyRef\.current = hostKey;/, `${label}: once per attempt key`);
    assert.match(
      src,
      /if \(held\.phase === "awaiting" && held\.unverified\) \{\s*renderLandedVerdictRef\.current\(hostVerdict\.verdict, held\.attempts\);\s*return;\s*\}/,
      `${label}: the fix-1 branch (a held snapshot) is unchanged`,
    );
    assert.match(src, /if \(hostVerdict\.restored !== true\) return;/, `${label}: an unmarked verdict without a snapshot is not applied`);
    assert.match(
      src,
      /if \(held\.phase === "working"\) \{\s*renderLandedVerdictRef\.current\(hostVerdict\.verdict, held\.attempts\);\s*return;\s*\}/,
      `${label}: applied at once while working`,
    );
    assert.match(
      src,
      /if \(held\.phase === "loading" \|\| held\.phase === "instruction"\) deferredRestoredVerdictRef\.current = hostVerdict\.verdict;/,
      `${label}: parked through the beats, never skipping them`,
    );
    assert.match(
      src,
      /if \(state\.phase !== "working" \|\| !deferredRestoredVerdictRef\.current\) return;\s*const verdict = deferredRestoredVerdictRef\.current;\s*deferredRestoredVerdictRef\.current = null;\s*renderLandedVerdictRef\.current\(verdict, state\.attempts\);/,
      `${label}: applied when the phase turns working`,
    );
  }
  // Neither twin skips a beat itself: the only writers of `toWorking` are the learner's "Let's go" (the parked
  // verdict is applied by the phase effect, not by forcing the phase).
  for (const [label, src] of stages) {
    assert.doesNotMatch(src, /deferredRestoredVerdictRef[^\n]*toWorking|toWorking[^\n]*deferredRestoredVerdictRef/, `${label}: the parked verdict never forces the phase`);
  }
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
  "savedPracticeLabel",
  "savedPracticeBody",
  "awaitingMemoryBody",
  "keyRefusedTitle",
  "keyRefusedBody",
  "unavailableTitle",
  "unavailableBody",
  "leave",
  "awaitingRestoredBody",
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
    // F1 / F3 / F5: the new states stay distinct from the ones they must never be confused with.
    assert.notEqual(c.unavailableTitle, c.failedTitle, locale);
    assert.notEqual(c.keyRefusedTitle, c.failedTitle, locale);
    assert.notEqual(c.savedPracticeLabel, c.verifiedLabel, locale);
    assert.notEqual(c.savedPracticeLabel, c.savedLabel, locale);
    assert.notEqual(c.awaitingMemoryBody, c.awaitingBody, locale);
    // F2: the Stage's online copy exists in every catalog and never claims "back online".
    const stageCopy = (JSON.parse(read(`apps/web/messages/${locale}.json`)) as { learner: { lesson: { stage: Record<string, string> & { band: Record<string, string> } } } }).learner.lesson.stage;
    assert.equal(typeof stageCopy.unverifiedOnline, "string", `${locale}: stage.unverifiedOnline`);
    assert.notEqual(stageCopy.unverifiedOnline, stageCopy.unverified, locale);
    // Fix 3: the self-retrying renderers' online copy exists in every catalog, distinct from the offline
    // copy and from the Stage's short status (it still invites the resend), with no placeholders.
    assert.equal(typeof stageCopy.band.unverifiedOnline, "string", `${locale}: stage.band.unverifiedOnline`);
    assert.ok(stageCopy.band.unverifiedOnline.trim().length > 0, locale);
    assert.notEqual(stageCopy.band.unverifiedOnline, stageCopy.band.unverified, locale);
    assert.notEqual(stageCopy.band.unverifiedOnline, stageCopy.unverifiedOnline, locale);
    assert.deepEqual(placeholders(stageCopy.band.unverifiedOnline), []);
  }
  assert.deepEqual(placeholders(catalogs.en.savedPracticeBody), ["tutor"]);
  assert.deepEqual(placeholders(catalogs.en.verifiedBody), ["tutor"]);
  assert.deepEqual(placeholders(catalogs.en.diagnosticLine), ["attempt", "code", "outbox", "receipt", "session", "state"]);
});
