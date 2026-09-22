import { FastifyInstance } from "fastify";
import { eq, and, inArray, isNull, desc } from "drizzle-orm";
import {
  gradeCategories,
  gradeAssignments,
  gradeScores,
  learnerTeachers,
  classrooms,
  classroomEnrollments,
  learners,
} from "@aivo/db";
import { authenticateRequest, isUuid, verifyLearnerAccess } from "../auth.js";
import { GRADEBOOK_READ, sendLearnerReadDenied } from "../lib/learner-read-access.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { listTeacherLearnerIds } from "../lib/policy.js";
import { ifMatchToken, versionOf } from "./teacher-quizzes.js";
import { getLearnersByLearnerIdGradebookSchema, getTeacherGradePolicySchema } from "./schemas.js";

/** Standard +/- letter scale from a 0–100 percentage. */
function letterGrade(pct: number): string {
  if (pct >= 97) return "A+";
  if (pct >= 93) return "A";
  if (pct >= 90) return "A-";
  if (pct >= 87) return "B+";
  if (pct >= 83) return "B";
  if (pct >= 80) return "B-";
  if (pct >= 77) return "C+";
  if (pct >= 73) return "C";
  if (pct >= 70) return "C-";
  if (pct >= 67) return "D+";
  if (pct >= 63) return "D";
  if (pct >= 60) return "D-";
  return "F";
}

/**
 * Points/letter-grade gradebook (distinct from the mastery gradebook). Teacher-scoped:
 * weighted grade categories + point-based assignments + per-learner scores, with weighted
 * averages and letter grades computed at read time.
 */
export async function registerTeacherGradebookRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;

  /**
   * The teacher's roster (LIVE parent-invite relationships + classroom
   * enrollments), id+name. Audit A01 (C01 fix round 2, F1): the invited half
   * is the canonical, tombstone-aware teacher decision shared with the
   * composite roster and the per-learner reads (`listTeacherLearnerIds`), not
   * "an ACCEPTED learner_teachers row exists".
   */
  async function rosterLearners(teacher: { sub: string; tenantId: string }): Promise<{ id: string; name: string }[]> {
    const teacherSub = teacher.sub;
    const invited = await listTeacherLearnerIds(db, teacher);
    const enrolled = await db
      .select({ learnerId: classroomEnrollments.learnerId })
      .from(classroomEnrollments)
      .innerJoin(classrooms, eq(classroomEnrollments.classroomId, classrooms.id))
      .where(and(eq(classrooms.teacherId, teacherSub), isNull(classroomEnrollments.removedAt)));
    const ids = Array.from(new Set([...invited, ...enrolled.map((r) => r.learnerId)]));
    if (!ids.length) return [];
    const rows = await db.select({ id: learners.id, name: learners.name }).from(learners).where(inArray(learners.id, ids));
    const cleaned = (n: string) => (n ?? "Learner").replace(/\s*\([^)]*\)\s*$/, "").trim();
    return rows.map((r) => ({ id: r.id, name: cleaned(r.name) }));
  }

  function requireTeacher(claims: { role: string }): boolean {
    return ["TEACHER", "SCHOOL_ADMIN", "DISTRICT_ADMIN", "PLATFORM_ADMIN"].includes(claims.role);
  }

  // ── Categories ───────────────────────────────────────────────
  app.get("/api/family/teacher/grade-categories", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const rows = await db
      .select()
      .from(gradeCategories)
      .where(eq(gradeCategories.teacherUserId, claims.sub))
      .orderBy(gradeCategories.sortOrder);
    return { categories: rows };
  });

  app.post("/api/family/teacher/grade-categories", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!requireTeacher(claims)) return reply.code(403).send({ error: "Teacher access required" });
    if (!isUuid(claims.tenantId)) return reply.code(400).send({ error: "tenant-scoped teacher required" });
    const body = (request.body || {}) as { name?: string; weight?: number; sortOrder?: number };
    if (!body.name?.trim()) return reply.code(400).send({ error: "name is required" });
    const [row] = await db
      .insert(gradeCategories)
      .values({
        tenantId: claims.tenantId,
        teacherUserId: claims.sub,
        name: body.name.trim(),
        weight: typeof body.weight === "number" && body.weight > 0 ? body.weight : 1,
        sortOrder: body.sortOrder ?? 0,
        // Explicit version stamp (0190) — the row is born with the token its
        // first If-Match edit will present.
        updatedAt: new Date(),
      } as any)
      .returning();
    return reply.code(201).send({ category: row });
  });

  /**
   * Grade policy read (design F2). The compute engine treats category weight
   * as RELATIVE — normalised at compute time (weightedSum / weightTotal in
   * the /grades read below), so `relative` is the truthful report; nothing
   * requires the weights to sum to 100. The shape leaves room for a future
   * percent_100 tenant policy without a client change.
   */
  app.get("/api/family/teacher/grade-policy", { schema: getTeacherGradePolicySchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    return { weightMode: "relative", source: "default" };
  });

  app.patch("/api/family/teacher/grade-categories/:id", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!requireTeacher(claims)) return reply.code(403).send({ error: "Teacher access required" });
    const { id } = request.params as { id: string };
    const [current] = await db
      .select()
      .from(gradeCategories)
      .where(and(eq(gradeCategories.id, id), eq(gradeCategories.teacherUserId, claims.sub)))
      .limit(1);
    if (!current) return reply.code(404).send({ error: "Category not found" });
    const presented = ifMatchToken(request as any);
    if (presented !== null && presented !== versionOf(current.updatedAt)) {
      return reply.code(412).send({
        error: "version_conflict",
        serverRecord: { category: current },
        serverUpdatedAt: versionOf(current.updatedAt),
      });
    }
    const body = (request.body || {}) as { name?: string; weight?: number; sortOrder?: number };
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof body.name === "string") patch.name = body.name.trim();
    if (typeof body.weight === "number" && Number.isFinite(body.weight) && body.weight > 0) patch.weight = body.weight;
    if (typeof body.sortOrder === "number") patch.sortOrder = body.sortOrder;
    const [row] = await db
      .update(gradeCategories)
      .set(patch)
      .where(and(eq(gradeCategories.id, id), eq(gradeCategories.teacherUserId, claims.sub)))
      .returning();
    if (!row) return reply.code(404).send({ error: "Category not found" });
    await emitFamilyAudit({
      db,
      request,
      eventType: "GRADE_CATEGORY_UPDATED",
      tenantId: claims.tenantId || null,
      learnerId: "",
      resourceId: id,
      details: { changed: Object.keys(patch).filter((k) => k !== "updatedAt") },
      actor: { userId: claims.sub, role: claims.role },
    });
    return { category: row };
  });

  app.delete("/api/family/teacher/grade-categories/:id", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!requireTeacher(claims)) return reply.code(403).send({ error: "Teacher access required" });
    const { id } = request.params as { id: string };
    const [current] = await db
      .select()
      .from(gradeCategories)
      .where(and(eq(gradeCategories.id, id), eq(gradeCategories.teacherUserId, claims.sub)))
      .limit(1);
    // Idempotent (existing contract): a repeat delete stays a quiet success —
    // there is nothing to detach and nothing to audit.
    if (!current) return { deleted: true };
    // Detach assignments from the category (keep their scores), then delete the category.
    const detached = await db
      .select({ id: gradeAssignments.id })
      .from(gradeAssignments)
      .where(and(eq(gradeAssignments.categoryId, id), eq(gradeAssignments.teacherUserId, claims.sub)));
    await db
      .update(gradeAssignments)
      .set({ categoryId: null } as any)
      .where(and(eq(gradeAssignments.categoryId, id), eq(gradeAssignments.teacherUserId, claims.sub)));
    await db.delete(gradeCategories).where(and(eq(gradeCategories.id, id), eq(gradeCategories.teacherUserId, claims.sub)));
    await emitFamilyAudit({
      db,
      request,
      eventType: "GRADE_CATEGORY_DELETED",
      tenantId: claims.tenantId || null,
      learnerId: "",
      resourceId: id,
      // Reassignment note: these assignments became Uncategorized; their
      // scores were untouched.
      details: { detachedAssignments: detached.length },
      actor: { userId: claims.sub, role: claims.role },
    });
    return { deleted: true };
  });

  // ── Assignments ──────────────────────────────────────────────
  app.get("/api/family/teacher/grade-assignments", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const rows = await db
      .select()
      .from(gradeAssignments)
      .where(eq(gradeAssignments.teacherUserId, claims.sub))
      .orderBy(desc(gradeAssignments.createdAt));
    // attach a scored count per assignment
    const ids = rows.map((r) => r.id);
    const counts = new Map<string, number>();
    if (ids.length) {
      const scores = await db
        .select({ assignmentId: gradeScores.assignmentId })
        .from(gradeScores)
        .where(inArray(gradeScores.assignmentId, ids));
      for (const s of scores) counts.set(s.assignmentId, (counts.get(s.assignmentId) ?? 0) + 1);
    }
    return { assignments: rows.map((r) => ({ ...r, scoredCount: counts.get(r.id) ?? 0 })) };
  });

  app.post("/api/family/teacher/grade-assignments", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!requireTeacher(claims)) return reply.code(403).send({ error: "Teacher access required" });
    if (!isUuid(claims.tenantId)) return reply.code(400).send({ error: "tenant-scoped teacher required" });
    const body = (request.body || {}) as { title?: string; categoryId?: string; maxPoints?: number; dueDate?: string };
    if (!body.title?.trim()) return reply.code(400).send({ error: "title is required" });
    const [row] = await db
      .insert(gradeAssignments)
      .values({
        tenantId: claims.tenantId,
        teacherUserId: claims.sub,
        categoryId: body.categoryId && isUuid(body.categoryId) ? body.categoryId : null,
        title: body.title.trim(),
        maxPoints: typeof body.maxPoints === "number" && body.maxPoints > 0 ? body.maxPoints : 100,
        dueDate: body.dueDate ? new Date(body.dueDate) : null,
      } as any)
      .returning();
    return reply.code(201).send({ assignment: row });
  });

  /**
   * Assignment edit (design F3). Existing learner scores are NEVER touched by
   * an assignment edit — a maxPoints change re-frames the denominator, it
   * does not re-scale entered points (AC-12; asserted in tests). `status`
   * reuses the existing varchar column with the vocabulary
   * published (open) | closed — `closed` blocks score saving below.
   */
  app.patch("/api/family/teacher/grade-assignments/:id", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!requireTeacher(claims)) return reply.code(403).send({ error: "Teacher access required" });
    const { id } = request.params as { id: string };
    const [current] = await db
      .select()
      .from(gradeAssignments)
      .where(and(eq(gradeAssignments.id, id), eq(gradeAssignments.teacherUserId, claims.sub)))
      .limit(1);
    if (!current) return reply.code(404).send({ error: "Assignment not found" });
    const presented = ifMatchToken(request as any);
    if (presented !== null && presented !== versionOf(current.updatedAt)) {
      return reply.code(412).send({
        error: "version_conflict",
        serverRecord: { assignment: current },
        serverUpdatedAt: versionOf(current.updatedAt),
      });
    }
    const body = (request.body || {}) as { title?: string; categoryId?: string | null; maxPoints?: number; dueDate?: string | null; status?: string };
    // Validation is loud (400), never a silent drop — a rejected field the
    // caller believes it saved is a data-integrity lie.
    if (body.title !== undefined && (typeof body.title !== "string" || !body.title.trim())) {
      return reply.code(400).send({ error: "title must be a non-empty string" });
    }
    if (body.maxPoints !== undefined && (typeof body.maxPoints !== "number" || !Number.isFinite(body.maxPoints) || body.maxPoints <= 0)) {
      return reply.code(400).send({ error: "maxPoints must be a finite number greater than 0" });
    }
    if (body.categoryId !== undefined && body.categoryId !== null && !isUuid(body.categoryId)) {
      return reply.code(400).send({ error: "categoryId must be a uuid or null" });
    }
    if (body.dueDate !== undefined && body.dueDate !== null && (typeof body.dueDate !== "string" || Number.isNaN(new Date(body.dueDate).getTime()))) {
      return reply.code(400).send({ error: "dueDate must be a valid date string or null" });
    }
    if (body.status !== undefined && !["published", "closed"].includes(String(body.status))) {
      return reply.code(400).send({ error: "status must be published | closed" });
    }
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof body.title === "string") patch.title = body.title.trim();
    if (body.categoryId !== undefined) patch.categoryId = body.categoryId ?? null;
    if (typeof body.maxPoints === "number") patch.maxPoints = body.maxPoints;
    if (body.dueDate !== undefined) patch.dueDate = body.dueDate ? new Date(body.dueDate) : null;
    if (typeof body.status === "string") patch.status = body.status;
    const [row] = await db
      .update(gradeAssignments)
      .set(patch)
      .where(and(eq(gradeAssignments.id, id), eq(gradeAssignments.teacherUserId, claims.sub)))
      .returning();
    if (!row) return reply.code(404).send({ error: "Assignment not found" });
    await emitFamilyAudit({
      db,
      request,
      eventType: "GRADE_ASSIGNMENT_UPDATED",
      tenantId: claims.tenantId || null,
      learnerId: "",
      resourceId: id,
      details: {
        changed: Object.keys(patch).filter((k) => k !== "updatedAt"),
        ...(typeof patch.status === "string" ? { statusFrom: current.status, statusTo: patch.status } : {}),
        ...(typeof patch.maxPoints === "number" && patch.maxPoints !== current.maxPoints
          ? { maxPointsFrom: current.maxPoints, maxPointsTo: patch.maxPoints }
          : {}),
      },
      actor: { userId: claims.sub, role: claims.role },
    });
    return { assignment: row };
  });

  app.delete("/api/family/teacher/grade-assignments/:id", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!requireTeacher(claims)) return reply.code(403).send({ error: "Teacher access required" });
    const { id } = request.params as { id: string };
    const [owned] = await db
      .select({ id: gradeAssignments.id })
      .from(gradeAssignments)
      .where(and(eq(gradeAssignments.id, id), eq(gradeAssignments.teacherUserId, claims.sub)))
      .limit(1);
    if (!owned) return reply.code(404).send({ error: "Assignment not found" });
    await db.delete(gradeScores).where(eq(gradeScores.assignmentId, id));
    await db.delete(gradeAssignments).where(eq(gradeAssignments.id, id));
    return { deleted: true };
  });

  // ── Scores ───────────────────────────────────────────────────
  app.get("/api/family/teacher/grade-assignments/:id/scores", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { id } = request.params as { id: string };
    const [assignment] = await db
      .select()
      .from(gradeAssignments)
      .where(and(eq(gradeAssignments.id, id), eq(gradeAssignments.teacherUserId, claims.sub)))
      .limit(1);
    if (!assignment) return reply.code(404).send({ error: "Assignment not found" });
    const roster = await rosterLearners(claims);
    const scores = await db.select().from(gradeScores).where(eq(gradeScores.assignmentId, id));
    const byLearner = new Map(scores.map((s) => [s.learnerId, s]));
    return {
      assignment: { id: assignment.id, title: assignment.title, maxPoints: assignment.maxPoints },
      scores: roster.map((l) => ({
        learnerId: l.id,
        name: l.name,
        pointsEarned: byLearner.get(l.id)?.pointsEarned ?? null,
        notes: byLearner.get(l.id)?.notes ?? null,
      })),
    };
  });

  app.put("/api/family/teacher/grade-assignments/:id/scores", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!requireTeacher(claims)) return reply.code(403).send({ error: "Teacher access required" });
    if (!isUuid(claims.tenantId)) return reply.code(400).send({ error: "tenant-scoped teacher required" });
    const { id } = request.params as { id: string };
    const [assignment] = await db
      .select({ id: gradeAssignments.id, status: gradeAssignments.status })
      .from(gradeAssignments)
      .where(and(eq(gradeAssignments.id, id), eq(gradeAssignments.teacherUserId, claims.sub)))
      .limit(1);
    if (!assignment) return reply.code(404).send({ error: "Assignment not found" });
    // A closed assignment accepts no further scores — reopen it to grade.
    if (assignment.status === "closed") {
      return reply.code(403).send({ error: "assignment_closed" });
    }
    const body = (request.body || {}) as { scores?: { learnerId: string; pointsEarned: number | null; notes?: string }[] };
    const rosterIds = new Set((await rosterLearners(claims)).map((l) => l.id));
    let saved = 0;
    for (const s of body.scores ?? []) {
      if (!isUuid(s.learnerId) || !rosterIds.has(s.learnerId)) continue; // only roster learners
      const [existing] = await db
        .select({ id: gradeScores.id })
        .from(gradeScores)
        .where(and(eq(gradeScores.assignmentId, id), eq(gradeScores.learnerId, s.learnerId)))
        .limit(1);
      const points = s.pointsEarned == null ? null : Number(s.pointsEarned);
      if (existing) {
        await db
          .update(gradeScores)
          .set({ pointsEarned: points, notes: s.notes ?? null, gradedAt: new Date() } as any)
          .where(eq(gradeScores.id, existing.id));
      } else {
        await db
          .insert(gradeScores)
          .values({ tenantId: claims.tenantId, assignmentId: id, learnerId: s.learnerId, pointsEarned: points, notes: s.notes ?? null } as any);
      }
      // FERPA: audit each child's grade change individually.
      await emitFamilyAudit({
        db,
        request,
        eventType: "GRADE_RECORDED",
        tenantId: claims.tenantId,
        learnerId: s.learnerId,
        resourceId: id,
        details: { assignmentId: id, pointsEarned: points },
        actor: { userId: claims.sub, role: claims.role },
      });
      saved += 1;
    }
    return { saved };
  });

  // ── Learner-scoped gradebook (guardian view — ADR 0021 / P-16) ──
  //
  // ONE read model for the parent/caregiver gradebook on web AND mobile: the
  // learner's REAL teacher-graded assignment rows (the same grade_categories /
  // grade_assignments / grade_scores the teacher surfaces write), never the
  // lesson-run history that used to stand in for grades. Authorization is the
  // standard read scope: parent owner or any ACCEPTED care-team relationship.
  //
  // Row status is derived from persisted truth only: "graded" (score row with
  // points), "not_graded" (score row awaiting points), "missing" (due date
  // passed, no score), "assigned" (not yet due). The schema carries no
  // excused/late flags, so no such claim is ever rendered.
  app.get("/api/family/learners/:learnerId/gradebook", { schema: getLearnersByLearnerIdGradebookSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };
    if (!isUuid(learnerId)) return reply.code(400).send({ error: "invalid learnerId" });
    const readDecision = await verifyLearnerAccess(db, claims, learnerId, GRADEBOOK_READ);
    if (!readDecision.allow) return sendLearnerReadDenied(reply, readDecision);

    // The learner's teachers: ACCEPTED invite links + classroom-enrollment owners.
    const links = await db
      .select({ teacherUserId: learnerTeachers.teacherUserId })
      .from(learnerTeachers)
      .where(and(eq(learnerTeachers.learnerId, learnerId), eq(learnerTeachers.status, "ACCEPTED")));
    const enrolled = await db
      .select({ teacherId: classrooms.teacherId })
      .from(classroomEnrollments)
      .innerJoin(classrooms, eq(classroomEnrollments.classroomId, classrooms.id))
      .where(and(eq(classroomEnrollments.learnerId, learnerId), isNull(classroomEnrollments.removedAt)));
    const teacherIds = Array.from(
      new Set([...links.map((l) => l.teacherUserId), ...enrolled.map((e) => e.teacherId)].filter((id): id is string => typeof id === "string" && id.length > 0)),
    );
    if (!teacherIds.length) {
      return { learnerId, categories: [], rows: [], summary: { weightedPct: null, letterGrade: null, byCategory: [] } };
    }

    const cats = await db
      .select()
      .from(gradeCategories)
      .where(inArray(gradeCategories.teacherUserId, teacherIds))
      .orderBy(gradeCategories.sortOrder);
    const assignments = await db
      .select()
      .from(gradeAssignments)
      .where(inArray(gradeAssignments.teacherUserId, teacherIds))
      .orderBy(desc(gradeAssignments.createdAt));
    const assignmentIds = assignments.map((a) => a.id);
    const scores = assignmentIds.length
      ? await db
          .select()
          .from(gradeScores)
          .where(and(inArray(gradeScores.assignmentId, assignmentIds), eq(gradeScores.learnerId, learnerId)))
      : [];
    const scoreByAssignment = new Map(scores.map((s) => [s.assignmentId, s]));

    const UNCAT = "__uncat__";
    const catById = new Map(cats.map((c) => [c.id, c]));
    const definedWeights = cats.map((c) => c.weight);
    const uncatWeight = definedWeights.length ? definedWeights.reduce((a, b) => a + b, 0) / definedWeights.length : 1;

    const now = Date.now();
    const rows = assignments.map((a) => {
      const score = scoreByAssignment.get(a.id);
      const graded = score != null && score.pointsEarned != null;
      const pct = graded && a.maxPoints ? Math.max(0, Math.min(150, (Number(score!.pointsEarned) / a.maxPoints) * 100)) : null;
      const due = a.dueDate ? new Date(a.dueDate).getTime() : null;
      const status = graded
        ? "graded"
        : score != null
          ? "not_graded"
          : due != null && due < now
            ? "missing"
            : "assigned";
      return {
        assignmentId: a.id,
        title: a.title,
        categoryId: a.categoryId,
        categoryName: a.categoryId ? (catById.get(a.categoryId)?.name ?? "Uncategorized") : "Uncategorized",
        maxPoints: a.maxPoints,
        dueDate: a.dueDate ? new Date(a.dueDate).toISOString() : null,
        pointsEarned: graded ? Number(score!.pointsEarned) : null,
        pct: pct != null ? Math.round(pct) : null,
        letterGrade: pct != null ? letterGrade(pct) : null,
        gradedAt: graded ? new Date(score!.gradedAt).toISOString() : null,
        teacherNotes: score?.notes ?? null,
        status,
      };
    });

    // Weighted summary — the SAME math as the teacher's computed gradebook.
    const byCatPcts = new Map<string, number[]>();
    for (const r of rows) {
      if (r.pct == null) continue;
      const key = r.categoryId ?? UNCAT;
      const arr = byCatPcts.get(key) ?? [];
      arr.push(r.pct);
      byCatPcts.set(key, arr);
    }
    let weightedSum = 0;
    let weightTotal = 0;
    const byCategory = [...byCatPcts.entries()].map(([key, arr]) => {
      const avg = Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
      const weight = key === UNCAT ? uncatWeight : (catById.get(key)?.weight ?? 1);
      weightedSum += avg * weight;
      weightTotal += weight;
      return {
        categoryId: key === UNCAT ? null : key,
        name: key === UNCAT ? "Uncategorized" : (catById.get(key)?.name ?? "Uncategorized"),
        weight,
        avgPct: avg,
        gradedCount: arr.length,
        assignmentCount: rows.filter((r) => (r.categoryId ?? UNCAT) === key).length,
      };
    });
    const weightedPct = weightTotal > 0 ? Math.round(weightedSum / weightTotal) : null;

    return {
      learnerId,
      categories: cats.map((c) => ({ id: c.id, name: c.name, weight: c.weight })),
      rows,
      summary: {
        weightedPct,
        letterGrade: weightedPct != null ? letterGrade(weightedPct) : null,
        byCategory,
      },
    };
  });

  // ── Computed gradebook (weighted % + letter grade per learner) ─
  app.get("/api/family/teacher/grades", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const roster = await rosterLearners(claims);
    const cats = await db
      .select()
      .from(gradeCategories)
      .where(eq(gradeCategories.teacherUserId, claims.sub))
      .orderBy(gradeCategories.sortOrder);
    const assignments = await db
      .select({ id: gradeAssignments.id, categoryId: gradeAssignments.categoryId, maxPoints: gradeAssignments.maxPoints })
      .from(gradeAssignments)
      .where(eq(gradeAssignments.teacherUserId, claims.sub));
    const assignmentIds = assignments.map((a) => a.id);
    const scores = assignmentIds.length
      ? await db.select().from(gradeScores).where(inArray(gradeScores.assignmentId, assignmentIds))
      : [];

    const assignmentById = new Map(assignments.map((a) => [a.id, a]));
    const UNCAT = "__uncat__";
    const catName = new Map<string, string>(cats.map((c) => [c.id, c.name]));
    catName.set(UNCAT, "Uncategorized");
    // Default weight for the uncategorized bucket = mean of defined weights (or 1).
    const definedWeights = cats.map((c) => c.weight);
    const uncatWeight = definedWeights.length ? definedWeights.reduce((a, b) => a + b, 0) / definedWeights.length : 1;
    const catWeight = new Map<string, number>(cats.map((c) => [c.id, c.weight]));
    catWeight.set(UNCAT, uncatWeight);

    // learnerId -> categoryKey -> list of percent scores
    const perLearner = new Map<string, Map<string, number[]>>();
    for (const sc of scores) {
      if (sc.pointsEarned == null) continue;
      const a = assignmentById.get(sc.assignmentId);
      if (!a || !a.maxPoints) continue;
      const key = a.categoryId ?? UNCAT;
      const pct = Math.max(0, Math.min(150, (Number(sc.pointsEarned) / a.maxPoints) * 100));
      const lm = perLearner.get(sc.learnerId) ?? new Map<string, number[]>();
      const arr = lm.get(key) ?? [];
      arr.push(pct);
      lm.set(key, arr);
      perLearner.set(sc.learnerId, lm);
    }

    const learnersOut = roster.map((l) => {
      const lm = perLearner.get(l.id) ?? new Map<string, number[]>();
      const categoryAverages: Record<string, number> = {};
      let weightedSum = 0;
      let weightTotal = 0;
      let scoredCount = 0;
      for (const [key, arr] of lm.entries()) {
        if (!arr.length) continue;
        const avg = Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
        categoryAverages[catName.get(key) ?? key] = avg;
        const w = catWeight.get(key) ?? 1;
        weightedSum += avg * w;
        weightTotal += w;
        scoredCount += arr.length;
      }
      const weightedGrade = weightTotal > 0 ? Math.round(weightedSum / weightTotal) : 0;
      return {
        learnerId: l.id,
        name: l.name,
        categoryAverages,
        weightedGrade,
        letterGrade: scoredCount > 0 ? letterGrade(weightedGrade) : "—",
        scoredCount,
      };
    });

    return {
      categories: cats.map((c) => ({ id: c.id, name: c.name, weight: c.weight })),
      learners: learnersOut,
    };
  });
}
