import { FastifyInstance } from "fastify";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { teacherAssignmentVersions, teacherLessonAssignments, users } from "@aivo/db";
import { requireLearnerAccess, resolveTenantId } from "../lib/tenant.js";
import { emitLessonAudit } from "../lib/audit.js";

/**
 * D05 teacher assignments — versioned objectives (v1 written at create;
 * edits create a new version row, prior attempts stay bound to their
 * version), withdraw (idempotent), learner-scoped reads.
 */

interface CreateBody {
  title?: string;
  subject?: string;
  dueDate?: string | null;
  dueAt?: string | null;
  dueTz?: string | null;
  learnerIds?: string[];
  objectiveSnapshot?: Record<string, unknown> | null;
}

interface PatchBody {
  objectiveSnapshot?: Record<string, unknown> | null;
  dueAt?: string | null;
  dueTz?: string | null;
  changeReason?: string;
}

function rowView(r: typeof teacherLessonAssignments.$inferSelect) {
  return {
    id: r.id,
    title: r.title,
    subject: r.subject,
    status: r.status,
    version: r.version,
    dueDate: r.dueDate,
    dueAt: r.dueAt ? r.dueAt.toISOString() : null,
    dueTz: r.dueTz ?? null,
    withdrawnAt: r.withdrawnAt ? r.withdrawnAt.toISOString() : null,
    objectiveSnapshot: r.objectiveSnapshot ?? null,
    learnerIds: Array.isArray(r.learnerIds) ? r.learnerIds : [],
    createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
  };
}

async function teacherAuth(request: any, reply: any, db: any) {
  const auth = (request as any).auth;
  const teacherId = auth?.sub;
  if (!teacherId || teacherId === "service") {
    reply.code(401).send({ error: "Authentication required" });
    return null;
  }
  const tenantId = auth?.tenantId || (await resolveTenantId(request, db));
  if (!tenantId) {
    reply.code(400).send({ error: "tenant could not be resolved" });
    return null;
  }
  return { teacherId, tenantId };
}

export function registerAssignmentRoutes(app: FastifyInstance, db: any) {
  app.get("/api/learning/assignments", async (request, reply) => {
    const auth = await teacherAuth(request, reply, db);
    if (!auth) return;
    const rows = await db
      .select()
      .from(teacherLessonAssignments)
      .where(
        and(
          eq(teacherLessonAssignments.teacherId, auth.teacherId),
          eq(teacherLessonAssignments.tenantId, auth.tenantId),
        ),
      )
      .orderBy(desc(teacherLessonAssignments.createdAt))
      .limit(100);
    return rows.map(rowView);
  });

  app.post("/api/learning/assignments", async (request, reply) => {
    const auth = await teacherAuth(request, reply, db);
    if (!auth) return;
    const body = (request.body as CreateBody) || {};
    const title = (body.title ?? "").trim();
    const subject = (body.subject ?? "").trim();
    if (!title || !subject) {
      return reply.code(400).send({ error: "title and subject required" });
    }
    const dueAt = body.dueAt ? new Date(body.dueAt) : null;
    const [inserted] = await db
      .insert(teacherLessonAssignments)
      .values({
        tenantId: auth.tenantId,
        teacherId: auth.teacherId,
        title,
        subject,
        status: "active",
        dueDate: body.dueDate ?? null,
        dueAt,
        dueTz: body.dueTz ?? null,
        objectiveSnapshot: body.objectiveSnapshot ?? null,
        version: 1,
        learnerIds: Array.isArray(body.learnerIds) ? body.learnerIds : [],
      })
      .returning();
    // Version ledger: v1 is written at create and is immutable thereafter.
    await db.insert(teacherAssignmentVersions).values({
      assignmentId: inserted.id,
      version: 1,
      objectiveSnapshot: inserted.objectiveSnapshot ?? {},
      dueAt: inserted.dueAt,
      dueTz: inserted.dueTz,
      changeReason: null,
      changedBy: auth.teacherId,
    });
    await emitLessonAudit({
      db,
      request,
      eventType: "TEACHER_ASSIGNMENT_CREATED",
      tenantId: auth.tenantId,
      learnerId: "",
      sessionId: inserted.id,
      details: {
        assignmentId: inserted.id,
        teacherId: auth.teacherId,
        title,
        subject,
        version: 1,
        learnerCount: Array.isArray(inserted.learnerIds) ? inserted.learnerIds.length : 0,
      },
    });
    return reply.code(201).send(rowView(inserted));
  });

  app.get("/api/learning/assignments/:assignmentId", async (request, reply) => {
    const { assignmentId } = request.params as { assignmentId: string };
    const [row] = await db
      .select()
      .from(teacherLessonAssignments)
      .where(eq(teacherLessonAssignments.id, assignmentId));
    if (!row) return reply.code(404).send({ error: "not found" });

    // Authz: the owning teacher OR a cohort learner (guardian via requireLearnerAccess).
    const auth = (request as any).auth;
    let allowed = false;
    if (auth?.sub && auth.sub !== "service" && row.teacherId === auth.sub) {
      allowed = true;
    } else if (Array.isArray(row.learnerIds) && row.learnerIds.length > 0) {
      for (const lid of row.learnerIds as string[]) {
        const access = await requireLearnerAccess(request, reply, db, lid);
        if (access) { allowed = true; break; }
        reply.sent = false; // reset — requireLearnerAccess already replied 401/403
      }
      if (!allowed && reply.sent) return;
    }
    if (!allowed) return reply.code(404).send({ error: "not found" });

    const prior = await db
      .select()
      .from(teacherAssignmentVersions)
      .where(eq(teacherAssignmentVersions.assignmentId, row.id))
      .orderBy(desc(teacherAssignmentVersions.version))
      .limit(49);
    const [teacher] = await db.select({ id: users.id, name: users.name }).from(users).where(eq(users.id, row.teacherId));
    return {
      id: row.id,
      version: row.version,
      status: row.status,
      teacher: { id: row.teacherId, displayName: teacher?.name ?? null },
      objectiveSnapshot: row.objectiveSnapshot ?? null,
      dueAt: row.dueAt ? row.dueAt.toISOString() : null,
      tz: row.dueTz ?? null,
      returnTo: "homework",
      priorVersions: prior.slice(1).map((v: any) => ({ version: v.version, changeReason: v.changeReason ?? null, createdAt: v.createdAt?.toISOString?.() ?? v.createdAt })),
    };
  });

  app.get("/api/learning/learners/:learnerId/assignments", async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;
    const rows = await db
      .select()
      .from(teacherLessonAssignments)
      .where(
        and(
          eq(teacherLessonAssignments.tenantId, access.tenantId),
          sql`${teacherLessonAssignments.learnerIds}::jsonb ?| array[${learnerId}]`,
        ),
      )
      .orderBy(desc(teacherLessonAssignments.createdAt))
      .limit(100);
    // Active first, withdrawn read-only. `teacher.displayName` is joined so
    // the learner card can say "Your assignment from {teacher}" (§19).
    const teacherIds = [...new Set(rows.map((r: any) => r.teacherId as string))] as string[];
    const teacherRows = teacherIds.length
      ? await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, teacherIds))
      : [];
    const teacherById = new Map(teacherRows.map((u: any) => [u.id, u.name]));
    return rows
      .filter((r: any) => r.status === "active" || r.status === "withdrawn")
      .map((r: any) => ({
        ...rowView(r),
        teacher: { id: r.teacherId, displayName: teacherById.get(r.teacherId) ?? null },
      }));
  });

  app.patch("/api/learning/assignments/:assignmentId", async (request, reply) => {
    const auth = await teacherAuth(request, reply, db);
    if (!auth) return;
    const { assignmentId } = request.params as { assignmentId: string };
    const body = (request.body as PatchBody) || {};
    const [row] = await db
      .select()
      .from(teacherLessonAssignments)
      .where(and(eq(teacherLessonAssignments.id, assignmentId), eq(teacherLessonAssignments.tenantId, auth.tenantId)));
    if (!row || row.teacherId !== auth.teacherId) return reply.code(404).send({ error: "not found" });
    const nextVersion = row.version + 1;
    const dueAt = body.dueAt !== undefined ? (body.dueAt ? new Date(body.dueAt) : null) : row.dueAt;
    const objective = body.objectiveSnapshot !== undefined ? body.objectiveSnapshot : row.objectiveSnapshot;
    const dueTz = body.dueTz !== undefined ? body.dueTz : row.dueTz;
    const [updated] = await db
      .update(teacherLessonAssignments)
      .set({ version: nextVersion, objectiveSnapshot: objective, dueAt, dueTz, updatedAt: new Date() })
      .where(eq(teacherLessonAssignments.id, row.id))
      .returning();
    await db.insert(teacherAssignmentVersions).values({
      assignmentId: row.id,
      version: nextVersion,
      objectiveSnapshot: objective ?? {},
      dueAt: updated.dueAt,
      dueTz: updated.dueTz,
      changeReason: body.changeReason ?? null,
      changedBy: auth.teacherId,
    });
    await emitLessonAudit({
      db,
      request,
      eventType: "TEACHER_ASSIGNMENT_CHANGED",
      tenantId: auth.tenantId,
      learnerId: "",
      sessionId: row.id,
      details: { assignmentId: row.id, version: nextVersion, changeReason: body.changeReason ?? null },
    });
    return rowView(updated);
  });

  app.post("/api/learning/assignments/:assignmentId/withdraw", async (request, reply) => {
    const auth = await teacherAuth(request, reply, db);
    if (!auth) return;
    const { assignmentId } = request.params as { assignmentId: string };
    const [row] = await db
      .select()
      .from(teacherLessonAssignments)
      .where(and(eq(teacherLessonAssignments.id, assignmentId), eq(teacherLessonAssignments.tenantId, auth.tenantId)));
    if (!row || row.teacherId !== auth.teacherId) return reply.code(404).send({ error: "not found" });
    if (row.status === "withdrawn") return rowView(row); // idempotent
    const [updated] = await db
      .update(teacherLessonAssignments)
      .set({ status: "withdrawn", withdrawnAt: new Date(), updatedAt: new Date() })
      .where(eq(teacherLessonAssignments.id, row.id))
      .returning();
    await emitLessonAudit({
      db,
      request,
      eventType: "TEACHER_ASSIGNMENT_WITHDRAWN",
      tenantId: auth.tenantId,
      learnerId: "",
      sessionId: row.id,
      details: { assignmentId: row.id },
    });
    return rowView(updated);
  });
}
