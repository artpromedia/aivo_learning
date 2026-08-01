#!/usr/bin/env node
/**
 * scripts/aivoos/check-release-evidence.mjs  (pnpm aivoos:evidence)
 *
 * FAIL-CLOSED readiness gate for AivoOS HARDWARE release. Reads
 * os/aivoos/release-evidence.json and exits nonzero unless EVERY item below
 * carries real, referenced, fresh evidence. There is no waiver mechanism:
 * the day-one state of the evidence file is "everything absent", so this
 * gate FAILS today by design — that is the honest answer until the external
 * deliverables (ODM BSP, AVB keys, HSM signing, physical-device smoke)
 * actually land. Cuttlefish/app/backend testability continues regardless
 * (docs/devices/aivoos-release-readiness.md).
 *
 * Schema of os/aivoos/release-evidence.json (authoritative here):
 *   {
 *     "aivoosVersion":  string      — must equal os/aivoos/VERSION
 *     "items": {
 *       // ROLLING items — must be fresh (timestamp within MAX_AGE_HOURS):
 *       "builtImageSha256":    { "value": hex64|null,  "evidenceRef": string|null, "timestamp": iso8601|null }
 *       "apkFingerprint":      { "value": hex64|null,  "evidenceRef": string|null, "timestamp": iso8601|null }
 *       "cuttlefishSmoke":     { "exitCode": int|null, "evidenceRef": string|null, "timestamp": iso8601|null }
 *       "physicalDeviceSmoke": { "exitCode": int|null, "evidenceRef": string|null, "timestamp": iso8601|null }
 *       // MILESTONE items — value must be true with evidenceRef + timestamp
 *       // (no freshness window; they are delivered once and referenced):
 *       "odmBspDelivered":     { "value": bool, "evidenceRef": string|null, "timestamp": iso8601|null }
 *       "avbKeysProvisioned":  { "value": bool, "evidenceRef": string|null, "timestamp": iso8601|null }
 *       "hsmSigningConfigured":{ "value": bool, "evidenceRef": string|null, "timestamp": iso8601|null }
 *     }
 *   }
 *   evidenceRef = where a human can verify the claim (CI run URL, dist
 *   manifest path + sha256, signed ODM acceptance doc, key ceremony record).
 *   Smoke exitCode must be 0 — exit 2 (bring-up tier) is NOT release
 *   evidence (os/aivoos/test/smoke.sh tiering).
 *
 * Exit codes:
 *   0 — every item evidenced + fresh: hardware release readiness MET.
 *   3 — gate FAILED CLOSED: one or more items missing/expired (the expected
 *       state until external deliverables land; every gap is listed).
 *   1 — broken input (missing/unparseable/schema-invalid evidence file or
 *       VERSION mismatch) — fix the file, do not bypass.
 *
 * Also writes .sweep/findings-aivoos-release-evidence.json in the house
 * findings shape ({script, findings:[{severity,file,line,message,evidence}],
 * summary}) so the evidence gap list is machine-readable.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), "..", "..");

const EVIDENCE_FILE = path.join(ROOT, "os", "aivoos", "release-evidence.json");
const EVIDENCE_REL = "os/aivoos/release-evidence.json";
const VERSION_FILE = path.join(ROOT, "os", "aivoos", "VERSION");
const SCRIPT_NAME = "aivoos-release-evidence";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

const MAX_AGE_HOURS = 168; // 7 days: a release must ride a current build + smoke

const ROLLING_ITEMS = ["builtImageSha256", "apkFingerprint", "cuttlefishSmoke", "physicalDeviceSmoke"];
const MILESTONE_ITEMS = ["odmBspDelivered", "avbKeysProvisioned", "hsmSigningConfigured"];
const SMOKE_ITEMS = new Set(["cuttlefishSmoke", "physicalDeviceSmoke"]);
const HEX64_ITEMS = new Set(["builtImageSha256", "apkFingerprint"]);

const DESCRIPTIONS = {
  builtImageSha256: "sha256 of the shipped image set (build.sh SHA256SUMS.manifest)",
  apkFingerprint: "signing-cert sha256 of the preloaded APK (fetch-release-apk.sh output)",
  cuttlefishSmoke: "aivo_pad_cf-user smoke run, exit 0 (launch-cuttlefish.sh --smoke --variant user)",
  physicalDeviceSmoke: "smoke run on real AIVO Pad hardware, exit 0, enforcing",
  odmBspDelivered: "ODM BSP (kernel, vendor blobs, BoardConfig) merged + accepted",
  avbKeysProvisioned: "AVB/verified-boot keys provisioned in release infra (never this repo)",
  hsmSigningConfigured: "HSM-backed release signing configured in release infra (never this repo)",
};

const args = new Set(process.argv.slice(2));
const QUIET = args.has("--quiet");
const JSON_OUT = args.has("--json");

const findings = [];
function push(severity, message, evidence) {
  findings.push({ severity, file: EVIDENCE_REL, line: 1, message, evidence: evidence || "" });
}

function brokenInput(msg) {
  // Schema/parse problems are their own failure class (exit 1): a broken
  // gate input is never "just not ready", it is a bug to fix.
  process.stderr.write(`[aivoos:evidence] BROKEN INPUT: ${msg}\n`);
  writeFindings([{ severity: "P0", file: EVIDENCE_REL, line: 1, message: `broken input: ${msg}`, evidence: "" }]);
  process.exit(1);
}

function writeFindings(list) {
  const summary = { total: list.length, p0: 0, p1: 0, p2: 0, p3: 0 };
  for (const f of list) summary[f.severity.toLowerCase()] += 1;
  const report = { script: SCRIPT_NAME, ran_at: null, findings: list, summary };
  try {
    fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
  } catch {
    /* findings dir best-effort; the exit code is the gate */
  }
  fs.writeFileSync(FINDINGS_FILE, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  return report;
}

function isIso(ts) {
  return typeof ts === "string" && !Number.isNaN(Date.parse(ts));
}
function ageHours(ts) {
  return (Date.now() - Date.parse(ts)) / 3_600_000;
}
function hasRef(item) {
  return typeof item.evidenceRef === "string" && item.evidenceRef.trim().length > 0;
}

// ---- load + schema-validate -------------------------------------------------
if (!fs.existsSync(EVIDENCE_FILE)) brokenInput(`${EVIDENCE_REL} does not exist`);
let doc;
try {
  doc = JSON.parse(fs.readFileSync(EVIDENCE_FILE, "utf8"));
} catch (err) {
  brokenInput(`${EVIDENCE_REL} is not valid JSON: ${err.message}`);
}
if (typeof doc !== "object" || doc === null || typeof doc.items !== "object" || doc.items === null) {
  brokenInput(`${EVIDENCE_REL} must be an object with an "items" object`);
}
for (const key of [...ROLLING_ITEMS, ...MILESTONE_ITEMS]) {
  const item = doc.items[key];
  if (typeof item !== "object" || item === null) brokenInput(`items.${key} missing or not an object`);
  if (item.timestamp !== null && !isIso(item.timestamp)) brokenInput(`items.${key}.timestamp must be null or ISO-8601`);
  if (item.evidenceRef !== null && typeof item.evidenceRef !== "string") brokenInput(`items.${key}.evidenceRef must be null or string`);
  if (SMOKE_ITEMS.has(key)) {
    if (item.exitCode !== null && !Number.isInteger(item.exitCode)) brokenInput(`items.${key}.exitCode must be null or integer`);
  } else if (HEX64_ITEMS.has(key)) {
    if (item.value !== null && !/^[0-9a-f]{64}$/i.test(String(item.value))) brokenInput(`items.${key}.value must be null or 64-hex sha256`);
  } else if (typeof item.value !== "boolean") {
    brokenInput(`items.${key}.value must be a boolean`);
  }
}
const version = fs.existsSync(VERSION_FILE) ? fs.readFileSync(VERSION_FILE, "utf8").trim() : "";
if (!version) brokenInput("os/aivoos/VERSION missing or empty");
if (doc.aivoosVersion !== version) {
  brokenInput(`aivoosVersion "${doc.aivoosVersion}" does not match os/aivoos/VERSION "${version}" — evidence must be re-established per release`);
}

// ---- evaluate ---------------------------------------------------------------
for (const key of ROLLING_ITEMS) {
  const item = doc.items[key];
  const label = `${key} (${DESCRIPTIONS[key]})`;
  const present = SMOKE_ITEMS.has(key) ? item.exitCode !== null : item.value !== null;
  if (!present) {
    push("P0", `MISSING: ${label}`, "no recorded value");
    continue;
  }
  if (SMOKE_ITEMS.has(key) && item.exitCode !== 0) {
    push(
      "P0",
      `NOT PASSING: ${label} — exitCode=${item.exitCode}` +
        (item.exitCode === 2 ? " (bring-up tier is not release evidence)" : ""),
      item.evidenceRef || "",
    );
    continue;
  }
  if (!hasRef(item)) {
    push("P0", `UNREFERENCED: ${label} — a value without an evidenceRef is not verifiable`, "");
    continue;
  }
  if (!isIso(item.timestamp)) {
    push("P0", `UNDATED: ${label} — timestamp required`, item.evidenceRef);
    continue;
  }
  const age = ageHours(item.timestamp);
  if (age > MAX_AGE_HOURS) {
    push("P0", `EXPIRED: ${label} — ${age.toFixed(1)}h old (max ${MAX_AGE_HOURS}h); re-run and re-record`, item.evidenceRef);
  }
}
for (const key of MILESTONE_ITEMS) {
  const item = doc.items[key];
  const label = `${key} (${DESCRIPTIONS[key]})`;
  if (item.value !== true) {
    push("P0", `NOT DELIVERED: ${label}`, "external deliverable — see docs/devices/aivoos-release-readiness.md");
    continue;
  }
  if (!hasRef(item)) {
    push("P0", `UNREFERENCED: ${label} — true without an evidenceRef is a claim, not evidence`, "");
    continue;
  }
  if (!isIso(item.timestamp)) {
    push("P0", `UNDATED: ${label} — timestamp required`, item.evidenceRef);
  }
}

// ---- report -----------------------------------------------------------------
const report = writeFindings(findings);
if (JSON_OUT) {
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} else if (!QUIET) {
  console.log(`[aivoos:evidence] AivoOS hardware release readiness — ${EVIDENCE_REL} (version ${version})`);
  for (const f of findings) console.log(`  [${f.severity}] ${f.message}`);
}

if (findings.length > 0) {
  if (!QUIET) {
    console.log(`[aivoos:evidence] FAIL CLOSED: ${findings.length} item(s) missing/expired.`);
    console.log("[aivoos:evidence] AivoOS hardware release readiness is NOT met.");
    console.log("[aivoos:evidence] Cuttlefish/app/backend testability continues regardless");
    console.log("[aivoos:evidence] (docs/devices/aivoos-release-readiness.md).");
  }
  process.exit(3);
}
if (!QUIET) console.log("[aivoos:evidence] PASS — every readiness item evidenced and fresh.");
process.exit(0);
