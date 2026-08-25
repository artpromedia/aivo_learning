/**
 * WS4 psychometric-contract guards.
 *
 * A wholly-generated item has no calibrated blueprint, so it must never be
 * served for scored measurement and must never move theta. These tests pin
 * the three layers of that guarantee:
 *
 *   1. governance — evaluateScoredPoolPersonalization refuses pool
 *      generation in production-like environments unconditionally, and in
 *      dev/test without the explicit opt-in env;
 *   2. bank layer — bankBaselineItems structurally excludes uncalibrated
 *      items, so the adaptive engine can neither select nor count them;
 *   3. session layer — a run over a snapshot that HOLDS uncalibrated items
 *      serves and scores only calibrated members, and theta walks only on
 *      their responses.
 *
 * Plus the honest-label rule: a generated snapshot item prepared for serving
 * is recorded llm_generated (scoredEligible=false), never reviewed_bank.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  evaluateScoredPoolPersonalization,
  UNCALIBRATED_POOL_ENV,
} from "../src/services/baseline-item-mode.js";
import {
  bankBaselineItems,
  makeSnapshot,
  uncalibratedItemCount,
  type ScoredBankItem,
} from "../src/services/baseline-bank.js";
import { mapGeneratedToScored } from "../src/services/baseline-personalizer.js";
import { startServerSession, submitServerResponse } from "../src/services/baseline-session.js";
import { prepareItemServing } from "../src/services/baseline-item-presenter.js";

function calibratedItem(id: string, subject: string, difficulty: number): ScoredBankItem {
  return {
    baseline: {
      id,
      skillId: `${subject}-skill`,
      difficulty,
      discrimination: 1,
      modalities: ["visual"],
      lightReading: true,
      subjectId: subject,
    },
    prompt: `Prompt ${id}`,
    choices: [
      { id: "a", label: "A" },
      { id: "b", label: "B" },
      { id: "c", label: "C" },
    ],
    surface: "multiple_choice",
    answerKey: "a",
    calibrationVersion: "authored@bank-test",
  };
}

function uncalibratedItem(id: string, subject: string): ScoredBankItem {
  return mapGeneratedToScored(
    {
      id,
      subject,
      questionText: `Generated ${id}`,
      options: [
        { value: "a", label: "A" },
        { value: "b", label: "B" },
      ],
      correctAnswer: "a",
    },
    "3",
  );
}

test("governance: pool generation is impossible in production-like envs", () => {
  for (const env of [{ NODE_ENV: "production" }, { NODE_ENV: "staging" }, { ENV: "production" }]) {
    const withOptIn = { ...env, [UNCALIBRATED_POOL_ENV]: "true" };
    const decision = evaluateScoredPoolPersonalization(true, withOptIn);
    assert.equal(decision.permitted, false);
    assert.equal(decision.reason, "uncalibrated_pool_forbidden_in_production");
  }
});

test("governance: dev/test requires the explicit opt-in env", () => {
  const noOptIn = evaluateScoredPoolPersonalization(true, { NODE_ENV: "test" });
  assert.equal(noOptIn.permitted, false);
  assert.equal(noOptIn.reason, "uncalibrated_pool_not_enabled");

  const flagOff = evaluateScoredPoolPersonalization(false, {
    NODE_ENV: "test",
    [UNCALIBRATED_POOL_ENV]: "true",
  });
  assert.equal(flagOff.permitted, false);
  assert.equal(flagOff.reason, "flag_off");

  const permitted = evaluateScoredPoolPersonalization(true, {
    NODE_ENV: "test",
    [UNCALIBRATED_POOL_ENV]: "true",
  });
  assert.equal(permitted.permitted, true);
  assert.equal(permitted.reason, "enabled_dev_only");
});

test("bank layer: uncalibrated items are excluded from the theta bank", () => {
  const items = [
    calibratedItem("bank-1", "math", -0.2),
    calibratedItem("bank-2", "math", 0.3),
    uncalibratedItem("g1", "math"),
    uncalibratedItem("g2", "math"),
  ];
  const snapshot = makeSnapshot({ bankId: "test", bankVersion: "1", items });
  const bank = bankBaselineItems(snapshot);
  assert.equal(bank.length, 2);
  assert.ok(bank.every((b) => !b.id.startsWith("ai-")));
  assert.equal(uncalibratedItemCount(snapshot), 2);
});

test("mapGeneratedToScored marks every generated item uncalibrated with no calibration version", () => {
  const item = uncalibratedItem("q9", "ela");
  assert.equal(item.uncalibrated, true);
  assert.equal(item.calibrationVersion, null);
  assert.ok(item.baseline.id.startsWith("ai-"));
});

test("session layer: a mixed snapshot serves only calibrated items and theta walks only on them", () => {
  const items = [
    calibratedItem("bank-1", "math", -0.4),
    calibratedItem("bank-2", "math", 0.0),
    calibratedItem("bank-3", "math", 0.4),
    uncalibratedItem("g1", "math"),
    uncalibratedItem("g2", "math"),
    uncalibratedItem("g3", "math"),
  ];
  const snapshot = makeSnapshot({ bankId: "test", bankVersion: "1", items });
  let { session, item, done } = startServerSession({ snapshot });
  const servedIds: string[] = [];
  let guard = 0;
  while (!done && item && guard < 20) {
    guard += 1;
    servedIds.push(item.servedActivityId);
    const outcome = submitServerResponse({
      session,
      snapshot,
      servedActivityId: item.servedActivityId,
      response: "a",
      responseTimeMs: 900,
      supported: session.run.phase === "supported_retest",
    });
    assert.ok(outcome.ok, `respond rejected: ${(outcome as any).reason}`);
    if (!outcome.ok) break;
    session = outcome.session;
    item = outcome.item;
    done = outcome.done;
  }
  assert.ok(servedIds.length > 0, "the run served items");
  for (const id of servedIds) {
    assert.ok(!id.startsWith("ai-"), `uncalibrated item served: ${id}`);
  }
  // Theta evidence = administered records; none may reference an ai-* item.
  for (const rec of session.run.state.administered as Array<{ itemId: string }>) {
    assert.ok(!rec.itemId.startsWith("ai-"), `uncalibrated item in theta evidence: ${rec.itemId}`);
  }
});

test("honest label: preparing a generated snapshot item records llm_generated, never reviewed_bank", async () => {
  const generated = uncalibratedItem("g7", "math");
  const snapshot = makeSnapshot({
    bankId: "baseline-llm-personalized",
    bankVersion: "legacy",
    items: [generated, calibratedItem("bank-1", "math", 0)],
  });
  const serving = await prepareItemServing(null, {
    mode: "reviewed_bank",
    learner: { id: "learner-1" },
    snapshot,
    item: generated,
    renderItem: {
      servedActivityId: generated.baseline.id,
      prompt: generated.prompt,
      choices: generated.choices,
      surface: generated.surface,
      modalities: ["visual"],
      lightReading: true,
    },
  });
  assert.equal(serving.sourceMode, "llm_generated");
  assert.equal(serving.fallbackReason, "uncalibrated_pool_item");
  assert.equal(serving.scoredEligible, false);
  assert.equal(serving.calibrationVersion, null);

  const bankItem = calibratedItem("bank-9", "math", 0.1);
  const bankServing = await prepareItemServing(null, {
    mode: "reviewed_bank",
    learner: { id: "learner-1" },
    snapshot: makeSnapshot({ bankId: "baseline-core", bankVersion: "1", items: [bankItem] }),
    item: bankItem,
    renderItem: {
      servedActivityId: bankItem.baseline.id,
      prompt: bankItem.prompt,
      choices: bankItem.choices,
      surface: bankItem.surface,
      modalities: ["visual"],
      lightReading: true,
    },
  });
  assert.equal(bankServing.sourceMode, "reviewed_bank");
  assert.equal(bankServing.scoredEligible, true);
  assert.equal(bankServing.calibrationVersion, "authored@bank-test");
});

test("legacy snapshots (no flags) hash identically — pinned sessions stay resumable", () => {
  const legacyItems = [calibratedItem("bank-1", "math", 0)].map((it) => {
    const { uncalibrated, calibrationVersion, ...rest } = it as Record<string, unknown>;
    return rest as unknown as ScoredBankItem;
  });
  const legacy = makeSnapshot({ bankId: "b", bankVersion: "1", items: legacyItems });
  const flagged = makeSnapshot({
    bankId: "b",
    bankVersion: "1",
    items: [{ ...calibratedItem("bank-1", "math", 0), uncalibrated: undefined }],
  });
  assert.equal(legacy.itemPoolSnapshotHash, flagged.itemPoolSnapshotHash);
});
