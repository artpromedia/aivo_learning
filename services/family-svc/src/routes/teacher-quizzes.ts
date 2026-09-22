import { FastifyInstance } from "fastify";
import { eq, and, inArray, desc, isNull } from "drizzle-orm";
import {
  teacherQuizzes,
  quizQuestions,
  quizSubmissions,
  quizResponses,
  learners,
  learnerTeachers,
  classrooms,
  classroomEnrollments,
} from "@aivo/db";
import { authenticateRequest, isUuid, verifyTeacherAccess, verifyParentOwnership, resolveLearnerRowId } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { sendLearnerReadDenied } from "../lib/learner-read-access.js";
import { getLearnerQuizzesSchema, getTeacherQuizImpactSchema } from "./schemas.js";

const QUESTION_TYPES = new Set(["multiple_choice", "true_false", "short_answer"]);

function normalize(s: string | null | undefined): string {
  return (s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

/** Row updatedAt → the version token clients echo back via If-Match. */
export function versionOf(updatedAt: Date | string): string {
  return new Date(updatedAt).toISOString();
}

/**
 * Read the If-Match header as a version token. ETag-style quotes and a weak
 * `W/` prefix are tolerated so a standards-following client still matches.
 * Returns null when the header is absent (legacy callers — mobile still
 * deletes without preconditions this wave, so absence means "no check").
 */
export function ifMatchToken(request: { headers: Record<string, unknown> }): string | null {
  const raw = request.headers["if-match"];
  if (typeof raw !== "string" || !raw.trim()) return null;
  return raw.trim().replace(/^W\//i, "").replace(/^"(.*)"$/, "$1");
}

/**
 * Server-side auto-grader (never trusts a client `correct` flag). Objective types are graded
 * against the question's answer key; short_answer accepts any of a `|`-separated key list.
 */
function gradeQuestion(
  q: { type: string; correctAnswer: string; points: number },
  response: string | null,
): { isCorrect: boolean; pointsEarned: number } {
  const resp = normalize(response);
  if (!resp) return { isCorrect: false, pointsEarned: 0 };
  let correct = false;
  if (q.type === "short_answer") {
    const accepted = (q.correctAnswer ?? "").split("|").map(normalize).filter(Boolean);
    correct = accepted.includes(resp);
  } else {
    correct = normalize(q.correctAnswer) === resp;
  }
  return { isCorrect: correct, pointsEarned: correct ? q.points : 0 };
}

/** Teacher-authored quizzes + learner submission with server-side auto-grading. */
export async function registerTeacherQuizRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;
  const isTeacher = (c: { role: string }) => ["TEACHER", "SCHOOL_ADMIN", "DISTRICT_ADMIN", "PLATFORM_ADMIN"].includes(c.role);

  // ── Teacher: quiz CRUD ───────────────────────────────────────
  app.post("/api/family/teacher/quizzes", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!isTeacher(claims)) return reply.code(403).send({ error: "Teacher access required" });
    if (!isUuid(claims.tenantId)) return reply.code(400).send({ error: "tenant-scoped teacher required" });
    const body = (request.body || {}) as { title?: string; subject?: string; description?: string };
    if (!body.title?.trim()) return reply.code(400).send({ error: "title is required" });
    const [quiz] = await db
      .insert(teacherQuizzes)
      .values({ tenantId: claims.tenantId, teacherUserId: claims.sub, title: body.title.trim(), subject: body.subject ?? null, description: body.description ?? null } as any)
      .returning();
    return reply.code(201).send({ quiz });
  });

  app.get("/api/family/teacher/quizzes", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const quizzes = await db.select().from(teacherQuizzes).where(eq(teacherQuizzes.teacherUserId, claims.sub)).orderBy(desc(teacherQuizzes.createdAt));
    const ids = quizzes.map((q) => q.id);
    const qCount = new Map<string, number>();
    const sCount = new Map<string, number>();
    if (ids.length) {
      for (const r of await db.select({ quizId: quizQuestions.quizId }).from(quizQuestions).where(inArray(quizQuestions.quizId, ids))) qCount.set(r.quizId, (qCount.get(r.quizId) ?? 0) + 1);
      for (const r of await db.select({ quizId: quizSubmissions.quizId }).from(quizSubmissions).where(inArray(quizSubmissions.quizId, ids))) sCount.set(r.quizId, (sCount.get(r.quizId) ?? 0) + 1);
    }
    return { quizzes: quizzes.map((q) => ({ ...q, questionCount: qCount.get(q.id) ?? 0, submissionCount: sCount.get(q.id) ?? 0 })) };
  });

  // Teacher view — includes the answer key.
  app.get("/api/family/teacher/quizzes/:id", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { id } = request.params as { id: string };
    const [quiz] = await db.select().from(teacherQuizzes).where(and(eq(teacherQuizzes.id, id), eq(teacherQuizzes.teacherUserId, claims.sub))).limit(1);
    if (!quiz) return reply.code(404).send({ error: "Quiz not found" });
    const questions = await db.select().from(quizQuestions).where(eq(quizQuestions.quizId, id)).orderBy(quizQuestions.sortOrder);
    return { quiz, questions };
  });

  app.patch("/api/family/teacher/quizzes/:id", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!isTeacher(claims)) return reply.code(403).send({ error: "Teacher access required" });
    const { id } = request.params as { id: string };
    const [current] = await db.select().from(teacherQuizzes).where(and(eq(teacherQuizzes.id, id), eq(teacherQuizzes.teacherUserId, claims.sub))).limit(1);
    if (!current) return reply.code(404).send({ error: "Quiz not found" });
    // Optimistic concurrency: enforced only when the caller presents a
    // version (web always does); absent header = legacy unconditional write.
    const presented = ifMatchToken(request as any);
    if (presented !== null && presented !== versionOf(current.updatedAt)) {
      return reply.code(412).send({
        error: "version_conflict",
        serverRecord: { quiz: current },
        serverUpdatedAt: versionOf(current.updatedAt),
      });
    }
    const body = (request.body || {}) as { title?: string; subject?: string; description?: string; status?: string };
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof body.title === "string") patch.title = body.title.trim();
    if (body.subject !== undefined) patch.subject = body.subject;
    if (body.description !== undefined) patch.description = body.description;
    if (typeof body.status === "string" && ["draft", "published", "archived"].includes(body.status)) patch.status = body.status;
    const [quiz] = await db.update(teacherQuizzes).set(patch).where(and(eq(teacherQuizzes.id, id), eq(teacherQuizzes.teacherUserId, claims.sub))).returning();
    if (!quiz) return reply.code(404).send({ error: "Quiz not found" });
    // Audit the mutation with field NAMES only (title/description text never
    // lands in the audit trail); the status enum value is operational, not
    // content, so the transition is recorded.
    const changed = Object.keys(patch).filter((k) => k !== "updatedAt");
    await emitFamilyAudit({
      db,
      request,
      eventType: "QUIZ_UPDATED",
      tenantId: claims.tenantId || null,
      // Quiz authoring is teacher-scoped (not tied to one learner) — the
      // empty learner sentinel matches the helper's required field shape.
      learnerId: "",
      resourceId: id,
      details: {
        changed,
        ...(typeof patch.status === "string" ? { statusFrom: current.status, statusTo: patch.status } : {}),
      },
      actor: { userId: claims.sub, role: claims.role },
    });
    return { quiz };
  });

  /**
   * Pre-delete impact read (design F1): everything the delete dialog shows
   * comes from THIS payload — the web client renders no client-derived
   * counts. `version` (= updatedAt ISO) is echoed back via If-Match on the
   * DELETE so the gate can't act on a stale read.
   *
   * Honest omissions: no reports table references teacher quizzes and
   * grade_assignments carry no quiz link, so `reportCount` /
   * `linkedAssignmentCount` are NOT in the payload — omitting a count is
   * honest; fabricating a zero is not.
   */
  app.get("/api/family/teacher/quizzes/:id/impact", { schema: getTeacherQuizImpactSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!isTeacher(claims)) return reply.code(403).send({ error: "Teacher access required" });
    const { id } = request.params as { id: string };
    const [quiz] = await db.select().from(teacherQuizzes).where(and(eq(teacherQuizzes.id, id), eq(teacherQuizzes.teacherUserId, claims.sub))).limit(1);
    if (!quiz) return reply.code(404).send({ error: "Quiz not found" });
    const questions = await db.select({ id: quizQuestions.id }).from(quizQuestions).where(eq(quizQuestions.quizId, id));
    const subs = await db.select({ id: quizSubmissions.id, learnerId: quizSubmissions.learnerId }).from(quizSubmissions).where(eq(quizSubmissions.quizId, id));
    const learnerCount = new Set(subs.map((s) => s.learnerId)).size;
    return {
      canDelete: quiz.status !== "published",
      ...(quiz.status === "published" ? { reason: "published" as const } : {}),
      status: quiz.status,
      questionCount: questions.length,
      submissionCount: subs.length,
      learnerCount,
      shareLinkActive: quiz.status === "published",
      updatedAt: versionOf(quiz.updatedAt),
      version: versionOf(quiz.updatedAt),
    };
  });

  app.delete("/api/family/teacher/quizzes/:id", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!isTeacher(claims)) return reply.code(403).send({ error: "Teacher access required" });
    const { id } = request.params as { id: string };
    const [owned] = await db.select().from(teacherQuizzes).where(and(eq(teacherQuizzes.id, id), eq(teacherQuizzes.teacherUserId, claims.sub))).limit(1);
    if (!owned) return reply.code(404).send({ error: "Quiz not found" });
    // Stale version → 412 with the server record, so the client re-gates on
    // truth instead of deleting through an outdated impact read.
    const presented = ifMatchToken(request as any);
    if (presented !== null && presented !== versionOf(owned.updatedAt)) {
      return reply.code(412).send({
        error: "version_conflict",
        serverRecord: { quiz: owned },
        serverUpdatedAt: versionOf(owned.updatedAt),
      });
    }
    // Published quizzes are never deletable (F1) — server-authoritative, not
    // a client gate. A caller whose impact read predates the publish gets
    // this after the 412 path above; an unconditional caller gets it always.
    if (owned.status === "published") {
      return reply.code(409).send({ error: "state_changed", status: owned.status });
    }
    const subs = await db.select({ id: quizSubmissions.id }).from(quizSubmissions).where(eq(quizSubmissions.quizId, id));
    const questions = await db.select({ id: quizQuestions.id }).from(quizQuestions).where(eq(quizQuestions.quizId, id));
    if (subs.length) await db.delete(quizResponses).where(inArray(quizResponses.submissionId, subs.map((s) => s.id)));
    await db.delete(quizSubmissions).where(eq(quizSubmissions.quizId, id));
    await db.delete(quizQuestions).where(eq(quizQuestions.quizId, id));
    await db.delete(teacherQuizzes).where(eq(teacherQuizzes.id, id));
    await emitFamilyAudit({
      db,
      request,
      eventType: "QUIZ_DELETED",
      tenantId: claims.tenantId || null,
      learnerId: "",
      resourceId: id,
      details: {
        status: owned.status,
        questionCount: questions.length,
        submissionCount: subs.length,
      },
      actor: { userId: claims.sub, role: claims.role },
    });
    return { deleted: true };
  });

  // ── Teacher: questions ───────────────────────────────────────
  app.post("/api/family/teacher/quizzes/:id/questions", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!isTeacher(claims)) return reply.code(403).send({ error: "Teacher access required" });
    const { id } = request.params as { id: string };
    const [quiz] = await db.select({ id: teacherQuizzes.id }).from(teacherQuizzes).where(and(eq(teacherQuizzes.id, id), eq(teacherQuizzes.teacherUserId, claims.sub))).limit(1);
    if (!quiz) return reply.code(404).send({ error: "Quiz not found" });
    const body = (request.body || {}) as { type?: string; prompt?: string; options?: string[]; correctAnswer?: string; points?: number; sortOrder?: number };
    if (!body.type || !QUESTION_TYPES.has(body.type)) return reply.code(400).send({ error: "type must be multiple_choice | true_false | short_answer" });
    if (!body.prompt?.trim()) return reply.code(400).send({ error: "prompt is required" });
    if (!body.correctAnswer?.toString().trim()) return reply.code(400).send({ error: "correctAnswer is required" });
    const [count] = await db.select({ n: quizQuestions.id }).from(quizQuestions).where(eq(quizQuestions.quizId, id));
    const [question] = await db
      .insert(quizQuestions)
      .values({
        tenantId: claims.tenantId,
        quizId: id,
        type: body.type,
        prompt: body.prompt.trim(),
        options: Array.isArray(body.options) ? body.options : [],
        correctAnswer: String(body.correctAnswer),
        points: typeof body.points === "number" && body.points > 0 ? body.points : 1,
        sortOrder: body.sortOrder ?? (count ? 1 : 0),
      } as any)
      .returning();
    return reply.code(201).send({ question });
  });

  app.delete("/api/family/teacher/quizzes/:quizId/questions/:id", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!isTeacher(claims)) return reply.code(403).send({ error: "Teacher access required" });
    const { quizId, id } = request.params as { quizId: string; id: string };
    const [quiz] = await db.select({ id: teacherQuizzes.id }).from(teacherQuizzes).where(and(eq(teacherQuizzes.id, quizId), eq(teacherQuizzes.teacherUserId, claims.sub))).limit(1);
    if (!quiz) return reply.code(404).send({ error: "Quiz not found" });
    await db.delete(quizQuestions).where(and(eq(quizQuestions.id, id), eq(quizQuestions.quizId, quizId)));
    return { deleted: true };
  });

  // Teacher: results across submissions.
  app.get("/api/family/teacher/quizzes/:id/results", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { id } = request.params as { id: string };
    const [quiz] = await db.select({ id: teacherQuizzes.id }).from(teacherQuizzes).where(and(eq(teacherQuizzes.id, id), eq(teacherQuizzes.teacherUserId, claims.sub))).limit(1);
    if (!quiz) return reply.code(404).send({ error: "Quiz not found" });
    const subs = await db.select().from(quizSubmissions).where(eq(quizSubmissions.quizId, id)).orderBy(desc(quizSubmissions.submittedAt));
    const learnerIds = Array.from(new Set(subs.map((s) => s.learnerId)));
    const nameById = new Map<string, string>();
    if (learnerIds.length) for (const l of await db.select({ id: learners.id, name: learners.name }).from(learners).where(inArray(learners.id, learnerIds))) nameById.set(l.id, (l.name ?? "Learner").replace(/\s*\([^)]*\)\s*$/, "").trim());
    return {
      submissions: subs.map((s) => ({ id: s.id, learnerId: s.learnerId, name: nameById.get(s.learnerId) ?? "Learner", score: s.score, maxScore: s.maxScore, pctCorrect: s.pctCorrect, status: s.status, submittedAt: s.submittedAt })),
    };
  });

  // ── Learner-facing: list the published quizzes available to ME ──
  // Discovery scope mirrors the relationships the submit endpoint authorizes
  // (verifyTeacherAccess + the classroom-roster path): a quiz is "mine" when
  // its author holds an ACCEPTED learner_teachers link to this learner OR runs
  // a classroom the learner is actively enrolled in. LEARNER tokens only — a
  // learner always acts as themself (claims.sub IS the learner id, exactly as
  // the submit route resolves it), so no client-supplied learnerId is trusted.
  // Fail closed: any other role gets 403; no links → empty list; drafts and
  // archived quizzes are never listed.
  app.get("/api/family/learner/quizzes", { schema: getLearnerQuizzesSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (claims.role !== "LEARNER") return reply.code(403).send({ error: "Learner access required" });
    // sub may be the learner's users.id (pin-login) — resolve the learners-row id.
    const learnerId = await resolveLearnerRowId(db, claims);
    if (!learnerId || !isUuid(learnerId)) return { quizzes: [] };

    const teacherIds = new Set<string>();
    for (const r of await db
      .select({ teacherUserId: learnerTeachers.teacherUserId })
      .from(learnerTeachers)
      .where(and(eq(learnerTeachers.learnerId, learnerId), eq(learnerTeachers.status, "ACCEPTED")))) {
      // teacherUserId is nullable pre-acceptance (email-only invites); an
      // ACCEPTED row should always carry it, but stay fail-closed.
      if (r.teacherUserId) teacherIds.add(r.teacherUserId);
    }
    for (const r of await db
      .select({ teacherId: classrooms.teacherId })
      .from(classroomEnrollments)
      .innerJoin(classrooms, eq(classroomEnrollments.classroomId, classrooms.id))
      .where(and(eq(classroomEnrollments.learnerId, learnerId), isNull(classroomEnrollments.removedAt)))) {
      if (r.teacherId) teacherIds.add(r.teacherId);
    }
    if (teacherIds.size === 0) return { quizzes: [] };

    const quizzes = await db
      .select()
      .from(teacherQuizzes)
      .where(and(inArray(teacherQuizzes.teacherUserId, [...teacherIds]), eq(teacherQuizzes.status, "published")))
      .orderBy(desc(teacherQuizzes.createdAt));
    const ids = quizzes.map((q) => q.id);
    const qCount = new Map<string, number>();
    const latestSubByQuiz = new Map<string, { score: number; maxScore: number; pctCorrect: number; submittedAt: Date | null }>();
    if (ids.length) {
      for (const r of await db.select({ quizId: quizQuestions.quizId }).from(quizQuestions).where(inArray(quizQuestions.quizId, ids)))
        qCount.set(r.quizId, (qCount.get(r.quizId) ?? 0) + 1);
      // ONLY this learner's submissions — never another learner's score.
      const subs = await db
        .select()
        .from(quizSubmissions)
        .where(and(inArray(quizSubmissions.quizId, ids), eq(quizSubmissions.learnerId, learnerId)))
        .orderBy(desc(quizSubmissions.submittedAt));
      for (const s of subs) if (!latestSubByQuiz.has(s.quizId)) latestSubByQuiz.set(s.quizId, s);
    }
    return {
      quizzes: quizzes.map((q) => {
        const sub = latestSubByQuiz.get(q.id);
        return {
          id: q.id,
          title: q.title,
          subject: q.subject,
          description: q.description,
          questionCount: qCount.get(q.id) ?? 0,
          submitted: !!sub,
          score: sub ? sub.score : null,
          maxScore: sub ? sub.maxScore : null,
          pctCorrect: sub ? sub.pctCorrect : null,
          submittedAt: sub?.submittedAt ? sub.submittedAt.toISOString() : null,
        };
      }),
    };
  });

  // ── Learner-facing: take a published quiz (no answer key) + submit ─
  app.get("/api/family/quizzes/:id", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { id } = request.params as { id: string };
    const [quiz] = await db.select().from(teacherQuizzes).where(eq(teacherQuizzes.id, id)).limit(1);
    if (!quiz || quiz.status !== "published") return reply.code(404).send({ error: "Quiz not available" });
    const questions = await db.select().from(quizQuestions).where(eq(quizQuestions.quizId, id)).orderBy(quizQuestions.sortOrder);
    // Strip the answer key for the taker.
    return {
      quiz: { id: quiz.id, title: quiz.title, subject: quiz.subject, description: quiz.description },
      questions: questions.map((q) => ({ id: q.id, type: q.type, prompt: q.prompt, options: q.options, points: q.points })),
    };
  });

  app.post("/api/family/quizzes/:id/submit", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!isUuid(claims.tenantId)) return reply.code(400).send({ error: "tenant-scoped user required" });
    const { id } = request.params as { id: string };
    const [quiz] = await db.select().from(teacherQuizzes).where(eq(teacherQuizzes.id, id)).limit(1);
    if (!quiz || quiz.status !== "published") return reply.code(404).send({ error: "Quiz not available" });
    const body = (request.body || {}) as { learnerId?: string; answers?: { questionId: string; response: string | null }[] };
    // A LEARNER always submits for themselves; staff/parents must name a
    // learnerId. We authorize that pairing below — the client-supplied
    // learnerId is never trusted on its own. The learner's own submission is
    // keyed by the learners-ROW id (sub may be the users.id — pin-login).
    const learnerId =
      body.learnerId && isUuid(body.learnerId)
        ? body.learnerId
        : claims.role === "LEARNER"
          ? await resolveLearnerRowId(db, claims)
          : null;
    if (!learnerId) return reply.code(400).send({ error: "learnerId required" });

    // FERPA: a teacher/caregiver/parent may only record a submission for a
    // learner they are actually linked to (an ACCEPTED learner_teachers row
    // or parent ownership). Without this, any tenant user could write a
    // graded submission — and a mis-attributed audit row — for any learner.
    if (claims.role !== "LEARNER" && claims.role !== "PLATFORM_ADMIN") {
      const allowed =
        (await verifyTeacherAccess(db, claims.tenantId, claims.sub, learnerId)) ||
        (await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId));
      if (!allowed) {
        // The ONE structured denial body (C01 fix round 3, F7): no learner
        // field, a stable code the web transport can carry.
        return sendLearnerReadDenied(reply, { allow: false, reason: "no_relationship" });
      }
    }

    const questions = await db.select().from(quizQuestions).where(eq(quizQuestions.quizId, id));
    const qById = new Map(questions.map((q) => [q.id, q]));
    const answers = body.answers ?? [];

    let score = 0;
    const maxScore = questions.reduce((a, q) => a + (q.points ?? 0), 0);
    const graded: { questionId: string; isCorrect: boolean; pointsEarned: number }[] = [];
    const now = new Date();

    const [submission] = await db
      .insert(quizSubmissions)
      .values({ tenantId: claims.tenantId, quizId: id, learnerId, status: "graded", score: 0, maxScore, pctCorrect: 0, submittedAt: now, gradedAt: now } as any)
      .returning();

    for (const a of answers) {
      const q = qById.get(a.questionId);
      if (!q) continue;
      const { isCorrect, pointsEarned } = gradeQuestion({ type: q.type, correctAnswer: q.correctAnswer, points: q.points ?? 0 }, a.response);
      score += pointsEarned;
      graded.push({ questionId: q.id, isCorrect, pointsEarned });
      await db.insert(quizResponses).values({ tenantId: claims.tenantId, submissionId: submission.id, questionId: q.id, response: a.response ?? null, isCorrect, pointsEarned } as any);
    }

    const pctCorrect = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
    await db.update(quizSubmissions).set({ score, pctCorrect } as any).where(eq(quizSubmissions.id, submission.id));

    await emitFamilyAudit({
      db,
      request,
      eventType: "QUIZ_SUBMITTED",
      tenantId: claims.tenantId,
      learnerId,
      resourceId: submission.id,
      details: { quizId: id, score, maxScore, pctCorrect },
      actor: { userId: claims.sub, role: claims.role },
    });

    return reply.code(201).send({ submissionId: submission.id, score, maxScore, pctCorrect, results: graded });
  });
}
