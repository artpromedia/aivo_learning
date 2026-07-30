#!/usr/bin/env node
// =============================================================================
// verify-assessment-scorecard.mjs               (pnpm assessment:eval:verify)
// -----------------------------------------------------------------------------
// Independent, fail-closed validation of an assessment-generation
// certification scorecard (schema v1 — source of truth:
// services/assessment-svc/src/services/baseline-item-mode.ts,
// JSON Schema: docs/quality/assessment-generation-scorecard.schema.json).
// Modeled on verify-lesson-scorecard.mjs. Run in CI AFTER a live
// assessment-generation eval, BEFORE the sealed scorecard is
// published/deployed.
//
// Exits 0 only if the scorecard fully certifies. Any of the following is
// fatal:
//   - schemaVersion != 1, or any required field missing/mistyped
//   - status != "certified" (uncertified-local dev artifacts NEVER certify)
//   - boundModelPolicy / promptVersion differing from the WORKING TREE
//     constants in services/assessment-svc/src/services/baseline-item-mode.ts
//     (the prompt/policy changed since the eval; re-certify)
//   - promptVersion differing from ai-svc's own
//     BASELINE_PRESENTATION_PROMPT_VERSION (services/ai-svc/src/ai_svc/
//     services/prompt_builder.py) — the two services must be in lockstep
//   - imageDigest not matching /^sha256:[0-9a-f]{64}$/, or != --image-digest
//   - any required gate (safety, pii, readability, answer_preservation,
//     semantic_equivalence, accessibility, bias) missing or with pass != true
//   - sealedAt unparseable
//   - sha256 self-hash broken: sha256 over the canonical JSON (recursively
//     key-sorted) of the scorecard with the "sha256" field removed must
//     equal the declared value — any post-seal edit is fatal
//
// Inputs (argv):
//   --scorecard <path>       default $ASSESSMENT_SCORECARD_PATH or
//                            .sweep/assessment-eval-evidence/assessment-scorecard.json
//   --image-digest <digest>  expected assessment-svc image digest (recommended
//                            in CI; boot enforces it via ASSESSMENT_IMAGE_DIGEST)
//
// Pure Node, no external deps.
// =============================================================================

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SCHEMA_VERSION = 1;
const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;
const REQUIRED_GATES = [
  "safety",
  "pii",
  "readability",
  "answer_preservation",
  "semantic_equivalence",
  "accessibility",
  "bias",
];
const REQUIRED_FIELDS = [
  "schemaVersion",
  "status",
  "boundModelPolicy",
  "promptVersion",
  "imageDigest",
  "evaluatorVersion",
  "results",
  "sealedAt",
  "sha256",
];

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const REPO_ROOT = resolve(__dirname, "..", "..");
const MODE_TS = join(
  REPO_ROOT,
  "services",
  "assessment-svc",
  "src",
  "services",
  "baseline-item-mode.ts"
);
const AI_PROMPT_BUILDER_PY = join(
  REPO_ROOT,
  "services",
  "ai-svc",
  "src",
  "ai_svc",
  "services",
  "prompt_builder.py"
);

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) {
      out[key] = true;
    } else {
      out[key] = next;
      i += 1;
    }
  }
  return out;
}

function sortKeysDeep(value) {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value && typeof value === "object") {
    const out = {};
    for (const key of Object.keys(value).sort()) out[key] = sortKeysDeep(value[key]);
    return out;
  }
  return value;
}

function computeSelfHash(card) {
  const { sha256: _omitted, ...rest } = card;
  return createHash("sha256").update(JSON.stringify(sortKeysDeep(rest))).digest("hex");
}

/**
 * The working tree is the drift authority: read the pinned versions straight
 * out of baseline-item-mode.ts (and ai-svc's prompt registry) so this script
 * and the boot verifier can never disagree. A missing/unparseable constant
 * is FATAL, never a skip.
 */
function workingTreeVersions(errors) {
  let source;
  try {
    source = readFileSync(MODE_TS, "utf8");
  } catch (err) {
    errors.push(
      `cannot read ${MODE_TS}: ${err.message} — the working-tree version drift check is mandatory`
    );
    return undefined;
  }
  const grab = (name) => {
    const m = source.match(new RegExp(`export const ${name}\\s*=\\s*"([^"]+)"`));
    if (!m) {
      errors.push(`cannot find "export const ${name}" in baseline-item-mode.ts`);
      return undefined;
    }
    return m[1];
  };
  const promptVersion = grab("BASELINE_PRESENTATION_PROMPT_VERSION");
  const modelPolicyVersion = grab("ASSESSMENT_MODEL_POLICY_VERSION");
  if (!promptVersion || !modelPolicyVersion) return undefined;

  // Cross-service lockstep: ai-svc owns the prompt registry; the scorecard's
  // promptVersion must equal ai-svc's constant too.
  let aiPromptVersion;
  try {
    const py = readFileSync(AI_PROMPT_BUILDER_PY, "utf8");
    const m = py.match(/BASELINE_PRESENTATION_PROMPT_VERSION\s*=\s*"([^"]+)"/);
    if (!m) {
      errors.push(
        "cannot find BASELINE_PRESENTATION_PROMPT_VERSION in ai-svc prompt_builder.py — the cross-service lockstep check is mandatory"
      );
    } else {
      aiPromptVersion = m[1];
    }
  } catch (err) {
    errors.push(`cannot read ${AI_PROMPT_BUILDER_PY}: ${err.message}`);
  }
  if (aiPromptVersion && aiPromptVersion !== promptVersion) {
    errors.push(
      `assessment-svc BASELINE_PRESENTATION_PROMPT_VERSION (${promptVersion}) != ai-svc's (${aiPromptVersion}) — the two services must pin the same presentation prompt version`
    );
  }
  return { promptVersion, modelPolicyVersion };
}

function checkShape(card, errors) {
  for (const field of REQUIRED_FIELDS) {
    if (!(field in card)) errors.push(`missing required field "${field}"`);
  }
  if (errors.length > 0) return false;

  if (card.schemaVersion !== SCHEMA_VERSION) {
    errors.push(`schemaVersion must be ${SCHEMA_VERSION}, got ${JSON.stringify(card.schemaVersion)}`);
  }
  if (card.status !== "certified") {
    errors.push(
      card.status === "uncertified-local"
        ? 'status is "uncertified-local" — a local dev run certifies NOTHING; only a scorecard sealed by a live assessment-generation eval is acceptable'
        : `status must be "certified", got ${JSON.stringify(card.status)}`
    );
  }
  for (const field of ["boundModelPolicy", "promptVersion", "evaluatorVersion"]) {
    if (typeof card[field] !== "string" || card[field].trim() === "") {
      errors.push(`${field} missing/empty`);
    }
  }
  if (typeof card.imageDigest !== "string" || !DIGEST_RE.test(card.imageDigest)) {
    errors.push(`imageDigest is not a valid sha256 image digest: ${JSON.stringify(card.imageDigest)}`);
  }
  if (typeof card.sealedAt !== "string" || Number.isNaN(Date.parse(card.sealedAt))) {
    errors.push(`sealedAt is not a parseable timestamp: ${JSON.stringify(card.sealedAt)}`);
  }
  if (typeof card.sha256 !== "string" || !SHA256_HEX_RE.test(card.sha256)) {
    errors.push("sha256 self-hash is not a 64-hex sha256");
  } else {
    const expected = computeSelfHash(card);
    if (card.sha256 !== expected) {
      errors.push(
        `sha256 self-hash mismatch (declared ${card.sha256}, computed ${expected}) — the scorecard was edited after sealing`
      );
    }
  }
  return true;
}

function checkGates(card, errors) {
  const results = card.results;
  const rows = [];
  if (!results || typeof results !== "object" || Array.isArray(results)) {
    errors.push("results must be an object keyed by gate name");
    return rows;
  }
  for (const gate of REQUIRED_GATES) {
    const entry = results[gate];
    const row = { gate, pass: "?", detail: "-" };
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      errors.push(`results.${gate} is missing — every required gate must be evaluated`);
    } else {
      row.pass = String(entry.pass);
      row.detail = typeof entry.detail === "string" ? entry.detail.slice(0, 60) : "-";
      if (entry.pass !== true) {
        errors.push(`results.${gate}.pass is ${JSON.stringify(entry.pass)} — every required gate must pass`);
      }
    }
    rows.push(row);
  }
  return rows;
}

function checkVersionDrift(card, tree, errors) {
  if (!tree) return; // read failure already recorded as fatal
  const pairs = [
    ["promptVersion", tree.promptVersion],
    ["boundModelPolicy", tree.modelPolicyVersion],
  ];
  for (const [field, expected] of pairs) {
    if (card[field] !== expected) {
      errors.push(
        `${field} mismatch vs working tree (scorecard=${JSON.stringify(card[field])} tree=${JSON.stringify(
          expected
        )}) — the pinned version changed since this scorecard was produced; re-certify`
      );
    }
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  args.scorecard =
    args.scorecard ||
    process.env.ASSESSMENT_SCORECARD_PATH ||
    join(REPO_ROOT, ".sweep", "assessment-eval-evidence", "assessment-scorecard.json");

  const errors = [];
  let card;
  try {
    card = JSON.parse(readFileSync(resolve(args.scorecard), "utf8"));
  } catch (err) {
    errors.push(`cannot read/parse scorecard at ${resolve(args.scorecard)}: ${err.message}`);
    finish(args, [], errors);
    return;
  }
  if (!card || typeof card !== "object" || Array.isArray(card)) {
    errors.push("scorecard is not a JSON object");
    finish(args, [], errors);
    return;
  }

  const shapeOk = checkShape(card, errors);
  const gateRows = shapeOk ? checkGates(card, errors) : [];
  if (shapeOk) {
    checkVersionDrift(card, workingTreeVersions(errors), errors);
    if (args["image-digest"] && card.imageDigest !== args["image-digest"]) {
      errors.push(
        `imageDigest mismatch: scorecard=${card.imageDigest} expected=${args["image-digest"]} — a rebuilt/mutated image invalidates certification`
      );
    }
  }
  finish(args, gateRows, errors, card);
}

function finish(args, gateRows, errors, card) {
  process.stdout.write(`\nAssessment-generation certification scorecard: ${resolve(args.scorecard)}\n`);
  if (card) {
    process.stdout.write(
      `status=${card.status || "<none>"} boundModelPolicy=${card.boundModelPolicy || "<none>"} ` +
        `promptVersion=${card.promptVersion || "<none>"}\n` +
        `imageDigest=${card.imageDigest || "<none>"} evaluatorVersion=${card.evaluatorVersion || "<none>"}\n\n`
    );
  }
  if (gateRows.length > 0) {
    const header = ["GATE", "PASS", "DETAIL"];
    const printable = gateRows.map((r) => [r.gate, r.pass, r.detail]);
    const widths = header.map((h, i) => Math.max(h.length, ...printable.map((row) => row[i].length)));
    const fmt = (cells) => cells.map((c, i) => c.padEnd(widths[i])).join("  ");
    process.stdout.write(`${fmt(header)}\n${widths.map((w) => "-".repeat(w)).join("  ")}\n`);
    for (const row of printable) process.stdout.write(`${fmt(row)}\n`);
    process.stdout.write("\n");
  }

  if (errors.length > 0) {
    process.stderr.write("ERROR: assessment-generation scorecard verification FAILED:\n");
    for (const e of errors) process.stderr.write(`  - ${e}\n`);
    process.exit(1);
  }
  process.stdout.write(
    "OK: scorecard certifies the assessment-generation pipeline against the pinned image/prompt/model policy.\n"
  );
}

main();
