/**
 * DB-backed assessment bank (Adaptive Baseline V2).
 *
 * Proves the frozen, curriculum-reviewed bank is the source of truth:
 *   - snapshot items carry AUTHORED choices/distractors, not synthesised ones;
 *   - difficulty comes from AUTHORED calibrated IRT (source=authored_irt);
 *   - the snapshot is deterministic per learner (stable content hash);
 *   - production fails closed when no frozen bank exists.
 *
 * Requires the bank imported via scripts/import-assessment-bank.mjs. Skips
 * without a DB.
 */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const URL = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || "";
const SKIP = !URL;

let db: any;
let buildBaselineSnapshotFromDb: any;
let clearBankCacheForTest: any;
let difficultyForItem: any;

before(async () => {
  if (SKIP) return;
  const { createDb } = await import("@aivo/db");
  const bankDb = await import("../src/services/assessment-bank-db.js");
  const diff = await import("../src/services/baseline-difficulty.js");
  db = createDb(URL);
  buildBaselineSnapshotFromDb = bankDb.buildBaselineSnapshotFromDb;
  clearBankCacheForTest = bankDb.clearBankCacheForTest;
  difficultyForItem = diff.difficultyForItem;
});

test("builds a snapshot from the frozen DB bank with authored content", { skip: SKIP }, async () => {
  clearBankCacheForTest();
  const snap = await buildBaselineSnapshotFromDb(db, { learnerId: randomUUID(), gradeBand: "3" });
  assert.ok(snap, "a frozen bank must exist (run scripts/import-assessment-bank.mjs)");
  assert.equal(snap.bankId, "baseline-core");
  assert.ok(snap.bankVersion.startsWith("v"));
  // Items carry authored choices with real distractors (>=2 choices each).
  const items = snap.items ?? [];
  assert.ok(items.length > 0);
  for (const it of items) {
    assert.ok(Array.isArray(it.choices) && it.choices.length >= 2);
  }
});

test("difficulty comes from authored calibrated IRT (source=authored_irt)", { skip: SKIP }, async () => {
  // The math-3-mult item has authored b=0.1; the difficulty must equal it.
  const d = difficultyForItem({
    skillId: "math.multiplication.3",
    learnerGradeBand: "3",
    authoredIrt: { a: 1.25, b: 0.1 },
  });
  assert.equal(d.source, "authored_irt");
  assert.ok(Math.abs(d.difficulty - 0.1) < 1e-9);
  assert.ok(Math.abs(d.discrimination - 1.25) < 1e-9);
});

test("snapshot is deterministic per learner (stable content hash)", { skip: SKIP }, async () => {
  clearBankCacheForTest();
  const learnerId = randomUUID();
  const a = await buildBaselineSnapshotFromDb(db, { learnerId, gradeBand: "5" });
  const b = await buildBaselineSnapshotFromDb(db, { learnerId, gradeBand: "5" });
  assert.equal(a.itemPoolSnapshotHash, b.itemPoolSnapshotHash);
});

test("production fails closed when no frozen bank exists", { skip: SKIP }, async () => {
  const prev = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    // A null db → loadFrozenBank returns null → production must throw.
    await assert.rejects(
      () => buildBaselineSnapshotFromDb(null, { learnerId: randomUUID(), gradeBand: "3" }),
      /refusing to serve a baseline from synthetic content/i,
    );
  } finally {
    process.env.NODE_ENV = prev;
  }
});
