#!/usr/bin/env node
/**
 * Release gate (D11, rescoped by C10): learning-svc's STAGING and PRODUCTION
 * lesson-script mode must be stated explicitly by the deploy config, and it
 * may be exactly one of two values.
 *
 *   authored_only  The current pin. NOT a steady state: the gate reports it
 *                  as "pending certification, target llm_required". It holds
 *                  only until a sealed generated-lesson scorecard exists.
 *   llm_required   The target (product-owner direction: every lesson is
 *                  generated, or an honest typed unavailable state — never an
 *                  authored substitute). Accepted ONLY when the SAME values
 *                  file also wires what the boot gate needs
 *                  (services/learning-svc/src/certification/
 *                  verify-lesson-scorecard.ts), so the flip cannot land as a
 *                  crash-loop:
 *                    - `lessonScorecard.enabled: true` with a
 *                      `lessonScorecard.secretName` — the chart then mounts
 *                      the sealed scorecard and injects LESSON_SCORECARD_PATH
 *                      and LESSON_IMAGE_DIGEST (= image.digest, the running
 *                      image's own digest);
 *                    - neither variable hand-set in `env` (a literal digest
 *                      goes stale on the next release);
 *                    - the kill switch STATED in the same file
 *                      (AIVO_FEATURE_GENERATED_LESSONS), because the mounted
 *                      aivo-enterprise-flags ConfigMap declares it "false"
 *                      and an unstated switch would silently hold the
 *                      deployment paused.
 *
 *   llm_preferred  REJECTED for staging and production. Its authored fallback
 *                  is not a deployable learner mode (local development and
 *                  tests only; learning-svc also refuses to boot with it in
 *                  those environments).
 *
 * What this gate cannot prove: that the Secret exists in the cluster and that
 * its scorecard is sealed for the deployed image. Boot verification proves
 * that, and refuses to start otherwise.
 *
 * Why the mode is pinned in the per-service file at all: learning-svc deploys
 * through the aivo-service Helm chart; without a pin the pods resolve the
 * mode from the code default and no deploy artifact says what the
 * environment serves. deploy-from-manifest.sh loads values-<env>-<name>.yaml
 * after the shared file; `env` is a map, so Helm deep-merges it, and a
 * container `env` entry beats any envFrom copy of the same key.
 *
 * Resolution mirrors Helm's value layering for the `env` map:
 *   values.yaml (chart defaults) → values-<env>.yaml →
 *   values-<env>-learning-svc.yaml, later files winning per key.
 * The chart template skips empty-string env values, so "" counts as unset.
 *
 * Findings (all P0):
 *   SERVICE-VALUES-MISSING              values-<env>-learning-svc.yaml absent
 *   LESSON-MODE-UNPINNED                AIVO_LESSON_SCRIPT_MODE not set (or "")
 *   LESSON-MODE-AUTHORED-FALLBACK       set to llm_preferred
 *   LESSON-MODE-INVALID                 set to anything else outside the two
 *   LESSON-MODE-SCORECARD-UNWIRED       llm_required without the
 *                                       lessonScorecard block in the same file
 *   LESSON-MODE-SCORECARD-HANDSET       llm_required with LESSON_SCORECARD_PATH
 *                                       or LESSON_IMAGE_DIGEST literal in env
 *   LESSON-MODE-KILL-SWITCH-UNSTATED    llm_required without the kill switch
 *                                       stated in the same file
 *
 * Self-test: scripts/ci/__tests__/check-learning-svc-lesson-mode.test.mjs.
 * Usage: node scripts/ci/check-learning-svc-lesson-mode.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const CHART_REL = "infra/helm/aivo-service";
export const SERVICE = "learning-svc";
export const ENVIRONMENTS = ["staging", "production"];
export const LESSON_MODE_KEY = "AIVO_LESSON_SCRIPT_MODE";
export const KILL_SWITCH_FLAG_KEY = "AIVO_FEATURE_GENERATED_LESSONS";
export const KILL_SWITCH_KEY = "AIVO_KILL_GENERATED_LESSONS";
export const TEST_BRIDGE_ENABLED_KEY = "AIVO_TEST_BRIDGE_ENABLED";
export const SCORECARD_ENV_KEYS = ["LESSON_SCORECARD_PATH", "LESSON_IMAGE_DIGEST"];
/** The current production pin: pending certification. */
export const PENDING_CERTIFICATION_MODE = "authored_only";
/** Interim tenant-scoped staging/pilot test bridge (Prompt T0 / Decision D7). */
export const TEST_BRIDGE_MODE = "llm_test_bridge";
/** The target for every environment. */
export const TARGET_MODE = "llm_required";
export const ALLOWED_MODES = [PENDING_CERTIFICATION_MODE, TEST_BRIDGE_MODE, TARGET_MODE];
export const serviceValuesRel = (environment) => `${CHART_REL}/values-${environment}-${SERVICE}.yaml`;
/** Kept for callers that only ever asked about production. */
export const ENVIRONMENT = "production";
export const SERVICE_VALUES_REL = serviceValuesRel(ENVIRONMENT);

const FALSY = new Set(["0", "false", "no", "off"]);
const TRUTHY = new Set(["1", "true", "yes", "on"]);

const finding = (file, rule, message) => ({ severity: "P0", file, rule, message });

function unquote(raw) {
  let v = raw.trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    return v.slice(1, -1);
  }
  // Unquoted scalar: strip a trailing comment.
  const hash = v.search(/\s#/);
  if (hash >= 0) v = v.slice(0, hash).trim();
  return v;
}

/**
 * The flat scalar entries of one top-level map of a values file
 * ({KEY: value}), or null when the file has no such top-level key. Nested
 * maps and comments are ignored.
 */
export function parseTopLevelMap(yamlText, mapKey) {
  const lines = String(yamlText).split("\n");
  const header = new RegExp(`^${mapKey}:\\s*(#.*)?$`);
  const start = lines.findIndex((l) => header.test(l));
  if (start < 0) return null;
  const map = {};
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line) && !/^#/.test(line)) break; // next top-level key
    const m = /^ {2}([A-Za-z_][A-Za-z0-9_]*):(.*)$/.exec(line);
    if (!m) continue;
    const rest = m[2];
    if (rest.trim() === "" || /^\s*#/.test(rest)) continue; // nested map header
    map[m[1]] = unquote(rest);
  }
  return map;
}

/** The flat scalar entries of a values file's top-level `env:` map, or null. */
export function parseTopLevelEnv(yamlText) {
  return parseTopLevelMap(yamlText, "env");
}

/** Resolve one env key across ordered layers [{file, text}], last wins. */
export function resolveServiceEnv(layers, key) {
  let value;
  let source = null;
  for (const layer of layers) {
    const env = parseTopLevelEnv(layer.text);
    if (env && Object.prototype.hasOwnProperty.call(env, key)) {
      value = env[key];
      source = layer.file;
    }
  }
  return { value, source };
}

function defaultLayers(environment) {
  const files = [
    `${CHART_REL}/values.yaml`,
    `${CHART_REL}/values-${environment}.yaml`,
    serviceValuesRel(environment),
  ];
  return files
    .filter((rel) => fs.existsSync(path.join(ROOT, rel)))
    .map((rel) => ({ file: rel, text: fs.readFileSync(path.join(ROOT, rel), "utf8") }));
}

/**
 * What the file that pins llm_required must also carry. Returns findings.
 * `pinLayer` is the layer the resolved mode came from.
 */
function requiredModeWiringFindings(pinLayer, environment) {
  const out = [];
  const file = pinLayer.file;
  const scorecard = parseTopLevelMap(pinLayer.text, "lessonScorecard");
  const enabled = scorecard ? String(scorecard.enabled ?? "").toLowerCase() === "true" : false;
  const secretName = scorecard ? String(scorecard.secretName ?? "") : "";
  if (!enabled || secretName === "") {
    out.push(
      finding(
        file,
        "LESSON-MODE-SCORECARD-UNWIRED",
        `${LESSON_MODE_KEY}="${TARGET_MODE}" for ${SERVICE} in ${environment} needs the sealed-scorecard wiring in the SAME file (${file}): ` +
          "`lessonScorecard.enabled: true` and a `lessonScorecard.secretName`. Without it the chart injects neither " +
          `${SCORECARD_ENV_KEYS.join(" nor ")} and every pod refuses to boot.`,
      ),
    );
  }
  const env = parseTopLevelEnv(pinLayer.text) ?? {};
  const handset = SCORECARD_ENV_KEYS.filter((key) => (env[key] ?? "") !== "");
  if (handset.length > 0) {
    out.push(
      finding(
        file,
        "LESSON-MODE-SCORECARD-HANDSET",
        `${handset.join(", ")} must not be hand-set in ${file}: the chart derives them from lessonScorecard and image.digest, ` +
          "and a literal digest stops matching the running image on the next release.",
      ),
    );
  }
  const flag = env[KILL_SWITCH_FLAG_KEY];
  if (flag === undefined || flag === "") {
    out.push(
      finding(
        file,
        "LESSON-MODE-KILL-SWITCH-UNSTATED",
        `${file} pins "${TARGET_MODE}" without stating ${KILL_SWITCH_FLAG_KEY}. The mounted aivo-enterprise-flags ConfigMap declares it "false", ` +
          'which would hold the deployment PAUSED (every fresh lesson a 503). State it in the same `env`: "true" to serve, "false" to deploy paused.',
      ),
    );
  }
  return out;
}

/**
 * What a file that pins llm_test_bridge must carry: explicit AIVO_TEST_BRIDGE_ENABLED="true"
 * and AIVO_FEATURE_GENERATED_LESSONS stated in the same file (never embedding secrets/tenants).
 */
function testBridgeModeWiringFindings(pinLayer, environment) {
  const out = [];
  const file = pinLayer.file;
  const env = parseTopLevelEnv(pinLayer.text) ?? {};
  const bridgeEnabled = String(env[TEST_BRIDGE_ENABLED_KEY] ?? "").toLowerCase();
  if (!TRUTHY.has(bridgeEnabled)) {
    out.push(
      finding(
        file,
        "LESSON-MODE-TEST-BRIDGE-UNWIRED",
        `${LESSON_MODE_KEY}="${TEST_BRIDGE_MODE}" for ${SERVICE} in ${environment} requires ${TEST_BRIDGE_ENABLED_KEY}="true" in the same file (${file}).`,
      ),
    );
  }
  const flag = env[KILL_SWITCH_FLAG_KEY];
  if (flag === undefined || flag === "") {
    out.push(
      finding(
        file,
        "LESSON-MODE-KILL-SWITCH-UNSTATED",
        `${file} pins "${TEST_BRIDGE_MODE}" without stating ${KILL_SWITCH_FLAG_KEY}. State it in the same env block.`,
      ),
    );
  }
  return out;
}

/** "serving" | "paused" for an llm_required pin, from the switches the pin file states. */
function statedKillSwitchState(pinLayer) {
  const env = parseTopLevelEnv(pinLayer.text) ?? {};
  const kill = String(env[KILL_SWITCH_KEY] ?? "").toLowerCase();
  const flag = String(env[KILL_SWITCH_FLAG_KEY] ?? "").toLowerCase();
  if (TRUTHY.has(kill)) return "paused";
  if (FALSY.has(flag)) return "paused";
  return "serving";
}

/**
 * Run the gate for one environment. `options.layers` overrides the on-disk
 * files (tests); `requireServiceFile` defaults to true for the on-disk run.
 * `status` is what the environment is configured to serve:
 *   pending_certification  authored_only — the current pin, target llm_required
 *   test_bridge            llm_test_bridge — bridge-scoped staging/pilot testing (Prompt T0)
 *   generated_required     llm_required, wired, kill switch released
 *   generated_paused       llm_required, wired, deployed with the kill switch engaged
 *   rejected               anything with a finding
 */
export function checkLearningSvcLessonMode(options = {}) {
  const environment = options.environment ?? ENVIRONMENT;
  const serviceFile = serviceValuesRel(environment);
  const layers = options.layers ?? defaultLayers(environment);
  const requireServiceFile = options.requireServiceFile ?? !options.layers;
  const findings = [];
  if (
    requireServiceFile &&
    !layers.some((l) => l.file === serviceFile || l.file.endsWith(`-${SERVICE}.yaml`))
  ) {
    findings.push(
      finding(
        serviceFile,
        "SERVICE-VALUES-MISSING",
        `${serviceFile} is missing — learning-svc ${environment} has no per-service values to state its lesson mode.`,
      ),
    );
  }
  const { value, source } = resolveServiceEnv(layers, LESSON_MODE_KEY);
  let status = "rejected";
  if (value === undefined || value === "") {
    findings.push(
      finding(
        serviceFile,
        "LESSON-MODE-UNPINNED",
        `${LESSON_MODE_KEY} is not set for ${SERVICE} in ${environment} — the pod would fall back to the code default; pin ` +
          `"${PENDING_CERTIFICATION_MODE}" (pending certification), "${TEST_BRIDGE_MODE}" (bridge tenants), or "${TARGET_MODE}" (with the sealed-scorecard wiring) explicitly in env.`,
      ),
    );
  } else if (value === "llm_preferred") {
    findings.push(
      finding(
        source,
        "LESSON-MODE-AUTHORED-FALLBACK",
        `${LESSON_MODE_KEY} resolves to "llm_preferred" for ${SERVICE} in ${environment} (from ${source}). Its authored fallback is not a ` +
          `deployable learner mode — local development and tests only. Allowed: ${ALLOWED_MODES.map((m) => `"${m}"`).join(" or ")}.`,
      ),
    );
  } else if (!ALLOWED_MODES.includes(value)) {
    findings.push(
      finding(
        source,
        "LESSON-MODE-INVALID",
        `${LESSON_MODE_KEY} resolves to "${value}" for ${SERVICE} in ${environment} (from ${source}); allowed: ` +
          `${ALLOWED_MODES.map((m) => `"${m}"`).join(" or ")}.`,
      ),
    );
  } else if (value === TARGET_MODE) {
    const pinLayer = layers.find((l) => l.file === source);
    const wiring = requiredModeWiringFindings(pinLayer, environment);
    findings.push(...wiring);
    if (wiring.length === 0) {
      status = statedKillSwitchState(pinLayer) === "paused" ? "generated_paused" : "generated_required";
    }
  } else if (value === TEST_BRIDGE_MODE) {
    const pinLayer = layers.find((l) => l.file === source);
    const wiring = testBridgeModeWiringFindings(pinLayer, environment);
    findings.push(...wiring);
    if (wiring.length === 0) {
      status = statedKillSwitchState(pinLayer) === "paused" ? "generated_paused" : "test_bridge";
    }
  } else if (findings.length === 0) {
    status = "pending_certification";
  }
  return { environment, findings, resolved: value ?? null, source, status, target: TARGET_MODE };
}

/** Run the gate for every pinned environment. */
export function checkAllEnvironments() {
  return ENVIRONMENTS.map((environment) => checkLearningSvcLessonMode({ environment }));
}

/** The one-line report for an environment that passed. */
export function describeResult(result) {
  const head = `check-learning-svc-lesson-mode: ${SERVICE} ${result.environment} ${LESSON_MODE_KEY}=${result.resolved} (pinned in ${result.source})`;
  if (result.status === "pending_certification") {
    return `${head} — PENDING CERTIFICATION, target ${result.target}: authored lessons serve only until a sealed generated-lesson scorecard exists and this pin moves.`;
  }
  if (result.status === "test_bridge") {
    return `${head} — TEST BRIDGE (Prompt T0 / D7), target ${result.target}: allow-listed bridge tenants generate via ai-svc; all other tenants serve authored templates.`;
  }
  if (result.status === "generated_paused") {
    return `${head} — generated-only, deployed PAUSED by the kill switch (fresh lessons answer 503 lesson_generation_paused).`;
  }
  return `${head} — generated-only; boot requires the sealed scorecard wired in the same file.`;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const results = checkAllEnvironments();
  const findings = results.flatMap((r) => r.findings);
  if (findings.length > 0) {
    for (const f of findings) console.error(`[${f.severity}] ${f.rule} ${f.file}: ${f.message}`);
    process.exit(1);
  }
  for (const result of results) console.log(describeResult(result));
}
