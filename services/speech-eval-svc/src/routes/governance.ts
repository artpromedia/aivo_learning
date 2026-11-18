/**
 * Governance subscriber routes (`/__governance/erase` & `/__governance/export`)
 * for `speech-eval-svc` (`speech_eval_attempts`, ADR 0034).
 *
 * Raw audio is zero-retention and never stored; this subscriber exports and
 * purges persisted attempt metadata, transcripts, scores, and receipts for a
 * learner on DSAR export/erasure and `speech_capture` consent withdrawal.
 */
import type { FastifyInstance } from "fastify";
import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import { learners, speechEvalAttempts } from "@aivo/db";
import { matchesLegacyInternalSecret } from "@aivo/security";
import { internalSenderSecret } from "@aivo/security/internal-service-token";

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

export function registerGovernanceRoutes(app: FastifyInstance, db: any | null): void {
  app.post<{ Body: GovernanceBody }>("/__governance/erase", async (request, reply) => {
    const expected = internalSenderSecret("INTERNAL_SERVICE_KEY");
    if (!matchesLegacyInternalSecret(request.headers["x-internal-key"], expected)) {
      return reply.code(401).send({ error: "unauthorized" });
    }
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

  app.post<{ Body: GovernanceBody }>("/__governance/export", async (request, reply) => {
    const expected = internalSenderSecret("INTERNAL_SERVICE_KEY");
    if (!matchesLegacyInternalSecret(request.headers["x-internal-key"], expected)) {
      return reply.code(401).send({ error: "unauthorized" });
    }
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
