/**
 * POST /api/speech-eval/evaluate
 *
 * Accepts multipart form data:
 *   - audio: binary audio blob (webm, mp4, ogg …)
 *   - targetText: the prompt/phrase the learner was asked to say
 *   - language: BCP-47 language code (e.g. "en-US", "es-MX")
 *
 * Development may explicitly use SPEECH_EVAL_MODE=mock for deterministic
 * local fixtures. Production requires live mode and refuses to fabricate
 * scores when its configured ASR provider is unavailable.
 */

import { FastifyInstance } from "fastify";
import type { MultipartFile } from "@fastify/multipart";
import { getAsrProvider, type AsrTranscript } from "../services/asr-provider.js";
import { requireAuth } from "./require-auth.js";

export interface EvaluateResult {
  transcript: string;
  scores: {
    pronunciation: number;
    fluency: number;
    perWord?: Array<{ word: string; score: number }>;
  };
  /** true only for explicit non-production mock-mode responses */
  degraded: boolean;
  language: string;
  durationMs?: number;
}

// ── Mock scorer ──────────────────────────────────────────────────────────────

/**
 * Deterministic FNV-1a 32-bit hash. Used to derive stable per-word jitter for
 * the dev-mode mock scorer so two requests with the same targetText return
 * identical scores. Production never reaches this code — `isMockMode()` is
 * gated to non-production and a separate fail-closed guard refuses to serve
 * mock scores in production even if the env is misconfigured.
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
    language,
  };
}

// ── Route registration ───────────────────────────────────────────────────────

function isMockMode(): boolean {
  const val = process.env.SPEECH_EVAL_MODE ?? "mock";
  return val.trim().toLowerCase() !== "live";
}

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
          "Accepts multipart audio + target text + language. " +
          "When SPEECH_EVAL_MODE=mock (default) returns realistic mock scores with degraded:true.",
        // multipart bodies are parsed by @fastify/multipart; JSON schema only
        // describes the response so the swagger UI is informative.
        response: {
          200: {
            type: "object",
            required: ["transcript", "scores", "degraded", "language"],
            additionalProperties: true,
            properties: {
              transcript: { type: "string" },
              scores: {
                type: "object",
                required: ["pronunciation", "fluency"],
                additionalProperties: true,
                properties: {
                  pronunciation: { type: "number" },
                  fluency: { type: "number" },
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
              language: { type: "string" },
              durationMs: { type: "number" },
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
            properties: { error: { type: "string" }, degraded: { type: "boolean" } },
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
      let language = "en-US";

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
            if (field.fieldname === "language") language = String(field.value ?? "en-US");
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
        // launch in production without SPEECH_EVAL_MODE=live, but if the
        // route is ever mounted in a prod context (custom embed, tests
        // promoted) we still refuse to serve placeholder scores.
        if (process.env.NODE_ENV === "production") {
          request.log.error(
            { caller: auth.sub, role: auth.role },
            "speech-eval mock mode reached in production; refusing to fabricate scores",
          );
          return reply.code(503).send({
            error: "Speech evaluation is temporarily unavailable",
            degraded: true,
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
      });

      if (asrResult.status === "ok") {
        const result = scoreAgainstTarget(asrResult.transcript, targetText);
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
      });
    },
  );
}

// ── Live scorer: align ASR transcript against the target text ───────────────
//
// Lightweight token-level alignment so the learner-surface flow has real
// per-word scores when a real ASR is wired. Phoneme-level alignment is
// the next iteration (separate service); this is the engineering floor.
function scoreAgainstTarget(transcript: AsrTranscript, targetText: string): EvaluateResult {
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
    language: transcript.language,
    durationMs: transcript.durationMs,
  };
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, "")
    .split(/\s+/)
    .filter(Boolean);
}
