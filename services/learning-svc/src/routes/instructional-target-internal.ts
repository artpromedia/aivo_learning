/**
 * CC5 (audit S1): GET /api/learning/internal/instructional-target
 *   ?tenantId=&learnerId=&subject=
 *
 * The target the Lesson Shell planner would teach this learner in this
 * subject today (`InstructionalTargetResponse`), for the web Today composer.
 * Built by services/today-instructional-target.ts from the resolution a
 * plain lesson launch uses.
 *
 * Service-to-service only: `x-service-token` must match the internal service
 * token and `x-internal-service` must name a web caller (`web-bff` or
 * `web-today-composer`). Tenant-scoped: the learner must belong to
 * `tenantId`, or the answer is 404 (another tenant's learner is never
 * acknowledged).
 *
 * Errors: 401 (the service's auth hook: no credentials or a wrong service
 * token); 400 invalid_request | unknown_subject; 403 forbidden (a valid token
 * from an unlisted caller, or a user's token); 404
 * learner_not_found; 409 profile_authority_withdrawn; 503
 * profile_temporarily_unavailable | instructional_target_unavailable (both
 * retryable). A caller keeps its own ordering on any non-200.
 */
import type { FastifyInstance } from "fastify";
import { matchesInternalServiceToken } from "@aivo/security";
import { learningRouteLog } from "../lib/route-log.js";
import { computeTodayInstructionalTarget } from "../services/today-instructional-target.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

export const INSTRUCTIONAL_TARGET_PATH = "/api/learning/internal/instructional-target";
const INTERNAL_CALLERS = new Set(["web-bff", "web-today-composer"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function registerInstructionalTargetInternalRoutes(app: FastifyInstance, db: DbLike): void {
  app.get(INSTRUCTIONAL_TARGET_PATH, {
    schema: {
      tags: ["LessonShell"],
      operationId: "getInstructionalTargetInternal",
      querystring: {
        type: "object",
        required: ["tenantId", "learnerId", "subject"],
        properties: {
          tenantId: { type: "string" },
          learnerId: { type: "string" },
          subject: { type: "string", minLength: 1, maxLength: 64 },
        },
      },
    },
  }, async (request, reply) => {
    const token = request.headers["x-service-token"];
    const caller = request.headers["x-internal-service"];
    if (typeof caller !== "string" || !INTERNAL_CALLERS.has(caller) || typeof token !== "string" || !matchesInternalServiceToken(token)) {
      return reply.code(403).send({ code: "forbidden" });
    }
    const q = request.query as { tenantId: string; learnerId: string; subject: string };
    if (!UUID_RE.test(q.tenantId) || !UUID_RE.test(q.learnerId)) {
      return reply.code(400).send({ code: "invalid_request" });
    }
    try {
      const result = await computeTodayInstructionalTarget(db, {
        tenantId: q.tenantId,
        learnerId: q.learnerId,
        subject: q.subject,
        log: learningRouteLog.logger,
        correlationId: String(request.id),
      });
      switch (result.kind) {
        case "ok":
          return result.body;
        case "unknown_subject":
          return reply.code(400).send({ code: "unknown_subject" });
        case "learner_not_found":
          return reply.code(404).send({ code: "learner_not_found" });
        case "profile_temporarily_unavailable":
          return reply.code(503).send({ code: "profile_temporarily_unavailable", retryable: true });
        case "profile_authority_withdrawn":
          return reply.code(409).send({ code: "profile_authority_withdrawn", reason: result.reason });
      }
    } catch (err) {
      learningRouteLog.logger.warn(
        { event: "instructional_target.unavailable", learnerId: q.learnerId, err },
        "instructional target could not be computed; the caller keeps its own ordering",
      );
      return reply.code(503).send({ code: "instructional_target_unavailable", retryable: true });
    }
  });
}
