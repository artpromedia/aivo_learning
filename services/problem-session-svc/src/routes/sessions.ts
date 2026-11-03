import type { FastifyInstance } from "fastify";
import { emitAuditEvent } from "@aivo/audit-svc";
import type { ProblemSessionStore } from "../services/problem-session-store.js";
import { ProblemSessionNotFoundError } from "../services/problem-session-store.js";
import { countEventTypes, summarizeAttempts } from "../services/problem-session-scoring.js";
import { maybeEmitRecommendationSignals } from "../services/recommendation-signal-emitter.js";
import { requireLearnerAccess, requireSessionAccess } from "../lib/learner-access.js";
import {
  appendAttemptSchema,
  appendSnapshotSchema,
  completeSessionSchema,
  createSessionSchema,
  getSessionSchema,
  recentSessionsSchema,
} from "./schemas.js";

interface CreateSessionBody {
  // tenantId is read from the authenticated caller, NOT trusted from the
  // body — kept here so existing clients can keep sending it without a 400.
  tenantId?: string;
  learnerId: string;
  subject: string;
  skillCode?: string;
  standardCode?: string;
  source: "baseline" | "lesson" | "homework" | "tutor_chat" | "practice";
  sourceSessionId?: string;
  tutorSku?: string;
  metadata?: Record<string, unknown>;
}

interface AppendAttemptBody {
  response: Record<string, unknown>;
  correct: boolean;
  score?: number;
  latencyMs?: number;
  hintCount?: number;
  eraserCount?: number;
  toolChangeCount?: number;
}

interface AppendSnapshotBody {
  surfaceId: string;
  snapshotType: "ink" | "diagram" | "annotation" | "text" | "answer";
  snapshot: Record<string, unknown>;
  storageUrl?: string;
  strokeCount?: number;
}

const REQUIRED_CREATE_FIELDS: (keyof CreateSessionBody)[] = [
  "learnerId",
  "subject",
  "source",
];

export function registerSessionRoutes(
  app: FastifyInstance,
  store: ProblemSessionStore,
  db: any | null | undefined = null,
): void {
  app.post<{ Body: CreateSessionBody }>("/api/problem-sessions", { schema: createSessionSchema }, async (request, reply) => {
    const body = request.body ?? ({} as CreateSessionBody);
    for (const field of REQUIRED_CREATE_FIELDS) {
      if (!body[field] || typeof body[field] !== "string") {
        return reply.code(400).send({ error: `Missing required field: ${field}` });
      }
    }
    // Caller must own (or teach/care for) this learner. body.tenantId is
    // ignored — we use the tenant the learner actually belongs to so a
    // body.tenantId spoof cannot create a session attributed to another
    // tenant.
    const ownership = await requireLearnerAccess(db, request, reply, body.learnerId);
    if (!ownership) return;
    const session = await store.createSession({
      tenantId: ownership.tenantId,
      learnerId: ownership.learnerId,
      subject: body.subject,
      skillCode: body.skillCode,
      standardCode: body.standardCode,
      source: body.source,
      sourceSessionId: body.sourceSessionId,
      tutorSku: body.tutorSku,
      metadata: body.metadata,
    });
    // Audit emission for problem-session creation (mirrors snapshot saves).
    void emitAuditEvent({
      tenantId: session.tenantId,
      learnerId: session.learnerId,
      actorRole: "service",
      action: "problem_session_created",
      resourceType: "problem_session",
      resourceId: session.id,
      metadata: {
        subject: session.subject,
        source: session.source,
        skillCode: session.skillCode,
        standardCode: session.standardCode,
      },
    });
    return reply.code(201).send(session);
  });

  app.get<{ Params: { id: string } }>("/api/problem-sessions/:id", { schema: getSessionSchema }, async (request, reply) => {
    const session = await store.getSession(request.params.id);
    const ownership = await requireSessionAccess(db, request, reply, session);
    if (!ownership) return;
    const [events, attempts, snapshots] = await Promise.all([
      store.listEventsForSession(session!.id),
      store.listAttemptsForSession(session!.id),
      store.listSnapshotsForSession(session!.id),
    ]);
    return {
      session,
      events,
      attempts,
      snapshots,
      summary: {
        attempts: summarizeAttempts(attempts),
        eventCounts: countEventTypes(events),
      },
    };
  });

  app.post<{
    Params: { id: string };
    Body: AppendAttemptBody;
  }>("/api/problem-sessions/:id/attempts", { schema: appendAttemptSchema }, async (request, reply) => {
    const session = await store.getSession(request.params.id);
    const ownership = await requireSessionAccess(db, request, reply, session);
    if (!ownership) return;
    try {
      const attempt = await store.appendAttempt({
        problemSessionId: request.params.id,
        response: request.body?.response ?? {},
        correct: Boolean(request.body?.correct),
        score: request.body?.score,
        latencyMs: request.body?.latencyMs,
        hintCount: request.body?.hintCount,
        eraserCount: request.body?.eraserCount,
        toolChangeCount: request.body?.toolChangeCount,
      });
      return reply.code(201).send(attempt);
    } catch (error) {
      if (error instanceof ProblemSessionNotFoundError) {
        return reply.code(404).send({ error: "Not found" });
      }
      throw error;
    }
  });

  app.post<{
    Params: { id: string };
    Body: AppendSnapshotBody;
  }>("/api/problem-sessions/:id/snapshots", { schema: appendSnapshotSchema }, async (request, reply) => {
    if (!request.body?.surfaceId || !request.body?.snapshotType) {
      return reply.code(400).send({ error: "surfaceId and snapshotType are required" });
    }
    const session = await store.getSession(request.params.id);
    const ownership = await requireSessionAccess(db, request, reply, session);
    if (!ownership) return;
    try {
      const snapshot = await store.appendSnapshot({
        problemSessionId: request.params.id,
        surfaceId: request.body.surfaceId,
        snapshotType: request.body.snapshotType,
        snapshot: request.body.snapshot ?? {},
        storageUrl: request.body.storageUrl,
        strokeCount: request.body.strokeCount,
      });
      // Sprint 09: audit emission for snapshot saves.
      void emitAuditEvent({
        actorRole: "service",
        action: "problem_session_snapshot_saved",
        resourceType: "problem_session_snapshot",
        resourceId: snapshot.id,
        metadata: {
          problemSessionId: snapshot.problemSessionId,
          surfaceId: snapshot.surfaceId,
          snapshotType: snapshot.snapshotType,
          strokeCount: snapshot.strokeCount,
        },
      });
      return reply.code(201).send(snapshot);
    } catch (error) {
      if (error instanceof ProblemSessionNotFoundError) {
        return reply.code(404).send({ error: "Not found" });
      }
      throw error;
    }
  });

  app.post<{ Params: { id: string } }>(
    "/api/problem-sessions/:id/complete",
    { schema: completeSessionSchema },
    async (request, reply) => {
      const existing = await store.getSession(request.params.id);
      const ownership = await requireSessionAccess(db, request, reply, existing);
      if (!ownership) return;
      // Idempotent (E3b): the session owner (tutor-svc homework end) may
      // replay its completion. An already-completed session answers as-is —
      // completedAt is not re-stamped and the signal emitter does not run
      // again (its outbox key is per session anyway).
      if (existing!.status === "completed") return existing;
      const session = await store.completeSession(request.params.id);
      if (!session) return reply.code(404).send({ error: "Not found" });
      // ADR 0011: durable (outbox-backed) recommendation-signal emission —
      // enqueue failures are logged, and the drain worker owns delivery.
      await maybeEmitRecommendationSignals(store, session.id, {
        db,
        log: request.log,
      });
      return session;
    },
  );

  app.get<{ Params: { learnerId: string }; Querystring: { limit?: number } }>(
    "/api/problem-sessions/learner/:learnerId/recent",
    { schema: recentSessionsSchema },
    async (request, reply) => {
      const ownership = await requireLearnerAccess(db, request, reply, request.params.learnerId);
      if (!ownership) return;
      const limit = request.query?.limit ?? 20;
      const sessions = await store.listRecentForLearner(ownership.learnerId, limit);
      return { sessions };
    },
  );
}
