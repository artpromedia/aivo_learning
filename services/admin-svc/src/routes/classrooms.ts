/**
 * Sprint 6 — Classroom CRUD routes (admin-svc).
 *
 * Full CRUD for classrooms scoped by school, including a roster management
 * endpoint for adding/removing learners and co-teachers.
 *
 * Persistence is delegated to a ClassroomStore (Postgres in production,
 * in-memory for tests / local dev) following the dpa-store precedent in
 * data-governance-svc. State survives restart and scales horizontally.
 *
 * RBAC + scope (school-scope canonicalization): allowed for DISTRICT_ADMIN
 * and SCHOOL_ADMIN (customer roles only — platform operators use audited
 * impersonation, redesign P0-4). The shared `requireSchoolScope` guard
 * authorizes the ORGANIZATION and the SCHOOL independently — the requested
 * `:schoolId` must be a school of the caller's tenant (and, for
 * SCHOOL_ADMIN, an assigned one); the former `payload.tenantId === schoolId`
 * equality is gone. Every query is scoped through the resolved context:
 * classroom rows via `ctx.campusKeys` (canonical schools.id + legacy alias),
 * learner/staff lookups via the tenant + campus filters.
 */
import type { FastifyInstance } from "fastify";
import { learners, users, tenantCampusFilter } from "@aivo/db";
import { and, eq, inArray } from "drizzle-orm";
import { logAuditEvent } from "./audit.js";
import { requireSchoolScope, type SchoolAccessContext } from "../lib/school-scope.js";
import {
  type Classroom,
  type ClassroomStore,
  InMemoryClassroomStore,
  selectClassroomStore,
} from "../stores/classroom-store.js";
import {
  getAdminSchoolsClassroomsSchema,
  postAdminSchoolsClassroomsSchema,
  getAdminSchoolsClassroomByIdSchema,
  patchAdminSchoolsClassroomByIdSchema,
  deleteAdminSchoolsClassroomByIdSchema,
  getAdminSchoolsClassroomRosterSchema,
  postAdminSchoolsClassroomRosterSchema,
} from "./schemas.js";

export type { Classroom };

// PLATFORM_ADMIN is deliberately ABSENT (redesign P0-4): these are CUSTOMER
// console routes. Platform operators enter only through audited impersonation,
// whose token carries the customer role + tenant + impersonatedBy attribution.
const ALLOWED_ROLES = ["DISTRICT_ADMIN", "SCHOOL_ADMIN"] as const;

function generateId(): string {
  return `cls_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/** A classroom row belongs to the resolved campus under ANY of its keys. */
function inCampus(ctx: SchoolAccessContext, classroom: Classroom): boolean {
  return ctx.campusKeys.includes(classroom.schoolId);
}

// Test-only handle to the in-memory store, set when registerClassroomRoutes
// selects it (non-production, no DATABASE_URL). Lets existing test helpers
// reset state between cases without reaching into the route internals.
let testStore: InMemoryClassroomStore | null = null;
export function clearClassroomStoreForTest(): void {
  testStore?.clear();
}

// ---------------------------------------------------------------------------
// Route registration
// ---------------------------------------------------------------------------
export function registerClassroomRoutes(
  app: FastifyInstance,
  db: any,
  store: ClassroomStore = selectClassroomStore(db),
): void {
  if (store instanceof InMemoryClassroomStore) testStore = store;
  // ------------------------------------------------------------------
  // GET /admin/schools/:schoolId/classrooms
  // Optional query: ?grade=&teacherId=
  // ------------------------------------------------------------------
  app.get<{ Params: { schoolId: string }; Querystring: { grade?: string; teacherId?: string } }>(
    "/admin/schools/:schoolId/classrooms",
    { schema: getAdminSchoolsClassroomsSchema },
    async (req, reply) => {
      const ctx = await requireSchoolScope(req, reply, db, { roles: ALLOWED_ROLES });
      if (!ctx) return;

      const { grade, teacherId } = req.query;
      const classrooms = await store.list(ctx.campusKeys, { grade, teacherId });
      return { classrooms, total: classrooms.length };
    },
  );

  // ------------------------------------------------------------------
  // POST /admin/schools/:schoolId/classrooms
  // ------------------------------------------------------------------
  app.post<{
    Params: { schoolId: string };
    Body: { name: string; grade?: string; teacherIds?: string[] };
  }>(
    "/admin/schools/:schoolId/classrooms",
    { schema: postAdminSchoolsClassroomsSchema },
    async (req, reply) => {
      const ctx = await requireSchoolScope(req, reply, db, { roles: ALLOWED_ROLES });
      if (!ctx) return;

      const { name, grade, teacherIds } = req.body ?? {};

      if (!name) {
        return reply.code(400).send({ error: "name is required" });
      }

      const now = new Date().toISOString();
      const classroom: Classroom = {
        id: generateId(),
        // Writes always key on the CANONICAL school id — never the raw
        // path param, which may have been a legacy alias.
        schoolId: ctx.schoolId,
        name,
        grade: grade ?? null,
        teacherIds: teacherIds ?? [],
        coTeacherIds: [],
        learnerIds: [],
        createdAt: now,
        updatedAt: now,
      };
      await store.insert(classroom);

      void logAuditEvent(db, {
        action: "classroom_created",
        actorId: ctx.payload.sub,
        actorEmail: ctx.payload.email ?? "unknown",
        actorRole: ctx.payload.role,
        resourceType: "classroom",
        resourceId: classroom.id,
        // Audit rows are stamped with the OWNING TENANT (the school-scoped
        // audited-activity feed reads by tenant); the campus travels in
        // details.schoolId.
        tenantId: ctx.tenantId,
        details: { schoolId: ctx.schoolId, name, grade },
      }).catch(() => {});

      return reply.code(201).send(classroom);
    },
  );

  // ------------------------------------------------------------------
  // GET /admin/schools/:schoolId/classrooms/:id
  // ------------------------------------------------------------------
  app.get<{ Params: { schoolId: string; id: string } }>(
    "/admin/schools/:schoolId/classrooms/:id",
    { schema: getAdminSchoolsClassroomByIdSchema },
    async (req, reply) => {
      const ctx = await requireSchoolScope(req, reply, db, { roles: ALLOWED_ROLES });
      if (!ctx) return;

      const { id } = req.params;
      const classroom = await store.get(id);
      if (!classroom || !inCampus(ctx, classroom)) {
        return reply.code(404).send({ error: "classroom_not_found", id });
      }
      return classroom;
    },
  );

  // ------------------------------------------------------------------
  // GET /admin/schools/:schoolId/classrooms/:id/roster
  // Read-only classroom roster with learner + teacher IDs resolved to names.
  // ------------------------------------------------------------------
  app.get<{ Params: { schoolId: string; id: string } }>(
    "/admin/schools/:schoolId/classrooms/:id/roster",
    { schema: getAdminSchoolsClassroomRosterSchema },
    async (req, reply) => {
      const ctx = await requireSchoolScope(req, reply, db, { roles: ALLOWED_ROLES });
      if (!ctx) return;

      const { id } = req.params;
      const classroom = await store.get(id);
      if (!classroom || !inCampus(ctx, classroom)) {
        return reply.code(404).send({ error: "classroom_not_found", id });
      }

      // Resolve learner names, pinned to this tenant + campus (defence in
      // depth). The former filter compared learners.school_id against the
      // raw path param — which held a TENANT id, so names silently resolved
      // to null; the context's tenant/campus filter matches the real rows.
      const learnerRows: Array<{ id: string; name: string | null; gradeLevel: string | null }> =
        classroom.learnerIds.length
          ? await db
              .select({ id: learners.id, name: learners.name, gradeLevel: learners.gradeLevel })
              .from(learners)
              .where(
                and(
                  inArray(learners.id, classroom.learnerIds),
                  tenantCampusFilter(ctx, learners.tenantId, learners.schoolId),
                ),
              )
          : [];
      const learnerById = new Map(learnerRows.map((l) => [l.id, l]));

      // Resolve teacher + co-teacher names by id — tenant-pinned so a
      // cross-tenant id planted in the stored arrays can never resolve a
      // foreign user's name or email.
      const staffIds = [...classroom.teacherIds, ...classroom.coTeacherIds];
      const staffRows: Array<{ id: string; name: string | null; email: string | null }> =
        staffIds.length
          ? await db
              .select({ id: users.id, name: users.name, email: users.email })
              .from(users)
              .where(and(inArray(users.id, staffIds), eq(users.tenantId, ctx.tenantId)))
          : [];
      const staffById = new Map(staffRows.map((u) => [u.id, u]));
      const resolveStaff = (sid: string, role: string) => ({
        id: sid,
        name: staffById.get(sid)?.name ?? null,
        email: staffById.get(sid)?.email ?? null,
        role,
      });

      return {
        id: classroom.id,
        name: classroom.name,
        grade: classroom.grade,
        teachers: classroom.teacherIds.map((sid) => resolveStaff(sid, "teacher")),
        coTeachers: classroom.coTeacherIds.map((sid) => resolveStaff(sid, "co_teacher")),
        learners: classroom.learnerIds.map((lid) => ({
          id: lid,
          name: learnerById.get(lid)?.name ?? null,
          gradeLevel: learnerById.get(lid)?.gradeLevel ?? null,
        })),
        counts: {
          learners: classroom.learnerIds.length,
          teachers: classroom.teacherIds.length + classroom.coTeacherIds.length,
        },
      };
    },
  );

  // ------------------------------------------------------------------
  // PATCH /admin/schools/:schoolId/classrooms/:id
  // ------------------------------------------------------------------
  app.patch<{
    Params: { schoolId: string; id: string };
    Body: { name?: string; grade?: string; teacherIds?: string[] };
  }>(
    "/admin/schools/:schoolId/classrooms/:id",
    { schema: patchAdminSchoolsClassroomByIdSchema },
    async (req, reply) => {
      const ctx = await requireSchoolScope(req, reply, db, { roles: ALLOWED_ROLES });
      if (!ctx) return;

      const { id } = req.params;
      const classroom = await store.get(id);
      if (!classroom || !inCampus(ctx, classroom)) {
        return reply.code(404).send({ error: "classroom_not_found", id });
      }

      const { name, grade, teacherIds } = req.body ?? {};
      const before = { ...classroom };

      if (name !== undefined) classroom.name = name;
      if (grade !== undefined) classroom.grade = grade;
      if (teacherIds !== undefined) classroom.teacherIds = teacherIds;
      classroom.updatedAt = new Date().toISOString();

      await store.replace(classroom);

      void logAuditEvent(db, {
        action: "classroom_updated",
        actorId: ctx.payload.sub,
        actorEmail: ctx.payload.email ?? "unknown",
        actorRole: ctx.payload.role,
        resourceType: "classroom",
        resourceId: id,
        tenantId: ctx.tenantId,
        details: {
          schoolId: ctx.schoolId,
          before: { name: before.name, grade: before.grade },
          after: { name: classroom.name, grade: classroom.grade },
        },
      }).catch(() => {});

      return classroom;
    },
  );

  // ------------------------------------------------------------------
  // DELETE /admin/schools/:schoolId/classrooms/:id
  // ------------------------------------------------------------------
  app.delete<{ Params: { schoolId: string; id: string } }>(
    "/admin/schools/:schoolId/classrooms/:id",
    { schema: deleteAdminSchoolsClassroomByIdSchema },
    async (req, reply) => {
      const ctx = await requireSchoolScope(req, reply, db, { roles: ALLOWED_ROLES });
      if (!ctx) return;

      const { id } = req.params;
      const classroom = await store.get(id);
      if (!classroom || !inCampus(ctx, classroom)) {
        return reply.code(404).send({ error: "classroom_not_found", id });
      }
      await store.remove(id);

      void logAuditEvent(db, {
        action: "classroom_deleted",
        actorId: ctx.payload.sub,
        actorEmail: ctx.payload.email ?? "unknown",
        actorRole: ctx.payload.role,
        resourceType: "classroom",
        resourceId: id,
        tenantId: ctx.tenantId,
        details: { schoolId: ctx.schoolId, name: classroom.name },
      }).catch(() => {});

      return { ok: true, id };
    },
  );

  // ------------------------------------------------------------------
  // POST /admin/schools/:schoolId/classrooms/:id/roster
  // Body: { addLearnerIds?, removeLearnerIds?, addCoTeacherIds?, removeCoTeacherIds? }
  // ------------------------------------------------------------------
  app.post<{
    Params: { schoolId: string; id: string };
    Body: {
      addLearnerIds?: string[];
      removeLearnerIds?: string[];
      addCoTeacherIds?: string[];
      removeCoTeacherIds?: string[];
    };
  }>(
    "/admin/schools/:schoolId/classrooms/:id/roster",
    { schema: postAdminSchoolsClassroomRosterSchema },
    async (req, reply) => {
      const ctx = await requireSchoolScope(req, reply, db, { roles: ALLOWED_ROLES });
      if (!ctx) return;

      const { id } = req.params;
      const classroom = await store.get(id);
      if (!classroom || !inCampus(ctx, classroom)) {
        return reply.code(404).send({ error: "classroom_not_found", id });
      }

      const {
        addLearnerIds = [],
        removeLearnerIds = [],
        addCoTeacherIds = [],
        removeCoTeacherIds = [],
      } = req.body ?? {};

      const removeSet = new Set(removeLearnerIds);
      const removeCTSet = new Set(removeCoTeacherIds);

      classroom.learnerIds = [
        ...classroom.learnerIds.filter((lid) => !removeSet.has(lid)),
        ...addLearnerIds.filter((lid) => !classroom.learnerIds.includes(lid)),
      ];
      classroom.coTeacherIds = [
        ...classroom.coTeacherIds.filter((cid) => !removeCTSet.has(cid)),
        ...addCoTeacherIds.filter((cid) => !classroom.coTeacherIds.includes(cid)),
      ];
      classroom.updatedAt = new Date().toISOString();
      await store.replace(classroom);

      void logAuditEvent(db, {
        action: "classroom_roster_changed",
        actorId: ctx.payload.sub,
        actorEmail: ctx.payload.email ?? "unknown",
        actorRole: ctx.payload.role,
        resourceType: "classroom",
        resourceId: id,
        tenantId: ctx.tenantId,
        details: {
          schoolId: ctx.schoolId,
          addLearnerIds,
          removeLearnerIds,
          addCoTeacherIds,
          removeCoTeacherIds,
          learnerCount: classroom.learnerIds.length,
          coTeacherCount: classroom.coTeacherIds.length,
        },
      }).catch(() => {});

      return {
        ok: true,
        classroom: {
          id: classroom.id,
          learnerIds: classroom.learnerIds,
          coTeacherIds: classroom.coTeacherIds,
          updatedAt: classroom.updatedAt,
        },
      };
    },
  );
}
