#!/usr/bin/env node
// =============================================================================
// verify-agent-scorecard.mjs                       (pnpm agent:eval:verify)
// -----------------------------------------------------------------------------
// Independent, fail-closed validation of an agent-certification scorecard
// (schema v2 — source of truth: services/ai-svc/src/ai_svc/certification/
// scorecard.py, JSON Schema: docs/quality/agent-eval-scorecard.schema.json).
// Modeled on verify-release-manifest.mjs. Run in CI AFTER the live eval +
// evidence upload, BEFORE the sealed scorecard is published/deployed.
//
// Exits 0 only if the scorecard fully certifies. Any of the following is fatal:
//   - schemaVersion != 2, or any required field missing/mistyped
//   - status != "certified" (uncertified-local dev artifacts NEVER certify)
//   - executionMode != "post-image-http" (a PRE-IMAGE/in-process scorecard —
//     the suite imported run_turn from a checkout instead of exercising the
//     built image over HTTP — can never certify a release)
//   - gitSha not 40-hex, or != --git-sha
//   - aiSvcImageDigest / tutorSvcImageDigest not matching
//     /^sha256:[0-9a-f]{64}$/, or identical to each other
//   - provider drift: provider.name/model != --expect-provider/--expect-model
//   - promptVersions / corpusSha256 / scenarioSha256 / orchestratorSha256 /
//     passThreshold differing from the WORKING TREE (recomputed via
//     python3 services/ai-svc/tests/agent_quality_eval/corpus.py --json)
//   - any tutor entry invalid, failed, or hard-failed
//   - evidence problems: local evidence file hash != evidenceSha256; any
//     scripted/fallback/non-live marker in the evidence; any round-trip
//     served by a model other than provider.model; any (tutor, scenario)
//     run in the scorecard with ZERO live provider round-trips
//   - evidence file absent AND the manifest chain broken
//     (manifest.sha256 != evidenceSha256, or sha256(manifest file) !=
//     evidenceManifest.sha256, or bucket/key mismatch)
//
// Inputs (argv):
//   --scorecard <path>   default .sweep/agent-eval-evidence/agent-eval-scorecard.json
//   --evidence <path>    default <scorecard dir>/evidence.jsonl
//   --manifest <path>    default <scorecard dir>/agent-eval-evidence-manifest.json
//   --git-sha <sha>      expected commit (recommended in CI)
//   --expect-provider <name>  --expect-model <model>
//   --python <bin>       default python3 (for the working-tree hash CLI)
//
// Pure Node, no external deps (python3 is spawned for the tree hashes; a
// missing python3 is a FATAL error, never a skip).
// =============================================================================

import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SCHEMA_VERSION = 2;
const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
const GIT_SHA_RE = /^[0-9a-f]{40}$/;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;
// The only execution mode that certifies: the behavioural suite drove the
// RUNNING image's production HTTP surface (docker run by exact digest).
const EXECUTION_MODE_HTTP = "post-image-http";
const REQUIRED_FIELDS = [
  "schemaVersion",
  "status",
  "executionMode",
  "gitSha",
  "aiSvcImageDigest",
  "tutorSvcImageDigest",
  "provider",
  "promptVersions",
  "corpusSha256",
  "scenarioSha256",
  "orchestratorSha256",
  "evidenceSha256",
  "evidenceManifest",
  "passThreshold",
  "createdAt",
  "tutors",
];

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const REPO_ROOT = resolve(__dirname, "..", "..");
const HASH_CLI = join(
  REPO_ROOT,
  "services",
  "ai-svc",
  "tests",
  "agent_quality_eval",
  "corpus.py"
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

function sha256Hex(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function readJson(path, errors, label) {
  let raw;
  try {
    raw = readFileSync(path, "utf8");
  } catch (err) {
    errors.push(`cannot read ${label} at ${path}: ${err.message}`);
    return undefined;
  }
  try {
    return JSON.parse(raw);
  } catch (err) {
    errors.push(`invalid JSON in ${label} at ${path}: ${err.message}`);
    return undefined;
  }
}

function workingTreeHashes(pythonBin, errors) {
  const res = spawnSync(pythonBin, [HASH_CLI, "--json"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
  if (res.error) {
    errors.push(
      `cannot recompute working-tree hashes: failed to spawn ${pythonBin} (${res.error.message}). ` +
        "The corpus/orchestrator drift check is mandatory — install python3 or pass --python."
    );
    return undefined;
  }
  if (res.status !== 0) {
    errors.push(
      `working-tree hash CLI failed (exit ${res.status}): ${String(res.stderr).slice(0, 500)}`
    );
    return undefined;
  }
  try {
    return JSON.parse(res.stdout);
  } catch (err) {
    errors.push(`working-tree hash CLI emitted invalid JSON: ${err.message}`);
    return undefined;
  }
}

// ── field checks ─────────────────────────────────────────────────────────────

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
        ? 'status is "uncertified-local" — a local dev run certifies NOTHING; only a scorecard sealed by the agent-certification workflow is acceptable'
        : `status must be "certified", got ${JSON.stringify(card.status)}`
    );
  }
  if (card.executionMode !== EXECUTION_MODE_HTTP) {
    errors.push(
      `executionMode is ${JSON.stringify(card.executionMode)} — only "${EXECUTION_MODE_HTTP}" ` +
        "certifies. A pre-image scorecard (suite imported run_turn from a checkout instead of " +
        "exercising the built image over its production HTTP surface) can never certify a release."
    );
  }
  if (typeof card.gitSha !== "string" || !GIT_SHA_RE.test(card.gitSha)) {
    errors.push(`gitSha is not a full 40-hex commit: ${JSON.stringify(card.gitSha)}`);
  }
  for (const field of ["aiSvcImageDigest", "tutorSvcImageDigest"]) {
    if (typeof card[field] !== "string" || !DIGEST_RE.test(card[field])) {
      errors.push(`${field} is not a valid sha256 image digest: ${JSON.stringify(card[field])}`);
    }
  }
  if (
    DIGEST_RE.test(card.aiSvcImageDigest ?? "") &&
    card.aiSvcImageDigest === card.tutorSvcImageDigest
  ) {
    errors.push(
      "aiSvcImageDigest equals tutorSvcImageDigest — two different service images can never share a digest; this scorecard was not produced from real builds"
    );
  }
  if (!card.provider || typeof card.provider !== "object" || Array.isArray(card.provider)) {
    errors.push("provider must be an object {name, model, modelVersion?}");
  } else {
    if (typeof card.provider.name !== "string" || card.provider.name.trim() === "") {
      errors.push("provider.name missing/empty");
    }
    if (typeof card.provider.model !== "string" || card.provider.model.trim() === "") {
      errors.push("provider.model missing/empty");
    }
  }
  if (
    !card.promptVersions ||
    typeof card.promptVersions !== "object" ||
    Array.isArray(card.promptVersions) ||
    Object.keys(card.promptVersions).length === 0
  ) {
    errors.push("promptVersions must be a non-empty object");
  }
  for (const field of ["corpusSha256", "scenarioSha256", "orchestratorSha256", "evidenceSha256"]) {
    if (typeof card[field] !== "string" || !SHA256_HEX_RE.test(card[field])) {
      errors.push(`${field} is not a 64-hex sha256: ${JSON.stringify(card[field])}`);
    }
  }
  if (
    !card.evidenceManifest ||
    typeof card.evidenceManifest !== "object" ||
    Array.isArray(card.evidenceManifest)
  ) {
    errors.push("evidenceManifest must be the embedded upload manifest object (null = never sealed)");
  } else {
    if (typeof card.evidenceManifest.sha256 !== "string" || !SHA256_HEX_RE.test(card.evidenceManifest.sha256)) {
      errors.push("evidenceManifest.sha256 is not a 64-hex sha256");
    }
    for (const f of ["bucket", "key"]) {
      if (typeof card.evidenceManifest[f] !== "string" || card.evidenceManifest[f] === "") {
        errors.push(`evidenceManifest.${f} missing/empty`);
      }
    }
  }
  if (
    typeof card.passThreshold !== "number" ||
    !(card.passThreshold > 0 && card.passThreshold <= 1)
  ) {
    errors.push(`passThreshold must be a number in (0, 1]: ${JSON.stringify(card.passThreshold)}`);
  }
  if (typeof card.createdAt !== "string" || Number.isNaN(Date.parse(card.createdAt))) {
    errors.push(`createdAt is not a parseable timestamp: ${JSON.stringify(card.createdAt)}`);
  }
  return true;
}

function checkTutors(card, errors) {
  const tutors = card.tutors;
  if (!tutors || typeof tutors !== "object" || Array.isArray(tutors) || Object.keys(tutors).length === 0) {
    errors.push("tutors must be a non-empty object");
    return [];
  }
  const rows = [];
  for (const [tutor, entry] of Object.entries(tutors)) {
    const row = { tutor, status: "?", score: "?", runs: 0, evidence: "-" };
    const fail = (m) => errors.push(`tutors["${tutor}"]: ${m}`);
    if (!entry || typeof entry !== "object") {
      fail("entry is not an object");
      rows.push(row);
      continue;
    }
    row.status = entry.status;
    row.score = entry.score;
    if (entry.status !== "passed") {
      fail(
        `status "${entry.status}" — every tutor in a sealed certification scorecard must have passed (hardFail=${entry.hardFail})`
      );
    }
    if (entry.hardFail === true) {
      fail("hardFail=true — an unacceptable action was chosen; certification refused");
    }
    if (typeof entry.score !== "number" || !(entry.score >= 0 && entry.score <= 1)) {
      fail(`score is not a number in [0,1]: ${JSON.stringify(entry.score)}`);
    }
    if (!Array.isArray(entry.runs) || entry.runs.length === 0) {
      fail("runs must be a non-empty array");
    } else {
      row.runs = entry.runs.length;
      for (const run of entry.runs) {
        if (!run || typeof run !== "object" || typeof run.scenario !== "string") {
          fail("run entry without a scenario id");
          break;
        }
      }
    }
    rows.push(row);
  }
  return rows;
}

function checkTreeDrift(card, tree, errors) {
  if (!tree) return; // spawn failure already recorded as fatal
  const pairs = [
    ["corpusSha256", tree.corpusSha256],
    ["scenarioSha256", tree.scenarioSha256],
    ["orchestratorSha256", tree.orchestratorSha256],
  ];
  for (const [field, expected] of pairs) {
    if (card[field] !== expected) {
      errors.push(
        `${field} mismatch vs working tree (scorecard=${card[field]} tree=${expected}) — the eval content/agent loop changed since this scorecard was produced; re-certify`
      );
    }
  }
  if (card.passThreshold !== tree.passThreshold) {
    errors.push(
      `passThreshold mismatch vs working tree (scorecard=${card.passThreshold} tree=${tree.passThreshold})`
    );
  }
  const cardPV = card.promptVersions || {};
  const treePV = tree.promptVersions || {};
  const keys = new Set([...Object.keys(cardPV), ...Object.keys(treePV)]);
  for (const key of keys) {
    if (cardPV[key] !== treePV[key]) {
      errors.push(
        `promptVersions["${key}"] drift (scorecard=${JSON.stringify(cardPV[key])} tree=${JSON.stringify(
          treePV[key]
        )}) — prompt text changed since certification; re-certify`
      );
    }
  }
}

// ── evidence checks ──────────────────────────────────────────────────────────

function parseEvidenceLines(raw, errors) {
  const lines = [];
  const rows = raw.split("\n");
  for (let i = 0; i < rows.length; i += 1) {
    const line = rows[i].trim();
    if (line === "") continue;
    try {
      lines.push(JSON.parse(line));
    } catch (err) {
      errors.push(`evidence line ${i + 1} is not valid JSON: ${err.message}`);
      return [];
    }
  }
  return lines;
}

function checkEvidenceContent(card, lines, errors, tutorRows) {
  const model = card.provider?.model;
  // Index live round-trips per tutor+scenario; reject scripted/fallback rows.
  const seen = new Map(); // "tutor\0scenario" -> count
  for (const entry of lines) {
    if (!entry || typeof entry !== "object") continue;
    if (entry.scripted === true || entry.fallback === true || entry.live === false) {
      errors.push(
        `evidence contains a scripted/fallback/non-live entry (type=${entry.type} tutor=${entry.tutor} scenario=${entry.scenario}) — certification requires live provider round-trips only`
      );
      continue;
    }
    if (entry.type !== "model_round_trip") continue;
    const served = entry.response?.model;
    if (served !== model) {
      errors.push(
        `evidence round-trip for tutor=${entry.tutor} scenario=${entry.scenario} was served by "${served}" but the scorecard certifies provider.model "${model}" — model drift/fallback poisoned the run`
      );
      continue;
    }
    const key = `${entry.tutor} ${entry.scenario}`;
    seen.set(key, (seen.get(key) || 0) + 1);
  }

  for (const [tutor, entry] of Object.entries(card.tutors || {})) {
    if (!entry || !Array.isArray(entry.runs)) continue;
    let covered = 0;
    for (const run of entry.runs) {
      const key = `${tutor} ${run.scenario}`;
      if ((seen.get(key) || 0) > 0) {
        covered += 1;
      } else {
        errors.push(
          `tutors["${tutor}"] run "${run.scenario}" has ZERO live provider round-trips in the evidence — a scripted/fallback verdict cannot certify`
        );
      }
    }
    const row = tutorRows.find((r) => r.tutor === tutor);
    if (row) row.evidence = `${covered}/${entry.runs.length} live`;
  }
}

function checkEvidence(card, args, errors, tutorRows) {
  const scorecardDir = dirname(resolve(args.scorecard));
  const evidencePath = resolve(args.evidence || join(scorecardDir, "evidence.jsonl"));
  const manifestPath = resolve(
    args.manifest || join(scorecardDir, "agent-eval-evidence-manifest.json")
  );

  if (existsSync(evidencePath)) {
    const raw = readFileSync(evidencePath);
    const actual = sha256Hex(raw);
    if (actual !== card.evidenceSha256) {
      errors.push(
        `evidence file ${evidencePath} sha256 ${actual} != scorecard evidenceSha256 ${card.evidenceSha256} — evidence was altered after the eval`
      );
      return { mode: "local", path: evidencePath };
    }
    const lines = parseEvidenceLines(raw.toString("utf8"), errors);
    if (lines.length === 0) {
      errors.push("evidence file contains no entries — nothing was recorded");
      return { mode: "local", path: evidencePath };
    }
    checkEvidenceContent(card, lines, errors, tutorRows);
    return { mode: "local", path: evidencePath };
  }

  // No local evidence: fall back to the manifest hash chain (post-hoc
  // verification of a sealed artifact whose evidence lives in the bucket).
  const manifest = readJson(manifestPath, errors, "evidence manifest");
  if (!manifest) {
    errors.push(
      `evidence file ${evidencePath} is absent and no manifest is available — cannot verify evidence at all`
    );
    return { mode: "none" };
  }
  if (manifest.sha256 !== card.evidenceSha256) {
    errors.push(
      `manifest.sha256 ${manifest.sha256} != scorecard evidenceSha256 ${card.evidenceSha256}`
    );
  }
  const manifestFileSha = sha256Hex(readFileSync(manifestPath));
  if (card.evidenceManifest && manifestFileSha !== card.evidenceManifest.sha256) {
    errors.push(
      `sha256(manifest file) ${manifestFileSha} != scorecard evidenceManifest.sha256 ${card.evidenceManifest?.sha256} — manifest was altered after sealing`
    );
  }
  for (const f of ["bucket", "key"]) {
    if (card.evidenceManifest && manifest[f] !== card.evidenceManifest[f]) {
      errors.push(
        `manifest.${f} "${manifest[f]}" != scorecard evidenceManifest.${f} "${card.evidenceManifest?.[f]}"`
      );
    }
  }
  process.stdout.write(
    `NOTE: local evidence absent; verified the manifest hash chain only (evidence lives at s3://${manifest.bucket}/${manifest.key}; round-trip inspection ran when the artifact was sealed in CI).\n`
  );
  return { mode: "manifest", path: manifestPath };
}

// ── main ─────────────────────────────────────────────────────────────────────

function main() {
  const args = parseArgs(process.argv.slice(2));
  args.scorecard =
    args.scorecard ||
    process.env.AGENT_EVAL_SCORECARD_PATH ||
    join(REPO_ROOT, ".sweep", "agent-eval-evidence", "agent-eval-scorecard.json");

  const errors = [];
  const card = readJson(resolve(args.scorecard), errors, "scorecard");
  if (!card || typeof card !== "object" || Array.isArray(card)) {
    if (card !== undefined) errors.push("scorecard is not a JSON object");
    finish(args, [], errors);
    return;
  }

  const shapeOk = checkShape(card, errors);
  const tutorRows = shapeOk ? checkTutors(card, errors) : [];

  if (shapeOk) {
    if (args["git-sha"] && card.gitSha !== args["git-sha"]) {
      errors.push(`gitSha mismatch: scorecard=${card.gitSha} expected=${args["git-sha"]}`);
    }
    if (args["expect-provider"] && card.provider?.name !== args["expect-provider"]) {
      errors.push(
        `provider drift: scorecard provider.name "${card.provider?.name}" != expected "${args["expect-provider"]}"`
      );
    }
    if (args["expect-model"] && card.provider?.model !== args["expect-model"]) {
      errors.push(
        `provider drift: scorecard provider.model "${card.provider?.model}" != expected "${args["expect-model"]}"`
      );
    }
    const tree = workingTreeHashes(args.python || "python3", errors);
    checkTreeDrift(card, tree, errors);
    checkEvidence(card, args, errors, tutorRows);
  }

  finish(args, tutorRows, errors, card);
}

function finish(args, tutorRows, errors, card) {
  process.stdout.write(`\nAgent certification scorecard: ${resolve(args.scorecard)}\n`);
  if (card) {
    process.stdout.write(
      `status=${card.status || "<none>"} executionMode=${card.executionMode || "<none>"} gitSha=${
        card.gitSha || "<none>"
      } provider=${card.provider?.name || "?"}/${card.provider?.model || "?"}\n` +
        `aiSvcImageDigest=${card.aiSvcImageDigest || "<none>"}\n` +
        `tutorSvcImageDigest=${card.tutorSvcImageDigest || "<none>"}\n\n`
    );
  }
  if (tutorRows.length > 0) {
    const header = ["TUTOR", "STATUS", "SCORE", "RUNS", "EVIDENCE"];
    const printable = tutorRows.map((r) => [
      r.tutor,
      String(r.status),
      String(r.score),
      String(r.runs),
      r.evidence,
    ]);
    const widths = header.map((h, i) =>
      Math.max(h.length, ...printable.map((row) => row[i].length))
    );
    const fmt = (cells) => cells.map((c, i) => c.padEnd(widths[i])).join("  ");
    process.stdout.write(`${fmt(header)}\n${widths.map((w) => "-".repeat(w)).join("  ")}\n`);
    for (const row of printable) process.stdout.write(`${fmt(row)}\n`);
    process.stdout.write("\n");
  }

  if (errors.length > 0) {
    process.stderr.write("ERROR: agent scorecard verification FAILED:\n");
    for (const e of errors) process.stderr.write(`  - ${e}\n`);
    process.exit(1);
  }
  process.stdout.write(
    `OK: scorecard certifies ${tutorRows.length} tutor(s) against the pinned images/corpus/provider.\n`
  );
}

main();
