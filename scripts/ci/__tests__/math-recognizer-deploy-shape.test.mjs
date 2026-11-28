// INK-13: math-recognizer-svc's deployment shape must agree with itself.
//
// The kustomize base said port 3062 and /healthz while ci/components.json
// (the deploy source of truth, deploy "helm") said 3000 and /health, and the
// aivo-svc-urls ConfigMap points MATH_RECOGNIZER_SVC_URL at :3000. The
// service listens on PORT (src/index.ts) and serves /health and /healthz, so
// every committed place that names a port or probe path must say 3000 and
// /health. learning-svc reads MATH_RECOGNIZER_URL, so its values must point at
// the same service and port.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");

const components = JSON.parse(read("ci/components.json"));
const list = Array.isArray(components) ? components : components.components;
const entry = list.find((c) => c.name === "math-recognizer-svc");

test("ci/components.json deploys math-recognizer-svc with helm on :3000 /health", () => {
  assert.ok(entry, "math-recognizer-svc entry");
  assert.equal(entry.deploy, "helm");
  assert.equal(entry.port, 3000);
  assert.equal(entry.health, "/health");
  // The chart's own default PORT and probe path are what helm deploys.
  const chart = read("infra/helm/aivo-service/values.yaml");
  assert.match(chart, /^\s+PORT: "3000"$/m);
  assert.match(chart, /^livenessProbe:\n\s+httpGet:\n\s+path: \/health$/m);
  assert.match(chart, /^readinessProbe:\n\s+httpGet:\n\s+path: \/health$/m);
});

test("the kustomize base manifest agrees with the deployed shape", () => {
  const manifest = read("infra/k8s/base/enterprise/math-recognizer-svc.yaml");
  const ports = [...manifest.matchAll(/(?:containerPort|port): (\d+)/g)].map((m) => Number(m[1]));
  assert.ok(ports.length >= 2);
  assert.ok(ports.every((p) => p === entry.port), `ports ${ports.join(",")}`);
  for (const m of manifest.matchAll(/\{name: (PORT|MATH_RECOGNIZER_PORT), value: "(\d+)"\}/g)) {
    assert.equal(Number(m[2]), entry.port, m[1]);
  }
  const probes = [...manifest.matchAll(/(readiness|liveness)Probe: \{httpGet: \{path: (\S+), port: http\}/g)];
  assert.equal(probes.length, 2);
  for (const p of probes) assert.equal(p[2], entry.health, `${p[1]}Probe`);
});

test("callers reach the service on the deployed port", () => {
  const urls = read("infra/k8s/web/base/svc-urls-configmap.yaml");
  assert.match(urls, new RegExp(`^\\s+MATH_RECOGNIZER_SVC_URL: "http://math-recognizer-svc:${entry.port}"$`, "m"));
  for (const env of ["staging", "production"]) {
    const values = read(`infra/helm/aivo-service/values-${env}-learning-svc.yaml`);
    assert.match(
      values,
      new RegExp(`^\\s+MATH_RECOGNIZER_URL: "http://math-recognizer-svc:${entry.port}"$`, "m"),
      `values-${env}-learning-svc.yaml MATH_RECOGNIZER_URL`,
    );
  }
});

test("the service serves the probed path and listens on PORT", () => {
  const index = read("services/math-recognizer-svc/src/index.ts");
  assert.match(index, /process\.env\.PORT/);
  const health = read("packages/enterprise-core/src/fastify-health.ts");
  assert.match(health, /app\.get\("\/health"/);
});
