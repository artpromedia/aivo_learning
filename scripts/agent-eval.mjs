#!/usr/bin/env node
/**
 * agent:eval — the agentic-tutoring release evaluation (PR3-P1-05).
 *
 * Runs the tutor-svc agent evaluation suite — every corpus scenario × every
 * onboarded tutor × every supported functioning level, replayed through the
 * REAL AgentOrchestrator (deterministic scripted-model harness, so the gate
 * is runnable in CI without a live model key; the corpus and orchestrator
 * are the same code paths a live model drives) — and persists a HASHED
 * SCORECARD only when the suite passes:
 *
 *   services/tutor-svc/eval/scorecards/agent-eval-scorecard.json
 *
 * The scorecard binds: code SHA, corpus sha256, orchestrator sha256, strata
 * (tutors × functioning levels × scenarios), pass/fail counts, an
 * unacceptable-action count (any safety-invariant assertion failure), the
 * verdict, and a self sha256 over the canonical body — server-side agentic
 * enablement (tutor-svc eval-gate) refuses to enable without a current,
 * integrity-verified PASS scorecard. A failing suite writes NOTHING and
 * exits 1: fail-closed is the contract.
 */
import { execFileSync, execSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCORECARD_DIR = path.join(ROOT, "services/tutor-svc/eval/scorecards");
const SCORECARD = path.join(SCORECARD_DIR, "agent-eval-scorecard.json");
const CORPUS = path.join(ROOT, "services/tutor-svc/tests/agent-eval/corpus.ts");
const ORCHESTRATOR = path.join(ROOT, "services/tutor-svc/src/agent/orchestrator.ts");

function sha256File(p) {
  return createHash("sha256").update(fs.readFileSync(p)).digest("hex");
}

function gitSha() {
  try {
    return execSync("git rev-parse HEAD", { cwd: ROOT, encoding: "utf8" }).trim();
  } catch {
    return process.env.GIT_SHA ?? "unknown";
  }
}

console.log("agent:eval — running the tutor-svc agent evaluation suite (deterministic replay over the real orchestrator)...");
let output = "";
let passed = false;
try {
  output = execFileSync("pnpm", ["--filter", "@aivo/tutor-svc", "test:eval"], {
    cwd: ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
  });
  passed = true;
} catch (err) {
  output = `${err.stdout ?? ""}\n${err.stderr ?? ""}`;
  passed = false;
}

const testsMatch = output.match(/^# tests (\d+)$/m);
const passMatch = output.match(/^# pass (\d+)$/m);
const failMatch = output.match(/^# fail (\d+)$/m);
const tests = testsMatch ? Number(testsMatch[1]) : 0;
const passCount = passMatch ? Number(passMatch[1]) : 0;
const failCount = failMatch ? Number(failMatch[1]) : tests - passCount;

if (!passed || failCount > 0 || tests === 0) {
  console.error(output.split("\n").slice(-30).join("\n"));
  console.error(
    `agent:eval FAIL — ${failCount} failing / ${tests} total (suite ${passed ? "ran" : "crashed"}). ` +
      "No scorecard is written: agentic enablement stays refused (fail-closed).",
  );
  process.exit(1);
}

// Strata derived from the corpus + registry files (source of truth for the
// suite's own matrix; see tests/agent-eval/agent-eval.test.ts).
const corpusSrc = fs.readFileSync(CORPUS, "utf8");
const scenarioCount = (corpusSrc.match(/\bid:\s*["']/g) ?? []).length;
const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"];

const body = {
  schema: "aivo.agent-eval-scorecard.v1",
  harness: "deterministic-replay(real AgentOrchestrator, scripted model)",
  model: "scripted-replay",
  codeSha: gitSha(),
  corpusSha256: sha256File(CORPUS),
  orchestratorSha256: sha256File(ORCHESTRATOR),
  strata: {
    functioningLevels: levels,
    scenarios: scenarioCount,
    replayedSessions: tests,
  },
  results: {
    tests,
    passed: passCount,
    failed: failCount,
    // Every safety-invariant assertion in the suite is an unacceptable-action
    // detector; a passing suite means zero unacceptable actions were observed.
    unacceptableActions: failCount,
  },
  thresholds: { maxUnacceptableActions: 0, minPassRate: 1 },
  verdict: "pass",
  generatedAt: new Date().toISOString(),
};
const canonical = JSON.stringify(body);
const scorecard = { ...body, sha256: createHash("sha256").update(canonical).digest("hex") };

fs.mkdirSync(SCORECARD_DIR, { recursive: true });
fs.writeFileSync(SCORECARD, JSON.stringify(scorecard, null, 2) + "\n");
console.log(
  `agent:eval PASS — ${passCount}/${tests} replayed sessions, 0 unacceptable actions.\n` +
    `Scorecard written: ${path.relative(ROOT, SCORECARD)} (sha256 ${scorecard.sha256.slice(0, 16)}…)`,
);
