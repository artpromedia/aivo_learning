/**
 * B10 — Lingua speaking capture: the lesson-shell speak step's SPEECH
 * response mode.
 *
 * A speak step used to accept typed text as if it were speech. Now a speech
 * response is a speech-eval-svc attempt receipt (`{ attemptId, digest }`):
 * this module re-reads the RECORDED attempt over speech-eval-svc's internal
 * route, verifies it belongs to this learner / session / step and that the
 * digest matches, and scores the recorded transcript against the step's
 * expected utterance with the step's declared tolerance. Rules:
 *
 *   - a recorded `uncertain` / `unavailable` attempt, any quality flag, or
 *     an empty transcript → `inconclusive` (result `accepted`, zero mastery,
 *     never incorrect, never correct);
 *   - an `accepted` attempt → ordered-token coverage of the expected
 *     utterance ≥ tolerance → `correct` (the step's masteryDelta);
 *   - below tolerance on the FIRST speech attempt at the step →
 *     `inconclusive` (`retry_offered`, special-needs CC13, audit SL2): no
 *     verdict, the learner stays on the item and may say it again or answer
 *     without speaking. A resubmission of that same attempt gets the same
 *     retry. Unclear speech is never marked wrong on the first try;
 *   - below tolerance on a LATER, different attempt → `incorrect` (hint 1
 *     revealed, the learner may move on);
 *   - no expected utterance on the step → `inconclusive`
 *     (`no_expected_utterance`): participation is kept, nothing is graded;
 *   - a speak step answered WITHOUT a receipt is a `typed_fallback`: result
 *     `recorded`, zero mastery/stars, `acousticEvidence: false`,
 *     `assistanceLevel: "typed_fallback"`. It can never yield speaking
 *     proficiency evidence. (Gentle shells — Echo, Vigor, Harmony — keep
 *     their participation credit for the tap; the evidence record still
 *     says typed_fallback.)
 *
 * The client's echoed transcript / confidence / quality flags are never
 * scored; only the attempt speech-eval-svc recorded is.
 */
import { callInternalService, hasInternalServiceToken } from "@aivo/security";
import { RESPONSE_METHODS, type ResponseMethod, type ScoreOutcome, type SpeechAnswer, type SpeechEvidence, type Step, type TutorShellDefinition } from "@aivo/lesson-shell";

export const SPEECH_DEFAULT_TOLERANCE = 0.6;
const LOOKUP_TIMEOUT_MS = 5_000;

export interface SpeechAttemptRecord {
  attemptId: string;
  status: "accepted" | "uncertain" | "unavailable";
  transcript: string | null;
  confidence: number | null;
  quality: { flags: string[] };
  binding: { learnerId: string; sessionId: string; stepId: string; attemptKey: string; targetLang: string };
  receipt: { version: string; digest: string };
}

export type SpeechLookup =
  | { ok: true; attempt: SpeechAttemptRecord }
  | { ok: false; code: "speech_eval_unavailable" | "attempt_not_found" | "speech_eval_rejected"; detail?: string };

export interface SpeechEvalClient {
  getAttempt(input: { attemptId: string; tenantId: string }): Promise<SpeechLookup>;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Validate the internal lookup body into the record the scorer reads. */
export function parseSpeechAttemptRecord(json: unknown): SpeechAttemptRecord {
  if (!isRecord(json)) throw new Error("not an object");
  const { attemptId, status, transcript, confidence, quality, binding, receipt } = json;
  if (typeof attemptId !== "string") throw new Error("attemptId");
  if (status !== "accepted" && status !== "uncertain" && status !== "unavailable") throw new Error("status");
  if (transcript !== null && transcript !== undefined && typeof transcript !== "string") throw new Error("transcript");
  if (confidence !== null && confidence !== undefined && typeof confidence !== "number") throw new Error("confidence");
  const flags = isRecord(quality) && Array.isArray(quality.flags) ? quality.flags.filter((f): f is string => typeof f === "string") : [];
  if (!isRecord(binding) || !isRecord(receipt)) throw new Error("binding/receipt");
  for (const k of ["learnerId", "sessionId", "stepId", "attemptKey", "targetLang"]) {
    if (typeof binding[k] !== "string") throw new Error(`binding.${k}`);
  }
  if (typeof receipt.version !== "string" || typeof receipt.digest !== "string") throw new Error("receipt");
  return {
    attemptId,
    status,
    transcript: typeof transcript === "string" ? transcript : null,
    confidence: typeof confidence === "number" ? confidence : null,
    quality: { flags },
    binding: binding as SpeechAttemptRecord["binding"],
    receipt: { version: receipt.version, digest: receipt.digest },
  };
}

function speechEvalBase(env: NodeJS.ProcessEnv = process.env): string | null {
  return (env.SPEECH_EVAL_SVC_URL ?? "").trim().replace(/\/+$/, "") || null;
}

/** Default HTTP client; `fetchImpl` is the test seam. Never throws. */
export function httpSpeechEvalClient(options: { fetchImpl?: typeof fetch; env?: NodeJS.ProcessEnv } = {}): SpeechEvalClient {
  return {
    async getAttempt(input) {
      const base = speechEvalBase(options.env);
      if (!base) return { ok: false, code: "speech_eval_unavailable", detail: "SPEECH_EVAL_SVC_URL not configured" };
      if (!hasInternalServiceToken()) return { ok: false, code: "speech_eval_unavailable", detail: "internal service token not configured" };
      const res = await callInternalService<SpeechAttemptRecord>({
        url: `${base}/api/speech-eval/internal/attempts/${encodeURIComponent(input.attemptId)}`,
        method: "GET",
        serviceName: "learning-svc",
        audience: "speech-eval-svc",
        tenantId: input.tenantId,
        timeoutMs: LOOKUP_TIMEOUT_MS,
        retries: 1,
        parse: parseSpeechAttemptRecord,
        fetchImpl: options.fetchImpl,
      });
      if (res.ok) return { ok: true, attempt: res.data };
      if (res.status === 404) return { ok: false, code: "attempt_not_found" };
      if (res.status !== null && res.status >= 400 && res.status < 500) return { ok: false, code: "speech_eval_rejected", detail: res.bodyExcerpt ?? res.error };
      return { ok: false, code: "speech_eval_unavailable", detail: res.error };
    },
  };
}

let defaultClient: SpeechEvalClient | null = null;
export function defaultSpeechEvalClient(): SpeechEvalClient {
  if (!defaultClient) defaultClient = httpSpeechEvalClient();
  return defaultClient;
}
export function setSpeechEvalClientForTests(client: SpeechEvalClient | null): void {
  defaultClient = client;
}

export type SpeechReceiptVerification =
  | { ok: true; attempt: SpeechAttemptRecord }
  | { ok: false; status: 409 | 503; error: "speech_receipt_mismatch" | "speech_receipt_not_found" | "speech_verification_unavailable"; detail: string; retryable: boolean };

/**
 * The receipt must name an attempt speech-eval-svc recorded for THIS
 * learner, session and step, and its digest must be the one the service
 * computed over the recorded attempt. Anything else is refused before any
 * write; an unreachable speech-eval-svc is a retryable 503, never a verdict.
 */
export async function verifySpeechReceipt(
  client: SpeechEvalClient,
  input: { tenantId: string; learnerId: string; sessionId: string; stepId: string; speech: SpeechAnswer },
): Promise<SpeechReceiptVerification> {
  let lookup: SpeechLookup;
  try {
    lookup = await client.getAttempt({ attemptId: input.speech.attemptId, tenantId: input.tenantId });
  } catch (err) {
    lookup = { ok: false, code: "speech_eval_unavailable", detail: err instanceof Error ? err.message : String(err) };
  }
  if (!lookup.ok) {
    if (lookup.code === "attempt_not_found") {
      return { ok: false, status: 409, error: "speech_receipt_not_found", detail: "no recorded speech attempt has this id", retryable: false };
    }
    return { ok: false, status: 503, error: "speech_verification_unavailable", detail: lookup.detail ?? lookup.code, retryable: true };
  }
  const a = lookup.attempt;
  const mismatch =
    a.attemptId !== input.speech.attemptId
      ? "attempt id"
      : a.binding.learnerId !== input.learnerId
        ? "learner"
        : a.binding.sessionId !== input.sessionId
          ? "session"
          : a.binding.stepId !== input.stepId
            ? "step"
            : a.receipt.digest !== input.speech.digest
              ? "digest"
              : null;
  if (mismatch) {
    return { ok: false, status: 409, error: "speech_receipt_mismatch", detail: `the recorded attempt's ${mismatch} does not match this submission`, retryable: false };
  }
  return { ok: true, attempt: a };
}

/** The utterance a speak step expects: the LING-S payload's target, else `micSeed`. */
export function expectedUtteranceOf(step: Pick<Step, "micSeed" | "domainTask">): string | null {
  const payload = (step.domainTask as { payload?: Record<string, unknown> } | undefined)?.payload;
  const target = payload && typeof payload.targetUtterance === "string" ? payload.targetUtterance.trim() : "";
  if (target) return target;
  const seed = typeof step.micSeed === "string" ? step.micSeed.trim() : "";
  return seed || null;
}

/** Unicode-aware tokens: lowercase, diacritics folded, punctuation (¡¿!?.,) dropped. */
export function utteranceTokens(text: string): string[] {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Ordered-token coverage: the fraction of the expected tokens found in the
 * transcript IN ORDER (each transcript token used once). 1 when the expected
 * utterance is empty is never reached — callers refuse an empty expectation.
 */
export function utteranceCoverage(expected: string, transcript: string): number {
  const want = utteranceTokens(expected);
  if (want.length === 0) return 0;
  const got = utteranceTokens(transcript);
  let gi = 0;
  let hits = 0;
  for (const w of want) {
    while (gi < got.length && got[gi] !== w) gi++;
    if (gi < got.length) {
      hits++;
      gi++;
    }
  }
  return Math.round((hits / want.length) * 1000) / 1000;
}

/** The lesson-shell ladder outcome, widened with the `recorded` result a typed fallback lands as. */
export type SpeechOutcome = Omit<ScoreOutcome, "result"> & { result: ScoreOutcome["result"] | "recorded" };

export interface SpeechScoring {
  outcome: SpeechOutcome;
  evidence: SpeechEvidence;
}

/** D-22: the language of the server's feedback lines: Spanish for `es` / `es-*`, English otherwise. */
export type FeedbackLanguage = "en" | "es";
export function feedbackLanguageOf(locale: string | null | undefined): FeedbackLanguage {
  return typeof locale === "string" && /^es(?:[-_]|$)/i.test(locale.trim()) ? "es" : "en";
}

const SPEECH_FEEDBACK_LINES = {
  en: {
    saved: "Your voice is saved. Nice speaking!",
    unclear: "I couldn't hear that clearly enough to check it. Your try is saved — we can say it again or tap the words.",
    retry: "Good try! Let's hear it once more — listen, then say it with me.",
    firstTry: "Let's try that one again. You can say it once more, or tap or type your answer instead.",
    typed: "Saved! Tapping the words counts as taking part — next time, try saying it out loud too.",
  },
  es: {
    saved: "Tu voz quedó guardada. ¡Muy bien dicho!",
    unclear: "No te oí con suficiente claridad para revisarlo. Tu intento quedó guardado: podemos decirlo otra vez o tocar las palabras.",
    retry: "¡Buen intento! Escuchemos una vez más: escucha y luego dilo conmigo.",
    firstTry: "Intentémoslo otra vez. Puedes decirlo una vez más, o tocar o escribir tu respuesta.",
    typed: "¡Guardado! Tocar las palabras cuenta como participar. La próxima vez, intenta también decirlo en voz alta.",
  },
} as const satisfies Record<FeedbackLanguage, Record<"saved" | "unclear" | "retry" | "firstTry" | "typed", string>>;

/**
 * CC13: every way to answer a speak step without speaking. Each lands on the
 * typed-fallback path: recorded, never speaking-proficiency evidence, never
 * a miss.
 */
export const NON_SPEECH_RESPONSE_METHODS: ResponseMethod[] = RESPONSE_METHODS.filter((m) => m !== "voice" && m !== "move");

const base = (step: Step) => ({ revealHint: null as string | null, revealAnotherWay: null as string | null, advance: true, feedback: step.feedbackRight ?? "" });

/**
 * Score a VERIFIED speech attempt against the step's expected utterance.
 * `retryAttemptId` is the attempt a retry was already offered for on this
 * step (`LessonShellState.speechRetries[step.id]`), or null when none was.
 */
export function scoreSpeechAttempt(input: {
  step: Step;
  attempt: SpeechAttemptRecord;
  locale?: string | null;
  retryAttemptId?: string | null;
}): SpeechScoring {
  const { step, attempt } = input;
  const lines = SPEECH_FEEDBACK_LINES[feedbackLanguageOf(input.locale)];
  const tolerance = typeof step.speechTolerance === "number" ? step.speechTolerance : SPEECH_DEFAULT_TOLERANCE;
  const expected = expectedUtteranceOf(step);
  const evidenceBase = {
    responseMode: "speech" as const,
    acousticEvidence: true,
    assistanceLevel: "independent" as const,
    attemptId: attempt.attemptId,
    receiptDigest: attempt.receipt.digest,
    tolerance,
  };
  const inconclusive = (reason: "low_confidence" | "poor_audio" | "evaluation_unavailable" | "no_expected_utterance"): SpeechScoring => ({
    outcome: {
      result: "accepted",
      masteryDelta: 0,
      starsDelta: 0,
      ...base(step),
      feedback: reason === "no_expected_utterance" ? lines.saved : lines.unclear,
      responseInterpretation: {
        version: "speech-interpretation/v2",
        raw: attempt.transcript,
        status: "inconclusive",
        responseMode: "speech",
        reason,
        coverage: null,
        tolerance,
      },
    },
    evidence: { ...evidenceBase, status: "inconclusive", reason, coverage: null },
  });

  if (attempt.status === "unavailable") return inconclusive("evaluation_unavailable");
  const flags = new Set(attempt.quality.flags);
  if (attempt.status === "uncertain" || flags.has("low_confidence")) return inconclusive("low_confidence");
  if (flags.has("no_audio") || flags.has("audio_unusable") || !attempt.transcript || attempt.transcript.trim() === "") return inconclusive("poor_audio");
  if (flags.has("evaluation_unavailable") || flags.has("language_unsupported")) return inconclusive("evaluation_unavailable");
  if (flags.size > 0) return inconclusive("poor_audio");
  if (!expected) return inconclusive("no_expected_utterance");

  const coverage = utteranceCoverage(expected, attempt.transcript);
  const matched = coverage >= tolerance;
  const retryAttemptId = input.retryAttemptId ?? null;
  if (!matched && (retryAttemptId === null || retryAttemptId === attempt.attemptId)) {
    // CC13 (SL2): the first try below tolerance is a retry, not a verdict.
    return {
      outcome: {
        result: "accepted",
        masteryDelta: 0,
        starsDelta: 0,
        ...base(step),
        advance: false,
        feedback: lines.firstTry,
        responseInterpretation: {
          version: "speech-interpretation/v2",
          raw: attempt.transcript,
          status: "inconclusive",
          responseMode: "speech",
          reason: "retry_offered",
          coverage: null,
          tolerance,
          offeredResponseMethods: [...NON_SPEECH_RESPONSE_METHODS],
        },
      },
      evidence: { ...evidenceBase, status: "inconclusive", reason: "retry_offered", coverage: null },
    };
  }
  const fullDelta = step.masteryDelta ?? 8;
  const interpretation = {
    version: "speech-interpretation/v2" as const,
    raw: attempt.transcript,
    status: "scored" as const,
    responseMode: "speech" as const,
    reason: matched ? ("utterance_matched" as const) : ("utterance_not_matched" as const),
    coverage,
    tolerance,
  };
  return {
    outcome: matched
      ? { result: "correct", masteryDelta: fullDelta, starsDelta: 1, ...base(step), responseInterpretation: interpretation }
      : {
          result: "incorrect",
          masteryDelta: 0,
          starsDelta: 0,
          ...base(step),
          revealHint: step.hints?.[0] ?? null,
          feedback: lines.retry,
          responseInterpretation: interpretation,
        },
    evidence: { ...evidenceBase, status: "scored", reason: interpretation.reason, coverage },
  };
}

/**
 * A speak step answered without a speech receipt. Graded shells record it
 * (zero mastery, zero stars); gentle shells keep their own participation
 * outcome (`outcome: null` → the caller scores as before) but the evidence
 * record still says typed_fallback / no acoustic evidence. An authored
 * participation-only speak step (`masteryDelta: 0`, e.g. a teaching-program
 * rehearsal) is never a check in any shell, so it too keeps the shell's
 * participation outcome ("accepted", with its tap_attestation capture and
 * modelRevealed marks) while still carrying the typed_fallback record.
 */
export function typedFallbackOutcome(input: {
  step: Step;
  shell: Pick<TutorShellDefinition, "scoringMode">;
  /** The client's typed/tap answer, read only to label how it was captured. */
  answer?: { transcript?: unknown; text?: unknown; saidAloud?: unknown } | null;
  /** The server's exposure ledger says this step's model was revealed first. */
  answerExposed?: boolean;
  /** D-22: the lesson's instruction locale; the feedback line follows it. */
  locale?: string | null;
}): { outcome: SpeechOutcome | null; evidence: SpeechEvidence } {
  const { step, shell } = input;
  const answer = input.answer ?? {};
  const capture: "tap_attestation" | "transcript" | "typed" | "none" =
    typeof answer.transcript === "string" && answer.transcript
      ? "transcript"
      : typeof answer.text === "string" && answer.text
        ? "typed"
        : answer.saidAloud === true
          ? "tap_attestation"
          : "none";
  const evidence: SpeechEvidence = {
    responseMode: "typed_fallback",
    acousticEvidence: false,
    assistanceLevel: "typed_fallback",
    status: "recorded",
    reason: "typed_fallback",
    attemptId: null,
    receiptDigest: null,
    coverage: null,
    tolerance: null,
  };
  if (shell.scoringMode === "gentle" || step.masteryDelta === 0) return { outcome: null, evidence };
  return {
    outcome: {
      result: "recorded",
      masteryDelta: 0,
      starsDelta: 0,
      ...base(step),
      feedback: SPEECH_FEEDBACK_LINES[feedbackLanguageOf(input.locale)].typed,
      responseInterpretation: {
        version: "speech-interpretation/v2",
        raw: null,
        status: "recorded",
        responseMode: "typed_fallback",
        reason: "typed_fallback",
        coverage: null,
        tolerance: null,
        capture,
        ...(input.answerExposed ? { modelRevealed: true } : {}),
      },
    },
    evidence,
  };
}
