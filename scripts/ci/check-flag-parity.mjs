#!/usr/bin/env node
/**
 * Web/backend feature-flag PARITY gate (2026-08 district dashboard outage).
 *
 * The outage's configuration shape: web pods (aivo-web-flags) resolved
 * AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE=true while the Helm-deployed
 * admin-svc pods never received aivo-enterprise-flags at all — web rendered
 * the console, the backend 404'd every route behind it. Two maps, one
 * capability, silently split-brained.
 *
 * check-web-feature-flags.mjs already proves every web-READ flag exists in
 * aivo-web-flags. THIS gate closes the remaining drift classes:
 *
 *   1. Any enterprise flag declared in BOTH ConfigMaps must carry the SAME
 *      value (a deliberate split is expressed by removing it from one map,
 *      never by contradictory values).
 *   2. SHARED web+backend capabilities (both surfaces gate on the same
 *      flag) must be PRESENT in both maps — absence from either is exactly
 *      the outage configuration. Today: districtEnterpriseMode.
 *   3. Every declared value must parse as a VALID boolean. An invalid
 *      value fails pods closed at readiness; it must fail HERE first.
 *
 * Usage: node scripts/ci/check-flag-parity.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const FLAG_SRC = path.join(repoRoot, "packages", "feature-flags", "src", "enterprise-flags.ts");
const WEB_MAP = path.join(repoRoot, "infra", "k8s", "web", "base", "feature-flags-configmap.yaml");
const ENT_MAP = path.join(
  repoRoot,
  "infra",
  "k8s",
  "base",
  "enterprise",
  "feature-flags-configmap.yaml",
);

/**
 * Flags BOTH surfaces gate the same capability on. Add a key here whenever
 * a backend service and apps/web both resolve it — the gate then requires
 * it in both maps with one value forever after.
 */
const SHARED_WEB_BACKEND_ENV_VARS = [
  "AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE",
  "AIVO_FEATURE_ADAPTIVE_BASELINE_V2",
  "AIVO_FEATURE_LEARNER_STAGE_V1",
  "AIVO_FEATURE_LEARNER_EXPERIENCE_V2",
  "AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE",
  "AIVO_FEATURE_IEP_CANONICAL_CUTOVER",
  "AIVO_FEATURE_LTI_13",
  "AIVO_FEATURE_CLASSROOM_SYNC",
  "AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS",
  "AIVO_FEATURE_CLASSROOM_SYNC_FOCUS",
  "AIVO_FEATURE_CLASSROOM_SYNC_NOTIFICATIONS",
  "AIVO_FEATURE_CLASSROOM_SYNC_CALENDARS",
  "AIVO_FEATURE_FOCUS_SESSIONS",
  "AIVO_FEATURE_FOCUS_IOS_SHIELDS",
  "AIVO_FEATURE_FOCUS_ANDROID_PINNING",
  "AIVO_FEATURE_FOCUS_MANAGED_ANDROID",
  "AIVO_FEATURE_FOCUS_SESSION_V2_PROTOCOL",
  "AIVO_FEATURE_CURRICULUM_TARGET_V2",
  "AIVO_FEATURE_WHY_LESSON_PANEL",
  "AIVO_FEATURE_HOLIDAY_PLANS",
  "AIVO_FEATURE_DISTRICT_READINESS_CENTER",
  "AIVO_FEATURE_TEACHER_WILL_TEACH_PREVIEW",
  "AIVO_FEATURE_PLANNING_ASSISTANT",
  "AIVO_FEATURE_SYLLABUS_ASSISTANT",
  "AIVO_FEATURE_HOLIDAY_LEARNING_ASSISTANT",
  "AIVO_FEATURE_LESSON_EXPLAINERS",
  "AIVO_FEATURE_SESSION_UNIQUE_EXPLAINERS",
  "AIVO_FEATURE_LESSON_EXPLAINER_STORYBOARD_PILOT",
  "AIVO_FEATURE_GENERATED_LESSONS",
  "AIVO_FEATURE_CO_LEARNING_COACH",
  "AIVO_FEATURE_LEARNER_PROJECTS_PORTFOLIO",
  "AIVO_FEATURE_CLASSROOM_LIVE_SESSIONS",
  "AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES",
  "AIVO_FEATURE_LEARNER_VOICE",
  "AIVO_FEATURE_TASK_SUPPORT_BINDING",
  "AIVO_FEATURE_TEACHING_PROGRAMS",
  "AIVO_FEATURE_SCORED_LESSONS",
  "AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL",
];

const TRUTHY = new Set(["1", "true", "yes", "on"]);
const FALSY = new Set(["0", "false", "no", "off", ""]);

const problems = [];
const fail = (msg) => problems.push(msg);

function parseFlagEnvVars() {
  const src = fs.readFileSync(FLAG_SRC, "utf8");
  const block = src.match(/export const ENTERPRISE_FLAG_ENV_VARS = \{([\s\S]*?)\n\} as const;/);
  if (!block) {
    console.error(`FAIL: could not parse ENTERPRISE_FLAG_ENV_VARS from ${FLAG_SRC}`);
    process.exit(1);
  }
  const vars = new Set();
  for (const m of block[1].matchAll(/^\s*[A-Za-z0-9_]+:\s*"([A-Z0-9_]+)"/gm)) vars.add(m[1]);
  return vars;
}

function parseConfigMapData(file) {
  const text = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const lines = text.split("\n");
  const start = lines.findIndex((l) => l === "data:");
  if (start === -1) {
    console.error(`FAIL: no top-level 'data:' block in ${file}`);
    process.exit(1);
  }
  const data = new Map();
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === "") continue;
    if (!/^\s/.test(line)) break;
    const m = line.match(/^\s{2}([A-Za-z0-9_.-]+):\s*"?([^"#]*?)"?\s*(?:#.*)?$/);
    if (m) data.set(m[1], m[2]);
  }
  return data;
}

const enterpriseVars = parseFlagEnvVars();
const webData = parseConfigMapData(WEB_MAP);
const entData = parseConfigMapData(ENT_MAP);
const rel = (p) => path.relative(repoRoot, p);

// The three account-entry servers read this flag directly and enable it only
// for the literal "true". Workforce runs with its own isolated ConfigMap.
const accountEntryKey = "AIVO_AUTH_ENTRY_V2";
const platformMap = path.join(repoRoot, "infra/k8s/web/platform-admin/base/web-platform-admin.yaml");
const accountEntryValue = webData.get(accountEntryKey);
for (const [file, data] of [[WEB_MAP, webData], [ENT_MAP, entData], [platformMap, parseConfigMapData(platformMap)]]) {
  const value = data.get(accountEntryKey);
  if (value !== "false" && value !== "true") {
    fail(`${rel(file)} must declare ${accountEntryKey} as "true" or "false"`);
  } else if (value !== accountEntryValue) {
    fail(`${accountEntryKey} differs between ${rel(WEB_MAP)} and ${rel(file)}`);
  }
}

// (1) Values declared in both maps must agree.
for (const envVar of enterpriseVars) {
  if (webData.has(envVar) && entData.has(envVar) && webData.get(envVar) !== entData.get(envVar)) {
    fail(
      `${envVar} disagrees: ${rel(WEB_MAP)}="${webData.get(envVar)}" vs ` +
        `${rel(ENT_MAP)}="${entData.get(envVar)}" — one capability, one value; keep them in lockstep`,
    );
  }
}

// (2) Shared web+backend capabilities must exist in BOTH maps.
for (const envVar of SHARED_WEB_BACKEND_ENV_VARS) {
  if (!webData.has(envVar)) {
    fail(
      `${envVar} is a shared web+backend capability but is absent from ${rel(WEB_MAP)} — ` +
        `web pods would resolve a default while backend pods resolve the declared value (split brain)`,
    );
  }
  if (!entData.has(envVar)) {
    fail(
      `${envVar} is a shared web+backend capability but is absent from ${rel(ENT_MAP)} — ` +
        `backend pods would resolve a default while web pods resolve the declared value (split brain; ` +
        `this is the 2026-08 /admin outage configuration)`,
    );
  }
}

// (3) Every declared enterprise value must be a valid boolean.
for (const [file, data] of [
  [WEB_MAP, webData],
  [ENT_MAP, entData],
]) {
  for (const [key, value] of data) {
    if (!enterpriseVars.has(key)) continue;
    const normalized = String(value).trim().toLowerCase();
    if (!TRUTHY.has(normalized) && !FALSY.has(normalized)) {
      fail(
        `${key}="${value}" in ${rel(file)} is not a valid boolean — pods fail readiness closed on ` +
          `invalid values; fix the map before it ships`,
      );
    }
  }
}

if (problems.length > 0) {
  console.error("FAIL: web/backend feature-flag parity\n");
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(
  `OK: ${enterpriseVars.size} enterprise flags checked — no web/backend value drift, all shared ` +
    `capabilities declared in both maps, all values valid booleans.`,
);
