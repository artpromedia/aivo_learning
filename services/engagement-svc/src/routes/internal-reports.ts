/**
 * Internal reporting endpoint (reports-svc wiring, RS-P0 PR3-P0-01).
 *
 * GET /api/internal/reports/engagement?tenantId= →
 *   { tenantId, dau, wau, mau, learningMinutes, attendanceProxyPct }
 *
 * Metric definitions (engagement-derived, tenant-scoped at the query):
 *   - dau / wau / mau       → distinct learners with ≥1 xp_events row in the
 *                             last 1 / 7 / 30 days.
 *   - learningMinutes       → Σ (completedAt − startedAt) over lesson_runs
 *                             completed in the last 30 days (whole minutes).
 *   - attendanceProxyPct    → mean per-active-learner share of weekday
 *                             active days over the last 30 days: for each
 *                             learner active in the window, count distinct
 *                             weekdays-with-activity ÷ weekday count, then
 *                             average across active learners (0 when no
 *                             learner was active — a real zero).
 *
 * Auth: INTERNAL_SERVICE_TOKEN bearer only; 503 fail-closed when unset.
 */
import type { FastifyInstance } from "fastify";
import { and, eq, gte } from "drizzle-orm";
import { xpEvents, lessonRuns } from "@aivo/db";

async function requireServiceToken(req: any, reply: any) {
  const expected = process.env.INTERNAL_SERVICE_TOKEN;
  if (!expected) {
    return reply.status(503).send({ error: "INTERNAL_SERVICE_TOKEN is not configured" });
  }
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ") || auth.slice(7) !== expected) {
    return reply.status(401).send({ error: "Service token required" });
  }
}

function weekdaysInWindow(since: Date, until: Date): number {
  let n = 0;
  const d = new Date(Date.UTC(since.getUTCFullYear(), since.getUTCMonth(), since.getUTCDate()));
  while (d <= until) {
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) n++;
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return n;
}

export function registerInternalReportsRoutes(app: FastifyInstance, db: any): void {
  app.get<{ Querystring: { tenantId?: string } }>(
    "/api/internal/reports/engagement",
    { preHandler: requireServiceToken },
    async (req, reply) => {
      if (!db) {
        return reply.status(503).send({ error: "engagement-svc: database is not provisioned — reporting reads are unavailable" });
      }
      const tenantId = req.query.tenantId;
      if (!tenantId) return reply.status(400).send({ error: "tenantId is required" });

      const now = new Date();
      const since30 = new Date(now.getTime() - 30 * 86_400_000);
      const since7 = new Date(now.getTime() - 7 * 86_400_000);
      const since1 = new Date(now.getTime() - 1 * 86_400_000);

      // Active users from xp_events (tenant-scoped, 30-day superset window;
      // day/week windows are derived from the same rows).
      const events: { learnerId: string; createdAt: Date }[] = await db
        .select({ learnerId: xpEvents.learnerId, createdAt: xpEvents.createdAt })
        .from(xpEvents)
        .where(and(eq(xpEvents.tenantId, tenantId), gte(xpEvents.createdAt, since30)));

      const day = new Set<string>();
      const week = new Set<string>();
      const month = new Set<string>();
      const activeWeekdaysByLearner = new Map<string, Set<string>>();
      for (const e of events) {
        month.add(e.learnerId);
        if (e.createdAt >= since7) week.add(e.learnerId);
        if (e.createdAt >= since1) day.add(e.learnerId);
        const dow = e.createdAt.getUTCDay();
        if (dow !== 0 && dow !== 6) {
          const iso = e.createdAt.toISOString().slice(0, 10);
          let days = activeWeekdaysByLearner.get(e.learnerId);
          if (!days) {
            days = new Set();
            activeWeekdaysByLearner.set(e.learnerId, days);
          }
          days.add(iso);
        }
      }

      const schoolDays = weekdaysInWindow(since30, now);
      let attendanceProxyPct = 0;
      if (activeWeekdaysByLearner.size > 0 && schoolDays > 0) {
        let sum = 0;
        for (const days of activeWeekdaysByLearner.values()) sum += days.size / schoolDays;
        attendanceProxyPct = Math.round((sum / activeWeekdaysByLearner.size) * 100);
      }

      // Learning minutes from completed lesson runs (timestamps stored as
      // ISO text on lesson_runs).
      const runs: { startedAt: string | null; completedAt: string | null }[] = await db
        .select({ startedAt: lessonRuns.startedAt, completedAt: lessonRuns.completedAt })
        .from(lessonRuns)
        .where(and(eq(lessonRuns.tenantId, tenantId), gte(lessonRuns.createdAt, since30.toISOString())));

      let learningMs = 0;
      for (const run of runs) {
        if (!run.startedAt || !run.completedAt) continue;
        const start = Date.parse(run.startedAt);
        const end = Date.parse(run.completedAt);
        if (Number.isFinite(start) && Number.isFinite(end) && end > start) learningMs += end - start;
      }

      return reply.send({
        tenantId,
        dau: day.size,
        wau: week.size,
        mau: month.size,
        learningMinutes: Math.round(learningMs / 60_000),
        attendanceProxyPct,
      });
    },
  );
}
