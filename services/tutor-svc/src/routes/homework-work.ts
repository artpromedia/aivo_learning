/**
 * C18 — the routes of the confirmed question and the learner's work on it.
 * The rules live in ../lib/homework-work.ts; this file is authorization,
 * request shape and the transaction around each decision.
 *
 *   POST /api/tutors/homework/:assignmentId/confirmation
 *     The learner (or an adult acting for them) agrees with what the
 *     selected questions read on the assignment's current version. Needs no
 *     session, so a question is confirmed during the unmetered review,
 *     before any helper time is spent.
 *   GET  /api/tutors/homework/session/:sessionId/work
 *     The attempt's saved work and the recognition state it is bound to.
 *     Same readers as the session state.
 *   PUT  /api/tutors/homework/session/:sessionId/work
 *     Save the learner's work on one item (a learner-work/v1 envelope) with
 *     optimistic `baseRevision`. Never scored.
 *   POST /api/tutors/homework/session/:sessionId/work/rebind
 *     Bind work that was kept through a material correction to the
 *     corrected, confirmed question.
 *   PUT  /api/tutors/homework/session/:sessionId/ink
 *     Save the learner's ink (homework-ink/1 strokes) on one confirmed
 *     question, with optimistic `baseRevision`. Returns the learner-work/v1
 *     `ink` artifactRef the work envelope names it by. Never scored, never
 *     sent to a model (../lib/homework-ink.ts).
 *   GET  /api/tutors/homework/session/:sessionId/ink
 *     The attempt's saved ink, by item, with its strokes, for resume.
 *   POST /api/tutors/homework/session/:sessionId/ink/turn-in
 *     LJ WS5: turn the saved ink in (work-turn-in/1) with the answer the
 *     learner confirms (LJ-D6). Only the confirmed answer is judged, against
 *     an answer the server trusts, else `not_checked`; the strokes are kept
 *     as working (../lib/homework-turn-in.ts).
 *
 * Registered by registerHomeworkRoutes (./homework.ts), which passes its own
 * authentication and learner-access helpers so every route here decides
 * access exactly the way the other homework routes do.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { eq } from "drizzle-orm";
import { homeworkAssignments, homeworkSessions, homeworkWorkInks, learners } from "@aivo/db";
import type { JWTPayload } from "@aivo/security";
import { createLogger } from "@aivo/observability";
import { LEARNER_WORK_MAX_BYTES, learnerWorkSchema } from "@aivo/lesson-shell/client";
import { emitTutorAudit } from "../lib/audit.js";
import { homeworkInkLogFields, homeworkInkStore, homeworkInkView, parseHomeworkInk, readHomeworkInks, saveHomeworkInk } from "../lib/homework-ink.js";
import { holdUntilDiscoveryReleased } from "../lib/discovery-release.js";
import { HOMEWORK_TURN_IN_CONTRACT } from "../lib/homework-contracts.js";
import { judgeTurnIn, parseWorkTurnIn, turnInResult, withTurnIn, type HomeworkTurnInRecord } from "../lib/homework-turn-in.js";
import {
  authorizeHomeworkWorkArtifacts,
  clientRecognition,
  confirmHomeworkQuestions,
  decideHomeworkWorkRebind,
  decideHomeworkWorkSave,
  homeworkActor,
  homeworkTurnGate,
  homeworkWorkLogFields,
  homeworkWorkView,
  loadHomeworkRecognition,
  withLockedHomeworkWork,
  type HomeworkWorkDecision,
} from "../lib/homework-work.js";
import {
  getTutorsHomeworkSessionBySessionIdInkSchema,
  getTutorsHomeworkSessionBySessionIdWorkSchema,
  putTutorsHomeworkSessionBySessionIdInkSchema,
  putTutorsHomeworkSessionBySessionIdWorkSchema,
  tutorsHomeworkConfirmationSchema,
  tutorsHomeworkSessionBySessionIdInkTurnInSchema,
  tutorsHomeworkSessionBySessionIdWorkRebindSchema,
} from "./schemas.js";

const logger = createLogger("tutor-svc.homework-work");

type ReadDecision = { allow: true } | { allow: false; reason: string | null; auditUnavailable?: true };

/** The homework routes' own helpers, passed in so access is decided in one place. */
export interface HomeworkWorkRouteDeps {
  extractAuth(request: FastifyRequest): Promise<JWTPayload | null>;
  verifyLearnerOwnership(
    db: any,
    learnerId: string,
    authUser: JWTPayload,
    request: FastifyRequest,
  ): Promise<"allowed" | "denied" | "audit_unavailable">;
  authorizeHomeworkLearnerRead(db: any, learnerId: string, authUser: JWTPayload, request: FastifyRequest, assignmentId: string): Promise<ReadDecision>;
  sendHomeworkReadDenied(reply: FastifyReply, access: ReadDecision, error: string): unknown;
  sendAuditUnavailable(reply: FastifyReply): unknown;
  /** The version row values of an upload that predates version rows (or null). */
  materializeVersion(tx: any, assignment: any): Promise<Record<string, unknown> | null>;
  /** The stored item with its server-held key and the key's origin (the turn-in judge reads it). */
  resolveItem?(
    assignment: any,
    itemNumber: unknown,
  ): { itemNumber: string; text: string; expectedAnswer?: string | null; expectedAnswerSource?: string | null; choices?: readonly string[] | null } | null;
}

const isInt = (value: unknown, min: number): value is number => typeof value === "number" && Number.isInteger(value) && value >= min;

export function registerHomeworkWorkRoutes(app: FastifyInstance, db: any, deps: HomeworkWorkRouteDeps) {
  app.post(
    "/api/tutors/homework/:assignmentId/confirmation",
    { schema: tutorsHomeworkConfirmationSchema },
    async (request, reply) => {
      const authUser = await deps.extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });
      const { assignmentId } = request.params as { assignmentId: string };
      const body = (request.body ?? {}) as {
        learnerId?: string;
        expectedVersion?: number;
        artifactId?: string;
        itemIndex?: number;
        itemNumber?: string | number;
        all?: boolean;
        items?: Array<{ itemIndex?: number; questionIndex?: number; itemNumber?: string | number }>;
      };
      if (!body.learnerId || typeof body.expectedVersion !== "number") {
        return reply.code(400).send({ error: "learnerId and expectedVersion are required" });
      }

      const [assignment] = await db.select().from(homeworkAssignments).where(eq(homeworkAssignments.id, assignmentId));
      if (!assignment) return reply.code(404).send({ error: "Assignment not found" });
      if (assignment.learnerId !== body.learnerId) {
        return reply.code(403).send({ error: "You do not have access to this learner", code: "learner_access_denied" });
      }
      const ownership = await deps.verifyLearnerOwnership(db, assignment.learnerId, authUser, request);
      if (ownership === "audit_unavailable") return deps.sendAuditUnavailable(reply as FastifyReply);
      if (ownership !== "allowed") {
        return reply.code(403).send({ error: "You do not have access to this learner", code: "learner_access_denied" });
      }
      if (await holdUntilDiscoveryReleased(db, reply as FastifyReply, assignment.learnerId)) return;

      const by = homeworkActor(authUser, assignment.learnerId);
      const outcome = await confirmHomeworkQuestions(db, {
        assignmentId,
        expectedVersion: body.expectedVersion,
        selection: {
          all: body.all === true,
          // One question (`itemIndex` or `itemNumber` on the body) or several (`items`).
          items: [
            ...(body.itemIndex !== undefined || body.itemNumber !== undefined ? [{ itemIndex: body.itemIndex, itemNumber: body.itemNumber }] : []),
            ...(Array.isArray(body.items) ? body.items : []),
          ],
          artifactId: typeof body.artifactId === "string" ? body.artifactId : null,
        },
        by,
        bySub: typeof authUser.sub === "string" ? authUser.sub : null,
        now: new Date(),
        materializeVersion: deps.materializeVersion,
      });
      if (!outcome.ok) return reply.code(outcome.status as 409).send(outcome.body);

      const [tenantRow] = await db.select({ tenantId: learners.tenantId }).from(learners).where(eq(learners.id, assignment.learnerId));
      await emitTutorAudit({
        db,
        request,
        eventType: "TUTOR_HOMEWORK_QUESTION_CONFIRMED",
        tenantId: tenantRow?.tenantId ?? null,
        learnerId: assignment.learnerId,
        sessionId: null,
        // Ids and counts only: never the question text.
        details: { assignmentId, version: outcome.version, items: outcome.confirmedItems, confirmedBy: by },
      });
      return outcome.body;
    },
  );

  app.get(
    "/api/tutors/homework/session/:sessionId/work",
    { schema: getTutorsHomeworkSessionBySessionIdWorkSchema },
    async (request, reply) => {
      const authUser = await deps.extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });
      const { sessionId } = request.params as { sessionId: string };
      const { itemNumber } = (request.query ?? {}) as { itemNumber?: string };
      const [session] = await db.select().from(homeworkSessions).where(eq(homeworkSessions.id, sessionId));
      if (!session) return reply.code(404).send({ error: "Session not found" });
      const access = await deps.authorizeHomeworkLearnerRead(db, session.learnerId, authUser, request, session.homeworkAssignmentId);
      if (!access.allow) return deps.sendHomeworkReadDenied(reply as FastifyReply, access, "You do not have access to this session");
      if (await holdUntilDiscoveryReleased(db, reply as FastifyReply, session.learnerId)) return;
      const [assignment] = await db.select().from(homeworkAssignments).where(eq(homeworkAssignments.id, session.homeworkAssignmentId));
      if (!assignment) return reply.code(404).send({ error: "Assignment not found" });
      const recognition = await loadHomeworkRecognition(db, assignment);
      const work = homeworkWorkView({ sessionId, assignmentId: assignment.id, runtimeState: session.runtimeState, recognition });
      const items = work.items as Record<string, unknown>;
      return {
        sessionId,
        assignmentId: assignment.id,
        assignmentVersion: assignment.currentVersion ?? 1,
        artifactId: assignment.artifactId ?? null,
        endedAt: session.endedAt ?? null,
        recognition: clientRecognition(recognition),
        work: itemNumber === undefined ? work : { ...work, items: itemNumber in items ? { [itemNumber]: items[itemNumber] } : {} },
      };
    },
  );

  /** The session, its assignment and the caller's WRITE authority, or the reply that ends the request. */
  async function writableSession(request: FastifyRequest, reply: FastifyReply) {
    const authUser = await deps.extractAuth(request);
    if (!authUser) return { done: reply.code(401).send({ error: "Authentication required" }) };
    const { sessionId } = request.params as { sessionId: string };
    const [session] = await db.select().from(homeworkSessions).where(eq(homeworkSessions.id, sessionId));
    if (!session) return { done: reply.code(404).send({ error: "Session not found" }) };
    const ownership = await deps.verifyLearnerOwnership(db, session.learnerId, authUser, request);
    if (ownership === "audit_unavailable") return { done: deps.sendAuditUnavailable(reply) };
    if (ownership !== "allowed") {
      return { done: reply.code(403).send({ error: "You do not have access to this session", code: "learner_access_denied" }) };
    }
    if (await holdUntilDiscoveryReleased(db, reply, session.learnerId)) return { done: reply };
    if (session.endedAt) {
      return { done: reply.code(409).send({ error: "Homework session is already completed", code: "session_already_completed" }) };
    }
    const [assignment] = await db.select().from(homeworkAssignments).where(eq(homeworkAssignments.id, session.homeworkAssignmentId));
    if (!assignment) return { done: reply.code(404).send({ error: "Assignment not found" }) };
    if (assignment.status === "CANCELLED") {
      return { done: reply.code(409).send({ error: "Homework assignment was cancelled", code: "assignment_cancelled" }) };
    }
    return { authUser, sessionId, session, assignment };
  }

  const sendDecision = (reply: FastifyReply, sessionId: string, decision: HomeworkWorkDecision, event: string) => {
    if (decision.kind === "refused") return reply.code(decision.status).send(decision.body);
    if (decision.kind === "write") {
      logger.info(event, homeworkWorkLogFields(sessionId, decision.record));
    }
    return reply.code(200).send(decision.body);
  };

  app.put(
    "/api/tutors/homework/session/:sessionId/work",
    { schema: putTutorsHomeworkSessionBySessionIdWorkSchema },
    async (request, reply) => {
      const ctx = await writableSession(request, reply as FastifyReply);
      if ("done" in ctx) return ctx.done;
      const { authUser, sessionId, session, assignment } = ctx;
      const body = (request.body ?? {}) as {
        itemNumber?: string | number;
        questionRevision?: number;
        questionId?: string;
        baseRevision?: number;
        value?: unknown;
      };
      if (body.itemNumber === undefined || body.itemNumber === null || !isInt(body.questionRevision, 1) || !isInt(body.baseRevision, 0)) {
        return reply.code(400).send({ error: "itemNumber, questionRevision and baseRevision are required", code: "invalid_work_request" });
      }
      const parsed = learnerWorkSchema.safeParse(body.value);
      if (!parsed.success) {
        return reply.code(400).send({ error: "value is not a learner-work/v1 envelope", code: "invalid_work", issues: parsed.error.issues });
      }
      if (Buffer.byteLength(JSON.stringify(parsed.data), "utf8") > LEARNER_WORK_MAX_BYTES) {
        return reply.code(413).send({ error: "That is too much work to save in one piece", code: "work_too_large", maxBytes: LEARNER_WORK_MAX_BYTES });
      }
      const itemNumber = String(body.itemNumber);
      const recognition = await loadHomeworkRecognition(db, assignment);
      const [tenantRow] = await db.select({ tenantId: learners.tenantId }).from(learners).where(eq(learners.id, session.learnerId));
      const scope = { sessionId, assignmentId: assignment.id as string };

      const decision = await withLockedHomeworkWork(db, sessionId, itemNumber, async (tx, stored) => {
        const decided = decideHomeworkWorkSave({
          scope,
          stored,
          request: {
            itemNumber,
            questionRevision: body.questionRevision!,
            ...(typeof body.questionId === "string" ? { questionId: body.questionId } : {}),
            baseRevision: body.baseRevision!,
            value: parsed.data,
          },
          recognition,
          by: homeworkActor(authUser, session.learnerId),
          now: new Date(),
        });
        if (decided.kind !== "write") return decided;
        // Every reference is authorized before the record is written; one refused reference refuses the whole save.
        const refusal = await authorizeHomeworkWorkArtifacts(
          tx,
          { sessionId, tenantId: tenantRow?.tenantId ?? null, learnerId: session.learnerId, stepId: `hw-item:${decided.record.itemNumber}` },
          parsed.data,
          stored?.work ?? null,
        );
        return refusal ? { kind: "refused", ...refusal } : decided;
      });
      return sendDecision(reply as FastifyReply, sessionId, decision, "homework work saved (ids, revisions and shape only)");
    },
  );

  app.put(
    "/api/tutors/homework/session/:sessionId/ink",
    // A body over a MiB is refused by the parser (413) before it is read; the stored strokes are capped lower.
    { schema: putTutorsHomeworkSessionBySessionIdInkSchema, bodyLimit: 1024 * 1024 },
    async (request, reply) => {
      const ctx = await writableSession(request, reply as FastifyReply);
      if ("done" in ctx) return ctx.done;
      const { authUser, sessionId, session, assignment } = ctx;
      const body = (request.body ?? {}) as { itemNumber?: string | number; questionRevision?: number; questionId?: string; baseRevision?: number; ink?: unknown };
      if (body.itemNumber === undefined || body.itemNumber === null || !isInt(body.questionRevision, 1) || !isInt(body.baseRevision, 0)) {
        return reply.code(400).send({ error: "itemNumber, questionRevision and baseRevision are required", code: "invalid_ink_request" });
      }
      const parsed = parseHomeworkInk(body.ink);
      if (!parsed.ok) return reply.code(parsed.refusal.status).send(parsed.refusal.body);
      const [tenantRow] = await db.select({ tenantId: learners.tenantId }).from(learners).where(eq(learners.id, session.learnerId));
      if (!tenantRow?.tenantId) return reply.code(404).send({ error: "Learner not found" });
      const recognition = await loadHomeworkRecognition(db, assignment);
      const outcome = await saveHomeworkInk(db, homeworkInkStore(), {
        sessionId,
        assignmentId: assignment.id as string,
        tenantId: tenantRow.tenantId,
        learnerId: session.learnerId,
        itemNumber: String(body.itemNumber),
        questionRevision: body.questionRevision!,
        ...(typeof body.questionId === "string" ? { questionId: body.questionId } : {}),
        baseRevision: body.baseRevision!,
        ink: parsed.ink,
        by: homeworkActor(authUser, session.learnerId),
        recognition,
        now: new Date(),
      });
      if (outcome.kind === "refused") return reply.code(outcome.refusal.status).send(outcome.refusal.body);
      logger.info("homework ink saved (ids, revisions and counts only)", homeworkInkLogFields(sessionId, outcome.row, outcome.kind));
      return reply.code(200).send({ saved: true, replayed: outcome.kind === "replay", sessionId, ink: homeworkInkView(outcome.row, recognition) });
    },
  );

  app.get(
    "/api/tutors/homework/session/:sessionId/ink",
    { schema: getTutorsHomeworkSessionBySessionIdInkSchema },
    async (request, reply) => {
      const authUser = await deps.extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });
      const { sessionId } = request.params as { sessionId: string };
      const { itemNumber } = (request.query ?? {}) as { itemNumber?: string };
      const [session] = await db.select().from(homeworkSessions).where(eq(homeworkSessions.id, sessionId));
      if (!session) return reply.code(404).send({ error: "Session not found" });
      const access = await deps.authorizeHomeworkLearnerRead(db, session.learnerId, authUser, request, session.homeworkAssignmentId);
      if (!access.allow) return deps.sendHomeworkReadDenied(reply as FastifyReply, access, "You do not have access to this session");
      if (await holdUntilDiscoveryReleased(db, reply as FastifyReply, session.learnerId)) return;
      const [assignment] = await db.select().from(homeworkAssignments).where(eq(homeworkAssignments.id, session.homeworkAssignmentId));
      const recognition = assignment ? await loadHomeworkRecognition(db, assignment) : null;
      const items = await readHomeworkInks(db, homeworkInkStore(), { sessionId, ...(itemNumber !== undefined ? { itemNumber: String(itemNumber) } : {}), recognition });
      return { sessionId, assignmentId: session.homeworkAssignmentId, items };
    },
  );

  app.post(
    "/api/tutors/homework/session/:sessionId/ink/turn-in",
    { schema: tutorsHomeworkSessionBySessionIdInkTurnInSchema },
    async (request, reply) => {
      const ctx = await writableSession(request, reply as FastifyReply);
      if ("done" in ctx) return ctx.done;
      const { authUser, sessionId, session, assignment } = ctx;
      const body = (request.body ?? {}) as { itemNumber?: string | number; questionRevision?: number; questionId?: string; turnIn?: unknown };
      if (body.itemNumber === undefined || body.itemNumber === null || !isInt(body.questionRevision, 1)) {
        return reply.code(400).send({ error: "itemNumber and questionRevision are required", code: "invalid_turn_in_request" });
      }
      const itemNumber = String(body.itemNumber);
      const parsed = parseWorkTurnIn(body.turnIn);
      if (!parsed.ok) return reply.code(parsed.refusal.status).send(parsed.refusal.body);
      const turnIn = parsed.turnIn;

      // C18: the question is confirmed and is the one the learner drew on.
      const recognition = await loadHomeworkRecognition(db, assignment);
      const gate = homeworkTurnGate(recognition, {
        sessionId,
        runtimeState: session.runtimeState,
        itemNumber,
        body: { questionRevision: body.questionRevision, ...(typeof body.questionId === "string" ? { questionId: body.questionId } : {}) },
      });
      if (gate.refusal) return reply.code(gate.refusal.status as 409).send({ ...gate.refusal.body, sessionId });
      const rItem = recognition?.items.find((item) => item.itemNumber === itemNumber) ?? null;

      // The strokes are this attempt's saved ink for this item, at its current revision.
      const [ink] = await db
        .select({
          id: homeworkWorkInks.id,
          learnerId: homeworkWorkInks.learnerId,
          sessionId: homeworkWorkInks.sessionId,
          itemNumber: homeworkWorkInks.itemNumber,
          revision: homeworkWorkInks.revision,
          questionRevision: homeworkWorkInks.questionRevision,
        })
        .from(homeworkWorkInks)
        .where(eq(homeworkWorkInks.id, turnIn.strokesRef.artifactId))
        .limit(1);
      if (
        !ink ||
        ink.id !== turnIn.strokesRef.artifactId ||
        ink.learnerId !== session.learnerId ||
        ink.sessionId !== sessionId ||
        String(ink.itemNumber) !== itemNumber
      ) {
        return reply.code(409).send({ error: "Save your working on this question first.", code: "turn_in_strokes_not_found", retryable: false, sessionId });
      }
      if (ink.revision !== turnIn.strokesRef.artifactRevision || (rItem && ink.questionRevision !== rItem.revision)) {
        return reply.code(409).send({
          error: "Your working changed. Reload it first.",
          code: "turn_in_strokes_stale",
          retryable: false,
          sessionId,
          current: { artifactId: ink.id, artifactRevision: ink.revision },
        });
      }

      // Judged on the confirmed answer only (never the strokes, never a recognition).
      const item = deps.resolveItem ? deps.resolveItem(assignment, itemNumber) : null;
      const { judged, basis } = judgeTurnIn(item, turnIn.confirmedAnswer.text);
      // The server's view of help wins: a hint served on this item makes the work supported.
      const messages = Array.isArray(session.messages) ? (session.messages as Array<Record<string, unknown>>) : [];
      const helped = messages.some(
        (m) => m && m.role === "assistant" && String(m.problemNumber) === itemNumber && ["reread", "prompt", "scaffold"].includes(String(m.rung)),
      );
      const entry: HomeworkTurnInRecord = {
        contract: HOMEWORK_TURN_IN_CONTRACT,
        itemNumber,
        questionId: rItem?.questionId ?? null,
        questionRevision: body.questionRevision!,
        workMode: turnIn.workMode,
        strokesRef: turnIn.strokesRef,
        confirmedAnswer: turnIn.confirmedAnswer,
        recognition: turnIn.recognition ?? null,
        supported: turnIn.supported || helped,
        judged,
        basis,
        at: new Date().toISOString(),
        by: homeworkActor(authUser, session.learnerId),
      };
      await db.transaction(async (tx: any) => {
        const [row] = await tx.select().from(homeworkSessions).where(eq(homeworkSessions.id, sessionId)).for("update");
        await tx
          .update(homeworkSessions)
          .set({ runtimeState: withTurnIn(row?.runtimeState ?? session.runtimeState, entry) })
          .where(eq(homeworkSessions.id, sessionId));
      });
      const [tenantRow] = await db.select({ tenantId: learners.tenantId }).from(learners).where(eq(learners.id, session.learnerId));
      await emitTutorAudit({
        db,
        request,
        eventType: "TUTOR_HOMEWORK_WORK_TURNED_IN",
        tenantId: tenantRow?.tenantId ?? null,
        learnerId: session.learnerId,
        sessionId,
        // Ids, revisions and codes only: never the answer, the strokes or a key.
        details: { assignmentId: assignment.id, itemNumber, questionRevision: entry.questionRevision, workMode: entry.workMode, judged, basis, supported: entry.supported },
      });
      logger.info("homework working turned in (ids, revisions and codes only)", { sessionId, itemNumber, judged, workMode: entry.workMode });
      return reply.code(200).send({ sessionId, turnIn: turnInResult(entry) });
    },
  );

  app.post(
    "/api/tutors/homework/session/:sessionId/work/rebind",
    { schema: tutorsHomeworkSessionBySessionIdWorkRebindSchema },
    async (request, reply) => {
      const ctx = await writableSession(request, reply as FastifyReply);
      if ("done" in ctx) return ctx.done;
      const { sessionId, assignment } = ctx;
      const body = (request.body ?? {}) as { itemNumber?: string | number; questionRevision?: number; questionId?: string; baseRevision?: number };
      if (body.itemNumber === undefined || body.itemNumber === null || !isInt(body.questionRevision, 1) || !isInt(body.baseRevision, 0)) {
        return reply.code(400).send({ error: "itemNumber, questionRevision and baseRevision are required", code: "invalid_work_request" });
      }
      const itemNumber = String(body.itemNumber);
      const recognition = await loadHomeworkRecognition(db, assignment);
      const decision = await withLockedHomeworkWork(db, sessionId, itemNumber, async (_tx, stored) =>
        decideHomeworkWorkRebind({
          scope: { sessionId, assignmentId: assignment.id as string },
          stored,
          request: {
            itemNumber,
            questionRevision: body.questionRevision!,
            ...(typeof body.questionId === "string" ? { questionId: body.questionId } : {}),
            baseRevision: body.baseRevision!,
          },
          recognition,
          now: new Date(),
        }),
      );
      return sendDecision(reply as FastifyReply, sessionId, decision, "homework work rebound to the corrected question (ids and revisions only)");
    },
  );
}
