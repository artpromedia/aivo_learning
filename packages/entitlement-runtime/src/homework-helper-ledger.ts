/**
 * Server-authoritative Homework Helper usage ledger.
 *
 * Homework Helper is metered SEPARATELY from regular learning: this ledger
 * never touches `learner_weekly_usage`, and the weekly ledger never touches
 * this one. Policy (who has Homework Helper, how much, when it renews) is
 * `resolveHomeworkHelperEntitlement` in @aivo/billing-entitlements; this
 * module only resolves a learner's plan and moves the ledger.
 *
 * How time is counted:
 *
 *   - Only the server's clock counts. A client never reports a duration.
 *   - Time is charged as ACTIVE INTERVALS. A beat charges the time since the
 *     session's previous beat, clamped to `HOMEWORK_HELPER_MAX_BEAT_SECONDS`,
 *     so a learner who walks away is charged at most one clamp, and a session
 *     reopened after a longer gap is charged nothing for the gap.
 *   - Each learner has ONE watermark per period (`metered_through`). An
 *     interval never starts before it, so two devices (or two homework
 *     sessions) that overlap in time are charged once.
 *   - A beat may carry an idempotency key; a replay charges nothing.
 *   - A limited allowance is never exceeded: a beat is clamped to what
 *     remains, and the beat that spends the last second closes the session.
 *
 * Under an offer that does not meter Homework Helper separately (the baseline
 * offer) or for organization-sponsored access, nothing is recorded here and
 * every call answers `metered: false`; the caller keeps its existing behavior.
 *
 * Every write path throws on a database failure. Callers must treat that as
 * "do not start": a limited (Pro) learner is never served unmetered.
 */

import { and, desc, eq, gt, isNull, lt, lte, sql } from "drizzle-orm";
import {
  homeworkHelperUsageEvents,
  homeworkHelperUsagePeriods,
  homeworkHelperUsageSessions,
} from "@aivo/db";
import {
  chargeableHomeworkHelperSeconds,
  isSubscriptionActive,
  resolveAcquisitionOfferVersion,
  resolveHomeworkHelperEntitlement,
  subscriptionMonthWindow,
  type HomeworkHelperEntitlement,
  type SubscriptionMonthWindow,
  type SubscriptionStatus,
} from "@aivo/billing-entitlements";
import { loadLearnerPlan, type EffectivePlan } from "./learner-plan.js";
import { planAccessInputs } from "./session-access.js";

/** Longest active interval a single beat may charge. Longer gaps are idle. */
export const HOMEWORK_HELPER_MAX_BEAT_SECONDS = 5 * 60;
/** An active session with no beat for this long is abandoned by the sweeper. */
export const HOMEWORK_HELPER_SESSION_ABANDON_MS = 2 * 60 * 60 * 1000;

export type HomeworkHelperSurface = "tutor_homework" | "companion_classwork";

/** A learner's Homework Helper standing at an instant. */
export interface HomeworkHelperBalance extends HomeworkHelperEntitlement {
  learnerId: string;
  /**
   * True when this ledger meters the learner's Homework Helper time. False
   * under the baseline offer and for organization-sponsored access.
   */
  metered: boolean;
}

interface HomeworkHelperContext {
  plan: EffectivePlan;
  storedVersion: string | null;
  acquisitionVersion: string;
  subscriptionActive: boolean;
  /** The entitlement with zero usage: tells the state before a period is read. */
  base: HomeworkHelperEntitlement;
  metered: boolean;
  window: SubscriptionMonthWindow | null;
}

function subscriptionIsActive(plan: EffectivePlan): boolean {
  const status = planAccessInputs(plan).subscriptionStatus;
  return status !== "missing" && isSubscriptionActive(status as SubscriptionStatus);
}

async function loadContext(
  db: any,
  learnerId: string,
  tenantId: string | null,
  at: Date,
): Promise<HomeworkHelperContext> {
  const plan = await loadLearnerPlan(db, learnerId, tenantId, at);
  const acquisitionVersion = resolveAcquisitionOfferVersion(process.env);
  const storedVersion = plan.source === "assignment" ? plan.planVersion : null;
  const subscriptionActive = subscriptionIsActive(plan);
  const base = resolveHomeworkHelperEntitlement({
    planId: plan.planId,
    storedVersion,
    acquisitionVersion,
    sponsorshipType: plan.sponsorshipType,
    subscriptionActive,
    usedSeconds: 0,
  });
  // Metered here: a family plan whose offer keeps Homework Helper apart from
  // the weekly learning pool, and that includes it at all.
  const metered =
    base.source === "family_plan" &&
    base.state !== "unavailable" &&
    !base.drawsOnWeeklyLearningPool;
  const anchor = plan.currentPeriodStart ?? plan.effectiveAt ?? at;
  const window = metered ? subscriptionMonthWindow(new Date(anchor), at) : null;
  return { plan, storedVersion, acquisitionVersion, subscriptionActive, base, metered, window };
}

function entitlementFor(
  ctx: HomeworkHelperContext,
  usedSeconds: number,
  window: SubscriptionMonthWindow | null,
): HomeworkHelperEntitlement {
  return resolveHomeworkHelperEntitlement({
    planId: ctx.plan.planId,
    storedVersion: ctx.storedVersion,
    acquisitionVersion: ctx.acquisitionVersion,
    sponsorshipType: ctx.plan.sponsorshipType,
    subscriptionActive: ctx.subscriptionActive,
    usedSeconds,
    window,
  });
}

function windowOf(row: { periodStart: Date; periodEnd: Date }): SubscriptionMonthWindow {
  const periodStart = new Date(row.periodStart);
  return { periodStart, periodEnd: new Date(row.periodEnd), periodKey: periodStart.toISOString() };
}

/** The open period row containing `at`, if one exists. Never writes. */
async function findOpenPeriod(tx: any, learnerId: string, at: Date, forUpdate: boolean) {
  const q = tx
    .select()
    .from(homeworkHelperUsagePeriods)
    .where(
      and(
        eq(homeworkHelperUsagePeriods.learnerId, learnerId),
        lte(homeworkHelperUsagePeriods.periodStart, at),
        gt(homeworkHelperUsagePeriods.periodEnd, at),
        isNull(homeworkHelperUsagePeriods.closedAt),
      ),
    )
    .orderBy(desc(homeworkHelperUsagePeriods.periodStart))
    .limit(1);
  const [row] = forUpdate ? await q.for("update") : await q;
  return row ?? null;
}

/**
 * The period row a charge at `at` belongs to, locked FOR UPDATE. Creates it
 * when the learner has none for this subscription month. A row opened under
 * a different plan or offer version is closed and a fresh one opened, so a
 * plan change neither carries the old usage forward nor reopens a spent
 * allowance on the same plan.
 */
async function lockPeriod(tx: any, ctx: HomeworkHelperContext, learnerId: string, tenantId: string | null, at: Date) {
  const window = ctx.window!;
  const planId = ctx.base.planId;
  const planVersion = ctx.base.offerVersion;

  // Serialize every charge for this learner: the lock is transaction-scoped.
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtext(${learnerId}), hashtext('homework_helper'))`,
  );

  let row = await findOpenPeriod(tx, learnerId, at, true);
  if (row && (row.planId !== planId || row.planVersion !== planVersion)) {
    await tx
      .update(homeworkHelperUsagePeriods)
      .set({ closedAt: at, updatedAt: at })
      .where(eq(homeworkHelperUsagePeriods.id, row.id));
    row = null;
  }
  if (row) return row;

  // A row that already starts at this window's start (closed by a plan
  // change, or opened under another plan) keeps its key; the new period then
  // starts at the instant of the change.
  const [clash] = await tx
    .select({ id: homeworkHelperUsagePeriods.id })
    .from(homeworkHelperUsagePeriods)
    .where(
      and(
        eq(homeworkHelperUsagePeriods.learnerId, learnerId),
        eq(homeworkHelperUsagePeriods.periodStart, window.periodStart),
      ),
    )
    .limit(1);
  const periodStart = clash ? at : window.periodStart;
  const [inserted] = await tx
    .insert(homeworkHelperUsagePeriods)
    .values({
      learnerId,
      tenantId,
      periodStart,
      periodEnd: window.periodEnd,
      planId,
      planVersion,
      limitSeconds: ctx.base.limitSeconds,
      committedSeconds: 0,
    })
    .returning();
  return inserted;
}

function toBalance(
  learnerId: string,
  ctx: HomeworkHelperContext,
  entitlement: HomeworkHelperEntitlement,
): HomeworkHelperBalance {
  return { ...entitlement, learnerId, metered: ctx.metered };
}

// ── read ────────────────────────────────────────────────────────────────────

export interface HomeworkHelperReadArgs {
  learnerId: string;
  tenantId: string | null;
  at?: Date;
}

/**
 * The learner's Homework Helper balance. Read-only: it never opens a period,
 * so reading the balance cannot start an allowance month.
 */
export async function readHomeworkHelperBalance(
  db: any,
  args: HomeworkHelperReadArgs,
): Promise<HomeworkHelperBalance> {
  const at = args.at ?? new Date();
  const ctx = await loadContext(db, args.learnerId, args.tenantId, at);
  if (!ctx.metered) return toBalance(args.learnerId, ctx, ctx.base);
  const row = await findOpenPeriod(db, args.learnerId, at, false);
  const sameTerms =
    row && row.planId === ctx.base.planId && row.planVersion === ctx.base.offerVersion;
  const entitlement = sameTerms
    ? entitlementFor(ctx, row.committedSeconds ?? 0, windowOf(row))
    : entitlementFor(ctx, 0, ctx.window);
  return toBalance(args.learnerId, ctx, entitlement);
}

// ── start / resume ──────────────────────────────────────────────────────────

export interface HomeworkHelperStartArgs {
  learnerId: string;
  tenantId: string | null;
  /** The homework session being opened or reopened. */
  homeworkSessionId: string;
  surface: HomeworkHelperSurface;
  sourcePlatform?: string | null;
  at?: Date;
}

export interface HomeworkHelperStartResult {
  allowed: boolean;
  balance: HomeworkHelperBalance;
  /** The meter session, when one is open. */
  usageSessionId: string | null;
  /** True when the meter session already existed (a resume). */
  resumed: boolean;
}

/**
 * Open (or reopen) the meter for a homework session.
 *
 * Denied when the plan does not include Homework Helper or the month's
 * allowance is spent: no meter session is opened and the caller must not
 * start tutoring. Reopening an existing session never charges for the time
 * it was closed, and reopening one that is still running charges the
 * continuous time like a beat, so repeated "start" calls cannot hide use.
 */
export async function startHomeworkHelperUsage(
  db: any,
  args: HomeworkHelperStartArgs,
): Promise<HomeworkHelperStartResult> {
  const at = args.at ?? new Date();
  const run = async (tx: any): Promise<HomeworkHelperStartResult> => {
    const ctx = await loadContext(tx, args.learnerId, args.tenantId, at);
    if (!ctx.metered) {
      return {
        allowed: ctx.base.allowed,
        balance: toBalance(args.learnerId, ctx, ctx.base),
        usageSessionId: null,
        resumed: false,
      };
    }
    const period = await lockPeriod(tx, ctx, args.learnerId, args.tenantId, at);

    const [existing] = await tx
      .select()
      .from(homeworkHelperUsageSessions)
      .where(eq(homeworkHelperUsageSessions.homeworkSessionId, args.homeworkSessionId))
      .limit(1);
    if (existing && existing.learnerId !== args.learnerId) {
      // A homework session id belongs to exactly one learner.
      throw new Error("homework session belongs to a different learner");
    }

    let committed = period.committedSeconds ?? 0;
    // Reopening a session that is still running: charge the continuous time
    // since its last beat (never an idle gap) before answering.
    if (existing && existing.status === "active") {
      const charged = await chargeInterval(tx, ctx, period, existing, at, {
        kind: "beat",
        idempotencyKey: null,
        sourcePlatform: args.sourcePlatform ?? null,
        dropIdleGap: true,
      });
      committed += charged;
    }

    const entitlement = entitlementFor(ctx, committed, windowOf(period));
    if (!entitlement.allowed) {
      if (existing && existing.status === "active") {
        await closeSession(tx, existing.id, "exhausted", at);
      }
      return {
        allowed: false,
        balance: toBalance(args.learnerId, ctx, entitlement),
        usageSessionId: null,
        resumed: false,
      };
    }

    if (existing) {
      await tx
        .update(homeworkHelperUsageSessions)
        .set({
          status: "active",
          periodId: period.id,
          lastBeatAt: at,
          completedAt: null,
          updatedAt: at,
        })
        .where(eq(homeworkHelperUsageSessions.id, existing.id));
      await tx.insert(homeworkHelperUsageEvents).values({
        usageSessionId: existing.id,
        learnerId: args.learnerId,
        periodId: period.id,
        kind: "resume",
        secondsDelta: 0,
        sourcePlatform: args.sourcePlatform ?? null,
        occurredAt: at,
      });
      return {
        allowed: true,
        balance: toBalance(args.learnerId, ctx, entitlement),
        usageSessionId: existing.id,
        resumed: true,
      };
    }

    const [session] = await tx
      .insert(homeworkHelperUsageSessions)
      .values({
        learnerId: args.learnerId,
        tenantId: args.tenantId,
        periodId: period.id,
        homeworkSessionId: args.homeworkSessionId,
        surface: args.surface,
        status: "active",
        startedAt: at,
        lastBeatAt: at,
        sourcePlatform: args.sourcePlatform ?? null,
      })
      .returning({ id: homeworkHelperUsageSessions.id });
    await tx.insert(homeworkHelperUsageEvents).values({
      usageSessionId: session.id,
      learnerId: args.learnerId,
      periodId: period.id,
      kind: "start",
      secondsDelta: 0,
      sourcePlatform: args.sourcePlatform ?? null,
      occurredAt: at,
    });
    return {
      allowed: true,
      balance: toBalance(args.learnerId, ctx, entitlement),
      usageSessionId: session.id,
      resumed: false,
    };
  };
  return typeof db.transaction === "function" ? db.transaction(run) : run(db);
}

// ── charging ────────────────────────────────────────────────────────────────

async function closeSession(
  tx: any,
  usageSessionId: string,
  status: "paused" | "completed" | "exhausted" | "abandoned",
  at: Date,
): Promise<void> {
  await tx
    .update(homeworkHelperUsageSessions)
    .set({
      status,
      completedAt: status === "paused" ? null : at,
      updatedAt: at,
    })
    .where(eq(homeworkHelperUsageSessions.id, usageSessionId));
}

/**
 * Charge the active interval ending at `at` to the period and the session.
 * Returns the seconds charged. The caller holds the learner's lock.
 */
async function chargeInterval(
  tx: any,
  ctx: HomeworkHelperContext,
  period: any,
  session: any,
  at: Date,
  opts: {
    kind: "beat" | "pause" | "complete";
    idempotencyKey: string | null;
    sourcePlatform: string | null;
    /** Charge nothing when the gap exceeds the clamp (a reopened session). */
    dropIdleGap: boolean;
  },
): Promise<number> {
  const sessionFrom = new Date(session.lastBeatAt ?? session.startedAt).getTime();
  const watermark = period.meteredThrough ? new Date(period.meteredThrough).getTime() : -Infinity;
  const periodStart = new Date(period.periodStart).getTime();
  const end = at.getTime();
  // The interval begins where this session last stood, never before the
  // learner's watermark (another device already paid for that time) and never
  // before the period began (time before a reset is not this period's).
  let start = Math.max(sessionFrom, watermark, periodStart);
  const gapSeconds = Math.floor((end - sessionFrom) / 1000);
  let proposed = Math.max(0, Math.floor((end - start) / 1000));
  if (opts.dropIdleGap && gapSeconds > HOMEWORK_HELPER_MAX_BEAT_SECONDS) proposed = 0;
  if (proposed > HOMEWORK_HELPER_MAX_BEAT_SECONDS) {
    proposed = HOMEWORK_HELPER_MAX_BEAT_SECONDS;
    start = end - proposed * 1000;
  }
  const committed = period.committedSeconds ?? 0;
  const charge = chargeableHomeworkHelperSeconds(
    entitlementFor(ctx, committed, windowOf(period)),
    proposed,
  );

  const newWatermark = Math.max(end, Number.isFinite(watermark) ? watermark : end);
  await tx
    .update(homeworkHelperUsagePeriods)
    .set({
      committedSeconds: sql`${homeworkHelperUsagePeriods.committedSeconds} + ${charge}`,
      meteredThrough: new Date(newWatermark),
      updatedAt: at,
    })
    .where(eq(homeworkHelperUsagePeriods.id, period.id));
  await tx
    .update(homeworkHelperUsageSessions)
    .set({
      activeSeconds: sql`${homeworkHelperUsageSessions.activeSeconds} + ${charge}`,
      lastBeatAt: at,
      periodId: period.id,
      updatedAt: at,
    })
    .where(eq(homeworkHelperUsageSessions.id, session.id));
  await tx.insert(homeworkHelperUsageEvents).values({
    usageSessionId: session.id,
    learnerId: session.learnerId,
    periodId: period.id,
    kind: opts.kind,
    intervalStart: charge > 0 ? new Date(end - charge * 1000) : null,
    intervalEnd: charge > 0 ? at : null,
    secondsDelta: charge,
    idempotencyKey: opts.idempotencyKey,
    sourcePlatform: opts.sourcePlatform,
    occurredAt: at,
  });
  period.committedSeconds = committed + charge;
  period.meteredThrough = new Date(newWatermark);
  return charge;
}

export type HomeworkHelperBeatFailure =
  /** No meter session exists for this homework session: start it first. */
  | "no_session"
  /** The meter session belongs to another learner. */
  | "wrong_learner"
  /** The meter session is not running (paused, completed, exhausted, abandoned). */
  | "not_active";

export interface HomeworkHelperBeatArgs {
  homeworkSessionId: string;
  /** The learner the caller was authorized for. */
  learnerId: string;
  tenantId: string | null;
  idempotencyKey?: string | null;
  sourcePlatform?: string | null;
  at?: Date;
}

export interface HomeworkHelperBeatResult {
  ok: boolean;
  reason?: HomeworkHelperBeatFailure;
  /** The meter session's status when `reason` is `not_active`. */
  status?: string;
  metered: boolean;
  duplicate?: boolean;
  chargedSeconds: number;
  balance: HomeworkHelperBalance;
  /** True when this beat spent the last of the allowance; the session is closed. */
  exhausted: boolean;
}

async function beatInternal(
  db: any,
  args: HomeworkHelperBeatArgs,
  kind: "beat" | "pause" | "complete",
): Promise<HomeworkHelperBeatResult> {
  const at = args.at ?? new Date();
  const run = async (tx: any): Promise<HomeworkHelperBeatResult> => {
    const ctx = await loadContext(tx, args.learnerId, args.tenantId, at);
    if (!ctx.metered) {
      return {
        ok: true,
        metered: false,
        chargedSeconds: 0,
        balance: toBalance(args.learnerId, ctx, ctx.base),
        exhausted: false,
      };
    }
    const period = await lockPeriod(tx, ctx, args.learnerId, args.tenantId, at);
    const balanceNow = () =>
      toBalance(args.learnerId, ctx, entitlementFor(ctx, period.committedSeconds ?? 0, windowOf(period)));

    const [session] = await tx
      .select()
      .from(homeworkHelperUsageSessions)
      .where(eq(homeworkHelperUsageSessions.homeworkSessionId, args.homeworkSessionId))
      .limit(1);
    if (!session) {
      return { ok: false, reason: "no_session", metered: true, chargedSeconds: 0, balance: balanceNow(), exhausted: false };
    }
    if (session.learnerId !== args.learnerId) {
      return { ok: false, reason: "wrong_learner", metered: true, chargedSeconds: 0, balance: balanceNow(), exhausted: false };
    }
    if (args.idempotencyKey) {
      const [dup] = await tx
        .select({ id: homeworkHelperUsageEvents.id })
        .from(homeworkHelperUsageEvents)
        .where(eq(homeworkHelperUsageEvents.idempotencyKey, args.idempotencyKey))
        .limit(1);
      if (dup) {
        return { ok: true, metered: true, duplicate: true, chargedSeconds: 0, balance: balanceNow(), exhausted: false };
      }
    }
    if (session.status !== "active") {
      // Completing or pausing a session that is already closed is a no-op.
      const closed = kind !== "beat";
      return {
        ok: closed,
        ...(closed ? {} : { reason: "not_active" as const }),
        status: session.status,
        metered: true,
        chargedSeconds: 0,
        balance: balanceNow(),
        exhausted: session.status === "exhausted",
      };
    }

    const charged = await chargeInterval(tx, ctx, period, session, at, {
      kind,
      idempotencyKey: args.idempotencyKey ?? null,
      sourcePlatform: args.sourcePlatform ?? null,
      dropIdleGap: false,
    });
    const balance = balanceNow();
    const exhausted = balance.state === "limited" && (balance.remainingSeconds ?? 0) <= 0;
    if (exhausted) {
      await closeSession(tx, session.id, "exhausted", at);
      await tx.insert(homeworkHelperUsageEvents).values({
        usageSessionId: session.id,
        learnerId: session.learnerId,
        periodId: period.id,
        kind: "exhaust",
        secondsDelta: 0,
        occurredAt: at,
      });
    } else if (kind === "pause") {
      await closeSession(tx, session.id, "paused", at);
    } else if (kind === "complete") {
      await closeSession(tx, session.id, "completed", at);
    }
    return { ok: true, metered: true, chargedSeconds: charged, balance, exhausted };
  };
  return typeof db.transaction === "function" ? db.transaction(run) : run(db);
}

/**
 * Record activity: charge the active interval since the session's last beat.
 * Call it on every tutoring turn and from the client's foreground heartbeat.
 */
export function beatHomeworkHelperUsage(
  db: any,
  args: HomeworkHelperBeatArgs,
): Promise<HomeworkHelperBeatResult> {
  return beatInternal(db, args, "beat");
}

/**
 * The app went to the background or the learner stepped away: charge up to
 * now and stop the clock. Time until the session is reopened is not charged.
 */
export function pauseHomeworkHelperUsage(
  db: any,
  args: HomeworkHelperBeatArgs,
): Promise<HomeworkHelperBeatResult> {
  return beatInternal(db, args, "pause");
}

/** The homework session finished: charge the tail and close the meter. */
export function completeHomeworkHelperUsage(
  db: any,
  args: HomeworkHelperBeatArgs,
): Promise<HomeworkHelperBeatResult> {
  return beatInternal(db, args, "complete");
}

// ── sweep ───────────────────────────────────────────────────────────────────

/**
 * Close meter sessions that stopped beating without pausing or completing
 * (a killed app, a dropped connection). Nothing is charged: the gap was idle.
 */
export async function sweepHomeworkHelperUsage(
  db: any,
  now: Date = new Date(),
): Promise<{ abandonedSessions: number }> {
  const staleBefore = new Date(now.getTime() - HOMEWORK_HELPER_SESSION_ABANDON_MS);
  const rows = await db
    .update(homeworkHelperUsageSessions)
    .set({ status: "abandoned", completedAt: now, updatedAt: now })
    .where(
      and(
        eq(homeworkHelperUsageSessions.status, "active"),
        lt(homeworkHelperUsageSessions.lastBeatAt, staleBefore),
      ),
    )
    .returning({ id: homeworkHelperUsageSessions.id });
  return { abandonedSessions: rows.length };
}
