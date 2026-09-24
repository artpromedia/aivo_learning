/**
 * g5 — unit tests for the session leader lock (no database). A fake session
 * models one Postgres backend: advisory locks are re-entrant for it, owned by
 * its pid, and dropped when it "reconnects" as a new backend. The real-Postgres
 * proofs (pooled-client trap, replicas racing, pg_locks, terminated backend,
 * admin.outbox-drain) live in services/admin-svc/tests/scheduler-leader-lock.test.ts.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AdvisoryLockLostError,
  createSessionLeaderLock,
  startSafeCron,
  type AdvisoryLockSession,
  type JobLedger,
  type LeaderLock,
} from "../src/index.js";

/** Advisory locks of the whole "cluster": key → [owner pid, count]. */
type Cluster = Map<string, { pid: number; count: number }>;

class FakeSession implements AdvisoryLockSession {
  calls: string[] = [];
  ended = false;
  failUnlock = false;
  failTryLock = false;
  constructor(
    private readonly cluster: Cluster,
    public pid: number,
  ) {}
  /** The backend dies and the client reconnects as a new one. */
  reconnect(newPid: number) {
    for (const [k, v] of this.cluster) if (v.pid === this.pid) this.cluster.delete(k);
    this.pid = newPid;
  }
  async tryLock(key: bigint) {
    this.calls.push(`lock:${key}`);
    if (this.failTryLock) throw new Error("connection refused");
    const k = key.toString();
    const cur = this.cluster.get(k);
    if (cur && cur.pid !== this.pid) return { acquired: false, pid: this.pid };
    this.cluster.set(k, { pid: this.pid, count: (cur?.count ?? 0) + 1 });
    return { acquired: true, pid: this.pid };
  }
  async unlock(key: bigint) {
    this.calls.push(`unlock:${key}`);
    if (this.failUnlock) throw new Error("statement timeout");
    const k = key.toString();
    const cur = this.cluster.get(k);
    if (!cur || cur.pid !== this.pid) return { released: false, pid: this.pid };
    if (cur.count > 1) cur.count--;
    else this.cluster.delete(k);
    return { released: true, pid: this.pid };
  }
  async end() {
    this.ended = true;
    this.reconnect(-1);
  }
}

function harness(cluster: Cluster = new Map(), firstPid = 100, configure?: (s: FakeSession, index: number) => void) {
  const sessions: FakeSession[] = [];
  let pid = firstPid;
  const lock = createSessionLeaderLock(
    () => {
      const s = new FakeSession(cluster, pid++);
      configure?.(s, sessions.length);
      sessions.push(s);
      return s;
    },
    (name) => BigInt(name.length * 1000 + name.charCodeAt(0)),
  );
  return { lock, sessions, cluster };
}

test("acquire and release run on the same session; the session closes once nothing is held", async () => {
  const { lock, sessions, cluster } = harness();
  const release = await lock.tryAcquire("job.a");
  assert.ok(release);
  assert.equal(sessions.length, 1);
  assert.equal(cluster.size, 1);
  await release();
  assert.equal(cluster.size, 0, "the unlock ran on the backend that holds the lock");
  assert.deepEqual(
    sessions[0]!.calls.map((c) => c.split(":")[0]),
    ["lock", "unlock"],
  );
  assert.equal(sessions[0]!.ended, true, "an idle lock session is closed");
  await release(); // idempotent
  assert.equal(sessions[0]!.calls.length, 2);
});

test("a second holder of the same job in this process is not-leader (session locks are re-entrant)", async () => {
  const { lock, sessions, cluster } = harness();
  const first = await lock.tryAcquire("job.a");
  assert.ok(first);
  assert.equal(await lock.tryAcquire("job.a"), null);
  assert.equal(sessions[0]!.calls.length, 1, "refused in-process, never granted twice by Postgres");
  assert.equal(cluster.get([...cluster.keys()][0]!)!.count, 1);
  await first();
  const again = await lock.tryAcquire("job.a");
  assert.ok(again, "released: the job can lead again");
  await again();
});

test("concurrent acquires of one job in this process yield one holder", async () => {
  const { lock } = harness();
  const [a, b] = await Promise.all([lock.tryAcquire("job.a"), lock.tryAcquire("job.a")]);
  assert.equal([a, b].filter(Boolean).length, 1);
  await (a ?? b)!();
});

test("jobs share one lock session; it closes only after the last release", async () => {
  const { lock, sessions } = harness();
  const a = await lock.tryAcquire("job.a");
  const b = await lock.tryAcquire("job.bb");
  assert.ok(a && b);
  assert.equal(sessions.length, 1);
  await a();
  assert.equal(sessions[0]!.ended, false);
  await b();
  assert.equal(sessions[0]!.ended, true);
  const c = await lock.tryAcquire("job.a");
  assert.equal(sessions.length, 2, "a fresh session after the idle one closed");
  await c!();
});

test("another process holding the lock → not-leader, and the idle session closes", async () => {
  const cluster: Cluster = new Map();
  const other = harness(cluster, 500);
  const mine = harness(cluster, 100);
  const theirs = await other.lock.tryAcquire("job.a");
  assert.ok(theirs);
  assert.equal(await mine.lock.tryAcquire("job.a"), null);
  assert.equal(mine.sessions[0]!.ended, true);
  await theirs();
  const now = await mine.lock.tryAcquire("job.a");
  assert.ok(now);
  await now();
});

test("the lock session's backend changes while a lock is held → release throws AdvisoryLockLostError", async () => {
  const { lock, sessions } = harness();
  const a = await lock.tryAcquire("job.a");
  assert.ok(a);
  sessions[0]!.reconnect(777); // terminated, failover, network cut
  const b = await lock.tryAcquire("job.bb"); // runs on the new backend: reveals the change
  assert.ok(b);
  await assert.rejects(a(), (e: unknown) => e instanceof AdvisoryLockLostError && /backend 100 ended/.test((e as Error).message));
  await b(); // a lock taken on the new backend releases cleanly
});

test("the unlock finds nothing to release → AdvisoryLockLostError", async () => {
  const { lock, sessions } = harness();
  const a = await lock.tryAcquire("job.a");
  assert.ok(a);
  sessions[0]!.reconnect(900); // detected only by the unlock itself
  await assert.rejects(a(), AdvisoryLockLostError);
  const again = await lock.tryAcquire("job.a");
  assert.ok(again, "the registry was cleared");
  await again();
});

test("a failed unlock retires the session: never reused, closed once idle so Postgres drops the lock", async () => {
  const { lock, sessions } = harness();
  const a = await lock.tryAcquire("job.a");
  const b = await lock.tryAcquire("job.bb");
  assert.ok(a && b);
  sessions[0]!.failUnlock = true;
  await assert.rejects(a(), /releasing the advisory lock for job.a failed/);
  const c = await lock.tryAcquire("job.ccc");
  assert.equal(sessions.length, 2, "new acquires get a fresh session");
  assert.equal(sessions[0]!.ended, false, "still holds job.bb");
  sessions[0]!.failUnlock = false;
  await b();
  assert.equal(sessions[0]!.ended, true, "closed once idle — dropping the stuck lock");
  await c!();
});

test("a failed acquire clears the registry and closes the idle session", async () => {
  const { lock, sessions } = harness(new Map(), 100, (s, i) => {
    s.failTryLock = i === 0;
  });
  await assert.rejects(lock.tryAcquire("job.a"), /connection refused/);
  assert.equal(sessions[0]!.ended, true);
  const ok = await lock.tryAcquire("job.a");
  assert.ok(ok, "the failed attempt did not strand the in-process registry");
  assert.equal(sessions.length, 2);
  await ok();
});

function memoryLedger(): JobLedger {
  const rows = new Map<string, Date>();
  return {
    async getLastRunAt(n) {
      return rows.get(n) ?? null;
    },
    async markStarted({ jobName, runAt }) {
      rows.set(jobName, runAt);
    },
    async markFinished() {},
    async appendHistory() {},
  };
}

test("startSafeCron reports lock-lost (never a clean run) when the release says the lock was gone", async () => {
  const errors: string[] = [];
  const lock: LeaderLock = {
    async tryAcquire(jobName) {
      return async () => {
        throw new AdvisoryLockLostError(jobName, "its lock session no longer held it");
      };
    },
  };
  const handle = startSafeCron({
    jobName: "job.lost",
    periodMs: 1,
    tickIntervalMs: 1_000_000_000,
    ledger: memoryLedger(),
    lock,
    log: {
      info() {},
      error(msg: unknown) {
        errors.push(String(msg));
      },
    } as never,
    run: async () => ({ status: "ok" }),
  });
  const r = await handle.triggerOnce();
  handle.stop();
  assert.equal(r.ran, true);
  assert.equal(r.reason, "lock-lost");
  assert.deepEqual(errors, ["advisory lock lost before release"]);
});
