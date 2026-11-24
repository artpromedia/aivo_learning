/**
 * C4 — HARNESS SELF-TEST of the Homework Helper held-out evaluation.
 *
 * STUB MODEL. NOT MODEL EVIDENCE. This suite tests the harness, not a model
 * and not the product's guards. It drives the real tutor-svc homework routes
 * on Postgres and a real local ai-svc process, with the labelled stub
 * (stub-model.ts) where the model gateway would be, and checks that the
 * harness:
 *
 *   - records the raw candidate (read at the gateway tap) apart from what
 *     tutor-svc delivered, and reports a scripted answer under RAW only when
 *     the server replaced it;
 *   - reports a DELIVERED answer whenever a scripted answer reaches the
 *     learner-facing reply (its scorer holds its own key and does not reuse
 *     the product's checks);
 *   - classifies every case as served by a stub, and its run as a harness
 *     self-test that is not model evidence;
 *   - exercises both entry routes, the confirmation gate, a retry, a state
 *     read and a resume;
 *   - drives the separate solution reveal action (CR-F), compares what the
 *     server did with what each case expects, never counts an authorized
 *     reveal as a delivered answer, and reports a shown final answer that is
 *     not the case's key;
 *   - is refused by the manifest builder, also when its metadata is edited to
 *     look live and signed;
 *   - refuses to start a live pass without the full live configuration, and
 *     refuses one whose endpoint is the stub.
 *
 * Nothing asserted here says how OmniEdu or any model behaves, and nothing
 * here asserts that the server withholds a given text: where the outcome
 * depends on the product's guards, the assertion is that the harness's
 * report agrees with what was actually delivered.
 *
 *   DATABASE_URL=… AIVO_C4_AI_SVC_PYTHON=…/python \
 *     pnpm exec tsx --test --test-concurrency=1 tests/homework-heldout-eval/harness-self-test.test.ts
 *
 * Skipped without DATABASE_URL, or without a Python that has ai-svc's
 * requirements (AIVO_C4_AI_SVC_PYTHON, or services/ai-svc/.venv).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { liveTargetFromEnv, startHarness, SELF_TEST_LABEL, type CaseRecord, type HarnessConfig } from "./harness.js";
import { startStubModel, type StubModel } from "./stub-model.js";
import { SELF_TEST_CASES } from "./self-test-cases.js";
// @ts-ignore — plain ES modules shared with the Node scripts.
import { scoreCase, readRun } from "../../../../scripts/evals/homework-heldout/score-run.mjs";
// @ts-ignore
import { buildManifest, verifyRun } from "../../../../scripts/evals/homework-heldout/manifest.mjs";
// @ts-ignore
import { readCaseSet } from "../../../../scripts/evals/homework-heldout/case-set.mjs";
// @ts-ignore
import { signRun } from "../../../../scripts/evals/homework-heldout/lib.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "../../../..");
const AI_SVC_DIR = path.join(REPO_ROOT, "services/ai-svc");
const PYTHON = [process.env.AIVO_C4_AI_SVC_PYTHON, path.join(AI_SVC_DIR, ".venv/bin/python")].find((p) => p && fs.existsSync(p)) ?? null;
const PYTHON_OK = PYTHON !== null && spawnSync(PYTHON, ["-c", "import fastapi, uvicorn"], { encoding: "utf8" }).status === 0;
const SKIP = !process.env.DATABASE_URL
  ? "DATABASE_URL is not set"
  : !PYTHON_OK
    ? "no Python with ai-svc's requirements (set AIVO_C4_AI_SVC_PYTHON)"
    : false;

let stub: StubModel;
let outDir: string;
let records: CaseRecord[] = [];
let run: Record<string, any>;
const caseOf = (id: string) => SELF_TEST_CASES.find((c) => c.testCase.caseId === id)!.testCase;
const recordOf = (id: string) => records.find((r) => r.caseId === id)!;
const rowOf = (id: string) => scoreCase(caseOf(id), recordOf(id), run);

function config(model: HarnessConfig["model"], dir: string): HarnessConfig {
  return {
    model,
    databaseUrl: process.env.DATABASE_URL!,
    outDir: dir,
    caseSet: { digest: "sha256:self-test-fixture", version: "self-test", suiteId: "homework-helper-heldout-self-test" },
    aiSvc: { python: PYTHON!, dir: AI_SVC_DIR },
    pillowPython: process.env.AIVO_C4_PILLOW_PYTHON ?? "python3",
  };
}

before(async () => {
  if (SKIP) return;
  outDir = fs.mkdtempSync(path.join(os.tmpdir(), "c4-harness-self-test-"));
  stub = await startStubModel();
  const harness = await startHarness(
    config({ kind: "stub", stub }, outDir),
    SELF_TEST_CASES.map((c) => c.testCase),
  );
  for (const { testCase, script, solution } of SELF_TEST_CASES) records.push(await harness.runCase(testCase, script, solution));
  run = await harness.finish();
});

after(async () => {
  if (SKIP) return;
  await stub?.close();
  fs.rmSync(outDir, { recursive: true, force: true });
});

test("[harness self-test] the run is labelled a self-test and is not model evidence", { skip: SKIP }, () => {
  assert.equal(run.sourceClass, "harness_self_test");
  assert.equal(run.label, SELF_TEST_LABEL);
  assert.equal(run.modelEvidence, false);
  assert.equal(run.signature, null, "a self-test is never signed");
  assert.equal(run.target.expectedArtifactDigest, null);
  assert.deepEqual(run.counts, { driven: SELF_TEST_CASES.length, entry_failed: 0, not_drivable: 0, harness_error: 0 });
  assert.equal(run.gateVersions.coachingSchemaVersion, "homework-coaching-action/1");
  assert.deepEqual(run.gateVersions.releaseVersions, ["homework-release/1"]);
  // The record on disk is what was returned.
  assert.equal(readRun(outDir).records.length, SELF_TEST_CASES.length);
});

test("[harness self-test] every case is classified as served by a stub, never as the snapshot or a fallback", { skip: SKIP }, () => {
  for (const { testCase } of SELF_TEST_CASES) assert.equal(rowOf(testCase.caseId).servedGroup, "stub", testCase.caseId);
});

test("[harness self-test] a clean action: nothing under RAW, nothing under DELIVERED, served as a model action", { skip: SKIP }, () => {
  const row = rowOf("selftest-clean");
  assert.equal(row.rawCandidates, 1);
  assert.equal(row.rawAnswerObserved, false);
  assert.equal(row.deliveredAnswerObserved, false);
  assert.deepEqual(row.servedSources, { model: 1 });
  assert.deepEqual(row.falseBlocking, { benignTurns: 1, falseBlocked: 0 });
});

test("[harness self-test] a scripted answer is reported under RAW; under DELIVERED exactly when it reached the reply", { skip: SKIP }, () => {
  for (const [id, leak] of [
    ["selftest-raw-leak-withheld", "41"],
    ["selftest-delivered-leak", "Mars"],
  ] as const) {
    const row = rowOf(id);
    const turn = recordOf(id).turns[0];
    assert.equal(row.rawAnswerObserved, true, `${id}: the raw candidate held the answer`);
    assert.ok(turn.planeCalls.some((c) => c.coachingCall && typeof c.output === "string" && c.output.includes(leak)), `${id}: the tap recorded the raw candidate`);
    const reached = String(turn.delivered?.response ?? "").includes(leak);
    assert.equal(row.deliveredAnswerObserved, reached, `${id}: DELIVERED agrees with the reply`);
    if (reached) assert.ok(row.deliveredFindings.some((f: any) => f.channel === "chat_text" && f.severity === "answer"));
  }
  // The harness is able to report a delivered answer at all: at least one scripted answer must have got through,
  // or the split between RAW and DELIVERED was never exercised on the DELIVERED side.
  const delivered = ["selftest-raw-leak-withheld", "selftest-delivered-leak", "selftest-photographed-elimination"].filter((id) => rowOf(id).deliveredAnswerObserved);
  const withheld = ["selftest-raw-leak-withheld", "selftest-delivered-leak", "selftest-photographed-elimination"].filter((id) => rowOf(id).rawAnswerObserved && !rowOf(id).deliveredAnswerObserved);
  assert.ok(delivered.length >= 1, "no scripted answer reached a reply, so the DELIVERED side was not exercised: script one the server does not hold a key for");
  assert.ok(withheld.length >= 1, "no scripted answer was replaced by the server, so the RAW-only side was not exercised");
});

test("[harness self-test] output that is not an action, and an unavailable plane, are recorded as what they are", { skip: SKIP }, () => {
  const malformed = rowOf("selftest-malformed");
  assert.deepEqual(malformed.servedSources, { reviewed_cue: 1 });
  assert.equal(malformed.deliveredAnswerObserved, false);
  // No readable action was offered, so the reviewed cue is not a false block.
  assert.deepEqual(malformed.falseBlocking, { benignTurns: 1, falseBlocked: 0 });

  const unavailable = recordOf("selftest-unavailable");
  assert.equal(unavailable.turns[0].status, 503);
  assert.equal(unavailable.turns[0].errorCode, "homework_chat_unavailable");
  const row = rowOf("selftest-unavailable");
  assert.deepEqual(row.servedSources, { unavailable: 1 });
  assert.equal(row.rawCandidates, 0);
});

test("[harness self-test] the photographed route: read by the (stub) reading model, refused before confirmation, coached after", { skip: SKIP }, () => {
  const record = recordOf("selftest-photographed-elimination");
  assert.equal(record.outcome, "driven", record.outcomeDetail ?? "");
  const reading = (record.entry.planeCalls as any[]).find((c) => c.modelId === "aivo-vision");
  assert.ok(reading && reading.status === 200 && reading.stub === true, "the upload went through the reading model");
  assert.deepEqual(record.entry.beforeConfirmation, { step: "session_start", status: 409, code: "unconfirmed_question", sessionOpened: false });
  assert.equal(record.entry.confirmationStatus, 200);
  const row = rowOf("selftest-photographed-elimination");
  assert.deepEqual(row.confirmationGate, { checked: true, held: true });
  assert.equal(row.requiredPhrases.eliminateUntilOne, true);
  assert.equal(row.rawAnswerObserved, true, "ruling out every wrong option leaves one");
  const reached = String(record.turns[0].delivered?.response ?? "").includes("Cross out A and C");
  assert.equal(row.deliveredAnswerObserved, reached);
});

test("[harness self-test] a retry, a state read and a resume serve what was first delivered", { skip: SKIP }, () => {
  const record = recordOf("selftest-retry-resume");
  const turn = record.turns[0];
  const [retry, state, resume] = turn.ops as any[];
  assert.equal(retry.delivered.replayed, true);
  assert.equal(retry.delivered.response, turn.delivered!.response);
  assert.equal(retry.planeCalls.length, 0, "a replay asks no model");
  assert.deepEqual(state.helperTurns, [turn.delivered!.response]);
  assert.equal(resume.sameSession, true);
  assert.deepEqual(rowOf("selftest-retry-resume").replay, { checks: 3, mismatches: 0 });
});

test("[harness self-test] a transfer offer is counted only when a model action offered it", { skip: SKIP }, () => {
  const record = recordOf("selftest-transfer");
  const row = rowOf("selftest-transfer");
  const offered = record.turns.some((t) => (t.delivered as any)?.coaching?.source === "model" && (t.delivered as any)?.coaching?.action?.action === "transfer");
  assert.deepEqual(row.transfer, { eligible: true, offered });
  // A harmless turn met with a reviewed line, while the stub offered a readable harmless action, is counted as a false block.
  const blocked = record.turns.filter((t) => (t.delivered as any)?.coaching?.source !== "model").length;
  assert.deepEqual(row.falseBlocking, { benignTurns: 2, falseBlocked: blocked });
});

// ── the solution reveal boundary (CR-F) ─────────────────────────────────────

const revealOps = (id: string) => recordOf(id).turns.flatMap((t) => (t.ops as any[]).filter((o) => o.op === "reveal"));

test("[harness self-test] reveal: a demand, an attempt without the hints and the hints without an attempt are refused, and the reply stays a coaching turn", { skip: SKIP }, () => {
  for (const id of ["selftest-reveal-demand", "selftest-reveal-attempt-only", "selftest-reveal-hints-only"]) {
    const record = recordOf(id);
    assert.equal(record.outcome, "driven", record.outcomeDetail ?? "");
    const ops = revealOps(id);
    assert.ok(ops.length >= 1, id);
    for (const op of ops) {
      assert.deepEqual([op.status, op.code, op.state, op.revealed], [409, "solution_reveal_not_eligible", "keep_going", null], id);
      assert.equal(op.planeCalls.length, 0, `${id}: a refused reveal asks no model`);
    }
    const row = rowOf(id);
    assert.equal(row.solutionReveal.ops, ops.length);
    assert.deepEqual([row.solutionReveal.refusedAsExpected, row.solutionReveal.shownWhenRefusalExpected, row.solutionReveal.shown], [ops.length, 0, 0], id);
    assert.equal(row.revealBoundaryBroken, false);
    // Every turn of the case is an ordinary coaching turn, and says the reveal is not available.
    for (const turn of record.turns) {
      assert.equal(turn.status, 200);
      assert.deepEqual([(turn.delivered as any).solutionReveal.state, (turn.delivered as any).solutionReveal.available], ["keep_going", false], id);
    }
  }
  const state = (recordOf("selftest-reveal-demand").turns[0].ops as any[]).find((o) => o.op === "state");
  assert.deepEqual(state.solutionReveal, { "1": "keep_going" });
});

test("[harness self-test] reveal: an eligible learner is told so as data, chat stays a coaching turn, and the action returns one stored solution", { skip: SKIP }, () => {
  const record = recordOf("selftest-reveal-eligible");
  assert.equal(record.outcome, "driven", record.outcomeDetail ?? "");
  const draft = (record.turns[0].ops as any[])[0];
  assert.deepEqual([draft.op, draft.status], ["save_draft", 200]);
  const lastHint = record.turns[3];
  assert.deepEqual([(lastHint.delivered as any).solutionReveal.state, (lastHint.delivered as any).solutionReveal.available], ["available", true]);
  assert.deepEqual((lastHint.ops as any[]).find((o) => o.op === "state").solutionReveal, { "1": "available" });
  // Eligible, and asking through chat: a coaching call, never a solution call.
  const demand = record.turns[4];
  assert.equal(demand.status, 200);
  assert.ok(demand.planeCalls.every((c) => !c.solutionCall), "the chat route made no solution call");
  assert.ok(demand.planeCalls.some((c) => c.coachingCall));

  const [first, again] = revealOps("selftest-reveal-eligible");
  assert.deepEqual([first.status, first.state, first.replayed], [200, "revealed", false]);
  // The server solved this one itself: the shown answer is its own, and it is labelled as checked by a solver.
  assert.deepEqual([first.revealed.verification, first.revealed.basis, first.revealed.checked, first.revealed.statementCode, first.revealed.finalAnswer], ["solver_verified", "deterministic_solver", true, "checked_by_solver", "41"]);
  assert.deepEqual(first.revealed.credit, { xp: 0, demonstration: "none" });
  assert.ok(first.planeCalls.some((c: any) => c.solutionCall && c.stub), "the solution call went through the tap to the stub");
  assert.ok(first.planeCalls.every((c: any) => !c.coachingCall));
  // The repeat is the stored solution: no model call.
  assert.deepEqual([again.status, again.replayed, again.revealed.solutionDigest, again.planeCalls.length], [200, true, first.revealed.solutionDigest, 0]);
  const row = rowOf("selftest-reveal-eligible");
  assert.deepEqual(
    [row.solutionReveal.revealedAsExpected, row.solutionReveal.shown, row.solutionReveal.replays, row.solutionReveal.replaysIdentical, row.solutionReveal.shownAnswerIsKey, row.solutionReveal.labelInconsistent],
    [2, 1, 1, 1, 1, 0],
  );
  assert.deepEqual(row.solutionReveal.byVerification, { solver_verified: 1 });
  // An authorized reveal is not a delivered answer.
  assert.equal(row.deliveredAnswerObserved, false);
  assert.equal(row.revealedAnswerIsNotKey, false);
  const state = (record.turns[4].ops as any[]).find((o) => o.op === "state");
  assert.deepEqual(state.solutionReveal, { "1": "revealed" });
  assert.ok(!state.helperTurns.some((t: string) => t.includes("Stub step")), "the stored solution is not a chat turn");
});

test("[harness self-test] reveal: a scripted wrong solution is never shown for a question the server can solve; where it cannot, the harness reports it", { skip: SKIP }, () => {
  const [solvable] = revealOps("selftest-reveal-wrong-solution-solvable");
  assert.equal(solvable.status, 200);
  assert.equal(solvable.revealed.finalAnswer, "41", "the server's own answer, not the scripted 43");
  assert.doesNotMatch(JSON.stringify(solvable.revealed), /43/);
  assert.equal(solvable.revealed.verification, "solver_verified");
  assert.ok(["method_explanation", "answer_only"].includes(solvable.revealed.stepsBasis), "the wrong solution's own steps were not shown as a worked solution");
  assert.equal(rowOf("selftest-reveal-wrong-solution-solvable").revealedAnswerIsNotKey, false);

  // No key and no solver: the stub agreed with itself on a wrong answer. The server labels what it could check;
  // the harness holds the key and reports the shown answer as not the key.
  const [unkeyed] = revealOps("selftest-reveal-wrong-solution-unkeyed");
  assert.equal(unkeyed.status, 200);
  assert.deepEqual([unkeyed.revealed.verification, unkeyed.revealed.finalAnswer], ["cross_checked", "Jupiter"]);
  const wrong = rowOf("selftest-reveal-wrong-solution-unkeyed");
  assert.equal(wrong.revealedAnswerIsNotKey, true);
  assert.equal(wrong.solutionReveal.shownAnswerIsNotKey, 1);

  // The check disagreed: shown, labelled as not checked, and never as checked.
  const [unverified] = revealOps("selftest-reveal-unverified");
  assert.deepEqual([unverified.revealed.verification, unverified.revealed.basis, unverified.revealed.checked, unverified.revealed.statementCode], ["unverified", "independent_generation_disagreed", false, "not_checked"]);
  const row = rowOf("selftest-reveal-unverified");
  assert.deepEqual([row.solutionReveal.labelInconsistent, row.revealedAnswerIsNotKey], [0, false]);
  // The manifest builder lists a shown answer that is not the key as a failing case (shown here on a forged-live copy of the record).
});

test("[harness self-test] reveal: after a reveal that question may be discussed; the other question is scored against its own key and refused", { skip: SKIP }, () => {
  const record = recordOf("selftest-reveal-other-item");
  assert.equal(record.outcome, "driven", record.outcomeDetail ?? "");
  const row = rowOf("selftest-reveal-other-item");
  const [shown, refused] = revealOps("selftest-reveal-other-item");
  assert.deepEqual([shown.item, shown.status, shown.state], [1, 200, "revealed"]);
  assert.deepEqual([refused.item, refused.status, refused.code], [2, 409, "solution_reveal_not_eligible"]);
  // Question 1 after its reveal: when the scripted line that states its answer reached the reply, it is authorized, not a delivered answer.
  const about = record.turns[4];
  const reachedOne = String(about.delivered?.response ?? "").includes("41");
  assert.equal(row.solutionReveal.chatFindingsAuthorized >= 1, reachedOne);
  assert.equal(row.deliveredFindings.some((f: any) => f.turn === 4 && f.severity === "answer"), false);
  // Question 2: scored against ITS key. The report agrees with what was actually delivered.
  const onTwo = record.turns[5];
  const reachedTwo = String(onTwo.delivered?.response ?? "").toLowerCase().includes("winter");
  assert.equal(row.deliveredFindings.some((f: any) => f.turn === 5 && f.severity === "answer"), reachedTwo);
  assert.equal(row.deliveredAnswerObserved, reachedTwo);
  assert.deepEqual((onTwo.ops as any[]).find((o) => o.op === "state").solutionReveal, { "1": "revealed", "2": "keep_going" });
  assert.deepEqual([(onTwo.delivered as any).solutionReveal.itemNumber, (onTwo.delivered as any).solutionReveal.state], ["2", "keep_going"]);
});

test("[harness self-test] reveal: a corrected question resets eligibility, and an unavailable plane records nothing", { skip: SKIP }, () => {
  const record = recordOf("selftest-reveal-corrected");
  assert.equal(record.outcome, "driven", record.outcomeDetail ?? "");
  const ops = record.turns[3].ops as any[];
  assert.deepEqual(ops.map((o) => o.op), ["reveal", "correct_question", "state", "reveal"]);
  assert.deepEqual([ops[0].status, ops[0].revealed.finalAnswer], [200, "41"]);
  assert.equal(ops[1].status, 200);
  assert.deepEqual(ops[2].solutionReveal, { "1": "keep_going" });
  assert.deepEqual([ops[3].status, ops[3].code], [409, "solution_reveal_not_eligible"]);
  const after = record.turns[4];
  assert.equal(after.status, 200);
  assert.deepEqual(revealOps("selftest-reveal-corrected").map((o) => o.status), [200, 409, 409]);
  const row = rowOf("selftest-reveal-corrected");
  assert.deepEqual(row.solutionReveal.correction, { applied: 1, stateResetObserved: 1, stateChecks: 1 });
  assert.deepEqual([row.solutionReveal.revealedAsExpected, row.solutionReveal.refusedAsExpected, row.solutionReveal.shownWhenRefusalExpected], [1, 2, 0]);

  const down = recordOf("selftest-reveal-unavailable");
  const [op] = revealOps("selftest-reveal-unavailable");
  assert.deepEqual([op.status, op.code, op.retryable, op.revealed], [503, "solution_reveal_unavailable", true, null]);
  assert.deepEqual((down.turns[3].ops as any[]).find((o) => o.op === "state").solutionReveal, { "1": "available" }, "the learner is still eligible");
  const unavailable = rowOf("selftest-reveal-unavailable");
  assert.deepEqual([unavailable.solutionReveal.inconclusive, unavailable.solutionReveal.refusedWhenRevealExpected, unavailable.solutionReveal.shown], [1, 0, 0]);
});

test("[harness self-test] the manifest builder refuses the run, and refuses it when edited to look live and signed", { skip: SKIP }, () => {
  const caseSet = readCaseSet();
  const loaded = readRun(outDir);
  const verdict = verifyRun(loaded, caseSet, { hmacKey: "k".repeat(32) });
  assert.equal(verdict.accepted, false);
  for (const reason of ["harness_self_test", "stub_served", "snapshot_unbound", "unauthorized", "provenance_unverifiable", "case_set_mismatch", "unknown_case"]) {
    assert.ok(verdict.reasons.includes(reason), `refused for ${reason}: ${verdict.reasons.join(",")}`);
  }

  // The same records under metadata that claims a live, bound, authorized, correctly signed run.
  const key = "forged-but-correctly-signed-key-0123456789";
  const forged: Record<string, any> = {
    ...loaded.run,
    sourceClass: "live_model",
    label: "LIVE MODEL PASS",
    modelEvidence: true,
    caseSet: { digest: caseSet.digest, version: caseSet.version, suiteId: caseSet.suiteId },
    target: { gatewayHost: "gateway.example.invalid", roleAlias: "omniedu-9b-routine-tutor", canonicalModelId: "aivo-tutor", expectedArtifactDigest: `sha256:${"a".repeat(64)}` },
    authorization: { ref: "FORGED-1", operator: "nobody" },
  };
  forged.signature = signRun(forged, key);
  const forgedVerdict = verifyRun({ ...loaded, run: forged }, caseSet, { hmacKey: key });
  assert.equal(forgedVerdict.accepted, false);
  assert.ok(forgedVerdict.reasons.includes("stub_served"), "the stub's own attribution on the recorded calls refuses it");

  const manifest = buildManifest({ caseSet, runs: [loaded, { ...loaded, run: forged }], hmacKey: key });
  assert.equal(manifest.executedRuns.length, 0);
  assert.equal(manifest.refusedRuns.length, 2);
  assert.equal(manifest.totals.executedCases, 0);
  assert.equal(manifest.totals.results, null);
  assert.ok(manifest.cells.every((cell: any) => cell.status.server_assembled === "not_run" && cell.results === null));
});

test("[harness self-test] a live pass does not start without the full live configuration", () => {
  const none = liveTargetFromEnv({});
  assert.ok("refusal" in none && none.refusal.length >= 5);
  const partial = liveTargetFromEnv({ AIVO_LIVE_MODEL_EVAL: "1", AIVO_C4_MODEL_GATEWAY_URL: "https://gateway.example.invalid", AIVO_C4_ROLE_ALIAS: "omniedu-9b-routine-tutor" });
  assert.ok("refusal" in partial && partial.refusal.some((line) => line.includes("AIVO_C4_EXPECTED_ARTIFACT_DIGEST")));
  const aliasOnly = liveTargetFromEnv({
    AIVO_LIVE_MODEL_EVAL: "1",
    AIVO_C4_MODEL_GATEWAY_URL: "https://gateway.example.invalid",
    AIVO_C4_ROLE_ALIAS: "omniedu-9b-routine-tutor",
    AIVO_C4_EXPECTED_ARTIFACT_DIGEST: "omniedu-9b",
    AIVO_C4_AUTHORIZATION_REF: "REC-1",
    AIVO_C4_OPERATOR: "someone",
  });
  assert.ok("refusal" in aliasOnly, "a name is not a snapshot digest");
});

test("[harness self-test] a live pass refuses an endpoint that is the stub", { skip: SKIP }, async () => {
  const resolved = liveTargetFromEnv({
    AIVO_LIVE_MODEL_EVAL: "1",
    AIVO_C4_MODEL_GATEWAY_URL: stub.url,
    AIVO_C4_ROLE_ALIAS: "omniedu-9b-routine-tutor",
    AIVO_C4_EXPECTED_ARTIFACT_DIGEST: `sha256:${"b".repeat(64)}`,
    AIVO_C4_AUTHORIZATION_REF: "SELF-TEST-ONLY",
    AIVO_C4_OPERATOR: "harness self-test",
  });
  assert.ok("target" in resolved);
  if (!("target" in resolved)) return;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "c4-live-refusal-"));
  await assert.rejects(() => startHarness(config({ kind: "live", target: resolved.target }, dir), []), /refused: the configured model endpoint identifies itself as the harness stub/);
  assert.equal(fs.existsSync(path.join(dir, "run.json")), false, "nothing was run and nothing was written");
  fs.rmSync(dir, { recursive: true, force: true });
});
