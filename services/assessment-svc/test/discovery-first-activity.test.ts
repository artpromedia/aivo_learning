import assert from "node:assert/strict";
import { test } from "node:test";
import { buildBaselineSnapshotFromDb, clearBankCacheForTest } from "../src/services/assessment-bank-db.js";
import { makeSnapshot, type BankSnapshot } from "../src/services/baseline-bank.js";
import { hydrateServerSession, serializeServerSession, startServerSession, submitServerResponse,
  resumeServerSession } from "../src/services/baseline-session.js";
import { startDiscoveryBundle, resumeDiscoveryBundle, submitDiscoveryResponse } from "../src/services/baseline-discovery-session.js";
import { DISCOVERY_COVERAGE_BLUEPRINT_V1 as bp } from "../src/services/discovery-coverage-blueprint.js";
import { planFirstActivities, type FirstActivityByDomain } from "../src/services/discovery-first-activity.js";
import { issueNextDiscoveryActivity, scoreDiscoveryResponse } from "../src/services/discovery-studio-engine.js";
import { decidePlacementLanguage } from "../src/services/placement-language.js";
import { bankRowsFromJson, fakeBankDb, readBankJson } from "./helpers/bank-json-db.js";

const learnerId = "synthetic-discovery-a";
async function fixture(legacy = false) {
  clearBankCacheForTest();
  const { db } = fakeBankDb([{ id: "v2id", version: "v2.0.0", reviewState: "approved" }],
    { v2id: bankRowsFromJson(readBankJson()) });
  const snapshot = await buildBaselineSnapshotFromDb(db, {
    learnerId, gradeBand: "7", selectionVersion: legacy ? undefined : "discovery-v1",
  });
  assert.ok(snapshot);
  return { db, snapshot };
}

function level(snapshot: BankSnapshot, id: string) {
  const item = snapshot.items.find(i => i.baseline.id === id);
  assert.ok(item);
  return Number(item.baseline.gradeBand ?? item.openingGradeBand);
}

test("measurement takes precedence and only unanimous directions move the first activity one level", () => {
  for (const [reports, target] of [
    [[], 5], [[0, 4], 4], [[6, 12], 6], [[12], 6], [[4, 6], 5], [[5, 6], 5], [[2, NaN], 5], [[-2], 5],
  ] as const) {
    const plan = planFirstActivities({ math: { enrolledLevel: 9, measuredLevel: 5, reports } });
    assert.equal(plan?.math.source, "measurement");
    assert.equal(plan?.math.target, target);
  }
  assert.equal(planFirstActivities({ math: { enrolledLevel: 7, reports: [] } })?.math.target, 7);
  assert.equal(planFirstActivities({ math: { enrolledLevel: 22, reports: [8] } }), undefined);
});

test("a different report affects only its subject and the pinned plan survives a save before later sections", async () => {
  const { snapshot } = await fixture();
  const play = (reports: number[]) => {
    const evidence: FirstActivityByDomain = {
      math: { enrolledLevel: 7, reports },
      reading: { enrolledLevel: 7, measuredLevel: 6, reports: [2, 4] },
      writing: { enrolledLevel: 7, reports: [9, 10] },
    };
    let round = startDiscoveryBundle({ snapshot, bp, firstActivityByDomain: evidence, exposureSeed: learnerId });
    evidence.reading.reports = [12];
    const opened: Record<string, number> = {};
    const ids: Record<string, string[]> = {};
    for (let n = 0; !round.done; n++) {
      assert.ok(n < 150 && round.item);
      const { discovery, bankRef, itemsAnswered } = JSON.parse(JSON.stringify(round));
      const saved = resumeDiscoveryBundle({ discovery, bankRef, itemsAnswered, snapshot });
      assert.deepEqual(saved.item, round.item);
      const servedActivityId = round.item.servedActivityId;
      const item = snapshot.items.find(i => i.baseline.id === servedActivityId);
      assert.ok(item?.section);
      if (!(item.section in opened)) {
        opened[item.section] = level(snapshot, servedActivityId);
        assert.equal(round.run.theta, 0);
        assert.equal(round.run.infoSum, 0);
        assert.equal(round.run.administered.length, 0);
      }
      (ids[item.section] ??= []).push(servedActivityId);
      const next = submitDiscoveryResponse({
        discovery, bankRef, itemsAnswered, snapshot, bp, servedActivityId, response: item.answerKey,
        supported: !!round.item.support,
      });
      assert.ok(next.ok);
      round = next;
    }
    return { opened, ids };
  };
  const neutral = play([]);
  const adjusted = play([2]);
  const conflict = play([2, 9]);
  assert.deepEqual(neutral, conflict);
  assert.equal(neutral.opened.math, 7);
  assert.equal(adjusted.opened.math, 6);
  assert.equal(adjusted.opened["ela.reading"], 5);
  assert.equal(adjusted.opened["ela.writing"], 8);
  for (const other of ["ela.reading", "ela.writing", "sel"]) assert.deepEqual(adjusted.ids[other], neutral.ids[other]);
});

test("a skipped opener is consumed, subsequent choice and scoring ignore the plan, legacy sessions stay unplanned", async () => {
  const { snapshot: source } = await fixture(true);
  const snapshot = makeSnapshot({ ...source, items: source.items.filter(i => i.baseline.subjectId === "math") });
  const args = { snapshot, priorTheta: 0.25, exposureSeed: learnerId };
  const legacy = startServerSession(args);
  assert.equal("firstActivities" in serializeServerSession(legacy.session).run, false);
  const planned = startServerSession({ ...args, firstActivityByDomain: { math: { enrolledLevel: 7, reports: [2] } } });
  assert.ok(planned.item);
  assert.equal(level(snapshot, planned.item.servedActivityId), 6);
  const persisted = serializeServerSession(planned.session);
  const session = hydrateServerSession(structuredClone(persisted));
  assert.deepEqual(resumeServerSession({ snapshot, session }).item, planned.item);
  assert.deepEqual(session.run.state, legacy.session.run.state);
  for (const skipped of [false, true]) {
    const servedActivityId = planned.item.servedActivityId;
    const response = snapshot.items.find(i => i.baseline.id === servedActivityId)!.answerKey;
    const next = submitServerResponse({ session, snapshot, servedActivityId, response, skipped });
    const noPlan = hydrateServerSession({ ...persisted, run: { ...persisted.run, firstActivities: undefined } });
    const control = submitServerResponse({ session: noPlan, snapshot, servedActivityId, response, skipped });
    assert.ok(next.ok && control.ok);
    assert.deepEqual(next.item, control.item);
    assert.deepEqual(next.session.run.state, control.session.run.state);
    if (skipped) assert.equal(next.theta, 0.25);
  }
});

test("studio keeps the same measured responses with AAC and never exposes report values in an activity", async () => {
  const { db, snapshot } = await fixture();
  const placementLanguage = decidePlacementLanguage({ snapshot, requested: { locale: "en", source: null } });
  const request = { tenantId: "synthetic-tenant", learnerId, enrolledGrade: "7",
    activityId: "00000000-0000-4000-8000-000000000001", history: [] };
  const run = async (supports: ("aac")[]) => {
    const supportContext = { placementLanguage, supports,
      firstActivityByDomain: { math: { enrolledLevel: 7, reports: [2] } } };
    const first = await issueNextDiscoveryActivity(db, { ...request, supportContext });
    assert.ok(first?.privateRubric);
    assert.equal(first.gradeBand, "6");
    assert.doesNotMatch(JSON.stringify(first.activity), /firstActivities|firstActivityByDomain|reports|anchorLevel/);
    const score = scoreDiscoveryResponse(first, first.privateRubric.expected);
    const next = await issueNextDiscoveryActivity(db, {
      ...request, supportContext, history: [{ issue: first, score }], activityId: "00000000-0000-4000-8000-000000000002",
    });
    assert.ok(next);
    return { first: first.bankItemId, next: next.bankItemId, score, theta: next.cursor.discovery.sections.math?.run?.theta };
  };
  assert.deepEqual(await run(["aac"]), await run([]));
});

test("a missing enrolled grade uses the nearest available math grade regardless of reports", async () => {
  const { snapshot: source } = await fixture();
  const snapshot = makeSnapshot({ ...source, items: source.items.filter(item =>
    item.section === "math" && ["5", "6"].includes(item.baseline.gradeBand ?? "")) });
  for (const reports of [[], [5], [8]]) {
    const run = startDiscoveryBundle({
      snapshot, bp, exposureSeed: learnerId, firstActivityByDomain: { math: { enrolledLevel: 7, reports } },
    });
    assert.ok(run.item);
    assert.equal(level(snapshot, run.item.servedActivityId), 6);
  }
});

test("an absent adjacent level never widens the frozen bank or moves a subject two grades", async () => {
  const { snapshot: source } = await fixture();
  const snapshot = makeSnapshot({ ...source, items: source.items.filter(item =>
    item.section === "math" && ["5", "7"].includes(item.baseline.gradeBand ?? "")) });
  const start = (reports: number[]) => startServerSession({
    snapshot, exposureSeed: learnerId, firstActivityByDomain: { math: { enrolledLevel: 7, reports } },
  });
  const neutral = start([]);
  assert.ok(neutral.item);
  assert.equal(level(snapshot, neutral.item.servedActivityId), 7);
  assert.deepEqual(start([1, 2]).item, neutral.item);
});
