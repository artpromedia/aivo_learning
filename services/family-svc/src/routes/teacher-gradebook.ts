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
import { authenticateRequest, isUuid } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";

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

  /** The teacher's roster (parent-invite ACCEPTED links + classroom enrollments), id+name. */
  async function rosterLearners(teacherSub: string): Promise<{ id: string; name: string }[]> {
    const links = await db
      .select({ learnerId: learnerTeachers.learnerId })
      .from(learnerTeachers)
      .where(and(eq(learnerTeachers.teacherUserId, teacherSub), eq(learnerTeachers.status, "ACCEPTED")));
    const enrolled = await db
      .select({ learnerId: classroomEnrollments.learnerId })
      .from(classroomEnrollments)
      .innerJoin(classrooms, eq(classroomEnrollments.classroomId, classrooms.id))
      .where(and(eq(classrooms.teacherId, teacherSub), isNull(classroomEnrollments.removedAt)));
    const ids = Array.from(new Set([...links, ...enrolled].map((r) => r.learnerId)));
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
      } as any)
      .returning();
    return reply.code(201).send({ category: row });
  });

  app.patch("/api/family/teacher/grade-categories/:id", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!requireTeacher(claims)) return reply.code(403).send({ error: "Teacher access required" });
    const { id } = request.params as { id: string };
    const body = (request.body || {}) as { name?: string; weight?: number; sortOrder?: number };
    const patch: Record<string, unknown> = {};
    if (typeof body.name === "string") patch.name = body.name.trim();
    if (typeof body.weight === "number" && body.weight > 0) patch.weight = body.weight;
    if (typeof body.sortOrder === "number") patch.sortOrder = body.sortOrder;
    const [row] = await db
      .update(gradeCategories)
      .set(patch)
      .where(and(eq(gradeCategories.id, id), eq(gradeCategories.teacherUserId, claims.sub)))
      .returning();
    if (!row) return reply.code(404).send({ error: "Category not found" });
    return { category: row };
  });

  app.delete("/api/family/teacher/grade-categories/:id", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!requireTeacher(claims)) return reply.code(403).send({ error: "Teacher access required" });
    const { id } = request.params as { id: string };
    // Detach assignments from the category (keep their scores), then delete the category.
    await db
      .update(gradeAssignments)
      .set({ categoryId: null } as any)
      .where(and(eq(gradeAssignments.categoryId, id), eq(gradeAssignments.teacherUserId, claims.sub)));
    await db.delete(gradeCategories).where(and(eq(gradeCategories.id, id), eq(gradeCategories.teacherUserId, claims.sub)));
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

  app.patch("/api/family/teacher/grade-assignments/:id", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!requireTeacher(claims)) return reply.code(403).send({ error: "Teacher access required" });
    const { id } = request.params as { id: string };
    const body = (request.body || {}) as { title?: string; categoryId?: string | null; maxPoints?: number; dueDate?: string | null; status?: string };
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof body.title === "string") patch.title = body.title.trim();
    if (body.categoryId !== undefined) patch.categoryId = body.categoryId && isUuid(body.categoryId) ? body.categoryId : null;
    if (typeof body.maxPoints === "number" && body.maxPoints > 0) patch.maxPoints = body.maxPoints;
    if (body.dueDate !== undefined) patch.dueDate = body.dueDate ? new Date(body.dueDate) : null;
    if (typeof body.status === "string") patch.status = body.status;
    const [row] = await db
      .update(gradeAssignments)
      .set(patch)
      .where(and(eq(gradeAssignments.id, id), eq(gradeAssignments.teacherUserId, claims.sub)))
      .returning();
    if (!row) return reply.code(404).send({ error: "Assignment not found" });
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
    const roster = await rosterLearners(claims.sub);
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
      .select({ id: gradeAssignments.id })
      .from(gradeAssignments)
      .where(and(eq(gradeAssignments.id, id), eq(gradeAssignments.teacherUserId, claims.sub)))
      .limit(1);
    if (!assignment) return reply.code(404).send({ error: "Assignment not found" });
    const body = (request.body || {}) as { scores?: { learnerId: string; pointsEarned: number | null; notes?: string }[] };
    const rosterIds = new Set((await rosterLearners(claims.sub)).map((l) => l.id));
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

  // ── Computed gradebook (weighted % + letter grade per learner) ─
  app.get("/api/family/teacher/grades", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const roster = await rosterLearners(claims.sub);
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
