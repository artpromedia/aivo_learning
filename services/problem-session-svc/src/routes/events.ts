import type { FastifyInstance } from "fastify";
import { emitAuditEvent } from "@aivo/audit-svc";
import {
  ProblemSessionNotFoundError,
  type ProblemSessionStore,
} from "../services/problem-session-store.js";
import { isLearningEventType } from "@aivo/events";
import { requireSessionAccess } from "../lib/learner-access.js";
import { appendEventSchema } from "./schemas.js";

interface AppendEventBody {
  eventType: string;
  payload?: Record<string, unknown>;
}

export function registerEventRoutes(
  app: FastifyInstance,
  store: ProblemSessionStore,
  db: any | null | undefined = null,
): void {
  app.post<{
    Params: { id: string };
    Body: AppendEventBody;
  }>("/api/problem-sessions/:id/events", { schema: appendEventSchema }, async (request, reply) => {
    const body = request.body ?? ({} as AppendEventBody);
    if (!body.eventType || typeof body.eventType !== "string") {
      return reply.code(400).send({ error: "eventType is required" });
    }
    if (!isLearningEventType(body.eventType)) {
      return reply.code(400).send({ error: `Unknown eventType: ${body.eventType}` });
    }
    // Resolve the session first so we know which learner/tenant it belongs to,
    // then assert the caller is permitted to write to it. A 401/403/404/503 is
    // emitted by the helper as appropriate.
    const session = await store.getSession(request.params.id);
    const ownership = await requireSessionAccess(db, request, reply, session);
    if (!ownership) return;
    try {
      const event = await store.appendEvent({
        problemSessionId: request.params.id,
        eventType: body.eventType,
        payload: body.payload,
      });
      // Audit emission for learning event appends (mirrors snapshot saves).
      void emitAuditEvent({
        tenantId: event.tenantId,
        learnerId: event.learnerId,
        actorRole: "service",
        action: "problem_session_event_appended",
        resourceType: "problem_session_event",
        resourceId: event.id,
        metadata: {
          problemSessionId: event.problemSessionId,
          eventType: event.eventType,
        },
      });
      return reply.code(201).send(event);
    } catch (error) {
      if (error instanceof ProblemSessionNotFoundError) {
        return reply.code(404).send({ error: "Not found" });
      }
      throw error;
    }
  });
}
