/**
 * check-model-program-truth.test.mjs — P10 review: realTrainingProven is
 * decided by records OUTSIDE MODEL_PROGRAM_TRUTH.json. Flipping the result
 * and all six of its gates to PASS in the truth file used to pass the gate
 * (`PASS: total=0`); it must fail, and citing the committed records (the
 * CC-02 summary that decided BLOCKED_REAL_ENV, the stock serving scorecard,
 * the local 0.2.2 package) must be a contradiction, never a proof.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  TRAINING_PROOF_KEYS,
  checkFourResults,
  checkRealTrainingProof,
  collectFourResultFacts,
  collectTrainingFacts,
  runSelfTest,
  syntheticTrainingProof,
} from "../check-model-program-truth.mjs";

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "check-model-program-truth.mjs");
const ROOT = path.resolve(path.dirname(SCRIPT), "..", "..");
const TRUTH = path.join(ROOT, "docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json");
const codes = (findings) => [...new Set(findings.map((f) => f.code))].sort();

function committedTruth() {
  return JSON.parse(fs.readFileSync(TRUTH, "utf8"));
}

/** The reviewer's mutation: realTrainingProven and every one of its gates PASS. */
function flippedTraining(truth = committedTruth()) {
  const result = truth.runpodExecutionPathStatus.realTrainingProven;
  result.status = "PASS";
  for (const gate of result.gates) gate.status = "PASS";
  return truth;
}

function runGate(t, truth) {
  const dir = fs.mkdtempSync(path.join(tmpdir(), "truth-gate-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "truth.json");
  fs.writeFileSync(file, JSON.stringify(truth, null, 2));
  return spawnSync(process.execPath, [SCRIPT, "--truth", file], { encoding: "utf8" });
}

test("the self-test plants every realTrainingProven proof failure", () => {
  const self = runSelfTest();
  assert.deepEqual(self.problems, []);
  const planted = self.detail.join("\n");
  assert.match(planted, /training-pass-with-gates-flipped-but-no-proof: TRUTH-TRAINING-PROOF-MISSING/);
  assert.match(planted, /training-proof-receipt-signed-under-retired-v1: TRUTH-TRAINING-PROOF-CONTRADICTION/);
  assert.match(planted, /training-proof-control: control clean/);
});

test("the committed truth file passes the gate (realTrainingProven stays BLOCKED_REAL_ENV)", (t) => {
  const truth = committedTruth();
  assert.equal(truth.runpodExecutionPathStatus.realTrainingProven.status, "BLOCKED_REAL_ENV");
  assert.deepEqual(checkRealTrainingProof(truth, collectTrainingFacts()), []);
  const run = runGate(t, truth);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /PASS: total=0/);
});

test("flipping realTrainingProven and all its gates to PASS fails the gate (it passed before P10 review)", (t) => {
  const flipped = flippedTraining();
  // its own gates read PASS and no register hold blocks it: the in-file checks are silent
  assert.deepEqual(
    checkFourResults(flipped, collectFourResultFacts()).filter((f) => f.evidence.includes("realTrainingProven")),
    [],
  );
  const findings = checkRealTrainingProof(flipped, collectTrainingFacts());
  assert.deepEqual(codes(findings), ["TRUTH-TRAINING-PROOF-MISSING"]);
  const run = runGate(t, flipped);
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stdout, /TRUTH-TRAINING-PROOF-MISSING: realTrainingProven reads PASS but cites no proof/);
});

test("citing the committed records as the proof is a contradiction, not a PASS", (t) => {
  const flipped = flippedTraining();
  flipped.runpodExecutionPathStatus.realTrainingProven.proof = {
    // the CC-02 summary decided BLOCKED_REAL_ENV (dry-run / smoke / recovery HOLD)
    podQualification: "docs/aivo-model-program/evidence/cc-02/qualification-summary.json",
    // the release package is local (store.authoritative false), not a materialization
    materialization: "ml/distill/releases/aivo-educore-sft-distill-0.2.2/release-receipt.json",
    // a STOCK serving scorecard on the same suite is not the candidate's evaluation
    scorecard: "ml/approvals/qwen3.5-35b-a3b-fp8/evidence/edu-eval-serving-h100/sc-aivo-tutor-edu-eval-serving-0001.json",
    // the release receipt is not an adapter-run receipt
    adapterRunReceipt: "ml/distill/releases/aivo-educore-sft-distill-0.2.2/release-receipt.json",
    candidateRemoteVerification: "docs/aivo-model-program/deployable-hold-register.json",
    costEvidence: "infra/k8s/model-serving/supply-chain-record.json",
    p09Verification: "ml/approvals/signing-policy.json",
  };
  const findings = checkRealTrainingProof(flipped, collectTrainingFacts());
  assert.deepEqual(codes(findings), ["TRUTH-TRAINING-PROOF-CONTRADICTION"]);
  const cited = new Set(findings.map((f) => f.evidence));
  for (const key of TRAINING_PROOF_KEYS) {
    assert.ok(cited.has(flipped.runpodExecutionPathStatus.realTrainingProven.proof[key]), `${key} was accepted`);
  }
  const messages = findings.map((f) => f.message).join("\n");
  assert.match(messages, /pod qualification decision BLOCKED_REAL_ENV/);
  assert.match(messages, /not the remotely verified candidate bundle/);
  const run = runGate(t, flipped);
  assert.equal(run.status, 1);
  assert.match(run.stdout, /TRUTH-TRAINING-PROOF-CONTRADICTION/);
});

test("a proof path outside the repository or dangling is missing, never read", () => {
  const { truth, facts } = syntheticTrainingProof();
  const real = collectTrainingFacts();
  truth.runpodExecutionPathStatus.realTrainingProven.proof.p09Verification = "../../etc/passwd";
  const findings = checkRealTrainingProof(truth, { ...facts, readJson: (rel) => (rel.startsWith("x/") ? facts.readJson(rel) : real.readJson(rel)) });
  assert.deepEqual(codes(findings), ["TRUTH-TRAINING-PROOF-MISSING"]);
  assert.match(findings[0].message, /proof\.p09Verification/);
});

test("a complete, consistent proof set is accepted (the detector is not always-fail)", () => {
  const { truth, facts } = syntheticTrainingProof();
  assert.deepEqual(checkRealTrainingProof(truth, facts), []);
});
