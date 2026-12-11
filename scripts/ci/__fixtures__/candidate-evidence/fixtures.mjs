// Fixture builders for the P01 candidate-evidence verifier tests. Every run,
// job and artifact mirrors the Actions REST API shape the fetch layer
// normalizes (observed on the real repository: run path/workflow_id,
// jobs?filter=latest names such as "deploy-backend / deploy", artifact
// digest == sha256 of the downloaded zip).

import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { COMBINED_SCHEMA, loadManifest as loadDbManifest } from "../../db-certification.mjs";
import { TEST_PLAN_SCHEMA, testPlanDigest } from "../../../../apps/mobile/scripts/e2e-test-plan.mjs";
import {
  CANDIDATE_ATTESTATION_SCHEMA,
  DECISION,
  DEPLOY_REPORT_SCHEMA,
  EVALUATOR_MODES,
  MODEL_AUDIT_KIND,
  SNAPSHOT_SCHEMA,
  VERDICT_SCHEMA,
  requiredEvidence,
  resolveScope,
  sealVerdict,
  sha256Hex,
} from "../../candidate-evidence-core.mjs";
import { SERVING_GATE_EVIDENCE_KIND } from "../../model-production-readiness.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(__dirname, "..", "..", "..", "..");
export const POLICY_PATH = join(REPO_ROOT, "scripts", "ci", "candidate-evidence-policy.json");
export const POLICY_BYTES = readFileSync(POLICY_PATH);
export const POLICY_SHA = sha256Hex(POLICY_BYTES);
export const policy = () => JSON.parse(POLICY_BYTES.toString("utf8"));
/** The committed release scope file (production-release-scope.json) — its model block is the release's model scope. */
export const SCOPE_PATH = join(REPO_ROOT, "scripts", "ci", "production-release-scope.json");
// Fixtures model a FULL release: a live not-applicable waiver in the committed
// file (an ops decision) must not change unrelated scenarios.
export const committedScopeFile = () => ({ ...JSON.parse(readFileSync(SCOPE_PATH, "utf8")), notApplicable: {} });
export const committedModel = () => committedScopeFile().model;

export const SHA = "3f2a9c1d".repeat(5);
export const OTHER_SHA = "0bad0bad".repeat(5);
export const NOW = Date.parse("2026-09-23T12:00:00Z");
export const CURRENT_RUN = { id: 900000001, attempt: 1 };
export const HMAC_KEY = "unit-test-signing-key-not-a-secret";
export const REPO = "artpromedia/aivo_learning";

/** The trusted ONLINE evaluator of a phase (what GitHub Actions reports). */
export function evaluatorFor(phase, runId = CURRENT_RUN.id, { mode = EVALUATOR_MODES.ONLINE, ref = "refs/heads/main" } = {}) {
  const path = policy().phases[phase]?.evaluatorWorkflow?.path ?? ".github/workflows/unknown.yml";
  return { mode, repository: REPO, workflowRef: `${REPO}/${path}@${ref}`, runId: String(runId), runAttempt: "1", job: policy().phases[phase]?.verdictArtifact?.producerJob ?? null };
}

export const iso = (hoursAgo) => new Date(NOW - hoursAgo * 3_600_000).toISOString();
const digest = (seed) => `sha256:${sha256Hex(seed)}`;
export const IMAGES = {
  web: `ghcr.io/artpromedia/aivo-web-learner@${digest("web")}`,
  help: `ghcr.io/artpromedia/aivo-help-center@${digest("help")}`,
  shop: `ghcr.io/artpromedia/aivo-shop@${digest("shop")}`,
  admin: `ghcr.io/artpromedia/aivo-web-platform-admin@${digest("admin")}`,
};
export const BUILD_RUN_ID = 700000001;

export function releaseManifest({ commit = SHA, runId = BUILD_RUN_ID, webDigest = digest("web") } = {}) {
  const img = (repository, d, kind) => ({ repository, tag: `sha-${commit}`, digest: d, kind });
  return {
    schemaVersion: 1,
    commit,
    ref: "refs/heads/main",
    runId: String(runId),
    registry: "ghcr.io",
    builtAt: iso(30),
    images: {
      "web-learner": img("ghcr.io/artpromedia/aivo-web-learner", webDigest, "webapp"),
      "web-help-center": img("ghcr.io/artpromedia/aivo-help-center", digest("help"), "webapp"),
      "web-shop": img("ghcr.io/artpromedia/aivo-shop", digest("shop"), "webapp"),
      "web-platform-admin": img("ghcr.io/artpromedia/aivo-web-platform-admin", digest("admin"), "webapp"),
      "ai-svc": img("ghcr.io/artpromedia/aivo-ai-svc", digest("ai"), "python-service"),
      "model-serving-svc": img("ghcr.io/artpromedia/aivo-model-serving-svc", digest("model"), "python-service"),
    },
    opsImages: { "backup-dr": { repository: "ghcr.io/artpromedia/aivo-backup-dr", tag: `sha-${commit}`, digest: digest("bdr"), kind: "ops-image" } },
  };
}

export const manifestBytes = (doc) => Buffer.from(`${JSON.stringify(doc, null, 2)}\n`);

export function candidate({ doc = releaseManifest(), images = Object.values(IMAGES) } = {}) {
  const bytes = manifestBytes(doc);
  return { sha: SHA, manifest: { sha256: sha256Hex(bytes), doc }, images };
}

export const DB_CERT = (() => {
  const { manifest, sha256 } = loadDbManifest(join(REPO_ROOT, "scripts", "ci", "db-certification-manifest.json"));
  return { manifest, sha256 };
})();

/**
 * A combined P07 attestation shaped like db-certification.mjs
 * combineAttestations (per-service totals, per-suite verdict + counts, the
 * acceptance groups), built from `manifest` (default: the committed one — so
 * it stays valid whatever services/suites the manifest names).
 */
export function dbAttestation({ sha = SHA, skipped = 0, verdict = "PASS", drop = null, manifest = DB_CERT.manifest, manifestSha = DB_CERT.sha256 } = {}) {
  return {
    schema: COMBINED_SCHEMA,
    artifact: "db-certification-attestation",
    verdict,
    subject: { sha },
    manifest: { sha256: manifestSha },
    schemaRevision: { latestMigration: "0300_fixture" },
    totals: { executed: 534, passed: 534, failed: 0, skipped, todo: 0 },
    services: manifest.services
      .filter((svc) => svc.id !== drop)
      .map((svc) => ({
        service: svc.id,
        verdict,
        totals: { executed: 100, passed: 100, failed: 0, skipped, todo: 0 },
        suites: svc.suites.map((s) => {
          const n = Math.max(1, s.minCases ?? 1);
          return { file: s.file, minCases: s.minCases, verdict, counts: { cases: n, passed: n, failed: 0, skipped, todo: 0, executed: n } };
        }),
        acceptance: Object.entries(svc.acceptance ?? {}).map(([name, files]) => ({ name, suites: files, executedCases: files.length, verdict })),
      })),
  };
}

/**
 * A device certification manifest as scripts/ci/generate-e2e-certification.mjs
 * writes it, including the release binding the P01 validator requires: the
 * executed test plan (record + recomputable digest, its lane listing exactly
 * the certified flows) and seed-preflight's served-service SHAs.
 * `planSha` / `servedSha` / `binding: false` build the adverse variants.
 */
export function e2eCert(platform, { sha = SHA, suite = "full", complete = true, binding = true, planSha = sha, servedSha = sha } = {}) {
  const doc = {
    e2eCertificationVersion: 1,
    platform,
    suite,
    sha,
    complete,
    runId: "fixture",
    artifact: { sha256: sha256Hex(`${platform}-binary`) },
    journeyCoverage: { "learner-lesson-complete": "passed" },
    flows: [{ flow: "learner-lesson-complete.yaml", status: complete ? "passed" : "failed" }],
    counts: { planned: 1, passed: complete ? 1 : 0, failed: complete ? 0 : 1, notExecuted: 0, missing: 0 },
    testPlan: null,
    servedRelease: null,
  };
  return binding ? Object.assign(doc, releaseBinding(doc, { planSha, servedSha })) : doc;
}

/**
 * The release binding generate-e2e-certification.mjs records for `doc`
 * (a certification manifest): a test-plan record whose sharded lane lists
 * exactly the manifest's flows, made for `planSha`, with its digest; and a
 * served-release record in which every fixture surface served `servedSha`.
 */
export function releaseBinding(doc, { planSha = doc.sha, servedSha = doc.sha } = {}) {
  const record = {
    schema: TEST_PLAN_SCHEMA,
    releaseSha: planSha,
    event: "schedule",
    suite: doc.suite,
    platform: "both",
    shards: { [doc.platform]: [{ id: 1, flows: doc.flows.map((f) => f.flow).join(" ") }] },
    deviceMatrix: { enabled: false, android: [], ios: [] },
    timingBaselineSha256: sha256Hex("fixture timing baseline"),
    journeyGroupsSha256: sha256Hex("fixture journey groups"),
  };
  return {
    testPlan: { schema: TEST_PLAN_SCHEMA, digest: testPlanDigest(record), lane: doc.platform, record },
    servedRelease: {
      schema: "aivo.staging-release-verify/v1",
      mode: "strict",
      expectedSha: doc.sha,
      verified: servedSha === doc.sha,
      observedAt: new Date(NOW - 3_600_000).toISOString(),
      surfaces: ["web", "identity-svc", "family-svc", "tutor-svc", "learning-svc"].map((name) => ({ name, status: 200, sha: servedSha })),
    },
  };
}

export function deployReport({ held = [], ok = true, manifestSha = candidate().manifest.sha256, dryRun = false } = {}) {
  return {
    schema: DEPLOY_REPORT_SCHEMA,
    environment: "production",
    namespace: "aivo-prod",
    commit: SHA,
    manifestSha256: manifestSha,
    dryRun,
    ok,
    deployed: ["ai-svc", "identity-svc"],
    skipped: [],
    held: held.map((name) => ({ name, missing: `configmap/${name}-trust` })),
    failures: ok ? [] : ["identity-svc: rollout failed"],
  };
}

export const MODEL_IMAGE = `ghcr.io/artpromedia/aivo-model-serving-svc@${digest("model")}`;

/** The model artifact a pool's traffic binding serves (what the audit and the canary must agree on). */
export const poolDigest = (id, seed = "") => digest(`pool-${id}${seed}`);
export const poolDeployment = (id, n = 1) => `dep-${id}-${n}`;

/** The serving gate's read half as the audit projects it (endpoints.servingGate). */
function auditGatePools(pools, { digestSeed = "", deployment = 1 } = {}) {
  return pools.map((modelId) => ({
    modelId, decision: "PASS", servable: true, deploymentId: poolDeployment(modelId, deployment), artifactDigest: poolDigest(modelId, digestSeed),
    stage: "canary", identityKind: "approved_stock", runtimeIdentity: "accepted", runtimeReportedDigest: poolDigest(modelId, digestSeed),
    killSwitch: "clear", ceiling: null, reasonCodes: [], otherReasonCount: 0,
  }));
}

/**
 * A production model audit (model-production-readiness.mjs report shape).
 * Its declared scope is the COMMITTED model scope by default; `scope: null`
 * drops it (the pre-g2 fixture shape: no scope, no serving-gate read).
 */
export function modelAudit({ exitCode = 0, blockers = [], images = [MODEL_IMAGE], readyReplicas = 2, desiredReplicas = 2, generation = 3, observedGeneration = 3, scope = committedModel(), gatePools = null } = {}) {
  const pools = scope?.requiredPools ?? [];
  return {
    kind: MODEL_AUDIT_KIND,
    environment: "production",
    observedAt: iso(0.2),
    exitCode,
    blockers,
    ...(scope ? { scope: { releaseKind: scope.releaseKind ?? null, requiredPools: scope.requiredPools ?? [] } } : {}),
    deployment: { desiredReplicas, readyReplicas, availableReplicas: readyReplicas, generation, observedGeneration, images },
    endpoints: scope ? { servingGate: { observation: "OBSERVED", httpStatus: 200, decision: "PASS", pools: gatePools ?? auditGatePools(pools) } } : {},
  };
}

/**
 * The post-rollout serving gate's evidence (python -m
 * model_serving_svc.serving_gate), GO for the committed pools: every pool
 * PASS with an accepted runtime identity and one identity-verified synthetic
 * canary whose receipt pins the gated binding (the one modelAudit() saw).
 */
export function servingGateEvidence({ sha = SHA, environment = "production", pools = committedModel().requiredPools, decision = "GO", reasonCodes = [], digestSeed = "", deployment = 1, observedAt = iso(0.2) } = {}) {
  return {
    kind: SERVING_GATE_EVIDENCE_KIND,
    observedAt,
    subject: { environment, candidateSha: sha },
    requiredPools: [...pools],
    decision,
    reasonCodes,
    readiness: { httpStatus: 200, status: "ready", reasonCodes: [] },
    pools: pools.map((modelId) => ({
      modelId, decision: "PASS", deploymentId: poolDeployment(modelId, deployment), artifactDigest: poolDigest(modelId, digestSeed), modelVersion: "v1",
      stage: "canary", runtimeIdentity: "accepted", killSwitch: "clear", reasonCodes: [],
    })),
    transactions: pools.map((modelId) => ({
      modelId, httpStatus: 200, deploymentId: poolDeployment(modelId, deployment), artifactDigest: poolDigest(modelId, digestSeed), runtimeArtifactDigest: poolDigest(modelId, digestSeed),
      modelVersion: "v1", stage: "canary", lane: "traffic", identityVerified: true, latencyMs: 180, guardrailReceipt: true, outputReturned: true,
      requestId: `serving-gate-${"a".repeat(32)}`,
    })),
    identities: { read: "model-serving:read", invoke: "model-serving:invoke" },
  };
}

/** The sealed post-rollout (verified-rollout) verdict an actual deploy-production run published. */
export function releaseVerdict({ runId, sha = SHA, decision = DECISION.ROLLOUT_VERIFIED, manifestSha = candidate().manifest.sha256, mode = "full", evaluator = null, hmacKey = null } = {}) {
  return sealVerdict(
    {
      schema: VERDICT_SCHEMA,
      generatedAt: iso(50),
      repository: REPO,
      environment: "production",
      phase: "post-rollout",
      decision,
      candidate: { sha, manifest: { sha256: manifestSha, commit: sha, buildRunId: String(BUILD_RUN_ID), images: {}, opsImages: {} }, promotedImages: [] },
      scope: { mode, notApplicable: [], waivers: [] },
      policy: { schema: "aivo.candidate-evidence.policy/v1", sha256: POLICY_SHA },
      evaluator: evaluator ?? evaluatorFor("post-rollout", runId),
      evidence: [],
      reasonCodes: decision === DECISION.HOLD ? ["ci:run-failed"] : [],
      reasons: decision === DECISION.HOLD ? [{ evidenceId: "ci", code: "run-failed", detail: "fixture" }] : [],
      summary: { required: 0, pass: 0, hold: 0, notApplicable: 0 },
    },
    { hmacKey },
  );
}

let nextId = 1000;
const newId = () => ++nextId;

export function job(name, { conclusion = "success", status = "completed", startedHoursAgo = 3, completedHoursAgo = 2, attempt = 1 } = {}) {
  return {
    id: newId(),
    name,
    status,
    conclusion: status === "completed" ? conclusion : null,
    startedAt: iso(startedHoursAgo),
    completedAt: status === "completed" ? iso(completedHoursAgo) : null,
    runAttempt: attempt,
  };
}

/** A normalized artifact with extracted content, created inside its producer's window. */
export function artifact(run, name, content, { createdHoursAgo = 2.5, expired = false, bytes = null, contentError = null } = {}) {
  const b = bytes ?? (content === null ? null : Buffer.from(`${JSON.stringify(content, null, 2)}\n`));
  return {
    id: newId(),
    name,
    digest: digest(`${name}-${run.id}`),
    expired,
    createdAt: iso(createdHoursAgo),
    workflowRunId: run.id,
    workflowRunHeadSha: run.headSha,
    content: content === null ? null : content,
    contentSha256: b ? sha256Hex(b) : null,
    contentError,
  };
}

function patternJobs(def) {
  const out = [];
  for (const jp of def.jobPatterns ?? []) {
    for (let i = 0; i < jp.min; i++) out.push(job(jp.pattern.replace("*", `fixture-${i}`)));
  }
  return out;
}

const EVENT_FOR = {
  build: "push",
  staging: "workflow_run",
  ci: "push",
  "db-certification": "push",
  security: "push",
  gitleaks: "push",
  "sbom-sign": "push",
  "e2e-api-ui": "push",
  "e2e-realinfra": "push",
  "mobile-device-certification": "schedule",
  "mobile-store-release": "workflow_dispatch",
  "model-runtime-qualification": "push",
  "production-rollout": "workflow_dispatch",
  "model-production-readiness": "workflow_dispatch",
  "production-release": "workflow_dispatch",
};

/** The attestation a candidate_sha-capable lane writes (model-runtime-qualification.yml). */
export function candidateAttestation(def, spec, run, { sha = SHA, headSha = run.headSha, runId = run.id } = {}) {
  return {
    schema: CANDIDATE_ATTESTATION_SCHEMA,
    workflowPath: def.workflowPath,
    sha,
    headSha,
    event: run.event,
    runId,
    runAttempt: run.runAttempt ?? 1,
    jobs: def.requiredJobs.filter((j) => j !== spec.producerJob),
    generatedAt: iso(2),
  };
}

/** Content for each content-bound artifact of an evidence definition. */
function contentFor(def, spec, cand, run) {
  switch (spec.content) {
    case "release-manifest":
      return { content: cand.manifest.doc, bytes: manifestBytes(cand.manifest.doc) };
    case "db-certification":
      return { content: dbAttestation() };
    case "e2e-certification":
      return { content: e2eCert(spec.platform) };
    case "mobile-release-evidence":
      return { content: { track: "production", profile: "production", gitSha: SHA, result: "PASS", version: "1.0.0" } };
    case "deploy-report":
      return { content: deployReport() };
    case "model-readiness":
      return { content: modelAudit() };
    case "serving-gate":
      return { content: servingGateEvidence() };
    case "production-release-verdict":
      return { content: releaseVerdict({ runId: run.id, manifestSha: cand.manifest?.sha256 ?? candidate().manifest.sha256 }) };
    case "candidate-attestation":
      return { content: candidateAttestation(def, spec, run) };
    default:
      return { content: null };
  }
}

/** A complete, green, identity-correct run for one evidence definition. */
export function goodRun(def, { cand = candidate(), createdHoursAgo = 4, overrides = {} } = {}) {
  const isCurrent = def.shaBinding === "current-run";
  const run = {
    id: isCurrent ? CURRENT_RUN.id : def.id === "build" ? BUILD_RUN_ID : newId(),
    displayTitle: def.id,
    workflowId: def.workflowId,
    path: def.workflowPath,
    name: def.id,
    repository: REPO,
    headRepository: REPO,
    event: EVENT_FOR[def.id] ?? def.events[0],
    headBranch: "main",
    headSha: isCurrent || def.shaBinding === "none" || def.shaBinding === "artifact" ? OTHER_SHA : SHA,
    runAttempt: isCurrent ? CURRENT_RUN.attempt : 1,
    status: isCurrent ? "in_progress" : "completed",
    conclusion: isCurrent ? null : "success",
    createdAt: iso(createdHoursAgo),
    updatedAt: iso(createdHoursAgo - 2),
    htmlUrl: `https://github.com/${REPO}/actions/runs/fixture`,
    jobsComplete: true,
    artifactsComplete: true,
  };
  if (def.id === "model-production-readiness") {
    // observed AFTER this run's backend rollout completed (0.5h ago).
    run.createdAt = iso(0.4);
    run.updatedAt = iso(0.3);
  }
  const jobWindow = def.id === "model-production-readiness" ? { startedHoursAgo: 0.35, completedHoursAgo: 0.3 } : {};
  run.jobs = [...def.requiredJobs.map((n) => job(n, def.id === "production-rollout" && n === "deploy-backend / deploy" ? { startedHoursAgo: 1, completedHoursAgo: 0.5 } : jobWindow)), ...patternJobs(def)];
  run.artifacts = (def.artifacts ?? []).map((spec) => {
    const { content, bytes } = spec.content ? contentFor(def, spec, cand, run) : { content: null };
    const name = spec.name.replaceAll("{runId}", String(run.id));
    const producer = run.jobs.find((j) => j.name === spec.producerJob);
    const created = (Date.parse(producer.startedAt) + Date.parse(producer.completedAt)) / 2;
    return artifact(run, name, content, { bytes, createdHoursAgo: (NOW - created) / 3_600_000 });
  });
  return Object.assign(run, overrides);
}

/** Complete snapshot for a phase; `mutate(def, runs)` may edit per evidence. */
export function completeSnapshot(phase, { cand = candidate(), skip = [], mutate = null, quiescenceRuns = [], currencyRuns = [] } = {}) {
  const p = policy();
  const evidence = {};
  for (const def of requiredEvidence(p, phase)) {
    if (skip.includes(def.id)) continue;
    let runs = [goodRun(def, { cand })];
    if (mutate) runs = mutate(def, runs) ?? runs;
    evidence[def.id] = { runs, errors: [] };
  }
  const snapshot = { schema: SNAPSHOT_SCHEMA, repository: REPO, candidateSha: SHA, phase, collectedAt: new Date(NOW).toISOString(), evidence };
  if (phase === "post-rollout") snapshot.quiescence = { since: iso(1.5), runs: quiescenceRuns, errors: [] };
  if (p.releaseCurrency?.phases?.includes(phase)) snapshot.releaseCurrency = { since: iso(4), runs: currencyRuns, errors: [] };
  return snapshot;
}

/** A production-mutator run observed by the post-rollout quiescence / release-currency checks. */
export function mutatorRun(workflowPath, { id = newId(), status = "completed", conclusion = "success", displayTitle = null, jobs = [] } = {}) {
  const w = policy().postRolloutQuiescence.workflows.find((x) => x.workflowPath === workflowPath);
  return {
    id,
    workflowId: w.workflowId,
    path: w.workflowPath,
    repository: REPO,
    headRepository: REPO,
    event: "workflow_dispatch",
    headBranch: "main",
    headSha: OTHER_SHA,
    displayTitle,
    runAttempt: 1,
    status,
    conclusion: status === "completed" ? conclusion : null,
    createdAt: iso(1),
    updatedAt: iso(0.1),
    jobs,
    jobsComplete: true,
  };
}

/** The committed release scope (FULL, with the committed model scope), plus any extra declarations. */
export function fullScope(extra = {}) {
  return resolveScope({ policy: policy(), now: NOW, scopeFile: committedScopeFile(), ...extra });
}

export function defOf(id, phase = "pre-mutation") {
  return requiredEvidence(policy(), phase).find((d) => d.id === id);
}
