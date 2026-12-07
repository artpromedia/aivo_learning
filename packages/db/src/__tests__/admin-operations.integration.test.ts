/**
 * Live-Postgres proof of the durable administrative mutation lifecycle
 * (admin-estate Prompt 4). Gated on DATABASE_URL — run with:
 *
 *   DATABASE_URL=postgresql://postgres:test@localhost:55432/aivo_test \
 *     npx vitest run src/__tests__/admin-operations.integration.test.ts
 *
 * against a database that has been migrated (npx tsx src/migrate.ts).
 *
 * What must be true, verified against the real engine because every one of
 * these is a TRANSACTIONAL claim a fake proves nothing about:
 *   - mutation + audit + operation record + outbox + idempotency snapshot
 *     commit together;
 *   - a failed audit write ROLLS THE MUTATION BACK (both the default
 *     admin_audit_log path and a custom writer);
 *   - a duplicate idempotency key replays the stored response without
 *     re-executing, including under concurrency (unique-violation path);
 *   - a conflict refusal leaves no durable trace;
 *   - impersonated operations attribute BOTH principals;
 *   - receipts read tenant-pinned with delivery truth recomputed live from
 *     the outbox (queued → delivered / dead-lettered → manual retry);
 *   - a worker crash mid-delivery is recoverable (claim lease + stale
 *     requeue), so states survive restarts.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  ADMIN_OPERATION_AGGREGATE,
  OperationConflictError,
  getAdminOperationReceipt,
  getOperationReceiptUnpinned,
  operationDisplayNames,
  outboxCountsByAggregate,
  retryOperationDelivery,
  runAdminOperation,
  type AdminOpsDbLike,
  type RunAdminOperationInput,
} from "../admin-operations.js";
import {
  drainAdaptiveOutboxOnce,
  requeueStaleDeliveries,
  type OutboxDeliveryRow,
} from "../adaptive-outbox.js";
import { createDb } from "../index.js";
import { adminAuditLog } from "../schema/admin.js";
import { idempotencyKeys } from "../schema/idempotency.js";
import { adaptiveEventOutbox } from "../schema/main-brain.js";
import { operationReceipts } from "../schema/operation-receipts.js";
import { tenants } from "../schema/tenants.js";

const url = process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error("AIVO_REQUIRE_DB_CERTIFICATION=1 but DATABASE_URL is not set: the admin-operations suite must execute, not skip");
}

// Distinct UUIDs everywhere — tenant ids, school ids and actor ids must never
// be interchangeable (Prompt 1's ground rule carries into every fixture).
const TENANT_A = "aaaa1111-0000-4000-8000-00000000000a";
const TENANT_B = "aaaa1111-0000-4000-8000-00000000000b";
const SCHOOL_A = "bbbb2222-0000-4000-8000-00000000000a";
// T3: the actors, the outbox source and the scratch resources table are per
// run, so two runs against one database (one after another, or at once)
// never count, drain, requeue or drop each other's rows, and afterAll can
// delete exactly this run's receipts, idempotency snapshots and outbox rows.
// The two tenants stay fixed (inserted ON CONFLICT DO NOTHING): every
// operation appends to admin_audit_log, which is append-only and references
// tenants, so a per-run tenant could never be deleted again.
const RUN = crypto.randomUUID().replace(/-/g, "");
const ACTOR = crypto.randomUUID();
const IMPERSONATOR = crypto.randomUUID();

const SOURCE = `admin-ops-test-${RUN}`;
const RESOURCES = sql.identifier(`admin_ops_test_resources_${RUN}`);

/** Every idempotency key this run uses, for afterAll. */
const idemKeys: string[] = [];
const idemKey = (prefix: string): string => {
  const key = `${prefix}-${RUN}-${crypto.randomUUID()}`;
  idemKeys.push(key);
  return key;
};

describe.runIf(!!url)("runAdminOperation (live Postgres)", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let db: any;

  const baseInput = (
    overrides: Partial<RunAdminOperationInput<{ id: string }>> = {},
  ): RunAdminOperationInput<{ id: string }> => ({
    actor: { id: ACTOR, role: "SCHOOL_ADMIN", name: "Sam Admin", email: "sam@example.test" },
    tenantId: TENANT_A,
    schoolId: SCHOOL_A,
    capability: "school.test.create",
    resourceType: "test_resource",
    sourceService: SOURCE,
    mutate: async (tx) => {
      const id = crypto.randomUUID();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (tx as any).execute(
        sql`INSERT INTO ${RESOURCES} (id, tenant_id, name) VALUES (${id}, ${TENANT_A}, ${"resource"})`,
      );
      return { id };
    },
    resourceIdOf: (r) => r.id,
    audit: { action: "school.test.create", details: { fixture: true } },
    receipt: () => ({ actionLabel: "Create test resource" }),
    ...overrides,
  });

  const countResources = async (): Promise<number> => {
    const rows = await db.execute(sql`SELECT count(*)::int AS n FROM ${RESOURCES}`);
    return Number((Array.isArray(rows) ? rows[0] : rows.rows?.[0])?.n ?? 0);
  };

  beforeAll(async () => {
    db = createDb(url!);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS ${RESOURCES} (
        id uuid PRIMARY KEY,
        tenant_id uuid NOT NULL,
        name text NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await db
      .insert(tenants)
      .values([
        { id: TENANT_A, name: "Lifecycle District A" },
        { id: TENANT_B, name: "Lifecycle District B" },
      ])
      .onConflictDoNothing();
  });

  afterAll(async () => {
    if (!db) return;
    await db.execute(sql`DROP TABLE IF EXISTS ${RESOURCES}`);
    await db
      .delete(adaptiveEventOutbox)
      .where(eq(adaptiveEventOutbox.sourceService, SOURCE));
    await db
      .delete(operationReceipts)
      .where(sql`${operationReceipts.actorId} IN (${ACTOR}, ${IMPERSONATOR}) OR ${operationReceipts.impersonatorId} IN (${ACTOR}, ${IMPERSONATOR})`);
    if (idemKeys.length > 0) await db.delete(idempotencyKeys).where(inArray(idempotencyKeys.idempotencyKey, idemKeys));
  });

  it("commits mutation, hash-chained audit, receipt, outbox and idempotency snapshot together", async () => {
    const before = await countResources();
    const out = await runAdminOperation(db, {
      ...baseInput(),
      deliveries: (r) => [
        {
          eventType: "admin.test.email",
          audience: "comms-svc",
          payload: { resourceId: r.id },
        },
      ],
      idempotency: {
        route: "admin-ops-test.create",
        key: idemKey("commit"),
        response: (r, op) => ({ status: 201, body: { id: r.id, operation: op } }),
      },
    });
    expect(out.replayed).toBe(false);
    if (out.replayed) throw new Error("unreachable");

    expect(await countResources()).toBe(before + 1);
    expect(out.operation).toMatchObject({
      persistenceStatus: "committed",
      auditStatus: "confirmed",
      deliveryStatus: "queued",
      result: "ok",
      receiptPath: `/admin/receipts/${out.operation.operationId}`,
    });

    const [audit] = await db
      .select()
      .from(adminAuditLog)
      .where(
        sql`${adminAuditLog.details} ->> 'operationId' = ${out.operation.operationId}`,
      );
    expect(audit).toBeTruthy();
    expect(audit.actorId).toBe(ACTOR);
    expect(audit.tenantId).toBe(TENANT_A);
    expect(audit.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(audit.details.schoolId).toBe(SCHOOL_A);

    const [receiptRow] = await db
      .select()
      .from(operationReceipts)
      .where(eq(operationReceipts.operationId, out.operation.operationId));
    expect(receiptRow).toMatchObject({
      tenantId: TENANT_A,
      schoolId: SCHOOL_A,
      actorId: ACTOR,
      persistenceStatus: "committed",
      deliveryStatus: "queued",
      auditStatus: "confirmed",
    });
    expect(receiptRow.auditRef).toBe(audit.id);
    expect(receiptRow.receipt.delivery).toEqual({
      queued: 1,
      accepted: 0,
      failed: 0,
      retryable: false,
    });

    const outbox = await db
      .select()
      .from(adaptiveEventOutbox)
      .where(eq(adaptiveEventOutbox.aggregateId, out.operation.operationId));
    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({
      aggregateType: ADMIN_OPERATION_AGGREGATE,
      correlationId: out.operation.operationId,
      status: "pending",
      sourceService: SOURCE,
    });

    expect(out.status).toBe(201);
  });

  it("rolls the WHOLE operation back when the default audit append fails", async () => {
    const before = await countResources();
    await expect(
      runAdminOperation(db, {
        ...baseInput({
          // admin_audit_log.actor_id is a uuid column — this fails the audit
          // INSERT itself, exactly the failure catch(() => {}) used to eat.
          actor: { id: "not-a-uuid", role: "SCHOOL_ADMIN" },
        }),
      }),
    ).rejects.toThrow();
    expect(await countResources()).toBe(before);
  });

  it("rolls back when a custom audit writer fails (identity-svc path)", async () => {
    const before = await countResources();
    const operationId = crypto.randomUUID();
    await expect(
      runAdminOperation(db, {
        ...baseInput(),
        operationId,
        audit: {
          action: "school.test.create",
          write: async () => {
            throw new Error("audit store unavailable");
          },
        },
      }),
    ).rejects.toThrow("audit store unavailable");
    expect(await countResources()).toBe(before);
    const receipts = await db
      .select()
      .from(operationReceipts)
      .where(eq(operationReceipts.operationId, operationId));
    expect(receipts).toHaveLength(0);
  });

  it("refused conflicts leave no durable trace", async () => {
    const before = await countResources();
    const operationId = crypto.randomUUID();
    await expect(
      runAdminOperation(db, {
        ...baseInput(),
        operationId,
        mutate: async (tx) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          await (tx as any).execute(
            sql`INSERT INTO ${RESOURCES} (id, tenant_id, name) VALUES (${crypto.randomUUID()}, ${TENANT_A}, ${"doomed"})`,
          );
          throw new OperationConflictError("resource changed underneath you", {
            expectedUpdatedAt: "2026-01-01T00:00:00.000Z",
          });
        },
      }),
    ).rejects.toBeInstanceOf(OperationConflictError);
    expect(await countResources()).toBe(before);
    expect(
      await db
        .select()
        .from(operationReceipts)
        .where(eq(operationReceipts.operationId, operationId)),
    ).toHaveLength(0);
  });

  it("replays a duplicate idempotency key without re-executing", async () => {
    const key = idemKey("dup");
    const idem = {
      route: "admin-ops-test.create",
      key,
      response: (r: { id: string }) => ({ status: 201, body: { id: r.id } }),
    };
    const first = await runAdminOperation(db, { ...baseInput(), idempotency: idem });
    if (first.replayed) throw new Error("first execution must not replay");
    const before = await countResources();
    const second = await runAdminOperation(db, { ...baseInput(), idempotency: idem });
    expect(second.replayed).toBe(true);
    expect(second.status).toBe(201);
    expect(second.body).toEqual(first.body);
    expect(await countResources()).toBe(before);
  });

  it("resolves a CONCURRENT duplicate key to one execution + one replay", async () => {
    const key = idemKey("race");
    const idem = {
      route: "admin-ops-test.create",
      key,
      response: (r: { id: string }) => ({ status: 201, body: { id: r.id } }),
    };
    const before = await countResources();
    const [a, b] = await Promise.all([
      runAdminOperation(db, { ...baseInput(), idempotency: idem }),
      runAdminOperation(db, { ...baseInput(), idempotency: idem }),
    ]);
    expect([a.replayed, b.replayed].filter(Boolean)).toHaveLength(1);
    expect(await countResources()).toBe(before + 1);
    const winner = a.replayed ? b : a;
    const loser = a.replayed ? a : b;
    if (winner.replayed || !loser.replayed) throw new Error("unreachable");
    expect(loser.body).toEqual(winner.body);
  });

  it("preserves BOTH principals on impersonated operations", async () => {
    const out = await runAdminOperation(db, {
      ...baseInput(),
      impersonator: {
        id: IMPERSONATOR,
        role: "PLATFORM_ADMIN",
        name: "Pat Platform",
        email: "pat@aivo.test",
      },
    });
    if (out.replayed) throw new Error("unreachable");
    // Audit semantics: actor_id is the REAL operator; the subject goes to
    // on_behalf_of_id (FK-free since 0235 — the ledger must not refuse
    // non-user principals) and both also land in details.
    const [audit] = await db
      .select()
      .from(adminAuditLog)
      .where(sql`${adminAuditLog.details} ->> 'operationId' = ${out.operation.operationId}`);
    expect(audit.actorId).toBe(IMPERSONATOR);
    expect(audit.onBehalfOfId).toBe(ACTOR);
    expect(audit.details.impersonatorId).toBe(IMPERSONATOR);
    expect(audit.details.subjectActorId).toBe(ACTOR);
    expect(out.receipt.actor).toEqual({ id: ACTOR, name: "Sam Admin" });
    expect(out.receipt.impersonator).toEqual({ id: IMPERSONATOR, name: "Pat Platform" });
    const [row] = await db
      .select()
      .from(operationReceipts)
      .where(eq(operationReceipts.operationId, out.operation.operationId));
    expect(row.impersonatorId).toBe(IMPERSONATOR);
  });

  it("reads receipts tenant-pinned and recomputes delivery truth live", async () => {
    const out = await runAdminOperation(db, {
      ...baseInput(),
      deliveries: (r) => [
        { eventType: "admin.test.email", audience: "comms-svc", payload: { id: r.id } },
        {
          eventType: "admin.test.sync",
          audience: "comms-svc",
          payload: { id: r.id },
          maxAttempts: 1,
        },
      ],
    });
    if (out.replayed) throw new Error("unreachable");
    const opId = out.operation.operationId;

    // Another tenant's read of this receipt: null (route → 404), never a leak.
    expect(await getAdminOperationReceipt(db, { tenantId: TENANT_B, operationId: opId })).toBeNull();

    const queued = await getAdminOperationReceipt(db, { tenantId: TENANT_A, operationId: opId });
    expect(queued?.deliveryStatus).toBe("queued");
    expect(queued?.receipt.delivery).toEqual({ queued: 2, accepted: 0, failed: 0, retryable: false });

    // Drain: email lands, sync fails its only attempt → dead letter. The
    // drain is source-scoped and may sweep rows from other tests in this
    // suite, so behavior is pinned per-operation, not on the batch stats.
    const stats = await drainAdaptiveOutboxOnce(db, {
      sourceService: SOURCE,
      deliver: async (row: OutboxDeliveryRow) =>
        row.correlationId === opId && row.eventType === "admin.test.sync"
          ? { ok: false, error: "comms rejected payload", retryable: true }
          : { ok: true },
    });
    expect(stats.deadLettered).toBe(1);
    expect(stats.delivered).toBeGreaterThanOrEqual(1);

    const partial = await getAdminOperationReceipt(db, { tenantId: TENANT_A, operationId: opId });
    expect(partial?.deliveryStatus).toBe("partial");
    expect(partial?.retryable).toBe(true);
    expect(partial?.receipt.delivery).toEqual({ queued: 0, accepted: 1, failed: 1, retryable: true });
    // The refreshed cache also persisted.
    const [row] = await db
      .select({ deliveryStatus: operationReceipts.deliveryStatus, retryable: operationReceipts.retryable })
      .from(operationReceipts)
      .where(eq(operationReceipts.operationId, opId));
    expect(row).toEqual({ deliveryStatus: "partial", retryable: true });

    // Manual retry is tenant-pinned too, then requeues ONLY the dead rows.
    expect(await retryOperationDelivery(db, { tenantId: TENANT_B, operationId: opId })).toMatchObject({
      found: false,
      retried: 0,
    });
    const retried = await retryOperationDelivery(db, { tenantId: TENANT_A, operationId: opId });
    expect(retried).toMatchObject({ found: true, retried: 1, status: "delivering" });

    const stats2 = await drainAdaptiveOutboxOnce(db, {
      sourceService: SOURCE,
      deliver: async () => ({ ok: true }),
    });
    expect(stats2.delivered).toBeGreaterThanOrEqual(1);
    const done = await getAdminOperationReceipt(db, { tenantId: TENANT_A, operationId: opId });
    expect(done?.deliveryStatus).toBe("delivered");
    expect(done?.retryable).toBe(false);
    expect(done?.receipt.delivery).toEqual({ queued: 0, accepted: 2, failed: 0, retryable: false });
  });

  it("survives a worker crash mid-delivery: lease claim + stale requeue", async () => {
    const out = await runAdminOperation(db, {
      ...baseInput(),
      deliveries: (r) => [
        { eventType: "admin.test.email", audience: "comms-svc", payload: { id: r.id } },
      ],
    });
    if (out.replayed) throw new Error("unreachable");
    const opId = out.operation.operationId;

    // The claim itself takes a visibility lease (observed from INSIDE the
    // delivery callback — the row is "delivering" with a future retry time),
    // then the "worker" dies before writing any outcome.
    let leasedNextAttempt: Date | null = null;
    const crashStats = await drainAdaptiveOutboxOnce(db, {
      sourceService: SOURCE,
      claimLeaseMs: 60_000,
      deliver: async (row: OutboxDeliveryRow) => {
        if (row.correlationId !== opId) return { ok: true };
        const [live] = await db
          .select()
          .from(adaptiveEventOutbox)
          .where(eq(adaptiveEventOutbox.id, row.id));
        expect(live.status).toBe("delivering");
        leasedNextAttempt = live.nextAttemptAt;
        throw Object.assign(new Error("worker killed"), { fatal: true });
      },
    });
    expect(crashStats.claimed).toBeGreaterThanOrEqual(1);
    expect(leasedNextAttempt!.getTime()).toBeGreaterThan(Date.now() + 30_000);

    // deliver() throwing is treated as a retryable failure by the drain —
    // reset the row to the crash shape (stranded "delivering", lease expired)
    // to model a worker that died BEFORE writing the outcome.
    await db
      .update(adaptiveEventOutbox)
      .set({ status: "delivering", nextAttemptAt: new Date(Date.now() - 1_000), attempts: 0 })
      .where(and(eq(adaptiveEventOutbox.aggregateId, opId), eq(adaptiveEventOutbox.sourceService, SOURCE)));

    const mid = await getAdminOperationReceipt(db, { tenantId: TENANT_A, operationId: opId });
    expect(mid?.deliveryStatus).toBe("delivering");

    // Restarted worker: requeue expired leases, then drain normally.
    expect(await requeueStaleDeliveries(db, SOURCE)).toBe(1);
    const stats = await drainAdaptiveOutboxOnce(db, {
      sourceService: SOURCE,
      claimLeaseMs: 60_000,
      deliver: async () => ({ ok: true }),
    });
    expect(stats.delivered).toBeGreaterThanOrEqual(1);
    const done = await getAdminOperationReceipt(db, { tenantId: TENANT_A, operationId: opId });
    expect(done?.deliveryStatus).toBe("delivered");
  });

  it("counts outbox state per aggregate for directory joins", async () => {
    const out = await runAdminOperation(db, {
      ...baseInput(),
      deliveries: (r) => [
        { eventType: "admin.test.email", audience: "comms-svc", payload: { id: r.id } },
      ],
    });
    if (out.replayed) throw new Error("unreachable");
    const counts = await outboxCountsByAggregate(db, ADMIN_OPERATION_AGGREGATE, [
      out.operation.operationId,
      "ffff9999-0000-4000-8000-0000000000ff",
    ]);
    expect(counts.get(out.operation.operationId)).toEqual({
      pending: 1,
      delivering: 0,
      delivered: 0,
      dead: 0,
    });
    expect(counts.get("ffff9999-0000-4000-8000-0000000000ff")).toBeUndefined();
  });

  it("expires idempotency snapshots: a stale key re-executes", async () => {
    // T3: a controlled clock instead of a 50 ms TTL and an 80 ms sleep. The
    // operation's `requestedAt` is the clock every expiry decision uses, so
    // the case pins it: inside the TTL the key replays, one millisecond past
    // it the operation re-executes — independent of how fast the runner is.
    const ttlMs = 60_000;
    const key = idemKey("ttl");
    const idem = {
      route: "admin-ops-test.create",
      key,
      ttlMs,
      response: (r: { id: string }) => ({ status: 201, body: { id: r.id } }),
    };
    const t0 = new Date();
    const at = (offsetMs: number) => new Date(t0.getTime() + offsetMs);
    const first = await runAdminOperation(db, { ...baseInput(), idempotency: idem, requestedAt: t0 });
    expect(first.replayed).toBe(false);
    const inside = await runAdminOperation(db, { ...baseInput(), idempotency: idem, requestedAt: at(ttlMs - 1) });
    expect(inside.replayed).toBe(true);
    // The expired row STILL EXISTS in idempotency_keys — the rerun must
    // replace it in-transaction rather than exploding on the unique index
    // (or worse, rolling the legitimate mutation back).
    const later = at(ttlMs + 1);
    const second = await runAdminOperation(db, { ...baseInput(), idempotency: idem, requestedAt: later });
    expect(second.replayed).toBe(false);
    const rows = await db
      .select()
      .from(idempotencyKeys)
      .where(and(eq(idempotencyKeys.tenantId, TENANT_A), eq(idempotencyKeys.idempotencyKey, key)));
    expect(rows).toHaveLength(1);
    expect(rows[0].expiresAt.getTime()).toBe(later.getTime() + ttlMs);
  });

  // ── WS1: platform-scoped operations (tenant_id NULL) ─────────────────
  it("platform-scoped operation: NULL tenant receipt, custom receiptPath, actor-scoped idempotency, receipt passed to the snapshot", async () => {
    const key = idemKey("ws1-platform");
    let snapshotReceiptOp: string | null = null;
    const input = baseInput({
      tenantId: null,
      schoolId: null,
      capability: "platform.test.apply",
      receiptPath: (id) => `/api/admin-svc/platform/receipts/${id}`,
      idempotency: {
        route: "test.platform",
        key,
        response: (r, operation, receipt) => {
          snapshotReceiptOp = receipt.operationId;
          return { status: 200, body: { id: r.id, operation } };
        },
      },
    });
    const out = await runAdminOperation(db, input);
    if (out.replayed) throw new Error("expected a first execution");
    expect(out.operation.receiptPath).toBe(`/api/admin-svc/platform/receipts/${out.operation.operationId}`);
    expect(out.receipt.scope).toEqual({});
    expect(snapshotReceiptOp).toBe(out.operation.operationId);
    const [row] = await db
      .select()
      .from(operationReceipts)
      .where(eq(operationReceipts.operationId, out.operation.operationId));
    expect(row.tenantId).toBeNull();
    // Idempotency is keyed per operator for platform operations.
    const [snap] = await db
      .select()
      .from(idempotencyKeys)
      .where(and(eq(idempotencyKeys.route, "test.platform"), eq(idempotencyKeys.idempotencyKey, key)));
    expect(snap.tenantId).toBe(`platform:${ACTOR}`);
    const replay = await runAdminOperation(db, input);
    expect(replay.replayed).toBe(true);
    // A different operator with the same key does NOT replay the first one's response.
    const other = await runAdminOperation(db, {
      ...input,
      actor: { id: IMPERSONATOR, role: "PLATFORM_ADMIN", name: null, email: null },
    });
    expect(other.replayed).toBe(false);

    const unpinned = await getOperationReceiptUnpinned(db, out.operation.operationId);
    expect(unpinned?.tenantId).toBeNull();
    expect(unpinned?.receipt.operationId).toBe(out.operation.operationId);
    expect(await getOperationReceiptUnpinned(db, crypto.randomUUID())).toBeNull();
    // The tenant-pinned read never returns a platform receipt.
    expect(
      await getAdminOperationReceipt(db, { tenantId: TENANT_A, operationId: out.operation.operationId }),
    ).toBeNull();
  });

  it("platform-scoped operation cannot enqueue deliveries (rolls back)", async () => {
    const before = await countResources();
    await expect(
      runAdminOperation(
        db,
        baseInput({
          tenantId: null,
          deliveries: () => [{ eventType: "x", audience: "y", payload: {} }],
        }),
      ),
    ).rejects.toThrow(/cannot enqueue deliveries/);
    expect(await countResources()).toBe(before);
  });

  it("operationDisplayNames: users row, then claims, never an id", async () => {
    const names = await operationDisplayNames(
      db,
      { id: crypto.randomUUID(), role: "PLATFORM_ADMIN", name: null, email: "ops@example.test" },
      { id: "svc-principal", role: "PLATFORM_ADMIN", name: "svc-principal", email: null },
    );
    expect(names.actor).toBe("ops@example.test");
    expect(names.impersonator).toBeNull();
  });
});
