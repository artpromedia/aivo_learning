/**
 * BX08 item 5 — the system proposes, the family decides once.
 *
 * `runHolidayLifecycleOnce` is the body of the fleet-safe
 * `holiday-plan-lifecycle` cron (src/index.ts). Three idempotent passes, all
 * dates in the LEARNER's timezone (the governing term calendar's, never UTC):
 *
 *   1. Propose — seven days before a detected school break (≥3 weekdays),
 *      when the effective holidayLearning setting is not `off` and no plan
 *      of ANY status exists for that (learner, break), ask brain-svc's
 *      DETERMINISTIC recommend route (include_break_targets: the next term at
 *      the child's own level — no model anywhere) and store the result as a
 *      PROPOSED plan (status DRAFT + source_snapshot.proposedBy = "system"),
 *      then notify the parent. A recommend failure persists nothing (the
 *      next tick retries) — a plan is never faked.
 *   2. Activate — system proposals only, on breakStart ≤ today < first
 *      school day: `automatic` moves DRAFT → APPROVED → ACTIVE;
 *      `ask_me` only moves a plan the parent APPROVED to ACTIVE; `off`
 *      and a still-DRAFT ask_me plan stay put. A declined plan is ENDED and
 *      never reaches this pass.
 *   3. End — every live plan (any origin) on/after the first school day:
 *      ACTIVE/PAUSED → ENDED via transitionHolidayPlan (reason break_over);
 *      DRAFT/APPROVED → the archive route's discard path.
 *
 * Every transition goes through transitionHolidayPlan (contract matrix);
 * the flag (AIVO_FEATURE_HOLIDAY_PLANS) gates the whole job.
 */
import { and, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import {
  appendAudit,
  auditEvents,
  classroomEnrollments,
  holidayLearningPlanItems,
  holidayLearningPlans,
  holidayLearningPreferences,
  holidayLearningProgressEvents,
  learnerSettings,
  learners,
  schoolCalendarBreaks,
  schoolCalendars,
  tenants,
  transitionHolidayPlan,
} from "@aivo/db";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { isUuid } from "../auth.js";
import { effectiveHolidayLearning, type HolidayLearning } from "../routes/parent-dashboard.js";
import {
  brainRecommendUrl,
  internalServiceToken,
  itemRowsFromDays,
  LIVE_PLAN_STATUSES,
  RECOMMEND_TIMEOUT_MS,
  recommendPreferencesBody,
  sanitizePreferences,
  validateDaysPayload,
  workloadCapForGrade,
} from "../routes/holiday-plans.js";
import {
  firstSchoolDayAfter,
  plusDaysIso,
  resolveEffectiveCalendar,
  todayInTimezone,
  weekdayCount,
  type EffectiveBreak,
  type EffectiveCalendar,
} from "./holiday-calendar.js";
import { notifyHolidayPlan } from "./holiday-notify.js";

export const HOLIDAY_PROPOSER_POLICY_VERSION = "holiday-proposer/1";
/** Proposals open this many days before the break's first day. */
export const PROPOSAL_LEAD_DAYS = 7;
/** A long weekend is not proposed. */
export const MIN_PROPOSAL_WEEKDAYS = 3;
/** Learners examined per propose pass (the rest wait for the next tick). */
const DEFAULT_LEARNER_LIMIT = 500;
const DEFAULT_PLAN_LIMIT = 500;

type Log = {
  info?: (o: unknown, m?: string) => void;
  warn: (o: unknown, m?: string) => void;
};

export interface HolidayLifecycleOptions {
  now?: Date;
  fetchImpl?: typeof fetch;
  log?: Log;
  env?: Record<string, string | undefined>;
  learnerLimit?: number;
  planLimit?: number;
  /** Scope every pass to these learners (tests, an operator's "run now" for one family). */
  onlyLearnerIds?: string[];
}

export interface HolidayLifecycleResult {
  enabled: boolean;
  proposed: number;
  activated: number;
  ended: number;
  failures: number;
  skipped: Record<string, number>;
}

const NIL_UUID = "00000000-0000-0000-0000-000000000000";
const silentLog: Log = { warn: () => {}, info: () => {} };

function bump(map: Record<string, number>, key: string) {
  map[key] = (map[key] ?? 0) + 1;
}

class LostProposalRace extends Error {}

// ---------------------------------------------------------------------------
// Shared readers
// ---------------------------------------------------------------------------
async function loadLearner(db: any, learnerId: string) {
  const [row] = await db
    .select({
      id: learners.id,
      tenantId: learners.tenantId,
      parentId: learners.parentId,
      name: learners.name,
      gradeLevel: learners.gradeLevel,
    })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  return row ?? null;
}

async function holidayLearningFor(
  db: any,
  learnerId: string,
  tenantId: string | null,
): Promise<{ holidayLearning: HolidayLearning; source: "learner" | "tenant_default" | "platform_default" }> {
  const [settings] = await db
    .select({ prefs: learnerSettings.alignmentPreferences })
    .from(learnerSettings)
    .where(eq(learnerSettings.learnerId, learnerId))
    .limit(1);
  let tenantSettings: unknown = {};
  if (tenantId) {
    const [t] = await db.select({ settings: tenants.settings }).from(tenants).where(eq(tenants.id, tenantId)).limit(1);
    tenantSettings = t?.settings ?? {};
  }
  return effectiveHolidayLearning(settings?.prefs ?? {}, tenantSettings);
}

function firstName(name: unknown): string | null {
  const s = String(name ?? "").trim();
  return s ? s.split(/\s+/)[0] : null;
}

/** The learner's today + the first school day after the plan's end (learner tz). */
function planClock(
  eff: EffectiveCalendar | null,
  plan: { endDate: string; timezone?: string | null },
  now: Date,
): { tz: string; today: string; firstSchoolDay: string | null } {
  const tz = eff?.timezone ?? plan.timezone ?? "America/Chicago";
  const today = todayInTimezone(tz, now);
  const firstSchoolDay = eff ? firstSchoolDayAfter(String(plan.endDate), eff.breaks, eff.terms) : null;
  return { tz, today, firstSchoolDay };
}

// ---------------------------------------------------------------------------
// Pass 1 — propose
// ---------------------------------------------------------------------------
/** Learners governed by calendars that carry a break near `utcToday` (±1 day for timezones). */
async function candidateLearnerIds(db: any, utcToday: string, limit: number): Promise<string[]> {
  const rows = await db
    .select({
      tenantId: schoolCalendars.tenantId,
      scopeType: schoolCalendars.scopeType,
      scopeId: schoolCalendars.scopeId,
      learnerId: schoolCalendars.learnerId,
    })
    .from(schoolCalendarBreaks)
    .innerJoin(schoolCalendars, eq(schoolCalendars.id, schoolCalendarBreaks.calendarId))
    .where(
      and(
        lte(schoolCalendarBreaks.startDate, plusDaysIso(utcToday, PROPOSAL_LEAD_DAYS + 1)),
        gte(schoolCalendarBreaks.endDate, plusDaysIso(utcToday, -1)),
      ),
    );
  const ids = new Set<string>();
  for (const r of rows) {
    if (ids.size >= limit) break;
    const scope = String(r.scopeType ?? "LEARNER").toUpperCase();
    const scopeId = String(r.scopeId ?? "");
    let found: Array<{ id: string }> = [];
    if (scope === "LEARNER") {
      if (r.learnerId) found = [{ id: String(r.learnerId) }];
    } else if (scope === "CLASSROOM") {
      if (!isUuid(scopeId)) continue;
      found = await db
        .select({ id: learners.id })
        .from(classroomEnrollments)
        .innerJoin(learners, eq(learners.id, classroomEnrollments.learnerId))
        .where(
          and(
            eq(classroomEnrollments.classroomId, scopeId),
            isNull(classroomEnrollments.removedAt),
            eq(learners.tenantId, r.tenantId),
          ),
        );
    } else if (scope === "SCHOOL") {
      if (!isUuid(scopeId)) continue;
      found = await db
        .select({ id: learners.id })
        .from(learners)
        .where(and(eq(learners.schoolId, scopeId), eq(learners.tenantId, r.tenantId)));
    } else if (scope === "DISTRICT") {
      found = await db
        .select({ id: learners.id })
        .from(learners)
        .where(and(eq(learners.districtId, scopeId), eq(learners.tenantId, r.tenantId)));
    }
    for (const f of found) {
      if (ids.size >= limit) break;
      ids.add(String(f.id));
    }
  }
  return [...ids];
}

/**
 * Is this union break a SCHOOL break the system may propose for? Breaks on a
 * term-less LEARNER calendar are the family's own learning periods — the
 * parent plans those in the wizard, the system never proposes over them.
 */
export function isProposableBreak(brk: EffectiveBreak, eff: EffectiveCalendar): boolean {
  if (String(brk.scopeType).toUpperCase() !== "LEARNER") return true;
  return (eff.termCountByCalendar[brk.calendarId] ?? 0) > 0;
}

/** Pure window rule: breakStart − 7 days ≤ today < breakEnd, and ≥3 weekdays. */
export function inProposalWindow(brk: { startDate: string; endDate: string }, today: string): boolean {
  if (weekdayCount(brk.startDate, brk.endDate) < MIN_PROPOSAL_WEEKDAYS) return false;
  return plusDaysIso(brk.startDate, -PROPOSAL_LEAD_DAYS) <= today && today < brk.endDate;
}

async function proposeForLearner(
  db: any,
  learnerId: string,
  ctx: { now: Date; fetchImpl: typeof fetch; log: Log; result: HolidayLifecycleResult },
): Promise<void> {
  const { now, fetchImpl, log, result } = ctx;
  const learner = await loadLearner(db, learnerId);
  if (!learner) return;
  const eff = await resolveEffectiveCalendar(db, learnerId);
  if (!eff) return;
  const today = todayInTimezone(eff.timezone, now);
  const due = eff.breaks.filter((b) => isProposableBreak(b, eff) && inProposalWindow(b, today));
  if (due.length === 0) return;
  const setting = await holidayLearningFor(db, learnerId, learner.tenantId ?? null);
  if (setting.holidayLearning === "off") {
    bump(result.skipped, "holiday_learning_off");
    return;
  }
  const [prefsRow] = await db
    .select()
    .from(holidayLearningPreferences)
    .where(eq(holidayLearningPreferences.learnerId, learnerId))
    .limit(1);
  const prefs = sanitizePreferences(
    prefsRow
      ? {
          availableDays: prefsRow.preferredDays,
          preferredTimes: prefsRow.preferredTimeWindows,
          maxMinutesPerDay: prefsRow.maxMinutesPerDay,
          restDays: prefsRow.restDays,
          offlineDays: prefsRow.travelOrOfflineDays,
          emphasizeSubjects: (prefsRow.subjectPriorities as any)?.emphasize,
          excludeSubjects: (prefsRow.subjectPriorities as any)?.exclude,
          focus: prefsRow.planningMode,
        }
      : {},
  );

  for (const brk of due) {
    // ANY status — a declined (ENDED) proposal, a parent's own plan, or a
    // plan on a same-dates copy of this break (district vs school calendar)
    // all mean "already decided": never re-propose.
    const [existing] = await db
      .select({ id: holidayLearningPlans.id })
      .from(holidayLearningPlans)
      .where(
        and(
          eq(holidayLearningPlans.learnerId, learnerId),
          or(
            eq(holidayLearningPlans.breakId, brk.id),
            and(eq(holidayLearningPlans.startDate, brk.startDate), eq(holidayLearningPlans.endDate, brk.endDate)),
          ),
        ),
      )
      .limit(1);
    if (existing) {
      bump(result.skipped, "plan_exists");
      continue;
    }

    let recommendation: any;
    try {
      const res = await fetchImpl(brainRecommendUrl(learnerId), {
        method: "POST",
        headers: { "content-type": "application/json", "x-service-token": internalServiceToken() },
        body: JSON.stringify({
          break_id: brk.id,
          preferences: recommendPreferencesBody(prefs),
          include_break_targets: true,
        }),
        signal: AbortSignal.timeout(RECOMMEND_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`recommend responded ${res.status}`);
      recommendation = await res.json();
    } catch (err: any) {
      // Nothing persisted — the next tick retries. Never a faked plan.
      result.failures += 1;
      log.warn({ err: err?.message, learnerId, breakId: brk.id }, "holiday proposal: recommendation unavailable");
      continue;
    }

    const cap = workloadCapForGrade(learner.gradeLevel);
    const verdict = validateDaysPayload(recommendation?.days, { start: brk.startDate, end: brk.endDate }, cap);
    if (!verdict.ok) {
      bump(result.skipped, `invalid_recommendation:${verdict.code}`);
      log.warn({ learnerId, breakId: brk.id, code: verdict.code }, "holiday proposal: recommendation failed validation");
      continue;
    }

    const proposedAt = now.toISOString();
    const breakTargets = Array.isArray(recommendation?.breakTargets) ? recommendation.breakTargets : [];
    const recommendationInputs = Array.isArray(recommendation?.provenance?.recommendationInputs)
      ? recommendation.provenance.recommendationInputs.map((v: unknown) => String(v).slice(0, 120)).slice(0, 32)
      : [];
    const snapshot = {
      proposedBy: "system",
      proposal: {
        policyVersion: HOLIDAY_PROPOSER_POLICY_VERSION,
        proposedAt,
        holidayLearning: setting.holidayLearning,
        holidayLearningSource: setting.source,
        breakTargets,
      },
      recommendationInputs,
      generatedAt: String(recommendation?.provenance?.generatedAt ?? proposedAt).slice(0, 40),
      ...(recommendation?.workloadWarning?.reason
        ? { workloadWarning: { reason: String(recommendation.workloadWarning.reason).slice(0, 300) } }
        : {}),
    };

    let plan: any = null;
    try {
      plan = await db.transaction(async (tx: any) => {
        const [created] = await tx
          .insert(holidayLearningPlans)
          .values({
            tenantId: learner.tenantId ?? null,
            learnerId,
            calendarId: brk.calendarId,
            breakId: brk.id,
            planVersion: 1,
            status: "DRAFT",
            startDate: brk.startDate,
            endDate: brk.endDate,
            timezone: eff.timezone,
            generationPolicyVersion: recommendation?.generationPolicyVersion
              ? String(recommendation.generationPolicyVersion).slice(0, 64)
              : null,
            sourceSnapshot: snapshot,
            totalMinutes: verdict.totalMinutes,
          })
          .returning();
        const rows = itemRowsFromDays(created.id, recommendation.days as Array<Record<string, unknown>>);
        if (rows.length > 0) await tx.insert(holidayLearningPlanItems).values(rows);
        // The exactly-once claim: unique per (learner, break), forever.
        const claimed = await tx
          .insert(holidayLearningProgressEvents)
          .values({
            tenantId: learner.tenantId ?? null,
            planId: created.id,
            itemId: null,
            learnerId,
            eventType: "plan_drafted",
            payload: { actorId: "system", proposedBy: "system", breakId: brk.id, totalMinutes: verdict.totalMinutes },
            idempotencyKey: `holiday-plan-proposed|${learnerId}|${brk.id}`,
          })
          .onConflictDoNothing({ target: holidayLearningProgressEvents.idempotencyKey })
          .returning({ id: holidayLearningProgressEvents.id });
        if (claimed.length === 0) throw new LostProposalRace();
        await appendAudit(tx, "audit_events", auditEvents, {
          tenantId: learner.tenantId ?? null,
          userId: null,
          onBehalfOfId: null,
          eventType: "HOLIDAY_PLAN_CREATED",
          resourceType: "holiday_plan",
          resourceId: created.id,
          details: {
            learnerId,
            callerRole: "system",
            proposedBy: "system",
            breakId: brk.id,
            totalMinutes: verdict.totalMinutes,
            holidayLearning: setting.holidayLearning,
            holidayLearningSource: setting.source,
            policyVersion: HOLIDAY_PROPOSER_POLICY_VERSION,
          },
          ipAddress: null,
          userAgent: null,
        });
        return created;
      });
    } catch (err: any) {
      if (
        err instanceof LostProposalRace ||
        err?.code === "23505" ||
        /holiday_learning_plans_live_per_break_uq/.test(String(err?.message))
      ) {
        bump(result.skipped, "lost_race");
        continue;
      }
      result.failures += 1;
      log.warn({ err: err?.message, learnerId, breakId: brk.id }, "holiday proposal: insert failed");
      continue;
    }

    result.proposed += 1;
    await notifyHolidayPlan(db, log, {
      kind: "proposed",
      planId: plan.id,
      learnerId,
      parentId: learner.parentId ?? null,
      tenantId: learner.tenantId ?? null,
      learnerFirstName: firstName(learner.name),
      breakName: brk.name,
      startDate: brk.startDate,
      endDate: brk.endDate,
      holidayLearning: setting.holidayLearning === "automatic" ? "automatic" : "ask_me",
    });
  }
}

// ---------------------------------------------------------------------------
// Pass 2 — activate (system proposals only)
// ---------------------------------------------------------------------------
async function activatePass(
  db: any,
  utcToday: string,
  ctx: { now: Date; log: Log; result: HolidayLifecycleResult; limit: number; only?: string[] },
): Promise<void> {
  const { now, log, result } = ctx;
  const plans = await db
    .select()
    .from(holidayLearningPlans)
    .where(
      and(
        inArray(holidayLearningPlans.status, ["DRAFT", "APPROVED"]),
        sql`${holidayLearningPlans.sourceSnapshot} ->> 'proposedBy' = 'system'`,
        lte(holidayLearningPlans.startDate, plusDaysIso(utcToday, 1)),
        gte(holidayLearningPlans.endDate, plusDaysIso(utcToday, -1)),
        ctx.only ? inArray(holidayLearningPlans.learnerId, ctx.only.length ? ctx.only : [NIL_UUID]) : undefined,
      ),
    )
    .limit(ctx.limit);
  for (const plan of plans) {
    const learner = await loadLearner(db, plan.learnerId);
    if (!learner) continue;
    if (!isUuid(learner.parentId)) {
      bump(result.skipped, "no_parent");
      continue;
    }
    const eff = await resolveEffectiveCalendar(db, plan.learnerId);
    const clock = planClock(eff, plan, now);
    const firstSchoolDay = clock.firstSchoolDay ?? plusDaysIso(String(plan.endDate), 1);
    if (!(String(plan.startDate) <= clock.today && clock.today < firstSchoolDay)) continue;

    const setting = await holidayLearningFor(db, plan.learnerId, learner.tenantId ?? null);
    let steps: Array<"APPROVED" | "ACTIVE"> = [];
    let approvalBasis: "holiday_learning_automatic" | "parent_approved";
    if (setting.holidayLearning === "automatic") {
      steps = plan.status === "DRAFT" ? ["APPROVED", "ACTIVE"] : ["ACTIVE"];
      approvalBasis = "holiday_learning_automatic";
    } else if (setting.holidayLearning === "ask_me" && plan.status === "APPROVED") {
      steps = ["ACTIVE"];
      approvalBasis = "parent_approved";
    } else {
      bump(result.skipped, setting.holidayLearning === "off" ? "holiday_learning_off" : "awaiting_parent_approval");
      continue;
    }

    let ok = true;
    for (const to of steps) {
      const outcome = await transitionHolidayPlan(db, {
        planId: plan.id,
        tenantId: learner.tenantId ?? null,
        to,
        actorId: String(learner.parentId),
        actorRole: "system",
        details: { approvalBasis, holidayLearningSource: setting.source, actor: "system" },
      });
      if (!outcome.ok) {
        ok = false;
        bump(result.skipped, `transition_refused:${outcome.code}`);
        log.warn({ planId: plan.id, to, code: outcome.code }, "holiday lifecycle: activation refused");
        break;
      }
    }
    if (!ok) continue;
    result.activated += 1;
    const brkName = await breakName(db, plan.breakId);
    await notifyHolidayPlan(db, log, {
      kind: "activated",
      planId: plan.id,
      learnerId: plan.learnerId,
      parentId: learner.parentId,
      tenantId: learner.tenantId ?? null,
      learnerFirstName: firstName(learner.name),
      breakName: brkName,
      startDate: String(plan.startDate),
      endDate: String(plan.endDate),
    });
  }
}

async function breakName(db: any, breakId: string | null): Promise<string | null> {
  if (!breakId) return null;
  const [row] = await db
    .select({ name: schoolCalendarBreaks.name })
    .from(schoolCalendarBreaks)
    .where(eq(schoolCalendarBreaks.id, breakId))
    .limit(1);
  return row?.name ?? null;
}

// ---------------------------------------------------------------------------
// Pass 3 — end on the first school day (any origin)
// ---------------------------------------------------------------------------
/** Pure end rule: today ≥ first school day, or today > endDate when that is unknown. */
export function breakIsOver(today: string, endDate: string, firstSchoolDay: string | null): boolean {
  return firstSchoolDay ? today >= firstSchoolDay : today > endDate;
}

async function endPass(
  db: any,
  utcToday: string,
  ctx: { now: Date; log: Log; result: HolidayLifecycleResult; limit: number; only?: string[] },
): Promise<void> {
  const { now, log, result } = ctx;
  const plans = await db
    .select()
    .from(holidayLearningPlans)
    .where(
      and(
        inArray(holidayLearningPlans.status, [...LIVE_PLAN_STATUSES]),
        lte(holidayLearningPlans.endDate, plusDaysIso(utcToday, 1)),
        ctx.only ? inArray(holidayLearningPlans.learnerId, ctx.only.length ? ctx.only : [NIL_UUID]) : undefined,
      ),
    )
    .limit(ctx.limit);
  for (const plan of plans) {
    const eff = await resolveEffectiveCalendar(db, plan.learnerId);
    const clock = planClock(eff, plan, now);
    if (!breakIsOver(clock.today, String(plan.endDate), clock.firstSchoolDay)) continue;
    const learner = await loadLearner(db, plan.learnerId);
    const from = String(plan.status);

    if (from === "ACTIVE" || from === "PAUSED") {
      if (!learner || !isUuid(learner.parentId)) {
        bump(result.skipped, "no_parent");
        continue;
      }
      const outcome = await transitionHolidayPlan(db, {
        planId: plan.id,
        tenantId: learner.tenantId ?? null,
        to: "ENDED",
        actorId: String(learner.parentId),
        actorRole: "system",
        details: { reason: "break_over", actor: "system", firstSchoolDay: clock.firstSchoolDay },
      });
      if (!outcome.ok) {
        bump(result.skipped, `transition_refused:${outcome.code}`);
        log.warn({ planId: plan.id, code: outcome.code }, "holiday lifecycle: end refused");
        continue;
      }
      if (outcome.idempotent) continue;
      result.ended += 1;
      await notifyHolidayPlan(db, log, {
        kind: "ended",
        planId: plan.id,
        learnerId: plan.learnerId,
        parentId: learner.parentId,
        tenantId: learner.tenantId ?? null,
        learnerFirstName: firstName(learner.name),
        breakName: await breakName(db, plan.breakId),
        startDate: String(plan.startDate),
        endDate: String(plan.endDate),
      });
      continue;
    }

    // DRAFT / APPROVED never ran: the archive route's discard path, guarded
    // on the status we read so a concurrent parent action wins cleanly.
    const ended = await db.transaction(async (tx: any) => {
      const at = new Date();
      const rows = await tx
        .update(holidayLearningPlans)
        .set({ status: "ENDED", completedAt: at, updatedAt: at })
        .where(and(eq(holidayLearningPlans.id, plan.id), eq(holidayLearningPlans.status, from)))
        .returning({ id: holidayLearningPlans.id });
      if (rows.length === 0) return false;
      await tx
        .insert(holidayLearningProgressEvents)
        .values({
          tenantId: plan.tenantId ?? null,
          planId: plan.id,
          itemId: null,
          learnerId: plan.learnerId,
          eventType: "plan_ended",
          payload: { reason: "break_over", actorId: "system", from },
          idempotencyKey: `holiday-plan-ended|break_over|${plan.id}`,
        })
        .onConflictDoNothing({ target: holidayLearningProgressEvents.idempotencyKey });
      return true;
    });
    if (ended) result.ended += 1;
  }
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------
export async function runHolidayLifecycleOnce(
  db: any,
  opts: HolidayLifecycleOptions = {},
): Promise<HolidayLifecycleResult> {
  const result: HolidayLifecycleResult = {
    enabled: false,
    proposed: 0,
    activated: 0,
    ended: 0,
    failures: 0,
    skipped: {},
  };
  const env = opts.env ?? (process.env as Record<string, string | undefined>);
  if (!resolveEnterpriseFlags(env).holidayPlans) return result;
  result.enabled = true;
  const now = opts.now ?? new Date();
  const log = opts.log ?? silentLog;
  const fetchImpl = opts.fetchImpl ?? globalThis.fetch;
  const utcToday = now.toISOString().slice(0, 10);
  const planLimit = opts.planLimit ?? DEFAULT_PLAN_LIMIT;

  const only = opts.onlyLearnerIds ? new Set(opts.onlyLearnerIds) : null;
  const learnerIds = (
    await candidateLearnerIds(db, utcToday, only ? Number.MAX_SAFE_INTEGER : (opts.learnerLimit ?? DEFAULT_LEARNER_LIMIT))
  ).filter((id) => !only || only.has(id));
  for (const learnerId of learnerIds) {
    try {
      await proposeForLearner(db, learnerId, { now, fetchImpl, log, result });
    } catch (err: any) {
      result.failures += 1;
      log.warn({ err: err?.message, learnerId }, "holiday lifecycle: propose pass failed for learner");
    }
  }
  try {
    await activatePass(db, utcToday, { now, log, result, limit: planLimit, only: opts.onlyLearnerIds });
  } catch (err: any) {
    result.failures += 1;
    log.warn({ err: err?.message }, "holiday lifecycle: activate pass failed");
  }
  try {
    await endPass(db, utcToday, { now, log, result, limit: planLimit, only: opts.onlyLearnerIds });
  } catch (err: any) {
    result.failures += 1;
    log.warn({ err: err?.message }, "holiday lifecycle: end pass failed");
  }
  return result;
}
