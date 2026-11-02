import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  text,
  index,
  bigserial,
} from "drizzle-orm/pg-core";

/**
 * Sprint 7 — Background Jobs & Admin Console.
 *
 * `daily_job_runs` is the fleet-wide ledger that lets every replica decide
 * whether the day's tick has already run. Exactly one row per `job_name`.
 * Multiple replicas race on the advisory lock named after the job; whichever
 * acquires it inspects/updates this row inside the locked region.
 */
export const dailyJobRuns = pgTable("daily_job_runs", {
  jobName: varchar("job_name", { length: 100 }).primaryKey(),
  lastRunAt: timestamp("last_run_at", { withTimezone: true }).notNull(),
  lastFinishedAt: timestamp("last_finished_at", { withTimezone: true }),
  lastReplicaId: varchar("last_replica_id", { length: 100 }),
  lastStatus: varchar("last_status", { length: 20 }),
  lastSent: integer("last_sent"),
  lastFailed: integer("last_failed"),
  lastError: text("last_error"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Append-only history for the *billing* daily batch (Task #60). Pruned to the
 * last 30 rows per job_name in application code, with a SQL janitor as defense
 * in depth (Task #72).
 */
export const billingDailyJobRuns = pgTable(
  "billing_daily_job_runs",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    jobName: varchar("job_name", { length: 100 }).notNull(),
    runAt: timestamp("run_at", { withTimezone: true }).notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    replicaId: varchar("replica_id", { length: 100 }),
    status: varchar("status", { length: 20 }).notNull(),
    sent: integer("sent"),
    failed: integer("failed"),
    durationMs: integer("duration_ms"),
    error: text("error"),
  },
  (t) => [
    index("idx_billing_daily_job_runs_job_run").on(t.jobName, t.runAt),
    index("idx_billing_daily_job_runs_status").on(t.status),
  ],
);

/**
 * Generic append-only history for *every* fleet-wide periodic job (Task #78).
 * Pruned per-job to the last 50 rows on insert; a janitor keeps it bounded
 * even if the inline prune fails (Task #178).
 */
export const periodicJobRuns = pgTable(
  "periodic_job_runs",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    jobName: varchar("job_name", { length: 100 }).notNull(),
    runAt: timestamp("run_at", { withTimezone: true }).notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    replicaId: varchar("replica_id", { length: 100 }),
    status: varchar("status", { length: 20 }).notNull(),
    durationMs: integer("duration_ms"),
    error: text("error"),
  },
  (t) => [
    index("idx_periodic_job_runs_job_run").on(t.jobName, t.runAt),
    index("idx_periodic_job_runs_run_at").on(t.runAt),
  ],
);

/**
 * Addendum C6 — the lifecycle of an operator-requested out-of-band run
 * ("Run now"), persisted by admin-svc (migration 0373). States:
 *   requested → running → succeeded | failed | cancelled | unknown
 *   - requested: the row exists before anything is dispatched;
 *   - running:   admin-svc has handed the request to the owning service,
 *                which runs one tick synchronously under the job's lock;
 *   - succeeded: the tick ran and the job reported status "ok";
 *   - failed:    the tick ran and reported "failed"/"partial", or the
 *                dispatch itself failed (transport, config, service error);
 *   - cancelled: the scheduler declined to run (not-leader, lock-lost,
 *                stopped) — `reason` carries why;
 *   - unknown:   the service answered "ran" without reporting an outcome.
 * A row left in `running` means admin-svc stopped before it saw the answer.
 */
export const JOB_RUN_REQUEST_STATES = ["requested", "running", "succeeded", "failed", "cancelled", "unknown"] as const;
export type JobRunRequestState = (typeof JOB_RUN_REQUEST_STATES)[number];

export const jobRunRequests = pgTable(
  "job_run_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobName: varchar("job_name", { length: 100 }).notNull(),
    service: varchar("service", { length: 64 }).notNull(),
    state: varchar("state", { length: 16 }).notNull().default("requested"),
    /** The owning job's own outcome status when it ran: ok | partial | failed. */
    jobOutcome: varchar("job_outcome", { length: 16 }),
    /** Scheduler reason for a declined run (not-leader, lock-lost, …). */
    reason: text("reason"),
    error: text("error"),
    requestedBy: varchar("requested_by", { length: 128 }).notNull(),
    requestedByRole: varchar("requested_by_role", { length: 50 }).notNull(),
    requestedAt: timestamp("requested_at", { withTimezone: true }).defaultNow().notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [
    index("idx_job_run_requests_job_requested").on(t.jobName, t.requestedAt),
    index("idx_job_run_requests_requested").on(t.requestedAt),
  ],
);

export type JobRunRequest = typeof jobRunRequests.$inferSelect;

export type DailyJobRun = typeof dailyJobRuns.$inferSelect;
export type BillingDailyJobRun = typeof billingDailyJobRuns.$inferSelect;
export type PeriodicJobRun = typeof periodicJobRuns.$inferSelect;

/**
 * Sprint 9 — freshness watchdog discovery store (Task #100 / #189).
 *
 * The watchdog is normally driven by the static `JOB_REGISTRY`, but it
 * also encounters job names at runtime — e.g. `daily_job_runs` rows
 * whose `job_name` isn't in the registry. This table is the persisted
 * record of those discoveries so the admin UI can show "first observed
 * at <ts>" without recomputing it from history every page load.
 *
 * Invariants:
 *   - `firstSeenAt` is set on insert and MUST NEVER be overwritten.
 *   - `lastSeenAt` is bumped on every observation via
 *     `onConflictDoUpdate({ target: jobName, set: { lastSeenAt: now } })`.
 */
export const freshnessWatchdogDiscoveries = pgTable("freshness_watchdog_discoveries", {
  jobName: varchar("job_name", { length: 100 }).primaryKey(),
  firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).defaultNow().notNull(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).defaultNow().notNull(),
});

export type FreshnessWatchdogDiscovery = typeof freshnessWatchdogDiscoveries.$inferSelect;

/**
 * R15 — durable per-job sweep cursors.
 *
 * The Stripe reconciliation sweep pages by keyset within one run, but the
 * SCHEDULED wrapper previously restarted from the beginning on every run:
 * above the per-run row budget (default 5,000) later rows were re-walked
 * never-reached — the tail starved. One row per job persists where a
 * truncated sweep stopped so the next run resumes there, and `sweepEpoch`
 * counts completed full passes so dashboards can tell "no drift found"
 * from "has never finished a pass".
 */
export const billingJobCursors = pgTable("billing_job_cursors", {
  jobName: varchar("job_name", { length: 100 }).primaryKey(),
  /** Keyset cursor of the last processed row; null = next run starts a fresh pass. */
  cursor: text("cursor"),
  /** Completed full passes over the population. */
  sweepEpoch: integer("sweep_epoch").default(0).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type BillingJobCursor = typeof billingJobCursors.$inferSelect;
