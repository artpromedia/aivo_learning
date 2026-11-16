/** TEMPORARY probe: after the defaults are restored, the worker finalizes the run that had failed. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

test("the reconciliation worker finalizes the previously failed run once the table has its defaults", async () => {
  const { createDb } = await import("@aivo/db");
  const { reconcileUnfinalizedBaselinesOnce } = await import("../src/jobs/baseline-finalize-reconciliation.js");
  const db: any = createDb(dbSuiteDatabaseUrl()!);
  const rowsOf = async (q: any) => Array.from(((await db.execute(q)) as any).rows ?? (await db.execute(q)), (r: any) => ({ ...r }));
  const before = await rowsOf(sql`SELECT id, finalize_attempts FROM adaptive_baseline_sessions WHERE status = 'awaiting_finalization' AND last_finalize_outcome = 'failed'`);
  assert.ok(before.length >= 1, "a failed run is waiting");
  await db.execute(sql`UPDATE adaptive_baseline_sessions SET updated_at = now() - interval '1 hour' WHERE status = 'awaiting_finalization'`);
  const stats = await reconcileUnfinalizedBaselinesOnce(db, { info() {}, warn() {}, error() {} }, { estimator: "sgd", limit: 50 });
  console.log(`# sweep after repair: ${JSON.stringify(stats)}`);
  for (const b of before) {
    const [row] = await rowsOf(sql`SELECT status, last_finalize_outcome, finalized_at IS NOT NULL AS finalized, finalize_attempts FROM adaptive_baseline_sessions WHERE id = ${b.id}`);
    console.log(`# run ${String(b.id).slice(0, 8)}: ${JSON.stringify(row)}`);
    assert.equal(row.status, "completed");
    assert.equal(row.last_finalize_outcome, "finalized");
  }
  await db.$client.end({ timeout: 2 });
});
