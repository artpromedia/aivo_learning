/**
 * Planner tests for backfill-drizzle-journal.mjs. The catalog regression
 * also runs against the disposable PostgreSQL in the migration cycle.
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
import postgres from "postgres";
import {
  classifyEntries,
  evaluateExpectClean,
  planEntries,
  readJournalTableReadOnly,
  unmatchedRows,
} from "../backfill-drizzle-journal.mjs";
import { assertThrowawayDbName, dbNameOf } from "../lib/cycle-lib.mjs";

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

test("DB-03: readJournalTableReadOnly never emits DDL when drizzle.__drizzle_migrations is missing", async () => {
  const queries = [];
  const fakeSql = async (strings) => {
    const text = strings.join("?").trim();
    queries.push(text);
    if (text.includes("to_regclass")) return [{ exists: false }];
    throw new Error("should not query missing table");
  };

  const result = await readJournalTableReadOnly(fakeSql);
  assert.deepEqual(result, { tableExists: false, rows: [], maxDb: null });
  assert.equal(queries.length, 1);
  assert.ok(queries.every((q) => !/\b(CREATE|ALTER|DROP|INSERT|UPDATE|DELETE)\b/i.test(q)));
});

test("DB-03: evaluateExpectClean catches missing table, pending entries, hash drift, and missing schema objects", () => {
  const entries = [
    { tag: "0001_init", when: 100, hash: "hash-a" },
    { tag: "0002_next", when: 200, hash: "hash-b" },
  ];

  const clean = evaluateExpectClean({
    tableExists: true,
    entries,
    maxDb: 200,
    unmatched: unmatchedRows(
      [
        { created_at: "100", hash: "hash-a" },
        { created_at: "200", hash: "hash-b" },
      ],
      entries,
    ),
    classified: [
      { tag: "0001_init", missing: [] },
      { tag: "0002_next", missing: [] },
    ],
  });
  assert.equal(clean.clean, true);

  const hashDrift = evaluateExpectClean({
    tableExists: true,
    entries,
    maxDb: 200,
    unmatched: unmatchedRows(
      [
        { created_at: "100", hash: "hash-a" },
        { created_at: "200", hash: "tampered-hash" },
      ],
      entries,
    ),
    classified: [
      { tag: "0001_init", missing: [] },
      { tag: "0002_next", missing: [] },
    ],
  });
  assert.equal(hashDrift.clean, false);
  assert.equal(hashDrift.hashMismatches.length, 1);
  assert.match(hashDrift.reasons.join(" "), /hash/i);

  const objectDrift = evaluateExpectClean({
    tableExists: true,
    entries,
    maxDb: 200,
    unmatched: [],
    classified: [
      { tag: "0001_init", missing: [] },
      { tag: "0002_next", missing: ["index idx_retention_policies_global_class"] },
    ],
  });
  assert.equal(objectDrift.clean, false);
  assert.equal(objectDrift.missingObjects.length, 1);
  assert.match(objectDrift.reasons.join(" "), /missing schema objects/i);

  const missingTable = evaluateExpectClean({
    tableExists: false,
    entries,
    maxDb: null,
    unmatched: [],
    classified: [],
  });
  assert.equal(missingTable.clean, false);
  assert.match(missingTable.reasons.join(" "), /does not exist/i);
});

const cycleUrl = process.env.CYCLE_DB_URL;

test("catalog probes distinguish enabled and forced RLS and batch duplicate checks", { skip: !cycleUrl }, async () => {
  assertThrowawayDbName(dbNameOf(cycleUrl));
  const sql = postgres(cycleUrl, { max: 1, onnotice: () => {} });
  const rollback = new Error("rollback catalog probe fixtures");
  const enable = "ALTER TABLE probe_catalog.protected ENABLE ROW LEVEL SECURITY";
  const force = "ALTER TABLE probe_catalog.protected FORCE ROW LEVEL SECURITY";
  const later = "CREATE TABLE probe_catalog.later (id integer)";
  // PostgreSQL stores identifiers at NAMEDATALEN - 1 bytes. The catalog
  // query must interpret a long journal identifier the same way as DDL.
  const constraint = `ALTER TABLE probe_catalog.later ADD CONSTRAINT ${"long_constraint_".repeat(5)} CHECK (id > 0)`;
  const entries = [[enable], [force, force], [later, constraint]].map((units, pos) => ({
    pos,
    tag: `catalog-probe-${pos}`,
    when: HEAD + pos,
    sql: units.join(";\n"),
    units,
  }));

  try {
    await assert.rejects(sql.begin(async (tx) => {
      await tx`CREATE SCHEMA probe_catalog`;
      await tx`CREATE TABLE probe_catalog.protected (id integer)`;
      await tx.unsafe(enable);
      await tx.unsafe(later);
      await tx.unsafe(constraint);

      const batches = [];
      function captureQuery(parts, ...values) {
        batches.push(JSON.parse(values[0]));
        return tx(parts, ...values);
      }

      const enabledOnly = await classifyEntries(captureQuery, entries, null);
      assert.deepEqual(enabledOnly.classified.map((record) => record.status), ["applied", "pending", "applied"]);
      assert.deepEqual(tags(planEntries(enabledOnly.classified).healSet), [entries[1].tag]);
      assert.equal(batches.length, 1);
      assert.deepEqual(batches[0].filter((probe) => probe.kind === "rls").map((probe) => probe.forced), [false, true]);
      assert.equal(batches[0].length, 4);

      await tx.unsafe(force);
      const forced = await classifyEntries(captureQuery, entries, null);
      assert.deepEqual(forced.classified.map((record) => record.status), ["applied", "applied", "applied"]);
      assert.deepEqual(planEntries(forced.classified).healSet, []);
      assert.equal(batches.length, 2);
      throw rollback;
    }), (error) => error === rollback);
  } finally {
    await sql.end();
  }
});
