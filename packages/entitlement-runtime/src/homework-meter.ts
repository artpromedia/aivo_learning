/**
 * Canonical active-time Homework Helper meter (`@aivo/entitlement-runtime`).
 *
 * Single server-side authority across every Homework Helper entry point
 * (`homework-svc`, `tutor-svc`, `lesson-shell` homework mode, web & mobile).
 *
 * Enforced invariants:
 *   1. Accrue ONLY engaged active time — exclude upload/OCR waits, idle time,
 *      backgrounded tabs/apps, and failed attempts that never entered active
 *      practice.
 *   2. Anchor to the learner's provider subscription month (calendar months,
 *      clamped cleanly on short months via `subscriptionMonthWindow`).
 *   3. Deduplicate overlapping active intervals across multiple devices for
 *      the same learner so concurrent sessions count wall-clock time once.
 *   4. Enforce idempotent interval commits keyed by `idempotencyKey`.
 *   5. Split intervals spanning a renewal boundary between the closing period
 *      and the new period.
 *   6. At exhaustion on Pro (120 active min = 7200s), preserve unfinished work,
 *      return a machine-readable `HOMEWORK_MONTHLY_LIMIT_REACHED` state with
 *      `resetsAt`, and NEVER block ordinary lessons or report reading.
 *   7. Premium (`2026-11-20.1`) and legacy Pro (`2026-08-15.1`) carry no
 *      monthly homework usage quota.
 */

import {
  PLAN_CATALOG_VERSION,
  getPlanDefinition,
  homeworkMonthlyAllowanceSeconds,
  remainingDisplayMinutes,
  splitHomeworkIntervalAtRenewal,
  subscriptionMonthWindow,
  type PlanHomeworkAllowance,
  type PlanId,
} from "@aivo/billing-entitlements";

export const HOMEWORK_LEASE_TTL_MS = 90_000;
export const DEFAULT_HOMEWORK_LEASE_SECONDS = 60;
export const MAX_HOMEWORK_HEARTBEAT_SECONDS = 120;

export type HomeworkEngagementKind =
  | "engaged_practice"
  | "upload_ocr_wait"
  | "idle"
  | "background"
  | "failed_attempt";

export interface HomeworkPlanPolicy {
  learnerId: string;
  tenantId?: string | null;
  planId: PlanId;
  planVersion?: string | null;
  subscriptionAnchor?: Date | null;
}

export interface CommittedHomeworkInterval {
  idempotencyKey: string;
  learnerId: string;
  canonicalSessionId: string;
  periodKey: string;
  deviceId: string | null;
  startMs: number;
  endMs: number;
  engagedSeconds: number;
  chargedSeconds: number;
  sourceSurface: string | null;
}

export interface ActiveHomeworkLease {
  canonicalSessionId: string;
  learnerId: string;
  periodKey: string;
  deviceId: string | null;
  reservedSeconds: number;
  expiresAtMs: number;
  lastHeartbeatAtMs: number;
}

export interface HomeworkBalanceSnapshot {
  learnerId: string;
  planId: PlanId;
  planVersion: string;
  allowance: PlanHomeworkAllowance;
  usageLimited: boolean;
  periodKey: string;
  periodStart: string;
  periodEnd: string;
  resetsAt: string | null;
  monthlyLimitSeconds: number | null;
  committedSeconds: number;
  reservedSeconds: number;
  remainingSeconds: number | null;
  remainingMinutes: number | null;
  exhausted: boolean;
  /** Regular lessons and parent reports always remain accessible. */
  regularLessonsAccessible: true;
  workPreserved: true;
}

export interface HomeworkStartLeaseInput extends HomeworkPlanPolicy {
  canonicalSessionId: string;
  deviceId?: string | null;
  requestedSeconds?: number;
  at?: Date;
}

export interface HomeworkStartLeaseResult {
  allowed: boolean;
  code: "OK" | "HOMEWORK_MONTHLY_LIMIT_REACHED" | "HOMEWORK_NOT_INCLUDED";
  leaseSeconds: number;
  leaseExpiresAt: string | null;
  balance: HomeworkBalanceSnapshot;
  recommendedPlanId: "pro" | "premium" | null;
}

export interface HomeworkCommitIntervalInput extends HomeworkPlanPolicy {
  canonicalSessionId: string;
  deviceId?: string | null;
  idempotencyKey: string;
  intervalStart: Date;
  intervalEnd: Date;
  engagement: HomeworkEngagementKind;
  sourceSurface?: string | null;
  at?: Date;
}

export interface HomeworkCommitIntervalResult {
  allowed: boolean;
  code: "OK" | "DUPLICATE_IGNORED" | "NON_ENGAGED_IGNORED" | "HOMEWORK_MONTHLY_LIMIT_REACHED" | "HOMEWORK_NOT_INCLUDED";
  chargedSeconds: number;
  dedupedOverlapSeconds: number;
  splitAcrossRenewal: boolean;
  balance: HomeworkBalanceSnapshot;
  recommendedPlanId: "pro" | "premium" | null;
}

export interface HomeworkMeterStore {
  getIntervalByIdempotencyKey(key: string): Promise<CommittedHomeworkInterval | null>;
  listCommittedIntervals(learnerId: string, periodKey: string): Promise<CommittedHomeworkInterval[]>;
  insertCommittedInterval(interval: CommittedHomeworkInterval): Promise<void>;
  listActiveLeases(learnerId: string, periodKey: string, nowMs: number): Promise<ActiveHomeworkLease[]>;
  upsertLease(lease: ActiveHomeworkLease): Promise<void>;
  releaseLease(canonicalSessionId: string): Promise<void>;
}

/**
 * Pure overlap math: given already-committed `[startMs, endMs]` intervals for
 * a learner in a period and a candidate engaged interval `[candStart, candEnd]`,
 * return the exact uncovered (non-overlapping) seconds.
 *
 * Overlapping device wall-clock time is counted ONCE per learner.
 */
export function computeNonOverlappingEngagedSeconds(
  existing: ReadonlyArray<{ startMs: number; endMs: number }>,
  candStartMs: number,
  candEndMs: number,
): { chargedSeconds: number; overlapSeconds: number } {
  if (candEndMs <= candStartMs) {
    return { chargedSeconds: 0, overlapSeconds: 0 };
  }
  const totalMs = candEndMs - candStartMs;
  // Clip existing intervals to [candStartMs, candEndMs] and merge overlaps.
  const clipped = existing
    .map((iv) => ({
      s: Math.max(candStartMs, iv.startMs),
      e: Math.min(candEndMs, iv.endMs),
    }))
    .filter((iv) => iv.e > iv.s)
    .sort((a, b) => a.s - b.s);

  let coveredMs = 0;
  let curS = -1;
  let curE = -1;
  for (const iv of clipped) {
    if (curS === -1) {
      curS = iv.s;
      curE = iv.e;
    } else if (iv.s <= curE) {
      curE = Math.max(curE, iv.e);
    } else {
      coveredMs += curE - curS;
      curS = iv.s;
      curE = iv.e;
    }
  }
  if (curS !== -1) coveredMs += curE - curS;

  const uncoveredMs = Math.max(0, totalMs - coveredMs);
  return {
    chargedSeconds: Math.round(uncoveredMs / 1000),
    overlapSeconds: Math.round(coveredMs / 1000),
  };
}

/**
 * In-memory store implementing `HomeworkMeterStore` for deterministic unit
 * tests and single-node fallback. Production services back the same
 * `HomeworkActiveTimeMeter` with `learner_homework_usage`,
 * `homework_usage_intervals`, and `homework_usage_leases`.
 */
export class InMemoryHomeworkMeterStore implements HomeworkMeterStore {
  private readonly byIdem = new Map<string, CommittedHomeworkInterval>();
  private readonly intervals: CommittedHomeworkInterval[] = [];
  private readonly leases = new Map<string, ActiveHomeworkLease>();

  async getIntervalByIdempotencyKey(key: string): Promise<CommittedHomeworkInterval | null> {
    return this.byIdem.get(key) ?? null;
  }

  async listCommittedIntervals(learnerId: string, periodKey: string): Promise<CommittedHomeworkInterval[]> {
    return this.intervals.filter((i) => i.learnerId === learnerId && i.periodKey === periodKey);
  }

  async insertCommittedInterval(interval: CommittedHomeworkInterval): Promise<void> {
    if (this.byIdem.has(interval.idempotencyKey)) return;
    this.byIdem.set(interval.idempotencyKey, interval);
    this.intervals.push(interval);
  }

  async listActiveLeases(learnerId: string, periodKey: string, nowMs: number): Promise<ActiveHomeworkLease[]> {
    const out: ActiveHomeworkLease[] = [];
    for (const [k, lease] of this.leases.entries()) {
      if (lease.expiresAtMs <= nowMs) {
        this.leases.delete(k);
        continue;
      }
      if (lease.learnerId === learnerId && lease.periodKey === periodKey) {
        out.push(lease);
      }
    }
    return out;
  }

  async upsertLease(lease: ActiveHomeworkLease): Promise<void> {
    this.leases.set(lease.canonicalSessionId, lease);
  }

  async releaseLease(canonicalSessionId: string): Promise<void> {
    this.leases.delete(canonicalSessionId);
  }
}

export class HomeworkActiveTimeMeter {
  constructor(private readonly store: HomeworkMeterStore) {}

  async getBalance(policy: HomeworkPlanPolicy, at: Date = new Date()): Promise<HomeworkBalanceSnapshot> {
    const planDef = getPlanDefinition(policy.planId, policy.planVersion);
    const win = subscriptionMonthWindow(at, policy.subscriptionAnchor);
    const limitSecs = homeworkMonthlyAllowanceSeconds(planDef);
    const usageLimited = limitSecs != null && limitSecs > 0;

    const committedList = await this.store.listCommittedIntervals(policy.learnerId, win.periodKey);
    const committedSeconds = committedList.reduce((sum, iv) => sum + iv.chargedSeconds, 0);
    const activeLeases = await this.store.listActiveLeases(policy.learnerId, win.periodKey, at.getTime());
    // Concurrent leases for the same learner share the wall-clock ceiling so
    // two tabs do not prematurely exhaust each other; cap active lease reserve
    // at the max single-session lease window.
    const reservedSeconds = activeLeases.reduce(
      (max, l) => Math.max(max, l.reservedSeconds),
      0,
    );

    const effectiveRemaining =
      limitSecs == null
        ? null
        : limitSecs === 0
          ? 0
          : Math.max(0, limitSecs - committedSeconds);

    const exhausted = limitSecs != null && (effectiveRemaining ?? 0) <= 0;

    return {
      learnerId: policy.learnerId,
      planId: policy.planId,
      planVersion: planDef.version ?? PLAN_CATALOG_VERSION,
      allowance: planDef.homeworkAllowance,
      usageLimited,
      periodKey: win.periodKey,
      periodStart: win.periodStart,
      periodEnd: win.periodEnd,
      resetsAt: usageLimited ? win.resetsAt : null,
      monthlyLimitSeconds: usageLimited ? limitSecs : null,
      committedSeconds,
      reservedSeconds,
      remainingSeconds: effectiveRemaining,
      remainingMinutes: remainingDisplayMinutes(effectiveRemaining),
      exhausted,
      regularLessonsAccessible: true,
      workPreserved: true,
    };
  }

  async startOrRenewLease(input: HomeworkStartLeaseInput): Promise<HomeworkStartLeaseResult> {
    const at = input.at ?? new Date();
    const balance = await this.getBalance(input, at);

    if (balance.allowance.kind === "unavailable") {
      return {
        allowed: false,
        code: "HOMEWORK_NOT_INCLUDED",
        leaseSeconds: 0,
        leaseExpiresAt: null,
        balance,
        recommendedPlanId: "pro",
      };
    }

    if (balance.usageLimited && balance.exhausted) {
      return {
        allowed: false,
        code: "HOMEWORK_MONTHLY_LIMIT_REACHED",
        leaseSeconds: 0,
        leaseExpiresAt: null,
        balance,
        recommendedPlanId: "premium",
      };
    }

    const reqSecs = Math.min(
      MAX_HOMEWORK_HEARTBEAT_SECONDS,
      Math.max(1, input.requestedSeconds ?? DEFAULT_HOMEWORK_LEASE_SECONDS),
    );
    const granted =
      balance.remainingSeconds == null ? reqSecs : Math.min(reqSecs, balance.remainingSeconds);

    const expiresAtMs = at.getTime() + HOMEWORK_LEASE_TTL_MS;
    await this.store.upsertLease({
      canonicalSessionId: input.canonicalSessionId,
      learnerId: input.learnerId,
      periodKey: balance.periodKey,
      deviceId: input.deviceId ?? null,
      reservedSeconds: granted,
      expiresAtMs,
      lastHeartbeatAtMs: at.getTime(),
    });

    const updated = await this.getBalance(input, at);
    return {
      allowed: true,
      code: "OK",
      leaseSeconds: granted,
      leaseExpiresAt: new Date(expiresAtMs).toISOString(),
      balance: updated,
      recommendedPlanId: null,
    };
  }

  async commitInterval(input: HomeworkCommitIntervalInput): Promise<HomeworkCommitIntervalResult> {
    const at = input.at ?? input.intervalEnd;

    // 1. Idempotency check
    const existing = await this.store.getIntervalByIdempotencyKey(input.idempotencyKey);
    if (existing) {
      const balance = await this.getBalance(input, at);
      return {
        allowed: !balance.exhausted,
        code: "DUPLICATE_IGNORED",
        chargedSeconds: 0,
        dedupedOverlapSeconds: 0,
        splitAcrossRenewal: false,
        balance,
        recommendedPlanId: balance.exhausted ? "premium" : null,
      };
    }

    // 2. Exclude non-engaged states (upload/OCR waits, idle, background, failed attempts)
    if (input.engagement !== "engaged_practice") {
      const balance = await this.getBalance(input, at);
      return {
        allowed: !balance.exhausted,
        code: "NON_ENGAGED_IGNORED",
        chargedSeconds: 0,
        dedupedOverlapSeconds: 0,
        splitAcrossRenewal: false,
        balance,
        recommendedPlanId: balance.exhausted ? "premium" : null,
      };
    }

    const planDef = getPlanDefinition(input.planId, input.planVersion);
    if (planDef.homeworkAllowance.kind === "unavailable") {
      const balance = await this.getBalance(input, at);
      return {
        allowed: false,
        code: "HOMEWORK_NOT_INCLUDED",
        chargedSeconds: 0,
        dedupedOverlapSeconds: 0,
        splitAcrossRenewal: false,
        balance,
        recommendedPlanId: "pro",
      };
    }

    // Bound individual heartbeat intervals to prevent runaway client clock skew.
    const rawDurationMs = Math.max(0, input.intervalEnd.getTime() - input.intervalStart.getTime());
    const boundedEnd = new Date(
      input.intervalStart.getTime() + Math.min(rawDurationMs, MAX_HOMEWORK_HEARTBEAT_SECONDS * 1000),
    );

    const pieces = splitHomeworkIntervalAtRenewal(
      input.intervalStart,
      boundedEnd,
      input.subscriptionAnchor,
    );

    const limitSecs = homeworkMonthlyAllowanceSeconds(planDef);
    let totalCharged = 0;
    let totalOverlap = 0;

    for (let idx = 0; idx < pieces.length; idx++) {
      const piece = pieces[idx];
      const prior = await this.store.listCommittedIntervals(input.learnerId, piece.periodKey);
      const pieceStartMs = new Date(piece.startAt).getTime();
      const pieceEndMs = new Date(piece.endAt).getTime();
      const { chargedSeconds: rawCharged, overlapSeconds } = computeNonOverlappingEngagedSeconds(
        prior,
        pieceStartMs,
        pieceEndMs,
      );

      let cappedCharged = rawCharged;
      if (limitSecs != null && limitSecs > 0) {
        const alreadyCommitted = prior.reduce((s, iv) => s + iv.chargedSeconds, 0);
        const headroom = Math.max(0, limitSecs - alreadyCommitted);
        cappedCharged = Math.min(rawCharged, headroom);
      }

      const pieceIdem = idx === 0 ? input.idempotencyKey : `${input.idempotencyKey}#split-${idx}`;
      await this.store.insertCommittedInterval({
        idempotencyKey: pieceIdem,
        learnerId: input.learnerId,
        canonicalSessionId: input.canonicalSessionId,
        periodKey: piece.periodKey,
        deviceId: input.deviceId ?? null,
        startMs: pieceStartMs,
        endMs: pieceEndMs,
        engagedSeconds: piece.activeSeconds,
        chargedSeconds: cappedCharged,
        sourceSurface: input.sourceSurface ?? null,
      });
      totalCharged += cappedCharged;
      totalOverlap += overlapSeconds;
    }

    const balance = await this.getBalance(input, at);
    if (balance.usageLimited && balance.exhausted) {
      await this.store.releaseLease(input.canonicalSessionId);
      return {
        allowed: false,
        code: "HOMEWORK_MONTHLY_LIMIT_REACHED",
        chargedSeconds: totalCharged,
        dedupedOverlapSeconds: totalOverlap,
        splitAcrossRenewal: pieces.length > 1,
        balance,
        recommendedPlanId: "premium",
      };
    }

    return {
      allowed: true,
      code: "OK",
      chargedSeconds: totalCharged,
      dedupedOverlapSeconds: totalOverlap,
      splitAcrossRenewal: pieces.length > 1,
      balance,
      recommendedPlanId: null,
    };
  }

  async finishSession(canonicalSessionId: string): Promise<void> {
    await this.store.releaseLease(canonicalSessionId);
  }
}
