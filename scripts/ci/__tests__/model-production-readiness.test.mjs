import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  auditExitCode, canonicalTarget, collectAudit, ENDPOINTS, REGISTRY_REASONS, summarizeDeployment, summarizeResponse,
} from "../model-production-readiness.mjs";

const secret = "sensitive-value-must-never-appear";
// Read-only cluster inventory stubs: no test ever spawns kubectl.
const offline = {
  readPresence: async () => "present",
  clusterFingerprint: async () => "sha256:0123456789abcdef",
};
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
    ...offline,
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
      return new Response(JSON.stringify(bodies[name]), { status: 200 });
    },
  });
  assert.equal(requests.length, 4);
  assert.deepEqual(resources, [["aivo-prod", "deployment"], ["aivo-prod", "service"]]);
  assert.equal(closed, true);
  assert.equal(report.inventory.canonicalInstall, "installed");
  assert.equal(report.exitCode, 2);
});

test("cluster failures do not leak raw errors or pass the audit", async () => {
  const report = await collectAudit("production", { ...offline, readResource: async () => { throw new Error(secret); } });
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
    const report = await collectAudit("production", { ...offline, readResource: async () => { throw new Error(thrown); } });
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
// ── P02: typed unavailability, transport classes, canonical inventory ──────

const correlationId = "msreg-0123456789abcdef";
const typed503 = (reasonCode, id = correlationId) => ({
  detail: { unavailable: {
    state: "unavailable", capabilityId: "model-serving.readiness", fallback: "none",
    reasonCodes: [reasonCode, secret], correlationId: id,
  } },
});

test("a typed 503 keeps only the allowlisted registry reason and the correlation id (staging run 35845416553 had neither)", () => {
  for (const reason of REGISTRY_REASONS) {
    const result = summarizeResponse("bindings", 503, typed503(reason));
    assert.equal(result.observation, "UNAVAILABLE");
    assert.equal(result.httpStatus, 503);
    assert.deepEqual(result.unavailable, { reasonCodes: [reason], otherReasonCount: 1, correlationId });
    assert.ok(!JSON.stringify(result).includes(secret));
  }
  // A forged correlation id is dropped, never echoed; a bare 500 has no envelope.
  assert.equal(summarizeResponse("datasets", 503, typed503("registry-schema-missing", `msreg-${secret}`)).unavailable.correlationId, null);
  assert.equal(summarizeResponse("datasets", 500, typed503("registry-schema-missing")).unavailable, undefined);
  assert.equal(summarizeResponse("datasets", 503, { unavailable: { state: "refused" } }).unavailable, undefined);
});

test("the collector's registry vocabulary is the gateway's own (db.py REGISTRY_REASON_CODES)", () => {
  const source = readFileSync(new URL("../../../services/model-serving-svc/src/model_serving_svc/db.py", import.meta.url), "utf8");
  const tuple = /REGISTRY_REASON_CODES: tuple\[str, \.\.\.\] = \(([\s\S]*?)\n\)/.exec(source)?.[1] ?? "";
  const unconfigured = /REGISTRY_UNCONFIGURED = "([^"]+)"/.exec(source)?.[1];
  const codes = [...tuple.matchAll(/"(registry-[a-z-]+)"/g)].map((match) => match[1]);
  assert.deepEqual([unconfigured, ...codes], [...REGISTRY_REASONS]);
});

test("health reports whether the registry answered, not merely whether a URL is configured", () => {
  const health = (storeStatus) => summarizeResponse("health", 200, {
    status: "ok", registryConfigured: true, authMode: "dual",
    sharedState: { replicaLocal: false, killSwitchStoreStatus: storeStatus },
  });
  assert.equal(health("unprovisioned").registryStoreStatus, "unprovisioned");
  assert.equal(health("ok").registryStoreStatus, "ok");
  assert.equal(health(secret).registryStoreStatus, null);
});

test("operator readiness projects the typed registry state and a pool's signed ceiling, nothing else", () => {
  const doc = {
    ...readiness("BLOCKED_REAL_ENV"), registry: "unavailable",
    registryError: { reasonCode: "registry-permission-denied", correlationId, detail: secret },
  };
  const result = summarizeResponse("readiness", 200, doc);
  assert.equal(result.registry, "unavailable");
  assert.deepEqual(result.registryError, { reasonCode: "registry-permission-denied", correlationId });
  assert.equal(summarizeResponse("readiness", 200, { ...doc, registry: secret, registryError: null }).registry, null);

  const bindings = summarizeResponse("bindings", 200, { models: [
    { modelId: "aivo-tutor", servable: false, ceiling: { name: "internal_eval", maxStage: "shadow", pin: secret },
      reasonCodes: ["never-deployed", "serving-ceiling-active"] },
    { modelId: "aivo-reasoner", servable: false, ceiling: { name: secret, maxStage: "production-ish" },
      reasonCodes: ["never-deployed", "serving-ceiling-active"] },
  ] });
  assert.deepEqual(bindings.pools[0].ceiling, { name: "internal_eval", maxStage: "shadow" });
  assert.deepEqual(bindings.pools[0].reasonCodes, ["never-deployed", "serving-ceiling-active"]);
  assert.deepEqual(bindings.pools[1].ceiling, { name: null, maxStage: null });
  assert.ok(!JSON.stringify(bindings).includes(secret));
});

const tunnelled = (request, extra = {}) => ({
  ...offline,
  readResource: async (_namespace, kind) => kind === "service" ? { spec: { ports: [{ name: "http", port: 3000 }] } } : {},
  openTunnel: async () => ({ baseUrl: "http://127.0.0.1:18080", close() {} }),
  request,
  ...extra,
});

test("a read with no HTTP status names its failure class; a status that arrived is never discarded", async () => {
  const timeout = Object.assign(new Error(secret), { name: "TimeoutError" });
  const redirect = Object.assign(new TypeError("fetch failed"), { cause: new Error("unexpected redirect") });
  const lost = Object.assign(new TypeError("fetch failed"), { cause: new Error(`other side closed ${secret}`) });
  const failures = { health: timeout, readiness: redirect, bindings: lost };
  const report = await collectAudit("staging", tunnelled(async (url) => {
    const name = Object.keys(ENDPOINTS).find((entry) => url.endsWith(ENDPOINTS[entry]));
    if (failures[name]) throw failures[name];
    // datasets: the status arrived, then the body stream broke (tunnel lost mid-body).
    return new Response(new ReadableStream({ start(controller) { controller.error(new Error(secret)); } }), { status: 200 });
  }));
  assert.deepEqual(report.endpoints.health, { observation: "UNAVAILABLE", httpStatus: null, failure: "timeout" });
  assert.deepEqual(report.endpoints.readiness, { observation: "UNAVAILABLE", httpStatus: null, failure: "redirect-refused" });
  assert.deepEqual(report.endpoints.bindings, { observation: "UNAVAILABLE", httpStatus: null, failure: "transport" });
  assert.deepEqual(report.endpoints.datasets, { observation: "UNAVAILABLE", httpStatus: 200, failure: "body-unreadable" });
  assert.equal(report.exitCode, 2);
  assert.ok(!JSON.stringify(report).includes(secret));
});

test("typed 503s and malformed 200s are drained and projected, never mistaken for a transport loss", async () => {
  const report = await collectAudit("staging", tunnelled(async (url) => {
    const name = Object.keys(ENDPOINTS).find((entry) => url.endsWith(ENDPOINTS[entry]));
    if (name === "datasets") return new Response("{not json", { status: 200 });
    if (name === "health") return new Response(JSON.stringify({ status: "ok", sharedState: { killSwitchStoreStatus: "unprovisioned" } }), { status: 200 });
    return new Response(JSON.stringify(typed503("registry-schema-missing")), { status: 503 });
  }));
  assert.equal(report.endpoints.health.registryStoreStatus, "unprovisioned");
  assert.deepEqual(report.endpoints.bindings.unavailable, { reasonCodes: ["registry-schema-missing"], otherReasonCount: 1, correlationId });
  assert.deepEqual(report.endpoints.datasets, { httpStatus: 200, observation: "INVALID_RESPONSE" });
  assert.equal(report.exitCode, 2);
});

test("the canonical target is the release mechanism's own (ci/components.json), not a collector literal", () => {
  const production = canonicalTarget("production");
  assert.deepEqual(production, {
    namespace: "aivo-prod",
    deployment: "model-serving-svc",
    prerequisites: [{ kind: "configmap", name: "model-serving-workload-trust" }],
  });
  assert.equal(canonicalTarget("staging").namespace, "aivo-staging");
  const components = JSON.parse(readFileSync(new URL("../../../ci/components.json", import.meta.url), "utf8"));
  const tampered = structuredClone(components);
  tampered.environments.production.namespace = "aivo-prod; kubectl delete ns aivo-prod";
  assert.throws(() => canonicalTarget("production", tampered), /canonical-target-unresolved/);
  const noComponent = { ...components, components: components.components.filter((entry) => entry.name !== "model-serving-svc") };
  assert.throws(() => canonicalTarget("production", noComponent), /canonical-target-unresolved/);
});

test("a NotFound deployment with its operator prerequisite absent is reported HELD, exactly as deploy-from-manifest holds it (Deploy — Production 35136952736)", async () => {
  const presence = [];
  const report = await collectAudit("production", {
    readResource: async (_namespace, kind) => { throw new Error(`cluster-read-not-found:${kind}`); },
    readPresence: async (namespace, kind, name) => { presence.push([namespace, kind, name]); return "absent"; },
    clusterFingerprint: async () => "sha256:0123456789abcdef",
  });
  assert.deepEqual(presence, [["aivo-prod", "configmap", "model-serving-workload-trust"]]);
  assert.deepEqual(report.inventory, {
    source: "ci/components.json",
    namespace: "aivo-prod",
    clusterFingerprint: "sha256:0123456789abcdef",
    resources: { "deployment/model-serving-svc": "absent", "configmap/model-serving-workload-trust": "absent" },
    canonicalInstall: "held-missing-prerequisite",
  });
  assert.deepEqual(report.blockers, ["cluster-read-not-found:deployment", "deploy-held:configmap/model-serving-workload-trust"]);
  assert.equal(report.exitCode, 2);
});

test("inventory distinguishes not-installed, forbidden and unreachable, and never trusts a malformed fingerprint", async () => {
  const run = (thrown, presenceState, fingerprint) => collectAudit("production", {
    readResource: async () => { throw new Error(thrown); },
    readPresence: async () => presenceState,
    clusterFingerprint: async () => fingerprint,
  });
  const notInstalled = await run("cluster-read-not-found:deployment", "present", `https://${secret}.example:6443`);
  assert.equal(notInstalled.inventory.canonicalInstall, "not-installed");
  assert.equal(notInstalled.inventory.clusterFingerprint, null);
  assert.deepEqual(notInstalled.blockers, ["cluster-read-not-found:deployment"]);
  const forbidden = await run("cluster-read-forbidden:deployment", "present", null);
  assert.equal(forbidden.inventory.canonicalInstall, "unknown");
  assert.deepEqual(forbidden.inventory.resources, { "deployment/model-serving-svc": "forbidden" });
  const unknownPresence = await run("cluster-read-not-found:deployment", secret, null);
  assert.equal(unknownPresence.inventory.resources["configmap/model-serving-workload-trust"], "unreachable");
  assert.equal(unknownPresence.inventory.canonicalInstall, "unknown");
  for (const report of [notInstalled, forbidden, unknownPresence]) {
    assert.equal(report.exitCode, 2);
    assert.ok(!JSON.stringify(report).includes(secret));
  }
});
