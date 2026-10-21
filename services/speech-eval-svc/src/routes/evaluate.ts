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
import { LIVE_SCORING_METHOD, MOCK_SCORING_METHOD, type ScoringMethod } from "../services/scoring-method.js";
import { requireAuth } from "./require-auth.js";

/** Overall pipeline outcome for this response — distinct from `degraded`
 *  (which only ever means "mock scores"). See packet Workstream 5. */
export type EvaluateState = "live" | "degraded" | "unavailable" | "not-enough-evidence";

export interface ScoringProvenance {
  /** The AsrProvider that produced this transcript ("null" when none). */
  provider: string;
  /** Provider model identity when one exists (e.g. "whisper-1"). */
  model?: string;
  /** Real (never fabricated) ASR confidence in [0, 1] when the provider reported one. */
  asrConfidence?: number;
  scoringMethod: ScoringMethod;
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
  language: string;
  durationMs?: number;
  provenance: ScoringProvenance;
}

/**
 * Conservative floor below which an ASR transcript is treated as too
 * unreliable to score at all (see the not-enough-evidence guard). This is a
 * declared policy constant, not a fabricated data point; ops can tune it per
 * environment via SPEECH_EVAL_MIN_ASR_CONFIDENCE pending a validated
 * calibration against held-out passages (see the packet's launch evaluations).
 */
const MIN_ASR_CONFIDENCE = (() => {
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
    provenance: { provider: "mock", model: "deterministic-fnv1a", scoringMethod: MOCK_SCORING_METHOD },
  };
}

// ── Route registration ───────────────────────────────────────────────────────

export function registerEvaluateRoute(app: FastifyInstance) {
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
            required: ["transcript", "scores", "degraded", "state", "language", "provenance"],
            additionalProperties: true,
            properties: {
              transcript: { type: "string" },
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
              state: { type: "string", enum: ["live", "degraded", "not-enough-evidence"] },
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
      // Principal is populated by the requireAuth preHandler (Bearer JWT or
      // x-service-token). Captured into a local so the handler explicitly
      // reads caller identity for audit/log purposes.
      const auth = request.auth;
      if (!auth) {
        // Defence in depth — should be unreachable because requireAuth would
        // have already sent a 401. Refuse rather than silently treat as
        // anonymous.
        return reply.code(401).send({ error: "authentication required" });
      }

      // Parse multipart parts
      let audioPart: MultipartFile | undefined;
      let targetText = "";
      let language = "";
      const capture: Record<string, string> = {};

      try {
        const parts = (request as any).parts() as AsyncIterable<
          MultipartFile | { type: "field"; fieldname: string; value: string }
        >;
        for await (const part of parts) {
          if ("file" in part) {
            audioPart = part as MultipartFile;
            // Drain the stream so the upload completes
            const chunks: Buffer[] = [];
            for await (const chunk of audioPart.file) {
              chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            }
            // attach buffer so live path can use it later
            (audioPart as any)._buf = Buffer.concat(chunks);
          } else {
            const field = part as { type: "field"; fieldname: string; value: string };
            if (field.fieldname === "targetText") targetText = String(field.value ?? "");
            if (field.fieldname === "language") language = String(field.value ?? "");
            if (["sessionId", "turnId", "captureGeneration"].includes(field.fieldname)) capture[field.fieldname] = String(field.value ?? "").slice(0, 160);
          }
        }
      } catch (err: any) {
        return reply.code(400).send({ error: `multipart parse error: ${err?.message ?? err}` });
      }

      if (!audioPart) {
        return reply.code(400).send({ error: "Missing required field: audio" });
      }
      if (!targetText.trim()) {
        return reply.code(400).send({ error: "Missing required field: targetText" });
      }

      if (isMockMode()) {
        // Defence in depth: the start() bootstrap in index.ts refuses to
        // launch in production when SPEECH_EVAL_MODE isn't exactly "live"
        // (see services/mode.ts assertProductionReady), but if the route is
        // ever mounted in a prod context (custom embed, tests promoted) we
        // still refuse to serve placeholder scores.
        if (isProduction()) {
          request.log.error(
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

      // ── Live path (Sprint F — completion plan; CC-07 follow-up) ───────────
      // ASR_PROVIDER=ai-svc routes the audio through ai-svc's governed
      // transcription (tenant budget + routing receipt); the direct hosted
      // providers are retired. Missing or unavailable providers fail closed
      // without fabricated scores. The tenant is the caller's verified claim
      // (JWT) or the x-tenant-id a peer asserted under the service token.
      const provider = getAsrProvider();
      const audioBuf = (audioPart as { _buf?: Buffer })._buf ?? Buffer.alloc(0);
      const asrResult = await provider.transcribe({
        audio: audioBuf,
        mimetype: audioPart.mimetype || "application/octet-stream",
        filename: audioPart.filename,
        language,
        tenantId: auth.tenantId ?? "",
        learnerAuthorization: typeof request.headers["x-aivo-learner-authorization"] === "string" ? request.headers["x-aivo-learner-authorization"] : request.headers.authorization,
        sessionId: capture.sessionId, turnId: capture.turnId, captureGeneration: capture.captureGeneration,
      });

      if (asrResult.status === "ok") {
        if (typeof asrResult.confidence === "number" && asrResult.confidence < MIN_ASR_CONFIDENCE) {
          // Real ASR ran but is itself too unsure of what it heard to trust a
          // score built on it. A low score here would look like "the learner
          // read poorly" when the truth is "we can't tell" — those are not
          // the same thing, so this must never fall through to scoreAgainstTarget.
          request.log.warn(
            { provider: asrResult.provider, confidence: asrResult.confidence, caller: auth.sub },
            "ASR confidence below threshold; refusing to score (not-enough-evidence)",
          );
          return reply.send(buildNotEnoughEvidenceResult(asrResult));
        }
        const result = scoreAgainstTarget(asrResult, targetText);
        return reply.send(result);
      }

      // Never convert an infrastructure failure into fabricated assessment
      // scores. The client can retry or offer a non-scored activity.
      request.log.warn(
        { provider: asrResult.provider, reason: asrResult.reason, caller: auth.sub },
        "ASR provider unavailable; speech evaluation refused",
      );
      return reply.code(503).send({
        error: "Speech evaluation is temporarily unavailable",
        degraded: true,
        state: "unavailable",
        provenance: { provider: asrResult.provider, reason: asrResult.reason },
      });
    },
  );
}

// ── Live scorer: align ASR transcript against the target text ───────────────
//
// Lightweight token-level alignment so the learner-surface flow has real
// per-word scores when a real ASR is wired. Phoneme-level alignment is
// the next iteration (separate service); this is the engineering floor —
// see LIVE_SCORING_METHOD, which self-describes this grade honestly.
function scoreAgainstTarget(
  asrResult: Extract<AsrResult, { status: "ok" }>,
  targetText: string,
): EvaluateResult {
  const transcript = asrResult.transcript;
  const targetWords = tokenize(targetText);
  const heardWords = tokenize(transcript.text);
  const heardSet = new Set(heardWords);

  const perWord = targetWords.map((word) => ({
    word,
    score: heardSet.has(word) ? 95 : 35,
  }));

  const pronunciation =
    perWord.length > 0
      ? Math.round(perWord.reduce((s, pw) => s + pw.score, 0) / perWord.length)
      : 70;

  // Fluency = a coarse proxy for tempo + completeness. If the learner
  // hit every target word, fluency tracks pronunciation; if half are
  // missing, fluency drops sharply.
  const coverage =
    targetWords.length > 0
      ? targetWords.filter((w) => heardSet.has(w)).length / targetWords.length
      : 1;
  const fluency = Math.round(pronunciation * (0.6 + 0.4 * coverage));

  return {
    transcript: transcript.text,
    scores: { pronunciation, fluency, perWord },
    degraded: false,
    state: "live",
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

/** A real ASR transcript exists but its own confidence is too low to trust —
 *  never downgraded into a fabricated low score (null, not 0 or 35). */
function buildNotEnoughEvidenceResult(asrResult: Extract<AsrResult, { status: "ok" }>): EvaluateResult {
  return {
    transcript: asrResult.transcript.text,
    scores: { pronunciation: null, fluency: null },
    degraded: true,
    state: "not-enough-evidence",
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

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, "")
    .split(/\s+/)
    .filter(Boolean);
}

