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
// first install carries.
//
// P01/P02 traffic activation: lifting the hold for a model (removing it from
// AIVO_MODEL_KILL_SWITCH) is refused unless scripts/ci/production-model-
// traffic.json carries a VALID committed reference for that model and digest —
// a passing serving-gate evidence run and a signed stage decision
// (scripts/ci/production-model-traffic.mjs). This suite runs in CI job
// model-program-integration, a required job of the P01 candidate-evidence
// policy, so a candidate that opens traffic without that evidence can never
// pass the pre-mutation verdict.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  DEPLOYMENT_STAGES,
  LEVER,
  REFERENCE_PATH,
  SERVING_GATE_EVIDENCE_KIND,
  STAGE_DECISION_KIND,
  TRAFFIC_STAGES,
  VALUES_PATH,
  committedTrafficProblems,
  envBlock as parseEnvBlock,
  heldModels,
  pythonPayloadDigest,
  routedModels,
  servingCeilings,
  trafficActivationProblems,
} from "../production-model-traffic.mjs";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const read = (rel) => readFileSync(new URL(`../../../${rel}`, import.meta.url), "utf8");
const components = JSON.parse(read("ci/components.json"));
const component = components.components.find((entry) => entry.name === "model-serving-svc");

/** Flat `KEY: "value"` pairs of a values file's top-level `env:` block. */
function envBlock(yaml) {
  const env = parseEnvBlock(yaml);
  assert.ok(env, "values file has a top-level env: block");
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

test("production registry egress is limited to the verified database host and port", () => {
  const values = read(VALUES_PATH);
  assert.match(values, /^\s{2}forbidIpBlockEgress: true$/m);
  assert.match(values, /^\s{4}externalDatabaseHost: "10\.0\.0\.1"$/m);
  assert.match(
    values,
    /^\s{6}AIVO_NETPOL_EXPECT_ALLOWED_IF_PRESENT: "10\.0\.0\.1:5432,/m,
  );
});

test("the first production install holds learner traffic behind the durable env lever (or a VALID committed activation opens it)", () => {
  const env = envBlock(read(VALUES_PATH));
  const held = heldModels(env);
  const routed = routedModels(env);
  assert.ok(routed.length >= 3, `runtime-routed models: ${routed}`);
  const activated = new Set(Object.keys(JSON.parse(read(REFERENCE_PATH)).activations ?? {}));
  for (const model of routed) {
    assert.ok(held.has(model) || activated.has(model), `${model} has a production runtime URL but no traffic hold (${LEVER}) and no committed activation`);
  }
  // ...and every committed activation (and every lifted hold) is VALID.
  assert.deepEqual(committedTrafficProblems(ROOT), []);
  // The hold never loosens the rest of the fail-closed posture.
  assert.equal(env.MODEL_SERVING_AUTH_MODE, "dual");
  assert.match(env.MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC ?? "", /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  assert.equal(env.MODEL_SERVING_GUARDRAILS, "strict");
  // ai-svc really does route to this gateway in production — which is why the hold exists.
  const aiSvc = envBlock(read("infra/helm/aivo-service/values-production-ai-svc.yaml"));
  assert.equal(aiSvc.AIVO_MODEL_GATEWAY_URL, "http://model-serving-svc.aivo-prod.svc.cluster.local:3000");
  for (const model of aiSvc.AIVO_SELF_HOSTED_MODELS.split(",").map((entry) => entry.trim())) {
    assert.ok(held.has(model) || activated.has(model), `ai-svc self-hosts ${model} but the gateway install neither holds nor (validly) activates it`);
  }
});

test("the lever this hold relies on is the gateway's durable, non-releasable one", () => {
  const killSwitch = read("services/model-serving-svc/src/model_serving_svc/kill_switch.py");
  assert.match(killSwitch, /def env_kill_switched\(\) -> frozenset\[str\]:\n {4}raw = os\.environ\.get\("AIVO_MODEL_KILL_SWITCH", ""\)/);
  const invoke = read("services/model-serving-svc/src/model_serving_svc/routes/invoke.py");
  // Each route consults the lever directly or on a worker thread
  // (run_in_threadpool(_kill_switch_block, model_id)); either way the block
  // itself reads the durable lever first.
  assert.equal((invoke.match(/_kill_switch_block(?:\(model_id\)|, model_id\))/g) ?? []).length, 2, "invoke + shadow-invoke consult the lever");
  assert.match(invoke, /def _kill_switch_block\(model_id: str\) -> str \| None:[\s\S]{0,2000}?kill_switch\.blocking_reason\(model_id\)/);
  assert.match(read("services/model-serving-svc/src/model_serving_svc/routes/shadow_evaluation.py"), /kill_switch\.blocking_reason\(model_id\)/);
  assert.match(read("services/model-serving-svc/src/model_serving_svc/routes/deployments.py"), /env lever \(`AIVO_MODEL_KILL_SWITCH`\) is not releasable here/);
});

test("dual-model preparation selects only the newer pools across deployment and certification, with traffic held", () => {
  const expected = {
    AIVO_SELF_HOSTED_MODELS: "aivo-tutor,aivo-reasoner",
    AIVO_SELF_HOSTED_DEFAULT_MODEL: "aivo-tutor",
    AIVO_FEATURE_DUAL_MODEL_ROUTING: "true",
    AIVO_DUAL_MODEL_ROLLOUT_STAGE: "internal_eval",
    AIVO_DUAL_MODEL_ROLLOUT_PERCENT: "0",
    AIVO_LESSON_GENERATION_MODEL_CHAIN: "aivo-tutor,aivo-reasoner",
    AIVO_AGENT_MODELS_DECISION: "aivo-tutor",
    AIVO_AGENT_MODELS_TEACH: "aivo-tutor",
    AIVO_AGENT_MODELS_PLAN: "aivo-reasoner",
  };
  for (const environment of ["production", "staging"]) {
    const ai = envBlock(read(`infra/helm/aivo-service/values-${environment}-ai-svc.yaml`));
    const gateway = envBlock(read(`infra/helm/aivo-service/values-${environment}-model-serving-svc.yaml`));
    for (const [key, value] of Object.entries(expected)) {
      assert.equal(ai[key], value, `${environment}:${key}`);
    }
    // Staging may lift aivo-tutor alone for the supervised synthetic
    // qualification lane; ai-svc above stays internal_eval at 0%, and the
    // signed serving ceiling still refuses every non-synthetic request.
    const liftable = environment === "staging" ? new Set(["aivo-tutor"]) : new Set();
    for (const model of ["aivo-educore", "aivo-tutor", "aivo-reasoner"]) {
      if (liftable.has(model)) continue;
      assert.ok(heldModels(gateway).has(model), `${environment} must hold ${model}`);
    }
  }
  const certification = read(".github/workflows/agent-certification.yml");
  const validatedInputs = {
    AIVO_SELF_HOSTED_MODELS: '"${AIVO_SELF_HOSTED_MODELS}"',
    AIVO_SELF_HOSTED_DEFAULT_MODEL: '"${AIVO_SELF_HOSTED_DEFAULT_MODEL}"',
    AIVO_AGENT_MODELS_DECISION: '"${AIVO_SELF_HOSTED_DEFAULT_MODEL}"',
  };
  assert.ok(certification.includes(
    '[[ "$AIVO_SELF_HOSTED_DEFAULT_MODEL" == aivo-tutor && "$AIVO_SELF_HOSTED_MODELS" == aivo-tutor,aivo-reasoner,aivo-tts ]] ||',
  ), "certification validates the exact dual-model inputs before startup");
  for (const [key, value] of Object.entries(expected)) {
    assert.ok(certification.includes(`-e ${key}=${validatedInputs[key] ?? value} \\\n`), `certification:${key}`);
  }
});

// ── traffic activation: lifting the lever needs committed, valid evidence ──────

describe("traffic activation: a model leaves AIVO_MODEL_KILL_SWITCH only with a committed serving-gate GO + signed stage decision for its digest", () => {
  const DIGEST = `sha256:${"d".repeat(64)}`;
  const OTHER = `sha256:${"e".repeat(64)}`;
  const VALUES = read(VALUES_PATH);
  const AI_SVC = read("infra/helm/aivo-service/values-production-ai-svc.yaml");
  const SIGNING = JSON.parse(read("ml/approvals/signing-policy.json"));
  const CEILINGS = servingCeilings(read("services/model-serving-svc/src/model_serving_svc/serving_ceiling.py"));
  const ACTIVE = SIGNING.keyrings["training-receipt"].activeVersion;
  const WF = ".github/workflows/model-serving-gate.yml";
  const EVIDENCE = "docs/release/model-traffic/aivo-educore/serving-gate-evidence.json";
  const DECISION = "ml/approvals/aivo-educore/traffic-canary.json";
  const sha256 = (text) => createHash("sha256").update(text).digest("hex");
  const lifted = (models) => VALUES.replace(/AIVO_MODEL_KILL_SWITCH: "[^"]*"/, `AIVO_MODEL_KILL_SWITCH: "${models}"`);

  const evidenceDoc = (over = {}) => ({
    kind: SERVING_GATE_EVIDENCE_KIND,
    observedAt: "2026-09-24T01:00:00Z",
    requiredPools: ["aivo-educore"],
    decision: "GO",
    reasonCodes: [],
    readiness: { httpStatus: 200, status: "ready", reasonCodes: [] },
    pools: [{ modelId: "aivo-educore", decision: "PASS", deploymentId: "dep-1", artifactDigest: DIGEST, modelVersion: "1.0.0", stage: "canary", runtimeIdentity: "accepted", killSwitch: "clear", reasonCodes: [] }],
    transactions: [{ modelId: "aivo-educore", httpStatus: 200, deploymentId: "dep-1", artifactDigest: DIGEST, runtimeArtifactDigest: DIGEST, modelVersion: "1.0.0", stage: "canary", lane: "traffic", identityVerified: true, latencyMs: 120, guardrailReceipt: true, outputReturned: true }],
    identities: { read: "model-serving:read", invoke: "model-serving:invoke" },
    ...over,
  });
  const decisionRecord = (evidenceSha, over = {}, sigOver = {}) => {
    const payload = { kind: STAGE_DECISION_KIND, modelId: "aivo-educore", artifactDigest: DIGEST, stage: "canary", environment: "production", servingGateEvidenceSha256: evidenceSha, decidedAt: "2026-09-24T02:00:00Z", reviewer: "release@example.test", rationale: "Canary traffic for the serving-gate-proven digest.", ...over };
    const payloadSha256 = pythonPayloadDigest(JSON.stringify(payload));
    return { ...payload, signature: { alg: "hmac-sha256", keyVersion: ACTIVE, signer: "release@example.test", signedAt: "2026-09-24T02:01:00Z", payloadSha256, signature: "f".repeat(64), ...sigOver } };
  };
  const WORKFLOW_TEXT = [
    "name: model-serving-gate",
    "on: { workflow_dispatch: {} }",
    "jobs:",
    "  gate:",
    "    runs-on: ubuntu-latest",
    "    steps:",
    "      - run: python -m model_serving_svc.serving_gate --pools aivo-educore --out serving-gate-evidence.json",
    "      - uses: actions/upload-artifact@v4",
    "        with:",
    "          name: serving-gate-evidence-${{ github.run_id }}",
    "          path: serving-gate-evidence.json",
    "",
  ].join("\n");

  /** A complete, consistent activation of aivo-educore; `mutate` edits the pieces. */
  function scenario(mutate = () => {}) {
    const s = { values: lifted("aivo-tutor,aivo-reasoner"), evidence: evidenceDoc(), workflow: WORKFLOW_TEXT, files: new Map() };
    s.evidenceText = `${JSON.stringify(s.evidence, null, 2)}\n`;
    s.decision = decisionRecord(sha256(s.evidenceText));
    s.activation = {
      artifactDigest: DIGEST,
      ticket: "CHG-2026-0924-educore-canary",
      servingGate: { workflowPath: WF, runId: 4242424242, artifact: "serving-gate-evidence-4242424242", environment: "staging", evidence: EVIDENCE, evidenceSha256: sha256(s.evidenceText) },
      stageDecision: { path: DECISION, payloadSha256: s.decision.signature.payloadSha256 },
    };
    s.reference = { schema: "aivo.production-model-traffic/v1", valuesFile: VALUES_PATH, lever: LEVER, activations: { "aivo-educore": s.activation } };
    mutate(s);
    s.files.set(WF, s.workflow);
    s.files.set(EVIDENCE, s.evidenceText);
    s.files.set(DECISION, `${JSON.stringify(s.decision, null, 2)}\n`);
    return trafficActivationProblems({
      values: s.values,
      aiSvcValues: AI_SVC,
      reference: s.reference,
      readFile: (p) => s.files.get(p),
      fileExists: (p) => s.files.has(p),
      signingPolicy: SIGNING,
      ceilings: CEILINGS,
    });
  }
  const refused = (name, mutate, re) => {
    const problems = scenario(mutate);
    assert.ok(problems.length > 0, `${name} must be refused`);
    if (re) assert.match(problems.join("\n"), re, name);
  };
  // Re-seal after editing the evidence, so ONLY the content rule under test fails.
  const reseal = (s) => {
    s.evidenceText = `${JSON.stringify(s.evidence, null, 2)}\n`;
    s.activation.servingGate.evidenceSha256 = sha256(s.evidenceText);
    s.decision = decisionRecord(sha256(s.evidenceText));
    s.activation.stageDecision.payloadSha256 = s.decision.signature.payloadSha256;
  };
  const redecide = (s, over, sigOver) => {
    s.decision = decisionRecord(s.activation.servingGate.evidenceSha256, over, sigOver);
    s.activation.stageDecision.payloadSha256 = s.decision.signature.payloadSha256;
  };

  test("the pinned vocabularies are the gateway's own (serving gate kind, stage ladder, ceilings, payload digest)", () => {
    const gate = read("services/model-serving-svc/src/model_serving_svc/serving_gate.py");
    assert.ok(gate.includes(`EVIDENCE_KIND = "${SERVING_GATE_EVIDENCE_KIND}"`));
    const contracts = read("services/model-serving-svc/src/model_serving_svc/contracts.py");
    assert.ok(contracts.includes(`DEPLOYMENT_STAGES = (${DEPLOYMENT_STAGES.map((x) => `"${x}"`).join(", ")})`));
    assert.ok(contracts.includes(`TRAFFIC_STAGES = (${TRAFFIC_STAGES.map((x) => `"${x}"`).join(", ")})`));
    // The fields the evidence rules read are the ones serving_gate.py writes.
    for (const key of ["requiredPools", "transactions", "runtimeIdentity", "killSwitch", "artifactDigest", "runtimeArtifactDigest", "identityVerified", "lane", "guardrailReceipt", "outputReturned", "deploymentId"]) assert.ok(gate.includes(`"${key}"`), key);
    assert.equal(CEILINGS.get("aivo-tutor"), "shadow");
    assert.equal(CEILINGS.get("aivo-reasoner"), "shadow");
    // The digest is the Python signer's (receipts.payload_digest): it reproduces a real signed pin.
    const pinned = read("services/model-serving-svc/src/model_serving_svc/serving_ceiling.py").match(/"(ml\/approvals\/qwen3\.8-27b\/04-release\.json)",\s*"(sha256:[0-9a-f]{64})"/);
    assert.ok(pinned, "serving_ceiling.py pins the reasoner release rung");
    assert.equal(pythonPayloadDigest(read(pinned[1])), pinned[2]);
  });

  test("the committed reference activates nothing today: every routed model stays held", () => {
    const reference = JSON.parse(read(REFERENCE_PATH));
    assert.deepEqual(reference.activations, {});
    const env = envBlock(VALUES);
    for (const model of routedModels(env)) assert.ok(heldModels(env).has(model), model);
  });

  test("accepted: the lever lifted for one model with a complete, consistent activation", () => {
    assert.deepEqual(scenario(), []);
  });

  test("refused: lifting the lever without a committed activation (one model, the whole list, or the key itself)", () => {
    const noActivation = (s) => (s.reference.activations = {});
    refused("aivo-educore lifted with no reference", noActivation, /aivo-educore is routed in production but neither held by AIVO_MODEL_KILL_SWITCH nor activated/);
    const all = scenario((s) => {
      noActivation(s);
      s.values = lifted("");
    }).join("\n");
    for (const model of ["aivo-educore", "aivo-tutor", "aivo-reasoner"]) assert.match(all, new RegExp(`${model} is routed in production but neither held`));
    const removed = scenario((s) => {
      noActivation(s);
      s.values = VALUES.replace(/\n {2}AIVO_MODEL_KILL_SWITCH: "[^"]*"/, "");
    });
    assert.ok(removed.length >= 3, "deleting the lever key opens every routed model");
  });

  test("refused: serving-gate evidence that is not a GO for this model and digest", () => {
    refused("a HOLD gate", (s) => { s.evidence.decision = "HOLD"; s.evidence.reasonCodes = ["serving-pool-hold"]; reseal(s); }, /decision HOLD, not GO/);
    refused("another digest", (s) => { s.evidence.pools[0].artifactDigest = OTHER; s.evidence.transactions[0].artifactDigest = OTHER; s.evidence.transactions[0].runtimeArtifactDigest = OTHER; reseal(s); }, /serves sha256:e+, not sha256:d+/);
    refused("another model", (s) => { s.evidence.requiredPools = ["aivo-tutor"]; s.evidence.pools[0].modelId = "aivo-tutor"; s.evidence.transactions[0].modelId = "aivo-tutor"; reseal(s); }, /aivo-educore is not a required pool/);
    refused("runtime identity unverified", (s) => { s.evidence.pools[0].runtimeIdentity = "mismatch"; reseal(s); }, /runtime identity mismatch/);
    refused("the lever engaged when observed", (s) => { s.evidence.pools[0].killSwitch = "engaged"; reseal(s); }, /kill switch engaged/);
    refused("no canary", (s) => { s.evidence.transactions = []; reseal(s); }, /no synthetic canary transaction/);
    refused("an unverified canary", (s) => { s.evidence.transactions[0].identityVerified = false; reseal(s); }, /was not identity-verified/);
    refused("a canary off the traffic lane", (s) => { s.evidence.transactions[0].lane = "internal-eval"; reseal(s); }, /lane internal-eval, not traffic/);
    refused("a canary served by another runtime artifact", (s) => { s.evidence.transactions[0].runtimeArtifactDigest = OTHER; reseal(s); }, /runtime sha256:e+/);
    refused("a shadow binding", (s) => { s.evidence.pools[0].stage = "shadow"; s.evidence.transactions[0].stage = "shadow"; reseal(s); }, /stage shadow is not a traffic stage/);
  });

  test("refused: evidence that is not the named run's committed artifact bytes, or a run that is not a serving gate", () => {
    refused("evidence edited after pinning", (s) => (s.evidenceText = s.evidenceText.replace('"latencyMs": 120', '"latencyMs": 121')), /evidenceSha256 .* != sha256/);
    refused("evidence outside the evidence directory", (s) => (s.activation.servingGate.evidence = "tmp/serving-gate-evidence.json"), /committed evidence document under docs\/release\/model-traffic\//);
    refused("no run id", (s) => delete s.activation.servingGate.runId, /runId must be the numeric Actions run id/);
    refused("an unknown environment", (s) => (s.activation.servingGate.environment = "laptop"), /environment must be staging or production/);
    refused("a workflow that never runs the serving gate", (s) => (s.workflow = s.workflow.replace("python -m model_serving_svc.serving_gate", "echo pass")), /does not run the serving gate/);
    refused("an artifact the workflow never uploads", (s) => (s.activation.servingGate.artifact = "handmade-evidence"), /uploads no artifact named handmade-evidence/);
    refused("a workflow that does not exist", (s) => (s.activation.servingGate.workflowPath = ".github/workflows/invented.yml"), /invented\.yml does not exist/);
  });

  test("refused: a stage decision that is unsigned, edited, stale-keyed, for another model/digest/stage, or above the signed ceiling", () => {
    refused("no stage decision", (s) => delete s.activation.stageDecision, /must name the signed stage decision/);
    refused("unsigned", (s) => delete s.decision.signature, /is unsigned/);
    refused("edited after signing", (s) => (s.decision.stage = "production"), /was edited after signing/);
    refused("reference pins another payload", (s) => (s.activation.stageDecision.payloadSha256 = `sha256:${"0".repeat(64)}`), /does not pin the record's signed payload/);
    refused("signed under a verify-only key version", (s) => redecide(s, {}, { keyVersion: 3 }), /not the training-receipt keyring's active version/);
    refused("another model", (s) => redecide(s, { modelId: "aivo-tutor" }), /is for model aivo-tutor, not aivo-educore/);
    refused("another digest", (s) => redecide(s, { artifactDigest: OTHER }), /is for digest sha256:e+/);
    refused("a stage the gate did not prove", (s) => redecide(s, { stage: "production" }), /authorizes production but the serving gate proved canary/);
    refused("a decision that reviewed other evidence", (s) => redecide(s, { servingGateEvidenceSha256: "1".repeat(64) }), /did not review this serving-gate evidence/);
    refused("a staging-environment decision", (s) => redecide(s, { environment: "staging" }), /environment staging, not production/);
    refused("a reviewer who is not the signer", (s) => redecide(s, { reviewer: "someone-else@example.test" }), /is not its signer/);
    refused("a decision outside ml/approvals", (s) => (s.activation.stageDecision.path = "docs/decision.json"), /signed record under ml\/approvals\//);
    // aivo-tutor's signed ceiling is shadow: an otherwise complete canary activation of it is still refused.
    const tutor = scenario((s) => {
      s.values = lifted("aivo-educore,aivo-reasoner");
      for (const x of [s.evidence.pools[0], s.evidence.transactions[0]]) x.modelId = "aivo-tutor";
      s.evidence.requiredPools = ["aivo-tutor"];
      reseal(s);
      redecide(s, { modelId: "aivo-tutor" });
      s.reference.activations = { "aivo-tutor": s.activation };
    }).join("\n");
    assert.match(tutor, /stage canary is above aivo-tutor's signed serving ceiling shadow/);
  });

  test("refused: an activation for a model production does not route, or a malformed reference", () => {
    refused("an unrouted model", (s) => (s.reference.activations = { "aivo-vision": s.activation, "aivo-educore": s.activation }), /activates aivo-vision, which production does not route/);
    refused("a reference for another lever", (s) => (s.reference.lever = "AIVO_SOMETHING_ELSE"), /must govern AIVO_MODEL_KILL_SWITCH/);
    refused("no ticket", (s) => delete s.activation.ticket, /ticket must name the reviewed traffic-activation change/);
    assert.match(trafficActivationProblems({ values: VALUES, aiSvcValues: AI_SVC, reference: null, readFile: () => null, fileExists: () => false, signingPolicy: SIGNING, ceilings: CEILINGS }).join(), /must be a aivo\.production-model-traffic\/v1 document/);
  });
});

// --- Secret scope: the gateway receives only what it reads --------------------
// Deploy — Production run 42948332090 failed the gateway's first install on
// `secret "model-serving-svc-external" not found`. Two values defects sat
// behind that Secret: production never projected the per-pool balancer hop
// tokens (staging did), and the release's ExternalSecret carried every
// fleet-wide credential — where ONE unresolvable remoteRef is enough for ESO
// to refuse the whole sync. These tests replicate the chart's own render
// rules (templates/externalsecret.yaml) on the committed values, so the
// contract is checked without a cluster or a helm binary.
describe("gateway secret scope (both environments)", () => {
  const GATEWAY_FLEET_KEYS = ["DATABASE_URL", "INTERNAL_SERVICE_KEY", "INTERNAL_SERVICE_TOKEN"];
  const POOL_TOKENS = {
    AIVO_MODEL_RUNTIME_AIVO_TUTOR_TOKEN: "AIVO_BALANCER_INBOUND_TOKEN_TUTOR",
    AIVO_MODEL_RUNTIME_AIVO_REASONER_TOKEN: "AIVO_BALANCER_INBOUND_TOKEN_REASONER",
  };
  const VAULT_DOC = { production: "aivo-prod/model-plane", staging: "aivo-staging/model-plane" };

  /** The top-level `externalSecrets:` block of a values file (last one wins, as Helm merges). */
  function externalSecretsBlock(yaml) {
    const blocks = [...yaml.matchAll(/^externalSecrets:\n((?:(?:[ \t]+.*|[ \t]*#.*|)\n)*)/gm)].map((m) => m[1]);
    assert.ok(blocks.length > 0, "values file has a top-level externalSecrets: block");
    return blocks.join("\n");
  }
  /** `- secretKey: NAME` entries under `<list>:` inside the block. */
  function listUnder(block, key) {
    const m = new RegExp(`^  ${key}:\\n((?:(?:    .*|[ \\t]*#.*|)\\n)*)`, "m").exec(block);
    return m ? m[1] : "";
  }
  const secretKeys = (text) => [...text.matchAll(/^\s*- secretKey:\s*([A-Z0-9_]+)\s*$/gm)].map((m) => m[1]);

  for (const environment of ["production", "staging"]) {
    const fleet = secretKeys(listUnder(externalSecretsBlock(read(`infra/helm/aivo-service/values-${environment}.yaml`)), "data"));
    const own = externalSecretsBlock(read(`infra/helm/aivo-service/values-${environment}-model-serving-svc.yaml`));
    const exclude = [...listUnder(own, "excludeKeys").matchAll(/^\s*-\s*([A-Z0-9_]+)\s*$/gm)].map((m) => m[1]);
    const extraText = listUnder(own, "extraData");
    const extra = secretKeys(extraText);

    test(`${environment}: the fleet list was read (guards the parser itself)`, () => {
      assert.ok(fleet.length >= 30, `fleet keys parsed: ${fleet.length}`);
      for (const key of GATEWAY_FLEET_KEYS) assert.ok(fleet.includes(key), `${key} is a fleet credential`);
    });

    test(`${environment}: every exclusion names a real fleet key (the chart fails the render otherwise) and none is listed twice`, () => {
      assert.deepEqual(exclude.filter((key) => !fleet.includes(key)), []);
      assert.equal(new Set(exclude).size, exclude.length);
    });

    test(`${environment}: the gateway is projected exactly the fleet credentials it reads — a NEW fleet key must be decided here, never inherited`, () => {
      const projected = fleet.filter((key) => !exclude.includes(key)).sort();
      assert.deepEqual(projected, [...GATEWAY_FLEET_KEYS].sort(),
        "add the new fleet key to externalSecrets.excludeKeys in the gateway values file, or to GATEWAY_FLEET_KEYS here with the source line that reads it");
      // The self-hosted inference boundary never holds a hosted-provider key.
      for (const key of ["ANTHROPIC_API_KEY", "OPENAI_API_KEY"]) {
        if (fleet.includes(key)) assert.ok(exclude.includes(key), `${key} must be excluded from the gateway`);
      }
    });

    test(`${environment}: each pool's hop token comes from that pool's own balancer inbound token, in this environment's model-plane document`, () => {
      assert.deepEqual([...extra].sort(), Object.keys(POOL_TOKENS).sort());
      // extraData may not shadow a fleet key (the chart fails the render).
      assert.deepEqual(extra.filter((key) => fleet.includes(key)), []);
      for (const [secretKey, property] of Object.entries(POOL_TOKENS)) {
        const entry = new RegExp(`- secretKey: ${secretKey}\\n\\s+remoteRef: \\{ key: ([^,]+), property: ([A-Z0-9_]+) \\}`).exec(extraText);
        assert.ok(entry, `${secretKey} is projected`);
        assert.equal(entry[1].trim(), VAULT_DOC[environment]);
        assert.equal(entry[2], property);
      }
      // Never the replica (upstream) or admin (drain) tokens, and never one token for both pools.
      assert.doesNotMatch(extraText, /UPSTREAM_TOKEN|ADMIN_TOKEN/);
      assert.equal(new Set(Object.values(POOL_TOKENS)).size, 2);
    });
  }

  test("the hop-token properties are the ones the production balancers themselves read", () => {
    const balancers = read("infra/runpod/balancer/k8s-dual-model.yaml");
    for (const property of Object.values(POOL_TOKENS)) {
      assert.match(balancers, new RegExp(`- secretKey: AIVO_BALANCER_INBOUND_TOKEN\\n\\s+remoteRef:\\n\\s+key: aivo-prod/model-plane\\n\\s+property: ${property}\\b`));
    }
  });

  test("the component declares the credentials it cannot run without, and both environments project them", () => {
    assert.deepEqual(component.requiredSecretKeys, ["DATABASE_URL", ...Object.keys(POOL_TOKENS)]);
    for (const environment of ["production", "staging"]) {
      const fleet = secretKeys(listUnder(externalSecretsBlock(read(`infra/helm/aivo-service/values-${environment}.yaml`)), "data"));
      const own = externalSecretsBlock(read(`infra/helm/aivo-service/values-${environment}-model-serving-svc.yaml`));
      const exclude = [...listUnder(own, "excludeKeys").matchAll(/^\s*-\s*([A-Z0-9_]+)\s*$/gm)].map((m) => m[1]);
      const projected = new Set([...fleet.filter((key) => !exclude.includes(key)), ...secretKeys(listUnder(own, "extraData"))]);
      for (const key of component.requiredSecretKeys) assert.ok(projected.has(key), `${environment}: ${key} is required but not projected`);
    }
  });

  test("the gateway source reads no fleet credential beyond the three it is projected", () => {
    const fleet = new Set(["production", "staging"].flatMap((environment) =>
      secretKeys(listUnder(externalSecretsBlock(read(`infra/helm/aivo-service/values-${environment}.yaml`)), "data"))));
    const src = new URL("../../../services/model-serving-svc/src/model_serving_svc/", import.meta.url);
    const source = readdirSync(src, { recursive: true })
      .filter((file) => String(file).endsWith(".py"))
      .map((file) => readFileSync(new URL(String(file), src), "utf8"))
      .join("\n");
    const read_ = [...fleet].filter((key) => new RegExp(`\\b${key}\\b`).test(source)).sort();
    assert.deepEqual(read_, [...GATEWAY_FLEET_KEYS].sort());
  });
});
