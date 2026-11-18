/**
 * POST /api/speech-eval/attempts  (B05 — frontend audit F05)
 *
 * The durable speech-capture contract behind the lesson-shell speak step:
 *
 *   body: { learnerId, sessionId, stepId, targetLang, expectedText?,
 *           attemptKey, audioBase64? | audioRef?, mimeType? }
 *   200:  { attemptId, status: "accepted"|"uncertain"|"unavailable",
 *           evidence: { participation, semantic|null, articulation|null },
 *           transcript, provider, modelVersion }
 *
 * Rules:
 *   - participation, semantic interpretation and articulation are SEPARATE
 *     evidence fields — never folded into one "correct";
 *   - idempotent on attemptKey: a duplicate returns the SAME attempt;
 *   - no recorded speech-capture consent (data-governance `consents`,
 *     consentType "speech_capture") → 403 { code: "consent_required" },
 *     and an unverifiable consent store fails closed (503), never open;
 *   - an unconfigured target language is an honest `unavailable` (with
 *     participation evidence only) — never a fabricated score;
 *   - raw audio is never persisted (the service's transient-audio stance);
 *     `audioRef` records the secure-upload reference when the client used
 *     one. Inline base64 bytes are accepted as the evaluation transport and
 *     discarded with the request.
 */
import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { appendAudit, auditEvents, learners, resolveLearnerAccess, speechEvalAttempts } from "@aivo/db";
import { getAsrProvider } from "../services/asr-provider.js";
import { isMockMode, isProduction } from "../services/mode.js";
import { LIVE_SCORING_METHOD } from "../services/scoring-method.js";
import {
  hasSpeechCaptureConsent,
  isApprovedCaptureBuild,
  isTenantRealSpeechCaptureEnabled,
} from "../services/consent.js";
import { configuredLanguages } from "./capabilities.js";
import { MIN_ASR_CONFIDENCE, scoreAgainstTarget, tokenize } from "./evaluate.js";
import { requireAuth } from "./require-auth.js";
import { speechEvalRouteLog } from "../lib/route-log.js";

const ATTEMPT_KEY_RE = /^[^\s:]{1,128}$/;

export type AttemptStatus = "accepted" | "uncertain" | "unavailable";

export interface AttemptEvidence {
  participation: boolean;
  semantic: { match: boolean; confidence: number } | null;
  articulation: { score: number; model: string } | null;
}

interface AttemptOutcome {
  status: AttemptStatus;
  evidence: AttemptEvidence;
  transcript: string | null;
  provider: string;
  modelVersion: string | null;
}

/**
 * B10 — the verifiable attempt receipt. learning-svc's lesson-shell answer
 * route accepts a speech response ONLY as `{ attemptId, digest }` naming an
 * attempt this service recorded, then re-reads the attempt over the internal
 * route below and checks learner / session / step / digest before anything
 * is scored. The digest is deterministic over the persisted attempt fields
 * in a fixed order (never object-key order), so a client cannot present a
 * transcript or status the service did not record.
 */
export const SPEECH_ATTEMPT_RECEIPT_VERSION = "speech-attempt-receipt@v1";

export type SpeechQualityFlag = "no_audio" | "audio_unusable" | "low_confidence" | "evaluation_unavailable" | "language_unsupported";

export function attemptReceiptDigest(row: {
  id: string;
  learnerId: string;
  sessionId: string;
  stepId: string;
  attemptKey: string;
  targetLang: string;
  status: string;
  transcript: string | null;
  evidence: unknown;
}): string {
  const ev = (row.evidence ?? {}) as Partial<AttemptEvidence>;
  const canonical = JSON.stringify([
    SPEECH_ATTEMPT_RECEIPT_VERSION,
    row.id,
    row.learnerId,
    row.sessionId,
    row.stepId,
    row.attemptKey,
    row.targetLang,
    row.status,
    row.transcript ?? null,
    ev.participation === true,
    ev.semantic ? [ev.semantic.match === true, Number(ev.semantic.confidence)] : null,
    ev.articulation ? [Number(ev.articulation.score), String(ev.articulation.model)] : null,
  ]);
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

/**
 * Quality flags derived from the RECORDED attempt (never client-asserted):
 * the consumer maps any of them to `inconclusive` — low confidence or poor
 * audio is never incorrect and never correct.
 */
export function attemptQualityFlags(row: { status: string; transcript: string | null; evidence: unknown; provider?: string | null }): SpeechQualityFlag[] {
  const ev = (row.evidence ?? {}) as Partial<AttemptEvidence>;
  const flags: SpeechQualityFlag[] = [];
  if (ev.participation !== true) flags.push("no_audio");
  if (row.status === "unavailable") flags.push(row.provider === "none" && ev.participation === true ? "language_unsupported" : "evaluation_unavailable");
  if (row.status === "uncertain") flags.push(row.transcript ? "low_confidence" : "audio_unusable");
  return flags;
}

function attemptWire(row: any) {
  const ev = (row.evidence ?? {}) as Partial<AttemptEvidence>;
  return {
    attemptId: row.id,
    status: row.status,
    evidence: row.evidence,
    transcript: row.transcript ?? null,
    /** The semantic-match confidence the service recorded (null when none). */
    confidence: ev.semantic && typeof ev.semantic.confidence === "number" ? ev.semantic.confidence : null,
    quality: { flags: attemptQualityFlags(row) },
    provider: row.provider ?? "none",
    modelVersion: row.modelVersion ?? null,
    binding: {
      learnerId: row.learnerId,
      sessionId: row.sessionId,
      stepId: row.stepId,
      attemptKey: row.attemptKey,
      targetLang: row.targetLang,
    },
    receipt: {
      version: SPEECH_ATTEMPT_RECEIPT_VERSION,
      receiptId: row.id,
      attemptId: row.id,
      digest: attemptReceiptDigest(row),
    },
  };
}

/**
 * B10 — internal verification read for learning-svc:
 *   GET /api/speech-eval/internal/attempts/:attemptId
 * Service principals only (x-service-token); the delegated tenant scope
 * (x-tenant-id) must cover the attempt's tenant. Returns the same wire shape
 * the POST returned, so the consumer compares the receipt digest and the
 * binding (learner / session / step) against what the learner submitted.
 */
export function registerInternalAttemptLookupRoute(app: FastifyInstance, db: any | null) {
  app.get(
    "/api/speech-eval/internal/attempts/:attemptId",
    {
      preHandler: requireAuth,
      schema: {
        tags: ["SpeechEval", "internal"],
        operationId: "speechEvalInternalAttemptLookup",
        summary: "Verify a recorded speech attempt receipt (internal service callers only)",
        params: { type: "object", required: ["attemptId"], properties: { attemptId: { type: "string" } } },
        response: {
          200: { type: "object", additionalProperties: true },
          401: { type: "object", additionalProperties: true },
          403: { type: "object", additionalProperties: true },
          404: { type: "object", additionalProperties: true },
          503: { type: "object", additionalProperties: true },
        },
      },
    },
    async (request, reply) => {
      const auth = request.auth;
      if (!auth) return reply.code(401).send({ error: "authentication required" });
      if (auth.role !== "service") {
        return reply.code(403).send({ error: "attempt verification is an internal service surface", code: "internal_only" });
      }
      if (!db) return reply.code(503).send({ error: "attempts store unavailable", code: "attempts_unavailable", retryable: true });
      const { attemptId } = request.params as { attemptId: string };
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(attemptId)) {
        return reply.code(404).send({ error: "unknown attempt", code: "attempt_not_found" });
      }
      const [row] = await db.select().from(speechEvalAttempts).where(eq(speechEvalAttempts.id, attemptId)).limit(1);
      if (!row) return reply.code(404).send({ error: "unknown attempt", code: "attempt_not_found" });
      const tenantScope = (auth.tenantId ?? "").trim();
      if (!tenantScope) {
        return reply.code(403).send({ error: "service caller must present its tenant scope (x-tenant-id)", code: "tenant_scope_missing" });
      }
      if (row.tenantId && row.tenantId !== tenantScope) {
        return reply.code(403).send({ error: "tenant scope does not cover this attempt", code: "tenant_scope_mismatch" });
      }
      return attemptWire(row);
    },
  );
}

export function registerAttemptsRoute(app: FastifyInstance, db: any | null) {
  app.post(
    "/api/speech-eval/attempts",
    {
      preHandler: requireAuth,
      schema: {
        tags: ["SpeechEval"],
        operationId: "speechEvalCreateAttempt",
        summary:
          "Record and evaluate one speech attempt (idempotent on attemptKey; participation/semantic/articulation evidence kept separate)",
        body: {
          type: "object",
          required: ["learnerId", "sessionId", "stepId", "targetLang", "attemptKey"],
          additionalProperties: true,
          properties: {
            learnerId: { type: "string" },
            sessionId: { type: "string" },
            stepId: { type: "string" },
            targetLang: { type: "string", minLength: 2, maxLength: 35 },
            expectedText: { type: "string", maxLength: 2000 },
            attemptKey: { type: "string", minLength: 1, maxLength: 128 },
            audioBase64: { type: "string" },
            audioRef: { type: "string", maxLength: 512 },
            mimeType: { type: "string", maxLength: 64 },
            captureBuild: { type: "string", maxLength: 128 },
          },
        },
        response: {
          200: { type: "object", additionalProperties: true },
          400: { type: "object", additionalProperties: true },
          401: { type: "object", additionalProperties: true },
          403: { type: "object", additionalProperties: true },
          404: { type: "object", additionalProperties: true },
          422: { type: "object", additionalProperties: true },
          499: { type: "object", additionalProperties: true },
          503: { type: "object", additionalProperties: true },
        },
      },
    },
    async (request, reply) => {
      const auth = request.auth;
      if (!auth) return reply.code(401).send({ error: "authentication required" });
      const body = request.body as {
        learnerId: string;
        sessionId: string;
        stepId: string;
        targetLang: string;
        expectedText?: string;
        attemptKey: string;
        audioBase64?: string;
        audioRef?: string;
        mimeType?: string;
        captureBuild?: string;
      };
      if (!ATTEMPT_KEY_RE.test(body.attemptKey)) {
        return reply.code(400).send({ error: "attemptKey must be 1-128 characters with no ':' or whitespace" });
      }
      if (!db) {
        return reply.code(503).send({ error: "attempts store unavailable", code: "attempts_unavailable", retryable: true });
      }

      let audio: Buffer = Buffer.alloc(0);
      let clientAborted = Boolean(request.raw.aborted || request.raw.destroyed);
      const onAborted = () => {
        clientAborted = true;
      };
      request.raw.once("aborted", onAborted);

      try {
        // Condition 4: Approved capture client build/version (`approvedCaptureBuild`).
        const headerBuild =
          typeof request.headers["x-aivo-capture-build"] === "string"
            ? request.headers["x-aivo-capture-build"]
            : undefined;
        const presentedBuild = headerBuild ?? body.captureBuild;
        if (!isApprovedCaptureBuild(presentedBuild)) {
          return reply.code(403).send({
            error: "unapproved or missing speech capture client build",
            code: "unapproved_capture_build",
          });
        }

        const [learner] = await db
          .select({ id: learners.id, tenantId: learners.tenantId })
          .from(learners)
          .where(eq(learners.id, body.learnerId))
          .limit(1);
        if (!learner) return reply.code(404).send({ error: "unknown learner" });

        if (auth.role === "service") {
          const tenantScope = (auth.tenantId ?? "").trim();
          if (!tenantScope) {
            return reply.code(403).send({
              error: "service caller must present its tenant scope (x-tenant-id)",
              code: "tenant_scope_missing",
            });
          }
          if (learner.tenantId !== tenantScope) {
            return reply.code(403).send({
              error: "tenant scope does not cover this learner",
              code: "tenant_scope_mismatch",
            });
          }
        } else {
          const access = await resolveLearnerAccess(db, {
            actorId: auth.sub,
            actorRole: typeof auth.role === "string" ? auth.role.toLowerCase() : undefined,
            actorTenantId: auth.tenantId,
            learnerId: body.learnerId,
          });
          if (!access.allow) {
            return reply.code(403).send({ error: "Forbidden", code: access.reason });
          }
        }

        // Condition 1: Tenant `stageRealSpeechCapture` enabled AND `!isKilled("stageRealSpeechCapture")`.
        let orgEnabled: boolean;
        try {
          orgEnabled = await isTenantRealSpeechCaptureEnabled(db, learner.tenantId);
        } catch (err) {
          speechEvalRouteLog.logger.warn({ err }, "speech tenant flag unverifiable; failing closed");
          return reply.code(503).send({ error: "feature flag store unavailable", code: "flags_unverifiable", retryable: true });
        }
        if (!orgEnabled) {
          return reply.code(403).send({
            error: "real speech capture is disabled for this organization",
            code: "feature_disabled",
          });
        }

        // Condition 2: Active guardian `speech_capture` consent matching (tenantId, learnerId) & temporal window.
        let consented: boolean;
        try {
          consented = await hasSpeechCaptureConsent(db, body.learnerId, new Date(), learner.tenantId);
        } catch (err) {
          speechEvalRouteLog.logger.warn({ err }, "speech consent unverifiable; failing closed");
          return reply.code(503).send({ error: "consent store unavailable", code: "consent_unverifiable", retryable: true });
        }
        if (!consented) {
          return reply.code(403).send({ error: "no recorded speech/audio consent for this learner", code: "consent_required" });
        }

        // Condition 3: Supported locale and configured speech provider — fail closed with 0 DB rows!
        if (!configuredLanguages().includes(body.targetLang)) {
          return reply.code(422).send({
            error: "target language is not configured for speech capture",
            code: "language_unsupported",
          });
        }
        const providerBound = (isMockMode() && !isProduction()) || getAsrProvider().name !== "null";
        if (!providerBound) {
          return reply.code(503).send({
            error: "speech evaluation provider is not configured",
            code: "provider_unbound",
            retryable: true,
          });
        }

        if (clientAborted || request.raw.aborted) {
          return reply.code(499).send({ error: "request aborted before evaluation", code: "request_aborted" });
        }

        // Idempotent replay BEFORE any provider work (only while consent & flag remain active).
        const [existing] = await db
          .select()
          .from(speechEvalAttempts)
          .where(
            and(
              eq(speechEvalAttempts.learnerId, body.learnerId),
              eq(speechEvalAttempts.attemptKey, body.attemptKey),
            ),
          )
          .limit(1);
        if (existing) return attemptWire(existing);

        audio = body.audioBase64 ? Buffer.from(body.audioBase64, "base64") : Buffer.alloc(0);
        const hasAudio = audio.length > 0;
        const outcome = await evaluateAttempt({
          request,
          body,
          audio,
          hasAudio,
          tenantId: learner.tenantId ?? auth.tenantId ?? "",
        });

        // Zero-fill ephemeral audio bytes immediately after evaluation completes!
        if (audio.length > 0) audio.fill(0);

        if (clientAborted || request.raw.aborted) {
          return reply.code(499).send({ error: "request aborted before persistence", code: "request_aborted" });
        }

        // CRITICAL ZERO-RETENTION PRE-COMMIT GATE:
        // Re-verify tenant flag + kill switch + active non-revoked non-expired (tenantId, learnerId)
        // `speech_capture` consent INSIDE the transaction IMMEDIATELY BEFORE inserting into
        // `speech_eval_attempts` so mid-capture revocation, expiry, kill switch, or abort writes ZERO rows!
        const commitOutcome = await db.transaction(async (tx: any) => {
          if (clientAborted || request.raw.aborted) {
            return { kind: "aborted" as const };
          }
          const stillEnabled = await isTenantRealSpeechCaptureEnabled(tx, learner.tenantId);
          if (!stillEnabled) {
            return { kind: "denied" as const, code: "feature_disabled" as const };
          }
          const stillConsented = await hasSpeechCaptureConsent(tx, body.learnerId, new Date(), learner.tenantId);
          if (!stillConsented) {
            return { kind: "denied" as const, code: "consent_revoked" as const };
          }

          const [inserted] = await tx
            .insert(speechEvalAttempts)
            .values({
              tenantId: learner.tenantId ?? null,
              learnerId: body.learnerId,
              sessionId: String(body.sessionId).slice(0, 200),
              stepId: String(body.stepId).slice(0, 200),
              targetLang: body.targetLang,
              attemptKey: body.attemptKey,
              // Zero-retention guarantee: raw audio and upload refs are NEVER persisted.
              audioRef: null,
              status: outcome.status,
              evidence: outcome.evidence,
              transcript: outcome.transcript,
              provider: outcome.provider,
              modelVersion: outcome.modelVersion,
            })
            .onConflictDoNothing()
            .returning();

          if (inserted) return { kind: "persisted" as const, row: inserted, replayed: false };

          const [winner] = await tx
            .select()
            .from(speechEvalAttempts)
            .where(
              and(
                eq(speechEvalAttempts.learnerId, body.learnerId),
                eq(speechEvalAttempts.attemptKey, body.attemptKey),
              ),
            )
            .limit(1);
          return { kind: "persisted" as const, row: winner, replayed: true };
        });

        if (commitOutcome.kind === "aborted") {
          return reply.code(499).send({ error: "request aborted before persistence", code: "request_aborted" });
        }
        if (commitOutcome.kind === "denied") {
          return reply.code(403).send({
            error:
              commitOutcome.code === "consent_revoked"
                ? "speech/audio consent was revoked before completion"
                : "real speech capture was disabled before completion",
            code: commitOutcome.code,
          });
        }
        if (commitOutcome.replayed) {
          return attemptWire(commitOutcome.row);
        }

        const row = commitOutcome.row;
        try {
          await appendAudit(db, "audit_events", auditEvents, {
            tenantId: learner.tenantId ?? null,
            userId: typeof auth.sub === "string" && auth.sub !== "service" ? auth.sub : null,
            onBehalfOfId: null,
            eventType: "SPEECH_ATTEMPT_RECORDED",
            resourceType: "speech_eval_attempt",
            resourceId: row.id,
            details: {
              learnerId: body.learnerId,
              sessionId: body.sessionId,
              stepId: body.stepId,
              targetLang: body.targetLang,
              status: outcome.status,
              provider: outcome.provider,
              callerRole: auth.role ?? null,
              captureBuild: presentedBuild,
            },
            ipAddress:
              (request.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() ||
              request.ip ||
              null,
            userAgent: request.headers["user-agent"] ?? null,
          });
        } catch (err) {
          speechEvalRouteLog.logger.warn({ err }, "speech attempt audit append failed");
        }
        return attemptWire(row);
      } finally {
        request.raw.removeListener("aborted", onAborted);
        if (audio.length > 0) audio.fill(0);
      }
    },
  );
}

async function evaluateAttempt(args: {
  request: any;
  body: { targetLang: string; expectedText?: string; sessionId: string; stepId: string; mimeType?: string };
  audio: Buffer;
  hasAudio: boolean;
  tenantId: string;
}): Promise<AttemptOutcome> {
  const { body, audio, hasAudio } = args;
  const participation = hasAudio;

  // An unconfigured/unevaluated language never produces a score — the
  // honest outcome is `unavailable` with participation evidence only.
  if (!configuredLanguages().includes(body.targetLang)) {
    return {
      status: "unavailable",
      evidence: { participation, semantic: null, articulation: null },
      transcript: null,
      provider: "none",
      modelVersion: null,
    };
  }
  if (!participation || audio.length === 0) {
    // A reference-only submission records participation; evaluation needs
    // the bytes (no cross-service artifact fetch exists yet — see PR notes).
    return {
      status: "uncertain",
      evidence: { participation, semantic: null, articulation: null },
      transcript: null,
      provider: "none",
      modelVersion: null,
    };
  }
  if (isMockMode() && !isProduction()) {
    // Deterministic dev fixture: participation counts; the mock's token
    // echo gives a full-coverage "match" so flows are walkable locally.
    const expected = body.expectedText ?? "";
    return {
      status: "accepted",
      evidence: {
        participation: true,
        semantic: expected ? { match: true, confidence: 1 } : null,
        articulation: expected ? { score: 95, model: "deterministic-fnv1a-mock" } : null,
      },
      transcript: expected || null,
      provider: "mock",
      modelVersion: "deterministic-fnv1a",
    };
  }

  const provider = getAsrProvider();
  const learnerAuthorization =
    (args.request.headers["x-aivo-learner-authorization"] as string | undefined) ??
    (args.request.headers.authorization as string | undefined);
  const asr = await provider.transcribe({
    audio,
    mimetype: body.mimeType || "audio/webm",
    filename: "attempt.webm",
    language: body.targetLang,
    tenantId: args.tenantId,
    learnerAuthorization,
    sessionId: body.sessionId,
    turnId: body.stepId,
    captureGeneration: "attempt",
  });
  if (asr.status !== "ok") {
    return {
      status: "unavailable",
      evidence: { participation: true, semantic: null, articulation: null },
      transcript: null,
      provider: asr.provider,
      modelVersion: null,
    };
  }
  if (typeof asr.confidence === "number" && asr.confidence < MIN_ASR_CONFIDENCE) {
    return {
      status: "uncertain",
      evidence: { participation: true, semantic: null, articulation: null },
      transcript: asr.transcript.text,
      provider: asr.provider,
      modelVersion: asr.model ?? null,
    };
  }
  const expected = (body.expectedText ?? "").trim();
  if (!expected) {
    // Participation-only step (no modelled utterance to interpret against).
    return {
      status: "accepted",
      evidence: { participation: true, semantic: null, articulation: null },
      transcript: asr.transcript.text,
      provider: asr.provider,
      modelVersion: asr.model ?? null,
    };
  }
  const scored = scoreAgainstTarget(asr, expected);
  if (scored.state === "unsupported" || scored.state === "not-enough-evidence") {
    return {
      status: "uncertain",
      evidence: { participation: true, semantic: null, articulation: null },
      transcript: asr.transcript.text,
      provider: asr.provider,
      modelVersion: asr.model ?? null,
    };
  }
  // Semantic interpretation = ordered token coverage of the expected text;
  // articulation = the (honestly degraded-grade) pronunciation score. They
  // stay separate fields — a confident mismatch is still participation.
  const expectedTokens = tokenize(expected);
  const heardTokens = new Set(tokenize(scored.transcript));
  const coverage =
    expectedTokens.length > 0
      ? expectedTokens.filter((w) => heardTokens.has(w)).length / expectedTokens.length
      : 0;
  return {
    status: "accepted",
    evidence: {
      participation: true,
      semantic: { match: coverage >= 0.6, confidence: Math.round(coverage * 100) / 100 },
      articulation:
        scored.scores.pronunciation !== null
          ? { score: scored.scores.pronunciation, model: LIVE_SCORING_METHOD.id }
          : null,
    },
    transcript: scored.transcript,
    provider: scored.provenance.provider,
    modelVersion: scored.provenance.model ?? null,
  };
}
