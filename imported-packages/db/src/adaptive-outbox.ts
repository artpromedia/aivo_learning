/**
 * Transactional outbox helpers for state-changing adaptive events
 * (ADR 0011 §6, Phase 8).
 *
 * Producers call `enqueueAdaptiveEvent` INSIDE the same transaction as the
 * state change (pass the tx handle) so the event exists iff the state
 * change committed. Each service drains its own rows with
 * `drainAdaptiveOutboxOnce` on a fleet-safe schedule (@aivo/scheduling) —
 * delivery goes through the caller-supplied `deliver` function (an
 * authenticated internal service call and/or a JetStream publish), with
 * bounded exponential retry and a dead-letter terminal state. Poison rows
 * never block the queue; replay = flipping dead_letter back to pending.
 */
import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";
import { adaptiveEventOutbox } from "./schema/main-brain.js";

/** Structural slice so both Database and a transaction handle qualify. */
export interface OutboxDbLike {
  insert: (...args: never[]) => unknown;
  select: (...args: never[]) => unknown;
  update: (...args: never[]) => unknown;
}

export interface EnqueueAdaptiveEventInput {
  tenantId?: string | null;
  learnerId?: string | null;
  eventType: string;
  aggregateType?: string;
  aggregateId?: string;
  payload: Record<string, unknown>;
  sourceService: string;
  /** Delivery target service (HTTP audience) or JetStream subject. */
  audience: string;
  /** Relative path for HTTP delivery (e.g. "/api/recommendations/candidates"). */
  targetPath?: string;
  correlationId?: string;
  causationId?: string;
  /** Stable idempotency key; duplicate enqueues are no-ops. */
  idempotencyKey: string;
  maxAttempts?: number;
}

/**
 * Insert an outbox row (idempotent on idempotencyKey). Call with the SAME
 * tx as the state change it announces.
 */
export async function enqueueAdaptiveEvent(
  dbLike: OutboxDbLike,
  input: EnqueueAdaptiveEventInput,
): Promise<{ enqueued: boolean; id?: string }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = dbLike as any;
  const rows = await db
    .insert(adaptiveEventOutbox)
    .values({
      tenantId: input.tenantId ?? null,
      learnerId: input.learnerId ?? null,
      eventType: input.eventType,
      aggregateType: input.aggregateType ?? null,
      aggregateId: input.aggregateId ?? null,
      payload: input.payload,
      sourceService: input.sourceService,
      audience: input.audience,
      targetPath: input.targetPath ?? null,
      correlationId: input.correlationId ?? null,
      causationId: input.causationId ?? null,
      idempotencyKey: input.idempotencyKey,
      maxAttempts: input.maxAttempts ?? 8,
    })
    .onConflictDoNothing({ target: adaptiveEventOutbox.idempotencyKey })
    .returning({ id: adaptiveEventOutbox.id });
  return rows.length > 0 ? { enqueued: true, id: rows[0].id } : { enqueued: false };
}

/* ----------------------- Owner command envelopes (CC-08) ----------------- */

/**
 * Typed command to an OWNING service (brain-svc command inbox, mastery-svc
 * observation intake). This is the only sanctioned way for a non-owner to
 * request a mutation of canonical Brain/mastery state: the command travels
 * as an outbox row in the producer's transaction and the owner adjudicates
 * it (idempotent on `idempotencyKey`, replayed in `observedAt` order).
 */
export interface OwnerCommandTarget {
  /** Delivery audience — the owning service. */
  audience: "brain-svc" | "mastery-svc";
  /** Owner intake path (e.g. "/api/brain/inbox/commands"). */
  targetPath: string;
}

export const OWNER_COMMAND_TARGETS = {
  brainStateCommands: { audience: "brain-svc", targetPath: "/api/brain/inbox/commands" },
  masteryObservationIntake: {
    audience: "mastery-svc",
    targetPath: "/api/mastery/observations/intake",
  },
} as const satisfies Record<string, OwnerCommandTarget>;

export interface EnqueueOwnerCommandInput {
  target: OwnerCommandTarget;
  /** Closed command vocabulary (mirrored in @aivo/aivo-intelligence-contracts). */
  commandType: string;
  tenantId: string;
  learnerId: string;
  sourceService: string;
  /** Causation anchor: session id, recommendation id, … */
  sourceEventId?: string;
  /** When the evidence was observed — the owner's replay ordering key. */
  observedAt: Date;
  /** Optional optimistic pin on the owner's monotonic state sequence. */
  expectedStateSeq?: number;
  payload: Record<string, unknown>;
  /** Stable idempotency key; duplicate enqueues and deliveries are no-ops. */
  idempotencyKey: string;
  correlationId?: string;
  maxAttempts?: number;
}

/** Outbox event type carried by every owner command row. */
export const OWNER_COMMAND_EVENT_TYPE = "owner.command" as const;

/**
 * Enqueue a typed owner command (same tx as the producer's own state
 * change). The wire body IS the BrainStateCommand / observation envelope
 * the owner validates; nothing here writes the owner's tables.
 */
export async function enqueueOwnerCommand(
  dbLike: OutboxDbLike,
  input: EnqueueOwnerCommandInput,
): Promise<{ enqueued: boolean; id?: string; idempotencyKey: string }> {
  const envelope = {
    commandType: input.commandType,
    idempotencyKey: input.idempotencyKey,
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    sourceService: input.sourceService,
    ...(input.sourceEventId ? { sourceEventId: input.sourceEventId } : {}),
    observedAt: input.observedAt.toISOString(),
    ...(input.expectedStateSeq !== undefined ? { expectedStateSeq: input.expectedStateSeq } : {}),
    payload: input.payload,
  };
  const result = await enqueueAdaptiveEvent(dbLike, {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    eventType: OWNER_COMMAND_EVENT_TYPE,
    aggregateType: input.commandType,
    aggregateId: input.sourceEventId,
    payload: envelope,
    sourceService: input.sourceService,
    audience: input.target.audience,
    targetPath: input.target.targetPath,
    correlationId: input.correlationId,
    causationId: input.sourceEventId,
    idempotencyKey: input.idempotencyKey,
    maxAttempts: input.maxAttempts,
  });
  return { ...result, idempotencyKey: input.idempotencyKey };
}

export interface OutboxDeliveryRow {
  id: string;
  tenantId: string | null;
  learnerId: string | null;
  eventType: string;
  payload: Record<string, unknown>;
  audience: string;
  targetPath: string | null;
  correlationId: string | null;
  causationId: string | null;
  idempotencyKey: string;
  attempts: number;
}

export type OutboxDeliveryResult =
  | { ok: true }
  | { ok: false; error: string; retryable: boolean };

export interface DrainOptions {
  sourceService: string;
  batchSize?: number;
  /** Base backoff in ms; attempt n retries after base * 2^n. */
  backoffBaseMs?: number;
  /**
   * Claim visibility timeout: when set, claiming a row also moves its
   * `nextAttemptAt` to now + lease, so a drainer that dies mid-delivery
   * leaves a row that `requeueStaleDeliveries` can recover once the lease
   * expires (instead of a row stranded in "delivering" forever). Size it
   * comfortably above the slowest expected delivery. Services that set
   * this should run `requeueStaleDeliveries` on the same schedule.
   */
  claimLeaseMs?: number;
  /**
   * Restrict the claim to these idempotency keys (a targeted replay, or a
   * test that must not claim rows another concurrent drain of the same
   * service owns). Omitted = every due row of the service.
   */
  idempotencyKeys?: readonly string[];
  deliver: (row: OutboxDeliveryRow) => Promise<OutboxDeliveryResult>;
  log?: { info: (o: object, m?: string) => void; warn: (o: object, m?: string) => void };
  now?: () => Date;
}

export interface DrainStats {
  claimed: number;
  delivered: number;
  retried: number;
  deadLettered: number;
}

/**
 * Deliver one batch of due rows for a service. Rows are claimed with
 * FOR UPDATE SKIP LOCKED so concurrent drainers never double-deliver.
 */
export async function drainAdaptiveOutboxOnce(
  dbLike: OutboxDbLike,
  options: DrainOptions,
): Promise<DrainStats> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = dbLike as any;
  const now = options.now ?? (() => new Date());
  const batchSize = options.batchSize ?? 25;
  const backoffBase = options.backoffBaseMs ?? 30_000;
  const stats: DrainStats = { claimed: 0, delivered: 0, retried: 0, deadLettered: 0 };

  const claimed: OutboxDeliveryRow[] = await db.transaction(async (tx: any) => {
    const rows = await tx
      .select()
      .from(adaptiveEventOutbox)
      .where(
        and(
          eq(adaptiveEventOutbox.sourceService, options.sourceService),
          inArray(adaptiveEventOutbox.status, ["pending", "failed"]),
          lte(adaptiveEventOutbox.nextAttemptAt, now()),
          options.idempotencyKeys
            ? inArray(adaptiveEventOutbox.idempotencyKey, [...options.idempotencyKeys])
            : undefined,
        ),
      )
      .orderBy(asc(adaptiveEventOutbox.nextAttemptAt))
      .limit(batchSize)
      .for("update", { skipLocked: true });
    if (rows.length === 0) return [];
    await tx
      .update(adaptiveEventOutbox)
      .set(
        options.claimLeaseMs
          ? {
              status: "delivering",
              nextAttemptAt: new Date(now().getTime() + options.claimLeaseMs),
            }
          : { status: "delivering" },
      )
      .where(
        inArray(
          adaptiveEventOutbox.id,
          rows.map((r: { id: string }) => r.id),
        ),
      );
    return rows.map((r: typeof adaptiveEventOutbox.$inferSelect) => ({
      id: r.id,
      tenantId: r.tenantId,
      learnerId: r.learnerId,
      eventType: r.eventType,
      payload: r.payload as Record<string, unknown>,
      audience: r.audience,
      targetPath: r.targetPath,
      correlationId: r.correlationId,
      causationId: r.causationId,
      idempotencyKey: r.idempotencyKey,
      attempts: r.attempts,
    }));
  });

  stats.claimed = claimed.length;

  for (const row of claimed) {
    let result: OutboxDeliveryResult;
    try {
      result = await options.deliver(row);
    } catch (err) {
      result = {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        retryable: true,
      };
    }
    if (result.ok) {
      stats.delivered += 1;
      await db
        .update(adaptiveEventOutbox)
        .set({
          status: "delivered",
          deliveredAt: now(),
          attempts: sql`${adaptiveEventOutbox.attempts} + 1`,
          lastError: null,
        })
        .where(eq(adaptiveEventOutbox.id, row.id));
      continue;
    }
    const attempts = row.attempts + 1;
    const [current] = await db
      .select({ maxAttempts: adaptiveEventOutbox.maxAttempts })
      .from(adaptiveEventOutbox)
      .where(eq(adaptiveEventOutbox.id, row.id));
    const maxAttempts = current?.maxAttempts ?? 8;
    const exhausted = !result.retryable || attempts >= maxAttempts;
    if (exhausted) {
      stats.deadLettered += 1;
      options.log?.warn(
        {
          event: "adaptive_outbox.dead_letter",
          outboxId: row.id,
          eventType: row.eventType,
          attempts,
          error: result.error,
        },
        "[adaptive-outbox] row dead-lettered",
      );
    } else {
      stats.retried += 1;
    }
    await db
      .update(adaptiveEventOutbox)
      .set({
        status: exhausted ? "dead_letter" : "failed",
        attempts,
        lastError: result.error.slice(0, 2000),
        nextAttemptAt: new Date(now().getTime() + backoffBase * 2 ** Math.min(attempts, 8)),
      })
      .where(eq(adaptiveEventOutbox.id, row.id));
  }
  return stats;
}

/**
 * Recover rows stranded in "delivering" by a drainer that died mid-flight
 * (worker crash/restart between claim and outcome write). Only meaningful
 * for services that claim with `claimLeaseMs`: the claim moved
 * `nextAttemptAt` to the lease expiry, so a "delivering" row whose
 * `nextAttemptAt` has passed is provably abandoned — flip it back to
 * pending for the next drain. Without a lease, a mid-flight row's
 * `nextAttemptAt` is still its (past) due time and this would requeue live
 * work, so DO NOT call it for lease-less services.
 *
 * Delivery handlers must stay idempotent regardless: a crash after the
 * remote call but before the outcome write redelivers on requeue (at-least-
 * once, as with any outbox).
 */
export async function requeueStaleDeliveries(
  dbLike: OutboxDbLike,
  sourceService: string,
  options: { now?: () => Date; log?: DrainOptions["log"]; idempotencyKeys?: readonly string[] } = {},
): Promise<number> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = dbLike as any;
  const now = options.now ?? (() => new Date());
  const rows = await db
    .update(adaptiveEventOutbox)
    .set({ status: "pending" })
    .where(
      and(
        eq(adaptiveEventOutbox.sourceService, sourceService),
        eq(adaptiveEventOutbox.status, "delivering"),
        lte(adaptiveEventOutbox.nextAttemptAt, now()),
        options.idempotencyKeys
          ? inArray(adaptiveEventOutbox.idempotencyKey, [...options.idempotencyKeys])
          : undefined,
      ),
    )
    .returning({ id: adaptiveEventOutbox.id });
  if (rows.length > 0) {
    options.log?.warn(
      { event: "adaptive_outbox.stale_requeued", sourceService, count: rows.length },
      "[adaptive-outbox] requeued rows abandoned mid-delivery",
    );
  }
  return rows.length;
}

/** Replay dead-lettered rows (ops action / reconciliation job). */
export async function replayDeadLetters(
  dbLike: OutboxDbLike,
  sourceService: string,
  limit = 100,
): Promise<number> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = dbLike as any;
  const rows = await db
    .update(adaptiveEventOutbox)
    .set({ status: "pending", nextAttemptAt: new Date(), lastError: null })
    .where(
      and(
        eq(adaptiveEventOutbox.sourceService, sourceService),
        eq(adaptiveEventOutbox.status, "dead_letter"),
      ),
    )
    .returning({ id: adaptiveEventOutbox.id });
  return Math.min(rows.length, limit);
}

/** Oldest undelivered row age in seconds (readiness / observability). */
export async function adaptiveOutboxBacklog(
  dbLike: OutboxDbLike,
  sourceService: string,
): Promise<{ pending: number; deadLetter: number; oldestPendingSeconds: number | null }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = dbLike as any;
  const [row] = await db
    .select({
      pending: sql<number>`COUNT(*) FILTER (WHERE ${adaptiveEventOutbox.status} IN ('pending','failed','delivering'))`,
      deadLetter: sql<number>`COUNT(*) FILTER (WHERE ${adaptiveEventOutbox.status} = 'dead_letter')`,
      oldest: sql<string | null>`MIN(${adaptiveEventOutbox.createdAt}) FILTER (WHERE ${adaptiveEventOutbox.status} IN ('pending','failed'))`,
    })
    .from(adaptiveEventOutbox)
    .where(eq(adaptiveEventOutbox.sourceService, sourceService));
  const oldest = row?.oldest ? new Date(row.oldest) : null;
  return {
    pending: Number(row?.pending ?? 0),
    deadLetter: Number(row?.deadLetter ?? 0),
    oldestPendingSeconds: oldest
      ? Math.max(0, Math.round((Date.now() - oldest.getTime()) / 1000))
      : null,
  };
}
