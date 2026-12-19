/**
 * Sprint 7 — `@aivo/scheduling`.
 *
 * A small wrapper around node `setInterval` that turns naive single-leader
 * `setInterval(work, 24h)` cron loops into a fleet-wide, crash-safe schedule:
 *
 *   - Every replica ticks every `tickIntervalMs` (default ~5min).
 *   - On each tick, the replica races for a Postgres advisory lock keyed by the
 *     job name. Whichever wins reads the `daily_job_runs` row, decides whether
 *     this period's run already happened, and either runs the work or returns.
 *   - The lock-holder updates the ledger and pushes an entry to the
 *     append-only history (`periodic_job_runs`).
 *
 * Crash safety: if the leader dies between ticks, the lock is released by
 * Postgres at session end, and the next replica's tick will pick up the work
 * for the day. If it dies *during* the work, no other replica will run today
 * because `last_run_at` was stamped at the start; that is acceptable for
 * reminder workloads where re-running mid-day is worse than skipping.
 */
import { AdvisoryLockLostError } from "./leader-lock.js";

export type LeaderLock = {
  /**
   * Try to acquire the advisory lock for `jobName`. Returns a release function
   * if acquired, or `null` if another holder — another replica, or another
   * tick of the same job in this process — already holds it. The release
   * throws `AdvisoryLockLostError` when the lock was already gone (its
   * session ended mid-tick), so a run without exclusive ownership is never
   * reported as a clean one.
   */
  tryAcquire(jobName: string): Promise<(() => Promise<void>) | null>;
};

export type JobLedger = {
  /**
   * Returns the last `last_run_at` for `jobName`, or `null` if never run.
   * Should be called inside the lock so the read sees the leader's most
   * recent stamp.
   */
  getLastRunAt(jobName: string): Promise<Date | null>;

  /**
   * Stamp the *start* of a new run. The next replica that wakes up will see
   * this and skip until tomorrow.
   */
  markStarted(input: { jobName: string; runAt: Date; replicaId: string }): Promise<void>;

  /**
   * Stamp the *end* of a run with its outcome.
   */
  markFinished(input: {
    jobName: string;
    finishedAt: Date;
    status: "ok" | "partial" | "failed";
    sent?: number;
    failed?: number;
    error?: string;
  }): Promise<void>;

  /**
   * Append a row to the periodic-job-runs history table.
   */
  appendHistory(input: {
    jobName: string;
    runAt: Date;
    finishedAt: Date;
    replicaId: string;
    status: "ok" | "partial" | "failed";
    durationMs: number;
    error?: string;
  }): Promise<void>;
};

/**
 * Remediation Sprint 06 — a fixed weekly wall-clock target ("Sunday 23:00").
 * The period-based scheduler cannot express day-of-week; jobs that must run
 * at a specific weekly moment (the Creator's Sunday-night lesson
 * pre-generation) declare one of these instead of a period.
 *
 * Times are interpreted in UTC plus `utcOffsetMinutes` (e.g. -300 for
 * US-Eastern standard time). A run is due on the first tick AFTER the most
 * recent weekly target that `lastRunAt` predates — exactly once per week,
 * regardless of tick cadence or how long the fleet was down.
 */
export interface WeeklySchedule {
  /** 0 = Sunday … 6 = Saturday. */
  dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  /** Hour of day, 0-23. */
  hour: number;
  /** Minute of hour, default 0. */
  minute?: number;
  /** Fixed offset from UTC in minutes (default 0 = UTC). */
  utcOffsetMinutes?: number;
}

/** The most recent occurrence of the weekly target at or before `now`. */
export function lastWeeklyTarget(schedule: WeeklySchedule, now: Date): Date {
  const offsetMs = (schedule.utcOffsetMinutes ?? 0) * 60_000;
  const local = new Date(now.getTime() + offsetMs);
  const target = new Date(local.getTime());
  target.setUTCHours(schedule.hour, schedule.minute ?? 0, 0, 0);
  const dayDelta = (local.getUTCDay() - schedule.dayOfWeek + 7) % 7;
  target.setUTCDate(target.getUTCDate() - dayDelta);
  if (target.getTime() > local.getTime()) target.setUTCDate(target.getUTCDate() - 7);
  return new Date(target.getTime() - offsetMs);
}

/** Weekly-schedule due check: has the most recent target passed without a
 *  run at/after it? */
export function isDueWeekly(opts: {
  lastRunAt: Date | null;
  now: Date;
  schedule: WeeklySchedule;
}): boolean {
  const target = lastWeeklyTarget(opts.schedule, opts.now);
  if (!opts.lastRunAt) return opts.now.getTime() >= target.getTime();
  return opts.lastRunAt.getTime() < target.getTime();
}

export interface SafeCronOptions {
  jobName: string;
  /** Wall-clock period between runs. Default: 24h. Ignored when `schedule`
   *  is set. */
  periodMs?: number;
  /** Remediation Sprint 06: fixed weekly wall-clock target. When set, the
   *  job is due exactly once per week — on the first tick after the target
   *  — instead of on a rolling period. */
  schedule?: WeeklySchedule;
  /** How often each replica wakes up to race for the lock. Default: 5min. */
  tickIntervalMs?: number;
  /** Replica identifier baked into the ledger row for diagnostics. */
  replicaId?: string;
  ledger: JobLedger;
  lock: LeaderLock;
  /**
   * The actual work to run. Should return a `JobOutcome` so the ledger can
   * record sent/failed counts. Throwing is caught and recorded as `failed`.
   */
  run: () => Promise<JobOutcome>;
  log?: {
    info: {
      (msg: string, data?: Record<string, unknown>): void;
      (data: Record<string, unknown>, msg?: string): void;
    };
    error: {
      (msg: string, data?: Record<string, unknown>): void;
      (data: Record<string, unknown> | Error | unknown, msg?: string): void;
    };
  };
}

export interface JobOutcome {
  status: "ok" | "partial" | "failed";
  sent?: number;
  failed?: number;
  walked?: number;
  drift?: number;
  errors?: number;
}

export interface SafeCronHandle {
  /** Stop the underlying interval. */
  stop(): void;
  /**
   * Run a single tick out-of-band (e.g. admin "Run now"). `ran: false` comes
   * with the reason it did not run (`not-leader`, `not-due`, `stopped`);
   * `ran: true, reason: "lock-lost"` means the job ran but its lock session
   * ended before the release, so exclusivity was not guaranteed throughout.
   */
  triggerOnce(): Promise<{ ran: boolean; outcome?: JobOutcome; reason?: string }>;
}

/**
 * Decide whether a run is *due*. A run is due when:
 *   - There's no recorded last_run_at, or
 *   - `now - last_run_at >= periodMs - jitterMs` (jitter accounts for tick drift).
 *
 * The default jitter is half the tick interval.
 */
export function isDue(opts: {
  lastRunAt: Date | null;
  now: Date;
  periodMs: number;
  jitterMs?: number;
}): boolean {
  if (!opts.lastRunAt) return true;
  const jitter = opts.jitterMs ?? 0;
  const elapsed = opts.now.getTime() - opts.lastRunAt.getTime();
  return elapsed >= opts.periodMs - jitter;
}

const DEFAULT_PERIOD_MS = 24 * 60 * 60 * 1000;
const DEFAULT_TICK_MS = 5 * 60 * 1000;

export function startSafeCron(opts: SafeCronOptions): SafeCronHandle {
  const periodMs = opts.periodMs ?? DEFAULT_PERIOD_MS;
  const tickIntervalMs = opts.tickIntervalMs ?? DEFAULT_TICK_MS;
  const replicaId = opts.replicaId ?? `${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
  const log = opts.log;

  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let inFlight: Promise<unknown> | null = null;

  type TickResult = { ran: boolean; outcome?: JobOutcome; reason?: string };

  async function singleTick(force = false): Promise<TickResult> {
    if (stopped) return { ran: false, reason: "stopped" };
    const release = await opts.lock.tryAcquire(opts.jobName);
    if (!release) return { ran: false, reason: "not-leader" };
    let lockLost = false;
    let result: TickResult;
    try {
      result = await runAsLeader(force);
    } finally {
      try {
        await release();
      } catch (e) {
        const err = e instanceof Error ? e.message : String(e);
        if (e instanceof AdvisoryLockLostError || (e as { name?: unknown })?.name === "AdvisoryLockLostError") {
          lockLost = true;
          log?.error("advisory lock lost before release", { err, jobName: opts.jobName, replicaId });
        } else {
          log?.error("failed to release advisory lock", { err, jobName: opts.jobName });
        }
      }
    }
    // The job ran, but another replica may have led for part of it: say so.
    return lockLost && result.ran ? { ...result, reason: "lock-lost" } : result;
  }

  async function runAsLeader(force: boolean): Promise<TickResult> {
    const lastRunAt = await opts.ledger.getLastRunAt(opts.jobName);
    const now = new Date();
    const due = opts.schedule
      ? isDueWeekly({ lastRunAt, now, schedule: opts.schedule })
      : isDue({ lastRunAt, now, periodMs, jitterMs: tickIntervalMs / 2 });
    if (!force && !due) {
      return { ran: false, reason: "not-due" };
    }
    await opts.ledger.markStarted({ jobName: opts.jobName, runAt: now, replicaId });
    const start = now.getTime();
    let outcome: JobOutcome = { status: "failed" };
    let error: string | undefined;
    try {
      outcome = await opts.run();
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      outcome = { status: "failed" };
      log?.error("scheduled job threw", { err: error, jobName: opts.jobName });
    }
    const finishedAt = new Date();
    await opts.ledger.markFinished({
      jobName: opts.jobName,
      finishedAt,
      status: outcome.status,
      sent: outcome.sent,
      failed: outcome.failed,
      error,
    });
    await opts.ledger.appendHistory({
      jobName: opts.jobName,
      runAt: now,
      finishedAt,
      replicaId,
      status: outcome.status,
      durationMs: finishedAt.getTime() - start,
      error,
    });
    log?.info("scheduled job finished", {
      jobName: opts.jobName,
      status: outcome.status,
      replicaId,
    });
    return { ran: true, outcome };
  }

  function scheduleNext() {
    if (stopped) return;
    timer = setTimeout(async () => {
      inFlight = singleTick().catch((e) => {
        log?.error("scheduled tick crashed", {
          err: e instanceof Error ? e.message : String(e),
          jobName: opts.jobName,
        });
      });
      await inFlight;
      inFlight = null;
      scheduleNext();
    }, tickIntervalMs);
    if (typeof (timer as { unref?: () => void }).unref === "function") {
      (timer as unknown as { unref: () => void }).unref();
    }
  }

  // First tick fires shortly after boot so devs see something happen.
  timer = setTimeout(
    () => {
      inFlight = singleTick()
        .then(() => {})
        .catch((e) => {
          log?.error("first tick crashed", {
            err: e instanceof Error ? e.message : String(e),
            jobName: opts.jobName,
          });
        });
      scheduleNext();
    },
    Math.min(5_000, tickIntervalMs),
  );
  if (typeof (timer as { unref?: () => void }).unref === "function") {
    (timer as unknown as { unref: () => void }).unref();
  }

  return {
    stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
      timer = null;
    },
    async triggerOnce() {
      return singleTick(true);
    },
  };
}

export {
  createDrizzleLedger,
  createDrizzleAdvisoryLock,
  hashJobNameToLockKey,
  type DrizzleLikeDb,
} from "./drizzle-impl.js";

export {
  AdvisoryLockLostError,
  createSessionLeaderLock,
  type AdvisoryLockSession,
} from "./leader-lock.js";

export { computeFreshness, type FreshnessRecord, type FreshnessStatus } from "./freshness.js";

export type JobRegistryEntry = {
  jobName: string;
  service: string;
  description: string;
  /** Expected period between runs in ms. */
  periodMs: number;
  /**
   * Optional stall bound in ms, for a job whose period is too short for the
   * watchdog's `1.5 × periodMs` rule (it would page on ordinary tick drift).
   * Consumers pass it to `computeFreshness` as `staleAfterMs`.
   */
  staleAfterMs?: number;
};

/**
 * The fleet-wide job registry. Services advertise their scheduled jobs here so
 * the admin console can list everything that *should* be running, even before
 * the first tick has happened.
 */
export const JOB_REGISTRY: JobRegistryEntry[] = [
  {
    jobName: "billing.daily-expiry-reminders",
    service: "billing-svc",
    description: "Send expiry reminder emails to subscribers whose plan ends soon.",
    periodMs: DEFAULT_PERIOD_MS,
  },
  {
    jobName: "admin.soc2-evidence",
    service: "admin-svc",
    description: "Generate the daily SOC 2 evidence bundle.",
    periodMs: DEFAULT_PERIOD_MS,
  },
  {
    jobName: "family.weekly-summary",
    service: "family-svc",
    description: "Send the weekly family summary email.",
    periodMs: 7 * DEFAULT_PERIOD_MS,
  },
  {
    jobName: "research.weekly-aggregation",
    service: "research-svc",
    description: "Roll up research metrics for the past week.",
    periodMs: 7 * DEFAULT_PERIOD_MS,
  },
  {
    jobName: "comms.digest-cleanup",
    service: "comms-svc",
    description: "Drop expired notification digest rows.",
    periodMs: DEFAULT_PERIOD_MS,
  },
  {
    jobName: "comms.invite-contribution-nudge",
    service: "comms-svc",
    description:
      "Nudge learning-team members who accepted ≥48h ago but haven't contributed " +
      "(max 1 per member per 7 days; opt-out honored).",
    periodMs: DEFAULT_PERIOD_MS,
  },
  {
    jobName: "comms.invite-expiry-warning",
    service: "comms-svc",
    description: "Warn recipients of teacher→parent token invites expiring within 24h.",
    periodMs: DEFAULT_PERIOD_MS,
  },
  {
    jobName: "comms.brain-change-review-reminder",
    service: "comms-svc",
    description:
      "Remind a parent once about a structural brain-profile change they haven't " +
      "acknowledged within 7 days (latched per change; opt-out honored; non-blocking).",
    periodMs: DEFAULT_PERIOD_MS,
  },
  {
    jobName: "engagement.weekly-rollup",
    service: "engagement-svc",
    description: "Aggregate the previous week's XP into the per-learner rollup table.",
    periodMs: 7 * DEFAULT_PERIOD_MS,
  },
  {
    jobName: "integration.connector-sync-watchdog",
    service: "integration-svc",
    description: "Flag integration_connections rows whose external sync has gone stale.",
    periodMs: DEFAULT_PERIOD_MS,
  },
  {
    jobName: "identity.session-housekeeping",
    service: "identity-svc",
    description: "Expire stale sessions and refresh-token rows.",
    periodMs: DEFAULT_PERIOD_MS,
  },
  {
    jobName: "identity.curriculum-source-sync",
    service: "identity-svc",
    description:
      "Schedule due curriculum authority connectors and execute sync runs (automation stops at NEEDS_REVIEW).",
    periodMs: 5 * 60_000,
  },
  {
    // X13: the only reader of the durable Speech Buddy hard-flag queue
    // (safety_hard_flag_queue). It runs every 60 s; the watchdog pages when
    // no run has finished for 10 minutes, so a stopped reader is noticed
    // without paging on ordinary tick drift.
    jobName: "comms.safety-queue-resend",
    service: "comms-svc",
    description:
      "Re-page the moderator for unsent Speech Buddy hard-flag queue rows and raise an ops alert while any stays unsent.",
    periodMs: 60_000,
    staleAfterMs: 10 * 60_000,
  },
  {
    // X13 (owner accepted the recommended default on 2026-11-15): sent rows
    // of safety_hard_flag_queue are kept 1 year, then deleted. Unsent rows
    // are never deleted by it.
    jobName: "comms.safety-queue-retention",
    service: "comms-svc",
    description: "Delete Speech Buddy hard-flag queue rows sent to the moderator more than 1 year ago (unsent rows are kept).",
    periodMs: DEFAULT_PERIOD_MS,
  },
  {
    jobName: "admin.audit-retention",
    service: "admin-svc",
    description: "Apply the retention window to the admin audit log.",
    periodMs: DEFAULT_PERIOD_MS,
  },
  {
    jobName: "admin.run-history-janitor",
    service: "admin-svc",
    description: "Delete orphaned periodic_job_runs and billing_daily_job_runs rows.",
    periodMs: DEFAULT_PERIOD_MS,
  },
  {
    jobName: "curriculum.pacing-advance",
    service: "admin-svc",
    description:
      "Advance learner_pacing_weeks.status (planned/active/done) to match the calendar for active pacing plans.",
    periodMs: DEFAULT_PERIOD_MS,
  },
  {
    jobName: "tutor.memory-expiry",
    service: "admin-svc",
    description: "Purge tutor_memories rows past their 180-day expires_at.",
    periodMs: DEFAULT_PERIOD_MS,
  },
  {
    jobName: "tutor-k-photo-retention",
    service: "tutor-svc",
    description: "Expire kindergarten photos and drain pending photo object deletions.",
    periodMs: 60 * 60_000,
  },
  {
    jobName: "creator.weekly-generation",
    service: "admin-svc",
    description:
      "Sunday-night Creator: pre-generate each active learner's next playable lesson " +
      "(ready LessonRun + plan) via web-v2's internal creator route, so the week starts " +
      "with zero generation latency.",
    periodMs: 7 * DEFAULT_PERIOD_MS,
  },
  // Round four (lane Q): the jobs below were started by their services but
  // never registered, so the watchdog never paged when they stopped. Period
  // and tick come from each start site. Where the default bound (1.5 x the
  // period) is shorter than the period plus two ticks, so that one late tick
  // would page, the job carries a stall bound of max(10 min, period + 2
  // ticks). tests/job-registry.test.ts pins both directions and the bounds.
  {
    // Started with periodMs 60_000 and the default 5-minute tick, so it runs
    // every 5 minutes; registered at that cadence (round four, lane Q).
    jobName: "admin.outbox-drain",
    service: "admin-svc",
    description: "Drain admin-svc's transactional outbox (deferred audit appends, lead hand-offs) and heal lead mirrors.",
    periodMs: 5 * 60_000,
    staleAfterMs: 15 * 60_000,
  },
  {
    jobName: "admin.district-adaptive-rollup",
    service: "admin-svc",
    description: "Materialize the district/school adaptive posture read model (aggregate counts only).",
    periodMs: 60 * 60_000,
  },
  {
    // Started when BRAIN_SVC_URL, COMMS_SVC_URL or INTEGRATION_SVC_URL is set;
    // production requires COMMS_SVC_URL at module import, so it always runs there.
    jobName: "assessment-outbox-drain",
    service: "assessment-svc",
    description: "Deliver assessment-svc outbox rows (baseline/assessment events) to brain-svc, comms-svc and integration-svc.",
    periodMs: 60_000,
    staleAfterMs: 10 * 60_000,
  },
  {
    jobName: "baseline-finalize-reconcile",
    service: "assessment-svc",
    description: "Retry completed-but-unfinalized baseline sessions through the idempotent finalizer.",
    periodMs: 5 * 60_000,
  },
  {
    jobName: "canonical-completion-outbox-reconcile",
    service: "assessment-svc",
    description: "Enqueue missing assessment.canonical_completed outbox rows and recompute affected readiness.",
    periodMs: 10 * 60_000,
  },
  {
    jobName: "iep-document-retention",
    service: "assessment-svc",
    description: "Purge IEP source documents past their retention (legal holds skipped).",
    periodMs: 60 * 60_000,
  },
  {
    jobName: "audit.tamper-check",
    service: "audit-svc",
    description: "Verify the audit event hash chain nightly and report a break.",
    periodMs: DEFAULT_PERIOD_MS,
  },
  {
    jobName: "billing.daily-trial-ending-reminders",
    service: "billing-svc",
    description: "Notify subscriptions whose free trial ends within 3 days, once each.",
    periodMs: DEFAULT_PERIOD_MS,
  },
  {
    jobName: "billing.daily-stripe-reconciliation",
    service: "billing-svc",
    description: "Repair local subscription drift against Stripe when a webhook was dropped or arrived out of order.",
    periodMs: DEFAULT_PERIOD_MS,
  },
  {
    jobName: "billing.nightly-seat-utilization",
    service: "billing-svc",
    description: "Promote matured seat allocations, refresh per-pool use from identity-svc and raise overage events.",
    periodMs: DEFAULT_PERIOD_MS,
  },
  {
    jobName: "billing.addon-grace-expiry",
    service: "billing-svc",
    description: "Move tutor add-on rows whose grace period ended to expired.",
    periodMs: DEFAULT_PERIOD_MS,
  },
  {
    jobName: "billing.discount-reservation-sweep",
    service: "billing-svc",
    description: "Expire overdue discount reservations and return their slots to the campaign budget.",
    periodMs: 60 * 60_000,
  },
  {
    jobName: "billing.outbox-drain",
    service: "billing-svc",
    description: "Drain billing-svc's transactional outbox.",
    periodMs: 60_000,
    staleAfterMs: 10 * 60_000,
  },
  {
    jobName: "billing.quota-reached-scan",
    service: "billing-svc",
    description: "Send one notice per learner and week when metered tutor time reaches the weekly cap.",
    periodMs: 15 * 60_000,
  },
  {
    jobName: "billing.google-ack-retry",
    service: "billing-svc",
    description: "Retry Google Play purchase acknowledgements before the 3-day revocation cliff.",
    periodMs: 15 * 60_000,
  },
  {
    jobName: "billing.provider-inbox-replay",
    service: "billing-svc",
    description: "Replay received-but-unapplied payment provider events.",
    periodMs: 5 * 60_000,
  },
  {
    jobName: "comms.email-outbox-retention",
    service: "comms-svc",
    description: "Scrub, clear and delete email outbox rows past their retention window.",
    periodMs: DEFAULT_PERIOD_MS,
  },
  {
    jobName: "comms.task-escalation",
    service: "comms-svc",
    description: "Escalate overdue high-priority tasks and close expired ones.",
    periodMs: 60 * 60_000,
  },
  {
    // Started with periodMs 30_000 and the default 5-minute tick, so it runs
    // every 5 minutes; registered at that cadence.
    jobName: "comms.push-dispatch",
    service: "comms-svc",
    description: "Deliver queued push notifications.",
    periodMs: 5 * 60_000,
    staleAfterMs: 15 * 60_000,
  },
  {
    // HOLIDAY_LIFECYCLE_PERIOD_MS can lengthen the period; no deployment sets it.
    jobName: "holiday-plan-lifecycle",
    service: "family-svc",
    description: "Move holiday learning plans through their lifecycle (activate, end).",
    periodMs: 60 * 60_000,
  },
  {
    // PARENT_IEP_REPORTS_PERIOD_MS can override the period; defaults to 1 hour.
    jobName: "parent-iep-report-bundles",
    service: "family-svc",
    description: "Generate and deliver scheduled parent IEP progress report bundles (monthly on Pro, weekly on Premium).",
    periodMs: 60 * 60_000,
  },
  {
    jobName: "identity.clerk-deactivation-reconcile",
    service: "identity-svc",
    description: "Revoke sessions of users deactivated in Clerk.",
    periodMs: 5 * 60_000,
  },
  {
    jobName: "identity.outbox-drain",
    service: "identity-svc",
    description: "Drain identity-svc's transactional outbox (staff-invite emails).",
    periodMs: 60_000,
    staleAfterMs: 10 * 60_000,
  },
  {
    jobName: "iep-svc.sped-outbox-drain",
    service: "iep-svc",
    description: "Drain iep-svc's SPED transactional outbox.",
    periodMs: 30_000,
    staleAfterMs: 10 * 60_000,
  },
  {
    jobName: "integration.classroom-sync-reconciliation",
    service: "integration-svc",
    description: "Enqueue the per-tenant classroom sync reconciliation.",
    periodMs: DEFAULT_PERIOD_MS,
  },
  {
    jobName: "integration.lms-passback-drain",
    service: "integration-svc",
    description: "Deliver queued LMS grade passback rows.",
    periodMs: 60_000,
    staleAfterMs: 10 * 60_000,
  },
  {
    jobName: "integration.disconnect-purge",
    service: "integration-svc",
    description:
      "Purge a disconnected district's imported roster data, guardian contacts and family notices once its window ends (only with INTEGRATION_DISCONNECT_PURGE_ENABLED=true).",
    periodMs: 60 * 60_000,
  },
  {
    jobName: "integration.sis-import-recovery",
    service: "integration-svc",
    description: "Re-claim and re-run SIS import jobs whose runner died mid-flight.",
    periodMs: DEFAULT_PERIOD_MS,
  },
  {
    jobName: "learning-outbox-drain",
    service: "learning-svc",
    description: "Drain learning-svc's transactional outbox.",
    periodMs: 60_000,
    staleAfterMs: 10 * 60_000,
  },
  {
    jobName: "lesson-completion-reconcile",
    service: "learning-svc",
    description: "Back-fill outbox rows and summaries a completed lesson-shell session is missing.",
    periodMs: 15 * 60_000,
  },
  {
    jobName: "lesson-unclaimed-completion-sweep",
    service: "learning-svc",
    description: "Claim finished-but-unclaimed lessons on the server.",
    periodMs: 5 * 60_000,
  },
  {
    jobName: "lesson-reserve-nightly-fill",
    service: "learning-svc",
    description: "Fill the generated lesson reserve for active learner and tutor pairs.",
    periodMs: DEFAULT_PERIOD_MS,
  },
  {
    jobName: "lesson-reserve-sweep",
    service: "learning-svc",
    description: "Expire and invalidate reserve lessons and release abandoned claims.",
    periodMs: 15 * 60_000,
    staleAfterMs: 25 * 60_000,
  },
  {
    jobName: "project-media-deletion-drain",
    service: "learning-svc",
    description: "Physically delete project media queued by erasure, learner deletes and rejected uploads.",
    periodMs: 5 * 60_000,
  },
  {
    jobName: "project-media-quarantine-rescan",
    service: "learning-svc",
    description: "Re-scan project media held in quarantine while the malware scanner was unavailable; promote clean files, purge infected ones.",
    periodMs: 2 * 60_000,
  },
  {
    jobName: "learning-correction-jobs",
    service: "learning-svc",
    description: "Drive pending learning correction jobs (recompute, reconcile).",
    periodMs: 60_000,
    staleAfterMs: 10 * 60_000,
  },
  {
    jobName: "problem-session-outbox-drain",
    service: "problem-session-svc",
    description: "Drain problem-session-svc's transactional outbox.",
    periodMs: 60_000,
    staleAfterMs: 10 * 60_000,
  },
  {
    jobName: "recommendation-outbox-drain",
    service: "recommendation-svc",
    description: "Drain recommendation-svc's transactional outbox (brain-svc, engagement-svc).",
    periodMs: 60_000,
    staleAfterMs: 10 * 60_000,
  },
  {
    jobName: "support-case-sweep",
    service: "recommendation-svc",
    description: "Escalate overdue support-case acknowledgements and run due outcome checks.",
    periodMs: 15 * 60_000,
    staleAfterMs: 25 * 60_000,
  },
  {
    jobName: "recommendation-notify-retry",
    service: "recommendation-svc",
    description: "Retry failed parent recommendation notifications to comms-svc.",
    periodMs: 5 * 60_000,
  },
  {
    jobName: "recommendation-placement-consent-reminders",
    service: "recommendation-svc",
    description: "Remind parents of an unanswered placement card at 24 h and 72 h, and tell the care team at 72 h.",
    periodMs: 30 * 60_000,
    staleAfterMs: 90 * 60_000,
  },
  {
    jobName: "recommendation-progression-lifecycle",
    service: "recommendation-svc",
    description: "Remind parents of an unanswered delivery-level suggestion on days 3 and 7, and expire it on day 14 (VD9).",
    periodMs: 30 * 60_000,
    staleAfterMs: 90 * 60_000,
  },
  {
    jobName: "main-brain-monitor-sweep",
    service: "recommendation-svc",
    description: "Hourly main-brain monitor reconciliation sweep.",
    periodMs: 60 * 60_000,
  },
];
