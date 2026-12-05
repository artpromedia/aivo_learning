/**
 * POST /api/speech-eval/evaluate
 *
 * Accepts multipart form data:
 *   - audio: binary audio blob (webm, mp4, ogg …)
 *   - targetText: the prompt/phrase the learner was asked to say
 *   - language: BCP-47 language code (e.g. "en-US", "es-MX")
 *
 * Development may explicitly opt into SPEECH_EVAL_MODE=mock for
 * deterministic local fixtures — mock is never a silent default (see
 * services/mode.ts). Production requires live mode and refuses to
 * fabricate scores when its configured ASR provider is unavailable, or
 * when the ASR transcript itself carries too little confidence to trust
 * (see the not-enough-evidence guard below).
 */

import { FastifyInstance } from "fastify";
import type { MultipartFile } from "@fastify/multipart";
import { getAsrProvider, type AsrResult } from "../services/asr-provider.js";
import { isMockMode, isProduction } from "../services/mode.js";
import { LIVE_SCORING_METHOD, MOCK_SCORING_METHOD, type ScoringGrade, type ScoringMethod } from "../services/scoring-method.js";
import {
  hasSpeechCaptureConsent,
  isApprovedCaptureBuild,
  isStageRealSpeechCaptureKilled,
  isTenantRealSpeechCaptureEnabled,
} from "../services/consent.js";
import { requireAuth } from "./require-auth.js";
import { isEvaluationLanguageConfigured } from "./capabilities.js";
import { speechEvalRouteLog } from "../lib/route-log.js";

/** Overall pipeline outcome for this response — distinct from `degraded`
 *  (which only ever means "mock scores"). See packet Workstream 5.
 *  "unsupported" (red-team HW-07): the target or transcript cannot be
 *  represented by this scorer's tokenizer (non-Latin scripts, symbol-only
 *  text) — no score is produced, never a fabricated default number. */
export type EvaluateState = "live" | "degraded" | "unavailable" | "not-enough-evidence" | "unsupported";

export interface ScoringProvenance {
  /** The AsrProvider that produced this transcript ("null" when none). */
  provider: string;
  /** Provider model identity when one exists (e.g. "whisper-1"). */
  model?: string;
  /** Real (never fabricated) ASR confidence in [0, 1] when the provider reported one. */
  asrConfidence?: number;
  scoringMethod: ScoringMethod;
  /** Set on state=unsupported responses (red-team HW-07; K-T3 language-not-configured). */
  unsupportedReason?: "target-not-tokenizable" | "transcript-not-tokenizable" | "language-not-configured";
}

export interface EvaluateResult {
  transcript: string;
  scores: {
    /** `null` — never a fabricated low number — when there isn't enough evidence to score. */
    pronunciation: number | null;
    fluency: number | null;
    perWord?: Array<{ word: string; score: number }>;
  };
  /** true only for mock-mode or non-scored responses; kept for existing callers. */
  degraded: boolean;
  state: EvaluateState;
  /** Red-team HW-07: the scoring method's grade surfaced at the TOP level —
   *  `state=live, degraded=false` alone never implies assessment quality.
   *  Today every method is "degraded" (token-set coverage over an ASR
   *  transcript); no phoneme/acoustic scoring exists in this service. */
  scoringGrade: ScoringGrade;
  language: string;
  durationMs?: number;
  provenance: ScoringProvenance;
  /**
   * Present when the request carried fluency_support (SF5, SL2): accuracy is
   * judged on the words the child intended, and repetitions and pauses are
   * reported here instead of lowering any score.
   */
  fluencySupport?: { applied: true; repetitions: number };
}

export interface ScoreOptions {
  fluencySupport?: boolean;
}

/**
 * The words a child who stutters intended: whole-word repetitions ("the the
 * cat"), part-word repetitions ("c c cat", "ca cat") and sound repetitions
 * written with hyphens ("c-c-cat") collapse onto the word that follows.
 */
export function collapseDisfluencies(words: string[]): { intended: string[]; repetitions: number } {
  const intended: string[] = [];
  let repetitions = 0;
  const expanded = words.map((w) => {
    const parts = w.split("-").filter(Boolean);
    if (parts.length < 2) return w;
    const last = parts[parts.length - 1]!;
    if (parts.slice(0, -1).every((p) => last.startsWith(p))) {
      repetitions += parts.length - 1;
      return last;
    }
    return w;
  });
  for (let i = 0; i < expanded.length; i++) {
    const word = expanded[i]!;
    const next = expanded[i + 1];
    if (next !== undefined && (word === next || (word.length < next.length && next.startsWith(word)))) {
      repetitions += 1;
      continue;
    }
    intended.push(word);
  }
  return { intended, repetitions };
}

/**
 * Conservative floor below which an ASR transcript is treated as too
 * unreliable to score at all (see the not-enough-evidence guard). This is a
 * declared policy constant, not a fabricated data point; ops can tune it per
 * environment via SPEECH_EVAL_MIN_ASR_CONFIDENCE pending a validated
 * calibration against held-out passages (see the packet's launch evaluations).
 */
export const MIN_ASR_CONFIDENCE = (() => {
  const raw = Number(process.env.SPEECH_EVAL_MIN_ASR_CONFIDENCE);
  return Number.isFinite(raw) && raw > 0 && raw <= 1 ? raw : 0.4;
})();

// ── Mock scorer (dev/test only — see services/mode.ts) ──────────────────────

/**
 * Deterministic FNV-1a 32-bit hash. Used to derive stable per-word jitter for
 * the dev-mode mock scorer so two requests with the same targetText return
 * identical scores. Production never reaches this code — `isMockMode()`
 * requires an explicit `SPEECH_EVAL_MODE=mock` opt-in that boot-env.ts and
 * index.ts's start() both forbid in production, and the route itself refuses
 * to serve mock scores when NODE_ENV=production even so.
 */
function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    // Equivalent to hash *= 16777619 in 32-bit space.
    hash = (hash + ((hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24))) >>> 0;
  }
  return hash >>> 0;
}

/** Deterministic per-word score derived from the (targetText, word) pair so
 *  the mock looks plausible across different prompts while remaining
 *  reproducible — useful for snapshot tests and screencast demos. Never
 *  rolls dice. */
function mockWordScore(word: string, targetText: string): number {
  const base = 60 + (word.length % 5) * 7;
  const jitter = fnv1a32(`${targetText}|${word}`) % 12;
  return Math.min(100, base + jitter);
}

function buildMockResult(targetText: string, language: string): EvaluateResult {
  const words = targetText
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, "")
    .split(/\s+/)
    .filter(Boolean);

  const perWord = words.map((w) => ({ word: w, score: mockWordScore(w, targetText) }));
  const pronunciation =
    perWord.length > 0
      ? Math.round(perWord.reduce((s, pw) => s + pw.score, 0) / perWord.length)
      : 72;
  // Deterministic fluency offset in the range [-3, +6] derived from the
  // prompt hash so repeat calls are stable. Replaces a Math.random() jitter
  // that produced non-deterministic clinical scores.
  const fluencyOffset = (fnv1a32(`${targetText}|fluency`) % 10) - 3;
  const fluency = Math.min(100, Math.max(0, pronunciation + fluencyOffset));

  return {
    transcript: targetText, // echo back the target as the mock transcript
    scores: { pronunciation, fluency, perWord },
    degraded: true,
    state: "degraded",
    language,
    scoringGrade: MOCK_SCORING_METHOD.grade,
    provenance: { provider: "mock", model: "deterministic-fnv1a", scoringMethod: MOCK_SCORING_METHOD },
  };
}

// ── Route registration ───────────────────────────────────────────────────────

/**
 * The caller's language field as it may be logged: a BCP 47-shaped tag, or
 * "unrecognized". The field is caller-supplied, so anything that is not a
 * tag (free text) never reaches the log.
 */
export function loggableLanguageTag(language: string): string {
  const tag = language.trim();
  return /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,3}$/.test(tag) ? tag : "unrecognized";
}

export function registerEvaluateRoute(app: FastifyInstance, db: any | null = null) {
  app.post(
    "/api/speech-eval/evaluate",
    {
      preHandler: requireAuth,
      schema: {
        tags: ["SpeechEval"],
        operationId: "speechEvalEvaluate",
        summary: "Evaluate a learner voice recording",
        description:
          "Accepts multipart audio + target text + language. Mock scores (degraded:true, " +
          "state:degraded) are served only when SPEECH_EVAL_MODE=mock is explicitly set, and " +
          "never in production. See GET /api/speech-eval/capabilities for the active mode.",
        // multipart bodies are parsed by @fastify/multipart; JSON schema only
        // describes the response so the swagger UI is informative.
        response: {
          200: {
            type: "object",
            required: ["transcript", "scores", "degraded", "state", "scoringGrade", "language", "provenance"],
            additionalProperties: true,
            properties: {
              transcript: { type: "string" },
              scoringGrade: { type: "string", enum: ["degraded"] },
              scores: {
                type: "object",
                required: ["pronunciation", "fluency"],
                additionalProperties: true,
                properties: {
                  pronunciation: { type: ["number", "null"] },
                  fluency: { type: ["number", "null"] },
                  perWord: {
                    type: "array",
                    items: {
                      type: "object",
                      required: ["word", "score"],
                      properties: {
                        word: { type: "string" },
                        score: { type: "number" },
                      },
                    },
                  },
                },
              },
              degraded: { type: "boolean" },
              state: { type: "string", enum: ["live", "degraded", "not-enough-evidence", "unsupported"] },
              language: { type: "string" },
              durationMs: { type: "number" },
              provenance: {
                type: "object",
                additionalProperties: true,
                properties: {
                  provider: { type: "string" },
                  model: { type: "string" },
                  asrConfidence: { type: "number" },
                  scoringMethod: { type: "object", additionalProperties: true },
                },
              },
            },
          },
          400: {
            type: "object",
            required: ["error"],
            additionalProperties: true,
            properties: { error: { type: "string" } },
          },
          401: {
            type: "object",
            required: ["error"],
            additionalProperties: true,
            properties: { error: { type: "string" } },
          },
          403: {
            type: "object",
            required: ["error"],
            additionalProperties: true,
            properties: { error: { type: "string" }, code: { type: "string" } },
          },
          499: {
            type: "object",
            required: ["error"],
            additionalProperties: true,
            properties: { error: { type: "string" }, code: { type: "string" } },
          },
          503: {
            type: "object",
            required: ["error"],
            additionalProperties: true,
            properties: {
              error: { type: "string" },
              degraded: { type: "boolean" },
              state: { type: "string", enum: ["unavailable"] },
              provenance: { type: "object", additionalProperties: true },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = request.auth;
      if (!auth) {
        return reply.code(401).send({ error: "authentication required" });
      }

      let audioPart: MultipartFile | undefined;
      let audioBuf: Buffer = Buffer.alloc(0);
      let targetText = "";
      let language = "";
      let learnerId = "";
      let fluencySupport = false;
      let fieldCaptureBuild = "";
      const capture: Record<string, string> = {};
      let clientAborted = Boolean(request.raw.aborted || request.raw.destroyed);
      const onAborted = () => {
        clientAborted = true;
      };
      request.raw.once("aborted", onAborted);

      try {
        try {
          const parts = (request as any).parts() as AsyncIterable<
            MultipartFile | { type: "field"; fieldname: string; value: string }
          >;
          for await (const part of parts) {
            if ("file" in part) {
              audioPart = part as MultipartFile;
              const chunks: Buffer[] = [];
              for await (const chunk of audioPart.file) {
                chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
              }
              audioBuf = Buffer.concat(chunks);
              for (const c of chunks) c.fill(0);
            } else {
              const field = part as { type: "field"; fieldname: string; value: string };
              if (field.fieldname === "targetText") targetText = String(field.value ?? "");
              if (field.fieldname === "language") language = String(field.value ?? "");
              if (field.fieldname === "learnerId") learnerId = String(field.value ?? "").trim();
              if (field.fieldname === "fluencySupport" || field.fieldname === "fluency_support") {
                fluencySupport = ["true", "1", "yes"].includes(String(field.value ?? "").trim().toLowerCase());
              }
              if (field.fieldname === "captureBuild") fieldCaptureBuild = String(field.value ?? "").trim();
              if (["sessionId", "turnId", "captureGeneration"].includes(field.fieldname)) {
                capture[field.fieldname] = String(field.value ?? "").slice(0, 160);
              }
            }
          }
        } catch (err: any) {
          return reply.code(400).send({ error: `multipart parse error: ${err?.message ?? err}` });
        }

        if (clientAborted || request.raw.aborted) {
          return reply.code(499).send({ error: "request aborted", code: "request_aborted" });
        }
        if (isStageRealSpeechCaptureKilled()) {
          return reply.code(403).send({ error: "Real speech capture is disabled", code: "feature_disabled" });
        }

        const headerBuild =
          typeof request.headers["x-aivo-capture-build"] === "string"
            ? request.headers["x-aivo-capture-build"]
            : undefined;
        const presentedBuild = headerBuild ?? (fieldCaptureBuild || undefined);
        if ((presentedBuild !== undefined || learnerId) && !isApprovedCaptureBuild(presentedBuild)) {
          return reply.code(403).send({
            error: "Unapproved or missing speech capture client build",
            code: "unapproved_capture_build",
          });
        }

        if (learnerId) {
          if (!db) {
            return reply.code(503).send({
              error: "consent store unavailable",
              degraded: true,
              state: "unavailable",
            });
          }
          const tenantScope = (auth.tenantId ?? "").trim() || null;
          if (!(await isTenantRealSpeechCaptureEnabled(db, tenantScope))) {
            return reply.code(403).send({ error: "Real speech capture is disabled", code: "feature_disabled" });
          }
          if (!(await hasSpeechCaptureConsent(db, learnerId, new Date(), tenantScope))) {
            return reply.code(403).send({
              error: "no recorded speech/audio consent for this learner",
              code: "consent_required",
            });
          }
        }

        if (!audioPart) {
          return reply.code(400).send({ error: "Missing required field: audio" });
        }
        if (!targetText.trim()) {
          return reply.code(400).send({ error: "Missing required field: targetText" });
        }

        if (language.trim() && !isEvaluationLanguageConfigured(language)) {
          speechEvalRouteLog.logger.info(
            { language: loggableLanguageTag(language), caller: auth.sub },
            "speech-eval language not configured; refusing to score",
          );
          return reply.send({
            transcript: "",
            scores: { pronunciation: null, fluency: null },
            degraded: true,
            state: "unsupported",
            scoringGrade: LIVE_SCORING_METHOD.grade,
            language: language.trim().slice(0, 35),
            provenance: { provider: "none", scoringMethod: LIVE_SCORING_METHOD, unsupportedReason: "language-not-configured" },
          } satisfies EvaluateResult);
        }

        if (isMockMode()) {
          if (isProduction()) {
            speechEvalRouteLog.logger.error(
              { caller: auth.sub, role: auth.role },
              "speech-eval mock mode reached in production; refusing to fabricate scores",
            );
            return reply.code(503).send({
              error: "Speech evaluation is temporarily unavailable",
              degraded: true,
              state: "unavailable",
            });
          }
          const result = buildMockResult(targetText, language);
          return reply.send(result);
        }

        const provider = getAsrProvider();
        const asrResult = await provider.transcribe({
          audio: audioBuf,
          mimetype: audioPart.mimetype || "application/octet-stream",
          filename: audioPart.filename,
          language,
          tenantId: auth.tenantId ?? "",
          learnerAuthorization: typeof request.headers["x-aivo-learner-authorization"] === "string" ? request.headers["x-aivo-learner-authorization"] : request.headers.authorization,
          sessionId: capture.sessionId, turnId: capture.turnId, captureGeneration: capture.captureGeneration,
        });

        // Re-verify abort, kill switch, and learner consent after in-flight ASR.
        if (clientAborted || request.raw.aborted) {
          return reply.code(499).send({ error: "request aborted", code: "request_aborted" });
        }
        if (isStageRealSpeechCaptureKilled()) {
          return reply.code(403).send({ error: "Real speech capture was disabled", code: "feature_disabled" });
        }
        if (learnerId && db) {
          const tenantScope = (auth.tenantId ?? "").trim() || null;
          if (!(await isTenantRealSpeechCaptureEnabled(db, tenantScope))) {
            return reply.code(403).send({ error: "Real speech capture was disabled", code: "feature_disabled" });
          }
          if (!(await hasSpeechCaptureConsent(db, learnerId, new Date(), tenantScope))) {
            return reply.code(403).send({
              error: "speech/audio consent was revoked before completion",
              code: "consent_revoked",
            });
          }
        }

        if (asrResult.status === "ok") {
          if (typeof asrResult.confidence === "number" && asrResult.confidence < MIN_ASR_CONFIDENCE) {
            speechEvalRouteLog.logger.warn(
              { provider: asrResult.provider, confidence: asrResult.confidence, caller: auth.sub },
              "ASR confidence below threshold; refusing to score (not-enough-evidence)",
            );
            return reply.send(buildNotEnoughEvidenceResult(asrResult));
          }
          const result = scoreAgainstTarget(asrResult, targetText, { fluencySupport });
          return reply.send(result);
        }

        speechEvalRouteLog.logger.warn(
          { provider: asrResult.provider, reason: asrResult.reason, caller: auth.sub },
          "ASR provider unavailable; speech evaluation refused",
        );
        return reply.code(503).send({
          error: "Speech evaluation is temporarily unavailable",
          degraded: true,
          state: "unavailable",
          provenance: { provider: asrResult.provider, reason: asrResult.reason },
        });
      } finally {
        request.raw.removeListener("aborted", onAborted);
        if (audioBuf.length > 0) audioBuf.fill(0);
        if (audioPart) (audioPart as any)._buf = undefined;
      }
    },
  );
}

// ── Live scorer: align ASR transcript against the target text ───────────────
//
// Lightweight token-level alignment so the learner-surface flow has real
// per-word scores when a real ASR is wired. Phoneme-level alignment is
// the next iteration (separate service); this is the engineering floor —
// see LIVE_SCORING_METHOD, which self-describes this grade honestly.
export function scoreAgainstTarget(
  asrResult: Extract<AsrResult, { status: "ok" }>,
  targetText: string,
  options: ScoreOptions = {},
): EvaluateResult {
  const transcript = asrResult.transcript;
  const targetWords = tokenize(targetText);
  const rawHeard = tokenize(transcript.text);
  // Under fluency support, judge the words the child intended. A target that
  // itself repeats a word ("I I I want") keeps its repetitions; only the
  // child's disfluent repeats are removed.
  const support = options.fluencySupport === true;
  const collapsed = support ? collapseDisfluencies(rawHeard) : { intended: rawHeard, repetitions: 0 };
  const targetRepeats = support ? collapseDisfluencies(targetWords).repetitions : 0;
  const heardWords = support && targetRepeats === 0 ? collapsed.intended : rawHeard;

  // Red-team HW-07: a target the tokenizer cannot represent (non-Latin
  // scripts, symbol-only text) previously fell through to a DEFAULT 70 —
  // a fabricated number with no per-word evidence. Same for a transcript
  // the tokenizer loses entirely: membership checks against it would read
  // as "the learner said nothing". Both are unsupported, not scored.
  if (targetText.trim().length > 0 && targetWords.length === 0) {
    return buildUnsupportedResult(asrResult, "target-not-tokenizable");
  }
  if (transcript.text.trim().length > 0 && heardWords.length === 0) {
    return buildUnsupportedResult(asrResult, "transcript-not-tokenizable");
  }
  // Nothing usable heard (silence / non-speech the ASR dropped): that is
  // missing evidence, never a fabricated all-35 "read poorly" score.
  if (heardWords.length === 0 || targetWords.length === 0) {
    return buildNotEnoughEvidenceResult(asrResult);
  }

  const heardSet = new Set(heardWords);
  // Per-word COVERAGE evidence: the word appeared somewhere in the
  // transcript. This is transcript coverage, not phonetic accuracy — see
  // LIVE_SCORING_METHOD and the top-level scoringGrade.
  const perWord = targetWords.map((word) => ({
    word,
    score: heardSet.has(word) ? 95 : 35,
  }));
  const pronunciation = Math.round(perWord.reduce((s, pw) => s + pw.score, 0) / perWord.length);

  // Red-team HW-07: fluency is ORDER- and REPETITION-aware. The pre-fix
  // formula used set coverage, so a fully reordered phrase ("sat cat the"
  // for "the cat sat") and dropped repetitions still scored 95. The ordered
  // coverage is the longest in-order common subsequence; insertions the
  // target didn't ask for (including stutter repetitions the target DID ask
  // for but the transcript lost — they lower lcs) move the score away from
  // the ceiling.
  const lcs = lcsLength(targetWords, heardWords);
  const orderedCoverage = lcs / targetWords.length;
  const extraInsertions = Math.max(0, heardWords.length - lcs);
  const insertionPenalty = Math.min(20, Math.round((extraInsertions / targetWords.length) * 30));
  const fluency = Math.max(0, Math.min(100, Math.round(35 + 60 * orderedCoverage - insertionPenalty)));

  return {
    transcript: transcript.text,
    scores: { pronunciation, fluency, perWord },
    ...(support ? { fluencySupport: { applied: true as const, repetitions: collapsed.repetitions } } : {}),
    degraded: false,
    state: "live",
    scoringGrade: LIVE_SCORING_METHOD.grade,
    language: transcript.language,
    durationMs: transcript.durationMs,
    provenance: {
      provider: asrResult.provider,
      model: asrResult.model,
      asrConfidence: asrResult.confidence,
      scoringMethod: LIVE_SCORING_METHOD,
    },
  };
}

/** Longest common subsequence length over token arrays (bounded DP). */
function lcsLength(a: string[], b: string[]): number {
  // Bound the DP so a pathological upload cannot make this quadratic blow up.
  const A = a.slice(0, 400);
  const B = b.slice(0, 400);
  let prev = new Array<number>(B.length + 1).fill(0);
  for (let i = 1; i <= A.length; i++) {
    const cur = new Array<number>(B.length + 1).fill(0);
    for (let j = 1; j <= B.length; j++) {
      cur[j] = A[i - 1] === B[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    }
    prev = cur;
  }
  return prev[B.length];
}

/** Red-team HW-07: the scorer cannot represent this language/content — no
 *  score is produced (null, never a fabricated default). */
function buildUnsupportedResult(
  asrResult: Extract<AsrResult, { status: "ok" }>,
  reason: "target-not-tokenizable" | "transcript-not-tokenizable",
): EvaluateResult {
  return {
    transcript: asrResult.transcript.text,
    scores: { pronunciation: null, fluency: null },
    degraded: true,
    state: "unsupported",
    scoringGrade: LIVE_SCORING_METHOD.grade,
    language: asrResult.transcript.language,
    durationMs: asrResult.transcript.durationMs,
    provenance: {
      provider: asrResult.provider,
      model: asrResult.model,
      asrConfidence: asrResult.confidence,
      scoringMethod: LIVE_SCORING_METHOD,
      unsupportedReason: reason,
    },
  };
}

/** A real ASR transcript exists but its own confidence is too low to trust —
 *  never downgraded into a fabricated low score (null, not 0 or 35). */
function buildNotEnoughEvidenceResult(asrResult: Extract<AsrResult, { status: "ok" }>): EvaluateResult {
  return {
    transcript: asrResult.transcript.text,
    scores: { pronunciation: null, fluency: null },
    degraded: true,
    state: "not-enough-evidence",
    scoringGrade: LIVE_SCORING_METHOD.grade,
    language: asrResult.transcript.language,
    durationMs: asrResult.transcript.durationMs,
    provenance: {
      provider: asrResult.provider,
      model: asrResult.model,
      asrConfidence: asrResult.confidence,
      scoringMethod: LIVE_SCORING_METHOD,
    },
  };
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, "")
    .split(/\s+/)
    .filter(Boolean);
}

