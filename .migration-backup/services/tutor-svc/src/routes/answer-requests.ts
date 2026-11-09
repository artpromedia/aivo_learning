/**
 * IX03 item 3 (contract B.13, FX09 item 4) — the adult read behind "Asked
 * for the answer {n} times; got guidance instead" on the parent session
 * summary and the teacher's student view.
 *
 * GET /api/tutors/learners/:learnerId/answer-requests?days=7&sessionId=<uuid>
 *   → { learnerId, window, classifierVersion, validatorVersion, surfaces,
 *       totals, bySurface, sessions[] }   (counts only — lib/answer-requests.ts)
 *
 * Authorization (re-derived per request, deny-by-default):
 *   - a Bearer JWT; the LEARNER role is refused outright (403
 *     adult_view_only) — the child never sees a count of their own asks;
 *   - allowed iff the canonical resolver (resolveLearnerAccess) yields a
 *     guardian or teacher relationship, OR the caller is a TEACHER who leads
 *     or actively co-teaches a classroom holding a LIVE enrollment of the
 *     learner in their tenant;
 *   - everyone else — unrelated adults, admin/support drilldowns, service
 *     callers, other tenants — reads 404 `Learner not found` (no existence
 *     leak).
 *
 * The child's words are read server-side to classify them and never leave:
 * the body carries counts, session ids, surfaces and start times only.
 */
import type { FastifyInstance } from "fastify";
import { and, desc, eq, gte, inArray, isNotNull, isNull, or } from "drizzle-orm";
import {
  classroomCoTeachers,
  classroomEnrollments,
  classrooms,
  homeworkAssignments,
  homeworkSessions,
  learners,
  resolveLearnerAccess,
  tutorSessions,
} from "@aivo/db";
import { extractAuth } from "../lib/tenant.js";
import {
  summariseAnswerRequests,
  tallyTranscript,
  tutorChatContextFor,
  type AnswerRequestContext,
  type CountedSession,
} from "../lib/answer-requests.js";
import { resolveCurrentHomeworkProblem } from "./homework.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOOSE = { type: "object", additionalProperties: true } as const;
/** Newest sessions read per transcript table (contract B.13). */
const MAX_SESSIONS = 50;
const DEFAULT_DAYS = 7;
const MAX_DAYS = 30;

const iso = (d: Date | string | null | undefined): string => (d ? new Date(d).toISOString() : new Date(0).toISOString());

/** A TEACHER who leads or actively co-teaches a class with a live enrollment of the learner. */
async function teachesLearnersClass(db: any, sub: string, tenantId: string, learnerId: string): Promise<boolean> {
  const rows = await db
    .select({ id: classroomEnrollments.id })
    .from(classroomEnrollments)
    .innerJoin(classrooms, eq(classroomEnrollments.classroomId, classrooms.id))
    .leftJoin(
      classroomCoTeachers,
      and(
        eq(classroomCoTeachers.classroomId, classrooms.id),
        eq(classroomCoTeachers.userId, sub),
        eq(classroomCoTeachers.status, "active"),
        eq(classroomCoTeachers.tenantId, tenantId),
      ),
    )
    .where(
      and(
        eq(classroomEnrollments.learnerId, learnerId),
        isNull(classroomEnrollments.removedAt),
        eq(classrooms.tenantId, tenantId),
        or(eq(classrooms.teacherId, sub), isNotNull(classroomCoTeachers.id)),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/** Homework turns are classified against the stored problem they were stamped with. */
function homeworkContextFor(problems: unknown): (turn: Record<string, unknown>) => AnswerRequestContext {
  return (turn) => {
    const item = resolveCurrentHomeworkProblem(problems, turn.problemNumber ?? null);
    return item ? { expectedAnswer: item.expectedAnswer, problemText: item.text, choices: item.choices } : {};
  };
}

export function registerAnswerRequestRoutes(app: FastifyInstance, db: any) {
  app.get(
    "/api/tutors/learners/:learnerId/answer-requests",
    {
      schema: {
        tags: ["Tutor"],
        operationId: "tutorLearnerAnswerRequests",
        summary: "How often the child asked for the answer and got guidance instead (counts only)",
        params: { type: "object", required: ["learnerId"], properties: { learnerId: { type: "string" } } },
        querystring: {
          type: "object",
          properties: { days: { type: "string" }, sessionId: { type: "string" } },
        },
        response: { 200: LOOSE, 400: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE },
      },
    },
    async (request, reply) => {
      const auth = await extractAuth(request);
      if (!auth?.sub) return reply.code(401).send({ error: "Authentication required" });
      const role = String(auth.role ?? "").toUpperCase();
      if (role === "LEARNER") return reply.code(403).send({ error: "adult_view_only" });
      const { learnerId } = request.params as { learnerId: string };
      const query = request.query as { days?: string; sessionId?: string };
      const notFound = () => reply.code(404).send({ error: "Learner not found" });
      if (!UUID_RE.test(learnerId) || !auth.tenantId) return notFound();

      // Same-tenant learner only; anything else is indistinguishable from absent.
      const [learner] = await db
        .select({ id: learners.id, tenantId: learners.tenantId })
        .from(learners)
        .where(and(eq(learners.id, learnerId), eq(learners.tenantId, auth.tenantId)))
        .limit(1);
      if (!learner) return notFound();
      const decision = await resolveLearnerAccess(db, {
        actorId: auth.sub,
        actorRole: role.toLowerCase(),
        actorTenantId: auth.tenantId,
        learnerId,
      });
      const related =
        decision.allow && (decision.relationships.includes("guardian") || decision.relationships.includes("teacher"));
      const classTeacher = !related && role === "TEACHER" && (await teachesLearnersClass(db, auth.sub, auth.tenantId, learnerId));
      if (!related && !classTeacher) return notFound();

      const now = new Date();
      let window: { days: number | null; from: string; to: string };
      let homeworkRows: any[];
      let chatRows: any[];
      if (query.sessionId !== undefined) {
        const sessionId = query.sessionId;
        const sessionNotFound = () => reply.code(404).send({ error: "Session not found" });
        if (!UUID_RE.test(sessionId)) return sessionNotFound();
        homeworkRows = await db
          .select()
          .from(homeworkSessions)
          .where(and(eq(homeworkSessions.id, sessionId), eq(homeworkSessions.learnerId, learnerId)));
        chatRows = homeworkRows.length
          ? []
          : await db
              .select()
              .from(tutorSessions)
              .where(and(eq(tutorSessions.id, sessionId), eq(tutorSessions.learnerId, learnerId), eq(tutorSessions.tenantId, auth.tenantId)));
        const row = homeworkRows[0] ?? chatRows[0];
        if (!row) return sessionNotFound();
        window = { days: null, from: iso(row.startedAt), to: now.toISOString() };
      } else {
        const days = query.days === undefined ? DEFAULT_DAYS : Number(query.days);
        if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS) return reply.code(400).send({ error: "invalid_days" });
        const from = new Date(now.getTime() - days * 864e5);
        window = { days, from: from.toISOString(), to: now.toISOString() };
        homeworkRows = await db
          .select()
          .from(homeworkSessions)
          .where(and(eq(homeworkSessions.learnerId, learnerId), gte(homeworkSessions.startedAt, from)))
          .orderBy(desc(homeworkSessions.startedAt))
          .limit(MAX_SESSIONS);
        chatRows = await db
          .select()
          .from(tutorSessions)
          .where(and(eq(tutorSessions.learnerId, learnerId), eq(tutorSessions.tenantId, auth.tenantId), gte(tutorSessions.startedAt, from)))
          .orderBy(desc(tutorSessions.startedAt))
          .limit(MAX_SESSIONS);
      }

      // The stored problems (with their server-held keys) stay in this
      // function: they only tell an offered answer from a request.
      const assignmentIds = [...new Set<string>(homeworkRows.map((r) => String(r.homeworkAssignmentId)))];
      const assignments = assignmentIds.length
        ? await db
            .select({ id: homeworkAssignments.id, adaptedProblems: homeworkAssignments.adaptedProblems })
            .from(homeworkAssignments)
            .where(inArray(homeworkAssignments.id, assignmentIds))
        : [];
      const problemsById = new Map<string, unknown>(assignments.map((a: any) => [String(a.id), a.adaptedProblems]));

      const counted: CountedSession[] = [
        ...homeworkRows.map((r) => ({
          sessionId: String(r.id),
          surface: "homework_chat" as const,
          startedAt: iso(r.startedAt),
          ...tallyTranscript(r.messages, homeworkContextFor(problemsById.get(String(r.homeworkAssignmentId)))),
        })),
        ...chatRows.map((r) => ({
          sessionId: String(r.id),
          surface: "tutor_chat" as const,
          startedAt: iso(r.startedAt),
          ...tallyTranscript(r.messages, tutorChatContextFor(r.messages)),
        })),
      ];
      const newest = counted.sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1)).slice(0, MAX_SESSIONS);
      return summariseAnswerRequests({ learnerId, window, sessions: newest });
    },
  );
}
