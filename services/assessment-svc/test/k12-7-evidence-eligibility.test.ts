/**
 * K12-7 — which evidence may move an item's difficulty estimate.
 *
 * The calibration feed (bank-calibration.ts) turns finished runs into the
 * input `calibrateDifficulties` consumes. What ties a response to the item
 * VERSION it claims to be about is the run's pinned pool hash
 * (`state.bankRef.itemPoolSnapshotHash`): a run pinned to another pool, a run
 * that pinned nothing at all (the retired client-authoritative route kept no
 * `bankRef` — its items came from the client), a response to an item that is
 * not in the snapshot being calibrated, a response to an UNCALIBRATED
 * (held-for-calibration) item, and a skip or an access-barrier serving must
 * all leave every estimate untouched.
 *
 * No database: synthetic items only (labelled as fixtures), the real feed.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { calibrationReportForSnapshot } from "../src/services/bank-calibration.js";
import { makeSnapshot, type ScoredBankItem } from "../src/services/baseline-bank.js";

/** A synthetic fixture item (not curriculum content). */
function fixtureItem(id: string, extra: Partial<ScoredBankItem> = {}): ScoredBankItem {
  return {
    baseline: { id, skillId: `k12-7-fixture.skill.${id}`, difficulty: 0, modalities: ["visual"], lightReading: false, discrimination: 1, subjectId: "math" },
    prompt: `K12-7 fixture item (synthetic, not curriculum content): ${id}`,
    choices: [
      { id: "a", label: "Fixture choice A" },
      { id: "b", label: "Fixture choice B" },
    ],
    surface: "multiple_choice",
    answerKey: "a",
    ...extra,
  };
}

const snapshot = makeSnapshot({
  bankId: "baseline-core",
  bankVersion: "v2.0.0",
  items: [fixtureItem("fx-1"), fixtureItem("fx-2"), fixtureItem("fx-held", { uncalibrated: true })],
});
/** The same item ids with different parameters: another version of the pool, another hash. */
const otherVersion = makeSnapshot({
  bankId: "baseline-core",
  bankVersion: "v3.0.0",
  items: [fixtureItem("fx-1", { answerKey: "b" }), fixtureItem("fx-2")],
});

type Answer = { itemId: string; correct: boolean; responseTimeMs: number; skipped?: boolean; accessBarrier?: boolean };
const run = (answers: Answer[], pinnedHash?: string) => ({
  run: { administered: answers },
  ...(pinnedHash !== undefined ? { bankRef: { itemPoolSnapshotHash: pinnedHash } } : {}),
});
const answer = (itemId: string, correct: boolean, extra: Partial<Answer> = {}): Answer => ({ itemId, correct, responseTimeMs: 1500, ...extra });
const many = <T>(n: number, make: () => T): T[] => Array.from({ length: n }, make);

test("only runs pinned to the snapshot being calibrated contribute: another pool hash, or no pin at all, is never evidence", () => {
  assert.notEqual(otherVersion.itemPoolSnapshotHash, snapshot.itemPoolSnapshotHash);
  const pinned = many(30, () => run([answer("fx-1", true)], snapshot.itemPoolSnapshotHash));
  const otherPool = many(30, () => run([answer("fx-1", false)], otherVersion.itemPoolSnapshotHash));
  const unpinned = many(30, () => run([answer("fx-1", false)]));

  const baselineReport = calibrationReportForSnapshot(snapshot, pinned, { maxShift: 5 });
  assert.equal(baselineReport.sessionsUsed, 30);
  assert.deepEqual(baselineReport.updates.map((u) => [u.itemId, u.n]), [["fx-1", 30]]);

  const mixed = calibrationReportForSnapshot(snapshot, [...pinned, ...otherPool, ...unpinned], { maxShift: 5 });
  assert.equal(mixed.sessionsSeen, 90);
  assert.equal(mixed.sessionsUsed, 30, "only the runs pinned to this exact pool");
  assert.equal(mixed.sessionsSkippedDriftedBank, 30, "runs pinned to another pool");
  assert.equal(mixed.sessionsSkippedUnpinned, 30, "runs that pinned no pool cannot say which item version they answered");
  assert.equal(mixed.responsesUsed, 30);
  // The estimate is exactly what the eligible runs alone produce: 60 wrong answers elsewhere moved nothing.
  assert.deepEqual(mixed.updates, baselineReport.updates);
});

test("a response to an item outside the snapshot, to an uncalibrated item, a skip and a barrier serving never move an estimate", () => {
  const hash = snapshot.itemPoolSnapshotHash;
  const eligible = many(30, () => run([answer("fx-2", true)], hash));
  const noise = [
    // An item id the snapshot does not hold (an item version outside the pinned pool).
    ...many(30, () => run([answer("fx-outside-the-snapshot", false)], hash)),
    // The held-for-calibration item: in the snapshot, never in the engine's bank.
    ...many(30, () => run([answer("fx-held", false)], hash)),
    // A skip and an access-barrier serving of a calibrated item are not answers.
    ...many(30, () => run([answer("fx-2", false, { skipped: true })], hash)),
    ...many(30, () => run([answer("fx-2", false, { accessBarrier: true })], hash)),
  ];
  const clean = calibrationReportForSnapshot(snapshot, eligible, { maxShift: 5 });
  const withNoise = calibrationReportForSnapshot(snapshot, [...eligible, ...noise], { maxShift: 5 });
  assert.deepEqual(clean.updates.map((u) => [u.itemId, u.n]), [["fx-2", 30]]);
  assert.deepEqual(withNoise.updates, clean.updates);
  assert.equal(withNoise.responsesUsed, 30);
  assert.equal(
    withNoise.updates.some((u) => u.itemId === "fx-held" || u.itemId === "fx-outside-the-snapshot"),
    false,
    "no estimate exists for an item the engine never scored",
  );
});
