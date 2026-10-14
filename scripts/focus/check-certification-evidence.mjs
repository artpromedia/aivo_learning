#!/usr/bin/env node
/**
 * scripts/focus/check-certification-evidence.mjs  (pnpm focus:certification)
 *
 * FAIL-CLOSED gate for AIVO Focus PHYSICAL certification. Reads
 * docs/release/focus-certification-evidence.json and exits nonzero unless
 * EVERY target carries a real, referenced, complete run on real hardware.
 * There is no waiver mechanism and no partial credit: the day-one state of
 * the ledger is "every run absent", so this gate FAILS today by design —
 * that is the honest answer until certification actually happens on devices.
 *
 * What a RECORDED RUN must contain (schema authoritative here):
 *   {
 *     "buildId":     string   — the exact build under test (EAS build id /
 *                              AivoOS image name). Never "latest".
 *     "gitSha":      hex40    — the commit the build was cut from.
 *     "deviceModel": string   — the physical device (e.g. "AIVO Pad P1",
 *                              "Pixel Tablet", "iPad 10th gen").
 *     "osVersion":   string   — OS build under test.
 *     "capability":  string   — the FocusCapability the run certified; must
 *                              be the right one for the target.
 *     "result":      "passed" — anything else is not a pass. A failed run is
 *                              recorded as "failed" and the gate stays red.
 *     "startedAt":   iso8601
 *     "completedAt": iso8601  — must be >= startedAt.
 *     "evidenceRef": string   — where a HUMAN can verify the run: CI run
 *                              URL, signed run record, artifact/video hash.
 *     "operator":    string   — who ran it (name or handle, not a bot).
 *     "steps":       [{ "id": string, "result": "passed"|"failed",
 *                       "at": iso8601, "note"?: string }]
 *                    — one entry per requiredSteps id, in any order, ALL
 *                      passed. A missing or failed step fails the target:
 *                      certification cannot pass with a skipped step.
 *   }
 *
 * The EXECUTABLE PROCEDURES live in docs/focus/certification.md; print one
 * with `--runbook <target>` (step ids match requiredSteps exactly).
 *
 * CANDIDATE BINDING + FRESHNESS (audit F12): a syntactically valid run is
 * not evidence FOR THE RELEASE UNDER REVIEW unless it certifies that exact
 * source. Pass `--sha <hex40>` (or env AIVO_CANDIDATE_SHA) and every run's
 * gitSha must EQUAL it — a run for any other commit is rejected as
 * stale/mismatched proof, however green it looks. Runs also age out:
 * completedAt older than --max-age-days (default 30) is rejected, because
 * hardware truth decays as OS updates, entitlements and builds move.
 * Release qualification (Code 7) MUST invoke this gate with the candidate
 * sha; the unbound mode remains for day-to-day ledger hygiene only.
 *
 * Exit codes (mirrors scripts/aivoos/check-release-evidence.mjs):
 *   0 — every target certified: physical certification COMPLETE. This is
 *       evidence a release owner may cite when flipping
 *       physicalDeviceCertification in focus-external-requirements.json;
 *       this script NEVER writes that file.
 *   3 — gate FAILED CLOSED: one or more targets missing/incomplete (the
 *       expected state until hardware runs land; every gap is listed).
 *   1 — broken input (missing/unparseable/schema-invalid ledger) — fix the
 *       file, do not bypass.
 *
 * Writes .sweep/findings-focus-certification.json in the house findings
 * shape so the gap list is machine-readable.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  TARGET_STEPS,
  distributionEntitlementProblems,
  signingProblems,
} from "./certification-contract.mjs";

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), "..", "..");

const LEDGER_REL = "docs/release/focus-certification-evidence.json";
const evidenceAt = process.argv.indexOf("--evidence");
const LEDGER_FILE =
  evidenceAt >= 0
    ? path.resolve(process.argv[evidenceAt + 1] ?? "")
    : path.join(ROOT, LEDGER_REL);
const PROCEDURE_REL = "docs/focus/certification.md";
const SCRIPT_NAME = "focus-certification";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

/** The five certification targets and the capability each must certify. */
const EXPECTED_TARGETS = {
  aivoPadUserBuild: "aivoos_verified",
  managedAndroidDeviceOwner: "managed_android_lock_task",
  standardAndroidPinning: "android_screen_pinning",
  iosFamilyControlsDev: "ios_family_controls",
  iosTestFlightDistribution: "ios_family_controls",
};

const args = process.argv.slice(2);
const QUIET = args.includes("--quiet");
const runbookAt = args.indexOf("--runbook");

/** Candidate binding (audit F12): --sha wins over env; empty = unbound. */
const shaAt = args.indexOf("--sha");
const CANDIDATE_SHA = (
  shaAt >= 0 ? args[shaAt + 1] : (process.env.AIVO_CANDIDATE_SHA ?? "")
).trim();
const manifestAt = args.indexOf("--manifest-sha256");
const CANDIDATE_MANIFEST = (
  manifestAt >= 0
    ? args[manifestAt + 1]
    : (process.env.AIVO_CANDIDATE_MANIFEST_SHA256 ?? "")
).trim();

/** Freshness policy (audit F12): hardware evidence ages out. */
const maxAgeAt = args.indexOf("--max-age-days");
const MAX_AGE_DAYS = Number.parseFloat(
  (maxAgeAt >= 0
    ? args[maxAgeAt + 1]
    : (process.env.AIVO_EVIDENCE_MAX_AGE_DAYS ?? "30")) ?? "30",
);

const findings = [];
const gap = (message, severity = "P1") =>
  findings.push({
    severity,
    file: LEDGER_REL,
    line: 1,
    message,
    evidence: null,
  });

function fail(code, summary) {
  try {
    fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
    fs.writeFileSync(
      FINDINGS_FILE,
      JSON.stringify({ script: SCRIPT_NAME, findings, summary }, null, 2) +
        "\n",
    );
  } catch {
    /* findings file is best-effort; the exit code is the contract */
  }
  if (!QUIET) console.error(`${SCRIPT_NAME}: ${summary}`);
  process.exit(code);
}

/* ----------------------------- runbook mode ------------------------------ */

if (runbookAt >= 0) {
  const target = args[runbookAt + 1];
  const doc = fs.readFileSync(path.join(ROOT, PROCEDURE_REL), "utf8");
  const anchors = {
    aivoPadUserBuild: "## AIVO Pad user build",
    managedAndroidDeviceOwner: "## Managed Android Device Owner",
    standardAndroidPinning: "## Standard Android pinning",
    iosFamilyControlsDev: "## iOS Family Controls (development entitlement)",
    iosTestFlightDistribution: "## iOS TestFlight (distribution entitlement)",
  };
  const anchor = anchors[target];
  if (!anchor) {
    console.error(
      `unknown target "${target}". Targets: ${Object.keys(anchors).join(", ")}`,
    );
    process.exit(1);
  }
  const start = doc.indexOf(anchor);
  if (start < 0) {
    console.error(
      `procedure anchor missing from ${PROCEDURE_REL} — the doc and this script drifted`,
    );
    process.exit(1);
  }
  const next = doc.indexOf("\n## ", start + anchor.length);
  console.log(doc.slice(start, next > 0 ? next : undefined).trimEnd());
  process.exit(0);
}

/* ------------------------------ validation ------------------------------- */

let raw;
try {
  raw = fs.readFileSync(LEDGER_FILE, "utf8");
} catch {
  gap(`${LEDGER_REL} is missing — absence is never success`, "P0");
  fail(1, `${LEDGER_REL} missing`);
}
let ledger;
try {
  ledger = JSON.parse(raw);
} catch (error) {
  gap(`${LEDGER_REL} is unparseable: ${error.message}`, "P0");
  fail(1, `${LEDGER_REL} unparseable`);
}
if (
  !ledger ||
  typeof ledger !== "object" ||
  typeof ledger.targets !== "object" ||
  ledger.targets === null
) {
  gap(`${LEDGER_REL} has no "targets" object`, "P0");
  fail(1, "schema invalid");
}

const HEX40 = /^[0-9a-f]{40}$/i;
const iso = (value) =>
  typeof value === "string" && Number.isFinite(Date.parse(value));

if (CANDIDATE_SHA && !HEX40.test(CANDIDATE_SHA)) {
  gap(
    `--sha/AIVO_CANDIDATE_SHA "${CANDIDATE_SHA}" is not a full 40-hex commit`,
    "P0",
  );
  fail(1, "candidate sha invalid");
}
if (CANDIDATE_MANIFEST && !/^[0-9a-f]{64}$/.test(CANDIDATE_MANIFEST)) {
  gap("candidate manifest must be a full lowercase SHA256", "P0");
  fail(1, "candidate manifest invalid");
}
if (!Number.isFinite(MAX_AGE_DAYS) || MAX_AGE_DAYS <= 0) {
  gap(
    `--max-age-days must be a positive number (got ${JSON.stringify(MAX_AGE_DAYS)})`,
    "P0",
  );
  fail(1, "max-age policy invalid");
}

let pending = 0;
let broken = 0;

for (const [name, expectedCapability] of Object.entries(EXPECTED_TARGETS)) {
  const target = ledger.targets[name];
  if (!target || typeof target !== "object") {
    gap(`target "${name}" is missing from the ledger`, "P0");
    broken += 1;
    continue;
  }
  const required = TARGET_STEPS[name];
  if (
    !Array.isArray(target.requiredSteps) ||
    target.requiredSteps.length !== required.length ||
    new Set(target.requiredSteps).size !== required.length ||
    required.some((id) => !target.requiredSteps.includes(id))
  ) {
    gap(
      `target "${name}" requiredSteps differs from the canonical certification procedure — the ledger cannot reduce its own requirements`,
      "P0",
    );
    broken += 1;
    continue;
  }
  const run = target.run;
  if (run === null || run === undefined) {
    gap(
      `target "${name}": no certification run recorded (result pending) — ${target.description ?? ""}`,
    );
    pending += 1;
    continue;
  }
  if (typeof run !== "object") {
    gap(`target "${name}": run is not an object`, "P0");
    broken += 1;
    continue;
  }

  const problems = [];
  const digest = (v) => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
  for (const key of [
    "binarySha256",
    "configurationSha256",
    "manifestSha256",
    "evidenceSha256",
  ])
    if (!digest(run[key])) problems.push(`${key} required`);
  if (CANDIDATE_MANIFEST && run.manifestSha256 !== CANDIDATE_MANIFEST)
    problems.push("run manifest digest differs from frozen candidate manifest");
  if (
    typeof run.reviewer !== "string" ||
    !run.reviewer.trim() ||
    run.reviewer === run.operator ||
    /\[bot\]|^bot$|^pending$/i.test(run.reviewer)
  )
    problems.push("independent human reviewer required");
  if (
    !iso(run.reviewedAt) ||
    Date.parse(run.reviewedAt) < Date.parse(run.completedAt) ||
    Date.parse(run.reviewedAt) > Date.now()
  )
    problems.push(
      "actual review time required after completion, not in future",
    );
  if (run.emergencySurfaceReachable !== true)
    problems.push(
      "emergency assistance must stay reachable throughout every escape test",
    );
  if (
    name === "aivoPadUserBuild" &&
    (run.posture?.buildType !== "user" ||
      run.posture?.selinux !== "Enforcing" ||
      !digest(run.posture?.imageSha256))
  )
    problems.push(
      "AIVO Pad requires measured user-build image and SELinux Enforcing posture",
    );
  if (name === "iosTestFlightDistribution") {
    problems.push(...signingProblems(run.distributionSigning));
    problems.push(
      ...distributionEntitlementProblems(
        target.distributionEntitlementApproval,
        {
          candidateSha: run.gitSha,
          manifestSha256: run.manifestSha256,
        },
      ),
    );
    if (run.distributionSigning?.ipaSha256 !== run.binarySha256)
      problems.push("distribution IPA digest differs from tested binary");
  }
  if (
    typeof run.buildId !== "string" ||
    run.buildId.length === 0 ||
    run.buildId === "latest"
  ) {
    problems.push("buildId must name the exact build under test");
  }
  if (typeof run.gitSha !== "string" || !HEX40.test(run.gitSha))
    problems.push("gitSha must be a full 40-hex commit");
  if (typeof run.deviceModel !== "string" || run.deviceModel.length === 0)
    problems.push("deviceModel required");
  if (/emulator|cuttlefish|simulator/i.test(String(run.deviceModel))) {
    problems.push(
      "deviceModel names an emulator/simulator — physical certification requires REAL hardware",
    );
  }
  if (typeof run.osVersion !== "string" || run.osVersion.length === 0)
    problems.push("osVersion required");
  if (run.capability !== expectedCapability) {
    problems.push(
      `capability must be "${expectedCapability}" for this target (got ${JSON.stringify(run.capability)})`,
    );
  }
  if (run.result !== "passed")
    problems.push(
      `result is ${JSON.stringify(run.result)} — only "passed" passes`,
    );
  if (!iso(run.startedAt) || !iso(run.completedAt))
    problems.push("startedAt/completedAt must be ISO-8601");
  else if (Date.parse(run.completedAt) < Date.parse(run.startedAt))
    problems.push("completedAt precedes startedAt");
  if (typeof run.evidenceRef !== "string" || run.evidenceRef.length === 0) {
    problems.push(
      "evidenceRef required — a claim a human cannot verify is not evidence",
    );
  }
  if (
    typeof run.operator !== "string" ||
    !run.operator.trim() ||
    /\[bot\]|^bot$|^pending$/i.test(run.operator)
  )
    problems.push("actual human operator required");

  // Candidate binding: proof is only proof FOR the release it certifies.
  if (
    CANDIDATE_SHA &&
    typeof run.gitSha === "string" &&
    HEX40.test(run.gitSha) &&
    run.gitSha.toLowerCase() !== CANDIDATE_SHA.toLowerCase()
  ) {
    problems.push(
      `run certifies ${run.gitSha} but the candidate under review is ${CANDIDATE_SHA} — stale/mismatched proof is not evidence for this release`,
    );
  }
  // Freshness: hardware truth decays; an old pass must be re-run.
  if (iso(run.completedAt)) {
    const ageDays = (Date.now() - Date.parse(run.completedAt)) / 86_400_000;
    if (ageDays < 0) problems.push("run completion is in the future");
    if (ageDays > MAX_AGE_DAYS) {
      problems.push(
        `run completed ${ageDays.toFixed(1)} days ago — older than the ${MAX_AGE_DAYS}-day freshness policy; re-run on hardware`,
      );
    }
  }

  const steps = Array.isArray(run.steps) ? run.steps : [];
  const byId = new Map();
  for (const step of steps) {
    if (!step || typeof step.id !== "string") {
      problems.push("malformed step");
      continue;
    }
    if (byId.has(step.id))
      problems.push(`duplicate step "${step.id}" cannot mask a failure`);
    byId.set(step.id, step);
  }
  for (const id of required) {
    const step = byId.get(id);
    if (!step)
      problems.push(
        `step "${id}" was not recorded — certification cannot pass with a skipped step`,
      );
    else if (step.result !== "passed")
      problems.push(`step "${id}" recorded as ${JSON.stringify(step.result)}`);
    else if (!iso(step.at))
      problems.push(`step "${id}" has no ISO-8601 timestamp`);
    else if (
      Date.parse(step.at) < Date.parse(run.startedAt) ||
      Date.parse(step.at) > Date.parse(run.completedAt)
    )
      problems.push(`step "${id}" falls outside the actual run interval`);
  }
  for (const id of byId.keys()) {
    if (!required.includes(id))
      problems.push(
        `step "${id}" is not in requiredSteps — the run and the procedure drifted`,
      );
  }

  if (problems.length > 0) {
    for (const p of problems) gap(`target "${name}": ${p}`);
    pending += 1;
  } else if (!QUIET) {
    console.log(
      `${name}: certified — ${run.deviceModel} / ${run.osVersion} / build ${run.buildId} (${run.evidenceRef})`,
    );
  }
}

if (broken > 0)
  fail(
    1,
    `${broken} target(s) structurally broken — fix ${LEDGER_REL}, do not bypass`,
  );
if (pending > 0)
  fail(
    3,
    `FAILED CLOSED: ${pending} of ${Object.keys(EXPECTED_TARGETS).length} certification targets without complete evidence (expected until hardware runs land)`,
  );

fail(
  0,
  "physical certification COMPLETE — every target certified on real hardware",
);
