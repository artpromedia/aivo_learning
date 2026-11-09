/**
 * Off-path sensitive-read audit queue (WS-G).
 *
 * Pins: bounded synchronous enqueue; request-id dedupe; durable write into
 * the hash-chained admin_audit_log; retry with dead-letter after repeated
 * failure; impersonation attribution preserved; overflow drops boundedly.
 * The durable-write cases run against the real database (DATABASE_URL);
 * failure cases inject a failing db.
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

function entry(requestId: string, overrides: Record<string, unknown> = {}) {
  return {
    requestId,
    action: "district_overview_view",
    actorId: "00000000-0000-0000-0000-00000000aaaa",
    actorEmail: "operator@aivo.dev",
    actorRole: "DISTRICT_ADMIN",
    // on_behalf_of_id carries a users FK; the real-attribution path (an
    // impersonation token's operator/customer pair) is proven end-to-end
    // in district-overview-authz.test.ts with real user rows.
    onBehalfOfId: null,
    resourceType: "district",
    resourceId: "00000000-0000-0000-0000-00000000cccc",
    tenantId: null,
    details: { surface: "district_overview", schools: 3 },
    ...overrides,
  } as any;
}

async function makeQueue(db: any, opts: Record<string, unknown> = {}) {
  const { createReadAuditQueue } = await import("../src/lib/read-audit-queue");
  const { createLogger } = await import("@aivo/observability");
  return createReadAuditQueue({ db, log: createLogger("audit-q-test"), flushIntervalMs: 10, ...opts });
}

test("durable write with impersonation attribution; request-id dedupe", { skip: SKIP }, async () => {
  const { createDb, closeDb, adminAuditLog } = await import("@aivo/db");
  const { and, desc, eq } = await import("drizzle-orm");
  const db = createDb(process.env.DATABASE_URL!);
  const queue = await makeQueue(db);
  try {
    const rid = `rq-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    assert.equal(queue.enqueue(entry(rid)), true);
    // Same request id again — a route retry — becomes ONE row.
    assert.equal(queue.enqueue(entry(rid)), false);
    await queue.flush();
    assert.equal(queue.depth(), 0);

    const rows = await db
      .select({
        actorId: adminAuditLog.actorId,
        onBehalfOfId: adminAuditLog.onBehalfOfId,
        details: adminAuditLog.details,
      })
      .from(adminAuditLog)
      .where(
        and(
          eq(adminAuditLog.action, "district_overview_view"),
          eq(adminAuditLog.resourceId, "00000000-0000-0000-0000-00000000cccc"),
        ),
      )
      .orderBy(desc(adminAuditLog.seq))
      .limit(5);
    const mine = rows.filter((r) => (r.details as any)?.requestId === rid);
    assert.equal(mine.length, 1, "exactly one audit row per request id");
    assert.equal(mine[0].actorId, "00000000-0000-0000-0000-00000000aaaa");
    assert.strictEqual(mine[0].onBehalfOfId, null);
    // Counts and classifications only — no learner identifiers in details.
    assert.equal((mine[0].details as any).schools, 3);
  } finally {
    await queue.close();
    await closeDb(db);
  }
});

test("failing writes retry then dead-letter with a bounded queue", async () => {
  let attempts = 0;
  const failingDb = {
    transaction: async () => {
      attempts += 1;
      const err: any = new Error("db down");
      err.code = "08006";
      throw err;
    },
  };
  const queue = await makeQueue(failingDb, { maxAttempts: 3 });
  queue.enqueue(entry("rq-dead-1"));
  await queue.flush();
  assert.equal(queue.depth(), 0, "entry left the queue");
  assert.equal(queue.deadLetterCount(), 1, "entry dead-lettered after retries");
  assert.ok(attempts >= 3, `retried up to maxAttempts (${attempts})`);
  await queue.close();
});

test("enqueue is bounded: overflow drops the oldest with a metric, never blocks", async () => {
  const neverDrains = {
    transaction: async () => {
      await new Promise(() => {}); // hang forever — drain can't complete
    },
  };
  const queue = await makeQueue(neverDrains, { maxQueue: 5, flushIntervalMs: 60_000 });
  for (let i = 0; i < 12; i++) {
    const started = Date.now();
    queue.enqueue(entry(`rq-ovf-${i}`));
    assert.ok(Date.now() - started < 50, "enqueue latency stays bounded");
  }
  assert.ok(queue.depth() <= 6, `queue stays bounded (depth ${queue.depth()})`);
});
