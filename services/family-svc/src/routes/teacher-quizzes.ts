import { activeClassEnrollment } from "../lib/active-class-enrollment.js";
import { FastifyInstance } from "fastify";
import { createHash } from "node:crypto";
import { eq, and, inArray, desc, isNull, sql } from "drizzle-orm";
import {
  teacherQuizzes,
  quizQuestions,
  quizSubmissions,
  quizResponses,
  learners,
  learnerTeachers,
  classrooms,
  classroomEnrollments,
  schools,
  idempotencyKeys,
  auditEvents,
  appendAudit,
} from "@aivo/db";
import { authenticateRequest, isUuid, verifyTeacherAccess, verifyParentOwnership, resolveLearnerRowId, runScoped, type AuthUser } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { sendLearnerReadDenied } from "../lib/learner-read-access.js";
import { getLearnerQuizzesSchema, getTeacherQuizImpactSchema } from "./schemas.js";

const QUESTION_TYPES = new Set(["multiple_choice", "true_false", "short_answer"]);
const TRUE_FALSE_KEYS = new Set(["true", "false"]);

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
 * The ONE refusal for every learner-facing quiz outcome that depends on the
 * quiz itself (malformed id, unknown, unpublished, or not assigned to the
 * acting learner). Another tenant alone is not a refusal (owner decision
 * 2026-11-15); another tenant's quiz that is not assigned still is.
 * Kept module-private and frozen; resolveQuizActor copies it per refusal.
 */
const QUIZ_NOT_AVAILABLE = Object.freeze({ status: 404 as const, body: Object.freeze({ error: "Quiz not available" }) });

/**
 * Teachers whose published quizzes a learner may take: an ACCEPTED
 * learner_teachers link, or an active enrollment in a classroom they run.
 * The ONE scope for both the learner quiz list and quiz submission, so a
 * learner can never submit to a quiz the list would not have shown them.
 * It is the whole authorization for a quiz (learnerAvailableQuiz carries no
 * tenant term), so nothing may be added to it lightly.
 *
 * The link half is not tenant-bound: a family parent may invite a teacher
 * whose account is in another tenant, the link row is written in the
 * LEARNER's tenant, and that accepted link is what assigns the teacher's
 * quizzes (owner decision 2026-11-15). Only ACCEPTED counts: a pending,
 * revoked, declined, expired or suspended link assigns nothing.
 *
 * Read in the caller's tenant context (the seam every family route uses):
 * classroom_enrollments and classrooms are row-level-secured, so on the
 * non-bypassing runtime role an unscoped read returns none of them and the
 * classroom half of this scope would silently vanish — an enrolled learner
 * would be refused their own classroom teacher's quiz. The classroom half
 * stays bound to the caller's tenant: row-level security shows the runtime
 * role only classrooms of schools of that tenant, and the same condition is
 * written out here (schools.tenant_id) so a role that bypasses row-level
 * security answers the same and an enrollment row in another tenant's
 * classroom never assigns that teacher's quizzes.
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
      .innerJoin(schools, eq(classrooms.schoolId, schools.id))
      .innerJoin(learners, eq(learners.id, classroomEnrollments.learnerId))
      .where(and(eq(classroomEnrollments.learnerId, learnerId), activeClassEnrollment(), eq(schools.tenantId, claims.tenantId)))) {
      if (r.teacherId) teacherIds.add(r.teacherId);
    }
    return teacherIds;
  });
}

/**
 * Whether the acting learner's row exists in the caller's tenant. `learners`
 * is row-level-secured, so the read runs in the caller's tenant context; a
 * failed read is "no". resolveQuizActor refuses on it before it reads the
 * quiz, and the learner quiz list returns nothing on it.
 */
async function learnerInCallerTenant(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  claims: Pick<AuthUser, "tenantId" | "sub" | "role">,
  learnerId: string,
): Promise<boolean> {
  const rows = await runScoped(db, claims, (tx) =>
    tx
      .select({ id: learners.id })
      .from(learners)
      .where(and(eq(learners.id, learnerId), eq(learners.tenantId, claims.tenantId)))
      .limit(1),
  ).catch(() => []);
  return rows.length > 0;
}

/**
 * The quizzes available to a learner whose teachers are `teacherIds`
 * (learnerQuizTeacherIds): published and authored by one of those teachers.
 * The ONE condition the learner quiz list selects by and resolveQuizActor
 * (take, submit, own-submission read) admits by, so the list never shows a
 * quiz the take refuses and the take never opens one the list would not
 * show. The staging quiz fixture reports through it too
 * (quizAvailableToLearner).
 *
 * There is no tenant term (owner decision 2026-11-15, "through the accepted
 * link"). The quiz builder stamps the AUTHOR's tenant on a quiz and an
 * ACCEPTED link can cross tenants, so the quiz of a linked teacher is often
 * in another tenant than the learner; the accepted relationship is the
 * authorization, and the tenant of the teacher's account is not part of it.
 * A quiz of any tenant whose author is not in `teacherIds` is not selected.
 * Callers must pass a non-empty set.
 */
export function learnerAvailableQuiz(teacherIds: ReadonlySet<string>) {
  return and(eq(teacherQuizzes.status, "published"), inArray(teacherQuizzes.teacherUserId, [...teacherIds]));
}

/**
 * Whether learner `learner` is listed quiz `quizId` and can open it: the
 * list's and the take's own reads (the learner's row in their tenant, their
 * teachers, learnerAvailableQuiz), for a learner session of the learner's
 * own tenant. The staging quiz fixture reports this for the rows it
 * converged; it grants nothing and no product route calls it.
 */
export async function quizAvailableToLearner(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  learner: { id: string; tenantId: string },
  quizId: string,
): Promise<boolean> {
  if (!isUuid(learner.tenantId) || !isUuid(learner.id) || !isUuid(quizId)) return false;
  const asLearner = { tenantId: learner.tenantId, sub: learner.id, role: "LEARNER" };
  if (!(await learnerInCallerTenant(db, asLearner, learner.id))) return false;
  const teacherIds = await learnerQuizTeacherIds(db, asLearner, learner.id);
  if (teacherIds.size === 0) return false;
  const [quiz] = await db
    .select({ id: teacherQuizzes.id })
    .from(teacherQuizzes)
    .where(and(eq(teacherQuizzes.id, quizId), learnerAvailableQuiz(teacherIds)))
    .limit(1);
  return Boolean(quiz);
}

const quizIdParams = { type: "object", required: ["id"], properties: { id: { type: "string", format: "uuid" } }, additionalProperties: false } as const;
const quizQuestionParams = { type: "object", required: ["quizId", "id"], properties: { quizId: { type: "string", format: "uuid" }, id: { type: "string", format: "uuid" } }, additionalProperties: false } as const;
const quizOnlyParams = { type: "object", required: ["quizId"], properties: { quizId: { type: "string", format: "uuid" } }, additionalProperties: false } as const;
const builderResponses = { 200: reviewObjectResponse, 201: reviewObjectResponse, 400: reviewObjectResponse, 401: reviewObjectResponse, 403: reviewObjectResponse, 404: reviewObjectResponse, 409: reviewObjectResponse, 412: reviewObjectResponse } as const;
const questionBodySchema = {
  type: "object", additionalProperties: true,
  properties: {
    type: { type: "string", enum: ["multiple_choice", "true_false", "short_answer"] },
    prompt: { type: "string", maxLength: 4000 },
    options: { type: "array", items: { type: "string" }, maxItems: 50 },
    correctAnswer: { type: "string" },
    points: { type: "number" },
    sortOrder: { type: "integer", minimum: 0 },
  },
} as const;
const createQuestionSchema = { tags: ["Family"], operationId: "createTeacherQuizQuestion", summary: "Author a question (B15)", params: quizIdParams, body: questionBodySchema, response: builderResponses } as const;
const patchQuestionSchema = { tags: ["Family"], operationId: "updateTeacherQuizQuestion", summary: "Edit an authored question; immutable once it has responses (B15)", params: quizQuestionParams, body: questionBodySchema, response: builderResponses } as const;
const reorderQuestionsSchema = { tags: ["Family"], operationId: "reorderTeacherQuizQuestions", summary: "Reorder questions with a complete unique permutation (B15)", params: quizOnlyParams, body: { type: "object", required: ["order"], additionalProperties: false, properties: { order: { type: "array", items: { type: "string", format: "uuid" }, maxItems: 500 } } }, response: builderResponses } as const;
const duplicateQuestionSchema = { tags: ["Family"], operationId: "duplicateTeacherQuizQuestion", summary: "Duplicate a question after its source (B15)", params: quizQuestionParams, response: builderResponses } as const;
const deleteQuestionSchema = { tags: ["Family"], operationId: "deleteTeacherQuizQuestion", summary: "Delete a question that has no recorded responses (B15)", params: quizQuestionParams, response: builderResponses } as const;
const takeQuizSchema = { tags: ["Family"], operationId: "getQuizForTaking", summary: "Learner-safe quiz view for an assigned learner (B01)", params: quizIdParams, querystring: { type: "object", additionalProperties: true, properties: { learnerId: { type: "string" } } }, response: builderResponses } as const;
const ownSubmissionSchema = { tags: ["Family"], operationId: "getOwnQuizSubmission", summary: "The acting learner's own submission (B01)", params: { type: "object", required: ["id", "submissionId"], properties: { id: { type: "string", format: "uuid" }, submissionId: { type: "string", format: "uuid" } }, additionalProperties: false }, querystring: { type: "object", additionalProperties: true, properties: { learnerId: { type: "string" } } }, response: builderResponses } as const;
const submitQuizSchema = { tags: ["Family"], operationId: "submitQuiz", summary: "Submit a quiz for the authenticated learner (B01/B02)", params: quizIdParams, body: { type: "object", additionalProperties: true, properties: { learnerId: { type: "string" }, quizVersion: { type: "string" }, answers: { type: "array", maxItems: 1000, items: { type: "object", additionalProperties: true } } } }, response: builderResponses } as const;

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
  //
  // B15 — the complete builder contract: create, PATCH (edit), reorder,
  // duplicate and delete, all author + tenant scoped, all guarded by the
  // quiz version (If-Match = the quiz's updatedAt token; every question
  // mutation bumps it, so an in-flight take sees `quiz_version_changed`).
  // Published-attempt snapshots are immutable: a question that already has
  // recorded responses cannot be edited or deleted (409
  // question_has_submissions) — the teacher duplicates it instead, so every
  // historical submission keeps the exact question it was graded against.

  const MAX_QUESTIONS_PER_QUIZ = 500;
  const MAX_POINTS = 1000;

  type QuestionDraft = { type: string; prompt: string; options: string[]; correctAnswer: string; points: number };

  /** Validate an authored question body (create or full/partial edit). */
  function validateQuestionDraft(input: Record<string, unknown>, current?: QuestionDraft): { ok: true; draft: QuestionDraft } | { ok: false; error: string; detail?: string } {
    const type = input.type !== undefined ? input.type : current?.type;
    if (typeof type !== "string" || !QUESTION_TYPES.has(type)) return { ok: false, error: "type_invalid", detail: "type must be multiple_choice | true_false | short_answer" };
    const prompt = input.prompt !== undefined ? input.prompt : current?.prompt;
    if (typeof prompt !== "string" || !prompt.trim()) return { ok: false, error: "prompt_required" };
    if (prompt.length > 4000) return { ok: false, error: "prompt_too_long" };
    const rawOptions = input.options !== undefined ? input.options : current?.options ?? [];
    if (!Array.isArray(rawOptions) || rawOptions.some((o) => typeof o !== "string")) return { ok: false, error: "options_invalid", detail: "options must be an array of strings" };
    const options = (rawOptions as string[]).map((o) => o.trim()).filter(Boolean);
    const correctRaw = input.correctAnswer !== undefined ? input.correctAnswer : current?.correctAnswer;
    if (correctRaw === undefined || correctRaw === null || !String(correctRaw).trim()) return { ok: false, error: "correctAnswer_required" };
    const correctAnswer = String(correctRaw).trim();
    const pointsRaw = input.points !== undefined ? input.points : current?.points ?? 1;
    if (typeof pointsRaw !== "number" || !Number.isFinite(pointsRaw) || pointsRaw <= 0 || pointsRaw > MAX_POINTS) return { ok: false, error: "points_invalid", detail: `points must be a number in (0, ${MAX_POINTS}]` };
    if (type === "multiple_choice") {
      if (options.length < 2) return { ok: false, error: "options_invalid", detail: "multiple_choice needs at least two options" };
      if (new Set(options.map(normalize)).size !== options.length) return { ok: false, error: "options_invalid", detail: "options must be unique" };
      if (!options.map(normalize).includes(normalize(correctAnswer))) return { ok: false, error: "correctAnswer_not_an_option" };
    }
    if (type === "true_false" && !TRUE_FALSE_KEYS.has(normalize(correctAnswer))) return { ok: false, error: "correctAnswer_invalid", detail: "true_false key must be true or false" };
    return { ok: true, draft: { type, prompt: prompt.trim(), options: type === "multiple_choice" ? options : [], correctAnswer, points: pointsRaw } };
  }

  /** The author's quiz row, locked for the mutation, or the denial. */
  async function lockAuthoredQuiz(tx: any, claims: { sub: string; tenantId: string }, quizId: string): Promise<{ quiz: typeof teacherQuizzes.$inferSelect } | { status: 404; body: Record<string, unknown> }> {
    if (!isUuid(quizId)) return { status: 404, body: { error: "Quiz not found" } };
    const [quiz] = await tx.select().from(teacherQuizzes).where(and(eq(teacherQuizzes.id, quizId), eq(teacherQuizzes.tenantId, claims.tenantId), eq(teacherQuizzes.teacherUserId, claims.sub))).limit(1).for("update");
    if (!quiz) return { status: 404, body: { error: "Quiz not found" } };
    return { quiz };
  }

  function versionGuard(request: any, quiz: { updatedAt: Date | string }): Record<string, unknown> | null {
    const presented = ifMatchToken(request);
    if (presented !== null && presented !== versionOf(quiz.updatedAt)) {
      return { error: "version_conflict", serverUpdatedAt: versionOf(quiz.updatedAt), version: versionOf(quiz.updatedAt) };
    }
    return null;
  }

  async function questionHasSubmissions(tx: any, questionId: string): Promise<number> {
    const rows = await tx.select({ id: quizResponses.id }).from(quizResponses).where(eq(quizResponses.questionId, questionId)).limit(1);
    return rows.length;
  }

  async function bumpQuizVersion(tx: any, quizId: string): Promise<string> {
    // A monotonic bump: never earlier than the current token (clock skew).
    const [row] = await tx.update(teacherQuizzes).set({ updatedAt: sql`GREATEST(now(), ${teacherQuizzes.updatedAt} + interval '1 millisecond')` }).where(eq(teacherQuizzes.id, quizId)).returning({ updatedAt: teacherQuizzes.updatedAt });
    return versionOf(row.updatedAt);
  }

  async function authoredQuestions(tx: any, claims: { tenantId: string }, quizId: string) {
    return tx.select().from(quizQuestions).where(and(eq(quizQuestions.quizId, quizId), eq(quizQuestions.tenantId, claims.tenantId))).orderBy(quizQuestions.sortOrder, quizQuestions.id);
  }

  const teacherGate = (claims: { role: string; tenantId: string }, reply: any): boolean => {
    if (!isTeacher(claims)) { reply.code(403).send({ error: "Teacher access required" }); return false; }
    if (!isUuid(claims.tenantId)) { reply.code(403).send({ error: "tenant-scoped teacher required" }); return false; }
    return true;
  };

  app.post("/api/family/teacher/quizzes/:id/questions", { schema: createQuestionSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!teacherGate(claims, reply)) return;
    const { id } = request.params as { id: string };
    const body = (request.body || {}) as Record<string, unknown>;
    const validated = validateQuestionDraft(body);
    if (!validated.ok) return reply.code(400).send({ error: validated.error, ...(validated.detail ? { detail: validated.detail } : {}) });
    const outcome = await db.transaction(async (tx: any) => {
      const locked = await lockAuthoredQuiz(tx, claims, id);
      if ("status" in locked) return locked;
      const conflict = versionGuard(request, locked.quiz);
      if (conflict) return { status: 412 as const, body: conflict };
      const existing = await authoredQuestions(tx, claims, id);
      if (existing.length >= MAX_QUESTIONS_PER_QUIZ) return { status: 409 as const, body: { error: "quiz_question_limit" } };
      const maxOrder = existing.reduce((m: number, q: any) => Math.max(m, q.sortOrder ?? 0), -1);
      const requestedOrder = typeof body.sortOrder === "number" && Number.isInteger(body.sortOrder) && body.sortOrder >= 0 ? body.sortOrder : null;
      const [question] = await tx.insert(quizQuestions).values({
        tenantId: claims.tenantId, quizId: id, ...validated.draft, sortOrder: requestedOrder ?? maxOrder + 1,
      } as any).returning();
      const version = await bumpQuizVersion(tx, id);
      await emitFamilyAudit({ db: tx, request, eventType: "QUIZ_QUESTION_CREATED", tenantId: claims.tenantId, learnerId: "", resourceId: id, details: { questionId: question.id, type: question.type }, actor: { userId: claims.sub, role: claims.role } });
      return { status: 201 as const, body: { question, version } };
    });
    return reply.code(outcome.status).send(outcome.body);
  });

  app.patch("/api/family/teacher/quizzes/:quizId/questions/:id", { schema: patchQuestionSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!teacherGate(claims, reply)) return;
    const { quizId, id } = request.params as { quizId: string; id: string };
    const body = (request.body || {}) as Record<string, unknown>;
    const editable = ["type", "prompt", "options", "correctAnswer", "points"] as const;
    const changed = editable.filter((k) => body[k] !== undefined);
    if (changed.length === 0) return reply.code(400).send({ error: "no_editable_fields", detail: `one of ${editable.join(", ")} is required` });
    const outcome = await db.transaction(async (tx: any) => {
      const locked = await lockAuthoredQuiz(tx, claims, quizId);
      if ("status" in locked) return locked;
      const conflict = versionGuard(request, locked.quiz);
      if (conflict) return { status: 412 as const, body: conflict };
      if (!isUuid(id)) return { status: 404 as const, body: { error: "Question not found" } };
      const [current] = await tx.select().from(quizQuestions).where(and(eq(quizQuestions.id, id), eq(quizQuestions.quizId, quizId), eq(quizQuestions.tenantId, claims.tenantId))).limit(1).for("update");
      if (!current) return { status: 404 as const, body: { error: "Question not found" } };
      if (await questionHasSubmissions(tx, current.id)) {
        return { status: 409 as const, body: { error: "question_has_submissions", detail: "This question has recorded learner responses and is immutable; duplicate it to author a changed version.", recovery: "duplicate" } };
      }
      const validated = validateQuestionDraft(body, { type: current.type, prompt: current.prompt, options: Array.isArray(current.options) ? (current.options as string[]) : [], correctAnswer: current.correctAnswer, points: current.points });
      if (!validated.ok) return { status: 400 as const, body: { error: validated.error, ...(validated.detail ? { detail: validated.detail } : {}) } };
      const [question] = await tx.update(quizQuestions).set({ ...validated.draft } as any).where(eq(quizQuestions.id, current.id)).returning();
      const version = await bumpQuizVersion(tx, quizId);
      // Field NAMES only — prompt/answer text never lands in the audit trail.
      await emitFamilyAudit({ db: tx, request, eventType: "QUIZ_QUESTION_UPDATED", tenantId: claims.tenantId, learnerId: "", resourceId: quizId, details: { questionId: current.id, changed }, actor: { userId: claims.sub, role: claims.role } });
      return { status: 200 as const, body: { question, version } };
    });
    return reply.code(outcome.status).send(outcome.body);
  });

  app.post("/api/family/teacher/quizzes/:quizId/questions/reorder", { schema: reorderQuestionsSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!teacherGate(claims, reply)) return;
    const { quizId } = request.params as { quizId: string };
    const body = (request.body || {}) as { order?: unknown };
    if (!Array.isArray(body.order) || body.order.some((v) => !isUuid(v))) return reply.code(400).send({ error: "order_invalid", detail: "order must be an array of question ids" });
    const order = body.order as string[];
    if (new Set(order).size !== order.length) return reply.code(400).send({ error: "order_invalid", detail: "order contains a duplicate question id" });
    const outcome = await db.transaction(async (tx: any) => {
      const locked = await lockAuthoredQuiz(tx, claims, quizId);
      if ("status" in locked) return locked;
      const conflict = versionGuard(request, locked.quiz);
      if (conflict) return { status: 412 as const, body: conflict };
      const existing = await authoredQuestions(tx, claims, quizId);
      const ids = new Set(existing.map((q: any) => q.id as string));
      // A complete permutation of THIS quiz's questions — nothing missing,
      // nothing foreign — so the resulting ordering is valid and unique.
      if (order.length !== ids.size || order.some((qid) => !ids.has(qid))) {
        return { status: 400 as const, body: { error: "order_incomplete", detail: "order must list every question of this quiz exactly once", expected: ids.size, received: order.length } };
      }
      for (let i = 0; i < order.length; i += 1) {
        await tx.update(quizQuestions).set({ sortOrder: i }).where(and(eq(quizQuestions.id, order[i]), eq(quizQuestions.quizId, quizId)));
      }
      const version = await bumpQuizVersion(tx, quizId);
      await emitFamilyAudit({ db: tx, request, eventType: "QUIZ_QUESTIONS_REORDERED", tenantId: claims.tenantId, learnerId: "", resourceId: quizId, details: { questionCount: order.length }, actor: { userId: claims.sub, role: claims.role } });
      const questions = await authoredQuestions(tx, claims, quizId);
      return { status: 200 as const, body: { questions, version } };
    });
    return reply.code(outcome.status).send(outcome.body);
  });

  app.post("/api/family/teacher/quizzes/:quizId/questions/:id/duplicate", { schema: duplicateQuestionSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!teacherGate(claims, reply)) return;
    const { quizId, id } = request.params as { quizId: string; id: string };
    const rawKey = request.headers["idempotency-key"];
    if (rawKey !== undefined && (typeof rawKey !== "string" || !/^[A-Za-z0-9._:-]{1,200}$/.test(rawKey))) return reply.code(400).send({ error: "idempotency_key_invalid" });
    const route = `teacher-quiz-question-duplicate:${claims.sub}:${quizId}:${id}`;
    const outcome = await db.transaction(async (tx: any) => {
      const locked = await lockAuthoredQuiz(tx, claims, quizId);
      if ("status" in locked) return locked;
      const conflict = versionGuard(request, locked.quiz);
      if (conflict) return { status: 412 as const, body: conflict };
      if (typeof rawKey === "string") {
        const [existing] = await tx.select().from(idempotencyKeys).where(and(eq(idempotencyKeys.tenantId, claims.tenantId), eq(idempotencyKeys.route, route), eq(idempotencyKeys.idempotencyKey, rawKey))).limit(1);
        if (existing) return { status: 200 as const, body: { ...(existing.responseBody as Record<string, unknown>), deduped: true } };
      }
      if (!isUuid(id)) return { status: 404 as const, body: { error: "Question not found" } };
      const [source] = await tx.select().from(quizQuestions).where(and(eq(quizQuestions.id, id), eq(quizQuestions.quizId, quizId), eq(quizQuestions.tenantId, claims.tenantId))).limit(1);
      if (!source) return { status: 404 as const, body: { error: "Question not found" } };
      const existing = await authoredQuestions(tx, claims, quizId);
      if (existing.length >= MAX_QUESTIONS_PER_QUIZ) return { status: 409 as const, body: { error: "quiz_question_limit" } };
      // Insert directly after the source: shift later questions down one.
      for (const q of existing as any[]) {
        if (q.sortOrder > source.sortOrder) await tx.update(quizQuestions).set({ sortOrder: q.sortOrder + 1 }).where(eq(quizQuestions.id, q.id));
      }
      const [question] = await tx.insert(quizQuestions).values({
        tenantId: claims.tenantId, quizId, type: source.type, prompt: source.prompt, options: source.options ?? [], correctAnswer: source.correctAnswer, points: source.points, sortOrder: source.sortOrder + 1,
      } as any).returning();
      const version = await bumpQuizVersion(tx, quizId);
      await emitFamilyAudit({ db: tx, request, eventType: "QUIZ_QUESTION_DUPLICATED", tenantId: claims.tenantId, learnerId: "", resourceId: quizId, details: { sourceQuestionId: source.id, questionId: question.id }, actor: { userId: claims.sub, role: claims.role } });
      const result = { question, sourceQuestionId: source.id, version, deduped: false };
      if (typeof rawKey === "string") {
        await tx.insert(idempotencyKeys).values({ tenantId: claims.tenantId, route, idempotencyKey: rawKey, responseBody: result, responseStatus: 201, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) });
      }
      return { status: 201 as const, body: result };
    });
    return reply.code(outcome.status).send(outcome.body);
  });

  app.delete("/api/family/teacher/quizzes/:quizId/questions/:id", { schema: deleteQuestionSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!teacherGate(claims, reply)) return;
    const { quizId, id } = request.params as { quizId: string; id: string };
    const outcome = await db.transaction(async (tx: any) => {
      const locked = await lockAuthoredQuiz(tx, claims, quizId);
      if ("status" in locked) return locked;
      const conflict = versionGuard(request, locked.quiz);
      if (conflict) return { status: 412 as const, body: conflict };
      if (!isUuid(id)) return { status: 404 as const, body: { error: "Question not found" } };
      const [current] = await tx.select().from(quizQuestions).where(and(eq(quizQuestions.id, id), eq(quizQuestions.quizId, quizId), eq(quizQuestions.tenantId, claims.tenantId))).limit(1).for("update");
      if (!current) return { status: 404 as const, body: { error: "Question not found" } };
      if (await questionHasSubmissions(tx, current.id)) {
        return { status: 409 as const, body: { error: "question_has_submissions", detail: "This question has recorded learner responses; historical submissions are immutable. Archive the quiz instead.", recovery: "archive_quiz" } };
      }
      await tx.delete(quizQuestions).where(eq(quizQuestions.id, current.id));
      const version = await bumpQuizVersion(tx, quizId);
      await emitFamilyAudit({ db: tx, request, eventType: "QUIZ_QUESTION_DELETED", tenantId: claims.tenantId, learnerId: "", resourceId: quizId, details: { questionId: current.id }, actor: { userId: claims.sub, role: claims.role } });
      return { status: 200 as const, body: { deleted: true, version } };
    });
    return reply.code(outcome.status).send(outcome.body);
  });

  // Teacher: results across submissions.
  app.get("/api/family/teacher/quizzes/:id/results", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!isTeacher(claims)) return reply.code(403).send({ error: "Teacher access required" });
    if (!isUuid(claims.tenantId)) return reply.code(403).send({ error: "tenant-scoped teacher required" });
    const { id } = request.params as { id: string };
    // B01: author AND tenant scoped — a quiz id from another tenant 404s.
    const [quiz] = await db.select({ id: teacherQuizzes.id }).from(teacherQuizzes).where(and(eq(teacherQuizzes.id, id), eq(teacherQuizzes.tenantId, claims.tenantId), eq(teacherQuizzes.teacherUserId, claims.sub))).limit(1);
    if (!quiz) return reply.code(404).send({ error: "Quiz not found" });
    // A submission is stored under the LEARNER's tenant. Submissions of the
    // author's own tenant are listed as before; one stored under another
    // tenant (a learner linked across tenants) is listed only while the
    // author holds a live link to that learner, decided now, per learner.
    const allSubs = await db.select().from(quizSubmissions).where(eq(quizSubmissions.quizId, id)).orderBy(desc(quizSubmissions.submittedAt));
    const linkedElsewhere = new Map<string, boolean>();
    for (const s of allSubs) {
      if (s.tenantId === claims.tenantId || linkedElsewhere.has(s.learnerId)) continue;
      linkedElsewhere.set(s.learnerId, await verifyTeacherAccess(db, claims.tenantId, claims.sub, s.learnerId));
    }
    const subs = allSubs.filter((s) => s.tenantId === claims.tenantId || linkedElsewhere.get(s.learnerId) === true);
    const learnerIds = Array.from(new Set(subs.map((s) => s.learnerId)));
    const nameById = new Map<string, string>();
    // `learners` is row-level-secured: read in the caller's context, where the
    // tenant policy shows the author's own tenant and the collaboration policy
    // shows a learner the author holds an ACCEPTED link to. A failed read
    // leaves the neutral "Learner".
    const named = learnerIds.length
      ? await runScoped(db, claims, (tx) => tx.select({ id: learners.id, name: learners.name }).from(learners).where(inArray(learners.id, learnerIds))).catch(() => [])
      : [];
    for (const l of named) nameById.set(l.id, (l.name ?? "Learner").replace(/\s*\([^)]*\)\s*$/, "").trim());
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
    // The quiz is the caller's own (author and tenant, above). The submission
    // is stored under the LEARNER's tenant, which for a learner linked across
    // tenants is not the author's, so it is found by quiz and id.
    const [submission] = await db.select().from(quizSubmissions).where(and(
      eq(quizSubmissions.id, submissionId), eq(quizSubmissions.quizId, id),
    )).limit(1);
    if (!submission) return reply.code(404).send({ error: "Quiz submission not found" });
    // The live link to THIS learner, decided at read time, is what lets the
    // author read it. Without one, a submission of the author's own tenant is
    // refused as before (403); one stored under another tenant is the 404 of
    // an unknown submission, so it is never confirmed to exist.
    if (!(await verifyTeacherAccess(db, claims.tenantId, claims.sub, submission.learnerId))) {
      if (submission.tenantId !== claims.tenantId) return reply.code(404).send({ error: "Quiz submission not found" });
      return sendLearnerReadDenied(reply, { allow: false, reason: "no_relationship" });
    }
    const [learner] = await runScoped(db, claims, (tx) => tx.select({ id: learners.id, name: learners.name }).from(learners).where(and(
      eq(learners.id, submission.learnerId), eq(learners.tenantId, submission.tenantId),
    )).limit(1));
    if (!learner) return reply.code(404).send({ error: "Quiz submission not found" });
    const questions = await db.select().from(quizQuestions).where(and(eq(quizQuestions.quizId, id), eq(quizQuestions.tenantId, quiz.tenantId))).orderBy(quizQuestions.sortOrder, quizQuestions.id);
    const responses = await db.select().from(quizResponses).where(and(eq(quizResponses.submissionId, submissionId), eq(quizResponses.tenantId, submission.tenantId))).orderBy(quizResponses.id);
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
      // Found by quiz and id: the submission is stored under the LEARNER's
      // tenant (see the read above).
      const [submission] = await tx.select().from(quizSubmissions).where(and(
        eq(quizSubmissions.id, submissionId), eq(quizSubmissions.quizId, id),
      )).limit(1).for("update");
      if (!submission) return { status: 404, body: { error: "Quiz submission not found" } };
      // Reauthorize BEFORE even replaying a cached receipt. Opening a task or
      // possessing its idempotency key does not preserve a revoked grant.
      // Without a live link: 403 inside the author's tenant as before, the
      // 404 of an unknown submission for one stored under another tenant.
      if (!(await verifyTeacherAccess(tx, claims.tenantId, claims.sub, submission.learnerId))) {
        if (submission.tenantId !== claims.tenantId) return { status: 404, body: { error: "Quiz submission not found" } };
        return { status: 403, body: { error: "Learner access denied", code: "no_relationship" } };
      }
      // The learner's rows keep the tenant they were stored under.
      const learnerTenantId = submission.tenantId as string;
      const [existing] = await tx.select().from(idempotencyKeys).where(and(
        eq(idempotencyKeys.tenantId, claims.tenantId), eq(idempotencyKeys.route, route), eq(idempotencyKeys.idempotencyKey, rawKey),
      )).limit(1);
      if (existing) {
        const saved = existing.responseBody as { requestHash?: string; result?: Record<string, unknown> };
        if (saved.requestHash !== requestHash || !saved.result)
          return { status: 409, body: { error: "idempotency_key_conflict" } };
        return { status: 200, body: { ...saved.result, deduped: true } };
      }
      const questions = await tx.select().from(quizQuestions).where(and(eq(quizQuestions.quizId, id), eq(quizQuestions.tenantId, quiz.tenantId))).orderBy(quizQuestions.sortOrder, quizQuestions.id).for("update");
      const responses = await tx.select().from(quizResponses).where(and(eq(quizResponses.submissionId, submissionId), eq(quizResponses.tenantId, learnerTenantId))).orderBy(quizResponses.id).for("update");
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
        await tx.update(quizResponses).set({ pointsEarned: points, isCorrect: points === question.points }).where(and(eq(quizResponses.id, response.id), eq(quizResponses.submissionId, submissionId), eq(quizResponses.tenantId, learnerTenantId)));
      }
      const pctCorrect = Math.round((score / maxScore) * 100);
      const gradedAt = new Date();
      const [graded] = await tx.update(quizSubmissions).set({ status: "graded", score, maxScore, pctCorrect, gradedAt }).where(and(eq(quizSubmissions.id, submissionId), eq(quizSubmissions.tenantId, learnerTenantId), isNull(quizSubmissions.gradedAt))).returning();
      if (!graded) throw new Error("Quiz submission changed while recording review");
      // The grade, audit chain and retry receipt share the same transaction.
      // A failed audit/receipt rolls the grade back, rather than claiming saved.
      // The audit event records a change to the learner's record, so it is
      // written under the learner's tenant, like the submission's own event.
      // The retry receipt is the teacher's and stays under the teacher's.
      await appendAudit(tx, "audit_events", auditEvents, {
        tenantId: learnerTenantId, userId: claims.sub, onBehalfOfId: null,
        eventType: "GRADE_RECORDED", resourceType: "quiz_submission", resourceId: submissionId,
        details: { learnerId: submission.learnerId, callerRole: claims.role, quizId: id, score, maxScore, pctCorrect, scoredResponseCount: responses.length },
        ipAddress: request.ip ?? null, userAgent: request.headers["user-agent"] ?? null,
      });
      const gradedResponses = await tx.select().from(quizResponses).where(and(eq(quizResponses.submissionId, submissionId), eq(quizResponses.tenantId, learnerTenantId))).orderBy(quizResponses.id);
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
  // a classroom the learner is actively enrolled in, whatever tenant the
  // author's account is in (learnerAvailableQuiz, the condition the take
  // admits by: a listed quiz always opens, and a quiz whose author has no
  // such relationship is never shown, not even its title, in the learner's
  // own tenant or any other). LEARNER tokens only — a learner always acts as themself
  // (claims.sub IS the learner id, exactly as the submit route resolves it),
  // so no client-supplied learnerId is trusted. Fail closed: any other role
  // gets 403; no links → empty list; drafts and archived quizzes are never
  // listed.
  app.get("/api/family/learner/quizzes", { schema: getLearnerQuizzesSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (claims.role !== "LEARNER") return reply.code(403).send({ error: "Learner access required" });
    // Every refusal resolveQuizActor makes for a LEARNER is an empty list
    // here: a token without a tenant, an unresolvable learner, a learner
    // outside the token's tenant.
    if (!isUuid(claims.tenantId)) return { quizzes: [] };
    // sub may be the learner's users.id (pin-login) — resolve the learners-row id.
    const learnerId = await resolveLearnerRowId(db, claims);
    if (!learnerId || !isUuid(learnerId)) return { quizzes: [] };
    if (!(await learnerInCallerTenant(db, claims, learnerId))) return { quizzes: [] };

    const teacherIds = await learnerQuizTeacherIds(db, claims, learnerId);
    if (teacherIds.size === 0) return { quizzes: [] };

    const quizzes = await db
      .select()
      .from(teacherQuizzes)
      .where(learnerAvailableQuiz(teacherIds))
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
  //
  // B01 — who may READ or SUBMIT quiz `quizId` for learner `learnerId`:
  //   - the acting learner is bound to the AUTHENTICATED identity: a LEARNER
  //     token always acts as the learner row it resolves to, and a supplied
  //     `learnerId` that names anyone else is refused (403
  //     `learner_identity_mismatch`), never honoured;
  //   - an adult (teacher / parent / caregiver) must NAME the learner and hold
  //     a live relationship to them (ACCEPTED teacher link honouring the
  //     canonical grant tombstones, or parent ownership);
  //   - the quiz must be `published` AND be ASSIGNED to the learner: its
  //     author holds an ACCEPTED learner_teachers link to the learner or runs
  //     a classroom the learner is actively enrolled in — the exact scope the
  //     learner list route discovers by. That relationship is the whole
  //     authorization (owner decision 2026-11-15, "through the accepted
  //     link"): the quiz may live in another tenant than the learner, as the
  //     quiz of a teacher the family invited does. A tenant-scoped user alone
  //     is never authorization for a published quiz, and neither is a link
  //     that is pending, revoked, declined, expired or suspended;
  //   - a teacher acting FOR a learner (admitted through their own link, not
  //     as the owning parent) is bound as before the decision: only a quiz of
  //     their own tenant, which is the learner's. The decision opens a linked
  //     teacher's quiz to the LEARNER; it does not let one teacher take, or
  //     read the learner's result of, a quiz another teacher wrote in another
  //     tenant.
  //
  // Which tenant a row belongs to:
  //   - the quiz and its questions are read under the QUIZ's tenant;
  //   - everything written for the learner (submission, responses, retry
  //     receipt, audit event) is stored under the LEARNER's tenant, which is
  //     the caller's: resolveQuizActor refuses a caller whose tenant is not
  //     the learner's before it reads the quiz. The family's erasure and
  //     access inventories and the erasure fence find those rows by that
  //     tenant.
  //
  // Existence stays hidden (owner decision 2026-11-14, "return 404 for
  // both"). Two rules make that hold:
  //   1. every check about WHO is acting runs and answers BEFORE the quiz is
  //      read, so a refused actor gets the same refusal whether or not the
  //      quiz id exists;
  //   2. every outcome that depends on the quiz — malformed id, unknown, not
  //      published, not assigned to this learner (in the learner's tenant or
  //      any other) — answers the ONE `QUIZ_NOT_AVAILABLE` response, byte
  //      for byte.
  // The same resolver guards GET (take), POST (submit) and the learner's own
  // submission read, so the three can never disagree.

  const LEARNER_SUBMIT_ROLES = new Set(["LEARNER", "PARENT", "CAREGIVER", "TEACHER", "SCHOOL_ADMIN", "DISTRICT_ADMIN"]);

  /**
   * `learnerTenantId` is the tenant the acting learner's row is in (proved by
   * learnerInCallerTenant) and the tenant every row written for them carries;
   * `quiz.tenantId` is the quiz's own and may differ.
   */
  type QuizActor = { learnerId: string; learnerTenantId: string; quiz: typeof teacherQuizzes.$inferSelect };
  type QuizActorDenied = { status: 400 | 403 | 404; body: Record<string, unknown> };

  /**
   * Resolve (quiz, acting learner) for a learner-facing call, or the exact
   * denial. `suppliedLearnerId` is the body/query learnerId (optional).
   */
  async function resolveQuizActor(
    dbx: any,
    claims: { sub: string; tenantId: string; role: string; learnerId?: string },
    quizId: string,
    suppliedLearnerId: unknown,
  ): Promise<{ ok: true; actor: QuizActor } | { ok: false; denied: QuizActorDenied }> {
    // A fresh object per refusal (callers may not mutate a shared one), built
    // from the one frozen constant: unknown and unassigned cannot drift.
    const notAvailable = (): { ok: false; denied: QuizActorDenied } => ({ ok: false, denied: { status: QUIZ_NOT_AVAILABLE.status, body: { ...QUIZ_NOT_AVAILABLE.body } } });

    // ── WHO is acting — nothing here reads the quiz. ──
    if (!isUuid(claims.tenantId)) return { ok: false, denied: { status: 403, body: { error: "tenant_scoped_user_required" } } };
    // learners, classrooms and classroom_enrollments are row-level-secured: on
    // the non-bypassing runtime role an unscoped read returns none of them, so
    // every relationship read below runs in the caller's tenant context (the
    // seam the learner quiz list uses). A failed read is a refusal.
    const scopedClaims = claims as unknown as Pick<AuthUser, "tenantId" | "sub" | "role">;
    if (!LEARNER_SUBMIT_ROLES.has(claims.role)) return { ok: false, denied: { status: 403, body: { error: "learner_or_linked_adult_required" } } };
    if (suppliedLearnerId !== undefined && suppliedLearnerId !== null && !isUuid(suppliedLearnerId)) {
      return { ok: false, denied: { status: 400, body: { error: "learnerId_invalid" } } };
    }

    let learnerId: string | null;
    // True for an adult admitted through their own teacher link rather than
    // as the learner's owning parent (see the rule above).
    let actingTeacher = false;
    if (claims.role === "LEARNER") {
      learnerId = await resolveLearnerRowId(dbx, claims);
      if (!learnerId) return { ok: false, denied: { status: 403, body: { error: "learner_identity_unresolved" } } };
      if (typeof suppliedLearnerId === "string" && suppliedLearnerId !== learnerId) {
        // A learner client may echo its own users.id (pin-login sub); that
        // still names the same child. Anyone else is a spoof attempt.
        const ownLearnerId = learnerId;
        const [self] = await runScoped(dbx, scopedClaims, (tx) =>
          tx.select({ userId: learners.userId }).from(learners).where(eq(learners.id, ownLearnerId)).limit(1),
        ).catch(() => []);
        if (!self || self.userId !== suppliedLearnerId) {
          return { ok: false, denied: { status: 403, body: { error: "learner_identity_mismatch" } } };
        }
      }
    } else {
      if (typeof suppliedLearnerId !== "string") return { ok: false, denied: { status: 400, body: { error: "learnerId required" } } };
      learnerId = suppliedLearnerId;
      const ownsLearner = await verifyParentOwnership(dbx, claims.tenantId, claims.sub, learnerId);
      const allowed = ownsLearner || (await verifyTeacherAccess(dbx, claims.tenantId, claims.sub, learnerId));
      if (!allowed) return { ok: false, denied: { status: 403, body: { error: "Learner access denied", code: "no_relationship" } } };
      actingTeacher = !ownsLearner;
    }
    // The learner must exist in the caller's tenant (RLS-scoped read). This
    // answers the same 404 as an unavailable quiz, but it is decided before
    // the quiz is read, so it says nothing about whether the quiz exists.
    if (!(await learnerInCallerTenant(dbx, scopedClaims, learnerId))) return notAvailable();
    // The ONE scope shared with the learner quiz list: the quiz author holds
    // an ACCEPTED link to this learner or runs a classroom they are enrolled
    // in. It is a fact about the learner, read before the quiz.
    const assignedTeacherIds = await learnerQuizTeacherIds(dbx, scopedClaims, learnerId);

    // ── The QUIZ — every outcome from here on is the one 404. ──
    if (!isUuid(quizId) || assignedTeacherIds.size === 0) return notAvailable();
    // Admitted by the very condition the list selects by (learnerAvailableQuiz):
    // published, authored by one of those teachers, in whatever tenant. A
    // published quiz id alone is never authorization to take it, and an
    // unassigned quiz is indistinguishable from one that does not exist. A
    // teacher acting for the learner keeps the bound they had before the
    // decision: a quiz of their own tenant only.
    const [quiz] = await dbx
      .select()
      .from(teacherQuizzes)
      .where(and(
        eq(teacherQuizzes.id, quizId),
        learnerAvailableQuiz(assignedTeacherIds),
        actingTeacher ? eq(teacherQuizzes.tenantId, claims.tenantId) : undefined,
      ))
      .limit(1);
    if (!quiz) return notAvailable();
    return { ok: true, actor: { learnerId, learnerTenantId: claims.tenantId, quiz } };
  }

  /**
   * Opaque version of the quiz AS SERVED: question ids, types, points and
   * option sets. GET returns it; a submit that echoes a stale one is refused
   * (409 `quiz_version_changed`) instead of being graded against questions
   * the learner never saw. Never carries answer-key material.
   */
  function quizTakingVersion(quiz: { id: string; updatedAt: Date | string }, questions: Array<{ id: string; type: string; points: number; options: unknown; sortOrder: number }>): string {
    const ordered = [...questions].sort((a, b) => a.id.localeCompare(b.id)).map((q) => ({ id: q.id, type: q.type, points: q.points, options: q.options ?? [], sortOrder: q.sortOrder }));
    return `quiz-take-v1:${createHash("sha256").update(JSON.stringify({ quizId: quiz.id, updatedAt: versionOf(quiz.updatedAt), questions: ordered })).digest("hex").slice(0, 32)}`;
  }

  function takingProjection(quiz: typeof teacherQuizzes.$inferSelect, questions: Array<typeof quizQuestions.$inferSelect>) {
    return {
      quiz: { id: quiz.id, title: quiz.title, subject: quiz.subject, description: quiz.description },
      // Strip the answer key for the taker — only presentation fields leave.
      questions: questions.map((q) => ({ id: q.id, type: q.type, prompt: q.prompt, options: q.options, points: q.points })),
      quizVersion: quizTakingVersion(quiz, questions as any),
    };
  }

  app.get("/api/family/quizzes/:id", { schema: takeQuizSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { id } = request.params as { id: string };
    const q = (request.query ?? {}) as { learnerId?: string };
    const resolved = await resolveQuizActor(db, claims, id, q.learnerId);
    if (!resolved.ok) return reply.code(resolved.denied.status).send(resolved.denied.body);
    // The questions belong to the quiz: read under the QUIZ's tenant, which
    // is not the caller's when the linked author's account is in another one.
    const questions = await db.select().from(quizQuestions).where(and(eq(quizQuestions.quizId, id), eq(quizQuestions.tenantId, resolved.actor.quiz.tenantId))).orderBy(quizQuestions.sortOrder, quizQuestions.id);
    reply.header("cache-control", "private, no-store");
    return takingProjection(resolved.actor.quiz, questions);
  });

  /**
   * The learner's (or linked adult's) own submission read — results stay
   * bound to the same actor/assignment rule as taking the quiz; the answer
   * key is never part of the payload.
   */
  app.get("/api/family/quizzes/:id/submissions/:submissionId", { schema: ownSubmissionSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { id, submissionId } = request.params as { id: string; submissionId: string };
    const q = (request.query ?? {}) as { learnerId?: string };
    const resolved = await resolveQuizActor(db, claims, id, q.learnerId);
    if (!resolved.ok) return reply.code(resolved.denied.status).send(resolved.denied.body);
    if (!isUuid(submissionId)) return reply.code(404).send({ error: "Submission not found" });
    // The learner's rows are stored under the LEARNER's tenant.
    const { learnerTenantId } = resolved.actor;
    const [submission] = await db.select().from(quizSubmissions).where(and(
      eq(quizSubmissions.id, submissionId), eq(quizSubmissions.quizId, id), eq(quizSubmissions.tenantId, learnerTenantId), eq(quizSubmissions.learnerId, resolved.actor.learnerId),
    )).limit(1);
    if (!submission) return reply.code(404).send({ error: "Submission not found" });
    const responses = await db.select({ questionId: quizResponses.questionId, response: quizResponses.response, isCorrect: quizResponses.isCorrect, pointsEarned: quizResponses.pointsEarned })
      .from(quizResponses).where(and(eq(quizResponses.submissionId, submissionId), eq(quizResponses.tenantId, learnerTenantId))).orderBy(quizResponses.id);
    reply.header("cache-control", "private, no-store");
    return {
      submission: { id: submission.id, quizId: submission.quizId, learnerId: submission.learnerId, status: submission.status, score: submission.score, maxScore: submission.maxScore, pctCorrect: submission.pctCorrect, submittedAt: submission.submittedAt, gradedAt: submission.gradedAt },
      results: responses,
    };
  });

  const MAX_ANSWERS = 1000;
  const MAX_RESPONSE_LENGTH = 4000;
  const TRUE_FALSE = new Set(["true", "false"]);

  /**
   * B02 — validate the whole submission BEFORE any write. Returns the exact
   * 400 body, or the typed answer list keyed by question id. Rules:
   *   - `answers` is an array of `{ questionId: uuid, response: string|null }`;
   *   - every questionId belongs to THIS quiz (no answers outside the quiz);
   *   - no question is answered twice (a repeated correct answer used to be
   *     inserted and counted twice);
   *   - true_false responses are "true" | "false" | empty; multiple_choice
   *     responses are one of the authored options | empty; short_answer is
   *     free text within the length bound. An empty response is a legitimate
   *     "left blank" (graded 0), never an error.
   */
  function validateSubmissionAnswers(
    raw: unknown,
    questions: Array<{ id: string; type: string; options: unknown }>,
  ): { ok: true; answers: Map<string, string | null> } | { ok: false; body: Record<string, unknown> } {
    if (!Array.isArray(raw)) return { ok: false, body: { error: "answers_invalid", detail: "answers must be an array" } };
    if (raw.length > MAX_ANSWERS) return { ok: false, body: { error: "answers_invalid", detail: `at most ${MAX_ANSWERS} answers` } };
    const qById = new Map(questions.map((q) => [q.id, q]));
    const answers = new Map<string, string | null>();
    for (const entry of raw) {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return { ok: false, body: { error: "answer_malformed" } };
      const { questionId, response } = entry as { questionId?: unknown; response?: unknown };
      if (!isUuid(questionId)) return { ok: false, body: { error: "answer_malformed", detail: "questionId must be a uuid" } };
      const q = qById.get(questionId);
      if (!q) return { ok: false, body: { error: "unknown_question", questionId } };
      if (answers.has(questionId)) return { ok: false, body: { error: "duplicate_question", questionId } };
      if (response !== null && response !== undefined && typeof response !== "string") {
        return { ok: false, body: { error: "answer_type_invalid", questionId, detail: "response must be a string or null" } };
      }
      const text = typeof response === "string" ? response : null;
      if (text !== null && text.length > MAX_RESPONSE_LENGTH) return { ok: false, body: { error: "answer_too_long", questionId } };
      const norm = normalize(text);
      if (norm) {
        if (q.type === "true_false" && !TRUE_FALSE.has(norm)) return { ok: false, body: { error: "answer_not_an_option", questionId } };
        if (q.type === "multiple_choice") {
          const options = Array.isArray(q.options) ? (q.options as unknown[]).map((o) => normalize(String(o))) : [];
          if (options.length > 0 && !options.includes(norm)) return { ok: false, body: { error: "answer_not_an_option", questionId } };
        }
      }
      answers.set(questionId, text);
    }
    return { ok: true, answers };
  }

  app.post("/api/family/quizzes/:id/submit", { schema: submitQuizSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { id } = request.params as { id: string };
    const body = (request.body || {}) as { learnerId?: unknown; answers?: unknown; quizVersion?: unknown };
    const resolved = await resolveQuizActor(db, claims, id, body.learnerId);
    if (!resolved.ok) return reply.code(resolved.denied.status).send(resolved.denied.body);
    const { learnerId, learnerTenantId, quiz } = resolved.actor;

    // Idempotency: optional for legacy callers, enforced when present. The
    // key is scoped to (the learner's tenant, quiz, learner) so one learner's
    // retry can never replay another learner's receipt.
    const rawKey = request.headers["idempotency-key"];
    if (rawKey !== undefined && (typeof rawKey !== "string" || !/^[A-Za-z0-9._:-]{1,200}$/.test(rawKey))) {
      return reply.code(400).send({ error: "idempotency_key_invalid" });
    }
    const submissionKey = typeof rawKey === "string" ? rawKey : null;
    if (body.quizVersion !== undefined && typeof body.quizVersion !== "string") return reply.code(400).send({ error: "quizVersion_invalid" });

    const outcome = await db.transaction(async (tx: any): Promise<{ status: 200 | 201 | 400 | 409; body: Record<string, unknown> }> => {
      // Lock the quiz row: a concurrent question edit/publish change cannot
      // slide under a submission that is being graded.
      // The 409s below (quiz_not_published, quiz_has_no_questions,
      // quiz_version_changed) are not existence oracles: they are reachable
      // only after resolveQuizActor proved this actor is ASSIGNED to this
      // published quiz, so they tell the caller nothing a successful GET
      // (take) would not. quiz_not_published here is only the race where the
      // author archives between the resolver's read and this lock.
      // The quiz and its questions are locked and read under the QUIZ's
      // tenant (the resolved row's), not the caller's: the two differ for a
      // linked teacher whose account is in another tenant.
      const [lockedQuiz] = await tx.select().from(teacherQuizzes).where(and(eq(teacherQuizzes.id, id), eq(teacherQuizzes.tenantId, quiz.tenantId))).limit(1).for("share");
      if (!lockedQuiz || lockedQuiz.status !== "published") return { status: 409, body: { error: "quiz_not_published" } };
      const questions = await tx.select().from(quizQuestions).where(and(eq(quizQuestions.quizId, id), eq(quizQuestions.tenantId, lockedQuiz.tenantId))).orderBy(quizQuestions.sortOrder, quizQuestions.id);
      if (questions.length === 0) return { status: 409, body: { error: "quiz_has_no_questions" } };
      const servedVersion = quizTakingVersion(lockedQuiz, questions as any);
      if (typeof body.quizVersion === "string" && body.quizVersion !== servedVersion) {
        return { status: 409, body: { error: "quiz_version_changed", serverVersion: servedVersion } };
      }
      const validated = validateSubmissionAnswers(body.answers ?? [], questions as any);
      if (!validated.ok) return { status: 400, body: validated.body };

      const orderedAnswers = [...validated.answers.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([questionId, response]) => ({ questionId, response }));
      const requestHash = createHash("sha256").update(JSON.stringify({ quizVersion: servedVersion, learnerId, answers: orderedAnswers })).digest("hex");
      const route = `quiz-submit:${id}:${learnerId}`;
      if (submissionKey) {
        const [existing] = await tx.select().from(idempotencyKeys).where(and(
          eq(idempotencyKeys.tenantId, learnerTenantId), eq(idempotencyKeys.route, route), eq(idempotencyKeys.idempotencyKey, submissionKey),
        )).limit(1);
        if (existing) {
          const saved = existing.responseBody as { requestHash?: string; result?: Record<string, unknown> };
          if (saved.requestHash !== requestHash || !saved.result) return { status: 409, body: { error: "idempotency_key_conflict" } };
          return { status: 200, body: { ...saved.result, deduped: true } };
        }
      }

      // Grade every authored question exactly once; unanswered = 0.
      const maxScore = questions.reduce((a: number, q: any) => a + (Number.isFinite(q.points) && q.points > 0 ? q.points : 0), 0);
      let score = 0;
      const now = new Date();
      const gradedRows: Array<{ questionId: string; response: string | null; isCorrect: boolean; pointsEarned: number }> = [];
      for (const q of questions as any[]) {
        const response = validated.answers.get(q.id) ?? null;
        const points = Number.isFinite(q.points) && q.points > 0 ? q.points : 0;
        const { isCorrect, pointsEarned } = response === null ? { isCorrect: false, pointsEarned: 0 } : gradeQuestion({ type: q.type, correctAnswer: q.correctAnswer, points }, response);
        if (pointsEarned < 0 || pointsEarned > points) throw new Error("grader produced points outside the question bound");
        score += pointsEarned;
        gradedRows.push({ questionId: q.id, response, isCorrect, pointsEarned });
      }
      if (score < 0 || score > maxScore) throw new Error("submission score outside [0, maxScore]");
      const pctCorrect = maxScore > 0 ? Math.min(100, Math.max(0, Math.round((score / maxScore) * 100))) : 0;

      // The learner's rows: stored under the LEARNER's tenant, never the
      // quiz's. That is the tenant the family's erasure and access requests
      // run in and the erasure fence on quiz_submissions matches on.
      const [submission] = await tx
        .insert(quizSubmissions)
        .values({ tenantId: learnerTenantId, quizId: id, learnerId, status: "graded", score, maxScore, pctCorrect, submittedAt: now, gradedAt: now, submissionKey } as any)
        .returning();
      if (gradedRows.length) {
        await tx.insert(quizResponses).values(gradedRows.map((g) => ({
          tenantId: learnerTenantId, submissionId: submission.id, questionId: g.questionId, response: g.response, isCorrect: g.isCorrect, pointsEarned: g.pointsEarned,
        })) as any);
      }
      // Audit in the SAME transaction: a failed audit rolls the submission
      // back rather than leaving a graded row with no trail.
      await appendAudit(tx, "audit_events", auditEvents, {
        tenantId: learnerTenantId, userId: claims.sub, onBehalfOfId: null,
        eventType: "QUIZ_SUBMITTED", resourceType: "family", resourceId: submission.id,
        details: { learnerId, callerRole: claims.role, quizId: id, quizVersion: servedVersion, score, maxScore, pctCorrect, answered: orderedAnswers.filter((a) => a.response !== null && normalize(a.response)).length, questionCount: questions.length, ...(submissionKey ? { idempotent: true } : {}) },
        ipAddress: (request.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() || request.ip || null,
        userAgent: request.headers["user-agent"] ?? null,
      });
      const result = {
        submissionId: submission.id, score, maxScore, pctCorrect, quizVersion: servedVersion,
        results: gradedRows.map((g) => ({ questionId: g.questionId, isCorrect: g.isCorrect, pointsEarned: g.pointsEarned })),
        deduped: false,
      };
      if (submissionKey) {
        await tx.insert(idempotencyKeys).values({ tenantId: learnerTenantId, route, idempotencyKey: submissionKey, responseBody: { requestHash, result }, responseStatus: 201, expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000) });
      }
      return { status: 201, body: result };
    }).catch((err: any) => {
      // A concurrent duplicate submit with the same key loses the unique
      // race on quiz_submissions.submission_key; the winner's receipt is the
      // answer — re-read it instead of surfacing a 500.
      const text = `${err?.message ?? ""}\n${err?.cause?.message ?? ""}\n${err?.cause?.constraint_name ?? ""}`;
      if (submissionKey && /uq_quiz_submissions_submission_key|idempotency_keys_tenant_route_key_uq/.test(text)) {
        return { status: 409 as const, body: { error: "submission_in_progress", retry: true } };
      }
      throw err;
    });
    reply.header("cache-control", "private, no-store");
    return reply.code(outcome.status).send(outcome.body);
  });
}
