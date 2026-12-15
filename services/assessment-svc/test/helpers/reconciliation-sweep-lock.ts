/**
 * One reconciliation sweep at a time across the test files of this suite.
 *
 * `reconcileUnfinalizedBaselinesOnce` sweeps every eligible run in the
 * database, and the suite's files run in parallel against one database. A
 * test that back-dates its own run and then sweeps could lose that run to
 * another file's sweep in between: its own sweep then reports the run as
 * already finalized (`finalized: 0`), and a test that checks an order or a
 * second, idle sweep can be disturbed the same way.
 *
 * Every test that back-dates a run for the sweep, or calls the sweep, does so
 * inside `withReconciliationSweepLock`, from before the back-dating until its
 * last assertion on the result. No assertion is changed by this: the lock
 * only decides whose turn it is.
 *
 * The lock is a Postgres advisory lock held by a transaction on its own
 * connection, so it is released when the body ends, when it throws, and when
 * the test process dies. The body runs on the pool's other connections.
 */
import { sql } from "drizzle-orm";

/** Any fixed key works; every file of the suite must use this one. */
const SWEEP_LOCK_KEY = 4_170_351_001;

export async function withReconciliationSweepLock<T>(db: any, body: () => Promise<T>): Promise<T> {
  return db.transaction(async (tx: any) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${SWEEP_LOCK_KEY})`);
    return body();
  });
}
