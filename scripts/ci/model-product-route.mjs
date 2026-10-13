const TRUTHY = new Set(["1", "true", "on", "yes"]);
const OFF = new Set(["off", "false", "0"]);
const DIGEST = /^sha256:[0-9a-f]{64}$/;
const CONTROLS = {
  AIVO_FEATURE_DUAL_MODEL_ROUTING: "false",
  AIVO_KILL_DUAL_MODEL_ROUTING: "false",
  AIVO_DUAL_MODEL_ROLLOUT_STAGE: "disabled",
  AIVO_DUAL_MODEL_DEFAULT_MODEL_ID: "aivo-tutor",
  AIVO_SELF_HOSTED_FIRST: "on",
  AIVO_SELF_HOSTED_MODELS: "",
  AIVO_SELF_HOSTED_DEFAULT_MODEL: "",
  AIVO_MODEL_GATEWAY_URL: "",
  AIVO_SELF_HOSTED_ROLLOUT_PERCENT: "100",
  AIVO_SELF_HOSTED_ROLLOUT_PERCENT_AIVO_TUTOR: "",
  AIVO_SELF_HOSTED_TENANTS: "*",
  AIVO_SELF_HOSTED_TENANTS_AIVO_TUTOR: "",
};

// An envFrom/valueFrom control is not an observed value. Do not read Secrets
// or guess defaults for it; require an explicit literal in the audited pod spec.
export function summarizeProductRoute(deployment, { manifestText, candidateSha, components, namespace, summarizeDeployment }) {
  const pod = deployment?.spec?.template?.spec;
  const container = pod?.containers?.find((c) => c.name === "ai-svc");
  const values = {};
  const unresolved = [];
  for (const [key, fallback] of Object.entries(CONTROLS)) {
    const entries = (container?.env ?? []).filter((e) => e.name === key);
    const entry = entries[0];
    if (entries.length > 1 || entry?.valueFrom || (entry && typeof entry.value !== "string")
      || (!entry && container?.envFrom?.length)) {
      unresolved.push(key);
    }
    values[key] = typeof entry?.value === "string" ? entry.value.trim() : fallback;
  }
  let manifest;
  try { manifest = JSON.parse(manifestText); } catch { manifest = null; }
  const expected = manifest?.images?.["ai-svc"];
  const component = components?.components?.find((c) => c.name === "ai-svc");
  const repository = component?.image && components?.imagePrefix ? `${components.imagePrefix}/${component.image}` : null;
  const expectedDigest = DIGEST.test(expected?.digest ?? "") && expected.digest !== `sha256:${"0".repeat(64)}` ? expected.digest : null;
  const modelList = values.AIVO_SELF_HOSTED_MODELS.split(",").map((m) => m.trim());
  const percent = values.AIVO_SELF_HOSTED_ROLLOUT_PERCENT_AIVO_TUTOR || values.AIVO_SELF_HOSTED_ROLLOUT_PERCENT;
  const tenants = values.AIVO_SELF_HOSTED_TENANTS_AIVO_TUTOR || values.AIVO_SELF_HOSTED_TENANTS || "*";
  const gateway = `http://model-serving-svc.${namespace}.svc.cluster.local:3000`;
  return {
    observation: container ? "OBSERVED" : "UNOBSERVED",
    proof: "deployment-config-only",
    conditionsReady: ["Available", "Progressing"].every((type) =>
      deployment?.status?.conditions?.some((c) => c.type === type && c.status === "True")),
    deployment: summarizeDeployment(deployment),
    imageMatchesCandidate: Boolean(manifest?.schemaVersion === 1 && /^[0-9a-f]{40}$/.test(candidateSha ?? "") && manifest?.commit === candidateSha
      && expectedDigest && repository && expected?.repository === repository && expected?.tag === `sha-${candidateSha}`
      && container?.image === `${expected.repository}@${expectedDigest}`),
    expectedImageDigest: expectedDigest,
    unresolvedControls: unresolved,
    dualRoutingEnabled: TRUTHY.has(values.AIVO_FEATURE_DUAL_MODEL_ROUTING.toLowerCase()),
    routingKillSwitchClear: !TRUTHY.has(values.AIVO_KILL_DUAL_MODEL_ROUTING.toLowerCase()),
    allLearnersRouted: values.AIVO_DUAL_MODEL_ROLLOUT_STAGE.toLowerCase() === "ga",
    defaultPoolMatches: values.AIVO_DUAL_MODEL_DEFAULT_MODEL_ID === "aivo-tutor",
    selfHostedEnabled: !OFF.has(values.AIVO_SELF_HOSTED_FIRST.toLowerCase()),
    tutorSelected: modelList.includes("aivo-tutor") || values.AIVO_SELF_HOSTED_DEFAULT_MODEL === "aivo-tutor",
    gatewayMatches: values.AIVO_MODEL_GATEWAY_URL === gateway,
    cohortUnrestricted: /^\d+$/.test(percent) && Number(percent) >= 100 && tenants === "*",
  };
}

export function evaluateProductRoute(route) {
  if (route?.observation !== "OBSERVED") return ["product-route-unobserved"];
  const blockers = [];
  const d = route.deployment;
  const n = d?.desiredReplicas;
  if (!Number.isSafeInteger(n) || n < 1 || d.readyReplicas !== n || d.availableReplicas !== n
    || d.updatedReplicas !== n || d.totalReplicas !== n || d.unavailableReplicas !== 0
    || !Number.isSafeInteger(d.generation) || !Number.isSafeInteger(d.observedGeneration)
    || d.observedGeneration < d.generation || d.progressDeadlineExceeded !== false || d.replicaFailure !== false
    || route.conditionsReady !== true) {
    blockers.push("product-route-rollout-incomplete");
  }
  if (!Array.isArray(route.unresolvedControls) || route.unresolvedControls.length) blockers.push("product-route-config-unresolved");
  for (const key of ["imageMatchesCandidate", "dualRoutingEnabled", "routingKillSwitchClear", "allLearnersRouted",
    "defaultPoolMatches", "selfHostedEnabled", "tutorSelected", "gatewayMatches", "cohortUnrestricted"]) {
    if (route[key] !== true) blockers.push(`product-route-not-qualified:${key}`);
  }
  return blockers;
}
