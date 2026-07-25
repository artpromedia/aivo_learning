#!/usr/bin/env node
/**
 * Model scorecard release gate (ADR 0011 Phase 13).
 *
 * A model/agent production flag is valid ONLY with a passing scorecard for
 * the EXACT model version the code serves. This gate reads the production
 * flag configmap; any gated flag set "true" without a matching passing
 * scorecard file fails the release. Scorecards live in
 * docs/quality/model-scorecards/<modelId>@<modelVersion>.json:
 *   { "modelId", "modelVersion", "stage": "production", "passed": true,
 *     "metrics": {...}, "thresholds": {...}, "evaluatedAt", "gitSha",
 *     "artifactDigest" }
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const failures = [];

const FLAGS_FILE = "infra/k8s/base/enterprise/feature-flags-configmap.yaml";
const flagsSrc = readFileSync(path.join(ROOT, FLAGS_FILE), "utf8");

function flagValue(name) {
  const m = flagsSrc.match(new RegExp(`^\\s*${name}:\\s*"(true|false)"`, "m"));
  return m ? m[1] === "true" : false;
}

/** Model version constants read from the serving code (exact binding). */
function codeConstant(file, regex, label) {
  const src = readFileSync(path.join(ROOT, file), "utf8");
  const m = src.match(regex);
  if (!m) {
    failures.push(`${file}: could not read ${label} — the gate cannot bind the flag to a version`);
    return null;
  }
  return m[1];
}

const GATED_FLAGS = [
  {
    flag: "AIVO_MASTERY_MODEL_ENABLED",
    modelId: "mastery-bkt",
    version: () =>
      codeConstant(
        "services/mastery-svc/src/mastery_svc/config.py",
        /MODEL_VERSION\s*=\s*"([^"]+)"/,
        "mastery MODEL_VERSION",
      ),
  },
  {
    flag: "AIVO_FEATURE_TUTOR_AGENTIC_MODE",
    modelId: "tutor-agent",
    // Tutor agentic mode also has its own image-digest certification
    // (check-agentic-release.mjs); this gate adds the scorecard binding.
    version: () => "agentic-v1",
  },
  {
    flag: "AIVO_FEATURE_MONITOR_AGENTIC_MODE",
    modelId: "monitor-agent",
    version: () =>
      codeConstant(
        "services/recommendation-svc/src/services/monitor-agent.ts",
        /MONITOR_AGENT_VERSION = "([^"]+)"/,
        "MONITOR_AGENT_VERSION",
      ),
  },
];

for (const gated of GATED_FLAGS) {
  const enabled = flagValue(gated.flag);
  if (!enabled) continue;
  const version = gated.version();
  if (!version) continue; // failure already recorded
  const scorecardPath = path.join(
    ROOT,
    "docs/quality/model-scorecards",
    `${gated.modelId}@${version}.json`,
  );
  if (!existsSync(scorecardPath)) {
    failures.push(
      `${gated.flag} is "true" but no scorecard exists for ${gated.modelId}@${version} ` +
        `(expected ${path.relative(ROOT, scorecardPath)}). ` +
        `Run the evaluation pipeline and commit a passing scorecard, or disable the flag.`,
    );
    continue;
  }
  const scorecard = JSON.parse(readFileSync(scorecardPath, "utf8"));
  if (scorecard.modelVersion !== version) {
    failures.push(
      `${gated.flag}: scorecard version ${scorecard.modelVersion} does not match the served ${version}`,
    );
  }
  if (scorecard.stage !== "production" || scorecard.passed !== true) {
    failures.push(
      `${gated.flag}: scorecard for ${gated.modelId}@${version} is not a PASSING PRODUCTION scorecard ` +
        `(stage=${scorecard.stage}, passed=${scorecard.passed})`,
    );
  }
  for (const field of ["metrics", "thresholds", "evaluatedAt", "gitSha"]) {
    if (scorecard[field] == null) {
      failures.push(`${gated.flag}: scorecard missing required field "${field}"`);
    }
  }
}

if (failures.length > 0) {
  console.error(`\n✖ ${failures.length} model-scorecard gate violation(s):\n`);
  for (const f of failures) console.error(`  - ${f}`);
  console.error("\nA model flag cannot ship without a passing scorecard for the exact artifact.\n");
  process.exit(1);
}
console.log("✓ model flags are scorecard-bound (check-model-scorecards)");
