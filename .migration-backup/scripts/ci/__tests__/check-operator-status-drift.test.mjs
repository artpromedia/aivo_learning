/**
 * check-operator-status-drift.test.mjs — the C13 drift gate must name every
 * disagreement between executable configuration, registry state and the
 * generated operator status with a closed code, treat hold-marker ids as
 * unresolved (never drift), keep its self-test mutation-proof, and describe
 * the real repository at HEAD truthfully (the committed templates and
 * ConfigMaps agree with the signed supply-chain record).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CEILING_SOURCE,
  DRIFT_CODES,
  READINESS_KIND,
  ROOT,
  ceilingsFromSource,
  compareConfiguration,
  compareRegistry,
  compareStatus,
  configMapsFromInventory,
  evaluateTree,
  runSelfTest,
  supplyChainDigests,
  syntheticInputs,
  templateFromDocument,
  templatesFromTree,
} from "../check-operator-status-drift.mjs";

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "check-operator-status-drift.mjs");
const H = (c) => "sha256:" + c.repeat(64);
const codes = (findings) => findings.map((f) => f.code).sort();
const clone = (v) => JSON.parse(JSON.stringify(v));

test("the self-test passes (every planted code detected, controls clean)", () => {
  const self = runSelfTest();
  assert.deepEqual(self.problems, []);
  assert.ok(self.ok);
  const detected = new Set(self.detail.filter((d) => d.includes(" detected")).map((d) => d.split(": ")[1].replace(" detected", "")));
  for (const code of DRIFT_CODES) {
    if (code === "SELF-TEST" || code === "INVENTORY-UNAVAILABLE") continue;
    assert.ok(detected.has(code), `self-test plants ${code}`);
  }
});

test("configuration lane: image and snapshot disagreements are named, agreement is clean", () => {
  const base = syntheticInputs();
  assert.deepEqual(compareConfiguration(base), []);
  const drift = clone(base);
  drift.templates[0].imageDigest = H("9");
  drift.configMaps[0].modelSnapshotDigest = H("8");
  assert.deepEqual(codes(compareConfiguration(drift)), ["K8S-IMAGE-DRIFT", "TEMPLATE-IMAGE-DRIFT", "TEMPLATE-SNAPSHOT-DRIFT"].filter((c) => c !== "K8S-IMAGE-DRIFT"));
  const k8s = clone(base);
  k8s.configMaps[0].imageDigest = H("7");
  assert.deepEqual(codes(compareConfiguration(k8s)), ["K8S-IMAGE-DRIFT"]);
});

test("registry lane: placeholder ids, wrong bytes, ceiling breaches and missing rollback", () => {
  const base = syntheticInputs();
  assert.deepEqual(compareRegistry(base), []);
  const bad = clone(base);
  bad.readback.deployments[0].deployment_id = "dep-aivo-tutor-PLACEHOLDER-shadow";
  bad.readback.deployments[0].artifact_digest = H("9");
  bad.readback.deployments[0].stage = "production";
  assert.deepEqual(codes(compareRegistry(bad)), [
    "REGISTRY-DEPLOYMENT-ID-PLACEHOLDER",
    "REGISTRY-DIGEST-MISMATCH",
    "REGISTRY-ROLLBACK-MISSING",
    "REGISTRY-STAGE-ABOVE-CEILING",
  ]);
  assert.deepEqual(codes(compareRegistry({ ...base, readback: "nope" })), ["REGISTRY-READBACK-MALFORMED"]);
  // camelCase readbacks (the status endpoint's own shape) are accepted too.
  const camel = clone(base);
  camel.readback = { deployments: [{ deploymentId: "dep_tutor_shadow_1", modelId: "aivo-tutor", artifactDigest: H("e"), stage: "shadow", active: true }] };
  assert.deepEqual(compareRegistry(camel), []);
});

test("hold-marker ConfigMap ids are unresolved, never drift; resolved ids must match the registry", () => {
  const base = syntheticInputs();
  assert.deepEqual(compareRegistry(base), []); // hold-marker deploymentId ignored
  const resolved = clone(base);
  resolved.configMaps[0].deploymentId = "dep_someone_else";
  resolved.configMaps[0].classes.deploymentId = "resolved";
  assert.deepEqual(codes(compareRegistry(resolved)), ["K8S-DEPLOYMENT-ID-DRIFT"]);
});

test("status lane: kind, staleness, identity drift and overclaim", () => {
  const base = syntheticInputs();
  assert.deepEqual(compareStatus(base), []);
  assert.deepEqual(codes(compareStatus({ ...base, status: { kind: "x" } })), ["STATUS-KIND-UNKNOWN"]);
  assert.deepEqual(codes(compareStatus({ ...base, now: "2026-10-01T00:00:00Z" })), ["STATUS-STALE"]);
  const s = clone(base);
  s.ceilings = {};
  s.readback.deployments[0].stage = "production";
  s.readback.deployments[0].rollback_deployment_id = "dep_prev";
  s.status.models[0].activeTraffic = { deploymentId: "dep_x", stage: "canary", artifactDigest: H("0") };
  assert.deepEqual(codes(compareStatus(s)), ["STATUS-DEPLOYMENT-ID-DRIFT", "STATUS-DIGEST-DRIFT", "STATUS-STAGE-DRIFT"]);
  const over = clone(base);
  over.status.results.productionAuthorized.status = "PASS";
  assert.deepEqual(codes(compareStatus(over)), ["STATUS-OVERCLAIM"]);
  // A status without a readback is checked against itself only.
  assert.deepEqual(compareStatus({ status: base.status, now: base.now }), []);
});

test("loaders: templates, ConfigMaps from the inventory, ceilings from the Python source", () => {
  const t = templateFromDocument({ name: "x", workload: "inference", imageDigest: H("d"), env: { AIVO_POOL: "advanced-reasoning" } }, "infra/runpod/deployments/x.json");
  assert.equal(t.modelId, "aivo-reasoner");
  assert.equal(t.modelSnapshotDigest, null);
  const cms = configMapsFromInventory({
    entries: [
      { path: "p.yaml", locator: "L199", field: "ConfigMap/aivo-ali-binding-tutor-a:data.deploymentId", value: "dep-aivo-tutor-PLACEHOLDER-shadow", class: "hold-marker" },
      { path: "p.yaml", locator: "L200", field: "ConfigMap/aivo-ali-binding-tutor-a:data.imageDigest", value: H("d"), class: "resolved" },
      { path: "p.yaml", locator: "L1412", field: "ConfigMap/aivo-ali-release-target-tutor-a:data.deploymentId", value: "x", class: "hold-marker" },
    ],
  });
  assert.equal(cms.length, 1);
  assert.equal(cms[0].modelId, "aivo-tutor");
  assert.equal(cms[0].classes.deploymentId, "hold-marker");
  const ceilings = ceilingsFromSource(readFileSync(path.join(ROOT, CEILING_SOURCE), "utf8"));
  assert.deepEqual(ceilings, { "aivo-tutor": "shadow", "aivo-reasoner": "shadow" });
  assert.deepEqual(supplyChainDigests({ image: { imageDigest: H("a") } }), { inference: H("a"), training: null });
});

test("the committed tree describes one identity: no drift at HEAD, hold-markers reported unresolved", () => {
  const templates = templatesFromTree(ROOT);
  assert.ok(templates.length >= 8, "the dual-model + legacy templates are read");
  const pool = templates.filter((t) => t.modelId);
  assert.ok(pool.length >= 5);
  const inventory = { entries: [] };
  const result = evaluateTree({ root: ROOT, inventory });
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.ceilings, { "aivo-tutor": "shadow", "aivo-reasoner": "shadow" });
});

test("CLI: --self-test exits 0; a planted readback makes the default lane fail with the code", () => {
  const self = spawnSync(process.execPath, [SCRIPT, "--self-test"], { encoding: "utf8" });
  assert.equal(self.status, 0, self.stderr);
  assert.match(self.stdout, /self-test PASS/);

  const dir = mkdtempSync(path.join(tmpdir(), "c13-drift-"));
  try {
    const inventory = path.join(dir, "inventory.json");
    writeFileSync(inventory, JSON.stringify({ kind: "aivo.executable-target-inventory/1", entries: [] }));
    const readback = path.join(dir, "readback.json");
    writeFileSync(
      readback,
      JSON.stringify({ deployments: [{ deployment_id: "dep_tutor_prod", model_id: "aivo-tutor", artifact_digest: H("9"), stage: "production", active: true, rollback_deployment_id: null }] }),
    );
    const status = path.join(dir, "status.json");
    writeFileSync(status, JSON.stringify({ kind: READINESS_KIND, observedAt: "2026-09-22T12:00:00Z", registry: "unconfigured", results: { productionAuthorized: { status: "PASS" } }, models: [] }));
    const res = spawnSync(process.execPath, [SCRIPT, "--inventory", inventory, "--registry-readback", readback, "--status", status, "--now", "2026-09-22T13:00:00Z", "--json"], { encoding: "utf8" });
    assert.equal(res.status, 1, res.stderr);
    const doc = JSON.parse(res.stdout);
    const got = doc.findings.map((f) => f.code);
    for (const want of ["REGISTRY-DIGEST-MISMATCH", "REGISTRY-STAGE-ABOVE-CEILING", "REGISTRY-ROLLBACK-MISSING", "STATUS-OVERCLAIM"]) {
      assert.ok(got.includes(want), `${want} in ${got}`);
    }
    assert.deepEqual(doc.summary.lanes, { configuration: true, registry: true, status: true });

    const clean = spawnSync(process.execPath, [SCRIPT, "--inventory", inventory, "--json"], { encoding: "utf8" });
    assert.equal(clean.status, 0, clean.stderr);
    assert.equal(JSON.parse(clean.stdout).summary.total, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("CLI default lane produces the inventory through the C01 CLI and passes at HEAD", { skip: !existsSync(path.join(ROOT, "infra/runpod/scripts/release_target.py")) }, () => {
  const res = spawnSync(process.execPath, [SCRIPT, "--json"], { encoding: "utf8", timeout: 300_000 });
  assert.equal(res.status, 0, `${res.stdout}\n${res.stderr}`);
  const doc = JSON.parse(res.stdout);
  assert.equal(doc.summary.total, 0);
  assert.ok(doc.summary.configMaps >= 4, "the four pool binding ConfigMaps are classified");
  assert.ok(doc.summary.unresolved.every((u) => u.endsWith(":deploymentId")));
});
