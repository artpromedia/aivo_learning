/**
 * Phase 9 — agentic capability discovery for lesson shells.
 *
 *   GET /api/tutor/agent/availability?tutorKey=X
 *     → { available, reason, reasonCode, profileVersion, sessionRoute }
 *
 * The single server-authoritative answer to "may this tutor serve
 * agentically right now?", combining BOTH gate layers exactly as the open
 * route enforces them (this endpoint can only mirror the gates, never
 * substitute for them — /open re-checks everything):
 *
 *   1. GLOBAL — `resolveAgenticAvailability()`: the operator rollout flag
 *      (tutorAgenticMode) AND the evidence gate (verified live-model
 *      scorecard). Fail-closed on both.
 *   2. PER-TUTOR — `resolveTutorAgentGate(tutorKey, db)`: active
 *      contract-valid TutorAgentProfile + AGENT_ENABLED_TUTORS
 *      certification boundary + operator pause/kill switch.
 *
 * Consumers (the web prepare backend; learning-svc later) surface the
 * result as `PrepareLessonResponse.agentic` so no client ever hardcodes
 * the agent path. `sessionRoute` is advertised only when available — a
 * withheld tutor gets the honest reason + machine reasonCode instead.
 *
 * NOT registered in index.ts by this change — the integrator wires
 * `registerAgentAvailabilityRoute(app, db)` alongside the other route
 * registrations (it sits behind the same global auth hook: callers are
 * service-token'd backends, never browsers).
 */
import type { FastifyInstance } from "fastify";
import { getTutorAgentProfile } from "../agent/profiles.js";
import { resolveTutorAgentGate } from "../agent/tutor-controls.js";
import {
  AGENT_SESSION_ROUTE,
  resolveAgenticAvailability,
} from "../agent/agentic-availability.js";

/** Wire shape consumed by the web prepare backend. */
export interface AgentAvailabilityResponse {
  available: boolean;
  /** Operator-readable reason for the decision (always present). */
  reason: string;
  /** Stable machine code: the per-tutor gate's codes, plus the two global
   *  layers ("flag_off" | "evidence_gate") and "available". */
  reasonCode: string;
  /** TutorAgentProfile version for traceability; null when no profile. */
  profileVersion: string | null;
  /** Agent session base path. Present only when available — an absent
   *  route is structurally uncallable, matching fail-closed discovery. */
  sessionRoute?: string;
}

const agentAvailabilitySchema = {
  tags: ["Tutor Agent"],
  operationId: "tutorAgentAvailability",
  summary: "GET /api/tutor/agent/availability",
  querystring: {
    type: "object",
    required: ["tutorKey"],
    additionalProperties: true,
    properties: { tutorKey: { type: "string" } },
  },
  response: {
    200: { type: "object", additionalProperties: true },
    // fast-json-stringify serializes only DECLARED properties — both the
    // handler's `{ error }` guard and Fastify's own validation `{ message }`
    // must be declared or the caller sees an empty body.
    400: {
      type: "object",
      additionalProperties: true,
      properties: {
        error: { type: "string" },
        message: { type: "string" },
        statusCode: { type: "number" },
        code: { type: "string" },
      },
    },
  },
} as const;

export function registerAgentAvailabilityRoute(app: FastifyInstance, db: any): void {
  app.get(
    "/api/tutor/agent/availability",
    { schema: agentAvailabilitySchema },
    async (request, reply): Promise<AgentAvailabilityResponse | void> => {
      const { tutorKey } = request.query as { tutorKey?: string };
      if (!tutorKey || typeof tutorKey !== "string") {
        return reply.code(400).send({ error: "tutorKey query parameter is required" });
      }
      const profileVersion = getTutorAgentProfile(tutorKey)?.profileVersion ?? null;

      // Layer 1 — global gates. Checked first so a platform-wide withdrawal
      // answers instantly (and identically for all 14 tutors) without a
      // controls-table read.
      const global = resolveAgenticAvailability();
      if (!global.available) {
        return {
          available: false,
          reason: global.reason,
          // Distinct codes so operators can tell "rollout flag off" from
          // "evidence missing/stale" without parsing prose.
          reasonCode: global.flagOn ? "evidence_gate" : "flag_off",
          profileVersion,
        };
      }

      // Layer 2 — per-tutor gate (profile validity, certification boundary,
      // pause/kill switch). One tutor's withdrawal never touches the rest.
      const gate = await resolveTutorAgentGate(tutorKey, db);
      if (!gate.available) {
        return {
          available: false,
          reason: gate.reason,
          reasonCode: gate.reasonCode,
          profileVersion,
        };
      }

      return {
        available: true,
        reason: gate.reason,
        reasonCode: gate.reasonCode,
        profileVersion,
        sessionRoute: AGENT_SESSION_ROUTE,
      };
    },
  );
}
