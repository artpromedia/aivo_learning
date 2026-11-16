/**
 * K12-7 — the baseline grade window under BOTH delivery policies, pinned on
 * the real, review-approved v2 bank through the real selection code
 * (docs/assessment/k12-7-placement-policy.md states the same facts).
 *
 *   - `AIVO_BASELINE_GRADE_WINDOW` / `AIVO_DELIVERY_POLICY` resolve the window
 *     the legacy ADEQUACY GATE counts in (`baselineGradeWindow`);
 *   - they do NOT change which items a learner draws: the legacy selection
 *     keeps a fixed ±3 window and the discovery-v1 selection its blueprint's
 *     own (±3 near pool + one prerequisite probe per grade down to 4 below),
 *     so a pinned session's pool hash replays under either policy;
 *   - a working-level prerequisite MORE than three grades below enrollment is
 *     therefore probed only by discovery-v1, at exactly 4 grades below, where
 *     the bank holds an item at that grade;
 *   - a widened gate never lets a start through with a pool the selection
 *     cannot fill (regression: it used to serve an EMPTY snapshot).
 *
 * No database: the checked-in v2 bank file served through the in-memory bank
 * double (test/helpers/bank-json-db.ts).
 */
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { buildBaselineSnapshotFromDb, clearBankCacheForTest } from "../src/services/assessment-bank-db.js";
import {
  assessBankCoverage,
  assessLegacySelectionPool,
  BankInsufficientError,
  gradeLabel,
  parseGrade,
} from "../src/services/baseline-bank-readiness.js";
import { baselineCoverageForGrade } from "../src/services/baseline-coverage.js";
import { baselineGradeWindow, GRADE_WINDOW, withinBaselineGradeWindow } from "../src/services/baseline-grade-window.js";
import { DISCOVERY_V1_PREREQUISITE_DEPTH } from "../src/services/discovery-coverage-blueprint.js";
import { resolveDeliveryPolicyVersion } from "@aivo/scoring";
import { bankRowsFromJson, fakeBankDb, readBankJson } from "./helpers/bank-json-db.js";

const V2_ROWS = bankRowsFromJson(readBankJson());
const gradeOfItem = new Map(V2_ROWS.map((r) => [r.itemKey as string, parseGrade(r.gradeBand)!]));
const subjectOfItem = new Map(V2_ROWS.map((r) => [r.itemKey as string, r.subject as string]));
const v2Db = () => fakeBankDb([{ id: "v2id", version: "v2.0.0", reviewState: "approved" }], { v2id: V2_ROWS }).db;
const LEARNERS = Array.from({ length: 12 }, (_, i) => `k12-7-window-learner-${i}`);

/** The placement knobs, as the three deployments under test set them. */
const POLICIES: Array<{ name: string; env: Record<string, string> }> = [
  { name: "delivery policy 1 (both flags unset — the committed production / staging configuration)", env: {} },
  { name: "delivery policy 2 (AIVO_DELIVERY_POLICY=2)", env: { AIVO_DELIVERY_POLICY: "2" } },
  { name: "explicit window (AIVO_BASELINE_GRADE_WINDOW=6)", env: { AIVO_BASELINE_GRADE_WINDOW: "6" } },
];
const KNOBS = ["NODE_ENV", "AIVO_DELIVERY_POLICY", "AIVO_BASELINE_GRADE_WINDOW"] as const;
const saved: Record<string, string | undefined> = {};

function applyPolicy(env: Record<string, string>): void {
  delete process.env.AIVO_DELIVERY_POLICY;
  delete process.env.AIVO_BASELINE_GRADE_WINDOW;
  Object.assign(process.env, env);
  clearBankCacheForTest();
}

beforeEach(() => {
  for (const k of KNOBS) saved[k] = process.env[k];
  process.env.NODE_ENV = "production"; // the gates fail closed here
  applyPolicy({});
});
afterEach(() => {
  for (const k of KNOBS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  clearBankCacheForTest();
});

test("the window the gate resolves: ±3 by default, downward to K under delivery policy 2, an explicit window wins", () => {
  assert.equal(GRADE_WINDOW, 3);
  // Unset → the code defaults: delivery-policy/1 and ±3.
  assert.equal(resolveDeliveryPolicyVersion({}), 1);
  assert.deepEqual(baselineGradeWindow({}), { below: 3, above: 3 });
  // Policy 2 widens DOWNWARD only; upward probing keeps the ±3 bound.
  assert.equal(resolveDeliveryPolicyVersion({ AIVO_DELIVERY_POLICY: "2" }), 2);
  assert.deepEqual(baselineGradeWindow({ AIVO_DELIVERY_POLICY: "2" }), { below: 12, above: 3 });
  assert.equal(withinBaselineGradeWindow(0, 12, { AIVO_DELIVERY_POLICY: "2" }), true);
  assert.equal(withinBaselineGradeWindow(0, 12, {}), false);
  assert.equal(withinBaselineGradeWindow(12, 8, { AIVO_DELIVERY_POLICY: "2" }), false, "never more than 3 above");
  // Anything but exactly "2" is policy 1; an explicit window wins over the policy and never widens upward.
  for (const v of ["1", "", "two", "2.0", "02"]) assert.deepEqual(baselineGradeWindow({ AIVO_DELIVERY_POLICY: v }), { below: 3, above: 3 }, v);
  assert.deepEqual(baselineGradeWindow({ AIVO_DELIVERY_POLICY: " 2 " }), { below: 12, above: 3 });
  assert.deepEqual(baselineGradeWindow({ AIVO_BASELINE_GRADE_WINDOW: "6", AIVO_DELIVERY_POLICY: "2" }), { below: 6, above: 3 });
  assert.deepEqual(baselineGradeWindow({ AIVO_BASELINE_GRADE_WINDOW: "1" }), { below: 1, above: 1 });
  // An out-of-range or non-numeric window is ignored, never guessed.
  for (const v of ["0", "13", "-2", "wide"]) assert.deepEqual(baselineGradeWindow({ AIVO_BASELINE_GRADE_WINDOW: v }), { below: 3, above: 3 }, v);
});

test("legacy selection (the default run): no item more than three grades below enrollment is ever drawn, under either delivery policy", async () => {
  const hashesByPolicy: string[][] = [];
  for (const policy of POLICIES) {
    applyPolicy(policy.env);
    const hashes: string[] = [];
    for (let grade = 0; grade <= 12; grade += 1) {
      for (const learnerId of LEARNERS) {
        const snapshot = (await buildBaselineSnapshotFromDb(v2Db(), { learnerId, gradeBand: gradeLabel(grade), countPerSubject: 6 }))!;
        hashes.push(snapshot.itemPoolSnapshotHash);
        assert.ok(snapshot.items.length >= 8, `${policy.name} @ ${gradeLabel(grade)}`);
        for (const it of snapshot.items) {
          const delta = gradeOfItem.get(it.baseline.id)! - grade;
          assert.ok(delta >= -GRADE_WINDOW && delta <= GRADE_WINDOW, `${policy.name}: ${it.baseline.id} is ${delta} grades from ${gradeLabel(grade)}`);
        }
      }
    }
    hashesByPolicy.push(hashes);
  }
  // The flags change the gate's count, never the pool: every snapshot is byte-identical under all three.
  assert.deepEqual(hashesByPolicy[1], hashesByPolicy[0]);
  assert.deepEqual(hashesByPolicy[2], hashesByPolicy[0]);
});

test("discovery-v1: the only item more than three grades below enrollment is ONE prerequisite probe exactly four below — math / reading from Grade 4, writing from Grade 6", async () => {
  assert.equal(DISCOVERY_V1_PREREQUISITE_DEPTH, 4);
  const deepByPolicy: string[] = [];
  for (const policy of POLICIES) {
    applyPolicy(policy.env);
    /** enrolled grade → subject → the deltas below -3 any learner drew. */
    const deep: Record<string, Record<string, number[]>> = {};
    for (let grade = 0; grade <= 12; grade += 1) {
      const perSubject: Record<string, Set<number>> = {};
      for (const learnerId of LEARNERS) {
        const snapshot = (await buildBaselineSnapshotFromDb(v2Db(), {
          learnerId,
          gradeBand: gradeLabel(grade),
          countPerSubject: 6,
          selectionVersion: "discovery-v1",
        }))!;
        const perLearner: Record<string, number> = {};
        for (const it of snapshot.items) {
          const subject = subjectOfItem.get(it.baseline.id)!;
          assert.ok(!["science", "social_studies"].includes(subject), "Discovery v1 never holds a science / social-studies item");
          const delta = gradeOfItem.get(it.baseline.id)! - grade;
          assert.ok(delta >= -DISCOVERY_V1_PREREQUISITE_DEPTH && delta <= GRADE_WINDOW, `${it.baseline.id}: ${delta}`);
          if (delta < -GRADE_WINDOW) {
            assert.equal(it.role, "prerequisite_probe", "an item below the window is only ever a prerequisite probe");
            (perSubject[subject] ??= new Set()).add(delta);
            perLearner[subject] = (perLearner[subject] ?? 0) + 1;
          }
        }
        for (const [subject, n] of Object.entries(perLearner)) assert.equal(n, 1, `one probe per section: ${subject} @ ${gradeLabel(grade)}`);
      }
      deep[gradeLabel(grade)] = Object.fromEntries(Object.entries(perSubject).sort().map(([s, v]) => [s, [...v]]));
    }
    const four = { math: [-4], reading: [-4] };
    const fourWithWriting = { math: [-4], reading: [-4], writing: [-4] };
    assert.deepEqual(
      deep,
      {
        // K-3: nothing exists more than three grades below (the bank's floor is K).
        K: {}, "1": {}, "2": {}, "3": {},
        // 4-5: math + reading reach K / Grade 1; writing has no item below Grade 2, so it has no probe there.
        "4": four, "5": four,
        // 6-12: all three academic sections probe exactly four below.
        "6": fourWithWriting, "7": fourWithWriting, "8": fourWithWriting, "9": fourWithWriting,
        "10": fourWithWriting, "11": fourWithWriting, "12": fourWithWriting,
      },
      policy.name,
    );
    deepByPolicy.push(JSON.stringify(deep));
  }
  assert.equal(new Set(deepByPolicy).size, 1, "identical under both delivery policies and an explicit window");
});

test("regression: a widened gate never opens a run the selection cannot fill — far-below-only items are bank_insufficient under delivery policy 2", async () => {
  // A bank that holds nothing above Grade 3, and a Grade 10 learner.
  const k3Rows = V2_ROWS.filter((r) => parseGrade(r.gradeBand)! <= 3);
  const k3Db = () => fakeBankDb([{ id: "k3id", version: "v2.0.0", reviewState: "approved" }], { k3id: k3Rows }).db;
  const start = () => buildBaselineSnapshotFromDb(k3Db(), { learnerId: "k12-7-window-learner-0", gradeBand: "Grade 10", countPerSubject: 6 });

  // Policy 1: the gate itself refuses (nothing within 3 grades).
  assert.equal(assessBankCoverage(k3Rows as any, "Grade 10").adequate, false);
  await assert.rejects(start, BankInsufficientError);

  // Policy 2: the widened gate counts every K-3 item as "in window"…
  applyPolicy({ AIVO_DELIVERY_POLICY: "2" });
  const gate = assessBankCoverage(k3Rows as any, "Grade 10");
  assert.equal(gate.adequate, true);
  assert.equal(gate.itemsInWindow, k3Rows.length);
  // …but the selection draws from ±3 and would hold nothing. Before K12-7 this
  // served an EMPTY snapshot in production (a run with no item to answer);
  // now the pool the learner would actually draw from is judged too.
  const pool = assessLegacySelectionPool(k3Rows as any, "Grade 10");
  assert.deepEqual([pool.adequate, pool.itemsInWindow, pool.subjectsInWindow], [false, 0, []]);
  const err = await start().then(() => null, (e) => e);
  assert.ok(err instanceof BankInsufficientError, String(err));
  assert.equal(err.code, "bank_insufficient");
  assert.match(err.report.blockers.join("; "), /only 0 item\(s\) within 3 grade\(s\) of Grade 10/);
  // The answer learning-svc asks before sending a child to the baseline agrees with what /start does.
  const coverage = baselineCoverageForGrade(k3Rows as any, "Grade 10", { selection: "legacy" });
  assert.equal(coverage.measurable, false);
  assert.equal(coverage.legacy.adequate, false);

  // Outside production/staging it stays a loud warning (the dev bank stays usable), never a throw.
  process.env.NODE_ENV = "test";
  clearBankCacheForTest();
  const warned: string[] = [];
  const realWarn = console.warn;
  console.warn = (...args: unknown[]) => void warned.push(args.map(String).join(" "));
  try {
    assert.equal((await start())!.items.length, 0);
  } finally {
    console.warn = realWarn;
  }
  assert.ok(warned.some((line) => line.includes("legacy selection pool is inadequate")));

  // With the real v2 bank nothing changes under either policy: every grade K-12 passes both checks.
  for (const policy of POLICIES) {
    applyPolicy(policy.env);
    for (let grade = 0; grade <= 12; grade += 1) {
      assert.equal(assessBankCoverage(V2_ROWS as any, gradeLabel(grade)).adequate, true, `${policy.name} gate @ ${gradeLabel(grade)}`);
      assert.equal(assessLegacySelectionPool(V2_ROWS as any, gradeLabel(grade)).adequate, true, `${policy.name} pool @ ${gradeLabel(grade)}`);
    }
  }
});
