#!/usr/bin/env node
/**
 * Release gate (DV-1, finding E2E-01): the time-boxed hosted-vendor window in
 * production must be closed or moved BEFORE it expires, never discovered by a
 * pod that refuses to boot.
 *
 * ai-svc refuses to boot in production with AIVO_TEST_BRIDGE_ENABLED=true once
 * AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL (inclusive, UTC) has passed or is more
 * than MAX_WINDOW_DAYS ahead (services/ai-svc/src/ai_svc/services/
 * hosted_vendor_window.py, anthropic_fallback.py). Running pods stop hosted
 * egress per request at the same moment. This gate reads every
 * infra/helm/aivo-service/values-production*.yaml and fails while hosted
 * settings remain and the window:
 *
 *   HOSTED-WINDOW-EXPIRED   ends today or earlier (the last served day is past)
 *   HOSTED-WINDOW-CLOSING   has its last day within --warn-days (default 3)
 *   HOSTED-WINDOW-TOO-FAR   is more than MAX_WINDOW_DAYS ahead (boot refuses)
 *   HOSTED-WINDOW-MALFORMED is not a YYYY-MM-DD date
 *   HOSTED-WINDOW-SPLIT     differs between production values files
 *   HOSTED-WINDOW-UNSET     hosted time-boxed settings with no window at all
 *
 * The fix is one of the two reviewed changes in
 * docs/aivo-model-program/serve-today-2026-11-28/HOSTED_VENDOR_WINDOW_RUNBOOK.md:
 * extend (at most 14 days), which the owner decision of 2026-12-03 makes the
 * answer to every expiry until the owned models are qualified, or roll back
 * (delete the time-boxed keys), only for an incident that requires hosted calls
 * to stop.
 *
 * Usage: node scripts/ci/check-hosted-vendor-window.mjs [--now YYYY-MM-DD]
 *          [--warn-days N] [--json | --active-ai-svc-env]
 * --active-ai-svc-env prints the active ai-svc deadline as a single env
 * assignment for synthetic certification, or prints nothing when closed.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseTopLevelEnv } from "./check-learning-svc-lesson-mode.mjs";

export const UNTIL_KEY = "AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL";
export const MAX_WINDOW_DAYS = 14;
export const DEFAULT_WARN_DAYS = 3;
export const VALUES_DIR = "infra/helm/aivo-service";
const AI_SVC_VALUES_FILE = `${VALUES_DIR}/values-production-ai-svc.yaml`;

const TRUTHY = new Set(["1", "true", "on", "yes"]);
const DAY_MS = 24 * 3600 * 1000;

/** Settings that send learner data to a hosted vendor only inside the window. */
export const TIME_BOXED_SETTINGS = [
  { key: "AIVO_TEST_BRIDGE_ENABLED", hosted: (v) => TRUTHY.has(v.trim().toLowerCase()) },
  { key: "AIVO_LESSON_SCRIPT_MODE", hosted: (v) => v.trim().toLowerCase() === "llm_test_bridge" },
  { key: "SPEECH_BUDDY_TTS_PROVIDER", hosted: (v) => v.trim().toLowerCase() === "openai" },
  { key: "SPEECH_BUDDY_STT_PROVIDER", hosted: (v) => v.trim().toLowerCase() === "whisper" },
];

/** Hosted text that is reported alongside the window (finding N-01). */
export const REPORTED_SETTINGS = [
  { key: "AIVO_ANTHROPIC_FALLBACK_ENABLED", hosted: (v) => TRUTHY.has(v.trim().toLowerCase()) },
];

function parseDay(raw) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const ms = Date.parse(`${raw}T00:00:00Z`);
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== raw) return null;
  return ms;
}

/** [{file, text}] → hosted settings and window per file. */
export function collectProductionSettings(layers) {
  return layers.map(({ file, text }) => {
    const env = parseTopLevelEnv(text) ?? {};
    const pick = (list) =>
      list
        .filter(({ key, hosted }) => typeof env[key] === "string" && hosted(env[key]))
        .map(({ key }) => ({ key, value: env[key] }));
    const until = typeof env[UNTIL_KEY] === "string" && env[UNTIL_KEY].trim() !== "" ? env[UNTIL_KEY].trim() : null;
    return { file, until, timeBoxed: pick(TIME_BOXED_SETTINGS), reported: pick(REPORTED_SETTINGS) };
  });
}

/**
 * Evaluate the window. `today` is a YYYY-MM-DD UTC day. The window's last
 * served day is `until`; ai-svc serves until `until`+1 00:00 UTC.
 */
export function checkHostedVendorWindow(layers, { today, warnDays = DEFAULT_WARN_DAYS } = {}) {
  const todayMs = parseDay(today);
  if (todayMs === null) throw new Error(`--now must be YYYY-MM-DD, got ${today}`);
  const files = collectProductionSettings(layers);
  const timeBoxed = files.flatMap((f) => f.timeBoxed.map((s) => ({ ...s, file: f.file })));
  const reported = files.flatMap((f) => f.reported.map((s) => ({ ...s, file: f.file })));
  const untils = [...new Set(files.map((f) => f.until).filter(Boolean))];
  const findings = [];
  let until = untils.length === 1 ? untils[0] : null;
  let daysLeft = null;

  if (untils.length > 1) {
    findings.push({
      rule: "HOSTED-WINDOW-SPLIT",
      message: `${UNTIL_KEY} differs between production values files: ${files
        .filter((f) => f.until)
        .map((f) => `${f.file}=${f.until}`)
        .join(", ")}`,
    });
  }
  if (timeBoxed.length > 0 && untils.length === 0) {
    findings.push({
      rule: "HOSTED-WINDOW-UNSET",
      message: `hosted time-boxed settings are set without ${UNTIL_KEY}; ai-svc refuses to boot in production`,
    });
  }
  if (until !== null) {
    const untilMs = parseDay(until);
    if (untilMs === null) {
      findings.push({ rule: "HOSTED-WINDOW-MALFORMED", message: `${UNTIL_KEY}=${until} is not a YYYY-MM-DD date` });
    } else {
      // Whole days the window still serves after today (0 = today is the last day).
      daysLeft = Math.round((untilMs - todayMs) / DAY_MS);
      if (timeBoxed.length > 0) {
        if (daysLeft < 0) {
          findings.push({
            rule: "HOSTED-WINDOW-EXPIRED",
            message: `${UNTIL_KEY}=${until} has passed: ai-svc refuses to boot and running pods have stopped hosted egress`,
          });
        } else if (daysLeft <= warnDays) {
          findings.push({
            rule: "HOSTED-WINDOW-CLOSING",
            message: `${UNTIL_KEY}=${until} closes in ${daysLeft} day(s) (limit ${warnDays}): extend it now (runbook DV-1b)`,
          });
        } else if (daysLeft > MAX_WINDOW_DAYS) {
          findings.push({
            rule: "HOSTED-WINDOW-TOO-FAR",
            message: `${UNTIL_KEY}=${until} is ${daysLeft} days ahead (max ${MAX_WINDOW_DAYS}): ai-svc refuses to boot`,
          });
        }
      }
    }
  }
  return { ok: findings.length === 0, today, warnDays, until, daysLeft, timeBoxed, reported, findings };
}

/** An env assignment from the reviewed ai-svc values when the window is active. */
export function activeAiSvcHostedWindowEnv(layers, { today }) {
  const aiSvc = layers.find(({ file }) => file === AI_SVC_VALUES_FILE);
  if (!aiSvc) return "";
  const [{ until: aiSvcDeadline }] = collectProductionSettings([aiSvc]);
  const { until, daysLeft } = checkHostedVendorWindow(layers, { today });
  if (!until || until !== aiSvcDeadline || daysLeft === null || daysLeft < 0 || daysLeft > MAX_WINDOW_DAYS) {
    return "";
  }
  return `${UNTIL_KEY}=${until}`;
}

export function loadProductionLayers(root, dir = VALUES_DIR) {
  const abs = join(root, dir);
  return readdirSync(abs)
    .filter((name) => /^values-production.*\.ya?ml$/.test(name))
    .sort()
    .map((name) => ({ file: `${dir}/${name}`, text: readFileSync(join(abs, name), "utf8") }));
}

export function describeResult(result) {
  const lines = [];
  const where = (list) => list.map((s) => `${s.file}: ${s.key}=${s.value}`).join("\n    ");
  lines.push(
    result.until
      ? `hosted-vendor window: ${UNTIL_KEY}=${result.until} (${result.daysLeft} day(s) after ${result.today})`
      : `hosted-vendor window: ${UNTIL_KEY} not set in production`,
  );
  lines.push(result.timeBoxed.length ? `  time-boxed hosted settings:\n    ${where(result.timeBoxed)}` : "  time-boxed hosted settings: none");
  if (result.reported.length) {
    lines.push(`  legacy hosted text fallback (inert in production outside the window under D1, N-01):\n    ${where(result.reported)}`);
  }
  for (const f of result.findings) lines.push(`  FAIL ${f.rule}: ${f.message}`);
  lines.push(result.ok ? "  OK" : "  see docs/aivo-model-program/serve-today-2026-11-28/HOSTED_VENDOR_WINDOW_RUNBOOK.md");
  return lines.join("\n");
}

function parseArgs(argv) {
  const args = { now: new Date().toISOString().slice(0, 10), warnDays: DEFAULT_WARN_DAYS, json: false, activeAiSvcEnv: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--json") args.json = true;
    else if (a === "--active-ai-svc-env") args.activeAiSvcEnv = true;
    else if (a === "--now") args.now = argv[++i];
    else if (a.startsWith("--now=")) args.now = a.slice(6);
    else if (a === "--warn-days") args.warnDays = Number(argv[++i]);
    else if (a.startsWith("--warn-days=")) args.warnDays = Number(a.slice(12));
    else throw new Error(`unknown argument ${a}`);
  }
  if (!Number.isInteger(args.warnDays) || args.warnDays < 0) throw new Error("--warn-days must be a non-negative integer");
  return args;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = parseArgs(process.argv.slice(2));
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const layers = loadProductionLayers(root);
  if (args.activeAiSvcEnv) {
    const assignment = activeAiSvcHostedWindowEnv(layers, { today: args.now });
    if (assignment) console.log(assignment);
  } else {
    const result = checkHostedVendorWindow(layers, { today: args.now, warnDays: args.warnDays });
    console.log(args.json ? JSON.stringify(result, null, 2) : describeResult(result));
    process.exit(result.ok ? 0 : 1);
  }
}
