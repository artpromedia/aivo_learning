import assert from "node:assert/strict";

/**
 * Hold learning-svc's outbox-drain leader lock, the way a production replica
 * does while it drains.
 *
 * The service's own drain worker runs inside every test process that builds
 * the app: `node:test` does not set NODE_ENV=test, which is what turns it off
 * (`src/index.ts`). It claims the oldest due rows table-wide, from any suite
 * sharing the database, and delivers them through this process's
 * `globalThis.fetch`. A suite that drains its own rows and asserts what was
 * claimed, or that stubs fetch and asserts what its stub captured, must hold
 * this lock across that span (docs/curriculum/k12-7/open-items.md L18).
 *
 * Replicas serialise on this lock, so while it is held no worker in any
 * process can start a drain, and it cannot be taken while one is mid-drain.
 */
export async function leadOutboxDrain(db: unknown): Promise<() => Promise<void>> {
  const { createDrizzleAdvisoryLock } = await import("@aivo/scheduling");
  const { LEARNING_OUTBOX_DRAIN_JOB } = await import("../../src/index.js");
  const lock = createDrizzleAdvisoryLock(db as never);
  const deadline = Date.now() + 120_000;
  for (;;) {
    const release = await lock.tryAcquire(LEARNING_OUTBOX_DRAIN_JOB);
    if (release) return release;
    assert.ok(Date.now() < deadline, "another replica held the outbox drain's leader lock for two minutes");
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

export async function whileLeadingOutboxDrain<T>(db: unknown, fn: () => Promise<T>): Promise<T> {
  const stopLeading = await leadOutboxDrain(db);
  try {
    return await fn();
  } finally {
    await stopLeading();
  }
}
