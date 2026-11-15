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
import { hasSpeechCaptureConsent } from "../services/consent.js";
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
          },
        },
        response: {
          200: { type: "object", additionalProperties: true },
          400: { type: "object", additionalProperties: true },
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
      };
      if (!ATTEMPT_KEY_RE.test(body.attemptKey)) {
        return reply.code(400).send({ error: "attemptKey must be 1-128 characters with no ':' or whitespace" });
      }
      if (!db) {
        // No durable store bound: the contract (idempotency + consent) cannot
        // be honoured, so the route refuses rather than evaluating anyway.
        return reply.code(503).send({ error: "attempts store unavailable", code: "attempts_unavailable", retryable: true });
      }
      const [learner] = await db
        .select({ id: learners.id, tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, body.learnerId))
        .limit(1);
      if (!learner) return reply.code(404).send({ error: "unknown learner" });

      // Caller scope — the learnerId comes from the request body, so the
      // caller's own authority must cover THAT learner. A service principal
      // is a transport identity, not authority over any child: its delegated
      // tenant scope (x-tenant-id, mirrored onto auth.tenantId) must BE the
      // learner's tenant. A human caller needs an ACTIVE relationship via the
      // platform's canonical resolver — the same policy family-svc, iep-svc
      // and tutor-svc enforce.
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

      // Consent gate — fail closed. No recorded speech_capture consent means
      // no capture is evaluated or stored, whatever the client sent.
      let consented: boolean;
      try {
        consented = await hasSpeechCaptureConsent(db, body.learnerId);
      } catch (err) {
        speechEvalRouteLog.logger.warn({ err }, "speech consent unverifiable; failing closed");
        return reply.code(503).send({ error: "consent store unavailable", code: "consent_unverifiable", retryable: true });
      }
      if (!consented) {
        return reply.code(403).send({ error: "no recorded speech/audio consent for this learner", code: "consent_required" });
      }

      // Idempotent replay BEFORE any provider work: the same attemptKey
      // names the same attempt forever.
      const [existing] = await db
        .select()
        .from(speechEvalAttempts)
        .where(and(
          eq(speechEvalAttempts.learnerId, body.learnerId),
          eq(speechEvalAttempts.attemptKey, body.attemptKey),
        ))
        .limit(1);
      if (existing) return attemptWire(existing);

      const audio = body.audioBase64 ? Buffer.from(body.audioBase64, "base64") : Buffer.alloc(0);
      const hasAudio = audio.length > 0 || Boolean(body.audioRef);
      const outcome = await evaluateAttempt({
        request,
        body,
        audio,
        hasAudio,
        tenantId: learner.tenantId ?? auth.tenantId ?? "",
      });

      const [row] = await db
        .insert(speechEvalAttempts)
        .values({
          tenantId: learner.tenantId ?? null,
          learnerId: body.learnerId,
          sessionId: String(body.sessionId).slice(0, 200),
          stepId: String(body.stepId).slice(0, 200),
          targetLang: body.targetLang,
          attemptKey: body.attemptKey,
          audioRef: body.audioRef ? String(body.audioRef).slice(0, 512) : null,
          status: outcome.status,
          evidence: outcome.evidence,
          transcript: outcome.transcript,
          provider: outcome.provider,
          modelVersion: outcome.modelVersion,
        })
        .onConflictDoNothing()
        .returning();
      if (!row) {
        // Lost an idempotency race: the first writer's attempt is THE attempt.
        const [winner] = await db
          .select()
          .from(speechEvalAttempts)
          .where(and(
            eq(speechEvalAttempts.learnerId, body.learnerId),
            eq(speechEvalAttempts.attemptKey, body.attemptKey),
          ))
          .limit(1);
        return attemptWire(winner);
      }

      // Hash-chained audit row for the recorded attempt (attribution only —
      // transcript/audio content never enters the audit trail). An audit
      // failure logs and never breaks the learner-facing flow.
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
