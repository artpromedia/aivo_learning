/**
 * Family speech-capture guardian consent ledger + immediate attempt erasure.
 *
 *   GET    /api/family/learners/:learnerId/speech-capture/consent
 *   PUT    /api/family/learners/:learnerId/speech-capture/consent
 *   DELETE /api/family/learners/:learnerId/speech-capture/consent
 *
 * Backed by the canonical `consents` ledger (`consentType = "speech_capture"`),
 * consumed at capture time by `readSpeechCapturePolicy` (`services/speech-capture-policy.ts`).
 *
 * Authority: parent-owner (`PARENT` role + `verifyParentOwnership` or accepted
 * guardian seat in the learner's tenant). Teachers, caregivers, therapists,
 * learners, and unlinked parents are refused with 403.
 *
 * Withdrawal / `DELETE` atomically marks active `speech_capture` rows revoked,
 * appends a withdrawal ledger entry (`granted: false, revokedAt: now`), AND
 * deletes all `speech_eval_attempts` rows for the learner inside the same DB
 * transaction, emitting `CONSENT_WITHDRAWN`.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import {
  consents,
  learners,
  resolveLearnerAccess,
  speechEvalAttempts,
} from "@aivo/db";
import { authenticateRequest, isUuid, verifyParentOwnership, type AuthUser } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { isFamilyFlagKilled, isFamilyTenantFlagEnabled } from "../lib/tenant-flags.js";
import { errorResponse, passthroughObject } from "./schemas.js";

export const SPEECH_CAPTURE_CONSENT_TYPE = "speech_capture";
const DEFAULT_POLICY_VERSION = "speech-capture/v1";
const DEFAULT_METHOD = "parent_portal";

const learnerParamSchema = {
  type: "object",
  required: ["learnerId"],
  properties: {
    learnerId: { type: "string", format: "uuid" },
  },
} as const;

export const getSpeechCaptureConsentSchema = {
  tags: ["Family"],
  operationId: "getSpeechCaptureConsent",
  summary: "Read guardian speech-capture consent status for a learner",
  params: learnerParamSchema,
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
  },
} as const;

export const putSpeechCaptureConsentSchema = {
  tags: ["Family"],
  operationId: "putSpeechCaptureConsent",
  summary: "Grant or update guardian speech-capture consent for a learner",
  params: learnerParamSchema,
  body: passthroughObject,
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
  },
} as const;

export const deleteSpeechCaptureConsentSchema = {
  tags: ["Family"],
  operationId: "deleteSpeechCaptureConsent",
  summary: "Revoke guardian speech-capture consent and purge speech evaluation attempts",
  params: learnerParamSchema,
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
  },
} as const;

interface AuthorizedLearnerContext {
  auth: AuthUser;
  learner: {
    id: string;
    userId: string | null;
    tenantId: string;
  };
}

// `request, reply` lead the parameter list so the route handlers read as
// `authorizeGuardianOwner(request, reply, …)`: the shape scripts/check-rbac-audit.mjs
// recognises as a handler delegating authentication and learner scope to a gate.
async function authorizeGuardianOwner(
  request: FastifyRequest,
  reply: FastifyReply,
  db: any,
  learnerId: string,
): Promise<AuthorizedLearnerContext | null> {
  const auth = await authenticateRequest(request, reply);
  if (!auth) return null;
  if (!isUuid(learnerId)) {
    reply.code(400).send({ error: "Invalid learnerId", code: "invalid_learner_id" });
    return null;
  }
  if (String(auth.role).toUpperCase() !== "PARENT") {
    reply.code(403).send({ error: "Forbidden", code: "parent_owner_required" });
    return null;
  }

  let authorized = await verifyParentOwnership(db, auth.tenantId, auth.sub, learnerId);
  if (!authorized) {
    try {
      const access = await resolveLearnerAccess(db, {
        actorId: auth.sub,
        actorRole: "parent",
        actorTenantId: auth.tenantId,
        learnerId,
      });
      if (access.allow && access.relationships.includes("guardian")) {
        authorized = true;
      }
    } catch {
      authorized = false;
    }
  }

  if (!authorized) {
    reply.code(403).send({ error: "Forbidden", code: "parent_owner_required" });
    return null;
  }

  const conds = [eq(learners.id, learnerId)];
  if (isUuid(auth.tenantId)) {
    conds.push(eq(learners.tenantId, auth.tenantId));
  }
  const [learner] = await db
    .select({
      id: learners.id,
      userId: learners.userId,
      tenantId: learners.tenantId,
    })
    .from(learners)
    .where(and(...conds))
    .limit(1);

  if (!learner) {
    reply.code(404).send({ error: "Learner not found", code: "learner_not_found" });
    return null;
  }

  return { auth, learner };
}

function isoOrNull(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  const parsed = new Date(String(val));
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function isConsentActive(row: any, now: Date): boolean {
  if (!row || row.granted !== true || row.revokedAt) return false;
  const from = row.effectiveFrom ? new Date(row.effectiveFrom) : null;
  const until = row.effectiveUntil ? new Date(row.effectiveUntil) : null;
  if (from && from.getTime() > now.getTime()) return false;
  if (until && until.getTime() <= now.getTime()) return false;
  return true;
}

async function revokeSpeechCaptureConsentAndPurgeAttempts(
  db: any,
  request: FastifyRequest,
  ctx: AuthorizedLearnerContext,
  policyVersion: string | null = null,
  method: string | null = null,
) {
  const { auth, learner } = ctx;
  const subjects = [learner.id, learner.userId].filter((v): v is string => isUuid(v));
  const now = new Date();

  const txResult = await db.transaction(async (tx: any) => {
    await tx
      .update(consents)
      .set({ revokedAt: now })
      .where(
        and(
          inArray(consents.subjectId, subjects),
          eq(consents.tenantId, learner.tenantId),
          eq(consents.consentType, SPEECH_CAPTURE_CONSENT_TYPE),
          isNull(consents.revokedAt),
        ),
      );

    const [withdrawalRow] = await tx
      .insert(consents)
      .values({
        tenantId: learner.tenantId,
        subjectId: learner.id,
        subjectType: "learner",
        consentType: SPEECH_CAPTURE_CONSENT_TYPE,
        granted: false,
        actorId: auth.sub,
        actorRole: "parent",
        method: method ?? DEFAULT_METHOD,
        policyVersion: policyVersion ?? DEFAULT_POLICY_VERSION,
        purpose: "runtime-personalization",
        effectiveFrom: now,
        revokedAt: now,
      })
      .returning();

    const deletedAttempts = await tx
      .delete(speechEvalAttempts)
      .where(eq(speechEvalAttempts.learnerId, learner.id))
      .returning({ id: speechEvalAttempts.id });

    return {
      withdrawalRow,
      purgedAttempts: deletedAttempts.length,
    };
  });

  await emitFamilyAudit({
    db,
    request,
    eventType: "CONSENT_WITHDRAWN",
    tenantId: learner.tenantId,
    learnerId: learner.id,
    resourceId: txResult.withdrawalRow.id,
    actor: { userId: auth.sub, role: auth.role },
    details: {
      consentType: SPEECH_CAPTURE_CONSENT_TYPE,
      granted: false,
      purgedSpeechEvalAttempts: txResult.purgedAttempts,
    },
  });

  return {
    learnerId: learner.id,
    tenantId: learner.tenantId,
    consentType: SPEECH_CAPTURE_CONSENT_TYPE,
    granted: false,
    revoked: true,
    state: "revoked" as const,
    consentRecordId: txResult.withdrawalRow.id,
    revokedAt: isoOrNull(txResult.withdrawalRow.revokedAt),
    purgedSpeechEvalAttempts: txResult.purgedAttempts,
  };
}

export async function registerSpeechCaptureConsentRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  app.get<{ Params: { learnerId: string } }>(
    "/api/family/learners/:learnerId/speech-capture/consent",
    { schema: getSpeechCaptureConsentSchema },
    async (request, reply) => {
      const ctx = await authorizeGuardianOwner(request, reply, db, request.params.learnerId);
      if (!ctx) return;
      const { learner } = ctx;
      const subjects = [learner.id, learner.userId].filter((v): v is string => isUuid(v));
      const [latest] = await db
        .select()
        .from(consents)
        .where(
          and(
            inArray(consents.subjectId, subjects),
            eq(consents.tenantId, learner.tenantId),
            eq(consents.consentType, SPEECH_CAPTURE_CONSENT_TYPE),
          ),
        )
        .orderBy(desc(consents.createdAt), desc(consents.id))
        .limit(1);

      const now = new Date();
      const active = isConsentActive(latest, now);
      const featureEnabled =
        !isFamilyFlagKilled("stageRealSpeechCapture") &&
        (await isFamilyTenantFlagEnabled(db, learner.tenantId, "stageRealSpeechCapture"));

      const state = !latest
        ? "not_recorded"
        : active
          ? "granted"
          : latest.revokedAt
            ? "revoked"
            : latest.granted === false
              ? "withdrawn"
              : "expired";

      return reply.send({
        learnerId: learner.id,
        tenantId: learner.tenantId,
        consentType: SPEECH_CAPTURE_CONSENT_TYPE,
        featureEnabled,
        granted: active,
        capturePermitted: featureEnabled && active,
        state,
        consent: latest
          ? {
              id: latest.id,
              granted: latest.granted,
              policyVersion: latest.policyVersion ?? null,
              method: latest.method ?? null,
              effectiveFrom: isoOrNull(latest.effectiveFrom),
              effectiveUntil: isoOrNull(latest.effectiveUntil),
              revokedAt: isoOrNull(latest.revokedAt),
              createdAt: isoOrNull(latest.createdAt),
            }
          : null,
      });
    },
  );

  app.put<{ Params: { learnerId: string } }>(
    "/api/family/learners/:learnerId/speech-capture/consent",
    { schema: putSpeechCaptureConsentSchema },
    async (request, reply) => {
      const ctx = await authorizeGuardianOwner(request, reply, db, request.params.learnerId);
      if (!ctx) return;
      const body = (request.body ?? {}) as Record<string, unknown>;
      if (body.granted !== undefined && typeof body.granted !== "boolean") {
        return reply.code(400).send({ error: "granted must be a boolean", code: "invalid_body" });
      }
      const granted = body.granted !== false;
      const policyVersion =
        typeof body.policyVersion === "string" && body.policyVersion.trim().length > 0
          ? body.policyVersion.trim().slice(0, 40)
          : DEFAULT_POLICY_VERSION;
      const method =
        typeof body.method === "string" && body.method.trim().length > 0
          ? body.method.trim().slice(0, 40)
          : DEFAULT_METHOD;

      let effectiveUntil: Date | null = null;
      if (body.effectiveUntil !== undefined && body.effectiveUntil !== null) {
        if (typeof body.effectiveUntil !== "string") {
          return reply.code(400).send({ error: "effectiveUntil must be an ISO timestamp", code: "invalid_body" });
        }
        const parsed = new Date(body.effectiveUntil);
        if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
          return reply
            .code(400)
            .send({ error: "effectiveUntil must be a valid future ISO timestamp", code: "invalid_body" });
        }
        effectiveUntil = parsed;
      }

      if (!granted) {
        const revoked = await revokeSpeechCaptureConsentAndPurgeAttempts(
          db,
          request,
          ctx,
          policyVersion,
          method,
        );
        return reply.send(revoked);
      }

      const { auth, learner } = ctx;
      const subjects = [learner.id, learner.userId].filter((v): v is string => isUuid(v));
      const now = new Date();

      const [row] = await db.transaction(async (tx: any) => {
        await tx
          .update(consents)
          .set({ revokedAt: now })
          .where(
            and(
              inArray(consents.subjectId, subjects),
              eq(consents.tenantId, learner.tenantId),
              eq(consents.consentType, SPEECH_CAPTURE_CONSENT_TYPE),
              isNull(consents.revokedAt),
            ),
          );

        return tx
          .insert(consents)
          .values({
            tenantId: learner.tenantId,
            subjectId: learner.id,
            subjectType: "learner",
            consentType: SPEECH_CAPTURE_CONSENT_TYPE,
            granted: true,
            actorId: auth.sub,
            actorRole: "parent",
            method,
            policyVersion,
            purpose: "runtime-personalization",
            effectiveFrom: now,
            effectiveUntil,
          })
          .returning();
      });

      await emitFamilyAudit({
        db,
        request,
        eventType: "CONSENT_RECORDED",
        tenantId: learner.tenantId,
        learnerId: learner.id,
        resourceId: row.id,
        actor: { userId: auth.sub, role: auth.role },
        details: {
          consentType: SPEECH_CAPTURE_CONSENT_TYPE,
          granted: true,
          policyVersion,
          method,
        },
      });

      const featureEnabled =
        !isFamilyFlagKilled("stageRealSpeechCapture") &&
        (await isFamilyTenantFlagEnabled(db, learner.tenantId, "stageRealSpeechCapture"));

      return reply.send({
        learnerId: learner.id,
        tenantId: learner.tenantId,
        consentType: SPEECH_CAPTURE_CONSENT_TYPE,
        featureEnabled,
        granted: true,
        capturePermitted: featureEnabled,
        state: "granted",
        consentRecordId: row.id,
        consent: {
          id: row.id,
          granted: true,
          policyVersion: row.policyVersion ?? null,
          method: row.method ?? null,
          effectiveFrom: isoOrNull(row.effectiveFrom),
          effectiveUntil: isoOrNull(row.effectiveUntil),
          revokedAt: null,
          createdAt: isoOrNull(row.createdAt),
        },
      });
    },
  );

  app.delete<{ Params: { learnerId: string } }>(
    "/api/family/learners/:learnerId/speech-capture/consent",
    { schema: deleteSpeechCaptureConsentSchema },
    async (request, reply) => {
      const ctx = await authorizeGuardianOwner(request, reply, db, request.params.learnerId);
      if (!ctx) return;
      const result = await revokeSpeechCaptureConsentAndPurgeAttempts(db, request, ctx);
      return reply.send(result);
    },
  );
}
