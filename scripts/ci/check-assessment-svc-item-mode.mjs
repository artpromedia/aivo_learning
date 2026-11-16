#!/usr/bin/env node
/**
 * Release gate (K12-7 open item A5): assessment-svc's baseline item mode must
 * be stated explicitly by the deploy config in production AND staging, and it
 * must be `reviewed_bank`.
 *
 * Why: assessment-svc deploys through the aivo-service Helm chart with
 * values-<env>.yaml, whose envFrom mounts only aivo-common-env +
 * aivo-svc-urls — not the aivo-enterprise-flags ConfigMap that declares
 * AIVO_BASELINE_ITEM_MODE. The pods therefore resolved the mode from
 * services/assessment-svc/src/services/baseline-item-mode.ts's code default
 * (`reviewed_bank`), and no deploy artifact said what an environment serves.
 * Mounting the whole flags map would silently change the value of every other
 * flag assessment-svc reads, so the mode is pinned instead in
 * values-<env>-assessment-svc.yaml's container `env` (deploy-from-manifest.sh
 * loads values-<env>-<name>.yaml after the shared file; `env` is a map, so
 * Helm deep-merges it, and a container `env` entry beats any envFrom copy of
 * the same key).
 *
 * Resolution mirrors Helm's value layering for the `env` map:
 *   values.yaml (chart defaults) → values-<env>.yaml →
 *   values-<env>-assessment-svc.yaml, later files winning per key.
 * The chart template skips empty-string env values, so "" counts as unset.
 *
 * Findings (all P0), each per environment:
 *   SERVICE-VALUES-MISSING          values-<env>-assessment-svc.yaml absent
 *   ITEM-MODE-UNPINNED              AIVO_BASELINE_ITEM_MODE not set (or "")
 *   ITEM-MODE-NOT-REVIEWED-BANK     set to anything but "reviewed_bank"
 *   SERVICE-ENVFROM-OVERRIDDEN      the per-service file declares `envFrom`:
 *                                   Helm replaces lists, so that would change
 *                                   what the pod mounts (the whole flags map,
 *                                   or the loss of aivo-common-env) — a
 *                                   separate, deliberate decision
 *   ITEM-MODE-CONFIGMAP-DISAGREES   the aivo-enterprise-flags ConfigMap
 *                                   declares a different value than the pin:
 *                                   the declared and the effective mode would
 *                                   differ without any file saying so
 *
 * Self-test: scripts/ci/__tests__/check-assessment-svc-item-mode.test.mjs.
 * Usage: node scripts/ci/check-assessment-svc-item-mode.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseTopLevelEnv, resolveServiceEnv } from "./check-learning-svc-lesson-mode.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const CHART_REL = "infra/helm/aivo-service";
export const SERVICE = "assessment-svc";
export const ENVIRONMENTS = ["production", "staging"];
export const ITEM_MODE_KEY = "AIVO_BASELINE_ITEM_MODE";
export const EXPECTED_ITEM_MODE = "reviewed_bank";
export const FLAGS_CONFIGMAP_REL = "infra/k8s/base/enterprise/feature-flags-configmap.yaml";
export const serviceValuesRel = (environment) => `${CHART_REL}/values-${environment}-${SERVICE}.yaml`;

const finding = (environment, file, rule, message) => ({ severity: "P0", environment, file, rule, message });

/** True when the values file declares a top-level `envFrom:` key. */
export function declaresTopLevelEnvFrom(yamlText) {
  return String(yamlText)
    .split("\n")
    .some((line) => /^envFrom:\s*(#.*)?$/.test(line) || /^envFrom:\s*\S/.test(line));
}

/**
 * The value a ConfigMap manifest's `data:` map declares for `key`, or
 * undefined when it declares none. Reads the first `data:` block only (the
 * flags manifest has one).
 */
export function configMapDataValue(yamlText, key) {
  const lines = String(yamlText).split("\n");
  const start = lines.findIndex((l) => /^data:\s*(#.*)?$/.test(l));
  if (start < 0) return undefined;
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line) && !/^#/.test(line)) break; // next top-level key
    const m = /^ {2}([A-Za-z_][A-Za-z0-9_]*):(.*)$/.exec(line);
    if (!m || m[1] !== key) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) return v.slice(1, -1);
    const hash = v.search(/\s#/);
    if (hash >= 0) v = v.slice(0, hash).trim();
    return v;
  }
  return undefined;
}

function defaultLayers(environment) {
  const files = [`${CHART_REL}/values.yaml`, `${CHART_REL}/values-${environment}.yaml`, serviceValuesRel(environment)];
  return files
    .filter((rel) => fs.existsSync(path.join(ROOT, rel)))
    .map((rel) => ({ file: rel, text: fs.readFileSync(path.join(ROOT, rel), "utf8") }));
}

function defaultConfigMap() {
  const abs = path.join(ROOT, FLAGS_CONFIGMAP_REL);
  return fs.existsSync(abs) ? { file: FLAGS_CONFIGMAP_REL, text: fs.readFileSync(abs, "utf8") } : null;
}

/**
 * Run the gate for ONE environment. `options.layers` overrides the on-disk
 * values files and `options.configMap` the flags manifest (tests; pass null
 * for "no manifest"). `requireServiceFile` defaults to true for the on-disk
 * run.
 */
export function checkAssessmentSvcItemMode(environment, options = {}) {
  const layers = options.layers ?? defaultLayers(environment);
  const requireServiceFile = options.requireServiceFile ?? !options.layers;
  const configMap = options.configMap === undefined ? defaultConfigMap() : options.configMap;
  const serviceRel = serviceValuesRel(environment);
  const isServiceLayer = (l) => l.file === serviceRel || l.file.endsWith(`-${SERVICE}.yaml`);
  const findings = [];

  if (requireServiceFile && !layers.some(isServiceLayer)) {
    findings.push(
      finding(
        environment,
        serviceRel,
        "SERVICE-VALUES-MISSING",
        `${serviceRel} is missing — ${SERVICE} ${environment} has no per-service values to state its baseline item mode.`,
      ),
    );
  }
  for (const layer of layers.filter(isServiceLayer)) {
    if (declaresTopLevelEnvFrom(layer.text)) {
      findings.push(
        finding(
          environment,
          layer.file,
          "SERVICE-ENVFROM-OVERRIDDEN",
          `${layer.file} declares envFrom — Helm replaces lists, so ${SERVICE} ${environment} would stop inheriting the shared envFrom ` +
            `(and mounting aivo-enterprise-flags would change every other flag it reads). Pin single keys in env instead, or change this gate deliberately.`,
        ),
      );
    }
  }

  const { value, source } = resolveServiceEnv(layers, ITEM_MODE_KEY);
  if (value === undefined || value === "") {
    findings.push(
      finding(
        environment,
        serviceRel,
        "ITEM-MODE-UNPINNED",
        `${ITEM_MODE_KEY} is not set for ${SERVICE} in ${environment} — the pod would fall back to the code default; pin "${EXPECTED_ITEM_MODE}" explicitly in env.`,
      ),
    );
  } else if (value !== EXPECTED_ITEM_MODE) {
    findings.push(
      finding(
        environment,
        source,
        "ITEM-MODE-NOT-REVIEWED-BANK",
        `${ITEM_MODE_KEY} resolves to "${value}" for ${SERVICE} in ${environment} (from ${source}); ${environment} must serve "${EXPECTED_ITEM_MODE}".`,
      ),
    );
  }

  const declared = configMap ? configMapDataValue(configMap.text, ITEM_MODE_KEY) : undefined;
  if (declared !== undefined && value !== undefined && value !== "" && declared !== value) {
    findings.push(
      finding(
        environment,
        configMap.file,
        "ITEM-MODE-CONFIGMAP-DISAGREES",
        `${configMap.file} declares ${ITEM_MODE_KEY}="${declared}" but ${SERVICE} ${environment} is pinned to "${value}" (from ${source}). ` +
          `${SERVICE} does not mount that ConfigMap, so the declared value would not take effect: change both together or neither.`,
      ),
    );
  }
  return { environment, findings, resolved: value ?? null, source, declaredInConfigMap: declared ?? null };
}

/** Run the gate for every environment (the on-disk run). */
export function checkAllEnvironments(options = {}) {
  return ENVIRONMENTS.map((environment) => checkAssessmentSvcItemMode(environment, options));
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const results = checkAllEnvironments();
  const findings = results.flatMap((r) => r.findings);
  if (findings.length > 0) {
    for (const f of findings) console.error(`[${f.severity}] ${f.rule} ${f.environment} ${f.file}: ${f.message}`);
    process.exit(1);
  }
  for (const r of results) {
    console.log(`check-assessment-svc-item-mode: ${SERVICE} ${r.environment} ${ITEM_MODE_KEY}=${r.resolved} (pinned in ${r.source})`);
  }
}
