// =============================================================================
// servicemonitor-render.test.mjs
// -----------------------------------------------------------------------------
// The staging Prometheus scraped nothing in aivo-staging (2026-12-04): it is
// kube-prometheus-stack installed as Helm release "monitoring", it selects
// ServiceMonitors labelled release=monitoring, and the chart's ServiceMonitors
// carried no such label. learning-svc's /metrics also answered 401 to a
// scraper without credentials, and so did tutor-svc's.
//
// Pinned on the RENDERED chart, for every Helm component in ci/components.json
// with the same values files deploy-from-manifest.sh passes:
//   - every staging ServiceMonitor carries release=monitoring and selects the
//     release's own Service on a port that Service exposes;
//   - a ServiceMonitor that presents a scrape credential and the pod it scrapes
//     read the SAME Secret key (METRICS_SCRAPE_TOKEN), optional on the pod
//     side, with Reloader watching that Secret; no credential, no env;
//   - learning-svc and tutor-svc present one in staging, and their auth hooks
//     accept it (isAuthorizedMetricsScrape);
//   - a credential with no key fails the render instead of rendering broken.
// kubeconform cannot check any of this: k8s-validate.sh runs it with
// -ignore-missing-schemas, which skips the ServiceMonitor CRD.
//
// Needs helm (as k8s-validate.sh does). Run:
//   node --test scripts/ci/__tests__/servicemonitor-render.test.mjs
// =============================================================================
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseYamlDocuments } from "../check-network-policy-render.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const CHART = path.join(ROOT, "infra", "helm", "aivo-service");
const DIGEST = `sha256:${"0".repeat(64)}`;
const COMPONENTS = JSON.parse(readFileSync(path.join(ROOT, "ci", "components.json"), "utf8"));
const HELM = COMPONENTS.components.filter((c) => c.deploy === "helm");

// What the staging Prometheus selects on (read from the cluster, 2026-12-04).
const STAGING_SELECTOR = { release: "monitoring" };
// Services whose global auth hook keeps GET /metrics behind a credential.
const SCRAPE_AUTH_SERVICES = ["learning-svc", "tutor-svc"];
const RELOAD_ANNOTATION = "secret.reloader.stakater.com/reload";

function helmTemplate(env, component, extra = []) {
  const args = ["template", component.name, CHART, "-f", path.join(CHART, `values-${env}.yaml`)];
  const own = path.join(CHART, `values-${env}-${component.name}.yaml`);
  if (existsSync(own)) args.push("-f", own);
  args.push(
    "--set", `serviceName=${component.name}`,
    "--set", `image.repository=ghcr.io/artpromedia/${component.image}`,
    "--set", `image.digest=${DIGEST}`,
    "-n", COMPONENTS.environments[env].namespace,
    ...extra,
  );
  return execFileSync("helm", args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function render(env, component) {
  const docs = parseYamlDocuments(helmTemplate(env, component));
  const one = (kind) => {
    const found = docs.filter((d) => d?.kind === kind);
    assert.ok(found.length <= 1, `${env}/${component.name}: ${found.length} ${kind} objects`);
    return found[0];
  };
  return { serviceMonitor: one("ServiceMonitor"), service: one("Service"), deployment: one("Deployment") };
}

const RENDERS = ["staging", "production"].flatMap((env) =>
  HELM.map((component) => ({ env, name: component.name, ...render(env, component) })),
);
const staging = (name) => RENDERS.find((r) => r.env === "staging" && r.name === name);

test("every staging Helm release renders a ServiceMonitor the staging Prometheus selects", () => {
  const rendered = RENDERS.filter((r) => r.env === "staging");
  assert.equal(rendered.length, HELM.length);
  for (const { name, serviceMonitor, service } of rendered) {
    assert.ok(serviceMonitor, `${name}: no ServiceMonitor rendered`);
    for (const [key, value] of Object.entries(STAGING_SELECTOR)) {
      assert.equal(serviceMonitor.metadata.labels?.[key], value, `${name}: ServiceMonitor label ${key}`);
    }
    // It must also find its own Service and a port that Service exposes.
    for (const [key, value] of Object.entries(serviceMonitor.spec.selector.matchLabels)) {
      assert.equal(service.metadata.labels?.[key], value, `${name}: Service lacks selector label ${key}`);
    }
    const ports = new Set(service.spec.ports.map((p) => p.name));
    for (const endpoint of serviceMonitor.spec.endpoints) {
      assert.ok(ports.has(endpoint.port), `${name}: endpoint port ${endpoint.port} not on the Service`);
    }
  }
});

test("a scrape credential and the scraped pod read the same Secret key", () => {
  for (const { env, name, serviceMonitor, deployment } of RENDERS) {
    const where = `${env}/${name}`;
    const auths = (serviceMonitor?.spec.endpoints ?? []).map((e) => e.authorization).filter(Boolean);
    const container = deployment.spec.template.spec.containers[0];
    const tokenEnv = (container.env ?? []).filter((e) => e.name === "METRICS_SCRAPE_TOKEN");
    if (auths.length === 0) {
      assert.equal(tokenEnv.length, 0, `${where}: METRICS_SCRAPE_TOKEN without a ServiceMonitor credential`);
      continue;
    }
    assert.equal(auths.length, 1, `${where}: one endpoint, one credential`);
    const [auth] = auths;
    assert.equal(auth.type, "Bearer", where);
    assert.ok(auth.credentials?.name && auth.credentials?.key, `${where}: credential names no Secret key`);
    assert.equal(tokenEnv.length, 1, `${where}: pod lacks METRICS_SCRAPE_TOKEN`);
    assert.deepEqual(
      tokenEnv[0].valueFrom?.secretKeyRef,
      { name: auth.credentials.name, key: auth.credentials.key, optional: true },
      `${where}: pod and ServiceMonitor read different keys, or a missing Secret would block the rollout`,
    );
    const reload = String(deployment.spec.template.metadata.annotations?.[RELOAD_ANNOTATION] ?? "").split(",");
    assert.ok(reload.includes(auth.credentials.name), `${where}: Reloader does not watch ${auth.credentials.name}`);
  }
});

test("learning-svc and tutor-svc present the credential in staging, and their hooks accept it", () => {
  for (const name of SCRAPE_AUTH_SERVICES) {
    const r = staging(name);
    assert.ok(r, `${name} is not a staging Helm release`);
    const [auth] = r.serviceMonitor.spec.endpoints.map((e) => e.authorization).filter(Boolean);
    assert.ok(auth, `${name}: staging ServiceMonitor presents no credential, so /metrics answers 401`);
    const hook = readFileSync(path.join(ROOT, "services", name, "src", "lib", "tenant.ts"), "utf8");
    assert.match(hook, /isAuthorizedMetricsScrape\(/, `${name}: auth hook does not accept the scrape credential`);
  }
});

test("a credential with no Secret key fails the render", () => {
  const component = HELM.find((c) => c.name === "learning-svc");
  assert.throws(
    () =>
      helmTemplate("staging", component, [
        "--set", "serviceMonitor.authorization.secretName=some-secret",
        "--set", "serviceMonitor.authorization.secretKey=",
      ]),
    /serviceMonitor\.authorization\.secretKey must be set/,
  );
});
