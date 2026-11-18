/**
 * Shared PostgreSQL session advisory lock for integration suites that mutate
 * or assert global state in `learning_content_reviews` (which is platform-wide
 * rather than tenant-scoped).
 *
 * `db-certification` runs `learning-svc` integration suites with concurrency > 1
 * against one database; serializing critical sections that insert or delete
 * global review rows prevents cross-suite races (e.g. G7 approving a pack while
 * G4 asserts its unreviewed fallback, or lx-content-reviews clearing the table).
 */
const CONTENT_REVIEW_LOCK_KEY = 704202601;

export interface ContentReviewLockHandle {
  release: () => Promise<void>;
}

export async function acquireContentReviewLock(): Promise<ContentReviewLockHandle> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    return { release: async () => {} };
  }
  const dbm = await import("@aivo/db");
  const lockDb = dbm.createDb(url, { max: 1 });
  const reserved = await (lockDb as any).$client.reserve();
  await reserved`SELECT pg_advisory_lock(${CONTENT_REVIEW_LOCK_KEY})`;
  let released = false;
  return {
    release: async () => {
      if (released) return;
      released = true;
      try {
        await reserved`SELECT pg_advisory_unlock(${CONTENT_REVIEW_LOCK_KEY})`;
      } finally {
        reserved.release();
        await dbm.closeDb(lockDb);
      }
    },
  };
}

export async function withContentReviewLock<T>(fn: () => Promise<T>): Promise<T> {
  const lock = await acquireContentReviewLock();
  try {
    return await fn();
  } finally {
    await lock.release();
  }
}
