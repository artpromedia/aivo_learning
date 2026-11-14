import { FastifyInstance } from "fastify";
import { createHash } from "node:crypto";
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
  idempotencyKeys,
  auditEvents,
  appendAudit,
} from "@aivo/db";
import { authenticateRequest, isUuid, verifyTeacherAccess, verifyParentOwnership, resolveLearnerRowId, runScoped, type AuthUser } from "../auth.js";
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

/**
 * Opaque review version. It includes authored question/answer-key data and the
 * persisted responses as well as submission state, so a stale screen cannot
 * award points against a changed question or response. No answer text leaves
 * this server in the token, only a digest.
 */
export function quizSubmissionReviewVersion(submission: any, questions: any[], responses: any[]): string {
  const ordered = (rows: any[]) => [...rows].sort((a, b) => a.id.localeCompare(b.id));
  const payload = {
    submission,
    questions: ordered(questions),
    responses: ordered(responses),
  };
  return `quiz-review-v1:${createHash("sha256").update(JSON.stringify(payload)).digest("hex")}`;
}

function currentQuestionsMatchSubmission(submission: any, questions: any[]): boolean {
  const maxScore = questions.reduce((sum: number, q: any) => sum + q.points, 0);
  return Number.isFinite(maxScore) && maxScore > 0
    && Math.abs(maxScore - submission.maxScore) <= 0.00001
    && questions.every((q: any) => Number.isFinite(q.points) && q.points >= 0
      && new Date(q.createdAt).getTime() <= new Date(submission.submittedAt).getTime());
}

const submissionReviewParams = {
  type: "object",
  required: ["id", "submissionId"],
  properties: {
    id: { type: "string", format: "uuid" },
    submissionId: { type: "string", format: "uuid" },
  },
  additionalProperties: false,
} as const;
const reviewObjectResponse = { type: "object", additionalProperties: true } as const;
const submissionReadSchema = {
  tags: ["Family"], operationId: "getTeacherQuizSubmission",
  summary: "Read an exact submission belonging to the quiz author",
  params: submissionReviewParams,
  response: { 200: reviewObjectResponse, 400: reviewObjectResponse, 401: reviewObjectResponse, 403: reviewObjectResponse, 404: reviewObjectResponse },
} as const;
const submissionReviewSchema = {
  tags: ["Family"], operationId: "reviewTeacherQuizSubmission",
  summary: "Record the teacher's explicit scores for a submitted, ungraded quiz",
  params: submissionReviewParams,
  body: {
    type: "object", required: ["scores"], additionalProperties: false,
    properties: {
      scores: {
        type: "array", maxItems: 1000,
        items: {
          type: "object", required: ["responseId", "pointsEarned"], additionalProperties: false,
          properties: {
            responseId: { type: "string", format: "uuid" },
            pointsEarned: { type: "number", minimum: 0 },
          },
        },
      },
    },
  },
  response: { 200: reviewObjectResponse, 400: reviewObjectResponse, 401: reviewObjectResponse, 403: reviewObjectResponse, 404: reviewObjectResponse, 409: reviewObjectResponse, 412: reviewObjectResponse, 428: reviewObjectResponse },
} as const;

/**
 * Teachers whose published quizzes a learner may take: an ACCEPTED
 * learner_teachers link, or an active enrollment in a classroom they run.
 * The ONE scope for both the learner quiz list and quiz submission, so a
 * learner can never submit to a quiz the list would not have shown them.
 *
 * Read in the caller's tenant context (the seam every family route uses):
 * classroom_enrollments and classrooms are row-level-secured, so on the
 * non-bypassing runtime role an unscoped read returns none of them and the
 * classroom half of this scope would silently vanish — an enrolled learner
 * would be refused their own classroom teacher's quiz. Scoping never widens
 * the answer: a classroom of another tenant stays invisible there.
 */
async function learnerQuizTeacherIds(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  claims: Pick<AuthUser, "tenantId" | "sub" | "role">,
  learnerId: string,
): Promise<Set<string>> {
  return runScoped(db, claims, async (tx) => {
    const teacherIds = new Set<string>();
    for (const r of await tx
      .select({ teacherUserId: learnerTeachers.teacherUserId })
      .from(learnerTeachers)
      .where(and(eq(learnerTeachers.learnerId, learnerId), eq(learnerTeachers.status, "ACCEPTED")))) {
      // teacherUserId is nullable pre-acceptance (email-only invites); an
      // ACCEPTED row should always carry it, but stay fail-closed.
      if (r.teacherUserId) teacherIds.add(r.teacherUserId);
    }
    for (const r of await tx
      .select({ teacherId: classrooms.teacherId })
      .from(classroomEnrollments)
      .innerJoin(classrooms, eq(classroomEnrollments.classroomId, classrooms.id))
      .where(and(eq(classroomEnrollments.learnerId, learnerId), isNull(classroomEnrollments.removedAt)))) {
      if (r.teacherId) teacherIds.add(r.teacherId);
    }
    return teacherIds;
  });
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

  // Exact review is additive: normal learner submissions still use the
  // existing server auto-grader below. These endpoints let the owning teacher
  // inspect any submission and resolve genuine legacy/imported pending rows;
  // they never reopen or overwrite an already graded submission.
  app.get("/api/family/teacher/quizzes/:id/submissions/:submissionId", { schema: submissionReadSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!isTeacher(claims)) return reply.code(403).send({ error: "Teacher access required" });
    if (!isUuid(claims.tenantId)) return reply.code(403).send({ error: "tenant-scoped teacher required" });
    const { id, submissionId } = request.params as { id: string; submissionId: string };
    const [quiz] = await db.select().from(teacherQuizzes).where(and(
      eq(teacherQuizzes.id, id), eq(teacherQuizzes.tenantId, claims.tenantId), eq(teacherQuizzes.teacherUserId, claims.sub),
    )).limit(1);
    if (!quiz) return reply.code(404).send({ error: "Quiz submission not found" });
    const [submission] = await db.select().from(quizSubmissions).where(and(
      eq(quizSubmissions.id, submissionId), eq(quizSubmissions.quizId, id), eq(quizSubmissions.tenantId, claims.tenantId),
    )).limit(1);
    if (!submission) return reply.code(404).send({ error: "Quiz submission not found" });
    if (!(await verifyTeacherAccess(db, claims.tenantId, claims.sub, submission.learnerId)))
      return sendLearnerReadDenied(reply, { allow: false, reason: "no_relationship" });
    const [learner] = await runScoped(db, claims, (tx) => tx.select({ id: learners.id, name: learners.name }).from(learners).where(and(
      eq(learners.id, submission.learnerId), eq(learners.tenantId, claims.tenantId),
    )).limit(1));
    if (!learner) return reply.code(404).send({ error: "Quiz submission not found" });
    const questions = await db.select().from(quizQuestions).where(and(eq(quizQuestions.quizId, id), eq(quizQuestions.tenantId, claims.tenantId))).orderBy(quizQuestions.sortOrder, quizQuestions.id);
    const responses = await db.select().from(quizResponses).where(and(eq(quizResponses.submissionId, submissionId), eq(quizResponses.tenantId, claims.tenantId))).orderBy(quizResponses.id);
    const version = quizSubmissionReviewVersion(submission, questions, responses);
    reply.header("etag", `"${version}"`).header("cache-control", "private, no-store");
    const pending = submission.status === "submitted" && submission.submittedAt !== null && submission.gradedAt === null;
    const compatible = currentQuestionsMatchSubmission(submission, questions);
    return { quiz, learner, submission, questions, responses, version, questionSource: "current_authored_questions", canReview: pending && compatible, reviewBlockedReason: !pending ? "submission_not_pending" : !compatible ? "question_set_changed" : null };
  });

  app.post("/api/family/teacher/quizzes/:id/submissions/:submissionId/review", { schema: submissionReviewSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!isTeacher(claims)) return reply.code(403).send({ error: "Teacher access required" });
    if (!isUuid(claims.tenantId)) return reply.code(403).send({ error: "tenant-scoped teacher required" });
    const { id, submissionId } = request.params as { id: string; submissionId: string };
    const presented = ifMatchToken(request as any);
    if (!presented) return reply.code(428).send({ error: "review_version_required" });
    const rawKey = request.headers["idempotency-key"];
    if (typeof rawKey !== "string" || !/^[A-Za-z0-9._:-]{1,200}$/.test(rawKey))
      return reply.code(400).send({ error: "idempotency_key_required" });
    const { scores } = request.body as { scores: { responseId: string; pointsEarned: number }[] };
    if (new Set(scores.map((s) => s.responseId)).size !== scores.length)
      return reply.code(400).send({ error: "duplicate_response_score" });
    const orderedScores = [...scores].sort((a, b) => a.responseId.localeCompare(b.responseId));
    const requestHash = createHash("sha256").update(JSON.stringify({ version: presented, scores: orderedScores })).digest("hex");
    const route = `teacher-quiz-review:${claims.sub}:${id}:${submissionId}`;

    const outcome = await db.transaction(async (tx: any): Promise<{ status: 200 | 400 | 403 | 404 | 409 | 412; body: Record<string, unknown> }> => {
      const [quiz] = await tx.select().from(teacherQuizzes).where(and(
        eq(teacherQuizzes.id, id), eq(teacherQuizzes.tenantId, claims.tenantId), eq(teacherQuizzes.teacherUserId, claims.sub),
      )).limit(1).for("update");
      if (!quiz) return { status: 404, body: { error: "Quiz submission not found" } };
      const [submission] = await tx.select().from(quizSubmissions).where(and(
        eq(quizSubmissions.id, submissionId), eq(quizSubmissions.quizId, id), eq(quizSubmissions.tenantId, claims.tenantId),
      )).limit(1).for("update");
      if (!submission) return { status: 404, body: { error: "Quiz submission not found" } };
      // Reauthorize BEFORE even replaying a cached receipt. Opening a task or
      // possessing its idempotency key does not preserve a revoked grant.
      if (!(await verifyTeacherAccess(tx, claims.tenantId, claims.sub, submission.learnerId)))
        return { status: 403, body: { error: "Learner access denied", code: "no_relationship" } };
      const [existing] = await tx.select().from(idempotencyKeys).where(and(
        eq(idempotencyKeys.tenantId, claims.tenantId), eq(idempotencyKeys.route, route), eq(idempotencyKeys.idempotencyKey, rawKey),
      )).limit(1);
      if (existing) {
        const saved = existing.responseBody as { requestHash?: string; result?: Record<string, unknown> };
        if (saved.requestHash !== requestHash || !saved.result)
          return { status: 409, body: { error: "idempotency_key_conflict" } };
        return { status: 200, body: { ...saved.result, deduped: true } };
      }
      const questions = await tx.select().from(quizQuestions).where(and(eq(quizQuestions.quizId, id), eq(quizQuestions.tenantId, claims.tenantId))).orderBy(quizQuestions.sortOrder, quizQuestions.id).for("update");
      const responses = await tx.select().from(quizResponses).where(and(eq(quizResponses.submissionId, submissionId), eq(quizResponses.tenantId, claims.tenantId))).orderBy(quizResponses.id).for("update");
      const version = quizSubmissionReviewVersion(submission, questions, responses);
      if (version !== presented) return { status: 412, body: { error: "version_conflict", serverVersion: version } };
      if (submission.status !== "submitted" || submission.submittedAt === null || submission.gradedAt !== null)
        return { status: 409, body: { error: "submission_not_pending" } };
      const qById = new Map<string, any>(questions.map((q: any) => [q.id, q]));
      const scoreByResponse = new Map(orderedScores.map((s) => [s.responseId, s.pointsEarned]));
      if (scores.length !== responses.length || new Set(responses.map((r: any) => r.questionId)).size !== responses.length || responses.some((r: any) => !scoreByResponse.has(r.id) || !qById.has(r.questionId)))
        return { status: 400, body: { error: "scores_must_match_submission_responses" } };
      const maxScore = questions.reduce((sum: number, q: any) => sum + q.points, 0);
      // Pending rows have no immutable question snapshot. Refuse obvious
      // historical drift rather than silently rebase the recorded denominator.
      if (!currentQuestionsMatchSubmission(submission, questions))
        return { status: 409, body: { error: "question_set_changed", detail: "Current authored questions do not match this pending submission." } };
      let score = 0;
      for (const response of responses) {
        const question = qById.get(response.questionId)!;
        const points = scoreByResponse.get(response.id)!;
        if (!Number.isFinite(points) || !Number.isFinite(question.points) || question.points < 0 || points < 0 || points > question.points)
          return { status: 400, body: { error: "points_out_of_range", responseId: response.id, maxPoints: question.points } };
        score += points;
      }
      for (const response of responses) {
        const question = qById.get(response.questionId)!;
        const points = scoreByResponse.get(response.id)!;
        await tx.update(quizResponses).set({ pointsEarned: points, isCorrect: points === question.points }).where(and(eq(quizResponses.id, response.id), eq(quizResponses.submissionId, submissionId), eq(quizResponses.tenantId, claims.tenantId)));
      }
      const pctCorrect = Math.round((score / maxScore) * 100);
      const gradedAt = new Date();
      const [graded] = await tx.update(quizSubmissions).set({ status: "graded", score, maxScore, pctCorrect, gradedAt }).where(and(eq(quizSubmissions.id, submissionId), eq(quizSubmissions.tenantId, claims.tenantId), isNull(quizSubmissions.gradedAt))).returning();
      if (!graded) throw new Error("Quiz submission changed while recording review");
      // The grade, audit chain and retry receipt share the same transaction.
      // A failed audit/receipt rolls the grade back, rather than claiming saved.
      await appendAudit(tx, "audit_events", auditEvents, {
        tenantId: claims.tenantId, userId: claims.sub, onBehalfOfId: null,
        eventType: "GRADE_RECORDED", resourceType: "quiz_submission", resourceId: submissionId,
        details: { learnerId: submission.learnerId, callerRole: claims.role, quizId: id, score, maxScore, pctCorrect, scoredResponseCount: responses.length },
        ipAddress: request.ip ?? null, userAgent: request.headers["user-agent"] ?? null,
      });
      const gradedResponses = await tx.select().from(quizResponses).where(and(eq(quizResponses.submissionId, submissionId), eq(quizResponses.tenantId, claims.tenantId))).orderBy(quizResponses.id);
      const result = { submission: graded, version: quizSubmissionReviewVersion(graded, questions, gradedResponses), deduped: false };
      await tx.insert(idempotencyKeys).values({ tenantId: claims.tenantId, route, idempotencyKey: rawKey, responseBody: { requestHash, result }, responseStatus: 200, expiresAt: new Date(gradedAt.getTime() + 24 * 60 * 60 * 1000) });
      return { status: 200, body: result };
    });
    reply.header("cache-control", "private, no-store");
    return reply.code(outcome.status).send(outcome.body);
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

    const teacherIds = await learnerQuizTeacherIds(db, claims, learnerId);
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
    // A LEARNER always submits for themselves: the learner id comes from the
    // token (learners-ROW id; sub may be the users.id — pin-login), never from
    // the body. A body learnerId is at most an echo of the learner's own id
    // (the learners-row id, or their own users.id — the pin-login `sub`);
    // one naming anyone else is refused outright, and never becomes the
    // learner the submission is recorded for.
    // Staff/parents must name a learnerId, authorized below.
    let learnerId: string | null;
    if (claims.role === "LEARNER") {
      learnerId = await resolveLearnerRowId(db, claims);
      if (!learnerId) return reply.code(400).send({ error: "learnerId required" });
      if (body.learnerId !== undefined && body.learnerId !== null && body.learnerId !== learnerId) {
        // Read in the caller's tenant context: on the row-level-secured
        // runtime role an unscoped learners read returns nothing, which would
        // refuse the learner's own users.id. A failed read is a refusal.
        const ownLearnerId = learnerId;
        const [self] = await runScoped(db, claims, (tx) =>
          tx.select({ userId: learners.userId }).from(learners).where(eq(learners.id, ownLearnerId)).limit(1),
        ).catch(() => []);
        if (typeof body.learnerId !== "string" || !self || self.userId !== body.learnerId) {
          return sendLearnerReadDenied(reply, { allow: false, reason: "no_relationship" });
        }
      }
    } else {
      learnerId = body.learnerId && isUuid(body.learnerId) ? body.learnerId : null;
      if (!learnerId) return reply.code(400).send({ error: "learnerId required" });
    }

    // The relationship guard applies to the LEARNER too: the quiz must be one
    // this learner can actually be assigned — its author holds an ACCEPTED
    // link to the learner or runs a classroom they are enrolled in (the same
    // scope as the learner quiz list). A published quiz id alone is never
    // authorization to submit to it.
    if (claims.role !== "PLATFORM_ADMIN") {
      const authors = await learnerQuizTeacherIds(db, claims, learnerId);
      if (!authors.has(quiz.teacherUserId)) {
        return sendLearnerReadDenied(reply, { allow: false, reason: "no_relationship" });
      }
    }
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
