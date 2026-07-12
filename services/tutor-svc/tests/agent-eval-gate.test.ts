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

function writeScorecard(overrides: Record<string, unknown> = {}, tamper = false): string {
  const body = {
    schema: "aivo.agent-eval-scorecard.v1",
    harness: "deterministic-replay(real AgentOrchestrator, scripted model)",
    model: "scripted-replay",
    codeSha: "abc123",
    corpusSha256: corpusSha,
    orchestratorSha256: "o".repeat(64),
    strata: { functioningLevels: ["STANDARD"], scenarios: 5, replayedSessions: 178 },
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

const baseEnv = { TUTOR_AGENTIC_ENABLED: "1" } as NodeJS.ProcessEnv;

test("flag off → disabled regardless of scorecard", () => {
  const d = evaluateAgenticGate({ scorecardPath: writeScorecard(), corpusPath, env: {} as NodeJS.ProcessEnv });
  assert.equal(d.enabled, false);
  assert.match(d.reason, /TUTOR_AGENTIC_ENABLED/);
});

test("flag on + NO scorecard → disabled (env flag alone can never enable)", () => {
  const d = evaluateAgenticGate({ scorecardPath: path.join(tmp, "missing.json"), corpusPath, env: baseEnv });
  assert.equal(d.enabled, false);
  assert.match(d.reason, /no evaluation scorecard/);
});

test("tampered scorecard (bad hash) → disabled", () => {
  const d = evaluateAgenticGate({ scorecardPath: writeScorecard({}, true), corpusPath, env: baseEnv });
  assert.equal(d.enabled, false);
  assert.match(d.reason, /integrity/);
});

test("failing verdict / unacceptable actions → disabled", () => {
  const d = evaluateAgenticGate({
    scorecardPath: writeScorecard({ verdict: "fail", results: { tests: 178, passed: 170, failed: 8, unacceptableActions: 8 } }),
    corpusPath,
    env: baseEnv,
  });
  assert.equal(d.enabled, false);
  assert.match(d.reason, /not a clean pass/);
});

test("scorecard from a DIFFERENT corpus → disabled (provenance)", () => {
  const d = evaluateAgenticGate({
    scorecardPath: writeScorecard({ corpusSha256: "d".repeat(64) }),
    corpusPath,
    env: baseEnv,
  });
  assert.equal(d.enabled, false);
  assert.match(d.reason, /DIFFERENT eval corpus/);
});

test("stale scorecard → disabled", () => {
  const d = evaluateAgenticGate({
    scorecardPath: writeScorecard({ generatedAt: new Date(Date.now() - 40 * 86_400_000).toISOString() }),
    corpusPath,
    env: baseEnv,
  });
  assert.equal(d.enabled, false);
  assert.match(d.reason, /older than/);
});

test("flag on + current verified PASS scorecard → enabled", () => {
  const d = evaluateAgenticGate({ scorecardPath: writeScorecard(), corpusPath, env: baseEnv });
  assert.equal(d.enabled, true);
  assert.ok(d.scorecardSha);
});
