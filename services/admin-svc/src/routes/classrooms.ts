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
import {
  learners,
  users,
  campusLearnerFilter,
  runAdminOperation,
  syncClassroomTeacherLinks,
  validateClassroomTeacher,
} from "@aivo/db";
import { and, eq, inArray } from "drizzle-orm";
import { requireSchoolScope, type SchoolAccessContext } from "../lib/school-scope.js";
import {
  ADMIN_SVC_SOURCE,
  OperationConflictError,
  idempotencyKeyFrom,
  operationActors,
  sendConflict,
  withReplayFlag,
} from "../lib/operations.js";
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
import { adminRouteLog } from "../lib/route-log.js";
import type { SyncClassroomTeacherLinksResult } from "@aivo/db";

type TeacherLinkRejection = SyncClassroomTeacherLinksResult["rejected"][number];

/**
 * D-25: ids a roster write could not link (not a UUID, not found, inactive,
 * ineligible role) are logged here, recorded in the operation's audit
 * details and returned to the caller as `teacherLinkRejected`.
 */
function reportTeacherLinkRejections(
  rejected: TeacherLinkRejection[],
  where: { tenantId: string; classroomId: string; operation: "update" | "delete" | "roster" },
): void {
  if (rejected.length === 0) return;
  adminRouteLog.logger.warn({ ...where, rejected }, "classroom roster could not link some members");
}
import { requireSchoolAdminPolicy } from "../lib/owner-route-policy.js";

export type { Classroom };

// PLATFORM_ADMIN is deliberately ABSENT (redesign P0-4): these are CUSTOMER
// console routes. Platform operators enter only through audited impersonation,
// whose token carries the customer role + tenant + impersonatedBy attribution.
const ALLOWED_ROLES = ["DISTRICT_ADMIN", "SCHOOL_ADMIN"] as const;

function generateId(): string {
  return `cls_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A person's label (name or email), never an opaque id. */
function personLabel(candidate: unknown, id: string): string | null {
  if (typeof candidate !== "string") return null;
  const v = candidate.trim();
  if (!v || v === id || UUID_RE.test(v)) return null;
  return v;
}

function encodeClassroomCursor(last: { name: string; id: string }): string {
  return Buffer.from(JSON.stringify({ n: last.name, id: last.id }), "utf8").toString("base64url");
}

function decodeClassroomCursor(raw: string): { name: string; id: string } | null {
  try {
    const v = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as { n?: unknown; id?: unknown };
    return typeof v.n === "string" && typeof v.id === "string" && v.id ? { name: v.n, id: v.id } : null;
  } catch {
    return null;
  }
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
  //
  // Redesign addendum C1/C5/C7 (WS4) — all additive to `{ classrooms, total }`:
  //   - `state` ready|empty, `filtered`, `readAt`;
  //   - each row gains `teachers` / `coTeachers` as `{ id, displayName }`
  //     (name, then email, tenant-pinned; null when nothing resolves — never
  //     the id). `teacherIds` / `coTeacherIds` stay for existing readers;
  //   - `capacity` is NOT served: admin_classrooms has no seat-limit column,
  //     so `omittedFields` names it with the reason instead of a fake value;
  //   - opt-in cursor pagination: `limit` (1–100) and/or `cursor` return one
  //     page ordered by (name, id) with `nextCursor`; without either the full
  //     list is returned as before and `nextCursor` is null;
  //   - a store failure answers 503 temporarily_unavailable (was a 500).
  // ------------------------------------------------------------------
  app.get<{
    Params: { schoolId: string };
    Querystring: { grade?: string; teacherId?: string; limit?: string; cursor?: string };
  }>(
    "/admin/schools/:schoolId/classrooms",
    { schema: getAdminSchoolsClassroomsSchema, preHandler: requireSchoolAdminPolicy },
    async (req, reply) => {
      const ctx = await requireSchoolScope(req, reply, db, { roles: ALLOWED_ROLES });
      if (!ctx) return;
      const readAt = new Date().toISOString();

      const { grade, teacherId, limit: limitRaw, cursor } = req.query;
      let limit: number | null = null;
      if (limitRaw !== undefined) {
        const n = Number(limitRaw);
        if (!Number.isInteger(n) || n < 1 || n > 100) {
          return reply.code(422).send({ error: "validation", code: "invalid_limit" });
        }
        limit = n;
      }
      let after: { name: string; id: string } | null = null;
      if (cursor !== undefined) {
        after = decodeClassroomCursor(cursor);
        if (!after) return reply.code(422).send({ error: "validation", code: "invalid_cursor" });
        limit = limit ?? 50;
      }

      try {
        const all = await store.list(ctx.campusKeys, { grade, teacherId });
        const sorted = [...all].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
        const afterCursor = after
          ? sorted.filter(
              (c) => c.name.localeCompare(after!.name) > 0 || (c.name === after!.name && c.id.localeCompare(after!.id) > 0),
            )
          : sorted;
        const page = limit === null ? (after ? afterCursor : all) : afterCursor.slice(0, limit);
        const hasMore = limit !== null && afterCursor.length > limit;

        // Only uuid-shaped ids can name a users row (a malformed stored id
        // would otherwise fail the whole uuid comparison); others resolve to
        // displayName null.
        const staffIds = [
          ...new Set(page.flatMap((c) => [...c.teacherIds, ...c.coTeacherIds]).filter((id) => UUID_RE.test(id))),
        ];
        const staffRows: Array<{ id: string; name: string | null; email: string | null }> = staffIds.length
          ? await db
              .select({ id: users.id, name: users.name, email: users.email })
              .from(users)
              .where(and(inArray(users.id, staffIds), eq(users.tenantId, ctx.tenantId)))
          : [];
        const label = new Map<string, string | null>();
        for (const u of staffRows) label.set(u.id, personLabel(u.name, u.id) ?? personLabel(u.email, u.id));
        const person = (id: string) => ({ id, displayName: label.get(id) ?? null });

        const classrooms = page.map((c) => ({
          ...c,
          teachers: c.teacherIds.map(person),
          coTeachers: c.coTeacherIds.map(person),
        }));
        const last = page[page.length - 1];
        const filtered = grade !== undefined || teacherId !== undefined;
        return {
          classrooms,
          // `total` keeps its meaning: every classroom matching the filters.
          total: all.length,
          nextCursor: hasMore && last ? encodeClassroomCursor({ name: last.name, id: last.id }) : null,
          omittedFields: [{ field: "capacity", reason: "no_capacity_source" }],
          state: all.length > 0 ? "ready" : "empty",
          filtered,
          readAt,
        };
      } catch (err) {
        adminRouteLog.logger.warn({ err: String(err) }, "school classrooms read failed");
        return reply
          .code(503)
          .send({ error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
      }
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
    { schema: postAdminSchoolsClassroomsSchema, preHandler: requireSchoolAdminPolicy },
    async (req, reply) => {
      const ctx = await requireSchoolScope(req, reply, db, { roles: ALLOWED_ROLES });
      if (!ctx) return;

      const { name, grade, teacherIds } = req.body ?? {};

      if (!name) {
        return reply.code(400).send({ error: "name is required" });
      }

      if (Array.isArray(teacherIds) && teacherIds.length > 0 && !(store instanceof InMemoryClassroomStore)) {
        for (const tid of teacherIds) {
          const check = await validateClassroomTeacher(db, ctx.tenantId, tid);
          if (!check.ok) {
            return reply.code(400).send({
              error: "Invalid teacherId for this district",
              code: "invalid_teacher_id",
              teacherId: tid,
              reason: check.reason,
            });
          }
        }
      }

      const requestedAt = new Date();
      const now = requestedAt.toISOString();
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

      // Durable-operation lifecycle: the insert, its audit row (stamped with
      // the OWNING TENANT; campus in details.schoolId) and the operation
      // receipt commit together — an audit failure rolls the insert back.
      const out = await runAdminOperation(db, {
        ...operationActors(ctx.payload),
        tenantId: ctx.tenantId,
        schoolId: ctx.schoolId,
        capability: "school.classroom.create",
        resourceType: "classroom",
        resourceId: classroom.id,
        sourceService: ADMIN_SVC_SOURCE,
        requestedAt,
        ipAddress: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
        mutate: async (tx) => {
          await store.withDb(tx).insert(classroom);
          return classroom;
        },
        audit: { action: "classroom_created", details: { name, grade } },
        receipt: (c) => ({ actionLabel: "Create classroom", resourceName: c.name }),
        idempotency: {
          route: "admin.classrooms.create",
          key: idempotencyKeyFrom(req),
          response: (c, operation) => ({ status: 201, body: { ...c, operation } }),
        },
      });
      if (out.replayed) return reply.code(out.status).send(withReplayFlag(out.body));
      return reply.code(201).send({ ...out.result, operation: out.operation });
    },
  );

  // ------------------------------------------------------------------
  // GET /admin/schools/:schoolId/classrooms/:id
  // ------------------------------------------------------------------
  app.get<{ Params: { schoolId: string; id: string } }>(
    "/admin/schools/:schoolId/classrooms/:id",
    { schema: getAdminSchoolsClassroomByIdSchema, preHandler: requireSchoolAdminPolicy },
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
    { schema: getAdminSchoolsClassroomRosterSchema, preHandler: requireSchoolAdminPolicy },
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
                  campusLearnerFilter(ctx),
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
    Body: { name?: string; grade?: string; teacherIds?: string[]; expectedUpdatedAt?: string };
  }>(
    "/admin/schools/:schoolId/classrooms/:id",
    { schema: patchAdminSchoolsClassroomByIdSchema, preHandler: requireSchoolAdminPolicy },
    async (req, reply) => {
      const ctx = await requireSchoolScope(req, reply, db, { roles: ALLOWED_ROLES });
      if (!ctx) return;

      const { id } = req.params;
      const existing = await store.get(id);
      if (!existing || !inCampus(ctx, existing)) {
        return reply.code(404).send({ error: "classroom_not_found", id });
      }

      const { name, grade, teacherIds, expectedUpdatedAt } = req.body ?? {};

      if (Array.isArray(teacherIds) && teacherIds.length > 0 && !(store instanceof InMemoryClassroomStore)) {
        for (const tid of teacherIds) {
          const check = await validateClassroomTeacher(db, ctx.tenantId, tid);
          if (!check.ok) {
            return reply.code(400).send({
              error: "Invalid teacherId for this district",
              code: "invalid_teacher_id",
              teacherId: tid,
              reason: check.reason,
            });
          }
        }
      }

      try {
        let teacherLinkRejected: TeacherLinkRejection[] = [];
        const out = await runAdminOperation<{ before: Classroom; after: Classroom }>(db, {
          ...operationActors(ctx.payload),
          tenantId: ctx.tenantId,
          schoolId: ctx.schoolId,
          capability: "school.classroom.update",
          resourceType: "classroom",
          resourceId: id,
          sourceService: ADMIN_SVC_SOURCE,
          ipAddress: req.ip,
          userAgent: req.headers["user-agent"] ?? null,
          mutate: async (tx) => {
            // Re-read UNDER LOCK inside the transaction: the pre-check above
            // only shaped the 404; correctness lives here, where a concurrent
            // editor blocks until this transaction decides.
            const txStore = store.withDb(tx);
            const current = await txStore.getForUpdate(id);
            if (!current || !inCampus(ctx, current)) {
              throw new OperationConflictError("classroom_deleted_concurrently", { id });
            }
            if (expectedUpdatedAt !== undefined && current.updatedAt !== expectedUpdatedAt) {
              throw new OperationConflictError("classroom_changed_since_read", {
                expectedUpdatedAt,
                currentUpdatedAt: current.updatedAt,
                current: { name: current.name, grade: current.grade, teacherIds: current.teacherIds },
              });
            }
            const before = { ...current, teacherIds: [...current.teacherIds] };
            if (name !== undefined) current.name = name;
            if (grade !== undefined) current.grade = grade;
            if (teacherIds !== undefined) current.teacherIds = teacherIds;
            current.updatedAt = new Date().toISOString();
            await txStore.replace(current);
            if (teacherIds !== undefined && !(store instanceof InMemoryClassroomStore)) {
              const removedTeacherIds = before.teacherIds.filter((tid) => !current.teacherIds.includes(tid));
              teacherLinkRejected = (await syncClassroomTeacherLinks(tx, {
                tenantId: ctx.tenantId,
                actorUserId: ctx.payload.sub,
                currentTeacherIds: [...current.teacherIds, ...current.coTeacherIds],
                currentLearnerIds: current.learnerIds,
                removedTeacherIds,
                source: "classroom",
              })).rejected;
              reportTeacherLinkRejections(teacherLinkRejected, { tenantId: ctx.tenantId, classroomId: id, operation: "update" });
            }
            return { before, after: current };
          },
          audit: ({ before, after }) => ({
            action: "classroom_updated",
            details: {
              before: { name: before.name, grade: before.grade },
              after: { name: after.name, grade: after.grade },
              ...(teacherLinkRejected.length ? { teacherLinkRejected } : {}),
            },
          }),
          receipt: ({ before, after }) => ({
            actionLabel: "Update classroom",
            resourceName: after.name,
            diff: (
              [
                { field: "name", before: before.name, after: after.name },
                { field: "grade", before: before.grade, after: after.grade },
              ] as const
            ).filter((d) => d.before !== d.after),
          }),
          idempotency: {
            route: "admin.classrooms.update",
            key: idempotencyKeyFrom(req),
            response: ({ after }, operation) => ({ status: 200, body: { ...after, teacherLinkRejected, operation } }),
          },
        });
        if (out.replayed) return reply.code(out.status).send(withReplayFlag(out.body));
        return { ...out.result.after, teacherLinkRejected, operation: out.operation };
      } catch (err) {
        if (err instanceof OperationConflictError) return sendConflict(reply, err);
        throw err;
      }
    },
  );

  // ------------------------------------------------------------------
  // DELETE /admin/schools/:schoolId/classrooms/:id
  // ------------------------------------------------------------------
  app.delete<{ Params: { schoolId: string; id: string } }>(
    "/admin/schools/:schoolId/classrooms/:id",
    { schema: deleteAdminSchoolsClassroomByIdSchema, preHandler: requireSchoolAdminPolicy },
    async (req, reply) => {
      const ctx = await requireSchoolScope(req, reply, db, { roles: ALLOWED_ROLES });
      if (!ctx) return;

      const { id } = req.params;
      const classroom = await store.get(id);
      if (!classroom || !inCampus(ctx, classroom)) {
        return reply.code(404).send({ error: "classroom_not_found", id });
      }

      try {
        let teacherLinkRejected: TeacherLinkRejection[] = [];
        const out = await runAdminOperation<Classroom>(db, {
          ...operationActors(ctx.payload),
          tenantId: ctx.tenantId,
          schoolId: ctx.schoolId,
          capability: "school.classroom.delete",
          resourceType: "classroom",
          resourceId: id,
          sourceService: ADMIN_SVC_SOURCE,
          ipAddress: req.ip,
          userAgent: req.headers["user-agent"] ?? null,
          mutate: async (tx) => {
            const txStore = store.withDb(tx);
            const current = await txStore.getForUpdate(id);
            if (!current || !inCampus(ctx, current)) {
              throw new OperationConflictError("classroom_deleted_concurrently", { id });
            }
            await txStore.remove(id);
            if (!(store instanceof InMemoryClassroomStore)) {
              teacherLinkRejected = (await syncClassroomTeacherLinks(tx, {
                tenantId: ctx.tenantId,
                actorUserId: ctx.payload.sub,
                currentTeacherIds: [],
                currentLearnerIds: [],
                removedTeacherIds: [...current.teacherIds, ...current.coTeacherIds],
                removedLearnerIds: current.learnerIds,
                source: "classroom",
              })).rejected;
              reportTeacherLinkRejections(teacherLinkRejected, { tenantId: ctx.tenantId, classroomId: id, operation: "delete" });
            }
            return current;
          },
          audit: (c) => ({
            action: "classroom_deleted",
            details: { name: c.name, ...(teacherLinkRejected.length ? { teacherLinkRejected } : {}) },
          }),
          receipt: (c) => ({ actionLabel: "Delete classroom", resourceName: c.name }),
          idempotency: {
            route: "admin.classrooms.delete",
            key: idempotencyKeyFrom(req),
            response: (_c, operation) => ({ status: 200, body: { ok: true, id, teacherLinkRejected, operation } }),
          },
        });
        if (out.replayed) return reply.code(out.status).send(withReplayFlag(out.body));
        return { ok: true, id, teacherLinkRejected, operation: out.operation };
      } catch (err) {
        if (err instanceof OperationConflictError) return sendConflict(reply, err);
        throw err;
      }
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
    { schema: postAdminSchoolsClassroomRosterSchema, preHandler: requireSchoolAdminPolicy },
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

      if (addCoTeacherIds.length > 0 && !(store instanceof InMemoryClassroomStore)) {
        for (const tid of addCoTeacherIds) {
          const check = await validateClassroomTeacher(db, ctx.tenantId, tid);
          if (!check.ok) {
            return reply.code(400).send({
              error: "Invalid co-teacher id for this district",
              code: "invalid_teacher_id",
              teacherId: tid,
              reason: check.reason,
            });
          }
        }
      }

      try {
        let teacherLinkRejected: TeacherLinkRejection[] = [];
        const out = await runAdminOperation<Classroom>(db, {
          ...operationActors(ctx.payload),
          tenantId: ctx.tenantId,
          schoolId: ctx.schoolId,
          capability: "school.classroom.roster.update",
          resourceType: "classroom",
          resourceId: id,
          sourceService: ADMIN_SVC_SOURCE,
          ipAddress: req.ip,
          userAgent: req.headers["user-agent"] ?? null,
          mutate: async (tx) => {
            const txStore = store.withDb(tx);
            const current = await txStore.getForUpdate(id);
            if (!current || !inCampus(ctx, current)) {
              throw new OperationConflictError("classroom_deleted_concurrently", { id });
            }
            const removeSet = new Set(removeLearnerIds);
            const removeCTSet = new Set(removeCoTeacherIds);
            current.learnerIds = [
              ...current.learnerIds.filter((lid) => !removeSet.has(lid)),
              ...addLearnerIds.filter((lid) => !current.learnerIds.includes(lid)),
            ];
            current.coTeacherIds = [
              ...current.coTeacherIds.filter((cid) => !removeCTSet.has(cid)),
              ...addCoTeacherIds.filter((cid) => !current.coTeacherIds.includes(cid)),
            ];
            current.updatedAt = new Date().toISOString();
            await txStore.replace(current);
            if (!(store instanceof InMemoryClassroomStore)) {
              teacherLinkRejected = (await syncClassroomTeacherLinks(tx, {
                tenantId: ctx.tenantId,
                actorUserId: ctx.payload.sub,
                currentTeacherIds: [...current.teacherIds, ...current.coTeacherIds],
                currentLearnerIds: current.learnerIds,
                removedTeacherIds: removeCoTeacherIds,
                removedLearnerIds: removeLearnerIds,
                source: "classroom",
              })).rejected;
              reportTeacherLinkRejections(teacherLinkRejected, { tenantId: ctx.tenantId, classroomId: id, operation: "roster" });
            }
            return current;
          },
          audit: (c) => ({
            action: "classroom_roster_changed",
            details: {
              addLearnerIds,
              removeLearnerIds,
              addCoTeacherIds,
              removeCoTeacherIds,
              learnerCount: c.learnerIds.length,
              coTeacherCount: c.coTeacherIds.length,
              ...(teacherLinkRejected.length ? { teacherLinkRejected } : {}),
            },
          }),
          receipt: (c) => ({ actionLabel: "Update classroom roster", resourceName: c.name }),
          idempotency: {
            route: "admin.classrooms.roster",
            key: idempotencyKeyFrom(req),
            response: (c, operation) => ({
              status: 200,
              body: {
                ok: true,
                classroom: {
                  id: c.id,
                  learnerIds: c.learnerIds,
                  coTeacherIds: c.coTeacherIds,
                  updatedAt: c.updatedAt,
                },
                teacherLinkRejected,
                operation,
              },
            }),
          },
        });
        if (out.replayed) return reply.code(out.status).send(withReplayFlag(out.body));
        const c = out.result;
        return {
          ok: true,
          classroom: {
            id: c.id,
            learnerIds: c.learnerIds,
            coTeacherIds: c.coTeacherIds,
            updatedAt: c.updatedAt,
          },
          teacherLinkRejected,
          operation: out.operation,
        };
      } catch (err) {
        if (err instanceof OperationConflictError) return sendConflict(reply, err);
        throw err;
      }
    },
  );
}
