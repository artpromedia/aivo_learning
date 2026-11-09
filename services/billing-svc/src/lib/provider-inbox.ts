/**
 * Durable provider-event inbox, shared by all three payment rails (GL-F04).
 *
 * THE DEFECT THIS REPLACES
 *
 * Every rail used the same shape: insert the provider's event key into a
 * dedup table, dispatch the handler, then stamp `processed_at` on success or
 * `error` on failure. A redelivery conflicted on the key and was
 * acknowledged as a duplicate WITHOUT consulting `processed_at`. So:
 *
 *   - dispatch fails → row stamped with an error, 500 returned, Stripe/Apple
 *     /Pub-Sub redelivers → "duplicate", acknowledged, never retried;
 *   - the process dies between the insert and the handler → identical shape;
 *   - and the Stripe path additionally processed the event even when the
 *     idempotency insert itself failed, relying on every downstream handler
 *     to tolerate replay rather than on a durable guarantee.
 *
 * The consequence is silent entitlement drift: paid access, seats, renewals,
 * cancellations and refunds diverging from the provider's state with nothing
 * left in the system that knows it should retry.
 *
 * THE MODEL
 *
 *   received     the row exists; no worker has claimed it (transient)
 *   processing   a worker holds a LEASE and is dispatching
 *   applied      the domain effect landed; a redelivery is a safe no-op
 *   retryable    dispatch failed or a lease expired; eligible at
 *                next_attempt_at
 *   dead_letter  attempts exhausted; an operator must look at it
 *
 * The lease is what makes a crash recoverable: a worker that dies holding a
 * lease leaves a `processing` row whose lease EXPIRES, and the next delivery
 * (or the replay job) steals it. Nothing depends on the dying process
 * getting a chance to write.
 *
 * WHAT IS DELIBERATELY NOT STORED
 *
 * The provider payload. Recovery re-fetches from the provider — Stripe
 * `events.retrieve`, Apple's notification history, the Play purchase token
 * already on the row — so no payment PII is parked at rest for the sake of
 * replay, and the provider stays the authority on its own state. The cost is
 * that replay is bounded by the provider's own retention (Stripe: 30 days),
 * which the replay job reports rather than hides.
 *
 * ACKNOWLEDGEMENT SEMANTICS
 *
 * `claim()` returns a decision; the caller maps it to a status code:
 *
 *   process        → run the handler, then markApplied / markFailed
 *   already_applied→ 200. The work is done; a redelivery is a no-op.
 *   in_progress    → 409. Another worker holds a LIVE lease. Never 200:
 *                    acknowledging here is how the old code lost events, so
 *                    the provider is asked to come back instead.
 *   dead_letter    → 200 with the state named. The provider cannot fix this
 *                    by redelivering, and hammering it helps nobody; the
 *                    row is visible to operators and the alert is theirs.
 */
import { and, asc, eq, isNull, lte, or, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";

export type InboxStatus = "received" | "processing" | "applied" | "retryable" | "dead_letter";

export type ClaimDecision = "process" | "already_applied" | "in_progress" | "dead_letter";

export interface InboxRow {
  status: InboxStatus;
  attempts: number;
  leaseOwner: string | null;
  leaseExpiresAt: Date | null;
  nextAttemptAt: Date | null;
  lastError: string | null;
  processedAt: Date | null;
}

export interface ClaimResult {
  decision: ClaimDecision;
  /** The lease token to pass back to markApplied / markFailed. */
  leaseOwner: string;
  /** Attempt number this claim represents (1 on first claim). */
  attempt: number;
  /** Current row state, when one already existed. */
  existing?: InboxRow;
}

/**
 * Binds the generic inbox operations to one rail's table and key column, so
 * the three routes share the semantics without sharing a schema.
 */
export interface InboxTable {
  /** Drizzle table object. */
  table: any;
  /** The primary-key column that carries the provider's event id. */
  keyColumn: any;
  /** Columns the inbox needs, by role. */
  columns: {
    status: any;
    attempts: any;
    leaseOwner: any;
    leaseExpiresAt: any;
    nextAttemptAt: any;
    lastError: any;
    processedAt: any;
    error: any;
  };
  /** Human label used in logs and metrics. */
  rail: "stripe" | "apple" | "google";
}

export interface InboxConfig {
  /** How long a claim holds the row before another worker may steal it. */
  leaseMs?: number;
  /** Attempts after which the row is dead-lettered instead of retried. */
  maxAttempts?: number;
  /** First retry delay; doubles per attempt, capped at `maxBackoffMs`. */
  backoffBaseMs?: number;
  maxBackoffMs?: number;
  /** Clock seam for tests. */
  now?: () => Date;
}

export const DEFAULT_INBOX_CONFIG = {
  leaseMs: 5 * 60_000,
  maxAttempts: 8,
  backoffBaseMs: 30_000,
  maxBackoffMs: 6 * 60 * 60_000,
} as const;

function resolve(config: InboxConfig = {}) {
  return {
    leaseMs: config.leaseMs ?? DEFAULT_INBOX_CONFIG.leaseMs,
    maxAttempts: config.maxAttempts ?? DEFAULT_INBOX_CONFIG.maxAttempts,
    backoffBaseMs: config.backoffBaseMs ?? DEFAULT_INBOX_CONFIG.backoffBaseMs,
    maxBackoffMs: config.maxBackoffMs ?? DEFAULT_INBOX_CONFIG.maxBackoffMs,
    now: config.now ?? (() => new Date()),
  };
}

/** Exponential backoff with a ceiling, so a long outage does not park an event for days. */
export function backoffFor(attempt: number, config: InboxConfig = {}): number {
  const { backoffBaseMs, maxBackoffMs } = resolve(config);
  return Math.min(backoffBaseMs * 2 ** Math.max(0, attempt - 1), maxBackoffMs);
}

/**
 * Failure text is written to a row an operator will read. Strip anything that
 * looks like a token or a long opaque blob: a provider error can quote the
 * payload, and the inbox must not become the place credentials accumulate.
 */
export function sanitizeError(err: unknown, maxLength = 500): string {
  const raw = err instanceof Error ? (err.message ?? String(err)) : String(err);
  return raw
    .replace(/\b[A-Za-z0-9_-]{40,}\b/g, "[redacted]")
    .replace(/(sk|pk|rk)_(live|test)_[A-Za-z0-9]+/g, "[redacted]")
    .slice(0, maxLength);
}

function rowToInbox(row: Record<string, any>): InboxRow {
  return {
    status: (row.status ?? "received") as InboxStatus,
    attempts: Number(row.attempts ?? 0),
    leaseOwner: row.leaseOwner ?? null,
    leaseExpiresAt: row.leaseExpiresAt ?? null,
    nextAttemptAt: row.nextAttemptAt ?? null,
    lastError: row.lastError ?? null,
    processedAt: row.processedAt ?? null,
  };
}

/**
 * Claim an event for processing, inserting it if this is the first delivery.
 *
 * `insertValues` must carry the provider key plus whatever descriptive
 * columns that rail records (type, subtype, timestamps). The inbox owns
 * `status`/`attempts`/lease columns and overwrites anything passed for them.
 *
 * Every state transition is a CONDITIONAL update, so two concurrent
 * deliveries of the same event cannot both win the claim: the loser sees the
 * live lease and is told `in_progress`.
 */
export async function claimEvent(
  db: any,
  spec: InboxTable,
  key: string,
  insertValues: Record<string, unknown>,
  config: InboxConfig = {},
): Promise<ClaimResult> {
  const { leaseMs, maxAttempts, now } = resolve(config);
  const at = now();
  const leaseOwner = randomUUID();
  const leaseExpiresAt = new Date(at.getTime() + leaseMs);
  const c = spec.columns;

  // First delivery: insert straight into `processing` with the lease held, so
  // there is no window where the row exists un-owned and un-processed.
  const inserted = await db
    .insert(spec.table)
    .values({
      ...insertValues,
      status: "processing",
      attempts: 1,
      leaseOwner,
      leaseExpiresAt,
      nextAttemptAt: null,
    })
    .onConflictDoNothing({ target: spec.keyColumn })
    .returning({ key: spec.keyColumn });
  if (inserted.length > 0) {
    return { decision: "process", leaseOwner, attempt: 1 };
  }

  // The row exists. Its STATE decides — not its mere existence, which is the
  // whole of the pre-fix logic.
  const rows = await db.select().from(spec.table).where(eq(spec.keyColumn, key)).limit(1);
  if (rows.length === 0) {
    // Raced with a delete (a purge job). Treat as a fresh delivery.
    return claimEvent(db, spec, key, insertValues, config);
  }
  const existing = rowToInbox(rows[0]);

  if (existing.status === "applied") {
    return { decision: "already_applied", leaseOwner, attempt: existing.attempts, existing };
  }
  if (existing.status === "dead_letter") {
    return { decision: "dead_letter", leaseOwner, attempt: existing.attempts, existing };
  }
  if (existing.status === "processing") {
    const leaseLive = existing.leaseExpiresAt !== null && existing.leaseExpiresAt > at;
    if (leaseLive) {
      return { decision: "in_progress", leaseOwner, attempt: existing.attempts, existing };
    }
    // The lease EXPIRED: the worker that held it died mid-flight. Steal it.
    // This is the case the old code turned into a permanent "duplicate".
  }

  const attempt = existing.attempts + 1;
  if (attempt > maxAttempts) {
    await db
      .update(spec.table)
      .set({ status: "dead_letter", leaseOwner: null, leaseExpiresAt: null })
      .where(eq(spec.keyColumn, key));
    return { decision: "dead_letter", leaseOwner, attempt, existing };
  }

  // Conditional steal: only if the row is still in the state we just read.
  // A concurrent claim that got here first leaves us with 0 rows updated.
  const stolen = await db
    .update(spec.table)
    .set({
      status: "processing",
      attempts: attempt,
      leaseOwner,
      leaseExpiresAt,
      nextAttemptAt: null,
    })
    .where(
      and(
        eq(spec.keyColumn, key),
        eq(c.status, existing.status),
        existing.leaseOwner === null
          ? isNull(c.leaseOwner)
          : eq(c.leaseOwner, existing.leaseOwner),
      ),
    )
    .returning({ key: spec.keyColumn });
  if (stolen.length === 0) {
    return { decision: "in_progress", leaseOwner, attempt, existing };
  }
  return { decision: "process", leaseOwner, attempt, existing };
}

/**
 * Record that the domain effect landed. Guarded on the lease so a worker
 * whose lease was stolen mid-flight cannot mark the event applied after
 * another worker has taken over — that would hide a real failure.
 *
 * Returns false when the guard rejected the write.
 */
export async function markApplied(
  db: any,
  spec: InboxTable,
  key: string,
  leaseOwner: string,
  config: InboxConfig = {},
): Promise<boolean> {
  const { now } = resolve(config);
  const c = spec.columns;
  const updated = await db
    .update(spec.table)
    .set({
      status: "applied",
      processedAt: now(),
      leaseOwner: null,
      leaseExpiresAt: null,
      nextAttemptAt: null,
      lastError: null,
    })
    .where(and(eq(spec.keyColumn, key), eq(c.leaseOwner, leaseOwner)))
    .returning({ key: spec.keyColumn });
  return updated.length > 0;
}

export async function markQuarantined(
  db: any,
  spec: InboxTable,
  key: string,
  leaseOwner: string,
  reason = "unsupported_enrollment",
  config: InboxConfig = {},
): Promise<boolean> {
  const { now } = resolve(config);
  const c = spec.columns;
  const updated = await db
    .update(spec.table)
    .set({
      status: "dead_letter",
      leaseOwner: null,
      leaseExpiresAt: null,
      nextAttemptAt: null,
      lastError: reason,
      error: reason,
      processedAt: now(),
    })
    .where(
      and(
        eq(spec.keyColumn, key),
        eq(c.status, "processing"),
        eq(c.leaseOwner, leaseOwner),
      ),
    )
    .returning({ key: spec.keyColumn });
  return updated.length > 0;
}

export interface FailureOutcome {
  status: "retryable" | "dead_letter";
  attempt: number;
  nextAttemptAt: Date | null;
}

/**
 * Record a dispatch failure. Sets `retryable` with a backoff, or
 * `dead_letter` once the attempt cap is reached.
 */
export async function markFailed(
  db: any,
  spec: InboxTable,
  key: string,
  leaseOwner: string,
  err: unknown,
  attempt: number,
  config: InboxConfig = {},
): Promise<FailureOutcome> {
  const { maxAttempts, now } = resolve(config);
  const c = spec.columns;
  const message = sanitizeError(err);
  const exhausted = attempt >= maxAttempts;
  const nextAttemptAt = exhausted
    ? null
    : new Date(now().getTime() + backoffFor(attempt, config));
  await db
    .update(spec.table)
    .set({
      status: exhausted ? "dead_letter" : "retryable",
      leaseOwner: null,
      leaseExpiresAt: null,
      nextAttemptAt,
      lastError: message,
      // The legacy `error` column stays populated so existing operator
      // queries and the reconciliation job keep working unchanged.
      error: message,
    })
    .where(and(eq(spec.keyColumn, key), eq(c.leaseOwner, leaseOwner)));
  return { status: exhausted ? "dead_letter" : "retryable", attempt, nextAttemptAt };
}

/**
 * Events eligible for replay: `retryable` and due, or `processing` with an
 * expired lease (a crashed worker). Ordered oldest-first so a backlog drains
 * in the order the provider sent it.
 */
export async function dueForReplay(
  db: any,
  spec: InboxTable,
  limit = 50,
  config: InboxConfig = {},
): Promise<Record<string, any>[]> {
  const { now } = resolve(config);
  const at = now();
  const c = spec.columns;
  return db
    .select()
    .from(spec.table)
    .where(
      or(
        and(eq(c.status, "retryable"), or(isNull(c.nextAttemptAt), lte(c.nextAttemptAt, at))),
        and(eq(c.status, "processing"), lte(c.leaseExpiresAt, at)),
      ),
    )
    .orderBy(asc(spec.columns.processedAt ? sql`received_at` : spec.keyColumn))
    .limit(limit);
}

export interface InboxHealth {
  rail: string;
  received: number;
  processing: number;
  applied: number;
  retryable: number;
  deadLetter: number;
  /** Rows a worker abandoned: `processing` past their lease. */
  staleLeases: number;
  oldestUnappliedAt: Date | null;
}

/** Operator visibility: one row per rail, for /internal/reports and alerts. */
export async function inboxHealth(
  db: any,
  spec: InboxTable,
  config: InboxConfig = {},
): Promise<InboxHealth> {
  const { now } = resolve(config);
  const at = now();
  const c = spec.columns;
  const rows = await db.select().from(spec.table);
  const health: InboxHealth = {
    rail: spec.rail,
    received: 0,
    processing: 0,
    applied: 0,
    retryable: 0,
    deadLetter: 0,
    staleLeases: 0,
    oldestUnappliedAt: null,
  };
  for (const raw of rows) {
    const row = rowToInbox(raw);
    if (row.status === "applied") health.applied += 1;
    else if (row.status === "processing") {
      health.processing += 1;
      if (row.leaseExpiresAt !== null && row.leaseExpiresAt <= at) health.staleLeases += 1;
    } else if (row.status === "retryable") health.retryable += 1;
    else if (row.status === "dead_letter") health.deadLetter += 1;
    else health.received += 1;
    if (row.status !== "applied") {
      const receivedAt = raw.receivedAt ?? null;
      if (receivedAt && (!health.oldestUnappliedAt || receivedAt < health.oldestUnappliedAt)) {
        health.oldestUnappliedAt = receivedAt;
      }
    }
  }
  void c;
  return health;
}
