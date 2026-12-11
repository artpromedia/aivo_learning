// =============================================================================
// production-certificate.test.mjs — P11 production certificate: FULL_GO is
// reachable ONLY with complete, real, fresh evidence bound to the candidate.
// -----------------------------------------------------------------------------
// The fixture world is built from the P01 fixtures and the REAL P01 evaluator
// (evaluateCandidate + sealVerdict): a pre-mutation PHASE_PASS and a
// post-rollout ROLLOUT_VERIFIED for one candidate, whose judged artifact
// bytes (P07 attestation, device certifications) are the bytes the
// certificate reads. Around it: a C08 restore receipt in the reference shape,
// executed ops-drill records with verified provenance, a staging journey
// report and a live-provider vitest report normalized by the generator, a
// passing launch ledger, all-PASS model truth, a GO serving gate and a
// launch matrix with one qualified advertised slice.
//
// From that one complete world, every adverse case changes ONE thing and
// proves the certificate is not FULL_GO: unknown, red, skipped, waived,
// stale, rehearsal-only and identity-mismatched evidence; PARTIAL_SCOPED only
// under a justified, unexpired constraint that the P01 verdict agrees with;
// the FULL_GO invariant re-proven from the certificate alone; tamper evidence
// (the P01 convention); the operator summary rendered from the same object;
// requirements validation; report normalization; the Actions fetch layer;
// and the CLI. The P11 review's findings each have their own adverse cases:
// operator records bound to their PRODUCING run (head SHA, run window, run
// inputs, jobs, artifact bytes — a record naming an unrelated green run, a
// no-op rollback or a hand-written report is never evidence), drills and the
// serving gate without a producer, a P01 job conclusion as the only "real"
// evidence, one-direction two-tenant evidence, a stale audit on the P01-only
// path, an empty or unbound serving gate, and failed artifact fetches.
//
// Run: node --test scripts/release/__tests__/production-certificate.test.mjs
// =============================================================================

import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { DECISION, evaluateCandidate, sealVerdict, sha256Hex, verifyVerdictIntegrity } from "../../ci/candidate-evidence-core.mjs";
import { journalPathOf } from "../../ci/db-certification.mjs";
import { SERVING_GATE_EVIDENCE_KIND } from "../../ci/model-production-readiness.mjs";
import { parseYamlLite } from "../../ci/journey-manifest-lib.mjs";
import * as F from "../../ci/__fixtures__/candidate-evidence/fixtures.mjs";
import { loadProtectedObservationRun } from "../production-certificate.mjs";
import {
  CERTIFICATE_SCHEMA,
  CERTIFICATE_WORKFLOW,
  EXECUTION_SCHEMA,
  GO_SECTION_HEADING,
  LAUNCH_LEDGER_SCHEMA,
  launchLedgerBinding,
  OPS_DRILL_SCHEMA,
  OUTCOME,
  OUTCOME_CLASS,
  REASON,
  STATUS,
  certificateConsistencyProblems,
  checkCertificateExpectations,
  checkCertificateRunProvenance,
  evaluateCertificate,
  fullGoInvariantProblems,
  normalizePlaywrightReport,
  normalizeVitestReport,
  productionGoSection,
  renderCertificateMarkdown,
  resolveCertificateScope,
  runBindingParts,
  sealCertificate,
  validateRequirements,
  verifyCertificateIntegrity,
} from "../production-certificate-core.mjs";
import { candidateTreeSha, loadCandidateTree, fetchAcceptedEvidence, fetchAutomaticLaunchBlocks, fetchCertificateRun, loadCertificateForSurface, loadLaunchLedger, loadLaunchLedgerRun, main as cliMain, loadEvidenceDir, loadOperatorRecord, readRunFacts, runPublicClaimsAudit, validateCommitted, verifyOpsDrillRun } from "../production-certificate.mjs";
import { goModelAudit } from "./go-model-audit.fixture.mjs";
import { REQUIRED_ENROLLMENT_ROUTES } from "../protected-observation-core.mjs";
import { routeReportFile } from "../enrollment-route-receipts.mjs";
import { loadEnrollmentRouteRun } from "../production-certificate.mjs";
import { buildRecord as buildDrillRecord, recordArtifact } from "../../ci/ops-drill.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const CLI = join(ROOT, "scripts", "release", "production-certificate.mjs");
const read = (rel) => JSON.parse(readFileSync(join(ROOT, rel), "utf8"));
const REQ = read("docs/release/production-certificate-requirements.json");
const MATRIX = read("docs/release/launch-coverage-matrix.json");
const SERVING = read("ml/evals/coverage/supported-matrix.json");
const SCOPE_DOC = read("docs/release/production-certificate-scope.json");
const exists = (rel) => existsSync(join(ROOT, rel));
const clone = (x) => structuredClone(x);
const H = 3_600_000;
const bytesOf = (doc) => Buffer.from(`${JSON.stringify(doc, null, 2)}\n`);
const stem = (f) => String(f).replace(/^.*\//, "").replace(/\.ya?ml$/, "");
const dirs = [];
after(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), "p11-cert-"));
  dirs.push(d);
  return d;
};

// ── the candidate's identity ────────────────────────────────────────────────

const CAND = F.candidate();
const MANIFEST_SHA = CAND.manifest.sha256;
const BDR_DIGEST = CAND.manifest.doc.opsImages["backup-dr"].digest;
/** One migration journal per P07 service journal, as loadCandidateTree reads them. */
const JOURNALS = Object.fromEntries([...new Set(F.DB_CERT.manifest.services.map(journalPathOf))].map((j, i) => [j, { latestTag: `03${i}0_fixture`, sha256: sha256Hex(`journal:${j}`) }]));

/** The combined P07 attestation (generatedAt + one schema revision per journal, as combineAttestations writes). */
function dbAtt(opts = {}, over = {}) {
  return {
    ...F.dbAttestation(opts),
    generatedAt: F.iso(20),
    schemaRevisions: Object.entries(JOURNALS).map(([journal, j]) => ({ journal, latestMigration: j.latestTag, latestMigrationHash: null, journalSha256: j.sha256, services: [] })),
    ...over,
  };
}
const DB_ATT = dbAtt();

/** Every Maestro flow the committed requirements name (so the committed journeys can be satisfied too). */
const ALL_FLOWS = [...new Set(REQ.journeys.flatMap((j) => j.checks.flatMap((c) => c.evidence.filter((e) => e.kind === "device-flows").flatMap((e) => e.flows))).map(stem))];

/**
 * A device certification in the generate-e2e-certification.mjs shape,
 * including the release binding (executed test plan + served-service SHAs)
 * the P01 device-evidence validator requires (g4).
 */
function deviceCert(platform, { sha = F.SHA, patch = null, finishedAt = F.iso(10) } = {}) {
  const flows = ALL_FLOWS.map((flow) => ({ flow, status: "passed", startedAt: F.iso(11), finishedAt, ...(flow === "learner-lesson-complete" ? { ledgerCheck: "passed" } : {}) }));
  const doc = { e2eCertificationVersion: 1, platform, suite: "full", sha, runId: "71000001", artifact: { sha256: sha256Hex(`${platform}-binary`) }, journeyCoverage: { "learner-lesson-complete": "passed" }, startedAt: F.iso(11), finishedAt, counts: {}, complete: true, problems: [], flows, storeSubmissionId: null };
  Object.assign(doc, F.releaseBinding(doc));
  if (patch) patch(doc);
  const n = (s) => doc.flows.filter((f) => f.status === s).length;
  doc.counts = { planned: doc.flows.length, passed: n("passed"), failed: n("failed"), notExecuted: n("not-executed"), missing: n("missing") };
  return doc;
}
const CERTS = { android: deviceCert("android"), ios: deviceCert("ios") };

// ── the production model audit: a complete GO observation of the manifest's model-serving digest ──
const REPO = F.policy().repository;
/** The surfaces' certificate HMAC key (fixture) and the production-certificate.yml run of the run-identity tests. */
const CERT_KEY = "certificate-surface-key-not-a-secret";
const CERT_RUN_ID = 91000001;
const MODEL_IMG = (() => {
  const i = CAND.manifest.doc.images["model-serving-svc"];
  return `${i.repository}@${i.digest}`;
})();
/** The artifact digest the gateway serves for the required pool (the audit observes it; the canary must run it). */
const SERVED = `sha256:${"a".repeat(64)}`;
const GO_AUDIT = goModelAudit({ now: F.NOW, image: MODEL_IMG, candidateSha: F.SHA, servedDigest: SERVED });
const auditRecord = (doc = GO_AUDIT) => ({ doc: clone(doc), sha256: sha256Hex(bytesOf(doc)), source: "model-readiness.json" });
/**
 * The same audit run's serving-gate evidence (g2: the P01 post-rollout verdict
 * needs it for model scope): a GO canary per committed pool pinning exactly
 * the binding GO_AUDIT observed served.
 */
const P01_GATE = (() => {
  const doc = F.servingGateEvidence();
  for (const x of [...doc.pools, ...doc.transactions]) Object.assign(x, { deploymentId: `dep_${x.modelId}`, artifactDigest: SERVED, stage: "production" });
  for (const t of doc.transactions) t.runtimeArtifactDigest = SERVED;
  return doc;
})();

// ── the P01 verdicts (the REAL evaluator over the P01 fixtures) ─────────────

function setContent(run, name, content) {
  const a = run.artifacts.find((x) => x.name === name);
  assert.ok(a, `fixture run has no artifact ${name}`);
  a.content = content;
  a.contentSha256 = sha256Hex(bytesOf(content));
}
const scopeSkips = (scope) => {
  const na = new Set(scope.notApplicable.map((n) => n.component));
  return F.policy().evidence.filter((e) => na.has(e.component)).map((e) => e.id);
};

/** A deploy-production run's pre-mutation + post-rollout verdicts, sealed with the P01 key. */
function p01Pair({ scope = F.fullScope(), att = DB_ATT, certs = CERTS, audit = GO_AUDIT, preRunId = F.CURRENT_RUN.id } = {}) {
  const mutate = (def, runs) => {
    if (def.id === "db-certification") setContent(runs[0], "db-certification-attestation", att);
    if (def.id === "mobile-device-certification") for (const p of ["android", "ios"]) setContent(runs[0], `e2e-certification-${p}`, certs[p]);
    if (def.id === "model-production-readiness") {
      setContent(runs[0], runs[0].artifacts[0].name, audit);
      setContent(runs[0], "serving-gate-production", P01_GATE);
    }
    return runs;
  };
  const run = (phase, context, runId) =>
    evaluateCandidate({
      policy: F.policy(),
      policySha256: F.POLICY_SHA,
      phase,
      candidate: CAND,
      scope,
      snapshot: F.completeSnapshot(phase, { cand: CAND, skip: scopeSkips(scope), mutate }),
      context: { dbCertification: F.DB_CERT, dbCertificationFloor: F.DB_CERT, ...context },
      currentRun: F.CURRENT_RUN,
      evaluator: F.evaluatorFor(phase, runId),
      now: F.NOW,
    });
  const pre = sealVerdict(run("pre-mutation", {}, preRunId), { hmacKey: F.HMAC_KEY });
  const post = sealVerdict(run("post-rollout", { preMutation: { verdict: pre, integrity: verifyVerdictIntegrity(pre, { hmacKey: F.HMAC_KEY, requireSignature: true }) } }, F.CURRENT_RUN.id), { hmacKey: F.HMAC_KEY });
  return { pre, post };
}
const BASE = p01Pair();
const MODEL_NA = F.fullScope({ notApplicable: [{ component: "model", justification: "model plane not promoted: the stock tutor route only, no model rollout in this release", source: "dispatch" }] });
const MOBILE_NA = F.fullScope({ notApplicable: [{ component: "mobile", justification: "web/backend-only promotion: no store release in this run", source: "dispatch" }] });
const BASE_MODEL_NA = p01Pair({ scope: MODEL_NA });

// ── the rest of the evidence ───────────────────────────────────────────────

const STAGING_SPEC = "tests/staging/parent-write-journeys.spec.ts";
/** The fixture staging lane also runs the in-repo two-tenant spec, so BOTH directions have a real (deployed) case. */
const TENANT_B_SPEC = "tests/cross-tenant.spec.ts";
const A_DENIED_B = "cross-tenant learner access fails closed for an authenticated parent";
const B_DENIED_A = "tenant-b actors cannot read the demo tenant's learner (vice versa)";
const CASE_TITLES = { [STAGING_SPEC]: A_DENIED_B, [TENANT_B_SPEC]: B_DENIED_A };
const LIVE_SUITE = "services/integration-svc/src/__tests__/google-classroom-live.gated.test.ts";
const P09 = "infra/runpod/drills/p09-funded-operations-drill.json";

/**
 * Fixture producer workflows (test-only paths) for the evidence the committed
 * requirements declare a producer GAP for: with them the synthetic world can
 * reach FULL_GO; the committed requirements never can.
 */
const FIXTURE_WORKFLOWS = new Set([".github/workflows/fixture-model-rollback.yml", ".github/workflows/fixture-alert-drill.yml", ".github/workflows/fixture-capacity-drill.yml", ".github/workflows/fixture-game-day.yml", ".github/workflows/fixture-serving-gate.yml", ".github/workflows/fixture-lms-live.yml"]);
const fixtureProducer = (path, title, jobs, measure) => ({ workflowPath: path, displayTitle: `^${title} ([a-z-]+)$`, environmentFrom: `^${title} ([a-z-]+)$`, requiredJobs: jobs, measure });
const DRILL_PRODUCERS = {
  "model-rollback": fixtureProducer(".github/workflows/fixture-model-rollback.yml", "Model rollback", ["rollback", "serving-gate"], { rollbackSeconds: "job:rollback:seconds", servingGateAfterRollback: "job:serving-gate:conclusion" }),
  "alert-routing": fixtureProducer(".github/workflows/fixture-alert-drill.yml", "Alert drill", ["fire-alert", "await-ack"], { alertToPageSeconds: "job:fire-alert:seconds", acknowledgedBy: "job:await-ack:conclusion" }),
  "capacity-cost": fixtureProducer(".github/workflows/fixture-capacity-drill.yml", "Capacity drill", ["load", "cost-ceiling"], { peakLoad: "job:load:seconds", costCeilingRespected: "job:cost-ceiling:conclusion" }),
  // A game day's facts (runbooks, who approved each gate) live in its record: artifact-bound.
  "incident-exercise": {
    ...fixtureProducer(".github/workflows/fixture-game-day.yml", "Game day", ["start", "mitigated"], { runbooksExercised: "artifact:measurements.runbooksExercised", timeToMitigateSeconds: "artifact:measurements.timeToMitigateSeconds", approvals: "artifact:measurements.approvals" }),
    artifact: { name: "game-day-record", file: "record.json" },
  },
};
const SERVING_GATE_PRODUCER = { workflowPath: ".github/workflows/fixture-serving-gate.yml", artifact: { name: "serving-gate-evidence", file: "serving-gate.json" }, requiredJobs: ["gate"] };
const LIVE_PRODUCER = { workflowPath: ".github/workflows/fixture-lms-live.yml", artifact: { name: "gc-live-report", file: "vitest.json" }, format: "vitest", requiredJobs: ["live"] };
const FIXTURE_POLICY = { policySha256: sha256Hex(readFileSync(join(ROOT, "scripts/release/launch-enrollment-guard.mjs"))), readerSha256: sha256Hex(readFileSync(join(ROOT, "scripts/release/launch-enrollment-reader.mjs"))) };
const FIXTURE_DEPLOYMENTS = ["web", "billing"].map((service) => ({ name: service, service, imageKey: "web-learner" }));
const FIXTURE_AUTH_DIGEST = sha256Hex(readFileSync(join(ROOT, "e2e/fixtures/auth-traceability.expected.json")));
const ROUTE_PRODUCER = { workflowPath: ".github/workflows/enrollment-route-certification.yml", workflowId: 96000002, branches: ["main"], events: ["workflow_dispatch"], bindAttempt: true, environmentFrom: "^Enrollment routes (staging|production) candidate [a-f0-9]{40}$", requiredJobs: ["execute"], artifact: { name: "transactional-routes", file: "receipts.json" } };

function routeFixture() {
  const identity = { candidateSha: F.SHA, manifestSha256: MANIFEST_SHA, repository: REPO, environment: "production", images: clone(CAND.manifest.doc.images), schemaJournals: clone(JOURNALS), observedAt: F.iso(0.01), evidenceClass: "deployed" };
  const readback = (source, writeCount) => ({ source, writeCount, beforeSha256: "a".repeat(64), afterSha256: (writeCount ? "b" : "a").repeat(64) });
  const reports = Object.fromEntries(REQUIRED_ENROLLMENT_ROUTES.map((route) => {
    const providerAssignment = route === "provider-assignment";
    const paymentProvider = route.endsWith("checkout") ? "stripe" : undefined;
    const doc = { ...identity, schema: "aivo.enrollment-route-report/v1", route, ...(paymentProvider ? { paymentProvider } : {}), fixtureAuthorizationSha256: "c".repeat(64), mutationAuthoritySha256: "d".repeat(64), allowed: { ...(providerAssignment ? { paymentProvider: "apple", requestPath: "/api/billing/apple/verify" } : {}), completed: true, httpStatus: 201, requestSha256: "a".repeat(64), database: readback("serving-database", 1), provider: readback("provider-readback", 1) }, denied: { ...(providerAssignment ? { paymentProvider: "google", requestPath: "/api/billing/google/verify" } : {}), httpStatus: 409, errorCode: "UNSUPPORTED_FEATURE", requestSha256: "b".repeat(64), database: readback("serving-database", 0), provider: readback("provider-readback", 0) } };
    return [routeReportFile(route), { doc, sha256: sha256Hex(bytesOf(doc)), fromArtifact: true }];
  }));
  const doc = { ...identity, schema: "aivo.enrollment-route-receipts/v1", workflowRun: { id: "96000002", path: ROUTE_PRODUCER.workflowPath, attempt: 1 }, receipts: REQUIRED_ENROLLMENT_ROUTES.map((route) => ({ route, reportSha256: reports[routeReportFile(route)].sha256 })) };
  const hash = sha256Hex(bytesOf(doc));
  const run = { ...runFacts({ id: "96000002", path: ROUTE_PRODUCER.workflowPath, title: `Enrollment routes production candidate ${F.SHA}`, jobs: ["execute"], startedH: 1, completedH: 0 }), workflowId: 96000002, headBranch: "main", attempt: 1 };
  return { doc, sha256: hash, source: "synthetic-receipt-validator-fixture-only", provenance: { verified: true, run, reportFiles: reports, content: { artifact: ROUTE_PRODUCER.artifact.name, file: ROUTE_PRODUCER.artifact.file, fromArtifact: true, sha256: hash, archiveDigest: `sha256:${"b".repeat(64)}`, createdAt: F.iso(0.01) } } };
}

function protectedFixture(condition) {
  const producer = condition.producer;
  const doc = { schema: "aivo.protected-launch-observation/v1", kind: condition.observationKind, candidateSha: F.SHA, manifestSha256: MANIFEST_SHA, repository: REPO, environment: "production", images: clone(CAND.manifest.doc.images), schemaJournals: clone(JOURNALS), observedAt: F.iso(0.25), workflowRun: { id: "96000001", attempt: 1, path: producer.workflowPath }, payload: condition.observationKind === "focus-certification" ? { validator: "scripts/focus/check-certification-evidence.mjs", args: { sha: F.SHA, manifestSha256: MANIFEST_SHA }, exitCode: 0, evidenceSha256: "f".repeat(64) } : {
    inventory: FIXTURE_DEPLOYMENTS.map((deployment) => ({ ...deployment, replicas: 1, podUids: [`fixture-${deployment.service}`] })),
    workers: ["web", "billing"].map((service) => ({ deployment: service, service, imageKey: "web-learner", podUid: `fixture-${service}`, ready: true, imageId: `fixture@${CAND.manifest.doc.images["web-learner"].digest}`, snapshot: { state: "ACTIVE", workerId: `fixture-${service}`, candidateSha: F.SHA, repository: REPO, environment: "production", ...FIXTURE_POLICY, configSha256: "e".repeat(64), currentConfigSha256: "e".repeat(64), observedAt: F.iso(0.01) } })),
    routeExecutions: ["web-checkout", "billing-checkout", "free-enrollment", "subject-enrollment", "provider-assignment", "sponsored-seat"].map((route) => ({ route, candidateSha: F.SHA, allowedInScope: true, deniedOutOfScope: true, noProviderOrDurableWritesOnDenial: true, reportSha256: "d".repeat(64), producerRunId: "96000001" })),
  } };
  const hash = sha256Hex(bytesOf(doc));
  const facts = { ...runFacts({ id: "96000001", path: producer.workflowPath, title: `Fixture observation ${F.SHA}`, jobs: producer.requiredJobs, startedH: 1, completedH: 0 }), workflowId: producer.workflowId, headBranch: "main", attempt: 1 };
  return { doc, sha256: hash, source: "synthetic-validator-fixture-only", provenance: { verified: true, run: facts, content: { ...producer.artifact, artifact: producer.artifact.name, fromArtifact: true, sha256: hash, archiveDigest: `sha256:${"b".repeat(64)}`, createdAt: F.iso(0.25) } } };
}

/**
 * What the CLI reads for a run through the Actions API (readRunFacts): the
 * candidate's commit, this repository, a completed success, its title (the
 * dispatch inputs), its window and its jobs.
 */
function runFacts({ id, path, title, jobs, headSha = F.SHA, startedH, completedH, conclusion = "success", repository = REPO, jobConclusion = {} }) {
  return {
    id: String(id),
    path,
    repository,
    headRepository: repository,
    headSha,
    event: "workflow_dispatch",
    displayTitle: title,
    status: "completed",
    conclusion,
    createdAt: F.iso(startedH),
    startedAt: F.iso(startedH),
    completedAt: F.iso(completedH),
    jobs: jobs.map((name) => ({ name, conclusion: jobConclusion[name] ?? "success", startedAt: F.iso(startedH - 0.2), completedAt: F.iso(completedH + 0.2) })),
  };
}

const DRILLS = {
  "deployment-rollback": { runId: 81000001, path: ".github/workflows/rollback.yml", title: "Rollback staging — web both, backend all", jobs: ["resolve-target", "verify-rollback-target", "rollback"] },
  "model-rollback": { runId: 81000002, path: DRILL_PRODUCERS["model-rollback"].workflowPath, title: "Model rollback staging", jobs: ["rollback", "serving-gate"] },
  "alert-routing": { runId: 81000003, path: DRILL_PRODUCERS["alert-routing"].workflowPath, title: "Alert drill production", jobs: ["fire-alert", "await-ack"] },
  "capacity-cost": { runId: 81000004, path: DRILL_PRODUCERS["capacity-cost"].workflowPath, title: "Capacity drill staging", jobs: ["load", "cost-ceiling"] },
  "incident-exercise": { runId: 81000005, path: DRILL_PRODUCERS["incident-exercise"].workflowPath, title: "Game day staging", jobs: ["start", "mitigated"] },
};
/** The committed game day's runbooks (one exercise per runbook in a real run; the fixture record lists them all). */
const GAME_DAY_RUNBOOKS = REQ.conditions.find((c) => c.id === "ops.incident-runbooks").runbooks;
/** A game day's approvals as its producer records them: each gate by a person who did not dispatch it. */
const gameDayApprovals = (at) => ({
  dispatchedBy: "release-manager",
  gates: [
    { gate: "start", reviewer: "runbook-owner-a", reviewerId: 5101, reviewerType: "User", effectiveAt: F.iso(at) },
    { gate: "mitigated", reviewer: "runbook-owner-b", reviewerId: 5102, reviewerType: "User", effectiveAt: F.iso(at - 0.5) },
  ],
});
const envOfTitle = (t) => /\b(staging|production)\b/.exec(t)?.[1] ?? /([a-z-]+)$/.exec(t)[1];

/**
 * An executed drill: the operator record (a pointer + owner) and the facts of
 * the run that performed it, read through the API. `at` is the record's
 * executedAt in hours ago; the run spans at+2h .. at-2h.
 */
function drill(kind, over = {}, { at = 200, provenance = null, run = {} } = {}) {
  const d = DRILLS[kind];
  const facts = runFacts({ id: d.runId, path: d.path, title: d.title, jobs: d.jobs, startedH: at + 2, completedH: at - 2, ...run });
  const own = kind === "incident-exercise" ? { measurements: { runbooksExercised: [...GAME_DAY_RUNBOOKS], timeToMitigateSeconds: 1800, approvals: gameDayApprovals(at) } } : {};
  const rec = {
    doc: { schema: OPS_DRILL_SCHEMA, drillKind: kind, evidenceClass: "real", candidateSha: F.SHA, manifestSha256: MANIFEST_SHA, environment: envOfTitle(d.title), workflowRun: { id: d.runId, path: d.path }, owner: "platform-sre", outcome: "passed", executedAt: F.iso(at), ...own, ...over },
    source: `ops-drill-${kind}.json`,
    provenance: provenance ?? { verified: true, detail: "fixture: run read through the Actions API", run: facts },
  };
  // A producer that publishes its record: the evidence is that artifact's bytes.
  const art = DRILL_PRODUCERS[kind]?.artifact;
  if (art && !provenance) {
    rec.sha256 = sha256Hex(bytesOf(rec.doc));
    rec.provenance.content = { artifact: art.name, file: art.file, sha256: rec.sha256, fromArtifact: true };
  }
  return rec;
}

/** The staging journey report the P01-accepted staging run published, read from that run. */
function staging(post, { specs = { [STAGING_SPEC]: ["expected", "expected", "expected"], [TENANT_B_SPEC]: ["expected"] }, titles = CASE_TITLES, sha = F.SHA, runId = null, startTime = F.iso(20), provenance = null } = {}) {
  const suites = Object.entries(specs).map(([file, statuses]) => {
    const rel = file.replace(/^tests\//, "");
    // One title for every test of the file, or (an array) one title per test.
    const t = titles[file] ?? "journey";
    const perTest = Array.isArray(t) ? statuses.map((status, k) => ({ title: t[k] ?? "journey", file: rel, tests: [{ status }] })) : [{ title: t, file: rel, tests: statuses.map((status) => ({ status })) }];
    return { title: rel, file: rel, specs: perTest };
  });
  const stagingRun = runId ?? post?.evidence?.find((e) => e.id === "staging")?.runId ?? null;
  return {
    doc: normalizePlaywrightReport({ stats: { startTime }, suites }, { source: "staging-journeys", sha, runId: stagingRun }),
    source: "staging-journey-report",
    provenance: provenance ?? { verified: true, via: "p01-accepted-run", runId: String(stagingRun), detail: "fixture: read from the staging run the P01 verdict accepted" },
  };
}

/** The live-provider vitest report, re-normalized from its producing run's artifact (the CLI's loadOperatorRecord). */
function liveRecord({ statuses = ["passed", "passed"], sha = F.SHA, startTime = F.NOW - 20 * H, provenance = null, run = {} } = {}) {
  const report = { startTime, testResults: [{ name: `/work/${LIVE_SUITE}`, assertionResults: statuses.map((status) => ({ status })) }] };
  const bytes = bytesOf(report);
  const workflowRun = { id: 82000001, path: LIVE_PRODUCER.workflowPath };
  const facts = runFacts({ id: workflowRun.id, path: workflowRun.path, title: "LMS live sandbox staging", jobs: ["live"], headSha: sha, startedH: 20.5, completedH: 19.5, ...run });
  return {
    doc: normalizeVitestReport(report, { source: "live-provider:google-classroom", sha, repoRoot: "/work", runId: workflowRun.id, workflowRun }),
    sha256: sha256Hex(bytes),
    source: "gc-live.json",
    provenance: provenance ?? { verified: true, detail: "fixture: producing run read through the Actions API", run: facts, content: { artifact: LIVE_PRODUCER.artifact.name, file: LIVE_PRODUCER.artifact.file, sha256: sha256Hex(bytes), fromArtifact: true } },
  };
}

/**
 * The P11 real-service journey records the COMMITTED requirements name
 * (ci.yml job real-service-journeys, artifact real-service-journey-records,
 * producer format json: the record IS the artifact's bytes, normalized in the
 * producing run by the certificate's own CLI), bound to that CI run.
 */
const CI_JOURNEY_JOB = "real-service-journeys";
const CI_JOURNEY_RECORDS = {
  "ci-real-service:comms-two-replica-sse-cutoff": { suite: "services/comms-svc/tests/replicas/two-replica-sse-cutoff.test.ts", file: "journey-execution-comms-two-replica-sse-cutoff.json", cases: 4 },
  "ci-real-service:public-enquiry-to-lead": { suite: "apps/web/src/app/api/marketing/enquiry/__tests__/c12-probe-live-intake.test.ts", file: "journey-execution-public-enquiry-to-lead.json", cases: 2 },
};
function ciJourneyRecord(source, { counts = null, sha = F.SHA, provenance = null, run = {}, jobs = ["verify", CI_JOURNEY_JOB], contentSha256 = null } = {}) {
  const c = CI_JOURNEY_RECORDS[source];
  const workflowRun = { id: "83000001", path: ".github/workflows/ci.yml" };
  const doc = { schema: EXECUTION_SCHEMA, source, sha, runId: workflowRun.id, workflowRun, observedAt: F.iso(20), specs: { [c.suite]: counts ?? { passed: c.cases, failed: 0, skipped: 0 } } };
  const bytes = bytesOf(doc);
  const facts = runFacts({ id: workflowRun.id, path: workflowRun.path, title: "ci: real-service journeys", jobs, headSha: sha, startedH: 20.5, completedH: 19.5, ...run });
  return {
    doc,
    sha256: sha256Hex(bytes),
    source: c.file,
    provenance: provenance ?? { verified: true, detail: "fixture: producing CI run read through the Actions API", run: facts, content: { artifact: "real-service-journey-records", file: c.file, sha256: contentSha256 ?? sha256Hex(bytes), fromArtifact: true } },
  };
}

/** The C08 reference receipt (restore-drill-gate.test.mjs), dated relative to the fixture clock. */
function referenceReceipt() {
  return {
    schemaVersion: 1,
    kind: "aivo-restore-drill-receipt",
    drillId: "20260921T040000Z-42-abcdef012345",
    outcome: "passed",
    detail: "restore verified against a booted recovery instance of backup 20260921-010000F",
    stanza: "aivo",
    recoveryDb: "aivo",
    restoreSource: "pgbackrest",
    requestedTarget: { type: "latest", time: null },
    backup: { label: "20260921-010000F", type: "full", timestampStart: "2026-09-21T01:00:00Z", timestampStop: "2026-09-21T01:04:00Z", lsnStart: "5/1A000028", lsnStop: "5/1A0F0000", manifestSha256: null, walArchiveMin: "000000010000000500000001", walArchiveMax: "00000001000000050000001B", backupLabelFile: { label: "pgBackRest backup started at 2026-09-21 01:00:00", startWal: "5/1A000028", startTime: "2026-09-21 01:00:00 UTC", checkpoint: "5/1A000060" } },
    recovered: { lsn: "5/1B2C3D40", lastReplayTimestamp: "2026-09-21T03:58:11.123456Z", timelineId: "2", lastReplayedWalSegment: "00000002000000050000001B", backupStopLsnReached: true, archiveEndReached: true, promotedAt: "2026-09-21T04:06:10Z", inRecovery: false, targetReached: null, secondsBeforeTarget: null },
    measured: { drillStartedAt: "2026-09-21T04:00:00Z", restoreSeconds: 240.5, bootSeconds: 120.2, verifySeconds: 9.7, rtoSeconds: 360.7, totalSeconds: 371.1, recoveryLagSeconds: 469, maxRecoveryLagSeconds: 93600 },
    checks: {
      migrationJournal: true,
      requiredTables: [
        { table: "tenants", rows: 812 },
        { table: "learners", rows: 30412 },
        { table: "iep_profiles", rows: 2104 },
        { table: "audit_events", rows: 9812311 },
      ],
      sentinels: [{ table: "tenants", column: "id", value: "6e0d6c1e-3a3d-4a2b-9c48-2f0c2b0c1a11", rows: 1, found: true }],
      sentinelsAbsent: [],
      orphanLearners: 0,
      auditChainGaps: 0,
    },
    image: { digest: BDR_DIGEST, repository: "ghcr.io/artpromedia/aivo-backup-dr" },
    scriptSha256: "9".repeat(64),
    releaseCommit: F.SHA,
    credentials: { sourceConnectionCredentialsPresent: false, repositoryAccess: "read-only" },
    host: "backup-restore-verify-x",
    scratchRoot: "/var/lib/aivo-restore/scratch",
    drillDir: "/var/lib/aivo-restore/scratch/drill-20260921T040000Z-42-abcdef012345",
    generatedAt: F.iso(6),
  };
}
const RESTORE_KEY = "restore-fixture-key-not-a-secret";
function restore({ patch = null, withKey = true, gateJob = null } = {}) {
  const r = referenceReceipt();
  if (patch) patch(r);
  const b = bytesOf(r);
  return { receiptBytes: b, sha256Sidecar: `${sha256Hex(b)}\n`, hmacSidecar: `${createHmac("sha256", RESTORE_KEY).update(b).digest("hex")}\n`, hmacKey: withKey ? RESTORE_KEY : null, liveImageDigest: null, gateJob, source: "restore-drill/receipt.json" };
}

function truth(statuses = {}) {
  const block = {};
  for (const k of ["sourceComplete", "realTrainingProven", "servingQualified", "productionAuthorized"]) block[k] = { status: statuses[k] ?? "PASS", evidenceAsOf: "2026-09-22", gates: statuses[k] && statuses[k] !== "PASS" ? [{ gate: `${k} fixture gate`, status: statuses[k] }] : [] };
  const doc = { runpodExecutionPathStatus: block };
  return { doc, sha256: sha256Hex(bytesOf(doc)), source: "docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json" };
}
/** The serving gate's evidence document, read from its producing run's artifact (bytes bound). */
function servingGate(over = {}, { provenance = null, run = {} } = {}) {
  const doc = {
    kind: SERVING_GATE_EVIDENCE_KIND,
    decision: "GO",
    observedAt: F.iso(0.1),
    requiredPools: ["aivo-tutor"],
    reasonCodes: [],
    pools: [{ modelId: "aivo-tutor", decision: "PASS", runtimeIdentity: "accepted", deploymentId: "dep_aivo-tutor", artifactDigest: SERVED, stage: "production" }],
    transactions: [{ modelId: "aivo-tutor", httpStatus: 200, deploymentId: "dep_aivo-tutor", artifactDigest: SERVED, runtimeArtifactDigest: SERVED, stage: "production", lane: "traffic" }],
    ...over,
  };
  if (doc.observedAt === undefined) delete doc.observedAt;
  const sha256 = sha256Hex(bytesOf(doc));
  const facts = runFacts({ id: 83000001, path: SERVING_GATE_PRODUCER.workflowPath, title: "Serving gate production", jobs: ["gate"], startedH: 0.15, completedH: 0.05, ...run });
  return { doc, sha256, source: "serving-gate.json", provenance: provenance ?? { verified: true, detail: "fixture: producing run read through the Actions API", run: facts, content: { artifact: SERVING_GATE_PRODUCER.artifact.name, file: SERVING_GATE_PRODUCER.artifact.file, sha256, fromArtifact: true } } };
}
const LEDGER_PRODUCER = { workflowPath: ".github/workflows/ci.yml", workflowId: 299163572, branches: ["main"], events: ["workflow_dispatch"], candidateBinding: "record-and-title", requiredJobs: ["ledger"], artifact: { name: "launch-ledger", file: "launch-ledger.json" } };
const BLOCK_LEDGER_PRODUCER = { workflowPath: ".github/workflows/launch-ledger-blocks.yml", workflowId: 77777777, branches: ["main"], events: ["workflow_dispatch"], candidateBinding: "record-and-title", bindAttempt: true, requiredJobs: ["produce"], artifact: { name: "launch-ledger-learnerDefects", file: "launch-ledger.json" } };
function ledger(over = {}) {
  return {
    schema: LAUNCH_LEDGER_SCHEMA,
    release: launchLedgerBinding({ ...CAND, schemaJournals: JOURNALS }),
    observedAt: F.iso(0.3),
    workflowRun: { id: "84000001", attempt: 1, path: LEDGER_PRODUCER.workflowPath },
    staging: { gitSha: F.SHA, status: "certified", evidenceRef: "deploy-staging run 1" },
    signedMobile: { gitSha: F.SHA, status: "pass", submitMode: "exact-id", iosBuildId: "ios-4711", androidBuildId: "android-4711", evidenceRef: "mobile-release run 2" },
    postImageCertification: { gitSha: F.SHA, status: "certified", executionMode: "post-image-http", evidenceRef: "build run 3" },
    learnerDefects: { gitSha: F.SHA, openP0: 0, evidenceRef: "tracker query", reviewer: "fixture-reviewer", reviewedAt: F.iso(0.3) },
    accessibilityMatrix: { gitSha: F.SHA, requiredCombos: 4, satisfiedCombos: 4, unsatisfied: [], evidenceRef: "a11y matrix run", reviewer: "fixture-reviewer", reviewedAt: F.iso(0.3) },
    focus: { gitSha: F.SHA, inclusive: false, evidenceRef: "fixture: reviewed non-Focus release scope" },
    analytics: { gitSha: F.SHA, schemaVersion: 1, ingestionHealthy: true, evidenceRef: "fixture: analytics producer" },
    ...over,
  };
}
function ledgerRecord(doc = ledger()) {
  const run = { ...runFacts({ id: 84000001, path: LEDGER_PRODUCER.workflowPath, title: `Launch ledger ${F.SHA}`, jobs: ["ledger"], startedH: 0.6, completedH: 0.2 }), attempt: 1, workflowId: LEDGER_PRODUCER.workflowId, headBranch: "main", event: "workflow_dispatch", headSha: "e".repeat(40) };
  const sha256 = sha256Hex(bytesOf(doc));
  return { doc, sha256, source: "fixture: API launch-ledger artifact", provenance: { verified: true, run, content: { ...LEDGER_PRODUCER.artifact, artifact: LEDGER_PRODUCER.artifact.name, sha256, fromArtifact: true, archiveDigest: `sha256:${"d".repeat(64)}`, createdAt: F.iso(0.25) } } };
}
const claims = ({ p0 = 0, p1 = 0, sha = F.SHA, mode = "release" } = {}) => ({
  findings: { mode, summary: { total: p0 + p1, p0, p1, p2: 0, p3: 0 }, findings: [...Array(p0)].map(() => ({ severity: "P0", file: "apps/web/src/components/marketing/Probe.tsx", line: 1, message: "universal coverage claim" })) },
  sha,
  observedAt: F.iso(0),
  source: "scripts/check-public-claims.mjs --root <candidate> --release",
});
function supportedServing() {
  const s = clone(SERVING);
  const cell = s.pools["aivo-tutor"].cells.find((c) => c.subject === "math" && c.gradeBand === "K-2");
  Object.assign(cell, { state: "supported", reason: "fixture: every required category passed + a signed stage decision", evidence: ["fixture"] });
  s.evidence.push({ path: "fixture", categoriesTotal: 14, categoriesPassed: 14, failedCategories: [] });
  return s;
}
/** One advertised slice (math / K-2 / en / US-CCSS, web), qualified by in-scope cleared rights + the supported cell of exactly that scope + the family journey executed on the web. */
const SYN_SLICE = "math-k-2-en-us-ccss-web";
function synMatrix() {
  const m = clone(MATRIX);
  m.slices = [{ id: SYN_SLICE, dimensions: { curriculum: ["us-ccss"], subject: ["math"], gradeBand: ["K-2"], language: ["en"], learningProfile: ["functioning:standard"], device: ["web"], connectivity: ["online"] }, advertised: true, links: { rights: "rights:us-ccss-k8-standards", evaluation: "eval:serving/aivo-tutor/math/k-2/en/us/us-ccss", journey: "journey.family-learning" } }];
  m.advertisedClaims = [{ id: "math-k2", state: "advertised", dimensions: ["gradeBand", "subject"], surfaces: ["web"], patterns: ["\\bK-2 math\\b"], slices: [SYN_SLICE] }];
  return m;
}

/** Requirements whose journeys exercise every evidence kind (the committed conditions, unchanged). */
function synReq() {
  const r = clone(REQ);
  // Fixture producers where the committed requirements declare a gap.
  for (const c of r.conditions) {
    if (c.kind === "protected-observation") c.producer.workflowId = 96000001;
    if (c.observationKind === "enrollment-runtime") {
      delete c.routeProducerGap;
      c.routeProducer = clone(ROUTE_PRODUCER);
    }
    if (c.kind === "launch-evidence-ledger") {
      delete c.producerGap;
      c.producer = clone(LEDGER_PRODUCER);
      for (const block of ["learnerDefects", "accessibilityMatrix", "focus", "analytics"]) c.blockProducers[block] = { producer: clone(LEDGER_PRODUCER) };
    }
    if (c.kind === "ops-drill" && DRILL_PRODUCERS[c.drillKind]) {
      delete c.producerGap;
      c.producer = clone(DRILL_PRODUCERS[c.drillKind]);
    }
    if (c.kind === "serving-gate") {
      delete c.producerGap;
      c.producer = clone(SERVING_GATE_PRODUCER);
    }
  }
  r.journeys = [
    {
      id: "journey.family-learning",
      title: "Family learning (fixture)",
      p11: "Account -> child -> Free/paid -> assessment -> lesson -> completion -> progress (fixture)",
      journeyManifestIds: ["learner-lesson-durable-completion"],
      checks: [
        { id: "free-choice", what: "Free choice", evidence: [{ kind: "p01-evidence", evidenceId: "ci", class: "ci-job-conclusion" }, { kind: "device-flows", platforms: ["android", "ios"], flows: ["activation-plan-free-one-tap.yaml"], component: "mobile" }] },
        { id: "lesson-staging", what: "Lesson on the deployed candidate", evidence: [{ kind: "p01-evidence", evidenceId: "e2e-api-ui", class: "ci-job-conclusion" }, { kind: "playwright-specs", source: "staging-journeys", class: "deployed", specs: [STAGING_SPEC] }] },
        { id: "parent-visible-progress", what: "Progress visible to the parent", evidence: [{ kind: "device-flows", platforms: ["android", "ios"], flows: ["learner-lesson-complete.yaml"], requireLedgerCheck: true, component: "mobile" }, { kind: "p01-evidence", evidenceId: "e2e-api-ui", class: "ci-in-process" }] },
        {
          id: "two-tenant-denial",
          what: "Two tenants, both directions",
          tenants: 2,
          evidence: [
            {
              kind: "playwright-specs",
              source: "staging-journeys",
              class: "deployed",
              specs: [STAGING_SPEC, TENANT_B_SPEC],
              twoTenantCases: [
                { spec: STAGING_SPEC, title: A_DENIED_B, direction: "a-denied-b" },
                { spec: TENANT_B_SPEC, title: B_DENIED_A, direction: "b-denied-a" },
              ],
            },
            { kind: "p01-evidence", evidenceId: "e2e-api-ui", class: "ci-in-process", twoTenantCases: [{ spec: TENANT_B_SPEC, title: B_DENIED_A, direction: "b-denied-a" }] },
          ],
        },
        { id: "adult-plans", what: "Weekly plans", evidence: [{ kind: "db-suites", service: "family-svc", suites: ["test/weekly-plans.test.ts"] }] },
      ],
    },
    {
      id: "journey.curriculum-context",
      title: "Curriculum context (fixture)",
      p11: "LMS connector and adult-supplied plans (fixture)",
      journeyManifestIds: ["classroom-sync"],
      checks: [
        { id: "lms-connector-live", what: "Live connector", scopeable: true, evidence: [{ kind: "execution-record", source: "live-provider:google-classroom", class: "deployed", suites: [LIVE_SUITE], requiresRealEnvironment: true, producer: clone(LIVE_PRODUCER) }] },
        { id: "public-claims-honest", what: "Honest copy", realServiceRequired: false, evidence: [{ kind: "condition-ref", condition: "claims.public-audit" }] },
      ],
    },
  ];
  return r;
}
const SYN_REQ = synReq();

/** The complete world: evaluateCertificate(input()) is FULL_GO. Every test changes ONE thing. */
function input({ pair = BASE, requirements = SYN_REQ } = {}) {
  const { pre, post } = pair;
  return {
    requirements: clone(requirements),
    requirementsSha256: sha256Hex(bytesOf(requirements)),
    candidate: { sha: F.SHA, manifest: { doc: clone(CAND.manifest.doc), sha256: MANIFEST_SHA, source: "release-manifest.json" }, dbManifest: F.DB_CERT, schemaJournals: clone(JOURNALS), modelTruth: truth(), enrollmentDeployments: FIXTURE_DEPLOYMENTS, enrollmentPolicy: FIXTURE_POLICY, authRequirementsSha256: FIXTURE_AUTH_DIGEST },
    p01: {
      policy: F.policy(),
      policySha256: F.POLICY_SHA,
      hmacKey: F.HMAC_KEY,
      preMutation: { source: "pre-mutation-verdict.json", verdict: clone(pre), provenance: null },
      postRollout: { source: "post-rollout-verdict.json", verdict: clone(post), provenance: null },
    },
    evidence: {
      protectedObservations: requirements.conditions.filter((c) => c.kind === "protected-observation").map(protectedFixture),
      enrollmentRoutes: routeFixture(),
      authTraceability: { doc: { launchAuthVerdict: "pass", authTraceability: { schema: "aivo.auth-traceability/v1", verdict: "pass", blocked: 0, requirementsSha256: FIXTURE_AUTH_DIGEST, rows: [{ launchStatus: "SATISFIED", records: [{ status: "verified", execution: { candidateSha: F.SHA, checkoutSha: F.SHA } }] }] } }, provenance: { verified: true, via: "p01-accepted-run", runId: post.evidence.find((e) => e.id === "staging").runId } },
      dbAttestation: { doc: clone(DB_ATT), sha256: sha256Hex(bytesOf(DB_ATT)), source: "db-certification-attestation.json" },
      launchLedger: ledgerRecord(),
      modelAudit: auditRecord(),
      servingGate: servingGate(),
      restore: restore(),
      journeyExecutions: [staging(post), liveRecord()],
      deviceCertifications: ["android", "ios"].map((p) => ({ doc: clone(CERTS[p]), sha256: sha256Hex(bytesOf(CERTS[p])), source: `e2e-certification-${p}.json` })),
      opsDrills: Object.keys(DRILLS).map((k) => drill(k)),
      preparedPackages: { [P09]: { executed: true, status: "executed", executedAt: F.iso(300) } },
      publicClaims: claims(),
      coverage: { matrix: synMatrix(), servingMatrix: supportedServing(), fileExists: exists, source: "docs/release/launch-coverage-matrix.json", sha256: "c".repeat(64) },
    },
    scope: clone(SCOPE_DOC),
    evaluator: { mode: "online", runId: "91000001" },
    inputDigests: { requirements: sha256Hex(bytesOf(requirements)) },
    now: F.NOW,
  };
}

/** Titles the COMMITTED staging lane names for its two-tenant cases (e2e/tests/staging/parent-write-journeys.spec.ts). */
const STAGING_B_DENIED_A = "a second-tenant parent is refused the first tenant's learner (read and write)";

/**
 * The complete world under the COMMITTED requirements: the staging report
 * carries the committed staging lane's cases in BOTH directions, and ci.yml's
 * real-service-journeys run published both P11 real-service records.
 */
function committedInput() {
  const i = input({ requirements: REQ });
  i.evidence.journeyExecutions[0] = staging(i.p01.postRollout.verdict, {
    specs: { [STAGING_SPEC]: ["expected", "expected", "expected", "expected"], [TENANT_B_SPEC]: ["expected"] },
    titles: { [STAGING_SPEC]: ["adaptive baseline start persists a session and serves a render-safe item", "respond writes server-side and a FRESH start resumes the same run", A_DENIED_B, STAGING_B_DENIED_A], [TENANT_B_SPEC]: B_DENIED_A },
  });
  i.evidence.journeyExecutions.push(...Object.keys(CI_JOURNEY_RECORDS).map((source) => ciJourneyRecord(source)));
  return i;
}

const dump = (c) => JSON.stringify({ outcome: c.outcome, reasons: c.reasons, bad: c.conditions.filter((x) => x.status !== STATUS.SATISFIED).map((x) => ({ id: x.id, status: x.status, reasons: x.reasons.slice(0, 4) })) }, null, 2);
/** Status of a condition ("id") or a journey check ("journey.id/check"). */
function statusAt(cert, path) {
  const [id, check] = path.split("/");
  const c = cert.conditions.find((x) => x.id === id);
  assert.ok(c, `no condition ${id}`);
  if (!check) return c;
  const ch = c.checks.find((x) => x.id === check);
  assert.ok(ch, `no check ${path}`);
  return ch;
}
const eachEvidence = (i, fn) => {
  fn(i);
  return i;
};

/**
 * Change one thing; the certificate is never FULL_GO, the named condition
 * carries the expected status and reason code, and the outcome is the one
 * the status algebra assigns.
 */
function assertNotGo(mutate, { path, status = null, outcome = null, code = null }) {
  const i = input();
  mutate(i);
  const cert = evaluateCertificate(i);
  assert.notEqual(cert.outcome, OUTCOME.FULL_GO, dump(cert));
  if (outcome) assert.equal(cert.outcome, outcome, dump(cert));
  const at = statusAt(cert, path);
  if (status) assert.equal(at.status, status, `${path}: ${JSON.stringify(at.reasons ?? at, null, 2)}`);
  if (code) assert.ok(cert.reasonCodes.some((r) => r.endsWith(`:${code}`)), `${code} not in ${JSON.stringify(cert.reasonCodes)}`);
  return cert;
}

// ── fixture sanity ─────────────────────────────────────────────────────────

describe("fixture: the P01 verdicts come from the real evaluator", () => {
  test("pre-mutation PHASE_PASS and post-rollout ROLLOUT_VERIFIED for the same run and candidate", () => {
    assert.equal(BASE.pre.decision, DECISION.PHASE_PASS, JSON.stringify(BASE.pre.reasons));
    assert.equal(BASE.post.decision, DECISION.ROLLOUT_VERIFIED, JSON.stringify(BASE.post.reasons));
    assert.equal(BASE.post.evaluator.runId, BASE.pre.evaluator.runId);
    assert.equal(BASE_MODEL_NA.post.decision, DECISION.ROLLOUT_VERIFIED_PARTIAL, JSON.stringify(BASE_MODEL_NA.post.reasons));
  });

  test("the fixture requirements are a valid requirements document (every reference resolves)", () => {
    assert.deepEqual(validateRequirements(SYN_REQ, depsFor(ROOT)), []);
  });
});

function depsFor(root) {
  const policy = JSON.parse(readFileSync(join(root, "scripts/ci/candidate-evidence-policy.json"), "utf8"));
  const jm = parseYamlLite(readFileSync(join(root, "e2e/journeys/journey-manifest.yaml"), "utf8"));
  return {
    fileExists: (p) => existsSync(join(root, p)) || FIXTURE_WORKFLOWS.has(p),
    readFile: (p) => (existsSync(join(root, p)) ? readFileSync(join(root, p), "utf8") : null),
    p01EvidenceIds: new Set(policy.evidence.map((e) => e.id)),
    dbManifest: F.DB_CERT.manifest,
    journeyManifestIds: new Set(jm.journeys.map((j) => j.id)),
    maestroFlows: new Set(readdirSync(join(root, "apps/mobile/.maestro/flows"))),
  };
}

// ── FULL_GO ────────────────────────────────────────────────────────────────

describe("FULL_GO is reachable only with complete, real, fresh evidence bound to the candidate", () => {
  test("the complete world is FULL_GO, and the invariant re-proves it from the certificate alone", () => {
    const cert = evaluateCertificate(input());
    assert.equal(cert.outcome, OUTCOME.FULL_GO, dump(cert));
    assert.deepEqual(fullGoInvariantProblems(cert), []);
    assert.deepEqual(cert.reasons, []);
    assert.equal(cert.summary.satisfied, cert.summary.conditions);
    for (const c of cert.conditions) assert.equal(c.status, STATUS.SATISFIED, c.id);
    // Bound identity: SHA, manifest, image digests, schema, model image, P01 decision.
    assert.equal(cert.schema, CERTIFICATE_SCHEMA);
    assert.equal(cert.candidate.sha, F.SHA);
    assert.equal(cert.candidate.manifest.sha256, MANIFEST_SHA);
    assert.equal(cert.candidate.manifest.images["model-serving-svc"], CAND.manifest.doc.images["model-serving-svc"].digest);
    assert.equal(cert.candidate.model.servingImage, CAND.manifest.doc.images["model-serving-svc"].digest);
    assert.deepEqual(cert.candidate.schema.map((s) => s.journal).sort(), Object.keys(JOURNALS).sort());
    assert.equal(cert.p01.postRollout.decision, DECISION.ROLLOUT_VERIFIED);
    assert.equal(cert.p01.postRollout.verdictSha256, BASE.post.integrity.sha256);
    assert.deepEqual(cert.scope.supportedScope, [SYN_SLICE]);
    assert.ok(cert.evidenceAge.oldestAgeHours > 0);
    assert.equal(statusAt(cert, "db.real-postgres-certification").bound, true, "the attestation is the bytes P01 judged");
  });

  test("without the restore key, the C08 gate job of the certified deploy run vouches for the receipt", () => {
    const i = input();
    i.evidence.restore = restore({ withKey: false, gateJob: { job: "verify-restore-drill", conclusion: "success", runId: String(F.CURRENT_RUN.id) } });
    const cert = evaluateCertificate(i);
    assert.equal(cert.outcome, OUTCOME.FULL_GO, dump(cert));
    assert.match(statusAt(cert, "ops.restore-pitr").signature, /verify-restore-drill of deploy-production run 900000001/);
    // ...but a failed gate job, or the gate job of ANOTHER run, does not.
    for (const gateJob of [{ job: "verify-restore-drill", conclusion: "failure", runId: String(F.CURRENT_RUN.id) }, { job: "verify-restore-drill", conclusion: "success", runId: "12345" }]) {
      i.evidence.restore = restore({ withKey: false, gateJob });
      const c = evaluateCertificate(i);
      assert.equal(statusAt(c, "ops.restore-pitr").status, STATUS.UNVERIFIABLE);
      assert.equal(c.outcome, OUTCOME.HOLD);
    }
  });

  test("the committed requirements can never be FULL_GO today: declared producer gaps HOLD, and a declared producer accepts only its own runs", () => {
    const cert = evaluateCertificate(committedInput());
    assert.equal(cert.outcome, OUTCOME.HOLD);
    const notSatisfied = cert.conditions.filter((c) => c.status !== STATUS.SATISFIED).map((c) => c.id).sort();
    // Merged truth (g2 + g3a + g3b): the drills and the serving gate have
    // declared producers the fixture records do not come from; the two-tenant,
    // two-replica SSE and enquiry checks rest on the ci.yml real-service
    // records (committedInput carries them); the learning and connector-contract
    // checks rest on the P07 legs. focus.candidate-certification's producer
    // workflowId is now registered, while enrollment routes (384682702 vs fixture
    // 96000002), launch-ledger blocks, drills, serving gate, and live LMS remain
    // unsatisfied against the committed requirements.
    assert.deepEqual(
      notSatisfied,
      [
        "enrollment.runtime-enforcement",
        "journey.curriculum-context",
        "model.serving-gate",
        "ops.alert-routing",
        "ops.capacity-cost-limits",
        "ops.incident-runbooks",
        "ops.model-rollback",
        "release.launch-evidence-ledger",
      ],
      dump(cert),
    );
    // g2: every drill and the serving gate now have a declared producer. The
    // (fixture) records name runs of OTHER workflows and carry no bytes from
    // the producer's artifact: never evidence, HOLD — and no producer gap left.
    for (const id of ["ops.model-rollback", "ops.alert-routing", "ops.capacity-cost-limits", "ops.incident-runbooks", "model.serving-gate"]) {
      const c = statusAt(cert, id);
      assert.equal(c.outcomeClass, OUTCOME_CLASS.HOLD, id);
      assert.ok(c.reasons.some((r) => r.code === REASON.RUN_NOT_PRODUCER), `${id}: ${JSON.stringify(c.reasons)}`);
      assert.ok(c.reasons.some((r) => r.code === REASON.CONTENT_MISMATCH), `${id}: the record's bytes are not the producer's artifact`);
      assert.ok(!c.reasons.some((r) => r.code === REASON.PRODUCER_MISSING), `${id} has a producer now`);
    }
    // Until a real producing run exists the condition is BLOCKED_REAL_ENV — never satisfied, never a pass.
    const noRuns = input({ requirements: REQ });
    noRuns.evidence.opsDrills = noRuns.evidence.opsDrills.filter((d) => d.doc.drillKind === "deployment-rollback");
    noRuns.evidence.servingGate = null;
    const blocked = evaluateCertificate(noRuns);
    for (const id of ["ops.model-rollback", "ops.alert-routing", "ops.incident-runbooks", "model.serving-gate"]) {
      assert.equal(statusAt(blocked, id).status, STATUS.MISSING, id);
      assert.equal(statusAt(blocked, id).outcomeClass, OUTCOME_CLASS.BLOCKED, id);
    }
    // The capacity drill also needs the executed P09 funded drill (prepared, never executed here).
    assert.equal(statusAt(blocked, "ops.capacity-cost-limits").status, STATUS.MISSING);
    // The one drill with a producer (rollback.yml) is satisfied by its bound run.
    assert.equal(statusAt(cert, "ops.deployment-rollback").status, STATUS.SATISFIED);
    // A declared live producer rejects the fixture's other workflow, not an operator-positive file.
    const gaps = [
      "journey.curriculum-context/lms-connector-live",
    ];
    for (const path of gaps) {
      const ch = statusAt(cert, path);
      assert.equal(ch.status, STATUS.RED, path);
      assert.equal(ch.outcomeClass, OUTCOME_CLASS.HOLD, path);
      assert.ok(ch.reasons.some((r) => r.code === REASON.RUN_NOT_PRODUCER), path);
    }
    // Every other committed check was satisfied by the fixture's evidence kinds.
    for (const j of cert.conditions.filter((c) => c.kind === "journey")) {
      for (const ch of j.checks) if (!gaps.includes(`${j.id}/${ch.id}`)) assert.equal(ch.status, STATUS.SATISFIED, `${j.id}/${ch.id}: ${JSON.stringify(ch.reasons)}`);
    }
    // The P07 learning-svc and integration-svc legs are producers now: their
    // per-suite attestations (ci-real-db) satisfy the learning checks, so the
    // family-learning journey — and the coverage slice resting on it — can be
    // satisfied by real evidence. The LMS connector contract, disconnect /
    // data delete and the credential-refresh bounded retry included, rests on
    // the integration-svc attestation with no declared gap left; the
    // curriculum-context journey still HOLDs on the live-provider gap alone.
    const attested = (path, service) => statusAt(cert, path).evidence.find((e) => e.kind === "db-suites" && e.ref === service);
    for (const path of ["journey.family-learning/simultaneous-submissions", "journey.family-learning/durable-completion-recovery"]) {
      assert.equal(statusAt(cert, path).status, STATUS.SATISFIED, path);
      assert.equal(attested(path, "learning-svc")?.status, STATUS.SATISFIED, `${path}: the learning-svc P07 attestation`);
      assert.equal(attested(path, "learning-svc")?.evidenceClass, "ci-real-db");
    }
    const connector = "journey.curriculum-context/lms-connector-contract";
    assert.equal(statusAt(cert, connector).status, STATUS.SATISFIED, connector);
    assert.equal(attested(connector, "integration-svc")?.status, STATUS.SATISFIED);
    assert.equal(attested(connector, "integration-svc")?.evidenceClass, "ci-real-db");
    const connectorItems = REQ.journeys.find((j) => j.id === "journey.curriculum-context").checks.find((c) => c.id === "lms-connector-contract").evidence;
    assert.ok(!connectorItems.some((e) => e.kind === "producer-gap"), "the connector contract declares no producer gap");
    const connectorSuites = connectorItems.find((e) => e.kind === "db-suites" && e.service === "integration-svc").suites;
    for (const suite of ["src/__tests__/connection-disconnect-data-delete.test.ts", "src/__tests__/connection-credential-refresh-retry.test.ts"]) {
      assert.ok(connectorSuites.includes(suite), `the connector contract rests on ${suite}`);
    }
    assert.equal(statusAt(cert, "journey.family-learning").status, STATUS.SATISFIED);
    assert.equal(statusAt(cert, "coverage.launch-matrix").status, STATUS.SATISFIED);
  });

  test("the LMS connector contract rests on the integration-svc P07 leg: without it, or without its disconnect / credential-retry suites, it is not satisfied", () => {
    const connector = "journey.curriculum-context/lms-connector-contract";
    const withoutLeg = input({ requirements: REQ });
    withoutLeg.evidence.dbAttestation.doc.services = withoutLeg.evidence.dbAttestation.doc.services.filter((s) => s.service !== "integration-svc");
    assert.notEqual(statusAt(evaluateCertificate(withoutLeg), connector).status, STATUS.SATISFIED);
    for (const suite of ["src/__tests__/connection-disconnect-data-delete.test.ts", "src/__tests__/connection-credential-refresh-retry.test.ts"]) {
      const i = input({ requirements: REQ });
      const leg = i.evidence.dbAttestation.doc.services.find((s) => s.service === "integration-svc");
      leg.suites = leg.suites.filter((x) => x.file !== suite);
      const cert = evaluateCertificate(i);
      assert.notEqual(statusAt(cert, connector).status, STATUS.SATISFIED, suite);
      // The P07 condition itself refuses an attestation missing a required suite.
      const p07 = statusAt(cert, "db.real-postgres-certification");
      assert.notEqual(p07.status, STATUS.SATISFIED, suite);
      assert.ok(JSON.stringify(p07.reasons).includes(suite), `${suite}: ${JSON.stringify(p07.reasons)}`);
      // A skipped case is never a pass either.
      const j = input({ requirements: REQ });
      const skipped = j.evidence.dbAttestation.doc.services.find((s) => s.service === "integration-svc").suites.find((x) => x.file === suite);
      skipped.counts = { ...skipped.counts, skipped: 1 };
      assert.notEqual(statusAt(evaluateCertificate(j), connector).status, STATUS.SATISFIED, `${suite} with a skipped case`);
    }
  });

  test("the learning checks rest on the learning-svc P07 leg: without it in the attestation they are not satisfied", () => {
    const i = input({ requirements: REQ });
    const doc = i.evidence.dbAttestation.doc;
    doc.services = doc.services.filter((s) => s.service !== "learning-svc");
    const cert = evaluateCertificate(i);
    for (const path of ["journey.family-learning/simultaneous-submissions", "journey.family-learning/durable-completion-recovery"]) {
      assert.notEqual(statusAt(cert, path).status, STATUS.SATISFIED, path);
    }
    assert.notEqual(statusAt(cert, "journey.family-learning").status, STATUS.SATISFIED);
  });
});

// ── unknown ────────────────────────────────────────────────────────────────

describe("unknown evidence is never a pass", () => {
  const cases = [
    ["no post-rollout verdict exists (the candidate was never installed)", (i) => (i.p01.postRollout = { source: null }), { path: "release.post-rollout-verdict", status: STATUS.MISSING, outcome: OUTCOME.BLOCKED_REAL_ENV, code: REASON.VERDICT_MISSING }],
    ["the post-rollout verdict could not be read", (i) => (i.p01.postRollout = { source: "run 1 (API)", verdict: null, readError: "HTTP 404" }), { path: "release.post-rollout-verdict", status: STATUS.UNVERIFIABLE, outcome: OUTCOME.HOLD, code: REASON.VERDICT_UNREADABLE }],
    ["the verdict's provenance is not established (no run identity, no HMAC key)", (i) => (i.p01.hmacKey = null), { path: "release.post-rollout-verdict", status: STATUS.UNVERIFIABLE, outcome: OUTCOME.HOLD, code: REASON.VERDICT_INVALID }],
    ["a model-program result is UNKNOWN", (i) => (i.candidate.modelTruth = truth({ servingQualified: "UNKNOWN" })), { path: "model.program-truth", status: STATUS.UNVERIFIABLE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_UNVERIFIABLE }],
    ["the serving gate carries no observation time", (i) => (i.evidence.servingGate = servingGate({ observedAt: undefined })), { path: "model.serving-gate", status: STATUS.UNVERIFIABLE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_UNVERIFIABLE }],
    ["a restore receipt nobody verified (no key, no gate job)", (i) => (i.evidence.restore = restore({ withKey: false })), { path: "ops.restore-pitr", status: STATUS.UNVERIFIABLE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_UNVERIFIABLE }],
    ["an ops drill whose workflow run was not verified", (i) => (i.evidence.opsDrills[0] = drill("deployment-rollback", {}, { provenance: { verified: false, detail: "operator-supplied file" } })), { path: "ops.deployment-rollback", status: STATUS.UNVERIFIABLE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_UNVERIFIABLE }],
    ["the audited public copy's commit is unknown (a dirty checkout)", (i) => (i.evidence.publicClaims = claims({ sha: null })), { path: "claims.public-audit", status: STATUS.UNVERIFIABLE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_UNVERIFIABLE }],
    ["the public-claims audit ran per-change, not in release mode (advertised claims on unqualified slices were not judged)", (i) => (i.evidence.publicClaims = claims({ mode: "change" })), { path: "claims.public-audit", status: STATUS.UNVERIFIABLE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_UNVERIFIABLE }],
    ["the candidate's migration journals are unavailable", (i) => (i.candidate.schemaJournals = null), { path: "db.real-postgres-certification", status: STATUS.UNVERIFIABLE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_UNVERIFIABLE }],
    ["no release manifest binds the image digests", (i) => (i.candidate.manifest = null), { path: "release.identity", status: STATUS.MISSING, code: REASON.MANIFEST_MISSING }],
    ["no P07 attestation was supplied", (i) => (i.evidence.dbAttestation = null), { path: "db.real-postgres-certification", status: STATUS.MISSING, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_MISSING }],
    ["no device certification for one platform", (i) => (i.evidence.deviceCertifications = i.evidence.deviceCertifications.filter((c) => c.doc.platform !== "ios")), { path: "journey.family-learning/free-choice", status: STATUS.MISSING, outcome: OUTCOME.BLOCKED_REAL_ENV, code: REASON.EVIDENCE_MISSING }],
    ["no live-provider execution record", (i) => (i.evidence.journeyExecutions = i.evidence.journeyExecutions.filter((r) => r.doc.source !== "live-provider:google-classroom")), { path: "journey.curriculum-context/lms-connector-live", status: STATUS.MISSING, outcome: OUTCOME.BLOCKED_REAL_ENV }],
    ["the public-claims audit was not run", (i) => (i.evidence.publicClaims = null), { path: "claims.public-audit", status: STATUS.MISSING, outcome: OUTCOME.HOLD }],
    ["a live-provider report whose producing run was not verified (a file on an operator's disk)", (i) => (i.evidence.journeyExecutions[1] = liveRecord({ provenance: { verified: false, detail: "operator-supplied file" } })), { path: "journey.curriculum-context/lms-connector-live", status: STATUS.UNVERIFIABLE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_UNVERIFIABLE }],
    ["a staging report with no provenance at all", (i) => delete i.evidence.journeyExecutions[0].provenance, { path: "journey.family-learning/lesson-staging", status: STATUS.UNVERIFIABLE, outcome: OUTCOME.HOLD }],
  ];
  for (const [name, mutate, want] of cases) test(name, () => assertNotGo(mutate, want));

  test("a missing post-rollout verdict makes every verdict-read evidence unavailable, never assumed", () => {
    const i = input();
    i.p01.postRollout = { source: null };
    const cert = evaluateCertificate(i);
    const ch = statusAt(cert, "journey.family-learning/lesson-staging");
    assert.equal(ch.status, STATUS.MISSING);
    assert.ok(ch.reasons.some((r) => r.code === REASON.VERDICT_NOT_ACCEPTED));
    assert.equal(cert.p01.postRollout.decision, null);
    assert.ok(fullGoInvariantProblems(cert).some((p) => /not ROLLOUT_VERIFIED/.test(p)));
  });
});

// ── red ────────────────────────────────────────────────────────────────────

describe("red evidence HOLDs", () => {
  const cases = [
    ["the post-rollout verdict is HOLD", (i) => (i.p01.postRollout.verdict = F.releaseVerdict({ runId: F.CURRENT_RUN.id, decision: DECISION.HOLD, hmacKey: F.HMAC_KEY })), { path: "release.post-rollout-verdict", status: STATUS.RED, outcome: OUTCOME.HOLD, code: REASON.VERDICT_HOLD }],
    ["a P07 service verdict FAIL", (i) => (i.evidence.dbAttestation.doc.services[0].verdict = "FAIL"), { path: "db.real-postgres-certification", status: STATUS.RED, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_RED }],
    ["a staging journey case failed", (i) => (i.evidence.journeyExecutions[0] = staging(i.p01.postRollout.verdict, { specs: { [STAGING_SPEC]: ["expected", "unexpected"] } })), { path: "journey.family-learning/lesson-staging", status: STATUS.RED, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_RED }],
    ["a device flow failed", (i) => (i.evidence.deviceCertifications[0].doc = deviceCert("android", { patch: (d) => (d.flows.find((f) => f.flow === "learner-lesson-complete").status = "failed") })), { path: "journey.family-learning/parent-visible-progress", status: STATUS.RED, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_RED }],
    ["the flow passed on the device but the parent's server ledger check did not", (i) => (i.evidence.deviceCertifications[1].doc = deviceCert("ios", { patch: (d) => (d.flows.find((f) => f.flow === "learner-lesson-complete").ledgerCheck = "failed") })), { path: "journey.family-learning/parent-visible-progress", status: STATUS.RED, outcome: OUTCOME.HOLD }],
    ["one P0 public-claims finding", (i) => (i.evidence.publicClaims = claims({ p0: 1 })), { path: "claims.public-audit", status: STATUS.RED, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_RED }],
    ["the serving gate HOLDs", (i) => (i.evidence.servingGate = servingGate({ decision: "HOLD", reasonCodes: ["canary-failed"] })), { path: "model.serving-gate", status: STATUS.RED, outcome: OUTCOME.HOLD }],
    ["productionAuthorized is HOLD in the model program truth", (i) => (i.candidate.modelTruth = truth({ productionAuthorized: "HOLD" })), { path: "model.program-truth", status: STATUS.RED, outcome: OUTCOME.HOLD }],
    ["the committed launch matrix: advertised slices whose evaluation FAILED", (i) => (i.evidence.coverage = { ...i.evidence.coverage, matrix: clone(MATRIX), servingMatrix: clone(SERVING) }), { path: "coverage.launch-matrix", status: STATUS.RED, outcome: OUTCOME.HOLD, code: "coverage-evaluation-failed" }],
    ["an open learner P0 defect in the launch ledger", (i) => (i.evidence.launchLedger.doc = ledger({ learnerDefects: { gitSha: F.SHA, openP0: 1 } })), { path: "release.launch-evidence-ledger", status: STATUS.RED, outcome: OUTCOME.HOLD }],
    ["an ops drill that failed", (i) => (i.evidence.opsDrills[2] = drill("alert-routing", { outcome: "failed" })), { path: "ops.alert-routing", status: STATUS.RED, outcome: OUTCOME.HOLD }],
    ["an ops drill whose producing run never ran the measured job (measurements come from the run, never the record)", (i) => (i.evidence.opsDrills[4] = drill("incident-exercise", { measurements: { runbooksExercised: 6, timeToMitigateSeconds: 60 } }, { run: { jobs: [] } })), { path: "ops.incident-runbooks", status: STATUS.RED, outcome: OUTCOME.HOLD, code: REASON.RUN_INPUTS }],
    ["a supplied model audit that its own evaluator HOLDs", (i) => (i.evidence.modelAudit = (() => { const doc = { ...F.modelAudit(), kind: "aivo.production-model-audit/2" }; return { doc, sha256: sha256Hex(bytesOf(doc)), source: "model-readiness.json" }; })()), { path: "model.production-readiness-audit", status: STATUS.RED, outcome: OUTCOME.HOLD }],
    ["a model audit of the wrong kind", (i) => (i.evidence.modelAudit = { doc: { ...F.modelAudit(), kind: "aivo.production-model-audit/1" }, sha256: "0".repeat(64), source: "x" }), { path: "model.production-readiness-audit", status: STATUS.RED, outcome: OUTCOME.HOLD }],
  ];
  for (const [name, mutate, want] of cases) test(name, () => assertNotGo(mutate, want));

  test("a red condition referenced by a journey check makes that check red too", () => {
    const i = input();
    i.evidence.publicClaims = claims({ p1: 2 });
    const cert = evaluateCertificate(i);
    assert.equal(statusAt(cert, "journey.curriculum-context/public-claims-honest").status, STATUS.RED);
  });
});

// ── skipped ────────────────────────────────────────────────────────────────

describe("skipped evidence HOLDs (every required case must execute)", () => {
  test("a P07 attestation with skipped cases", () => {
    assertNotGo((i) => {
      const doc = dbAtt({ skipped: 1 });
      i.evidence.dbAttestation = { doc, sha256: sha256Hex(bytesOf(doc)), source: "x" };
    }, { path: "db.real-postgres-certification", status: STATUS.SKIPPED, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_SKIPPED });
  });
  test("a skipped staging journey case", () => {
    assertNotGo((i) => (i.evidence.journeyExecutions[0] = staging(i.p01.postRollout.verdict, { specs: { [STAGING_SPEC]: ["expected", "skipped"] } })), { path: "journey.family-learning/lesson-staging", status: STATUS.SKIPPED, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_SKIPPED });
  });
  test("the gated live-provider suite skipped (no sandbox credentials — today's state)", () => {
    assertNotGo((i) => (i.evidence.journeyExecutions[1] = liveRecord({ statuses: ["skipped", "pending"] })), { path: "journey.curriculum-context/lms-connector-live", status: STATUS.SKIPPED, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_SKIPPED });
  });
  test("a spec the staging report never executed is not-executed, not passed", () => {
    assertNotGo((i) => (i.evidence.journeyExecutions[0] = staging(i.p01.postRollout.verdict, { specs: { "tests/staging/other.spec.ts": ["expected"] } })), { path: "journey.family-learning/lesson-staging", status: STATUS.MISSING, code: REASON.EVIDENCE_NOT_EXECUTED });
  });
  test("a device flow not executed", () => {
    assertNotGo((i) => (i.evidence.deviceCertifications[0].doc = deviceCert("android", { patch: (d) => (d.flows.find((f) => f.flow === "activation-plan-free-one-tap").status = "not-executed") })), { path: "journey.family-learning/free-choice", outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_SKIPPED });
  });
});

// ── waived ─────────────────────────────────────────────────────────────────

describe("waived evidence is never a pass", () => {
  test("a restore drill waived in the P01 promotion: the certificate HOLDs even though P01 verified a ROLLOUT_VERIFIED_PARTIAL rollout", () => {
    const scope = F.fullScope({ waivers: [{ gate: "restore-drill", justification: "bootstrap: first drill receipt not yet published" }] });
    const pair = p01Pair({ scope });
    assert.equal(pair.post.decision, DECISION.ROLLOUT_VERIFIED_PARTIAL);
    const cert = evaluateCertificate(input({ pair }));
    assert.equal(statusAt(cert, "ops.restore-pitr").status, STATUS.WAIVED);
    assert.equal(cert.outcome, OUTCOME.HOLD, dump(cert));
    assert.ok(cert.reasonCodes.includes(`ops.restore-pitr:${REASON.EVIDENCE_WAIVED}`));
  });

  test("a branch-governance or Clerk-matrix waiver in the promotion HOLDs the certificate (P01 verified it as ROLLOUT_VERIFIED_PARTIAL)", () => {
    for (const gate of ["branch-governance", "clerk-matrix"]) {
      const pair = p01Pair({ scope: F.fullScope({ waivers: [{ gate, justification: "fixture: emergency promotion under an approved waiver" }] }) });
      assert.equal(pair.post.decision, DECISION.ROLLOUT_VERIFIED_PARTIAL, gate);
      const cert = evaluateCertificate(input({ pair }));
      assert.equal(cert.outcome, OUTCOME.HOLD, gate);
      assert.ok(cert.reasons.some((r) => r.code === REASON.EVIDENCE_WAIVED && r.detail.includes(gate)), JSON.stringify(cert.reasons));
    }
  });

  test("a component the P01 verdict treated as not applicable, with no certificate constraint, is red", () => {
    const cert = evaluateCertificate(input({ pair: BASE_MODEL_NA }));
    assert.equal(cert.outcome, OUTCOME.HOLD);
    for (const id of ["model.production-readiness-audit", "model.serving-gate", "model.program-truth", "ops.model-rollback"]) {
      assert.equal(statusAt(cert, id).status, STATUS.RED, id);
      assert.ok(statusAt(cert, id).reasons.some((r) => r.code === REASON.NOT_APPLICABLE_UNJUSTIFIED), id);
    }
  });
});

// ── stale ──────────────────────────────────────────────────────────────────

describe("stale evidence HOLDs", () => {
  const cases = [
    ["a post-rollout verdict older than 72h", (i) => (i.now = F.NOW + 73 * H), { path: "release.post-rollout-verdict", status: STATUS.STALE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_STALE }],
    ["a serving gate observed 25h ago", (i) => (i.evidence.servingGate = servingGate({ observedAt: F.iso(25) }, { run: { startedH: 25.1, completedH: 24.9 } })), { path: "model.serving-gate", status: STATUS.STALE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_STALE }],
    ["a serving gate observed before this rollout finished", (i) => (i.evidence.servingGate = servingGate({ observedAt: F.iso(1) }, { run: { startedH: 1.1, completedH: 0.9 } })), { path: "model.serving-gate", status: STATUS.STALE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_STALE }],
    ["a serving gate dated in the future", (i) => (i.evidence.servingGate = servingGate({ observedAt: F.iso(-2) }, { run: { startedH: -1.9, completedH: -2.1 } })), { path: "model.serving-gate", status: STATUS.STALE, outcome: OUTCOME.HOLD }],
    ["a restore receipt older than 48h", (i) => (i.evidence.restore = restore({ patch: (r) => (r.generatedAt = F.iso(49)) })), { path: "ops.restore-pitr", status: STATUS.STALE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_STALE }],
    ["an ops drill executed 91 days ago", (i) => (i.evidence.opsDrills[1] = drill("model-rollback", {}, { at: 91 * 24 })), { path: "ops.model-rollback", status: STATUS.STALE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_STALE }],
    ["a staging journey report 8 days old", (i) => (i.evidence.journeyExecutions[0] = staging(i.p01.postRollout.verdict, { startTime: F.iso(8 * 24) })), { path: "journey.family-learning/lesson-staging", status: STATUS.STALE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_STALE }],
    ["a P07 attestation older than 168h", (i) => (i.now = F.NOW + 150 * H), { path: "db.real-postgres-certification", status: STATUS.STALE, outcome: OUTCOME.HOLD }],
  ];
  for (const [name, mutate, want] of cases) test(name, () => assertNotGo(mutate, want));
});

// ── rehearsal ──────────────────────────────────────────────────────────────

describe("rehearsal-only evidence is BLOCKED_REAL_ENV, never satisfied", () => {
  const cases = [
    ["a restore from the basebackup-archive rehearsal source", (i) => (i.evidence.restore = restore({ patch: (r) => (r.restoreSource = "basebackup-archive") })), { path: "ops.restore-pitr", status: STATUS.REHEARSAL, outcome: OUTCOME.BLOCKED_REAL_ENV, code: REASON.EVIDENCE_REHEARSAL }],
    ["a rollback drill recorded as a rehearsal", (i) => (i.evidence.opsDrills[0] = drill("deployment-rollback", { evidenceClass: "rehearsal" })), { path: "ops.deployment-rollback", status: STATUS.REHEARSAL, outcome: OUTCOME.BLOCKED_REAL_ENV, code: REASON.EVIDENCE_REHEARSAL }],
    ["an alert drill run on a local kind cluster (the run's own inputs say so)", (i) => (i.evidence.opsDrills[2] = drill("alert-routing", { environment: "local-kind" }, { run: { title: "Alert drill local-kind" } })), { path: "ops.alert-routing", status: STATUS.REHEARSAL, outcome: OUTCOME.BLOCKED_REAL_ENV }],
    ["the P09 funded drill prepared but not executed", (i) => (i.evidence.preparedPackages[P09] = { executed: false, status: "BLOCKED_REAL_ENV: prepared, not executed" }), { path: "ops.capacity-cost-limits", status: STATUS.MISSING, outcome: OUTCOME.BLOCKED_REAL_ENV, code: REASON.PREPARED_NOT_EXECUTED }],
    ["no drill record at all", (i) => (i.evidence.opsDrills = i.evidence.opsDrills.filter((d) => d.doc.drillKind !== "incident-exercise")), { path: "ops.incident-runbooks", status: STATUS.MISSING, outcome: OUTCOME.BLOCKED_REAL_ENV }],
  ];
  for (const [name, mutate, want] of cases) test(name, () => assertNotGo(mutate, want));

  test("a bad drill record is never hidden by a good one", () => {
    assertNotGo((i) => i.evidence.opsDrills.push(drill("deployment-rollback", { outcome: "failed" })), { path: "ops.deployment-rollback", status: STATUS.RED, outcome: OUTCOME.HOLD });
  });
});

// ── identity mismatch ──────────────────────────────────────────────────────

describe("identity mismatch invalidates (SHA, manifest, run, image, schema, model, policy, environment, content)", () => {
  const cases = [
    ["a post-rollout verdict for another commit", (i) => (i.p01.postRollout.verdict = F.releaseVerdict({ sha: F.OTHER_SHA, runId: F.CURRENT_RUN.id, hmacKey: F.HMAC_KEY })), { path: "release.post-rollout-verdict", status: STATUS.MISMATCH, outcome: OUTCOME.HOLD, code: REASON.SHA_MISMATCH }],
    ["verdicts judged under another P01 policy", (i) => (i.p01.policySha256 = "f".repeat(64)), { path: "release.post-rollout-verdict", status: STATUS.MISMATCH, outcome: OUTCOME.HOLD, code: REASON.POLICY_MISMATCH }],
    ["a release manifest other than the one production installed", (i) => {
      const doc = F.releaseManifest({ webDigest: `sha256:${"b".repeat(64)}` });
      i.candidate.manifest = { doc, sha256: sha256Hex(bytesOf(doc)), source: "release-manifest.json" };
    }, { path: "release.post-rollout-verdict", status: STATUS.MISMATCH, outcome: OUTCOME.HOLD, code: REASON.MANIFEST_MISMATCH }],
    ["a pre-mutation verdict of another deploy run", (i) => (i.p01.preMutation.verdict = p01Pair({ preRunId: 42 }).pre), { path: "release.pre-mutation-verdict", status: STATUS.MISMATCH, outcome: OUTCOME.HOLD, code: REASON.RUN_MISMATCH }],
    ["a staging report from a run P01 did not accept", (i) => (i.evidence.journeyExecutions[0] = staging(i.p01.postRollout.verdict, { runId: "123" })), { path: "journey.family-learning/lesson-staging", status: STATUS.MISMATCH, outcome: OUTCOME.HOLD, code: REASON.RUN_MISMATCH }],
    ["a staging report of another commit", (i) => (i.evidence.journeyExecutions[0] = staging(i.p01.postRollout.verdict, { sha: F.OTHER_SHA })), { path: "journey.family-learning/lesson-staging", status: STATUS.MISMATCH, outcome: OUTCOME.HOLD, code: REASON.SHA_MISMATCH }],
    ["an attestation of another commit", (i) => {
      const doc = dbAtt({ sha: F.OTHER_SHA });
      i.evidence.dbAttestation = { doc, sha256: sha256Hex(bytesOf(doc)), source: "x" };
    }, { path: "db.real-postgres-certification", status: STATUS.MISMATCH, outcome: OUTCOME.HOLD, code: REASON.SHA_MISMATCH }],
    ["the candidate's schema moved past what P07 certified", (i) => (Object.values(i.candidate.schemaJournals)[0].latestTag = "0399_newer"), { path: "db.real-postgres-certification", status: STATUS.MISMATCH, outcome: OUTCOME.HOLD, code: REASON.SCHEMA_MISMATCH }],
    ["attestation bytes P01 never judged", (i) => {
      const doc = { ...clone(DB_ATT), note: "re-generated" };
      i.evidence.dbAttestation = { doc, sha256: sha256Hex(bytesOf(doc)), source: "x" };
    }, { path: "db.real-postgres-certification", status: STATUS.MISMATCH, outcome: OUTCOME.HOLD, code: REASON.CONTENT_MISMATCH }],
    ["device-certification bytes P01 never judged", (i) => (i.evidence.deviceCertifications[0].sha256 = "e".repeat(64)), { path: "journey.family-learning/free-choice", status: STATUS.MISMATCH, outcome: OUTCOME.HOLD, code: REASON.CONTENT_MISMATCH }],
    ["a device certification of another commit", (i) => (i.evidence.deviceCertifications[1].doc = deviceCert("ios", { sha: F.OTHER_SHA })), { path: "journey.family-learning/free-choice", status: STATUS.MISMATCH, outcome: OUTCOME.HOLD, code: REASON.SHA_MISMATCH }],
    ["a restore receipt from an image the manifest does not pin", (i) => (i.evidence.restore = restore({ patch: (r) => (r.image.digest = `sha256:${"7".repeat(64)}`) })), { path: "ops.restore-pitr", status: STATUS.MISMATCH, outcome: OUTCOME.HOLD, code: REASON.IMAGE_MISMATCH }],
    ["a drill that ran for another commit", (i) => (i.evidence.opsDrills[3] = drill("capacity-cost", { candidateSha: F.OTHER_SHA })), { path: "ops.capacity-cost-limits", status: STATUS.MISMATCH, outcome: OUTCOME.HOLD, code: REASON.SHA_MISMATCH }],
    ["a drill that ran another release manifest", (i) => (i.evidence.opsDrills[3] = drill("capacity-cost", { manifestSha256: "d".repeat(64) })), { path: "ops.capacity-cost-limits", status: STATUS.MISMATCH, outcome: OUTCOME.HOLD, code: REASON.MANIFEST_MISMATCH }],
    ["a rollback drill that does not name its rollback.yml run", (i) => (i.evidence.opsDrills[0] = drill("deployment-rollback", { workflowRun: { id: 1, path: ".github/workflows/deploy-staging.yml" } })), { path: "ops.deployment-rollback", status: STATUS.RED, outcome: OUTCOME.HOLD }],
    ["public copy audited at another commit", (i) => (i.evidence.publicClaims = claims({ sha: F.OTHER_SHA })), { path: "claims.public-audit", status: STATUS.MISMATCH, outcome: OUTCOME.HOLD, code: REASON.SHA_MISMATCH }],
    ["a launch ledger bound to another commit", (i) => (i.evidence.launchLedger.doc = ledger({ analytics: { gitSha: F.OTHER_SHA, schemaVersion: 1, ingestionHealthy: true } })), { path: "release.launch-evidence-ledger", status: STATUS.MISMATCH, outcome: OUTCOME.HOLD, code: REASON.SHA_MISMATCH }],
  ];
  for (const [name, mutate, want] of cases) test(name, () => assertNotGo(mutate, want));

  test("a model audit that observed another model-serving image, or staging", () => {
    const report = (over) => {
      const doc = { ...F.modelAudit(), kind: "aivo.production-model-audit/2", ...over };
      return { doc, sha256: sha256Hex(bytesOf(doc)), source: "model-readiness.json" };
    };
    const i = input();
    i.evidence.modelAudit = report({ deployment: { ...F.modelAudit().deployment, images: [`ghcr.io/artpromedia/aivo-model-serving-svc@sha256:${"6".repeat(64)}`] } });
    let cert = evaluateCertificate(i);
    assert.ok(cert.reasonCodes.includes(`model.production-readiness-audit:${REASON.IMAGE_MISMATCH}`), JSON.stringify(cert.reasonCodes));
    i.evidence.modelAudit = report({ environment: "staging" });
    cert = evaluateCertificate(i);
    assert.ok(cert.reasonCodes.includes(`model.production-readiness-audit:${REASON.ENVIRONMENT_MISMATCH}`));
    assert.notEqual(cert.outcome, OUTCOME.FULL_GO);
  });

  test("a serving canary that ran a different model artifact than the audit observed", () => {
    const i = input();
    const doc = { ...F.modelAudit(), kind: "aivo.production-model-audit/2", endpoints: { servingGate: { pools: [{ modelId: "aivo-tutor", artifactDigest: `sha256:${"5".repeat(64)}`, identityKind: "aivo_derivative" }] } } };
    i.evidence.modelAudit = { doc, sha256: sha256Hex(bytesOf(doc)), source: "model-readiness.json" };
    const cert = evaluateCertificate(i);
    assert.equal(statusAt(cert, "model.serving-gate").status, STATUS.MISMATCH);
    assert.ok(cert.reasonCodes.includes(`model.serving-gate:${REASON.MODEL_MISMATCH}`));
  });

  test("a consumer refuses a certificate for another candidate, under other requirements, or too old", () => {
    const cert = sealCertificate(evaluateCertificate(input()));
    const reqSha = sha256Hex(bytesOf(SYN_REQ));
    assert.deepEqual(checkCertificateExpectations(cert, { expectSha: F.SHA, expectOutcomes: [OUTCOME.FULL_GO], requirementsSha256: reqSha, maxAgeHours: 1, now: F.NOW }), []);
    assert.ok(checkCertificateExpectations(cert, { expectSha: F.OTHER_SHA }).some((p) => /expected 0bad/.test(p)));
    assert.ok(checkCertificateExpectations(cert, { requirementsSha256: "a".repeat(64) }).some((p) => /possibly weaker/.test(p)));
    assert.ok(checkCertificateExpectations(cert, { maxAgeHours: 24, now: F.NOW + 25 * H }).some((p) => /older than 24h/.test(p)));
    assert.ok(checkCertificateExpectations(cert, { expectOutcomes: [OUTCOME.PARTIAL_SCOPED] }).length > 0);
  });

  // Single GO authority: operator surfaces show THIS certificate's outcome as
  // the production GO decision — and nothing else.
  test("the production GO section renders the certificate's outcome only when it verifies AND is proven; everything else is HOLD", () => {
    // Positive: HMAC-verified with the configured key (provenance).
    const cert = sealCertificate(evaluateCertificate(input()), { hmacKey: CERT_KEY });
    const reqSha = sha256Hex(bytesOf(SYN_REQ));
    const go = (over = {}) => productionGoSection({ source: "certificate.json", certificate: cert, expectSha: F.SHA, hmacKey: CERT_KEY, requirementsSha256: reqSha, now: F.NOW, ...over });
    const ok = go();
    assert.equal(ok.outcome, OUTCOME.FULL_GO);
    assert.equal(ok.provenance, "hmac");
    assert.ok(ok.markdown.startsWith(`## ${GO_SECTION_HEADING}`));
    assert.match(ok.markdown, /\*\*Production GO decision: FULL_GO\*\* · source `certificate\.json` · HMAC verified/);
    assert.equal(go({ expectSha: F.SHA.slice(0, 12) }).outcome, OUTCOME.FULL_GO, "a short snapshot id binds by prefix");
    const holds = [
      ["no certificate", productionGoSection({ expectSha: F.SHA, requirementsSha256: reqSha }), /HOLD — no production certificate/],
      ["unreadable", productionGoSection({ source: "x.json", readError: "ENOENT", expectSha: F.SHA, requirementsSha256: reqSha }), /unreadable \(ENOENT\)/],
      ["another candidate", go({ expectSha: F.OTHER_SHA }), /the certificate is for/],
      ["SHA unknown", go({ expectSha: null }), /SHA unknown/],
      ["other requirements", go({ requirementsSha256: "a".repeat(64) }), /possibly weaker/],
      ["no committed requirements digest", go({ requirementsSha256: null }), /no committed requirements digest/],
      ["too old", go({ maxAgeHours: 24, now: F.NOW + 25 * H }), /older than 24h/],
      ["tampered", go({ certificate: { ...cert, outcome: OUTCOME.FULL_GO, summary: { ...cert.summary, hold: 0 }, generatedAt: "2020-01-01T00:00:00.000Z" } }), /altered after sealing/],
      ["a forged FULL_GO over a scoped certificate", go({ certificate: sealCertificate({ ...evaluateCertificate(input()), scope: { mode: "scoped", constraints: [{ component: "mobile" }] } }, { hmacKey: CERT_KEY }) }), /FULL_GO invariant/],
      ["signed with another key", go({ certificate: sealCertificate(evaluateCertificate(input()), { hmacKey: "another-key-not-a-secret" }) }), /integrity\.hmac does not verify/],
      ["a failed run read next to a valid HMAC (a failed provenance read is never ignored)", go({ provenance: { ok: false, problems: ["run 1 is .github/workflows/other.yml"], certificate: cert } }), /provenance: run 1 is \.github\/workflows\/other\.yml/],
    ];
    for (const [name, s, re] of holds) {
      assert.equal(s.outcome, OUTCOME.HOLD, name);
      assert.match(s.markdown, /\*\*Production GO decision: HOLD/, name);
      assert.match(s.markdown, re, name);
    }
    // The committed dated record is HOLD. Re-recorded under the committed
    // requirements it is a valid HOLD (a hash-only HOLD needs no provenance);
    // under any other requirements — the state every dated record reaches once
    // they change — it is INVALID, treated as HOLD, never a decision.
    const dated = read("docs/release/PRODUCTION_CERTIFICATE_2026-09-23.json");
    const current = sha256Hex(readFileSync(join(ROOT, "docs/release/production-certificate-requirements.json")));
    const s = productionGoSection({ source: "docs/release/PRODUCTION_CERTIFICATE_2026-09-23.json", certificate: dated, expectSha: dated.candidate.sha, requirementsSha256: current });
    assert.equal(s.outcome, OUTCOME.HOLD);
    assert.equal(s.valid, false, s.markdown);
    assert.match(s.markdown, /evaluated under requirements/);
    const stale = productionGoSection({ source: "docs/release/PRODUCTION_CERTIFICATE_2026-09-23.json", certificate: dated, expectSha: dated.candidate.sha, requirementsSha256: "b".repeat(64) });
    assert.equal(stale.outcome, OUTCOME.HOLD);
    assert.match(stale.markdown, /certificate INVALID, treated as HOLD/);
  });

  // Review round 1 (verifier probe-forged-go): a sha256 seal needs no key —
  // anyone who can hand the surface a JSON file could make the single GO
  // authority read FULL_GO. A decision other than HOLD needs provenance.
  test("an unsigned (hash-only) FULL_GO certificate is unproven: HOLD — even when it is consistent and verifies", () => {
    const reqSha = sha256Hex(bytesOf(SYN_REQ));
    const unsigned = sealCertificate(evaluateCertificate(input()));
    assert.equal(unsigned.outcome, OUTCOME.FULL_GO, "a real, self-consistent FULL_GO");
    assert.deepEqual(checkCertificateExpectations(unsigned, { expectSha: F.SHA, requirementsSha256: reqSha, now: F.NOW }), [], "it passes every content check");
    for (const [name, over] of [
      ["no key configured", {}],
      ["HMAC present, no key configured", { certificate: sealCertificate(evaluateCertificate(input()), { hmacKey: CERT_KEY }) }],
      ["a run read that is not ok", { provenance: { ok: false, problems: ["run 1 is .github/workflows/other.yml"], certificate: unsigned } }],
      ["a proven run that published ANOTHER certificate", { provenance: { ok: true, problems: [], runId: 7, certificate: sealCertificate({ ...evaluateCertificate(input()), generatedAt: F.iso(1) }) } }],
    ]) {
      const s = productionGoSection({ source: "certificate.json", certificate: unsigned, expectSha: F.SHA, requirementsSha256: reqSha, now: F.NOW, ...over });
      assert.equal(s.outcome, OUTCOME.HOLD, name);
      assert.equal(s.valid, false, name);
      assert.equal(s.provenance, null, name);
      assert.match(s.markdown, /\*\*Production GO decision: HOLD\*\*/, name);
      assert.doesNotMatch(s.markdown, /Production GO decision: FULL_GO/, name);
    }
    const s = productionGoSection({ source: "certificate.json", certificate: unsigned, expectSha: F.SHA, requirementsSha256: reqSha, now: F.NOW });
    assert.match(s.markdown, /unproven \(hash-only; the certificate claims FULL_GO\), treated as HOLD/);
    assert.match(s.markdown, /PRODUCTION_CERTIFICATE_RUN_ID/);
    // A hash-only HOLD needs no provenance: HOLD is the fail-closed answer.
    const hold = sealCertificate(evaluateCertificate(input({ pair: BASE, requirements: SYN_REQ })));
    const held = { ...hold, outcome: OUTCOME.HOLD };
    const h = productionGoSection({ source: "c.json", certificate: sealCertificate(held), expectSha: F.SHA, requirementsSha256: reqSha, now: F.NOW });
    assert.equal(h.outcome, OUTCOME.HOLD);
    assert.equal(h.valid, true, h.markdown);
  });

  test("a certificate that contradicts itself (summary counts, condition classes, an outcome better than its conditions) is invalid", () => {
    const reqSha = sha256Hex(bytesOf(SYN_REQ));
    const base = evaluateCertificate(input());
    const redOne = (c) => {
      const i = c.conditions.findIndex((x) => x.id === "db.real-postgres-certification");
      c.conditions[i] = { ...c.conditions[i], status: STATUS.RED, outcomeClass: OUTCOME_CLASS.HOLD };
      return c;
    };
    const cases = [
      ["summary counts", (c) => ({ ...c, summary: { ...c.summary, hold: 1 } }), /summary\.hold is 1, but the conditions count 0/],
      ["a RED condition claiming class ok", (c) => { const x = redOne(clone(c)); x.conditions.find((y) => y.id === "db.real-postgres-certification").outcomeClass = OUTCOME_CLASS.OK; return x; }, /status RED cannot have outcome class ok/],
      ["an outcome better than its conditions", (c) => { const x = redOne(clone(c)); x.summary = { ...x.summary, satisfied: x.summary.satisfied - 1, hold: 1 }; x.outcome = OUTCOME.BLOCKED_REAL_ENV; return x; }, /outcome BLOCKED_REAL_ENV, but its own conditions, reasons and scope derive HOLD/],
    ];
    for (const [name, edit, re] of cases) {
      const forged = sealCertificate(edit(clone(base)), { hmacKey: CERT_KEY });
      assert.match(certificateConsistencyProblems(forged).join("\n"), re, name);
      const s = productionGoSection({ source: "c.json", certificate: forged, expectSha: F.SHA, hmacKey: CERT_KEY, requirementsSha256: reqSha, now: F.NOW });
      assert.equal(s.outcome, OUTCOME.HOLD, name);
      assert.match(s.markdown, /certificate INVALID, treated as HOLD/, name);
    }
    // Every certificate the evaluator produces is consistent — including the dated record.
    assert.deepEqual(certificateConsistencyProblems(base), []);
    assert.deepEqual(certificateConsistencyProblems(evaluateCertificate(input({ pair: BASE }))), []);
    assert.deepEqual(certificateConsistencyProblems(read("docs/release/PRODUCTION_CERTIFICATE_2026-09-23.json")), []);
  });
});

// ── run-identity provenance of the certificate (production-certificate.yml) ─

/** A certificate as production-certificate.yml run CERT_RUN_ID evaluates it online. */
const onlineCertificate = (over = {}) =>
  sealCertificate(evaluateCertificate({ ...input(), evaluator: { mode: "online", repository: REPO, workflowRef: `${REPO}/${CERTIFICATE_WORKFLOW.path}@refs/heads/main`, workflowSha: "e".repeat(40), runId: String(CERT_RUN_ID), runAttempt: "1", ...over } }));
/** The Actions API world of that run: run, latest jobs (with steps), its one artifact. */
function certificateRunWorld(cert, { run: runOver = {}, steps: stepOver = {}, artifact: artOver = {}, extraArtifacts = [] } = {}) {
  const passing = [OUTCOME.FULL_GO, OUTCOME.PARTIAL_SCOPED].includes(cert.outcome);
  const steps = { "Certificate self-test (the certificate must be able to be not FULL_GO)": "success", "Resolve the candidate the deploy run certified": "success", [CERTIFICATE_WORKFLOW.steps.evaluate]: passing ? "success" : "failure", [CERTIFICATE_WORKFLOW.steps.verify]: "success", [CERTIFICATE_WORKFLOW.steps.upload]: "success", ...stepOver };
  const zip = makeZip({ "production-certificate/certificate.json": JSON.stringify(cert, null, 2), "production-certificate/certificate.md": "# md" });
  const art = { id: 7001, name: `production-certificate-${cert.candidate.sha}`, digest: `sha256:${sha256Hex(zip)}`, expired: false, created_at: F.iso(0.95), workflow_run: { id: CERT_RUN_ID, head_sha: "e".repeat(40) }, ...artOver };
  return {
    runs: { [CERT_RUN_ID]: { id: CERT_RUN_ID, workflow_id: 555001, path: CERTIFICATE_WORKFLOW.path, repository: { full_name: REPO }, head_repository: { full_name: REPO }, event: "workflow_run", head_branch: "main", head_sha: "e".repeat(40), run_attempt: 1, status: "completed", conclusion: passing ? "success" : "failure", created_at: F.iso(1.1), updated_at: F.iso(0.9), ...runOver } },
    jobs: { [CERT_RUN_ID]: [{ id: 1, name: "certificate", status: "completed", conclusion: passing ? "success" : "failure", started_at: F.iso(1), completed_at: F.iso(0.9), run_attempt: 1, steps: Object.entries(steps).filter(([, c]) => c !== null).map(([name, conclusion], i) => ({ name, status: "completed", conclusion, number: i + 1 })) }] },
    artifacts: { [CERT_RUN_ID]: [art, ...extraArtifacts] },
    zips: { 7001: zip },
  };
}
async function readCertificateRun(world, { localCertificate = null } = {}) {
  const run = await fetchCertificateRun({ client: fakeClient(world), repository: REPO, runId: String(CERT_RUN_ID) });
  return checkCertificateRunProvenance({ repository: REPO, run, localCertificate });
}

describe("the production GO decision read from its production-certificate.yml run (run identity)", () => {
  test("the certificate as the run published it is proven: FULL_GO renders with run identity, no key needed", async () => {
    const cert = onlineCertificate();
    assert.equal(cert.outcome, OUTCOME.FULL_GO);
    const p = await readCertificateRun(certificateRunWorld(cert));
    assert.deepEqual(p.problems, []);
    assert.equal(p.ok, true);
    const s = productionGoSection({ source: `production-certificate run ${CERT_RUN_ID}`, certificate: p.certificate, provenance: p, expectSha: F.SHA, requirementsSha256: sha256Hex(bytesOf(SYN_REQ)), now: F.NOW });
    assert.equal(s.outcome, OUTCOME.FULL_GO, s.markdown);
    assert.equal(s.provenance, "run");
    assert.match(s.markdown, new RegExp(`provenance: production-certificate\\.yml run ${CERT_RUN_ID} artifact \\(API\\) — run identity`));
    // A local copy must be byte-for-byte (canonically) the published one.
    assert.equal((await readCertificateRun(certificateRunWorld(cert), { localCertificate: clone(cert) })).ok, true);
    const other = await readCertificateRun(certificateRunWorld(cert), { localCertificate: onlineCertificate({ runAttempt: "2" }) });
    assert.match(other.problems.join("\n"), /differs from the one run 91000001 published/);
  });

  test("anything but the trusted workflow's own, consistent publication is not provenance (and a failed read is never ignored)", async () => {
    const cert = onlineCertificate();
    const cases = [
      ["another workflow", { run: { path: ".github/workflows/ci.yml" } }, /is \.github\/workflows\/ci\.yml, not \.github\/workflows\/production-certificate\.yml/],
      ["another branch", { run: { head_branch: "feature/x" } }, /ran on feature\/x, not main/],
      ["a fork", { run: { head_repository: { full_name: "someone/fork" } } }, /\(fork\)/],
      ["another repository", { run: { repository: { full_name: "someone/else" } } }, /repository someone\/else/],
      ["an untrusted event", { run: { event: "push" } }, /event push is not workflow_run\|workflow_dispatch/],
      ["still running", { run: { status: "in_progress", conclusion: null } }, /is in_progress/],
      ["a FULL_GO from a run that failed", { run: { conclusion: "failure" } }, /concluded failure, but published a FULL_GO certificate/],
      ["its evaluate step failed", { steps: { [CERTIFICATE_WORKFLOW.steps.evaluate]: "failure" } }, /Evaluate the production certificate" is failure, but a FULL_GO certificate exits 0/],
      ["its consumer verification failed", { steps: { [CERTIFICATE_WORKFLOW.steps.verify]: "failure" } }, /Verify the certificate as a consumer would" is failure/],
      ["the verify step never ran", { steps: { [CERTIFICATE_WORKFLOW.steps.verify]: null } }, /Verify the certificate as a consumer would" is absent/],
      ["an artifact from an earlier execution", { artifact: { created_at: F.iso(5) } }, /was not produced by the latest execution/],
      ["an artifact of another run", { artifact: { workflow_run: { id: 1 } } }, /has 0 unexpired production-certificate-<sha> artifacts/],
      ["an expired artifact", { artifact: { expired: true } }, /has 0 unexpired/],
      ["a digest mismatch", { artifact: { digest: `sha256:${"0".repeat(64)}` } }, /digest does not match the API digest/],
      ["named for another SHA", { artifact: { name: `production-certificate-${F.OTHER_SHA}` } }, /carries a certificate for/],
      ["two certificate artifacts", { extraArtifacts: [{ id: 7002, name: `production-certificate-${F.OTHER_SHA}`, digest: null, expired: false, created_at: F.iso(0.95), workflow_run: { id: CERT_RUN_ID } }] }, /has 2 unexpired/],
    ];
    for (const [name, over, re] of cases) {
      const p = await readCertificateRun(certificateRunWorld(cert, over));
      assert.equal(p.ok, false, name);
      assert.match(p.problems.join("\n"), re, `${name}: ${p.problems.join(" | ")}`);
      const s = productionGoSection({ source: "run", certificate: p.certificate ?? cert, provenance: p, expectSha: F.SHA, requirementsSha256: sha256Hex(bytesOf(SYN_REQ)), now: F.NOW });
      assert.equal(s.outcome, OUTCOME.HOLD, name);
    }
    // The certificate inside must name THIS run as its online evaluator.
    for (const [name, ev, re] of [
      ["another evaluator run", { runId: "123" }, /names evaluator run 123, not 91000001/],
      ["an offline reproduction", { mode: "offline-reproduction" }, /evaluated offline-reproduction, not online/],
      ["another workflow ref", { workflowRef: `${REPO}/.github/workflows/production-certificate.yml@refs/heads/feature` }, /names evaluator workflow/],
    ]) {
      const p = await readCertificateRun(certificateRunWorld(onlineCertificate(ev)));
      assert.match(p.problems.join("\n"), re, name);
    }
    // Steps not observed (e.g. an API shape without steps): unknown, never proven.
    const w = certificateRunWorld(cert);
    delete w.jobs[CERT_RUN_ID][0].steps;
    assert.match((await readCertificateRun(w)).problems.join("\n"), /steps of run 91000001's certificate job were not observed/);
  });

  test("loadCertificateForSurface reads PRODUCTION_CERTIFICATE_RUN_ID through the API; a file alone carries no provenance", async () => {
    const cert = onlineCertificate();
    const world = certificateRunWorld(cert);
    const viaRun = await loadCertificateForSurface({ PRODUCTION_CERTIFICATE_RUN_ID: String(CERT_RUN_ID) }, { client: fakeClient(world) });
    assert.equal(viaRun.provenance.ok, true, viaRun.provenance.problems.join("; "));
    assert.equal(viaRun.source, `production-certificate run ${CERT_RUN_ID} artifact production-certificate-${F.SHA} (API)`);
    assert.equal(productionGoSection({ ...viaRun, requirementsSha256: sha256Hex(bytesOf(SYN_REQ)), expectSha: F.SHA, now: F.NOW }).outcome, OUTCOME.FULL_GO);
    const dir = mkdtempSync(join(tmpdir(), "go-surface-"));
    const file = join(dir, "certificate.json");
    writeFileSync(file, JSON.stringify(cert));
    const viaFile = await loadCertificateForSurface({ PRODUCTION_CERTIFICATE: file });
    assert.equal(viaFile.provenance, undefined);
    const s = productionGoSection({ ...viaFile, requirementsSha256: sha256Hex(bytesOf(SYN_REQ)), expectSha: F.SHA, now: F.NOW });
    assert.equal(s.outcome, OUTCOME.HOLD);
    assert.match(s.markdown, /unproven \(hash-only/);
    // Both: the file must equal what the run published.
    writeFileSync(file, JSON.stringify(onlineCertificate({ runAttempt: "2" })));
    const both = await loadCertificateForSurface({ PRODUCTION_CERTIFICATE: file, PRODUCTION_CERTIFICATE_RUN_ID: String(CERT_RUN_ID) }, { client: fakeClient(world) });
    assert.equal(productionGoSection({ ...both, requirementsSha256: sha256Hex(bytesOf(SYN_REQ)), expectSha: F.SHA, now: F.NOW }).outcome, OUTCOME.HOLD);
    // An unreadable run is a HOLD with the reason — never a fallback to the file.
    const broken = await loadCertificateForSurface({ PRODUCTION_CERTIFICATE_RUN_ID: "999" }, { client: fakeClient(world) });
    assert.match(broken.readError, /404/);
    assert.equal(productionGoSection({ ...broken, expectSha: F.SHA }).outcome, OUTCOME.HOLD);
    rmSync(dir, { recursive: true, force: true });
  });

  test("verify --require-provenance refuses a hash-only FULL_GO; --run proves it by run identity", async () => {
    const cert = onlineCertificate();
    const dir = mkdtempSync(join(tmpdir(), "cert-verify-"));
    const file = join(dir, "certificate.json");
    const req = join(dir, "requirements.json");
    writeFileSync(file, JSON.stringify(cert));
    writeFileSync(req, bytesOf(SYN_REQ));
    const env = { PRODUCTION_CERTIFICATE_HMAC_KEY: "" };
    const quiet = () => {};
    const run = (argv, world = certificateRunWorld(cert)) => cliMain(argv, env, quiet, { client: fakeClient(world) });
    const base = ["verify", "--requirements", req, "--expect-sha", F.SHA];
    assert.equal(await run([...base, "--certificate", file]), 0, "hash-only is still integrity-valid (the workflow's own consumer check)");
    assert.equal(await run([...base, "--certificate", file, "--require-provenance"]), 1, "but never a proven decision");
    assert.equal(await run([...base, "--run", String(CERT_RUN_ID), "--require-provenance"]), 0);
    assert.equal(await run([...base, "--run", String(CERT_RUN_ID), "--certificate", file, "--require-provenance"]), 0);
    assert.equal(await run([...base, "--run", String(CERT_RUN_ID), "--require-provenance"], certificateRunWorld(cert, { run: { path: ".github/workflows/ci.yml" } })), 1);
    assert.equal(await run([...base, "--run", "x"]), 2);
    rmSync(dir, { recursive: true, force: true });
  });

  test("CERTIFICATE_WORKFLOW is the workflow that publishes the certificate (job, artifact, file, step names)", () => {
    const res = spawnSync(process.platform === "win32" ? "python" : "python3", ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", join(ROOT, CERTIFICATE_WORKFLOW.path)], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stderr);
    const wf = JSON.parse(res.stdout);
    wf.on = wf.on ?? wf.true;
    const job = wf.jobs[CERTIFICATE_WORKFLOW.job];
    assert.ok(job, "the certificate job");
    const names = job.steps.map((s) => s.name);
    for (const n of Object.values(CERTIFICATE_WORKFLOW.steps)) assert.ok(names.includes(n), n);
    const upload = job.steps.find((s) => s.name === CERTIFICATE_WORKFLOW.steps.upload);
    assert.equal(upload.with.name, "production-certificate-${{ steps.resolve.outputs.sha }}");
    assert.equal(upload.with.path, "production-certificate/");
    assert.match(job.steps.find((s) => s.name === CERTIFICATE_WORKFLOW.steps.evaluate).run, /--out production-certificate\/certificate\.json/);
    assert.deepEqual(Object.keys(wf.on).sort(), [...CERTIFICATE_WORKFLOW.events].sort());
  });
});

// ── scope ──────────────────────────────────────────────────────────────────

const constraint = (over = {}) => ({ component: "model", justification: "model plane not promoted in this release; stock tutor route only", ticket: "REL-4711", expires: "2026-10-31", publicClaimConstraint: "No model-quality or AI-qualification claims; tutor copy limited to the stock route", ...over });
const scopeDoc = (...constraints) => ({ schema: "aivo.production-certificate.scope/v1", constraints });

describe("PARTIAL_SCOPED only under a justified constraint that the P01 verdict agrees with", () => {
  test("transactional receipt adapter downloads the main record and all real-report bytes from one digest-checked API artifact", async () => {
    const i = input(), rec = i.evidence.enrollmentRoutes, facts = rec.provenance.run;
    const producer = i.requirements.conditions.find((c) => c.observationKind === "enrollment-runtime").routeProducer;
    const files = { [producer.artifact.file]: bytesOf(rec.doc), ...Object.fromEntries(Object.entries(rec.provenance.reportFiles).map(([file, report]) => [file, bytesOf(report.doc)])) };
    const zip = makeZip(files);
    const artifact = { id: 9752, name: producer.artifact.name, digest: `sha256:${sha256Hex(zip)}`, created_at: F.iso(0.01), workflow_run: { id: Number(facts.id) } };
    const world = { runs: { [facts.id]: apiRun(facts) }, jobs: { [facts.id]: apiJobs(facts) }, artifacts: { [facts.id]: [artifact] }, zips: { 9752: zip } };
    const fetched = await loadEnrollmentRouteRun(facts.id, { client: fakeClient(world), repository: REPO, requirements: i.requirements });
    assert.deepEqual(fetched.doc, rec.doc);
    assert.deepEqual(fetched.provenance.reportFiles, rec.provenance.reportFiles);
    i.evidence.enrollmentRoutes = fetched;
    assert.equal(evaluateCertificate(i).outcome, OUTCOME.FULL_GO, dump(evaluateCertificate(i)));
    world.zips[9752] = makeZip({ ...files, [routeReportFile("web-checkout")]: bytesOf({ schema: "tampered" }) });
    const tampered = await loadEnrollmentRouteRun(facts.id, { client: fakeClient(world), repository: REPO, requirements: i.requirements });
    assert.equal(tampered.provenance.content, null);
    i.evidence.enrollmentRoutes = tampered;
    assert.notEqual(evaluateCertificate(i).outcome, OUTCOME.FULL_GO);
  });
  for (const [name, change] of [
    ["operator JSON", (r) => { delete r.provenance; }],
    ["old latest attempt", (r) => { r.provenance.run.attempt = 2; }],
    ["wrong numeric workflow", (r) => { r.provenance.run.workflowId = 1; }],
    ["wrong branch", (r) => { r.provenance.run.headBranch = "feature"; }],
    ["wrong producer path", (r) => { r.provenance.run.path = ".github/workflows/unit-tests.yml"; }],
    ["staging relabeled production", (r) => { r.provenance.run.displayTitle = `Enrollment routes staging candidate ${F.SHA}`; }],
    ["missing archive digest", (r) => { r.provenance.content.archiveDigest = null; }],
    ["main file digest mismatch", (r) => { r.sha256 = "a".repeat(64); }],
    ["report file digest mismatch", (r) => { r.doc.receipts[0].reportSha256 = "a".repeat(64); }],
    ["missing report file", (r) => { delete r.provenance.reportFiles[routeReportFile("web-checkout")]; }],
    ["partial route inventory", (r) => { r.doc.receipts.pop(); }],
    ["wrong candidate", (r) => { r.doc.candidateSha = "a".repeat(40); }],
    ["wrong image", (r) => { r.doc.images = {}; }],
    ["wrong schema journals", (r) => { r.doc.schemaJournals = {}; }],
    ["synthetic report", (r) => { r.provenance.reportFiles[routeReportFile("web-checkout")].doc.evidenceClass = "synthetic"; }],
    ["expired report", (r) => { r.provenance.reportFiles[routeReportFile("web-checkout")].doc.observedAt = F.iso(1); }],
    ["waiting allowed", (r) => { r.provenance.reportFiles[routeReportFile("web-checkout")].doc.allowed.completed = false; }],
    ["auth rather than scope denial", (r) => { r.provenance.reportFiles[routeReportFile("web-checkout")].doc.denied.errorCode = "UNAUTHORIZED"; }],
    ["denied durable writes", (r) => { r.provenance.reportFiles[routeReportFile("web-checkout")].doc.denied.database.writeCount = 1; }],
    ["denied provider writes", (r) => { r.provenance.reportFiles[routeReportFile("web-checkout")].doc.denied.provider.afterSha256 = "d".repeat(64); }],
  ]) test(`${name} transactional proof cannot authorize scoped launch`, () => {
    const i = input({ pair: BASE_MODEL_NA }); i.scope = scopeDoc(constraint()); change(i.evidence.enrollmentRoutes);
    const certificate = evaluateCertificate(i);
    assert.notEqual(certificate.outcome, OUTCOME.PARTIAL_SCOPED, dump(certificate));
    assert.notEqual(certificate.outcome, OUTCOME.FULL_GO, dump(certificate));
  });
  test("protected observations are transported from declared API producer artifacts, never operator-positive JSON", async () => {
    const i = input();
    const rec = i.evidence.protectedObservations[0], facts = rec.provenance.run;
    const producer = i.requirements.conditions.find((c) => c.id === "enrollment.runtime-enforcement").producer;
    const zip = makeZip({ [producer.artifact.file]: bytesOf(rec.doc) });
    const artifact = { id: 9751, name: producer.artifact.name, digest: `sha256:${sha256Hex(zip)}`, created_at: F.iso(0.25), workflow_run: { id: Number(facts.id) } };
    const world = { runs: { [facts.id]: apiRun(facts) }, jobs: { [facts.id]: apiJobs(facts) }, artifacts: { [facts.id]: [artifact] }, zips: { 9751: zip } };
    const ctx = { client: fakeClient(world), repository: REPO, requirements: i.requirements };
    const fetched = await loadProtectedObservationRun(facts.id, "enrollment-runtime", ctx);
    assert.deepEqual(fetched.doc, rec.doc);
    assert.equal(fetched.provenance.content.fromArtifact, true);
    assert.equal(fetched.provenance.content.archiveDigest, artifact.digest);
    world.zips[9751] = makeZip({ [producer.artifact.file]: bytesOf({ ...rec.doc, payload: {} }) });
    const tampered = await loadProtectedObservationRun(facts.id, "enrollment-runtime", ctx);
    assert.equal(tampered.provenance.content, null);
    assert.notDeepEqual(tampered.doc, rec.doc);
  });
  for (const [name, change] of [
    ["absent runtime record", (i) => { i.evidence.protectedObservations = i.evidence.protectedObservations.filter((r) => r.doc.kind !== "enrollment-runtime"); }],
    ["legacy worker", (i) => { i.evidence.protectedObservations[0].doc.payload.workers[0].snapshot.state = "LEGACY"; }],
    ["partial inventory", (i) => { i.evidence.protectedObservations[0].doc.payload.workers.pop(); }],
    ["stale worker", (i) => { i.evidence.protectedObservations[0].doc.payload.workers[0].snapshot.observedAt = F.iso(1); }],
    ["unknown image", (i) => { i.evidence.protectedObservations[0].doc.payload.workers[0].imageId = "mutable:latest"; }],
    ["configuration drift", (i) => { i.evidence.protectedObservations[0].doc.payload.workers[0].snapshot.currentConfigSha256 = "1".repeat(64); }],
    ["other policy code", (i) => { i.evidence.protectedObservations[0].doc.payload.workers[0].snapshot.policySha256 = "1".repeat(64); }],
    ["missing real route executions", (i) => { delete i.evidence.enrollmentRoutes; }],
    ["unknown registered workflow ID", (i) => { i.requirements.conditions.find((c) => c.id === "enrollment.runtime-enforcement").producer.workflowId = null; }],
    ["runtime condition removed", (i) => { i.requirements.conditions = i.requirements.conditions.filter((c) => c.id !== "enrollment.runtime-enforcement"); }],
  ]) test(`${name} cannot authorize PARTIAL_SCOPED`, () => {
    const i = input({ pair: BASE_MODEL_NA });
    i.scope = scopeDoc(constraint());
    change(i);
    const cert = evaluateCertificate(i);
    assert.notEqual(cert.outcome, OUTCOME.PARTIAL_SCOPED, dump(cert));
    assert.notEqual(cert.outcome, OUTCOME.FULL_GO, dump(cert));
  });

  test("a sealed legacy scoped certificate missing runtime enforcement is inconsistent", () => {
    const i = input({ pair: BASE_MODEL_NA });
    i.scope = scopeDoc(constraint());
    const cert = evaluateCertificate(i);
    cert.conditions = cert.conditions.filter((c) => c.id !== "enrollment.runtime-enforcement");
    assert.ok(checkCertificateExpectations(cert, {}).some((p) => /serving runtime enforcement/.test(p)));
  });
  test("model scoped out in P01 AND in the certificate (justified, ticketed, unexpired, claims constrained) => PARTIAL_SCOPED, never FULL_GO", () => {
    const i = input({ pair: BASE_MODEL_NA });
    i.scope = scopeDoc(constraint());
    const cert = evaluateCertificate(i);
    assert.equal(cert.outcome, OUTCOME.PARTIAL_SCOPED, dump(cert));
    for (const id of ["model.production-readiness-audit", "model.serving-gate", "model.program-truth", "ops.model-rollback"]) assert.equal(statusAt(cert, id).status, STATUS.NOT_APPLICABLE, id);
    assert.equal(cert.scope.mode, "scoped");
    assert.ok(fullGoInvariantProblems(cert).some((p) => /scoped certificate is never FULL_GO/.test(p)));
    assert.ok(checkCertificateExpectations({ ...cert, outcome: OUTCOME.FULL_GO }, {}).some((p) => /FULL_GO invariant/.test(p)), "a forged FULL_GO over a scoped certificate is refused");
  });

  test("a certificate cannot scope out what production was certified for (P01 FULL, certificate scopes model out)", () => {
    const i = input();
    i.scope = scopeDoc(constraint());
    const cert = evaluateCertificate(i);
    assert.equal(cert.outcome, OUTCOME.HOLD);
    assert.ok(cert.reasonCodes.includes(`certificate:${REASON.SCOPE_P01_MISMATCH}`));
  });

  const invalid = [
    ["no justification", { justification: "" }],
    ["a token justification", { justification: "n/a  ok" }],
    ["no approval ticket", { ticket: "" }],
    ["an expired constraint", { expires: "2026-09-01" }],
    ["a malformed expiry", { expires: "next week" }],
    ["no public-claim constraint", { publicClaimConstraint: "" }],
    ["a non-scopeable component (the restore drill)", { component: "restore" }],
    ["a journey check that is not scopeable", { component: undefined, check: "journey.family-learning/adult-plans" }],
    ["neither a component nor a check", { component: undefined }],
  ];
  for (const [name, over] of invalid) {
    test(`an invalid constraint HOLDs: ${name}`, () => {
      const i = input({ pair: BASE_MODEL_NA });
      i.scope = scopeDoc(constraint(over));
      const cert = evaluateCertificate(i);
      assert.equal(cert.outcome, OUTCOME.HOLD, dump(cert));
      assert.ok(cert.reasonCodes.includes(`certificate:${REASON.SCOPE_INVALID}`), JSON.stringify(cert.reasonCodes));
    });
  }

  test("a scopeable journey check (the live LMS connector) may be scoped out => PARTIAL_SCOPED", () => {
    const i = input();
    i.scope = scopeDoc(constraint({ component: undefined, check: "journey.curriculum-context/lms-connector-live", publicClaimConstraint: "LMS sync described as an optional capability, no live-sync claim" }));
    i.evidence.journeyExecutions = i.evidence.journeyExecutions.filter((r) => r.doc.source !== "live-provider:google-classroom");
    const cert = evaluateCertificate(i);
    assert.equal(cert.outcome, OUTCOME.PARTIAL_SCOPED, dump(cert));
    assert.equal(statusAt(cert, "journey.curriculum-context/lms-connector-live").status, STATUS.NOT_APPLICABLE);
  });

  test("PARTIAL_SCOPED needs an accepted production verdict", () => {
    const i = input();
    i.scope = scopeDoc(constraint({ component: undefined, check: "journey.curriculum-context/lms-connector-live" }));
    i.p01.postRollout = { source: null };
    assert.notEqual(evaluateCertificate(i).outcome, OUTCOME.PARTIAL_SCOPED);
    // ...even when a requirement set forgot to require one (the evaluator does not trust the validator).
    const j = input();
    j.requirements = { ...clone(SYN_REQ), conditions: SYN_REQ.conditions.filter((c) => c.id === "claims.public-audit"), journeys: [clone(SYN_REQ.journeys[1])] };
    j.scope = scopeDoc(constraint({ component: undefined, check: "journey.curriculum-context/lms-connector-live" }));
    const cert = evaluateCertificate(j);
    assert.deepEqual(cert.conditions.map((c) => c.outcomeClass).sort(), [OUTCOME_CLASS.OK, OUTCOME_CLASS.SCOPED]);
    assert.equal(cert.outcome, OUTCOME.HOLD);
  });

  test("a two-tenant check is not satisfied by evidence that exercises one tenant (the evaluator does not trust the validator)", () => {
    const req = clone(SYN_REQ);
    for (const e of req.journeys[0].checks.find((c) => c.id === "two-tenant-denial").evidence) delete e.twoTenantCases;
    const cert = evaluateCertificate(input({ requirements: req }));
    const ch = statusAt(cert, "journey.family-learning/two-tenant-denial");
    assert.equal(ch.status, STATUS.MISSING);
    assert.ok(ch.reasons.some((r) => r.code === REASON.TWO_TENANT));
    assert.equal(cert.outcome, OUTCOME.HOLD);
  });

  test("scoping out mobile cannot leave a check proven only by in-process evidence", () => {
    const pair = p01Pair({ scope: MOBILE_NA });
    const i = input({ pair });
    i.scope = scopeDoc(constraint({ component: "mobile", publicClaimConstraint: "No app-store availability claims" }));
    const cert = evaluateCertificate(i);
    assert.equal(cert.outcome, OUTCOME.HOLD, dump(cert));
    const ch = statusAt(cert, "journey.family-learning/parent-visible-progress");
    assert.equal(ch.status, STATUS.MISSING);
    assert.ok(ch.reasons.some((r) => r.code === REASON.NO_REAL_SERVICE));
    // A check left with only a P01 job conclusion once mobile is scoped out is
    // not satisfied: a job conclusion never shows which suites ran (P11 review).
    const free = statusAt(cert, "journey.family-learning/free-choice");
    assert.equal(free.status, STATUS.MISSING);
    assert.ok(free.reasons.some((r) => r.code === REASON.NO_REAL_SERVICE));
    const signed = statusAt(cert, "release.launch-evidence-ledger");
    assert.equal(signed.status, STATUS.NOT_APPLICABLE);
  });

  test("the committed scope is FULL: no constraint exists", () => {
    const s = resolveCertificateScope(SCOPE_DOC, { requirements: REQ, now: F.NOW });
    assert.equal(s.mode, "full");
    assert.deepEqual(s.problems, []);
    assert.deepEqual(s.constraints, []);
  });
});

// ── P11 review: operator records are bound to their producing run ──────────

describe("an operator record counts only as the output of its producing run (P11 review)", () => {
  const rollback = (over = {}, opts = {}) => (i) => (i.evidence.opsDrills[0] = drill("deployment-rollback", over, opts));
  const cases = [
    ["a rollback run of another commit (head_sha is not the candidate)", rollback({}, { run: { headSha: F.OTHER_SHA } }), { status: STATUS.MISMATCH, code: REASON.SHA_MISMATCH }],
    ["a record dated outside its run's window", rollback({ executedAt: F.iso(150) }), { status: STATUS.MISMATCH, code: REASON.RUN_WINDOW }],
    ["a no-op rollback (target none, components none)", rollback({}, { run: { title: "Rollback staging — web none, backend none" } }), { status: STATUS.RED, code: REASON.RUN_INPUTS }],
    ["a rollback run whose rollback job failed", rollback({}, { run: { jobConclusion: { rollback: "failure" } } }), { status: STATUS.RED, code: REASON.EVIDENCE_RED }],
    ["a rollback run that never ran the rollback job", rollback({}, { run: { jobs: ["resolve-target"] } }), { status: STATUS.RED, code: REASON.RUN_INPUTS }],
    ["a run of another workflow", rollback({}, { run: { path: ".github/workflows/ci.yml" } }), { status: STATUS.MISMATCH, code: REASON.RUN_NOT_PRODUCER }],
    ["a run of a fork", rollback({}, { run: { repository: "someone/fork" } }), { status: STATUS.MISMATCH, code: REASON.RUN_NOT_PRODUCER }],
    ["a failed run", rollback({}, { run: { conclusion: "failure" } }), { status: STATUS.RED, code: REASON.EVIDENCE_RED }],
    ["a record without its manifest binding", rollback({ manifestSha256: undefined }), { status: STATUS.RED, code: REASON.MANIFEST_INVALID }],
    ["a record claiming production for a staging run", rollback({ environment: "production" }), { status: STATUS.MISMATCH, code: REASON.ENVIRONMENT_MISMATCH }],
  ];
  for (const [name, mutate, want] of cases) test(name, () => assertNotGo(mutate, { path: "ops.deployment-rollback", outcome: OUTCOME.HOLD, ...want }));

  test("measurements are derived from the producing run's jobs; the record's own numbers are ignored", () => {
    const i = input();
    i.evidence.opsDrills[0] = drill("deployment-rollback", { measurements: { rollbackSeconds: 1, smokeAfterRollback: "passed" } });
    const cert = evaluateCertificate(i);
    assert.equal(cert.outcome, OUTCOME.FULL_GO, dump(cert));
    const m = statusAt(cert, "ops.deployment-rollback").measurements;
    assert.equal(m.rollbackSeconds, Math.round(3.6 * 3600), "the rollback job's duration, not the claimed 1s");
    assert.equal(m.smokeAfterRollback, "passed", "the fail-closed health verification job's conclusion");
    assert.equal(m.environment, "staging");
    assert.match(m.run, /rollback\.yml run 81000001/);
  });

  test("a drill no workflow performs is never satisfied, however complete the record (a declared producer gap HOLDs)", () => {
    const req = clone(SYN_REQ);
    const c = req.conditions.find((x) => x.id === "ops.alert-routing");
    delete c.producer;
    c.producerGap = "fixture: no workflow fires the alert";
    const cert = evaluateCertificate(input({ requirements: req }));
    const at = statusAt(cert, "ops.alert-routing");
    assert.equal(at.status, STATUS.MISSING);
    assert.equal(at.outcomeClass, OUTCOME_CLASS.HOLD);
    assert.ok(at.reasons.some((r) => r.code === REASON.PRODUCER_MISSING && /1 operator record\(s\) ignored/.test(r.detail)));
    assert.equal(cert.outcome, OUTCOME.HOLD);
  });

  const live = (opts) => (i) => (i.evidence.journeyExecutions[1] = liveRecord(opts));
  const liveCases = [
    ["a live report whose producing run built another commit", live({ run: { headSha: F.OTHER_SHA } }), { status: STATUS.MISMATCH, code: REASON.SHA_MISMATCH }],
    ["a live report observed outside its run", live({ startTime: F.NOW - 40 * H }), { status: STATUS.MISMATCH, code: REASON.RUN_WINDOW }],
    ["a live report whose run's artifact was never read (the operator's JSON)", (i) => {
      const r = liveRecord();
      r.provenance.content = null;
      i.evidence.journeyExecutions[1] = r;
    }, { status: STATUS.UNVERIFIABLE, code: REASON.CONTENT_MISMATCH }],
    ["a live report edited after it was read from the artifact", (i) => {
      const r = liveRecord();
      r.sha256 = sha256Hex("edited");
      i.evidence.journeyExecutions[1] = r;
    }, { status: STATUS.UNVERIFIABLE, code: REASON.CONTENT_MISMATCH }],
  ];
  for (const [name, mutate, want] of liveCases) test(name, () => assertNotGo(mutate, { path: "journey.curriculum-context/lms-connector-live", outcome: OUTCOME.HOLD, ...want }));

  test("a staging report not read from the run the P01 verdict accepted is unverifiable, even when 'verified'", () => {
    assertNotGo((i) => (i.evidence.journeyExecutions[0] = staging(i.p01.postRollout.verdict, { provenance: { verified: true, detail: "an operator file that says it was verified" } })), { path: "journey.family-learning/lesson-staging", status: STATUS.UNVERIFIABLE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_UNVERIFIABLE });
  });

  test("the pure binding: a bound record has no parts; each contradiction is its own part", () => {
    const ctx = { sha: F.SHA, p01: { policy: F.policy() } };
    const producer = REQ.conditions.find((c) => c.id === "ops.deployment-rollback").producer;
    const rec = drill("deployment-rollback");
    assert.deepEqual(runBindingParts(ctx, rec, producer, { observedAt: rec.doc.executedAt }), []);
    const forged = drill("deployment-rollback", {}, { run: { headSha: F.OTHER_SHA, title: "Rollback staging — web none, backend none", path: ".github/workflows/ci.yml" } });
    const codes = runBindingParts(ctx, forged, producer, { observedAt: F.iso(20) }).flatMap((p) => p.reasons.map((r) => r.code)).sort();
    assert.deepEqual(codes, [REASON.SHA_MISMATCH, REASON.RUN_WINDOW, REASON.RUN_INPUTS, REASON.RUN_NOT_PRODUCER].sort());
    assert.equal(runBindingParts(ctx, { provenance: { verified: false, detail: "x" } }, producer)[0].status, STATUS.UNVERIFIABLE);
    // Run facts the loader could not vouch for are never binding.
    assert.equal(runBindingParts(ctx, { ...rec, provenance: { ...rec.provenance, verified: false } }, producer, { observedAt: rec.doc.executedAt })[0].status, STATUS.UNVERIFIABLE);
  });
});

describe("the production model audit is fresh and read on every path (P11 review)", () => {
  test("the P01-only path: a verdict entry without the report it judged is unverifiable, and its age is still bounded", () => {
    const i = input();
    i.evidence.modelAudit = null;
    i.now = F.NOW + 30 * H;
    i.evidence.servingGate = servingGate({ observedAt: F.iso(-29.9) }, { run: { startedH: -29.8, completedH: -30 } });
    const cert = evaluateCertificate(i);
    const at = statusAt(cert, "model.production-readiness-audit");
    assert.notEqual(at.status, STATUS.SATISFIED);
    assert.ok(at.reasons.some((r) => r.code === REASON.EVIDENCE_UNVERIFIABLE && /was not read/.test(r.detail)), JSON.stringify(at.reasons));
    assert.ok(at.reasons.some((r) => r.code === REASON.EVIDENCE_STALE && /P01 evidence/.test(r.detail)), JSON.stringify(at.reasons));
    assert.equal(cert.outcome, OUTCOME.HOLD);
  });

  test("a stale audit report HOLDs (observed 30h ago, at most 24h)", () => {
    assertNotGo((i) => {
      i.now = F.NOW + 30 * H;
      i.evidence.servingGate = servingGate({ observedAt: F.iso(-29.9) }, { run: { startedH: -29.8, completedH: -30 } });
    }, { path: "model.production-readiness-audit", status: STATUS.STALE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_STALE });
  });

  test("with the report read and fresh, the audit is satisfied (the positive control)", () => {
    assert.equal(statusAt(evaluateCertificate(input()), "model.production-readiness-audit").status, STATUS.SATISFIED);
  });
});

describe("the serving gate binds to the release's pools, the audited model and its producing run (P11 review)", () => {
  const gate = (over, opts) => (i) => (i.evidence.servingGate = servingGate(over, opts));
  const cases = [
    ["the review's probe: a GO over no pools, no required pools and no transactions", gate({ pools: [], requiredPools: [], transactions: [] }), { status: STATUS.RED, code: REASON.EVIDENCE_RED }],
    ["a GO over another pool than the release requires", gate({ pools: [{ modelId: "aivo-reasoner", decision: "PASS", runtimeIdentity: "accepted", artifactDigest: SERVED }], requiredPools: ["aivo-reasoner"], transactions: [{ modelId: "aivo-reasoner", httpStatus: 200, artifactDigest: SERVED, runtimeArtifactDigest: SERVED }] }), { status: STATUS.RED, code: REASON.EVIDENCE_RED }],
    ["no canary transaction for the required pool", gate({ transactions: [] }), { status: STATUS.RED, code: REASON.EVIDENCE_RED }],
    ["a canary receipt that does not pin the gated artifact", gate({ transactions: [{ modelId: "aivo-tutor", httpStatus: 200, artifactDigest: SERVED, runtimeArtifactDigest: `sha256:${"9".repeat(64)}` }] }), { status: STATUS.MISMATCH, code: REASON.MODEL_MISMATCH }],
    ["a pool whose runtime identity was not accepted", gate({ pools: [{ modelId: "aivo-tutor", decision: "PASS", runtimeIdentity: "unverified", artifactDigest: SERVED }] }), { status: STATUS.RED, code: REASON.EVIDENCE_RED }],
    ["a gate document with no producing run (an operator file)", gate({}, { provenance: { verified: false, detail: "operator-supplied file" } }), { status: STATUS.UNVERIFIABLE, code: REASON.EVIDENCE_UNVERIFIABLE }],
    ["a gate run of another commit", gate({}, { run: { headSha: F.OTHER_SHA } }), { status: STATUS.MISMATCH, code: REASON.SHA_MISMATCH }],
    ["gate bytes that are not the run's artifact", (i) => {
      const g = servingGate();
      g.sha256 = sha256Hex("an operator copy");
      i.evidence.servingGate = g;
    }, { status: STATUS.UNVERIFIABLE, code: REASON.CONTENT_MISMATCH }],
  ];
  for (const [name, mutate, want] of cases) test(name, () => assertNotGo(mutate, { path: "model.serving-gate", outcome: OUTCOME.HOLD, ...want }));

  test("without the audit's observed identity for the pool the canary cannot be bound (unverifiable, never assumed)", () => {
    const doc = clone(GO_AUDIT);
    doc.endpoints.servingGate.pools = [];
    assertNotGo((i) => (i.evidence.modelAudit = auditRecord(doc)), { path: "model.serving-gate", status: STATUS.UNVERIFIABLE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_UNVERIFIABLE });
  });

  test("the evaluator does not trust the validator: with no required pools declared, a gate over no pools is still refused", () => {
    const req = clone(SYN_REQ);
    delete req.conditions.find((c) => c.id === "model.serving-gate").requiredPools;
    const i = input({ requirements: req });
    i.evidence.servingGate = servingGate({ pools: [], requiredPools: [], transactions: [] });
    const cert = evaluateCertificate(i);
    assert.equal(statusAt(cert, "model.serving-gate").status, STATUS.RED);
    assert.ok(statusAt(cert, "model.serving-gate").reasons.some((r) => /covers no pools/.test(r.detail)));
  });

  test("g2: the committed producer is model-production-readiness.yml's serving-gate job — only its own production run and artifact satisfy it", () => {
    const prod = REQ.conditions.find((c) => c.id === "model.serving-gate").producer;
    assert.equal(prod.workflowPath, ".github/workflows/model-production-readiness.yml");
    const title = `Model readiness production — ${F.SHA} + serving gate`;
    /** The gate document as that run publishes it, read through the API (run facts + artifact bytes). */
    const committedGate = ({ run = {}, content = {}, over = {} } = {}) => {
      const g = servingGate(over, { run: { path: prod.workflowPath, title, jobs: prod.requiredJobs, ...run } });
      g.provenance.content = { ...g.provenance.content, artifact: prod.artifact.name, file: prod.artifact.file, ...content };
      return g;
    };
    const at = (g) => {
      const i = input({ requirements: REQ });
      i.evidence.servingGate = g;
      return statusAt(evaluateCertificate(i), "model.serving-gate");
    };
    assert.equal(at(committedGate()).status, STATUS.SATISFIED, JSON.stringify(at(committedGate()).reasons));
    const refused = [
      ["a run of another workflow", committedGate({ run: { path: ".github/workflows/fixture-serving-gate.yml" } }), REASON.RUN_NOT_PRODUCER],
      ["a staging run", committedGate({ run: { title: `Model readiness staging — ${F.SHA} + serving gate` } }), REASON.RUN_INPUTS],
      ["an audit dispatched without the gate", committedGate({ run: { title: `Model readiness production — ${F.SHA}` } }), REASON.RUN_INPUTS],
      ["a run whose gate job never ran", committedGate({ run: { jobs: ["audit"] } }), REASON.RUN_INPUTS],
      ["a run whose gate job failed", committedGate({ run: { jobConclusion: { "serving-gate / gate": "failure" } } }), REASON.EVIDENCE_RED],
      ["a run on another commit", committedGate({ run: { headSha: F.OTHER_SHA } }), REASON.SHA_MISMATCH],
      ["the staging artifact", committedGate({ content: { artifact: "serving-gate-staging" } }), REASON.CONTENT_MISMATCH],
      ["operator-edited bytes", committedGate({ content: { sha256: "e".repeat(64) } }), REASON.CONTENT_MISMATCH],
    ];
    for (const [label, g, code] of refused) {
      const c = at(g);
      assert.notEqual(c.status, STATUS.SATISFIED, label);
      assert.ok(c.reasons.some((r) => r.code === code), `${label}: ${code} in ${JSON.stringify(c.reasons)}`);
    }
  });
});

describe("a P01 job conclusion is never a real-service execution; two tenants means both directions (P11 review)", () => {
  test("the evaluator does not trust the validator: a job conclusion labelled ci-real-db still satisfies nothing", () => {
    const req = clone(SYN_REQ);
    req.journeys[0].checks.push({ id: "simultaneous", what: "concurrent submissions", evidence: [{ kind: "p01-evidence", evidenceId: "ci", class: "ci-real-db" }] });
    const cert = evaluateCertificate(input({ requirements: req }));
    const ch = statusAt(cert, "journey.family-learning/simultaneous");
    assert.equal(ch.status, STATUS.MISSING);
    assert.ok(ch.reasons.some((r) => r.code === REASON.NO_REAL_SERVICE));
    assert.equal(cert.outcome, OUTCOME.HOLD);
  });

  test("the committed requirements give no P01 job conclusion a real-service class", () => {
    const real = new Set(REQ.realServiceClasses);
    for (const j of REQ.journeys) for (const c of j.checks) for (const it of c.evidence) if (it.kind === "p01-evidence") assert.ok(!real.has(it.class), `${j.id}/${c.id}: ${it.evidenceId} ${it.class}`);
  });

  test("a direction is proven only by its NAMED test executing and passing: a green spec without it proves nothing", () => {
    assertNotGo((i) => (i.evidence.journeyExecutions[0] = staging(i.p01.postRollout.verdict, { titles: { [STAGING_SPEC]: A_DENIED_B, [TENANT_B_SPEC]: "the living IEP never crosses the tenant boundary (null for tenant-b, real for its own tenant)" } })), { path: "journey.family-learning/two-tenant-denial", status: STATUS.MISSING, outcome: OUTCOME.HOLD, code: REASON.TWO_TENANT });
  });

  test("one direction only (the staging and device lanes today) HOLDs; supplementary in-process evidence of the other direction does not count", () => {
    const req = clone(SYN_REQ);
    const item = req.journeys[0].checks.find((c) => c.id === "two-tenant-denial").evidence[0];
    item.specs = [STAGING_SPEC];
    item.twoTenantCases = item.twoTenantCases.filter((tc) => tc.direction === "a-denied-b");
    const cert = evaluateCertificate(input({ requirements: req }));
    const ch = statusAt(cert, "journey.family-learning/two-tenant-denial");
    assert.equal(ch.status, STATUS.MISSING);
    assert.ok(ch.reasons.some((r) => r.code === REASON.TWO_TENANT && /b-denied-a/.test(r.detail)), JSON.stringify(ch.reasons));
  });

  test("Playwright normalization records each test title's outcome (a skipped or failed run of a title is never 'passed')", () => {
    const doc = normalizePlaywrightReport({ suites: [{ file: "x.spec.ts", specs: [{ title: "t1", file: "x.spec.ts", tests: [{ status: "expected" }, { status: "skipped" }] }, { title: "t2", file: "x.spec.ts", tests: [{ status: "expected" }, { status: "unexpected" }] }, { title: "t3", file: "x.spec.ts", tests: [{ status: "flaky" }] }] }] }, { source: "staging-journeys", sha: F.SHA });
    assert.deepEqual(doc.cases["tests/x.spec.ts"], { t1: "skipped", t2: "failed", t3: "passed" });
  });
});

describe("the committed real-service journey producers: two-tenant denial, two-replica SSE cutoff, enquiry to lead (P11 gap closure)", () => {
  const SSE = "journey.access-safety-events/messaging-sse-cutoff";
  const TWO_TENANT = "journey.access-safety-events/two-tenant-denial";
  const ENQUIRY = "journey.public-enquiry-claims/enquiry-to-platform-admin-lead";
  const COMMS = "ci-real-service:comms-two-replica-sse-cutoff";
  const LEAD = "ci-real-service:public-enquiry-to-lead";
  const withRecord = (source, rec) => (i) => {
    i.evidence.journeyExecutions = i.evidence.journeyExecutions.filter((r) => r.doc?.source !== source);
    if (rec) i.evidence.journeyExecutions.push(rec);
  };

  test("the committed requirements declare no producer gap for these checks: each names the ci.yml real-service-journeys record, and the staging lane names both directions", () => {
    for (const path of [SSE, TWO_TENANT, ENQUIRY]) {
      const [jid, cid] = path.split("/");
      const items = REQ.journeys.find((j) => j.id === jid).checks.find((c) => c.id === cid).evidence;
      assert.ok(!items.some((e) => e.kind === "producer-gap"), path);
      const rec = items.find((e) => e.kind === "execution-record");
      assert.equal(rec.class, "ci-real-service", path);
      assert.equal(rec.producer.workflowPath, ".github/workflows/ci.yml", path);
      assert.deepEqual(rec.producer.requiredJobs, [CI_JOURNEY_JOB], path);
      assert.equal(rec.producer.artifact.name, "real-service-journey-records", path);
      assert.deepEqual(rec.suites, [CI_JOURNEY_RECORDS[rec.source].suite], path);
    }
    const stagingItem = REQ.journeys.find((j) => j.id === "journey.access-safety-events").checks.find((c) => c.id === "two-tenant-denial").evidence.find((e) => e.kind === "playwright-specs");
    assert.deepEqual(stagingItem.twoTenantCases.map((tc) => [tc.direction, tc.title]).sort(), [["a-denied-b", A_DENIED_B], ["b-denied-a", STAGING_B_DENIED_A]]);
    // The producer job exists in ci.yml and publishes that artifact.
    const ci = readFileSync(join(ROOT, ".github/workflows/ci.yml"), "utf8");
    assert.match(ci, /\n  real-service-journeys:\n/);
    assert.match(ci, /name: real-service-journey-records/);
  });

  test("accepted: the verified CI records and the staging lane's b-denied-a case satisfy the three checks", () => {
    const cert = evaluateCertificate(committedInput());
    for (const path of [SSE, TWO_TENANT, ENQUIRY]) assert.equal(statusAt(cert, path).status, STATUS.SATISFIED, `${path}: ${JSON.stringify(statusAt(cert, path).reasons)}`);
    const sse = statusAt(cert, SSE).evidence.find((e) => e.kind === "execution-record");
    assert.equal(sse.evidenceClass, "ci-real-service");
  });

  const cases = [
    ["a two-replica case that skipped", withRecord(COMMS, ciJourneyRecord(COMMS, { counts: { passed: 3, failed: 0, skipped: 1 } })), { path: SSE, status: STATUS.SKIPPED, code: REASON.EVIDENCE_SKIPPED }],
    ["a two-replica case that failed", withRecord(COMMS, ciJourneyRecord(COMMS, { counts: { passed: 3, failed: 1, skipped: 0 } })), { path: SSE, status: STATUS.RED, code: REASON.EVIDENCE_RED }],
    ["a record from a CI run whose real-service-journeys job never ran", withRecord(COMMS, ciJourneyRecord(COMMS, { jobs: ["verify"] })), { path: SSE, status: STATUS.RED, code: REASON.RUN_INPUTS }],
    ["a record from a CI run whose real-service-journeys job failed", withRecord(COMMS, ciJourneyRecord(COMMS, { run: { jobConclusion: { [CI_JOURNEY_JOB]: "failure" } } })), { path: SSE, status: STATUS.RED, code: REASON.EVIDENCE_RED }],
    ["an operator file never read from its producing run", withRecord(LEAD, ciJourneyRecord(LEAD, { provenance: { verified: false, detail: "operator-supplied file" } })), { path: ENQUIRY, status: STATUS.UNVERIFIABLE, code: REASON.EVIDENCE_UNVERIFIABLE }],
    ["record bytes that are not the run's artifact", withRecord(LEAD, ciJourneyRecord(LEAD, { contentSha256: "e".repeat(64) })), { path: ENQUIRY, status: STATUS.UNVERIFIABLE, code: REASON.CONTENT_MISMATCH }],
    ["a record of another commit", withRecord(LEAD, ciJourneyRecord(LEAD, { sha: F.OTHER_SHA })), { path: ENQUIRY, status: STATUS.MISMATCH, code: REASON.SHA_MISMATCH }],
    ["no enquiry-to-lead record for the candidate (a CI job produces it: HOLD, not blocked)", withRecord(LEAD, null), { path: ENQUIRY, status: STATUS.MISSING, code: REASON.EVIDENCE_MISSING, outcomeClass: OUTCOME_CLASS.HOLD }],
  ];
  for (const [name, mutate, want] of cases) {
    test(`refused: ${name}`, () => {
      const i = committedInput();
      mutate(i);
      const cert = evaluateCertificate(i);
      const ch = statusAt(cert, want.path);
      assert.equal(ch.status, want.status, JSON.stringify(ch.reasons));
      assert.ok(ch.reasons.some((r) => r.code === want.code), JSON.stringify(ch.reasons));
      if (want.outcomeClass) assert.equal(ch.outcomeClass, want.outcomeClass);
      assert.equal(cert.outcome, OUTCOME.HOLD);
    });
  }

  test("refused: without the staging lane's b-denied-a case the two-tenant check HOLDs, even though the CI two-tenant suite passed (a direction is proven only by a named e2e case)", () => {
    const i = committedInput();
    i.evidence.journeyExecutions[0] = staging(i.p01.postRollout.verdict, {
      specs: { [STAGING_SPEC]: ["expected", "expected", "expected"], [TENANT_B_SPEC]: ["expected"] },
      titles: { [STAGING_SPEC]: ["adaptive baseline start persists a session and serves a render-safe item", "respond writes server-side and a FRESH start resumes the same run", A_DENIED_B], [TENANT_B_SPEC]: B_DENIED_A },
    });
    const cert = evaluateCertificate(i);
    const ch = statusAt(cert, TWO_TENANT);
    assert.equal(ch.status, STATUS.MISSING);
    assert.ok(ch.reasons.some((r) => r.code === REASON.TWO_TENANT && /b-denied-a/.test(r.detail)), JSON.stringify(ch.reasons));
    assert.equal(statusAt(cert, SSE).status, STATUS.SATISFIED, "the same CI record still satisfies the SSE check");
  });

  test("refused: the staging b-denied-a case skipped in the deployed lane", () => {
    const i = committedInput();
    i.evidence.journeyExecutions[0] = staging(i.p01.postRollout.verdict, {
      specs: { [STAGING_SPEC]: ["expected", "expected", "expected", "skipped"], [TENANT_B_SPEC]: ["expected"] },
      titles: { [STAGING_SPEC]: ["adaptive baseline start persists a session and serves a render-safe item", "respond writes server-side and a FRESH start resumes the same run", A_DENIED_B, STAGING_B_DENIED_A], [TENANT_B_SPEC]: B_DENIED_A },
    });
    const ch = statusAt(evaluateCertificate(i), TWO_TENANT);
    assert.notEqual(ch.status, STATUS.SATISFIED);
    assert.ok(ch.reasons.some((r) => r.code === REASON.EVIDENCE_SKIPPED), JSON.stringify(ch.reasons));
  });
});

describe("coverage in the certificate: device class, learning profile, connectivity and no waivers (P11 review + recheck)", () => {
  test("a mobile slice is not qualified by a journey that executed only on the web", () => {
    const req = clone(SYN_REQ);
    const fam = req.journeys.find((j) => j.id === "journey.family-learning");
    fam.checks = fam.checks.filter((c) => !c.evidence.some((e) => e.kind === "device-flows"));
    const i = input({ requirements: req });
    const m = synMatrix();
    m.slices.push({ ...clone(m.slices[0]), id: "math-k-2-en-us-ccss-mobile", dimensions: { ...m.slices[0].dimensions, device: ["ios-phone"] } });
    m.advertisedClaims[0].slices.push("math-k-2-en-us-ccss-mobile");
    i.evidence.coverage = { ...i.evidence.coverage, matrix: m };
    const cert = evaluateCertificate(i);
    assert.equal(statusAt(cert, "journey.family-learning").status, STATUS.SATISFIED, dump(cert));
    assert.deepEqual(statusAt(cert, "journey.family-learning").devicesProven, ["web"]);
    const cov = statusAt(cert, "coverage.launch-matrix");
    assert.equal(cov.slices.find((x) => x.id === SYN_SLICE).status, "qualified");
    assert.equal(cov.slices.find((x) => x.id === "math-k-2-en-us-ccss-mobile").status, "unqualified");
    assert.ok(cov.reasons.some((r) => r.code === "coverage-journey-not-executed" && /ran on mobile/.test(r.detail)), JSON.stringify(cov.reasons));
    assert.notEqual(cert.outcome, OUTCOME.FULL_GO);
  });

  test("every advertised claim of the committed matrix is named as unqualified — nothing waives it — and none is qualified", () => {
    const i = input();
    i.evidence.coverage = { ...i.evidence.coverage, matrix: clone(MATRIX), servingMatrix: clone(SERVING) };
    const cert = evaluateCertificate(i);
    const c = statusAt(cert, "coverage.launch-matrix");
    assert.notEqual(c.status, STATUS.SATISFIED);
    const named = c.reasons.filter((r) => r.code === REASON.CLAIM_UNQUALIFIED).map((r) => /^advertised claim (\S+)/.exec(r.detail)[1]).sort();
    assert.deepEqual(named, MATRIX.advertisedClaims.filter((x) => x.state === "advertised").map((x) => x.id).sort());
    assert.ok(c.claims.every((x) => x.qualified === false));
    assert.notEqual(cert.outcome, OUTCOME.FULL_GO);
  });

  test("a matrix that tries to waive a claim is invalid (RED), never a pass", () => {
    const i = input();
    const m = synMatrix();
    m.advertisedClaims[0].exception = { owner: "product-marketing", decisionRecord: "docs/release/PRODUCTION_GO_STATUS_2026-09-23.md", justification: "recorded by engineering", recordedAt: "2026-09-23", expires: "2026-10-23", publicCopyPlan: "narrow" };
    i.evidence.coverage = { ...i.evidence.coverage, matrix: m };
    const cert = evaluateCertificate(i);
    const c = statusAt(cert, "coverage.launch-matrix");
    assert.equal(c.status, STATUS.RED);
    assert.ok(c.reasons.some((r) => r.code === REASON.COVERAGE_MATRIX_INVALID && /"exception" is not accepted/.test(r.detail)), JSON.stringify(c.reasons));
    assert.equal(cert.outcome, OUTCOME.HOLD);
  });

  test("a neurodivergent / non-verbal / switch-access OFFLINE slice riding on the complete world's standard cell and journeys is unqualified: FULL_GO impossible", () => {
    const i = input();
    const m = synMatrix();
    const probe = { ...clone(m.slices[0]), id: "probe-profiles-offline" };
    probe.dimensions = { ...probe.dimensions, learningProfile: ["neurodivergent:autism", "neurodivergent:adhd", "functioning:non-verbal", "at:switch-os"], device: ["web", "android-phone"], connectivity: ["offline"] };
    m.slices.push(probe);
    m.advertisedClaims.push({ id: "probe-claim", state: "advertised", dimensions: ["learningProfile", "connectivity"], surfaces: ["web"], patterns: ["\\bprobe\\b"], slices: ["probe-profiles-offline"] });
    i.evidence.coverage = { ...i.evidence.coverage, matrix: m };
    const cert = evaluateCertificate(i);
    const fam = statusAt(cert, "journey.family-learning");
    assert.equal(fam.status, STATUS.SATISFIED, dump(cert));
    assert.deepEqual(fam.profilesProven, ["functioning:standard"]);
    assert.ok(fam.connectivityProven.includes("online:web") && !fam.connectivityProven.some((x) => x.startsWith("offline:")), JSON.stringify(fam.connectivityProven));
    const cov = statusAt(cert, "coverage.launch-matrix");
    assert.equal(cov.slices.find((x) => x.id === SYN_SLICE).status, "qualified", "the standard / online control still qualifies");
    const probeSlice = cov.slices.find((x) => x.id === "probe-profiles-offline");
    assert.equal(probeSlice.status, "unqualified");
    for (const code of ["coverage-profile-not-evaluated", "coverage-profile-journey-not-executed", "coverage-connectivity-not-executed"]) assert.ok(probeSlice.reasons.includes(code), `${code}: ${JSON.stringify(probeSlice.reasons)}`);
    assert.ok(cov.reasons.some((r) => r.code === REASON.CLAIM_UNQUALIFIED && /probe-claim/.test(r.detail)));
    assert.notEqual(cert.outcome, OUTCOME.FULL_GO);
    assert.ok(!cov.supportedScope.includes("probe-profiles-offline"));
  });

  test("offline is proven only by a satisfied device item that declares an offline flow, per platform", () => {
    const req = clone(SYN_REQ);
    const fam = req.journeys.find((j) => j.id === "journey.family-learning");
    const item = fam.checks.find((c) => c.id === "parent-visible-progress").evidence.find((e) => e.kind === "device-flows");
    item.offlineFlows = ["learner-lesson-complete.yaml"];
    const cert = evaluateCertificate(input({ requirements: req }));
    const j = statusAt(cert, "journey.family-learning");
    assert.equal(j.status, STATUS.SATISFIED, dump(cert));
    assert.deepEqual(j.connectivityProven.filter((x) => x.startsWith("offline:")), ["offline:android", "offline:ios"]);
    // Removing the iOS certification leaves the item unsatisfied: nothing offline is proven at all.
    const i = input({ requirements: req });
    i.evidence.deviceCertifications = i.evidence.deviceCertifications.filter((c) => c.doc.platform !== "ios");
    const k = statusAt(evaluateCertificate(i), "journey.family-learning");
    assert.ok(!(k.connectivityProven ?? []).some((x) => x.startsWith("offline:")), JSON.stringify(k.connectivityProven));
  });
});

// ── the invariant ──────────────────────────────────────────────────────────

describe("the FULL_GO invariant, re-proven from the certificate alone", () => {
  const full = () => evaluateCertificate(input());
  const forged = [
    ["a condition that is not SATISFIED", (c) => (c.conditions[3].status = STATUS.MISSING), /is MISSING/],
    ["rehearsal evidence", (c) => (c.conditions.find((x) => x.id === "ops.restore-pitr").evidenceClass = "rehearsal"), /rests on rehearsal evidence/],
    ["a dated condition without an observation time", (c) => (c.conditions.find((x) => x.id === "model.serving-gate").observedAt = null), /has no observation time/],
    ["a journey evidence item not satisfied", (c) => (c.conditions.find((x) => x.kind === "journey").checks[0].evidence[0].status = STATUS.SKIPPED), /is SKIPPED/],
    ["a scope constraint", (c) => (c.scope.constraints = [constraint()]), /scoped certificate/],
    ["a ROLLOUT_VERIFIED_PARTIAL rollout decision", (c) => (c.p01.postRollout.decision = DECISION.ROLLOUT_VERIFIED_PARTIAL), /not ROLLOUT_VERIFIED/],
    ["no release manifest", (c) => (c.candidate.manifest = null), /no release manifest/],
    ["no schema identity", (c) => (c.candidate.schema = []), /no certified schema/],
    ["a certificate-level reason", (c) => c.reasons.push({ code: "x", detail: "y" }), /certificate-level reasons/],
  ];
  for (const [name, forge, re] of forged) {
    test(`a forged FULL_GO with ${name} is refused`, () => {
      const c = full();
      assert.equal(c.outcome, OUTCOME.FULL_GO);
      forge(c);
      assert.ok(fullGoInvariantProblems(c).some((p) => re.test(p)), JSON.stringify(fullGoInvariantProblems(c)));
      assert.ok(checkCertificateExpectations(c, {}).some((p) => /FULL_GO invariant/.test(p)));
    });
  }

  test("an empty requirement set is never a FULL_GO (nothing evaluated is not everything satisfied)", () => {
    const i = input();
    i.requirements = { ...clone(SYN_REQ), conditions: [], journeys: [] };
    const cert = evaluateCertificate(i);
    assert.equal(cert.outcome, OUTCOME.HOLD);
    assert.ok(cert.reasonCodes.includes(`certificate:${REASON.FULL_GO_INVARIANT}`));
  });

  test("an invalid candidate or requirements document HOLDs before anything is evaluated", () => {
    const i = input();
    i.candidate.sha = "3f2a9c1d";
    assert.equal(evaluateCertificate(i).outcome, OUTCOME.HOLD);
    const j = input();
    j.requirements = { schema: "something-else" };
    assert.ok(evaluateCertificate(j).reasonCodes.includes(`certificate:${REASON.REQUIREMENTS_INVALID}`));
  });
});

// ── tamper evidence ────────────────────────────────────────────────────────

describe("tamper evidence (the P01 convention)", () => {
  const KEY = "certificate-fixture-key-not-a-secret";

  test("sealed: sha256 over canonical JSON verifies; HMAC verifies only with the key", () => {
    const sealed = sealCertificate(evaluateCertificate(input()), { hmacKey: KEY });
    const ok = verifyCertificateIntegrity(sealed, { hmacKey: KEY, requireSignature: true });
    assert.equal(ok.ok, true, ok.errors.join("; "));
    assert.equal(ok.signature, "verified");
    assert.equal(verifyCertificateIntegrity(sealed, { hmacKey: "another-key" }).ok, false);
    const noKey = verifyCertificateIntegrity(sealed);
    assert.equal(noKey.ok, true);
    assert.equal(noKey.signature, "unverified");
    assert.equal(verifyCertificateIntegrity(sealed, { requireSignature: true }).ok, false);
  });

  test("any edit after sealing (the outcome, a condition, a reason) breaks it", () => {
    const sealed = sealCertificate(evaluateCertificate(input({ pair: BASE })));
    for (const edit of [(c) => (c.outcome = OUTCOME.PARTIAL_SCOPED), (c) => (c.conditions[0].status = STATUS.RED), (c) => c.reasonCodes.push("ops.restore-pitr:evidence-red")]) {
      const t = clone(sealed);
      edit(t);
      const v = verifyCertificateIntegrity(t);
      assert.equal(v.ok, false);
      assert.match(v.errors.join(" "), /altered after sealing/);
    }
  });

  test("an unsealed certificate never verifies", () => {
    assert.equal(verifyCertificateIntegrity(evaluateCertificate(input())).ok, false);
    assert.equal(verifyCertificateIntegrity({ schema: "x" }).ok, false);
  });
});

// ── the operator summary ───────────────────────────────────────────────────

describe("the operator summary is rendered from the same certificate object", () => {
  test("headline, every condition row, the identity and the integrity digest come from the object", () => {
    const i = input();
    i.evidence.restore = restore({ patch: (r) => (r.restoreSource = "basebackup-archive") });
    const sealed = sealCertificate(evaluateCertificate(i));
    const md = renderCertificateMarkdown(sealed, { integrity: verifyCertificateIntegrity(sealed) });
    assert.match(md, new RegExp(`^# Production certificate — ${sealed.outcome}\\n`));
    assert.ok(md.includes(sealed.integrity.sha256));
    assert.ok(md.includes(F.SHA));
    assert.ok(md.includes(MANIFEST_SHA));
    for (const c of sealed.conditions) assert.ok(md.includes(`| ${c.id} | ${c.status} | ${c.outcomeClass} |`), c.id);
    assert.match(md, /## What produces the missing evidence\n\n- \*\*ops\.restore-pitr\*\* \(REHEARSAL\)/);
    // A change to the object is a change to the summary.
    const other = clone(sealed);
    other.outcome = OUTCOME.HOLD;
    assert.notEqual(renderCertificateMarkdown(other), md);
  });

  test("a tampered certificate's summary says INVALID and treats it as HOLD", () => {
    const sealed = sealCertificate(evaluateCertificate(input()));
    sealed.outcome = OUTCOME.FULL_GO;
    sealed.conditions[0].status = STATUS.SATISFIED;
    sealed.summary.hold = 0;
    sealed.p01.postRollout.decision = "tampered";
    const md = renderCertificateMarkdown(sealed, { integrity: verifyCertificateIntegrity(sealed) });
    assert.match(md, /INVALID CERTIFICATE.*Treat as HOLD/);
  });
});

// ── g2: the committed drill producers bind a record to a REAL run ──────────

describe("g2: a drill counts only as its committed producer's own run and artifact (wrong SHA / kind / environment / run → not satisfied)", () => {
  const AT = 200;
  const TITLES = {
    "model-rollback": (env = "staging") => `Ops drill model-rollback ${env} — ${F.SHA}: aivo-tutor`,
    "alert-routing": (env = "production") => `Ops drill alert-routing ${env} — ${F.SHA}`,
    "capacity-cost": (env = "staging") => `Ops drill capacity-cost ${env} — ${F.SHA}: pilot-peak`,
    "incident-exercise": (env = "staging") => `Ops drill incident-exercise ${env} — ${F.SHA}: dashboard-db-failover`,
  };
  const COND = { "model-rollback": "ops.model-rollback", "alert-routing": "ops.alert-routing", "capacity-cost": "ops.capacity-cost-limits", "incident-exercise": "ops.incident-runbooks" };
  const DIGEST_A = `sha256:${"1".repeat(64)}`;
  const DIGEST_B = `sha256:${"2".repeat(64)}`;
  /** One Environment review as the game day's gated jobs read it (gh api .../approvals | jq). */
  const review = (login, id, type = "User") => ({ state: "approved", environments: ["staging"], user: { login, id, type } });
  /** The review history at `start` (one approval) and at `mitigated` (two). */
  const REVIEWS = { start: [review("runbook-owner-a", 5101)], mitigated: [review("runbook-owner-a", 5101), { ...review("runbook-owner-b", 5102), environments: ["staging-incident-mitigation"] }] };
  /** The drill jobs' outputs as the producer workflow passes them to its record job (toJSON(needs)). */
  const NEEDS = {
    "model-rollback": () => ({
      preflight: { result: "success", outputs: { manifest_sha256: MANIFEST_SHA } },
      rollback: { result: "success", outputs: { pool: "aivo-tutor", deactivated: "dep_candidate", activated: "dep_previous", from_digest: DIGEST_A, to_digest: DIGEST_B, rolled_back_at: F.iso(AT) } },
      "serving-gate-after-rollback": { result: "success", outputs: { decision: "GO", pools: "aivo-tutor", bindings: JSON.stringify([{ modelId: "aivo-tutor", deploymentId: "dep_previous", artifactDigest: DIGEST_B }]) } },
    }),
    "alert-routing": () => ({
      preflight: { result: "success", outputs: {} },
      page: { result: "success", outputs: { fired_at: F.iso(AT), alert_to_page_seconds: "42", acknowledged_by: "user:PABC123", escalation_policy: "PEP4567", acknowledged_at: F.iso(AT - 0.1), alert_to_ack_seconds: "360", incident_id: "INC123", resolved_at: F.iso(AT - 0.2), provider_observation_sha256: "c".repeat(64) } },
    }),
    "capacity-cost": () => ({
      preflight: { result: "success", outputs: {} },
      load: { result: "success", outputs: { profile: "pilot-peak", started_at: F.iso(AT), vus_max: "50", peak_rps: "41.2", p95_ms: "312.5", p99_ms: "400", failed_rate: "0", ceiling_respected: "true", hpa_count: "12", max_replicas_seen: "4" } },
    }),
    "incident-exercise": (runbook = "docs/runbooks/district-dashboard-outage.md", history = REVIEWS) => ({
      preflight: { result: "success", outputs: {} },
      start: { result: "success", outputs: { started_at: F.iso(AT), runbook, scenario: "dashboard-db-failover", approvals: JSON.stringify(history.start) } },
      mitigated: { result: "success", outputs: { mitigated_at: F.iso(AT - 0.5), approvals: JSON.stringify(history.mitigated) } },
    }),
  };
  const producerOf = (kind) => REQ.conditions.find((c) => c.id === COND[kind]).producer;

  /**
   * The record the producer's own `record` job builds (scripts/ci/ops-drill.mjs
   * — the SAME code the workflow runs), published as its artifact and read
   * back with the run's facts through the API.
   */
  function committedDrill(kind, { env = undefined, sha = F.SHA, needs = null, run = {}, content = {}, recordOver = {}, runId: id = null, actor = "release-manager" } = {}) {
    const prod = producerOf(kind);
    const environment = env ?? (kind === "alert-routing" ? "production" : "staging");
    const runId = id ?? 84000000 + Object.keys(COND).indexOf(kind);
    const gh = { GITHUB_SHA: sha, GITHUB_RUN_ID: String(runId), GITHUB_RUN_ATTEMPT: "1", GITHUB_REPOSITORY: REPO, GITHUB_WORKFLOW_REF: `${REPO}/${prod.workflowPath}@refs/heads/main`, GITHUB_ACTOR: actor, GITHUB_TRIGGERING_ACTOR: actor };
    const built = buildDrillRecord({ kind, environment, candidateSha: sha, manifestSha256: MANIFEST_SHA, owner: "platform-oncall", needs: needs ?? NEEDS[kind](), env: gh, now: F.NOW - (AT - 1) * H });
    assert.deepEqual(built.problems, [], `${kind}: ${built.problems}`);
    const doc = { ...built.record, ...recordOver };
    const sha256 = sha256Hex(bytesOf(doc));
    const facts = runFacts({ id: runId, path: prod.workflowPath, title: TITLES[kind](environment), jobs: prod.requiredJobs, startedH: AT + 2, completedH: AT - 2, headSha: sha, ...run });
    const art = recordArtifact(kind);
    return { doc, sha256, source: `run ${runId} artifact ${art.name} ${art.file}`, provenance: { verified: true, detail: "fixture: run read through the Actions API", run: facts, content: { artifact: art.name, file: art.file, sha256, fromArtifact: true, ...content } } };
  }
  const judge = (kind, recs) => {
    const i = input({ requirements: REQ });
    i.evidence.opsDrills = [...i.evidence.opsDrills.filter((d) => d.doc.drillKind === "deployment-rollback"), ...(Array.isArray(recs) ? recs : [recs])];
    return statusAt(evaluateCertificate(i), COND[kind]);
  };
  /** One real game day per listed runbook (six runs of the committed producer). */
  const RUNBOOKS = REQ.conditions.find((c) => c.id === "ops.incident-runbooks").runbooks;
  const gameDays = (runbooks = RUNBOOKS) => runbooks.map((rb) => committedDrill("incident-exercise", { needs: NEEDS["incident-exercise"](rb), runId: 84100000 + RUNBOOKS.indexOf(rb) }));

  test("the committed producers declare their artifact, and it is exactly what the drill workflows upload", () => {
    for (const kind of Object.keys(COND)) {
      const prod = producerOf(kind);
      assert.deepEqual(prod.artifact, { ...recordArtifact(kind) }, kind);
      const wf = readFileSync(join(ROOT, prod.workflowPath), "utf8");
      assert.match(wf, new RegExp(`^\\s+name: ${prod.artifact.name}$`, "m"), `${prod.workflowPath} uploads ${prod.artifact.name}`);
      assert.match(wf, /path: \$\{\{ runner\.temp \}\}\/ops-drill\/ops-drill-record\.json/);
      assert.ok(new RegExp(prod.displayTitle).test(TITLES[kind]()), `${kind}: the run-name matches the declared title`);
      assert.equal(new RegExp(prod.environmentFrom).exec(TITLES[kind]())?.[1], kind === "alert-routing" ? "production" : "staging");
    }
  });

  test("a real run of each committed producer, on the candidate, with its own artifact, satisfies its drill", () => {
    const want = {
      "model-rollback": (m) => m.rollbackSeconds > 0 && m.servingGateAfterRollback === "passed",
      "alert-routing": (m) => m.alertToPageSeconds === 42 && m.acknowledgedBy === "user:PABC123",
      "capacity-cost": (m) => m.peakLoad?.httpReqsPerSecond === 41.2 && m.costCeilingRespected === true,
      "incident-exercise": (m) => JSON.stringify(m.runbooksExercised) === JSON.stringify(RUNBOOKS) && m.runbooksNotExercised.length === 0 && m.exercises.length === 6 && m.exercises.every((e) => e.timeToMitigateSeconds === 1800 && e.approvals.gates.map((g) => g.reviewer).join() === "runbook-owner-a,runbook-owner-b"),
    };
    for (const kind of Object.keys(COND)) {
      const c = judge(kind, kind === "incident-exercise" ? gameDays() : committedDrill(kind));
      assert.equal(c.status, STATUS.SATISFIED, `${kind}: ${JSON.stringify(c.reasons)}`);
      assert.ok(want[kind](c.measurements), `${kind}: ${JSON.stringify(c.measurements)}`);
    }
  });

  test("a game day counts only when a PERSON other than the dispatcher approved each gate, and only all listed runbooks satisfy the condition", () => {
    const codes = (c) => c.reasons.map((r) => r.code);
    // The verifier's probe: ONE passed exercise of one runbook no longer satisfies six.
    const one = judge("incident-exercise", committedDrill("incident-exercise"));
    assert.equal(one.status, STATUS.MISSING);
    assert.equal(one.outcomeClass, OUTCOME_CLASS.BLOCKED, "the other runbooks need real exercises");
    assert.ok(codes(one).includes(REASON.RUNBOOKS_NOT_EXERCISED), JSON.stringify(one.reasons));
    assert.match(one.reasons.find((r) => r.code === REASON.RUNBOOKS_NOT_EXERCISED).detail, /^5 of 6 listed runbooks/);
    assert.deepEqual(one.measurements.runbooksExercised, ["docs/runbooks/district-dashboard-outage.md"]);
    const five = judge("incident-exercise", gameDays(RUNBOOKS.slice(1)));
    assert.equal(five.status, STATUS.MISSING);
    assert.match(five.reasons[0].detail, new RegExp(RUNBOOKS[0].replace(/[./]/g, "\\$&")));
    // The same runbook six times is still one runbook.
    const repeated = RUNBOOKS.map((_, i) => committedDrill("incident-exercise", { runId: 84200000 + i }));
    assert.equal(judge("incident-exercise", repeated).status, STATUS.MISSING);
    // An Environment without required reviewers: the gates open, nobody approved — the producer records it failed.
    const unreviewed = committedDrill("incident-exercise", { needs: NEEDS["incident-exercise"](RUNBOOKS[0], { start: [], mitigated: [] }) });
    assert.equal(unreviewed.doc.outcome, "failed");
    assert.ok(unreviewed.doc.factProblems.includes("approval-missing:start"));
    const withUnreviewed = judge("incident-exercise", [...gameDays(RUNBOOKS.slice(1)), unreviewed]);
    assert.equal(withUnreviewed.outcomeClass, OUTCOME_CLASS.HOLD, "a failed exercise never hides behind the others");
    // The producer records a self-approved gate as failed too.
    assert.equal(committedDrill("incident-exercise", { actor: "runbook-owner-b" }).doc.outcome, "failed");
    // Defence in depth: the certificate itself re-checks the approvals the (content-bound) record states.
    const approvalsOf = (gates, dispatchedBy = "release-manager") => ({ measurements: { ...committedDrill("incident-exercise").doc.measurements, approvals: { dispatchedBy, gates } } });
    const good = committedDrill("incident-exercise").doc.measurements.approvals.gates;
    const cases = [
      ["no approvals recorded", { measurements: { ...committedDrill("incident-exercise").doc.measurements, approvals: null } }, REASON.EVIDENCE_RED],
      ["only the start gate approved", approvalsOf([good[0]]), REASON.HUMAN_APPROVAL_MISSING],
      ["a gate recorded as approved twice", approvalsOf([good[0], good[1], { ...good[1], reviewer: "runbook-owner-c", reviewerId: 5103 }]), REASON.HUMAN_APPROVAL_MISSING],
      ["a bot approved the mitigated gate", approvalsOf([good[0], { ...good[1], reviewer: "deploy-bot", reviewerType: "Bot" }]), REASON.HUMAN_APPROVAL_MISSING],
      ["the dispatcher approved a gate (self-review)", approvalsOf(good, "runbook-owner-b"), REASON.HUMAN_APPROVAL_MISSING],
      ["no dispatcher named", approvalsOf(good, ""), REASON.HUMAN_APPROVAL_MISSING],
      ["an exercise of no runbook", { measurements: { ...committedDrill("incident-exercise").doc.measurements, runbooksExercised: [] } }, REASON.EVIDENCE_RED],
    ];
    for (const [label, recordOver, code] of cases) {
      const rec = committedDrill("incident-exercise", { recordOver });
      const c = judge("incident-exercise", [...gameDays(RUNBOOKS.slice(1)), rec]);
      assert.notEqual(c.status, STATUS.SATISFIED, label);
      assert.equal(c.outcomeClass, OUTCOME_CLASS.HOLD, label);
      assert.ok(codes(c).includes(code), `${label}: ${code} in ${JSON.stringify(c.reasons)}`);
    }
  });

  test("wrong SHA, kind, environment or run: never satisfied", () => {
    const cases = [
      ["model-rollback", "a run on another commit (the record is honest about it)", committedDrill("model-rollback", { sha: F.OTHER_SHA }), REASON.SHA_MISMATCH],
      ["alert-routing", "the record of another drill kind's run", { ...committedDrill("model-rollback"), doc: { ...committedDrill("model-rollback").doc, drillKind: "alert-routing" } }, REASON.RUN_NOT_PRODUCER],
      ["alert-routing", "another drill's artifact", committedDrill("alert-routing", { content: { artifact: "ops-drill-model-rollback" } }), REASON.CONTENT_MISMATCH],
      ["capacity-cost", "a record claiming production for a staging run", committedDrill("capacity-cost", { recordOver: { environment: "production" } }), REASON.ENVIRONMENT_MISMATCH],
      ["incident-exercise", "a run not dispatched as the drill (title)", committedDrill("incident-exercise", { run: { title: `Ops drill incident-exercise local — ${F.SHA}: dashboard-db-failover` } }), REASON.RUN_INPUTS],
      ["model-rollback", "a run of another workflow", committedDrill("model-rollback", { run: { path: ".github/workflows/rollback.yml" } }), REASON.RUN_NOT_PRODUCER],
      ["model-rollback", "a failed run", committedDrill("model-rollback", { run: { conclusion: "failure" } }), REASON.EVIDENCE_RED],
      ["model-rollback", "a run whose rollback job never ran", committedDrill("model-rollback", { run: { jobs: ["preflight", "record"] } }), REASON.RUN_INPUTS],
      ["alert-routing", "a record dated outside its run", committedDrill("alert-routing", { run: { startedH: 20, completedH: 10 } }), REASON.RUN_WINDOW],
      ["alert-routing", "operator-edited bytes (not the run's artifact)", committedDrill("alert-routing", { content: { sha256: "f".repeat(64) } }), REASON.CONTENT_MISMATCH],
      ["incident-exercise", "a record of another release manifest", committedDrill("incident-exercise", { recordOver: { manifestSha256: "d".repeat(64) } }), REASON.MANIFEST_MISMATCH],
      // Staging only until the P01 post-rollout quiescence watches the drill: a production binding rollback is never evidence.
      ["model-rollback", "a production run of the model-rollback drill", committedDrill("model-rollback", { run: { title: TITLES["model-rollback"]("production") } }), REASON.RUN_INPUTS],
    ];
    for (const [kind, label, rec, code] of cases) {
      const c = judge(kind, rec);
      assert.notEqual(c.status, STATUS.SATISFIED, `${kind}: ${label}`);
      assert.ok(c.reasons.some((r) => r.code === code), `${kind}: ${label}: ${code} in ${JSON.stringify(c.reasons.map((r) => r.code))}`);
    }
  });

  test("a failed drill is recorded failed by the producer itself, and artifact measurements need the run's own bytes", () => {
    // The rollback job failed: the record job still publishes, with outcome failed.
    const needs = NEEDS["model-rollback"]();
    needs.rollback.result = "failure";
    const failed = committedDrill("model-rollback", { needs, run: { conclusion: "failure", jobConclusion: { rollback: "failure" } } });
    assert.equal(failed.doc.outcome, "failed");
    assert.equal(judge("model-rollback", failed).status, STATUS.RED);
    // The gate after the rollback served from the OLD binding: the drill did not prove the rollback.
    const stale = NEEDS["model-rollback"]();
    stale["serving-gate-after-rollback"].outputs.bindings = JSON.stringify([{ modelId: "aivo-tutor", deploymentId: "dep_candidate", artifactDigest: DIGEST_A }]);
    const unproven = committedDrill("model-rollback", { needs: stale });
    assert.equal(unproven.doc.outcome, "failed");
    assert.ok(unproven.doc.factProblems.includes("serving-gate-not-on-rollback-target"));
    assert.equal(judge("model-rollback", unproven).status, STATUS.RED);
    // An auto-acknowledgement leaves no acknowledging owner: failed, RED.
    const noOwner = NEEDS["alert-routing"]();
    noOwner.page.outputs.acknowledged_by = "";
    assert.equal(judge("alert-routing", committedDrill("alert-routing", { needs: noOwner })).status, STATUS.RED);
    // Measurements read from the artifact are unknown when the bytes are not the run's artifact.
    const unbound = committedDrill("alert-routing", { content: { fromArtifact: false } });
    const c = judge("alert-routing", unbound);
    assert.equal(c.measurements?.alertToPageSeconds ?? null, null);
    assert.ok(c.reasons.some((r) => /measurements not derivable/.test(r.detail)), JSON.stringify(c.reasons));
  });

  test("validation: approval gates and runbook coverage are declared with their artifact measurements", () => {
    const req = (mutate) => {
      const r = clone(REQ);
      mutate(r.conditions.find((c) => c.id === "ops.incident-runbooks"));
      return validateRequirements(r, depsFor(ROOT)).join("\n");
    };
    assert.equal(req(() => {}), "");
    assert.match(req((c) => (c.requiredApprovalGates = ["start", "approve-anything"])), /approval gate approve-anything is not a required job of the producer/);
    assert.match(req((c) => (c.requiredApprovalGates = [])), /requiredApprovalGates must name the Environment-gated jobs/);
    assert.match(req((c) => (c.requiredMeasurements = c.requiredMeasurements.filter((m) => m !== "approvals"))), /requiredApprovalGates needs the approvals measurement/);
    assert.match(req((c) => (c.producer.measure.approvals = "job:start:conclusion")), /requiredApprovalGates needs the approvals measurement/);
    assert.match(req((c) => (c.requireRunbookCoverage = "yes")), /requireRunbookCoverage must be true or false/);
    assert.match(req((c) => (c.producer.measure.runbooksExercised = "job:start:conclusion")), /requireRunbookCoverage needs the runbooksExercised measurement/);
    // The committed game day keeps both rules.
    const cond = REQ.conditions.find((c) => c.id === "ops.incident-runbooks");
    assert.deepEqual(cond.requiredApprovalGates, ["start", "mitigated"]);
    assert.equal(cond.requireRunbookCoverage, true);
  });

  test("validation: an artifact measurement needs a declared producer artifact", () => {
    const r = clone(REQ);
    delete r.conditions.find((c) => c.id === "ops.alert-routing").producer.artifact;
    assert.match(validateRequirements(r, depsFor(ROOT)).join("\n"), /producer\.measure\.alertToPageSeconds reads the run's artifact, but the producer declares no artifact/);
    const bad = clone(REQ);
    bad.conditions.find((c) => c.id === "ops.alert-routing").producer.measure.acknowledgedBy = "artifact:../x";
    assert.match(validateRequirements(bad, depsFor(ROOT)).join("\n"), /producer\.measure\.acknowledgedBy must be/);
  });
});

describe("the committed dated certificate (docs/release/PRODUCTION_CERTIFICATE_2026-09-23)", () => {
  const cert = read("docs/release/PRODUCTION_CERTIFICATE_2026-09-23.json");
  const md = readFileSync(join(ROOT, "docs/release/PRODUCTION_CERTIFICATE_2026-09-23.md"), "utf8");

  test("is sealed and unaltered, and its summary is exactly the rendering of the object", () => {
    const integrity = verifyCertificateIntegrity(cert);
    assert.equal(integrity.ok, true, integrity.errors.join("; "));
    assert.equal(md, renderCertificateMarkdown(cert, { integrity }));
  });

  test("records HOLD with real reasons for the integration code head — never a GO", () => {
    assert.equal(cert.outcome, OUTCOME.HOLD);
    assert.match(cert.candidate.sha, /^[0-9a-f]{40}$/);
    assert.ok(fullGoInvariantProblems(cert).length > 0);
    assert.equal(cert.p01.postRollout.decision, null, "no deploy run has produced a production verdict for it");
    // What the merged code computes for the integration head (g1-g4 on g3a): nothing satisfied.
    assert.deepEqual(cert.summary, { conditions: 21, satisfied: 0, notApplicable: 0, blockedRealEnv: 12, hold: 9 });
    assert.ok(cert.reasonCodes.includes("db.real-postgres-certification:evidence-sha-mismatch"), "the only P07 attestation is the parent's");
    // That attestation predates the learning-svc and integration-svc legs: the record says so, it does not pass them.
    const p07 = cert.conditions.find((c) => c.id === "db.real-postgres-certification");
    for (const svc of ["learning-svc", "integration-svc"]) assert.ok(p07.reasons.some((r) => r.detail.includes(`no attestation for ${svc}`)), svc);
    assert.ok(cert.reasonCodes.includes("coverage.launch-matrix:coverage-evaluation-failed"));
    // Declared producer gaps HOLD. After g2 (drill and serving-gate producers),
    // g3a (P07 learning / integration legs) and g3b (ci.yml real-service
    // journeys), exactly one remains: the live LMS provider.
    assert.deepEqual(cert.reasonCodes.filter((c) => c.endsWith(`:${REASON.PRODUCER_MISSING}`)), [`journey.curriculum-context:${REASON.PRODUCER_MISSING}`]);
    const curriculum = cert.conditions.find((c) => c.id === "journey.curriculum-context");
    assert.deepEqual(curriculum.checks.filter((ch) => ch.reasons.some((r) => r.code === REASON.PRODUCER_MISSING)).map((ch) => ch.id), ["lms-connector-live"]);
    // g3a: the learning checks' producer gap is closed by the learning-svc P07 leg.
    assert.ok(!cert.reasonCodes.includes(`journey.family-learning:${REASON.PRODUCER_MISSING}`));
    // g2: the drills and the serving gate have declared producers; with no
    // producing run yet each is missing evidence that only a real environment
    // can produce — never satisfied.
    for (const id of ["ops.model-rollback", "ops.alert-routing", "ops.capacity-cost-limits", "ops.incident-runbooks", "model.serving-gate"]) {
      const c = cert.conditions.find((x) => x.id === id);
      assert.equal(c.status, STATUS.MISSING, id);
      assert.equal(c.outcomeClass, OUTCOME_CLASS.BLOCKED, id);
      assert.ok(cert.reasonCodes.includes(`${id}:${REASON.EVIDENCE_MISSING}`), id);
      assert.ok(!cert.reasonCodes.includes(`${id}:${REASON.PRODUCER_MISSING}`), `${id} has a declared producer`);
    }
    // g3b: the enquiry → lead check has a producer (ci.yml real-service-journeys):
    // it HOLDs on the record the candidate lacks, never on a declared gap.
    assert.ok(cert.reasonCodes.includes(`journey.public-enquiry-claims:${REASON.EVIDENCE_MISSING}`), "the enquiry check names its missing CI real-service record");
    assert.ok(!cert.reasonCodes.includes(`journey.public-enquiry-claims:${REASON.PRODUCER_MISSING}`), "no producer gap is declared for the public enquiry journey any more");
    // g3b: the two-tenant and two-replica SSE checks have that producer too:
    // each is MISSING and names the CI real-service record the candidate lacks;
    // two-tenant also names the staging report (the only lane whose cases can
    // prove b-denied-a). No producer gap is declared for either.
    assert.ok(!cert.reasonCodes.includes(`journey.access-safety-events:${REASON.PRODUCER_MISSING}`), "no producer gap is declared for the two-tenant or SSE checks any more");
    const access = cert.conditions.find((c) => c.id === "journey.access-safety-events");
    for (const check of ["two-tenant-denial", "messaging-sse-cutoff"]) {
      assert.equal(statusAt(cert, `journey.access-safety-events/${check}`).status, STATUS.MISSING, check);
      assert.ok(access.reasons.some((r) => r.code === REASON.EVIDENCE_MISSING && r.detail.startsWith(`${check}: no ci-real-service:comms-two-replica-sse-cutoff execution report`)), `${check} names its missing CI real-service record`);
    }
    assert.ok(access.reasons.some((r) => r.code === REASON.EVIDENCE_MISSING && r.detail.startsWith("two-tenant-denial: no staging-journeys execution report")), "two-tenant names the missing staging report");
    assert.equal(statusAt(cert, "journey.public-enquiry-claims/enquiry-to-platform-admin-lead").status, STATUS.MISSING);
    assert.ok(cert.reasonCodes.includes(`coverage.launch-matrix:${REASON.CLAIM_UNQUALIFIED}`));
    assert.ok(!JSON.stringify(cert).includes("owner exception"), "no claim rests on a waiver");
    // The P11 recheck: the candidate's copy is audited in release mode, where each advertised claim on unqualified slices is P1.
    const claimsAudit = cert.conditions.find((c) => c.id === "claims.public-audit");
    assert.equal(claimsAudit.status, STATUS.RED);
    assert.match(claimsAudit.sources[0], /--release$/);
    assert.ok(claimsAudit.reasons.some((r) => /advertised claim audience-neurodivergent rests on slices that are not qualified/.test(r.detail)), JSON.stringify(claimsAudit.reasons.map((r) => r.detail.slice(0, 80))));
    // Evaluated under the ONE merged requirements document (2026-09-24.int)...
    const committedRequirements = sha256Hex(readFileSync(join(ROOT, "docs/release/production-certificate-requirements.json")));
    assert.notEqual(cert.requirements.sha256, committedRequirements, "dated certificate is not current evidence after policy changes");
    assert.match(checkCertificateExpectations(cert, { requirementsSha256: committedRequirements }).join("\n"), /evaluated under requirements/);
    // ...and, like every dated record, never edited: once the requirements
    // change, the committed-requirements check a consumer runs (`verify`)
    // REFUSES it — a current decision needs a re-evaluation, never an edit.
    assert.match(checkCertificateExpectations(cert, { requirementsSha256: "0".repeat(64) }).join("\n"), new RegExp(`evaluated under requirements ${cert.requirements.sha256}, not the committed`));
    for (const c of cert.conditions) if (c.outcomeClass !== OUTCOME_CLASS.OK) assert.ok(c.runPackage, `${c.id} names what produces its evidence`);
  });
});

// ── requirements validation ────────────────────────────────────────────────

describe("the requirements document is validated (every reference resolves; no check can pass on supplementary evidence)", () => {
  test("the committed requirements, matrix and scope validate", () => {
    assert.deepEqual(validateCommitted(ROOT), []);
  });

  const deps = depsFor(ROOT);
  const adverse = [
    ["a check whose only evidence is supplementary (in-process)", (r) => (r.journeys[0].checks[0].evidence = [{ kind: "p01-evidence", evidenceId: "e2e-api-ui", class: "ci-in-process" }]), /no evidence item can be a real-service execution/],
    ["realServiceRequired:false on a check with executions", (r) => (r.journeys[0].checks[1].realServiceRequired = false), /only a check made of condition references may waive/],
    ["a two-tenant check without two-tenant cases", (r) => r.journeys[0].checks.find((c) => c.id === "two-tenant-denial").evidence.forEach((e) => delete e.twoTenantCases), /requires two independent tenants but no evidence \(or declared gap\) covers a-denied-b and b-denied-a/],
    ["a two-tenant check covering one direction only", (r) => r.journeys[0].checks.find((c) => c.id === "two-tenant-denial").evidence.forEach((e) => (e.twoTenantCases = (e.twoTenantCases ?? []).filter((tc) => tc.direction === "a-denied-b"))), /covers b-denied-a/],
    ["a two-tenant case naming a test the spec does not have", (r) => (r.journeys[0].checks.find((c) => c.id === "two-tenant-denial").evidence[0].twoTenantCases[1].title = "tenant-b cannot see anything (invented)"), /has no test titled "tenant-b cannot see anything \(invented\)"/],
    ["the retired regex marker (twoTenantSpecs)", (r) => (r.journeys[0].checks.find((c) => c.id === "two-tenant-denial").evidence[0].twoTenantSpecs = ["e2e/tests/cross-tenant.spec.ts"]), /twoTenantSpecs is retired/],
    ["a P01 job conclusion given a real-service class", (r) => (r.journeys[0].checks[0].evidence[0].class = "ci-real-db"), /a P01 job conclusion is not a per-suite execution record/],
    ["a check whose only 'real' evidence is a P01 job conclusion", (r) => (r.journeys[0].checks[1].evidence = [{ kind: "p01-evidence", evidenceId: "e2e-api-ui", class: "ci-job-conclusion" }]), /no evidence item can be a real-service execution/],
    ["an execution record without a producer or a declared gap", (r) => delete r.journeys[1].checks[0].evidence[0].producer, /name the workflow that produces this evidence/],
    ["an execution record whose producer publishes no artifact", (r) => delete r.journeys[1].checks[0].evidence[0].producer.artifact, /producer\.artifact \{name, file\} is required/],
    ["an ops drill without a producer or a declared gap", (r) => delete r.conditions.find((c) => c.id === "ops.alert-routing").producer, /ops\.alert-routing: name the workflow that produces this evidence/],
    ["an ops drill whose producer does not pin its inputs", (r) => delete r.conditions.find((c) => c.id === "ops.deployment-rollback").producer.displayTitle, /producer\.displayTitle must pin the run's inputs/],
    ["an ops drill measurement the producing run cannot provide", (r) => delete r.conditions.find((c) => c.id === "ops.deployment-rollback").producer.measure.smokeAfterRollback, /required measurement smokeAfterRollback is not derived from the producing run/],
    ["a producer workflow that does not exist", (r) => (r.conditions.find((c) => c.id === "ops.deployment-rollback").producer.workflowPath = ".github/workflows/invented.yml"), /producer workflow \.github\/workflows\/invented\.yml does not exist/],
    ["a serving gate without required pools", (r) => delete r.conditions.find((c) => c.id === "model.serving-gate").requiredPools, /requiredPools must name the pools/],
    ["an unknown P01 evidence id", (r) => (r.journeys[0].checks[0].evidence[0].evidenceId = "vibes"), /not a P01 policy evidence id/],
    ["a db suite P07 does not attest", (r) => (r.journeys[0].checks.find((c) => c.id === "adult-plans").evidence[0].suites = ["test/not-attested.test.ts"]), /not a P07 required suite/],
    ["a Maestro flow that does not exist", (r) => (r.journeys[0].checks[0].evidence[1].flows = ["no-such-flow.yaml"]), /Maestro flow no-such-flow\.yaml does not exist/],
    ["an unknown journey manifest id", (r) => (r.journeys[0].journeyManifestIds = ["invented-journey"]), /does not exist in e2e\/journeys\/journey-manifest\.yaml/],
    ["a waivable non-component condition", (r) => (r.conditions.find((c) => c.id === "ops.restore-pitr").waivable = true), /only a mobile\/model component condition may be waivable/],
    ["a condition without its run package", (r) => delete r.conditions.find((c) => c.id === "ops.alert-routing").runPackage, /evidenceSource and runPackage are required/],
    ["a missing required condition kind", (r) => (r.conditions = r.conditions.filter((c) => c.kind !== "restore-receipt")), /a restore-receipt condition is required/],
    ["rehearsal counted as a real-service class", (r) => r.realServiceClasses.push("rehearsal"), /may not include rehearsal/],
    ["a runbook path that does not exist", (r) => r.conditions.find((c) => c.id === "ops.incident-runbooks").runbooks.push("docs/runbooks/invented.md"), /runbook docs\/runbooks\/invented\.md does not exist/],
    ["a condition-ref to a condition that does not exist", (r) => (r.journeys[1].checks[1].evidence[0].condition = "claims.invented"), /condition claims\.invented does not exist/],
    // Launch coverage (P11 recheck): what an item may prove about offline use and learning profiles.
    ["an offline flow that is not one of the item's flows", (r) => (r.journeys[0].checks[0].evidence[1].offlineFlows = ["offline-resume.yaml"]), /offline flow offline-resume\.yaml is not one of the item's flows/],
    ["an 'offline' flow that never takes the device offline", (r) => (r.journeys[0].checks[0].evidence[1].offlineFlows = ["activation-plan-free-one-tap.yaml"]), /never takes the device offline \(no "setAirplaneMode: enabled" step\)/],
    ["offline use claimed by a deployed web spec", (r) => (r.journeys[0].checks[1].evidence[1].offlineFlows = ["offline-resume.yaml"]), /only device flows can prove offline use/],
    ["the baseline profile declared as a proven profile", (r) => (r.journeys[0].checks[0].evidence[1].learningProfiles = ["functioning:standard"]), /is the baseline profile every executed journey proves/],
    ["a learning profile the flows never seed", (r) => (r.journeys[0].checks[0].evidence[1].learningProfiles = ["neurodivergent:autism"]), /learning profile neurodivergent:autism is named in none of the item's flows\/specs/],
    ["a learning profile claimed by a P01 job conclusion", (r) => (r.journeys[0].checks[0].evidence[0].learningProfiles = ["neurodivergent:autism"]), /only device flows or deployed specs can prove a learning profile/],
  ];

  test("the evaluator audits the candidate's public copy in RELEASE mode: every advertised claim resting on unqualified slices is a P1 there", () => {
    const audit = runPublicClaimsAudit(ROOT, { sha: F.SHA });
    assert.equal(audit.findings?.mode, "release", "a per-change report would never count");
    assert.match(audit.source, /--release$/);
    const named = audit.findings.findings.filter((f) => f.severity === "P1" && /^advertised claim \S+ rests on slices that are not qualified/.test(f.message)).map((f) => /^advertised claim (\S+)/.exec(f.message)[1]).sort();
    assert.deepEqual(named, MATRIX.advertisedClaims.filter((c) => c.state === "advertised").map((c) => c.id).sort());
  });

  test("accepted: the committed durable-completion item's offline flows really take the device offline", () => {
    const r = clone(REQ);
    const item = r.journeys.find((j) => j.id === "journey.family-learning").checks.find((c) => c.id === "durable-completion-recovery").evidence.find((e) => e.kind === "device-flows");
    assert.deepEqual(item.offlineFlows, ["learner-lesson-complete-recovery.yaml", "offline-resume.yaml"]);
    assert.deepEqual(validateRequirements(r, deps), []);
  });
  for (const [name, edit, re] of adverse) {
    test(`refused: ${name}`, () => {
      const r = clone(SYN_REQ);
      edit(r);
      const problems = validateRequirements(r, deps);
      assert.ok(problems.some((p) => re.test(p)), `${re} in ${JSON.stringify(problems, null, 2)}`);
    });
  }
});

// ── normalization of real reports ──────────────────────────────────────────

describe("real reports are normalized, never upgraded", () => {
  test("Playwright: expected passes, flaky passes (and is counted), skipped is skipped, anything else fails", () => {
    const doc = normalizePlaywrightReport({ stats: { startTime: F.iso(1) }, suites: [{ file: "staging/a.spec.ts", specs: [{ file: "staging/a.spec.ts", tests: [{ status: "expected" }, { status: "flaky" }, { status: "skipped" }, { status: "unexpected" }, { status: "timedOut" }] }] }] }, { source: "staging-journeys", sha: F.SHA.toUpperCase(), runId: 7 });
    assert.deepEqual(doc.specs["tests/staging/a.spec.ts"], { passed: 2, failed: 2, skipped: 1, flaky: 1 });
    assert.equal(doc.sha, F.SHA);
    assert.equal(doc.runId, "7");
    assert.equal(doc.observedAt, F.iso(1));
  });

  test("Vitest: files made repo-relative; pending/todo/skipped are skipped", () => {
    const doc = normalizeVitestReport({ startTime: F.NOW, testResults: [{ name: `/w/${LIVE_SUITE}`, assertionResults: [{ status: "passed" }, { status: "pending" }, { status: "todo" }, { status: "failed" }] }] }, { source: "live-provider:google-classroom", sha: F.SHA, repoRoot: "/w" });
    assert.deepEqual(doc.specs[LIVE_SUITE], { passed: 1, failed: 1, skipped: 2 });
    assert.equal(doc.observedAt, new Date(F.NOW).toISOString());
  });
});

// ── the Actions fetch layer ────────────────────────────────────────────────

/** Minimal zip writer shaped like upload-artifact@v4 (deflate + data-descriptor flag). */
function makeZip(files) {
  const local = [];
  const central = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content);
    const comp = zlib.deflateRawSync(data);
    const crc = zlib.crc32(data) >>> 0;
    const nameBuf = Buffer.from(name);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x8, 6); lh.writeUInt16LE(8, 8); lh.writeUInt16LE(nameBuf.length, 26);
    const dd = Buffer.alloc(16);
    dd.writeUInt32LE(0x08074b50, 0); dd.writeUInt32LE(crc, 4); dd.writeUInt32LE(comp.length, 8); dd.writeUInt32LE(data.length, 12);
    local.push(lh, nameBuf, comp, dd);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x8, 8); ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nameBuf.length, 28); ch.writeUInt32LE(offset, 42);
    central.push(ch, nameBuf);
    offset += lh.length + nameBuf.length + comp.length + dd.length;
  }
  const cd = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(Object.keys(files).length, 8); eocd.writeUInt16LE(Object.keys(files).length, 10); eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, cd, eocd]);
}

/** A read-only fake of the P01 GitHub client (listAll / downloadArtifactZip / getJson). */
function fakeClient({ artifacts = {}, zips = {}, jobs = {}, runs = {}, approvals = {} } = {}) {
  const calls = [];
  return {
    calls,
    async listAll(path, key) {
      calls.push(path);
      const m = /\/actions\/runs\/(\d+)\/(artifacts|jobs)/.exec(path);
      return { items: (m?.[2] === "artifacts" ? artifacts[m[1]] : jobs[m?.[1]]) ?? [], complete: true, key };
    },
    async downloadArtifactZip(_repo, id) {
      calls.push(`zip:${id}`);
      if (!zips[id]) throw new Error(`artifact ${id}: HTTP 404`);
      return zips[id];
    },
    async getJson(path) {
      calls.push(path);
      const approvalRun = /\/actions\/runs\/(\d+)\/approvals$/.exec(path);
      if (approvalRun) {
        if (!Object.hasOwn(approvals, approvalRun[1])) throw new Error("HTTP 404");
        return approvals[approvalRun[1]];
      }
      const r = runs[/\/runs\/(\d+)$/.exec(path)?.[1]];
      if (!r) throw new Error("HTTP 404");
      return r;
    },
  };
}

/** The Actions API shape of a run (GET /actions/runs/{id}) for fixture run facts. */
const apiRun = (f) => ({ id: Number(f.id), path: f.path, repository: { full_name: f.repository }, head_repository: { full_name: f.headRepository }, head_sha: f.headSha, head_branch: f.headBranch, workflow_id: f.workflowId, run_attempt: f.attempt, event: f.event, display_title: f.displayTitle, status: f.status, conclusion: f.conclusion, created_at: f.createdAt, run_started_at: f.startedAt, updated_at: f.completedAt, actor: { login: f.actor ?? "fixture-dispatcher" }, triggering_actor: { login: f.actor ?? "fixture-dispatcher" } });
const apiJobs = (f) => f.jobs.map((j, n) => ({ id: n + 1, name: j.name, status: "completed", conclusion: j.conclusion, started_at: j.startedAt, completed_at: j.completedAt, run_attempt: 1 }));

function currentProducerWorld(candidate = CAND, { now = F.NOW, mobile = null, fail = null } = {}) {
  const w = { runs: {}, jobs: {}, artifacts: {}, zips: {}, workflows: {} };
  const shift = (s) => new Date(Date.parse(s) + now - F.NOW).toISOString();
  for (const def of F.policy().evidence.filter((x) => ["build", "staging", "mobile-store-release"].includes(x.id))) {
    const r = F.goodRun(def, { cand: candidate });
    const raw = apiRun({ ...r, attempt: r.runAttempt, startedAt: r.createdAt, completedAt: r.updatedAt });
    raw.head_sha = candidate.sha;
    raw.display_title = `fixture ${candidate.sha}`;
    for (const k of ["created_at", "run_started_at", "updated_at"]) raw[k] = shift(raw[k]);
    if (fail === def.id) raw.conclusion = "failure";
    w.runs[r.id] = raw; w.workflows[def.workflowId] = [raw];
    w.jobs[r.id] = apiJobs(r).map((j) => ({ ...j, started_at: shift(j.started_at), completed_at: shift(j.completed_at) }));
    w.artifacts[r.id] = r.artifacts.map((a, n) => {
      const spec = def.artifacts[n];
      const content = def.id === "mobile-store-release" && spec.content ? mobile ?? a.content : a.content;
      const zip = makeZip({ [spec.file ?? "fixture.json"]: bytesOf(content ?? {}) });
      w.zips[a.id] = zip;
      return { id: a.id, name: a.name, digest: `sha256:${sha256Hex(zip)}`, created_at: shift(a.createdAt), workflow_run: { id: r.id, head_sha: candidate.sha } };
    });
  }
  return w;
}
function producerClient(w) {
  const base = fakeClient(w);
  return { ...base, async listAll(path, key) {
    const m = /\/workflows\/(\d+)\/runs/.exec(path);
    if (m) return { items: w.workflows?.[m[1]] ?? [], complete: true };
    return base.listAll(path, key);
  } };
}
function mobileCandidate() {
  const mobile = { track: "production", profile: "production", gitSha: F.SHA, result: "PASS", version: "1.0.0", submitMode: "exact-id", usedLatestFlag: false, builds: [{ platform: "ios", buildId: "ios-fixture-build" }, { platform: "android", buildId: "android-fixture-build" }], iosSubmissionId: "ios-fixture-submission", androidSubmissionId: "android-fixture-submission" };
  const doc = clone(CAND.manifest.doc);
  doc.agentCertification = { executionMode: "post-image-http" };
  doc.mobileRelease = { gitSha: F.SHA, evidenceSha256: sha256Hex(bytesOf(mobile)), iosBuildId: mobile.builds[0].buildId, androidBuildId: mobile.builds[1].buildId, iosSubmissionId: mobile.iosSubmissionId, androidSubmissionId: mobile.androidSubmissionId };
  return { candidate: { ...CAND, manifest: { doc, sha256: sha256Hex(bytesOf(doc)) } }, mobile };
}

describe("current machine ledger blocks use canonical P01 observation/evaluation", () => {
  test("derives only staging, sealed post-image and exact-ID mobile from digest-checked current artifacts", async () => {
    const { candidate, mobile } = mobileCandidate();
    const out = await fetchAutomaticLaunchBlocks({ client: producerClient(currentProducerWorld(candidate, { mobile })), policy: F.policy(), candidate, now: F.NOW });
    assert.deepEqual(Object.keys(out.records).sort(), ["postImageCertification", "signedMobile", "staging"]);
    for (const [block, r] of Object.entries(out.records)) {
      assert.ok(r.doc[block], JSON.stringify(out.errors));
      assert.equal(r.provenance.via, "p01-current-source");
      assert.match(r.provenance.archiveDigest, /^sha256:/);
    }
  });
  for (const [name, patch] of [
    ["failed latest staging run", (w) => { const r = w.workflows[F.policy().evidence.find((d) => d.id === "staging").workflowId][0]; r.conclusion = "failure"; }],
    ["tampered build archive", (w) => { const r = w.workflows[302784704][0]; w.zips[w.artifacts[r.id][0].id] = makeZip({ "release-manifest.json": bytesOf({ commit: F.SHA }) }); }],
  ]) test(name + " cannot be replaced by older positive ledger claims", async () => {
    const { candidate, mobile } = mobileCandidate(), w = currentProducerWorld(candidate, { mobile }); patch(w);
    const out = await fetchAutomaticLaunchBlocks({ client: producerClient(w), policy: F.policy(), candidate, now: F.NOW });
    assert.ok(Object.values(out.records).some((r) => r.loadError));
  });
});

test("online workflow inputs freeze A, consume post-freeze external evidence, keep A clean and reject B", async () => {
  const dir = tmp(), root = join(dir, "candidate"), out = join(dir, "certificate.json");
  mkdirSync(root);
  const put = (rel, value) => { const file = join(root, rel); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, bytesOf(value)); };
  put("docs/release/launch-evidence.json", { schema: LAUNCH_LEDGER_SCHEMA, observedAt: null, release: { gitSha: null } });
  put("scripts/ci/db-certification-manifest.json", F.DB_CERT.manifest);
  for (const journal of Object.keys(JOURNALS)) put(journal, JSON.parse(readFileSync(join(ROOT, journal))));
  const git = (...args) => {
    const p = spawnSync("git", args, { cwd: root, encoding: "utf8" });
    assert.equal(p.status, 0, p.stderr); return p.stdout.trim();
  };
  git("init"); git("add", "."); git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-m", "freeze candidate source");
  const A = git("rev-parse", "HEAD"), tree = loadCandidateTree(root, { requirements: SYN_REQ });
  const before = Object.fromEntries(["docs/release/launch-evidence.json", "scripts/ci/db-certification-manifest.json", ...Object.keys(JOURNALS)].map((rel) => [rel, sha256Hex(readFileSync(join(root, rel)))]));
  const now = Date.now(), shift = (s) => new Date(Date.parse(s) + now - F.NOW).toISOString();
  const { candidate: c0, mobile: m0 } = mobileCandidate();
  const mobile = { ...m0, gitSha: A };
  const manifest = JSON.parse(JSON.stringify(c0.manifest.doc).replaceAll(F.SHA, A));
  manifest.builtAt = shift(manifest.builtAt); manifest.mobileRelease.evidenceSha256 = sha256Hex(bytesOf(mobile));
  const candidate = { sha: A, manifest: { doc: manifest, sha256: sha256Hex(bytesOf(manifest)) }, schemaJournals: tree.schemaJournals };
  const w = currentProducerWorld(candidate, { now, mobile });
  w.artifacts[F.CURRENT_RUN.id] = [{ id: 889, name: "release-manifest", workflow_run: { id: F.CURRENT_RUN.id }, digest: `sha256:${sha256Hex(makeZip({ "release-manifest.json": bytesOf(manifest) }))}` }];
  w.zips[889] = makeZip({ "release-manifest.json": bytesOf(manifest) });
  const doc = JSON.parse(JSON.stringify(ledger()).replaceAll(F.SHA, A));
  doc.release = launchLedgerBinding(candidate);
  for (const block of Object.values(doc).filter((v) => v && typeof v === "object")) if (block.reviewedAt) block.reviewedAt = shift(block.reviewedAt);
  for (const block of ["learnerDefects", "accessibilityMatrix", "focus", "analytics"]) {
    doc[block].reviewer ??= "fixture-human";
    doc[block].reviewedAt ??= shift(F.iso(0.25));
  }
  doc.observedAt = shift(doc.observedAt);
  const rec = ledgerRecord();
  const run = { ...rec.provenance.run, headSha: "e".repeat(40), displayTitle: `qualify frozen ${A}`, createdAt: shift(F.iso(0.5)), startedAt: shift(F.iso(0.5)), completedAt: shift(F.iso(0)), jobs: rec.provenance.run.jobs.map((j) => ({ ...j, startedAt: shift(j.startedAt), completedAt: shift(j.completedAt) })) };
  w.runs[run.id] = apiRun(run); w.jobs[run.id] = apiJobs(run);
  const zip = makeZip({ "launch-ledger.json": bytesOf(doc) });
  w.artifacts[run.id] = [{ id: 888, name: "launch-ledger", digest: `sha256:${sha256Hex(zip)}`, workflow_run: { id: Number(run.id) }, created_at: shift(F.iso(0.25)) }]; w.zips[888] = zip;
  w.approvals ??= {};
  w.approvals[run.id] = ["learnerDefects", "accessibilityMatrix", "focus", "analytics"].map((block) => ({
    state: "approved",
    user: { type: "User", login: doc[block].reviewer },
    environments: [{ id: 44, name: "launch-human-evidence" }],
    submitted_at: doc[block].reviewedAt,
  }));
  const blockRunId = "84000002";
  const blockRun = {
    id: blockRunId,
    repository: REPO,
    headRepository: REPO,
    headSha: "e".repeat(40),
    headBranch: "main",
    event: "workflow_dispatch",
    workflowId: BLOCK_LEDGER_PRODUCER.workflowId,
    path: BLOCK_LEDGER_PRODUCER.workflowPath,
    displayTitle: `Launch ledger learnerDefects production candidate ${A}`,
    status: "completed",
    conclusion: "success",
    attempt: 1,
    actor: "fixture-dispatcher",
    createdAt: shift(F.iso(0.6)),
    startedAt: shift(F.iso(0.5)),
    completedAt: shift(F.iso(0.1)),
    jobs: [{ name: "produce", conclusion: "success", startedAt: shift(F.iso(0.5)), completedAt: shift(F.iso(0.2)) }],
  };
  const blockDoc = {
    schema: LAUNCH_LEDGER_SCHEMA,
    release: launchLedgerBinding(candidate),
    observedAt: shift(F.iso(0.3)),
    workflowRun: { id: blockRunId, attempt: 1, path: BLOCK_LEDGER_PRODUCER.workflowPath },
    learnerDefects: { ...doc.learnerDefects },
  };
  const blockZip = makeZip({ "launch-ledger.json": bytesOf(blockDoc) });
  w.runs[blockRunId] = apiRun(blockRun);
  w.jobs[blockRunId] = apiJobs(blockRun);
  w.artifacts[blockRunId] = [{ id: 887, name: BLOCK_LEDGER_PRODUCER.artifact.name, digest: `sha256:${sha256Hex(blockZip)}`, workflow_run: { id: Number(blockRunId) }, created_at: shift(F.iso(0.25)) }];
  w.zips[887] = blockZip;
  w.approvals ??= {};
  w.approvals[blockRunId] = [{
    state: "approved",
    user: { type: "User", login: blockDoc.learnerDefects.reviewer },
    environments: [{ id: 44, name: "launch-human-evidence" }],
    submitted_at: blockDoc.learnerDefects.reviewedAt,
  }];
  const reqPath = join(dir, "requirements.json"), evidenceDir = join(dir, "evaluator-evidence");
  const req = clone(REQ); req.conditions.find((c) => c.kind === "launch-evidence-ledger").producer = clone(LEDGER_PRODUCER);
  for (const block of ["learnerDefects", "accessibilityMatrix", "focus", "analytics"]) req.conditions.find((c) => c.kind === "launch-evidence-ledger").blockProducers[block] = { producer: clone(LEDGER_PRODUCER) };
  writeFileSync(reqPath, bytesOf(req)); mkdirSync(evidenceDir);
  const pointer = join(evidenceDir, "launch-ledger.json");
  writeFileSync(pointer, bytesOf({ workflowRun: { id: run.id } }));
  const env = { GITHUB_ACTIONS: "true", GITHUB_REPOSITORY: REPO, GITHUB_RUN_ID: "999900001", GITHUB_RUN_ATTEMPT: "1", GITHUB_WORKFLOW_REF: `${REPO}/${CERTIFICATE_WORKFLOW.path}@refs/heads/main`, GITHUB_WORKFLOW_SHA: "e".repeat(40) };
  const evaluate = async (extra = [], sha = A) => {
    const code = await cliMain(["evaluate", "--sha", sha, "--run", String(F.CURRENT_RUN.id), "--fetch-evidence", "--candidate-root", root, "--requirements", reqPath, "--out", out, ...extra], env, () => {}, { client: producerClient(w) });
    assert.equal(code, 1, "all unrelated missing real proofs correctly keep this CLI integration fixture HOLD");
    return JSON.parse(readFileSync(out));
  };
  const aggregate = await evaluate(["--launch-ledger-run", run.id]);
  assert.equal(aggregate.evaluator.mode, "online");
  assert.equal(aggregate.candidate.sha, A);
  assert.equal(statusAt(aggregate, "release.launch-evidence-ledger").status, STATUS.SATISFIED, dump(aggregate));
  assert.equal(candidateTreeSha(root), A);
  assert.equal(git("status", "--porcelain", "--untracked-files=all"), "");
  for (const [rel, digest] of Object.entries(before)) assert.equal(sha256Hex(readFileSync(join(root, rel))), digest);
  // An evaluator-only pointer update takes the same built/deployed A, without rebuilding it.
  writeFileSync(pointer, bytesOf({ blockRecords: Object.fromEntries(["learnerDefects", "accessibilityMatrix", "focus", "analytics"].map((block) => [block, { workflowRun: { id: block === "learnerDefects" ? blockRunId : run.id, attempt: 1 } }])) }));
  for (const block of ["learnerDefects", "accessibilityMatrix", "focus", "analytics"]) {
    const owner = req.conditions.find((c) => c.kind === "launch-evidence-ledger").blockProducers[block];
    if (!owner?.producer) req.conditions.find((c) => c.kind === "launch-evidence-ledger").blockProducers[block] = { producer: clone(LEDGER_PRODUCER) };
  }
  req.conditions.find((c) => c.kind === "launch-evidence-ledger").blockProducers.learnerDefects = { producer: clone(BLOCK_LEDGER_PRODUCER) };
  writeFileSync(reqPath, bytesOf(req));
  const pointers = await evaluate(["--evidence-dir", evidenceDir]);
  assert.equal(statusAt(pointers, "release.launch-evidence-ledger").status, STATUS.SATISFIED, dump(pointers));
  assert.equal(candidateTreeSha(root), A);
  const buildId = String(w.workflows[302784704][0].id);
  // Reproduce the old tracked-ledger cycle with the same full workflow inputs.
  put("docs/release/launch-evidence.json", doc); git("add", "."); git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-m", "commit post-freeze ledger (invalidates candidate)");
  const B = git("rev-parse", "HEAD"); assert.notEqual(B, A);
  const changed = await evaluate(["--launch-ledger-run", run.id], B);
  assert.notEqual(statusAt(changed, "release.launch-evidence-ledger").status, STATUS.SATISFIED);
  assert.equal(candidateTreeSha(root), B);
  console.log(`P01 execution trace (fixture only): frozen A=${A}; post-freeze API producer=${run.id}/1 artifact=888 archive=sha256:${sha256Hex(zip)}; online launch condition=SATISFIED; evaluator-only block pointers=SATISFIED; reused build=${buildId}; A clean + source byte hashes unchanged; tracked-ledger commit B=${B} -> ${statusAt(changed, "release.launch-evidence-ledger").status}; overall certificate HOLD (other substantive proof missing).`);
});

describe("external launch ledger: producer artifact and exact frozen identity", () => {
  function world(doc = ledger()) {
    const rec = ledgerRecord(doc), run = rec.provenance.run;
    const zip = makeZip({ "launch-ledger.json": bytesOf(doc) });
    return { runs: { [run.id]: apiRun(run) }, jobs: { [run.id]: apiJobs(run) }, artifacts: { [run.id]: [{ id: 884, name: "launch-ledger", digest: `sha256:${sha256Hex(zip)}`, created_at: F.iso(0.25), workflow_run: { id: Number(run.id) } }] }, zips: { 884: zip } };
  }
  const context = (w) => ({ client: fakeClient(w), repository: REPO, requirements: SYN_REQ });
  test("fetches online artifact bytes, not operator positives, and certifies the exact candidate", async () => {
    const i = input();
    i.evidence.launchLedger = await loadLaunchLedgerRun("84000001", context(world()));
    assert.equal(evaluateCertificate(i).outcome, OUTCOME.FULL_GO);
    const d = tmp(), pointer = join(d, "ledger.json");
    writeFileSync(pointer, bytesOf({ workflowRun: { id: "84000001" }, analytics: { ingestionHealthy: false } }));
    i.evidence.launchLedger = await loadLaunchLedger(pointer, context(world()));
    assert.equal(evaluateCertificate(i).outcome, OUTCOME.FULL_GO, "only downloaded producer claims count");
  });
  for (const [name, change] of [
    ["modified archive", (w) => { w.zips[884] = makeZip({ "launch-ledger.json": bytesOf(ledger({ analytics: { ingestionHealthy: false } })) }); }],
    ["fork producer", (w) => { w.runs[84000001].head_repository.full_name = "fork/aivo"; }],
    ["wrong numeric workflow", (w) => { w.runs[84000001].workflow_id++; }],
    ["failed latest attempt", (w) => { w.runs[84000001].run_attempt = 2; w.runs[84000001].conclusion = "failure"; }],
    ["successful rerun carrying old artifact", (w) => { w.runs[84000001].run_attempt = 2; w.runs[84000001].run_started_at = F.iso(0.1); w.runs[84000001].updated_at = F.iso(0); }],
    ["missing API archive digest", (w) => { delete w.artifacts[84000001][0].digest; }],
    ["undeclared ref", (w) => { w.runs[84000001].head_branch = "untrusted"; }],
  ]) test(`${name} fails closed`, async () => {
    const w = world(); change(w);
    const i = input(); i.evidence.launchLedger = await loadLaunchLedgerRun("84000001", context(w));
    assert.notEqual(evaluateCertificate(i).outcome, OUTCOME.FULL_GO);
  });
  for (const [name, mutate] of [
    ["candidate B", (d) => { d.release.gitSha = F.OTHER_SHA; }],
    ["wrong manifest", (d) => { d.release.manifestSha256 = "f".repeat(64); }],
    ["wrong image", (d) => { d.release.images[Object.keys(d.release.images)[0]] = `sha256:${"f".repeat(64)}`; }],
    ["stale observation", (d) => { d.observedAt = F.iso(300); }],
    ["missing human reviewer", (d) => { delete d.accessibilityMatrix.reviewer; }],
    ["missing substantive evidence", (d) => { d.learnerDefects.openP0 = null; }],
  ]) test(`${name} fails closed even in a genuine producer artifact`, async () => {
    const d = ledger(); mutate(d);
    const i = input(); i.evidence.launchLedger = await loadLaunchLedgerRun("84000001", context(world(d)));
    assert.notEqual(evaluateCertificate(i).outcome, OUTCOME.FULL_GO);
  });
  test("unsigned/hash-only operator assertions fail closed", () => {
    const i = input(); i.evidence.launchLedger = { doc: ledger(), sha256: sha256Hex(bytesOf(ledger())), source: "operator disk" };
    const c = statusAt(evaluateCertificate(i), "release.launch-evidence-ledger");
    assert.notEqual(c.status, STATUS.SATISFIED);
    assert.ok(c.reasons.some((r) => r.code === REASON.EVIDENCE_UNVERIFIABLE));
  });
});

describe("external launch-ledger block: frozen candidate and actual Environment approval", () => {
  const BLOCK_RUN_ID = "84000002";
  const REVIEWED_AT = F.iso(0.3);
  function blockDocument(over = {}) {
    return {
      schema: LAUNCH_LEDGER_SCHEMA,
      release: launchLedgerBinding({ ...CAND, schemaJournals: JOURNALS }),
      observedAt: F.iso(0.3),
      workflowRun: { id: BLOCK_RUN_ID, attempt: 1, path: BLOCK_LEDGER_PRODUCER.workflowPath },
      learnerDefects: {
        gitSha: F.SHA,
        openP0: 0,
        evidenceRef: `https://github.com/${REPO}/issues?q=is%3Aissue+is%3Aopen+label%3Alearner-p0`,
        reviewer: "fixture-reviewer",
        reviewedAt: REVIEWED_AT,
      },
      ...over,
    };
  }
  function blockWorld({ doc = blockDocument(), run = {}, approval = {}, tamperArchive = false } = {}) {
    const facts = {
      id: BLOCK_RUN_ID,
      repository: REPO,
      headRepository: REPO,
      headSha: "e".repeat(40),
      headBranch: "main",
      event: "workflow_dispatch",
      workflowId: BLOCK_LEDGER_PRODUCER.workflowId,
      path: BLOCK_LEDGER_PRODUCER.workflowPath,
      displayTitle: `Launch ledger learnerDefects production candidate ${F.SHA}`,
      status: "completed",
      conclusion: "success",
      attempt: 1,
      actor: "fixture-dispatcher",
      createdAt: F.iso(0.6),
      startedAt: F.iso(0.5),
      completedAt: F.iso(0.1),
      jobs: [{ name: "produce", conclusion: "success", startedAt: F.iso(0.5), completedAt: F.iso(0.2) }],
      ...run,
    };
    const zip = makeZip({ "launch-ledger.json": bytesOf(doc) });
    const review = {
      state: "approved",
      user: { type: "User", login: doc.learnerDefects?.reviewer ?? "fixture-reviewer" },
      environments: [{ id: 44, name: "launch-human-evidence" }],
      submitted_at: doc.learnerDefects?.reviewedAt ?? REVIEWED_AT,
      ...approval,
    };
    const world = {
      runs: { [BLOCK_RUN_ID]: apiRun(facts) },
      jobs: { [BLOCK_RUN_ID]: apiJobs(facts) },
      artifacts: {
        [BLOCK_RUN_ID]: [{
          id: 885,
          name: BLOCK_LEDGER_PRODUCER.artifact.name,
          digest: `sha256:${sha256Hex(zip)}`,
          created_at: F.iso(0.25),
          workflow_run: { id: Number(BLOCK_RUN_ID) },
        }],
      },
      zips: { 885: tamperArchive ? makeZip({ "launch-ledger.json": bytesOf({ ...doc, learnerDefects: { ...doc.learnerDefects, openP0: 1 } }) }) : zip },
      approvals: { [BLOCK_RUN_ID]: [review] },
    };
    return { world, doc, facts };
  }
  function blockRequirements() {
    const requirements = clone(SYN_REQ);
    const condition = requirements.conditions.find((item) => item.kind === "launch-evidence-ledger");
    condition.blockProducers.learnerDefects = { producer: clone(BLOCK_LEDGER_PRODUCER) };
    return requirements;
  }
  async function fetchedCase(options = {}) {
    const { world, doc } = blockWorld(options);
    const record = await loadLaunchLedgerRun(BLOCK_RUN_ID, {
      client: fakeClient(world),
      repository: REPO,
      requirements: blockRequirements(),
    }, "launch-block:learnerDefects");
    const i = input({ requirements: blockRequirements() });
    i.evidence.launchLedger.records = { learnerDefects: record };
    return { certificate: evaluateCertificate(i), record, doc };
  }
  test("reads a reviewed post-freeze block from its latest artifact without changing the candidate", async () => {
    const { certificate, record } = await fetchedCase();
    assert.equal(record.provenance.verified, true);
    assert.equal(record.provenance.content.fromArtifact, true);
    assert.match(record.provenance.content.archiveDigest, /^sha256:[a-f0-9]{64}$/);
    assert.equal(statusAt(certificate, "release.launch-evidence-ledger").status, STATUS.SATISFIED, dump(certificate));
  });
  for (const [name, options] of [
    ["wrong candidate SHA", { doc: blockDocument({ learnerDefects: { ...blockDocument().learnerDefects, gitSha: F.OTHER_SHA } }) }],
    ["wrong manifest", { doc: blockDocument({ release: { ...launchLedgerBinding({ ...CAND, schemaJournals: JOURNALS }), manifestSha256: "f".repeat(64) } }) }],
    ["forged reviewer", { doc: blockDocument({ learnerDefects: { ...blockDocument().learnerDefects, reviewer: "forged-reviewer" } }), approval: { user: { type: "User", login: "fixture-reviewer" } } }],
    ["self reviewer", { run: { actor: "fixture-reviewer" } }],
    ["wrong producer path", { run: { path: ".github/workflows/other.yml" } }],
    ["wrong numeric workflow ID", { run: { workflowId: BLOCK_LEDGER_PRODUCER.workflowId + 1 } }],
    ["fork head repository", { run: { headRepository: "fork/AIVO-LEARNING-ENTERPRISE-READY" } }],
    ["stale record", { doc: blockDocument({ observedAt: F.iso(300) }) }],
    ["failed latest rerun", { run: { attempt: 2, conclusion: "failure" } }],
    ["non-latest rerun", { run: { attempt: 2 } }],
    ["tampered artifact archive", { tamperArchive: true }],
    ["missing evidenceRef", { doc: blockDocument({ learnerDefects: { ...blockDocument().learnerDefects, evidenceRef: "" } }) }],
    ["missing substantive block data", { doc: blockDocument({ learnerDefects: { ...blockDocument().learnerDefects, openP0: null } }) }],
    ["approval timestamp mismatch", { approval: { submitted_at: F.iso(0.2) } }],
  ]) test(`${name} fails closed in online block retrieval`, async () => {
    const { certificate, record } = await fetchedCase(options);
    assert.notEqual(statusAt(certificate, "release.launch-evidence-ledger").status, STATUS.SATISFIED, dump(certificate));
    if (["forged reviewer", "self reviewer", "approval timestamp mismatch"].includes(name)) assert.ok(record.loadError);
  });
});

describe("fetch layer: only the artifacts of the runs the post-rollout verdict accepted", () => {
  const post = BASE.post;
  const ev = (id) => post.evidence.find((e) => e.id === id);
  function world() {
    const artifacts = {};
    const zips = {};
    let nextId = 5000;
    const add = (runId, name, files, over = {}) => {
      const zip = makeZip(files);
      const id = ++nextId;
      zips[id] = zip;
      (artifacts[runId] ??= []).push({ id, name, digest: `sha256:${sha256Hex(zip)}`, expired: false, workflow_run: { id: Number(runId) }, ...over });
      return id;
    };
    add(ev("db-certification").runId, "db-certification-attestation", { "db-certification-attestation.json": bytesOf(DB_ATT) });
    const spec = (file, title) => ({ file, specs: [{ title, file, tests: [{ status: "expected" }] }] });
    const report = { stats: { startTime: F.iso(20) }, suites: [spec("staging/parent-write-journeys.spec.ts", A_DENIED_B), spec("cross-tenant.spec.ts", B_DENIED_A)] };
    add(ev("staging").runId, "staging-journey-report", { "journey-results.json": JSON.stringify(report) });
    for (const p of ["android", "ios"]) add(ev("mobile-device-certification").runId, `e2e-certification-${p}`, { [`e2e-certification-${p}.json`]: bytesOf(CERTS[p]) });
    add(ev("model-production-readiness").runId, ev("model-production-readiness").artifacts[0].name, { "model-readiness.json": bytesOf(GO_AUDIT) });
    const receipt = restore();
    add(F.CURRENT_RUN.id, "restore-drill-receipt", { "receipt.json": receipt.receiptBytes, "receipt.sha256": receipt.sha256Sidecar, "receipt.hmac": receipt.hmacSidecar });
    const jobs = { [F.CURRENT_RUN.id]: [{ id: 1, name: "verify-restore-drill", status: "completed", conclusion: "success", started_at: F.iso(3), completed_at: F.iso(2.9), run_attempt: 1 }] };
    return { artifacts, zips, jobs, add };
  }

  test("reads the accepted runs' artifacts, binds the staging report to the verdict's candidate and run, and feeds the certificate", async () => {
    const w = world();
    const client = fakeClient(w);
    const out = await fetchAcceptedEvidence({ client, policy: F.policy(), deployRunId: String(F.CURRENT_RUN.id), postVerdict: post });
    assert.deepEqual(out.errors, []);
    assert.equal(out.dbAttestation.sha256, sha256Hex(bytesOf(DB_ATT)));
    assert.equal(out.journeyExecutions.length, 1);
    assert.equal(out.journeyExecutions[0].doc.sha, post.candidate.sha);
    assert.equal(out.journeyExecutions[0].doc.runId, String(ev("staging").runId));
    assert.deepEqual(out.journeyExecutions[0].provenance, { verified: true, via: "p01-accepted-run", runId: String(ev("staging").runId), detail: out.journeyExecutions[0].provenance.detail }, "read from the run P01 accepted");
    assert.equal(out.deviceCertifications.length, 2);
    // The model audit read is exactly the bytes P01 judged for this run.
    assert.equal(out.modelAudit.sha256, ev("model-production-readiness").artifacts[0].contentSha256);
    assert.deepEqual(out.restore.gateJob, { job: "verify-restore-drill", conclusion: "success", runId: String(F.CURRENT_RUN.id) });
    assert.equal(out.restore.hmacKey, null, "the certificate never holds the production restore key");
    // Only artifacts of the accepted runs and this deploy run were listed.
    const listed = client.calls.filter((c) => c.includes("/artifacts")).map((c) => /runs\/(\d+)/.exec(c)[1]);
    for (const r of listed) assert.ok([ev("db-certification").runId, ev("staging").runId, ev("mobile-device-certification").runId, ev("model-production-readiness").runId, F.CURRENT_RUN.id].map(String).includes(r), r);
    // End to end: the fetched evidence satisfies the conditions it feeds.
    const i = input();
    Object.assign(i.evidence, { dbAttestation: out.dbAttestation, deviceCertifications: out.deviceCertifications, restore: out.restore, modelAudit: out.modelAudit, journeyExecutions: [...out.journeyExecutions, liveRecord()] });
    const cert = evaluateCertificate(i);
    assert.equal(cert.outcome, OUTCOME.FULL_GO, dump(cert));
  });

  test("an artifact of another run, an expired one, an ambiguous name or a digest mismatch is refused — and recorded as a failed read", async () => {
    const cases = [
      ["another run", (a) => (a.workflow_run.id = 1), /is not in run/],
      ["expired", (a) => (a.expired = true), /is not in run .* \(or expired\)/],
      ["digest mismatch", (a) => (a.digest = `sha256:${"0".repeat(64)}`), /digest does not match/],
    ];
    for (const [name, edit, re] of cases) {
      const w = world();
      edit(w.artifacts[ev("db-certification").runId][0]);
      const out = await fetchAcceptedEvidence({ client: fakeClient(w), policy: F.policy(), deployRunId: String(F.CURRENT_RUN.id), postVerdict: post });
      assert.equal(out.dbAttestation.doc, undefined, name);
      assert.match(out.dbAttestation.fetchError, re, name);
      assert.ok(out.errors.some((e) => /db-certification-attestation/.test(e) && re.test(e)), `${name}: ${out.errors}`);
    }
    const w = world();
    w.add(ev("db-certification").runId, "db-certification-attestation", { "db-certification-attestation.json": "{}" });
    const out = await fetchAcceptedEvidence({ client: fakeClient(w), policy: F.policy(), deployRunId: String(F.CURRENT_RUN.id), postVerdict: post });
    assert.ok(out.errors.some((e) => /ambiguous/.test(e)));
  });

  test("a failed read of an artifact the accepted verdict judged is UNVERIFIABLE in the certificate — never a fallback to weaker evidence (P11 review)", async () => {
    const w = world();
    // Nothing of the accepted runs can be read (e.g. 7-day retention passed).
    for (const runId of [ev("db-certification").runId, ev("staging").runId, ev("mobile-device-certification").runId, ev("model-production-readiness").runId]) delete w.artifacts[runId];
    const out = await fetchAcceptedEvidence({ client: fakeClient(w), policy: F.policy(), deployRunId: String(F.CURRENT_RUN.id), postVerdict: post });
    assert.ok(out.dbAttestation.fetchError && out.modelAudit.fetchError);
    assert.equal(out.deviceCertifications.filter((c) => c.fetchError).length, 2);
    assert.ok(out.journeyExecutions.some((r) => r.fetchError && r.fetchSource === "staging-journeys"));
    const i = input();
    Object.assign(i.evidence, { dbAttestation: out.dbAttestation, modelAudit: out.modelAudit, deviceCertifications: out.deviceCertifications, journeyExecutions: [...out.journeyExecutions, liveRecord()] });
    const cert = evaluateCertificate(i);
    assert.equal(cert.outcome, OUTCOME.HOLD);
    assert.equal(statusAt(cert, "db.real-postgres-certification").status, STATUS.UNVERIFIABLE);
    assert.equal(statusAt(cert, "model.production-readiness-audit").status, STATUS.UNVERIFIABLE, "the verdict's PASS entry is not a substitute for the report it judged");
    assert.equal(statusAt(cert, "journey.family-learning/lesson-staging").status, STATUS.UNVERIFIABLE);
    assert.equal(statusAt(cert, "journey.family-learning/free-choice").status, STATUS.UNVERIFIABLE);
  });

  test("without a post-rollout verdict nothing but this run's receipt is read", async () => {
    const w = world();
    const client = fakeClient(w);
    const out = await fetchAcceptedEvidence({ client, policy: F.policy(), deployRunId: String(F.CURRENT_RUN.id), postVerdict: null });
    assert.equal(out.dbAttestation, undefined);
    assert.deepEqual(out.journeyExecutions, []);
    assert.ok(client.calls.every((c) => !c.includes("/artifacts") || c.includes(`/runs/${F.CURRENT_RUN.id}/`)));
  });

  test("a record's producing run is read through the API (head SHA, title, window, jobs) — the core binds it, the loader accepts nothing", async () => {
    const facts = drill("deployment-rollback").provenance.run;
    const client = fakeClient({ runs: { 81000001: apiRun(facts) }, jobs: { 81000001: apiJobs(facts) } });
    const read = await readRunFacts({ client, repository: REPO, runId: "81000001" });
    assert.deepEqual(read, { ...facts, attempt: null, workflowId: null, headBranch: null });
    const pv = await verifyOpsDrillRun({ client, repository: REPO, record: drill("deployment-rollback").doc, requirements: REQ });
    assert.equal(pv.verified, true);
    assert.deepEqual(pv.run, { ...facts, attempt: null, workflowId: null, headBranch: null });
    // A drill kind no workflow performs is never looked up at all (a declared
    // producer gap; g2 closed the committed ones, so a copy re-opens one).
    const gapReq = clone(REQ);
    const alert = gapReq.conditions.find((c) => c.id === "ops.alert-routing");
    delete alert.producer;
    alert.producerGap = "fixture: no workflow fires the alert";
    const none = await verifyOpsDrillRun({ client, repository: REPO, record: drill("alert-routing").doc, requirements: gapReq });
    assert.equal(none.verified, false);
    assert.match(none.detail, /declared producer gap/);
    assert.equal((await verifyOpsDrillRun({ client: fakeClient(), repository: REPO, record: drill("deployment-rollback").doc, requirements: REQ })).verified, false, "an unreadable run");
    assert.equal((await verifyOpsDrillRun({ client, repository: REPO, record: { drillKind: "deployment-rollback" }, requirements: REQ })).verified, false, "no run named");
  });

  test("the operator evidence directory: each record is bound to its producing run; artifact producers REPLACE the operator's JSON with the run's own bytes", async () => {
    const d = tmp();
    const gate = servingGate();
    const live = liveRecord();
    const rawReport = { startTime: F.NOW - 20 * H, testResults: [{ name: join(ROOT, LIVE_SUITE), assertionResults: [{ status: "passed" }, { status: "passed" }] }] };
    // The operator files: a pointer that CLAIMS more than the run published.
    writeFileSync(join(d, "serving-gate.json"), bytesOf({ ...gate.doc, decision: "GO", workflowRun: { id: 83000001 }, note: "operator copy" }));
    writeFileSync(join(d, "ops-drill-rollback.json"), bytesOf(drill("deployment-rollback").doc));
    writeFileSync(join(d, "journey-execution-gc-live.json"), bytesOf({ ...live.doc, specs: { [LIVE_SUITE]: { passed: 99, failed: 0, skipped: 0 } } }));
    writeFileSync(join(d, "notes.json"), "{}\n");
    const w = { artifacts: {}, zips: {}, runs: {}, jobs: {} };
    let nextId = 7000;
    const publish = (runId, name, files) => {
      const zip = makeZip(files);
      const id = ++nextId;
      w.zips[id] = zip;
      (w.artifacts[runId] ??= []).push({ id, name, digest: `sha256:${sha256Hex(zip)}`, expired: false, workflow_run: { id: Number(runId) } });
    };
    for (const f of [gate.provenance.run, drill("deployment-rollback").provenance.run, live.provenance.run]) {
      w.runs[f.id] = apiRun(f);
      w.jobs[f.id] = apiJobs(f);
    }
    publish(83000001, "serving-gate-evidence", { "serving-gate.json": bytesOf(gate.doc) });
    publish(82000001, "gc-live-report", { "vitest.json": bytesOf(rawReport) });
    const client = fakeClient(w);
    const logs = [];
    const out = await loadEvidenceDir(d, { client, repository: REPO, requirements: SYN_REQ, log: (m) => logs.push(m) });
    assert.ok(logs.some((l) => /notes\.json: not a recognized evidence file/.test(l)));
    // The serving gate IS the run's artifact (the operator's extra field is gone).
    assert.deepEqual(out.servingGate.doc, gate.doc);
    assert.equal(out.servingGate.sha256, gate.sha256);
    assert.equal(out.servingGate.provenance.content.fromArtifact, true);
    // The execution report is re-normalized from the raw artifact for the run's head SHA: 2 passes, not the claimed 99.
    assert.deepEqual(out.journeyExecutions[0].doc.specs[LIVE_SUITE], { passed: 2, failed: 0, skipped: 0 });
    assert.equal(out.journeyExecutions[0].doc.sha, F.SHA);
    // The drill (no artifact producer) keeps the pointer, with its run's facts.
    assert.equal(out.opsDrills[0].provenance.run.displayTitle, "Rollback staging — web both, backend all");
    // They feed the certificate exactly like the fixtures.
    const i = input();
    i.evidence.servingGate = out.servingGate;
    i.evidence.opsDrills = [...i.evidence.opsDrills.filter((x) => x.doc.drillKind !== "deployment-rollback"), ...out.opsDrills];
    i.evidence.journeyExecutions = [i.evidence.journeyExecutions[0], ...out.journeyExecutions];
    assert.equal(evaluateCertificate(i).outcome, OUTCOME.FULL_GO, dump(evaluateCertificate(i)));
    // Without API access nothing is verified; a missing directory is simply empty.
    const offline = await loadEvidenceDir(d, { client: null, repository: REPO, requirements: SYN_REQ });
    assert.equal(offline.opsDrills[0].provenance.verified, false);
    assert.equal(offline.journeyExecutions[0].provenance.verified, false);
    const none = await loadEvidenceDir(join(d, "absent"), { client, repository: REPO, requirements: SYN_REQ });
    assert.deepEqual(none, { servingGate: null, opsDrills: [], journeyExecutions: [], launchLedger: null, protectedObservations: [] });
  });

  test("the review's forgery: hand-written drill and execution records naming the REAL green CI run are never evidence", async () => {
    // CI #2796 as the API returns it: ci.yml, success, head_sha = the parent commit, created long before.
    const ci = runFacts({ id: 35904497320, path: ".github/workflows/ci.yml", title: "CI", jobs: ["verify", "release-gate"], headSha: "f2d19447818b1110d823f927a889fdc3cb8ca65a", startedH: 30, completedH: 29 });
    const client = fakeClient({ runs: { [ci.id]: apiRun(ci) }, jobs: { [ci.id]: apiJobs(ci) } });
    const d = tmp();
    const forged = (kind) => ({ ...drill(kind).doc, workflowRun: { id: Number(ci.id), path: ".github/workflows/ci.yml" }, measurements: { alertToPageSeconds: 1, acknowledgedBy: "nobody" } });
    for (const kind of Object.keys(DRILLS)) writeFileSync(join(d, `ops-drill-${kind}.json`), bytesOf(forged(kind)));
    writeFileSync(join(d, "journey-execution-gc-live.json"), bytesOf({ ...liveRecord().doc, workflowRun: { id: ci.id, path: ".github/workflows/ci.yml" } }));
    // Against the committed requirements (every drill has its real producer workflow) and the fixture producers alike.
    for (const requirements of [REQ, SYN_REQ]) {
      const out = await loadEvidenceDir(d, { client, repository: REPO, requirements });
      const i = input({ requirements });
      i.evidence.opsDrills = out.opsDrills;
      i.evidence.journeyExecutions = [i.evidence.journeyExecutions[0], ...out.journeyExecutions];
      const cert = evaluateCertificate(i);
      assert.equal(cert.outcome, OUTCOME.HOLD);
      for (const id of ["ops.deployment-rollback", "ops.alert-routing", "ops.capacity-cost-limits", "ops.incident-runbooks", "ops.model-rollback"]) assert.notEqual(statusAt(cert, id).status, STATUS.SATISFIED, `${id}: ${JSON.stringify(statusAt(cert, id).reasons)}`);
      assert.notEqual(statusAt(cert, "journey.curriculum-context/lms-connector-live").status, STATUS.SATISFIED);
      if (requirements === SYN_REQ) {
        const rb = statusAt(cert, "ops.deployment-rollback");
        for (const code of [REASON.RUN_NOT_PRODUCER, REASON.SHA_MISMATCH, REASON.RUN_WINDOW]) assert.ok(rb.reasons.some((r) => r.code === code), `${code} in ${JSON.stringify(rb.reasons)}`);
        assert.ok(statusAt(cert, "journey.curriculum-context/lms-connector-live").reasons.some((r) => r.code === REASON.CONTENT_MISMATCH), "a report not read from the producer's artifact");
      }
    }
  });
});

// ── CLI ────────────────────────────────────────────────────────────────────

describe("CLI", () => {
  const node = (args, env = {}) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", cwd: ROOT, env: { ...process.env, GITHUB_ACTIONS: "", GITHUB_STEP_SUMMARY: "", GITHUB_OUTPUT: "", CANDIDATE_EVIDENCE_HMAC_KEY: "", PRODUCTION_CERTIFICATE_HMAC_KEY: "", ...env }, maxBuffer: 64 * 1024 * 1024 });

  test("validate: the committed requirements, matrix and scope are valid", () => {
    const r = node(["validate"]);
    assert.equal(r.status, 0, r.stderr);
  });

  test("evaluate -> verify -> summarize on the committed requirements (offline reproduction): HOLD, sealed, unsigned, summary from the object", () => {
    const d = tmp();
    const pre = join(d, "pre.json");
    const post = join(d, "post.json");
    writeFileSync(pre, bytesOf(BASE.pre));
    writeFileSync(post, bytesOf(BASE.post));
    const manifest = join(d, "release-manifest.json");
    writeFileSync(manifest, bytesOf(CAND.manifest.doc));
    const out = join(d, "certificate.json");
    const summary = join(d, "certificate.md");
    const r = node(["evaluate", "--sha", F.SHA, "--out", out, "--summary-out", summary, "--pre-mutation-verdict", pre, "--post-rollout-verdict", post, "--manifest", manifest, "--now", new Date(F.NOW).toISOString()], { CANDIDATE_EVIDENCE_HMAC_KEY: F.HMAC_KEY, PRODUCTION_CERTIFICATE_HMAC_KEY: "must-not-sign-offline" });
    assert.equal(r.status, 1, r.stderr + r.stdout);
    const cert = JSON.parse(readFileSync(out, "utf8"));
    assert.equal(cert.outcome, OUTCOME.HOLD);
    assert.equal(cert.evaluator.mode, "offline-reproduction");
    assert.equal(cert.integrity.hmac, null, "an offline reproduction is never signed");
    assert.equal(statusAt(cert, "release.post-rollout-verdict").status, STATUS.SATISFIED, "the P01 verdict was consumed through the HMAC key");
    assert.equal(cert.inputs.postRolloutVerdict, BASE.post.integrity.sha256);
    assert.equal(readFileSync(summary, "utf8"), renderCertificateMarkdown(cert, { integrity: verifyCertificateIntegrity(cert) }));
    // Candidate-tree evidence the fixture's SHA does not match is a mismatch, not a pass.
    assert.notEqual(statusAt(cert, "claims.public-audit").status, STATUS.SATISFIED);
    const ok = node(["verify", "--certificate", out, "--expect-sha", F.SHA, "--expect-outcome", "HOLD,BLOCKED_REAL_ENV"]);
    assert.equal(ok.status, 0, ok.stderr);
    assert.equal(node(["verify", "--certificate", out, "--expect-sha", F.OTHER_SHA]).status, 1);
    assert.equal(node(["verify", "--certificate", out, "--expect-outcome", "FULL_GO"]).status, 1);
    assert.equal(node(["verify", "--certificate", out, "--require-signature"]).status, 1);
    const tampered = join(d, "tampered.json");
    writeFileSync(tampered, JSON.stringify({ ...cert, outcome: OUTCOME.FULL_GO }));
    const t = node(["verify", "--certificate", tampered]);
    assert.equal(t.status, 1);
    assert.match(t.stderr, /altered after sealing/);
    const s = node(["summarize", "--certificate", tampered]);
    assert.equal(s.status, 1);
    assert.match(s.stdout, /INVALID CERTIFICATE/);
  });

  test("journeys normalizes a real report; usage errors exit 2", () => {
    const d = tmp();
    const report = join(d, "vitest.json");
    writeFileSync(report, JSON.stringify({ startTime: F.NOW, testResults: [{ name: join(ROOT, LIVE_SUITE), assertionResults: [{ status: "passed" }] }] }));
    const out = join(d, "record.json");
    const r = node(["journeys", "--report", report, "--format", "vitest", "--source", "live-provider:google-classroom", "--sha", F.SHA, "--run-id", "82000001", "--workflow-path", ".github/workflows/lms-live-sandbox.yml", "--out", out]);
    assert.equal(r.status, 0, r.stderr);
    const rec = JSON.parse(readFileSync(out, "utf8"));
    assert.deepEqual(rec.specs[LIVE_SUITE], { passed: 1, failed: 0, skipped: 0 });
    assert.deepEqual(rec.workflowRun, { id: "82000001", path: ".github/workflows/lms-live-sandbox.yml" });
    assert.equal(node(["evaluate", "--out", join(d, "x.json")]).status, 2);
    assert.equal(node(["evaluate", "--sha", F.SHA, "--out", join(d, "x.json"), "--run", "not-a-number"]).status, 2);
    assert.equal(node(["resolve"]).status, 2);
    assert.equal(node(["nope"]).status, 2);
  });
});

describe("the committed dated certificate (docs/release/PRODUCTION_CERTIFICATE_2026-09-24)", () => {
  // Re-evaluated (online-local, unsigned) for the fully integrated code head
  // e940c7a6 with THAT commit's own P07 attestation (CI #2807, run
  // 35957323141, artifact 10791795237; zip sha256 7af5ce9b… equal to the API
  // digest) and its ci.yml real-service journey records (artifact
  // 10790718816) — supplied as files, without an Actions API read-back.
  const cert = read("docs/release/PRODUCTION_CERTIFICATE_2026-09-24.json");
  const md = readFileSync(join(ROOT, "docs/release/PRODUCTION_CERTIFICATE_2026-09-24.md"), "utf8");

  test("is sealed and unaltered, and its summary is exactly the rendering of the object", () => {
    const integrity = verifyCertificateIntegrity(cert);
    assert.equal(integrity.ok, true, integrity.errors.join("; "));
    assert.equal(md, renderCertificateMarkdown(cert, { integrity }));
    assert.deepEqual(certificateConsistencyProblems(cert), []);
    assert.ok(!JSON.stringify(cert).includes("/tmp/"), "no operator scratch paths in a committed record");
  });

  test("records HOLD for the integrated head: the exact-SHA P07 certification is the ONLY satisfied condition", () => {
    assert.equal(cert.outcome, OUTCOME.HOLD);
    assert.equal(cert.candidate.sha, "e940c7a6f7835071b407a1e468256fe4f071f925");
    assert.ok(fullGoInvariantProblems(cert).length > 0);
    assert.equal(cert.p01.postRollout.decision, null, "no deploy run has produced a production verdict for it");
    assert.deepEqual(cert.summary, { conditions: 21, satisfied: 1, notApplicable: 0, blockedRealEnv: 14, hold: 6 });
    const satisfied = cert.conditions.filter((c) => c.status === STATUS.SATISFIED).map((c) => c.id);
    assert.deepEqual(satisfied, ["db.real-postgres-certification"]);
    // The attestation is the candidate's own (no SHA mismatch any more) and
    // certifies the schema revisions of both migration journals.
    assert.ok(!cert.reasonCodes.includes(`db.real-postgres-certification:${REASON.SHA_MISMATCH}`));
    const p07 = cert.conditions.find((c) => c.id === "db.real-postgres-certification");
    assert.equal(p07.evidenceClass, "ci-real-db");
    assert.deepEqual(p07.sources, ["ci-run-35957323141/db-certification-attestation/db-certification-attestation.json"]);
    assert.deepEqual(p07.schemaRevisions.map((r) => r.journal).sort(), ["apps/web/src/server/db/migrations/meta/_journal.json", "packages/db/drizzle/meta/_journal.json"]);
    // Records supplied as files are never evidence without their producing
    // run read back through the Actions API: the SSE-cutoff and enquiry
    // checks stay unverifiable, never satisfied.
    for (const path of ["journey.access-safety-events/messaging-sse-cutoff", "journey.public-enquiry-claims/enquiry-to-platform-admin-lead"]) {
      assert.notEqual(statusAt(cert, path).status, STATUS.SATISFIED, path);
    }
    assert.ok(cert.reasonCodes.includes(`journey.access-safety-events:${REASON.EVIDENCE_UNVERIFIABLE}`));
    assert.ok(cert.reasonCodes.includes(`journey.public-enquiry-claims:${REASON.EVIDENCE_UNVERIFIABLE}`));
    // Nothing else moved: no production verdict, the model plane holds, the
    // advertised coverage is unqualified and the release-mode claims audit is red.
    for (const id of ["release.pre-mutation-verdict", "release.post-rollout-verdict", "model.serving-gate", "ops.model-rollback", "ops.alert-routing", "ops.capacity-cost-limits", "ops.incident-runbooks"]) {
      assert.equal(cert.conditions.find((c) => c.id === id).status, STATUS.MISSING, id);
    }
    for (const id of ["model.program-truth", "coverage.launch-matrix", "claims.public-audit"]) {
      assert.equal(cert.conditions.find((c) => c.id === id).status, STATUS.RED, id);
    }
    const committedRequirements = sha256Hex(readFileSync(join(ROOT, "docs/release/production-certificate-requirements.json")));
    assert.match(checkCertificateExpectations(cert, { requirementsSha256: committedRequirements, expectSha: "e940c7a6f7835071b407a1e468256fe4f071f925" }).join("\n"), /evaluated under requirements/);
  });
});

describe("a committed Focus scope decision takes the Focus observation out of scope, and only a complete one", () => {
  const DECISION = {
    path: "docs/release/focus-scope-decision.json",
    sha256: "9".repeat(64),
    schema: "aivo.focus-scope-decision/v1",
    decision: "focus-out-of-scope",
    approvers: { product: "Product Owner", legal: "Legal Owner", accessibility: "Accessibility Owner" },
    approvalRef: "fixture://approvals/focus-scope-2026-12",
    approvedAt: "2026-01-01",
  };
  const withFocus = (focus, { dropObservation = false } = {}) => {
    const i = input();
    i.evidence.launchLedger = ledgerRecord(ledger({ focus }));
    if (dropObservation) i.evidence.protectedObservations = i.evidence.protectedObservations.filter((r) => r.doc.kind !== "focus-certification");
    return i;
  };
  const outOfScope = (scopeDecision = clone(DECISION)) => ({ gitSha: F.SHA, inclusive: false, evidenceRef: "fixture: committed scope decision", scopeDecision });

  test("no decision record: the observation is evaluated exactly as before", () => {
    assert.equal(statusAt(evaluateCertificate(input()), "focus.candidate-certification").status, STATUS.SATISFIED);
    const cert = evaluateCertificate(withFocus({ gitSha: F.SHA, inclusive: false, evidenceRef: "fixture: no decision" }, { dropObservation: true }));
    assert.equal(statusAt(cert, "focus.candidate-certification").status, STATUS.MISSING, dump(cert));
    assert.equal(statusAt(cert, "focus.candidate-certification").focusScope, undefined);
  });

  test("a complete decision: NOT_APPLICABLE, the decision is named in the certificate, and the outcome is scoped, never FULL_GO", () => {
    const cert = evaluateCertificate(withFocus(outOfScope(), { dropObservation: true }));
    const c = statusAt(cert, "focus.candidate-certification");
    assert.equal(c.status, STATUS.NOT_APPLICABLE, dump(cert));
    assert.deepEqual(c.focusScope, { inclusive: false, decision: { path: DECISION.path, sha256: DECISION.sha256, decision: DECISION.decision, approvalRef: DECISION.approvalRef, approvedAt: DECISION.approvedAt, approvers: DECISION.approvers } });
    assert.equal(c.reasons[0].code, "scope-decision");
    assert.match(c.reasons[0].detail, /fixture:\/\/approvals\/focus-scope-2026-12.*product Product Owner, legal Legal Owner, accessibility Accessibility Owner/);
    assert.equal(cert.outcome, OUTCOME.PARTIAL_SCOPED, dump(cert));
    assert.equal(cert.summary.notApplicable, 1);
    assert.deepEqual(certificateConsistencyProblems(cert), []);
  });

  for (const [name, change] of [
    ["no legal approver", (f) => { delete f.scopeDecision.approvers.legal; }],
    ["blank accessibility approver", (f) => { f.scopeDecision.approvers.accessibility = " "; }],
    ["no product approver", (f) => { delete f.scopeDecision.approvers.product; }],
    ["no approval reference", (f) => { delete f.scopeDecision.approvalRef; }],
    ["no approval date", (f) => { delete f.scopeDecision.approvedAt; }],
    ["approval dated in the future", (f) => { f.scopeDecision.approvedAt = "2999-01-01"; }],
    ["another decision", (f) => { f.scopeDecision.decision = "focus-in-scope"; }],
    ["another schema", (f) => { f.scopeDecision.schema = "aivo.focus-scope-decision/v0"; }],
    ["another record path", (f) => { f.scopeDecision.path = "docs/release/other.json"; }],
    ["no record digest", (f) => { delete f.scopeDecision.sha256; }],
    ["Focus-inclusive block", (f) => { f.inclusive = true; }],
    ["block for another candidate", (f) => { f.gitSha = "e".repeat(40); }],
  ]) {
    test(`an incomplete decision fails closed: ${name} keeps the observation required`, () => {
      const focus = outOfScope();
      change(focus);
      const c = statusAt(evaluateCertificate(withFocus(focus, { dropObservation: true })), "focus.candidate-certification");
      assert.notEqual(c.status, STATUS.NOT_APPLICABLE);
      assert.equal(c.status, STATUS.MISSING);
      assert.equal(c.focusScope, undefined);
    });
  }

  test("the requirements bind scopeDecision only to the Focus observation and the committed record path", () => {
    assert.deepEqual(REQ.conditions.find((c) => c.id === "focus.candidate-certification").scopeDecision?.ledgerBlock, "focus");
    const r = clone(SYN_REQ);
    r.conditions.find((c) => c.id === "focus.candidate-certification").scopeDecision.record = "docs/release/elsewhere.json";
    r.conditions.find((c) => c.observationKind === "enrollment-runtime").scopeDecision = { ledgerBlock: "focus", record: "docs/release/focus-scope-decision.json" };
    const problems = validateRequirements(r, depsFor(ROOT)).join("\n");
    assert.match(problems, /focus\.candidate-certification: scopeDecision may only bind/);
    assert.match(problems, /enrollment\.runtime-enforcement: scopeDecision may only bind/);
  });
});
