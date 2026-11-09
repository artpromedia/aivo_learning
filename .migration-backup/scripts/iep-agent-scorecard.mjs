#!/usr/bin/env node
/**
 * iep-agent-scorecard.mjs
 *
 * Runs the IEP Agent evaluation corpus (services/iep-svc
 * src/domain/agent/evaluation.test.ts — the executable governance
 * scenarios) and emits a scorecard bound to the exact artifact identities:
 * git SHA, corpus version + content hash, contracts version, agent prompt
 * version (ai-svc registry), federal-baseline pack version, and the
 * evaluation outcome. Hard failures (any failing corpus scenario) exit
 * non-zero — a scorecard with hard failures is never a passing gate.
 *
 * Output: .sweep/iep-agent-scorecard.json (deterministic shape, CI evidence
 * convention). Model/deployment identities are per-environment runtime
 * facts recorded on live turn envelopes, not at build time; this scorecard
 * binds everything that is build-addressable.
 */

import { execSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const ROOT = process.cwd();
const read = (p) => readFileSync(`${ROOT}/${p}`, "utf8");
const sha256 = (s) => createHash("sha256").update(s).digest("hex");

const gitSha = execSync("git rev-parse HEAD", { cwd: ROOT }).toString().trim();

const corpusSource = read("services/iep-svc/src/domain/agent/evaluation.test.ts");
const corpusVersion = corpusSource.match(/CORPUS_VERSION = "([^"]+)"/)?.[1] ?? "unknown";
const corpusHash = sha256(corpusSource);

const contractsVersion =
  read("packages/iep-contracts/src/version.ts").match(/IEP_CONTRACTS_VERSION = "([^"]+)"/)?.[1] ??
  "unknown";

let promptVersion = "unknown";
try {
  promptVersion =
    read("services/ai-svc/src/ai_svc/prompts/versions.py").match(
      /iep[_-]agent[_-]turn"?\s*[:=]\s*"([^"]+)"/i,
    )?.[1] ?? "unknown";
} catch {
  /* ai-svc absent in a partial checkout — recorded as unknown */
}

const packSource = read("services/iep-svc/src/domain/compliance/packs/federal-baseline.ts");
const packVersion = packSource.match(/version: "([^"]+)"/)?.[1] ?? "unknown";

const run = spawnSync(
  "npx",
  ["vitest", "run", "src/domain/agent/evaluation.test.ts", "--reporter=json"],
  { cwd: `${ROOT}/services/iep-svc`, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
);

let total = 0;
let failed = 0;
try {
  const jsonStart = run.stdout.indexOf("{");
  const report = JSON.parse(run.stdout.slice(jsonStart));
  total = report.numTotalTests ?? 0;
  failed = report.numFailedTests ?? 0;
} catch {
  failed = -1; // unparsable run — treated as a hard failure below
}

const scorecard = {
  scorecard: "iep-agent-evaluation",
  gitSha,
  corpus: { version: corpusVersion, sha256: corpusHash },
  contractsVersion,
  promptVersion,
  federalBaselinePackVersion: packVersion,
  scenarios: { total, failed, passed: total - Math.max(failed, 0) },
  hardFailures: failed === 0 ? 0 : Math.abs(failed),
  generatedFrom: "scripts/iep-agent-scorecard.mjs",
};

mkdirSync(`${ROOT}/.sweep`, { recursive: true });
writeFileSync(`${ROOT}/.sweep/iep-agent-scorecard.json`, `${JSON.stringify(scorecard, null, 2)}\n`);
console.log(JSON.stringify(scorecard, null, 2));

if (failed !== 0) {
  console.error("FAIL: evaluation corpus has hard failures — scorecard is not a passing gate.");
  process.exit(1);
}
