/**
 * Governance subscriber routes (`/__governance/erase` & `/__governance/export`)
 * for `speech-eval-svc` (`speech_eval_attempts`, ADR 0034).
 *
 * Raw audio is zero-retention and never stored; this subscriber exports and
 * purges persisted attempt metadata, transcripts, scores, and receipts for a
 * learner on DSAR export/erasure and `speech_capture` consent withdrawal.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import { appendAudit, auditEvents, learners, speechEvalAttempts } from "@aivo/db";
import { matchesLegacyInternalSecret } from "@aivo/security";
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { speechEvalRouteLog } from "../lib/route-log.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

interface GovernanceBody {
  subjectId?: string;
  subjectType?: string;
  tenantId?: string | null;
  dsarId?: string | null;
}

async function resolveLearnerIds(db: any, subjectId: string, tenantId: string | null): Promise<string[]> {
  if (!isUuid(subjectId)) return [];
  const conds = [or(eq(learners.id, subjectId), eq(learners.userId, subjectId))!];
  if (tenantId && isUuid(tenantId)) conds.push(eq(learners.tenantId, tenantId));
  const rows = await db
    .select({ id: learners.id })
    .from(learners)
    .where(and(...conds));
  return [...new Set([subjectId, ...rows.map((r: { id: string }) => r.id)])].filter(isUuid);
}

/**
 * Peer-service gate. The only caller is data-governance-svc's orchestrator,
 * which presents the shared INTERNAL_SERVICE_KEY in `x-internal-key`; there is
 * no end-user principal on these routes and a user bearer is never accepted.
 */
async function requireInternalKey(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const expected = internalSenderSecret("INTERNAL_SERVICE_KEY");
  if (!matchesLegacyInternalSecret(request.headers["x-internal-key"], expected)) {
    // Returning the sent reply ends the request here; the handler never runs.
    return reply.code(401).send({ error: "unauthorized" });
  }
}

/**
 * Append the governance operation to the hash-chained audit log. The receipt
 * returned to the orchestrator is the operation's result; a failed audit
 * append is logged and does not turn a completed erase or export into a
 * failure the orchestrator would retry.
 */
async function recordGovernanceAudit(
  db: any,
  request: FastifyRequest,
  operation: "erase" | "export",
  subject: { subjectId: string; subjectType: string; tenantId: string | null; dsarId: string | null },
  attemptCount: number,
): Promise<void> {
  try {
    await appendAudit(db, "audit_events", auditEvents, {
      tenantId: isUuid(subject.tenantId) ? subject.tenantId : null,
      userId: null,
      onBehalfOfId: null,
      eventType: operation === "erase" ? "SPEECH_ATTEMPTS_ERASED" : "SPEECH_ATTEMPTS_EXPORTED",
      resourceType: "speech_eval_attempt",
      resourceId: null,
      details: {
        subjectId: subject.subjectId,
        subjectType: subject.subjectType,
        dsarId: subject.dsarId,
        attemptCount,
        caller: "data-governance-svc",
      },
      ipAddress: request.ip || null,
      userAgent: request.headers["user-agent"] ?? null,
    });
  } catch (err) {
    // Fastify is built with logger: false in this service; request.log is a
    // no-op in deployed pods, so the failure goes to the service's logger.
    speechEvalRouteLog.logger.warn({ err, operation }, "speech governance audit append failed");
  }
}

export function registerGovernanceRoutes(app: FastifyInstance, db: any | null): void {
  app.post<{ Body: GovernanceBody }>("/__governance/erase", { preHandler: [requireInternalKey] }, async (request, reply) => {
    const body = request.body ?? {};
    const subjectId = typeof body.subjectId === "string" ? body.subjectId.trim() : "";
    if (!subjectId) {
      return reply.code(400).send({ error: "subjectId required" });
    }
    const subjectType = typeof body.subjectType === "string" ? body.subjectType : "learner";
    const tenantId = typeof body.tenantId === "string" ? body.tenantId : null;
    const dsarId = typeof body.dsarId === "string" ? body.dsarId : null;

    if (!db) {
      return {
        receiptVersion: 1,
        service: "speech-eval-svc",
        operation: "erase",
        ok: true,
        subjectId,
        subjectType,
        tenantId,
        dsarId,
        counts: { speech_eval_attempts: 0 },
      };
    }

    const learnerIds = await resolveLearnerIds(db, subjectId, tenantId);
    let erasedCount = 0;
    if (learnerIds.length > 0) {
      const conds = [inArray(speechEvalAttempts.learnerId, learnerIds)];
      if (tenantId && isUuid(tenantId)) {
        conds.push(or(eq(speechEvalAttempts.tenantId, tenantId), isNull(speechEvalAttempts.tenantId))!);
      }
      const deleted = await db
        .delete(speechEvalAttempts)
        .where(and(...conds))
        .returning({ id: speechEvalAttempts.id });
      erasedCount = deleted.length;
    }
    await recordGovernanceAudit(db, request, "erase", { subjectId, subjectType, tenantId, dsarId }, erasedCount);

    return {
      receiptVersion: 1,
      service: "speech-eval-svc",
      operation: "erase",
      ok: true,
      subjectId,
      subjectType,
      tenantId,
      dsarId,
      counts: { speech_eval_attempts: erasedCount },
    };
  });

  app.post<{ Body: GovernanceBody }>("/__governance/export", { preHandler: [requireInternalKey] }, async (request, reply) => {
    const body = request.body ?? {};
    const subjectId = typeof body.subjectId === "string" ? body.subjectId.trim() : "";
    if (!subjectId) {
      return reply.code(400).send({ error: "subjectId required" });
    }
    const subjectType = typeof body.subjectType === "string" ? body.subjectType : "learner";
    const tenantId = typeof body.tenantId === "string" ? body.tenantId : null;
    const dsarId = typeof body.dsarId === "string" ? body.dsarId : null;

    if (!db) {
      return {
        receiptVersion: 1,
        service: "speech-eval-svc",
        operation: "export",
        ok: true,
        subjectId,
        subjectType,
        tenantId,
        dsarId,
        counts: { speech_eval_attempts: 0 },
        bundle: { attempts: [] },
      };
    }

    const learnerIds = await resolveLearnerIds(db, subjectId, tenantId);
    let exportedRows: Array<Record<string, unknown>> = [];
    if (learnerIds.length > 0) {
      const conds = [inArray(speechEvalAttempts.learnerId, learnerIds)];
      if (tenantId && isUuid(tenantId)) {
        conds.push(or(eq(speechEvalAttempts.tenantId, tenantId), isNull(speechEvalAttempts.tenantId))!);
      }
      const rows = await db
        .select()
        .from(speechEvalAttempts)
        .where(and(...conds))
        .orderBy(asc(speechEvalAttempts.createdAt));
      exportedRows = rows.map((r: any) => ({
        id: r.id,
        tenantId: r.tenantId,
        learnerId: r.learnerId,
        sessionId: r.sessionId,
        stepId: r.stepId,
        targetLang: r.targetLang,
        attemptKey: r.attemptKey,
        status: r.status,
        evidence: r.evidence,
        transcript: r.transcript,
        provider: r.provider,
        modelVersion: r.modelVersion,
        createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
      }));
    }
    await recordGovernanceAudit(db, request, "export", { subjectId, subjectType, tenantId, dsarId }, exportedRows.length);

    return {
      receiptVersion: 1,
      service: "speech-eval-svc",
      operation: "export",
      ok: true,
      subjectId,
      subjectType,
      tenantId,
      dsarId,
      counts: { speech_eval_attempts: exportedRows.length },
      bundle: { attempts: exportedRows },
    };
  });
}
