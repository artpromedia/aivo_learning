/**
 * Round 2 / D2 — learner weekly highlights (mobile Messages, parent card).
 *
 *   GET /api/family/learners/:learnerId/weekly-highlights
 *
 * Decision (docs/redesign/backend-decisions-2026-11-02.md, "Weekly highlights
 * definition"): FACTS ONLY, computed from recorded events; no generated prose;
 * null/absent when not measured. So every item here is one recorded row,
 * named by its source table and id, stamped with the instant the source
 * recorded it, and labelled with an i18n KEY plus params — never a sentence.
 * Nothing is ranked, chosen or summarised: an item is in the list because it
 * happened inside the window.
 *
 * Window: the VIEWER's current week, Monday 00:00 to next Monday 00:00
 * (half-open) in the viewer's time zone, resolved exactly like the therapist
 * "today" (lib/therapy.ts `resolveViewerTimeZone`: stored profile zone, then
 * a validated `?tz=` hint, then UTC — never the server's zone).
 *
 * Facts:
 *   - lessonsCompleted: lesson_sessions rows whose completed_at is in the
 *     window (the completion instant is the event).
 *   - skillsMastered: skills whose FIRST mastered evidence
 *     (adaptive_mastery_evidence.outcome mastered_independent |
 *     mastered_with_support) was recorded in the window. A skill mastered
 *     before the window and re-confirmed in it is not "newly" mastered. The
 *     name comes from the canonical skill graphs (@aivo/skill-graphs); a
 *     skill id the graphs do not know keeps `skillName: null`.
 *   - streak: the learner_streaks row as recorded (current/longest days,
 *     last active date). No row → null.
 *   - goalProgress: goal_progress_measurements rows whose occurred_at is in
 *     the window. Goal data is its own tier (THERAPY_GOALS_READ); a reader
 *     whose grant does not cover goals gets `goalProgress: null` with reason
 *     `not_permitted`.
 *
 * "Not measured" is distinct from "measured zero": a learner with NO lesson
 * sessions at all gets `lessonsCompleted: null` (reason no_lesson_records);
 * a learner with sessions but none completed this week gets count 0.
 *
 * Authorization: the canonical learner read policy (PROGRESS_READ, @aivo/db),
 * so a caregiver reads it exactly when the parent's grant carries a progress
 * key. Denials are 403 with the policy reason as `code`; an authorization
 * lookup that fails, or a source that cannot be read, is 503
 * `temporarily_unavailable` — never an empty success.
 */
import type { FastifyInstance, FastifyRequest } from "fastify";
import { and, asc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import {
  adaptiveMasteryEvidence,
  goalProgressMeasurements,
  learnerStreaks,
  lessonSessions,
  therapyGoals,
} from "@aivo/db";
import { SEED_GRAPHS, type Skill } from "@aivo/skill-graphs";
import { authenticateRequest } from "../auth.js";
import { authorizeLearnerReadTiers, PROGRESS_READ, THERAPY_GOALS_READ } from "../lib/learner-read-access.js";
import { resolveViewerTimeZone, startOfDayInZone, type DayRange } from "../lib/therapy.js";
import { errorResponse } from "./schemas.js";
import { familyRouteLog } from "../lib/route-log.js";

type FamilyDb = ReturnType<typeof import("@aivo/db").createDb>;

export const WEEKLY_HIGHLIGHTS_CONTRACT = "learner-weekly-highlights.v1" as const;
/** Upper bound on items per fact; exceeding it is reported (`truncated`), never hidden. */
export const HIGHLIGHT_ITEM_LIMIT = 50;
const MASTERED_OUTCOMES = ["mastered_independent", "mastered_with_support"] as const;

export type NotMeasuredReason =
  | "no_lesson_records"
  | "no_mastery_evidence"
  | "no_streak_record"
  | "no_goals"
  | "not_permitted";

export interface WeekRange extends DayRange {
  weekStartsOn: "monday";
}

/**
 * The half-open Monday-to-Monday week containing `instant` in `timeZone`.
 * Day starts come from `startOfDayInZone`, so a DST change inside the week
 * still yields the true local midnights (the week is 167 or 169 hours long).
 */
export function weekRangeInZone(
  instant: Date,
  timeZone: string,
  source: DayRange["timeZoneSource"] = "user_profile",
): WeekRange {
  const today = startOfDayInZone(instant, timeZone);
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(instant);
  const offset = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(weekday);
  const daysBack = offset < 0 ? 0 : offset;
  // Probe at local midday of the target day so a ±1h DST shift never lands
  // the probe on the neighbouring date.
  const start = startOfDayInZone(new Date(today.getTime() - daysBack * 86_400_000 + 12 * 3_600_000), timeZone);
  const endExclusive = startOfDayInZone(new Date(start.getTime() + 7 * 86_400_000 + 12 * 3_600_000), timeZone);
  return { start, endExclusive, timeZone, timeZoneSource: source, weekStartsOn: "monday" };
}

let skillIndex: Map<string, Skill> | null = null;
/** Canonical skill names: every seed graph's skills by id (first graph wins on a duplicate id). */
export function canonicalSkill(skillId: string): Skill | null {
  if (!skillIndex) {
    skillIndex = new Map();
    for (const graph of SEED_GRAPHS) {
      for (const skill of graph.skills) if (!skillIndex.has(skill.id)) skillIndex.set(skill.id, skill);
    }
  }
  return skillIndex.get(skillId) ?? null;
}

const iso = (d: Date | string | null | undefined): string | null =>
  d == null ? null : (d instanceof Date ? d : new Date(d)).toISOString();

function newest(...values: Array<string | null>): string | null {
  let best: string | null = null;
  for (const v of values) if (v && (!best || v > best)) best = v;
  return best;
}

/** One source read failed; the whole read fails closed (503). */
export class HighlightsSourceError extends Error {
  constructor(readonly source: string, readonly cause: unknown) {
    super(`highlights source ${source} unavailable`);
  }
}

async function readSource<T>(source: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    throw new HighlightsSourceError(source, err);
  }
}

export async function loadWeeklyHighlights(
  db: FamilyDb,
  learnerId: string,
  week: WeekRange,
  opts: { goals: boolean },
) {
  const notMeasured: Array<{ fact: string; reason: NotMeasuredReason }> = [];
  const inWindow = (col: any) => and(gte(col, week.start), lt(col, week.endExclusive));

  // ── Lessons completed ────────────────────────────────────────────────────
  const [anyLesson] = await readSource("lesson_sessions", () =>
    db.select({ id: lessonSessions.id }).from(lessonSessions).where(eq(lessonSessions.learnerId, learnerId)).limit(1),
  );
  let lessonsCompleted: null | { count: number; truncated: boolean; items: unknown[] } = null;
  let lessonsAsOf: string | null = null;
  if (!anyLesson) {
    notMeasured.push({ fact: "lessonsCompleted", reason: "no_lesson_records" });
  } else {
    const rows = await readSource("lesson_sessions", () =>
      db
        .select({ id: lessonSessions.id, subject: lessonSessions.subject, completedAt: lessonSessions.completedAt })
        .from(lessonSessions)
        .where(and(eq(lessonSessions.learnerId, learnerId), inWindow(lessonSessions.completedAt)))
        .orderBy(asc(lessonSessions.completedAt), asc(lessonSessions.id))
        .limit(HIGHLIGHT_ITEM_LIMIT + 1),
    );
    const [{ n } = { n: 0 }] = await readSource("lesson_sessions", () =>
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(lessonSessions)
        .where(and(eq(lessonSessions.learnerId, learnerId), inWindow(lessonSessions.completedAt))),
    );
    const kept = rows.slice(0, HIGHLIGHT_ITEM_LIMIT);
    lessonsCompleted = {
      count: Number(n),
      truncated: rows.length > HIGHLIGHT_ITEM_LIMIT,
      items: kept.map((r) => ({
        kind: "lesson_completed",
        source: "lesson_sessions",
        sourceId: r.id,
        at: iso(r.completedAt),
        labelKey: "highlights.lessonCompleted",
        params: { subject: r.subject },
      })),
    };
    lessonsAsOf = iso(kept[kept.length - 1]?.completedAt ?? null);
  }

  // ── Skills newly mastered ────────────────────────────────────────────────
  const [anyEvidence] = await readSource("adaptive_mastery_evidence", () =>
    db
      .select({ id: adaptiveMasteryEvidence.id })
      .from(adaptiveMasteryEvidence)
      .where(eq(adaptiveMasteryEvidence.learnerId, learnerId))
      .limit(1),
  );
  let skillsMastered: null | { count: number; truncated: boolean; items: unknown[] } = null;
  let governedSkillsMastered: null | { count: number; truncated: boolean; items: unknown[] } = null;
  let masteryAsOf: string | null = null;
  if (!anyEvidence) {
    notMeasured.push({ fact: "skillsMastered", reason: "no_mastery_evidence" });
  } else {
    // The FIRST mastered row per skill (DISTINCT ON keeps the earliest), then
    // only those whose first mastery falls inside the window.
    const firsts = (await readSource("adaptive_mastery_evidence", () =>
      db
        .selectDistinctOn([adaptiveMasteryEvidence.skillId], {
          id: adaptiveMasteryEvidence.id,
          skillId: adaptiveMasteryEvidence.skillId,
          subjectKey: adaptiveMasteryEvidence.subjectKey,
          outcome: adaptiveMasteryEvidence.outcome,
          standardCode: adaptiveMasteryEvidence.standardCode,
          createdAt: adaptiveMasteryEvidence.createdAt,
        })
        .from(adaptiveMasteryEvidence)
        .where(
          and(
            eq(adaptiveMasteryEvidence.learnerId, learnerId),
            inArray(adaptiveMasteryEvidence.outcome, [...MASTERED_OUTCOMES]),
            lt(adaptiveMasteryEvidence.createdAt, week.endExclusive),
          ),
        )
        .orderBy(asc(adaptiveMasteryEvidence.skillId), asc(adaptiveMasteryEvidence.createdAt), asc(adaptiveMasteryEvidence.id)),
    )) as Array<{ id: string; skillId: string; subjectKey: string; outcome: string; standardCode: string | null; createdAt: Date }>;
    const fresh = firsts
      .filter((r) => new Date(r.createdAt) >= week.start)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || a.id.localeCompare(b.id));
    const kept = fresh.slice(0, HIGHLIGHT_ITEM_LIMIT);
    const formatSkillHighlight = (r: (typeof fresh)[number]) => {
      const skill = canonicalSkill(r.skillId);
      return {
        kind: "skill_mastered",
        source: "adaptive_mastery_evidence",
        sourceId: r.id,
        at: iso(r.createdAt),
        skillId: r.skillId,
        skillName: skill?.title ?? null,
        skillNameSource: skill ? "skill_graph" : null,
        subjectKey: r.subjectKey,
        standardCode: r.standardCode ?? null,
        outcome: r.outcome,
        labelKey: "highlights.skillMastered",
        params: { skillId: r.skillId, skillName: skill?.title ?? null, outcome: r.outcome },
      };
    };
    skillsMastered = {
      count: fresh.length,
      truncated: fresh.length > HIGHLIGHT_ITEM_LIMIT,
      items: kept.map(formatSkillHighlight),
    };
    // G3: Governed newly attained independent mastery (excludes supported practice and non-standard bridge rows).
    const firstIndependent = (await readSource("adaptive_mastery_evidence", () =>
      db
        .selectDistinctOn([adaptiveMasteryEvidence.skillId], {
          id: adaptiveMasteryEvidence.id,
          skillId: adaptiveMasteryEvidence.skillId,
          subjectKey: adaptiveMasteryEvidence.subjectKey,
          outcome: adaptiveMasteryEvidence.outcome,
          standardCode: adaptiveMasteryEvidence.standardCode,
          createdAt: adaptiveMasteryEvidence.createdAt,
        })
        .from(adaptiveMasteryEvidence)
        .where(
          and(
            eq(adaptiveMasteryEvidence.learnerId, learnerId),
            eq(adaptiveMasteryEvidence.outcome, "mastered_independent"),
            lt(adaptiveMasteryEvidence.createdAt, week.endExclusive),
          ),
        )
        .orderBy(asc(adaptiveMasteryEvidence.skillId), asc(adaptiveMasteryEvidence.createdAt), asc(adaptiveMasteryEvidence.id)),
    )) as Array<{ id: string; skillId: string; subjectKey: string; outcome: string; standardCode: string | null; createdAt: Date }>;
    const freshGoverned = firstIndependent
      .filter((r) => new Date(r.createdAt) >= week.start && (r.standardCode !== null || Boolean(canonicalSkill(r.skillId))))
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || a.id.localeCompare(b.id));
    const keptGoverned = freshGoverned.slice(0, HIGHLIGHT_ITEM_LIMIT);
    governedSkillsMastered = {
      count: freshGoverned.length,
      truncated: freshGoverned.length > HIGHLIGHT_ITEM_LIMIT,
      items: keptGoverned.map(formatSkillHighlight),
    };
    masteryAsOf = iso(kept[kept.length - 1]?.createdAt ?? null);
  }

  // ── Streak ───────────────────────────────────────────────────────────────
  const [streakRow] = await readSource("learner_streaks", () =>
    db
      .select({
        id: learnerStreaks.id,
        currentStreak: learnerStreaks.currentStreak,
        longestStreak: learnerStreaks.longestStreak,
        lastActiveDate: learnerStreaks.lastActiveDate,
        updatedAt: learnerStreaks.updatedAt,
      })
      .from(learnerStreaks)
      .where(eq(learnerStreaks.learnerId, learnerId))
      .limit(1),
  );
  const streak = streakRow
    ? {
        kind: "streak",
        source: "learner_streaks",
        sourceId: streakRow.id,
        at: iso(streakRow.updatedAt),
        currentDays: streakRow.currentStreak ?? 0,
        longestDays: streakRow.longestStreak ?? null,
        lastActiveDate: streakRow.lastActiveDate ?? null,
        labelKey: "highlights.streak",
        params: { days: streakRow.currentStreak ?? 0 },
      }
    : null;
  if (!streak) notMeasured.push({ fact: "streak", reason: "no_streak_record" });

  // ── Goal progress events ─────────────────────────────────────────────────
  let goalProgress: null | { count: number; truncated: boolean; items: unknown[] } = null;
  let goalsAsOf: string | null = null;
  if (!opts.goals) {
    notMeasured.push({ fact: "goalProgress", reason: "not_permitted" });
  } else {
    const [anyGoal] = await readSource("therapy_goals", () =>
      db.select({ id: therapyGoals.id }).from(therapyGoals).where(eq(therapyGoals.learnerId, learnerId)).limit(1),
    );
    if (!anyGoal) {
      notMeasured.push({ fact: "goalProgress", reason: "no_goals" });
    } else {
      const rows = await readSource("goal_progress_measurements", () =>
        db
          .select({
            id: goalProgressMeasurements.id,
            goalId: goalProgressMeasurements.goalId,
            domain: goalProgressMeasurements.domain,
            measureKind: goalProgressMeasurements.measureKind,
            value: goalProgressMeasurements.value,
            unit: goalProgressMeasurements.unit,
            direction: goalProgressMeasurements.direction,
            evidenceChannel: goalProgressMeasurements.evidenceChannel,
            isBaseline: goalProgressMeasurements.isBaseline,
            occurredAt: goalProgressMeasurements.occurredAt,
          })
          .from(goalProgressMeasurements)
          .where(and(eq(goalProgressMeasurements.learnerId, learnerId), inWindow(goalProgressMeasurements.occurredAt)))
          .orderBy(asc(goalProgressMeasurements.occurredAt), asc(goalProgressMeasurements.id))
          .limit(HIGHLIGHT_ITEM_LIMIT + 1),
      );
      const [{ n } = { n: 0 }] = await readSource("goal_progress_measurements", () =>
        db
          .select({ n: sql<number>`count(*)::int` })
          .from(goalProgressMeasurements)
          .where(and(eq(goalProgressMeasurements.learnerId, learnerId), inWindow(goalProgressMeasurements.occurredAt))),
      );
      const kept = rows.slice(0, HIGHLIGHT_ITEM_LIMIT);
      goalProgress = {
        count: Number(n),
        truncated: rows.length > HIGHLIGHT_ITEM_LIMIT,
        items: kept.map((r) => ({
          kind: "goal_progress_measured",
          source: "goal_progress_measurements",
          sourceId: r.id,
          at: iso(r.occurredAt),
          goalId: r.goalId,
          domain: r.domain,
          measureKind: r.measureKind,
          value: r.value,
          unit: r.unit,
          direction: r.direction,
          evidenceChannel: r.evidenceChannel,
          isBaseline: r.isBaseline,
          labelKey: "highlights.goalProgressMeasured",
          params: { measureKind: r.measureKind, value: r.value, unit: r.unit },
        })),
      };
      goalsAsOf = iso(kept[kept.length - 1]?.occurredAt ?? null);
    }
  }

  return {
    facts: { lessonsCompleted, skillsMastered, governedSkillsMastered, streak, goalProgress },
    notMeasured,
    sourceAsOf: newest(lessonsAsOf, masteryAsOf, streak?.at ?? null, goalsAsOf),
  };
}

const factList = { type: ["object", "null"], additionalProperties: true } as const;

export const getLearnerWeeklyHighlightsSchema = {
  tags: ["Family"],
  operationId: "getLearnerWeeklyHighlights",
  summary: "GET /api/family/learners/:learnerId/weekly-highlights",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  querystring: {
    type: "object",
    additionalProperties: true,
    properties: { tz: { type: "string" } },
  },
  response: {
    200: {
      type: "object",
      required: ["contract", "learnerId", "window", "facts", "notMeasured", "readAt", "sourceAsOf"],
      additionalProperties: true,
      properties: {
        contract: { type: "string" },
        learnerId: { type: "string" },
        window: { type: "object", additionalProperties: true },
        facts: {
          type: "object",
          additionalProperties: true,
          properties: {
            lessonsCompleted: factList,
            skillsMastered: factList,
            governedSkillsMastered: factList,
            streak: factList,
            goalProgress: factList,
          },
        },
        notMeasured: { type: "array", items: { type: "object", additionalProperties: true } },
        readAt: { type: "string" },
        sourceAsOf: { type: ["string", "null"] },
      },
    },
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    503: errorResponse,
  },
} as const;

export async function registerWeeklyHighlightsRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: FamilyDb }).db;

  async function viewerWeek(request: FastifyRequest, userId: string, now: Date): Promise<WeekRange> {
    const hint = (request.query as { tz?: string } | undefined)?.tz ?? null;
    const { timeZone, source } = await resolveViewerTimeZone(db, userId, hint);
    return weekRangeInZone(now, timeZone, source);
  }

  app.get(
    "/api/family/learners/:learnerId/weekly-highlights",
    { schema: getLearnerWeeklyHighlightsSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      reply.header("cache-control", "private, no-store");
      const { learnerId } = request.params as { learnerId: string };
      const unavailable = (source: string) =>
        reply.code(503).send({ error: "temporarily_unavailable", code: "temporarily_unavailable", source, retryable: true });

      let tiers;
      try {
        tiers = await authorizeLearnerReadTiers(db, claims, learnerId, PROGRESS_READ, { goals: THERAPY_GOALS_READ });
      } catch {
        return unavailable("authorization");
      }
      if (!tiers.allow) {
        if (tiers.decision.reason === "authorization_unavailable") return unavailable("authorization");
        return reply.code(403).send({ error: "Access denied", code: tiers.decision.reason });
      }

      const now = new Date();
      try {
        const week = await viewerWeek(request, claims.sub, now);
        const out = await loadWeeklyHighlights(db, learnerId, week, { goals: tiers.extras.goals });
        return {
          contract: WEEKLY_HIGHLIGHTS_CONTRACT,
          learnerId,
          window: {
            start: week.start.toISOString(),
            endExclusive: week.endExclusive.toISOString(),
            timeZone: week.timeZone,
            timeZoneSource: week.timeZoneSource,
            weekStartsOn: week.weekStartsOn,
          },
          facts: out.facts,
          notMeasured: out.notMeasured,
          readAt: new Date().toISOString(),
          sourceAsOf: out.sourceAsOf,
        };
      } catch (err) {
        const source = err instanceof HighlightsSourceError ? err.source : "highlights";
        familyRouteLog.logger.warn({ source, err: (err as Error)?.message }, "weekly highlights unavailable");
        return unavailable(source);
      }
    },
  );
}

