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

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), "..", "..");

const LEDGER_REL = "docs/release/focus-certification-evidence.json";
const LEDGER_FILE = path.join(ROOT, LEDGER_REL);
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

const findings = [];
const gap = (message, severity = "P1") =>
  findings.push({ severity, file: LEDGER_REL, line: 1, message, evidence: null });

function fail(code, summary) {
  try {
    fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
    fs.writeFileSync(
      FINDINGS_FILE,
      JSON.stringify({ script: SCRIPT_NAME, findings, summary }, null, 2) + "\n",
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
    console.error(`unknown target "${target}". Targets: ${Object.keys(anchors).join(", ")}`);
    process.exit(1);
  }
  const start = doc.indexOf(anchor);
  if (start < 0) {
    console.error(`procedure anchor missing from ${PROCEDURE_REL} — the doc and this script drifted`);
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
if (!ledger || typeof ledger !== "object" || typeof ledger.targets !== "object" || ledger.targets === null) {
  gap(`${LEDGER_REL} has no "targets" object`, "P0");
  fail(1, "schema invalid");
}

const HEX40 = /^[0-9a-f]{40}$/i;
const iso = (value) => typeof value === "string" && Number.isFinite(Date.parse(value));

let pending = 0;
let broken = 0;

for (const [name, expectedCapability] of Object.entries(EXPECTED_TARGETS)) {
  const target = ledger.targets[name];
  if (!target || typeof target !== "object") {
    gap(`target "${name}" is missing from the ledger`, "P0");
    broken += 1;
    continue;
  }
  const required = target.requiredSteps;
  if (!Array.isArray(required) || required.length === 0 || required.some((s) => typeof s !== "string")) {
    gap(`target "${name}" has no requiredSteps — the procedure binding was removed`, "P0");
    broken += 1;
    continue;
  }
  const run = target.run;
  if (run === null || run === undefined) {
    gap(`target "${name}": no certification run recorded (result pending) — ${target.description ?? ""}`);
    pending += 1;
    continue;
  }
  if (typeof run !== "object") {
    gap(`target "${name}": run is not an object`, "P0");
    broken += 1;
    continue;
  }

  const problems = [];
  if (typeof run.buildId !== "string" || run.buildId.length === 0 || run.buildId === "latest") {
    problems.push("buildId must name the exact build under test");
  }
  if (typeof run.gitSha !== "string" || !HEX40.test(run.gitSha)) problems.push("gitSha must be a full 40-hex commit");
  if (typeof run.deviceModel !== "string" || run.deviceModel.length === 0) problems.push("deviceModel required");
  if (/emulator|cuttlefish|simulator/i.test(String(run.deviceModel))) {
    problems.push("deviceModel names an emulator/simulator — physical certification requires REAL hardware");
  }
  if (typeof run.osVersion !== "string" || run.osVersion.length === 0) problems.push("osVersion required");
  if (run.capability !== expectedCapability) {
    problems.push(`capability must be "${expectedCapability}" for this target (got ${JSON.stringify(run.capability)})`);
  }
  if (run.result !== "passed") problems.push(`result is ${JSON.stringify(run.result)} — only "passed" passes`);
  if (!iso(run.startedAt) || !iso(run.completedAt)) problems.push("startedAt/completedAt must be ISO-8601");
  else if (Date.parse(run.completedAt) < Date.parse(run.startedAt)) problems.push("completedAt precedes startedAt");
  if (typeof run.evidenceRef !== "string" || run.evidenceRef.length === 0) {
    problems.push("evidenceRef required — a claim a human cannot verify is not evidence");
  }
  if (typeof run.operator !== "string" || run.operator.length === 0) problems.push("operator required");

  const steps = Array.isArray(run.steps) ? run.steps : [];
  const byId = new Map();
  for (const step of steps) {
    if (step && typeof step.id === "string") byId.set(step.id, step);
  }
  for (const id of required) {
    const step = byId.get(id);
    if (!step) problems.push(`step "${id}" was not recorded — certification cannot pass with a skipped step`);
    else if (step.result !== "passed") problems.push(`step "${id}" recorded as ${JSON.stringify(step.result)}`);
    else if (!iso(step.at)) problems.push(`step "${id}" has no ISO-8601 timestamp`);
  }
  for (const id of byId.keys()) {
    if (!required.includes(id)) problems.push(`step "${id}" is not in requiredSteps — the run and the procedure drifted`);
  }

  if (problems.length > 0) {
    for (const p of problems) gap(`target "${name}": ${p}`);
    pending += 1;
  } else if (!QUIET) {
    console.log(`${name}: certified — ${run.deviceModel} / ${run.osVersion} / build ${run.buildId} (${run.evidenceRef})`);
  }
}

if (broken > 0) fail(1, `${broken} target(s) structurally broken — fix ${LEDGER_REL}, do not bypass`);
if (pending > 0) fail(3, `FAILED CLOSED: ${pending} of ${Object.keys(EXPECTED_TARGETS).length} certification targets without complete evidence (expected until hardware runs land)`);

fail(0, "physical certification COMPLETE — every target certified on real hardware");
