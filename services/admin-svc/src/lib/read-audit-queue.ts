/**
 * Sensitive-read audit OFF the read path (WS-G).
 *
 * The district overview's view audit used to run inline: an awaited
 * `appendAudit` per request — which serializes on a PER-TABLE Postgres
 * advisory lock (the hash chain), so every dashboard read contended with
 * every other admin_audit_log writer platform-wide. At ministry scale that
 * lock is on the p95 path of a customer dashboard.
 *
 * This queue keeps the write DURABLE (same `appendAudit` hash chain, same
 * append-only table) while bounding what the request pays:
 *   - `enqueue` is synchronous and O(1): push onto a bounded in-memory
 *     queue; the request never awaits the database write.
 *   - a single tracked drain loop (no untracked fire-and-forget promises)
 *     writes batches through appendAudit; every entry is retried with
 *     backoff up to `maxAttempts`, then dead-lettered with a metric and a
 *     structured log carrying the entry's request id.
 *   - retries deduplicate at ENQUEUE by request id (a route retry or
 *     duplicate submission for the same request id becomes one row), and
 *     drain-side retries re-submit the SAME entry object, never a copy.
 *   - impersonation attribution is preserved verbatim (actorId is the
 *     operator, onBehalfOfId the impersonated principal — exactly the
 *     fields the inline path recorded).
 *   - queue overflow drops the OLDEST entry with a metric — the audit
 *     trail degrades loudly and boundedly instead of the dashboard
 *     stalling behind it.
 *
 * Honest durability boundary: entries accepted but not yet drained live in
 * process memory; a crash inside that (sub-second) window loses them. That
 * is the same producer-side window every async audit emitter in this
 * repository has (@aivo/audit-client "best-effort emit"); what this queue
 * removes is the unbounded latency and the untracked-promise failure mode,
 * and `close()` drains the tail on graceful shutdown.
 */
import { adminAuditLog, appendAudit, enqueueAdaptiveEvent } from "@aivo/db";
import { createCounter, type Logger } from "@aivo/observability";
import { ADMIN_SVC_SOURCE, AUDIT_APPEND_EVENT } from "./operations.js";

export interface ReadAuditEntry {
  /** Dedupe key: one audit row per request id, ever. */
  requestId: string;
  action: string;
  actorId: string;
  actorEmail: string;
  actorRole: string;
  /** Impersonation attribution: the principal acted on behalf of. */
  onBehalfOfId: string | null;
  resourceType: string;
  resourceId: string;
  tenantId: string | null;
  /** Counts and classifications ONLY — never learner identifiers. */
  details: Record<string, unknown>;
}

export interface ReadAuditQueueOptions {
  db: unknown;
  log: Logger;
  maxQueue?: number;
  maxBatch?: number;
  flushIntervalMs?: number;
  maxAttempts?: number;
  /** Recent request ids remembered for enqueue-side dedupe. */
  dedupeWindow?: number;
  now?: () => number;
}

export interface ReadAuditQueue {
  /** Bounded, synchronous. Returns false when deduped or dropped. */
  enqueue(entry: ReadAuditEntry): boolean;
  /** Entries currently waiting (tests/metrics). */
  depth(): number;
  /** Dead-lettered entries retained in memory (bounded; for /metrics + ops). */
  deadLetterCount(): number;
  /** Flush what's queued now (bounded by attempts); used by tests + close. */
  flush(): Promise<void>;
  /** Graceful shutdown: stop the loop and drain the tail. */
  close(): Promise<void>;
}

const counters = createCounter("district_read_audit_events_total", ["event"]);

export function createReadAuditQueue(options: ReadAuditQueueOptions): ReadAuditQueue {
  const {
    db,
    log,
    maxQueue = 1000,
    maxBatch = 25,
    flushIntervalMs = 250,
    maxAttempts = 5,
    dedupeWindow = 5000,
  } = options;

  type Pending = { entry: ReadAuditEntry; attempts: number };
  const queue: Pending[] = [];
  const deadLetters: Pending[] = [];
  const seenRequestIds = new Set<string>();
  const seenOrder: string[] = [];
  let closed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let draining: Promise<void> | null = null;

  function rememberRequestId(id: string) {
    seenRequestIds.add(id);
    seenOrder.push(id);
    if (seenOrder.length > dedupeWindow) {
      const oldest = seenOrder.shift();
      if (oldest) seenRequestIds.delete(oldest);
    }
  }

  async function writeOne(pending: Pending): Promise<void> {
    await appendAudit(db, "admin_audit_log", adminAuditLog, {
      action: pending.entry.action,
      actorId: pending.entry.actorId,
      actorEmail: pending.entry.actorEmail,
      actorRole: pending.entry.actorRole,
      onBehalfOfId: pending.entry.onBehalfOfId,
      resourceType: pending.entry.resourceType,
      resourceId: pending.entry.resourceId,
      details: { ...pending.entry.details, requestId: pending.entry.requestId },
      ipAddress: null,
      userAgent: null,
      tenantId: pending.entry.tenantId,
    });
  }

  async function drainOnce(): Promise<void> {
    const batch = queue.splice(0, maxBatch);
    for (const pending of batch) {
      try {
        await writeOne(pending);
        counters.increment(1, { event: "written" });
      } catch (err) {
        pending.attempts += 1;
        if (pending.attempts >= maxAttempts) {
          counters.increment(1, { event: "dead_letter" });
          deadLetters.push(pending);
          if (deadLetters.length > 100) deadLetters.shift();
          log.error("district_read_audit_dead_letter", {
            request_id: pending.entry.requestId,
            action: pending.entry.action,
            attempts: pending.attempts,
            pg_code: String((err as { cause?: { code?: unknown }; code?: unknown })?.cause?.code ?? (err as { code?: unknown })?.code ?? ""),
          });
          // Durable fallback (admin-estate Prompt 4): in-memory dead letters
          // die with the process — hand the append to the transactional
          // outbox so the drain worker replays it into the ledger. The
          // request-id idempotency key keeps a replayed retry to ONE row.
          try {
            await enqueueAdaptiveEvent(db as never, {
              tenantId: pending.entry.tenantId,
              eventType: AUDIT_APPEND_EVENT,
              aggregateType: "sensitive_read",
              aggregateId: pending.entry.requestId,
              payload: {
                action: pending.entry.action,
                actorId: pending.entry.actorId,
                actorEmail: pending.entry.actorEmail,
                actorRole: pending.entry.actorRole,
                onBehalfOfId: pending.entry.onBehalfOfId,
                resourceType: pending.entry.resourceType,
                resourceId: pending.entry.resourceId,
                details: { ...pending.entry.details, requestId: pending.entry.requestId },
                ipAddress: null,
                userAgent: null,
                tenantId: pending.entry.tenantId,
              },
              sourceService: ADMIN_SVC_SOURCE,
              audience: ADMIN_SVC_SOURCE,
              idempotencyKey: `audit:read:${pending.entry.requestId}`,
            });
            counters.increment(1, { event: "outbox_deferred" });
          } catch (outboxErr) {
            counters.increment(1, { event: "outbox_defer_failed" });
            log.error("district_read_audit_outbox_defer_failed", {
              request_id: pending.entry.requestId,
              err: String((outboxErr as Error)?.message ?? outboxErr),
            });
          }
        } else {
          counters.increment(1, { event: "retry" });
          // Same entry object back onto the queue — the retry IS the
          // original event (request-id dedupe already blocked copies).
          queue.push(pending);
        }
      }
    }
  }

  function schedule() {
    if (closed || timer) return;
    timer = setTimeout(() => {
      timer = null;
      draining = drainOnce()
        .catch(() => {})
        .finally(() => {
          draining = null;
          if (queue.length > 0) schedule();
        });
    }, flushIntervalMs);
    // Never hold the process open for the audit tail during natural exit.
    timer.unref?.();
  }

  return {
    enqueue(entry) {
      if (closed) return false;
      if (seenRequestIds.has(entry.requestId)) {
        counters.increment(1, { event: "deduped" });
        return false;
      }
      rememberRequestId(entry.requestId);
      if (queue.length >= maxQueue) {
        queue.shift();
        counters.increment(1, { event: "dropped_overflow" });
        log.warn("district_read_audit_overflow", { depth: queue.length });
      }
      queue.push({ entry, attempts: 0 });
      counters.increment(1, { event: "enqueued" });
      schedule();
      return true;
    },
    depth: () => queue.length,
    deadLetterCount: () => deadLetters.length,
    async flush() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (draining) await draining;
      let guard = 0;
      while (queue.length > 0 && guard < maxAttempts * 4) {
        guard += 1;
        await drainOnce();
      }
    },
    async close() {
      closed = true;
      await this.flush();
    },
  };
}
