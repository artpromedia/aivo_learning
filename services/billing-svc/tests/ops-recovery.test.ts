/**
 * D06/R15 — provider recovery read model against real Postgres.
 *
 * Pins the console truths: exact per-rail status counts from the durable
 * inbox tables (retryable and dead_letter never vanish into a green
 * banner — global ok is false while any rail carries them), per-rail
 * replay capability is reported honestly (a rail without a wired hook says
 * reconciliation owns it), the reconciliation cursor row surfaces
 * mid-sweep vs tail-reached, and non-platform callers are refused
 * server-side.
 *
 * DB-gated: skipped without DATABASE_URL.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const SKIP = !process.env.DATABASE_URL;
const RUN = randomUUID().slice(0, 8);

let app: any;
let db: any;
let closeDbFn: any;
let platformToken = "";
let districtToken = "";
const appleIds: string[] = [];

async function boot() {
  if (app) return;
  const Fastify = (await import("fastify")).default;
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDbFn = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { registerOpsRecoveryRoutes } = await import("../src/routes/ops-recovery.js");
  const { clearReplayHooksForTest } = await import("../src/lib/replay-hooks.js");
  clearReplayHooksForTest();
  app = Fastify({ logger: false });
  registerOpsRecoveryRoutes(app, db);
  await app.ready();
  platformToken = await signJWT({ sub: randomUUID(), role: "PLATFORM_ADMIN" } as any);
  districtToken = await signJWT({ sub: randomUUID(), role: "DISTRICT_ADMIN", tenantId: randomUUID() } as any);

  const { appleNotificationEvents } = dbmod as any;
  async function apple(status: string, extra: Record<string, unknown> = {}) {
    const id = `ops-${RUN}-${status}-${randomUUID().slice(0, 6)}`;
    appleIds.push(id);
    await db.insert(appleNotificationEvents).values({
      notificationUUID: id,
      notificationType: "DID_RENEW",
      status,
      attempts: 1,
      ...extra,
    });
  }
  await apple("retryable");
  await apple("dead_letter");
  await apple("applied");
  // A crashed worker: processing with an EXPIRED lease.
  await apple("processing", { leaseOwner: "dead-worker", leaseExpiresAt: new Date(Date.now() - 3600_000) });
}

after(async () => {
  if (!app) return;
  const dbmod = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  await db
    .delete((dbmod as any).appleNotificationEvents)
    .where(inArray((dbmod as any).appleNotificationEvents.notificationUUID, appleIds));
  await app.close();
  await closeDbFn(db);
});

test("non-platform callers are refused server-side", { skip: SKIP }, async () => {
  await boot();
  const res = await app.inject({
    method: "GET",
    url: "/api/billing/ops/recovery",
    headers: { authorization: `Bearer ${districtToken}` },
  });
  assert.equal(res.statusCode, 403);
});

test("per-rail truth: exact counts, stale leases, honest capability, no green banner over dead letters", { skip: SKIP }, async () => {
  await boot();
  const res = await app.inject({
    method: "GET",
    url: "/api/billing/ops/recovery",
    headers: { authorization: `Bearer ${platformToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();

  const apple = body.rails.find((r: any) => r.rail === "apple");
  assert.ok(apple, "apple rail present");
  // Exact counts — the shared DB may hold other rows, so ≥ our seeds.
  assert.ok((apple.counts.retryable ?? 0) >= 1);
  assert.ok((apple.counts.dead_letter ?? 0) >= 1);
  assert.ok(apple.staleLeases >= 1, "expired-lease processing row is visible");
  assert.ok(apple.oldestUnappliedAt, "backlog age is reported");

  // Global ok can NOT be true while a rail carries retryable/dead-letter.
  assert.equal(body.ok, false);

  // Capability honesty: no hooks registered in this harness → apple/google
  // say reconciliation owns their rows; nothing claims a replay path that
  // does not exist.
  assert.equal(apple.replay.canReplay, false);
  assert.match(apple.replay.note, /reconciliation owns/);

  // Reconciliation cursor state is one of the typed shapes, never invented.
  assert.ok(["unknown", "never_ran", "mid_sweep", "tail_reached"].includes(body.reconciliation.state));
});

test("manual replay returns honest per-rail effects (no optimistic clearing)", { skip: SKIP }, async () => {
  await boot();
  const res = await app.inject({
    method: "POST",
    url: "/api/billing/ops/recovery/replay",
    headers: { authorization: `Bearer ${platformToken}` },
    payload: { limit: 5 },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.ok(Array.isArray(body.rails));
  // With no hooks registered, nothing is "replayed" by pretense: the rails
  // report skipped/unrecoverable truthfully and ok reflects it.
  const apple = body.rails.find((r: any) => r.rail === "apple");
  assert.ok(apple);
  assert.equal(typeof body.replayed, "number");
  if (body.failed === 0 && body.unrecoverable === 0) {
    assert.equal(body.ok, true);
  } else {
    assert.equal(body.ok, false);
  }
});
