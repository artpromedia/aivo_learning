// =============================================================================
// production-certificate.test.mjs — P11 production certificate: FULL_GO is
// reachable ONLY with complete, real, fresh evidence bound to the candidate.
// -----------------------------------------------------------------------------
// The fixture world is built from the P01 fixtures and the REAL P01 evaluator
// (evaluateCandidate + sealVerdict): a pre-mutation PHASE_PASS and a
// post-rollout FULL_PRODUCTION_GO for one candidate, whose judged artifact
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
// and the CLI.
//
// Run: node --test scripts/release/__tests__/production-certificate.test.mjs
// =============================================================================

import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { DECISION, evaluateCandidate, sealVerdict, sha256Hex, verifyVerdictIntegrity } from "../../ci/candidate-evidence-core.mjs";
import { journalPathOf } from "../../ci/db-certification.mjs";
import { SERVING_GATE_EVIDENCE_KIND } from "../../ci/model-production-readiness.mjs";
import { parseYamlLite } from "../../ci/journey-manifest-lib.mjs";
import * as F from "../../ci/__fixtures__/candidate-evidence/fixtures.mjs";
import {
  CERTIFICATE_SCHEMA,
  OPS_DRILL_SCHEMA,
  OUTCOME,
  OUTCOME_CLASS,
  REASON,
  STATUS,
  checkCertificateExpectations,
  evaluateCertificate,
  fullGoInvariantProblems,
  normalizePlaywrightReport,
  normalizeVitestReport,
  renderCertificateMarkdown,
  resolveCertificateScope,
  sealCertificate,
  validateRequirements,
  verifyCertificateIntegrity,
} from "../production-certificate-core.mjs";
import { fetchAcceptedEvidence, loadEvidenceDir, validateCommitted, verifyOpsDrillRun } from "../production-certificate.mjs";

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

/** A device certification in the generate-e2e-certification.mjs shape. */
function deviceCert(platform, { sha = F.SHA, patch = null, finishedAt = F.iso(10) } = {}) {
  const flows = ALL_FLOWS.map((flow) => ({ flow, status: "passed", startedAt: F.iso(11), finishedAt, ...(flow === "learner-lesson-complete" ? { ledgerCheck: "passed" } : {}) }));
  const doc = { e2eCertificationVersion: 1, platform, suite: "full", sha, runId: "71000001", artifact: { sha256: sha256Hex(`${platform}-binary`) }, journeyCoverage: { "learner-lesson-complete": "passed" }, startedAt: F.iso(11), finishedAt, counts: {}, complete: true, problems: [], flows, storeSubmissionId: null };
  if (patch) patch(doc);
  const n = (s) => doc.flows.filter((f) => f.status === s).length;
  doc.counts = { planned: doc.flows.length, passed: n("passed"), failed: n("failed"), notExecuted: n("not-executed"), missing: n("missing") };
  return doc;
}
const CERTS = { android: deviceCert("android"), ios: deviceCert("ios") };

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
function p01Pair({ scope = F.fullScope(), att = DB_ATT, certs = CERTS, preRunId = F.CURRENT_RUN.id } = {}) {
  const mutate = (def, runs) => {
    if (def.id === "db-certification") setContent(runs[0], "db-certification-attestation", att);
    if (def.id === "mobile-device-certification") for (const p of ["android", "ios"]) setContent(runs[0], `e2e-certification-${p}`, certs[p]);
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
const LIVE_SUITE = "services/integration-svc/src/__tests__/google-classroom-live.gated.test.ts";
const P09 = "infra/runpod/drills/p09-funded-operations-drill.json";
const DRILLS = {
  "deployment-rollback": { workflowRun: { id: 81000001, path: ".github/workflows/rollback.yml" }, measurements: { rollbackSeconds: 212, smokeAfterRollback: "passed" } },
  "model-rollback": { workflowRun: { id: 81000002, path: ".github/workflows/model-rollback.yml" }, measurements: { rollbackSeconds: 95, servingGateAfterRollback: "GO" } },
  "alert-routing": { workflowRun: { id: 81000003, path: ".github/workflows/ops-alert-drill.yml" }, measurements: { alertToPageSeconds: 41, acknowledgedBy: "sre-oncall-primary" } },
  "capacity-cost": { workflowRun: { id: 81000004, path: ".github/workflows/capacity-drill.yml" }, measurements: { peakLoad: "600 rps / p95 410ms", costCeilingRespected: true } },
  "incident-exercise": { workflowRun: { id: 81000005, path: ".github/workflows/game-day.yml" }, measurements: { runbooksExercised: 6, timeToMitigateSeconds: 1260 } },
};

function staging(post, { specs = { [STAGING_SPEC]: ["expected", "expected", "expected"] }, sha = F.SHA, runId = null, startTime = F.iso(20) } = {}) {
  const suites = Object.entries(specs).map(([file, statuses]) => {
    const rel = file.replace(/^tests\//, "");
    return { title: rel, file: rel, specs: [{ title: "journey", file: rel, tests: statuses.map((status) => ({ status })) }] };
  });
  const stagingRun = runId ?? post?.evidence?.find((e) => e.id === "staging")?.runId ?? null;
  return { doc: normalizePlaywrightReport({ stats: { startTime }, suites }, { source: "staging-journeys", sha, runId: stagingRun }), source: "staging-journey-report", provenance: { verified: true, detail: "fixture: producing run verified through the Actions API" } };
}
function liveRecord({ statuses = ["passed", "passed"], sha = F.SHA, startTime = F.NOW - 20 * H, provenance = { verified: true, detail: "fixture: producing run verified through the Actions API" } } = {}) {
  const report = { startTime, testResults: [{ name: `/work/${LIVE_SUITE}`, assertionResults: statuses.map((status) => ({ status })) }] };
  const workflowRun = { id: 82000001, path: ".github/workflows/lms-live-sandbox.yml" };
  return { doc: normalizeVitestReport(report, { source: "live-provider:google-classroom", sha, repoRoot: "/work", runId: workflowRun.id, workflowRun }), source: "gc-live.json", provenance };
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

function drill(kind, over = {}, provenance = { verified: true, detail: "fixture: run verified through the Actions API" }) {
  const d = DRILLS[kind];
  return {
    doc: { schema: OPS_DRILL_SCHEMA, drillKind: kind, evidenceClass: "real", candidateSha: F.SHA, manifestSha256: MANIFEST_SHA, environment: "staging", workflowRun: d.workflowRun, owner: "platform-sre", outcome: "passed", executedAt: F.iso(200), measurements: d.measurements, ...over },
    source: `ops-drill-${kind}.json`,
    provenance,
  };
}
function truth(statuses = {}) {
  const block = {};
  for (const k of ["sourceComplete", "realTrainingProven", "servingQualified", "productionAuthorized"]) block[k] = { status: statuses[k] ?? "PASS", evidenceAsOf: "2026-09-22", gates: statuses[k] && statuses[k] !== "PASS" ? [{ gate: `${k} fixture gate`, status: statuses[k] }] : [] };
  const doc = { runpodExecutionPathStatus: block };
  return { doc, sha256: sha256Hex(bytesOf(doc)), source: "docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json" };
}
function servingGate(over = {}) {
  const doc = { kind: SERVING_GATE_EVIDENCE_KIND, decision: "GO", observedAt: F.iso(0.1), reasonCodes: [], pools: [{ modelId: "aivo-tutor", artifactDigest: `sha256:${"a".repeat(64)}`, stage: "production" }], ...over };
  return { doc, sha256: sha256Hex(bytesOf(doc)), source: "serving-gate.json" };
}
function ledger(over = {}) {
  return {
    staging: { gitSha: F.SHA, status: "certified", evidenceRef: "deploy-staging run 1" },
    signedMobile: { gitSha: F.SHA, status: "pass", submitMode: "exact-id", iosBuildId: "ios-4711", androidBuildId: "android-4711", evidenceRef: "mobile-release run 2" },
    postImageCertification: { gitSha: F.SHA, status: "certified", executionMode: "post-image-http", evidenceRef: "build run 3" },
    learnerDefects: { gitSha: F.SHA, openP0: 0, evidenceRef: "tracker query" },
    accessibilityMatrix: { gitSha: F.SHA, requiredCombos: 4, satisfiedCombos: 4, unsatisfied: [], evidenceRef: "a11y matrix run" },
    focus: { inclusive: false },
    analytics: { gitSha: F.SHA, schemaVersion: 1, ingestionHealthy: true },
    ...over,
  };
}
const claims = ({ p0 = 0, p1 = 0, sha = F.SHA } = {}) => ({
  findings: { summary: { total: p0 + p1, p0, p1, p2: 0, p3: 0 }, findings: [...Array(p0)].map(() => ({ severity: "P0", file: "apps/web/src/components/marketing/Probe.tsx", line: 1, message: "universal coverage claim" })) },
  sha,
  observedAt: F.iso(0),
  source: "scripts/check-public-claims.mjs --root <candidate>",
});
function supportedServing() {
  const s = clone(SERVING);
  const cell = s.pools["aivo-tutor"].cells.find((c) => c.subject === "math" && c.gradeBand === "K-2");
  Object.assign(cell, { state: "supported", reason: "fixture: every required category passed + a signed stage decision", evidence: ["fixture"] });
  return s;
}
/** One advertised slice (math K-2), qualified by cleared rights + a supported cell + the executed family journey. */
function synMatrix() {
  const m = clone(MATRIX);
  m.slices = m.slices.filter((s) => s.id === "math-k-2-en-authored-web");
  m.advertisedClaims = [{ id: "math-k2", state: "advertised", patterns: ["\\bK-2 math\\b"], slices: ["math-k-2-en-authored-web"] }];
  return m;
}

/** Requirements whose journeys exercise every evidence kind (the committed conditions, unchanged). */
function synReq() {
  const r = clone(REQ);
  r.journeys = [
    {
      id: "journey.family-learning",
      title: "Family learning (fixture)",
      p11: "Account -> child -> Free/paid -> assessment -> lesson -> completion -> progress (fixture)",
      journeyManifestIds: ["learner-lesson-durable-completion"],
      checks: [
        { id: "free-choice", what: "Free choice", evidence: [{ kind: "p01-evidence", evidenceId: "ci", class: "ci-real-db" }, { kind: "device-flows", platforms: ["android", "ios"], flows: ["activation-plan-free-one-tap.yaml"], component: "mobile" }] },
        { id: "lesson-staging", what: "Lesson on the deployed candidate", evidence: [{ kind: "p01-evidence", evidenceId: "e2e-api-ui", class: "ci-real-service" }, { kind: "playwright-specs", source: "staging-journeys", class: "deployed", specs: [STAGING_SPEC] }] },
        { id: "parent-visible-progress", what: "Progress visible to the parent", evidence: [{ kind: "device-flows", platforms: ["android", "ios"], flows: ["learner-lesson-complete.yaml"], requireLedgerCheck: true, component: "mobile" }, { kind: "p01-evidence", evidenceId: "e2e-api-ui", class: "ci-in-process" }] },
        {
          id: "two-tenant-denial",
          what: "Two tenants",
          tenants: 2,
          evidence: [
            { kind: "playwright-specs", source: "staging-journeys", class: "deployed", specs: [STAGING_SPEC], twoTenantSpecs: [`e2e/${STAGING_SPEC}`] },
            { kind: "p01-evidence", evidenceId: "e2e-api-ui", class: "ci-in-process", twoTenantSpecs: ["e2e/tests/cross-tenant.spec.ts"] },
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
        { id: "lms-connector-live", what: "Live connector", scopeable: true, evidence: [{ kind: "execution-record", source: "live-provider:google-classroom", class: "deployed", suites: [LIVE_SUITE], requiresRealEnvironment: true }] },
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
    candidate: { sha: F.SHA, manifest: { doc: clone(CAND.manifest.doc), sha256: MANIFEST_SHA, source: "release-manifest.json" }, dbManifest: F.DB_CERT, schemaJournals: clone(JOURNALS), modelTruth: truth() },
    p01: {
      policy: F.policy(),
      policySha256: F.POLICY_SHA,
      hmacKey: F.HMAC_KEY,
      preMutation: { source: "pre-mutation-verdict.json", verdict: clone(pre), provenance: null },
      postRollout: { source: "post-rollout-verdict.json", verdict: clone(post), provenance: null },
    },
    evidence: {
      dbAttestation: { doc: clone(DB_ATT), sha256: sha256Hex(bytesOf(DB_ATT)), source: "db-certification-attestation.json" },
      launchLedger: { doc: ledger(), focusRequirements: null, source: "docs/release/launch-evidence.json" },
      modelAudit: null,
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
  test("pre-mutation PHASE_PASS and post-rollout FULL_PRODUCTION_GO for the same run and candidate", () => {
    assert.equal(BASE.pre.decision, DECISION.PHASE_PASS, JSON.stringify(BASE.pre.reasons));
    assert.equal(BASE.post.decision, DECISION.FULL_PRODUCTION_GO, JSON.stringify(BASE.post.reasons));
    assert.equal(BASE.post.evaluator.runId, BASE.pre.evaluator.runId);
    assert.equal(BASE_MODEL_NA.post.decision, DECISION.PARTIAL_SCOPED_GO, JSON.stringify(BASE_MODEL_NA.post.reasons));
  });

  test("the fixture requirements are a valid requirements document (every reference resolves)", () => {
    assert.deepEqual(validateRequirements(SYN_REQ, depsFor(ROOT)), []);
  });
});

function depsFor(root) {
  const policy = JSON.parse(readFileSync(join(root, "scripts/ci/candidate-evidence-policy.json"), "utf8"));
  const jm = parseYamlLite(readFileSync(join(root, "e2e/journeys/journey-manifest.yaml"), "utf8"));
  return {
    fileExists: (p) => existsSync(join(root, p)),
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
    assert.equal(cert.p01.postRollout.decision, DECISION.FULL_PRODUCTION_GO);
    assert.equal(cert.p01.postRollout.verdictSha256, BASE.post.integrity.sha256);
    assert.deepEqual(cert.scope.supportedScope, ["math-k-2-en-authored-web"]);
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

  test("the committed requirements can never be FULL_GO today: the declared producer gaps HOLD even with everything else complete", () => {
    const cert = evaluateCertificate(input({ requirements: REQ }));
    assert.equal(cert.outcome, OUTCOME.HOLD);
    const notSatisfied = cert.conditions.filter((c) => c.status !== STATUS.SATISFIED).map((c) => c.id).sort();
    assert.deepEqual(notSatisfied, ["journey.access-safety-events", "journey.public-enquiry-claims"], dump(cert));
    for (const path of ["journey.access-safety-events/messaging-sse-cutoff", "journey.public-enquiry-claims/enquiry-to-platform-admin-lead"]) {
      const ch = statusAt(cert, path);
      assert.equal(ch.status, STATUS.MISSING);
      assert.equal(ch.outcomeClass, OUTCOME_CLASS.HOLD, "a missing evidence PRODUCER needs no real environment — it is HOLD, not blocked");
      assert.ok(ch.reasons.some((r) => r.code === REASON.PRODUCER_MISSING));
    }
    // Every other committed check was satisfied by the fixture's evidence kinds.
    for (const j of cert.conditions.filter((c) => c.kind === "journey")) {
      for (const ch of j.checks) if (!["messaging-sse-cutoff", "enquiry-to-platform-admin-lead"].includes(ch.id)) assert.equal(ch.status, STATUS.SATISFIED, `${j.id}/${ch.id}`);
    }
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
    ["an ops drill whose workflow run was not verified", (i) => (i.evidence.opsDrills[0] = drill("deployment-rollback", {}, { verified: false, detail: "operator-supplied file" })), { path: "ops.deployment-rollback", status: STATUS.UNVERIFIABLE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_UNVERIFIABLE }],
    ["the audited public copy's commit is unknown (a dirty checkout)", (i) => (i.evidence.publicClaims = claims({ sha: null })), { path: "claims.public-audit", status: STATUS.UNVERIFIABLE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_UNVERIFIABLE }],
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
    assert.ok(fullGoInvariantProblems(cert).some((p) => /not FULL_PRODUCTION_GO/.test(p)));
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
    ["an ops drill without its required measurements", (i) => (i.evidence.opsDrills[4] = drill("incident-exercise", { measurements: { runbooksExercised: 6 } })), { path: "ops.incident-runbooks", status: STATUS.RED, outcome: OUTCOME.HOLD }],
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
  test("a restore drill waived in the P01 promotion: the certificate HOLDs even though P01 accepted a PARTIAL_SCOPED_GO", () => {
    const scope = F.fullScope({ waivers: [{ gate: "restore-drill", justification: "bootstrap: first drill receipt not yet published" }] });
    const pair = p01Pair({ scope });
    assert.equal(pair.post.decision, DECISION.PARTIAL_SCOPED_GO);
    const cert = evaluateCertificate(input({ pair }));
    assert.equal(statusAt(cert, "ops.restore-pitr").status, STATUS.WAIVED);
    assert.equal(cert.outcome, OUTCOME.HOLD, dump(cert));
    assert.ok(cert.reasonCodes.includes(`ops.restore-pitr:${REASON.EVIDENCE_WAIVED}`));
  });

  test("a branch-governance or Clerk-matrix waiver in the promotion HOLDs the certificate (P01 accepted it as PARTIAL_SCOPED_GO)", () => {
    for (const gate of ["branch-governance", "clerk-matrix"]) {
      const pair = p01Pair({ scope: F.fullScope({ waivers: [{ gate, justification: "fixture: emergency promotion under an approved waiver" }] }) });
      assert.equal(pair.post.decision, DECISION.PARTIAL_SCOPED_GO, gate);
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
    ["a serving gate observed 25h ago", (i) => (i.evidence.servingGate = servingGate({ observedAt: F.iso(25) })), { path: "model.serving-gate", status: STATUS.STALE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_STALE }],
    ["a serving gate observed before this rollout finished", (i) => (i.evidence.servingGate = servingGate({ observedAt: F.iso(1) })), { path: "model.serving-gate", status: STATUS.STALE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_STALE }],
    ["a serving gate dated in the future", (i) => (i.evidence.servingGate = servingGate({ observedAt: F.iso(-2) })), { path: "model.serving-gate", status: STATUS.STALE, outcome: OUTCOME.HOLD }],
    ["a restore receipt older than 48h", (i) => (i.evidence.restore = restore({ patch: (r) => (r.generatedAt = F.iso(49)) })), { path: "ops.restore-pitr", status: STATUS.STALE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_STALE }],
    ["an ops drill executed 91 days ago", (i) => (i.evidence.opsDrills[1] = drill("model-rollback", { executedAt: F.iso(91 * 24) })), { path: "ops.model-rollback", status: STATUS.STALE, outcome: OUTCOME.HOLD, code: REASON.EVIDENCE_STALE }],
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
    ["an alert drill run on a local kind cluster", (i) => (i.evidence.opsDrills[2] = drill("alert-routing", { environment: "local-kind" })), { path: "ops.alert-routing", status: STATUS.REHEARSAL, outcome: OUTCOME.BLOCKED_REAL_ENV }],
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
});

// ── scope ──────────────────────────────────────────────────────────────────

const constraint = (over = {}) => ({ component: "model", justification: "model plane not promoted in this release; stock tutor route only", ticket: "REL-4711", expires: "2026-10-31", publicClaimConstraint: "No model-quality or AI-qualification claims; tutor copy limited to the stock route", ...over });
const scopeDoc = (...constraints) => ({ schema: "aivo.production-certificate.scope/v1", constraints });

describe("PARTIAL_SCOPED only under a justified constraint that the P01 verdict agrees with", () => {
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
    for (const e of req.journeys[0].checks.find((c) => c.id === "two-tenant-denial").evidence) delete e.twoTenantSpecs;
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
    // The check with real CI evidence alongside the device lane is only scoped, not held.
    assert.equal(statusAt(cert, "journey.family-learning/free-choice").status, STATUS.NOT_APPLICABLE);
    const signed = statusAt(cert, "release.launch-evidence-ledger");
    assert.equal(signed.status, STATUS.SATISFIED);
  });

  test("the committed scope is FULL: no constraint exists", () => {
    const s = resolveCertificateScope(SCOPE_DOC, { requirements: REQ, now: F.NOW });
    assert.equal(s.mode, "full");
    assert.deepEqual(s.problems, []);
    assert.deepEqual(s.constraints, []);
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
    ["a PARTIAL_SCOPED_GO production decision", (c) => (c.p01.postRollout.decision = DECISION.PARTIAL_SCOPED_GO), /not FULL_PRODUCTION_GO/],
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

describe("the committed dated certificate (docs/release/PRODUCTION_CERTIFICATE_2026-09-23)", () => {
  const cert = read("docs/release/PRODUCTION_CERTIFICATE_2026-09-23.json");
  const md = readFileSync(join(ROOT, "docs/release/PRODUCTION_CERTIFICATE_2026-09-23.md"), "utf8");

  test("is sealed and unaltered, and its summary is exactly the rendering of the object", () => {
    const integrity = verifyCertificateIntegrity(cert);
    assert.equal(integrity.ok, true, integrity.errors.join("; "));
    assert.equal(md, renderCertificateMarkdown(cert, { integrity }));
  });

  test("records HOLD with real reasons for the P11 code head — never a GO", () => {
    assert.equal(cert.outcome, OUTCOME.HOLD);
    assert.match(cert.candidate.sha, /^[0-9a-f]{40}$/);
    assert.ok(fullGoInvariantProblems(cert).length > 0);
    assert.equal(cert.p01.postRollout.decision, null, "no deploy run has produced a production verdict for it");
    assert.ok(cert.reasonCodes.includes("db.real-postgres-certification:evidence-sha-mismatch"), "the only P07 attestation is the parent's");
    assert.ok(cert.reasonCodes.includes("coverage.launch-matrix:coverage-evaluation-failed"));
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
    ["a two-tenant check without a two-tenant spec", (r) => (r.journeys[0].checks.find((c) => c.id === "two-tenant-denial").evidence.forEach((e) => delete e.twoTenantSpecs)), /requires two independent tenants/],
    ["a two-tenant spec that has no second tenant", (r) => (r.journeys[0].checks.find((c) => c.id === "two-tenant-denial").evidence[0].twoTenantSpecs = ["e2e/tests/billing-trial-free-plan.spec.ts"]), /shows no second-tenant fixture/],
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
  ];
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
function fakeClient({ artifacts = {}, zips = {}, jobs = {}, runs = {} } = {}) {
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
      const r = runs[/\/runs\/(\d+)$/.exec(path)?.[1]];
      if (!r) throw new Error("HTTP 404");
      return r;
    },
  };
}

describe("fetch layer: only the artifacts of the runs the post-rollout verdict accepted", () => {
  const post = BASE.post;
  const ev = (id) => post.evidence.find((e) => e.id === id);
  const REPO = F.policy().repository;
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
    const report = { stats: { startTime: F.iso(20) }, suites: [{ file: "staging/parent-write-journeys.spec.ts", specs: [{ file: "staging/parent-write-journeys.spec.ts", tests: [{ status: "expected" }] }] }] };
    add(ev("staging").runId, "staging-journey-report", { "journey-results.json": JSON.stringify(report) });
    for (const p of ["android", "ios"]) add(ev("mobile-device-certification").runId, `e2e-certification-${p}`, { [`e2e-certification-${p}.json`]: bytesOf(CERTS[p]) });
    add(ev("model-production-readiness").runId, ev("model-production-readiness").artifacts[0].name, { "model-readiness.json": bytesOf(F.modelAudit()) });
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
    assert.equal(out.journeyExecutions[0].provenance.verified, true, "read from the run P01 accepted");
    assert.equal(out.deviceCertifications.length, 2);
    // The model audit read is exactly the bytes P01 judged for this run.
    assert.equal(out.modelAudit.sha256, ev("model-production-readiness").artifacts[0].contentSha256);
    assert.deepEqual(out.restore.gateJob, { job: "verify-restore-drill", conclusion: "success", runId: String(F.CURRENT_RUN.id) });
    assert.equal(out.restore.hmacKey, null, "the certificate never holds the production restore key");
    // Only artifacts of the accepted runs and this deploy run were listed.
    const listed = client.calls.filter((c) => c.includes("/artifacts")).map((c) => /runs\/(\d+)/.exec(c)[1]);
    for (const r of listed) assert.ok([ev("db-certification").runId, ev("staging").runId, ev("mobile-device-certification").runId, ev("model-production-readiness").runId, F.CURRENT_RUN.id].map(String).includes(r), r);
    // End to end: the fetched evidence satisfies the conditions it feeds (the
    // P01 fixture audit is not a complete GO observation, so it is not fed).
    const i = input();
    Object.assign(i.evidence, { dbAttestation: out.dbAttestation, deviceCertifications: out.deviceCertifications, restore: out.restore, journeyExecutions: [...out.journeyExecutions, liveRecord()] });
    const cert = evaluateCertificate(i);
    assert.equal(cert.outcome, OUTCOME.FULL_GO, dump(cert));
  });

  test("an artifact of another run, an expired one, an ambiguous name or a digest mismatch is refused", async () => {
    const cases = [
      ["another run", (a) => (a.workflow_run.id = 1), /is not in run/],
      ["expired", (a) => (a.expired = true), /is not in run .* \(or expired\)/],
      ["digest mismatch", (a) => (a.digest = `sha256:${"0".repeat(64)}`), /digest does not match/],
    ];
    for (const [name, edit, re] of cases) {
      const w = world();
      edit(w.artifacts[ev("db-certification").runId][0]);
      const out = await fetchAcceptedEvidence({ client: fakeClient(w), policy: F.policy(), deployRunId: String(F.CURRENT_RUN.id), postVerdict: post });
      assert.equal(out.dbAttestation, undefined, name);
      assert.ok(out.errors.some((e) => /db-certification-attestation/.test(e) && re.test(e)), `${name}: ${out.errors}`);
    }
    const w = world();
    w.add(ev("db-certification").runId, "db-certification-attestation", { "db-certification-attestation.json": "{}" });
    const out = await fetchAcceptedEvidence({ client: fakeClient(w), policy: F.policy(), deployRunId: String(F.CURRENT_RUN.id), postVerdict: post });
    assert.ok(out.errors.some((e) => /ambiguous/.test(e)));
  });

  test("without a post-rollout verdict nothing but this run's receipt is read", async () => {
    const w = world();
    const client = fakeClient(w);
    const out = await fetchAcceptedEvidence({ client, policy: F.policy(), deployRunId: String(F.CURRENT_RUN.id), postVerdict: null });
    assert.equal(out.dbAttestation, undefined);
    assert.deepEqual(out.journeyExecutions, []);
    assert.ok(client.calls.every((c) => !c.includes("/artifacts") || c.includes(`/runs/${F.CURRENT_RUN.id}/`)));
  });

  test("an ops drill run is verified through the API: repository, path and success", async () => {
    const run = (over) => ({ repository: { full_name: REPO }, head_repository: { full_name: REPO }, path: ".github/workflows/rollback.yml", status: "completed", conclusion: "success", ...over });
    const record = { workflowRun: { id: 81000001, path: ".github/workflows/rollback.yml" } };
    const verify = (r) => verifyOpsDrillRun({ client: fakeClient({ runs: r ? { 81000001: r } : {} }), repository: REPO, record });
    assert.equal((await verify(run())).verified, true);
    assert.match((await verify(run({ path: ".github/workflows/deploy-staging.yml" }))).detail, /not \.github\/workflows\/rollback\.yml/);
    assert.match((await verify(run({ conclusion: "failure" }))).detail, /completed\/failure/);
    assert.match((await verify(run({ repository: { full_name: "someone/fork" } }))).detail, /is not a/);
    assert.equal((await verify(null)).verified, false);
    assert.equal((await verifyOpsDrillRun({ client: fakeClient(), repository: REPO, record: {} })).verified, false);
  });

  test("the operator evidence directory: serving gate, drill and execution records; records count only with a verified run", async () => {
    const d = tmp();
    writeFileSync(join(d, "serving-gate.json"), bytesOf(servingGate().doc));
    writeFileSync(join(d, "ops-drill-rollback.json"), bytesOf(drill("deployment-rollback").doc));
    writeFileSync(join(d, "journey-execution-gc-live.json"), bytesOf(liveRecord().doc));
    writeFileSync(join(d, "notes.json"), "{}\n");
    const okRun = { repository: { full_name: REPO }, head_repository: { full_name: REPO }, status: "completed", conclusion: "success" };
    const client = fakeClient({ runs: { 81000001: { ...okRun, path: ".github/workflows/rollback.yml" }, 82000001: { ...okRun, path: ".github/workflows/lms-live-sandbox.yml" } } });
    const logs = [];
    const out = await loadEvidenceDir(d, { client, repository: REPO, log: (m) => logs.push(m) });
    assert.equal(out.servingGate.doc.kind, SERVING_GATE_EVIDENCE_KIND);
    assert.equal(out.opsDrills[0].provenance.verified, true);
    assert.equal(out.journeyExecutions[0].provenance.verified, true);
    assert.ok(logs.some((l) => /notes\.json: not a recognized evidence file/.test(l)));
    // The loaded records feed the certificate exactly like the fixtures.
    const i = input();
    i.evidence.servingGate = out.servingGate;
    i.evidence.opsDrills = [...i.evidence.opsDrills.filter((x) => x.doc.drillKind !== "deployment-rollback"), ...out.opsDrills];
    i.evidence.journeyExecutions = [i.evidence.journeyExecutions[0], ...out.journeyExecutions];
    assert.equal(evaluateCertificate(i).outcome, OUTCOME.FULL_GO);
    // Without API access nothing is verified; a missing directory is simply empty.
    const offline = await loadEvidenceDir(d, { client: null, repository: REPO });
    assert.equal(offline.opsDrills[0].provenance.verified, false);
    assert.equal(offline.journeyExecutions[0].provenance.verified, false);
    const none = await loadEvidenceDir(join(d, "absent"), { client, repository: REPO });
    assert.deepEqual(none, { servingGate: null, opsDrills: [], journeyExecutions: [] });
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
