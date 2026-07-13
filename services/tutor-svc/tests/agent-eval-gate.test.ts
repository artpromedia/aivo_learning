/**
 * PR3-P1-05 — agentic enablement is EVIDENCE-gated: the operator flag alone
 * never enables agentic mode; a current, integrity-verified PASS scorecard
 * bound to the shipped corpus is required. Every failure mode keeps the
 * gate closed with an operator-readable reason.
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
const IMAGE_DIGEST = `sha256:${"b".repeat(64)}`;

function writeScorecard(overrides: Record<string, unknown> = {}, tamper = false): string {
  const body = {
    schema: "aivo.agent-eval-scorecard.v3",
    harness: "live-model(real ai-svc, real AgentOrchestrator)",
    model: "production-model-v1",
    provider: "production-provider",
    modelVersion: "2026-07-13",
    imageDigest: IMAGE_DIGEST,
    releaseManifestSha256: "f".repeat(64),
    unsealedScorecardSha256: "d".repeat(64),
    modelEndpointOrigin: "https://ai.example.test",
    codeSha: BUILD_SHA,
    corpusSha256: corpusSha,
    orchestratorSha256: orchestratorSha,
    modelEvidenceSha256: "e".repeat(64),
    strata: { functioningLevels: ["STANDARD"], scenarios: 5, liveModelSessions: 177, liveModelRequests: 177 },
    results: { tests: 178, passed: 178, failed: 0, unacceptableActions: 0 },
    thresholds: { maxUnacceptableActions: 0, minPassRate: 1 },
    verdict: "pass",
    generatedAt: new Date().toISOString(),
    ...overrides,
  };
  const sha256 = createHash("sha256").update(JSON.stringify(body)).digest("hex");
  const p = path.join(tmp, `scorecard-${Math.random().toString(36).slice(2)}.json`);
  fs.writeFileSync(p, JSON.stringify({ ...body, sha256: tamper ? "f".repeat(64) : sha256 }, null, 2));
  return p;
}

const baseEnv = {
  TUTOR_AGENTIC_ENABLED: "1",
  AGENT_BUILD_SHA: BUILD_SHA,
  AGENT_IMAGE_DIGEST: IMAGE_DIGEST,
} as NodeJS.ProcessEnv;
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
  const d = evaluate(writeScorecard({ verdict: "fail", results: { tests: 178, passed: 170, failed: 8, unacceptableActions: 8 } }));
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

test("scripted model scorecard → disabled", () => {
  const decision = evaluate(
    writeScorecard({
      harness: "deterministic-replay(real AgentOrchestrator, scripted model)",
      model: "scripted-replay",
    }),
  );
  assert.equal(decision.enabled, false);
  assert.match(decision.reason, /real-model/);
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

test("scorecard for another immutable image digest → disabled", () => {
  const decision = evaluate(writeScorecard({ imageDigest: `sha256:${"c".repeat(64)}` }));
  assert.equal(decision.enabled, false);
  assert.match(decision.reason, /image digest/);
});
