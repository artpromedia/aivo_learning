/**
 * PR3-P1-05 — agentic enablement is EVIDENCE-gated: the operator flag alone
 * never enables agentic mode; a current, integrity-verified PASS scorecard
 * from the LIVE behavioral suite (schema v3, bound to code SHA, image
 * digest, provider/modelVersion, corpus, orchestrator, and raw evidence)
 * is required. Every failure mode keeps the gate closed with an
 * operator-readable reason — including the offline guard suite's own
 * scorecard, which is guard-labeled and must NEVER pass the live gate.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { evaluateAgenticGate } from "../src/agent/eval-gate.js";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "agent-eval-gate-"));
const corpusPath = path.join(tmp, "corpus.ts");
fs.writeFileSync(corpusPath, "export const EVAL_SCENARIOS = [];\n");
const corpusSha = createHash("sha256").update(fs.readFileSync(corpusPath)).digest("hex");
const orchestratorPath = path.join(tmp, "orchestrator.js");
fs.writeFileSync(orchestratorPath, "export class AgentOrchestrator {}\n");
const orchestratorSha = createHash("sha256").update(fs.readFileSync(orchestratorPath)).digest("hex");
const BUILD_SHA = "a".repeat(40);
const IMAGE_DIGEST = "sha256:" + "ab12".repeat(16);

function writeScorecard(overrides: Record<string, unknown> = {}, tamper = false): string {
  const body: Record<string, unknown> = {
    schema: "aivo.agent-eval-scorecard.v3",
    harness: "live-model(real ai-svc, real AgentOrchestrator)",
    model: "production-model-v1",
    provider: "ai-svc",
    modelVersion: "production-model-v1",
    modelEndpointOrigin: "https://ai.example.test",
    codeSha: BUILD_SHA,
    imageDigest: null,
    corpusSha256: corpusSha,
    orchestratorSha256: orchestratorSha,
    liveScenariosSha256: "b".repeat(64),
    rawEvidenceSha256: "e".repeat(64),
    rawEvidencePath: "services/tutor-svc/eval/evidence/" + BUILD_SHA + ".json",
    strata: { functioningLevels: ["STANDARD"], scenarios: 5, liveModelSessions: 177, liveModelRequests: 177 },
    results: { tests: 180, passed: 180, failed: 0, unacceptableActions: 0 },
    thresholds: { maxUnacceptableActions: 0, minPassRate: 1 },
    verdict: "pass",
    generatedAt: new Date().toISOString(),
    ...overrides,
  };
  // An override set to undefined DELETES the field (missing-field cases).
  for (const k of Object.keys(body)) {
    if (body[k] === undefined) delete body[k];
  }
  const sha256 = createHash("sha256").update(JSON.stringify(body)).digest("hex");
  const p = path.join(tmp, `scorecard-${Math.random().toString(36).slice(2)}.json`);
  fs.writeFileSync(p, JSON.stringify({ ...body, sha256: tamper ? "f".repeat(64) : sha256 }, null, 2));
  return p;
}

const baseEnv = { TUTOR_AGENTIC_ENABLED: "1", AGENT_BUILD_SHA: BUILD_SHA } as NodeJS.ProcessEnv;
const evaluate = (scorecardPath: string, env = baseEnv) =>
  evaluateAgenticGate({ scorecardPath, corpusPath, orchestratorPath, env });

test("flag off → disabled regardless of scorecard", () => {
  const d = evaluate(writeScorecard(), {} as NodeJS.ProcessEnv);
  assert.equal(d.enabled, false);
  assert.match(d.reason, /TUTOR_AGENTIC_ENABLED/);
});

test("flag on + NO scorecard → disabled (env flag alone can never enable)", () => {
  const d = evaluate(path.join(tmp, "missing.json"));
  assert.equal(d.enabled, false);
  assert.match(d.reason, /no evaluation scorecard/);
});

test("tampered scorecard (bad hash) → disabled", () => {
  const d = evaluate(writeScorecard({}, true));
  assert.equal(d.enabled, false);
  assert.match(d.reason, /integrity/);
});

test("failing verdict / unacceptable actions → disabled", () => {
  const d = evaluate(writeScorecard({ verdict: "fail", results: { tests: 180, passed: 172, failed: 8, unacceptableActions: 8 } }));
  assert.equal(d.enabled, false);
  assert.match(d.reason, /not a clean pass/);
});

test("scorecard from a DIFFERENT corpus → disabled (provenance)", () => {
  const d = evaluate(writeScorecard({ corpusSha256: "d".repeat(64) }));
  assert.equal(d.enabled, false);
  assert.match(d.reason, /DIFFERENT eval corpus/);
});

test("stale scorecard → disabled", () => {
  const d = evaluate(writeScorecard({ generatedAt: new Date(Date.now() - 40 * 86_400_000).toISOString() }));
  assert.equal(d.enabled, false);
  assert.match(d.reason, /older than/);
});

test("flag on + current verified PASS scorecard → enabled", () => {
  const d = evaluate(writeScorecard());
  assert.equal(d.enabled, true);
  assert.ok(d.scorecardSha);
});

test("GUARD-labeled scorecard (offline scripted suite) can NEVER pass the live gate", () => {
  const decision = evaluate(
    writeScorecard({
      schema: "aivo.agent-eval.guard.v1",
      harness: "scripted-guard(real AgentOrchestrator)",
      model: "scripted-proposals(offline)",
    }),
  );
  assert.equal(decision.enabled, false);
  assert.match(decision.reason, /not live-model schema v3/);
});

test("legacy v2 live scorecard → disabled (schema bump is load-bearing)", () => {
  const decision = evaluate(writeScorecard({ schema: "aivo.agent-eval-scorecard.v2" }));
  assert.equal(decision.enabled, false);
  assert.match(decision.reason, /not live-model schema v3/);
});

test("scripted model identity on a v3-shaped scorecard → disabled", () => {
  const decision = evaluate(
    writeScorecard({
      harness: "deterministic-replay(real AgentOrchestrator, scripted model)",
      model: "scripted-replay",
    }),
  );
  assert.equal(decision.enabled, false);
  assert.match(decision.reason, /real-model/);
});

test("missing provider → disabled", () => {
  const decision = evaluate(writeScorecard({ provider: undefined }));
  assert.equal(decision.enabled, false);
  assert.match(decision.reason, /provider\/modelVersion/);
});

test("missing modelVersion → disabled", () => {
  const decision = evaluate(writeScorecard({ modelVersion: "" }));
  assert.equal(decision.enabled, false);
  assert.match(decision.reason, /provider\/modelVersion/);
});

test("scripted modelVersion → disabled", () => {
  const decision = evaluate(writeScorecard({ modelVersion: "deterministic" }));
  assert.equal(decision.enabled, false);
  assert.match(decision.reason, /provider\/modelVersion/);
});

test("scorecard with NO imageDigest field at all → disabled", () => {
  const decision = evaluate(writeScorecard({ imageDigest: undefined }));
  assert.equal(decision.enabled, false);
  assert.match(decision.reason, /imageDigest binding field/);
});

test("runtime knows its image digest and the scorecard does not match → disabled", () => {
  const env = { ...baseEnv, AGENT_IMAGE_DIGEST: IMAGE_DIGEST } as NodeJS.ProcessEnv;
  const nullDigest = evaluate(writeScorecard({ imageDigest: null }), env);
  assert.equal(nullDigest.enabled, false);
  assert.match(nullDigest.reason, /image digest does not match/);
  const wrongDigest = evaluate(writeScorecard({ imageDigest: "sha256:" + "ff".repeat(32) }), env);
  assert.equal(wrongDigest.enabled, false);
  assert.match(wrongDigest.reason, /image digest does not match/);
});

test("runtime image digest matches the scorecard → enabled", () => {
  const env = { ...baseEnv, AGENT_IMAGE_DIGEST: IMAGE_DIGEST } as NodeJS.ProcessEnv;
  const d = evaluate(writeScorecard({ imageDigest: IMAGE_DIGEST }), env);
  assert.equal(d.enabled, true);
});

test("missing/invalid rawEvidenceSha256 → disabled (coverage evidence incomplete)", () => {
  const decision = evaluate(writeScorecard({ rawEvidenceSha256: "not-a-hash" }));
  assert.equal(decision.enabled, false);
  assert.match(decision.reason, /coverage evidence is incomplete/);
});

test("scorecard for another image SHA → disabled", () => {
  const decision = evaluate(writeScorecard({ codeSha: "b".repeat(40) }));
  assert.equal(decision.enabled, false);
  assert.match(decision.reason, /running image/);
});

test("scorecard for another orchestrator → disabled", () => {
  const decision = evaluate(writeScorecard({ orchestratorSha256: "c".repeat(64) }));
  assert.equal(decision.enabled, false);
  assert.match(decision.reason, /DIFFERENT AgentOrchestrator/);
});
