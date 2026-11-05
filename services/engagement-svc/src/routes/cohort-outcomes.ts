/**
 * P7 (D03 handoff) — `engagement-cohort-outcomes.v1`:
 * `GET /api/engagement/operator/cohort-outcomes?windowDays=30`.
 *
 * Operator read of cohort abandonment. The tenant comes ONLY from the
 * authenticated operator token — never from query or body — and the caller
 * must hold district-oversight authority (DISTRICT_ADMIN / NONPROFIT_ADMIN /
 * FOUNDATION_ADMIN). Impersonation tokens are refused outright; reads need
 * no step-up.
 *
 * Abandonment is SERVER-defined, and the basis string states it verbatim:
 * a started lesson-shell run (a lesson_sessions row carrying the
 * `lessonShell` session data) counts once its 7-day resumable window has
 * elapsed; it is abandoned when it was never completed in that window.
 * Runs younger than 7 days are not yet classifiable and are excluded from
 * both counts. No classifiable runs → `{status:"not_measured"}`, never a
 * fabricated zero.
 *
 * `interventions` stays `{status:"not_measured"}` until the reviewed
 * interventions of B10.3–B10.5 exist — a panel must render "not available
 * yet", never an empty green state.
 */
import type { FastifyInstance } from "fastify";
import { and, eq, gte, lt, ne, sql } from "drizzle-orm";
import { learners, lessonSessions } from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

export const COHORT_OUTCOMES_CONTRACT = "engagement-cohort-outcomes.v1" as const;

const OVERSIGHT_ROLES = new Set(["DISTRICT_ADMIN", "NONPROFIT_ADMIN", "FOUNDATION_ADMIN"]);
const RESUMABLE_WINDOW_DAYS = 7;
const ABANDONMENT_BASIS =
  "lesson-shell runs started in the window whose 7-day resumable window has elapsed; " +
  "abandoned = never completed within that window. Younger runs are not yet classifiable " +
  "and are excluded from both counts.";

export function registerCohortOutcomeRoutes(app: FastifyInstance, db: any): void {
  app.get<{ Querystring: { windowDays?: string } }>(
    "/api/engagement/operator/cohort-outcomes",
    {
      schema: {
        tags: ["Engagement"],
        operationId: "getEngagementCohortOutcomes",
        summary:
          "District-oversight cohort abandonment/intervention outcomes (engagement-cohort-outcomes.v1)",
        response: {
          200: { type: "object", additionalProperties: true },
          400: { type: "object", additionalProperties: true },
          401: { type: "object", additionalProperties: true },
          403: { type: "object", additionalProperties: true },
          503: { type: "object", additionalProperties: true },
        },
      },
    },
    async (request, reply) => {
      if (!db) {
        return reply.code(503).send({ error: "engagement store unavailable", retryable: true });
      }
      const header = request.headers.authorization;
      if (!header?.startsWith("Bearer ")) {
        return reply.code(401).send({ error: "Missing authorization header" });
      }
      let claims: Record<string, unknown>;
      try {
        claims = (await verifyJWT(header.slice(7), { audience: BEARER_AUDIENCE })) as Record<string, unknown>;
      } catch {
        return reply.code(401).send({ error: "Invalid token" });
      }
      // An impersonation token never reads operator analytics — the acting
      // admin uses their own token (ADR "View As" keeps reads learner-scoped).
      if (claims.imp === true || typeof claims.act === "string") {
        return reply.code(403).send({ error: "impersonation tokens cannot read operator analytics", code: "impersonation_refused" });
      }
      const role = String(claims.role ?? "").toUpperCase();
      if (!OVERSIGHT_ROLES.has(role)) {
        return reply.code(403).send({ error: "district oversight role required", code: "forbidden" });
      }
      // Tenant from the TOKEN only — a query/body tenant is never read.
      const tenantId = typeof claims.tenantId === "string" ? claims.tenantId : "";
      if (!tenantId) {
        return reply.code(403).send({ error: "token carries no tenant scope", code: "forbidden" });
      }

      const rawWindow = (request.query ?? {}).windowDays;
      const windowDays =
        rawWindow === undefined ? 30 : Number.parseInt(String(rawWindow), 10);
      if (!Number.isInteger(windowDays) || windowDays < 1 || windowDays > 365) {
        return reply.code(400).send({ error: "windowDays must be an integer between 1 and 365" });
      }

      const now = new Date();
      const since = new Date(now.getTime() - windowDays * 86_400_000);
      const classifiableBefore = new Date(now.getTime() - RESUMABLE_WINDOW_DAYS * 86_400_000);

      let cohortSize: number | null = null;
      try {
        const [row] = await db
          .select({ n: sql<number>`count(*)::int` })
          .from(learners)
          .where(eq(learners.tenantId, tenantId));
        cohortSize = row?.n ?? null;
      } catch {
        cohortSize = null;
      }

      // Classifiable runs: started inside the window AND old enough for the
      // resumable window to have elapsed. The jsonb probe keeps this to
      // lesson-SHELL runs — plain stage sessions are a different lifecycle.
      let abandonment:
        | { startedRuns: number; abandonedRuns: number; abandonmentPct: number | null; basis: string }
        | { status: "not_measured" };
      try {
        const classifiable = and(
          eq(lessonSessions.tenantId, tenantId),
          gte(lessonSessions.startedAt, since),
          lt(lessonSessions.startedAt, classifiableBefore),
          sql`${lessonSessions.sessionData} ? 'lessonShell'`,
        );
        const [started] = await db
          .select({ n: sql<number>`count(*)::int` })
          .from(lessonSessions)
          .where(classifiable);
        const [abandoned] = await db
          .select({ n: sql<number>`count(*)::int` })
          .from(lessonSessions)
          .where(and(classifiable, ne(lessonSessions.status, "COMPLETED")));
        const startedRuns = started?.n ?? 0;
        const abandonedRuns = abandoned?.n ?? 0;
        abandonment =
          startedRuns > 0
            ? {
                startedRuns,
                abandonedRuns,
                abandonmentPct: Math.round((abandonedRuns / startedRuns) * 1000) / 10,
                basis: ABANDONMENT_BASIS,
              }
            : { status: "not_measured" as const };
      } catch (err) {
        request.log?.warn?.(
          { event: "engagement.cohort_outcomes_unreadable", tenantId, err: String(err) },
          "abandonment unreadable — reported not_measured, never fabricated",
        );
        abandonment = { status: "not_measured" as const };
      }

      return {
        contractVersion: COHORT_OUTCOMES_CONTRACT,
        tenantId,
        asOf: now.toISOString(),
        windowDays,
        cohortSize,
        abandonment,
        // B10.3–B10.5: no reviewed interventions exist yet; saying so is the
        // contract — an empty outcomes list would read as a measured zero.
        interventions: { status: "not_measured" as const },
      };
    },
  );
}
