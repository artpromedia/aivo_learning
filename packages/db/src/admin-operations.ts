/**
 * The durable administrative mutation lifecycle (admin-estate Prompt 4;
 * contract in @aivo/admin-contracts/operation, doc in
 * docs/admin-operations.md).
 *
 * `runAdminOperation` is the ONE way a privileged mutation executes:
 *
 *   BEGIN
 *     1. mutate            — the caller's state change
 *     2. audit             — hash-chained admin_audit_log append (savepoint);
 *                            a FAILED AUDIT ROLLS THE MUTATION BACK. Audit is
 *                            never fire-and-forget, never catch(() => {}).
 *     3. operation record  — operation_receipts row (the durable receipt)
 *     4. deliveries        — adaptive_event_outbox rows (emails, syncs);
 *                            enqueued transactionally, delivered async with
 *                            bounded retry + dead-letter + manual replay
 *     5. idempotency       — response snapshot keyed by the client's
 *                            Idempotency-Key, so a retried request REPLAYS
 *                            instead of re-executing
 *   COMMIT
 *
 * Persistence and delivery are separate words on purpose: a committed row is
 * not a delivered email. The receipt caches an aggregate delivery status and
 * reads recompute it live from the outbox.
 *
 * Receipts and audit rows must never carry secrets, invite tokens/URLs, or
 * protected learner data — callers own that discipline; helpers here only
 * add ids, statuses and attribution.
 */
import { and, eq, inArray, lte, sql } from "drizzle-orm";
import type {
  AdminOperationActor,
  AdminOperationSummary,
  OperationDeliveryStatus,
  OperationReceipt,
  ReceiptDiffEntry,
  ReceiptItemOutcome,
  ReceiptResult,
} from "@aivo/admin-contracts";
import { deliveryStatusFromCounts } from "@aivo/admin-contracts";
import { appendAudit } from "./audit-append.js";
import { enqueueAdaptiveEvent } from "./adaptive-outbox.js";
import { adminAuditLog } from "./schema/admin.js";
import { adaptiveEventOutbox } from "./schema/main-brain.js";
import { idempotencyKeys } from "./schema/idempotency.js";
import { operationReceipts } from "./schema/operation-receipts.js";

/** Structural slice so both Database and a transaction handle qualify. */
export interface AdminOpsDbLike {
  insert: (...args: never[]) => unknown;
  select: (...args: never[]) => unknown;
  update: (...args: never[]) => unknown;
  transaction: (...args: never[]) => unknown;
}

/** aggregate_type stamped on every outbox row an operation enqueues; its
 *  aggregate_id/correlation_id is the operationId, which is how delivery
 *  state is recomputed per operation. */
export const ADMIN_OPERATION_AGGREGATE = "admin_operation";

const IDEMPOTENCY_CONSTRAINT = "idempotency_keys_tenant_route_key_uq";
const DEFAULT_IDEMPOTENCY_TTL_MS = 24 * 3_600_000;

/**
 * Thrown by a caller's `mutate` when the resource changed under the client
 * (stale `expectedUpdatedAt`, duplicate unique field, revoked target…).
 * Rolls the whole transaction back — a refused mutation leaves NO durable
 * record — and route layers map it to HTTP 409 with a structured body.
 */
export class OperationConflictError extends Error {
  readonly code = "operation_conflict";
  readonly details: Record<string, unknown>;
  constructor(message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = "OperationConflictError";
    this.details = details;
  }
}

export interface AdminAuditEventInput {
  action: string;
  actorId: string;
  actorEmail: string;
  actorRole: string;
  onBehalfOfId?: string | null;
  resourceType: string;
  resourceId?: string | null;
  details?: unknown;
  ipAddress?: string | null;
  userAgent?: string | null;
  tenantId?: string | null;
}

/**
 * Hash-chained append to admin_audit_log (the exact write admin-svc's
 * `logAuditEvent` performs), returning the inserted row so callers can
 * reference it. Pass a TRANSACTION handle to make the audit row commit or
 * roll back with the mutation — appendAudit nests as a savepoint.
 */
export async function writeAdminAudit(
  dbLike: AdminOpsDbLike,
  event: AdminAuditEventInput,
): Promise<{ id: string; hash: string }> {
  const inserted = await appendAudit(dbLike, "admin_audit_log", adminAuditLog, {
    action: event.action,
    actorId: event.actorId,
    actorEmail: event.actorEmail,
    actorRole: event.actorRole,
    onBehalfOfId: event.onBehalfOfId ?? null,
    resourceType: event.resourceType,
    resourceId: event.resourceId ?? null,
    details: event.details ?? null,
    ipAddress: event.ipAddress ?? null,
    userAgent: event.userAgent ?? null,
    tenantId: event.tenantId ?? null,
  });
  const row = inserted as unknown as { id: string; hash: string };
  return { id: row.id, hash: row.hash };
}

/** One asynchronous side-effect (email, downstream sync) the operation
 *  enqueues transactionally. */
export interface AdminOperationDelivery {
  /** e.g. "admin.invite.email", "admin.audit.append". */
  eventType: string;
  /** Delivery target service (drain handler dispatches on this + eventType). */
  audience: string;
  targetPath?: string;
  /** MUST NOT contain secrets the receipt may not hold UNLESS the drain
   *  handler scrubs them at terminal state (documented per event type). */
  payload: Record<string, unknown>;
  learnerId?: string | null;
  maxAttempts?: number;
  /** Distinguishes multiple deliveries of the same eventType in one
   *  operation (outbox idempotency key = operationId:eventType:suffix). */
  idempotencySuffix?: string;
}

export interface RunAdminOperationInput<T> {
  /** Server-generated unless replaying a client-supplied id. */
  operationId?: string;
  correlationId?: string;
  actor: AdminOperationActor;
  impersonator?: AdminOperationActor | null;
  tenantId: string;
  schoolId?: string | null;
  /** Machine action key the policy layer authorized ("school.classroom.create"). */
  capability: string;
  resourceType: string;
  /** Known up front, or derived from the mutation's result (creates). */
  resourceId?: string;
  resourceIdOf?: (result: T) => string;
  /** Human resource name for the receipt (derived when it needs the result). */
  resourceNameOf?: (result: T) => string;
  /** Outbox source_service — the service that will drain these rows. */
  sourceService: string;
  requestedAt?: Date;
  breakGlass?: boolean;
  reason?: string | null;
  reference?: string | null;

  /** The state change. Throw OperationConflictError for 409s. */
  mutate: (tx: AdminOpsDbLike) => Promise<T>;

  /**
   * Audit descriptor — merged with automatic attribution (actor becomes the
   * audit actor; under impersonation the IMPERSONATOR is the audit actor and
   * the subject lands in on_behalf_of_id, matching admin_audit_log
   * semantics) and automatic details (operationId, correlationId, schoolId).
   * A custom `write` override replaces the admin_audit_log append for
   * services with their own audit table; throwing from either path rolls
   * the whole operation back.
   */
  audit:
    | AdminOperationAuditDescriptor
    | ((result: T) => AdminOperationAuditDescriptor);

  /** Async side-effects to enqueue transactionally (may depend on result). */
  deliveries?: (result: T) => AdminOperationDelivery[];

  /** Receipt presentation fields (@aivo/admin-contracts/receipt). */
  receipt: (result: T) => AdminOperationReceiptInput;

  /**
   * Client idempotency: when `key` is present, a repeat of (tenant, route,
   * key) inside the TTL replays the stored response without re-executing.
   * The snapshot row commits with the mutation, so only committed
   * operations replay.
   */
  idempotency?: {
    route: string;
    key: string | null | undefined;
    ttlMs?: number;
    /** The response to store and replay; must be JSON-serializable. */
    response: (result: T, operation: AdminOperationSummary) => {
      status: number;
      body: unknown;
    };
  };

  rollback?: OperationReceipt["rollback"];
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface AdminOperationAuditDescriptor {
  action: string;
  details?: Record<string, unknown>;
  /** Override the default admin_audit_log append (identity-svc etc.).
   *  MUST write durably in `tx`; its failure rolls the operation back. */
  write?: (tx: AdminOpsDbLike, event: AdminAuditEventInput) => Promise<{ id: string }>;
}

export interface AdminOperationReceiptInput {
  actionLabel: string;
  resourceName?: string;
  result?: ReceiptResult;
  diff?: readonly ReceiptDiffEntry[];
  items?: readonly ReceiptItemOutcome[];
  warnings?: string[];
  followUp?: OperationReceipt["followUp"];
  jobId?: string | null;
  failedServices?: readonly string[];
  /** Extra receipt-safe details merged into nothing — receipts are typed;
   *  anything beyond the contract belongs in audit details instead. */
}

export type RunAdminOperationOutput<T> =
  | {
      replayed: true;
      status: number;
      body: unknown;
    }
  | {
      replayed: false;
      result: T;
      operation: AdminOperationSummary;
      receipt: OperationReceipt;
      /** Response snapshot when idempotency was active (status/body the
       *  route should send — the same thing a replay will return). */
      status?: number;
      body?: unknown;
    };

const receiptActor = (a: AdminOperationActor): { id: string; name: string } => ({
  id: a.id,
  name: a.name ?? a.email ?? a.id,
});

function isUniqueViolation(err: unknown, constraint: string): boolean {
  let cursor: unknown = err;
  for (let depth = 0; cursor && depth < 4; depth += 1) {
    const e = cursor as { code?: string; constraint_name?: string; constraint?: string; cause?: unknown };
    if (e.code === "23505" && (e.constraint_name === constraint || e.constraint === constraint)) {
      return true;
    }
    cursor = e.cause;
  }
  return false;
}

async function readIdempotentResponse(
  db: AdminOpsDbLike,
  tenantId: string,
  route: string,
  key: string,
): Promise<{ status: number; body: unknown } | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = await (db as any)
    .select({
      responseBody: idempotencyKeys.responseBody,
      responseStatus: idempotencyKeys.responseStatus,
      expiresAt: idempotencyKeys.expiresAt,
    })
    .from(idempotencyKeys)
    .where(
      and(
        eq(idempotencyKeys.tenantId, tenantId),
        eq(idempotencyKeys.route, route),
        eq(idempotencyKeys.idempotencyKey, key),
      ),
    )
    .limit(1);
  const row = rows[0];
  if (!row || row.expiresAt <= new Date()) return null;
  return { status: row.responseStatus, body: row.responseBody };
}

export async function runAdminOperation<T>(
  dbLike: AdminOpsDbLike,
  input: RunAdminOperationInput<T>,
): Promise<RunAdminOperationOutput<T>> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = dbLike as any;
  const idemKey = input.idempotency?.key || null;

  // Fast path: a completed twin of this request replays without executing.
  if (input.idempotency && idemKey) {
    const stored = await readIdempotentResponse(
      dbLike,
      input.tenantId,
      input.idempotency.route,
      idemKey,
    );
    if (stored) return { replayed: true, status: stored.status, body: stored.body };
  }

  const operationId = input.operationId ?? crypto.randomUUID();
  const correlationId = input.correlationId ?? operationId;
  const requestedAt = input.requestedAt ?? new Date();

  try {
    return await db.transaction(async (tx: any) => {
      // 1 — the state change.
      const result = await input.mutate(tx as AdminOpsDbLike);

      const resourceId =
        input.resourceIdOf?.(result) ?? input.resourceId ?? operationId;
      const receiptInput = input.receipt(result);
      const warnings = receiptInput.warnings ?? [];

      // 2 — the audit append, transactional with the mutation. Under
      // impersonation the audit actor is the REAL operator and the subject
      // goes to on_behalf_of_id (admin_audit_log's documented semantics);
      // the operation record below carries both explicitly either way.
      const auditDescriptor =
        typeof input.audit === "function" ? input.audit(result) : input.audit;
      const auditActor = input.impersonator ?? input.actor;
      const auditEvent: AdminAuditEventInput = {
        action: auditDescriptor.action,
        actorId: auditActor.id,
        actorEmail: auditActor.email ?? "",
        actorRole: auditActor.role,
        onBehalfOfId: input.impersonator ? input.actor.id : null,
        resourceType: input.resourceType,
        resourceId,
        details: {
          ...(auditDescriptor.details ?? {}),
          operationId,
          correlationId,
          schoolId: input.schoolId ?? null,
          ...(input.impersonator
            ? { impersonatorId: input.impersonator.id, subjectActorId: input.actor.id }
            : {}),
        },
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
        tenantId: input.tenantId,
      };
      const auditRow = auditDescriptor.write
        ? await auditDescriptor.write(tx as AdminOpsDbLike, auditEvent)
        : await writeAdminAudit(tx as AdminOpsDbLike, auditEvent);

      // 3+4 — deliveries enqueued transactionally; the receipt row caches
      // the resulting aggregate status.
      const deliveries = input.deliveries?.(result) ?? [];
      for (const [i, d] of deliveries.entries()) {
        await enqueueAdaptiveEvent(tx, {
          tenantId: input.tenantId,
          learnerId: d.learnerId ?? null,
          eventType: d.eventType,
          aggregateType: ADMIN_OPERATION_AGGREGATE,
          aggregateId: operationId,
          payload: d.payload,
          sourceService: input.sourceService,
          audience: d.audience,
          targetPath: d.targetPath,
          correlationId,
          idempotencyKey: `${operationId}:${d.eventType}:${d.idempotencySuffix ?? i}`,
          maxAttempts: d.maxAttempts,
        });
      }
      const deliveryStatus: OperationDeliveryStatus =
        deliveries.length > 0 ? "queued" : "none";

      const receipt: OperationReceipt = {
        operationId,
        actionKey: input.capability,
        actionLabel: receiptInput.actionLabel,
        resource: {
          type: input.resourceType,
          id: resourceId,
          name:
            receiptInput.resourceName ??
            input.resourceNameOf?.(result) ??
            resourceId,
        },
        scope: {
          org: input.tenantId,
          ...(input.schoolId ? { school: input.schoolId } : {}),
        },
        actor: receiptActor(input.actor),
        impersonator: input.impersonator ? receiptActor(input.impersonator) : null,
        reason: input.reason ?? null,
        reference: input.reference ?? null,
        diff: receiptInput.diff ?? [],
        result: receiptInput.result ?? "ok",
        at: requestedAt.toISOString(),
        auditStatus: "confirmed",
        delivery: {
          queued: deliveries.length,
          accepted: 0,
          failed: 0,
          retryable: false,
        },
        auditRef: auditRow.id,
        jobId: receiptInput.jobId ?? null,
        followUp: receiptInput.followUp ?? null,
        rollback: input.rollback ?? {
          available: false,
          because: "This operation has no automated rollback.",
        },
        items: receiptInput.items ?? [],
        failedServices: receiptInput.failedServices ?? [],
        breakGlass: input.breakGlass ?? false,
      };

      await tx.insert(operationReceipts).values({
        operationId,
        tenantId: input.tenantId,
        actorId: input.actor.id,
        actorRole: input.actor.role,
        actionKey: input.capability,
        receipt,
        auditStatus: "confirmed",
        auditRef: auditRow.id,
        breakGlass: input.breakGlass ?? false,
        correlationId,
        schoolId: input.schoolId ?? null,
        impersonatorId: input.impersonator?.id ?? null,
        resourceType: input.resourceType,
        resourceId,
        persistenceStatus: "committed",
        deliveryStatus,
        warnings,
        retryable: false,
        rollbackAvailable: (input.rollback ?? { available: false }).available,
        idempotencyKey: idemKey,
      });

      const operation: AdminOperationSummary = {
        operationId,
        persistenceStatus: "committed",
        auditStatus: "confirmed",
        deliveryStatus,
        result: receipt.result,
        receiptPath: `/admin/receipts/${operationId}`,
      };

      // 5 — idempotency snapshot (commits with everything above).
      let status: number | undefined;
      let body: unknown;
      if (input.idempotency && idemKey) {
        const response = input.idempotency.response(result, operation);
        status = response.status;
        body = response.body;
        // An EXPIRED snapshot with this key may still exist (the fast path
        // ignored it) — clear it so the insert below succeeds. A FRESH
        // concurrent twin is untouched by this delete, so the insert still
        // collides on the unique index and the race resolves to a replay.
        await tx
          .delete(idempotencyKeys)
          .where(
            and(
              eq(idempotencyKeys.tenantId, input.tenantId),
              eq(idempotencyKeys.route, input.idempotency.route),
              eq(idempotencyKeys.idempotencyKey, idemKey),
              lte(idempotencyKeys.expiresAt, requestedAt),
            ),
          );
        await tx.insert(idempotencyKeys).values({
          tenantId: input.tenantId,
          route: input.idempotency.route,
          idempotencyKey: idemKey,
          responseBody: response.body,
          responseStatus: response.status,
          expiresAt: new Date(
            requestedAt.getTime() +
              (input.idempotency.ttlMs ?? DEFAULT_IDEMPOTENCY_TTL_MS),
          ),
        });
      }

      return { replayed: false as const, result, operation, receipt, status, body };
    });
  } catch (err) {
    // Two requests raced the same key: the loser's transaction rolled back
    // wholesale (mutation included) — replay the winner's stored response.
    if (input.idempotency && idemKey && isUniqueViolation(err, IDEMPOTENCY_CONSTRAINT)) {
      const stored = await readIdempotentResponse(
        dbLike,
        input.tenantId,
        input.idempotency.route,
        idemKey,
      );
      if (stored) return { replayed: true, status: stored.status, body: stored.body };
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Delivery-state reads (receipts recompute truth from the outbox, live)
// ---------------------------------------------------------------------------

export interface OutboxStatusCounts {
  pending: number;
  delivering: number;
  delivered: number;
  dead: number;
}

const emptyCounts = (): OutboxStatusCounts => ({
  pending: 0,
  delivering: 0,
  delivered: 0,
  dead: 0,
});

function bucketOf(status: string): keyof OutboxStatusCounts {
  // Outbox "failed" is non-terminal (awaiting retry) — it counts as pending.
  if (status === "delivered") return "delivered";
  if (status === "dead_letter") return "dead";
  if (status === "delivering") return "delivering";
  return "pending";
}

/** Outbox status counts grouped by aggregate id, for any aggregate type
 *  (admin operations, invitation rows, …). Missing ids → zero counts. */
export async function outboxCountsByAggregate(
  dbLike: AdminOpsDbLike,
  aggregateType: string,
  aggregateIds: readonly string[],
): Promise<Map<string, OutboxStatusCounts>> {
  const map = new Map<string, OutboxStatusCounts>();
  if (aggregateIds.length === 0) return map;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = await (dbLike as any)
    .select({
      aggregateId: adaptiveEventOutbox.aggregateId,
      status: adaptiveEventOutbox.status,
      count: sql<number>`count(*)::int`,
    })
    .from(adaptiveEventOutbox)
    .where(
      and(
        eq(adaptiveEventOutbox.aggregateType, aggregateType),
        inArray(adaptiveEventOutbox.aggregateId, [...aggregateIds]),
      ),
    )
    .groupBy(adaptiveEventOutbox.aggregateId, adaptiveEventOutbox.status);
  for (const row of rows) {
    if (!row.aggregateId) continue;
    const counts = map.get(row.aggregateId) ?? emptyCounts();
    counts[bucketOf(row.status)] += Number(row.count);
    map.set(row.aggregateId, counts);
  }
  return map;
}

/** Live OperationDeliveryStatus per operation id. */
export async function deliveryStateForOperations(
  dbLike: AdminOpsDbLike,
  operationIds: readonly string[],
): Promise<Map<string, { status: OperationDeliveryStatus; counts: OutboxStatusCounts }>> {
  const counts = await outboxCountsByAggregate(
    dbLike,
    ADMIN_OPERATION_AGGREGATE,
    operationIds,
  );
  const out = new Map<
    string,
    { status: OperationDeliveryStatus; counts: OutboxStatusCounts }
  >();
  for (const id of operationIds) {
    const c = counts.get(id) ?? emptyCounts();
    out.set(id, { status: deliveryStatusFromCounts(c), counts: c });
  }
  return out;
}

export interface AdminOperationReceiptRow {
  operationId: string;
  tenantId: string | null;
  receipt: OperationReceipt;
  auditStatus: string;
  deliveryStatus: OperationDeliveryStatus;
  persistenceStatus: string;
  warnings: string[];
  retryable: boolean;
  createdAt: Date;
}

/**
 * Tenant-pinned receipt read with LIVE delivery truth: the cached
 * delivery_status and the receipt's delivery counters are recomputed from
 * the outbox on every read (and the cache refreshed when it drifted).
 * A receipt belonging to another tenant returns null — the route layer
 * turns that into 404/403 without confirming existence.
 */
export async function getAdminOperationReceipt(
  dbLike: AdminOpsDbLike,
  params: { tenantId: string; operationId: string },
): Promise<AdminOperationReceiptRow | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = dbLike as any;
  const rows = await db
    .select()
    .from(operationReceipts)
    .where(eq(operationReceipts.operationId, params.operationId))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  if (!row.tenantId || row.tenantId !== params.tenantId) return null;

  const live = (await deliveryStateForOperations(dbLike, [params.operationId])).get(
    params.operationId,
  )!;
  const stored = (row.receipt ?? {}) as OperationReceipt;
  const hasDeliveries = live.status !== "none";
  const receipt: OperationReceipt = {
    ...stored,
    delivery: hasDeliveries
      ? {
          queued: live.counts.pending + live.counts.delivering,
          accepted: live.counts.delivered,
          failed: live.counts.dead,
          retryable: live.counts.dead > 0,
        }
      : (stored.delivery ?? { queued: 0, accepted: 0, failed: 0, retryable: false }),
  };
  const deliveryStatus = hasDeliveries ? live.status : (row.deliveryStatus as OperationDeliveryStatus);
  const retryable = hasDeliveries ? live.counts.dead > 0 : row.retryable;

  if (deliveryStatus !== row.deliveryStatus || retryable !== row.retryable) {
    await db
      .update(operationReceipts)
      .set({ deliveryStatus, retryable, receipt, updatedAt: new Date() })
      .where(eq(operationReceipts.operationId, params.operationId));
  }

  return {
    operationId: row.operationId,
    tenantId: row.tenantId,
    receipt,
    auditStatus: row.auditStatus,
    deliveryStatus,
    persistenceStatus: row.persistenceStatus,
    warnings: (row.warnings ?? []) as string[],
    retryable,
    createdAt: row.createdAt,
  };
}

/**
 * Manual replay of an operation's dead-lettered deliveries (receipt
 * "Retry" action). Tenant-pinned like the read; each replayed row gets
 * exactly one more attempt before dead-lettering again. Returns the number
 * of rows requeued (0 when nothing was dead).
 */
export async function retryOperationDelivery(
  dbLike: AdminOpsDbLike,
  params: { tenantId: string; operationId: string },
): Promise<{ found: boolean; retried: number; status: OperationDeliveryStatus } > {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = dbLike as any;
  const rows = await db
    .select({ tenantId: operationReceipts.tenantId })
    .from(operationReceipts)
    .where(eq(operationReceipts.operationId, params.operationId))
    .limit(1);
  const row = rows[0];
  if (!row || !row.tenantId || row.tenantId !== params.tenantId) {
    return { found: false, retried: 0, status: "none" };
  }
  const requeued = await db
    .update(adaptiveEventOutbox)
    .set({ status: "pending", nextAttemptAt: new Date(), lastError: null })
    .where(
      and(
        eq(adaptiveEventOutbox.aggregateType, ADMIN_OPERATION_AGGREGATE),
        eq(adaptiveEventOutbox.aggregateId, params.operationId),
        eq(adaptiveEventOutbox.status, "dead_letter"),
      ),
    )
    .returning({ id: adaptiveEventOutbox.id });
  const live = (await deliveryStateForOperations(dbLike, [params.operationId])).get(
    params.operationId,
  )!;
  await db
    .update(operationReceipts)
    .set({
      deliveryStatus: live.status,
      retryable: live.counts.dead > 0,
      updatedAt: new Date(),
    })
    .where(eq(operationReceipts.operationId, params.operationId));
  return { found: true, retried: requeued.length, status: live.status };
}
