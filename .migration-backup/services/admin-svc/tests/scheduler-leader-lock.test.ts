/**
 * g5 — the fleet-wide leader lock behind every `startSafeCron` job, proven
 * against REAL Postgres (the admin-svc-district-certification CI job runs
 * this file with a migrated database; AIVO_REQUIRE_REAL_DB=1 turns the
 * missing-database skip into a failure).
 *
 * The defect: `createDrizzleAdvisoryLock` took a SESSION advisory lock with
 * one pooled `db.execute` and released it with another. postgres-js hands
 * consecutive statements to its idle connections in rotation, so the unlock
 * usually ran on a different backend ("you don't own a lock of type
 * ExclusiveLock", returns false) and the lock stayed held by the first
 * backend. Every later tick of that job — in this replica and every other —
 * then answered `not-leader` and silently skipped, including
 * `admin.outbox-drain`, the platform-admin lead CRM handoff.
 *
 * Every pool here is warmed to several open connections first, which is the
 * steady state of a serving replica and what makes the rotation (and the
 * old leak) deterministic.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { inArray, sql } from "drizzle-orm";
import {
  adaptiveEventOutbox,
  closeDb,
  contactSubmissions,
  createDb,
  drainAdaptiveOutboxOnce,
  leadHandoffIdempotencyKey,
  leadSubmissions,
  recordIntakeLead,
} from "@aivo/db";
import {
  createDrizzleAdvisoryLock,
  createDrizzleLedger,
  hashJobNameToLockKey,
  startSafeCron,
  type LeaderLock,
} from "@aivo/scheduling";
import { ADMIN_SVC_SOURCE, createAdminOutboxDeliver } from "../src/lib/operations.js";

const url = process.env.DATABASE_URL;
const STRICT = process.env.AIVO_REQUIRE_REAL_DB === "1";
const SKIP = !url && !STRICT;
const POOL = 4;
const quiet = { info() {}, warn() {} };

type Db = ReturnType<typeof createDb>;
type Row = Record<string, unknown>;

function requireUrl(): string {
  assert.ok(url, "AIVO_REQUIRE_REAL_DB=1 but DATABASE_URL is not set");
  return url;
}

function jobName(tag: string): string {
  return `g5.${tag}.${process.pid}.${crypto.randomUUID().slice(0, 8)}`;
}

async function rows(db: Db, q: ReturnType<typeof sql>): Promise<Row[]> {
  const r = (await db.execute(q)) as unknown as Row[] | { rows?: Row[] };
  return Array.isArray(r) ? r : (r.rows ?? []);
}

/** Open `n` connections at once so later statements rotate across them. */
async function warm(db: Db, n = POOL): Promise<void> {
  await Promise.all(Array.from({ length: n }, () => db.execute(sql`SELECT pg_sleep(0.05)`)));
}

/** Backends currently holding the advisory lock for `name` (pg_locks). */
async function holders(admin: Db, name: string): Promise<number[]> {
  const u = BigInt.asUintN(64, hashJobNameToLockKey(name));
  const found = await rows(
    admin,
    sql`SELECT l.pid FROM pg_locks l
        WHERE l.locktype = 'advisory' AND l.granted AND l.objsubid = 1
          AND l.database = (SELECT oid FROM pg_database WHERE datname = current_database())
          AND l.classid::text = ${(u >> 32n).toString()}
          AND l.objid::text = ${(u & 0xffffffffn).toString()}`,
  );
  return found.map((r) => Number(r.pid));
}

async function waitForNoHolders(admin: Db, name: string, ms = 5_000): Promise<number[]> {
  const until = Date.now() + ms;
  let h = await holders(admin, name);
  while (h.length > 0 && Date.now() < until) {
    await new Promise((r) => setTimeout(r, 20));
    h = await holders(admin, name);
  }
  return h;
}

async function cleanupLedger(admin: Db, names: string[]): Promise<void> {
  for (const n of names) {
    await admin.execute(sql`DELETE FROM daily_job_runs WHERE job_name = ${n}`);
    await admin.execute(sql`DELETE FROM periodic_job_runs WHERE job_name = ${n}`);
  }
}

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function captureLog() {
  const errors: Array<{ msg: string; data: unknown }> = [];
  const log = {
    info() {},
    error(a: unknown, b?: unknown) {
      errors.push(typeof a === "string" ? { msg: a, data: b } : { msg: String(b ?? ""), data: a });
    },
  };
  return { log: log as never, errors };
}

test("trap: consecutive pooled statements land on different backends, so a pooled unlock leaves the lock held", { skip: SKIP }, async () => {
  const db = createDb(requireUrl(), { max: POOL });
  const admin = createDb(requireUrl(), { max: 1 });
  const name = jobName("trap");
  const key = hashJobNameToLockKey(name).toString();
  try {
    await warm(db);
    const [taken] = await rows(db, sql`SELECT pg_try_advisory_lock(${key}::bigint) AS acquired, pg_backend_pid() AS pid`);
    const [freed] = await rows(db, sql`SELECT pg_advisory_unlock(${key}::bigint) AS released, pg_backend_pid() AS pid`);
    assert.equal(taken!.acquired, true);
    assert.notEqual(freed!.pid, taken!.pid, "the pool must hand the unlock to another backend");
    assert.equal(freed!.released, false, "that backend does not own the lock");
    assert.deepEqual(await holders(admin, name), [Number(taken!.pid)], "the lock stays held by the first backend");
  } finally {
    await closeDb(db); // ends every pooled session, which frees the stranded lock
    assert.deepEqual(await waitForNoHolders(admin, name), []);
    await closeDb(admin);
  }
});

test("repeated forced ticks on one replica all run and leave no lock in pg_locks", { skip: SKIP }, async () => {
  const db = createDb(requireUrl(), { max: POOL });
  const admin = createDb(requireUrl(), { max: 1 });
  const name = jobName("repeat");
  const { log, errors } = captureLog();
  let runs = 0;
  const heldDuringRun: number[][] = [];
  const handle = startSafeCron({
    jobName: name,
    periodMs: 1,
    tickIntervalMs: 1_000_000_000,
    ledger: createDrizzleLedger(db as never),
    lock: createDrizzleAdvisoryLock(db as never),
    log,
    run: async () => {
      runs++;
      heldDuringRun.push(await holders(admin, name));
      return { status: "ok" };
    },
  });
  try {
    await warm(db);
    // Observe the whole sequence, then compare, so a regression shows every
    // tick's outcome (the old leak: tick 1 ran and kept its lock, the rest
    // answered not-leader and skipped).
    const observed: Array<{ tick: number; ran: boolean; reason?: string; locksAfter: number }> = [];
    for (let i = 0; i < 6; i++) {
      const r = await handle.triggerOnce();
      observed.push({ tick: i + 1, ran: r.ran, reason: r.reason, locksAfter: (await holders(admin, name)).length });
    }
    assert.deepEqual(
      observed,
      Array.from({ length: 6 }, (_, i) => ({ tick: i + 1, ran: true, reason: undefined, locksAfter: 0 })),
    );
    assert.equal(runs, 6);
    for (const h of heldDuringRun) assert.equal(h.length, 1, "exactly one backend holds the lock while the job runs");
    const [hist] = await rows(admin, sql`SELECT COUNT(*)::int AS n FROM periodic_job_runs WHERE job_name = ${name}`);
    assert.equal(hist!.n, 6);
    assert.deepEqual(errors, []);
  } finally {
    handle.stop();
    await cleanupLedger(admin, [name]);
    await closeDb(db);
    await closeDb(admin);
  }
});

test("scheduled (natural) ticks keep winning the lock — no silent not-leader skips", { skip: SKIP }, async () => {
  const db = createDb(requireUrl(), { max: POOL });
  const admin = createDb(requireUrl(), { max: 1 });
  const name = jobName("natural");
  const inner = createDrizzleAdvisoryLock(db as never);
  let notLeader = 0;
  const lock: LeaderLock = {
    async tryAcquire(n) {
      const release = await inner.tryAcquire(n);
      if (!release) notLeader++;
      return release;
    },
  };
  let runs = 0;
  await warm(db);
  const handle = startSafeCron({
    jobName: name,
    periodMs: 1,
    tickIntervalMs: 250,
    ledger: createDrizzleLedger(db as never),
    lock,
    run: async () => {
      runs++;
      return { status: "ok" };
    },
  });
  try {
    const deadline = Date.now() + 15_000;
    while (runs < 4 && Date.now() < deadline) await sleep(50);
    handle.stop();
    await sleep(300);
    assert.ok(runs >= 4, `only ${runs} scheduled ticks ran (${notLeader} answered not-leader)`);
    assert.equal(notLeader, 0, "a lone replica must never lose its own job's lock");
    assert.deepEqual(await holders(admin, name), []);
  } finally {
    handle.stop();
    await cleanupLedger(admin, [name]);
    await closeDb(db);
    await closeDb(admin);
  }
});

test("two replicas racing: exactly one leader per tick, the other reports not-leader", { skip: SKIP }, async () => {
  const dbA = createDb(requireUrl(), { max: POOL });
  const dbB = createDb(requireUrl(), { max: POOL });
  const admin = createDb(requireUrl(), { max: 1 });
  const name = jobName("race");
  let active = 0;
  let maxActive = 0;
  let settled: Record<"A" | "B", ReturnType<typeof deferred>> = { A: deferred(), B: deferred() };
  const replica = (db: Db, me: "A" | "B", other: "A" | "B") =>
    startSafeCron({
      jobName: name,
      periodMs: 1,
      tickIntervalMs: 1_000_000_000,
      replicaId: me,
      ledger: createDrizzleLedger(db as never),
      lock: createDrizzleAdvisoryLock(db as never),
      run: async () => {
        active++;
        maxActive = Math.max(maxActive, active);
        // Hold the lock until the other replica's attempt has settled, so
        // the two attempts always overlap. A double leader waits here for a
        // tick that cannot settle, and both then report ran.
        await Promise.race([settled[other].promise, sleep(2_000)]);
        active--;
        return { status: "ok" };
      },
    });
  const a = replica(dbA, "A", "B");
  const b = replica(dbB, "B", "A");
  try {
    await Promise.all([warm(dbA), warm(dbB)]);
    const leaders: string[] = [];
    for (let round = 0; round < 6; round++) {
      settled = { A: deferred(), B: deferred() };
      const [ra, rb] = await Promise.all([
        a.triggerOnce().finally(() => settled.A.resolve()),
        b.triggerOnce().finally(() => settled.B.resolve()),
      ]);
      const ran = [ra, rb].filter((r) => r.ran);
      assert.equal(ran.length, 1, `round ${round + 1}: ${JSON.stringify([ra, rb])}`);
      const loser = ra.ran ? rb : ra;
      assert.equal(loser.reason, "not-leader");
      leaders.push(ra.ran ? "A" : "B");
      assert.deepEqual(await holders(admin, name), [], `round ${round + 1} left its lock in pg_locks`);
    }
    assert.equal(maxActive, 1, "the job never ran on two replicas at once");
    assert.equal(leaders.length, 6);
  } finally {
    a.stop();
    b.stop();
    await cleanupLedger(admin, [name]);
    await closeDb(dbA);
    await closeDb(dbB);
    await closeDb(admin);
  }
});

test("one replica, two schedulers for the same job (run-now during a tick): one leader", { skip: SKIP }, async () => {
  const db = createDb(requireUrl(), { max: POOL });
  const admin = createDb(requireUrl(), { max: 1 });
  const name = jobName("same-process");
  const lock = createDrizzleAdvisoryLock(db as never);
  const ledger = createDrizzleLedger(db as never);
  const gate = deferred();
  let runs = 0;
  const mk = () =>
    startSafeCron({
      jobName: name,
      periodMs: 1,
      tickIntervalMs: 1_000_000_000,
      ledger,
      lock,
      run: async () => {
        runs++;
        await Promise.race([gate.promise, sleep(2_000)]);
        return { status: "ok" };
      },
    });
  const scheduled = mk();
  const runNow = mk();
  try {
    await warm(db);
    const first = scheduled.triggerOnce();
    const deadline = Date.now() + 5_000;
    while (runs === 0 && Date.now() < deadline) await sleep(10);
    const second = await runNow.triggerOnce();
    gate.resolve();
    const r1 = await first;
    assert.equal(r1.ran, true);
    assert.deepEqual({ ran: second.ran, reason: second.reason }, { ran: false, reason: "not-leader" });
    assert.equal(runs, 1);
    assert.deepEqual(await holders(admin, name), []);
    // Once the tick released, the next run-now leads again.
    assert.equal((await runNow.triggerOnce()).ran, true);
  } finally {
    gate.resolve();
    scheduled.stop();
    runNow.stop();
    await cleanupLedger(admin, [name]);
    await closeDb(db);
    await closeDb(admin);
  }
});

test("a tick whose job throws still releases the lock", { skip: SKIP }, async () => {
  const db = createDb(requireUrl(), { max: POOL });
  const admin = createDb(requireUrl(), { max: 1 });
  const name = jobName("throws");
  let calls = 0;
  const handle = startSafeCron({
    jobName: name,
    periodMs: 1,
    tickIntervalMs: 1_000_000_000,
    ledger: createDrizzleLedger(db as never),
    lock: createDrizzleAdvisoryLock(db as never),
    run: async () => {
      calls++;
      if (calls === 1) throw new Error("job exploded");
      return { status: "ok" };
    },
  });
  try {
    await warm(db);
    const failed = await handle.triggerOnce();
    assert.equal(failed.ran, true);
    assert.equal(failed.outcome?.status, "failed");
    assert.deepEqual(await holders(admin, name), []);
    const next = await handle.triggerOnce();
    assert.equal(next.ran, true);
    assert.equal(next.outcome?.status, "ok");
  } finally {
    handle.stop();
    await cleanupLedger(admin, [name]);
    await closeDb(db);
    await closeDb(admin);
  }
});

test("a crashed tick (lock session ends) frees the lock for another replica, and the loss is reported", { skip: SKIP }, async () => {
  const dbA = createDb(requireUrl(), { max: POOL });
  const dbB = createDb(requireUrl(), { max: POOL });
  const admin = createDb(requireUrl(), { max: 1 });
  const name = jobName("crash");
  const { log, errors } = captureLog();
  const gate = deferred();
  let aStarted = false;
  const a = startSafeCron({
    jobName: name,
    periodMs: 1,
    tickIntervalMs: 1_000_000_000,
    replicaId: "A",
    ledger: createDrizzleLedger(dbA as never),
    lock: createDrizzleAdvisoryLock(dbA as never),
    log,
    run: async () => {
      aStarted = true;
      await Promise.race([gate.promise, sleep(10_000)]);
      return { status: "ok" };
    },
  });
  let bRuns = 0;
  const b = startSafeCron({
    jobName: name,
    periodMs: 1,
    tickIntervalMs: 1_000_000_000,
    replicaId: "B",
    ledger: createDrizzleLedger(dbB as never),
    lock: createDrizzleAdvisoryLock(dbB as never),
    run: async () => {
      bRuns++;
      return { status: "ok" };
    },
  });
  try {
    await Promise.all([warm(dbA), warm(dbB)]);
    const aTick = a.triggerOnce();
    const deadline = Date.now() + 5_000;
    while (!aStarted && Date.now() < deadline) await sleep(10);
    assert.ok(aStarted, "replica A should be running the job");
    assert.equal((await b.triggerOnce()).reason, "not-leader", "B must not run while A holds the lock");

    // A's lock session dies mid-tick (pod killed, failover, network cut).
    const [pid] = await holders(admin, name);
    assert.ok(pid, "A's lock is visible in pg_locks");
    await admin.execute(sql`SELECT pg_terminate_backend(${pid})`);
    assert.deepEqual(await waitForNoHolders(admin, name), [], "Postgres drops the lock with the session");

    const rb = await b.triggerOnce();
    assert.equal(rb.ran, true, "B leads once A's session is gone");
    assert.equal(bRuns, 1);

    gate.resolve();
    const ra = await aTick;
    // A's job did run, but not under an exclusive lock the whole time.
    assert.deepEqual({ ran: ra.ran, reason: ra.reason }, { ran: true, reason: "lock-lost" });
    assert.ok(
      errors.some((e) => /lost/i.test(JSON.stringify(e))),
      `A must report that its lock was lost before release: ${JSON.stringify(errors)}`,
    );
    // Neither replica's pool was damaged, and A can lead a later tick.
    await dbA.execute(sql`SELECT 1`);
    assert.equal((await a.triggerOnce()).ran, true);
    assert.deepEqual(await holders(admin, name), []);
  } finally {
    gate.resolve();
    a.stop();
    b.stop();
    await cleanupLedger(admin, [name]);
    await closeDb(dbA);
    await closeDb(dbB);
    await closeDb(admin);
  }
});

test("admin.outbox-drain across two replicas hands off every lead, tick after tick", { skip: SKIP }, async () => {
  // Two admin-svc pods, each with its own pool, lock and ledger, exactly as
  // src/index.ts wires them. Whichever pod ticks next must be able to lead.
  const dbs = { A: createDb(requireUrl(), { max: POOL }), B: createDb(requireUrl(), { max: POOL }) };
  const admin = createDb(requireUrl(), { max: 1 });
  const name = jobName("admin.outbox-drain");
  const run = crypto.randomUUID().slice(0, 8);
  const leadIds: string[] = [];
  const contactIds: string[] = [];
  const saved = { url: process.env.CRM_WEBHOOK_URL, secret: process.env.CRM_WEBHOOK_SECRET };
  delete process.env.CRM_WEBHOOK_URL;
  delete process.env.CRM_WEBHOOK_SECRET;
  const pod = (db: Db, replicaId: string) => {
    const deliver = createAdminOutboxDeliver(db, quiet);
    return startSafeCron({
      jobName: name,
      periodMs: 60_000,
      tickIntervalMs: 1_000_000_000,
      replicaId,
      ledger: createDrizzleLedger(db as never),
      lock: createDrizzleAdvisoryLock(db as never),
      // The production drain (src/index.ts), scoped to this test's rows
      // because the admin-svc suites share one queue and run in parallel.
      run: async () => {
        const stats = await drainAdaptiveOutboxOnce(db as never, {
          sourceService: ADMIN_SVC_SOURCE,
          claimLeaseMs: 5 * 60_000,
          deliver,
          log: quiet,
          idempotencyKeys: leadIds.map(leadHandoffIdempotencyKey),
        });
        return { status: "ok", sent: stats.delivered };
      },
    });
  };
  const pods = { A: pod(dbs.A, "A"), B: pod(dbs.B, "B") };
  const handoff = async (id: string) =>
    String((await rows(admin, sql`SELECT handoff_status FROM lead_submissions WHERE id = ${id}`))[0]?.handoff_status);
  const order = ["A", "B", "A", "B"] as const;
  const observed: Array<{ lead: number; pod: string; ran: boolean; reason?: string; handoff: string; locksAfter: number }> = [];
  try {
    await Promise.all([warm(dbs.A), warm(dbs.B)]);
    for (const [i, which] of order.entries()) {
      const lead = await recordIntakeLead(dbs.A, {
        type: "demo_request",
        name: `Lock ${i}`,
        email: `g5-lock-${i}-${run}@district.test`,
        company: "Lock District",
        role: "district",
        idempotencyKey: `${run}-${crypto.randomUUID()}`,
      });
      assert.equal(lead.outcome, "created");
      leadIds.push(lead.leadId);
      contactIds.push(lead.contactSubmissionId);
      assert.equal(await handoff(lead.leadId), "pending");
      const tick = await pods[which].triggerOnce();
      observed.push({
        lead: i + 1,
        pod: which,
        ran: tick.ran,
        reason: tick.reason,
        handoff: await handoff(lead.leadId),
        locksAfter: (await holders(admin, name)).length,
      });
    }
    // Each lead is handed off by the drain tick that follows it, on either
    // pod. No CRM is configured, so the sales queue keeps the lead and
    // records `skipped` (the canonical platform-admin lead receipt stays).
    assert.deepEqual(
      observed,
      order.map((which, i) => ({ lead: i + 1, pod: which, ran: true, reason: undefined, handoff: "skipped", locksAfter: 0 })),
    );
  } finally {
    pods.A.stop();
    pods.B.stop();
    if (saved.url !== undefined) process.env.CRM_WEBHOOK_URL = saved.url;
    if (saved.secret !== undefined) process.env.CRM_WEBHOOK_SECRET = saved.secret;
    if (leadIds.length > 0) {
      await admin.delete(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.idempotencyKey, leadIds.map(leadHandoffIdempotencyKey)));
      await admin.delete(leadSubmissions).where(inArray(leadSubmissions.id, leadIds));
    }
    if (contactIds.length > 0) await admin.delete(contactSubmissions).where(inArray(contactSubmissions.id, contactIds));
    await cleanupLedger(admin, [name]);
    await closeDb(dbs.A);
    await closeDb(dbs.B);
    await closeDb(admin);
  }
});
