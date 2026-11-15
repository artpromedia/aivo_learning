/**
 * X13 (owner accepted the recommended default on 2026-11-15): the
 * comms.safety-queue-retention job deletes only sent rows of
 * safety_hard_flag_queue whose sent_at is more than 1 year before the job's
 * clock. Without a database: the statement the job sends is read back from
 * a recording `execute`. The real-Postgres half (which rows survive) is in
 * safety-hard-flag-queue-pg.test.ts.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { PgDialect } from "drizzle-orm/pg-core";

const dialect = new PgDialect();

function recordingDb(returned: unknown[]) {
  const sent: Array<{ sql: string; params: unknown[] }> = [];
  return {
    sent,
    async execute(q: any) {
      sent.push(dialect.sqlToQuery(q));
      return { rows: returned };
    },
  };
}

test("the cutoff is exactly one calendar year before the job's clock", async () => {
  const { sentRowCutoff, SENT_ROW_RETENTION_YEARS } = await import("../src/lib/safety-queue-retention.js");
  assert.equal(SENT_ROW_RETENTION_YEARS, 1);
  assert.equal(sentRowCutoff(new Date("2026-11-15T12:00:00.000Z")).toISOString(), "2025-11-15T12:00:00.000Z");
  // Across a leap day the year is 366 days: a row sent 2027-03-01T06:00 is
  // not yet a year old at 2028-03-01T00:00 and must be kept (365 days
  // would have put the cutoff at 2027-03-02 and deleted it).
  assert.equal(sentRowCutoff(new Date("2028-03-01T00:00:00.000Z")).toISOString(), "2027-03-01T00:00:00.000Z");
  // 29 February maps to 28 February, the earlier candidate.
  assert.equal(sentRowCutoff(new Date("2028-02-29T08:00:00.000Z")).toISOString(), "2027-02-28T08:00:00.000Z");
  assert.equal(sentRowCutoff(new Date("2027-01-01T00:00:00.000Z")).toISOString(), "2026-01-01T00:00:00.000Z");
});

test("the job deletes sent rows older than the cutoff only, and reports the count", async () => {
  const { runSafetyQueueRetention, runSafetyQueueRetentionOnce } = await import("../src/lib/safety-queue-retention.js");
  const db = recordingDb([{ id: "a" }, { id: "b" }]);
  const now = new Date("2026-11-15T12:00:00.000Z");
  const r = await runSafetyQueueRetention(db, now);
  assert.equal(r.deleted, 2);
  assert.equal(db.sent.length, 1);
  const { sql, params } = db.sent[0]!;
  assert.match(sql, /DELETE FROM safety_hard_flag_queue/);
  assert.match(sql, /sent_at IS NOT NULL/, "an unsent flag is never deleted");
  assert.match(sql, /sent_at < \$1::timestamptz/, "measured from sent_at, strictly before the cutoff");
  assert.deepEqual(params, ["2025-11-15T12:00:00.000Z"]);

  const outcome = await runSafetyQueueRetentionOnce(recordingDb([{ id: "c" }]), () => now);
  assert.deepEqual(outcome, { status: "ok", sent: 1, failed: 0 });
});

test("a database error propagates, so the scheduler records the run as failed", async () => {
  const { runSafetyQueueRetentionOnce } = await import("../src/lib/safety-queue-retention.js");
  const db = { execute: async () => { throw new Error("synthetic database failure"); } };
  await assert.rejects(runSafetyQueueRetentionOnce(db), /synthetic database failure/);
});
