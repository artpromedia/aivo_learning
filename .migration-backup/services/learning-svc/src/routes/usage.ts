/**
 * Server-authoritative usage metering endpoints.
 *
 *   POST /api/learning/sessions/authorize  — entitlement + quota + reserve
 *   POST /api/learning/usage/heartbeat     — record active time
 *   POST /api/learning/usage/complete      — reconcile + release reservation
 *
 * The authorize decision routes through the shared resolver so Free
 * learners get ELA + Math with the weekly pooled quota, and concurrent
 * devices cannot overspend (reservations count against the pool).
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  getTutorKeyForTutorSku,
  getTutorKeyForSubject,
  getSubjectsForTutor,
  isTutorSku,
  isTutorKey,
  isSubjectId,
  type SubjectId,
  type TutorKey,
} from "@aivo/billing-entitlements";
import { requireLearnerAccess } from "../lib/tenant.js";
import { emitLessonAudit } from "../lib/audit.js";
import {
  authorizeSession,
  recordHeartbeat,
  completeUsage,
} from "@aivo/entitlement-runtime";

function resolveTutorAndSubject(body: {
  tutorKey?: string;
  tutorSku?: string;
  subjectId?: string;
}): { tutorKey: TutorKey; subjectId: SubjectId } | null {
  let tutorKey: TutorKey | null = null;
  if (typeof body.tutorKey === "string" && isTutorKey(body.tutorKey)) tutorKey = body.tutorKey;
  else if (typeof body.tutorSku === "string" && isTutorSku(body.tutorSku)) {
    tutorKey = getTutorKeyForTutorSku(body.tutorSku);
  }

  let subjectId: SubjectId | null = null;
  if (typeof body.subjectId === "string" && isSubjectId(body.subjectId)) {
    subjectId = body.subjectId;
    if (!tutorKey) tutorKey = getTutorKeyForSubject(subjectId);
  } else if (tutorKey) {
    subjectId = getSubjectsForTutor(tutorKey)[0] ?? null;
  }
  if (!tutorKey || !subjectId) return null;
  return { tutorKey, subjectId };
}

export function registerUsageRoutes(app: FastifyInstance, db: any): void {
  app.post(
    "/api/learning/sessions/authorize",
    async (
      req: FastifyRequest<{
        Body: {
          learnerId?: string;
          tutorKey?: string;
          tutorSku?: string;
          subjectId?: string;
          reserveSeconds?: number;
          sourcePlatform?: string;
          timeZone?: string;
        };
      }>,
      reply: FastifyReply,
    ) => {
      const body = req.body ?? {};
      if (!body.learnerId) return reply.code(400).send({ error: "learnerId required" });
      const access = await requireLearnerAccess(req, reply, db, body.learnerId, "write");
      if (!access) return;

      const resolved = resolveTutorAndSubject(body);
      if (!resolved) {
        return reply.code(400).send({ error: "A valid tutorKey/tutorSku or subjectId is required" });
      }

      const result = await authorizeSession(db, {
        learnerId: body.learnerId,
        tenantId: access.tenantId,
        tutorKey: resolved.tutorKey,
        subjectId: resolved.subjectId,
        requestedAt: new Date(),
        timeZone: body.timeZone,
        sourcePlatform: body.sourcePlatform,
        reserveSeconds: body.reserveSeconds,
      });

      const a = result.access;
      if (!a.allowed) {
        return reply.code(403).send({
          allowed: false,
          denialReason: a.denialReason,
          planId: a.planId,
          usageLimited: a.usageLimited,
          weeklyLimitSeconds: a.weeklyLimitSeconds,
          remainingSeconds: a.remainingSeconds,
          resetsAt: a.resetsAt,
          recommendedPlanId: a.recommendedPlanId,
          alsoOfferPlanId: a.alsoOfferPlanId,
          upgradeAction: a.upgradeAction,
        });
      }
      await emitLessonAudit({
        db,
        request: req,
        eventType: "USAGE_SESSION_AUTHORIZED",
        tenantId: access.tenantId,
        learnerId: body.learnerId,
        sessionId: result.reservation?.sessionId ?? null,
        details: {
          tutorKey: resolved.tutorKey,
          subjectId: resolved.subjectId,
          planId: a.planId,
          usageWeek: result.usageWeek,
          reservedSeconds: result.reservation?.reservedSeconds ?? 0,
          sourcePlatform: body.sourcePlatform ?? null,
        },
      });
      return reply.send({
        allowed: true,
        planId: a.planId,
        entitlementSource: a.entitlementSource,
        usageLimited: a.usageLimited,
        weeklyLimitSeconds: a.weeklyLimitSeconds,
        remainingSeconds: a.remainingSeconds,
        resetsAt: a.resetsAt,
        usageWeek: result.usageWeek,
        usageSessionId: result.reservation?.sessionId ?? null,
        reservedSeconds: result.reservation?.reservedSeconds ?? 0,
      });
    },
  );

  app.post(
    "/api/learning/usage/heartbeat",
    async (
      req: FastifyRequest<{
        Body: {
          learnerId?: string;
          usageSessionId?: string;
          activeSecondsDelta?: number;
          idempotencyKey?: string;
          sourcePlatform?: string;
        };
      }>,
      reply: FastifyReply,
    ) => {
      const body = req.body ?? {};
      if (!body.learnerId || !body.usageSessionId) {
        return reply.code(400).send({ error: "learnerId and usageSessionId required" });
      }
      const access = await requireLearnerAccess(req, reply, db, body.learnerId, "write");
      if (!access) return;
      const result = await recordHeartbeat(db, {
        sessionId: body.usageSessionId,
        activeSecondsDelta: Number(body.activeSecondsDelta ?? 0),
        idempotencyKey: body.idempotencyKey ?? null,
        sourcePlatform: body.sourcePlatform ?? null,
        // The session must belong to the learner the caller was authorized
        // for — a UUID guess must not drain another learner's quota.
        expectedLearnerId: body.learnerId,
      });
      if (!result.ok) return reply.code(409).send({ error: "Usage session is not active" });
      return reply.send(result);
    },
  );

  app.post(
    "/api/learning/usage/complete",
    async (
      req: FastifyRequest<{
        Body: { learnerId?: string; usageSessionId?: string; finalActiveSeconds?: number };
      }>,
      reply: FastifyReply,
    ) => {
      const body = req.body ?? {};
      if (!body.learnerId || !body.usageSessionId) {
        return reply.code(400).send({ error: "learnerId and usageSessionId required" });
      }
      const access = await requireLearnerAccess(req, reply, db, body.learnerId, "write");
      if (!access) return;
      const result = await completeUsage(db, {
        sessionId: body.usageSessionId,
        finalActiveSeconds:
          typeof body.finalActiveSeconds === "number" ? body.finalActiveSeconds : undefined,
        expectedLearnerId: body.learnerId,
      });
      if (!result.ok) return reply.code(404).send({ error: "Usage session not found" });
      await emitLessonAudit({
        db,
        request: req,
        eventType: "USAGE_SESSION_COMPLETED",
        tenantId: access.tenantId,
        learnerId: body.learnerId,
        sessionId: body.usageSessionId,
        details: {
          finalActiveSeconds:
            typeof body.finalActiveSeconds === "number" ? body.finalActiveSeconds : null,
        },
      });
      return reply.send(result);
    },
  );
}
