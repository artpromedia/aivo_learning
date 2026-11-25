/**
 * Generated-lesson reserve: internal routes (service identity only).
 *
 *   POST /api/learning/lesson-reserve/internal/fill    queue a fill for a learner
 *        (enrollment, the first fill after discovery release). 202 + how many
 *        fills were queued. Never generates on the request.
 *   GET  /api/learning/lesson-reserve/internal/health  the platform-admin health
 *        view: ready depth and learner/tutor pairs below the two-day floor per
 *        subject. Aggregates only, no learner ids.
 */
import type { FastifyInstance } from "fastify";
import { ALL_TUTOR_KEYS, getSubjectsForTutor, type TutorKey } from "@aivo/billing-entitlements";
import { appendAudit, auditEvents } from "@aivo/db";
import { resolveSessionAccess } from "@aivo/entitlement-runtime";
import { requireLearnerAccessTyped } from "../lib/tenant.js";
import { measureReserveDepth, RESERVE_MIN_DAYS, RESERVE_TARGET_DAYS } from "../services/lesson-reserve.js";
import { requestReserveFill } from "../services/lesson-reserve-runner.js";

const LOOSE = { type: "object", additionalProperties: true } as const;

export function registerLessonReserveRoutes(app: FastifyInstance, db: any): void {
  app.post("/api/learning/lesson-reserve/internal/fill", {
    schema: {
      tags: ["LessonReserve"],
      operationId: "requestLessonReserveFill",
      summary: "Queue a generated-lesson reserve fill for a learner (service only)",
      body: {
        type: "object",
        additionalProperties: false,
        required: ["learnerId", "trigger"],
        properties: {
          learnerId: { type: "string", format: "uuid" },
          trigger: { type: "string", enum: ["enrollment", "discovery_release"] },
          tutorSlugs: { type: "array", maxItems: 14, items: { type: "string", enum: [...ALL_TUTOR_KEYS] } },
        },
      },
      response: { 202: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE, 503: LOOSE },
    },
  }, async (request, reply) => {
    const body = request.body as { learnerId: string; trigger: "enrollment" | "discovery_release"; tutorSlugs?: string[] };
    // Service identity only. The learner's tenant comes from the learner row,
    // never from the caller; an undecidable lookup is 503, never a 404.
    const caller = await requireLearnerAccessTyped(request, reply, db, body.learnerId, "write");
    if (!caller) return reply;
    if (caller.relationship !== "service") return reply.code(403).send({ code: "forbidden" });
    let tutorSlugs = body.tutorSlugs ?? [];
    if (tutorSlugs.length === 0) {
      // Every subject the learner is entitled to (quota is a usage window, still entitled).
      const entitled: string[] = [];
      for (const slug of ALL_TUTOR_KEYS) {
        const subjectId = getSubjectsForTutor(slug as TutorKey)[0] ?? null;
        if (!subjectId) continue;
        try {
          const { access } = await resolveSessionAccess(db, { learnerId: body.learnerId, tenantId: caller.tenantId, tutorKey: slug as TutorKey, subjectId, requestedAt: new Date() });
          if (access.allowed || access.denialReason === "quota_exhausted") entitled.push(slug);
        } catch {
          /* unreadable entitlement: not filled now; the nightly pass retries */
        }
      }
      tutorSlugs = entitled;
    }
    // Persist the request before scheduling. The queue may deduplicate it or be full.
    try {
      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: caller.tenantId,
        userId: null,
        eventType: "LESSON_RESERVE_FILL_REQUESTED",
        resourceType: "learner",
        resourceId: body.learnerId,
        details: {
          service: request.headers["x-internal-service"],
          trigger: body.trigger,
          tutorCount: tutorSlugs.length,
        },
      });
    } catch {
      return reply.code(503).send({ code: "audit_unavailable", retryable: true });
    }
    const queued = requestReserveFill(app, db, { tenantId: caller.tenantId, learnerId: body.learnerId, tutorSlugs, trigger: body.trigger });
    return reply.code(202).send({ queued, tutorSlugs, targetDays: RESERVE_TARGET_DAYS, floorDays: RESERVE_MIN_DAYS });
  });

  app.get("/api/learning/lesson-reserve/internal/health", {
    schema: { tags: ["LessonReserve"], operationId: "lessonReserveHealth", summary: "Generated-lesson reserve depth per subject (service only, aggregates)", response: { 200: LOOSE, 403: LOOSE } },
  }, async (request, reply) => {
    const auth = (request as { auth?: { role?: string } }).auth;
    if (String(auth?.role ?? "").toLowerCase() !== "service") return reply.code(403).send({ code: "forbidden" });
    const subjects = await measureReserveDepth(db);
    return { targetDays: RESERVE_TARGET_DAYS, floorDays: RESERVE_MIN_DAYS, subjects, asOf: new Date().toISOString() };
  });
}
