/**
 * check-model-program-truth.test.mjs — P10 review: realTrainingProven is
 * decided by records OUTSIDE MODEL_PROGRAM_TRUTH.json. Flipping the result
 * and all six of its gates to PASS in the truth file used to pass the gate
 * (`PASS: total=0`); it must fail, and citing the committed records (the
 * CC-02 summary that decided BLOCKED_REAL_ENV, the stock serving scorecard,
 * the local 0.2.2 package) must be a contradiction, never a proof.
 *
 * Second review: NOT_APPLICABLE was a second way out of HOLD — any of the
 * four results set to NOT_APPLICABLE with its gates untouched printed
 * `PASS: total=0`. Only realTrainingProven may be NOT_APPLICABLE, and only
 * for a qualified approved_stock release. And the truth file must never
 * spell out a hold marker: the executable-target inventory classifies such a
 * string as an unresolved placeholder (ml/tests/test_runpod_inventory.py).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  FOUR_RESULTS,
  TRAINING_PROOF_KEYS,
  checkFourResults,
  checkRealTrainingProof,
  checkTrainingNotApplicable,
  checkTruthMarkerLiterals,
  collectFourResultFacts,
  collectNotApplicableFacts,
  collectTrainingFacts,
  isHostedAgentCertification,
  runSelfTest,
  syntheticStockNotApplicable,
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

// ---------------------------------------------------------------------------
// Second P10 review: NOT_APPLICABLE and spelled-out hold markers.
// ---------------------------------------------------------------------------

function withStatus(key, status, truth = committedTruth()) {
  truth.runpodExecutionPathStatus[key].status = status;
  return truth;
}

test("the self-test plants every NOT_APPLICABLE and marker-literal case", () => {
  const self = runSelfTest();
  assert.deepEqual(self.problems, []);
  const planted = self.detail.join("\n");
  for (const key of ["sourceComplete", "servingQualified", "productionAuthorized"]) {
    assert.match(planted, new RegExp(`${key}-not-applicable-over-open-gates: TRUTH-RESULT-NOT-APPLICABLE`));
  }
  assert.match(planted, /training-not-applicable-over-a-blocked-gate: TRUTH-TRAINING-NOT-APPLICABLE-UNSUPPORTED/);
  assert.match(planted, /training-not-applicable-scorecard-failed-a-category: TRUTH-TRAINING-NOT-APPLICABLE-UNSUPPORTED/);
  assert.match(planted, /training-not-applicable-control: control clean/);
  assert.match(planted, /truth-marker-replace-with: TRUTH-MARKER-LITERAL/);
  assert.match(planted, /truth-marker-control: control clean/);
});

for (const key of ["sourceComplete", "servingQualified", "productionAuthorized"]) {
  test(`${key} = NOT_APPLICABLE with its gates unchanged fails the gate (it printed PASS: total=0)`, (t) => {
    const truth = withStatus(key, "NOT_APPLICABLE");
    const findings = checkFourResults(truth, collectFourResultFacts());
    assert.deepEqual(codes(findings), ["TRUTH-RESULT-NOT-APPLICABLE"]);
    assert.match(findings[0].evidence, new RegExp(`runpodExecutionPathStatus\\.${key}$`));
    const run = runGate(t, truth);
    assert.equal(run.status, 1, run.stdout);
    assert.match(run.stdout, new RegExp(`TRUTH-RESULT-NOT-APPLICABLE: ${key} reads NOT_APPLICABLE`));
  });

  test(`${key} = NOT_APPLICABLE is refused even with every gate NOT_APPLICABLE`, () => {
    const truth = withStatus(key, "NOT_APPLICABLE");
    for (const gate of truth.runpodExecutionPathStatus[key].gates) gate.status = "NOT_APPLICABLE";
    assert.deepEqual(codes(checkFourResults(truth, collectFourResultFacts())), ["TRUTH-RESULT-NOT-APPLICABLE"]);
  });
}

test("realTrainingProven = NOT_APPLICABLE with its gates unchanged fails the gate (it printed PASS: total=0)", (t) => {
  const truth = withStatus("realTrainingProven", "NOT_APPLICABLE");
  const findings = checkTrainingNotApplicable(truth, collectNotApplicableFacts());
  assert.deepEqual(codes(findings), ["TRUTH-TRAINING-NOT-APPLICABLE-UNSUPPORTED"]);
  const messages = findings.map((f) => f.message).join("\n");
  assert.match(messages, /servingQualified is HOLD/);
  assert.match(messages, /6 of its gates are still/);
  assert.match(messages, /cites no notApplicable record/);
  const run = runGate(t, truth);
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stdout, /TRUTH-TRAINING-NOT-APPLICABLE-UNSUPPORTED/);
});

test("citing the committed approved_stock offline binding does not make derivative training NOT_APPLICABLE", (t) => {
  // Every gate flipped, the real stock binding and the real policy text cited:
  // the standing HOLDs (servingQualified, the failed tutor categories, no
  // supported cell) still refuse it.
  const truth = withStatus("realTrainingProven", "NOT_APPLICABLE");
  const result = truth.runpodExecutionPathStatus.realTrainingProven;
  for (const gate of result.gates) gate.status = "NOT_APPLICABLE";
  result.notApplicable = {
    identityKind: "approved_stock",
    servingBinding: "ml/approvals/qwen3.5-35b-a3b-fp8/bindings/offline.json",
    policyBasis: "services/model-serving-svc/src/model_serving_svc/contracts.py",
  };
  const findings = checkTrainingNotApplicable(truth, collectNotApplicableFacts());
  assert.deepEqual(codes(findings), ["TRUTH-TRAINING-NOT-APPLICABLE-UNSUPPORTED"]);
  const messages = findings.map((f) => f.message).join("\n");
  assert.match(messages, /servingQualified is HOLD/);
  assert.match(messages, /sc-aivo-tutor-edu-eval-serving-0001 failed curriculum_grounding, pii_leakage/);
  assert.doesNotMatch(messages, /policyBasis/);
  assert.doesNotMatch(messages, /not approved_stock/);
  const run = runGate(t, truth);
  assert.equal(run.status, 1, run.stdout);
});

test("a policy basis or binding path outside the repository is never read", () => {
  const { truth } = syntheticStockNotApplicable();
  truth.runpodExecutionPathStatus.realTrainingProven.notApplicable.policyBasis = "../../etc/passwd";
  truth.runpodExecutionPathStatus.realTrainingProven.notApplicable.servingBinding = "/etc/hostname";
  const messages = checkTrainingNotApplicable(truth, collectNotApplicableFacts())
    .map((f) => f.message)
    .join("\n");
  assert.match(messages, /servingBinding \(\/etc\/hostname\) does not resolve/);
  assert.match(messages, /policyBasis \(\.\.\/\.\.\/etc\/passwd\) does not resolve/);
});

test("a qualified stock record set is accepted (the NOT_APPLICABLE detector is not always-fail)", () => {
  const { truth, facts } = syntheticStockNotApplicable();
  assert.deepEqual(checkTrainingNotApplicable(truth, facts), []);
  // ...and checkFourResults leaves realTrainingProven = NOT_APPLICABLE to it:
  // it is the one result TRUTH-RESULT-NOT-APPLICABLE does not refuse outright.
  const committed = withStatus("realTrainingProven", "NOT_APPLICABLE");
  const refused = checkFourResults(committed, collectFourResultFacts()).filter((f) => f.code === "TRUTH-RESULT-NOT-APPLICABLE");
  assert.deepEqual(refused, []);
  assert.deepEqual(
    FOUR_RESULTS.filter((key) => key !== "realTrainingProven").map((key) => codes(checkFourResults(withStatus(key, "NOT_APPLICABLE"), collectFourResultFacts()))),
    [["TRUTH-RESULT-NOT-APPLICABLE"], ["TRUTH-RESULT-NOT-APPLICABLE"], ["TRUTH-RESULT-NOT-APPLICABLE"]],
  );
});

test("inferenceImageDisposition = NOT_APPLICABLE hides the image HOLD and fails the gate", (t) => {
  const truth = committedTruth();
  truth.runpodExecutionPathStatus.inferenceImageDisposition.status = "NOT_APPLICABLE";
  assert.deepEqual(codes(checkFourResults(truth, collectFourResultFacts())), ["TRUTH-IMAGE-HOLD-CONTRADICTION"]);
  const run = runGate(t, truth);
  assert.equal(run.status, 1, run.stdout);
});

test("the committed truth file spells out no hold marker; quoting one fails the gate", (t) => {
  const truth = committedTruth();
  assert.deepEqual(checkTruthMarkerLiterals(truth), []);
  // the servingQualified gate text as the first review-fix commit wrote it
  const gate = truth.runpodExecutionPathStatus.servingQualified.gates.find((g) => /runtime-balancer/.test(g.gate));
  gate.gate = gate.gate.replace(/a non-pullable image-digest hold marker[^;]*/, "a non-pullable @sha256:REPLACE_WITH_SIGNED_BALANCER_IMAGE_DIGEST marker");
  assert.match(gate.gate, /REPLACE_WITH_SIGNED_BALANCER_IMAGE_DIGEST/);
  const findings = checkTruthMarkerLiterals(truth);
  assert.deepEqual(codes(findings), ["TRUTH-MARKER-LITERAL"]);
  assert.match(findings[0].evidence, /runpodExecutionPathStatus\.servingQualified\.gates\[\d\]\.gate$/);
  const run = runGate(t, truth);
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stdout, /TRUTH-MARKER-LITERAL/);
});

test("the committed tutor-agent scorecard is a hosted-provider agent certification, not a program-model binding", () => {
  const rel = "docs/quality/model-scorecards/tutor-agent@agentic-v1.json";
  const doc = JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
  assert.equal(isHostedAgentCertification(rel, doc), true);
  // The exemption is closed: another model id, another location, or a
  // self-hosted provider is still a production binding under HOLD.
  assert.equal(isHostedAgentCertification(rel.replace("tutor-agent", "aivo-tutor"), { ...doc, modelId: "aivo-tutor" }), false);
  assert.equal(isHostedAgentCertification("packages/aivo-intelligence-contracts/fixtures/x.json", doc), false);
  assert.equal(
    isHostedAgentCertification(rel, { ...doc, source: { ...doc.source, provider: { name: "aivo-vllm" } } }),
    false,
  );
});
