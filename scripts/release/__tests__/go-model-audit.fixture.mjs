// =============================================================================
// go-model-audit.fixture.mjs — a complete GO production model readiness audit
// report (aivo.production-model-audit/2) for the P11 certificate tests.
// -----------------------------------------------------------------------------
// Built from the collector's own projections (summarizeDeployment /
// summarizeResponse), exactly like the P03 positive control in
// scripts/ci/__tests__/model-production-readiness.test.mjs, but dated on the
// P01 fixture clock and serving the P01 fixture manifest's model-serving
// digest, so that evaluateAudit (P03) AND the P01 "model-readiness" content
// judge both accept it. Test-only: never evidence.
// =============================================================================

import { AUDIT_REPORT_KIND, summarizeDeployment, summarizeResponse } from "../../ci/model-production-readiness.mjs";
import { summarizeProductRoute } from "../../ci/model-product-route.mjs";
import { releaseManifest } from "../../ci/__fixtures__/candidate-evidence/fixtures.mjs";
import { readFileSync } from "node:fs";

const DAY = 86_400_000;
const REGISTRY_TABLE = "model-serving-svc.model_deployment_bindings";
const KEYS = ["sourceComplete", "realTrainingProven", "servingQualified", "productionAuthorized"];

/**
 * @param {object} o
 * @param {number} o.now            the fixture clock (ms)
 * @param {string} o.image          "<repository>@<digest>" the manifest pins for model-serving-svc
 * @param {string} o.candidateSha
 * @param {string[]} [o.pools]
 * @param {string} o.servedDigest   the artifact digest the gateway serves for each pool
 * @param {number} [o.observedHoursAgo]
 * @param {string} [o.releaseKind]  the declared scope; the default mirrors the COMMITTED
 *                                  scope (scripts/ci/production-release-scope.json model:
 *                                  approved-stock, [aivo-tutor]) the P01 verifier binds to
 */
export function goModelAudit({ now, image, candidateSha, pools = ["aivo-tutor"], servedDigest, observedHoursAgo = 0.2, releaseKind = "approved-stock" }) {
  const identityKind = releaseKind === "approved-stock" ? "approved_stock" : "aivo_derivative";
  const observed = now - observedHoursAgo * 3_600_000;
  const iso = (offsetMs = 0) => new Date(observed + offsetMs).toISOString();
  const [repository, digest] = image.split("@");
  const deployment = {
    metadata: { generation: 7 },
    spec: { replicas: 3, template: { spec: { containers: [{ name: "model-serving-svc", image }] } } },
    status: {
      replicas: 3, readyReplicas: 3, availableReplicas: 3, updatedReplicas: 3, observedGeneration: 7,
      conditions: [{ type: "Available", status: "True", reason: "MinimumReplicasAvailable" }, { type: "Progressing", status: "True", reason: "NewReplicaSetAvailable" }],
    },
  };
  const readiness = {
    kind: "aivo.operator-status.readiness/1", observedAt: iso(), registry: REGISTRY_TABLE, registryError: null,
    results: Object.fromEntries(KEYS.map((k) => [k, { status: "PASS", derivedStatus: "PASS", committedStatus: "PASS", reasonCodes: [], evidence: [{ name: "evidence", state: "measured", asOf: iso(-DAY) }], evidenceAsOf: iso(-DAY) }])),
    campaigns: { total: 1, completedWithReceipt: 1, eligibleCandidates: 1 },
  };
  const manifest = releaseManifest({ commit: candidateSha });
  const aiImage = manifest.images["ai-svc"];
  const productDeployment = structuredClone(deployment);
  productDeployment.spec.template.spec.containers = [{
    name: "ai-svc", image: `${aiImage.repository}@${aiImage.digest}`,
    env: Object.entries({
      AIVO_FEATURE_DUAL_MODEL_ROUTING: "true", AIVO_DUAL_MODEL_ROLLOUT_STAGE: "ga",
      AIVO_SELF_HOSTED_MODELS: "aivo-tutor", AIVO_MODEL_GATEWAY_URL: "http://model-serving-svc.aivo-prod.svc.cluster.local:3000",
    }).map(([name, value]) => ({ name, value })),
  }];
  const bindings = { observedAt: iso(), models: pools.map((modelId) => ({ modelId, servable: true, reasonCodes: [], ceiling: null, observed: { totalBindings: 3, activeTraffic: { stage: "production", rollbackDeploymentId: "dep_previous" } } })) };
  const gate = {
    kind: "aivo.model-serving.serving-gate/1", observedAt: iso(), requiredPools: pools, ledgerState: "ok", decision: "PASS",
    pools: pools.map((modelId) => ({
      modelId, decision: "PASS", servable: true, ceiling: null, killSwitch: "clear", reasonCodes: [],
      binding: { deploymentId: `dep_${modelId}`, modelVersion: "1.0.0", stage: "production", artifactDigest: servedDigest, identityKind },
      runtimeIdentity: { status: "accepted", reportedDigest: servedDigest, reportedVersion: "1.0.0", reason: null },
    })),
    canaryTransaction: { observedHere: false, provenBy: "python -m model_serving_svc.serving_gate" },
  };
  return {
    kind: AUDIT_REPORT_KIND,
    environment: "production",
    observedAt: iso(),
    exitCode: 0,
    access: { mode: "workload-identity" },
    scope: { releaseKind, requiredPools: pools },
    expected: { sourceSha: candidateSha, repository, imageDigest: digest, blockers: [] },
    deployment: summarizeDeployment(deployment),
    productRoute: summarizeProductRoute(productDeployment, {
      manifestText: JSON.stringify(manifest), candidateSha, namespace: "aivo-prod", summarizeDeployment,
      components: JSON.parse(readFileSync(new URL("../../../ci/components.json", import.meta.url), "utf8")),
    }),
    endpoints: {
      health: summarizeResponse("health", 200, { status: "ok", registryConfigured: true, authMode: "identity", sharedState: { replicaLocal: false, killSwitchStoreStatus: "ok", replayStore: "registry" } }),
      readiness: summarizeResponse("readiness", 200, readiness),
      bindings: summarizeResponse("bindings", 200, bindings, { pools }),
      datasets: summarizeResponse("datasets", 200, { releases: [{ status: "released" }] }),
      dependencies: summarizeResponse("dependencies", 200, { kind: "aivo.model-serving.dependency-readiness/1", service: "model-serving-svc", status: "ready", checkedAt: iso(), checks: { registry: "ok", schema: "ok", sharedState: "ok" }, reasonCodes: [], correlationId: null }),
      servingGate: summarizeResponse("servingGate", 200, gate, { pools }),
    },
    blockers: [],
  };
}
