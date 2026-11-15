/**
 * The durable Speech Buddy hard-flag queue (X13), in Postgres
 * (`safety_hard_flag_queue`, migration 0411).
 *
 * A hard flag (self-harm, abuse disclosure) whose on-call moderator page
 * could not be made used to be written to `${SAFETY_QUEUE_DIR}/<id>.json` on
 * the pod's file system. Deployed pods run with a read-only root file
 * system and nothing set SAFETY_QUEUE_DIR, so the write failed everywhere;
 * where it landed it died with the pod; and nothing ever read the directory
 * back. The queue is now a table: a row survives any pod restart, every
 * replica sees it, and `comms.safety-queue-resend` (lib/safety-hard-flag.ts)
 * reads it back.
 *
 * X15 (the correlation id is caller-supplied) no longer concerns a path:
 * the id reaches the database only as a bound parameter. A flag is still
 * never refused for its id — refusing would drop a child-safety alert.
 *
 * Rows carry the minimised payload the file carried: no transcript, no
 * guardian or moderator address, the learner only as ai-svc's one-way hash.
 */
import { sql } from "drizzle-orm";

/**
 * Why the flag is queued. `comms_unreachable` rows are written by ai-svc
 * (speech_buddy/events.py hand_off_to_comms_queue, source 'ai-svc') when it
 * could not reach this service at all.
 */
export type SafetyQueueReason = "moderator_unconfigured" | "no_recipients" | "send_failed" | "comms_unreachable";

export interface SafetyQueueEntry {
  correlationId: string;
  category: string;
  severity: string | null;
  ageBand: string | null;
  learnerIdHash: string | null;
  raisedAt: string | null;
  reason: SafetyQueueReason;
}

export interface QueuedHardFlag extends SafetyQueueEntry {
  id: string;
  queuedAt: Date;
  attempts: number;
  lastError: string | null;
  sentAt: Date | null;
  opsAlertedAt: Date | null;
}

export interface SafetyQueueStore {
  /**
   * Record a flag. Throws when the write did not land. A second write for a
   * correlation id already queued keeps the first row (one flag, one page)
   * and reports `duplicate: true`; the flag is tracked either way.
   */
  enqueue(entry: SafetyQueueEntry): Promise<{ id: string | null; duplicate: boolean }>;
  /**
   * Claim up to `limit` unsent rows that are due, leasing each for
   * `leaseMs`: a replica that dies mid-send leaves the row due again when the
   * lease runs out, so a claimed flag is never lost to a restart.
   */
  claimDue(limit: number, leaseMs: number): Promise<QueuedHardFlag[]>;
  markSent(id: string, messageId: string | null): Promise<void>;
  /** Record a failed attempt; the row is retried at `retryAt`. */
  markFailed(id: string, error: string, retryAt: Date): Promise<void>;
  /**
   * Unsent rows queued before `queuedBefore` whose last ops alert (if any)
   * was before `alertedBefore`.
   */
  overdue(queuedBefore: Date, alertedBefore: Date, limit: number): Promise<QueuedHardFlag[]>;
  markOpsAlerted(ids: string[], at: Date): Promise<void>;
}

function rowsOf(result: any): any[] {
  return Array.isArray(result) ? result : (result?.rows ?? []);
}

function toDate(v: unknown): Date | null {
  if (v == null) return null;
  return v instanceof Date ? v : new Date(String(v));
}

function fromRow(r: any): QueuedHardFlag {
  return {
    id: String(r.id),
    correlationId: String(r.correlation_id),
    category: String(r.category),
    severity: r.severity ?? null,
    ageBand: r.age_band ?? null,
    learnerIdHash: r.learner_id_hash ?? null,
    raisedAt: r.raised_at ?? null,
    reason: r.reason,
    queuedAt: toDate(r.queued_at) as Date,
    attempts: Number(r.attempts ?? 0),
    lastError: r.last_error ?? null,
    sentAt: toDate(r.sent_at),
    opsAlertedAt: toDate(r.ops_alerted_at),
  };
}

const COLUMNS = sql.raw(
  "id, correlation_id, category, severity, age_band, learner_id_hash, raised_at, reason, queued_at, attempts, last_error, sent_at, ops_alerted_at",
);

/** The Postgres store over any drizzle database (owner or app_runtime). */
export function createPgSafetyQueueStore(db: any): SafetyQueueStore {
  return {
    async enqueue(entry) {
      const r = await db.execute(sql`
        INSERT INTO safety_hard_flag_queue
          (correlation_id, category, severity, age_band, learner_id_hash, raised_at, reason)
        VALUES
          (${entry.correlationId}, ${entry.category}, ${entry.severity}, ${entry.ageBand},
           ${entry.learnerIdHash}, ${entry.raisedAt}, ${entry.reason})
        ON CONFLICT (correlation_id) DO NOTHING
        RETURNING id`);
      const row = rowsOf(r)[0];
      return row ? { id: String(row.id), duplicate: false } : { id: null, duplicate: true };
    },
    async claimDue(limit, leaseMs) {
      const r = await db.execute(sql`
        UPDATE safety_hard_flag_queue q
           SET attempts = q.attempts + 1,
               last_attempt_at = now(),
               next_attempt_at = now() + (${leaseMs}::bigint * interval '1 millisecond')
         WHERE q.id IN (
           SELECT id FROM safety_hard_flag_queue
            WHERE sent_at IS NULL AND next_attempt_at <= now()
            ORDER BY queued_at
            LIMIT ${limit}
            FOR UPDATE SKIP LOCKED)
        RETURNING ${COLUMNS}`);
      return rowsOf(r).map(fromRow).sort((a, b) => a.queuedAt.getTime() - b.queuedAt.getTime());
    },
    async markSent(id, messageId) {
      await db.execute(sql`
        UPDATE safety_hard_flag_queue
           SET sent_at = now(), sent_message_id = ${messageId}, last_error = NULL
         WHERE id = ${id}::uuid AND sent_at IS NULL`);
    },
    async markFailed(id, error, retryAt) {
      await db.execute(sql`
        UPDATE safety_hard_flag_queue
           SET last_error = ${error.slice(0, 500)}, next_attempt_at = ${retryAt.toISOString()}::timestamptz
         WHERE id = ${id}::uuid AND sent_at IS NULL`);
    },
    async overdue(queuedBefore, alertedBefore, limit) {
      const r = await db.execute(sql`
        SELECT ${COLUMNS} FROM safety_hard_flag_queue
         WHERE sent_at IS NULL
           AND queued_at < ${queuedBefore.toISOString()}::timestamptz
           AND (ops_alerted_at IS NULL OR ops_alerted_at < ${alertedBefore.toISOString()}::timestamptz)
         ORDER BY queued_at
         LIMIT ${limit}`);
      return rowsOf(r).map(fromRow);
    },
    async markOpsAlerted(ids, at) {
      for (const id of ids) {
        await db.execute(sql`
          UPDATE safety_hard_flag_queue SET ops_alerted_at = ${at.toISOString()}::timestamptz
           WHERE id = ${id}::uuid AND sent_at IS NULL`);
      }
    },
  };
}

/**
 * An in-process store with the same contract, for tests that run without
 * Postgres. `failWrites` makes every enqueue throw, as an unreachable
 * database would.
 */
export class MemorySafetyQueueStore implements SafetyQueueStore {
  rows: QueuedHardFlag[] = [];
  nextAttempt = new Map<string, number>();
  failWrites = false;
  private seq = 0;

  async enqueue(entry: SafetyQueueEntry) {
    if (this.failWrites) throw new Error("synthetic safety queue write failure");
    if (this.rows.some((r) => r.correlationId === entry.correlationId)) return { id: null, duplicate: true };
    const id = `00000000-0000-4000-8000-${String(++this.seq).padStart(12, "0")}`;
    this.rows.push({ ...entry, id, queuedAt: new Date(), attempts: 0, lastError: null, sentAt: null, opsAlertedAt: null });
    this.nextAttempt.set(id, 0);
    return { id, duplicate: false };
  }
  async claimDue(limit: number, leaseMs: number) {
    const now = Date.now();
    const due = this.rows
      .filter((r) => !r.sentAt && (this.nextAttempt.get(r.id) ?? 0) <= now)
      .sort((a, b) => a.queuedAt.getTime() - b.queuedAt.getTime())
      .slice(0, limit);
    for (const r of due) {
      r.attempts += 1;
      this.nextAttempt.set(r.id, now + leaseMs);
    }
    return due.map((r) => ({ ...r }));
  }
  async markSent(id: string) {
    const r = this.rows.find((x) => x.id === id);
    if (r && !r.sentAt) {
      r.sentAt = new Date();
      r.lastError = null;
    }
  }
  async markFailed(id: string, error: string, retryAt: Date) {
    const r = this.rows.find((x) => x.id === id);
    if (r && !r.sentAt) {
      r.lastError = error;
      this.nextAttempt.set(id, retryAt.getTime());
    }
  }
  async overdue(queuedBefore: Date, alertedBefore: Date, limit: number) {
    return this.rows
      .filter(
        (r) =>
          !r.sentAt &&
          r.queuedAt.getTime() < queuedBefore.getTime() &&
          (!r.opsAlertedAt || r.opsAlertedAt.getTime() < alertedBefore.getTime()),
      )
      .slice(0, limit)
      .map((r) => ({ ...r }));
  }
  async markOpsAlerted(ids: string[], at: Date) {
    for (const r of this.rows) if (ids.includes(r.id) && !r.sentAt) r.opsAlertedAt = at;
  }
  byCorrelationId(correlationId: string): QueuedHardFlag | undefined {
    return this.rows.find((r) => r.correlationId === correlationId);
  }
}

let override: SafetyQueueStore | null = null;

/** Tests only: replace the store every caller resolves (null restores Postgres). */
export function setSafetyQueueStore(store: SafetyQueueStore | null): void {
  override = store;
}

/** The store the route and the resend job use: Postgres over `db`. */
export function safetyQueueStore(db: any): SafetyQueueStore {
  return override ?? createPgSafetyQueueStore(db);
}
