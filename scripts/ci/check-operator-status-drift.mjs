#!/usr/bin/env node
/**
 * check-operator-status-drift.mjs  (pnpm audit:operator-status-drift)
 *
 * OPERATOR STATUS DRIFT GATE (C13). Three views of ONE deployment identity
 * must agree, and the gate names every disagreement with a closed code:
 *
 *   (a) EXECUTABLE CONFIGURATION — the committed RunPod deployment templates
 *       (infra/runpod/deployments/**), the Kubernetes binding ConfigMaps
 *       (as classified by the C01 executable-target inventory,
 *       `release_target.py inventory --check`) and the signed supply-chain
 *       record (image digests). Always checked.
 *   (b) REGISTRY STATE — an optional `--registry-readback FILE`: the SAME
 *       `{deployments: [...]}` document the C01 compiler takes
 *       (GET /api/model-serving/deployments?modelId=<id>&active=true).
 *   (c) GENERATED OPERATOR STATUS — an optional `--status FILE`: an
 *       `aivo.operator-status.readiness/1` document
 *       (GET /api/model-serving/model-program/status/readiness).
 *
 * Codes (closed; every one is a finding, exit 1):
 *   TEMPLATE-IMAGE-DRIFT           template imageDigest != signed digest for its workload
 *   TEMPLATE-SNAPSHOT-DRIFT        template and binding ConfigMap disagree on the pool's snapshot digest
 *   K8S-IMAGE-DRIFT                binding ConfigMap imageDigest != signed inference digest
 *   K8S-DEPLOYMENT-ID-DRIFT        a RESOLVED ConfigMap deploymentId is not the registry's active binding
 *   REGISTRY-READBACK-MALFORMED    the readback is not {deployments: [...]}
 *   REGISTRY-DEPLOYMENT-ID-PLACEHOLDER  the registry carries a placeholder deployment id
 *   REGISTRY-DIGEST-MISMATCH       the active binding serves other bytes than the configuration pins
 *   REGISTRY-STAGE-ABOVE-CEILING   the active binding sits above the signed serving ceiling
 *   REGISTRY-ROLLBACK-MISSING      an active traffic-stage binding has no rollback target
 *   STATUS-KIND-UNKNOWN            the status file is not a readiness/1 document
 *   STATUS-STALE                   the status observedAt is older than --max-age-hours (default 24)
 *   STATUS-DEPLOYMENT-ID-DRIFT     status and readback disagree on the active traffic deployment
 *   STATUS-DIGEST-DRIFT            status and readback disagree on the served artifact digest
 *   STATUS-STAGE-DRIFT             status and readback disagree on the served stage
 *   STATUS-OVERCLAIM               status says productionAuthorized PASS with nothing servable behind it
 *   INVENTORY-UNAVAILABLE          the inventory could not be produced or parsed
 *   SELF-TEST                      a detector missed its planted case (gate fails closed)
 *
 * Hold-marker deployment ids (`dep-…-PLACEHOLDER-…`, the F02 policy state)
 * are REPORTED as unresolved, never as drift: an honest missing dependency
 * is not a disagreement.
 *
 * SELF-TEST (mutation-proof): every invocation first replays a planted
 * case for every code through the same comparators. `--self-test` alone
 * prints the detail. `--json` for machine output.
 *
 * Output: .sweep/findings-check-operator-status-drift.json. Exit 1 on any
 * finding, else 0.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
export const ROOT = path.resolve(path.dirname(__filename), "..", "..");
export const SCRIPT_NAME = "check-operator-status-drift";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);
export const INVENTORY_CLI = "infra/runpod/scripts/release_target.py";
export const SUPPLY_CHAIN = "infra/k8s/model-serving/supply-chain-record.json";
export const CEILING_SOURCE = "services/model-serving-svc/src/model_serving_svc/serving_ceiling.py";
export const TEMPLATE_DIR = "infra/runpod/deployments";
export const STAGES = ["offline", "shadow", "staging", "canary", "production"];
export const TRAFFIC_STAGES = ["canary", "production"];
export const READINESS_KIND = "aivo.operator-status.readiness/1";
export const INVENTORY_KIND = "aivo.executable-target-inventory/1";
export const POOL_MODEL = { "default-tutoring": "aivo-tutor", "advanced-reasoning": "aivo-reasoner" };
export const CONFIGMAP_POOL = { tutor: "aivo-tutor", reasoner: "aivo-reasoner" };
const PYTHON = process.env.PYTHON ?? "python3";
const CONFIGMAP_RE = /^ConfigMap\/aivo-ali-binding-(tutor|reasoner)-([a-z]):data\.(deploymentId|imageDigest|modelSnapshotDigest|manifestDigest)$/;

export const DRIFT_CODES = Object.freeze([
  "TEMPLATE-IMAGE-DRIFT",
  "TEMPLATE-SNAPSHOT-DRIFT",
  "K8S-IMAGE-DRIFT",
  "K8S-DEPLOYMENT-ID-DRIFT",
  "REGISTRY-READBACK-MALFORMED",
  "REGISTRY-DEPLOYMENT-ID-PLACEHOLDER",
  "REGISTRY-DIGEST-MISMATCH",
  "REGISTRY-STAGE-ABOVE-CEILING",
  "REGISTRY-ROLLBACK-MISSING",
  "STATUS-KIND-UNKNOWN",
  "STATUS-STALE",
  "STATUS-DEPLOYMENT-ID-DRIFT",
  "STATUS-DIGEST-DRIFT",
  "STATUS-STAGE-DRIFT",
  "STATUS-OVERCLAIM",
  "INVENTORY-UNAVAILABLE",
  "SELF-TEST",
]);

const finding = (code, message, evidence) => {
  if (!DRIFT_CODES.includes(code)) throw new Error(`unknown drift code ${code}`);
  return { code, message, evidence };
};
const rank = (stage) => STAGES.indexOf(stage);
const field = (row, ...keys) => {
  for (const k of keys) if (row != null && row[k] != null && row[k] !== "") return String(row[k]);
  return null;
};
const isPlaceholder = (id) => id != null && /placeholder/i.test(id);

// ---------------------------------------------------------------------------
// Loaders (pure over documents; the tree readers are thin)
// ---------------------------------------------------------------------------

export function templatesFromTree(root = ROOT) {
  const out = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name !== "benchmarks") walk(full);
        continue;
      }
      if (!e.name.endsWith(".json")) continue;
      let doc;
      try {
        doc = JSON.parse(fs.readFileSync(full, "utf8"));
      } catch {
        continue;
      }
      out.push(templateFromDocument(doc, path.relative(root, full).split(path.sep).join("/")));
    }
  };
  walk(path.join(root, TEMPLATE_DIR));
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

export function templateFromDocument(doc, rel) {
  const pool = doc && doc.env ? doc.env.AIVO_POOL : null;
  return {
    path: rel,
    name: field(doc, "name"),
    workload: field(doc, "workload") ?? "inference",
    imageDigest: field(doc, "imageDigest"),
    modelSnapshotDigest: field(doc, "modelSnapshotDigest"),
    snapshotObjectKey: field(doc, "snapshotObjectKey"),
    modelId: pool ? (POOL_MODEL[pool] ?? null) : null,
  };
}

export function configMapsFromInventory(inventory) {
  const byName = new Map();
  const entries = inventory && Array.isArray(inventory.entries) ? inventory.entries : [];
  for (const entry of entries) {
    // Inventory rows carry the ConfigMap key path in `field`
    // ("ConfigMap/<name>:data.<key>"); `locator` is the line ("L199").
    const m = CONFIGMAP_RE.exec(String(entry.field ?? entry.locator ?? ""));
    if (!m) continue;
    const [, pool, replica, key] = m;
    const name = `aivo-ali-binding-${pool}-${replica}`;
    const cm = byName.get(name) ?? { name, modelId: CONFIGMAP_POOL[pool], replica, path: entry.path, classes: {} };
    cm[key] = entry.value == null || entry.value === "" ? null : String(entry.value);
    cm.classes[key] = entry.class;
    byName.set(name, cm);
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function ceilingsFromSource(src) {
  const out = {};
  const blocks = String(src ?? "").split(/ServingCeiling\(/).slice(1);
  for (const block of blocks) {
    const model = /model_id="([^"]+)"/.exec(block);
    const stage = /max_stage="([^"]+)"/.exec(block);
    if (model && stage) out[model[1]] = stage[1];
  }
  return out;
}

export function supplyChainDigests(record) {
  return {
    inference: field(record && record.image, "imageDigest"),
    training: field(record && record.trainingImage, "imageDigest"),
  };
}

export function readbackRows(readback) {
  const rows = readback && Array.isArray(readback.deployments) ? readback.deployments : readback;
  if (!Array.isArray(rows) || rows.some((r) => r == null || typeof r !== "object")) return null;
  return rows;
}

const activeRowsFor = (rows, modelId) =>
  rows.filter((r) => field(r, "model_id", "modelId") === modelId && r.active !== false);

// ---------------------------------------------------------------------------
// Comparators (pure)
// ---------------------------------------------------------------------------

export function compareConfiguration({ templates, configMaps, supplyChain }) {
  const findings = [];
  for (const t of templates) {
    const want = t.workload === "training" ? supplyChain.training : supplyChain.inference;
    if (want && t.imageDigest && t.imageDigest !== want) {
      findings.push(finding("TEMPLATE-IMAGE-DRIFT", `${t.path} pins ${t.imageDigest.slice(0, 19)}… but the signed ${t.workload} image is ${want.slice(0, 19)}…`, t.path));
    }
  }
  for (const cm of configMaps) {
    if (supplyChain.inference && cm.imageDigest && cm.imageDigest !== supplyChain.inference) {
      findings.push(finding("K8S-IMAGE-DRIFT", `${cm.name} imageDigest ${cm.imageDigest.slice(0, 19)}… is not the signed inference image ${supplyChain.inference.slice(0, 19)}…`, `${cm.path}:${cm.name}`));
    }
    for (const t of templates) {
      if (t.workload !== "inference" || t.modelId !== cm.modelId || !t.modelSnapshotDigest || !cm.modelSnapshotDigest) continue;
      if (t.modelSnapshotDigest !== cm.modelSnapshotDigest) {
        findings.push(finding("TEMPLATE-SNAPSHOT-DRIFT", `${t.path} and ${cm.name} disagree on ${cm.modelId}'s snapshot digest (${t.modelSnapshotDigest.slice(0, 19)}… vs ${cm.modelSnapshotDigest.slice(0, 19)}…)`, `${t.path} | ${cm.path}:${cm.name}`));
      }
    }
  }
  return findings;
}

export function compareRegistry({ readback, templates, configMaps, ceilings }) {
  const rows = readbackRows(readback);
  if (rows === null) return [finding("REGISTRY-READBACK-MALFORMED", "registry readback must be the {deployments: [...]} API response", "--registry-readback")];
  const findings = [];
  const models = new Set([
    ...templates.map((t) => t.modelId).filter(Boolean),
    ...configMaps.map((c) => c.modelId).filter(Boolean),
    ...rows.map((r) => field(r, "model_id", "modelId")).filter(Boolean),
  ]);
  for (const model of [...models].sort()) {
    const active = activeRowsFor(rows, model);
    if (!active.length) continue;
    const binding = active[0];
    const id = field(binding, "deployment_id", "deploymentId");
    const digest = field(binding, "artifact_digest", "artifactDigest");
    const stage = field(binding, "stage");
    const rollback = field(binding, "rollback_deployment_id", "rollbackDeploymentId");
    const where = `readback:${model}:${id ?? "<no id>"}`;
    if (isPlaceholder(id) || !id) findings.push(finding("REGISTRY-DEPLOYMENT-ID-PLACEHOLDER", `active binding for ${model} carries a placeholder/empty deployment id`, where));
    for (const t of templates) {
      if (t.modelId !== model || t.workload !== "inference" || !t.modelSnapshotDigest || !digest) continue;
      if (t.modelSnapshotDigest !== digest) findings.push(finding("REGISTRY-DIGEST-MISMATCH", `${model}: the active binding serves ${digest.slice(0, 19)}… but ${t.path} pins ${t.modelSnapshotDigest.slice(0, 19)}…`, where));
    }
    const cap = ceilings[model];
    if (cap && stage && rank(stage) > rank(cap)) findings.push(finding("REGISTRY-STAGE-ABOVE-CEILING", `${model}: active binding at ${stage} is above the signed ceiling ${cap}`, where));
    if (stage && TRAFFIC_STAGES.includes(stage) && !rollback) findings.push(finding("REGISTRY-ROLLBACK-MISSING", `${model}: active ${stage} binding has no rollback target`, where));
    for (const cm of configMaps) {
      if (cm.modelId !== model || cm.classes.deploymentId !== "resolved" || !cm.deploymentId) continue;
      if (id && cm.deploymentId !== id) findings.push(finding("K8S-DEPLOYMENT-ID-DRIFT", `${cm.name} names ${cm.deploymentId} but the registry's active binding for ${model} is ${id}`, `${cm.path}:${cm.name}`));
    }
  }
  return findings;
}

export function compareStatus({ status, readback, now = new Date().toISOString(), maxAgeHours = 24 }) {
  if (!status || status.kind !== READINESS_KIND) {
    return [finding("STATUS-KIND-UNKNOWN", `status file must be ${READINESS_KIND}, got ${status && status.kind ? status.kind : typeof status}`, "--status")];
  }
  const findings = [];
  const observed = Date.parse(String(status.observedAt ?? ""));
  if (Number.isNaN(observed) || Date.parse(now) - observed > maxAgeHours * 3_600_000) {
    findings.push(finding("STATUS-STALE", `status observedAt ${status.observedAt ?? "<missing>"} is older than ${maxAgeHours}h (or undated)`, "--status:observedAt"));
  }
  const rows = readback === undefined ? undefined : readbackRows(readback);
  const models = Array.isArray(status.models) ? status.models : [];
  let servableAny = false;
  for (const m of models) {
    if (m && m.servable === true) servableAny = true;
    if (!m || rows == null) continue;
    const traffic = activeRowsFor(rows, m.modelId).filter((r) => TRAFFIC_STAGES.includes(field(r, "stage")))[0] ?? null;
    const claim = m.activeTraffic ?? null;
    const where = `status:${m.modelId}`;
    if (claim && !traffic) {
      findings.push(finding("STATUS-DEPLOYMENT-ID-DRIFT", `${m.modelId}: status names active traffic ${claim.deploymentId} but the readback has no active traffic binding`, where));
      continue;
    }
    if (!claim && traffic) {
      findings.push(finding("STATUS-DEPLOYMENT-ID-DRIFT", `${m.modelId}: the readback has active traffic ${field(traffic, "deployment_id", "deploymentId")} but the status shows none`, where));
      continue;
    }
    if (!claim || !traffic) continue;
    const rbId = field(traffic, "deployment_id", "deploymentId");
    const rbDigest = field(traffic, "artifact_digest", "artifactDigest");
    const rbStage = field(traffic, "stage");
    if (claim.deploymentId !== rbId) findings.push(finding("STATUS-DEPLOYMENT-ID-DRIFT", `${m.modelId}: status ${claim.deploymentId} vs readback ${rbId}`, where));
    if (claim.artifactDigest && rbDigest && claim.artifactDigest !== rbDigest) findings.push(finding("STATUS-DIGEST-DRIFT", `${m.modelId}: status serves ${String(claim.artifactDigest).slice(0, 19)}… vs readback ${rbDigest.slice(0, 19)}…`, where));
    if (claim.stage && rbStage && claim.stage !== rbStage) findings.push(finding("STATUS-STAGE-DRIFT", `${m.modelId}: status stage ${claim.stage} vs readback ${rbStage}`, where));
  }
  const prod = status.results && status.results.productionAuthorized;
  if (prod && prod.status === "PASS") {
    const readbackTraffic = rows == null ? null : rows.some((r) => r.active !== false && TRAFFIC_STAGES.includes(field(r, "stage")));
    if (status.registry === "unconfigured" || !servableAny || readbackTraffic === false) {
      findings.push(finding("STATUS-OVERCLAIM", "productionAuthorized is PASS but no servable active traffic binding stands behind it", "status:results.productionAuthorized"));
    }
  }
  return findings;
}

// ---------------------------------------------------------------------------
// Self-test (mutation-proof)
// ---------------------------------------------------------------------------

const H = (c) => "sha256:" + c.repeat(64);

export function syntheticInputs() {
  const supplyChain = { inference: H("d"), training: H("1") };
  const templates = [
    { path: "infra/runpod/deployments/dual-model/aivo-ali-inference-tutor-a.json", name: "tutor-a", workload: "inference", imageDigest: H("d"), modelSnapshotDigest: H("e"), snapshotObjectKey: "snapshots/x", modelId: "aivo-tutor" },
    { path: "infra/runpod/deployments/dual-model/aivo-ali-training-reasoner-a100.json", name: "train", workload: "training", imageDigest: H("1"), modelSnapshotDigest: H("f"), snapshotObjectKey: "snapshots/y", modelId: "aivo-reasoner" },
  ];
  const configMaps = [
    { name: "aivo-ali-binding-tutor-a", modelId: "aivo-tutor", replica: "a", path: "infra/k8s/model-serving/dual-model-pools.yaml", deploymentId: "dep-aivo-tutor-PLACEHOLDER-shadow", imageDigest: H("d"), modelSnapshotDigest: H("e"), manifestDigest: H("4"), classes: { deploymentId: "hold-marker", imageDigest: "resolved", modelSnapshotDigest: "resolved", manifestDigest: "resolved" } },
  ];
  const ceilings = { "aivo-tutor": "shadow", "aivo-reasoner": "shadow" };
  const readback = { deployments: [{ deployment_id: "dep_tutor_shadow_1", model_id: "aivo-tutor", model_version: "9d18", artifact_digest: H("e"), stage: "shadow", active: true, rollback_deployment_id: null, receipt_status: "verified" }] };
  const status = {
    kind: READINESS_KIND,
    observedAt: "2026-09-22T12:00:00Z",
    registry: "model-serving-svc.model_deployment_bindings",
    results: { sourceComplete: { status: "HOLD" }, realTrainingProven: { status: "HOLD" }, servingQualified: { status: "HOLD" }, productionAuthorized: { status: "HOLD" } },
    models: [{ modelId: "aivo-tutor", activeTraffic: null, servable: false, reasonCodes: ["no-active-traffic-deployment"] }],
  };
  return { supplyChain, templates, configMaps, ceilings, readback, status, now: "2026-09-22T13:00:00Z" };
}

const clone = (v) => JSON.parse(JSON.stringify(v));

export function runSelfTest() {
  const problems = [];
  const detail = [];
  const expect = (name, findings, wantCode) => {
    const codes = new Set(findings.map((f) => f.code));
    if (wantCode === null) {
      if (findings.length) problems.push(`${name}: control flagged (${[...codes].join(",")})`);
      else detail.push(`ok  ${name}: control clean`);
    } else if (!codes.has(wantCode)) {
      problems.push(`${name}: expected ${wantCode}, got ${[...codes].join(",") || "none"}`);
    } else {
      detail.push(`ok  ${name}: ${wantCode} detected`);
    }
  };
  const base = syntheticInputs();

  expect("configuration-clean", compareConfiguration(base), null);
  let s = clone(base);
  s.templates[0].imageDigest = H("9");
  expect("template-image-drift", compareConfiguration(s), "TEMPLATE-IMAGE-DRIFT");
  s = clone(base);
  s.templates[1].imageDigest = H("9");
  expect("template-image-drift-training", compareConfiguration(s), "TEMPLATE-IMAGE-DRIFT");
  s = clone(base);
  s.configMaps[0].modelSnapshotDigest = H("9");
  expect("template-snapshot-drift", compareConfiguration(s), "TEMPLATE-SNAPSHOT-DRIFT");
  s = clone(base);
  s.configMaps[0].imageDigest = H("9");
  expect("k8s-image-drift", compareConfiguration(s), "K8S-IMAGE-DRIFT");

  expect("registry-clean", compareRegistry(base), null);
  expect("registry-malformed", compareRegistry({ ...base, readback: { rows: [] } }), "REGISTRY-READBACK-MALFORMED");
  s = clone(base);
  s.readback.deployments[0].deployment_id = "dep-aivo-tutor-PLACEHOLDER-shadow";
  expect("registry-placeholder", compareRegistry(s), "REGISTRY-DEPLOYMENT-ID-PLACEHOLDER");
  s = clone(base);
  s.readback.deployments[0].artifact_digest = H("9");
  expect("registry-digest-mismatch", compareRegistry(s), "REGISTRY-DIGEST-MISMATCH");
  s = clone(base);
  s.readback.deployments[0].stage = "canary";
  s.readback.deployments[0].rollback_deployment_id = "dep_prev";
  expect("registry-stage-above-ceiling", compareRegistry(s), "REGISTRY-STAGE-ABOVE-CEILING");
  s = clone(base);
  s.ceilings = {};
  s.readback.deployments[0].stage = "production";
  expect("registry-rollback-missing", compareRegistry(s), "REGISTRY-ROLLBACK-MISSING");
  s = clone(base);
  s.configMaps[0].deploymentId = "dep_other";
  s.configMaps[0].classes.deploymentId = "resolved";
  expect("k8s-deployment-id-drift", compareRegistry(s), "K8S-DEPLOYMENT-ID-DRIFT");
  s = clone(base);
  s.configMaps[0].deploymentId = "dep_tutor_shadow_1";
  s.configMaps[0].classes.deploymentId = "resolved";
  expect("k8s-deployment-id-clean", compareRegistry(s), null);

  expect("status-clean", compareStatus(base), null);
  expect("status-kind-unknown", compareStatus({ ...base, status: { kind: "aivo.other/1" } }), "STATUS-KIND-UNKNOWN");
  expect("status-stale", compareStatus({ ...base, now: "2026-09-25T00:00:00Z" }), "STATUS-STALE");
  s = clone(base);
  s.status.models[0].activeTraffic = { deploymentId: "dep_ghost", stage: "production", artifactDigest: H("e") };
  expect("status-deployment-id-drift-no-readback-traffic", compareStatus(s), "STATUS-DEPLOYMENT-ID-DRIFT");
  s = clone(base);
  s.ceilings = {};
  s.readback.deployments[0].stage = "production";
  s.readback.deployments[0].rollback_deployment_id = "dep_prev";
  s.status.models[0].activeTraffic = { deploymentId: "dep_other", stage: "production", artifactDigest: H("e") };
  expect("status-deployment-id-drift", compareStatus(s), "STATUS-DEPLOYMENT-ID-DRIFT");
  s.status.models[0].activeTraffic = { deploymentId: "dep_tutor_shadow_1", stage: "production", artifactDigest: H("9") };
  expect("status-digest-drift", compareStatus(s), "STATUS-DIGEST-DRIFT");
  s.status.models[0].activeTraffic = { deploymentId: "dep_tutor_shadow_1", stage: "canary", artifactDigest: H("e") };
  expect("status-stage-drift", compareStatus(s), "STATUS-STAGE-DRIFT");
  s.status.models[0].activeTraffic = { deploymentId: "dep_tutor_shadow_1", stage: "production", artifactDigest: H("e") };
  expect("status-traffic-agrees", compareStatus(s), null);
  s = clone(base);
  s.status.results.productionAuthorized.status = "PASS";
  expect("status-overclaim", compareStatus(s), "STATUS-OVERCLAIM");
  s = clone(base);
  s.status.registry = "unconfigured";
  s.status.results.productionAuthorized.status = "PASS";
  s.status.models[0].servable = true;
  expect("status-overclaim-unconfigured", compareStatus({ ...s, readback: undefined }), "STATUS-OVERCLAIM");

  return { ok: problems.length === 0, problems, detail };
}

// ---------------------------------------------------------------------------
// Tree readers + drive
// ---------------------------------------------------------------------------

function readJson(rel) {
  try {
    return JSON.parse(fs.readFileSync(path.isAbsolute(rel) ? rel : path.join(ROOT, rel), "utf8"));
  } catch {
    return null;
  }
}

export function produceInventory({ root = ROOT, python = PYTHON } = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(AIVO_|RUNPOD_)/.test(k)));
  const res = spawnSync(python, [path.join(root, INVENTORY_CLI), "inventory", "--check"], { cwd: root, env, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (res.error || res.status !== 0) return { inventory: null, error: res.error ? String(res.error.message) : `exit ${res.status}: ${(res.stderr || "").trim().slice(0, 400)}` };
  try {
    const inventory = JSON.parse(res.stdout);
    if (inventory.kind !== INVENTORY_KIND) return { inventory: null, error: `unexpected inventory kind ${inventory.kind}` };
    return { inventory, error: null };
  } catch (e) {
    return { inventory: null, error: `inventory is not JSON: ${e.message}` };
  }
}

export function evaluateTree({ root = ROOT, inventory, readback, status, now, maxAgeHours }) {
  const findings = [];
  const templates = templatesFromTree(root);
  const supplyChain = supplyChainDigests(readJson(SUPPLY_CHAIN));
  const ceilings = ceilingsFromSource(fs.existsSync(path.join(root, CEILING_SOURCE)) ? fs.readFileSync(path.join(root, CEILING_SOURCE), "utf8") : "");
  const configMaps = configMapsFromInventory(inventory);
  findings.push(...compareConfiguration({ templates, configMaps, supplyChain }));
  if (readback !== undefined) findings.push(...compareRegistry({ readback, templates, configMaps, ceilings }));
  if (status !== undefined) findings.push(...compareStatus({ status, readback, now, maxAgeHours }));
  const unresolved = configMaps.filter((c) => c.classes.deploymentId === "hold-marker").map((c) => `${c.name}:deploymentId`);
  return { findings, unresolved, templates: templates.length, configMaps: configMaps.length, ceilings };
}

function parseArgs(argv) {
  const args = { json: false, quiet: false, selfTest: false, maxAgeHours: 24 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json") args.json = true;
    else if (a === "--quiet") args.quiet = true;
    else if (a === "--self-test") args.selfTest = true;
    else if (a === "--registry-readback") args.readback = argv[++i];
    else if (a === "--status") args.status = argv[++i];
    else if (a === "--inventory") args.inventory = argv[++i];
    else if (a === "--max-age-hours") args.maxAgeHours = Number(argv[++i]);
    else if (a === "--now") args.now = argv[++i];
    else {
      console.error(`unknown argument ${a}`);
      process.exit(3);
    }
  }
  return args;
}

function writeFindings(findings, extra) {
  const doc = {
    script: SCRIPT_NAME,
    ran_at: null,
    findings: findings.map((f) => ({ severity: "P0", ...f })).sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0)),
    summary: { total: findings.length, ...extra },
  };
  fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(doc, null, 2) + "\n", "utf8");
  return doc;
}

export function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  const self = runSelfTest();
  if (args.selfTest) {
    for (const line of self.detail) console.log(`[self-test] ${line}`);
    for (const p of self.problems) console.error(`[self-test] FAIL ${p}`);
    console.log(self.ok ? "self-test PASS" : `self-test FAIL: ${self.problems.length} problem(s)`);
    return self.ok ? 0 : 1;
  }
  const findings = [];
  if (!self.ok) for (const p of self.problems) findings.push(finding("SELF-TEST", `detector broken, gate fails closed: ${p}`, "run --self-test"));

  let inventory = null;
  if (args.inventory) {
    inventory = readJson(args.inventory);
    if (!inventory || inventory.kind !== INVENTORY_KIND) findings.push(finding("INVENTORY-UNAVAILABLE", `--inventory ${args.inventory} is not an ${INVENTORY_KIND} document`, args.inventory));
  } else {
    const produced = produceInventory();
    inventory = produced.inventory;
    if (!inventory) findings.push(finding("INVENTORY-UNAVAILABLE", `could not produce the executable-target inventory: ${produced.error}`, `${PYTHON} ${INVENTORY_CLI} inventory --check`));
  }
  let readback;
  if (args.readback) readback = readJson(args.readback) ?? { malformed: true };
  let status;
  if (args.status) status = readJson(args.status) ?? { kind: "unreadable" };
  const result = evaluateTree({ inventory: inventory ?? { entries: [] }, readback, status, now: args.now, maxAgeHours: args.maxAgeHours });
  findings.push(...result.findings);
  const doc = writeFindings(findings, { unresolved: result.unresolved, templates: result.templates, configMaps: result.configMaps, ceilings: result.ceilings, lanes: { configuration: true, registry: readback !== undefined, status: status !== undefined } });
  if (args.json) {
    process.stdout.write(JSON.stringify(doc, null, 2) + "\n");
  } else {
    if (!args.quiet) {
      console.log(`${SCRIPT_NAME} — self-test ${self.ok ? "passed" : "FAILED"}; templates=${result.templates} configMaps=${result.configMaps} lanes=${JSON.stringify(doc.summary.lanes)}`);
      for (const u of result.unresolved) console.log(`[unresolved] ${u} (hold-marker: honest missing dependency, not drift)`);
    }
    for (const f of doc.findings) {
      console.log(`[${f.severity}] ${f.code}: ${f.message}`);
      if (f.evidence) console.log(`    > ${f.evidence}`);
    }
    console.log(`${doc.findings.length === 0 ? "PASS" : "FAIL"}: total=${doc.summary.total}`);
  }
  return doc.findings.length > 0 ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exit(main());
}
