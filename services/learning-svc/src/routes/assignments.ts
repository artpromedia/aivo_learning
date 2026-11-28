import { FastifyInstance } from "fastify";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { resolveLearnerAccess, teacherAssignmentVersions, teacherLessonAssignments, users, withTenantContext, type TenantTransaction } from "@aivo/db";
import { checkLearnerAccess, requireLearnerAccess } from "../lib/tenant.js";
import { emitLessonAudit } from "../lib/audit.js";
import { callerOf, experienceEnabledForTenant, UUID_RE } from "../lib/learning-experience.js";
import { learnersInCallerClasses, listTeacherClassrooms } from "../services/classroom/authority.js";
import { learningRouteLog } from "../lib/route-log.js";
import { assignmentSkills, assignmentObjective } from "../services/teacher-assignment-objective.js";
import { assignmentClassTargets, assignmentRecipients } from "../services/teacher-assignment-targets.js";

/**
 * D05 + PR2 teacher assignments — versioned objectives (v1 written at create;
 * edits create a new version row, prior attempts stay bound to their
 * version), withdraw (idempotent), learner-scoped reads, curriculum skill/
 * standard picker, and class mastery small-group recommendations (decoupled
 * from CLASSROOM_LIVE_SESSIONS).
 */

interface CreateBody {
  title?: string;
  subject?: string;
  dueDate?: string | null;
  dueAt?: string | null;
  dueTz?: string | null;
  learnerIds?: string[];
  classroomId?: string | null;
  groupId?: string | null;
  targetType?: "class" | "group" | "learner";
  skillCode?: string | null;
  standardCode?: string | null;
  priorityObjective?: boolean;
  objectiveSnapshot?: Record<string, unknown> | null;
}

export interface MasteryGroupMember {
  learnerId: string;
  name: string;
  masteryScore: number | null;
}

export interface SuggestedMasteryGroups {
  needsReteach: MasteryGroupMember[];
  corePractice: MasteryGroupMember[];
  extension: MasteryGroupMember[];
  unassessed: MasteryGroupMember[];
}

/**
 * Pure small-group suggestion classifier for a class mastery dashboard (PR2).
 * Decoupled from CLASSROOM_LIVE_SESSIONS so every teacher can form adaptive
 * intervention/practice/extension groups from recorded mastery scores.
 */
export function buildSuggestedMasteryGroups(
  members: readonly MasteryGroupMember[],
): SuggestedMasteryGroups {
  const needsReteach: MasteryGroupMember[] = [];
  const corePractice: MasteryGroupMember[] = [];
  const extension: MasteryGroupMember[] = [];
  const unassessed: MasteryGroupMember[] = [];
  for (const m of members) {
    if (m.masteryScore == null || !Number.isFinite(m.masteryScore)) {
      unassessed.push(m);
    } else if (m.masteryScore < 0.6) {
      needsReteach.push(m);
    } else if (m.masteryScore < 0.85) {
      corePractice.push(m);
    } else {
      extension.push(m);
    }
  }
  return { needsReteach, corePractice, extension, unassessed };
}

interface PatchBody {
  /** Optional compare-and-swap guard: the version the editor read. */
  expectedVersion?: number;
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

/**
 * E3 class integrity: a teacher may only assign learners they actually
 * teach — an active per-learner teacher relationship (canonical resolver)
 * or an active enrollment in a class they lead or co-teach. Returns the
 * refused ids (empty = all allowed). Never trusts the body's list.
 */
async function refusedAssignees(request: any, db: any, learnerIds: string[]): Promise<string[]> {
  const caller = callerOf(request);
  if (!caller || caller.isService) return learnerIds;
  const malformed = learnerIds.filter((id) => !UUID_RE.test(id));
  const candidates = learnerIds.filter((id) => UUID_RE.test(id));
  const viaClass = await learnersInCallerClasses(db, caller, candidates);
  const refused: string[] = [...malformed];
  for (const id of candidates) {
    if (viaClass.has(id)) continue;
    const decision = await resolveLearnerAccess(db, {
      actorId: caller.sub,
      actorRole: caller.role.toLowerCase(),
      actorTenantId: caller.tenantId ?? undefined,
      learnerId: id,
    });
    if (!decision.allow || !decision.relationships.includes("teacher")) refused.push(id);
  }
  return refused;
}

/**
 * Roster enforcement. Default `enforce`: a learner the teacher does not teach
 * is refused (403) — a supplied learnerIds list is never authority. The
 * temporary `AIVO_ASSIGNMENT_ROSTER_ENFORCEMENT=audit` escape hatch keeps the
 * historical same-tenant behaviour (recording the unverified ids on the audit
 * row) for a producer that still needs migrating; it is ignored whenever
 * classroom live sessions are enabled, because E3 depends on cohort integrity.
 */
async function rosterEnforced(db: any, request: any, tenantId: string): Promise<boolean> {
  return (
    process.env.AIVO_ASSIGNMENT_ROSTER_ENFORCEMENT !== "audit" ||
    (await experienceEnabledForTenant(db, request, "classroomLiveSessions", { tenantId }))
  );
}

async function teacherAuth(request: any, reply: any, db: any) {
  const auth = (request as any).auth;
  const teacherId = auth?.sub;
  if (!teacherId || teacherId === "service") {
    reply.code(401).send({ error: "Authentication required" });
    return null;
  }
  if (String(auth.role).toUpperCase() !== "TEACHER") {
    reply.code(403).send({ error: "teacher_required" });
    return null;
  }
  // Verified JWT tenant only — a client x-tenant-id header is never authority.
  const tenantId = typeof auth?.tenantId === "string" && auth.tenantId ? auth.tenantId : null;
  if (!tenantId) {
    reply.code(400).send({ error: "tenant could not be resolved" });
    return null;
  }
  return { teacherId, tenantId };
}

// Classroom and assignment tables were introduced under different RLS policies.
function withTeacherAssignmentScope<T>(db: any, auth: { teacherId: string; tenantId: string }, work: (tx: TenantTransaction) => Promise<T>) {
  return withTenantContext(db, auth.tenantId, async tx => {
    await tx.execute(sql`select set_config('app.current_tenant', ${auth.tenantId}, true)`);
    return work(tx);
  }, { userId: auth.teacherId });
}

export function registerAssignmentRoutes(app: FastifyInstance, db: any) {
  /**
   * PR2: Curriculum graph skill/standard picker for teacher adaptive assignment
   * creation. Decoupled from CLASSROOM_LIVE_SESSIONS.
   */
  app.get("/api/learning/skills/picker", async (request, reply) => {
    const auth = await teacherAuth(request, reply, db);
    if (!auth) return;
    const query = (request.query as Record<string, string | undefined>) || {};
    const subjectFilter = (query.subject ?? "").trim().toLowerCase();
    const gradeBandFilter = (query.gradeBand ?? "").trim().toLowerCase();
    const search = (query.q ?? "").trim().toLowerCase();
    const limit = Math.max(1, Math.min(100, Number.parseInt(query.limit ?? "50", 10) || 50));

    const filtered = assignmentSkills(subjectFilter)
      .filter((s) => {
        if (gradeBandFilter && String(s.gradeBand ?? "").toLowerCase() !== gradeBandFilter) return false;
        if (search) {
          const hay = [
            s.id,
            s.title,
            s.subject,
            s.subDomain,
            ...s.frameworkRefs.flatMap((ref) => [ref.framework, ref.code, ref.label]),
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .slice(0, limit)
      .map((s) => ({
        skillCode: s.id,
        label: s.title,
        subject: s.subject,
        subDomain: s.subDomain ?? null,
        gradeBand: s.gradeBand ?? null,
        frameworkRefs: s.frameworkRefs.map((ref) => `${ref.framework}:${ref.code}`),
      }));
    return { skills: filtered, total: filtered.length };
  });

  app.get("/api/learning/teacher/assignment-targets", async (request, reply) => {
    const auth = await teacherAuth(request, reply, db);
    if (!auth) return;
    const caller = callerOf(request)!;
    const { classroomId } = request.query as { classroomId?: string };
    if (classroomId && !UUID_RE.test(classroomId)) return reply.code(400).send({ error: "invalid_classroom_id" });
    const targets = await withTeacherAssignmentScope(db, auth, async tx => {
      if (classroomId) return assignmentClassTargets(tx, caller, classroomId);
      const classes = await listTeacherClassrooms(tx, caller);
      return { classes: classes.map(({ id, name }) => ({ id, name })) };
    });
    return targets ?? reply.code(404).send({ error: "classroom_not_found" });
  });

  /**
   * PR2: Class mastery summary & suggested small groups (needs_reteach,
   * core_practice, extension, unassessed). Decoupled from CLASSROOM_LIVE_SESSIONS.
   */
  app.get("/api/learning/teacher/classes/:classroomId/mastery-groups", async (request, reply) => {
    const auth = await teacherAuth(request, reply, db);
    if (!auth) return;
    const classroomId = String((request.params as any)?.classroomId ?? "").trim();
    if (!UUID_RE.test(classroomId)) {
      return reply.code(400).send({ error: "invalid_classroom_id" });
    }
    const subject = String(((request.query as any)?.subject ?? "")).trim();
    const rows = await db.execute(sql`
      SELECT
        ce.learner_id AS "learnerId",
        COALESCE(u.name, 'Learner') AS "name",
        AVG(m.mastery_score)::float AS "masteryScore"
      FROM classroom_enrollments ce
      JOIN classrooms c ON c.id = ce.classroom_id
      LEFT JOIN learners l ON l.id = ce.learner_id
      LEFT JOIN users u ON u.id = l.user_id
      LEFT JOIN skill_mastery m
        ON m.learner_id = ce.learner_id
        AND (${subject} = '' OR lower(m.subject) = lower(${subject}))
      WHERE ce.classroom_id = ${classroomId}::uuid
        AND c.tenant_id = ${auth.tenantId}::uuid
        AND ce.status = 'active'
      GROUP BY ce.learner_id, u.name
      ORDER BY COALESCE(u.name, 'Learner') ASC
    `);
    const list: MasteryGroupMember[] = ((rows as any)?.rows ?? rows ?? []).map((r: any) => ({
      learnerId: String(r.learnerId),
      name: String(r.name ?? "Learner"),
      masteryScore: r.masteryScore == null ? null : Number(r.masteryScore),
    }));
    const groups = buildSuggestedMasteryGroups(list);
    return {
      classroomId,
      subject: subject || null,
      totalLearners: list.length,
      groups,
    };
  });

  app.get("/api/learning/assignments", async (request, reply) => {
    const auth = await teacherAuth(request, reply, db);
    if (!auth) return;
    const rows = await withTeacherAssignmentScope(db, auth, async tx => tx
      .select()
      .from(teacherLessonAssignments)
      .where(
        and(
          eq(teacherLessonAssignments.teacherId, auth.teacherId),
          eq(teacherLessonAssignments.tenantId, auth.tenantId),
        ),
      )
      .orderBy(desc(teacherLessonAssignments.createdAt))
      .limit(100));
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
    const result = await withTeacherAssignmentScope(db, auth, async tx => {
      let requestedLearnerIds = Array.isArray(body.learnerIds) ? [...new Set(body.learnerIds.map(String))] : [];
      const adaptive = Boolean(body.skillCode || body.standardCode || body.priorityObjective || body.targetType);
      const objective = adaptive ? assignmentObjective(subject, body.skillCode, body.standardCode) : null;
      if (adaptive && !objective) return { status: 400, body: { error: "invalid_graph_objective" } };
      if (adaptive && (body.targetType || body.classroomId || body.groupId)) {
        if (typeof body.classroomId !== "string" || !UUID_RE.test(body.classroomId))
          return { status: 400, body: { error: "invalid_classroom_id" } };
        const options = await assignmentClassTargets(tx, callerOf(request)!, body.classroomId);
        if (!options) return { status: 404, body: { error: "classroom_not_found" } };
        requestedLearnerIds = assignmentRecipients(options, body.targetType ?? (body.groupId ? "group" : "class"),
          body.groupId, requestedLearnerIds);
      }
      if (adaptive && !requestedLearnerIds.length) return { status: 400, body: { error: "assignment_target_required" } };
      let unverifiedLearnerIds: string[] = [];
      if (requestedLearnerIds.length > 0) {
        const refused = await refusedAssignees(request, tx, requestedLearnerIds);
        if (!adaptive && refused.length > 0 && !(await rosterEnforced(tx, request, auth.tenantId))) {
          unverifiedLearnerIds = refused;
          learningRouteLog.logger.warn(
            { event: "learning.assignment_unverified_learners", count: refused.length },
            "assignment names learners without a verified teacher relationship (audit mode)",
          );
        } else if (refused.length > 0) {
          return { status: 403, body: {
            error: "learners_not_authorized",
            code: "learners_not_authorized",
            message: "you can only assign learners you teach",
            refusedLearnerIds: refused,
          } };
        }
      }
      const dueAt = body.dueAt ? new Date(body.dueAt) : null;
      if (dueAt && !Number.isFinite(dueAt.getTime())) return { status: 400, body: { error: "invalid_due_date" } };
      // PR2: Attach structured curriculum standard/skill priority-objective
      // metadata so the adaptive lesson planner prioritizes the teacher's target
      // while still leveling presentation per learner's functional level.
      const baseSnapshot = body.objectiveSnapshot && typeof body.objectiveSnapshot === "object"
        ? { ...body.objectiveSnapshot }
        : {};
      if (objective) Object.assign(baseSnapshot, objective);
      if (body.classroomId) baseSnapshot.classroomId = body.classroomId;
      if (body.groupId) baseSnapshot.groupId = body.groupId;
      if (body.targetType) baseSnapshot.targetType = body.targetType;
      const mergedObjectiveSnapshot =
        Object.keys(baseSnapshot).length > 0 ? baseSnapshot : (body.objectiveSnapshot ?? null);

      const [inserted] = await tx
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
          objectiveSnapshot: mergedObjectiveSnapshot,
          version: 1,
          learnerIds: requestedLearnerIds,
        })
        .returning();
      // Version ledger: v1 is written at create and is immutable thereafter.
      await tx.insert(teacherAssignmentVersions).values({
        assignmentId: inserted.id,
        version: 1,
        objectiveSnapshot: inserted.objectiveSnapshot ?? {},
        dueAt: inserted.dueAt,
        dueTz: inserted.dueTz,
        changeReason: null,
        changedBy: auth.teacherId,
      });
      await emitLessonAudit({
        db: tx,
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
          ...(unverifiedLearnerIds.length ? { rosterPolicy: "audit", unverifiedLearnerIds } : {}),
        },
      });
      return { status: 201, body: rowView(inserted) };
    });
    return reply.code(result.status).send(result.body);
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
        const check = await checkLearnerAccess(request, db, lid);
        if (check.ok) { allowed = true; break; }
      }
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
    if (body.expectedVersion !== undefined && !Number.isInteger(body.expectedVersion)) {
      return reply.code(400).send({ error: "expectedVersion must be an integer" });
    }
    // E3 integrity: the version bump and its immutable version row commit
    // together under the row lock, so two concurrent edits can never both
    // claim the same version or leave a bumped row without its history.
    const outcome = await db.transaction(async (tx: any) => {
      const [row] = await tx
        .select()
        .from(teacherLessonAssignments)
        .where(and(eq(teacherLessonAssignments.id, assignmentId), eq(teacherLessonAssignments.tenantId, auth.tenantId)))
        .for("update");
      if (!row || row.teacherId !== auth.teacherId) return { kind: "not_found" as const };
      if (body.expectedVersion !== undefined && body.expectedVersion !== row.version) {
        return { kind: "stale" as const, currentVersion: row.version as number };
      }
      const nextVersion = row.version + 1;
      const dueAt = body.dueAt !== undefined ? (body.dueAt ? new Date(body.dueAt) : null) : row.dueAt;
      const objective = body.objectiveSnapshot !== undefined ? body.objectiveSnapshot : row.objectiveSnapshot;
      const dueTz = body.dueTz !== undefined ? body.dueTz : row.dueTz;
      const [updated] = await tx
        .update(teacherLessonAssignments)
        .set({ version: nextVersion, objectiveSnapshot: objective, dueAt, dueTz, updatedAt: new Date() })
        .where(and(eq(teacherLessonAssignments.id, row.id), eq(teacherLessonAssignments.version, row.version)))
        .returning();
      await tx.insert(teacherAssignmentVersions).values({
        assignmentId: row.id,
        version: nextVersion,
        objectiveSnapshot: objective ?? {},
        dueAt: updated.dueAt,
        dueTz: updated.dueTz,
        changeReason: body.changeReason ?? null,
        changedBy: auth.teacherId,
      });
      return { kind: "ok" as const, row, updated, nextVersion };
    });
    if (outcome.kind === "not_found") return reply.code(404).send({ error: "not found" });
    if (outcome.kind === "stale") {
      return reply.code(409).send({
        error: "stale_version",
        code: "stale_version",
        message: "the assignment changed since you opened it",
        currentVersion: outcome.currentVersion,
      });
    }
    const { row, updated, nextVersion } = outcome;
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
