import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { summarizeProductRoute, evaluateProductRoute } from "../model-product-route.mjs";
import { summarizeDeployment } from "../model-production-readiness.mjs";
import { envBlock } from "../production-model-traffic.mjs";

const sha = "a".repeat(40);
const digest = `sha256:${"b".repeat(64)}`;
const repository = "ghcr.io/artpromedia/aivo-ai-svc";
const components = JSON.parse(readFileSync(new URL("../../../ci/components.json", import.meta.url)));
function fixture(env = {}, manifest = {}) {
  const container = { name: "ai-svc", image: `${repository}@${digest}`, env: Object.entries({
    AIVO_FEATURE_DUAL_MODEL_ROUTING: "true", AIVO_DUAL_MODEL_ROLLOUT_STAGE: "ga",
    AIVO_SELF_HOSTED_MODELS: "aivo-tutor", AIVO_MODEL_GATEWAY_URL: "http://model-serving-svc.aivo-prod.svc.cluster.local:3000",
    ...env,
  }).map(([name, value]) => ({ name, value })) };
  const deployment = { metadata: { generation: 7 }, spec: { replicas: 2, template: { spec: { containers: [container] } } },
    status: { observedGeneration: 7, replicas: 2, readyReplicas: 2, availableReplicas: 2, updatedReplicas: 2,
      conditions: [{ type: "Available", status: "True" }, { type: "Progressing", status: "True", reason: "NewReplicaSetAvailable" }] } };
  const options = { manifestText: JSON.stringify({ schemaVersion: 1, commit: sha,
    images: { "ai-svc": { repository, digest, tag: `sha-${sha}` } }, ...manifest }), candidateSha: sha,
    namespace: "aivo-prod", components, summarizeDeployment };
  return { deployment, options, container };
}
const project = ({ deployment, options }) => summarizeProductRoute(deployment, options);

test("positive control binds candidate ai-svc image and the actual ADR0024 -> self-hosted tutor chain", () => {
  const route = project(fixture());
  assert.deepEqual(evaluateProductRoute(route), []);
  assert.equal(route.proof, "deployment-config-only");
});

for (const [name, value, key] of [
  ["AIVO_FEATURE_DUAL_MODEL_ROUTING", "false", "dualRoutingEnabled"],
  ["AIVO_KILL_DUAL_MODEL_ROUTING", "on", "routingKillSwitchClear"],
  ["AIVO_DUAL_MODEL_ROLLOUT_STAGE", "disabled", "allLearnersRouted"],
  ["AIVO_DUAL_MODEL_ROLLOUT_STAGE", "canary", "allLearnersRouted"],
  ["AIVO_DUAL_MODEL_DEFAULT_MODEL_ID", "aivo-educore", "defaultPoolMatches"],
  ["AIVO_SELF_HOSTED_FIRST", "off", "selfHostedEnabled"],
  ["AIVO_SELF_HOSTED_MODELS", "aivo-educore", "tutorSelected"],
  ["AIVO_MODEL_GATEWAY_URL", "http://wrong-gateway:3000", "gatewayMatches"],
  ["AIVO_SELF_HOSTED_ROLLOUT_PERCENT_AIVO_TUTOR", "0", "cohortUnrestricted"],
  ["AIVO_SELF_HOSTED_ROLLOUT_PERCENT", "oops", "cohortUnrestricted"],
  ["AIVO_SELF_HOSTED_TENANTS_AIVO_TUTOR", "private-tenant", "cohortUnrestricted"],
]) test(`fail closed: ${name}=${value}`, () => {
  assert.ok(evaluateProductRoute(project(fixture({ [name]: value }))).includes(`product-route-not-qualified:${key}`));
});

test("manifest candidate, repository, schema, tag and image identity fail closed", () => {
  for (const manifest of [{ commit: "c".repeat(40) }, { schemaVersion: 0 }, { images: {} },
    ...[{ digest: `sha256:${"0".repeat(64)}` }, { repository: "ghcr.io/untrusted/ai" }, { tag: "latest" }]
      .map((bad) => ({ images: { "ai-svc": { repository, digest, tag: `sha-${sha}`, ...bad } } }))]) {
    assert.ok(evaluateProductRoute(project(fixture({}, manifest))).includes("product-route-not-qualified:imageMatchesCandidate"));
  }
  const f = fixture();
  f.container.image = `${repository}:latest`;
  assert.ok(evaluateProductRoute(project(f)).includes("product-route-not-qualified:imageMatchesCandidate"));
});

test("unfinished rollout and malformed/missing observations cannot qualify", () => {
  for (const mutate of [(f) => { f.deployment.status.replicas = 3; },
    (f) => { f.deployment.status.observedGeneration = 6; },
    (f) => { f.deployment.status.conditions[1].reason = "ProgressDeadlineExceeded"; },
    (f) => { f.deployment.status.conditions[0].status = "False"; }]) {
    const f = fixture(); mutate(f);
    assert.ok(evaluateProductRoute(project(f)).includes("product-route-rollout-incomplete"));
  }
  assert.deepEqual(evaluateProductRoute(undefined), ["product-route-unobserved"]);
  const f = fixture(); f.container.name = "unused";
  assert.deepEqual(evaluateProductRoute(project(f)), ["product-route-unobserved"]);
});

test("indirect controls, duplicates and envFrom are unresolved, without reading/exposing Secrets or tenant values", () => {
  for (const mutate of [(f) => { f.container.env.push({ name: "AIVO_KILL_DUAL_MODEL_ROUTING", valueFrom: { secretKeyRef: { name: "secret-sentinel", key: "k" } } }); },
    (f) => { f.container.envFrom = [{ secretRef: { name: "secret-sentinel" } }]; },
    (f) => { f.container.env.push({ name: "AIVO_FEATURE_DUAL_MODEL_ROUTING", value: "false" }); }]) {
    const f = fixture(); mutate(f); const route = project(f);
    assert.ok(evaluateProductRoute(route).includes("product-route-config-unresolved"));
    assert.ok(!JSON.stringify(route).includes("secret-sentinel"));
  }
  assert.ok(!JSON.stringify(project(fixture({ AIVO_SELF_HOSTED_TENANTS: "secret-sentinel" }))).includes("secret-sentinel"));
});

test("the committed ai-svc values resolve every route control despite the pod's envFrom, without routing learners", () => {
  for (const environment of ["production", "staging"]) {
    const values = envBlock(readFileSync(new URL(`../../../infra/helm/aivo-service/values-${environment}-ai-svc.yaml`, import.meta.url), "utf8"));
    const f = fixture();
    f.container.env = Object.entries(values).map(([name, value]) => ({ name, value: String(value) }));
    f.container.envFrom = [{ secretRef: { name: "ai-svc-external" } }, { configMapRef: { name: "aivo-enterprise-flags" } }];
    f.options.namespace = environment === "production" ? "aivo-prod" : "aivo-staging";
    const route = project(f);
    assert.deepEqual(route.unresolvedControls, [], environment);
    // Staging may park the owned plane (AIVO_SELF_HOSTED_FIRST off: hosted-only
    // testing through the vendor bridge, values-staging-ai-svc.yaml). That is
    // a second reason the route does not qualify, never a way to qualify, so
    // "without routing learners" still holds. Production may not park it: its
    // only blocker stays the rollout stage.
    const parked = ["off", "false", "0"].includes(String(values.AIVO_SELF_HOSTED_FIRST ?? "on").toLowerCase());
    if (environment === "production") assert.equal(parked, false, "production keeps the owned plane first");
    assert.deepEqual(
      evaluateProductRoute(route),
      ["product-route-not-qualified:allLearnersRouted", ...(parked ? ["product-route-not-qualified:selfHostedEnabled"] : [])],
      environment,
    );
  }
});

test("explicit route controls can be resolved despite unrelated envFrom", () => {
  const f = fixture();
  for (const [name, value] of Object.entries({ AIVO_KILL_DUAL_MODEL_ROUTING: "false", AIVO_DUAL_MODEL_DEFAULT_MODEL_ID: "aivo-tutor",
    AIVO_SELF_HOSTED_FIRST: "on", AIVO_SELF_HOSTED_DEFAULT_MODEL: "aivo-tutor", AIVO_SELF_HOSTED_ROLLOUT_PERCENT: "100",
    AIVO_SELF_HOSTED_ROLLOUT_PERCENT_AIVO_TUTOR: "100", AIVO_SELF_HOSTED_TENANTS: "*", AIVO_SELF_HOSTED_TENANTS_AIVO_TUTOR: "*" })) f.container.env.push({ name, value });
  f.container.envFrom = [{ secretRef: { name: "unrelated" } }];
  assert.deepEqual(evaluateProductRoute(project(f)), []);
});
