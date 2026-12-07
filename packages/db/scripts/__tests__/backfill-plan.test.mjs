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
  displacedEntries,
  displacedFindings,
  planEntries,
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

// Staging, 29 November 2026: PR 522's branch was migrated onto staging and its
// 0471 took `when` 1795564800034. Main's 0471 was written at the same `when`
// three days later, so the migrator never ran it, the head comparison said
// "clean", and Deploys 1265 and 1266 shipped code that read two columns the
// database did not have.
const TAKEN = 1795564800034;
const mainJournal = [
  { pos: 0, tag: "0470_lesson_studio_force_rls", when: TAKEN - 1, hash: "h470" },
  { pos: 1, tag: "0471_redteam_review_verdict_basis", when: TAKEN, hash: "h471-main" },
];
const stagingRows = [
  { created_at: String(TAKEN - 1), hash: "h470" },
  { created_at: String(TAKEN), hash: "h471-branch" },
];

test("an entry whose `when` is recorded only under another file's hash is displaced", () => {
  assert.deepEqual(tags(displacedEntries(stagingRows, mainJournal)), ["0471_redteam_review_verdict_basis"]);
  // Recorded under its own hash: applied normally.
  assert.deepEqual(displacedEntries([...stagingRows.slice(0, 1), { created_at: TAKEN, hash: "h471-main" }], mainJournal), []);
  // Both files recorded at the timestamp: this entry did run.
  assert.deepEqual(displacedEntries([...stagingRows, { created_at: String(TAKEN), hash: "h471-main" }], mainJournal), []);
  // No row at its `when` at all is a different condition (pending or back-journaled), not displacement.
  assert.deepEqual(displacedEntries(stagingRows.slice(0, 1), mainJournal), []);
});

test("a displaced entry none of whose objects exist never ran; a partly present one is reported apart", () => {
  const displaced = [mainJournal[1]];
  const record = (present, missing) => [
    { pos: 0, tag: mainJournal[0].tag, when: mainJournal[0].when, status: "recorded", present: ["rls t"], missing: ["rls u"] },
    { pos: 1, tag: mainJournal[1].tag, when: TAKEN, status: "recorded", present, missing },
  ];
  const columns = ["column redteam_review_verdicts.review_basis", "column redteam_review_verdicts.expires_at"];

  const none = displacedFindings(record([], columns), displaced);
  assert.deepEqual(none.neverRan, [{ tag: mainJournal[1].tag, when: TAKEN, missing: columns }]);
  assert.deepEqual(none.partial, []);

  const one = displacedFindings(record([columns[0]], [columns[1]]), displaced);
  assert.deepEqual(one.neverRan, []);
  assert.deepEqual(one.partial, [{ tag: mainJournal[1].tag, when: TAKEN, missing: [columns[1]] }]);

  // Reconciled by a later migration (0472), or nothing probeable: neither.
  assert.deepEqual(displacedFindings(record(columns, []), displaced), { neverRan: [], partial: [] });
  assert.deepEqual(displacedFindings(record([], []), displaced), { neverRan: [], partial: [] });
  // Entries that are not displaced are not judged here, whatever they miss.
  assert.deepEqual(displacedFindings(record(columns, []), []), { neverRan: [], partial: [] });
});

test("dynamic index names do not become false IF probes, while static indexes remain checked", async () => {
  const statements = [
    `DO $$
    BEGIN
      EXECUTE format('CREATE UNIQUE INDEX IF NOT EXISTS %I ON %I (id)', t || '_scope_uidx', t);
      EXECUTE format('CREATE UNIQUE INDEX IF NOT EXISTS %I ON %I (corrects_id)', t || '_corrects_uidx', t);
    END $$`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "real_index" ON public.t (id)`,
    `CREATE INDEX "IF" ON public.t (id)`,
  ];
  const entries = statements.map((sql, pos) => ({
    pos,
    tag: `index-probe-${pos}`,
    when: HEAD + pos,
    sql,
    units: [sql],
  }));
  const absent = async (_parts, requested) =>
    JSON.parse(requested).map((probe) => ({ id: probe.id, ok: false }));
  const { classified } = await classifyEntries(absent, entries, HEAD + entries.length);

  assert.deepEqual(classified[0].missing, []);
  assert.deepEqual(classified[1].missing, ["index real_index"]);
  assert.deepEqual(classified[2].missing, ["index IF"]);
  assert.deepEqual(tags(planEntries(classified, { maxDb: HEAD + entries.length }).healSet), [
    "index-probe-1",
    "index-probe-2",
  ]);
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

test("the catalog tells a displaced entry that never ran from one a later migration reconciled", { skip: !cycleUrl }, async () => {
  assertThrowawayDbName(dbNameOf(cycleUrl));
  const sql = postgres(cycleUrl, { max: 1, onnotice: () => {} });
  const rollback = new Error("rollback displaced-entry fixtures");
  const table = "CREATE TABLE probe_displaced.verdicts (id integer)";
  const basis = 'ALTER TABLE probe_displaced.verdicts ADD COLUMN IF NOT EXISTS "review_basis" varchar(64)';
  const expiry = 'ALTER TABLE probe_displaced.verdicts ADD COLUMN IF NOT EXISTS "expires_at" timestamptz';
  const entries = [[table], [basis, expiry]].map((units, pos) => ({
    pos,
    tag: `displaced-probe-${pos}`,
    when: TAKEN - 1 + pos,
    hash: `main-${pos}`,
    sql: units.join("\n--> statement-breakpoint\n"),
    units,
  }));
  // The table's entry is recorded under its own hash; the columns' `when` is held by another file.
  const rows = [
    { created_at: String(TAKEN - 1), hash: "main-0" },
    { created_at: String(TAKEN), hash: "branch-1" },
  ];
  const findings = async (tx) => {
    const { classified } = await classifyEntries(tx, entries, TAKEN);
    // Both entries are at or below the head, which is all the old gate looked at.
    assert.deepEqual(classified.map((record) => record.status), ["recorded", "recorded"]);
    return displacedFindings(classified, displacedEntries(rows, entries));
  };

  try {
    await assert.rejects(sql.begin(async (tx) => {
      await tx`CREATE SCHEMA probe_displaced`;
      await tx.unsafe(table);

      const never = await findings(tx);
      assert.deepEqual(tags(never.neverRan), [entries[1].tag]);
      assert.equal(never.neverRan[0].missing.length, 2);
      assert.deepEqual(never.partial, []);

      await tx.unsafe(basis);
      const half = await findings(tx);
      assert.deepEqual(half.neverRan, []);
      assert.deepEqual(tags(half.partial), [entries[1].tag]);
      assert.equal(half.partial[0].missing.length, 1);

      await tx.unsafe(expiry);
      assert.deepEqual(await findings(tx), { neverRan: [], partial: [] });
      throw rollback;
    }), (error) => error === rollback);
  } finally {
    await sql.end();
  }
});
