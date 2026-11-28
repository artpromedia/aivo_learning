#!/usr/bin/env node
/**
 * Generated-lesson promotion eligibility (C20): which scope a promotion
 * candidate has actually proven, which scope is held and why, and whether the
 * shared staging and production lesson-mode pins may move.
 *
 * TARGET STATE (product-owner direction): `AIVO_LESSON_SCRIPT_MODE=llm_required`
 * for every learner. This tool does not weaken that target and does not move
 * anything toward it by inference. It reads evidence and reports what it
 * proves. It never deploys.
 *
 * It decides nothing that another verifier already decides:
 *
 *   - whether a journey receipt is live evidence for the candidate is decided
 *     by `verifyJourneyEvidence` (scripts/curriculum/journey-evidence.mjs,
 *     C11). Fixture, synthetic, stale, mismatched and fabricated receipts are
 *     refused there; this tool reads the resulting report;
 *   - whether a sealed generated-lesson scorecard certifies an image is
 *     decided by scripts/ci/verify-lesson-scorecard.mjs
 *     (`pnpm lesson:eval:verify`), which this tool runs unchanged;
 *   - whether a values file may pin `llm_required` is decided by
 *     scripts/ci/check-learning-svc-lesson-mode.mjs (C10); the planned edit
 *     is run through that gate before it is offered;
 *   - whether an owned model is qualified for a grade and subject is read
 *     from docs/release/teaching-scope-registry.generated.json.
 *
 * A row (one grade × subject × platform journey of the 672) is ELIGIBLE only
 * when all of these hold, each cited by ID in the output:
 *
 *   1. the candidate manifest is a real `llm_required` candidate built from
 *      this tree's overlay and version pins (not synthetic, not paused);
 *   2. the row's latest verified attempt on THAT candidate is a pass, with a
 *      receipt the C11 verifier accepted as live;
 *   3. the teaching-scope registry shows an owned-model text row `served`
 *      for the row's grade and subject;
 *   4. a sealed scorecard verified for the image digest being promoted, on
 *      the same prompt, model-policy and lesson-schema versions.
 *
 * Every other row is HELD, with the unmet condition named. A row's
 * eligibility never depends on another row: a held cell cannot make a
 * qualified one ineligible.
 *
 * THE SHARED PIN IS NOT A COHORT SELECTOR. learning-svc reads the lesson mode
 * per process, from environment variables; there is no tenant- or
 * cohort-scoped selector. Moving a shared pin changes serving for every
 * learner in that environment. So:
 *
 *   - a shared pin may move only when EVERY row of the ledger is eligible and
 *     this tool verified the receipts itself (`--receipts-dir`);
 *   - a partial eligible scope cannot be promoted by a shared pin. It can
 *     advance in a separate candidate environment
 *     (infra/helm/aivo-service/overlays/learning-svc-generated-lesson-candidate.yaml)
 *     that only the eligible cohort signs into. The held rows stay on their
 *     environment's pin and do not block that;
 *   - production is a separate decision: its pin may move only after the
 *     staging pin is already at the target in the committed values.
 *
 *   node scripts/release/generated-lesson-promotion.mjs \
 *     [--candidate <candidate.json>] \
 *     [--receipts-dir <dir> [--server-evidence <signed export.json>]] \
 *     [--evidence-report <journey-evidence.json>] \
 *     [--scorecard <sealed scorecard.json> --image-digest sha256:<64 hex>] \
 *     [--as-of <ISO time>] [--out-json <path>] [--out-md <path>] \
 *     [--apply staging|production]
 *
 * With no arguments it reports on the committed evidence alone.
 * `--receipts-dir` verifies the receipts now, with the C11 verifier (the
 * signing key is read from AIVO_JOURNEY_EVIDENCE_HMAC_KEY).
 * `--evidence-report` reads a report an earlier verifier run wrote; it shows
 * the scope, and it never moves a pin. `--apply` writes the planned edit to
 * that environment's values file, and refuses unless the pin may move.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalJson } from "../ci/candidate-evidence-core.mjs";
import {
  KILL_SWITCH_FLAG_KEY,
  KILL_SWITCH_KEY,
  LESSON_MODE_KEY,
  PENDING_CERTIFICATION_MODE,
  SERVICE,
  TARGET_MODE,
  checkLearningSvcLessonMode,
  parseTopLevelEnv,
  parseTopLevelMap,
  resolveServiceEnv,
  serviceValuesRel,
} from "../ci/check-learning-svc-lesson-mode.mjs";
import { COMMITTED_LEDGER_REL, readCommittedJourneyLedger } from "../curriculum/committed-journey-ledger.mjs";
import { readJourneyReceipts } from "../curriculum/grade-learner-coverage.mjs";
import {
  EVIDENCE_REPORT_SCHEMA,
  EXPECTED_JOURNEYS,
  GRADE_LABELS,
  PLATFORMS,
  SERVER_EVIDENCE_KEY_ENV,
  candidateProblems,
  verifyJourneyEvidence,
} from "../curriculum/journey-evidence.mjs";
import { CANDIDATE_OVERLAY_REL, LESSON_VERSIONS_REL, candidateFlags } from "./generated-lesson-candidate.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const CHART_REL = "infra/helm/aivo-service";
export const PROMOTION_SCHEMA = "aivo.generated-lesson-promotion/1";
export const FLAGS_CONFIGMAP_REL = "infra/k8s/base/enterprise/feature-flags-configmap.yaml";
export const TEACHING_SCOPE_REGISTRY_REL = "docs/release/teaching-scope-registry.generated.json";
export const SCORECARD_VERIFIER_REL = "scripts/ci/verify-lesson-scorecard.mjs";
export const RENDERED_PIN_TEST_REL = "services/learning-svc/tests/lesson-mode-rendered-helm.test.ts";
export const PROMOTION_TEST_RELS = Object.freeze([
  "scripts/release/__tests__/generated-lesson-promotion.test.mjs",
  "services/learning-svc/tests/lesson-promotion-rendered-helm.test.ts",
  "services/learning-svc/tests/lesson-promotion-serving.test.ts",
]);
export const RUNBOOK_REL = "docs/runbooks/generated-lesson-pilot.md";
export const PROMOTION_ENVIRONMENTS = Object.freeze(["staging", "production"]);
export const COMMITTED_EVIDENCE_SCENARIO = "committed evidence";

const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
const NON_LIVE_MARKER = /^(synthetic|fixture)[-_:.]/i;
const CLOCK_SKEW_MS = 5 * 60_000;

/** Every condition that can hold a row, and what clears it. */
export const ROW_CONDITIONS = Object.freeze({
  no_promotion_candidate: {
    meaning: "No promotion candidate manifest was supplied, so no journey receipt can be bound to one.",
    clears: "Deploy the isolated llm_required candidate, write its manifest (scripts/release/generated-lesson-candidate.mjs) and run the signed-in journeys against it (C12).",
  },
  candidate_not_promotable: {
    meaning: "The candidate manifest is synthetic, was recorded paused, or does not carry this tree's llm_required flags and lesson version pins.",
    clears: "Use a manifest written by scripts/release/generated-lesson-candidate.mjs for a real, serving llm_required candidate on this tree's prompt, model-policy and lesson-schema versions.",
  },
  evidence_not_usable: {
    meaning: "The journey-evidence report is missing, is not for this candidate, is older than the candidate allows, or does not cover the ledger.",
    clears: "Verify the candidate's receipts again with scripts/curriculum/grade-learner-coverage.mjs, or pass --receipts-dir so this tool verifies them.",
  },
  no_verified_live_receipt: {
    meaning: "The row has no receipt the journey-evidence verifier accepted as live evidence for this candidate.",
    clears: "Run the signed-in journey for this grade, subject and platform on the candidate and verify its receipt against the signed server export.",
  },
  latest_attempt_failed: {
    meaning: "The row's latest verified attempt on this candidate failed.",
    clears: "Fix the cause and retest; the first failure stays in the attempt history.",
  },
  latest_attempt_held: {
    meaning: "The row's latest verified attempt on this candidate was held (review or policy).",
    clears: "Resolve the hold, then retest.",
  },
  latest_attempt_unavailable: {
    meaning: "The row's latest verified attempt on this candidate found nothing to serve.",
    clears: "Supply the missing objective content or decide the cell out of scope, then retest.",
  },
  owned_model_not_served: {
    meaning: "The teaching-scope registry shows no owned-model text row in the `served` state for this grade and subject, so the existing model qualification does not cover it.",
    clears: "A serving-path evaluation that passes every category for the pooled cell, and a signed verdict lifting the serving ceiling for learner traffic (ml/evals/coverage/supported-matrix.json; regenerate the registry).",
  },
  sealed_scorecard_not_verified: {
    meaning: "No sealed generated-lesson scorecard verified for the image digest being promoted.",
    clears: "Run the generated-lesson eval against the real model for the exact image digest, seal it, and verify it with pnpm lesson:eval:verify (runbook sections 2 and 3).",
  },
});

/** Every condition that can keep a shared pin where it is. */
export const PIN_CONDITIONS = Object.freeze({
  already_at_target: "The committed values already pin llm_required for this environment; there is nothing to promote.",
  no_promotion_candidate: "No promotion candidate manifest was supplied.",
  candidate_not_promotable: "The candidate manifest cannot be promoted (see the candidate problems).",
  evidence_not_usable: "The journey evidence cannot be used for this candidate (see the evidence problems).",
  evidence_not_reverified: "The evidence was read from a report file. A pin moves only on receipts this tool verified itself: rerun with --receipts-dir.",
  sealed_scorecard_not_verified: "No sealed generated-lesson scorecard verified for the image digest being promoted. Without it the pods refuse to boot under llm_required.",
  scope_empty: "No row is eligible.",
  scope_partial:
    "Only part of the ledger is eligible. The lesson mode is read per process and has no tenant or cohort selector, so a shared pin cannot promote a partial scope: it would also move every held row.",
  staging_pin_not_at_target: "Production is promoted only after the committed staging values already pin llm_required.",
  planned_edit_rejected_by_ci_gate: "The planned edit does not pass scripts/ci/check-learning-svc-lesson-mode.mjs.",
});

const readText = (root, rel) => fs.readFileSync(path.join(root, rel), "utf8");
const isSet = (value) => value !== undefined && value !== null && value !== "";

/* --------------------------- source settings --------------------------- */

function valuesLayers(root, environment) {
  return [`${CHART_REL}/values.yaml`, `${CHART_REL}/values-${environment}.yaml`, serviceValuesRel(environment)]
    .filter((rel) => fs.existsSync(path.join(root, rel)))
    .map((rel) => ({ file: rel, text: readText(root, rel) }));
}

/** Resolve one key of a top-level map across ordered layers, last file wins. */
function resolveMapKey(layers, mapKey, key) {
  let value;
  let source = null;
  for (const layer of layers) {
    const map = parseTopLevelMap(layer.text, mapKey);
    if (map && Object.hasOwn(map, key)) {
      value = map[key];
      source = layer.file;
    }
  }
  return { value, source };
}

/**
 * What the committed deploy files say an environment's learning-svc pods are
 * given. These are SOURCE settings: nothing here was read from a cluster.
 * `layers` and `configMapText` override the files on disk (tests).
 */
export function readPinSource({ environment, root = ROOT, layers, configMapText } = {}) {
  const resolvedLayers = layers ?? valuesLayers(root, environment);
  const file = serviceValuesRel(environment);
  const serviceLayer = resolvedLayers.find((layer) => layer.file === file) ?? null;
  const mode = resolveServiceEnv(resolvedLayers, LESSON_MODE_KEY);
  const flagEnv = resolveServiceEnv(resolvedLayers, KILL_SWITCH_FLAG_KEY);
  const killEnv = resolveServiceEnv(resolvedLayers, KILL_SWITCH_KEY);
  const mapText = configMapText ?? (fs.existsSync(path.join(root, FLAGS_CONFIGMAP_REL)) ? readText(root, FLAGS_CONFIGMAP_REL) : "");
  const mountsFlagsConfigMap = resolvedLayers.some((layer) => /name:\s*aivo-enterprise-flags\b/.test(layer.text));
  const configMapFlag = mountsFlagsConfigMap ? (parseTopLevelMap(mapText, "data") ?? {})[KILL_SWITCH_FLAG_KEY] : undefined;
  // A container `env` entry beats the envFrom ConfigMap copy of the same key.
  const effectiveFlag = isSet(flagEnv.value)
    ? { value: flagEnv.value, source: flagEnv.source }
    : isSet(configMapFlag)
      ? { value: configMapFlag, source: FLAGS_CONFIGMAP_REL }
      : { value: null, source: null };
  const gate = checkLearningSvcLessonMode({ environment, layers: resolvedLayers, requireServiceFile: true });
  const serviceEnv = serviceLayer ? (parseTopLevelEnv(serviceLayer.text) ?? {}) : {};
  return {
    environment,
    file,
    layers: resolvedLayers,
    mode: { value: mode.value ?? null, source: mode.source },
    killSwitchFlag: { inServiceFile: isSet(serviceEnv[KILL_SWITCH_FLAG_KEY]) ? serviceEnv[KILL_SWITCH_FLAG_KEY] : null, effective: effectiveFlag },
    killSwitch: { value: isSet(killEnv.value) ? killEnv.value : null, source: isSet(killEnv.value) ? killEnv.source : null },
    lessonScorecard: {
      enabled: resolveMapKey(resolvedLayers, "lessonScorecard", "enabled"),
      secretName: resolveMapKey(resolvedLayers, "lessonScorecard", "secretName"),
    },
    gate: { status: gate.status, findings: gate.findings.map((finding) => finding.rule) },
  };
}

/**
 * The promotion edit, as text: the pin, the stated kill switch and the
 * sealed-scorecard wiring change together, in the per-service values file.
 * Pure. Throws when the file is not in the shape the edit expects, so an
 * unexpected file is edited by a person, not guessed at.
 */
export function promotedValuesText(text, { secretName }) {
  if (!isSet(secretName)) throw new Error("the promotion edit needs the scorecard Secret name");
  const lines = String(text).split("\n");
  const envStart = lines.findIndex((line) => /^env:\s*(#.*)?$/.test(line));
  if (envStart < 0) throw new Error("values file has no top-level env map");
  let envEnd = lines.length;
  for (let i = envStart + 1; i < lines.length; i += 1) {
    if (/^\S/.test(lines[i]) && !/^#/.test(lines[i])) {
      envEnd = i;
      break;
    }
  }
  const at = (key) => {
    for (let i = envStart + 1; i < envEnd; i += 1) if (new RegExp(`^ {2}${key}:`).test(lines[i])) return i;
    return -1;
  };
  const modeAt = at(LESSON_MODE_KEY);
  if (modeAt < 0) throw new Error(`values file does not pin ${LESSON_MODE_KEY} in env`);
  if (!new RegExp(`^ {2}${LESSON_MODE_KEY}:\\s*"(?:${PENDING_CERTIFICATION_MODE}|llm_test_bridge)"\\s*$`).test(lines[modeAt])) {
    throw new Error(`${LESSON_MODE_KEY} is not pinned "${PENDING_CERTIFICATION_MODE}" in this file; edit it by hand`);
  }
  if (lines.some((line) => /^lessonScorecard:/.test(line))) throw new Error("values file already has a lessonScorecard block; edit it by hand");
  if (at(KILL_SWITCH_KEY) >= 0) throw new Error(`values file states ${KILL_SWITCH_KEY}; decide the pause by hand`);
  lines[modeAt] = `  ${LESSON_MODE_KEY}: "${TARGET_MODE}"`;
  const flagAt = at(KILL_SWITCH_FLAG_KEY);
  const flagLine = `  ${KILL_SWITCH_FLAG_KEY}: "true"`;
  if (flagAt >= 0) lines[flagAt] = flagLine;
  else lines.splice(modeAt + 1, 0, flagLine);
  // After the env block, before the next top-level key.
  let insertAt = lines.length;
  for (let i = envStart + 1; i < lines.length; i += 1) {
    if (/^\S/.test(lines[i]) && !/^#/.test(lines[i])) {
      insertAt = i;
      break;
    }
  }
  lines.splice(insertAt, 0, "lessonScorecard:", "  enabled: true", `  secretName: ${secretName}`, "");
  return lines.join("\n");
}

/**
 * The inverse edit: the pin returned to `authored_only`, with the stated kill
 * switch and the scorecard wiring the promotion added taken out again. This
 * is what reverting the promotion change does to the file. Returning a pin
 * serves authored templates again, which is not the target state; it is a
 * reviewed change (runbook section 7), so no command-line flag writes it.
 * Pure. Throws when the file does not carry the promotion edit.
 */
export function returnedValuesText(text) {
  const lines = String(text).split("\n");
  const modeAt = lines.findIndex((line) => new RegExp(`^ {2}${LESSON_MODE_KEY}:\\s*"${TARGET_MODE}"\\s*$`).test(line));
  const blockAt = lines.findIndex((line) => /^lessonScorecard:\s*$/.test(line));
  if (modeAt < 0 || blockAt < 0) throw new Error("values file does not carry the promotion edit");
  let blockEnd = blockAt + 1;
  while (blockEnd < lines.length && /^ {2}\S/.test(lines[blockEnd])) blockEnd += 1;
  if (lines[blockEnd] === "") blockEnd += 1;
  lines.splice(blockAt, blockEnd - blockAt);
  lines[modeAt] = `  ${LESSON_MODE_KEY}: "${PENDING_CERTIFICATION_MODE}"`;
  if (new RegExp(`^ {2}${KILL_SWITCH_FLAG_KEY}:\\s*"true"\\s*$`).test(lines[modeAt + 1] ?? "")) lines.splice(modeAt + 1, 1);
  return lines.join("\n");
}

/** The exact values a promotion changes for one environment: file, key, from, to. */
function plannedChanges(source, secretName) {
  const flag = source.killSwitchFlag;
  return [
    { file: source.file, key: `env.${LESSON_MODE_KEY}`, from: source.mode.value, to: TARGET_MODE },
    {
      file: source.file,
      key: `env.${KILL_SWITCH_FLAG_KEY}`,
      from: flag.inServiceFile,
      to: "true",
      note:
        flag.inServiceFile === null
          ? `not stated in this file today; the effective value is ${flag.effective.value === null ? "unset" : `"${flag.effective.value}"`}${flag.effective.source ? ` from ${flag.effective.source}` : ""}`
          : null,
    },
    { file: source.file, key: "lessonScorecard.enabled", from: source.lessonScorecard.enabled.value ?? null, to: "true", note: source.lessonScorecard.enabled.source ? `today from ${source.lessonScorecard.enabled.source}` : null },
    { file: source.file, key: "lessonScorecard.secretName", from: source.lessonScorecard.secretName.value ?? null, to: secretName, note: source.lessonScorecard.secretName.source ? `today from ${source.lessonScorecard.secretName.source}` : null },
  ];
}

/* ------------------------- model qualification ------------------------- */

/**
 * Run the existing scorecard verifier, unchanged, on a sealed scorecard file
 * for one image digest. Its exit code is the verdict; nothing is re-decided
 * here. The identifying fields are read back only from a scorecard it passed.
 */
export function verifySealedScorecard({ scorecardPath, imageDigest, root = ROOT } = {}) {
  if (!isSet(scorecardPath)) return { status: "not_supplied", verifier: SCORECARD_VERIFIER_REL, problems: ["no --scorecard was given"] };
  if (!DIGEST_RE.test(String(imageDigest ?? ""))) {
    return { status: "rejected", verifier: SCORECARD_VERIFIER_REL, problems: ["--image-digest sha256:<64 hex> is required: a scorecard certifies one exact image"] };
  }
  const run = spawnSync(process.execPath, [path.join(root, SCORECARD_VERIFIER_REL), "--scorecard", path.resolve(scorecardPath), "--image-digest", imageDigest], {
    encoding: "utf8",
    env: { ...process.env, LESSON_SCORECARD_PATH: "" },
  });
  if (run.status !== 0) {
    const problems = String(run.stderr ?? "")
      .split("\n")
      .filter((line) => line.startsWith("  - "))
      .map((line) => line.slice(4));
    return { status: "rejected", verifier: SCORECARD_VERIFIER_REL, imageDigest, problems: problems.length ? problems : ["the scorecard verifier exited non-zero"] };
  }
  const card = JSON.parse(fs.readFileSync(path.resolve(scorecardPath), "utf8"));
  return {
    status: "verified",
    verifier: SCORECARD_VERIFIER_REL,
    imageDigest: card.imageDigest,
    scorecardSha256: card.sha256,
    sealedAt: card.sealedAt,
    evaluatorVersion: card.evaluatorVersion,
    promptVersion: card.promptVersion,
    boundModelPolicy: card.boundModelPolicy,
    lessonSchemaVersion: card.lessonSchemaVersion,
    problems: [],
  };
}

const cellKey = (subject, gradeLabel) => `${subject}|${gradeLabel}`;

/** Per grade × subject: the owned-model text rows of the teaching-scope registry, as they are. */
function ownedModelByCell(teachingScope) {
  const byCell = new Map();
  for (const cell of teachingScope?.cells ?? []) {
    const states = Object.fromEntries(Object.entries(cell.ownedModel ?? {}).map(([modelId, rows]) => [modelId, rows.text?.state ?? "missing"]));
    byCell.set(cellKey(cell.subject, cell.gradeLabel), {
      states,
      served: Object.keys(states).filter((modelId) => states[modelId] === "served").sort(),
    });
  }
  return byCell;
}

/* ------------------------------ the decision --------------------------- */

function candidateIssues(candidate, expectedFlags) {
  if (candidate == null) return ["no_candidate_manifest"];
  const shape = candidateProblems(candidate);
  if (shape.length) return shape.map((problem) => `manifest:${problem}`);
  const issues = [];
  if (candidate.synthetic === true) issues.push("synthetic");
  if (NON_LIVE_MARKER.test(candidate.candidateId) || NON_LIVE_MARKER.test(candidate.environment)) issues.push("synthetic_or_fixture_name");
  for (const [flag, value] of Object.entries(expectedFlags)) {
    if ((candidate.flags ?? {})[flag] !== value) issues.push(`flag:${flag}`);
  }
  return issues;
}

/** Whether a C11 report can speak for this candidate, this ledger and this moment. */
function evidenceIssues(report, candidate, platformRows, now) {
  if (report == null) return ["no_evidence_report"];
  const issues = [];
  if (report.schema !== EVIDENCE_REPORT_SCHEMA) return ["report_schema"];
  for (const field of ["candidateId", "commit", "environment", "tenantRef", "notBefore", "maxReceiptAgeHours"]) {
    if (report.candidate?.[field] !== candidate[field]) issues.push(`report_candidate_mismatch:${field}`);
  }
  for (const field of ["builds", "flags"]) {
    if (canonicalJson(report.candidate?.[field] ?? {}) !== canonicalJson(candidate[field] ?? {})) issues.push(`report_candidate_mismatch:${field}`);
  }
  if (report.candidate?.synthetic === true) issues.push("report_candidate_synthetic");
  const verifiedAt = Date.parse(report.verifiedAt);
  if (!Number.isFinite(verifiedAt)) issues.push("report_verified_at");
  else if (verifiedAt > now + CLOCK_SKEW_MS) issues.push("report_future_dated");
  else if (now - verifiedAt > candidate.maxReceiptAgeHours * 3_600_000) issues.push("report_stale");
  const cells = Array.isArray(report.cells) ? report.cells : [];
  const ledgerIds = new Set(platformRows.map((row) => row.id));
  if (report.denominator?.complete !== true || cells.length !== platformRows.length || cells.some((cell) => !ledgerIds.has(cell.id)) || new Set(cells.map((cell) => cell.id)).size !== cells.length) {
    issues.push("report_does_not_cover_ledger");
  }
  const passes = cells.filter((cell) => cell.attempts?.length && cell.attempts.at(-1).outcome === "passed" && cell.status === "passed").length;
  if (passes !== report.receipts?.passesAwarded || passes !== report.totals?.resolved?.passed) issues.push("report_inconsistent:pass_totals");
  if (passes > 0 && report.provenance?.serverEvidence !== "verified") issues.push("report_inconsistent:pass_without_verified_server_evidence");
  return issues;
}

function scorecardIssues(scorecard, expectedFlags) {
  if (scorecard == null || scorecard.status === "not_supplied") return ["No sealed scorecard was supplied (--scorecard with --image-digest)."];
  if (scorecard.status !== "verified") return ["The scorecard verifier rejected the scorecard.", ...(scorecard.problems ?? [])];
  const issues = [];
  if (!DIGEST_RE.test(String(scorecard.imageDigest ?? ""))) issues.push("The verification result names no image digest.");
  if (scorecard.promptVersion !== expectedFlags.lessonPromptVersion) issues.push("The scorecard's prompt version is not this tree's.");
  if (scorecard.boundModelPolicy !== expectedFlags.lessonModelPolicyVersion) issues.push("The scorecard's model policy is not this tree's.");
  if (scorecard.lessonSchemaVersion !== expectedFlags.lessonSchemaVersion) issues.push("The scorecard's lesson schema version is not this tree's.");
  return issues;
}

const tally = (rows, keyOf, keys) => {
  const counts = Object.fromEntries(keys.map((key) => [key, 0]));
  for (const row of rows) counts[keyOf(row)] = (counts[keyOf(row)] ?? 0) + 1;
  return counts;
};

/**
 * Decide the promotion scope. Pure: every input is passed in.
 *
 * @param {object}   input
 * @param {object[]} input.platformRows   the ledger's platform rows (the denominator)
 * @param {object|null} input.candidate   aivo.journey-candidate/1, or null when none exists
 * @param {object|null} input.report      aivo.journey-evidence-report/1 for that candidate, or null
 * @param {"reverified"|"report_file"|"none"} input.basis  how the report was obtained
 * @param {object|null} input.scorecard   the result of verifySealedScorecard
 * @param {object}   input.teachingScope  the teaching-scope registry
 * @param {object}   input.pinSources     { staging, production } from readPinSource
 * @param {object}   input.expectedFlags  candidateFlags() of this tree
 * @param {string}   input.secretName     the scorecard Secret the chart mounts
 * @param {number}   input.now            decision time, epoch ms
 * @param {string}   input.scenario       what this decision was computed from (tests label themselves here)
 */
export function decidePromotion({ platformRows, candidate = null, report = null, basis = "none", scorecard = null, teachingScope, pinSources, expectedFlags, secretName, now, scenario }) {
  if (!Array.isArray(platformRows) || platformRows.length === 0) throw new Error("the ledger's platform rows are required: they are the denominator");
  if (!Number.isFinite(now)) throw new Error("decision time is not a valid time");
  if (!isSet(scenario)) throw new Error("a decision states what it was computed from (scenario)");

  const candidateProblemList = candidateIssues(candidate, expectedFlags);
  const usableCandidate = candidateProblemList.length === 0;
  const evidenceProblemList = usableCandidate ? evidenceIssues(report, candidate, platformRows, now) : [];
  const usableEvidence = usableCandidate && evidenceProblemList.length === 0;
  const scorecardProblemList = scorecardIssues(scorecard, expectedFlags);
  const scorecardVerified = scorecardProblemList.length === 0;
  const models = ownedModelByCell(teachingScope);
  const cellById = new Map(usableEvidence ? report.cells.map((cell) => [cell.id, cell]) : []);

  const rows = platformRows.map((row) => {
    const cell = cellById.get(row.id) ?? null;
    const latest = cell?.attempts?.length ? cell.attempts.at(-1) : null;
    const unmet = [];
    if (candidate == null) unmet.push("no_promotion_candidate");
    else if (!usableCandidate) unmet.push("candidate_not_promotable");
    else if (!usableEvidence) unmet.push("evidence_not_usable");
    else if (!latest) unmet.push("no_verified_live_receipt");
    else if (latest.outcome !== "passed" || cell.status !== "passed") unmet.push(`latest_attempt_${cell.status === "passed" ? latest.outcome : cell.status}`);
    const journeyProven = unmet.length === 0;
    const model = models.get(cellKey(row.subject, row.grade)) ?? { states: {}, served: [] };
    if (model.served.length === 0) unmet.push("owned_model_not_served");
    if (!scorecardVerified) unmet.push("sealed_scorecard_not_verified");
    return {
      id: row.id,
      cellId: row.cellId,
      grade: row.grade,
      subject: row.subject,
      platform: row.platform,
      status: cell?.status ?? row.status,
      journeyProven,
      ownedModelServed: model.served,
      unmet,
      // Cited only from the verified report; never inferred.
      receipt: journeyProven
        ? {
            receiptId: latest.receiptId,
            completionId: latest.completionId,
            sessionId: latest.sessionId,
            clientBuild: latest.clientBuild,
            deviceClass: latest.deviceClass,
            firstAttemptStatus: cell.auditStatus,
            attempts: cell.attempts.length,
            evidenceLink: latest.evidenceLink,
          }
        : null,
    };
  });

  const eligible = rows.filter((row) => row.unmet.length === 0);
  const held = rows.filter((row) => row.unmet.length > 0);
  const groups = new Map();
  for (const row of held) {
    const key = row.unmet.join(" + ");
    if (!groups.has(key)) groups.set(key, { unmet: row.unmet, rows: 0, byPlatform: Object.fromEntries(PLATFORMS.map((p) => [p, 0])), rowIds: [] });
    const group = groups.get(key);
    group.rows += 1;
    group.byPlatform[row.platform] = (group.byPlatform[row.platform] ?? 0) + 1;
    group.rowIds.push(row.id);
  }
  const conditionCounts = {};
  for (const row of held) for (const code of row.unmet) conditionCounts[code] = (conditionCounts[code] ?? 0) + 1;

  const fullScope = eligible.length === rows.length && rows.length === EXPECTED_JOURNEYS;
  const partial = eligible.length > 0 && !fullScope;

  const pins = {};
  for (const environment of PROMOTION_ENVIRONMENTS) {
    const source = pinSources[environment];
    const unmet = [];
    const atTarget = source.mode.value === TARGET_MODE;
    let changes = [];
    let gateAfter = null;
    if (atTarget) unmet.push("already_at_target");
    else {
      changes = plannedChanges(source, secretName);
      try {
        const serviceLayer = source.layers.find((layer) => layer.file === source.file);
        const after = promotedValuesText(serviceLayer.text, { secretName });
        gateAfter = checkLearningSvcLessonMode({
          environment,
          layers: source.layers.map((layer) => (layer.file === source.file ? { file: layer.file, text: after } : layer)),
          requireServiceFile: true,
        }).status;
      } catch (err) {
        gateAfter = `not_applicable: ${err.message}`;
      }
      if (gateAfter !== "generated_required") unmet.push("planned_edit_rejected_by_ci_gate");
      if (candidate == null) unmet.push("no_promotion_candidate");
      else if (!usableCandidate) unmet.push("candidate_not_promotable");
      else if (!usableEvidence) unmet.push("evidence_not_usable");
      else if (basis !== "reverified") unmet.push("evidence_not_reverified");
      if (!scorecardVerified) unmet.push("sealed_scorecard_not_verified");
      if (eligible.length === 0) unmet.push("scope_empty");
      else if (!fullScope) unmet.push("scope_partial");
      if (environment === "production" && pinSources.staging.mode.value !== TARGET_MODE) unmet.push("staging_pin_not_at_target");
    }
    const mayMove = unmet.length === 0;
    const flag = source.killSwitchFlag.effective;
    pins[environment] = {
      environment,
      file: source.file,
      key: `env.${LESSON_MODE_KEY}`,
      current: { mode: source.mode.value, pinnedIn: source.mode.source, ciGate: source.gate.status },
      target: TARGET_MODE,
      mayMove,
      unmet,
      // What the committed files give the pod for lesson serving, before and (only if the pin may move) after.
      servingEnv: {
        source: { [LESSON_MODE_KEY]: source.mode.value, [KILL_SWITCH_FLAG_KEY]: flag.value, [KILL_SWITCH_KEY]: source.killSwitch.value },
        killSwitchFlagFrom: flag.source,
        afterPromotion: mayMove ? { [LESSON_MODE_KEY]: TARGET_MODE, [KILL_SWITCH_FLAG_KEY]: "true", [KILL_SWITCH_KEY]: source.killSwitch.value } : null,
      },
      changes,
      ciGateAfterPlannedEdit: gateAfter,
      sameChange: atTarget
        ? []
        : [
            `${RENDERED_PIN_TEST_REL}: the "${environment}: the shared pin still renders authored_only" assertions state the new pin instead.`,
            `${source.file}: the pin notes at the end of the file describe the promoted state.`,
            `The "committed evidence" cases of ${PROMOTION_TEST_RELS.join(", ")} state the new record instead of today's.`,
            "pnpm release:adaptive-policy && pnpm release:adaptive-scope: regenerate the records that quote the pin.",
          ],
      rollback: {
        pause: {
          control: KILL_SWITCH_KEY,
          set: "true",
          command: `kubectl -n <namespace> set env deployment/${SERVICE} ${KILL_SWITCH_KEY}=true`,
          then: `commit ${KILL_SWITCH_KEY}: "true" to ${source.file} so the next deploy keeps the pause`,
          effect:
            "Lesson serving is PAUSED: a fresh lesson start answers 503 lesson_generation_paused. No model call, no session, no authored substitute. A saved session resumes on the script and versions it was served with.",
        },
        returnPin: {
          control: `revert the promotion edit to ${source.file}`,
          effect:
            "The environment serves authored_only again (pending certification). That is not the target state: it needs the same approval as the promotion, and a pause comes first. A session already served a generated lesson still resumes on that lesson.",
        },
        runbook: `${RUNBOOK_REL} sections 6 and 7`,
      },
      stillRequires: [
        "The sealed scorecard published as the Secret in this environment's namespace; the tool cannot see a cluster.",
        "The image digest the scorecard certifies is the image built from the candidate commit (release manifest).",
        "The named reviewer sign-off the eval prints, and the authorized release process. This tool approves nothing.",
        `The stop conditions in ${RUNBOOK_REL} section 8 are clear.`,
        ...(environment === "production" ? ["A separate production decision on the release evidence, after staging has run clean."] : []),
      ],
    };
  }

  const simulatorPasses = eligible.filter((row) => row.receipt.deviceClass === "simulator").length;
  return {
    schema: PROMOTION_SCHEMA,
    scenario,
    decidedAt: new Date(now).toISOString(),
    targetMode: TARGET_MODE,
    candidate:
      candidate == null
        ? null
        : {
            candidateId: candidate.candidateId ?? null,
            commit: candidate.commit ?? null,
            environment: candidate.environment ?? null,
            tenantRef: candidate.tenantRef ?? null,
            builds: candidate.builds ?? null,
            flags: candidate.flags ?? null,
            synthetic: candidate.synthetic === true,
          },
    candidateProblems: candidateProblemList,
    expectedCandidateFlags: expectedFlags,
    evidence: {
      basis: usableCandidate && report != null ? basis : "none",
      ledger: { rows: platformRows.length, expected: EXPECTED_JOURNEYS },
      report:
        usableCandidate && report != null
          ? {
              schema: report.schema ?? null,
              verifiedAt: report.verifiedAt ?? null,
              serverEvidence: report.provenance?.serverEvidence ?? null,
              serverEvidenceReason: report.provenance?.reason ?? null,
              receipts: report.receipts ?? null,
              resolved: report.totals?.resolved ?? null,
            }
          : null,
      problems: evidenceProblemList,
    },
    modelQualification: {
      sealedScorecard: {
        status: scorecardVerified ? "verified" : (scorecard?.status ?? "not_supplied") === "verified" ? "rejected" : (scorecard?.status ?? "not_supplied"),
        verifier: SCORECARD_VERIFIER_REL,
        imageDigest: scorecardVerified ? scorecard.imageDigest : null,
        scorecardSha256: scorecardVerified ? scorecard.scorecardSha256 : null,
        sealedAt: scorecardVerified ? scorecard.sealedAt : null,
        promptVersion: scorecardVerified ? scorecard.promptVersion : null,
        boundModelPolicy: scorecardVerified ? scorecard.boundModelPolicy : null,
        lessonSchemaVersion: scorecardVerified ? scorecard.lessonSchemaVersion : null,
        problems: scorecardProblemList,
      },
      ownedModels: {
        source: TEACHING_SCOPE_REGISTRY_REL,
        registryInputs: teachingScope?.inputs ?? null,
        cellsWithAServedTextRow: [...models.values()].filter((entry) => entry.served.length > 0).length,
        cells: models.size,
        textRowStates: teachingScope?.counts ? Object.fromEntries(Object.entries(teachingScope.counts).map(([modelId, byModality]) => [modelId, byModality.text])) : null,
        signedCeilings: teachingScope?.signedCeilings ?? null,
        limit: "The registry holds one row per owned model, grade and subject. It does not record which model wrote a given lesson; the sealed scorecard's eval observes that.",
      },
    },
    scope: {
      unit: "one grade × subject × platform journey of the ledger",
      counts: {
        rows: rows.length,
        eligible: eligible.length,
        held: held.length,
        journeyProven: rows.filter((row) => row.journeyProven).length,
        eligibleByPlatform: tally(eligible, (row) => row.platform, PLATFORMS),
        eligibleByGrade: tally(eligible, (row) => row.grade, GRADE_LABELS),
        heldByCondition: conditionCounts,
        eligibleOnSimulator: simulatorPasses,
      },
      eligible: eligible.map(({ id, cellId, grade, subject, platform, ownedModelServed, receipt }) => ({ id, cellId, grade, subject, platform, ownedModelServed, ...receipt })),
      held: [...groups.values()],
      conditions: Object.fromEntries(Object.keys(conditionCounts).map((code) => [code, ROW_CONDITIONS[code]])),
    },
    selector: {
      granularity: "process",
      cohortRouting: false,
      statement:
        "learning-svc reads AIVO_LESSON_SCRIPT_MODE per process, from environment variables. There is no tenant- or cohort-scoped selector, so a shared pin moves every learner in the environment at once.",
      eligibleCohortAdvancesBy: eligible.length === 0 ? "nothing_to_advance" : fullScope ? "shared_pin" : "separate_environment",
      partialScope: {
        applies: partial,
        sharedPin: "A partial scope cannot be promoted by a shared pin.",
        operatorOption:
          `Serve the eligible cohort from a separate candidate environment: its own namespace, database, credentials and media buckets, deployed with ${CANDIDATE_OVERLAY_REL}, ` +
          "with only that cohort's tenants signed into it. Held rows stay on their environment's incumbent pin and do not block it. No cohort routing is added to a shared environment.",
      },
    },
    pins,
    pinConditions: Object.fromEntries(
      [...new Set(PROMOTION_ENVIRONMENTS.flatMap((environment) => pins[environment].unmet))].map((code) => [code, PIN_CONDITIONS[code]]),
    ),
    releaseOwnerDecisions: simulatorPasses > 0 ? [`${simulatorPasses} eligible rows passed on a simulator. Whether a simulator pass is enough for release is the release owner's decision.`] : [],
    observed: {
      fromSource: [
        ...PROMOTION_ENVIRONMENTS.flatMap((environment) => pinSources[environment].layers.map((layer) => layer.file)),
        FLAGS_CONFIGMAP_REL,
        CANDIDATE_OVERLAY_REL,
        LESSON_VERSIONS_REL,
        COMMITTED_LEDGER_REL,
        TEACHING_SCOPE_REGISTRY_REL,
      ].filter((file, index, all) => all.indexOf(file) === index),
      live: [],
      notObservable: [
        "The environment variables of running learning-svc pods in staging and production.",
        "The aivo-enterprise-flags ConfigMap as applied in a cluster, and any tenant flag override.",
        "Whether a scorecard Secret exists in any namespace, and what image digest is deployed.",
        "The model gateway, its serving ceilings as deployed, and whether a generated-lesson eval has run.",
        "Any candidate environment: none is recorded in this repository.",
      ],
    },
  };
}

/* ------------------------------ rendering ------------------------------ */

const code = (value) => (value === null || value === undefined ? "unset" : `\`${value}\``);
const list = (items) => (items.length ? items.map((item) => `- ${item}`) : ["- None."]);

/** A people-readable rendering of the decision. It adds nothing the decision does not hold. */
export function renderPromotionMarkdown(decision) {
  const { scope, pins, candidate, evidence, modelQualification: model } = decision;
  const card = model.sealedScorecard;
  const lines = [
    "# Generated-lesson promotion record",
    "",
    `Generated by \`scripts/release/generated-lesson-promotion.mjs\` from: ${decision.scenario}. Do not edit by hand.`,
    "",
    `Decided at ${decision.decidedAt}. Target mode for every environment: \`${decision.targetMode}\`.`,
    "",
    "## Result",
    "",
    `- Eligible scope: ${scope.counts.eligible} of ${scope.counts.rows} journeys.`,
    `- Held: ${scope.counts.held} of ${scope.counts.rows} journeys.`,
    ...PROMOTION_ENVIRONMENTS.map((environment) => `- ${environment} pin (\`${pins[environment].file}\`): ${pins[environment].mayMove ? "MAY MOVE to" : "STAYS at"} \`${pins[environment].mayMove ? decision.targetMode : pins[environment].current.mode}\`.`),
    "- Nothing was deployed and no pin was changed by producing this record.",
    "",
    "## Promotion candidate",
    "",
    ...(candidate
      ? [
          `Candidate \`${candidate.candidateId}\` at commit \`${candidate.commit}\` in \`${candidate.environment}\`${candidate.synthetic ? " (SYNTHETIC)" : ""}.`,
          "",
          "Problems:",
          ...list(decision.candidateProblems.map((problem) => `\`${problem}\``)),
        ]
      : ["None. No candidate manifest was supplied, and none is recorded in this repository."]),
    "",
    "## Journey evidence",
    "",
    `Ledger: ${evidence.ledger.rows} journeys (expected ${evidence.ledger.expected}), from \`${COMMITTED_LEDGER_REL}\`.`,
    ...(evidence.report
      ? [
          `Basis: \`${evidence.basis}\`. Verified at ${evidence.report.verifiedAt}. Server evidence: ${evidence.report.serverEvidence}${evidence.report.serverEvidenceReason ? ` (${evidence.report.serverEvidenceReason})` : ""}.`,
          `Receipts read ${evidence.report.receipts?.read}, accepted as live ${evidence.report.receipts?.acceptedLive}, refused as fixture or synthetic ${evidence.report.receipts?.refusedNonLive}, rejected ${evidence.report.receipts?.rejected}, passes awarded ${evidence.report.receipts?.passesAwarded}.`,
          "",
          "Problems:",
          ...list(evidence.problems.map((problem) => `\`${problem}\``)),
        ]
      : ["No journey-evidence report: no journey has been verified against a promotion candidate."]),
    "",
    "## Model qualification",
    "",
    `Sealed generated-lesson scorecard (\`${card.verifier}\`): **${card.status}**.`,
    ...(card.status === "verified"
      ? [`Image \`${card.imageDigest}\`, scorecard sha256 \`${card.scorecardSha256}\`, sealed ${card.sealedAt}; prompt \`${card.promptVersion}\`, model policy \`${card.boundModelPolicy}\`, lesson schema \`${card.lessonSchemaVersion}\`.`]
      : list(card.problems)),
    "",
    `Owned-model qualification (\`${model.ownedModels.source}\`): ${model.ownedModels.cellsWithAServedTextRow} of ${model.ownedModels.cells} grade × subject cells have an owned-model text row in the \`served\` state.`,
    ...(model.ownedModels.textRowStates
      ? [
          "",
          "| Owned model | Served | Evaluated, limited | Held | Missing | Signed ceiling |",
          "| --- | ---: | ---: | ---: | ---: | --- |",
          ...Object.entries(model.ownedModels.textRowStates).map(([modelId, states]) => {
            const ceiling = model.ownedModels.signedCeilings?.[modelId];
            return `| ${modelId} | ${states.served} | ${states.evaluated_limited} | ${states.held} | ${states.missing} | ${ceiling ? `${ceiling.name}: stage ${ceiling.maxStage}, data classes ${ceiling.allowedDataClasses.join(", ")}` : "none recorded"} |`;
          }),
        ]
      : []),
    "",
    model.ownedModels.limit,
    "",
    "## Eligible scope",
    "",
    ...(scope.eligible.length
      ? [
          "| Journey | Receipt | Completion | Build | Device class | First attempt | Owned model served |",
          "| --- | --- | --- | --- | --- | --- | --- |",
          ...scope.eligible.map((row) => `| ${row.id} | ${row.receiptId} | ${row.completionId} | ${row.clientBuild} | ${row.deviceClass} | ${row.firstAttemptStatus} | ${row.ownedModelServed.join(", ")} |`),
        ]
      : ["None. No journey is eligible for promotion."]),
    "",
    "## Held scope",
    "",
    ...(scope.held.length
      ? [
          "| Journeys | Web | iOS | Android | Unmet conditions |",
          "| ---: | ---: | ---: | ---: | --- |",
          ...scope.held.map((group) => `| ${group.rows} | ${group.byPlatform.web} | ${group.byPlatform.ios} | ${group.byPlatform.android} | ${group.unmet.map((entry) => `\`${entry}\``).join(", ")} |`),
          "",
          "| Unmet condition | Journeys | Meaning | What clears it |",
          "| --- | ---: | --- | --- |",
          ...Object.entries(scope.conditions).map(([entry, text]) => `| \`${entry}\` | ${scope.counts.heldByCondition[entry]} | ${text.meaning} | ${text.clears} |`),
          "",
          "The journey IDs in each group are in the JSON record.",
        ]
      : ["None."]),
    "",
    "## Why a partial scope cannot use a shared pin",
    "",
    decision.selector.statement,
    "",
    `${decision.selector.partialScope.sharedPin} ${decision.selector.partialScope.operatorOption}`,
    "",
    `For this decision the eligible cohort advances by: \`${decision.selector.eligibleCohortAdvancesBy}\`.`,
    "",
    ...PROMOTION_ENVIRONMENTS.flatMap((environment) => {
      const pin = pins[environment];
      return [
        `## ${environment[0].toUpperCase()}${environment.slice(1)} pin`,
        "",
        `File \`${pin.file}\`, key \`${pin.key}\`. Today: ${code(pin.current.mode)} (pinned in \`${pin.current.pinnedIn}\`; CI gate: \`${pin.current.ciGate}\`). Target: \`${pin.target}\`.`,
        "",
        `**${pin.mayMove ? "The pin may move." : "The pin does not move."}**`,
        "",
        "Unmet conditions:",
        ...list(pin.unmet.map((entry) => `\`${entry}\`: ${decision.pinConditions[entry]}`)),
        "",
        "Lesson-serving settings the committed files give the pod:",
        "",
        "| Variable | From source today | After promotion |",
        "| --- | --- | --- |",
        ...Object.keys(pin.servingEnv.source).map((name) => `| ${name} | ${code(pin.servingEnv.source[name])}${name === KILL_SWITCH_FLAG_KEY && pin.servingEnv.killSwitchFlagFrom ? ` (${pin.servingEnv.killSwitchFlagFrom})` : ""} | ${pin.servingEnv.afterPromotion ? code(pin.servingEnv.afterPromotion[name]) : "not promoted"} |`),
        "",
        "Exact values a promotion changes (one edit; none of it is applied by this record):",
        "",
        ...(pin.changes.length
          ? [
              "| File | Key | From | To | Note |",
              "| --- | --- | --- | --- | --- |",
              ...pin.changes.map((change) => `| ${change.file} | ${change.key} | ${change.from === null ? "not set" : `"${change.from}"`} | "${change.to}" | ${change.note ?? ""} |`),
              "",
              `The CI gate's verdict on that edit: \`${pin.ciGateAfterPlannedEdit}\`.`,
              "",
              "In the same change:",
              ...list(pin.sameChange),
            ]
          : ["None."]),
        "",
        "Rollback control:",
        `- Pause: \`${pin.rollback.pause.command}\`, then ${pin.rollback.pause.then}. ${pin.rollback.pause.effect}`,
        `- Return the pin: ${pin.rollback.returnPin.control}. ${pin.rollback.returnPin.effect}`,
        `- Procedure: ${pin.rollback.runbook}.`,
        "",
        "Still required, and not checked by this tool:",
        ...list(pin.stillRequires),
        "",
      ];
    }),
    ...(decision.releaseOwnerDecisions.length ? ["## Release owner decisions", "", ...list(decision.releaseOwnerDecisions), ""] : []),
    "## Effective settings",
    "",
    "Read from committed source files:",
    ...list(decision.observed.fromSource.map((file) => `\`${file}\``)),
    "",
    `Observed live: ${decision.observed.live.length ? decision.observed.live.join(", ") : "none."}`,
    "",
    "Not observable from here:",
    ...list(decision.observed.notObservable),
    "",
  ];
  return lines.join("\n");
}

/* --------------------------------- CLI --------------------------------- */

/**
 * Gather the inputs from the working tree and decide. `options` mirror the
 * command line. Returns the decision; writes nothing.
 */
export function decideFromTree({ root = ROOT, candidatePath, receiptsDir, serverEvidencePath, evidenceReportPath, scorecardPath, imageDigest, now = Date.now(), serverEvidenceKey = null, scenario } = {}) {
  if (receiptsDir && evidenceReportPath) throw new Error("give --receipts-dir or --evidence-report, not both");
  if ((receiptsDir || evidenceReportPath) && !candidatePath) throw new Error("journey evidence is bound to a candidate: --candidate is required");
  const ledger = readCommittedJourneyLedger(root);
  const overlayText = readText(root, CANDIDATE_OVERLAY_REL);
  const expectedFlags = candidateFlags({ overlayText, versionsText: readText(root, LESSON_VERSIONS_REL) });
  const secretName = (parseTopLevelMap(overlayText, "lessonScorecard") ?? {}).secretName;
  const candidate = candidatePath ? JSON.parse(fs.readFileSync(path.resolve(candidatePath), "utf8")) : null;
  let report = null;
  let basis = "none";
  if (candidate && receiptsDir && candidateProblems(candidate).length === 0) {
    const { receipts, sources } = readJourneyReceipts(path.resolve(receiptsDir));
    report = verifyJourneyEvidence({
      platformRows: ledger.platformRows,
      receipts,
      sources,
      candidate,
      serverEvidence: serverEvidencePath ? JSON.parse(fs.readFileSync(path.resolve(serverEvidencePath), "utf8")) : null,
      serverEvidenceKey,
      now,
    });
    basis = "reverified";
  } else if (candidate && evidenceReportPath) {
    report = JSON.parse(fs.readFileSync(path.resolve(evidenceReportPath), "utf8"));
    basis = "report_file";
  }
  return decidePromotion({
    platformRows: ledger.platformRows,
    candidate,
    report,
    basis,
    scorecard: verifySealedScorecard({ scorecardPath, imageDigest, root }),
    teachingScope: JSON.parse(readText(root, TEACHING_SCOPE_REGISTRY_REL)),
    pinSources: Object.fromEntries(PROMOTION_ENVIRONMENTS.map((environment) => [environment, readPinSource({ environment, root })])),
    expectedFlags,
    secretName,
    now,
    scenario: scenario ?? (candidate ? `candidate ${candidate.candidateId ?? "unknown"} (${basis})` : COMMITTED_EVIDENCE_SCENARIO),
  });
}

/** Write the planned edit for one environment. Refuses unless the decision says that pin may move. */
export function applyPromotion(decision, environment, { root = ROOT } = {}) {
  const pin = decision.pins[environment];
  if (!pin) throw new Error(`unknown environment ${environment}; expected ${PROMOTION_ENVIRONMENTS.join(" or ")}`);
  if (!pin.mayMove) throw new Error(`the ${environment} pin does not move: ${pin.unmet.join(", ")}`);
  const file = path.join(root, pin.file);
  const secretName = pin.changes.find((change) => change.key === "lessonScorecard.secretName").to;
  fs.writeFileSync(file, promotedValuesText(fs.readFileSync(file, "utf8"), { secretName }));
  return pin.file;
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith("--") && argv[i + 1] !== undefined && !argv[i + 1].startsWith("--")) args[a.slice(2)] = argv[(i += 1)];
    else throw new Error(`unexpected argument ${a}`);
  }
  return args;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const args = parseArgs(process.argv.slice(2));
    const now = args["as-of"] === undefined ? Date.now() : Date.parse(args["as-of"]);
    if (!Number.isFinite(now)) throw new Error(`--as-of is not a time: ${args["as-of"]}`);
    const decision = decideFromTree({
      candidatePath: args.candidate,
      receiptsDir: args["receipts-dir"],
      serverEvidencePath: args["server-evidence"],
      evidenceReportPath: args["evidence-report"],
      scorecardPath: args.scorecard,
      imageDigest: args["image-digest"],
      serverEvidenceKey: process.env[SERVER_EVIDENCE_KEY_ENV] ?? null,
      now,
    });
    if (args["out-json"]) {
      fs.mkdirSync(path.dirname(path.resolve(args["out-json"])), { recursive: true });
      fs.writeFileSync(path.resolve(args["out-json"]), `${JSON.stringify(decision, null, 2)}\n`);
    }
    if (args["out-md"]) {
      fs.mkdirSync(path.dirname(path.resolve(args["out-md"])), { recursive: true });
      fs.writeFileSync(path.resolve(args["out-md"]), renderPromotionMarkdown(decision));
    }
    const { counts } = decision.scope;
    console.log(
      `generated-lesson-promotion: ${counts.eligible} of ${counts.rows} journeys eligible, ${counts.held} held; ` +
        PROMOTION_ENVIRONMENTS.map((environment) => `${environment} pin ${decision.pins[environment].mayMove ? "may move" : `stays (${decision.pins[environment].unmet.join(", ")})`}`).join("; "),
    );
    if (args.apply) console.log(`generated-lesson-promotion: wrote the promotion edit to ${applyPromotion(decision, args.apply)}`);
  } catch (err) {
    console.error(`generated-lesson-promotion: ${err.message}`);
    process.exit(1);
  }
}
