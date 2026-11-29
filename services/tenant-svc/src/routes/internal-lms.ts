/**
 * IX04 §C2 / §C3 — LMS course ⇒ AIVO classroom, and learner enrollment.
 *
 *   POST /internal/lms/course-link  {tenantId, provider, issuer, externalCourseId, title,
 *                                     teacherUserId?, ltiContextId?, defaultSchoolId?}
 *        → {classroomId, created}
 *   POST /internal/lms/enroll       {tenantId, classroomId, learnerId} → {enrollmentId, created}
 *
 * Callers: integration-svc's verified LTI launch (JIT, §G2) and API-provider
 * assignment creation (§F3). The tenant is the one the caller resolved from
 * a verified registration / connection; every row read or written here is
 * checked against it (a classroom, learner, teacher, school or LTI context
 * of another tenant is refused or ignored — never adopted). Both routes are
 * idempotent: one classroom per (tenant, provider, issuer, course).
 *
 * Auth: INTERNAL_SERVICE_TOKEN bearer; listed in the enterprise auth hook's
 * skipPaths; registered outside the districtEnterpriseMode kill switch.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, eq } from "drizzle-orm";
import {
  classrooms,
  learners,
  LMS_PROVIDERS,
  lockClassroomRoster,
  lmsCourseLinks,
  ltiContexts,
  ltiDeployments,
  ltiPlatforms,
  schools,
  syncStoredClassroomTeacherLinks,
  users,
  validateClassroomTeacher,
} from "@aivo/db";
import { createLogger } from "@aivo/observability";
import { bodyOf, guardInternalTenant, requireServiceToken, UUID_RE } from "../lib/internal-service-auth.js";
import { upsertEnrollment } from "./internal-roster.js";

export const INTERNAL_LMS_COURSE_LINK_PATH = "/internal/lms/course-link";
export const INTERNAL_LMS_ENROLL_PATH = "/internal/lms/enroll";
const rosterLogger = createLogger("tenant-svc.lms-roster");
export const INTERNAL_LMS_PATHS: readonly string[] = [INTERNAL_LMS_COURSE_LINK_PATH, INTERNAL_LMS_ENROLL_PATH];

class Refusal extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}
class LostRace extends Error {}

function optionalUuid(body: Record<string, unknown>, key: string): string | undefined | null {
  const v = body[key];
  if (v === undefined || v === null || v === "") return undefined;
  return typeof v === "string" && UUID_RE.test(v) ? v : null;
}

interface CourseLinkInput {
  tenantId: string;
  provider: string;
  issuer: string;
  externalCourseId: string;
  title?: string;
  teacherUserId?: string;
  ltiContextId?: string;
  defaultSchoolId?: string;
}

function parseCourseLink(
  tenantId: string,
  body: Record<string, unknown>,
): { ok: true; input: CourseLinkInput } | { ok: false; field: string } {
  if (typeof body.provider !== "string" || !(LMS_PROVIDERS as readonly string[]).includes(body.provider)) {
    return { ok: false, field: "provider" };
  }
  if (typeof body.issuer !== "string" || body.issuer.length > 2048) return { ok: false, field: "issuer" };
  if (
    typeof body.externalCourseId !== "string" ||
    body.externalCourseId.length < 1 ||
    body.externalCourseId.length > 255
  ) {
    return { ok: false, field: "externalCourseId" };
  }
  if (body.title !== undefined && body.title !== null && (typeof body.title !== "string" || body.title.length > 1000)) {
    return { ok: false, field: "title" };
  }
  const teacherUserId = optionalUuid(body, "teacherUserId");
  if (teacherUserId === null) return { ok: false, field: "teacherUserId" };
  const ltiContextId = optionalUuid(body, "ltiContextId");
  if (ltiContextId === null) return { ok: false, field: "ltiContextId" };
  const defaultSchoolId = optionalUuid(body, "defaultSchoolId");
  if (defaultSchoolId === null) return { ok: false, field: "defaultSchoolId" };
  const title = typeof body.title === "string" && body.title.trim() ? body.title.trim() : undefined;
  return {
    ok: true,
    input: {
      tenantId,
      provider: body.provider,
      issuer: body.issuer,
      externalCourseId: body.externalCourseId,
      title,
      teacherUserId,
      ltiContextId,
      defaultSchoolId,
    },
  };
}

async function schoolInTenant(db: any, tenantId: string, schoolId: string | null | undefined): Promise<boolean> {
  if (!schoolId) return false;
  const [row] = await db
    .select({ id: schools.id })
    .from(schools)
    .where(and(eq(schools.id, schoolId), eq(schools.tenantId, tenantId)))
    .limit(1);
  return !!row;
}

/** An lti_contexts row whose platform belongs to the tenant, else null (ignored). */
async function tenantLtiContext(db: any, tenantId: string, ltiContextId?: string): Promise<string | null> {
  if (!ltiContextId) return null;
  const [row] = await db
    .select({ id: ltiContexts.id })
    .from(ltiContexts)
    .innerJoin(ltiDeployments, eq(ltiDeployments.id, ltiContexts.deploymentId))
    .innerJoin(ltiPlatforms, eq(ltiPlatforms.id, ltiDeployments.platformId))
    .where(and(eq(ltiContexts.id, ltiContextId), eq(ltiPlatforms.tenantId, tenantId)))
    .limit(1);
  return row?.id ?? null;
}

async function findCourseLink(db: any, i: CourseLinkInput) {
  const [row] = await db
    .select()
    .from(lmsCourseLinks)
    .where(
      and(
        eq(lmsCourseLinks.tenantId, i.tenantId),
        eq(lmsCourseLinks.provider, i.provider as any),
        eq(lmsCourseLinks.issuer, i.issuer),
        eq(lmsCourseLinks.externalCourseId, i.externalCourseId),
      ),
    )
    .limit(1);
  return row as any | undefined;
}

async function refreshExisting(db: any, link: any, i: CourseLinkInput, contextId: string | null) {
  await db.transaction(async (tx: any) => {
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (i.title) patch.title = i.title.slice(0, 1000);
    if (contextId) patch.ltiContextId = contextId;
    await tx.update(lmsCourseLinks).set(patch).where(eq(lmsCourseLinks.id, link.id));
    if (i.teacherUserId) {
      // Teacher of record only when the classroom has none (never displaced).
      const classroom = await lockClassroomRoster(tx, i.tenantId, link.classroomId);
      if (classroom && !classroom.teacherId) {
        await tx.update(classrooms).set({ teacherId: i.teacherUserId }).where(eq(classrooms.id, classroom.id));
      }
      if (classroom && (!classroom.teacherId || classroom.teacherId === i.teacherUserId)) {
        const { rejected } = await syncStoredClassroomTeacherLinks(tx, {
          tenantId: i.tenantId, classroomId: classroom.id, actorUserId: i.teacherUserId, source: "classroom",
        });
        if (rejected.length) rosterLogger.warn("LMS course staff could not be linked", { classroomId: classroom.id, rejected });
      }
    }
  });
  return { classroomId: link.classroomId as string, created: false };
}

export async function linkCourse(db: any, i: CourseLinkInput): Promise<{ classroomId: string; created: boolean }> {
  let teacher: { id: string; schoolId: string | null } | undefined;
  if (i.teacherUserId) {
    [teacher] = await db
      .select({ id: users.id, schoolId: users.schoolId })
      .from(users)
      .where(and(eq(users.id, i.teacherUserId), eq(users.tenantId, i.tenantId)))
      .limit(1);
    if (!teacher) throw new Refusal(422, "teacher_not_in_tenant");
    const eligible = await validateClassroomTeacher(db, i.tenantId, i.teacherUserId);
    if (!eligible.ok) throw new Refusal(422, "teacher_not_eligible");
  }
  if (i.defaultSchoolId && !(await schoolInTenant(db, i.tenantId, i.defaultSchoolId))) {
    throw new Refusal(422, "school_not_in_tenant");
  }
  const contextId = await tenantLtiContext(db, i.tenantId, i.ltiContextId);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const existing = await findCourseLink(db, i);
    if (existing) return refreshExisting(db, existing, i, contextId);

    // School: the teacher's school → the caller's configured default → the
    // tenant's only active school → refuse (never guess between schools).
    let schoolId: string | null = null;
    if (teacher?.schoolId && (await schoolInTenant(db, i.tenantId, teacher.schoolId))) schoolId = teacher.schoolId;
    if (!schoolId && i.defaultSchoolId) schoolId = i.defaultSchoolId;
    if (!schoolId) {
      const active: Array<{ id: string }> = await db
        .select({ id: schools.id })
        .from(schools)
        .where(and(eq(schools.tenantId, i.tenantId), eq(schools.status, "active")))
        .limit(2);
      if (active.length === 1) schoolId = active[0].id;
    }
    if (!schoolId) throw new Refusal(409, "school_unresolved");

    try {
      const classroomId = await db.transaction(async (tx: any) => {
        const [classroom] = await tx
          .insert(classrooms)
          .values({
            tenantId: i.tenantId,
            schoolId,
            name: (i.title || i.externalCourseId).slice(0, 255),
            teacherId: i.teacherUserId ?? null,
          })
          .returning({ id: classrooms.id });
        const inserted = await tx
          .insert(lmsCourseLinks)
          .values({
            tenantId: i.tenantId,
            provider: i.provider as any,
            issuer: i.issuer,
            externalCourseId: i.externalCourseId,
            ltiContextId: contextId,
            classroomId: classroom.id,
            title: i.title ? i.title.slice(0, 1000) : null,
          })
          .onConflictDoNothing({
            target: [
              lmsCourseLinks.tenantId,
              lmsCourseLinks.provider,
              lmsCourseLinks.issuer,
              lmsCourseLinks.externalCourseId,
            ],
          })
          .returning({ id: lmsCourseLinks.id });
        // A concurrent launch of the same course won: roll our classroom
        // back and reuse theirs.
        if (inserted.length === 0) throw new LostRace();
        return classroom.id as string;
      });
      return { classroomId, created: true };
    } catch (err) {
      if (err instanceof LostRace) continue;
      throw err;
    }
  }
  throw new Refusal(409, "course_link_conflict");
}

export async function enrollLearner(
  db: any,
  tenantId: string,
  classroomId: string,
  learnerId: string,
): Promise<{ enrollmentId: string; created: boolean }> {
  return db.transaction(async (tx: any) => {
    if (!await lockClassroomRoster(tx, tenantId, classroomId)) throw new Refusal(404, "classroom_not_found");
    const [learner] = await tx
      .select({ id: learners.id })
      .from(learners)
      .where(and(eq(learners.id, learnerId), eq(learners.tenantId, tenantId)))
      .limit(1);
    if (!learner) throw new Refusal(404, "learner_not_found");
    const enrollment = await upsertEnrollment(tx, classroomId, learnerId);
    const { rejected } = await syncStoredClassroomTeacherLinks(tx, { tenantId, classroomId, learnerId, source: "classroom" });
    if (rejected.length) rosterLogger.warn("LMS enrollment could not be linked", { classroomId, rejected });
    return enrollment;
  });
}

function sendRefusal(reply: FastifyReply, err: unknown) {
  if (err instanceof Refusal) return reply.status(err.status).send({ error: err.code });
  throw err;
}

export function registerInternalLmsRoutes(app: FastifyInstance, db: any): void {
  app.post(
    INTERNAL_LMS_COURSE_LINK_PATH,
    { preHandler: requireServiceToken },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const body = bodyOf(req);
      const guard = await guardInternalTenant(db, req, reply, body);
      if (!guard.ok) return reply;
      const parsed = parseCourseLink(guard.tenantId, body);
      if (!parsed.ok) return reply.status(400).send({ error: "invalid_request", field: parsed.field });
      try {
        return reply.status(200).send(await linkCourse(db, parsed.input));
      } catch (err) {
        return sendRefusal(reply, err);
      }
    },
  );

  app.post(
    INTERNAL_LMS_ENROLL_PATH,
    { preHandler: requireServiceToken },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const body = bodyOf(req);
      const guard = await guardInternalTenant(db, req, reply, body);
      if (!guard.ok) return reply;
      for (const field of ["classroomId", "learnerId"] as const) {
        const v = body[field];
        if (typeof v !== "string" || !UUID_RE.test(v)) {
          return reply.status(400).send({ error: "invalid_request", field });
        }
      }
      try {
        return reply
          .status(200)
          .send(await enrollLearner(db, guard.tenantId, body.classroomId as string, body.learnerId as string));
      } catch (err) {
        return sendRefusal(reply, err);
      }
    },
  );
}
