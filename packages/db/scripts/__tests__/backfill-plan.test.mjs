/**
 * Planner tests for backfill-drizzle-journal.mjs (pure: planEntries and
 * unmatchedRows take classified entries / rows, no database).
 *
 * D4: an unrecorded data-only entry (nothing probeable -> status "unknown")
 * below later schema evidence was ASSUMED applied and given a bookkeeping
 * row, so the migrator would never run it. The case from deferred.md: an
 * operator pre-creates the 0409 indexes while 0395-0408 are unrecorded; the
 * old planner recorded the data-only 0405 and 0408 without running them. It
 * must refuse instead, unless the operator names the boundary with
 * --assume-applied-through.
 *
 * Run: node --test packages/db/scripts/__tests__/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { planEntries, unmatchedRows } from "../backfill-drizzle-journal.mjs";

const HEAD = 1794499200000; // 0394_baseline_finalization_state recorded

/** One classified entry as main() builds it. */
function entry(pos, tag, status, { when = HEAD + pos * 1000, missing = [] } = {}) {
  const state = { recorded: "present", applied: "present", pending: "missing", unknown: "data", mixed: "missing" }[status];
  return { pos, tag, when, status, present: [], missing, superseded: [], unitStates: [{ i: 0, state, present: [], missing }] };
}

/** 0394 recorded; 0395..0408 unrecorded with 0405 and 0408 data-only; 0409's indexes pre-created. */
function preCreatedIndexes() {
  return [
    entry(0, "0394_baseline_finalization_state", "recorded", { when: HEAD }),
    entry(1, "0402_curriculum_version_revision", "pending", { missing: ["column x"] }),
    entry(2, "0405_weekly_plan_objective_ids", "unknown"),
    entry(3, "0407_math_surface_erasure_fence", "pending", { missing: ["trigger t"] }),
    entry(4, "0408_shadowed_constraint_reassert", "unknown"),
    entry(5, "0409_hot_table_learner_indexes", "applied"),
  ];
}

const tags = (xs) => xs.map((x) => x.tag);

test("D4: data-only entries below pre-created index evidence are refused, not assumed applied", () => {
  const r = planEntries(preCreatedIndexes(), { maxDb: HEAD });
  assert.deepEqual(tags(r.unproven), ["0405_weekly_plan_objective_ids", "0408_shadowed_constraint_reassert"]);
  for (const p of r.unproven) assert.equal(p.evidenceTag, "0409_hot_table_learner_indexes");
  // Nothing data-only gets a bookkeeping row: the old planner put both here.
  assert.ok(!tags(r.rowSet).includes("0405_weekly_plan_objective_ids"));
  assert.ok(!tags(r.rowSet).includes("0408_shadowed_constraint_reassert"));
  assert.equal(r.plan.filter((p) => p.action === "row" && p.status === "unknown").length, 0);
});

test("data-only entries above the last evidence stay in the migrator tail", () => {
  const r = planEntries(
    [
      entry(0, "0394_baseline_finalization_state", "recorded", { when: HEAD }),
      entry(1, "0402_curriculum_version_revision", "pending", { missing: ["column x"] }),
      entry(2, "0405_weekly_plan_objective_ids", "unknown"),
      entry(3, "0408_shadowed_constraint_reassert", "unknown"),
    ],
    { maxDb: HEAD },
  );
  assert.deepEqual(r.unproven, []);
  assert.deepEqual(tags(r.migratorTail), [
    "0402_curriculum_version_revision",
    "0405_weekly_plan_objective_ids",
    "0408_shadowed_constraint_reassert",
  ]);
  assert.deepEqual(r.rowSet, []);
  assert.deepEqual(r.healSet, []);
});

test("--assume-applied-through is the only way to place them, and only through its tag", () => {
  const all = planEntries(preCreatedIndexes(), { maxDb: HEAD, assumePos: 4 });
  assert.deepEqual(all.unproven, []);
  assert.ok(tags(all.rowSet).includes("0405_weekly_plan_objective_ids"));
  assert.ok(tags(all.rowSet).includes("0408_shadowed_constraint_reassert"));

  const partial = planEntries(preCreatedIndexes(), { maxDb: HEAD, assumePos: 2 });
  assert.deepEqual(tags(partial.unproven), ["0408_shadowed_constraint_reassert"]);
  assert.ok(tags(partial.rowSet).includes("0405_weekly_plan_objective_ids"));
});

test("an override boundary above every data-only entry names itself as the evidence", () => {
  const r = planEntries(
    [
      entry(0, "0394_baseline_finalization_state", "recorded", { when: HEAD }),
      entry(1, "0405_weekly_plan_objective_ids", "unknown"),
      entry(2, "0406_pacing_application_receipts", "pending", { missing: ["table p"] }),
    ],
    { maxDb: HEAD, assumePos: 0 },
  );
  assert.deepEqual(r.unproven, []);
  assert.deepEqual(tags(r.migratorTail), ["0405_weekly_plan_objective_ids", "0406_pacing_application_receipts"]);
});

test("unchanged: pending below evidence heals, recorded entries skip, a fresh database is all migrator", () => {
  const r = planEntries(preCreatedIndexes(), { maxDb: HEAD });
  const action = Object.fromEntries(r.plan.map((p) => [p.tag, p.action]));
  assert.equal(action["0394_baseline_finalization_state"], "skip");
  assert.equal(action["0402_curriculum_version_revision"], "heal");
  assert.equal(action["0407_math_surface_erasure_fence"], "heal");
  assert.equal(action["0409_hot_table_learner_indexes"], "row");

  const fresh = planEntries(
    [entry(0, "0000_a", "pending", { missing: ["table a"] }), entry(1, "0001_b", "unknown"), entry(2, "0002_c", "pending", { missing: ["table c"] })],
    { maxDb: null },
  );
  assert.deepEqual(tags(fresh.migratorTail), ["0000_a", "0001_b", "0002_c"]);
  assert.deepEqual(fresh.unproven, []);
  assert.deepEqual(fresh.rowSet, []);
});

test("unchanged: a back-dated migrator entry at or below the covered head is demoted to heal", () => {
  const r = planEntries(
    [
      entry(0, "0001_a", "recorded", { when: 100 }),
      entry(1, "0062_backdated", "pending", { when: 50, missing: ["table b"] }),
    ],
    { maxDb: 100 },
  );
  assert.deepEqual(tags(r.healSet), ["0062_backdated"]);
  assert.deepEqual(r.migratorTail, []);
});

test("unmatched bookkeeping rows are reported by when and by hash", () => {
  const entries = [
    { tag: "0394_x", when: 10, hash: "aa" },
    { tag: "0395_y", when: 20, hash: "bb" },
  ];
  const rows = [
    { created_at: "10", hash: "aa" },
    { created_at: "20", hash: "zz" },
    { created_at: "1792526404499", hash: "cc" },
  ];
  assert.deepEqual(unmatchedRows(rows, entries), [
    { createdAt: 20, hash: "zz", reason: "hash differs from 0395_y" },
    { createdAt: 1792526404499, hash: "cc", reason: "no journal entry has this when" },
  ]);
  assert.deepEqual(unmatchedRows([{ created_at: 10, hash: "aa" }], entries), []);
});
