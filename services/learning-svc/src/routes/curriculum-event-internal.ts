/**
 * CC9 (audit S4): POST /api/learning/internal/curriculum-event
 *
 * Withdraws ready reserve lessons the class curriculum has left (see
 * services/reserve-curriculum-events.ts for the rules). Body: the envelope
 * the curriculum publication outbox sends, `{eventType, payload}`, or
 * brain-svc's `{eventType: "pacing.plan.rebased", payload: {tenantId,
 * learnerIds, subject}}` after a pacing refresh.
 *
 * Service-to-service only: `x-service-token` must match the internal service
 * token and `x-internal-service` must name an outbox drain or brain-svc.
 *
 * Answers, in the outbox contract brain-svc's consumer uses: 200 applied or
 * skipped (a replay is a no-op, because only ready rows move); 400
 * invalid_event (never retried: the drain dead-letters it); 401 (the
 * service's auth hook); 403 forbidden; 503 retryable (the store failed, or the
 * live curriculum could not be read for a rebased learner).
 *
 * Nothing enqueues events for this route yet. The publication enqueue in
 * packages/db lands after family-svc's drain routes a `learning-svc`
 * audience, so no event is dead-lettered as unroutable.
 */
import type { FastifyInstance } from "fastify";
import { matchesInternalServiceToken } from "@aivo/security";
import { learningRouteLog } from "../lib/route-log.js";
import {
  CURRICULUM_EVENT_PATH,
  applyReserveCurriculumEvent,
  parseReserveCurriculumEvent,
} from "../services/reserve-curriculum-events.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

const INTERNAL_CALLERS = new Set(["family-svc", "identity-svc", "brain-svc"]);
const LOOSE = { type: "object", additionalProperties: true } as const;

export function registerCurriculumEventInternalRoutes(app: FastifyInstance, db: DbLike): void {
  app.post(CURRICULUM_EVENT_PATH, {
    schema: {
      tags: ["LessonReserve"],
      operationId: "ingestCurriculumEventForReserve",
      summary: "Withdraw reserve lessons the class curriculum has left (service only)",
      body: {
        type: "object",
        required: ["eventType", "payload"],
        properties: {
          eventType: { type: "string", minLength: 1, maxLength: 80 },
          payload: { type: "object", additionalProperties: true },
        },
      },
      response: { 200: LOOSE, 400: LOOSE, 401: LOOSE, 403: LOOSE, 503: LOOSE },
    },
  }, async (request, reply) => {
    const token = request.headers["x-service-token"];
    const caller = request.headers["x-internal-service"];
    if (typeof caller !== "string" || !INTERNAL_CALLERS.has(caller) || typeof token !== "string" || !matchesInternalServiceToken(token)) {
      return reply.code(403).send({ code: "forbidden" });
    }
    const body = request.body as { eventType: unknown; payload: unknown };
    const parsed = parseReserveCurriculumEvent(body.eventType, body.payload);
    if (!parsed.ok) {
      return reply.code(400).send({ code: "invalid_event", problems: parsed.problems });
    }
    try {
      const outcome = await applyReserveCurriculumEvent(db, parsed.event, { correlationId: String(request.id) });
      learningRouteLog.logger.info(
        { event: "lesson_reserve.curriculum_event", eventType: body.eventType, caller, ...outcome },
        "curriculum event applied to the lesson reserve",
      );
      if (outcome.status === "unavailable") {
        return reply.code(503).send({ code: "live_curriculum_unavailable", retryable: true, invalidated: outcome.invalidated, unresolvedLearners: outcome.unresolvedLearners });
      }
      return reply.code(200).send({ eventType: body.eventType, ...outcome });
    } catch (err) {
      learningRouteLog.logger.warn(
        { event: "lesson_reserve.curriculum_event_failed", eventType: body.eventType, err },
        "curriculum event could not be applied to the lesson reserve; the caller retries",
      );
      return reply.code(503).send({ code: "reserve_store_unavailable", retryable: true });
    }
  });
}
