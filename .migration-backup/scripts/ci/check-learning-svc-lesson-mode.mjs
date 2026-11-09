#!/usr/bin/env node
/**
 * Release gate (D11): learning-svc's PRODUCTION lesson-script mode must be
 * stated explicitly by the deploy config, and it must be `authored_only`.
 *
 * Why: learning-svc deploys through the aivo-service Helm chart with
 * values-production.yaml, whose envFrom mounts only aivo-common-env +
 * aivo-svc-urls — not the aivo-enterprise-flags ConfigMap that declares
 * AIVO_LESSON_SCRIPT_MODE. The pods therefore resolved the mode from
 * services/learning-svc/src/services/lesson-script-mode.ts's code default
 * (`authored_only`), and no deploy artifact said what production serves.
 * Mounting the whole flags map would silently change the production value of
 * every other flag learning-svc reads, so the mode is pinned instead in
 * values-production-learning-svc.yaml's container `env` (deploy-from-
 * manifest.sh loads values-<env>-<name>.yaml after the shared file; `env` is
 * a map, so Helm deep-merges it, and a container `env` entry beats any
 * envFrom copy of the same key).
 *
 * Resolution mirrors Helm's value layering for the `env` map:
 *   values.yaml (chart defaults) → values-production.yaml →
 *   values-production-learning-svc.yaml, later files winning per key.
 * The chart template skips empty-string env values, so "" counts as unset.
 *
 * Findings (all P0):
 *   SERVICE-VALUES-MISSING          values-production-learning-svc.yaml absent
 *   LESSON-MODE-UNPINNED            AIVO_LESSON_SCRIPT_MODE not set (or "")
 *   LESSON-MODE-NOT-AUTHORED-ONLY   set to anything but "authored_only"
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
export const ENVIRONMENT = "production";
export const LESSON_MODE_KEY = "AIVO_LESSON_SCRIPT_MODE";
export const EXPECTED_PRODUCTION_MODE = "authored_only";
export const SERVICE_VALUES_REL = `${CHART_REL}/values-${ENVIRONMENT}-${SERVICE}.yaml`;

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
 * The flat scalar entries of a values file's top-level `env:` map
 * ({KEY: value}), or null when the file has no top-level `env:`. Nested maps
 * and comments are ignored.
 */
export function parseTopLevelEnv(yamlText) {
  const lines = String(yamlText).split("\n");
  const start = lines.findIndex((l) => /^env:\s*(#.*)?$/.test(l));
  if (start < 0) return null;
  const env = {};
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line) && !/^#/.test(line)) break; // next top-level key
    const m = /^ {2}([A-Za-z_][A-Za-z0-9_]*):(.*)$/.exec(line);
    if (!m) continue;
    const rest = m[2];
    if (rest.trim() === "" || /^\s*#/.test(rest)) continue; // nested map header
    env[m[1]] = unquote(rest);
  }
  return env;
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

function defaultLayers() {
  const files = [
    `${CHART_REL}/values.yaml`,
    `${CHART_REL}/values-${ENVIRONMENT}.yaml`,
    SERVICE_VALUES_REL,
  ];
  return files
    .filter((rel) => fs.existsSync(path.join(ROOT, rel)))
    .map((rel) => ({ file: rel, text: fs.readFileSync(path.join(ROOT, rel), "utf8") }));
}

/**
 * Run the gate. `options.layers` overrides the on-disk files (tests);
 * `requireServiceFile` defaults to true for the on-disk run.
 */
export function checkLearningSvcLessonMode(options = {}) {
  const layers = options.layers ?? defaultLayers();
  const requireServiceFile = options.requireServiceFile ?? !options.layers;
  const findings = [];
  if (
    requireServiceFile &&
    !layers.some((l) => l.file === SERVICE_VALUES_REL || l.file.endsWith(`-${SERVICE}.yaml`))
  ) {
    findings.push(
      finding(
        SERVICE_VALUES_REL,
        "SERVICE-VALUES-MISSING",
        `${SERVICE_VALUES_REL} is missing — learning-svc production has no per-service values to state its lesson mode.`,
      ),
    );
  }
  const { value, source } = resolveServiceEnv(layers, LESSON_MODE_KEY);
  if (value === undefined || value === "") {
    findings.push(
      finding(
        SERVICE_VALUES_REL,
        "LESSON-MODE-UNPINNED",
        `${LESSON_MODE_KEY} is not set for ${SERVICE} in ${ENVIRONMENT} — the pod would fall back to the code default; pin "${EXPECTED_PRODUCTION_MODE}" explicitly in env.`,
      ),
    );
  } else if (value !== EXPECTED_PRODUCTION_MODE) {
    findings.push(
      finding(
        source,
        "LESSON-MODE-NOT-AUTHORED-ONLY",
        `${LESSON_MODE_KEY} resolves to "${value}" for ${SERVICE} in ${ENVIRONMENT} (from ${source}); production must serve "${EXPECTED_PRODUCTION_MODE}".`,
      ),
    );
  }
  return { findings, resolved: value ?? null, source };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { findings, resolved, source } = checkLearningSvcLessonMode();
  if (findings.length > 0) {
    for (const f of findings) console.error(`[${f.severity}] ${f.rule} ${f.file}: ${f.message}`);
    process.exit(1);
  }
  console.log(
    `check-learning-svc-lesson-mode: ${SERVICE} ${ENVIRONMENT} ${LESSON_MODE_KEY}=${resolved} (pinned in ${source})`,
  );
}
