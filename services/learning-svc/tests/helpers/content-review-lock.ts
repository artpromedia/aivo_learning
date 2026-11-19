/**
 * Shared PostgreSQL session advisory reader/writer lock for integration suites
 * that mutate or assert global state in `learning_content_reviews` (as well as
 * `content_reviewers` / `content_review_assignments`), which are platform-wide
 * rather than tenant-scoped.
 *
 * `db-certification` runs `learning-svc` integration suites with concurrency > 1
 * against one database:
 *   - Writers (`acquireContentReviewLock`, exclusive `pg_advisory_lock`)
 *     serialize mutations so no other writer or reader observes transient
 *     approvals or deletions (e.g. `lx-content-reviews` approving
 *     `science.observe-and-sort` while `lx-e1-co-learning` asserts
 *     `draft_pending_review`, or G7 approving a pack while G4 asserts its
 *     unreviewed fallback).
 *   - Readers (`acquireContentReviewReadLock`, shared `pg_advisory_lock_shared`)
 *     run concurrently with each other while waiting for any active writer to
 *     finish and clean up its temporary review rows.
 */
const CONTENT_REVIEW_LOCK_KEY = 704202601;

export interface ContentReviewLockHandle {
  release: () => Promise<void>;
}

async function acquireLock(mode: "exclusive" | "shared"): Promise<ContentReviewLockHandle> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    return { release: async () => {} };
  }
  const dbm = await import("@aivo/db");
  const lockDb = dbm.createDb(url, { max: 1 });
  const reserved = await (lockDb as any).$client.reserve();
  if (mode === "exclusive") {
    await reserved`SELECT pg_advisory_lock(${CONTENT_REVIEW_LOCK_KEY})`;
  } else {
    await reserved`SELECT pg_advisory_lock_shared(${CONTENT_REVIEW_LOCK_KEY})`;
  }
  let released = false;
  return {
    release: async () => {
      if (released) return;
      released = true;
      try {
        if (mode === "exclusive") {
          await reserved`SELECT pg_advisory_unlock(${CONTENT_REVIEW_LOCK_KEY})`;
        } else {
          await reserved`SELECT pg_advisory_unlock_shared(${CONTENT_REVIEW_LOCK_KEY})`;
        }
      } finally {
        reserved.release();
        await dbm.closeDb(lockDb);
      }
    },
  };
}

export async function acquireContentReviewLock(): Promise<ContentReviewLockHandle> {
  return acquireLock("exclusive");
}

export async function acquireContentReviewReadLock(): Promise<ContentReviewLockHandle> {
  return acquireLock("shared");
}

export async function withContentReviewLock<T>(fn: () => Promise<T>): Promise<T> {
  const lock = await acquireContentReviewLock();
  try {
    return await fn();
  } finally {
    await lock.release();
  }
}

export async function withContentReviewReadLock<T>(fn: () => Promise<T>): Promise<T> {
  const lock = await acquireContentReviewReadLock();
  try {
    return await fn();
  } finally {
    await lock.release();
  }
}
