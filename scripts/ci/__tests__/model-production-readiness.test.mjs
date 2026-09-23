import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { auditExitCode, collectAudit, ENDPOINTS, summarizeDeployment, summarizeResponse } from "../model-production-readiness.mjs";

const secret = "sensitive-value-must-never-appear";
const keys = ["sourceComplete", "realTrainingProven", "servingQualified", "productionAuthorized"];
const readiness = (status = "HOLD") => ({
  kind: "aivo.operator-status.readiness/1",
  results: Object.fromEntries(keys.map((key) => [key, {
    status, derivedStatus: "HOLD", note: secret, evidence: [{ ref: secret }],
    reasonCodes: ["no-servable-traffic-binding", secret],
  }])),
  campaigns: { total: 0, completedWithReceipt: 0, eligibleCandidates: 0 },
});

test("HTTP success preserves HOLD and projects only permitted readiness fields", () => {
  const result = summarizeResponse("readiness", 200, readiness());
  assert.equal(result.observation, "OBSERVED");
  assert.equal(result.results.productionAuthorized.status, "HOLD");
  assert.deepEqual(result.results.productionAuthorized.reasonCodes, ["no-servable-traffic-binding"]);
  assert.equal(result.results.productionAuthorized.otherReasonCount, 1);
  assert.ok(!JSON.stringify(result).includes(secret));
});

test("auth refusal, missing routes, and malformed success are not readiness proof", () => {
  for (const status of [401, 403]) assert.equal(summarizeResponse("readiness", status, { detail: secret }).observation, "AUTH_REQUIRED");
  assert.equal(summarizeResponse("readiness", 404, {}).observation, "ENDPOINT_MISSING");
  assert.equal(summarizeResponse("readiness", 503, {}).observation, "UNAVAILABLE");
  for (const body of [null, {}, [], { ...readiness(), kind: "wrong" }, { ...readiness(), results: {} }]) {
    assert.equal(summarizeResponse("readiness", 200, body).observation, "INVALID_RESPONSE");
  }
});

test("dataset audit reports aggregate status only, never content or training authorization", () => {
  const result = summarizeResponse("datasets", 200, { releases: [
    { status: "released", receipt: secret, releasedBy: secret, datasetName: secret },
    { status: "revoked", records: [secret] },
    { status: secret },
  ] });
  assert.deepEqual(result.statusCounts, { released: 1, revoked: 1, unknown: 1 });
  assert.equal(result.releaseCount, 3);
  assert.equal(result.learnerDataTrainingAuthorization, "not-established-by-this-audit");
  assert.ok(!JSON.stringify(result).includes(secret));
});

test("binding audit preserves unknown and missing pools rather than inventing zero", () => {
  const result = summarizeResponse("bindings", 200, { models: [{
    modelId: "aivo-tutor", servable: false, observed: null,
    reasonCodes: ["never-deployed"], receipt: secret,
  }] });
  assert.equal(result.pools[0].totalBindings, null);
  assert.equal(result.pools[0].servable, false);
  assert.equal(result.pools[1].reported, false);
  assert.equal(result.pools[1].servable, null);
  assert.ok(!JSON.stringify(result).includes(secret));
});

test("deployment projection never publishes env, annotations, or untrusted image strings", () => {
  const result = summarizeDeployment({
    metadata: { generation: 4, annotations: { credentials: secret } },
    spec: { replicas: 2, template: { spec: { containers: [
      { image: "ghcr.io/artpromedia/model-serving-svc:966512ffd", env: [{ value: secret }] },
      { image: `https://user:${secret}@registry.invalid/image` },
    ] } } },
    status: { readyReplicas: 1, availableReplicas: 1, observedGeneration: 4 },
  });
  assert.equal(result.readyReplicas, 1);
  assert.deepEqual(result.images, ["ghcr.io/artpromedia/model-serving-svc:966512ffd"]);
  assert.ok(!JSON.stringify(result).includes(secret));
});

test("audit uses GET only, rejects redirects, closes its tunnel, and fails closed on HOLD", async () => {
  const requests = [];
  const resources = [];
  let closed = false;
  const report = await collectAudit("production", {
    readResource: async (namespace, kind) => {
      resources.push([namespace, kind]);
      return kind === "service" ? { spec: { ports: [{ name: "http", port: 8000 }] } } : {};
    },
    openTunnel: async (namespace, port) => {
      assert.equal(namespace, "aivo-prod");
      assert.equal(port, 8000);
      return { baseUrl: "http://127.0.0.1:18080", close: () => { closed = true; } };
    },
    request: async (url, options) => {
      requests.push(url);
      assert.equal(options.method, "GET");
      assert.equal(options.redirect, "error");
      assert.equal(options.headers, undefined);
      const name = Object.keys(ENDPOINTS).find((entry) => url.endsWith(ENDPOINTS[entry]));
      const bodies = { health: { status: "ok" }, readiness: readiness(), bindings: { models: [] }, datasets: { releases: [] } };
      return { status: 200, json: async () => bodies[name] };
    },
  });
  assert.equal(requests.length, 4);
  assert.deepEqual(resources, [["aivo-prod", "deployment"], ["aivo-prod", "service"]]);
  assert.equal(closed, true);
  assert.equal(report.exitCode, 2);
});

test("cluster failures do not leak raw errors or pass the audit", async () => {
  const report = await collectAudit("production", { readResource: async () => { throw new Error(secret); } });
  assert.equal(report.exitCode, 2);
  assert.deepEqual(report.blockers, ["cluster-resource-or-tunnel-unavailable"]);
  assert.ok(!JSON.stringify(report).includes(secret));
  await assert.rejects(collectAudit("production; other-command"), /invalid-environment/);
});

test("cluster read failures surface only their allowlisted class (audit run 35843923885 was opaque)", async () => {
  // The first production run reported only cluster-resource-or-tunnel-
  // unavailable — indistinguishable between "never installed", "kubeconfig
  // refused", and "endpoint unreachable". These classes ARE the diagnosis
  // and carry no server URLs, identities, or raw kubectl output.
  for (const [thrown, expected] of [
    ["cluster-read-not-found:deployment", "cluster-read-not-found:deployment"],
    ["cluster-read-forbidden:deployment", "cluster-read-forbidden:deployment"],
    ["cluster-unreachable:deployment", "cluster-unreachable:deployment"],
    ["tunnel-unavailable", "tunnel-unavailable"],
    [`kubectl blew up: ${secret}`, "cluster-resource-or-tunnel-unavailable"],
  ]) {
    const report = await collectAudit("production", { readResource: async () => { throw new Error(thrown); } });
    assert.equal(report.exitCode, 2, `${expected} can never pass the audit`);
    assert.deepEqual(report.blockers, [expected]);
    assert.ok(!JSON.stringify(report).includes(secret));
  }
});

test("every readiness result and endpoint must be available before an audit can pass", () => {
  const report = { endpoints: Object.fromEntries(Object.keys(ENDPOINTS).map((name) => [name, { observation: "OBSERVED" }])) };
  report.endpoints.readiness = summarizeResponse("readiness", 200, readiness("PASS"));
  assert.equal(auditExitCode(report), 0);
  report.endpoints.datasets.observation = "AUTH_REQUIRED";
  assert.equal(auditExitCode(report), 2);
  report.endpoints.datasets.observation = "OBSERVED";
  report.endpoints.readiness.results.realTrainingProven.status = "HOLD";
  assert.equal(auditExitCode(report), 2);
});

test("workflow retains environment approval, explicit credential selection, and failed observations", () => {
  const workflow = readFileSync(new URL("../../../.github/workflows/model-production-readiness.yml", import.meta.url), "utf8");
  assert.match(workflow, /environment: \$\{\{ inputs\.environment \}\}/);
  assert.match(workflow, /permissions:\n  contents: read/);
  assert.match(workflow, /if \[\[ "\$AUDIT_ENVIRONMENT" == "production" \]\]; then\s+bash scripts\/ci\/write-kubeconfig\.sh PRODUCTION_KUBE_CONFIG\s+else\s+bash scripts\/ci\/write-kubeconfig\.sh STAGING_KUBE_CONFIG/);
  assert.match(workflow, /if: \$\{\{ always\(\) && steps\.audit\.outcome != 'skipped' \}\}/);
  assert.match(workflow, /sha256sum --check/);
  assert.doesNotMatch(workflow, /continue-on-error|secrets: inherit|kubectl (?:apply|patch|delete)|model_program_ops\.py (?:promote|train)/);
});