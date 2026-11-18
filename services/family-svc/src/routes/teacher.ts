import { FastifyInstance } from "fastify";
import { eq, and, isNull, desc, inArray, sql } from "drizzle-orm";
import {
  learners,
  brainStates,
  iepGoals,
  classrooms,
  classroomEnrollments,
  teacherParentInvites,
  lessonSessions,
  gradebookEntries,
  syllabusUploads,
  holidayLearningPlans,
  holidayLearningPlanItems,
  holidayLearningPreferences,
} from "@aivo/db";
import {
  HOLIDAY_FOCUS_MODES,
  canonicalizeSubject,
  type HolidayFocusMode,
  type TeacherHolidaySummary,
} from "@aivo/aivo-intelligence-contracts";
import { authenticateRequest, isUuid } from "../auth.js";
import {
  authorizeLearnerReadTiers,
  sendLearnerReadDenied,
  IEP_GOALS_READ,
  REPORTS_READ,
} from "../lib/learner-read-access.js";
import { storeSyllabus } from "../lib/syllabus-storage.js";
import { extractSyllabusText, alignSyllabus, type SyllabusAlignmentEntry } from "../lib/syllabus-alignment.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { gradeBandLabel } from "../lib/grade-display.js";
import {
  averageMastery,
  masteryAttention,
  normalizeMasteryPct,
  LOW_MASTERY_PCT,
  type MasteryAttention,
  type MasteryMeasurement,
} from "../lib/mastery.js";
import {
  loadRosterFacts,
  pageRoster,
  resolvePageSize,
  type RosterFacts,
  type RosterLearnerFacts,
} from "../lib/teacher-roster.js";
import { getTeacherAttentionCountSchema, getTeacherSyllabusSchema, getTeacherTodaySchema, postTeacherSyllabusSchema } from "./schemas.js";
import {
  TODAY_MAX_LIMIT,
  TodayUnavailableError,
  buildTodayQueue,
  type TodayRole,
} from "../lib/teacher-today.js";
import { familyRouteLog } from "../lib/route-log.js";
import { todayInTimezone } from "../lib/holiday-calendar.js";
import { isFamilyFlagKilled, isFamilyTenantFlagEnabled } from "../lib/tenant-flags.js";
import { isItemQuarantined } from "./holiday-plans.js";

/**
 * A mastery BAND, only where there is a measurement to band.
 *
 * Returns null for an unmeasured learner. It used to be called with the 0 an
 * empty mastery map averaged to, so every unassessed learner was banded
 * "new" — a claim about a child derived from the absence of data.
 */
function level(pct: number | null): "new" | "building" | "on_grade" | "advanced" | null {
  if (pct === null) return null;
  if (pct >= 85) return "advanced";
  if (pct >= 70) return "on_grade";
  if (pct >= 40) return "building";
  return "new";
}

/**
 * The row badge, derived from the SAME measurement that decides the attention
 * list, so the two can never disagree. Every kind is now a true statement:
 *
 *   not_started    — no lesson session rows at all (shipped kind, preserved).
 *   low_mastery    — a CURRENT measurement below the threshold (shipped kind,
 *                    preserved). This used to fire on the 0 that "no
 *                    evidence" averaged to, so a learner nobody had assessed
 *                    was reported as working below 40% mastery.
 *   mastery_stale  — a real measurement too old to present as the present
 *                    level. Actionable: re-assess.
 *   not_measured   — the learner IS working, but nothing has been measured.
 *                    D03: "needs a first assessment, not intervention."
 */
function attentionFlag(
  mastery: MasteryMeasurement,
  attention: MasteryAttention,
  lastActiveAt: string | null,
): { kind: string; tag: string; note: string; tone: "warn" | "info" | "ok" } | undefined {
  if (attention === "measured_difficulty") {
    return {
      kind: "low_mastery",
      tag: "Support",
      note: `Mastery below ${LOW_MASTERY_PCT}%`,
      tone: "warn",
    };
  }
  if (attention === "needs_first_evidence") {
    return !lastActiveAt
      ? { kind: "not_started", tag: "Not started", note: "No lessons yet", tone: "info" }
      : { kind: "not_measured", tag: "Assess", note: "No mastery observations yet", tone: "info" };
  }
  if (!lastActiveAt) {
    return { kind: "not_started", tag: "Not started", note: "No lessons yet", tone: "info" };
  }
  if (mastery.status === "stale") {
    return {
      kind: "mastery_stale",
      tag: "Re-assess",
      note:
        mastery.ageDays !== null
          ? `Mastery last measured ${mastery.ageDays} days ago`
          : "Mastery measurement is out of date",
      tone: "info",
    };
  }
  return undefined;
}

/**
 * One roster row, as D03's `RosterRowVM`: the measurement travels WITH its
 * status, observation count and age, so a client renders a neutral
 * "Insufficient evidence" chip (no % bar) or "64% · stale — 21 days old"
 * instead of having to guess what a bare number means.
 */
function projectRosterRow(f: RosterLearnerFacts) {
  const attention = masteryAttention(f.mastery);
  const flag = attentionFlag(f.mastery, attention, f.lastActiveAt);
  return {
    id: f.id,
    name: f.name,
    initials: initials(f.name),
    avatarColor: COLORS[f.name.length % COLORS.length],
    focus: gradeBandLabel(f.gradeLevel) || "Learner",
    hasIep: f.goalsCount > 0,
    // null, never 0, when there is no evidence — and the status says why.
    masteryPct: f.mastery.value,
    masteryLevel: level(f.mastery.value),
    mastery: {
      status: f.mastery.status,
      value: f.mastery.value,
      observationCount: f.mastery.observationCount,
      lastObservedAt: f.mastery.lastObservedAt,
      ageDays: f.mastery.ageDays,
    },
    attention,
    lastActive: f.lastActiveAt ? f.lastActiveAt.slice(0, 10) : "—",
    lastActiveAt: f.lastActiveAt,
    ...(flag ? { flag } : {}),
    goalsCount: f.goalsCount,
    // The REAL provenance, not a hardcoded "district".
    provisioning: f.source,
  };
}

type RosterRow = ReturnType<typeof projectRosterRow>;
const COLORS = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];
function initials(name: string): string {
  return (name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("") || "?").toUpperCase();
}

/** A teacher-calendar source that could not be read (the read fails closed with 503). */
class CalendarSourceError extends Error {
  constructor(
    readonly source: "iep" | "meetings" | "lessons",
    readonly cause: unknown,
  ) {
    super(`calendar source ${source} unavailable`);
  }
}

/**
 * C8 TeacherCalendar: which time/duration/location fields each event kind's
 * source can carry. Stated once so the client never infers a time or place
 * that no source stores.
 */
export const TEACHER_CALENDAR_COVERAGE = [
  { kind: "iep", time: false, duration: false, location: false, reason: "derived annual review date (latest IEP goal update + 1 year); no meeting time, length or room is stored" },
  { kind: "meetings", time: true, duration: false, location: false, reason: "parent-invite expiry is a deadline instant; it has no length and no place" },
  { kind: "lessons", time: true, duration: true, location: false, reason: "lesson sessions store start and completion; duration is null until the session completes; lessons are in-app, no location is stored" },
] as const;

/** Measured lesson length in whole minutes, or null when not measured (never 0-as-unknown). */
export function lessonDurationMinutes(
  startedAt: Date | string,
  completedAt: Date | string | null | undefined,
  durationSeconds: number | null | undefined,
): number | null {
  if (completedAt) {
    const ms = new Date(completedAt).getTime() - new Date(startedAt).getTime();
    if (Number.isFinite(ms) && ms >= 0) return Math.round(ms / 60_000);
  }
  if (typeof durationSeconds === "number" && durationSeconds > 0) return Math.round(durationSeconds / 60);
  return null;
}

/** Composite teacher roster + KPIs (M4/Phase-2): the teacher's ACCEPTED learners, with mastery
 * (brain_states) and IEP (iep_goals) joined into the frontend RosterStudent / Kpi shapes. */
export async function registerTeacherRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;

  /**
   * The teacher's roster facts, assembled in SIX flat statements regardless of
   * roster size (see ../lib/teacher-roster.ts). The previous implementation
   * ran four sequential statements PER LEARNER over an unbounded id list, and
   * all six endpoints below called it — the gradebook added a fifth per
   * learner on top, so one gradebook request on a 300-learner roster issued
   * over 1500 statements.
   */
  async function rosterFacts(teacher: { sub: string; tenantId: string }, now: Date = new Date()): Promise<RosterFacts> {
    return loadRosterFacts(db, teacher, now);
  }

  /**
   * The roster, or the uniform `authorization_unavailable` denial when the
   * relationship lookup fails: a roster that cannot be DECIDED is not served
   * as empty (which reads as "no students") nor as a 500 a client might
   * retry around — it is a closed read. Returns null after replying.
   */
  async function rosterFactsOr403(
    teacher: { sub: string; tenantId: string },
    reply: any,
  ): Promise<RosterFacts | null> {
    try {
      return await rosterFacts(teacher);
    } catch {
      sendLearnerReadDenied(reply, { allow: false, reason: "authorization_unavailable" });
      return null;
    }
  }

  /** Project the facts into roster rows, in the loader's stable (name, id) order. */
  async function roster(teacher: { sub: string; tenantId: string }): Promise<RosterRow[]> {
    const facts = await rosterFacts(teacher);
    return facts.learners.map(projectRosterRow);
  }

  /** `roster`, failing closed like `rosterFactsOr403`. */
  async function rosterOr403(
    teacher: { sub: string; tenantId: string },
    reply: any,
  ): Promise<RosterRow[] | null> {
    const facts = await rosterFactsOr403(teacher, reply);
    return facts ? facts.learners.map(projectRosterRow) : null;
  }

  /** Start of "today" in server time — the boundary for the Active-today KPI. */
  function startOfToday(): Date {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }

  function normalizeHolidayFocus(raw: unknown): HolidayFocusMode {
    const val = String(raw ?? "").trim().toLowerCase();
    if (val === "preview") return "prepare";
    if ((HOLIDAY_FOCUS_MODES as readonly string[]).includes(val)) {
      return val as HolidayFocusMode;
    }
    return "balanced";
  }

  async function loadTeacherHolidaySummaries(
    learnerIds: readonly string[],
    fallbackTenantId: string | null,
  ): Promise<Map<string, TeacherHolidaySummary>> {
    const summaries = new Map<string, TeacherHolidaySummary>();
    if (learnerIds.length === 0 || isFamilyFlagKilled("holidayPlans")) {
      return summaries;
    }
    try {
      const activePlans = await db
        .select({
          id: holidayLearningPlans.id,
          learnerId: holidayLearningPlans.learnerId,
          tenantId: holidayLearningPlans.tenantId,
          learnerTenantId: learners.tenantId,
          startDate: holidayLearningPlans.startDate,
          endDate: holidayLearningPlans.endDate,
          timezone: holidayLearningPlans.timezone,
          sourceSnapshot: holidayLearningPlans.sourceSnapshot,
        })
        .from(holidayLearningPlans)
        .leftJoin(learners, eq(learners.id, holidayLearningPlans.learnerId))
        .where(
          and(
            inArray(holidayLearningPlans.learnerId, [...learnerIds]),
            eq(holidayLearningPlans.status, "ACTIVE"),
          ),
        )
        .orderBy(desc(holidayLearningPlans.updatedAt), desc(holidayLearningPlans.id));

      if (activePlans.length === 0) return summaries;

      const tenantFlagCache = new Map<string, boolean>();
      const checkTenantEnabled = async (tenantId: string | null): Promise<boolean> => {
        const key = tenantId ?? "__null__";
        const cached = tenantFlagCache.get(key);
        if (cached !== undefined) return cached;
        const enabled = await isFamilyTenantFlagEnabled(db, tenantId, "holidayPlans");
        tenantFlagCache.set(key, enabled);
        return enabled;
      };

      const matchedByLearner = new Map<string, (typeof activePlans)[number]>();
      for (const plan of activePlans) {
        if (matchedByLearner.has(plan.learnerId)) continue;
        const effectiveTenantId = plan.learnerTenantId ?? plan.tenantId ?? fallbackTenantId ?? null;
        if (!(await checkTenantEnabled(effectiveTenantId))) continue;
        const today = todayInTimezone(String(plan.timezone ?? "America/Chicago"));
        const start = String(plan.startDate);
        const end = String(plan.endDate);
        if (start <= today && today <= end) {
          matchedByLearner.set(plan.learnerId, plan);
        }
      }

      if (matchedByLearner.size === 0) return summaries;

      const matchedLearnerIds = [...matchedByLearner.keys()];
      const matchedPlanIds = [...matchedByLearner.values()].map((p) => p.id);

      const [prefRows, itemRows] = await Promise.all([
        db
          .select({
            learnerId: holidayLearningPreferences.learnerId,
            planningMode: holidayLearningPreferences.planningMode,
          })
          .from(holidayLearningPreferences)
          .where(inArray(holidayLearningPreferences.learnerId, matchedLearnerIds)),
        db
          .select({
            planId: holidayLearningPlanItems.planId,
            subject: holidayLearningPlanItems.subject,
            adaptationPlan: holidayLearningPlanItems.adaptationPlan,
          })
          .from(holidayLearningPlanItems)
          .where(inArray(holidayLearningPlanItems.planId, matchedPlanIds)),
      ]);

      const prefByLearner = new Map<string, string | null>();
      for (const p of prefRows) {
        prefByLearner.set(p.learnerId, p.planningMode ?? null);
      }

      const subjectsByPlan = new Map<string, Set<string>>();
      for (const item of itemRows) {
        if (isItemQuarantined(item)) continue;
        const canonical = canonicalizeSubject(item.subject);
        if (!canonical) continue;
        let bucket = subjectsByPlan.get(item.planId);
        if (!bucket) {
          bucket = new Set<string>();
          subjectsByPlan.set(item.planId, bucket);
        }
        bucket.add(canonical);
      }

      for (const [learnerId, plan] of matchedByLearner.entries()) {
        const snapshot = (plan.sourceSnapshot ?? {}) as Record<string, any>;
        const rawFocus =
          prefByLearner.get(learnerId) ??
          snapshot?.preferences?.focus ??
          snapshot?.focus ??
          "balanced";
        const focus = normalizeHolidayFocus(rawFocus);
        const subjects = [...(subjectsByPlan.get(plan.id) ?? [])].sort().slice(0, 6);
        summaries.set(learnerId, { focus, subjects });
      }
      return summaries;
    } catch (err) {
      familyRouteLog.logger.warn({ err }, "teacher roster: family holiday summary lookup failed");
      return new Map();
    }
  }

  /**
   * Roster list — D03's `RosterPage`: bounded, paginated, and each row
   * carries its mastery STATUS so "no evidence" renders as a neutral chip
   * rather than a 0% bar.
   *
   * Back-compatible: a caller that passes no paging parameters still gets the
   * bare array the shipped clients expect. `?page=1` (or a cursor) opts into
   * the paged envelope, so the web and mobile rosters can adopt it without a
   * flag-day change to every caller.
   */
  app.get("/api/family/teacher/students", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const query = (request.query ?? {}) as { cursor?: string; limit?: string; page?: string };
    const facts = await rosterFactsOr403(claims, reply);
    if (!facts) return;
    const rows = facts.learners.map(projectRosterRow);
    const paged = query.cursor !== undefined || query.limit !== undefined || query.page !== undefined;
    if (!paged) {
      const summaries = await loadTeacherHolidaySummaries(
        rows.map((r) => r.id),
        claims.tenantId ?? null,
      );
      return rows.map((r) => ({ ...r, familyHolidayPlan: summaries.get(r.id) ?? null }));
    }
    const page = pageRoster(rows, query.cursor ?? null, resolvePageSize(query.limit), facts.truncated);
    const summaries = await loadTeacherHolidaySummaries(
      page.rows.map((r) => r.id),
      claims.tenantId ?? null,
    );
    return {
      ...page,
      rows: page.rows.map((r) => ({ ...r, familyHolidayPlan: summaries.get(r.id) ?? null })),
    };
  });

  app.get("/api/family/teacher/kpis", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const facts = await rosterFactsOr403(claims, reply);
    if (!facts) return;
    const students = facts.learners;
    const withIep = students.filter((s) => s.goalsCount > 0).length;
    // Averaged over the learners actually MEASURED, not over the roster: the
    // old denominator was students.length, so every unassessed learner pulled
    // the class average down as if they had scored 0 — and with nobody
    // measured the KPI read a confident "0%".
    const avg = averageMastery(students.map((s) => s.mastery));
    // Active today = learners with a REAL lesson session since midnight (was
    // fabricated as the roster size).
    const activeToday = students.filter(
      (s) => s.lastActiveAt && new Date(s.lastActiveAt) >= startOfToday(),
    ).length;
    return [
      { label: "Students", value: String(students.length), partial: facts.truncated },
      { label: "On IEP", value: String(withIep), partial: facts.truncated },
      {
        label: "Avg mastery",
        // No measurement is "—", never "0%".
        value: avg.pct === null ? "—" : `${avg.pct}%`,
        detail:
          avg.pct === null
            ? "No mastery observations yet"
            : `Across ${avg.measured} of ${avg.total} learners`,
        partial: facts.truncated,
      },
      { label: "Active today", value: String(activeToday), partial: facts.truncated },
    ];
  });

  /**
   * Count of roster learners that need the teacher's attention.
   *
   * This is the SAME rule the roster already applies — `flag` is set for a
   * learner who has never started, or one working below 40% mastery — counted
   * server-side so a client can render the nav badge without pulling the whole
   * roster on every foreground, and so the number is the service's assertion
   * rather than a client's interpretation of it.
   *
   * The nav registry has declared `attention.count` on the teacher's home
   * destination all along; there was no endpoint behind it, so the badge
   * rendered nothing rather than a number invented on the device.
   */
  app.get("/api/family/teacher/attention-count", { schema: getTeacherAttentionCountSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const facts = await rosterFactsOr403(claims, reply);
    if (!facts) return;
    // Both D03 lists are "needs a look", so the badge counts both — but a
    // measured difficulty and a missing first assessment stay separable.
    const rows = facts.learners.map(projectRosterRow);
    const difficulty = rows.filter((r) => r.attention === "measured_difficulty").length;
    const needsEvidence = rows.filter((r) => r.attention === "needs_first_evidence").length;
    return {
      count: rows.filter((r) => Boolean(r.flag)).length,
      measuredDifficulty: difficulty,
      needsFirstEvidence: needsEvidence,
      // A roster past the scan bound yields a PARTIAL count; saying so beats
      // publishing a number that is quietly wrong.
      partial: facts.truncated,
    };
  });

  /**
   * Redesign B3 — the ranked "today" queue behind the teacher home's ONE
   * primary action (lib/teacher-today.ts holds the ranking rule). Teacher
   * and therapist sessions only; scope is their own caseload. Any source
   * that cannot be read fails the whole read with 503 — the client then
   * shows "Open students", never "nothing to do".
   */
  app.get("/api/family/teacher/today", { schema: getTeacherTodaySchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    reply.header("cache-control", "private, no-store");
    const claimRole = String(claims.role ?? "").toUpperCase();
    const role: TodayRole | null = claimRole === "TEACHER" ? "teacher" : claimRole === "THERAPIST" ? "therapist" : null;
    if (!role || !isUuid(claims.sub) || !isUuid(claims.tenantId)) {
      return reply.code(403).send({ error: "forbidden", code: "teacher_today.role_forbidden" });
    }
    const rawLimit = (request.query as { limit?: string } | undefined)?.limit;
    let limit: number | undefined;
    if (rawLimit !== undefined && rawLimit !== "") {
      const n = Number(rawLimit);
      if (!Number.isInteger(n) || n < 1 || n > TODAY_MAX_LIMIT) {
        return reply.code(422).send({ error: "validation", code: "invalid_limit", max: TODAY_MAX_LIMIT });
      }
      limit = n;
    }
    try {
      return await buildTodayQueue({ db, role, viewerUserId: claims.sub, tenantId: claims.tenantId, limit });
    } catch (err) {
      if (err instanceof TodayUnavailableError) {
        familyRouteLog.logger.warn({ source: err.source }, "teacher today source unavailable");
        return reply.code(503).send({
          error: "temporarily_unavailable",
          code: "temporarily_unavailable",
          source: err.source,
          retryable: true,
        });
      }
      throw err;
    }
  });

  // Teacher reports KPIs + list (getTeacherReportKpis / listTeacherReports), from the roster.
  app.get("/api/family/teacher/report-kpis", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const facts = await rosterFactsOr403(claims, reply);
    if (!facts) return;
    const students = facts.learners;
    const avg = averageMastery(students.map((s) => s.mastery));
    return [
      { label: "Reports", value: String(students.length), partial: facts.truncated },
      { label: "Students covered", value: String(students.length), partial: facts.truncated },
      {
        label: "Avg mastery",
        value: avg.pct === null ? "—" : `${avg.pct}%`,
        detail:
          avg.pct === null
            ? "No mastery observations yet"
            : `Across ${avg.measured} of ${avg.total} learners`,
        partial: facts.truncated,
      },
      {
        label: "On IEP",
        value: String(students.filter((s) => s.goalsCount > 0).length),
        partial: facts.truncated,
      },
    ];
  });

  app.get("/api/family/teacher/reports", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const students = await rosterOr403(claims, reply);
    if (!students) return;
    // Reports are generated on demand from live data — stamp them with the
    // learner's real last activity (or now for not-yet-active learners), not a
    // fabricated list-index date.
    return students.map((s) => ({
      id: `rpt-teacher-${s.id}`, learnerId: s.id, title: `${s.name} — Progress Report`,
      type: "progress", generatedAt: s.lastActiveAt ?? new Date().toISOString(),
    }));
  });

  // Mastery gradebook (getTeacherGradebook) — AIVO's native, mastery-driven gradebook: each
  // roster learner's per-skill mastery (gradebook_entries), pivoted by subject for the grid.
  // masteryScore is normalised to a 0–100 percentage.
  app.get("/api/family/teacher/gradebook", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const query = (request.query ?? {}) as { cursor?: string; limit?: string; page?: string };
    const facts = await rosterFactsOr403(claims, reply);
    if (!facts) return;
    const rows = facts.learners.map(projectRosterRow);
    // Page the learners FIRST, then read skills for just that page: the whole
    // gradebook used to be assembled for every learner on every request, one
    // query per learner on top of the roster's four.
    const paged = query.cursor !== undefined || query.limit !== undefined || query.page !== undefined;
    const page = pageRoster(rows, query.cursor ?? null, resolvePageSize(query.limit), facts.truncated);
    const visible = paged ? page.rows : rows;
    const ids = visible.map((r) => r.id);

    const subjects = new Set<string>();
    const learnersOut = [];
    // ONE statement for the page's skill rows, replacing one per learner.
    const entryRows = ids.length
      ? await db
          .select({
            learnerId: gradebookEntries.learnerId,
            subject: gradebookEntries.subject,
            skill: gradebookEntries.skill,
            masteryScore: gradebookEntries.masteryScore,
            trend: gradebookEntries.trend,
            lastAssessedAt: gradebookEntries.lastAssessedAt,
          })
          .from(gradebookEntries)
          .where(inArray(gradebookEntries.learnerId, ids))
      : [];
    const entriesByLearner = new Map<string, typeof entryRows>();
    for (const e of entryRows) {
      const list = entriesByLearner.get(e.learnerId) ?? [];
      list.push(e);
      entriesByLearner.set(e.learnerId, list);
    }

    for (const s of visible) {
      // A missing score is UNKNOWN, not zero: `?? 0` used to enter a real 0%
      // into the skill grid and into every average computed from it.
      const mapped = (entriesByLearner.get(s.id) ?? [])
        .map((e) => ({
          subject: e.subject,
          skill: e.skill,
          mastery: e.masteryScore === null || e.masteryScore === undefined
            ? null
            : normalizeMasteryPct(Number(e.masteryScore)),
          trend: e.trend ?? "stable",
          lastAssessedAt: e.lastAssessedAt ? new Date(e.lastAssessedAt).toISOString() : null,
        }))
        .map((e) => ({ ...e, mastery: e.mastery === null ? null : Math.round(e.mastery) }));
      mapped.forEach((e) => subjects.add(e.subject));
      const bySubject: Record<string, number[]> = {};
      for (const e of mapped) if (e.mastery !== null) (bySubject[e.subject] ??= []).push(e.mastery);
      const subjectAvgs: Record<string, number> = {};
      for (const [subj, arr] of Object.entries(bySubject)) {
        subjectAvgs[subj] = Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
      }
      const scored = mapped.filter((e) => e.mastery !== null);
      // Skill rows when there are any, else the brain-state measurement —
      // and null, NOT 0, when neither exists.
      const avgMastery = scored.length
        ? Math.round(scored.reduce((a, e) => a + (e.mastery ?? 0), 0) / scored.length)
        : s.mastery.value;
      learnersOut.push({
        learnerId: s.id,
        name: s.name,
        hasIep: s.hasIep,
        avgMastery,
        // The grid needs to know WHY a cell is blank.
        masteryStatus: scored.length > 0 ? "measured" : s.mastery.status,
        observationCount: scored.length > 0 ? scored.length : s.mastery.observationCount,
        subjectAvgs,
        entries: mapped,
      });
    }
    return {
      subjects: Array.from(subjects).sort(),
      learners: learnersOut,
      ...(paged ? { cursor: page.cursor, total: page.total, truncated: page.truncated } : {}),
    };
  });

  // Report data for a single learner (getTeacherReportData) → the real content the web renders
  // into a downloadable PDF (overall mastery + per-goal IEP progress). Authorized to the
  // teacher's own roster. Replaces the previous title/date-only client synthesis.
  //
  // Audit A01 (C01 fix rounds 1-2): the roster row is necessary but not
  // sufficient. The read is decided by the canonical policy (REPORTS_READ,
  // with the IEP rows tiered on IEP_GOALS_READ). Since the roster itself is
  // now the canonical teacher decision (F1), a teacher whose relationship the
  // parent REVOKED / SUSPENDED, or whose grant expired, is no longer on it —
  // and is denied with THAT reason, the same one the per-learner reads give.
  // The fall-through for a denied decision is keyed on the roster row's
  // PROVENANCE (F4): a learner rostered through a classroom enrollment is
  // read on the enrollment (the enrollment is the relationship; the district
  // ends it by removing the enrollment); an invited-only row must carry an
  // allowing decision, and its IEP tier is projected only when that decision
  // covers it (`withheld` otherwise — never a placeholder "no IEP").
  app.get("/api/family/teacher/reports/:learnerId/data", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };
    const tiers = await authorizeLearnerReadTiers(db, claims, learnerId, REPORTS_READ, { iep: IEP_GOALS_READ });
    const students = await rosterOr403(claims, reply);
    if (!students) return;
    const onRoster = students.find((s) => s.id === learnerId);
    if (!onRoster) {
      // Not on the roster. An ended relationship names its reason (as every
      // per-learner read does); anything else is the uniform no-relationship
      // denial — the same body a non-existent learner id produces.
      const reason =
        !tiers.allow && tiers.decision.reason.startsWith("policy.denied_status_")
          ? tiers.decision.reason
          : ("no_relationship" as const);
      return sendLearnerReadDenied(reply, { allow: false, reason });
    }
    const enrolled = onRoster.provisioning === "classroom" || onRoster.provisioning === "both";
    if (!tiers.allow && !enrolled) return sendLearnerReadDenied(reply, tiers.decision);
    const iepAllowed = tiers.allow ? tiers.extras.iep : enrolled;
    const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
    const goals = iepAllowed
      ? await db
          .select({
            domain: iepGoals.domain,
            goalText: iepGoals.goalText,
            currentProgress: iepGoals.currentProgress,
            status: iepGoals.status,
            targetCriteria: iepGoals.targetCriteria,
          })
          .from(iepGoals)
          .where(eq(iepGoals.learnerId, learnerId))
      : null;
    return {
      learnerId,
      learnerName: onRoster.name,
      gradeLevel: learner?.gradeLevel ?? null,
      // null when nothing is measured. This report is printed and put in a
      // file about a child, so an unmeasured learner must not print
      // "Overall mastery: 0%" — `mastery` carries the status and the
      // observation count so the document can state what it rests on.
      masteryPct: onRoster.mastery.value,
      mastery: onRoster.mastery,
      generatedAt: new Date().toISOString(),
      // IEP existence and goal rows ride only on the IEP policy; when the
      // reader's authority does not cover them they are OMITTED (never a
      // placeholder "no IEP") and named in `withheld`.
      ...(goals
        ? {
            hasIep: goals.length > 0,
            goals: goals.map((g) => ({
              domain: g.domain ?? "General",
              goal: g.goalText,
              // An unrecorded goal progress is UNKNOWN, not 0% progress toward a
              // legally binding objective.
              progress: g.currentProgress ?? null,
              status: g.status ?? "active",
              target: g.targetCriteria ?? null,
            })),
          }
        : { withheld: ["hasIep", "goals"] }),
    };
  });

  // Teacher calendar (listTeacherCalendar) — real, derived events across the roster:
  //  • iep      — annual IEP review due (latest goal update + 1 year) for learners on an IEP
  //  • meetings — pending parent-invite expiries (actionable deadlines)
  //  • lessons  — recent lesson sessions
  // Returns ISO-dated events; the frontend buckets them by day for the month grid + an
  // upcoming list. Replaces the previously hardcoded calendar.
  //
  // C1/C8 (mobile TeacherCalendar), additive only — the `events[]` items keep
  // every existing field. A source that cannot be read fails the whole read
  // with `503 temporarily_unavailable` (plus `source`), never `{events: []}`.
  // Each event gains `startsAt` (a real instant, or null when the source only
  // has a date), `allDay`, `durationMinutes` (null when not measured) and
  // `location` (always null: no source stores one). `coverage` names, per
  // kind, which of those fields its source can carry, so the client never
  // reads a missing time as "midnight" or a missing place as "nowhere".
  app.get("/api/family/teacher/calendar", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    reply.header("cache-control", "private, no-store");
    const calendarUnavailable = (source: string, err: unknown) => {
      familyRouteLog.logger.warn({ source, err: (err as Error)?.message }, "teacher calendar source unavailable");
      return reply.code(503).send({ error: "temporarily_unavailable", code: "temporarily_unavailable", source, retryable: true });
    };
    let students: RosterRow[];
    try {
      students = (await rosterFacts(claims)).learners.map(projectRosterRow);
    } catch (err) {
      return calendarUnavailable("roster", err);
    }
    try {
      return await buildTeacherCalendar(claims, students);
    } catch (err) {
      return calendarUnavailable(err instanceof CalendarSourceError ? err.source : "calendar", err instanceof CalendarSourceError ? err.cause : err);
    }
  });

  async function readSource<T>(source: "iep" | "meetings" | "lessons", run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (err) {
      throw new CalendarSourceError(source, err);
    }
  }

  async function buildTeacherCalendar(claims: { sub: string; tenantId: string }, students: RosterRow[]) {
    const nameById = new Map(students.map((s) => [s.id, s.name]));
    type CalendarEvent = {
      id: string;
      title: string;
      date: string;
      kind: "iep" | "lessons" | "meetings";
      learnerId?: string;
      startsAt: string | null;
      allDay: boolean;
      durationMinutes: number | null;
      location: null;
    };
    const events: CalendarEvent[] = [];

    // IEP reviews — annual cadence from the most recent goal update. ONE
    // aggregate for the whole roster; this used to be an ordered read per
    // learner on an already per-learner-assembled roster. A derived DATE:
    // no time of day, duration or place is stored for it.
    const iepLearnerIds = students.filter((s) => s.hasIep).map((s) => s.id);
    if (iepLearnerIds.length) {
      const latest = await readSource("iep", () =>
        db
          .select({
            learnerId: iepGoals.learnerId,
            updatedAt: sql<Date | null>`max(${iepGoals.updatedAt})`,
          })
          .from(iepGoals)
          .where(inArray(iepGoals.learnerId, iepLearnerIds))
          .groupBy(iepGoals.learnerId),
      );
      for (const row of latest as Array<{ learnerId: string; updatedAt: Date | null }>) {
        if (!row.updatedAt) continue;
        const due = new Date(row.updatedAt);
        if (Number.isNaN(due.getTime())) continue;
        due.setFullYear(due.getFullYear() + 1);
        events.push({
          id: `iep-${row.learnerId}`,
          title: `IEP review — ${nameById.get(row.learnerId) ?? "Learner"}`,
          date: due.toISOString(),
          kind: "iep",
          learnerId: row.learnerId,
          startsAt: null,
          allDay: true,
          durationMinutes: null,
          location: null,
        });
      }
    }

    // Meetings — pending parent invites expire (the teacher should follow up).
    // The expiry is a real instant (a deadline), so `startsAt` carries it; a
    // deadline has no duration and no place.
    const invites = await readSource("meetings", () =>
      db
        .select({
          id: teacherParentInvites.id,
          parentEmail: teacherParentInvites.parentEmail,
          expiresAt: teacherParentInvites.expiresAt,
          learnerId: teacherParentInvites.learnerId,
        })
        .from(teacherParentInvites)
        .where(and(eq(teacherParentInvites.teacherUserId, claims.sub), eq(teacherParentInvites.status, "PENDING"))),
    );
    for (const inv of invites) {
      const at = new Date(inv.expiresAt).toISOString();
      events.push({
        id: `invite-${inv.id}`,
        title: `Parent invite expires — ${inv.parentEmail}`,
        date: at,
        kind: "meetings",
        learnerId: inv.learnerId ?? undefined,
        startsAt: at,
        allDay: false,
        durationMinutes: null,
        location: null,
      });
    }

    // Lessons — recent sessions across the roster. Start time is stored; the
    // duration is measured only once the session completed (completed_at, or
    // a non-zero duration_seconds) — otherwise it is null, never 0.
    const learnerIds = students.map((s) => s.id);
    if (learnerIds.length) {
      const sessions = await readSource("lessons", () =>
        db
          .select({
            id: lessonSessions.id,
            learnerId: lessonSessions.learnerId,
            startedAt: lessonSessions.startedAt,
            completedAt: lessonSessions.completedAt,
            durationSeconds: lessonSessions.durationSeconds,
          })
          .from(lessonSessions)
          .where(inArray(lessonSessions.learnerId, learnerIds))
          .orderBy(desc(lessonSessions.startedAt))
          .limit(20),
      );
      for (const ses of sessions) {
        const at = new Date(ses.startedAt).toISOString();
        events.push({
          id: `lesson-${ses.id}`,
          title: `Lesson — ${nameById.get(ses.learnerId) ?? "Learner"}`,
          date: at,
          kind: "lessons",
          learnerId: ses.learnerId,
          startsAt: at,
          allDay: false,
          durationMinutes: lessonDurationMinutes(ses.startedAt, ses.completedAt, ses.durationSeconds),
          location: null,
        });
      }
    }

    return {
      events,
      // Additive (C1/C8).
      state: events.length === 0 ? ("empty" as const) : ("ok" as const),
      readAt: new Date().toISOString(),
      coverage: TEACHER_CALENDAR_COVERAGE,
    };
  }


  // Syllabus upload (uploadSyllabus) → real S3 (Hetzner) when configured, local dir otherwise.
  // Each upload persists a syllabus_uploads row and runs the deterministic tutor-subject
  // alignment pass (lib/syllabus-alignment.ts) so the response — and the GET list below —
  // reports what actually happened: "aligned" (>=1 subject matched) or "stored" (no match).
  // bodyLimit: the UI advertises files up to 20 MB; base64 JSON inflates ~4/3, so allow 30 MB.
  app.post("/api/family/teacher/syllabus", { schema: postTeacherSyllabusSchema, bodyLimit: 30 * 1024 * 1024 }, async (request, reply) => {
    // Legacy-write deprecation (syllabus-sync WS7): syllabus_uploads is a
    // display-only store superseded by the canonical curriculum pipeline
    // (0181 backfilled it). Behavior is unchanged through the sunset window;
    // responses carry RFC 8594 Deprecation/Sunset headers.
    reply.header("Deprecation", "true");
    reply.header("Sunset", "Tue, 30 Jun 2026 00:00:00 GMT");
    reply.header("Link", '<docs/curriculum-sync-holiday-learning/target-architecture.md>; rel="deprecation"');
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const body = (request.body ?? {}) as { filename?: string; contentBase64?: string; contentType?: string };
    if (!body.contentBase64) return reply.code(400).send({ error: "contentBase64 required" });
    const buf = Buffer.from(body.contentBase64, "base64");
    const filename = body.filename ?? "syllabus.pdf";
    const contentType = body.contentType ?? "application/pdf";
    const stored = await storeSyllabus(claims.sub, filename, buf, contentType);

    // Deterministic subject alignment (keyword scan over extracted text + filename).
    // extractSyllabusText is async: DOCX unzip is in-process, but scanned
    // PDFs/images may shell out to feature-detected OCR CLIs (bounded timeouts).
    const { text } = await extractSyllabusText(buf, contentType, filename);
    const alignment = alignSyllabus(text);
    const status = alignment.length > 0 ? "aligned" : "stored";

    const [row] = await db
      .insert(syllabusUploads)
      .values({
        tenantId: isUuid(claims.tenantId) ? claims.tenantId : null,
        teacherUserId: claims.sub,
        filename,
        contentType,
        storageKey: stored.key,
        bytes: buf.length,
        alignment,
        status,
      })
      .returning();

    await emitFamilyAudit({
      db,
      request,
      eventType: "TEACHER_SYLLABUS_UPLOADED",
      tenantId: claims.tenantId || null,
      // Syllabus uploads are teacher-scoped (not tied to one learner); the
      // empty learner sentinel matches the helper's required field shape.
      learnerId: "",
      resourceId: stored.key,
      details: {
        filename,
        contentType,
        storage: stored.storage,
        bytes: buf.length,
        status,
        alignedSubjects: alignment.map((a) => a.subject),
      },
    });

    return {
      uploaded: true,
      key: stored.key,
      url: stored.url,
      storage: stored.storage,
      id: row.id,
      status,
      alignment,
    };
  });

  // Syllabus list (listSyllabusUploads) — the teacher's OWN uploads with their real
  // alignment + status, newest first. `alignedSubjects` is the deduped union of matched
  // subjects across uploads (recency order) for downstream consumers (teacher home).
  app.get("/api/family/teacher/syllabus", { schema: getTeacherSyllabusSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const rows = await db
      .select()
      .from(syllabusUploads)
      .where(eq(syllabusUploads.teacherUserId, claims.sub))
      .orderBy(desc(syllabusUploads.uploadedAt));
    const alignedSubjects: string[] = [];
    const uploads = rows.map((r) => {
      const alignment = (r.alignment ?? []) as SyllabusAlignmentEntry[];
      for (const a of alignment) if (!alignedSubjects.includes(a.subject)) alignedSubjects.push(a.subject);
      return {
        id: r.id,
        filename: r.filename,
        contentType: r.contentType,
        bytes: r.bytes,
        uploadedAt: new Date(r.uploadedAt).toISOString(),
        status: r.status,
        alignment,
      };
    });
    return { uploads, alignedSubjects };
  });
}
