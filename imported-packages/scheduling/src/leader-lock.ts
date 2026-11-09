/**
 * Fleet-wide leader lock held on ONE Postgres session.
 *
 * A session-level advisory lock belongs to the backend (connection) that took
 * it: only that backend can release it, and Postgres drops it when that
 * backend ends. The first implementation took the lock with one pooled
 * `db.execute` and released it with another. postgres-js hands consecutive
 * statements to its idle connections in rotation, so on a warm pool the
 * unlock ran on a different backend — `pg_advisory_unlock` returned false
 * ("you don't own a lock") — and the lock stayed held by the first backend
 * for as long as the pool kept it open. Every later tick of that job, on
 * every replica, then answered `not-leader` and silently skipped (the
 * platform-admin lead CRM handoff, `admin.outbox-drain`, among them).
 *
 * The contract here:
 *   - every lock statement runs on the same dedicated session (the opener
 *     decides what that is; see createDrizzleAdvisoryLock), so the backend
 *     that takes a lock is the backend that releases it;
 *   - Postgres arbitrates between processes: one leader per job fleet-wide;
 *   - session locks are re-entrant for their own backend, so this process
 *     keeps its own registry and refuses a second holder of the same job
 *     (run-now during a scheduled tick, two schedulers for one job) with
 *     `null` — not-leader — instead of granting the lock twice;
 *   - if the session's backend changes while a lock is held (terminated,
 *     failover, network cut — Postgres has already dropped the lock and
 *     another replica may lead) or the unlock finds nothing to release, the
 *     release throws `AdvisoryLockLostError`, so the tick is reported as
 *     having run WITHOUT exclusive ownership, never silently;
 *   - the session is closed as soon as this process holds no lock, so an
 *     idle service keeps no extra connection and a crashed or stopped
 *     process can never strand a lock: its connection ends and Postgres
 *     drops everything the session held.
 */
import type { LeaderLock } from "./index.js";

/** One Postgres session: every call runs on the same backend while it lives. */
export interface AdvisoryLockSession {
  /** `pg_try_advisory_lock(key)` and the backend pid that ran it (null when unknown). */
  tryLock(key: bigint): Promise<{ acquired: boolean; pid: number | null }>;
  /** `pg_advisory_unlock(key)` and the backend pid that ran it (null when unknown). */
  unlock(key: bigint): Promise<{ released: boolean; pid: number | null }>;
  /** Close the session; Postgres drops whatever its backend still holds. */
  end(): Promise<void>;
}

/**
 * The lock was gone before the tick released it: the job ran, but for part of
 * the run another replica could have led. Surfaced by `startSafeCron` as
 * `reason: "lock-lost"` and an error log — never as a clean run.
 */
export class AdvisoryLockLostError extends Error {
  readonly jobName: string;
  constructor(jobName: string, detail: string) {
    super(`advisory lock for ${jobName} was lost before release: ${detail}`);
    this.name = "AdvisoryLockLostError";
    this.jobName = jobName;
  }
}

interface OpenSession {
  session: AdvisoryLockSession;
  /** Lock keys this session currently holds. */
  held: Set<string>;
  /** Held keys whose lock died with an earlier backend, with the reason. */
  lost: Map<string, string>;
  /** Statements in flight (the session is never closed under one). */
  pending: number;
  /** Backend pid of the last statement. */
  pid: number | null;
  /** An unlock failed: stop handing out this session and close it once idle. */
  retiring: boolean;
}

/**
 * A `LeaderLock` over sessions from `openSession`. One session is shared by
 * every job this lock serves while any of them holds a lock, so a process
 * uses at most one lock connection at a time regardless of its job count.
 */
export function createSessionLeaderLock(
  openSession: () => AdvisoryLockSession,
  keyOf: (jobName: string) => bigint,
): LeaderLock {
  let current: OpenSession | null = null;
  /** Keys held, or being acquired, by this process. */
  const inProcess = new Set<string>();

  function observe(s: OpenSession, pid: number | null): void {
    if (pid === null) return;
    if (s.pid !== null && s.pid !== pid) {
      for (const key of s.held) {
        if (!s.lost.has(key)) {
          s.lost.set(key, `its lock session's backend ${s.pid} ended (the session reconnected as ${pid})`);
        }
      }
    }
    s.pid = pid;
  }

  function closeIfIdle(s: OpenSession): void {
    if (s.held.size > 0 || s.pending > 0) return;
    if (current === s) current = null;
    s.session.end().catch(() => undefined);
  }

  return {
    async tryAcquire(jobName: string) {
      const key = keyOf(jobName);
      const id = key.toString();
      if (inProcess.has(id)) return null;
      inProcess.add(id);
      const s: OpenSession =
        current ??
        (current = {
          session: openSession(),
          held: new Set(),
          lost: new Map(),
          pending: 0,
          pid: null,
          retiring: false,
        });
      s.pending++;
      let taken: { acquired: boolean; pid: number | null };
      try {
        taken = await s.session.tryLock(key);
      } catch (err) {
        s.pending--;
        inProcess.delete(id);
        closeIfIdle(s);
        throw err;
      }
      s.pending--;
      observe(s, taken.pid);
      if (!taken.acquired) {
        inProcess.delete(id);
        closeIfIdle(s);
        return null;
      }
      s.held.add(id);

      let released = false;
      return async () => {
        if (released) return;
        released = true;
        s.pending++;
        let freed: { released: boolean; pid: number | null } | null = null;
        let failure: unknown = null;
        try {
          freed = await s.session.unlock(key);
        } catch (err) {
          failure = err;
        }
        s.pending--;
        if (freed) observe(s, freed.pid);
        const lostDetail = s.lost.get(id);
        s.lost.delete(id);
        s.held.delete(id);
        inProcess.delete(id);
        if (failure !== null && !s.retiring) {
          // The lock may still be held by a live backend: never reuse this
          // session; closing it (below, once idle) makes Postgres drop it.
          s.retiring = true;
          if (current === s) current = null;
        }
        closeIfIdle(s);
        if (lostDetail) throw new AdvisoryLockLostError(jobName, lostDetail);
        if (failure !== null) {
          const message = failure instanceof Error ? failure.message : String(failure);
          throw new Error(
            `releasing the advisory lock for ${jobName} failed (${message}); ` +
              "its lock session is closed so Postgres drops the lock",
          );
        }
        if (!freed?.released) throw new AdvisoryLockLostError(jobName, "its lock session no longer held it");
      };
    },
  };
}
