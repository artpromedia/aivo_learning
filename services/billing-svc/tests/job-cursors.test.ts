/**
 * R15 (2026-09-17 recheck): the scheduled Stripe reconciliation restarted
 * its keyset walk from the beginning every run — above the per-run row
 * budget the tail of the population starved. The durable cursor these
 * cases pin is what lets a truncated sweep RESUME instead of restart, and
 * what counts completed full passes.
 *
 * Real-database round trip (skipped without DATABASE_URL, like the other
 * billing suites that need the migrated schema).
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

test("cursor round trip: resume, complete, epoch advance", { skip: SKIP }, async () => {
  const { createDb } = await import("@aivo/db");
  const { loadJobCursor, saveJobCursor } = await import("../src/lib/job-cursors.js");
  const db = createDb(process.env.DATABASE_URL!);
  const JOB = `test.sweep-${Math.random().toString(36).slice(2, 10)}`;

  // Never swept: fresh pass, epoch 0.
  assert.deepEqual(await loadJobCursor(db, JOB), { cursor: null, sweepEpoch: 0 });

  // Truncated run persists where it stopped.
  await saveJobCursor(db, JOB, "sub-05000");
  assert.deepEqual(await loadJobCursor(db, JOB), { cursor: "sub-05000", sweepEpoch: 0 });

  // The next truncated run advances the cursor, not the epoch.
  await saveJobCursor(db, JOB, "sub-10000");
  assert.deepEqual(await loadJobCursor(db, JOB), { cursor: "sub-10000", sweepEpoch: 0 });

  // A COMPLETED pass clears the cursor and counts the full pass.
  await saveJobCursor(db, JOB, null);
  assert.deepEqual(await loadJobCursor(db, JOB), { cursor: null, sweepEpoch: 1 });

  // The following pass starts fresh and completes again.
  await saveJobCursor(db, JOB, "sub-02000");
  await saveJobCursor(db, JOB, null);
  assert.deepEqual(await loadJobCursor(db, JOB), { cursor: null, sweepEpoch: 2 });
});
