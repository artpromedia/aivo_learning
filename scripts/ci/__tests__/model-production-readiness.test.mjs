import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  acquireGithubOidcAssertion, acquireReadAssertion, applyVerdictToScope, committedModelScope, loadCommittedModelScope,
  screenReadAssertion, screenWorkloadAssertion, AUDIT_REPORT_KIND, AUTH_REASONS, auditExitCode, BINDING_IDENTITY_KINDS, canonicalTarget,
  collectAudit, ENDPOINTS, evaluateAudit, explainBlocker, expectedIdentity, GITHUB_OIDC_ISSUER, MANIFEST_LOOKUP_STATES,
  MODEL_FAMILY, REGISTRY_REASONS, RELEASE_SCOPES, renderSummary, resolveScope, SERVING_ENDPOINTS,
  SERVING_GATE_EVIDENCE_KIND, summarizeDeployment, summarizeResponse,
} from "../model-production-readiness.mjs";
import { resolveModelScope } from "../candidate-evidence-core.mjs";
import { summarizeProductRoute } from "../model-product-route.mjs";

const secret = "sensitive-value-must-never-appear";
// Read-only cluster inventory stubs: no test ever spawns kubectl.
const offline = {
  readPresence: async () => "present",
  clusterFingerprint: async () => "sha256:0123456789abcdef",
};
const keys = ["sourceComplete", "realTrainingProven", "servingQualified", "productionAuthorized"];
// ── Shared fixtures (P03): a complete, healthy observation — the positive
// control every stronger predicate must still admit — built from the same
// projections the collector uses. ─────────────────────────────────────────
const NOW_MS = Date.now();
const iso = (offsetMs = 0) => new Date(NOW_MS + offsetMs).toISOString();
const DAY = 24 * 60 * 60 * 1000;
const CANDIDATE = "a".repeat(40);
const IMAGE_DIGEST = `sha256:${"b".repeat(64)}`;
const SERVED_DIGEST = `sha256:${"c".repeat(64)}`;
const REPOSITORY = "ghcr.io/artpromedia/aivo-model-serving-svc";
const REPO = "artpromedia/aivo_learning";
const WORKFLOW_REF = `${REPO}/.github/workflows/model-production-readiness.yml@refs/heads/main`;
const TABLE = "model-serving-svc.model_deployment_bindings";
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** A GitHub-OIDC-shaped read assertion (the gateway verifies signatures; the audit screens claims). */
function oidcToken(overrides = {}, environment = "production") {
  const iat = Math.floor(NOW_MS / 1000) - 10;
  const claims = {
    iss: GITHUB_OIDC_ISSUER, aud: "model-serving:read", iat, nbf: iat, exp: iat + 300, environment,
    job_workflow_ref: WORKFLOW_REF, jti: secret,
    sub: `repo:${REPO}:environment:${environment}:job_workflow_ref:${WORKFLOW_REF}`,
    ...overrides,
  };
  return `${b64({ alg: "RS256", typ: "JWT" })}.${b64(claims)}.${Buffer.from(secret).toString("base64url")}`;
}
const READ_TOKEN = oidcToken();

const manifestText = (overrides = {}, image = {}) => JSON.stringify({
  schemaVersion: 1, commit: CANDIDATE, ref: "refs/heads/main", runId: "35805408074",
  images: {
    "model-serving-svc": { repository: REPOSITORY, tag: `sha-${CANDIDATE}`, digest: IMAGE_DIGEST, kind: "python-service", ...image },
    "ai-svc": { repository: "ghcr.io/artpromedia/aivo-ai-svc", tag: `sha-${CANDIDATE}`, digest: IMAGE_DIGEST },
  },
  ...overrides,
});

/** The conditions a finished rollout carries (the controller always sets Progressing). */
const ROLLED_OUT = Object.freeze([
  { type: "Available", status: "True", reason: "MinimumReplicasAvailable" },
  { type: "Progressing", status: "True", reason: "NewReplicaSetAvailable", message: secret },
]);
const deploymentDoc = (overrides = {}) => ({
  metadata: { generation: 7, annotations: { secret } },
  spec: { replicas: 3, template: { spec: { containers: [
    { name: "model-serving-svc", image: `${REPOSITORY}@${IMAGE_DIGEST}`, env: [{ value: secret }] },
  ] } } },
  // status.replicas counts every pod of every ReplicaSet (old and new).
  status: {
    replicas: 3, readyReplicas: 3, availableReplicas: 3, updatedReplicas: 3, observedGeneration: 7, conditions: ROLLED_OUT,
  },
  ...overrides,
});
const healthDoc = (overrides = {}) => ({
  status: "ok", registryConfigured: true, authMode: "identity",
  sharedState: { replicaLocal: false, killSwitchStoreStatus: "ok", replayStore: "registry" }, ...overrides,
});
const productDeployment = () => {
  const doc = deploymentDoc();
  doc.spec.template.spec.containers = [{
    name: "ai-svc", image: `ghcr.io/artpromedia/aivo-ai-svc@${IMAGE_DIGEST}`,
    env: Object.entries({
      AIVO_FEATURE_DUAL_MODEL_ROUTING: "true", AIVO_DUAL_MODEL_ROLLOUT_STAGE: "ga",
      AIVO_SELF_HOSTED_MODELS: "aivo-tutor", AIVO_MODEL_GATEWAY_URL: "http://model-serving-svc.aivo-prod.svc.cluster.local:3000",
    }).map(([name, value]) => ({ name, value })),
  }];
  return doc;
};
const productRoute = () => summarizeProductRoute(productDeployment(), {
  manifestText: manifestText(), candidateSha: CANDIDATE, namespace: "aivo-prod", summarizeDeployment,
  components: JSON.parse(readFileSync(new URL("../../../ci/components.json", import.meta.url), "utf8")),
});
const passingReadiness = (status = "PASS") => ({
  kind: "aivo.operator-status.readiness/1", observedAt: iso(), registry: TABLE, registryError: null,
  results: Object.fromEntries(keys.map((key) => [key, {
    status, derivedStatus: status, committedStatus: status, reasonCodes: [], note: secret,
    evidence: [{ name: "evidence", state: "measured", provenance: secret, asOf: iso(-DAY) }], evidenceAsOf: iso(-DAY),
  }])),
  campaigns: { total: 1, completedWithReceipt: 1, eligibleCandidates: 1 },
});
const servableModel = (modelId) => ({
  modelId, servable: true, reasonCodes: [], ceiling: null, receipt: secret,
  observed: { totalBindings: 3, activeTraffic: { stage: "production", rollbackDeploymentId: "dep_previous" } },
});
const bindingsDoc = (pools) => ({ observedAt: iso(), models: pools.map(servableModel) });
const readyDoc = (overrides = {}) => ({
  kind: "aivo.model-serving.dependency-readiness/1", service: "model-serving-svc", status: "ready", checkedAt: iso(),
  checks: { registry: "ok", schema: "ok", sharedState: "ok" }, reasonCodes: [], correlationId: null, ...overrides,
});
/** One gate row; `identityKind` is the served binding's kind (routes/serving_gate.py). */
const gatePool = (modelId, overrides = {}, identityKind = "aivo_derivative") => ({
  modelId, decision: "PASS", servable: true, ceiling: null, killSwitch: "clear", reasonCodes: [],
  binding: { deploymentId: `dep_${modelId}`, modelVersion: "1.0.0", stage: "production", artifactDigest: SERVED_DIGEST, identityKind },
  runtimeIdentity: { status: "accepted", reportedDigest: SERVED_DIGEST, reportedVersion: "1.0.0", reason: null },
  ...overrides,
});
const gateDoc = (pools, overrides = {}, identityKind = "aivo_derivative") => ({
  kind: "aivo.model-serving.serving-gate/1", observedAt: iso(), requiredPools: pools, ledgerState: "ok",
  decision: "PASS", pools: pools.map((id) => gatePool(id, {}, identityKind)),
  canaryTransaction: { observedHere: false, provenBy: "python -m model_serving_svc.serving_gate" }, ...overrides,
});

/**
 * A complete GO observation (hand-built from the collector's own projections).
 * The gate serves each required pool with the identity kind the scope claims.
 */
function goReport({
  scope = "aivo-derivative", pools = ["aivo-educore"], kind = scope === "approved-stock" ? "approved_stock" : "aivo_derivative",
} = {}) {
  return {
    observedAt: iso(),
    access: { mode: "workload-identity" },
    scope: { releaseKind: scope, requiredPools: pools },
    expected: { sourceSha: CANDIDATE, repository: REPOSITORY, imageDigest: IMAGE_DIGEST, blockers: [] },
    deployment: summarizeDeployment(deploymentDoc()),
    productRoute: productRoute(),
    endpoints: {
      health: summarizeResponse("health", 200, healthDoc()),
      readiness: summarizeResponse("readiness", 200, passingReadiness()),
      bindings: summarizeResponse("bindings", 200, bindingsDoc(pools), { pools }),
      datasets: summarizeResponse("datasets", 200, { releases: [{ status: "released" }] }),
      dependencies: summarizeResponse("dependencies", 200, readyDoc()),
      servingGate: summarizeResponse("servingGate", 200, gateDoc(pools, {}, kind), { pools }),
    },
    blockers: [],
  };
}

/** Which audited route a tunnelled URL names. */
function endpointName(url) {
  const path = new URL(url).pathname;
  const all = { ...ENDPOINTS, ...SERVING_ENDPOINTS };
  return Object.keys(all).find((name) => all[name] === path);
}
const AUTHENTICATED = new Set(["readiness", "bindings", "datasets", "servingGate"]);

/** Collector dependencies for an explicit scope, a candidate manifest and an identity. */
function scoped({
  token = READ_TOKEN, pools = "aivo-educore", scope = "aivo-derivative", manifest = manifestText(), now = () => NOW_MS,
} = {}) {
  return {
    env: {
      AUDIT_RELEASE_SCOPE: scope, AUDIT_REQUIRED_POOLS: pools, AUDIT_CANDIDATE_SHA: CANDIDATE,
      GITHUB_REPOSITORY: REPO, AUDIT_IDENTITY_SOURCE: "github-oidc",
    },
    manifestText: manifest,
    acquireIdentity: async () => (token === null
      ? { source: "github-oidc", status: "unconfigured" }
      : { source: "github-oidc", status: "acquired", token }),
    now,
  };
}

/** A healthy gateway behind the tunnel; `bodies` overrides per endpoint (a Response is returned as is). */
function gateway(pools = ["aivo-educore"], bodies = {}, seen = []) {
  const answers = {
    health: healthDoc(), readiness: passingReadiness(), bindings: bindingsDoc(pools),
    datasets: { releases: [{ status: "released", receipt: secret }] }, dependencies: readyDoc(), servingGate: gateDoc(pools),
    ...bodies,
  };
  return async (url, options) => {
    const name = endpointName(url);
    seen.push({ name, url, options });
    const body = typeof answers[name] === "function" ? answers[name]() : answers[name];
    if (body instanceof Response) return body;
    const status = name === "dependencies" && body?.status === "not-ready" ? 503 : 200;
    return new Response(JSON.stringify(body), { status });
  };
}
const cluster = (deployment = deploymentDoc()) => ({
  ...offline,
  readResource: async (_namespace, kind, name) => (kind === "service" ? { spec: { ports: [{ name: "http", port: 3000 }] } }
    : name === "ai-svc" ? productDeployment() : deployment),
  openTunnel: async () => ({ baseUrl: "http://127.0.0.1:18080", close() {} }),
});
/** The cluster-read classes a report carries (the P02 inventory contract). */
const clusterBlockers = (report) => report.blockers.filter((code) => /^(cluster-|tunnel-|service-port-|deploy-held:)/.test(code));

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

test("an unused or unreadable learner route cannot certify a healthy approved-stock gateway", async () => {
  const report = goReport({ scope: "approved-stock", pools: ["aivo-tutor"] });
  delete report.productRoute;
  assert.ok(evaluateAudit(report).blockers.includes("product-route-unobserved"));
  report.productRoute = { ...productRoute(), tutorSelected: false };
  assert.ok(evaluateAudit(report).blockers.includes("product-route-not-qualified:tutorSelected"));
  const collected = await collectAudit("production", {
    ...cluster(), ...scoped({ scope: "approved-stock", pools: "aivo-tutor" }),
    readResource: async (_namespace, kind, name) => {
      if (name === "ai-svc") throw new Error(secret);
      return kind === "service" ? { spec: { ports: [{ port: 3000 }] } } : deploymentDoc();
    },
    request: gateway(["aivo-tutor"], { servingGate: gateDoc(["aivo-tutor"], {}, "approved_stock") }),
  });
  assert.ok(collected.blockers.includes("product-route-unobserved"));
  assert.ok(!JSON.stringify(collected).includes(secret));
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
    ...scoped(),
    readResource: async (namespace, kind) => {
      resources.push([namespace, kind]);
      return kind === "service" ? { spec: { ports: [{ name: "http", port: 8000 }] } } : deploymentDoc();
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
      const name = endpointName(url);
      // P03: the read identity rides ONLY on the read-scoped routes, as a
      // bearer — never on the probe/health routes, never anything else.
      if (AUTHENTICATED.has(name)) assert.deepEqual(options.headers, { authorization: `Bearer ${READ_TOKEN}` });
      else assert.equal(options.headers, undefined);
      const bodies = {
        health: healthDoc(), readiness: readiness(), bindings: { models: [] }, datasets: { releases: [] },
        dependencies: readyDoc(), servingGate: gateDoc(["aivo-educore"]),
      };
      return new Response(JSON.stringify(bodies[name]), { status: 200 });
    },
  });
  assert.equal(requests.length, 6);
  assert.deepEqual(resources, [["aivo-prod", "deployment"], ["aivo-prod", "service"]]);
  assert.equal(closed, true);
  assert.equal(report.inventory.canonicalInstall, "installed");
  assert.equal(report.exitCode, 2);
  assert.ok(report.blockers.includes("dimension-not-pass:productionAuthorized:HOLD"));
  // The report kind the P01 verifier and the P11 certificate consume.
  assert.equal(report.kind, AUDIT_REPORT_KIND);
});

test("cluster failures do not leak raw errors or pass the audit", async () => {
  const report = await collectAudit("production", { ...offline, readResource: async () => { throw new Error(secret); } });
  assert.equal(report.exitCode, 2);
  assert.deepEqual(clusterBlockers(report), ["cluster-resource-or-tunnel-unavailable"]);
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
    assert.deepEqual(clusterBlockers(report), [expected]);
    assert.ok(!JSON.stringify(report).includes(secret));
  }
});

test("every readiness result and endpoint must be available before an audit can pass", () => {
  // P03: the positive control is now a COMPLETE observation (replicas,
  // image, identity, scope, dependency readiness, serving gate) — the
  // stronger predicates must still admit a genuinely healthy release.
  const report = goReport();
  assert.deepEqual(evaluateAudit(report).blockers, []);
  assert.equal(auditExitCode(report), 0);
  report.endpoints.datasets = { httpStatus: 401, observation: "AUTH_REQUIRED", authReason: null };
  assert.equal(auditExitCode(report), 2);
  report.endpoints.datasets = summarizeResponse("datasets", 200, { releases: [] });
  assert.equal(auditExitCode(report), 0);
  report.endpoints.readiness.results.realTrainingProven.status = "HOLD";
  assert.equal(auditExitCode(report), 2);
});

test("workflow retains environment approval, explicit credential selection, and failed observations", () => {
  const workflow = readFileSync(new URL("../../../.github/workflows/model-production-readiness.yml", import.meta.url), "utf8");
  assert.match(workflow, /environment: \$\{\{ inputs\.environment \}\}/);
  assert.match(workflow, /permissions:\n  contents: read/);
  // P03: the kubeconfig lands at ONE explicit private path ($KUBECONFIG,
  // exported before it exists) — never the helper's $HOME/.kube/config default.
  assert.match(workflow, /if \[\[ "\$AUDIT_ENVIRONMENT" == "production" \]\]; then\s+bash scripts\/ci\/write-kubeconfig\.sh PRODUCTION_KUBE_CONFIG "\$KUBECONFIG"\s+else\s+bash scripts\/ci\/write-kubeconfig\.sh STAGING_KUBE_CONFIG "\$KUBECONFIG"/);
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
  assert.deepEqual(clusterBlockers(report), ["cluster-read-not-found:deployment", "deploy-held:configmap/model-serving-workload-trust"]);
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
  assert.deepEqual(clusterBlockers(notInstalled), ["cluster-read-not-found:deployment"]);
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

// ── P03: readiness is a trustworthy, authenticated observation ─────────────

test("the review's constructed probe no longer exits 0 (zero ready replicas, registry unconfigured, both pools unservable, four PASS)", () => {
  // Release review 2026-09-23 F3 — reproduced FIRST against the old
  // predicate ("four endpoints observed + four summary PASS values"), which
  // returned 0 for exactly this report.
  const report = {
    deployment: summarizeDeployment({
      metadata: { generation: 3 }, spec: { replicas: 2 },
      status: { readyReplicas: 0, availableReplicas: 0, observedGeneration: 3 },
    }),
    endpoints: {
      health: summarizeResponse("health", 200, {
        status: "ok", registryConfigured: false, authMode: "dual",
        sharedState: { replicaLocal: true, killSwitchStoreStatus: "process-local" },
      }),
      readiness: summarizeResponse("readiness", 200, {
        kind: "aivo.operator-status.readiness/1", registry: "unconfigured",
        results: Object.fromEntries(keys.map((key) => [key, { status: "PASS" }])), campaigns: {},
      }),
      bindings: summarizeResponse("bindings", 200, {
        models: [{ modelId: "aivo-tutor", servable: false }, { modelId: "aivo-reasoner", servable: false }],
      }),
      datasets: summarizeResponse("datasets", 200, { releases: [] }),
    },
  };
  assert.equal(auditExitCode(report), 2);
  const { blockers } = evaluateAudit(report);
  for (const code of [
    "replicas-not-ready:0/2", "replicas-unavailable", "registry-unconfigured", "shared-state-replica-local",
    "registry-store:process-local", "registry-state:unconfigured", "release-scope-undefined",
    "audit-identity-unconfigured", "expected-image-digest-missing", "endpoint-unobserved:dependencies",
    "endpoint-unobserved:servingGate", "summary-contradiction:productionAuthorized:derived-unknown",
    "summary-contradiction:sourceComplete:pass-without-registry",
  ]) assert.ok(blockers.includes(code), `${code} missing from ${blockers.join(", ")}`);
  // With the scope naming both pools, their unservability is named too.
  report.scope = { releaseKind: "approved-stock", requiredPools: ["aivo-tutor", "aivo-reasoner"] };
  const scoped = evaluateAudit(report).blockers;
  assert.ok(scoped.includes("required-pool-unservable:aivo-tutor") && scoped.includes("required-pool-unservable:aivo-reasoner"));
  assert.ok(scoped.includes("summary-contradiction:production-authorized-without-servable-pool"));
});

test("zero, absent and unavailable replicas can never be GO", () => {
  for (const [status, spec, expected] of [
    [{ readyReplicas: 0, availableReplicas: 0, updatedReplicas: 0, observedGeneration: 7 }, { replicas: 3 }, "replicas-not-ready:0/3"],
    [{ readyReplicas: 0, availableReplicas: 0, updatedReplicas: 0, observedGeneration: 7 }, { replicas: 0 }, "replicas-absent"],
    [{ availableReplicas: 0, updatedReplicas: 0, observedGeneration: 7 }, { replicas: 1 }, "replicas-not-ready:0/1"],
    [{ readyReplicas: 3, availableReplicas: 2, updatedReplicas: 3, observedGeneration: 7 }, { replicas: 3 }, "replicas-unavailable"],
    [{ readyReplicas: 2, availableReplicas: 2, updatedReplicas: 2, observedGeneration: 7 }, { replicas: 3 }, "replicas-not-ready:2/3"],
  ]) {
    const report = goReport();
    const doc = deploymentDoc();
    report.deployment = summarizeDeployment({ ...doc, spec: { ...doc.spec, ...spec }, status });
    const { decision, blockers } = evaluateAudit(report);
    assert.equal(decision, "HOLD");
    assert.ok(blockers.includes(expected), `${expected} not in ${blockers.join(", ")}`);
  }
  const unobserved = goReport();
  unobserved.deployment = null;
  assert.ok(evaluateAudit(unobserved).blockers.includes("deployment-unobserved"));
});

test("a stale or incomplete rollout is not GO (observedGeneration, updatedReplicas)", () => {
  const stale = goReport();
  stale.deployment = summarizeDeployment(deploymentDoc({
    status: { replicas: 3, readyReplicas: 3, availableReplicas: 3, updatedReplicas: 3, observedGeneration: 6, conditions: ROLLED_OUT },
  }));
  assert.deepEqual(evaluateAudit(stale).blockers, ["rollout-generation-stale"]);
  const unknown = goReport();
  unknown.deployment = summarizeDeployment(deploymentDoc({
    status: { replicas: 3, readyReplicas: 3, availableReplicas: 3, updatedReplicas: 3, conditions: ROLLED_OUT },
  }));
  assert.deepEqual(evaluateAudit(unknown).blockers, ["rollout-generation-unknown"]);
  // maxSurge 25%: three old pods plus one new pod that is not yet available.
  const midRollout = goReport();
  midRollout.deployment = summarizeDeployment(deploymentDoc({
    status: {
      replicas: 4, readyReplicas: 3, availableReplicas: 3, updatedReplicas: 1, unavailableReplicas: 1, observedGeneration: 7,
      conditions: [{ type: "Progressing", status: "True", reason: "ReplicaSetUpdated" }],
    },
  }));
  assert.deepEqual(evaluateAudit(midRollout).blockers, ["replicas-unavailable", "rollout-incomplete", "rollout-old-replicas-pending:3"]);
});

test("a rollout is finished only as `kubectl rollout status` defines it: no old-ReplicaSet pod, no unavailable pod, no failed condition", async () => {
  // Review finding (P03): the chart rolls with maxUnavailable 0 / maxSurge
  // 25%, so late in a rollout the Deployment reads updated = ready =
  // available = desired while a pod of the OLD ReplicaSet still serves in the
  // Service and one pod is unavailable. The predicate "ready, available and
  // updated >= desired" returned GO for exactly that status.
  const status = (overrides) => ({
    replicas: 3, readyReplicas: 3, availableReplicas: 3, updatedReplicas: 3, observedGeneration: 7, conditions: ROLLED_OUT,
    ...overrides,
  });
  for (const [overrides, expected] of [
    [{ replicas: 4, unavailableReplicas: 1 }, ["replicas-unavailable", "rollout-old-replicas-pending:1"]],
    [{ replicas: 4 }, ["rollout-old-replicas-pending:1"]],
    [{ unavailableReplicas: 1 }, ["replicas-unavailable"]],
    [{ unavailableReplicas: -1 }, ["replicas-unavailable"]],
    [{ replicas: 4, updatedReplicas: 4, readyReplicas: 4, availableReplicas: 3 }, ["rollout-replica-surplus:4/3", "rollout-updated-unavailable"]],
    [{ conditions: [
      { type: "Available", status: "True" },
      { type: "Progressing", status: "False", reason: "ProgressDeadlineExceeded", message: secret },
    ] }, ["rollout-progress-deadline-exceeded"]],
    [{ conditions: [...ROLLED_OUT, { type: "ReplicaFailure", status: "True", reason: "FailedCreate", message: secret }] },
      ["rollout-replica-failure"]],
    [{ replicas: "3" }, ["rollout-replicas-unknown"]],
    // status.replicas is omitted only when NO pod exists — yet three are Ready.
    [{ replicas: undefined }, ["rollout-status-inconsistent"]],
    // More Ready pods than pods at all (total >= readyReplicas is violated
    // while total == updated): the counts contradict each other.
    [{ readyReplicas: 4 }, ["rollout-status-inconsistent"]],
    // Unknown is not "did not fail" (P03 review round 2): missing or
    // malformed conditions, or no Progressing verdict, project to unknown.
    [{ conditions: undefined }, ["rollout-conditions-unknown"]],
    [{ conditions: "garbage" }, ["rollout-conditions-unknown"]],
    [{ conditions: [] }, ["rollout-conditions-unknown"]],
    [{ conditions: [{ type: "Available", status: "True", reason: "MinimumReplicasAvailable" }] }, ["rollout-conditions-unknown"]],
    [{ conditions: [{ type: "Progressing", status: "True" }] }, ["rollout-conditions-unknown"]],
    [{ conditions: [...ROLLED_OUT, { type: "ReplicaFailure", status: "Unknown" }] }, ["rollout-conditions-unknown"]],
  ]) {
    const report = goReport();
    report.deployment = summarizeDeployment(deploymentDoc({ status: status(overrides) }));
    const { decision, blockers } = evaluateAudit(report);
    assert.equal(decision, "HOLD", JSON.stringify(overrides));
    assert.deepEqual(blockers, expected, JSON.stringify(overrides));
    for (const code of blockers) assert.notEqual(explainBlocker(code), "Unrecognized blocker — treated as HOLD.", code);
    assert.ok(!JSON.stringify(report.deployment).includes(secret));
  }
  // A finished rollout's own conditions are no blocker.
  const done = goReport();
  done.deployment = summarizeDeployment(deploymentDoc({ status: status({ conditions: [
    { type: "Available", status: "True", reason: "MinimumReplicasAvailable" },
    { type: "Progressing", status: "True", reason: "NewReplicaSetAvailable" },
    { type: "ReplicaFailure", status: "False" },
  ] }) }));
  assert.deepEqual(evaluateAudit(done).blockers, []);
  assert.deepEqual([done.deployment.progressDeadlineExceeded, done.deployment.replicaFailure], [false, false]);
  // …and an unobserved verdict projects to null, never to false.
  const unobservedConditions = summarizeDeployment(deploymentDoc({ status: status({ conditions: "garbage" }) }));
  assert.deepEqual([unobservedConditions.progressDeadlineExceeded, unobservedConditions.replicaFailure], [null, null]);
  // A hand-built projection that omits the rollout fields is not read as finished.
  const handBuilt = goReport();
  const { totalReplicas, unavailableReplicas, progressDeadlineExceeded, replicaFailure, ...partial } = handBuilt.deployment;
  assert.deepEqual([totalReplicas, unavailableReplicas, progressDeadlineExceeded, replicaFailure], [3, 0, false, false]);
  handBuilt.deployment = partial;
  assert.deepEqual(evaluateAudit(handBuilt).blockers, ["replicas-unavailable", "rollout-replicas-unknown", "rollout-conditions-unknown"]);

  // The reviewer's probe end to end: the collector's own reads, healthy
  // gateway, only the Deployment status mid-rollout.
  const collected = await collectAudit("production", {
    ...cluster(deploymentDoc({ status: status({ replicas: 4, unavailableReplicas: 1 }) })), ...scoped(), request: gateway(),
  });
  assert.equal(collected.exitCode, 2);
  assert.deepEqual(collected.blockers, ["replicas-unavailable", "rollout-old-replicas-pending:1"]);
  assert.equal(collected.deployment.totalReplicas, 4);
  // …and the round-2 probe: a collected report whose Deployment carries no
  // usable conditions is never GO (it read "did not fail" before).
  for (const conditions of [undefined, "garbage"]) {
    const noConditions = await collectAudit("production", {
      ...cluster(deploymentDoc({ status: status({ conditions }) })), ...scoped(), request: gateway(),
    });
    assert.equal(noConditions.exitCode, 2, String(conditions));
    assert.deepEqual(noConditions.blockers, ["rollout-conditions-unknown"]);
  }
});

test("malformed and contradictory PASS values are never GO", () => {
  // Malformed: the status vocabulary is closed; the whole document is rejected.
  const malformed = passingReadiness();
  malformed.results.productionAuthorized.status = "pass";
  assert.equal(summarizeResponse("readiness", 200, malformed).observation, "INVALID_RESPONSE");
  const withMalformed = goReport();
  withMalformed.endpoints.readiness = summarizeResponse("readiness", 200, malformed);
  assert.deepEqual(evaluateAudit(withMalformed).blockers, ["endpoint-schema-invalid:readiness:200"]);

  // Contradictory: a PASS the gateway did not derive, the committed record
  // does not carry, that still lists reasons, or that has no registry behind it.
  for (const [mutate, expected] of [
    [(r) => { r.results.servingQualified.derivedStatus = "HOLD"; }, "summary-contradiction:servingQualified:derived-HOLD"],
    [(r) => { r.results.servingQualified.committedStatus = "BLOCKED_REAL_ENV"; }, "summary-contradiction:servingQualified:committed-BLOCKED_REAL_ENV"],
    [(r) => { r.results.sourceComplete.reasonCodes = ["truth-record-unavailable"]; }, "summary-contradiction:sourceComplete:reasons-on-pass"],
    [(r) => { r.results.sourceComplete.reasonCodes = [secret]; }, "summary-contradiction:sourceComplete:reasons-on-pass"],
    [(r) => { r.registry = "unavailable"; }, "summary-contradiction:productionAuthorized:pass-without-registry"],
  ]) {
    const doc = passingReadiness();
    mutate(doc);
    const report = goReport();
    report.endpoints.readiness = summarizeResponse("readiness", 200, doc);
    const { decision, blockers } = evaluateAudit(report);
    assert.equal(decision, "HOLD");
    assert.ok(blockers.includes(expected), `${expected} not in ${blockers.join(", ")}`);
    assert.ok(!JSON.stringify(blockers).includes(secret));
  }
  // productionAuthorized PASS while no required pool is servable.
  const report = goReport();
  report.endpoints.bindings = summarizeResponse("bindings", 200, {
    observedAt: iso(), models: [{ ...servableModel("aivo-educore"), servable: false }],
  }, { pools: ["aivo-educore"] });
  assert.ok(evaluateAudit(report).blockers.includes("summary-contradiction:production-authorized-without-servable-pool"));
  // A serving-gate PASS that the binding read contradicts.
  assert.ok(evaluateAudit(report).blockers.includes("summary-contradiction:serving-gate-vs-bindings:aivo-educore"));
});

test("missing or unservable required pools are never GO", () => {
  const cases = [
    [{ models: [] }, "required-pool-missing:aivo-educore"],
    [{ models: [{ ...servableModel("aivo-educore"), servable: false }] }, "required-pool-unservable:aivo-educore"],
    [{ models: [{ ...servableModel("aivo-educore"), observed: { totalBindings: 1, activeTraffic: null } }] }, "required-pool-no-traffic-stage:aivo-educore"],
    [{ models: [{ ...servableModel("aivo-educore"), ceiling: { name: "internal_eval", maxStage: "shadow" } }] }, "required-pool-ceiling:aivo-educore"],
  ];
  for (const [doc, expected] of cases) {
    const report = goReport();
    report.endpoints.bindings = summarizeResponse("bindings", 200, { observedAt: iso(), ...doc }, { pools: ["aivo-educore"] });
    assert.ok(evaluateAudit(report).blockers.includes(expected), expected);
  }
  // The serving gate's own per-pool verdict and runtime identity.
  for (const [pool, expected] of [
    [gatePool("aivo-educore", { decision: "HOLD", servable: false, reasonCodes: ["kill-switch-engaged"] }), "serving-pool-hold:aivo-educore:kill-switch-engaged"],
    [gatePool("aivo-educore", { decision: "HOLD", runtimeIdentity: { status: "mismatch" }, reasonCodes: ["runtime-identity-mismatch"] }), "runtime-identity-unaccepted:aivo-educore:mismatch"],
    [gatePool("aivo-educore", { decision: "PASS", killSwitch: "engaged" }), "summary-contradiction:serving-gate:aivo-educore:kill-switch"],
  ]) {
    const report = goReport();
    report.endpoints.servingGate = summarizeResponse("servingGate", 200, gateDoc(["aivo-educore"], {
      decision: pool.decision, pools: [pool],
    }), { pools: ["aivo-educore"] });
    const { blockers, servingReadHalf } = evaluateAudit(report);
    assert.ok(blockers.includes(expected), `${expected} not in ${blockers.join(", ")}`);
    assert.equal(servingReadHalf, "HOLD");
  }
  // The gate's own document-level verdict is binding even when every pool row reads PASS.
  const heldDocument = goReport();
  heldDocument.endpoints.servingGate = summarizeResponse("servingGate", 200, gateDoc(["aivo-educore"], { decision: "HOLD" }), { pools: ["aivo-educore"] });
  assert.deepEqual(evaluateAudit(heldDocument).blockers, ["serving-gate-hold"]);
  assert.equal(evaluateAudit(heldDocument).servingReadHalf, "HOLD");
  // A gate answer for a different pool set is not trusted at all.
  assert.equal(summarizeResponse("servingGate", 200, gateDoc(["aivo-tutor"]), { pools: ["aivo-educore"] }).observation, "INVALID_RESPONSE");
});

test("an anonymous or withheld observation is never GO, however healthy the gateway looks", () => {
  for (const [access, expected] of [
    [{ mode: "anonymous-diagnostic" }, "audit-identity-unconfigured"],
    [{ mode: "withheld" }, "audit-identity-withheld"],
    [null, "audit-identity-unconfigured"],
  ]) {
    const report = goReport();
    report.access = access;
    assert.deepEqual(evaluateAudit(report).blockers, [expected]);
    assert.equal(auditExitCode(report), 2);
  }
});

test("an unavailable registry is never GO and every refusal is a named blocker (a 500 never leaves an empty list)", () => {
  const report = goReport();
  report.endpoints.health = summarizeResponse("health", 200, healthDoc({
    sharedState: { replicaLocal: false, killSwitchStoreStatus: "unavailable" },
  }));
  report.endpoints.dependencies = summarizeResponse("dependencies", 503, readyDoc({
    status: "not-ready", reasonCodes: ["registry-database-unreachable"], correlationId: "msreg-0123456789abcdef",
    checks: { registry: "registry-database-unreachable", schema: "not-checked", sharedState: "not-checked" },
  }));
  report.endpoints.readiness = summarizeResponse("readiness", 200, {
    ...passingReadiness("BLOCKED_REAL_ENV"), registry: "unavailable",
    registryError: { reasonCode: "registry-database-unreachable", correlationId: "msreg-0123456789abcdef" },
  });
  report.endpoints.bindings = summarizeResponse("bindings", 503, typed503("registry-database-unreachable"));
  report.endpoints.datasets = summarizeResponse("datasets", 500, null);
  report.endpoints.servingGate = { observation: "UNAVAILABLE", httpStatus: null, failure: "timeout" };
  const { decision, serviceReady, blockers } = evaluateAudit(report);
  assert.equal(decision, "HOLD");
  assert.equal(serviceReady, "NOT_READY");
  for (const code of [
    "registry-store:unavailable", "service-not-ready:registry-database-unreachable",
    "registry-state:unavailable", "registry-error:registry-database-unreachable",
    "endpoint-unavailable:bindings:registry-database-unreachable", "endpoint-http-error:datasets:500",
    "endpoint-unreachable:servingGate:timeout", "dimension-not-pass:servingQualified:BLOCKED_REAL_ENV",
  ]) assert.ok(blockers.includes(code), `${code} not in ${blockers.join(", ")}`);
  // Any single untyped 500 yields a blocker of its own.
  for (const name of [...Object.keys(ENDPOINTS), ...Object.keys(SERVING_ENDPOINTS)]) {
    const one = goReport();
    one.endpoints[name] = summarizeResponse(name, 500, { detail: secret });
    const result = evaluateAudit(one);
    assert.ok(result.blockers.includes(`endpoint-http-error:${name}:500`), name);
    assert.ok(!JSON.stringify(result).includes(secret));
  }
});

test("auth 401/403 name the gateway's closed reason; post-sunset dual mode and a static gateway are never GO", () => {
  const cases = [
    [401, { detail: { error: "unauthorized", reason: "static-token-sunset", message: secret } }, "endpoint-auth-refused:readiness:401:static-token-sunset"],
    [401, { detail: { error: "unauthorized", reason: "token-expired" } }, "endpoint-auth-refused:readiness:401:token-expired"],
    [403, { detail: { error: "forbidden", reason: "scope-not-granted" } }, "endpoint-auth-refused:readiness:403:scope-not-granted"],
    [403, { detail: { error: "forbidden", reason: secret } }, "endpoint-auth-refused:readiness:403:unknown"],
    [503, { detail: { error: "auth_unavailable", reason: "dual-mode-sunset-unconfigured" } }, "endpoint-auth-unavailable:readiness:dual-mode-sunset-unconfigured"],
    [503, { detail: { error: "auth_unavailable", reason: "trust-unconfigured" } }, "endpoint-auth-unavailable:readiness:trust-unconfigured"],
  ];
  for (const [status, body, expected] of cases) {
    const report = goReport();
    report.endpoints.readiness = summarizeResponse("readiness", status, body);
    const { decision, blockers } = evaluateAudit(report);
    assert.equal(decision, "HOLD");
    assert.deepEqual(blockers, [expected]);
    assert.ok(!JSON.stringify(report.endpoints.readiness).includes(secret));
  }
  for (const mode of ["static", null]) {
    const report = goReport();
    report.endpoints.health = summarizeResponse("health", 200, healthDoc({ authMode: mode }));
    assert.deepEqual(evaluateAudit(report).blockers, [`gateway-auth-mode:${mode ?? "unknown"}`]);
  }
});

test("post-sunset dual mode: an anonymous audit is refused and blocked; the same audit with its read identity observes", async () => {
  // The gateway after MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC: anonymous reads
  // answer 401 static-token-sunset; a presented read assertion is verified.
  const sunset = (seen) => async (url, options) => {
    const name = endpointName(url);
    seen.push({ name, options });
    if (AUTHENTICATED.has(name) && !options.headers?.authorization) {
      return new Response(JSON.stringify({ detail: { error: "unauthorized", reason: "static-token-sunset" } }), { status: 401 });
    }
    return gateway(["aivo-educore"], { health: healthDoc({ authMode: "dual" }) })(url, options);
  };
  const anonymousSeen = [];
  const anonymous = await collectAudit("production", { ...cluster(), ...scoped({ token: null }), request: sunset(anonymousSeen) });
  assert.equal(anonymous.access.mode, "anonymous-diagnostic");
  assert.equal(anonymous.exitCode, 2);
  for (const name of AUTHENTICATED) {
    assert.ok(anonymous.blockers.includes(`endpoint-auth-refused:${name}:401:static-token-sunset`), name);
  }
  assert.ok(anonymous.blockers.includes("audit-identity-unconfigured"));
  assert.ok(anonymousSeen.every(({ options }) => options.headers === undefined));

  const identified = await collectAudit("production", { ...cluster(), ...scoped(), request: sunset([]) });
  assert.equal(identified.access.mode, "workload-identity");
  assert.deepEqual(identified.blockers, []);
  assert.equal(identified.exitCode, 0);
});

test("a complete, authenticated, exact-image observation is GO end to end — and names the identity without carrying it", async () => {
  const seen = [];
  const report = await collectAudit("production", { ...cluster(), ...scoped(), request: gateway(["aivo-educore"], {}, seen) });
  assert.deepEqual(report.blockers, []);
  assert.equal(report.exitCode, 0);
  // The serving gate's READ half passes; the canary is NOT_OBSERVED — this
  // read-only audit never consumes the serving gate's evidence document.
  assert.deepEqual(report.verdict, {
    decision: "GO", serviceReady: "READY", servingReadHalf: "PASS", canaryTransaction: "NOT_OBSERVED",
    requiredDimensions: keys, blockers: [],
  });
  assert.equal(report.access.mode, "workload-identity");
  assert.equal(report.access.issuer, GITHUB_OIDC_ISSUER);
  assert.equal(report.access.workflowBound, true);
  assert.equal(report.access.lifetimeSeconds, 300);
  assert.match(report.access.subject, /:job_workflow_ref:artpromedia\/aivo_learning\/\.github\/workflows\/model-production-readiness\.yml@/);
  assert.deepEqual(report.expected, {
    sourceSha: CANDIDATE, repository: REPOSITORY, imageDigest: IMAGE_DIGEST,
    manifestSha256: report.expected.manifestSha256, buildRunId: "35805408074", blockers: [],
  });
  assert.equal(report.scope.releaseKind, "aivo-derivative");
  // All four governance results are preserved, whatever the scope requires.
  assert.deepEqual(Object.keys(report.endpoints.readiness.results), keys);
  const serialized = JSON.stringify(report);
  assert.ok(!serialized.includes(READ_TOKEN) && !serialized.includes(secret));
  assert.equal(seen.length, 6);
  const summary = renderSummary(report);
  assert.match(summary, /\*\*Decision: GO\*\*/);
  assert.match(summary, /required results: sourceComplete, realTrainingProven, servingQualified, productionAuthorized/);
  assert.ok(!summary.includes(READ_TOKEN));
});

test("identity acquisition that fails is an explicit blocker and is never downgraded to anonymous", async () => {
  for (const failing of [
    async () => { throw new Error(secret); },
    async () => new Response(secret, { status: 500 }),
    async () => new Response(JSON.stringify({ value: "" }), { status: 200 }),
  ]) {
    const acquired = await acquireReadAssertion({
      env: { AUDIT_IDENTITY_SOURCE: "github-oidc", ACTIONS_ID_TOKEN_REQUEST_URL: "https://pipelines.invalid/idtoken?api-version=2.0", ACTIONS_ID_TOKEN_REQUEST_TOKEN: secret },
      request: failing,
    });
    assert.deepEqual(acquired, { source: "github-oidc", status: "acquisition-failed" });
  }
  // The job lacks `id-token: write`: no request URL/token → unconfigured.
  assert.deepEqual(await acquireReadAssertion({ env: { AUDIT_IDENTITY_SOURCE: "github-oidc" } }), { source: "github-oidc", status: "unconfigured" });
  assert.deepEqual(await acquireReadAssertion({ env: {} }), { source: null, status: "unconfigured" });

  const seen = [];
  const report = await collectAudit("production", {
    ...cluster(), ...scoped(),
    acquireIdentity: async () => ({ source: "github-oidc", status: "acquisition-failed" }),
    request: gateway(["aivo-educore"], {}, seen),
  });
  assert.equal(report.exitCode, 2);
  assert.equal(report.access.mode, "withheld");
  assert.ok(report.blockers.includes("audit-identity-acquisition-failed"));
  for (const name of AUTHENTICATED) {
    assert.deepEqual(report.endpoints[name], { observation: "NOT_ATTEMPTED", httpStatus: null, failure: "identity-unusable" });
    assert.ok(report.blockers.includes(`endpoint-not-attempted:${name}:identity-unusable`));
  }
  // Only the anonymous probe/health routes were read; no read route was tried unauthenticated.
  assert.deepEqual(seen.map(({ name }) => name).sort(), ["dependencies", "health"]);
});

test("the GitHub OIDC request asks for exactly the read audience and never leaks its request token", async () => {
  const calls = [];
  const acquired = await acquireReadAssertion({
    env: {
      AUDIT_IDENTITY_SOURCE: "github-oidc",
      ACTIONS_ID_TOKEN_REQUEST_URL: "https://pipelines.actions.githubusercontent.com/abc/idtoken/1?api-version=2.0",
      ACTIONS_ID_TOKEN_REQUEST_TOKEN: secret,
    },
    request: async (url, options) => {
      calls.push({ url, options });
      return new Response(JSON.stringify({ value: READ_TOKEN }), { status: 200 });
    },
  });
  assert.equal(acquired.status, "acquired");
  assert.equal(calls.length, 1);
  const url = new URL(calls[0].url);
  assert.equal(url.searchParams.get("audience"), "model-serving:read");
  assert.equal(url.searchParams.get("api-version"), "2.0");
  assert.equal(calls[0].options.headers.authorization, `bearer ${secret}`);
  assert.equal(calls[0].options.redirect, "error");
  // A plain-http request URL is refused before any request is made.
  const insecure = await acquireReadAssertion({
    env: { AUDIT_IDENTITY_SOURCE: "github-oidc", ACTIONS_ID_TOKEN_REQUEST_URL: "http://x.invalid/t", ACTIONS_ID_TOKEN_REQUEST_TOKEN: secret },
    request: async () => { throw new Error("must not be called"); },
  });
  assert.equal(insecure.status, "acquisition-failed");
});

test("expired, long-lived, elevated or foreign assertions are never presented", async () => {
  const past = Math.floor(NOW_MS / 1000) - 3600;
  for (const [token, issue] of [
    [oidcToken({ iat: past, nbf: past, exp: past + 300 }), "audit-identity-expired"],
    [oidcToken({ exp: Math.floor(NOW_MS / 1000) + 5 }), "audit-identity-expired"],
    [oidcToken({ exp: Math.floor(NOW_MS / 1000) + 3600 }), "audit-identity-lifetime-too-long"],
    [oidcToken({ aud: ["model-serving:read", "model-serving:promote"] }), "audit-identity-audience-invalid"],
    [oidcToken({ aud: "model-serving:program.govern" }), "audit-identity-audience-invalid"],
    [oidcToken({ iss: "https://token.example.invalid" }), "audit-identity-issuer-unexpected"],
    ["not.a-jwt", "audit-identity-malformed"],
  ]) {
    const seen = [];
    const report = await collectAudit("production", { ...cluster(), ...scoped({ token }), request: gateway(["aivo-educore"], {}, seen) });
    assert.equal(report.exitCode, 2);
    assert.equal(report.access.mode, "withheld");
    assert.ok(report.blockers.includes(issue), `${issue} not in ${report.blockers.join(", ")}`);
    assert.ok(seen.every(({ options }) => options.headers === undefined), "an unsafe assertion was presented");
    assert.ok(!JSON.stringify(report).includes(token));
  }
});

test("an assertion that expires DURING the audit is not presented after it lapses", async () => {
  const clock = { now: NOW_MS };
  const token = oidcToken({ exp: Math.floor(NOW_MS / 1000) + 60 });
  const seen = [];
  const report = await collectAudit("production", {
    ...cluster(), ...scoped({ token, now: () => clock.now }),
    request: async (url, options) => {
      // Each read takes 30 s: the assertion lapses before the later reads.
      clock.now += 30000;
      return gateway(["aivo-educore"], {}, seen)(url, options);
    },
  });
  assert.equal(report.exitCode, 2);
  assert.ok(report.blockers.includes("audit-identity-expired"));
  const notAttempted = Object.entries(report.endpoints).filter(([, value]) => value.failure === "identity-expired");
  assert.ok(notAttempted.length > 0);
  for (const { options } of seen) {
    if (options.headers) assert.equal(options.headers.authorization, `Bearer ${token}`);
  }
});

test("a subject not bound to this workflow, or to another environment, is observed but never GO", async () => {
  const shared = oidcToken({ sub: `repo:${REPO}:environment:production`, job_workflow_ref: WORKFLOW_REF });
  const other = oidcToken({ job_workflow_ref: `${REPO}/.github/workflows/deploy-production.yml@refs/heads/main` });
  const staging = oidcToken({}, "staging");
  for (const [token, issue] of [
    [shared, "audit-identity-subject-not-workflow-bound"],
    [other, "audit-identity-subject-not-workflow-bound"],
    [staging, "audit-identity-environment-mismatch"],
  ]) {
    const report = await collectAudit("production", { ...cluster(), ...scoped({ token }), request: gateway() });
    // The assertion is read-only (one audience), so presenting it is safe…
    assert.equal(report.access.mode, "workload-identity");
    // …but the grant it relies on is not this workflow's: never GO.
    assert.deepEqual(report.blockers, [issue]);
    assert.equal(report.exitCode, 2);
  }
});

test("the running image must be the candidate's digest-pinned image, mapped from its release manifest", async () => {
  const cases = [
    [{ deployment: deploymentDoc({ spec: { replicas: 3, template: { spec: { containers: [{ name: "model-serving-svc", image: `${REPOSITORY}@${SERVED_DIGEST}` }] } } } }) }, ["image-unexpected"]],
    [{ deployment: deploymentDoc({ spec: { replicas: 3, template: { spec: { containers: [{ name: "model-serving-svc", image: `${REPOSITORY}:sha-${CANDIDATE}` }] } } } }) }, ["image-not-digest-pinned"]],
    [{ deployment: deploymentDoc({ spec: { replicas: 3, template: { spec: { containers: [{ name: "model-serving-svc", image: `docker.io/evil/model-serving@${IMAGE_DIGEST}` }] } } } }) }, ["image-unrecognized"]],
    [{ manifest: undefined }, ["expected-image-digest-missing:release-manifest", "expected-image-digest-missing", "source-mapping-missing"]],
    [{ manifest: manifestText({ commit: "f".repeat(40) }) }, ["source-mapping-mismatch", "expected-image-digest-missing", "source-mapping-missing"]],
    [{ manifest: manifestText({}, { digest: `sha256:${"0".repeat(64)}` }) }, ["expected-identity-invalid:digest", "expected-image-digest-missing", "source-mapping-missing"]],
    [{ manifest: manifestText({ images: {} }) }, ["expected-image-digest-missing:model-serving-svc", "expected-image-digest-missing", "source-mapping-missing"]],
  ];
  for (const [change, expected] of cases) {
    const dependencies = { ...cluster(change.deployment), ...scoped(), request: gateway() };
    if ("manifest" in change) dependencies.manifestText = change.manifest;
    const report = await collectAudit("production", dependencies);
    assert.equal(report.exitCode, 2);
    assert.deepEqual(report.blockers, expected);
    assert.ok(!JSON.stringify(report).includes("evil"));
  }
  // The mapping is recomputed from the manifest bytes, never trusted from the caller.
  const direct = expectedIdentity({ manifestText: manifestText(), candidateSha: "not-a-sha", components: JSON.parse(readFileSync(new URL("../../../ci/components.json", import.meta.url), "utf8")) });
  assert.deepEqual(direct.blockers, ["source-mapping-missing:candidate-sha"]);
});

test("stale evidence and stale observations are never GO", () => {
  const cases = [
    [(r) => { r.endpoints.readiness.observedAt = iso(-60 * 60 * 1000); }, "evidence-stale:readiness-observation"],
    [(r) => { r.endpoints.bindings.observedAt = null; }, "evidence-stale:bindings-observation"],
    [(r) => { r.endpoints.servingGate.observedAt = iso(-10 * 60 * 1000); }, "evidence-stale:serving-gate-observation"],
    [(r) => { r.endpoints.readiness.results.productionAuthorized.evidenceAsOf = iso(-45 * DAY); }, "evidence-stale:productionAuthorized"],
    [(r) => { r.endpoints.readiness.results.servingQualified.evidence.stale = 1; }, "evidence-stale:servingQualified"],
    [(r) => { r.endpoints.readiness.results.servingQualified.evidence.missing = 1; }, "evidence-missing:servingQualified"],
    [(r) => { r.endpoints.readiness.results.servingQualified.evidence.measured = 0; }, "evidence-missing:servingQualified"],
    [(r) => { r.endpoints.readiness.results.sourceComplete.evidence.synthetic = 1; }, "evidence-synthetic:sourceComplete"],
    [(r) => { delete r.observedAt; }, "audit-observation-time-missing"],
  ];
  for (const [mutate, expected] of cases) {
    const report = goReport();
    mutate(report);
    const { blockers } = evaluateAudit(report);
    assert.ok(blockers.includes(expected), `${expected} not in ${blockers.join(", ")}`);
  }
});

test("release scope is explicit: a stock release does not demand a nonexistent training receipt; nothing is implied", () => {
  // The same observation with realTrainingProven BLOCKED_REAL_ENV (no
  // derivative training exists): GO for an approved-stock release, HOLD for
  // an aivo-derivative one — and the result is preserved either way.
  const doc = passingReadiness();
  doc.results.realTrainingProven = {
    ...doc.results.realTrainingProven, status: "BLOCKED_REAL_ENV", derivedStatus: "BLOCKED_REAL_ENV",
    committedStatus: "BLOCKED_REAL_ENV", reasonCodes: ["no-completed-campaign-with-signed-receipt"],
  };
  const stock = goReport({ scope: "approved-stock" });
  stock.endpoints.readiness = summarizeResponse("readiness", 200, doc);
  assert.deepEqual(evaluateAudit(stock).blockers, []);
  assert.equal(stock.endpoints.readiness.results.realTrainingProven.status, "BLOCKED_REAL_ENV");
  const derivative = goReport({ scope: "aivo-derivative" });
  derivative.endpoints.readiness = summarizeResponse("readiness", 200, doc);
  assert.deepEqual(evaluateAudit(derivative).blockers, ["dimension-not-pass:realTrainingProven:BLOCKED_REAL_ENV"]);
  // …but a stock release still needs every other result PASS.
  stock.endpoints.readiness.results.servingQualified.status = "HOLD";
  assert.ok(evaluateAudit(stock).blockers.includes("dimension-not-pass:servingQualified:HOLD"));

  for (const [env, expected] of [
    [{}, ["release-scope-undefined", "release-scope-invalid:required-pools"]],
    [{ AUDIT_RELEASE_SCOPE: "unspecified", AUDIT_REQUIRED_POOLS: "aivo-educore" }, ["release-scope-undefined"]],
    [{ AUDIT_RELEASE_SCOPE: "approved-stock", AUDIT_REQUIRED_POOLS: "" }, ["release-scope-invalid:required-pools"]],
    [{ AUDIT_RELEASE_SCOPE: "approved-stock", AUDIT_REQUIRED_POOLS: "aivo-educore,gpt-4o" }, ["release-scope-invalid:required-pools"]],
    [{ AUDIT_RELEASE_SCOPE: "approved-stock", AUDIT_REQUIRED_POOLS: "aivo-educore,aivo-educore" }, ["release-scope-invalid:required-pools"]],
    [{ AUDIT_RELEASE_SCOPE: "approved-stock", AUDIT_REQUIRED_POOLS: " aivo-educore , aivo-kt " }, []],
  ]) assert.deepEqual(resolveScope(env).blockers, expected, JSON.stringify(env));
  const hollow = goReport();
  hollow.scope = { releaseKind: "approved-stock", requiredPools: [] };
  assert.ok(evaluateAudit(hollow).blockers.includes("release-scope-invalid:required-pools"));
});

test("the declared scope must match the identity kind the gateway serves for each required pool; a stock claim waives nothing it cannot verify", async () => {
  // Review finding (P03): release_scope was trusted from the workflow input.
  // Declaring approved-stock for a pool the gateway serves as an
  // aivo_derivative binding — or whose kind is unknown — waived
  // realTrainingProven (and its evidence checks) and the audit said GO.
  const noReceipt = passingReadiness();
  noReceipt.results.realTrainingProven = {
    ...noReceipt.results.realTrainingProven, status: "BLOCKED_REAL_ENV", derivedStatus: "BLOCKED_REAL_ENV",
    committedStatus: "BLOCKED_REAL_ENV", reasonCodes: ["no-completed-campaign-with-signed-receipt"],
  };
  const withGate = (scope, pools, rows, doc = noReceipt) => {
    const report = goReport({ scope, pools });
    report.endpoints.readiness = summarizeResponse("readiness", 200, doc);
    report.endpoints.servingGate = summarizeResponse("servingGate", 200, gateDoc(pools, { pools: rows }), { pools });
    return evaluateAudit(report);
  };
  const noTrainingReceipt = "dimension-not-pass:realTrainingProven:BLOCKED_REAL_ENV";
  const unbound = (id) => gatePool(id, {
    binding: null, decision: "HOLD", servable: false, reasonCodes: ["no-servable-traffic-binding"],
    runtimeIdentity: { status: "not-probed" },
  });
  for (const [scope, pools, rows, expected, doc] of [
    // Stock scope over a derivative binding: contradiction, and the receipt is demanded.
    ["approved-stock", ["aivo-tutor"], [gatePool("aivo-tutor", {}, "aivo_derivative")],
      ["release-scope-contradiction:aivo-tutor:aivo_derivative", noTrainingReceipt]],
    // Unknown kind (omitted, null, outside the vocabulary): unverifiable, the strictest scope applies.
    ["approved-stock", ["aivo-tutor"], [gatePool("aivo-tutor", { binding: {
      deploymentId: "dep_aivo-tutor", modelVersion: "1.0.0", stage: "production", artifactDigest: SERVED_DIGEST,
    } })], ["release-scope-unverified:aivo-tutor", noTrainingReceipt]],
    ["approved-stock", ["aivo-tutor"], [gatePool("aivo-tutor", {}, null)], ["release-scope-unverified:aivo-tutor", noTrainingReceipt]],
    ["approved-stock", ["aivo-tutor"], [gatePool("aivo-tutor", {}, "stock")], ["release-scope-unverified:aivo-tutor", noTrainingReceipt]],
    // One derivative pool in a "stock" release is enough to void the waiver.
    ["approved-stock", ["aivo-tutor", "aivo-reasoner"],
      [gatePool("aivo-tutor", {}, "approved_stock"), gatePool("aivo-reasoner", {}, "aivo_derivative")],
      ["release-scope-contradiction:aivo-reasoner:aivo_derivative", noTrainingReceipt]],
    // A derivative release whose required pools all serve stock checkpoints is not the release being audited.
    ["aivo-derivative", ["aivo-tutor", "aivo-reasoner"],
      [gatePool("aivo-tutor", {}, "approved_stock"), gatePool("aivo-reasoner", {}, "approved_stock")],
      ["release-scope-contradiction:aivo-derivative:no-derivative-pool"], passingReadiness()],
  ]) {
    const { decision, blockers, requiredDimensions } = withGate(scope, pools, rows, doc);
    assert.equal(decision, "HOLD", `${scope} ${JSON.stringify(rows.map((row) => row.binding?.identityKind))}`);
    assert.deepEqual(blockers, expected);
    assert.deepEqual(requiredDimensions, keys, "an unverified or contradicted scope waives nothing");
    for (const code of blockers) assert.notEqual(explainBlocker(code), "Unrecognized blocker — treated as HOLD.", code);
  }
  // No traffic binding at all: the pool is HOLD and its kind is unverified.
  const unboundStock = withGate("approved-stock", ["aivo-tutor"], [unbound("aivo-tutor")]);
  assert.ok(unboundStock.blockers.includes("release-scope-unverified:aivo-tutor"));
  assert.ok(unboundStock.blockers.includes(noTrainingReceipt));
  // Gate not observed (untyped 500): nothing verifies the claim, so the waiver does not apply.
  const unobserved = goReport({ scope: "approved-stock", pools: ["aivo-tutor"] });
  unobserved.endpoints.readiness = summarizeResponse("readiness", 200, noReceipt);
  unobserved.endpoints.servingGate = summarizeResponse("servingGate", 500, null);
  assert.deepEqual(evaluateAudit(unobserved).blockers, [
    "release-scope-unverified:aivo-tutor", "endpoint-http-error:servingGate:500", noTrainingReceipt,
  ]);

  // Positive controls: a genuinely stock release still needs no training
  // receipt, and a mixed release declared aivo-derivative is consistent.
  const stock = withGate("approved-stock", ["aivo-tutor", "aivo-reasoner"],
    [gatePool("aivo-tutor", {}, "approved_stock"), gatePool("aivo-reasoner", {}, "approved_stock")]);
  assert.deepEqual(stock.blockers, []);
  assert.deepEqual(stock.requiredDimensions, ["sourceComplete", "servingQualified", "productionAuthorized"]);
  const mixed = withGate("aivo-derivative", ["aivo-educore", "aivo-tutor"],
    [gatePool("aivo-educore", {}, "aivo_derivative"), gatePool("aivo-tutor", {}, "approved_stock")], passingReadiness());
  assert.deepEqual(mixed.blockers, []);
  assert.deepEqual(mixed.requiredDimensions, keys);

  // The reviewer's probe end to end through the collector: approved-stock
  // declared, the gateway serves aivo-tutor as a derivative, no training receipt.
  const collect = (identityKind) => collectAudit("production", {
    ...cluster(), ...scoped({ scope: "approved-stock", pools: "aivo-tutor" }),
    request: gateway(["aivo-tutor"], { readiness: noReceipt, servingGate: gateDoc(["aivo-tutor"], {}, identityKind) }),
  });
  const bypass = await collect("aivo_derivative");
  assert.equal(bypass.exitCode, 2);
  assert.deepEqual(bypass.blockers, ["release-scope-contradiction:aivo-tutor:aivo_derivative", noTrainingReceipt]);
  assert.equal(bypass.endpoints.servingGate.pools[0].identityKind, "aivo_derivative");
  assert.equal(bypass.endpoints.readiness.results.realTrainingProven.status, "BLOCKED_REAL_ENV");
  assert.match(renderSummary(bypass), /release-scope-contradiction:aivo-tutor:aivo_derivative/);
  const genuine = await collect("approved_stock");
  assert.deepEqual(genuine.blockers, []);
  assert.equal(genuine.exitCode, 0);
  assert.deepEqual(genuine.verdict.requiredDimensions, ["sourceComplete", "servingQualified", "productionAuthorized"]);
});

test("the collector's closed vocabularies are the gateway's own (auth reasons, model family, readiness reasons)", () => {
  const read = (path) => readFileSync(new URL(`../../../services/model-serving-svc/src/model_serving_svc/${path}`, import.meta.url), "utf8");
  const identity = read("workload_identity.py");
  const gatewayReasons = new Set([
    ...[...identity.matchAll(/AuthRejected\(\s*\d{3},\s*"([a-z0-9-]+)"/g)].map((match) => match[1]),
    ...[...identity.matchAll(/return "((?:static|dual)-[a-z-]+)"/g)].map((match) => match[1]),
    ...[...identity.matchAll(/``(replay-store-[a-z]+)``/g)].map((match) => match[1]),
  ]);
  assert.ok(gatewayReasons.size >= 30, "the parity parser stopped seeing the gateway's reasons");
  for (const reason of gatewayReasons) assert.ok(AUTH_REASONS.includes(reason), `${reason} is not allowlisted`);

  const family = /AIVO_MODEL_FAMILY = \(([\s\S]*?)\n\)/.exec(read("contracts.py"))?.[1] ?? "";
  assert.deepEqual([...family.matchAll(/"(aivo-[a-z-]+)"/g)].map((match) => match[1]), [...MODEL_FAMILY]);
  // Binding identity kinds: every kind the gateway can serve maps to exactly one release scope.
  const kinds = /BINDING_IDENTITY_KINDS = \(([^)]*)\)/.exec(read("contracts.py"))?.[1] ?? "";
  assert.deepEqual([...kinds.matchAll(/"([a-z_]+)"/g)].map((match) => match[1]), [...BINDING_IDENTITY_KINDS]);
  assert.deepEqual(Object.values(RELEASE_SCOPES).map((scope) => scope.servedAs).sort(), [...BINDING_IDENTITY_KINDS].sort());

  const dependency = read("dependency_readiness.py");
  for (const code of ["shared-state-unprovisioned", "dependency-check-overdue"]) assert.ok(dependency.includes(`"${code}"`), code);
  const readyz = summarizeResponse("dependencies", 503, readyDoc({ status: "not-ready", reasonCodes: ["shared-state-unprovisioned", "dependency-check-overdue", secret] }));
  assert.deepEqual(readyz.reasonCodes, ["shared-state-unprovisioned", "dependency-check-overdue"]);
  assert.equal(readyz.otherReasonCount, 1);
});

test("dependency readiness and serving-gate responses are schema-checked and sanitized", () => {
  // A 200 "ready" that carries failure reasons, a wrong kind, or a status
  // outside the vocabulary is not an observation.
  for (const [status, body] of [
    [200, readyDoc({ reasonCodes: ["registry-schema-missing"] })],
    [200, readyDoc({ kind: "something-else" })],
    [200, readyDoc({ status: "not-ready" })],
    [503, readyDoc({ status: "ready" })],
    [200, null],
  ]) assert.equal(summarizeResponse("dependencies", status, body).observation, "INVALID_RESPONSE");
  const notReady = summarizeResponse("dependencies", 503, readyDoc({
    status: "not-ready", reasonCodes: ["registry-schema-missing"], correlationId: `msreg-${secret}`,
    checks: { registry: "ok", schema: `registry-schema-missing ${secret}`, sharedState: "unprovisioned" },
  }));
  assert.equal(notReady.observation, "NOT_READY");
  assert.equal(notReady.correlationId, null);
  assert.equal(notReady.checks.schema, null);
  assert.ok(!JSON.stringify(notReady).includes(secret));

  const gate = summarizeResponse("servingGate", 200, gateDoc(["aivo-educore"], {
    pools: [gatePool("aivo-educore", {
      binding: { deploymentId: `dep x ${secret}`, artifactDigest: "sha256:short", stage: "production" },
      runtimeIdentity: { status: "accepted", reportedDigest: secret },
      reasonCodes: ["scorecard-authority-refused:binding-receipt-unverified", `runtime-identity-unreachable:${secret} bad`],
      note: secret,
    })],
  }), { pools: ["aivo-educore"] });
  const [pool] = gate.pools;
  assert.equal(pool.deploymentId, null);
  assert.equal(pool.artifactDigest, null);
  assert.equal(pool.runtimeReportedDigest, null);
  assert.deepEqual(pool.reasonCodes, ["scorecard-authority-refused:binding-receipt-unverified"]);
  assert.equal(pool.otherReasonCount, 1);
  assert.ok(!JSON.stringify(gate).includes(secret));
  for (const body of [{ ...gateDoc(["aivo-educore"]), kind: "x" }, { ...gateDoc(["aivo-educore"]), pools: [] }, []]) {
    assert.equal(summarizeResponse("servingGate", 200, body, { pools: ["aivo-educore"] }).observation, "INVALID_RESPONSE");
  }
});

test("every blocker the evaluation can emit has an explanation in the summary", () => {
  const report = goReport();
  report.deployment = null;
  report.endpoints = {};
  report.scope = null;
  report.expected = null;
  report.access = null;
  delete report.observedAt;
  const { blockers } = evaluateAudit(report);
  assert.ok(blockers.length > 5);
  for (const code of blockers) assert.notEqual(explainBlocker(code), "Unrecognized blocker — treated as HOLD.", code);
  const summary = renderSummary({ ...report, environment: "production" });
  assert.match(summary, /\*\*Decision: HOLD\*\*/);
  for (const code of blockers) assert.ok(summary.includes(`\`${code}\``), code);
});

// ── Hardening h1: residual findings of the P03 reviews. Each test below
// fails without its guard (mutation results: docs/ops/model-readiness-audit.md §8).

test("a /readyz 200 'ready' whose own checks report failures is a contradiction, never GO", async () => {
  // P03 review (rounds 1 and 2): summarizeDependencies rejected a "ready"
  // only when it carried reason codes; these checks yielded GO.
  for (const [checks, reasonCodes, expected] of [
    [{ registry: "registry-database-unreachable", schema: "not-checked", sharedState: "unprovisioned" }, [], "ready-with-failing-checks"],
    [{ registry: "ok", schema: "ok", sharedState: "unprovisioned" }, [], "ready-with-failing-checks"],
    [{ registry: "ok", schema: "not-checked", sharedState: "ok" }, [], "ready-with-failing-checks"],
    [{ registry: "ok", schema: "ok", sharedState: `ok ${secret}` }, [], "ready-with-failing-checks"],
    [{ registry: "ok", schema: "ok" }, [], "ready-with-failing-checks"],
    [{ registry: "ok", schema: "ok", sharedState: "ok" }, ["registry-schema-missing"], "ready-with-reasons"],
  ]) {
    const report = goReport();
    report.endpoints.dependencies = summarizeResponse("dependencies", 200, readyDoc({ checks, reasonCodes }));
    assert.equal(report.endpoints.dependencies.observation, "INVALID_RESPONSE");
    const { decision, serviceReady, blockers } = evaluateAudit(report);
    assert.equal(decision, "HOLD", JSON.stringify(checks));
    assert.equal(serviceReady, "UNKNOWN");
    assert.deepEqual(blockers, [`summary-contradiction:dependencies:${expected}`]);
    assert.notEqual(explainBlocker(blockers[0]), "Unrecognized blocker — treated as HOLD.");
    assert.ok(!JSON.stringify(report.endpoints.dependencies).includes(secret));
  }
  // The reviewer's probe end to end through the collector.
  const collected = await collectAudit("production", {
    ...cluster(), ...scoped(),
    request: gateway(["aivo-educore"], { dependencies: readyDoc({
      checks: { registry: "registry-database-unreachable", schema: "not-checked", sharedState: "unprovisioned" },
    }) }),
  });
  assert.equal(collected.exitCode, 2);
  assert.deepEqual(collected.blockers, ["summary-contradiction:dependencies:ready-with-failing-checks"]);
});

test("a serving-gate PASS row must carry a traffic binding and the runtime's matching digest", () => {
  // P03 review: PASS with no binding, a non-traffic stage, or an accepted
  // runtime whose reported digest differs from the binding all yielded GO.
  const OTHER = `sha256:${"d".repeat(64)}`;
  const base = gatePool("aivo-educore");
  for (const [row, expected] of [
    [{ binding: null }, ["no-binding", "no-traffic-stage"]],
    [{ binding: { ...base.binding, stage: "shadow" } }, ["no-traffic-stage"]],
    [{ binding: { ...base.binding, stage: "staging" } }, ["no-traffic-stage"]],
    [{ binding: { ...base.binding, deploymentId: null } }, ["no-binding"]],
    [{ binding: { ...base.binding, artifactDigest: "sha256:short" } }, ["no-binding", "runtime-digest-differs"]],
    [{ runtimeIdentity: { ...base.runtimeIdentity, reportedDigest: OTHER } }, ["runtime-digest-differs"]],
    [{ runtimeIdentity: { ...base.runtimeIdentity, reportedDigest: null } }, ["runtime-digest-differs"]],
    [{ servable: false }, ["not-servable"]],
    [{ reasonCodes: [secret] }, ["reasons-on-pass"]],
  ]) {
    const report = goReport();
    report.endpoints.servingGate = summarizeResponse("servingGate", 200, gateDoc(["aivo-educore"], {
      pools: [gatePool("aivo-educore", row)],
    }), { pools: ["aivo-educore"] });
    const { decision, servingReadHalf, blockers } = evaluateAudit(report);
    assert.equal(decision, "HOLD", JSON.stringify(row));
    assert.equal(servingReadHalf, "HOLD");
    for (const code of expected) {
      assert.ok(blockers.includes(`summary-contradiction:serving-gate:aivo-educore:${code}`), `${code} not in ${blockers.join(", ")}`);
    }
    for (const code of blockers) assert.notEqual(explainBlocker(code), "Unrecognized blocker — treated as HOLD.", code);
    assert.ok(!JSON.stringify(blockers).includes(secret));
  }
  // A gate document claiming its read route observed a canary contradicts its contract.
  const claimed = goReport();
  claimed.endpoints.servingGate = summarizeResponse("servingGate", 200, gateDoc(["aivo-educore"], {
    canaryTransaction: { observedHere: true, provenBy: "trust me" },
  }), { pools: ["aivo-educore"] });
  assert.deepEqual(evaluateAudit(claimed).blockers, ["summary-contradiction:serving-gate:canary-claimed"]);
});

test("evidence dated in the future is contradictory, never fresh", () => {
  // P03 review: evidenceAsOf = now + 365 d gave GO (freshness bounded age only).
  const report = goReport();
  for (const key of keys) report.endpoints.readiness.results[key].evidenceAsOf = iso(365 * DAY);
  const { decision, blockers } = evaluateAudit(report);
  assert.equal(decision, "HOLD");
  assert.deepEqual(blockers, keys.map((key) => `evidence-future-dated:${key}`));
  for (const code of blockers) assert.notEqual(explainBlocker(code), "Unrecognized blocker — treated as HOLD.");
  // One future-dated item is enough, even under a current result date.
  const item = goReport();
  item.endpoints.readiness.results.productionAuthorized.evidenceItems[0].asOf = iso(2 * DAY);
  assert.deepEqual(evaluateAudit(item).blockers, ["evidence-future-dated:productionAuthorized"]);
  // Within clock skew is not future-dated.
  const skew = goReport();
  skew.endpoints.readiness.results.sourceComplete.evidenceAsOf = iso(60 * 1000);
  assert.deepEqual(evaluateAudit(skew).blockers, []);
});

test("the canary transaction is reported as observed — never as proven — and the verdict says NOT_OBSERVED", async () => {
  // P03 review (rounds 1 and 2): the projection hard-coded
  // "proven-by-post-rollout-serving-gate" although no canary was consumed.
  const report = await collectAudit("production", { ...cluster(), ...scoped(), request: gateway() });
  assert.equal(report.exitCode, 0);
  assert.deepEqual(report.endpoints.servingGate.canaryTransaction, {
    observedByThisAudit: false, gateReportedObservedHere: false, requiredEvidence: SERVING_GATE_EVIDENCE_KIND,
  });
  assert.equal(report.verdict.canaryTransaction, "NOT_OBSERVED");
  assert.equal("serving" in report.verdict, false, "the read half is never labelled as serving proof");
  const text = `${JSON.stringify(report)}\n${renderSummary(report)}`;
  assert.doesNotMatch(text, /proven-by|is proven by the post-rollout/);
  assert.match(renderSummary(report), /canary transaction: NOT_OBSERVED/);
  // An absent or malformed gateway statement is unknown (null), not false.
  const odd = summarizeResponse("servingGate", 200, gateDoc(["aivo-educore"], { canaryTransaction: "yes" }), { pools: ["aivo-educore"] });
  assert.equal(odd.canaryTransaction.gateReportedObservedHere, null);
  // The evidence kind named is the serving gate CLI's own.
  const cli = readFileSync(new URL("../../../services/model-serving-svc/src/model_serving_svc/serving_gate.py", import.meta.url), "utf8");
  assert.equal(/EVIDENCE_KIND = "([^"]+)"/.exec(cli)?.[1], SERVING_GATE_EVIDENCE_KIND);
});

test("exact authorization evidence is preserved: item names, states, closed-shape refs and times — never notes", () => {
  // P03 review: only counts by state were kept, so a GO could not be traced
  // to the committed authorization record behind productionAuthorized.
  const RECEIPT = `sha256:${"e".repeat(64)}`;
  const doc = passingReadiness();
  doc.results.productionAuthorized.evidence = [
    { name: "committed-record", state: "measured", provenance: "infra/k8s/model-serving/supply-chain-record.json", asOf: iso(-DAY), note: secret },
    { name: "inference-image-security-review", state: "measured", provenance: "docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json", asOf: iso(-DAY) },
    { name: "signed-training-receipt", state: "measured", provenance: RECEIPT, asOf: iso(-DAY) },
    { name: "serving-scorecard:aivo-tutor", state: "measured", provenance: "sc-aivo-tutor-edu-eval-serving-0001", asOf: iso(-DAY) },
    { name: "committed-record", state: "measured", provenance: `/etc/${secret}`, asOf: iso(-DAY) },
    { name: "committed-record", state: "measured", provenance: "docs/../../etc/passwd", asOf: iso(-DAY) },
    { name: "committed-record", state: "measured", provenance: `https://x.invalid/${secret}`, asOf: "yesterday" },
    { name: `Bad Name ${secret}`, state: "bogus", provenance: null, asOf: null },
  ];
  const projected = summarizeResponse("readiness", 200, doc).results.productionAuthorized;
  assert.deepEqual(projected.evidenceItems, [
    { name: "committed-record", state: "measured", provenance: "infra/k8s/model-serving/supply-chain-record.json", asOf: iso(-DAY) },
    { name: "inference-image-security-review", state: "measured", provenance: "docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json", asOf: iso(-DAY) },
    { name: "signed-training-receipt", state: "measured", provenance: RECEIPT, asOf: iso(-DAY) },
    { name: "serving-scorecard:aivo-tutor", state: "measured", provenance: "sc-aivo-tutor-edu-eval-serving-0001", asOf: iso(-DAY) },
    { name: "committed-record", state: "measured", provenance: null, asOf: iso(-DAY) },
    { name: "committed-record", state: "measured", provenance: null, asOf: iso(-DAY) },
    { name: "committed-record", state: "measured", provenance: null, asOf: null },
    { name: null, state: "unknown", provenance: null, asOf: null },
  ]);
  assert.deepEqual(projected.evidence, { measured: 7, synthetic: 0, missing: 0, stale: 0, unknown: 1 });
  assert.equal(projected.evidenceItemsOmitted, 0);
  assert.ok(!JSON.stringify(projected).includes(secret));
  // Bounded: items beyond the cap are counted, not dropped silently.
  const many = passingReadiness();
  many.results.sourceComplete.evidence = Array.from({ length: 70 }, () => ({ name: "committed-record", state: "measured", provenance: "docs/x.md", asOf: iso(-DAY) }));
  const bounded = summarizeResponse("readiness", 200, many).results.sourceComplete;
  assert.equal(bounded.evidenceItems.length, 64);
  assert.equal(bounded.evidenceItemsOmitted, 6);
});

test("an audited read's typed 500 keeps its correlation id and stays a named blocker", async () => {
  // P02 review: a non-database failure was a bare 500 with no correlation
  // id; the gateway now answers {detail: {error: "internal-error", correlationId}}.
  const body = { detail: { error: "internal-error", correlationId, message: secret } };
  const typed = summarizeResponse("bindings", 500, body);
  assert.deepEqual(typed, { httpStatus: 500, observation: "UNAVAILABLE", internalError: { correlationId } });
  assert.equal(summarizeResponse("bindings", 500, { detail: { error: "internal-error", correlationId: `msreg-${secret}` } })
    .internalError.correlationId, null);
  assert.equal(summarizeResponse("bindings", 500, { detail: secret }).internalError, undefined);
  const collected = await collectAudit("production", {
    ...cluster(), ...scoped(),
    request: gateway(["aivo-educore"], { bindings: () => new Response(JSON.stringify(body), { status: 500 }) }),
  });
  assert.equal(collected.exitCode, 2);
  assert.ok(collected.blockers.includes("endpoint-http-error:bindings:500"));
  assert.deepEqual(collected.endpoints.bindings.internalError, { correlationId });
  assert.ok(!JSON.stringify(collected).includes(secret));
  assert.match(explainBlocker("endpoint-http-error:bindings:500"), /ALL replicas/);
});

test("an evidence item in an unknown state is never GO (mutation survivor: evidence-unknown)", () => {
  const doc = passingReadiness();
  doc.results.servingQualified.evidence.push({ name: "serving-scorecard", state: "unverified", provenance: "docs/x.md", asOf: iso(-DAY) });
  const report = goReport();
  report.endpoints.readiness = summarizeResponse("readiness", 200, doc);
  assert.deepEqual(evaluateAudit(report).blockers, ["evidence-unknown:servingQualified"]);
});

test("the report's scope states the waivers the verdict APPLIED, never one it refused", async () => {
  // P03 review round 2: report.scope still said "realTrainingProven is not
  // required" after evaluateAudit had refused that waiver.
  const noReceipt = passingReadiness();
  noReceipt.results.realTrainingProven = {
    ...noReceipt.results.realTrainingProven, status: "BLOCKED_REAL_ENV", derivedStatus: "BLOCKED_REAL_ENV",
    committedStatus: "BLOCKED_REAL_ENV", reasonCodes: ["no-completed-campaign-with-signed-receipt"],
  };
  const collect = (identityKind) => collectAudit("production", {
    ...cluster(), ...scoped({ scope: "approved-stock", pools: "aivo-tutor" }),
    request: gateway(["aivo-tutor"], { readiness: noReceipt, servingGate: gateDoc(["aivo-tutor"], {}, identityKind) }),
  });
  const refused = await collect("aivo_derivative");
  assert.equal(refused.exitCode, 2);
  assert.deepEqual(refused.scope.requiredDimensions, keys);
  assert.deepEqual(refused.scope.waiversApplied, {});
  assert.deepEqual(Object.keys(refused.scope.waiversRefused), ["realTrainingProven"]);
  assert.deepEqual(refused.scope.declaredRequiredDimensions, RELEASE_SCOPES["approved-stock"].requiredDimensions);
  assert.equal("notRequired" in refused.scope, false, "no undifferentiated waiver field");
  const applied = await collect("approved_stock");
  assert.equal(applied.exitCode, 0);
  assert.deepEqual(applied.scope.requiredDimensions, ["sourceComplete", "servingQualified", "productionAuthorized"]);
  assert.deepEqual(Object.keys(applied.scope.waiversApplied), ["realTrainingProven"]);
  assert.deepEqual(applied.scope.waiversRefused, {});
  // Pure form: an unevaluated scope applies nothing beyond the strictest set.
  assert.deepEqual(applyVerdictToScope({ declaredNotRequired: { realTrainingProven: "x" } }, null).waiversApplied, {});
});

test("a failed build lookup is named, never reported as 'the candidate has no build'", () => {
  const components = JSON.parse(readFileSync(new URL("../../../ci/components.json", import.meta.url), "utf8"));
  for (const lookup of MANIFEST_LOOKUP_STATES.filter((state) => state !== "found")) {
    const result = expectedIdentity({ manifestText: undefined, candidateSha: CANDIDATE, components, lookup });
    assert.deepEqual(result.blockers, [`expected-image-digest-missing:${lookup}`]);
  }
  for (const lookup of [undefined, "found", secret]) {
    assert.deepEqual(expectedIdentity({ manifestText: undefined, candidateSha: CANDIDATE, components, lookup }).blockers,
      ["expected-image-digest-missing:release-manifest"]);
  }
  assert.match(explainBlocker("expected-image-digest-missing:build-lookup-failed"), /does NOT mean the candidate has no build/);
  assert.match(explainBlocker("expected-image-digest-missing:no-deployable-build"), /agent-certification-scorecard/);
});

test("mutation survivors of the P03 reviews are killed: image repository, sidecar image, manifest tag/repository, nbf, scope lookup", async () => {
  // Same digest, another repository: not the candidate's image.
  const otherRepo = await collectAudit("production", {
    ...cluster(deploymentDoc({ spec: { replicas: 3, template: { spec: { containers: [
      { name: "model-serving-svc", image: `ghcr.io/artpromedia/aivo-other-svc@${IMAGE_DIGEST}` },
    ] } } } })), ...scoped(), request: gateway(),
  });
  assert.deepEqual(otherRepo.blockers, ["image-unexpected"]);
  // A sidecar whose image is not allowlisted is counted and blocks, while the gateway container is exact.
  const sidecar = await collectAudit("production", {
    ...cluster(deploymentDoc({ spec: { replicas: 3, template: { spec: { containers: [
      { name: "model-serving-svc", image: `${REPOSITORY}@${IMAGE_DIGEST}` },
      { name: "proxy", image: `docker.io/evil/${secret}:latest` },
    ] } } } })), ...scoped(), request: gateway(),
  });
  assert.deepEqual(sidecar.blockers, ["image-unrecognized"]);
  assert.equal(sidecar.deployment.unrecognizedImageCount, 1);
  assert.ok(!JSON.stringify(sidecar).includes(secret));
  // The release manifest must name the canonical repository and the sha-<commit> tag.
  for (const [image, expected] of [
    [{ tag: "latest" }, "expected-identity-invalid:tag"],
    [{ repository: "ghcr.io/artpromedia/aivo-other-svc" }, "expected-identity-invalid:repository"],
  ]) {
    const report = await collectAudit("production", { ...cluster(), ...scoped({ manifest: manifestText({}, image) }), request: gateway() });
    assert.equal(report.exitCode, 2);
    assert.deepEqual(report.blockers, [expected, "expected-image-digest-missing", "source-mapping-missing"]);
  }
  // An assertion that is not yet valid (nbf in the future) is never presented.
  const seen = [];
  const early = await collectAudit("production", {
    ...cluster(), ...scoped({ token: oidcToken({ nbf: Math.floor(NOW_MS / 1000) + 3600 }) }), request: gateway(["aivo-educore"], {}, seen),
  });
  assert.equal(early.access.mode, "withheld");
  assert.ok(early.blockers.includes("audit-identity-not-yet-valid"));
  assert.ok(seen.every(({ options }) => options.headers === undefined));
  // Inherited object keys are not release scopes (Object.hasOwn, not a plain lookup).
  for (const kind of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
    assert.deepEqual(resolveScope({ AUDIT_RELEASE_SCOPE: kind, AUDIT_REQUIRED_POOLS: "aivo-educore" }).blockers, ["release-scope-undefined"], kind);
    const report = goReport();
    report.scope = { releaseKind: kind, requiredPools: ["aivo-educore"] };
    assert.ok(evaluateAudit(report).blockers.includes("release-scope-undefined"), kind);
  }
});

// ── g2: the audit's scope is the COMMITTED release scope ─────────────────────

test("committed scope: the keyword resolves the reviewed scope; any other declaration is a named blocker", () => {
  const committed = { releaseKind: "approved-stock", requiredPools: ["aivo-tutor"] };
  // The workflow default: both inputs are "committed".
  const ok = resolveScope({ AUDIT_RELEASE_SCOPE: "committed", AUDIT_REQUIRED_POOLS: "committed" }, { committed });
  assert.deepEqual(ok.blockers, []);
  assert.equal(ok.scope.releaseKind, "approved-stock");
  assert.deepEqual(ok.scope.requiredPools, ["aivo-tutor"]);
  assert.deepEqual(ok.scope.source, { releaseKind: "committed", requiredPools: "committed" });
  assert.deepEqual(ok.scope.committed, committed);
  // An explicit declaration equal to the committed scope is accepted (as a dispatch claim).
  const typed = resolveScope({ AUDIT_RELEASE_SCOPE: "approved-stock", AUDIT_REQUIRED_POOLS: " aivo-tutor " }, { committed });
  assert.deepEqual(typed.blockers, []);
  assert.deepEqual(typed.scope.source, { releaseKind: "dispatch", requiredPools: "dispatch" });
  for (const [env, expected] of [
    [{ AUDIT_RELEASE_SCOPE: "aivo-derivative", AUDIT_REQUIRED_POOLS: "committed" }, ["release-scope-not-committed:release-kind"]],
    [{ AUDIT_RELEASE_SCOPE: "committed", AUDIT_REQUIRED_POOLS: "aivo-educore" }, ["release-scope-not-committed:required-pools"]],
    [{ AUDIT_RELEASE_SCOPE: "committed", AUDIT_REQUIRED_POOLS: "aivo-tutor,aivo-reasoner" }, ["release-scope-not-committed:required-pools"]],
    [{ AUDIT_RELEASE_SCOPE: "unspecified", AUDIT_REQUIRED_POOLS: "committed" }, ["release-scope-undefined", "release-scope-not-committed:release-kind"]],
  ]) assert.deepEqual(resolveScope(env, { committed }).blockers, expected, JSON.stringify(env));
  // A subset of a two-pool committed scope is not the committed scope.
  const two = { releaseKind: "approved-stock", requiredPools: ["aivo-tutor", "aivo-reasoner"] };
  assert.deepEqual(resolveScope({ AUDIT_RELEASE_SCOPE: "committed", AUDIT_REQUIRED_POOLS: "aivo-tutor" }, { committed: two }).blockers, ["release-scope-not-committed:required-pools"]);
  // No usable committed scope: nothing can be the release's scope — never a default.
  assert.deepEqual(resolveScope({ AUDIT_RELEASE_SCOPE: "committed", AUDIT_REQUIRED_POOLS: "committed" }, { committed: null }).blockers,
    ["release-scope-undefined", "release-scope-invalid:required-pools", "release-scope-committed-unavailable"]);
  // Without a committed scope supplied (unit use), the keyword is just an unknown scope.
  assert.deepEqual(resolveScope({ AUDIT_RELEASE_SCOPE: "committed", AUDIT_REQUIRED_POOLS: "committed" }).blockers,
    ["release-scope-undefined", "release-scope-invalid:required-pools"]);
  for (const code of ["release-scope-not-committed:required-pools", "release-scope-committed-unavailable"]) {
    assert.doesNotMatch(explainBlocker(code), /missing or invalid; no implied scope/, `${code} has its own explanation`);
  }
});

test("committed scope: the reviewed file loads, and the collector and P01 agree on what a valid model scope is", () => {
  const committed = loadCommittedModelScope();
  assert.ok(committed, "scripts/ci/production-release-scope.json carries a valid model block");
  assert.deepEqual(committed, committedModelScope(JSON.parse(readFileSync(new URL("../production-release-scope.json", import.meta.url), "utf8"))));
  assert.equal(loadCommittedModelScope(() => { throw new Error("ENOENT"); }), null);
  assert.equal(loadCommittedModelScope(() => "{not json"), null);
  const cases = [
    committed,
    { releaseKind: "aivo-derivative", requiredPools: ["aivo-tutor", "aivo-reasoner"] },
    { releaseKind: "unspecified", requiredPools: ["aivo-tutor"] },
    { releaseKind: "constructor", requiredPools: ["aivo-tutor"] },
    { releaseKind: "approved-stock", requiredPools: [] },
    { releaseKind: "approved-stock", requiredPools: ["gpt-4o"] },
    { releaseKind: "approved-stock", requiredPools: ["aivo-tutor", "aivo-tutor"] },
    { releaseKind: "approved-stock", requiredPools: "aivo-tutor" },
    "approved-stock",
  ];
  for (const model of cases) {
    const p01Valid = resolveModelScope(model).problems.length === 0;
    assert.equal(committedModelScope({ model }) !== null, p01Valid, JSON.stringify(model));
  }
  assert.equal(committedModelScope({}), null);
});

test("committed scope: the collector applies it end to end — a typed subset never GOes", async () => {
  const committed = { releaseKind: "aivo-derivative", requiredPools: ["aivo-educore"] };
  const base = { ...cluster(), request: gateway(), committedScope: committed };
  const viaKeyword = await collectAudit("production", { ...base, ...scoped({ scope: "committed", pools: "committed" }) });
  assert.equal(viaKeyword.exitCode, 0, JSON.stringify(viaKeyword.blockers));
  assert.deepEqual(viaKeyword.scope.requiredPools, ["aivo-educore"]);
  assert.equal(viaKeyword.scope.source.requiredPools, "committed");
  const two = { releaseKind: "aivo-derivative", requiredPools: ["aivo-educore", "aivo-kt"] };
  const subset = await collectAudit("production", { ...base, committedScope: two, ...scoped({ scope: "aivo-derivative", pools: "aivo-educore" }) });
  assert.equal(subset.exitCode, 2);
  assert.ok(subset.blockers.includes("release-scope-not-committed:required-pools"), JSON.stringify(subset.blockers));
  // The pure evaluator re-reads the collector's scope blockers from the report.
  assert.ok(evaluateAudit(subset).blockers.includes("release-scope-not-committed:required-pools"));
});

test("workload assertions: any one audience, bound to the named (reusable) workflow and Environment", () => {
  const GATE = ".github/workflows/reusable-model-serving-gate.yml";
  const gateRef = `${REPO}/${GATE}@refs/heads/main`;
  const gateSub = `repo:${REPO}:environment:production:job_workflow_ref:${gateRef}`;
  const invoke = oidcToken({ aud: "model-serving:invoke", job_workflow_ref: gateRef, sub: gateSub });
  const opts = { source: "github-oidc", now: NOW_MS, environment: "production", repository: REPO, audience: "model-serving:invoke", workflowPath: GATE, prefix: "gate-identity" };
  assert.deepEqual(screenWorkloadAssertion(invoke, opts).issues, []);
  assert.deepEqual(screenWorkloadAssertion(invoke, { ...opts, audience: "model-serving:read" }).issues, ["gate-identity-audience-invalid"]);
  // The audit's own subject is not the gate's (a read grant never becomes an invoke grant by reuse).
  assert.deepEqual(screenWorkloadAssertion(oidcToken({ aud: "model-serving:invoke" }), opts).issues, ["gate-identity-subject-not-workflow-bound"]);
  assert.ok(screenWorkloadAssertion(invoke, { ...opts, environment: "staging" }).issues.includes("gate-identity-environment-mismatch"));
  const long = oidcToken({ aud: "model-serving:invoke", job_workflow_ref: gateRef, sub: gateSub, exp: Math.floor(NOW_MS / 1000) + 3600 });
  assert.ok(screenWorkloadAssertion(long, opts).issues.includes("gate-identity-lifetime-too-long"));
  const elevated = oidcToken({ aud: ["model-serving:invoke", "model-serving:promote"], job_workflow_ref: gateRef, sub: gateSub });
  assert.ok(screenWorkloadAssertion(elevated, opts).issues.includes("gate-identity-audience-invalid"));
  // The audit's screening is unchanged: exactly model-serving:read for the audit workflow.
  const auditOpts = { source: "github-oidc", now: NOW_MS, environment: "production", repository: REPO };
  assert.deepEqual(screenReadAssertion(READ_TOKEN, auditOpts).issues, []);
  assert.deepEqual(screenReadAssertion(invoke, auditOpts).issues, ["audit-identity-audience-invalid", "audit-identity-subject-not-workflow-bound"]);
});

test("workload assertions: an immutable subject (owner@id/repo@id) is still bound to this workflow; a pre-rename one is not", () => {
  const auditOpts = { source: "github-oidc", now: NOW_MS, environment: "production", repository: REPO };
  // GitHub's immutable `sub` form after the rename: IDs on the repo segment only; job_workflow_ref keeps names.
  const immutable = oidcToken({ sub: `repo:artpromedia@50024149/aivo_learning@1274550560:environment:production:job_workflow_ref:${WORKFLOW_REF}` });
  const screened = screenReadAssertion(immutable, auditOpts);
  assert.deepEqual(screened.issues, []);
  assert.equal(screened.summary.workflowBound, true);
  assert.match(screened.summary.subject, /^repo:artpromedia@50024149\/aivo_learning@1274550560:environment:production:/);
  const preRenameRef = "artpromedia/AIVO-LEARNING-ENTERPRISE-READY/.github/workflows/model-production-readiness.yml@refs/heads/main";
  const preRename = oidcToken({ job_workflow_ref: preRenameRef, sub: `repo:artpromedia/AIVO-LEARNING-ENTERPRISE-READY:environment:production:job_workflow_ref:${preRenameRef}` });
  assert.deepEqual(screenReadAssertion(preRename, auditOpts).issues, ["audit-identity-subject-not-workflow-bound"]);
});

test("workload assertions: the OIDC request names exactly the requested audience; failures are codes only", async () => {
  const seen = [];
  const request = async (url, options) => {
    seen.push({ url, options });
    return new Response(JSON.stringify({ value: "header.payload.signature" }), { status: 200 });
  };
  const env = { ACTIONS_ID_TOKEN_REQUEST_URL: "https://token.actions.example/_apis?api-version=2.0", ACTIONS_ID_TOKEN_REQUEST_TOKEN: secret };
  const got = await acquireGithubOidcAssertion({ env, request, audience: "model-serving:invoke" });
  assert.deepEqual(got, { source: "github-oidc", status: "acquired", token: "header.payload.signature" });
  assert.equal(new URL(seen[0].url).searchParams.get("audience"), "model-serving:invoke");
  assert.equal(seen[0].options.redirect, "error");
  assert.deepEqual(await acquireGithubOidcAssertion({ env: {}, request, audience: "model-serving:invoke" }), { source: "github-oidc", status: "unconfigured" });
  assert.deepEqual(await acquireGithubOidcAssertion({ env: { ...env, ACTIONS_ID_TOKEN_REQUEST_URL: "http://plain.example/" }, request, audience: "x" }), { source: "github-oidc", status: "acquisition-failed" });
  const refused = await acquireGithubOidcAssertion({ env, request: async () => new Response(secret, { status: 403 }), audience: "x" });
  assert.deepEqual(refused, { source: "github-oidc", status: "acquisition-failed" });
  assert.ok(!JSON.stringify(refused).includes(secret));
});
