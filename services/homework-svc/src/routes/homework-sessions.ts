import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import {
  initialStepState,
  nextStep,
} from "../services/homework-step-engine.js";
import {
  adaptHomeworkForProfile,
  type HomeworkProfile,
} from "../services/homework-profile-adapter.js";
import { observeFocus, type FocusSignals } from "../services/focus-monitor.js";
import { recommendSelfRegulationPrompt } from "../services/self-regulation-recommender.js";
import { emitHomeworkAudit } from "../lib/audit.js";
import { requireLearnerAccess } from "../lib/learner-access.js";
import {
  listHomeworkSessionStates,
  loadHomeworkSessionState,
  persistHomeworkSessionStart,
  persistHomeworkSessionState,
  type HomeworkSessionRecord,
} from "../lib/session-store.js";
import {
  defaultHomeworkEventPublisher,
  summarizeCompletedSession,
  type HomeworkEventPublisher,
} from "../lib/homework-events.js";

const SESSIONS = new Map<string, HomeworkSessionRecord>();

async function requireSession(
  id: string,
  db: any | null | undefined,
): Promise<HomeworkSessionRecord> {
  const session = SESSIONS.get(id) ?? (await loadHomeworkSessionState(db, id));
  if (!session) {
    const error = new Error(`Homework session not found: ${id}`);
    (error as Error & { status?: number }).status = 404;
    throw error;
  }
  SESSIONS.set(id, session);
  return session;
}

export function registerHomeworkSessionRoutes(
  app: FastifyInstance,
  db: any | null | undefined = null,
  // Pluggable event publisher (mirrors how uploads.ts injects its OCR provider).
  // Defaults to the network-free in-memory publisher; prod injects a NATS-backed
  // one that publishes to aivo.events.homework.session.completed.
  eventPublisher: HomeworkEventPublisher = defaultHomeworkEventPublisher,
): void {
  app.post<{
    Body: {
      learnerId: string;
      // tenantId is read from the authenticated caller, NOT trusted from the
      // body. Kept here only so existing clients can keep sending it without a
      // 400 — it is ignored.
      tenantId?: string;
      subject: string;
      topic?: string;
      profile?: HomeworkProfile;
    };
  }>("/api/homework-sessions", async (request, reply) => {
    const body = request.body;
    if (!body?.learnerId || !body?.subject) {
      return reply.code(400).send({ error: "learnerId, subject are required" });
    }
    // Caller must own (or teach/care for) this learner; tenantId comes from
    // the resolved learner row so a body.tenantId spoof is irrelevant.
    const ownership = await requireLearnerAccess(db, request, reply, body.learnerId);
    if (!ownership) return;

    const adaptation = body.profile
      ? adaptHomeworkForProfile(body.subject, body.topic, body.profile)
      : undefined;

    // Persist to homework_assignments + homework_sessions when a DB
    // client is available so the practice session survives restart
    // and is queryable by sibling services. When no DB is wired (tests
    // / local dev), we use a fresh UUID and accept the in-memory-only
    // limitation. The server boot refuses production startup without
    // a database, so this path is only ever reached in test/dev.
    const persisted = await persistHomeworkSessionStart(db, request, {
      learnerId: ownership.learnerId,
      subject: body.subject,
      topic: body.topic,
    });
    if (!persisted && process.env.NODE_ENV === "production") {
      throw new Error("homework-svc failed to create a durable session");
    }
    const sessionId = persisted?.sessionId ?? randomUUID();

    const session: HomeworkSessionRecord = {
      id: sessionId,
      assignmentId: persisted?.assignmentId,
      learnerId: ownership.learnerId,
      tenantId: ownership.tenantId,
      subject: body.subject,
      topic: body.topic,
      profile: body.profile,
      adaptation,
      stepState: initialStepState(),
      events: [],
      problems: [],
    };
    SESSIONS.set(session.id, session);
    await persistHomeworkSessionState(db, session);
    await emitHomeworkAudit({
      request,
      eventType: "HOMEWORK_SESSION_STARTED",
      tenantId: ownership.tenantId,
      learnerId: ownership.learnerId,
      resourceId: session.id,
      details: {
        subject: body.subject,
        topic: body.topic,
        persisted: persisted !== undefined,
      },
    });
    return reply.code(201).send(session);
  });

  app.post<{ Params: { id: string } }>(
    "/api/homework-sessions/:id/step",
    async (request, reply) => {
      try {
        const session = await requireSession(request.params.id, db);
        session.stepState = nextStep(session.stepState);
        session.events.push({ at: new Date().toISOString(), eventType: "step_advance" });
        await persistHomeworkSessionState(db, session);
        return reply.send({ stepState: session.stepState });
      } catch (error) {
        if ((error as { status?: number }).status === 404) {
          return reply.code(404).send({ error: "Not found" });
        }
        throw error;
      }
    },
  );

  // Record a learner's answer outcome for one problem. This is the REAL grading
  // seam: per-problem {skill, correct} captured here is what summarizeCompletedSession
  // turns into mastery signals at /complete. Without it the completion event would
  // carry no mastery (honest empty), so this closes the homework → mastery path.
  app.post<{
    Params: { id: string };
    Body: { problemId: string; prompt?: string; skill?: string; subject?: string; correct: boolean };
  }>("/api/homework-sessions/:id/answer", async (request, reply) => {
    const body = request.body;
    if (!body || typeof body.problemId !== "string" || typeof body.correct !== "boolean") {
      return reply.code(400).send({ error: "problemId and correct are required" });
    }
    let session: HomeworkSessionRecord;
    try {
      session = await requireSession(request.params.id, db);
    } catch (error) {
      if ((error as { status?: number }).status === 404) return reply.code(404).send({ error: "Not found" });
      throw error;
    }
    // The learner (or their authorized adult) must own the session's learner.
    const ownership = await requireLearnerAccess(db, request, reply, session.learnerId);
    if (!ownership) return;

    const existing = session.problems.find((p) => p.id === body.problemId);
    if (existing) {
      existing.attempted = true;
      existing.correct = body.correct;
      if (body.skill) existing.skill = body.skill;
      if (body.subject) existing.subject = body.subject;
      if (body.prompt) existing.prompt = body.prompt;
    } else {
      session.problems.push({
        id: body.problemId,
        prompt: body.prompt ?? "",
        skill: body.skill,
        subject: body.subject,
        attempted: true,
        correct: body.correct,
      });
    }
    session.events.push({ at: new Date().toISOString(), eventType: "answer_recorded" });
    await persistHomeworkSessionState(db, session);
    await emitHomeworkAudit({
      request,
      eventType: "HOMEWORK_ANSWER_RECORDED",
      tenantId: ownership.tenantId,
      learnerId: ownership.learnerId,
      resourceId: session.id,
      details: { problemId: body.problemId, correct: body.correct, skill: body.skill ?? null },
    });
    const problemsAttempted = session.problems.filter((p) => p.attempted).length;
    const problemsCorrect = session.problems.filter((p) => p.correct === true).length;
    return reply.send({ recorded: true, problemsAttempted, problemsCorrect });
  });

  app.post<{
    Params: { id: string };
    Body: { signals: FocusSignals };
  }>("/api/homework-sessions/:id/focus-check", async (request, reply) => {
    try {
      const session = await requireSession(request.params.id, db);
      const observation = observeFocus(request.body?.signals ?? {});
      const regulation = recommendSelfRegulationPrompt(
        observation,
        session.adaptation?.uiAdjustments ?? {},
      );
      return reply.send({ observation, regulation });
    } catch (error) {
      if ((error as { status?: number }).status === 404) {
        return reply.code(404).send({ error: "Not found" });
      }
      throw error;
    }
  });

  app.post<{ Params: { id: string } }>(
    "/api/homework-sessions/:id/complete",
    async (request, reply) => {
      try {
        const session = await requireSession(request.params.id, db);
        session.stepState = { currentStep: "complete", history: [...session.stepState.history] };
        session.events.push({ at: new Date().toISOString(), eventType: "session_complete" });
        await persistHomeworkSessionState(db, session);

        // Emit homework.session.completed (subject aivo.events.homework.session.completed).
        //
        // CONSUMER TRUTH (verified 2026-07): neither brain-svc nor engagement-svc
        // consumes this event. The ONLY subscriber is the web BFF's durable
        // "homework-mastery-writeback" consumer
        // (apps/web/src/server/services/homework/homeworkEvents.ts), which folds
        // masteryUpdates into the WEB-LOCAL brain_states and grants XP — and it
        // only receives this publish when the NATS bridge is configured
        // (HOMEWORK_EVENTS_NATS_URL; the default publisher is in-memory).
        //
        // The homework surface the web app actually uses (HomeworkSessionClient)
        // completes via tutor-svc `/api/tutors/homework/session/:id/complete`,
        // which writes mastery back to the learning-svc gradebook directly —
        // that path does not depend on this event. This publish is the seam for
        // event-driven consumers (mobile/legacy); keep the payload contract
        // (HomeworkSessionCompletedPayload) stable for them.
        // Best-effort: a publish failure must NEVER fail the completion response.
        try {
          const summary = summarizeCompletedSession(session);
          await eventPublisher.publishSessionCompleted(summary);
        } catch (publishError) {
          request.log.warn(
            { sessionId: session.id, err: (publishError as Error).message },
            "homework-svc failed to publish homework.session.completed; session still completed",
          );
        }

        return reply.send({ stepState: session.stepState });
      } catch (error) {
        if ((error as { status?: number }).status === 404) {
          return reply.code(404).send({ error: "Not found" });
        }
        throw error;
      }
    },
  );

  app.get<{ Params: { learnerId: string } }>(
    "/api/homework-sessions/learner/:learnerId/recent",
    async (request, reply) => {
      const ownership = await requireLearnerAccess(db, request, reply, request.params.learnerId);
      if (!ownership) return;
      const sessions = db
        ? await listHomeworkSessionStates(db, ownership.learnerId)
        : Array.from(SESSIONS.values()).filter((s) => s.learnerId === ownership.learnerId);
      return { sessions };
    },
  );
}

export function clearHomeworkSessionsForTest(): void {
  SESSIONS.clear();
}

export function getHomeworkSessionForTest(id: string): HomeworkSessionRecord | undefined {
  return SESSIONS.get(id);
}

export function setProblemsForTest(
  id: string,
  problems: HomeworkSessionRecord["problems"],
): void {
  const session = SESSIONS.get(id);
  if (!session) throw new Error(`Homework session not found: ${id}`);
  session.problems = problems;
}

/** Seed a session directly into the in-memory store (tests only). */
export function createSessionForTest(record: HomeworkSessionRecord): void {
  SESSIONS.set(record.id, record);
}
