/**
 * B14 — baseline access-mode STATE derivation (pure; no DB, no Fastify).
 *
 * Pins the typed states the mobile access check renders:
 *   available | requires_permission | unavailable | pending_review
 * with their reason/source/retryable, the admissibility rule for a requested
 * primary response mode (a device attestation can satisfy
 * requires_permission, never unavailable/pending_review), the construct
 * restriction policy + the served-item suppression marker, and the
 * speech-eval capability client's degradation (unset URL / unreachable /
 * non-2xx / bad shape). ADR 0009 Rule A: no state carries a score-shaped
 * value.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ACCESS_MODE_KEYS,
  CONSTRUCT_SUPPORT_POLICY,
  constructRefuses,
  constructRestrictionsFor,
  deriveAccessModeStates,
  loadSpeechCapability,
  responseModeAdmissible,
  type AccessModeStatus,
  type SpeechCapability,
} from "../src/services/baseline-access-modes.js";
import { speechTagForLocale } from "../src/services/baseline-access-modes-loader.js";
import { EMPTY_ACCESS_CONTEXT, type BaselineAccessContext } from "../src/services/baseline-access-context.js";
import { applyReadAloudSuppression, hashPayload, type PreparedServing } from "../src/services/baseline-item-presenter.js";
import { makeSnapshot, type ScoredBankItem } from "../src/services/baseline-bank.js";

const READY: SpeechCapability = { reachable: true, configured: true, captureSupported: true, reasons: [], mode: "live" };

function byMode(states: AccessModeStatus[]) {
  return Object.fromEntries(states.map((s) => [s.mode, s])) as Record<AccessModeStatus["mode"], AccessModeStatus>;
}

test("every mode is reported exactly once, in canonical order, with no score-shaped field", () => {
  const states = deriveAccessModeStates({ accessContext: EMPTY_ACCESS_CONTEXT, pendingReview: null, speech: READY });
  assert.deepEqual(states.map((s) => s.mode), [...ACCESS_MODE_KEYS]);
  for (const s of states) {
    for (const key of Object.keys(s)) {
      assert.ok(!/theta|score|difficulty|placement|mastery/i.test(key), `${s.mode}.${key} is score-shaped`);
    }
    assert.ok(["available", "requires_permission", "unavailable", "pending_review"].includes(s.state));
    assert.equal(typeof s.retryable, "boolean");
    assert.equal(typeof s.required, "boolean");
  }
});

test("touch and keyboard are always available from the device; read-aloud is available and names its requiring source", () => {
  const plain = byMode(deriveAccessModeStates({ accessContext: EMPTY_ACCESS_CONTEXT, pendingReview: null, speech: READY }));
  assert.deepEqual([plain.touch.state, plain.keyboard.state, plain.readAloud.state], ["available", "available", "available"]);
  assert.equal(plain.readAloud.source, "device_default");
  assert.equal(plain.readAloud.required, false);

  const ctx: BaselineAccessContext = { ...EMPTY_ACCESS_CONTEXT, requiresReadAloud: true, fieldSources: { requiresReadAloud: "iep_official" } };
  const required = byMode(deriveAccessModeStates({ accessContext: ctx, pendingReview: null, speech: READY }));
  assert.equal(required.readAloud.required, true);
  assert.equal(required.readAloud.source, "iep_official");
});

test("speech: ready service → requires_permission (microphone); the server never claims the device granted it", () => {
  const s = byMode(deriveAccessModeStates({ accessContext: EMPTY_ACCESS_CONTEXT, pendingReview: null, speech: READY })).speech;
  assert.equal(s.state, "requires_permission");
  assert.equal(s.permission, "microphone");
  assert.equal(s.reason, "microphone_permission");
  assert.equal(s.source, "speech_eval_capability");
  assert.equal(s.recovery?.action, "grant_microphone_permission");
});

test("speech: not configured → unavailable, not retryable; unreachable → unavailable, retryable", () => {
  const none = byMode(deriveAccessModeStates({
    accessContext: EMPTY_ACCESS_CONTEXT, pendingReview: null,
    speech: { reachable: false, configured: false, captureSupported: false, reasons: ["speech_service_not_configured"], mode: null },
  })).speech;
  assert.equal(none.state, "unavailable");
  assert.equal(none.reason, "speech_service_not_configured");
  assert.equal(none.source, "deployment_config");
  assert.equal(none.retryable, false);

  const down = byMode(deriveAccessModeStates({
    accessContext: EMPTY_ACCESS_CONTEXT, pendingReview: null,
    speech: { reachable: false, configured: true, captureSupported: false, reasons: ["speech_service_unreachable"], mode: null },
  })).speech;
  assert.equal(down.state, "unavailable");
  assert.equal(down.reason, "speech_service_unreachable");
  assert.equal(down.retryable, true);
  assert.equal(down.recovery?.action, "retry");
});

test("speech: the service's own refusal reasons are carried; consent needs an adult, a provider binding is retryable", () => {
  const consent = byMode(deriveAccessModeStates({
    accessContext: EMPTY_ACCESS_CONTEXT, pendingReview: null,
    speech: { reachable: true, configured: true, captureSupported: false, reasons: ["consent_required"], mode: "live" },
  })).speech;
  assert.equal(consent.state, "unavailable");
  assert.equal(consent.reason, "consent_required");
  assert.equal(consent.retryable, false);
  assert.equal(consent.recovery?.action, "record_speech_consent");

  const unbound = byMode(deriveAccessModeStates({
    accessContext: EMPTY_ACCESS_CONTEXT, pendingReview: null,
    speech: { reachable: true, configured: true, captureSupported: false, reasons: ["provider_unbound"], mode: "live" },
  })).speech;
  assert.equal(unbound.reason, "provider_unbound");
  assert.equal(unbound.retryable, true);

  const lang = byMode(deriveAccessModeStates({
    accessContext: EMPTY_ACCESS_CONTEXT, pendingReview: null,
    speech: { reachable: true, configured: true, captureSupported: false, reasons: ["language_unsupported"], mode: "live" },
  })).speech;
  assert.equal(lang.reason, "language_unsupported");
  assert.equal(lang.retryable, false);
});

test("partner / aac: no adult evidence → pending_review (adult_confirmation_required)", () => {
  const s = byMode(deriveAccessModeStates({ accessContext: EMPTY_ACCESS_CONTEXT, pendingReview: null, speech: READY }));
  for (const mode of ["partner", "aac"] as const) {
    assert.equal(s[mode].state, "pending_review", mode);
    assert.equal(s[mode].reason, "adult_confirmation_required", mode);
    assert.equal(s[mode].source, "adult_review", mode);
    assert.equal(s[mode].recovery?.action, "adult_confirm_access_profile", mode);
    assert.equal(s[mode].retryable, false, mode);
  }
});

test("partner / aac: a revision still awaiting review that declares AAC → pending_review (awaiting_adult_review) naming the revision", () => {
  const s = byMode(deriveAccessModeStates({
    accessContext: EMPTY_ACCESS_CONTEXT,
    pendingReview: { requiresAAC: true, responseMode: null, revisionId: "rev-9" },
    speech: READY,
  }));
  assert.equal(s.aac.state, "pending_review");
  assert.equal(s.aac.reason, "awaiting_adult_review");
  assert.equal(s.aac.source, "pending_revision");
  assert.equal(s.aac.recovery?.revisionId, "rev-9");
  assert.equal(s.partner.state, "pending_review");
  assert.equal(s.partner.reason, "awaiting_adult_review");
});

test("partner / aac: approved / official / primary-parent evidence → available, required, naming the source", () => {
  const approved: BaselineAccessContext = { ...EMPTY_ACCESS_CONTEXT, requiresAAC: true, fieldSources: { requiresAAC: "approved_revision" } };
  const a = byMode(deriveAccessModeStates({ accessContext: approved, pendingReview: null, speech: READY }));
  assert.equal(a.aac.state, "available");
  assert.equal(a.aac.source, "approved_revision");
  assert.equal(a.aac.required, true);
  assert.equal(a.partner.state, "available");

  // A primary parent's canonical "partner response" makes partner available but NOT aac.
  const parentPartner: BaselineAccessContext = { ...EMPTY_ACCESS_CONTEXT, responseMode: "partner", fieldSources: { responseMode: "primary_parent" } };
  const p = byMode(deriveAccessModeStates({ accessContext: parentPartner, pendingReview: null, speech: READY }));
  assert.equal(p.partner.state, "available");
  assert.equal(p.partner.source, "primary_parent");
  assert.equal(p.aac.state, "pending_review");

  // A speech response mode from an adult does not make partner available.
  const speechCtx: BaselineAccessContext = { ...EMPTY_ACCESS_CONTEXT, responseMode: "speech", fieldSources: { responseMode: "teacher" } };
  assert.equal(byMode(deriveAccessModeStates({ accessContext: speechCtx, pendingReview: null, speech: READY })).partner.state, "pending_review");
});

test("admissibility: available passes; requires_permission needs a 'granted' attestation; unavailable/pending_review never pass", () => {
  const s = byMode(deriveAccessModeStates({ accessContext: EMPTY_ACCESS_CONTEXT, pendingReview: null, speech: READY }));
  assert.deepEqual(responseModeAdmissible(s.touch, undefined), { ok: true });
  assert.deepEqual(responseModeAdmissible(s.speech, "granted"), { ok: true });
  const noAttest = responseModeAdmissible(s.speech, undefined);
  assert.equal(noAttest.ok, false);
  if (!noAttest.ok) {
    assert.equal(noAttest.state, "requires_permission");
    assert.equal(noAttest.reason, "microphone_permission_required");
  }
  const denied = responseModeAdmissible(s.speech, "denied");
  assert.equal(denied.ok && "never", false);
  if (!denied.ok) assert.equal(denied.reason, "microphone_permission_denied");
  const pending = responseModeAdmissible(s.partner, "granted");
  assert.equal(pending.ok, false);
  if (!pending.ok) assert.equal(pending.state, "pending_review");
  const down = byMode(deriveAccessModeStates({
    accessContext: EMPTY_ACCESS_CONTEXT, pendingReview: null,
    speech: { reachable: false, configured: true, captureSupported: false, reasons: ["speech_service_unreachable"], mode: null },
  })).speech;
  const unavailable = responseModeAdmissible(down, "granted");
  assert.equal(unavailable.ok, false);
  if (!unavailable.ok) {
    assert.equal(unavailable.state, "unavailable");
    assert.equal(unavailable.retryable, true);
  }
});

// ── construct restrictions ────────────────────────────────────────────────

function mkItem(id: string, skillId: string, subjectId: string): ScoredBankItem {
  return {
    baseline: { id, skillId, difficulty: 0, modalities: ["visual"], lightReading: true, discrimination: 1, subjectId },
    prompt: `Question ${id}`,
    choices: [{ id: "a", label: "A" }, { id: "b", label: "B" }],
    surface: "multiple_choice",
    answerKey: "a",
  };
}

test("construct policy: decoding (letter_sounds) refuses read-aloud; comprehension and math do not", () => {
  assert.equal(constructRefuses("letter_sounds", "readAloud"), true);
  assert.equal(constructRefuses("story_reading", "readAloud"), false);
  assert.equal(constructRefuses("counting", "readAloud"), false);
  assert.equal(constructRefuses(undefined, "readAloud"), false);
  assert.equal(constructRefuses("letter_sounds", "speech"), false);
  assert.deepEqual(Object.keys(CONSTRUCT_SUPPORT_POLICY), ["letter_sounds"]);
});

test("construct restrictions are derived from the bank's items (with counts); an unresolved bank reports the policy", () => {
  const snapshot = makeSnapshot({
    bankId: "b",
    bankVersion: "v1",
    items: [
      mkItem("rf1", "ccss-ela.K.RF.1", "ela"),
      mkItem("rf2", "ccss-ela.1.RF.3", "ela"),
      mkItem("rl1", "ccss-ela.K.RL.1", "ela"),
      mkItem("cc1", "ccss-math.K.CC.1", "math"),
    ],
  });
  const fromBank = constructRestrictionsFor(snapshot);
  assert.equal(fromBank.source, "bank");
  assert.deepEqual(fromBank.restrictions, [
    { construct: "letter_sounds", refuses: ["readAloud"], reason: "construct_measures_decoding", itemCount: 2 },
  ]);
  const mathOnly = constructRestrictionsFor(makeSnapshot({ bankId: "b", bankVersion: "v1", items: [mkItem("cc1", "ccss-math.K.CC.1", "math")] }));
  assert.deepEqual(mathOnly.restrictions, []);
  const policy = constructRestrictionsFor(null);
  assert.equal(policy.source, "policy");
  assert.deepEqual(policy.restrictions, [{ construct: "letter_sounds", refuses: ["readAloud"], reason: "construct_measures_decoding" }]);
});

function serving(area: string | undefined): PreparedServing {
  const payload: Record<string, unknown> = { servedActivityId: "x", prompt: "p", choices: [], surface: "multiple_choice", modalities: ["visual"], lightReading: true, ...(area ? { area } : {}) };
  return {
    payload,
    sourceMode: "reviewed_bank",
    fallbackReason: null,
    promptVersion: null,
    model: null,
    provider: null,
    payloadHash: hashPayload(payload),
    answerSpecHash: "sha256:spec",
    gates: { safetyResult: {}, curriculumValidation: {}, semanticEquivalence: {}, accessibilityResult: {}, readabilityResult: {}, biasReview: {} },
    blueprintItemKey: "x",
    scoredEligible: true,
    calibrationVersion: null,
  };
}

test("served-item suppression: a decoding item under read-aloud is marked construct_restricted on payload AND provenance, hash recomputed", () => {
  const refuses = (c: string | undefined) => constructRefuses(c, "readAloud");
  const marked = applyReadAloudSuppression(serving("letter_sounds"), { readAloudRequested: true, refuses });
  assert.equal(marked.payload.readAloudSuppressed, "construct_restricted");
  assert.equal(marked.payload.readAloudConstruct, "letter_sounds");
  assert.equal(marked.gates.accessibilityResult.readAloudSuppressed, "construct_restricted");
  assert.equal(marked.payloadHash, hashPayload(marked.payload), "hash covers the marked payload");
  assert.notEqual(marked.payloadHash, serving("letter_sounds").payloadHash);
  // The item itself is untouched: same prompt, choices, answer spec.
  assert.equal(marked.payload.prompt, "p");
  assert.equal(marked.answerSpecHash, "sha256:spec");
  assert.equal(marked.scoredEligible, true);

  // Not requested, or a construct that allows read-aloud: byte-identical serving.
  const untouched = applyReadAloudSuppression(serving("letter_sounds"), { readAloudRequested: false, refuses });
  assert.equal("readAloudSuppressed" in untouched.payload, false);
  assert.equal(untouched.payloadHash, serving("letter_sounds").payloadHash);
  const comprehension = applyReadAloudSuppression(serving("story_reading"), { readAloudRequested: true, refuses });
  assert.equal("readAloudSuppressed" in comprehension.payload, false);
  const noArea = applyReadAloudSuppression(serving(undefined), { readAloudRequested: true, refuses });
  assert.equal("readAloudSuppressed" in noArea.payload, false);
});

// ── speech-eval capability client ─────────────────────────────────────────

test("speech capability client: unset URL is not configured; it never throws", async () => {
  const out = await loadSpeechCapability({ learnerId: "l", lang: "en-US", env: {} as NodeJS.ProcessEnv, fetchImpl: (async () => { throw new Error("must not be called"); }) as unknown as typeof fetch });
  assert.deepEqual(out, { reachable: false, configured: false, captureSupported: false, reasons: ["speech_service_not_configured"], mode: null });
});

test("speech capability client: a network failure, a non-2xx and a bad shape all degrade to unreachable", async () => {
  const env = { SPEECH_EVAL_SVC_URL: "http://speech-eval.test" } as NodeJS.ProcessEnv;
  const failing = (async () => { throw new Error("ECONNREFUSED"); }) as unknown as typeof fetch;
  const down = await loadSpeechCapability({ learnerId: "l", lang: "en-US", env, fetchImpl: failing });
  assert.equal(down.reachable, false);
  assert.equal(down.configured, true);
  assert.deepEqual(down.reasons, ["speech_service_unreachable"]);

  const http500 = (async () => new Response("boom", { status: 500 })) as unknown as typeof fetch;
  const five = await loadSpeechCapability({ learnerId: "l", lang: "en-US", env, fetchImpl: http500 });
  assert.equal(five.reachable, false);
  assert.deepEqual(five.reasons, ["speech_eval_http_500"]);

  const noCapture = (async () => new Response(JSON.stringify({ mode: "live", languages: [] }), { status: 200, headers: { "content-type": "application/json" } })) as unknown as typeof fetch;
  const shape = await loadSpeechCapability({ learnerId: "l", lang: "en-US", env, fetchImpl: noCapture });
  assert.equal(shape.reachable, false);
  assert.deepEqual(shape.reasons, ["speech_eval_capture_missing"]);
});

test("speech capability client: forwards lang + learnerId + the caller's bearer, reads the capture verdict", async () => {
  const env = { SPEECH_EVAL_SVC_URL: "http://speech-eval.test/" } as NodeJS.ProcessEnv;
  const seen: { url?: string; auth?: string } = {};
  const fetchImpl = (async (url: string, init: RequestInit) => {
    seen.url = url;
    seen.auth = (init.headers as Record<string, string>).authorization;
    return new Response(JSON.stringify({ mode: "live", capture: { lang: "en-US", state: "degraded", captureSupported: true, reasons: [] } }), { status: 200 });
  }) as unknown as typeof fetch;
  const out = await loadSpeechCapability({ learnerId: "learner-1", lang: "en-US", authorization: "Bearer t", env, fetchImpl });
  assert.equal(seen.url, "http://speech-eval.test/api/speech-eval/capabilities?lang=en-US&learnerId=learner-1");
  assert.equal(seen.auth, "Bearer t");
  assert.deepEqual(out, { reachable: true, configured: true, captureSupported: true, reasons: [], mode: "live" });

  const refused = (async () => new Response(JSON.stringify({ mode: "live", capture: { captureSupported: false, reasons: ["consent_required"] } }), { status: 200 })) as unknown as typeof fetch;
  const c = await loadSpeechCapability({ learnerId: "learner-1", lang: "en-US", env, fetchImpl: refused });
  assert.equal(c.captureSupported, false);
  assert.deepEqual(c.reasons, ["consent_required"]);
});

test("speech capability client: honours the timeout as unreachable", async () => {
  const env = { SPEECH_EVAL_SVC_URL: "http://speech-eval.test" } as NodeJS.ProcessEnv;
  const hanging = ((_: string, init: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init.signal?.addEventListener("abort", () => reject(new Error("aborted")));
    })) as unknown as typeof fetch;
  const out = await loadSpeechCapability({ learnerId: "l", lang: "en-US", env, fetchImpl: hanging, timeoutMs: 10 });
  assert.equal(out.reachable, false);
  assert.deepEqual(out.reasons, ["speech_service_unreachable"]);
});

test("learner locale → speech-eval BCP-47 tag", () => {
  assert.equal(speechTagForLocale("en"), "en-US");
  assert.equal(speechTagForLocale("es"), "es-ES");
  assert.equal(speechTagForLocale("pt-BR"), "pt-BR");
  assert.equal(speechTagForLocale(null), "en-US");
  assert.equal(speechTagForLocale("xx"), "xx");
});
