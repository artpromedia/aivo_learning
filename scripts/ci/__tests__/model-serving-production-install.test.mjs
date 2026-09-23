// P02 — model-serving-svc's production install goes through the ONE canonical
// release mechanism, pinned to the certified image, with learner traffic held.
//
// Evidence: production audit 35845313162 read `cluster-read-not-found:deployment`
// for model-serving-svc in aivo-prod, and the last production deploy (Deploy —
// Production 35136952736, job 104932656931) summarised
// `held: model-serving-svc (missing configmap/model-serving-workload-trust)` —
// the deployment was never installed, not misnamed. The fix is NOT a parallel
// installer: the operator provisions the declared prerequisite and the next
// canonical production deploy (reviewer-gated, digest-pinned release manifest)
// installs the release. These tests pin that path and the traffic hold the
// first install carries; lifting the hold for a model is a separate reviewed
// traffic-activation change that edits this test alongside the values file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const read = (rel) => readFileSync(new URL(`../../../${rel}`, import.meta.url), "utf8");
const components = JSON.parse(read("ci/components.json"));
const component = components.components.find((entry) => entry.name === "model-serving-svc");

/** Flat `KEY: "value"` pairs of a values file's top-level `env:` block. */
function envBlock(yaml) {
  const lines = yaml.split("\n");
  const start = lines.findIndex((line) => line === "env:");
  assert.ok(start >= 0, "values file has a top-level env: block");
  const env = {};
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line)) break;
    const match = /^ {2}([A-Z][A-Z0-9_]*): "([^"]*)"\s*$/.exec(line);
    if (match) env[match[1]] = match[2];
  }
  return env;
}

test("the canonical production target is the component registry's own", () => {
  assert.equal(components.environments.production.namespace, "aivo-prod");
  assert.equal(components.environments.production.kubeconfigSecret, "PRODUCTION_KUBE_CONFIG");
  assert.equal(component.kind, "python-service");
  assert.equal(component.deploy, "helm");
  assert.equal(component.helmChart, "infra/helm/aivo-service");
  assert.equal(component.k8sDeployment, "model-serving-svc");
  assert.equal(component.dockerfile, "docker/Dockerfile.python-service");
  assert.deepEqual(component.deployPrerequisites.map(({ kind, name }) => `${kind}/${name}`), [
    "configmap/model-serving-workload-trust",
  ]);
});

test("production installs it only through deploy-backend → reusable-helm-deploy → deploy-from-manifest", () => {
  const production = read(".github/workflows/deploy-production.yml");
  const job = /\n  deploy-backend:\n([\s\S]*?)\n  [a-z][a-z0-9-]*:\n/.exec(production)?.[1] ?? "";
  assert.match(job, /uses: \.\/\.github\/workflows\/reusable-helm-deploy\.yml/);
  assert.match(job, /environment: production/);
  assert.match(job, /namespace: aivo-prod/);
  assert.match(job, /manifest-artifact: release-manifest/);
  assert.match(job, /only: node-service,python-service,ops-image/);
  assert.match(job, /KUBE_CONFIG: \$\{\{ secrets\.PRODUCTION_KUBE_CONFIG \}\}/);
  assert.match(read(".github/workflows/reusable-helm-deploy.yml"), /bash scripts\/deploy\/deploy-from-manifest\.sh/);
  // No workflow installs or mutates the gateway any other way.
  for (const file of readdirSync(new URL("../../../.github/workflows/", import.meta.url))) {
    if (!file.endsWith(".yml")) continue;
    const text = read(`.github/workflows/${file}`);
    assert.doesNotMatch(text, /helm (?:upgrade|install)[^\n]*model-serving|kubectl[^\n]*(?:apply|patch|scale|rollout restart)[^\n]*model-serving-svc/,
      `${file} must not install or mutate model-serving-svc outside deploy-from-manifest`);
  }
});

test("the first production install holds learner traffic behind the durable env lever", () => {
  const env = envBlock(read("infra/helm/aivo-service/values-production-model-serving-svc.yaml"));
  const held = new Set((env.AIVO_MODEL_KILL_SWITCH ?? "").split(",").map((entry) => entry.trim()).filter(Boolean));
  const routed = Object.keys(env)
    .map((key) => /^AIVO_MODEL_(?:SHADOW_)?RUNTIME_([A-Z0-9_]+)_URL$/.exec(key)?.[1])
    .filter(Boolean)
    .map((id) => id.toLowerCase().replaceAll("_", "-"));
  assert.ok(routed.length >= 3, `runtime-routed models: ${routed}`);
  for (const model of routed) {
    assert.ok(held.has(model), `${model} has a production runtime URL but no traffic hold (AIVO_MODEL_KILL_SWITCH)`);
  }
  // The hold never loosens the rest of the fail-closed posture.
  assert.equal(env.MODEL_SERVING_AUTH_MODE, "dual");
  assert.match(env.MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC ?? "", /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  assert.equal(env.MODEL_SERVING_GUARDRAILS, "strict");
  // ai-svc really does route to this gateway in production — which is why the hold exists.
  const aiSvc = envBlock(read("infra/helm/aivo-service/values-production-ai-svc.yaml"));
  assert.equal(aiSvc.AIVO_MODEL_GATEWAY_URL, "http://model-serving-svc.aivo-prod.svc.cluster.local:3000");
  for (const model of aiSvc.AIVO_SELF_HOSTED_MODELS.split(",").map((entry) => entry.trim())) {
    assert.ok(held.has(model), `ai-svc self-hosts ${model} but the gateway install does not hold it`);
  }
});

test("the lever this hold relies on is the gateway's durable, non-releasable one", () => {
  const killSwitch = read("services/model-serving-svc/src/model_serving_svc/kill_switch.py");
  assert.match(killSwitch, /def env_kill_switched\(\) -> frozenset\[str\]:\n {4}raw = os\.environ\.get\("AIVO_MODEL_KILL_SWITCH", ""\)/);
  const invoke = read("services/model-serving-svc/src/model_serving_svc/routes/invoke.py");
  assert.equal((invoke.match(/_kill_switch_block\(model_id\)/g) ?? []).length, 2, "invoke + shadow-invoke consult the lever");
  assert.match(read("services/model-serving-svc/src/model_serving_svc/routes/shadow_evaluation.py"), /kill_switch\.blocking_reason\(model_id\)/);
  assert.match(read("services/model-serving-svc/src/model_serving_svc/routes/deployments.py"), /env lever \(`AIVO_MODEL_KILL_SWITCH`\) is not releasable here/);
});
