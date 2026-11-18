/**
 * Teacher effective-target preview (D03/CC-05, 2026-09-17 handoff).
 *
 * GET /api/learning/teacher/target-preview?learnerId=&subject=&classId=
 *   → { learnerId, subject, target, plannerTarget, plannerTargetSource,
 *       focusEnabled }
 *
 * The preview calls resolveInstructionalTarget — the SAME resolver the
 * lesson shell and general sessions use for delivery (R07) — so what the
 * teacher previews IS what the learner would be served, including the
 * external-focus overlay, pins and degradations. Nothing here fabricates a
 * target: an unreachable resolver previews as the same typed degradation
 * delivery would persist.
 *
 * Authorization: a TEACHER may preview only a learner they actually teach —
 * enrolled in a classroom they own (classId narrows the check when given)
 * or an ACCEPTED learner-teacher link. District/platform admins are
 * tenant-scoped. Out of scope reads 404 — no existence leak.
 */
import type { FastifyInstance } from "fastify";
import { and, eq, isNull } from "drizzle-orm";
import { classroomCoTeachers, classroomEnrollments, classrooms, learnerTeachers, learners } from "@aivo/db";
import { extractAuth } from "../lib/tenant.js";
import { resolveInstructionalTarget } from "../services/instructional-target.js";

const LOOSE = { type: "object", additionalProperties: true } as const;

async function teacherTeachesLearner(
  db: any,
  tenantId: string,
  teacherId: string,
  learnerId: string,
  classId: string | null,
): Promise<boolean> {
  const enrollmentRows = await db
    .select({ classroomId: classroomEnrollments.classroomId })
    .from(classroomEnrollments)
    .innerJoin(classrooms, eq(classroomEnrollments.classroomId, classrooms.id))
    .where(
      and(
        eq(classroomEnrollments.learnerId, learnerId),
        eq(classrooms.tenantId, tenantId),
        eq(classrooms.teacherId, teacherId),
        isNull(classroomEnrollments.removedAt),
        ...(classId ? [eq(classrooms.id, classId)] : []),
      ),
    )
    .limit(1);
  if (enrollmentRows.length > 0) return true;

  const coTeacherRows = await db
    .select({ classroomId: classroomEnrollments.classroomId })
    .from(classroomEnrollments)
    .innerJoin(classrooms, eq(classroomEnrollments.classroomId, classrooms.id))
    .innerJoin(
      classroomCoTeachers,
      and(
        eq(classroomCoTeachers.classroomId, classrooms.id),
        eq(classroomCoTeachers.tenantId, classrooms.tenantId),
      ),
    )
    .where(
      and(
        eq(classroomEnrollments.learnerId, learnerId),
        eq(classrooms.tenantId, tenantId),
        eq(classroomCoTeachers.userId, teacherId),
        eq(classroomCoTeachers.status, "active"),
        isNull(classroomEnrollments.removedAt),
        ...(classId ? [eq(classrooms.id, classId)] : []),
      ),
    )
    .limit(1);
  if (coTeacherRows.length > 0) return true;

  if (classId) return false; // an explicit class was named — the link must be through it
  const linkRows = await db
    .select({ id: learnerTeachers.id })
    .from(learnerTeachers)
    .where(
      and(
        eq(learnerTeachers.learnerId, learnerId),
        eq(learnerTeachers.teacherUserId, teacherId),
        eq(learnerTeachers.status, "ACCEPTED"),
      ),
    )
    .limit(1);
  return linkRows.length > 0;
}

export function registerTeacherTargetPreviewRoutes(app: FastifyInstance, db: any) {
  app.get("/api/learning/teacher/target-preview", {
    schema: {
      tags: ["Teacher"],
      operationId: "teacherTargetPreview",
      summary: "Preview a learner's effective instructional target via the delivery resolver",
      querystring: {
        type: "object",
        required: ["learnerId", "subject"],
        properties: {
          learnerId: { type: "string" },
          subject: { type: "string" },
          classId: { type: "string" },
        },
      },
      response: { 200: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE },
    },
  }, async (request, reply) => {
    const auth = await extractAuth(request);
    if (!auth?.tenantId) return reply.code(401).send({ error: "Authentication required" });
    const role = String((auth as any).role ?? "");
    if (!["TEACHER", "DISTRICT_ADMIN", "PLATFORM_ADMIN"].includes(role)) {
      return reply.code(403).send({ error: "Insufficient role" });
    }
    const { learnerId, subject, classId } = request.query as {
      learnerId: string;
      subject: string;
      classId?: string;
    };

    const [learner] = await db
      .select({ id: learners.id, tenantId: learners.tenantId })
      .from(learners)
      .where(eq(learners.id, learnerId))
      .limit(1);
    if (!learner) return reply.code(404).send({ error: "Learner not found" });
    if (role !== "PLATFORM_ADMIN" && String(learner.tenantId) !== String(auth.tenantId)) {
      return reply.code(404).send({ error: "Learner not found" });
    }
    if (role === "TEACHER") {
      const teaches = await teacherTeachesLearner(
        db,
        String(learner.tenantId),
        String(auth.sub ?? ""),
        learnerId,
        classId ?? null,
      );
      if (!teaches) return reply.code(404).send({ error: "Learner not found" });
    }

    const bundle = await resolveInstructionalTarget({
      learnerId,
      subject,
      tenantId: String(learner.tenantId),
      // CC-14: the preview sees the weekly-plan overlay exactly as delivery does.
      db,
      ctx: { learnerId, correlationId: (request as any).id },
    });
    return {
      learnerId,
      subject,
      // The delivery contract itself — no preview-only re-derivation.
      target: bundle.target,
      plannerTarget: bundle.canonicalForPlanner,
      plannerTargetSource: bundle.plannerTargetSource,
      focusEnabled: bundle.focusEnabled,
      // null = truthfully "no weekly plan this week; the syllabus continues".
      weeklyPlan: bundle.weeklyPlan,
    };
  });
}
