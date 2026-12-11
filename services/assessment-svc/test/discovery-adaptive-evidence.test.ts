import assert from "node:assert/strict";
import { test } from "node:test";
import { buildBaselineSnapshotFromDb, clearBankCacheForTest } from "../src/services/assessment-bank-db.js";
import { assessSnapshotCoverage } from "../src/services/baseline-bank-readiness.js";
import type { BankSnapshot } from "../src/services/baseline-bank.js";
import {
  buildDiscoveryCoverage, resumeDiscoveryBundle, startDiscoveryBundle, submitDiscoveryResponse,
} from "../src/services/baseline-discovery-session.js";
import { DISCOVERY_COVERAGE_BLUEPRINT_V1 as bp } from "../src/services/discovery-coverage-blueprint.js";
import { bankRowsFromJson, fakeBankDb, readBankJson } from "./helpers/bank-json-db.js";

const learnerId = "synthetic-discovery-a";
const gradeBand = "7";
const sections = ["math", "ela.reading", "ela.writing"] as const;
type Pattern = "correct" | "wrong" | "math-only" | "alternating" | "skip" | "barrier";

function replay(snapshot: BankSnapshot, pattern: Pattern) {
  let cursor = startDiscoveryBundle({ snapshot, bp, exposureSeed: learnerId });
  const ids: Record<string, string[]> = {};
  let attempts = 0;
  while (!cursor.done) {
    assert.ok(++attempts < 200, "a section did not terminate");
    const { discovery, bankRef, itemsAnswered } = structuredClone(cursor);
    const resumed = resumeDiscoveryBundle({ discovery, bankRef, itemsAnswered, snapshot });
    assert.deepEqual(resumed.item, cursor.item);
    assert.ok(resumed.item);
    const servedActivityId = resumed.item.servedActivityId;
    const item = snapshot.items.find(i => i.baseline.id === servedActivityId);
    assert.ok(item?.section);
    const seen = ids[item.section] ??= [];
    const supported = !!resumed.item.support;
    if (!supported) seen.push(servedActivityId);
    const correct = pattern === "correct" || (pattern === "math-only" && item.section === "math") ||
      (pattern === "alternating" && seen.length % 2 === 0);
    const response = correct ? item.answerKey : item.choices.find(c => c.id !== item.answerKey)!.id;
    const next = submitDiscoveryResponse({
      discovery, bankRef, itemsAnswered, snapshot, bp, servedActivityId, response, supported,
      skipped: pattern === "skip", supportRendered: supported,
      ...(pattern === "barrier" ? { accessBarrier: { kind: "access_condition" } } : {}),
    });
    assert.ok(next.ok);
    cursor = next;
  }
  const snapshotReport = assessSnapshotCoverage(snapshot, bp, { gradeBand });
  assert.ok(snapshotReport.adequate);
  const coverage = buildDiscoveryCoverage({
    discovery: cursor.discovery, bundleId: "probe", snapshot, bp, snapshotReport,
    barriers: [], externalEvidence: [], adultObservations: [], finalized: true,
    evaluatedAt: "2026-01-01T00:00:00Z", estimator: "posterior",
  });
  const math = coverage.areas.find(area => area.key === "math");
  const literacy = coverage.areas.find(area => area.key === "ela")?.subdomains;
  assert.ok(math && literacy);
  const academic = [math, ...literacy];
  assert.deepEqual(academic.map(row => row.key), ["math", "reading", "writing"]);
  return { ids, academic, sections: cursor.discovery.sections };
}

test("the same v2 snapshot adapts within each subject and resumes without changing the pending question", async t => {
  clearBankCacheForTest();
  t.after(() => clearBankCacheForTest());
  const { db } = fakeBankDb([{ id: "v2id", version: "v2.0.0", reviewState: "approved" }],
    { v2id: bankRowsFromJson(readBankJson()) });
  const snapshot = await buildBaselineSnapshotFromDb(db, { learnerId, gradeBand, selectionVersion: "discovery-v1" });
  assert.ok(snapshot);

  const high = replay(snapshot, "correct");
  const low = replay(snapshot, "wrong");
  const split = replay(snapshot, "math-only");
  const alternating = replay(snapshot, "alternating");
  for (const key of sections) {
    assert.equal(high.ids[key][0], low.ids[key][0]);
    assert.notDeepEqual(high.ids[key], low.ids[key]);
    assert.ok(high.sections[key]!.run!.theta > low.sections[key]!.run!.theta);
    assert.deepEqual(split.ids[key], key === "math" ? high.ids[key] : low.ids[key]);
  }
  for (const result of [high, low, split, alternating]) {
    for (const row of result.academic) assert.equal(row.state, "provisional");
  }

  for (const pattern of ["skip", "barrier"] as const) {
    const result = replay(snapshot, pattern);
    for (const row of result.academic) {
      assert.equal(row.itemsIndependent, 0);
      assert.equal(row.state, pattern === "skip" ? "insufficient" : "inaccessible");
    }
    for (const key of sections) assert.equal(result.sections[key]!.run!.theta, 0);
  }
});
