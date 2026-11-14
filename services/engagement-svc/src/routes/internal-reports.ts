/**
 * Internal reporting endpoint (reports-svc wiring, RS-P0 PR3-P0-01;
 * activity-based metrics B10/BR10).
 *
 * GET /api/internal/reports/engagement?tenantId= →
 *   { tenantId, dau, wau, mau, xpDau, xpWau, xpMau, enrolledLearners,
 *     cohortReturn30dPct, learningMinutes, learningMinutesBasis,
 *     attendanceProxyPct }
 *
 * Metric definitions (tenant-scoped at the query):
 *   - dau / wau / mau       → distinct learners with ≥1 ACTIVITY row in the
 *                             last 1 / 7 / 30 days, where activity is an
 *                             xp_events row OR a lesson_runs row with any
 *                             progress in the window. A learner who earned
 *                             no XP still counts when they actually worked
 *                             (BR10 — XP-event DAU missed unrewarded
 *                             activity).
 *   - xpDau / xpWau / xpMau → the old reward-activity counts, kept under
 *                             their honest name: distinct learners with
 *                             ≥1 xp_events row in the window.
 *   - enrolledLearners      → ALL learners enrolled in the tenant (the
 *                             cohort denominator; null when unreadable —
 *                             never silently zero or one hundred percent).
 *   - cohortReturn30dPct    → mau ÷ enrolledLearners: the cohort-return
 *                             rate whose denominator INCLUDES inactive
 *                             learners (BR10 — 99 inactive learners no
 *                             longer disappear from a 100-learner cohort).
 *   - learningMinutes       → Σ (completedAt − startedAt) over lesson_runs
 *                             completed in the last 30 days, with each
 *                             run's contribution CAPPED (a run left open
 *                             overnight cannot report its whole elapsed
 *                             span as learning). `learningMinutesBasis`
 *                             names the bound; this is bounded elapsed
 *                             time, not verified active learning.
 *   - attendanceProxyPct    → mean per-ACTIVE-learner share of weekday
 *                             active days over the last 30 days. Kept
 *                             under its proxy name on purpose: it says
 *                             nothing about inactive learners — that is
 *                             cohortReturn30dPct's job.
 *
 * Auth: INTERNAL_SERVICE_TOKEN bearer only; 503 fail-closed when unset.
 */
import type { FastifyInstance } from "fastify";
import { matchesLegacyInternalSecret } from "@aivo/security";
import { and, eq, gte, isNull, sql } from "drizzle-orm";
import { xpEvents, lessonRuns, learners } from "@aivo/db";

async function requireServiceToken(req: any, reply: any) {
  const expected = process.env.INTERNAL_SERVICE_TOKEN;
  if (!expected) {
    return reply.status(503).send({ error: "INTERNAL_SERVICE_TOKEN is not configured" });
  }
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ") || !matchesLegacyInternalSecret(auth.slice(7), expected)) {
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

/** Per-run cap on counted learning time: a paused/abandoned-open run can
 *  never report more than this as learning (BR10). */
const MAX_COUNTED_MS_PER_RUN = 60 * 60_000;
const LEARNING_MINUTES_BASIS =
  "completed-run elapsed time, capped at 60 minutes per run; bounded elapsed, not verified active time";

/**
 * Round 2 / R: activity of a learner released from the district (left /
 * graduated) is the family's, not the district's — it keeps happening in the
 * district tenant (the learner row is not moved) but never counts in the
 * tenant's engagement. Rows with no learner are kept.
 */
function notReleasedLearner(learnerColumn: any, tenantId: string, opts: { textColumn?: boolean } = {}) {
  // lesson_runs.learner_id is text; compare on text there (uuid elsewhere,
  // so the learners primary key stays usable).
  const match = opts.textColumn ? sql`rl.id::text = ${learnerColumn}` : sql`rl.id = ${learnerColumn}`;
  return sql`(${learnerColumn} IS NULL OR NOT EXISTS (
    SELECT 1 FROM learners rl
     WHERE ${match} AND rl.tenant_id = ${tenantId} AND rl.district_released_at IS NOT NULL
  ))`;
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

      // Reward activity (xp_events) — 30-day superset window; the day/week
      // windows derive from the same rows.
      const events: { learnerId: string; createdAt: Date }[] = await db
        .select({ learnerId: xpEvents.learnerId, createdAt: xpEvents.createdAt })
        .from(xpEvents)
        .where(
          and(eq(xpEvents.tenantId, tenantId), gte(xpEvents.createdAt, since30), notReleasedLearner(xpEvents.learnerId, tenantId)),
        );

      // Meaningful learning activity that may earn no XP: lesson runs with
      // any progress in the window (started, or created when start never
      // stamped). Same superset window.
      const runs: {
        learnerId: string | null;
        startedAt: string | null;
        completedAt: string | null;
        createdAt: string | null;
      }[] = await db
        .select({
          learnerId: lessonRuns.learnerId,
          startedAt: lessonRuns.startedAt,
          completedAt: lessonRuns.completedAt,
          createdAt: lessonRuns.createdAt,
        })
        .from(lessonRuns)
        .where(
          and(
            eq(lessonRuns.tenantId, tenantId),
            gte(lessonRuns.createdAt, since30.toISOString()),
            notReleasedLearner(lessonRuns.learnerId, tenantId, { textColumn: true }),
          ),
        );

      const day = new Set<string>();
      const week = new Set<string>();
      const month = new Set<string>();
      const xpDay = new Set<string>();
      const xpWeek = new Set<string>();
      const xpMonth = new Set<string>();
      const activeWeekdaysByLearner = new Map<string, Set<string>>();

      const markActivity = (learnerId: string, at: Date) => {
        month.add(learnerId);
        if (at >= since7) week.add(learnerId);
        if (at >= since1) day.add(learnerId);
        const dow = at.getUTCDay();
        if (dow !== 0 && dow !== 6) {
          const iso = at.toISOString().slice(0, 10);
          let days = activeWeekdaysByLearner.get(learnerId);
          if (!days) {
            days = new Set();
            activeWeekdaysByLearner.set(learnerId, days);
          }
          days.add(iso);
        }
      };

      for (const e of events) {
        markActivity(e.learnerId, e.createdAt);
        xpMonth.add(e.learnerId);
        if (e.createdAt >= since7) xpWeek.add(e.learnerId);
        if (e.createdAt >= since1) xpDay.add(e.learnerId);
      }
      let learningMs = 0;
      for (const run of runs) {
        const activityMs = Date.parse(run.startedAt ?? "") || Date.parse(run.createdAt ?? "");
        if (run.learnerId && Number.isFinite(activityMs)) {
          markActivity(run.learnerId, new Date(activityMs));
        }
        if (run.startedAt && run.completedAt) {
          const start = Date.parse(run.startedAt);
          const end = Date.parse(run.completedAt);
          if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
            learningMs += Math.min(end - start, MAX_COUNTED_MS_PER_RUN);
          }
        }
      }

      const schoolDays = weekdaysInWindow(since30, now);
      let attendanceProxyPct = 0;
      if (activeWeekdaysByLearner.size > 0 && schoolDays > 0) {
        let sum = 0;
        for (const days of activeWeekdaysByLearner.values()) sum += days.size / schoolDays;
        attendanceProxyPct = Math.round((sum / activeWeekdaysByLearner.size) * 100);
      }

      // Cohort denominator: EVERY enrolled learner, active or not. An
      // unreadable count is null — never a denominator quietly equal to the
      // active set.
      let enrolledLearners: number | null = null;
      try {
        const rows: Array<{ c: unknown }> = await db
          .select({ c: sql<number>`COUNT(*)::int` })
          .from(learners)
          .where(and(eq(learners.tenantId, tenantId), isNull(learners.districtReleasedAt)));
        const c = Number(rows?.[0]?.c);
        enrolledLearners = Number.isFinite(c) ? c : null;
      } catch {
        enrolledLearners = null;
      }
      const cohortReturn30dPct =
        enrolledLearners !== null && enrolledLearners > 0
          ? Math.round((month.size / enrolledLearners) * 100)
          : null;

      return reply.send({
        tenantId,
        dau: day.size,
        wau: week.size,
        mau: month.size,
        xpDau: xpDay.size,
        xpWau: xpWeek.size,
        xpMau: xpMonth.size,
        enrolledLearners,
        cohortReturn30dPct,
        learningMinutes: Math.round(learningMs / 60_000),
        learningMinutesBasis: LEARNING_MINUTES_BASIS,
        attendanceProxyPct,
      });
    },
  );
}
