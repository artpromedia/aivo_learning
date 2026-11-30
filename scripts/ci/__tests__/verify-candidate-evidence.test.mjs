// =============================================================================
// verify-candidate-evidence.test.mjs — P01 adverse tests for the canonical
// candidate-evidence verifier (pure core, fetch layer, zip reader, CLI).
//
// Every acceptance case of the P01 prompt is a test here and each one must
// HOLD for its own reason code:
//   build+staging green with red CI; green CI with red Security; missing DB
//   certification / device / model evidence; mismatched SHA or digest; latest
//   attempt failed although an earlier attempt succeeded; pending; expired;
//   wrong repository/event/branch; the same job name in an untrusted
//   workflow path; a complete exact candidate passes ITS phase only; an
//   emergency partial never yields ROLLOUT_VERIFIED; a tampered verdict
//   fails verification.
// Review round 2 adds: a NEWER failed exact-SHA run of another event (the
//   post-deploy workflow_run device lane) HOLDs; one re-run job never
//   refreshes an expired run; the post-rollout model audit must serve the
//   manifest digest with every replica Ready; a stale post-rollout re-run and
//   any production mutation after the rollout HOLD; production migrations,
//   mobile OTA and rollback re-pins have their own exact-SHA gates; and a
//   verdict is consumed as a decision only with provenance (online trusted
//   evaluator + verified HMAC or the run's own artifact via the API) — the
//   offline-forgery probe is refused.
// Verifier r4 adds: a partial re-run of an older green run never launders a
//   newer run that concluded CANCELLED (the one-click cancel-in-progress
//   shape of real run 35843762180), a job that failed before a cancellation,
//   or a failed attempt hidden by a cancelled re-run — while a lane merely
//   superseded mid-suite (real 34181232340) stays no verdict.
//
// Carried merge evidence (policy carryForward) adds: a main push run may
//   stand on the PR run that tested the merged code only when the verifier
//   itself resolves that PR run (merged into the candidate, same workflow id,
//   an allowed event, the tree the candidate has, a full plan, no failed
//   attempt, unexpired artifacts) and every full-run check passes on it;
//   in shadow mode no existing verdict changes.
//
// Run: node --test scripts/ci/__tests__/verify-candidate-evidence.test.mjs
// =============================================================================

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import zlib from "node:zlib";
import { AUDIT_REPORT_KIND } from "../model-production-readiness.mjs";
import {
  DECISION,
  GO_AUTHORITY_NOTE,
  MODEL_AUDIT_KIND,
  REASON,
  RETIRED_GO_DECISIONS,
  ROLLOUT_SECTION_HEADING,
  ROLLOUT_VERIFIED_DECISIONS,
  assessVerdictForSurface,
  PHASES,
  canonicalJson,
  checkVerdictExpectations,
  ciPlanDigest,
  evaluateCandidate,
  evidenceSinceMs,
  failedBeforeCancellation,
  globMatch,
  inconclusiveRunFindings,
  productionDecisionSection,
  renderVerdictMarkdown,
  requiredEvidence,
  resolveModelScope,
  resolveScope,
  sealVerdict,
  sha256Hex,
  validatePolicy,
  verdictAgeProblems,
  verifyVerdictIntegrity,
} from "../candidate-evidence-core.mjs";
import {
  collectQuiescence,
  collectReleaseCurrency,
  collectSnapshot,
  createGitHubClient,
  normalizeRun,
  pickZipEntry,
  readZipEntries,
} from "../candidate-evidence-github.mjs";
import { loadVerdictForSurface, main } from "../verify-candidate-evidence.mjs";
import * as F from "../__fixtures__/candidate-evidence/fixtures.mjs";

const CLI = join(F.REPO_ROOT, "scripts", "ci", "verify-candidate-evidence.mjs");

function evaluate({ phase = "pre-mutation", snapshot, cand = F.candidate(), scope = F.fullScope(), context = {}, now = F.NOW, currentRun = F.CURRENT_RUN, evaluatorRunId = F.CURRENT_RUN.id, evaluator = null } = {}) {
  return evaluateCandidate({
    policy: F.policy(),
    policySha256: F.POLICY_SHA,
    phase,
    candidate: cand,
    scope,
    snapshot: snapshot ?? F.completeSnapshot(phase, { cand }),
    // The candidate's manifest AND the trusted floor (both the committed one here).
    context: { dbCertification: F.DB_CERT, dbCertificationFloor: F.DB_CERT, ...context },
    currentRun,
    evaluator: evaluator ?? F.evaluatorFor(phase, evaluatorRunId),
    now,
  });
}

/** The pre-mutation verdict of THIS run, sealed as the workflow would. */
function preMutationContext({ scope = F.fullScope(), mutate = null, runId = F.CURRENT_RUN.id, key = F.HMAC_KEY } = {}) {
  const v = sealVerdict(evaluate({ phase: "pre-mutation", scope, evaluatorRunId: runId, snapshot: F.completeSnapshot("pre-mutation", { skip: scopeSkips(scope) }) }), { hmacKey: key });
  const verdict = mutate ? mutate(structuredClone(v)) : v;
  return { preMutation: { verdict, integrity: verifyVerdictIntegrity(verdict, { hmacKey: key, requireSignature: true }) } };
}

function scopeSkips(scope) {
  const na = new Set(scope.notApplicable.map((n) => n.component));
  return F.policy().evidence.filter((e) => na.has(e.component)).map((e) => e.id);
}

const codes = (v) => v.reasonCodes;
const has = (v, code) => assert.ok(codes(v).includes(code), `expected ${code} in ${JSON.stringify(codes(v))}`);
const mutateEvidence = (id, fn) => (def, runs) => (def.id === id ? fn(runs, def) : runs);
const setJob = (run, name, patch) => {
  const j = run.jobs.find((x) => x.name === name);
  assert.ok(j, `fixture has no job ${name}`);
  Object.assign(j, patch);
};

// ── policy ───────────────────────────────────────────────────────────────────

describe("policy", () => {
  test("the committed policy validates and pins every workflow by path AND id", () => {
    const p = F.policy();
    assert.deepEqual(validatePolicy(p), []);
    for (const e of p.evidence) {
      assert.match(e.workflowPath, /^\.github\/workflows\//);
      assert.ok(Number.isInteger(e.workflowId), `${e.id} needs a numeric workflow id`);
    }
  });

  test("policy validation refuses display-name trust, unknown components and bad bindings", () => {
    const p = F.policy();
    p.evidence[0].workflowPath = "CI";
    p.evidence[1].component = "vibes";
    p.evidence[2].shaBinding = "branch";
    delete p.evidence[3].workflowId;
    const problems = validatePolicy(p).join("\n");
    assert.match(problems, /workflowPath must be/);
    assert.match(problems, /unknown component vibes/);
    assert.match(problems, /shaBinding must be/);
    assert.match(problems, /workflowId must be the numeric workflow id/);
  });

  test("an invalid policy can never pass", () => {
    const p = F.policy();
    p.schema = "something-else";
    const v = evaluateCandidate({ policy: p, policySha256: F.POLICY_SHA, phase: "pre-mutation", candidate: F.candidate(), scope: F.fullScope(), snapshot: F.completeSnapshot("pre-mutation"), context: { dbCertification: F.DB_CERT }, now: F.NOW });
    assert.equal(v.decision, DECISION.HOLD);
    has(v, "policy:policy-invalid");
  });

  test("required evidence per phase: CI + P07 DB certification gate the staging marker; production needs the full set", () => {
    const ids = (phase) => requiredEvidence(F.policy(), phase).map((e) => e.id).sort();
    assert.deepEqual(ids("staging-certification"), ["ci", "db-certification"]);
    for (const id of ["build", "staging", "ci", "db-certification", "security", "gitleaks", "sbom-sign", "e2e-api-ui", "e2e-realinfra", "mobile-device-certification", "mobile-store-release", "model-runtime-qualification"]) {
      assert.ok(ids("pre-mutation").includes(id), `pre-mutation must require ${id}`);
      assert.ok(ids("post-rollout").includes(id), `post-rollout must re-check ${id}`);
    }
    // No live production audit before the first controlled installation.
    assert.ok(!ids("pre-mutation").includes("model-production-readiness"));
    assert.ok(!ids("pre-mutation").includes("production-rollout"));
    assert.ok(ids("post-rollout").includes("model-production-readiness"));
    assert.ok(ids("post-rollout").includes("production-rollout"));
    // Production schema changes: the migrated commit's own CI/P07/Security/build/staging.
    assert.deepEqual(ids("production-migration"), ["build", "ci", "db-certification", "gitleaks", "sbom-sign", "security", "staging"]);
    // Production OTA: a GO release of the exact commit + its device certification.
    assert.deepEqual(ids("mobile-ota"), ["ci", "db-certification", "gitleaks", "mobile-device-certification", "production-release", "sbom-sign", "security"]);
    // Emergency re-pin: only what production released with a GO (never current CI).
    assert.deepEqual(ids("rollback-target"), ["production-release"]);
  });

  test("every phase names its ONE trusted evaluator workflow and verdict artifact; the manifest requirement is explicit", () => {
    const p = F.policy();
    for (const [phase, cfg] of Object.entries(p.phases)) {
      assert.match(cfg.evaluatorWorkflow.path, /^\.github\/workflows\/[\w.-]+\.yml$/, phase);
      assert.ok(Number.isInteger(cfg.evaluatorWorkflow.id), phase);
      assert.equal(typeof cfg.requiresManifest, "boolean", phase);
    }
    const broken = F.policy();
    delete broken.phases["pre-mutation"].evaluatorWorkflow;
    broken.phases["post-rollout"].requiresManifest = "yes";
    delete broken.phases["mobile-ota"].verdictArtifact;
    const problems = validatePolicy(broken).join("\n");
    assert.match(problems, /pre-mutation: evaluatorWorkflow needs/);
    assert.match(problems, /post-rollout: requiresManifest must be boolean/);
    assert.match(problems, /mobile-ota: verdictArtifact needs/);
    const noAnchor = F.policy();
    noAnchor.postRolloutQuiescence.anchor.evidence = "nope";
    assert.match(validatePolicy(noAnchor).join("\n"), /postRolloutQuiescence\.anchor/);
  });

  test("glob matching for branches and job patterns", () => {
    assert.ok(globMatch("claude/**", "claude/p01-x"));
    assert.ok(!globMatch("main", "main2"));
    assert.ok(globMatch("python-validate (*) / validate", "python-validate (ai-svc) / validate"));
    assert.ok(!globMatch("android-device-e2e (*)", "ios-device-e2e (ipad)"));
  });
});

// ── the complete exact candidate ─────────────────────────────────────────────

describe("complete exact candidate", () => {
  test("passes the pre-mutation phase (PHASE_PASS — never a GO)", () => {
    const v = evaluate();
    assert.equal(v.decision, DECISION.PHASE_PASS, JSON.stringify(v.reasons, null, 2));
    assert.deepEqual(v.reasons, []);
    assert.equal(v.environment, "production");
    assert.equal(v.candidate.sha, F.SHA);
    const ci = v.evidence.find((e) => e.id === "ci");
    assert.equal(ci.status, "PASS");
    assert.ok(ci.runId && ci.runAttempt === 1 && ci.jobs.length > 0 && typeof ci.ageHours === "number" && ci.completedAt);
    const build = v.evidence.find((e) => e.id === "build");
    assert.equal(build.artifacts.find((a) => a.name === "release-manifest").contentSha256, F.candidate().manifest.sha256);
  });

  test("passes ITS phase only: the same evidence cannot become post-rollout or a GO", () => {
    const pre = sealVerdict(evaluate(), { hmacKey: F.HMAC_KEY });
    assert.deepEqual(checkVerdictExpectations(pre, { expectPhase: "pre-mutation", expectDecisions: [DECISION.PHASE_PASS] }), []);
    assert.ok(checkVerdictExpectations(pre, { expectPhase: "post-rollout" }).length > 0);
    assert.ok(checkVerdictExpectations(pre, { expectDecisions: [DECISION.ROLLOUT_VERIFIED] }).length > 0);
    // Post-rollout without this run's rollout evidence / pre-mutation verdict HOLDs.
    const post = evaluate({ phase: "post-rollout", snapshot: F.completeSnapshot("pre-mutation") });
    assert.equal(post.decision, DECISION.HOLD);
    has(post, "production-rollout:evidence-unobservable");
    has(post, "pre-mutation-verdict:pre-mutation-verdict-missing");
  });

  test("post-rollout with full scope and every component => ROLLOUT_VERIFIED", () => {
    const v = evaluate({ phase: "post-rollout", context: preMutationContext() });
    assert.equal(v.decision, DECISION.ROLLOUT_VERIFIED, JSON.stringify(v.reasons, null, 2));
    assert.deepEqual(checkVerdictExpectations(v, { expectPhase: "post-rollout", expectDecisions: [DECISION.ROLLOUT_VERIFIED] }), []);
  });

  test("staging-certification phase passes with green CI + DB certification and needs no manifest", () => {
    const v = evaluate({ phase: "staging-certification", cand: { sha: F.SHA, images: [] } });
    assert.equal(v.decision, DECISION.PHASE_PASS, JSON.stringify(v.reasons));
    assert.equal(v.environment, "staging");
  });
});

// ── the acceptance matrix ────────────────────────────────────────────────────

describe("acceptance: every gap HOLDs", () => {
  test("build + staging success with red CI HOLDs (bb496d41: CI 35779589215 failed, staging 35782771730 succeeded)", () => {
    const snapshot = F.completeSnapshot("pre-mutation", {
      mutate: mutateEvidence("ci", (runs) => {
        runs[0].conclusion = "failure";
        setJob(runs[0], "verify-test", { conclusion: "failure" });
        setJob(runs[0], "verify", { conclusion: "failure" });
        return runs;
      }),
    });
    const v = evaluate({ snapshot });
    assert.equal(v.decision, DECISION.HOLD);
    has(v, "ci:run-failed");
    has(v, "ci:job-failed");
    assert.equal(v.evidence.find((e) => e.id === "build").status, "PASS");
    assert.equal(v.evidence.find((e) => e.id === "staging").status, "PASS");
    // ...and the staging-certified marker is refused for the same SHA.
    const s = evaluate({ phase: "staging-certification", cand: { sha: F.SHA, images: [] }, snapshot: F.completeSnapshot("staging-certification", { mutate: mutateEvidence("ci", (runs) => { runs[0].conclusion = "failure"; setJob(runs[0], "verify-test", { conclusion: "failure" }); return runs; }) }) });
    assert.equal(s.decision, DECISION.HOLD);
    has(s, "ci:run-failed");
  });

  test("green CI with red Security HOLDs", () => {
    const v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("security", (runs) => { runs[0].conclusion = "failure"; setJob(runs[0], "trivy-fs", { conclusion: "failure" }); setJob(runs[0], "security-gate", { conclusion: "failure" }); return runs; }) }) });
    assert.equal(v.decision, DECISION.HOLD);
    has(v, "security:run-failed");
    has(v, "security:job-failed");
    assert.equal(v.evidence.find((e) => e.id === "ci").status, "PASS");
  });

  test("missing P07 DB certification HOLDs — the real 125545ab CI job set (green, no db-certification legs)", () => {
    // Job names observed on CI run 35845291805 (125545ab, all green).
    const real = ["verify-static", "release-gate", "verify-build", "infra-integration", "python-validate (curriculum-svc) / validate", "ml-validate / validate", "python-validate-complete", "model-program-integration", "model-plane-network-policy", "python-validate (mastery-svc) / validate", "python-validate (ai-svc) / validate", "python-validate (brain-svc) / validate", "python-validate (model-serving-svc) / validate", "admin-svc-district-certification", "billing-integration", "verify-test", "migration-cycle / migration-cycle", "agent-eval", "migration-cycle / plan", "migration-cycle / migrate-staging", "migration-cycle / migrate-production", "migration-changes", "verify", "cross-platform-status"];
    const skippedByDesign = new Set(["agent-eval", "migration-cycle / plan", "migration-cycle / migrate-staging", "migration-cycle / migrate-production", "migration-changes"]);
    const snapshot = F.completeSnapshot("pre-mutation", {
      mutate: (def, runs) => {
        if (def.id !== "ci" && def.id !== "db-certification") return runs;
        runs[0].jobs = real.map((n) => F.job(n, { conclusion: skippedByDesign.has(n) ? "skipped" : "success" }));
        runs[0].artifacts = [];
        return runs;
      },
    });
    const v = evaluate({ snapshot });
    assert.equal(v.decision, DECISION.HOLD);
    has(v, "db-certification:job-missing");
    has(v, "db-certification:artifact-missing");
    // That run predates the P11 real-service journey producer (g3b's ci.yml
    // real-service-journeys, required by the release policy since): its ONLY
    // CI gap is that job — everything else of it is green.
    const ciReasons = v.reasons.filter((r) => r.evidenceId === "ci");
    assert.deepEqual(ciReasons.map((r) => `${r.evidenceId}:${r.code}`), ["ci:job-missing"], JSON.stringify(ciReasons));
    assert.match(ciReasons[0].detail, /required job "real-service-journeys" absent/);
    // With that job green too (as on any run of the current ci.yml), the rest of CI is green.
    const withJourneys = F.completeSnapshot("pre-mutation", {
      mutate: (def, runs) => {
        if (def.id !== "ci" && def.id !== "db-certification") return runs;
        runs[0].jobs = [...real, "real-service-journeys"].map((n) => F.job(n, { conclusion: skippedByDesign.has(n) ? "skipped" : "success" }));
        runs[0].artifacts = [];
        return runs;
      },
    });
    const w = evaluate({ snapshot: withJourneys });
    assert.equal(w.decision, DECISION.HOLD);
    assert.equal(w.evidence.find((e) => e.id === "ci").status, "PASS", "the rest of CI is green");
    has(w, "db-certification:job-missing");
    has(w, "db-certification:artifact-missing");
  });

  test("a DB attestation with a required skip, a missing service, a foreign SHA or no candidate manifest HOLDs", () => {
    const withAttestation = (att) => F.completeSnapshot("pre-mutation", {
      mutate: mutateEvidence("db-certification", (runs) => {
        const a = runs[0].artifacts.find((x) => x.name === "db-certification-attestation");
        a.content = att;
        a.contentSha256 = sha256Hex(JSON.stringify(att));
        return runs;
      }),
    });
    for (const att of [F.dbAttestation({ skipped: 3 }), F.dbAttestation({ drop: "iep-svc" }), F.dbAttestation({ sha: F.OTHER_SHA }), F.dbAttestation({ verdict: "FAIL" })]) {
      const v = evaluate({ snapshot: withAttestation(att) });
      assert.equal(v.decision, DECISION.HOLD);
      has(v, "db-certification:artifact-content-invalid");
    }
    const v = evaluate({ context: { dbCertification: null } });
    has(v, "db-certification:db-certification-manifest-missing");
  });

  test("the g3a learning-svc and integration-svc legs, assessment-svc leg and tutor-svc leg are required: a run without a leg's job, or an attestation without its service, HOLDs", () => {
    for (const [leg, svc] of [["db-certification-learning", "learning-svc"], ["db-certification-integration", "integration-svc"], ["db-certification-assessment", "assessment-svc"], ["db-certification-tutor", "tutor-svc"]]) {
      // The leg's job is absent from the CI run (e.g. dropped from the candidate's ci.yml).
      const noJob = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("db-certification", (runs) => { runs[0].jobs = runs[0].jobs.filter((j) => j.name !== leg); return runs; }) }) });
      assert.equal(noJob.decision, DECISION.HOLD, leg);
      has(noJob, "db-certification:job-missing");
      // The leg's job was skipped (GitHub still reports the run a success).
      const skipped = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("db-certification", (runs) => { setJob(runs[0], leg, { conclusion: "skipped" }); return runs; }) }) });
      assert.equal(skipped.decision, DECISION.HOLD, `${leg} skipped`);
      // The attestation does not certify the service.
      const att = F.dbAttestation({ drop: svc });
      const noSvc = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("db-certification", (runs) => { const a = runs[0].artifacts.find((x) => x.name === "db-certification-attestation"); a.content = att; a.contentSha256 = sha256Hex(JSON.stringify(att)); return runs; }) }) });
      assert.equal(noSvc.decision, DECISION.HOLD, svc);
      has(noSvc, "db-certification:artifact-content-invalid");
    }
  });

  test("the P11 real-service journey producer is required CI: a run without real-service-journeys, or with it failed or skipped, HOLDs", () => {
    const noJob = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("ci", (runs) => { runs[0].jobs = runs[0].jobs.filter((j) => j.name !== "real-service-journeys"); return runs; }) }) });
    assert.equal(noJob.decision, DECISION.HOLD);
    has(noJob, "ci:job-missing");
    for (const conclusion of ["failure", "skipped", "cancelled"]) {
      const v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("ci", (runs) => { setJob(runs[0], "real-service-journeys", { conclusion }); return runs; }) }) });
      assert.equal(v.decision, DECISION.HOLD, conclusion);
      assert.notEqual(v.evidence.find((e) => e.id === "ci").status, "PASS", conclusion);
    }
  });

  test("S14: the e2e.yml authority-stacks job is required e2e-api-ui evidence: a run without it, or with it failed or skipped, HOLDs", () => {
    const def = F.policy().evidence.find((e) => e.id === "e2e-api-ui");
    assert.ok(def.requiredJobs.includes("authority-stacks"), "e2e-api-ui requiredJobs must pin authority-stacks");
    const noJob = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("e2e-api-ui", (runs) => { runs[0].jobs = runs[0].jobs.filter((j) => j.name !== "authority-stacks"); return runs; }) }) });
    assert.equal(noJob.decision, DECISION.HOLD);
    has(noJob, "e2e-api-ui:job-missing");
    for (const conclusion of ["failure", "skipped", "cancelled"]) {
      const v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("e2e-api-ui", (runs) => { setJob(runs[0], "authority-stacks", { conclusion }); return runs; }) }) });
      assert.equal(v.decision, DECISION.HOLD, conclusion);
      assert.notEqual(v.evidence.find((e) => e.id === "e2e-api-ui").status, "PASS", conclusion);
    }
  });

  test("missing device evidence HOLDs; a skipped device matrix or a non-full lane never certifies", () => {
    let v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("mobile-device-certification", () => []) }) });
    has(v, "mobile-device-certification:evidence-missing");
    // The post-deploy lane: device jobs SKIPPED (GitHub still reports success).
    v = evaluate({
      snapshot: F.completeSnapshot("pre-mutation", {
        mutate: mutateEvidence("mobile-device-certification", (runs) => {
          for (const j of runs[0].jobs) if (/device-e2e/.test(j.name)) j.conclusion = "skipped";
          return runs;
        }),
      }),
    });
    has(v, "mobile-device-certification:job-skipped");
    v = evaluate({
      snapshot: F.completeSnapshot("pre-mutation", {
        mutate: mutateEvidence("mobile-device-certification", (runs) => {
          const a = runs[0].artifacts.find((x) => x.name === "e2e-certification-android");
          a.content = F.e2eCert("android", { suite: "release-critical" });
          return runs;
        }),
      }),
    });
    has(v, "mobile-device-certification:artifact-content-invalid");
    // Store evidence alone is not device certification (and vice versa).
    v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("mobile-store-release", () => []) }) });
    has(v, "mobile-store-release:evidence-missing");
  });

  test("device evidence must identify the release it ran against: test-plan digest + served-service SHAs (P06, g4)", () => {
    const withCert = (content) =>
      evaluate({
        snapshot: F.completeSnapshot("pre-mutation", {
          mutate: mutateEvidence("mobile-device-certification", (runs) => {
            runs[0].artifacts.find((x) => x.name === "e2e-certification-ios").content = content;
            return runs;
          }),
        }),
      });
    const details = (v) => v.reasons.filter((r) => r.code === "artifact-content-invalid").map((r) => r.detail ?? r.message ?? JSON.stringify(r)).join(" | ");
    // Control: the complete, bound manifest passes, and the verdict records both identities.
    const ok = withCert(F.e2eCert("ios"));
    assert.equal(ok.decision, DECISION.PHASE_PASS, JSON.stringify(ok.reasons));
    const facts = ok.evidence.find((e) => e.id === "mobile-device-certification").facts;
    const iosFacts = Object.entries(facts).find(([k]) => k.startsWith("e2e-certification-ios"))[1];
    assert.match(iosFacts.testPlanDigest, /^[0-9a-f]{64}$/);
    assert.equal(iosFacts.servedShas["learning-svc"], F.SHA);

    // A green manifest that records neither (every manifest before this change).
    let v = withCert(F.e2eCert("ios", { binding: false }));
    assert.equal(v.decision, DECISION.HOLD);
    has(v, "mobile-device-certification:artifact-content-invalid");
    assert.match(details(v), /test-plan digest missing/);
    assert.match(details(v), /served-service SHAs missing/);

    // Staging served another commit while the binary passed (consistent-mode lane on a lagging staging).
    v = withCert(F.e2eCert("ios", { servedSha: F.OTHER_SHA }));
    assert.equal(v.decision, DECISION.HOLD);
    assert.match(details(v), /served release: learning-svc served 0bad0bad/);

    // A plan made for another release.
    v = withCert(F.e2eCert("ios", { planSha: F.OTHER_SHA }));
    assert.equal(v.decision, DECISION.HOLD);
    assert.match(details(v), /test plan was made for release/);

    // A doctored record (a flow dropped from the plan after the fact) no longer matches its digest.
    const doctored = F.e2eCert("ios");
    doctored.testPlan.record.shards.ios[0].flows = "";
    v = withCert(doctored);
    assert.equal(v.decision, DECISION.HOLD);
    assert.match(details(v), /does not match its recorded plan/);
  });

  test("the real scheduled device run 35815707186 shape (android/ios cert failed) HOLDs", () => {
    const v = evaluate({
      snapshot: F.completeSnapshot("pre-mutation", {
        mutate: mutateEvidence("mobile-device-certification", (runs) => {
          runs[0].conclusion = "failure";
          setJob(runs[0], "android-e2e-cert", { conclusion: "failure" });
          setJob(runs[0], "ios-e2e-cert", { conclusion: "failure" });
          setJob(runs[0], "mobile-e2e-verdict", { conclusion: "failure" });
          runs[0].artifacts.find((x) => x.name === "e2e-certification-android").content = F.e2eCert("android", { complete: false });
          return runs;
        }),
      }),
    });
    has(v, "mobile-device-certification:run-failed");
    has(v, "mobile-device-certification:job-failed");
  });

  test("missing model evidence HOLDs (pre-mutation qualification and post-rollout audit)", () => {
    let v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("model-runtime-qualification", () => []) }) });
    has(v, "model-runtime-qualification:evidence-missing");
    v = evaluate({ phase: "post-rollout", context: preMutationContext(), snapshot: F.completeSnapshot("post-rollout", { mutate: mutateEvidence("model-production-readiness", () => []) }) });
    has(v, "model-production-readiness:evidence-missing");
    // The observed production audit today: deployment NotFound (exit 2).
    v = evaluate({
      phase: "post-rollout",
      context: preMutationContext(),
      snapshot: F.completeSnapshot("post-rollout", {
        mutate: mutateEvidence("model-production-readiness", (runs) => {
          runs[0].artifacts[0].content = F.modelAudit({ exitCode: 2, blockers: ["cluster-read-not-found:deployment"] });
          return runs;
        }),
      }),
    });
    has(v, "model-production-readiness:artifact-content-invalid");
    // An audit observed BEFORE this rollout completed is not post-rollout evidence.
    v = evaluate({
      phase: "post-rollout",
      context: preMutationContext(),
      snapshot: F.completeSnapshot("post-rollout", { mutate: mutateEvidence("model-production-readiness", (runs) => { runs[0].createdAt = F.iso(1.5); return runs; }) }),
    });
    has(v, "model-production-readiness:evidence-predates-rollout");
  });

  test("mismatched SHA HOLDs (the run is for another commit)", () => {
    const v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("e2e-api-ui", (runs) => { runs[0].headSha = F.OTHER_SHA; return runs; }) }) });
    has(v, "e2e-api-ui:evidence-missing");
    has(v, "e2e-api-ui:identity-sha-mismatch");
  });

  test("mismatched manifest digest / commit / build run HOLDs", () => {
    // The promoted manifest bytes differ from what the build produced.
    const promoted = F.candidate({ doc: { ...F.releaseManifest(), builtAt: "2026-01-01T00:00:00Z" } });
    let v = evaluate({ cand: promoted, snapshot: F.completeSnapshot("pre-mutation") });
    has(v, "build:manifest-digest-mismatch");
    has(v, "staging:manifest-digest-mismatch");
    // A manifest for another commit.
    const foreign = F.candidate({ doc: F.releaseManifest({ commit: F.OTHER_SHA }) });
    v = evaluate({ cand: foreign, snapshot: F.completeSnapshot("pre-mutation", { cand: foreign }) });
    has(v, "candidate:manifest-commit-mismatch");
    has(v, "build:manifest-commit-mismatch");
    // A manifest that names another build run.
    const moved = F.candidate({ doc: F.releaseManifest({ runId: 123 }) });
    v = evaluate({ cand: moved, snapshot: F.completeSnapshot("pre-mutation", { cand: moved }) });
    has(v, "build:manifest-run-mismatch");
  });

  test("mismatched image digest HOLDs (promoted frontend != manifest)", () => {
    const cand = F.candidate({ images: [`ghcr.io/artpromedia/aivo-web-learner@sha256:${"e".repeat(64)}`, F.IMAGES.help] });
    let v = evaluate({ cand });
    has(v, "candidate:image-digest-mismatch");
    v = evaluate({ cand: F.candidate({ images: [`ghcr.io/artpromedia/aivo-rogue@sha256:${"e".repeat(64)}`] }) });
    has(v, "candidate:image-not-in-manifest");
  });

  test("latest attempt failed although an earlier attempt succeeded HOLDs", () => {
    const v = evaluate({
      snapshot: F.completeSnapshot("pre-mutation", {
        mutate: mutateEvidence("e2e-realinfra", (runs) => {
          runs[0].runAttempt = 2;
          runs[0].conclusion = "failure";
          runs[0].previousAttempts = [{ attempt: 1, conclusion: "success" }];
          setJob(runs[0], "realinfra", { conclusion: "failure", runAttempt: 2 });
          return runs;
        }),
      }),
    });
    has(v, "e2e-realinfra:run-failed");
    has(v, "e2e-realinfra:job-failed");
    assert.deepEqual(v.evidence.find((e) => e.id === "e2e-realinfra").previousAttempts, [{ attempt: 1, conclusion: "success" }]);
  });

  test("an older successful RUN never outvotes the newest run for the same SHA", () => {
    const def = F.defOf("security");
    const v = evaluate({
      snapshot: F.completeSnapshot("pre-mutation", {
        mutate: mutateEvidence("security", (runs) => {
          const older = F.goodRun(def, { createdHoursAgo: 30 });
          runs[0].conclusion = "failure";
          runs[0].event = "schedule";
          setJob(runs[0], "trivy-fs", { conclusion: "failure" });
          return [older, runs[0]];
        }),
      }),
    });
    has(v, "security:run-failed");
    assert.equal(v.evidence.find((e) => e.id === "security").supersededRuns.length, 1);
  });

  test("an artifact left by an older attempt is not bound to the latest attempt", () => {
    const v = evaluate({
      snapshot: F.completeSnapshot("pre-mutation", {
        mutate: mutateEvidence("db-certification", (runs) => {
          // db-certification re-ran in attempt 2; the only attestation is from attempt 1.
          setJob(runs[0], "db-certification", { runAttempt: 2, startedAt: F.iso(1), completedAt: F.iso(0.9) });
          return runs;
        }),
      }),
    });
    has(v, "db-certification:artifact-not-from-latest-attempt");
  });

  test("pending, queued or in-progress work HOLDs", () => {
    let v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("ci", (runs) => { runs[0].status = "in_progress"; runs[0].conclusion = null; setJob(runs[0], "verify-test", { status: "in_progress", conclusion: null, completedAt: null }); return runs; }) }) });
    has(v, "ci:evidence-pending");
    v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("e2e-api-ui", (runs) => { runs[0].status = "queued"; runs[0].conclusion = null; return runs; }) }) });
    has(v, "e2e-api-ui:evidence-pending");
  });

  test("an in-progress run is ONLY pending (not-yet-scheduled jobs are not 'missing'), unless a job already failed", () => {
    // CI still running: the P07 legs have not been scheduled yet.
    const running = (extra) => F.completeSnapshot("staging-certification", {
      mutate: (def, runs) => {
        runs[0].status = "in_progress";
        runs[0].conclusion = null;
        runs[0].jobs = runs[0].jobs.filter((j) => !j.name.startsWith("db-certification") && j.name !== "verify");
        runs[0].artifacts = [];
        if (def.id === "ci") extra?.(runs[0]);
        return runs;
      },
    });
    let v = evaluate({ phase: "staging-certification", cand: { sha: F.SHA, images: [] }, snapshot: running() });
    assert.equal(v.decision, DECISION.HOLD);
    assert.ok(v.reasons.every((r) => r.code === REASON.EVIDENCE_PENDING), JSON.stringify(v.reasonCodes));
    // ...so the staging waiter keeps waiting; but a failure that is already final stops it.
    v = evaluate({ phase: "staging-certification", cand: { sha: F.SHA, images: [] }, snapshot: running((r) => setJob(r, "verify-test", { conclusion: "failure" })) });
    has(v, "ci:evidence-pending");
    has(v, "ci:job-failed");
  });

  test("expired evidence HOLDs (stale run, expired artifact)", () => {
    let v = evaluate({ now: F.NOW + 200 * 3_600_000 });
    has(v, "ci:evidence-stale");
    has(v, "security:evidence-stale");
    v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("build", (runs) => { runs[0].artifacts.find((a) => a.name === "release-manifest").expired = true; return runs; }) }) });
    has(v, "build:artifact-expired");
  });

  test("wrong repository / fork / event / branch HOLDs", () => {
    const cases = [
      ["repository", (r) => { r.repository = "attacker/AIVO-LEARNING-ENTERPRISE-READY"; }, "identity-repository-mismatch"],
      ["fork head", (r) => { r.headRepository = "attacker/fork"; }, "identity-repository-mismatch"],
      ["event", (r) => { r.event = "pull_request"; }, "identity-event-mismatch"],
      ["branch", (r) => { r.headBranch = "feature/unsafe"; }, "identity-branch-mismatch"],
    ];
    for (const [label, edit, code] of cases) {
      const v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("ci", (runs) => { edit(runs[0]); return runs; }) }) });
      assert.equal(v.decision, DECISION.HOLD, label);
      has(v, "ci:evidence-missing");
      has(v, `ci:${code}`);
    }
  });

  test("the same job names in an UNTRUSTED workflow path (or a re-created workflow id) HOLD", () => {
    for (const edit of [
      (r) => { r.path = ".github/workflows/ci-shadow.yml"; r.workflowId = 999; },
      (r) => { r.workflowId = 999; }, // same path, re-created workflow
      (r) => { r.path = ".github/workflows/ci-shadow.yml"; }, // path alone must also be refused
    ]) {
      const v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("ci", (runs) => { edit(runs[0]); return runs; }) }) });
      assert.equal(v.decision, DECISION.HOLD);
      has(v, "ci:evidence-missing");
      has(v, "ci:identity-workflow-mismatch");
      assert.ok(v.evidence.find((e) => e.id === "ci").ignoredRuns.length === 1);
    }
  });

  test("a skipped required job HOLDs although GitHub reports the run successful", () => {
    const v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("ci", (runs) => { setJob(runs[0], "release-gate", { conclusion: "skipped" }); return runs; }) }) });
    has(v, "ci:job-skipped");
  });

  test("a cancelled run or job HOLDs", () => {
    const v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("gitleaks", (runs) => { runs[0].conclusion = "cancelled"; setJob(runs[0], "scan", { conclusion: "cancelled" }); return runs; }) }) });
    has(v, "gitleaks:run-cancelled");
    has(v, "gitleaks:job-cancelled");
  });

  test("a whole-run skip is never evidence", () => {
    const v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("staging", (runs) => { runs[0].conclusion = "skipped"; return runs; }) }) });
    has(v, "staging:evidence-missing");
    has(v, "staging:run-skipped");
  });

  test("unobservable evidence HOLDs (API error, truncated job list)", () => {
    let snapshot = F.completeSnapshot("pre-mutation");
    snapshot.evidence.security = { runs: [], errors: ["GitHub API 502 for /repos/x/actions/workflows/302784719/runs"] };
    has(evaluate({ snapshot }), "security:evidence-unobservable");
    snapshot = F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("ci", (runs) => { runs[0].jobsComplete = false; return runs; }) });
    has(evaluate({ snapshot }), "ci:evidence-unobservable");
    snapshot = F.completeSnapshot("pre-mutation");
    delete snapshot.evidence.sbom;
    delete snapshot.evidence["sbom-sign"];
    has(evaluate({ snapshot }), "sbom-sign:evidence-unobservable");
  });

  test("an unreadable or tampered bound artifact HOLDs", () => {
    const v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("staging", (runs) => { Object.assign(runs[0].artifacts[0], { content: null, contentSha256: null, contentError: "downloaded archive digest sha256:aa != API digest sha256:bb" }); return runs; }) }) });
    has(v, "staging:artifact-unreadable");
  });

  test("a manually dispatched staging deploy binds through its release manifest, not its head", () => {
    const def = F.defOf("staging");
    let v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("staging", () => [F.goodRun(def, { overrides: { event: "workflow_dispatch", headSha: F.OTHER_SHA } })]) }) });
    // goodRun built its artifact before the override: re-point the artifact's run head to the run head.
    assert.equal(v.decision, DECISION.HOLD, "artifact head binding must follow the run head");
    const run = F.goodRun(def);
    run.event = "workflow_dispatch";
    run.headSha = F.OTHER_SHA;
    for (const a of run.artifacts) a.workflowRunHeadSha = F.OTHER_SHA;
    v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("staging", () => [run]) }) });
    assert.equal(v.evidence.find((e) => e.id === "staging").status, "PASS", JSON.stringify(v.reasons));
    // ...but a dispatched deploy of ANOTHER commit is not this candidate's staging.
    const other = structuredClone(run);
    other.artifacts[0].content = F.releaseManifest({ commit: F.OTHER_SHA });
    v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("staging", () => [other]) }) });
    has(v, "staging:evidence-missing");
    has(v, "staging:identity-sha-mismatch");
  });
});

// ── release-DAG liveness: candidate_sha / release_sha lanes ─────────────────

describe("release-DAG liveness: a lane dispatched for an older candidate binds the SHA it tested, never the HEAD it ran on", () => {
  const MRQ = "model-runtime-qualification";
  const MSR = "mobile-store-release";
  const mrqDef = () => F.defOf(MRQ);
  const spec = () => mrqDef().artifacts.find((a) => a.content === "candidate-attestation");
  const reattest = (run, over = {}) => {
    const a = run.artifacts.find((x) => x.name === spec().name);
    for (const x of run.artifacts) x.workflowRunHeadSha = run.headSha;
    a.content = F.candidateAttestation(mrqDef(), spec(), run, over);
    return run;
  };
  /** A green candidate_sha dispatch that ran at main HEAD `head` and attested `sha`. */
  const dispatch = (head, sha, { createdHoursAgo = 4 } = {}) => {
    const r = F.goodRun(mrqDef(), { createdHoursAgo });
    Object.assign(r, { event: "workflow_dispatch", headSha: head, displayTitle: `model-runtime-qualification — candidate: ${sha}` });
    return reattest(r, { sha });
  };
  const status = (v, id) => v.evidence.find((e) => e.id === id);

  test("the policy binds both lanes through their own artifact (liveness), with a title for runs that failed before attesting", () => {
    const p = F.policy();
    const mrq = p.evidence.find((e) => e.id === MRQ);
    assert.equal(mrq.shaBinding, "head_sha_or_artifact");
    assert.deepEqual(mrq.shaArtifact, { name: "model-runtime-qualification-attestation", field: "sha" });
    assert.equal(mrq.negativeEvidenceTitle, "^model-runtime-qualification — candidate: {sha}$");
    assert.ok(mrq.events.includes("workflow_dispatch"));
    const msr = p.evidence.find((e) => e.id === MSR);
    assert.equal(msr.shaBinding, "head_sha_or_artifact");
    assert.deepEqual(msr.shaArtifact, { name: "mobile-release-evidence", field: "gitSha" });
    assert.equal(msr.negativeEvidenceTitle, "^Mobile Release production — {sha}$");
    // The titles the policy binds are the ones the workflows set.
    const mrqWf = readFileSync(join(F.REPO_ROOT, ".github", "workflows", "model-runtime-qualification.yml"), "utf8");
    assert.match(mrqWf, /^run-name: "model-runtime-qualification — candidate: \$\{\{ inputs\.candidate_sha \|\| github\.sha \}\}"$/m);
    const msrWf = readFileSync(join(F.REPO_ROOT, ".github", "workflows", "mobile-release.yml"), "utf8");
    assert.match(msrWf, /^run-name: "Mobile Release \$\{\{ inputs\.track \}\} — \$\{\{ inputs\.release_sha \|\| github\.sha \}\}"$/m);
  });

  test("accepted: a candidate that is no longer main HEAD passes through a candidate_sha dispatch at the new HEAD", () => {
    const v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence(MRQ, () => [dispatch(F.OTHER_SHA, F.SHA)]) }) });
    assert.equal(status(v, MRQ).status, "PASS", JSON.stringify(status(v, MRQ).reasons));
    assert.equal(v.decision, DECISION.PHASE_PASS, JSON.stringify(v.reasons));
  });

  test("a dispatch for ANOTHER SHA that ran at the candidate's head neither certifies nor holds the candidate", () => {
    // Only the foreign dispatch: it is not evidence for the candidate at all.
    let v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence(MRQ, () => [dispatch(F.SHA, F.OTHER_SHA)]) }) });
    has(v, `${MRQ}:evidence-missing`);
    has(v, `${MRQ}:identity-sha-mismatch`);
    // Next to the candidate's own green push run, a NEWER foreign dispatch at
    // the candidate's head does not become "the evidence" (no poisoning).
    const own = F.goodRun(mrqDef(), { createdHoursAgo: 6 });
    v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence(MRQ, () => [own, dispatch(F.SHA, F.OTHER_SHA, { createdHoursAgo: 1 })]) }) });
    assert.equal(status(v, MRQ).status, "PASS", JSON.stringify(status(v, MRQ).reasons));
    assert.equal(status(v, MRQ).runId, own.id);
    // ...and a FAILED foreign dispatch (attested before failing is impossible:
    // the attestation job needs every job) is no verdict about the candidate.
    const failedForeign = dispatch(F.SHA, F.OTHER_SHA, { createdHoursAgo: 1 });
    failedForeign.conclusion = "failure";
    v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence(MRQ, () => [own, failedForeign]) }) });
    assert.ok(!codes(v).includes(`${MRQ}:newer-run-failed`), JSON.stringify(codes(v)));
  });

  test("negative evidence still binds: a failed candidate dispatch (no attestation) at another HEAD holds the candidate by its title", () => {
    const own = F.goodRun(mrqDef(), { createdHoursAgo: 6 });
    const failed = dispatch(F.OTHER_SHA, F.SHA, { createdHoursAgo: 1 });
    failed.conclusion = "failure";
    failed.artifacts = [];
    setJob(failed, "Tenant isolation, auth, admission, shadow/canary (adversarial)", { conclusion: "failure" });
    setJob(failed, "Candidate attestation", { conclusion: "skipped" });
    const v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence(MRQ, () => [own, failed]) }) });
    has(v, `${MRQ}:newer-run-failed`);
    assert.deepEqual(status(v, MRQ).newerFailedRuns.map((r) => r.boundBy), ["title"]);
  });

  // Review round 1 (verifier probe-liveness / probe-title-case): the REAL
  // shape of a failed dispatch — a qualification job failed, so the success-
  // only attestation job was skipped and NO artifact exists — and a dispatch
  // still running. Only the run title (the run-name carries the dispatch
  // input) says which SHA such a run was dispatched for.
  const noAttestation = (head, { titleSha = null, title = null, createdHoursAgo = 1, running = false } = {}) => {
    const r = F.goodRun(mrqDef(), { createdHoursAgo });
    Object.assign(r, { event: "workflow_dispatch", headSha: head, displayTitle: title ?? `model-runtime-qualification — candidate: ${titleSha}`, artifacts: [] });
    if (running) {
      Object.assign(r, { status: "in_progress", conclusion: null });
      setJob(r, "Tenant isolation, auth, admission, shadow/canary (adversarial)", { status: "in_progress", conclusion: null });
      setJob(r, "Candidate attestation", { status: "queued", conclusion: null });
    } else {
      r.conclusion = "failure";
      setJob(r, "Tenant isolation, auth, admission, shadow/canary (adversarial)", { conclusion: "failure" });
      setJob(r, "Candidate attestation", { conclusion: "skipped" });
    }
    return r;
  };
  const mrqAt = (runs) => evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence(MRQ, () => runs) }) });

  test("a dispatch for ANOTHER SHA that failed before attesting, or is still running, at the candidate's head neither holds nor certifies it", () => {
    const own = F.goodRun(mrqDef(), { createdHoursAgo: 6 });
    for (const [name, foreign] of [
      ["failed before attesting (the attestation job skipped)", noAttestation(F.SHA, { titleSha: F.OTHER_SHA })],
      ["failed before attesting, input typed in upper case", noAttestation(F.SHA, { titleSha: F.OTHER_SHA.toUpperCase() })],
      ["still running", noAttestation(F.SHA, { titleSha: F.OTHER_SHA, running: true })],
      ["dispatched for no commit at all (a malformed input Resolve refuses)", noAttestation(F.SHA, { title: "model-runtime-qualification — candidate: main" })],
    ]) {
      let v = mrqAt([own, foreign]);
      assert.equal(status(v, MRQ).status, "PASS", `${name}: ${JSON.stringify(status(v, MRQ).reasons)}`);
      assert.equal(status(v, MRQ).runId, own.id, `${name}: the candidate's own run stays the evidence`);
      assert.equal(v.decision, DECISION.PHASE_PASS, name);
      // Alone it is no evidence about the candidate: missing — never failed or pending.
      v = mrqAt([foreign]);
      has(v, `${MRQ}:evidence-missing`);
      assert.ok(!codes(v).some((c) => /:(run-failed|newer-run-failed|evidence-pending|job-failed)$/.test(c)), `${name}: ${JSON.stringify(codes(v))}`);
    }
    // A dispatch (or push) titled for its OWN head still binds by its head:
    // failed, it holds the candidate; this is unchanged.
    const selfTitled = noAttestation(F.SHA, { titleSha: F.SHA });
    const v = mrqAt([own, selfTitled]);
    has(v, `${MRQ}:run-failed`);
    assert.equal(status(v, MRQ).runId, selfTitled.id);
  });

  test("negative evidence is case-insensitive: a failed dispatch for the candidate typed in upper case still HOLDs it", () => {
    const accepted = dispatch(F.OTHER_SHA, F.SHA, { createdHoursAgo: 6 });
    for (const typed of [F.SHA.toUpperCase(), `${F.SHA.slice(0, 20).toUpperCase()}${F.SHA.slice(20)}`]) {
      const v = mrqAt([accepted, noAttestation(F.OTHER_SHA, { titleSha: typed })]);
      assert.equal(v.decision, DECISION.HOLD, typed);
      has(v, `${MRQ}:newer-run-failed`);
      assert.deepEqual(status(v, MRQ).newerFailedRuns.map((r) => r.boundBy), ["title"], typed);
    }
  });

  test("a dispatch for the candidate still running at another head is pending (bound by its title) — never 'probably fine'", () => {
    const accepted = dispatch(F.OTHER_SHA, F.SHA, { createdHoursAgo: 6 });
    const running = noAttestation(F.OTHER_SHA, { titleSha: F.SHA, running: true });
    let v = mrqAt([accepted, running]);
    assert.equal(v.decision, DECISION.HOLD);
    has(v, `${MRQ}:evidence-pending`);
    assert.deepEqual(status(v, MRQ).newerPendingRuns.map((r) => r.runId), [running.id]);
    // One that started before the accepted evidence began is not newer; one for another SHA is not this candidate's.
    for (const [name, r] of [
      ["older than the accepted run", noAttestation(F.OTHER_SHA, { titleSha: F.SHA, running: true, createdHoursAgo: 8 })],
      ["for another SHA", noAttestation(F.OTHER_SHA, { titleSha: "c".repeat(40), running: true })],
    ]) {
      v = mrqAt([accepted, r]);
      assert.equal(status(v, MRQ).status, "PASS", `${name}: ${JSON.stringify(status(v, MRQ).reasons)}`);
    }
  });

  test("the store release: a release_sha dispatch for ANOTHER SHA that failed at the certification gate never holds the candidate at whose head it ran (either track)", () => {
    const def = F.defOf(MSR);
    const gateFailed = (head, title) => {
      const r = F.goodRun(def, { createdHoursAgo: 1 });
      Object.assign(r, { headSha: head, displayTitle: title, conclusion: "failure", artifacts: [] });
      setJob(r, "certification-gate", { conclusion: "failure" });
      setJob(r, "release", { conclusion: "skipped" });
      return r;
    };
    const own = F.goodRun(def, { createdHoursAgo: 6 });
    const msrAt = (runs) => evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence(MSR, () => runs) }) });
    for (const title of [`Mobile Release production — ${F.OTHER_SHA}`, `Mobile Release internal — ${F.OTHER_SHA}`, `Mobile Release production — ${F.OTHER_SHA.toUpperCase()}`]) {
      const v = msrAt([own, gateFailed(F.SHA, title)]);
      assert.equal(status(v, MSR).status, "PASS", `${title}: ${JSON.stringify(status(v, MSR).reasons)}`);
      assert.equal(status(v, MSR).runId, own.id, title);
    }
    // A production-track release of the candidate that failed at another head holds it by its title (any case)...
    for (const title of [`Mobile Release production — ${F.SHA}`, `Mobile Release production — ${F.SHA.toUpperCase()}`]) {
      const v = msrAt([own, gateFailed(F.OTHER_SHA, title)]);
      has(v, `${MSR}:newer-run-failed`);
      assert.deepEqual(status(v, MSR).newerFailedRuns.map((r) => r.boundBy), ["title"], title);
    }
    // ...an internal-track one is not production store-release evidence about it.
    const v = msrAt([own, gateFailed(F.OTHER_SHA, `Mobile Release internal — ${F.SHA}`)]);
    assert.equal(status(v, MSR).status, "PASS", JSON.stringify(status(v, MSR).reasons));
  });

  test("the title patterns are policy data: {sha} exactly once; subjectTitle only next to a negative-evidence title", () => {
    const msr = F.policy().evidence.find((e) => e.id === MSR);
    assert.equal(msr.subjectTitle, "^Mobile Release (?:internal|production) — {sha}$", "every title mobile-release.yml gives a run names the SHA it ships");
    const msrWf = readFileSync(join(F.REPO_ROOT, ".github", "workflows", "mobile-release.yml"), "utf8");
    assert.match(msrWf, /track:\n\s+description: "Release track"\n\s+type: choice\n\s+options: \[internal, production\]/, "the subject title covers every track");
    const p = F.policy();
    p.evidence.find((e) => e.id === MRQ).negativeEvidenceTitle = "^{sha} — {sha}$";
    const m = p.evidence.find((e) => e.id === "mobile-device-certification");
    m.subjectTitle = "^x {sha}$";
    delete m.negativeEvidenceTitle;
    const problems = validatePolicy(p).join("\n");
    assert.match(problems, /evidence model-runtime-qualification: negativeEvidenceTitle must be a pattern containing \{sha\} on head_sha_or_artifact evidence \(\{sha\} exactly once\)/);
    assert.match(problems, /evidence mobile-device-certification: subjectTitle needs a negativeEvidenceTitle/);
  });

  test("an attestation that is not this run's statement about this candidate HOLDs", () => {
    const cases = [
      ["copied from another run", (r) => reattest(r, { runId: r.id + 1 }), `${MRQ}:identity-run-mismatch`],
      ["recording another head", (r) => reattest(r, { headSha: F.OTHER_SHA }), `${MRQ}:identity-run-mismatch`],
      ["for another workflow", (r) => { reattest(r); r.artifacts[0].content.workflowPath = ".github/workflows/ci.yml"; return r; }, `${MRQ}:identity-workflow-mismatch`],
      ["not covering a qualification job", (r) => { reattest(r); r.artifacts[0].content.jobs = r.artifacts[0].content.jobs.slice(1); return r; }, `${MRQ}:artifact-content-invalid`],
      ["not an attestation", (r) => { r.artifacts[0].content = { sha: F.SHA }; return r; }, `${MRQ}:artifact-content-invalid`],
      ["without the attestation job", (r) => { r.jobs = r.jobs.filter((j) => j.name !== "Candidate attestation"); return r; }, `${MRQ}:job-missing`],
    ];
    for (const [name, mutate, code] of cases) {
      const v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence(MRQ, () => [mutate(F.goodRun(mrqDef()))]) }) });
      assert.equal(v.decision, DECISION.HOLD, name);
      has(v, code);
    }
  });

  test("the store release: a release_sha dispatch at main HEAD binds through its evidence gitSha, and only there", () => {
    const def = F.defOf(MSR);
    const atHead = (head, gitSha, over = {}) => {
      const r = F.goodRun(def, { createdHoursAgo: over.createdHoursAgo ?? 4 });
      r.headSha = head;
      r.displayTitle = `Mobile Release production — ${gitSha}`;
      for (const a of r.artifacts) a.workflowRunHeadSha = head;
      r.artifacts.find((a) => a.name === "mobile-release-evidence").content = { track: "production", profile: "production", gitSha, result: "PASS", version: "1.0.0" };
      return r;
    };
    let v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence(MSR, () => [atHead(F.OTHER_SHA, F.SHA)]) }) });
    assert.equal(status(v, MSR).status, "PASS", JSON.stringify(status(v, MSR).reasons));
    // A release of another commit dispatched at the candidate's head is not this candidate's.
    v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence(MSR, () => [atHead(F.SHA, F.OTHER_SHA)]) }) });
    has(v, `${MSR}:evidence-missing`);
    // A FAILED release of the candidate (its evidence is uploaded always()) at
    // another head is the newest evidence for it: it holds the candidate.
    const failed = atHead(F.OTHER_SHA, F.SHA, { createdHoursAgo: 1 });
    failed.conclusion = "failure";
    setJob(failed, "release", { conclusion: "failure" });
    v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence(MSR, (runs) => [...runs, failed]) }) });
    has(v, `${MSR}:run-failed`);
    assert.equal(status(v, MSR).runId, failed.id);
  });
});

// ── scope ────────────────────────────────────────────────────────────────────

// ── review round 2: negative evidence, freshness, identity, quiescence ──────

describe("negative evidence and freshness cannot be laundered", () => {
  const def = () => F.defOf("mobile-device-certification");
  // The real post-deploy lane 35810184806: event workflow_run, exact SHA, failed.
  const postDeployLane = (overrides = {}) => {
    const r = F.goodRun(def(), { createdHoursAgo: 1 });
    Object.assign(r, { id: 35810184806, event: "workflow_run", conclusion: "failure" }, overrides);
    setJob(r, "mobile-e2e-verdict", { conclusion: "failure" });
    setJob(r, "android-e2e-cert", { conclusion: "failure" });
    return r;
  };
  const withLane = (lane) => F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("mobile-device-certification", (runs) => [...runs, lane]) });
  // A post-deploy lane SUPERSEDED mid-suite (cancel-in-progress in the shared
  // "staging-fixtures-mutation" group): the running legs are cancelled and
  // the always() verdict job then fails on its cancelled inputs — the shape
  // of the real cancelled lane 34181232340 (every leg cancelled by 02:47:03,
  // mobile-e2e-verdict "failure" at 02:47:17).
  const supersededLane = (overrides = {}) => {
    const r = postDeployLane({ conclusion: "cancelled" });
    for (const j of r.jobs) if (j.name !== "plan") Object.assign(j, { conclusion: "cancelled", startedAt: F.iso(0.9), completedAt: F.iso(0.6) });
    setJob(r, "mobile-e2e-verdict", { conclusion: "failure", startedAt: F.iso(0.59), completedAt: F.iso(0.55) });
    r.artifacts = [];
    return Object.assign(r, overrides);
  };

  test("a NEWER failed exact-SHA run of the trusted workflow HOLDs even though its event is not positive evidence", () => {
    const v = evaluate({ snapshot: withLane(postDeployLane()) });
    has(v, "mobile-device-certification:newer-run-failed");
    const e = v.evidence.find((x) => x.id === "mobile-device-certification");
    assert.equal(e.runId !== 35810184806, true, "the accepted (positive) run is still the scheduled full lane");
    assert.deepEqual(e.newerFailedRuns.map((r) => [r.runId, r.event]), [[35810184806, "workflow_run"]]);
  });

  test("...but only trusted, exact-SHA, completed failures newer than the accepted run count", () => {
    const pass = (lane, why) => {
      const v = evaluate({ snapshot: withLane(lane) });
      assert.ok(!v.reasonCodes.includes("mobile-device-certification:newer-run-failed"), `${why}: ${JSON.stringify(v.reasonCodes)}`);
    };
    pass(postDeployLane({ createdAt: F.iso(10) }), "older than the accepted run");
    pass(postDeployLane({ conclusion: "success" }), "a newer success");
    pass(supersededLane(), "a lane cancelled mid-suite (its aggregate job failing only AFTER the cancellation) is not a verdict about the code");
    pass(postDeployLane({ status: "in_progress", conclusion: null }), "still running");
    pass(postDeployLane({ headSha: F.OTHER_SHA }), "another commit");
    pass(postDeployLane({ event: "pull_request" }), "a PR run tests a synthetic merge commit");
    pass(postDeployLane({ headRepository: "someone/fork" }), "a fork run is not trusted either way");
    pass(postDeployLane({ path: ".github/workflows/other.yml" }), "another workflow file");
    pass(postDeployLane({ headBranch: "feature/x" }), "a non-release branch");
    // The same rule applies to every head-SHA evidence (e.g. a newer failed
    // workflow_dispatch Security run after the accepted push run).
    const v = evaluate({
      snapshot: F.completeSnapshot("pre-mutation", {
        mutate: mutateEvidence("security", (runs, d) => {
          const newer = F.goodRun(d, { createdHoursAgo: 1 });
          Object.assign(newer, { event: "workflow_dispatch", conclusion: "timed_out" });
          const accepted = runs[0];
          accepted.event = "push";
          return [accepted, newer];
        }),
      }),
    });
    // workflow_dispatch IS an accepted Security event: the newer run is simply the evidence.
    has(v, "security:run-failed");
  });

  // Review r1 minor 6 / r2 minor (probe P1): ordering by created_at let a
  // green later-CREATED run outvote a failed re-run that EXECUTED after it.
  test("latest EXECUTION wins: a failed re-run of an older-created run outvotes a green run created after it", () => {
    const v = evaluate({
      snapshot: F.completeSnapshot("pre-mutation", {
        mutate: mutateEvidence("security", (runs, d) => {
          const accepted = runs[0]; // created 4h ago, green, jobs completed 2h ago
          accepted.event = "schedule";
          const rerun = F.goodRun(d, { createdHoursAgo: 30 });
          Object.assign(rerun, { event: "push", runAttempt: 2, runStartedAt: F.iso(1), conclusion: "failure", updatedAt: F.iso(0.4) });
          for (const j of rerun.jobs) Object.assign(j, { startedAt: F.iso(29.5), completedAt: F.iso(29) }); // carried over from attempt 1
          setJob(rerun, "trivy-fs", { conclusion: "failure", startedAt: F.iso(0.9), completedAt: F.iso(0.5), runAttempt: 2 });
          setJob(rerun, "security-gate", { conclusion: "failure", startedAt: F.iso(0.6), completedAt: F.iso(0.5), runAttempt: 2 });
          return [accepted, rerun];
        }),
      }),
    });
    assert.equal(v.decision, DECISION.HOLD);
    has(v, "security:run-failed");
    has(v, "security:job-failed");
    const e = v.evidence.find((x) => x.id === "security");
    assert.equal(e.runAttempt, 2, "the most recently executed attempt is THE evidence");
    assert.deepEqual(e.supersededRuns.map((r) => r.runAttempt), [1]);
  });

  // Verifier r3 blocker (probes A/A2): "latest execution" alone let a PARTIAL
  // re-run launder a newer failure — re-running ONE cheap job of an older green
  // run resets its run_started_at while the other required jobs are carried
  // over with their ORIGINAL times, so the newer failed run looked "older"
  // than the accepted one and was dropped. "Newer" is measured against when
  // the accepted run's EVIDENCE began.
  const olderGreenSecurity = (d, { rerunAll = false } = {}) => {
    const a = F.goodRun(d, { createdHoursAgo: 30 });
    Object.assign(a, { event: "schedule", updatedAt: F.iso(0.4) });
    for (const j of a.jobs) Object.assign(j, { startedAt: F.iso(29.5), completedAt: F.iso(29) });
    // Operator "Re-run this job" on security-gate (or "Re-run all jobs") 1h ago.
    Object.assign(a, { runAttempt: 2, runStartedAt: F.iso(1) });
    for (const j of rerunAll ? a.jobs : a.jobs.filter((x) => x.name === "security-gate")) Object.assign(j, { startedAt: F.iso(0.9), completedAt: F.iso(0.8), runAttempt: 2 });
    return a;
  };
  const newerSecurity = (d, patch = {}) => {
    const b = F.goodRun(d, { createdHoursAgo: 10 });
    Object.assign(b, { event: "push", runStartedAt: F.iso(10), updatedAt: F.iso(9) });
    for (const j of b.jobs) Object.assign(j, { startedAt: F.iso(9.8), completedAt: F.iso(9.5) });
    return Object.assign(b, patch);
  };

  test("a PARTIAL re-run of an older green run never launders a newer failure (probe A: Security)", () => {
    const failedB = (d) => {
      const b = newerSecurity(d, { conclusion: "failure" });
      setJob(b, "trivy-fs", { conclusion: "failure" });
      setJob(b, "security-gate", { conclusion: "failure" });
      return b;
    };
    let failedId;
    const v = evaluate({
      snapshot: F.completeSnapshot("pre-mutation", {
        mutate: mutateEvidence("security", (_runs, d) => {
          const b = failedB(d);
          failedId = b.id;
          return [olderGreenSecurity(d), b];
        }),
      }),
    });
    assert.equal(v.decision, DECISION.HOLD);
    has(v, "security:newer-run-failed");
    const e = v.evidence.find((x) => x.id === "security");
    assert.equal(e.runAttempt, 2, "the partially re-run attempt still wins selection (latest execution)...");
    assert.equal(e.evidenceSince, F.iso(29.5), "...but its evidence began when the carried-over scans ran");
    assert.deepEqual(e.newerFailedRuns.map((r) => [r.runId, r.boundBy]), [[failedId, "head"]]);
    // "Re-run all jobs" re-executes every required job after the failure: that legitimately supersedes it.
    const w = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("security", (_runs, d) => [olderGreenSecurity(d, { rerunAll: true }), failedB(d)]) }) });
    assert.equal(w.evidence.find((x) => x.id === "security").status, "PASS", JSON.stringify(w.reasons));
    assert.equal(w.evidence.find((x) => x.id === "security").evidenceSince, F.iso(1));
  });

  test("a PARTIAL re-run of an older green run never hides a newer run that is still in progress", () => {
    const v = evaluate({
      snapshot: F.completeSnapshot("pre-mutation", {
        mutate: mutateEvidence("security", (_runs, d) => [olderGreenSecurity(d), newerSecurity(d, { status: "in_progress", conclusion: null })]),
      }),
    });
    assert.equal(v.decision, DECISION.HOLD);
    has(v, "security:evidence-pending");
    assert.equal(v.evidence.find((x) => x.id === "security").newerPendingRuns.length, 1);
    // A run still in progress that started BEFORE the accepted evidence began is older evidence, not pending news.
    const w = evaluate({
      snapshot: F.completeSnapshot("pre-mutation", {
        mutate: mutateEvidence("security", (_runs, d) => [olderGreenSecurity(d, { rerunAll: true }), newerSecurity(d, { status: "in_progress", conclusion: null })]),
      }),
    });
    assert.equal(w.evidence.find((x) => x.id === "security").status, "PASS", JSON.stringify(w.reasons));
  });

  test("a PARTIAL re-run of the older green device lane never launders the newer failed post-deploy lane (probe A2: 35810184806)", () => {
    const lane = () => postDeployLane({ createdAt: F.iso(1.5), runStartedAt: F.iso(1.5) });
    const partial = (runs) => {
      const a = runs[0]; // green scheduled full lane, jobs 3h -> 2h ago
      Object.assign(a, { runAttempt: 2, runStartedAt: F.iso(0.5), updatedAt: F.iso(0.4) });
      setJob(a, "mobile-e2e-verdict", { startedAt: F.iso(0.5), completedAt: F.iso(0.45), runAttempt: 2 });
      return a;
    };
    const v = evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("mobile-device-certification", (runs) => [partial(runs), lane()]) }) });
    assert.equal(v.decision, DECISION.HOLD);
    has(v, "mobile-device-certification:newer-run-failed");
    assert.deepEqual(v.evidence.find((x) => x.id === "mobile-device-certification").newerFailedRuns.map((r) => r.runId), [35810184806]);
  });

  test("evidenceSinceMs: the oldest required job start, never after the latest attempt; unknown is the oldest possible", () => {
    const d = F.defOf("security");
    const r = olderGreenSecurity(d);
    assert.equal(evidenceSinceMs(r, d), Date.parse(F.iso(29.5)));
    // A job start that cannot be read counts as the run's creation (lower bound of any job start).
    setJob(r, "trivy-fs", { startedAt: null });
    assert.equal(evidenceSinceMs(r, d), Date.parse(F.iso(30)));
    // Nothing readable at all: -Infinity, so every later failure still counts.
    assert.equal(evidenceSinceMs({ jobs: [] }, d), -Infinity);
    // A first attempt: its creation (jobs start after it).
    const first = F.goodRun(d, { createdHoursAgo: 4 });
    assert.equal(evidenceSinceMs(first, d), Date.parse(F.iso(4)));
  });

  test("a failed RE-RUN of an older-created lane that executed after the accepted run is negative evidence", () => {
    let v = evaluate({ snapshot: withLane(postDeployLane({ createdAt: F.iso(10), runStartedAt: F.iso(1), runAttempt: 2 })) });
    has(v, "mobile-device-certification:newer-run-failed");
    // ...a re-run that executed BEFORE the accepted run (4h ago) is not newer.
    v = evaluate({ snapshot: withLane(postDeployLane({ createdAt: F.iso(10), runStartedAt: F.iso(6), runAttempt: 2 })) });
    assert.ok(!v.reasonCodes.includes("mobile-device-certification:newer-run-failed"), JSON.stringify(v.reasonCodes));
  });

  // Review r2 minor (probe P2): the operator-dispatched exact-release lane
  // runs at main HEAD (head_sha != candidate) and, failing at seed-preflight,
  // uploads no certification artifact — only its run title names the
  // candidate (real shape: run 34181232340, title "…exact-release lane:
  // dd2fa5de…", head 1867e5b5…).
  const exactReleaseLane = (overrides = {}) => {
    const r = F.goodRun(def(), { createdHoursAgo: 1 });
    Object.assign(r, { id: 34181232340, event: "workflow_dispatch", headSha: F.OTHER_SHA, displayTitle: `Mobile E2E — exact-release lane: ${F.SHA}`, conclusion: "failure", artifacts: [] });
    for (const j of r.jobs) Object.assign(j, { conclusion: "skipped" });
    setJob(r, "plan", { conclusion: "success" });
    setJob(r, "seed-preflight", { conclusion: "failure" });
    return Object.assign(r, overrides);
  };

  // The real 34181232340 (conclusion cancelled): plan's checkout cancelled at
  // 02:47:02, every other leg cancelled at 02:47:03, then the always()
  // verdict job failed at 02:47:17 on its cancelled inputs.
  const realCancelledExactReleaseLane = () => {
    const r = exactReleaseLane({ conclusion: "cancelled" });
    for (const j of r.jobs) Object.assign(j, { conclusion: "cancelled", startedAt: F.iso(0.95), completedAt: F.iso(0.9) });
    setJob(r, "plan", { completedAt: F.iso(0.91) });
    setJob(r, "mobile-e2e-verdict", { conclusion: "failure", startedAt: F.iso(0.89), completedAt: F.iso(0.88) });
    return r;
  };

  test("an exact-release lane at main HEAD that failed before producing any artifact is negative evidence (bound by its title)", () => {
    const v = evaluate({ snapshot: withLane(exactReleaseLane()) });
    assert.equal(v.decision, DECISION.HOLD);
    has(v, "mobile-device-certification:newer-run-failed");
    const e = v.evidence.find((x) => x.id === "mobile-device-certification");
    assert.deepEqual(e.newerFailedRuns.map((r) => [r.runId, r.boundBy]), [[34181232340, "title"]]);
    assert.ok(e.ignoredRuns.some((i) => i.runId === 34181232340), "it is still never POSITIVE evidence");
    for (const [lane, why] of [
      [exactReleaseLane({ displayTitle: `Mobile E2E — exact-release lane: ${F.OTHER_SHA}` }), "another release"],
      [exactReleaseLane({ displayTitle: `Mobile E2E — exact-release lane: ${F.SHA}0` }), "not exactly the candidate"],
      [exactReleaseLane({ displayTitle: "Mobile E2E — workflow_dispatch" }), "no release named"],
      [exactReleaseLane({ createdAt: F.iso(10) }), "older than the accepted run"],
      [realCancelledExactReleaseLane(), "cancelled before any leg ran (the real run 34181232340's job shape)"],
      [exactReleaseLane({ path: ".github/workflows/other.yml" }), "another workflow"],
      [exactReleaseLane({ headRepository: "someone/fork" }), "a fork"],
      [exactReleaseLane({ headBranch: "feature/x" }), "a non-release branch"],
    ]) {
      const w = evaluate({ snapshot: withLane(lane) });
      assert.ok(!w.reasonCodes.includes("mobile-device-certification:newer-run-failed"), `${why}: ${JSON.stringify(w.reasonCodes)}`);
    }
    // A lane at another head whose own certification artifact names the candidate binds by artifact.
    const bound = postDeployLane({ headSha: F.OTHER_SHA });
    for (const a of bound.artifacts) Object.assign(a, { workflowRunId: bound.id, workflowRunHeadSha: F.OTHER_SHA });
    const b = evaluate({ snapshot: withLane(bound) });
    has(b, "mobile-device-certification:newer-run-failed");
    assert.equal(b.evidence.find((x) => x.id === "mobile-device-certification").newerFailedRuns[0].boundBy, "artifact");
  });

  // Review round 1 (verifier probe-title-case): mobile-e2e's run-name carries
  // the RAW release_sha input (its plan job lower-cases it before testing).
  test("an exact-release lane dispatched in upper case is still negative evidence about the release it tested; one for another release at the candidate's head is not the candidate's", () => {
    const v = evaluate({ snapshot: withLane(exactReleaseLane({ displayTitle: `Mobile E2E — exact-release lane: ${F.SHA.toUpperCase()}` })) });
    has(v, "mobile-device-certification:newer-run-failed");
    assert.deepEqual(v.evidence.find((x) => x.id === "mobile-device-certification").newerFailedRuns.map((r) => [r.runId, r.boundBy]), [[34181232340, "title"]]);
    // At the CANDIDATE's head, a lane dispatched for another release that failed before any artifact is that release's.
    const w = evaluate({ snapshot: withLane(exactReleaseLane({ headSha: F.SHA, displayTitle: `Mobile E2E — exact-release lane: ${F.OTHER_SHA}` })) });
    assert.ok(!w.reasonCodes.some((c) => c.startsWith("mobile-device-certification:")), JSON.stringify(w.reasonCodes));
  });

  test("the negative-evidence title is policy data: pinned to the lane's run-name, validated", () => {
    const d = F.defOf("mobile-device-certification");
    assert.equal(d.negativeEvidenceTitle, "^Mobile E2E — exact-release lane: {sha}$");
    const run = readFileSync(join(F.REPO_ROOT, ".github", "workflows", "mobile-e2e.yml"), "utf8");
    assert.match(run, /format\('Mobile E2E — exact-release lane: \{0\}', inputs\.release_sha\)/);
    const p = F.policy();
    p.evidence.find((e) => e.id === "mobile-device-certification").negativeEvidenceTitle = "exact-release lane";
    p.evidence.find((e) => e.id === "ci").negativeEvidenceTitle = "^{sha}$";
    const problems = validatePolicy(p).join("\n");
    assert.match(problems, /evidence mobile-device-certification: negativeEvidenceTitle must be a pattern containing \{sha\}/);
    assert.match(problems, /evidence ci: negativeEvidenceTitle must be a pattern containing \{sha\} on head_sha_or_artifact evidence/);
  });

  test("age is measured from the OLDEST required job: re-running one job never refreshes an expired run", () => {
    const v = evaluate({
      snapshot: F.completeSnapshot("pre-mutation", {
        mutate: mutateEvidence("security", (runs) => {
          const r = runs[0];
          r.runAttempt = 2;
          r.createdAt = F.iso(205);
          for (const j of r.jobs) Object.assign(j, { startedAt: F.iso(201), completedAt: F.iso(200) });
          setJob(r, "security-gate", { startedAt: F.iso(1.2), completedAt: F.iso(1), runAttempt: 2 });
          return runs;
        }),
      }),
    });
    has(v, "security:evidence-stale");
    const e = v.evidence.find((x) => x.id === "security");
    assert.equal(e.completedAt, F.iso(200));
    assert.equal(e.newestJobCompletedAt, F.iso(1));
    assert.ok(e.ageHours > 168);
  });

  test("a post-rollout verdict re-run days after the rollout HOLDs (the rollout itself is stale)", () => {
    const snapshot = F.completeSnapshot("post-rollout", {
      mutate: (d, runs) => {
        if (d.id === "production-rollout") {
          for (const j of runs[0].jobs) Object.assign(j, { startedAt: F.iso(81), completedAt: F.iso(80) });
          runs[0].artifacts[0].createdAt = F.iso(80.5);
        }
        if (d.id === "model-production-readiness") runs[0].createdAt = F.iso(0.4);
        return runs;
      },
    });
    const v = evaluate({ phase: "post-rollout", context: preMutationContext(), snapshot });
    has(v, "production-rollout:evidence-stale");
    assert.notEqual(v.decision, DECISION.ROLLOUT_VERIFIED);
  });
});

// Verifier r4 blocker: a partial re-run of an older green run won selection
// (latest execution) and silently dropped a NEWER run for the candidate that
// completed CANCELLED — neither negative (not failure/timed_out) nor pending
// (completed). The base judged the newest run and HOLDs. Realistic in one
// click: security.yml / ci.yml / e2e-realinfra.yml / mobile-e2e.yml use
// cancel-in-progress, so "Re-run this job" on the old run's cheap gate joins
// the same group and CANCELS the newer in-progress run.
describe("a cancelled newer run is never laundered by a partial re-run (verifier r4)", () => {
  const sec = () => F.defOf("security");
  /** Older green Security run A (scans 29.5h -> 29h ago), "Re-run this job" on security-gate `rerunHoursAgo`. */
  const olderGreen = ({ rerunHoursAgo = 1, rerunAll = false } = {}) => {
    const a = F.goodRun(sec(), { createdHoursAgo: 30 });
    Object.assign(a, { event: "schedule", updatedAt: F.iso(rerunHoursAgo - 0.1) });
    for (const j of a.jobs) Object.assign(j, { startedAt: F.iso(29.5), completedAt: F.iso(29) });
    if (rerunHoursAgo !== null) {
      Object.assign(a, { runAttempt: 2, runStartedAt: F.iso(rerunHoursAgo) });
      for (const j of rerunAll ? a.jobs : a.jobs.filter((x) => x.name === "security-gate")) Object.assign(j, { startedAt: F.iso(rerunHoursAgo - 0.02), completedAt: F.iso(rerunHoursAgo - 0.05), runAttempt: 2 });
    }
    return a;
  };
  /**
   * The real cancelled push run 35843762180 (c71e74e4): actions-security,
   * kube-policy, sbom-validate success; gitleaks, trivy-fs, trivy-config
   * cancelled (09:36:03-09:36:17); security-gate "failure" at 09:36:23 —
   * AFTER the cancellation, judging its cancelled inputs. Scaled to start
   * `hoursAgo` (the real run took ~100 s: cancelled at +0.02h, gate +0.03h).
   */
  const realCancelled = (hoursAgo) => {
    const b = F.goodRun(sec(), { createdHoursAgo: hoursAgo });
    Object.assign(b, { event: "push", runStartedAt: F.iso(hoursAgo), conclusion: "cancelled", updatedAt: F.iso(hoursAgo - 0.03) });
    for (const j of b.jobs) Object.assign(j, { startedAt: F.iso(hoursAgo - 0.002), completedAt: F.iso(hoursAgo - 0.008) });
    for (const n of ["gitleaks", "trivy-fs", "trivy-config"]) setJob(b, n, { conclusion: "cancelled", completedAt: F.iso(hoursAgo - 0.02) });
    setJob(b, "security-gate", { conclusion: "failure", startedAt: F.iso(hoursAgo - 0.025), completedAt: F.iso(hoursAgo - 0.03) });
    return b;
  };
  const secVerdict = (runsFn) => evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("security", (_runs, d) => runsFn(d)) }) });
  const secEntry = (v) => v.evidence.find((x) => x.id === "security");

  test("one click — 'Re-run this job' on the old run's gate cancels the newer in-progress run (real 35843762180 shape): HOLD, never PHASE_PASS", () => {
    let bId;
    const v = secVerdict(() => {
      const b = realCancelled(0.5);
      bId = b.id;
      return [olderGreen({ rerunHoursAgo: 0.3 }), b];
    });
    assert.equal(v.decision, DECISION.HOLD, "was PHASE_PASS at 7af970b6");
    has(v, "security:newer-run-inconclusive");
    const e = secEntry(v);
    assert.equal(e.runAttempt, 2, "the partially re-run attempt still wins selection (latest execution)");
    assert.equal(e.evidenceSince, F.iso(29.5));
    assert.deepEqual(e.newerRuns.map((r) => r.runId), [bId]);
    assert.deepEqual(e.newerRuns[0].reasonCodes, ["job-cancelled", "job-failed", "run-cancelled"], "judged exactly as if it were the evidence");
    // Accurate wording: the gate failed only AFTER its inputs were cancelled — inconclusive, not a failure verdict.
    assert.ok(!v.reasonCodes.includes("security:newer-run-failed"), JSON.stringify(v.reasonCodes));
    // Without the partial re-run the cancelled run IS the evidence (the base's HOLD).
    const w = secVerdict(() => [olderGreen({ rerunHoursAgo: null }), realCancelled(0.5)]);
    has(w, "security:run-cancelled");
  });

  test("a job that failed BEFORE the newer run was cancelled is negative evidence (probe midrun: trivy-fs failed, then cancelled)", () => {
    let bId;
    const v = secVerdict(() => {
      const b = realCancelled(10);
      setJob(b, "trivy-fs", { conclusion: "failure", completedAt: F.iso(9.99) }); // failed 36 s before the cancellation
      bId = b.id;
      return [olderGreen({ rerunHoursAgo: 1 }), b];
    });
    assert.equal(v.decision, DECISION.HOLD);
    has(v, "security:newer-run-failed");
    const e = secEntry(v);
    assert.deepEqual(e.newerFailedRuns.map((r) => [r.runId, r.conclusion, r.boundBy]), [[bId, "cancelled", "head"]]);
    assert.match(v.reasons.find((r) => r.code === "newer-run-failed").detail, /"trivy-fs" \(failure\) failed before it was cancelled/);
  });

  test("a cancelled RE-RUN never hides a failed earlier attempt (probe rerun): unobserved => inconclusive, observed failure => failed", () => {
    const failedThenCancelledRerun = (previousAttempts) => {
      const b = realCancelled(10);
      setJob(b, "trivy-fs", { conclusion: "failure", completedAt: F.iso(9.99) });
      // attempt 2 ("Re-run failed jobs") 3h ago re-ran trivy-fs + the gate and was cancelled.
      Object.assign(b, { runAttempt: 2, runStartedAt: F.iso(3), updatedAt: F.iso(2.9) });
      setJob(b, "trivy-fs", { conclusion: "cancelled", startedAt: F.iso(3), completedAt: F.iso(2.95), runAttempt: 2 });
      setJob(b, "security-gate", { conclusion: "failure", startedAt: F.iso(2.94), completedAt: F.iso(2.93), runAttempt: 2 });
      if (previousAttempts !== undefined) b.previousAttempts = previousAttempts;
      return b;
    };
    // The online collector's shape before r4: earlier attempts never read.
    let v = secVerdict(() => [olderGreen(), failedThenCancelledRerun(undefined)]);
    assert.equal(v.decision, DECISION.HOLD, "was PHASE_PASS at 7af970b6");
    has(v, "security:newer-run-inconclusive");
    assert.match(v.reasons.find((r) => r.code === "newer-run-inconclusive").detail, /earlier attempt 1 was not observed/);
    // Observed: attempt 1 (started 10h ago, after A's evidence began 29.5h ago) failed.
    const attempt1 = { attempt: 1, status: "completed", conclusion: "failure", runStartedAt: F.iso(10), jobs: [{ name: "trivy-fs", status: "completed", conclusion: "failure", completedAt: F.iso(9.99) }] };
    v = secVerdict(() => [olderGreen(), failedThenCancelledRerun([attempt1])]);
    has(v, "security:newer-run-failed");
    assert.match(v.reasons.find((r) => r.code === "newer-run-failed").detail, /earlier attempt 1 concluded failure/);
    // A read failure of the earlier attempts is never "fine".
    v = secVerdict(() => {
      const b = failedThenCancelledRerun(undefined);
      b.previousAttemptsError = "GitHub API 502";
      return [olderGreen(), b];
    });
    has(v, "security:newer-run-inconclusive");
  });

  test("no false HOLD: a newer COMPLETE green observation supersedes a cancelled run; so does 'Re-run all jobs'; a stale older re-run is not re-aged", () => {
    // A partial (evidence 29.5h), B cancelled 10h (nothing failed before the cancel), C green 5h.
    let v = secVerdict((d) => [olderGreen(), realCancelled(10), F.goodRun(d, { createdHoursAgo: 5 })]);
    assert.equal(secEntry(v).status, "PASS", JSON.stringify(v.reasons, null, 2));
    // "Re-run all jobs" of A after the cancelled run: its evidence began after it.
    v = secVerdict(() => [olderGreen({ rerunAll: true }), realCancelled(10)]);
    assert.equal(secEntry(v).status, "PASS", JSON.stringify(v.reasons, null, 2));
    // A (evidence 99h, 98h old: fresh) partially re-run 1h ago; N green but its own
    // evidence began 199h ago (partially re-run 50h ago). N's age is N's business:
    // both are green and A is fresh — the only HOLD would be an artifact of selection.
    v = secVerdict((d) => {
      const a = olderGreen();
      a.createdAt = F.iso(100);
      for (const j of a.jobs) if (j.runAttempt !== 2) Object.assign(j, { startedAt: F.iso(99), completedAt: F.iso(98) });
      const n = F.goodRun(d, { createdHoursAgo: 200 });
      Object.assign(n, { runAttempt: 2, runStartedAt: F.iso(50), updatedAt: F.iso(49) });
      for (const j of n.jobs) Object.assign(j, { startedAt: F.iso(199), completedAt: F.iso(198) });
      setJob(n, "security-gate", { startedAt: F.iso(50), completedAt: F.iso(49.9), runAttempt: 2 });
      return [a, n];
    });
    assert.equal(secEntry(v).status, "PASS", JSON.stringify(v.reasons, null, 2));
  });

  test("chained partial re-runs are judged recursively: the cancelled run behind a second partially re-run run still HOLDs", () => {
    const v = secVerdict((d) => {
      const c = F.goodRun(d, { createdHoursAgo: 20 });
      Object.assign(c, { runAttempt: 2, runStartedAt: F.iso(5), updatedAt: F.iso(4.9) });
      for (const j of c.jobs) Object.assign(j, { startedAt: F.iso(19.5), completedAt: F.iso(19) });
      setJob(c, "security-gate", { startedAt: F.iso(5), completedAt: F.iso(4.95), runAttempt: 2 });
      return [olderGreen(), c, realCancelled(10)];
    });
    assert.equal(v.decision, DECISION.HOLD);
    has(v, "security:newer-run-inconclusive");
  });

  test("a newer identity-matching run that would HOLD for a skipped required job is not hidden either", () => {
    const v = secVerdict((d) => {
      const b = F.goodRun(d, { createdHoursAgo: 10 });
      for (const j of b.jobs) Object.assign(j, { startedAt: F.iso(9.8), completedAt: F.iso(9.5) });
      setJob(b, "trivy-fs", { conclusion: "skipped" }); // GitHub still calls the run "success"
      return [olderGreen(), b];
    });
    assert.equal(v.decision, DECISION.HOLD);
    has(v, "security:newer-run-inconclusive");
    assert.deepEqual(secEntry(v).newerRuns[0].reasonCodes, ["job-skipped"]);
  });

  test("non-head bindings too: a partial re-run of an older production model audit never hides a newer failed or cancelled audit", () => {
    const def = () => F.defOf("model-production-readiness", "post-rollout");
    const olderAudit = () => {
      const a = F.goodRun(def());
      // Audited 0.47h -> 0.46h ago (after this rollout completed 0.5h ago), then a
      // non-required job re-run 0.1h ago resets run_started_at only.
      Object.assign(a, { createdAt: F.iso(0.48), runAttempt: 2, runStartedAt: F.iso(0.1), updatedAt: F.iso(0.05) });
      setJob(a, "audit", { startedAt: F.iso(0.47), completedAt: F.iso(0.46) });
      a.artifacts[0].createdAt = F.iso(0.465);
      a.jobs.push(F.job("summary", { startedHoursAgo: 0.1, completedHoursAgo: 0.08, attempt: 2 }));
      return a;
    };
    const newerAudit = (conclusion) => {
      const b = F.goodRun(def());
      Object.assign(b, { createdAt: F.iso(0.3), runStartedAt: F.iso(0.3), updatedAt: F.iso(0.25), conclusion });
      setJob(b, "audit", { startedAt: F.iso(0.29), completedAt: F.iso(0.26), conclusion });
      b.artifacts = [];
      return b;
    };
    const post = (runs) => evaluate({ phase: "post-rollout", context: preMutationContext(), snapshot: F.completeSnapshot("post-rollout", { mutate: mutateEvidence("model-production-readiness", () => runs) }) });
    let v = post([olderAudit(), newerAudit("failure")]);
    assert.equal(v.decision, DECISION.HOLD, "was FULL_PRODUCTION_GO at 7af970b6");
    has(v, "model-production-readiness:newer-run-failed");
    v = post([olderAudit(), newerAudit("cancelled")]);
    assert.equal(v.decision, DECISION.HOLD);
    has(v, "model-production-readiness:newer-run-inconclusive");
    // The older audit alone is a complete production observation after the rollout.
    v = post([olderAudit()]);
    assert.equal(v.decision, DECISION.ROLLOUT_VERIFIED, JSON.stringify(v.reasons, null, 2));
  });

  describe("lanes that are not positive evidence (post-deploy workflow_run device lane)", () => {
    const dev = () => F.defOf("mobile-device-certification");
    const lane = ({ createdHoursAgo = 1, runAttempt = 1, runStartedAt = null } = {}) => {
      const r = F.goodRun(dev(), { createdHoursAgo });
      Object.assign(r, { event: "workflow_run", conclusion: "cancelled", runAttempt, runStartedAt: runStartedAt ?? F.iso(createdHoursAgo), artifacts: [] });
      for (const j of r.jobs) Object.assign(j, { conclusion: "cancelled", startedAt: F.iso(0.9), completedAt: F.iso(0.6), runAttempt });
      setJob(r, "plan", { conclusion: "success" });
      setJob(r, "mobile-e2e-verdict", { conclusion: "failure", startedAt: F.iso(0.59), completedAt: F.iso(0.55) });
      return r;
    };
    const withLane = (l) => evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("mobile-device-certification", (runs) => [...runs, l]) }) });
    const devCodes = (v) => v.reasonCodes.filter((c) => c.startsWith("mobile-device-certification:"));

    test("superseded mid-suite (verdict fails only after the cancel) is no verdict; a shard that FAILED before the cancel is", () => {
      assert.deepEqual(devCodes(withLane(lane())), []);
      const l = lane();
      setJob(l, "android-e2e (shard fixture-0)", { conclusion: "failure", completedAt: F.iso(0.7) });
      const v = withLane(l);
      has(v, "mobile-device-certification:newer-run-failed");
      assert.match(v.reasons.find((r) => r.code === "newer-run-failed").detail, /"android-e2e \(shard fixture-0\)" \(failure\) failed before it was cancelled/);
      // A lane with failed jobs and NO cancelled job (concluded "cancelled" anyway): every failure counts.
      const old = lane();
      for (const j of old.jobs) Object.assign(j, { conclusion: "success" });
      setJob(old, "android-e2e-cert", { conclusion: "failure" });
      has(withLane(old), "mobile-device-certification:newer-run-failed");
    });

    test("a cancelled RE-RUN of a failed lane: earlier attempts unobserved => inconclusive; judged when observed", () => {
      // Created 3.5h ago (after the accepted full lane's evidence began 4h ago), re-run 1h ago, cancelled.
      const rerun = (prev, createdHoursAgo = 3.5) => {
        const l = lane({ createdHoursAgo, runAttempt: 2, runStartedAt: F.iso(1) });
        if (prev !== undefined) l.previousAttempts = prev;
        return l;
      };
      let v = withLane(rerun(undefined));
      has(v, "mobile-device-certification:newer-run-inconclusive");
      assert.deepEqual(v.evidence.find((e) => e.id === "mobile-device-certification").newerInconclusiveRuns.map((r) => r.event), ["workflow_run"]);
      v = withLane(rerun([{ attempt: 1, status: "completed", conclusion: "failure", runStartedAt: F.iso(3.5), jobs: [] }]));
      has(v, "mobile-device-certification:newer-run-failed");
      // Attempt 1 cancelled with a shard that failed first: failed.
      v = withLane(rerun([{ attempt: 1, status: "completed", conclusion: "cancelled", runStartedAt: F.iso(3.5), jobs: [{ name: "android-e2e (shard 1)", conclusion: "failure", completedAt: F.iso(3.2) }, { name: "ios-e2e (shard 1)", conclusion: "cancelled", completedAt: F.iso(3.1) }] }]));
      has(v, "mobile-device-certification:newer-run-failed");
      // ...but a cancelled earlier attempt whose jobs were not observed is unknown.
      v = withLane(rerun([{ attempt: 1, status: "completed", conclusion: "cancelled", runStartedAt: F.iso(3.5) }]));
      has(v, "mobile-device-certification:newer-run-inconclusive");
      // Observed and clean — attempt 1 succeeded, or failed BEFORE the accepted evidence began: nothing to hold.
      for (const [prev, created] of [
        [[{ attempt: 1, status: "completed", conclusion: "success", runStartedAt: F.iso(3.5) }], 3.5],
        [[{ attempt: 1, status: "completed", conclusion: "failure", runStartedAt: F.iso(4.5) }], 4.5],
      ]) {
        assert.deepEqual(devCodes(withLane(rerun(prev, created))), [], JSON.stringify(prev));
      }
    });
  });

  test("failedBeforeCancellation / inconclusiveRunFindings: the real job timings decide; unknown fails closed", () => {
    // Real 35843762180 latest-attempt jobs (completed_at): the gate failed after every cancelled scan.
    const real = [
      { name: "actions-security", conclusion: "success", completedAt: "2026-09-23T09:35:28Z" },
      { name: "kube-policy", conclusion: "success", completedAt: "2026-09-23T09:35:09Z" },
      { name: "gitleaks", conclusion: "cancelled", completedAt: "2026-09-23T09:36:17Z" },
      { name: "trivy-fs", conclusion: "cancelled", completedAt: "2026-09-23T09:36:06Z" },
      { name: "trivy-config", conclusion: "cancelled", completedAt: "2026-09-23T09:36:05Z" },
      { name: "sbom-validate", conclusion: "success", completedAt: "2026-09-23T09:35:04Z" },
      { name: "dependency-review", conclusion: "skipped", completedAt: "2026-09-23T09:34:44Z" },
      { name: "security-gate", conclusion: "failure", completedAt: "2026-09-23T09:36:23Z" },
    ];
    assert.deepEqual(failedBeforeCancellation(real), []);
    const early = real.map((j) => (j.name === "trivy-fs" ? { ...j, conclusion: "failure", completedAt: "2026-09-23T09:35:51Z" } : j));
    assert.deepEqual(failedBeforeCancellation(early).map((j) => j.name), ["trivy-fs"]);
    // Same second as the first cancellation: counted (fail closed); unreadable time: counted.
    assert.deepEqual(failedBeforeCancellation(real.map((j) => (j.name === "security-gate" ? { ...j, completedAt: "2026-09-23T09:36:05Z" } : j))).map((j) => j.name), ["security-gate"]);
    assert.deepEqual(failedBeforeCancellation(real.map((j) => (j.name === "security-gate" ? { ...j, completedAt: null } : j))).map((j) => j.name), ["security-gate"]);
    // No cancelled job at all: every failure is final.
    assert.deepEqual(failedBeforeCancellation([{ name: "x", conclusion: "timed_out", completedAt: "2026-09-23T09:36:05Z" }]).map((j) => j.name), ["x"]);
    // A cancelled run that executed BEFORE the accepted evidence began says nothing new.
    const run = { id: 5, status: "completed", conclusion: "cancelled", createdAt: "2026-09-23T09:34:43Z", runStartedAt: "2026-09-23T09:34:43Z", runAttempt: 1, jobs: early };
    assert.equal(inconclusiveRunFindings(run, Date.parse("2026-09-23T09:00:00Z"), { id: 1 }).failed.length, 1);
    assert.deepEqual(inconclusiveRunFindings(run, Date.parse("2026-09-23T10:00:00Z"), { id: 1 }), { failed: [], inconclusive: [] });
    // Success, skipped and plain negative conclusions are not "inconclusive".
    for (const conclusion of ["success", "skipped", "failure", "timed_out", "startup_failure"]) {
      assert.deepEqual(inconclusiveRunFindings({ ...run, conclusion }, -Infinity, { id: 1 }), { failed: [], inconclusive: [] }, conclusion);
    }
    // neutral / stale / action_required / unknown are inconclusive like cancelled.
    for (const conclusion of ["neutral", "stale", "action_required", null]) {
      assert.equal(inconclusiveRunFindings({ ...run, conclusion, runAttempt: 2 }, -Infinity, { id: 1 }).inconclusive.length, 1, String(conclusion));
    }
  });
});

describe("post-rollout model evidence binds readiness AND identity to the release manifest", () => {
  const audit = (content) => F.completeSnapshot("post-rollout", { mutate: mutateEvidence("model-production-readiness", (runs) => { runs[0].artifacts[0].content = content; return runs; }) });
  const post = (content, extra = {}) => evaluate({ phase: "post-rollout", context: preMutationContext(), snapshot: audit(content), ...extra });

  test("contract: the verifier consumes exactly the report kind the audit writes (a /1 report never passes)", () => {
    // P03 (30cc837e) moved the audit report to aivo.production-model-audit/2
    // while this verifier still demanded /1: every real production audit was
    // artifact-content-invalid, so no model-scope post-rollout verdict could
    // ever be a GO. The two constants may never drift apart again.
    assert.equal(MODEL_AUDIT_KIND, AUDIT_REPORT_KIND);
    const stale = { ...F.modelAudit(), kind: "aivo.production-model-audit/1" };
    has(post(stale), "model-production-readiness:artifact-content-invalid");
  });

  test("a complete audit of the manifest's digest with every replica Ready passes", () => {
    const v = post(F.modelAudit());
    assert.equal(v.decision, DECISION.ROLLOUT_VERIFIED, JSON.stringify(v.reasons, null, 2));
    assert.deepEqual(v.evidence.find((e) => e.id === "model-production-readiness").facts[`model-readiness-production-${v.evidence.find((e) => e.id === "model-production-readiness").runId}`].servedImages, [F.MODEL_IMAGE]);
  });

  test("an audit that observed a FOREIGN model-serving image HOLDs (image-digest-mismatch)", () => {
    const foreign = `ghcr.io/artpromedia/aivo-model-serving-svc@sha256:${"e".repeat(64)}`;
    has(post(F.modelAudit({ images: [foreign] })), "model-production-readiness:image-digest-mismatch");
    has(post(F.modelAudit({ images: [F.MODEL_IMAGE, foreign] })), "model-production-readiness:image-digest-mismatch");
    has(post(F.modelAudit({ images: ["ghcr.io/artpromedia/aivo-model-serving-svc:latest"] })), "model-production-readiness:image-digest-mismatch");
    has(post(F.modelAudit({ images: [] })), "model-production-readiness:image-digest-mismatch");
  });

  test("exit 0 with zero Ready replicas (the F3 contradictory shape) HOLDs; so does an unobserved rollout", () => {
    has(post(F.modelAudit({ readyReplicas: 0 })), "model-production-readiness:artifact-content-invalid");
    has(post(F.modelAudit({ readyReplicas: 0, desiredReplicas: 0 })), "model-production-readiness:artifact-content-invalid");
    has(post(F.modelAudit({ readyReplicas: 1 })), "model-production-readiness:artifact-content-invalid");
    has(post(F.modelAudit({ observedGeneration: 2 })), "model-production-readiness:artifact-content-invalid");
    const noDeployment = F.modelAudit();
    delete noDeployment.deployment;
    has(post(noDeployment), "model-production-readiness:artifact-content-invalid");
  });

  test("a release manifest without a digest-pinned model-serving-svc cannot prove model identity", () => {
    const doc = F.releaseManifest();
    delete doc.images["model-serving-svc"];
    const cand = F.candidate({ doc });
    const snapshot = F.completeSnapshot("post-rollout", { cand });
    const pre = sealVerdict(evaluate({ phase: "pre-mutation", cand, snapshot: F.completeSnapshot("pre-mutation", { cand }) }), { hmacKey: F.HMAC_KEY });
    const v = evaluate({ phase: "post-rollout", cand, snapshot, context: { preMutation: { verdict: pre, integrity: verifyVerdictIntegrity(pre, { hmacKey: F.HMAC_KEY, requireSignature: true }) } } });
    has(v, "model-production-readiness:image-not-in-manifest");
  });
});

describe("post-rollout model scope is the COMMITTED scope, and needs the same run's serving-gate canary (g2)", () => {
  const MR = "model-production-readiness";
  const gateOf = (run) => run.artifacts.find((a) => a.name === "serving-gate-production");
  const auditOf = (run) => run.artifacts.find((a) => a.name.startsWith("model-readiness-production-"));
  const snap = (fn) => F.completeSnapshot("post-rollout", { mutate: mutateEvidence(MR, (runs) => { fn(runs[0]); return runs; }) });
  const post = (fn = () => {}, { scope = F.fullScope() } = {}) =>
    evaluate({ phase: "post-rollout", scope, context: preMutationContext({ scope }), snapshot: snap(fn) });
  const scopeWith = (model) => F.fullScope({ scopeFile: { ...F.committedScopeFile(), model } });
  const holdsWith = (v, code) => {
    assert.equal(v.decision, DECISION.HOLD);
    has(v, `${MR}:${code}`);
  };

  test("the committed scope names a model scope that agrees with the certificate and the model registry", () => {
    const model = F.committedModel();
    assert.deepEqual(resolveModelScope(model).problems, []);
    const req = JSON.parse(readFileSync(join(F.REPO_ROOT, "docs", "release", "production-certificate-requirements.json"), "utf8"));
    assert.deepEqual([...model.requiredPools].sort(), [...req.conditions.find((c) => c.id === "model.serving-gate").requiredPools].sort(), "the certificate's serving gate must require exactly the committed pools");
    const kinds = model.requiredPools.map((id) => JSON.parse(readFileSync(join(F.REPO_ROOT, "ml", "model-registry", `${id}.json`), "utf8")).identityKind);
    const servedAs = model.releaseKind === "approved-stock" ? "approved_stock" : "aivo_derivative";
    if (model.releaseKind === "approved-stock") assert.ok(kinds.every((k) => k === servedAs), `approved-stock needs every pool registered approved_stock (${kinds})`);
    else assert.ok(kinds.includes(servedAs), "aivo-derivative needs a derivative pool");
    // The verdict records it (the pre-mutation/post-rollout pair must agree on it).
    const v = evaluate({ phase: "post-rollout", context: preMutationContext() });
    assert.deepEqual(v.scope.model, { releaseKind: model.releaseKind, requiredPools: model.requiredPools });
  });

  test("ROLLOUT_VERIFIED: an audit of exactly the committed scope plus the same run's GO serving gate bound to it", () => {
    const v = post();
    assert.equal(v.decision, DECISION.ROLLOUT_VERIFIED, JSON.stringify(v.reasons, null, 2));
    const e = v.evidence.find((x) => x.id === MR);
    assert.deepEqual(e.facts[`model-readiness-production-${e.runId}`].scope, { releaseKind: F.committedModel().releaseKind, requiredPools: F.committedModel().requiredPools });
    const canaries = e.facts["serving-gate-production"].canaries;
    assert.deepEqual(canaries.map((c) => [c.modelId, c.artifactDigest, c.httpStatus]), F.committedModel().requiredPools.map((id) => [id, F.poolDigest(id), 200]));
  });

  test("an audit whose declared scope differs from the committed one HOLDs (subset, other pool, superset, other kind, none)", () => {
    const two = { releaseKind: "approved-stock", requiredPools: ["aivo-tutor", "aivo-reasoner"] };
    // A SUBSET of the committed pools: the operator audited only one of two.
    holdsWith(post((r) => { auditOf(r).content = F.modelAudit({ scope: { releaseKind: "approved-stock", requiredPools: ["aivo-tutor"] } }); r.artifacts[1].content = F.servingGateEvidence({ pools: ["aivo-tutor", "aivo-reasoner"] }); }, { scope: scopeWith(two) }), "model-scope-mismatch");
    // Another pool entirely (the critic's example: only aivo-educore).
    holdsWith(post((r) => { auditOf(r).content = F.modelAudit({ scope: { releaseKind: "approved-stock", requiredPools: ["aivo-educore"] } }); }), "model-scope-mismatch");
    // A superset is not the committed scope either.
    holdsWith(post((r) => { auditOf(r).content = F.modelAudit({ scope: { releaseKind: "approved-stock", requiredPools: ["aivo-tutor", "aivo-reasoner"] } }); }), "model-scope-mismatch");
    // Another release kind.
    holdsWith(post((r) => { auditOf(r).content = F.modelAudit({ scope: { releaseKind: "aivo-derivative", requiredPools: F.committedModel().requiredPools } }); }), "model-scope-mismatch");
    // The pre-g2 fixture shape: no declared scope at all.
    holdsWith(post((r) => { auditOf(r).content = F.modelAudit({ scope: null }); }), "model-scope-mismatch");
  });

  test("without a committed model scope nothing about model scope can pass; a malformed one is an invalid scope", () => {
    const { model, ...noModel } = F.committedScopeFile();
    assert.ok(model);
    const bare = F.fullScope({ scopeFile: noModel });
    assert.equal(bare.model, null);
    holdsWith(post(() => {}, { scope: bare }), "model-scope-mismatch");
    for (const bad of [{ releaseKind: "unspecified", requiredPools: ["aivo-tutor"] }, { releaseKind: "approved-stock", requiredPools: [] }, { releaseKind: "approved-stock", requiredPools: ["gpt-4o"] }, { releaseKind: "approved-stock", requiredPools: ["aivo-tutor", "aivo-tutor"] }, "approved-stock"]) {
      const s = scopeWith(bad);
      assert.ok(s.problems.some((p) => /scope file: model/.test(p)), JSON.stringify(bad));
      has(evaluate({ scope: s }), "scope:scope-invalid");
    }
    // Model N/A (a justified emergency partial) needs no model scope at all.
    const na = F.fullScope({ scopeFile: noModel, notApplicable: [{ component: "model", justification: "model plane not installed in production yet; traffic stays closed" }] });
    const v = evaluate({ phase: "post-rollout", scope: na, context: preMutationContext({ scope: na }), snapshot: F.completeSnapshot("post-rollout", { skip: scopeSkips(na) }) });
    assert.equal(v.decision, DECISION.ROLLOUT_VERIFIED_PARTIAL, JSON.stringify(v.reasons, null, 2));
  });

  test("a pre-mutation verdict evaluated under another model scope does not carry over", () => {
    const other = scopeWith({ releaseKind: "approved-stock", requiredPools: ["aivo-tutor", "aivo-reasoner"] });
    const v = evaluate({ phase: "post-rollout", scope: F.fullScope(), context: preMutationContext({ scope: other }) });
    has(v, "pre-mutation-verdict:pre-mutation-verdict-mismatch");
  });

  test("the audit alone is not model scope: no serving-gate job, a skipped/failed one or no gate artifact HOLDs", () => {
    holdsWith(post((r) => { r.jobs = r.jobs.filter((j) => j.name !== "serving-gate / gate"); r.artifacts = r.artifacts.filter((a) => a !== gateOf(r)); }), "job-missing");
    holdsWith(post((r) => { setJob(r, "serving-gate / gate", { conclusion: "skipped" }); r.artifacts = r.artifacts.filter((a) => a !== gateOf(r)); }), "job-skipped");
    holdsWith(post((r) => setJob(r, "serving-gate / gate", { conclusion: "failure" })), "job-failed");
    holdsWith(post((r) => { r.artifacts = r.artifacts.filter((a) => a !== gateOf(r)); }), "artifact-missing");
  });

  test("serving-gate evidence that is not a GO canary for THIS candidate, environment and committed pools HOLDs", () => {
    holdsWith(post((r) => { gateOf(r).content = F.servingGateEvidence({ decision: "HOLD", reasonCodes: ["required-pool-hold:aivo-tutor", "kill-switch-engaged"] }); }), "artifact-content-invalid");
    holdsWith(post((r) => { gateOf(r).content = F.servingGateEvidence({ decision: "BLOCKED_REAL_ENV", reasonCodes: ["read-identity-unconfigured"] }); }), "artifact-content-invalid");
    // The decision itself must be GO: an otherwise-clean document that says HOLD is not a pass.
    holdsWith(post((r) => { gateOf(r).content = F.servingGateEvidence({ decision: "HOLD", reasonCodes: [] }); }), "artifact-content-invalid");
    holdsWith(post((r) => { gateOf(r).content = F.servingGateEvidence({ sha: F.OTHER_SHA }); }), "identity-sha-mismatch");
    holdsWith(post((r) => { gateOf(r).content = F.servingGateEvidence({ environment: "staging" }); }), "identity-environment-mismatch");
    holdsWith(post((r) => { const d = F.servingGateEvidence(); delete d.subject; gateOf(r).content = d; }), "identity-sha-mismatch");
    holdsWith(post((r) => { gateOf(r).content = F.servingGateEvidence({ pools: ["aivo-educore"] }); }), "model-scope-mismatch");
    holdsWith(post((r) => { gateOf(r).content = { ...F.servingGateEvidence(), kind: "aivo.model-serving.serving-gate/1" }; }), "artifact-content-invalid");
    holdsWith(post((r) => { gateOf(r).content = { ...F.servingGateEvidence(), reasonCodes: ["canary-output-missing"] }; }), "artifact-content-invalid");
    holdsWith(post((r) => { const d = F.servingGateEvidence(); d.readiness.status = "not-ready"; gateOf(r).content = d; }), "artifact-content-invalid");
  });

  test("a canary that proves nothing about the gated pool HOLDs (no transaction, unverified receipt, other binding, held pool)", () => {
    const edit = (fn) => post((r) => { const d = F.servingGateEvidence(); fn(d); gateOf(r).content = d; });
    holdsWith(edit((d) => { d.transactions = []; }), "artifact-content-invalid");
    holdsWith(edit((d) => { d.transactions[0].identityVerified = false; }), "artifact-content-invalid");
    holdsWith(edit((d) => { d.transactions[0].httpStatus = 503; }), "artifact-content-invalid");
    holdsWith(edit((d) => { d.transactions[0].lane = "internal-eval"; }), "artifact-content-invalid");
    holdsWith(edit((d) => { d.transactions[0].outputReturned = false; }), "artifact-content-invalid");
    holdsWith(edit((d) => { d.transactions[0].runtimeArtifactDigest = F.poolDigest("aivo-tutor", "-other"); }), "artifact-content-invalid");
    holdsWith(edit((d) => { d.transactions[0].deploymentId = F.poolDeployment("aivo-tutor", 9); }), "artifact-content-invalid");
    holdsWith(edit((d) => { d.pools[0].runtimeIdentity = "mismatch"; }), "artifact-content-invalid");
    holdsWith(edit((d) => { d.pools[0].killSwitch = "engaged"; }), "artifact-content-invalid");
    holdsWith(edit((d) => { d.pools[0].stage = null; d.transactions[0].stage = null; }), "artifact-content-invalid");
  });

  test("the canary is bound to the AUDITED model: another served artifact, no audit, or a gate before the audit HOLDs", () => {
    // Gate and receipt agree with each other, but on another artifact than the audit observed served.
    holdsWith(post((r) => { gateOf(r).content = F.servingGateEvidence({ digestSeed: "-rolled" }); }), "canary-not-bound-to-audit");
    holdsWith(post((r) => { gateOf(r).content = F.servingGateEvidence({ deployment: 2 }); }), "canary-not-bound-to-audit");
    // The audit of the run saw no served artifact for the pool.
    holdsWith(post((r) => { auditOf(r).content = F.modelAudit({ gatePools: [] }); }), "canary-not-bound-to-audit");
    // No audit artifact in the run: nothing binds the canary.
    holdsWith(post((r) => { r.artifacts = r.artifacts.filter((a) => a !== auditOf(r)); }), "canary-not-bound-to-audit");
    // Serving before dependency readiness: a gate observed long before the audit it claims.
    holdsWith(post((r) => { gateOf(r).content = F.servingGateEvidence({ observedAt: F.iso(0.4) }); }), "canary-not-bound-to-audit");
  });

  test("policy: a serving-gate artifact must follow the model-readiness artifact of the same evidence", () => {
    const p = F.policy();
    const e = p.evidence.find((x) => x.id === MR);
    assert.deepEqual(e.artifacts.map((a) => a.content), ["model-readiness", "serving-gate"]);
    assert.ok(e.requiredJobs.includes("serving-gate / gate"));
    e.artifacts.reverse();
    assert.match(validatePolicy(p).join("\n"), /serving-gate artifact must follow the model-readiness artifact/);
  });
});

describe("post-rollout quiescence: the verdict describes the state THIS run installed", () => {
  const Q = () => F.policy().postRolloutQuiescence;
  const post = (quiescenceRuns, extra = {}) => evaluate({ phase: "post-rollout", context: preMutationContext(), snapshot: F.completeSnapshot("post-rollout", { quiescenceRuns }), ...extra });
  const job = (name, over = {}) => F.job(name, { startedHoursAgo: 0.3, completedHoursAgo: 0.2, ...over });

  test("no other production mutation since the rollout => the check passes", () => {
    const v = post([
      // Completed before this run's deploy-backend finished (0.5h ago).
      F.mutatorRun(".github/workflows/rollback.yml", { displayTitle: "Rollback production — web none, backend all", jobs: [job("rollback", { completedHoursAgo: 3, startedHoursAgo: 3.1 })] }),
      // A staging rollback is not a production mutation.
      F.mutatorRun(".github/workflows/rollback.yml", { displayTitle: "Rollback staging — web both, backend all", jobs: [job("rollback")] }),
      // A migrations run whose production job was skipped (staging dispatch).
      F.mutatorRun(".github/workflows/migrations.yml", { jobs: [job("migrate-production / migrate", { conclusion: "skipped" })] }),
      // This very run.
      F.mutatorRun(".github/workflows/deploy-production.yml", { id: F.CURRENT_RUN.id, status: "in_progress", jobs: [job("deploy-backend / deploy")] }),
    ]);
    assert.equal(v.decision, DECISION.ROLLOUT_VERIFIED, JSON.stringify(v.reasons, null, 2));
    assert.equal(v.evidence.find((e) => e.id === "production-quiescence").status, "PASS");
  });

  test("a production rollback, another promotion or a production migration after the rollout HOLDs", () => {
    for (const run of [
      F.mutatorRun(".github/workflows/rollback.yml", { displayTitle: "Rollback production — web none, backend all", jobs: [job("rollback")] }),
      F.mutatorRun(".github/workflows/rollback.yml", { displayTitle: "Rollback", jobs: [job("rollback", { conclusion: "failure" })] }), // legacy title: fail closed
      F.mutatorRun(".github/workflows/rollback.yml", { displayTitle: "Rollback production — web none, backend all", status: "queued", jobs: [] }),
      F.mutatorRun(".github/workflows/deploy-production.yml", { jobs: [job("deploy-backend / deploy")] }),
      F.mutatorRun(".github/workflows/deploy-production.yml", { status: "waiting", jobs: [job("publish-scorecard-secret", { status: "waiting", conclusion: null, completedHoursAgo: 0 })] }),
      F.mutatorRun(".github/workflows/migrations.yml", { jobs: [job("migrate-production / migrate")] }),
    ]) {
      const v = post([run]);
      has(v, "production-quiescence:production-changed-after-rollout");
      assert.equal(v.decision, DECISION.HOLD);
    }
  });

  test("an unobservable mutator history never passes", () => {
    const snap = F.completeSnapshot("post-rollout");
    snap.quiescence = { runs: [], errors: ["GitHub API 503 for /repos/x/actions/workflows/302713691/runs"] };
    has(evaluate({ phase: "post-rollout", context: preMutationContext(), snapshot: snap }), "production-quiescence:evidence-unobservable");
    delete snap.quiescence;
    has(evaluate({ phase: "post-rollout", context: preMutationContext(), snapshot: snap }), "production-quiescence:evidence-unobservable");
    const partial = F.mutatorRun(".github/workflows/deploy-production.yml", { jobs: [] });
    partial.jobsComplete = false;
    has(post([partial]), "production-quiescence:evidence-unobservable");
  });

  // Review r2 minor (probe P5): the nightly migration cycle (real run
  // 35822511972: event schedule, title "Database Migrations", its skipped
  // reusable call listed as plain "migrate-production") and staging
  // dispatches cannot touch production, yet HOLD-ed every post-rollout verdict
  // evaluated while they ran.
  const MIG = ".github/workflows/migrations.yml";
  test("runs that cannot touch production never HOLD: the nightly cycle (real job shape) and staging dispatches", () => {
    const nightly = F.mutatorRun(MIG, {
      id: 35822511972,
      status: "in_progress",
      displayTitle: "Database Migrations",
      jobs: [job("migration-cycle", { status: "in_progress" }), job("plan", { conclusion: "skipped" }), job("migrate-production", { conclusion: "skipped" }), job("migrate-staging", { conclusion: "skipped" })],
    });
    nightly.event = "schedule";
    const stagingDispatch = F.mutatorRun(MIG, { status: "in_progress", displayTitle: "Database Migrations staging — migrate", jobs: [job("plan", { status: "in_progress" })] });
    const titledNightly = F.mutatorRun(MIG, { status: "in_progress", displayTitle: "Database Migrations schedule — migration cycle", jobs: [] });
    const finishedStaging = F.mutatorRun(MIG, { displayTitle: "Database Migrations", jobs: [job("migrate-staging / migrate"), job("migrate-production", { conclusion: "skipped" })] });
    const v = post([nightly, stagingDispatch, titledNightly, finishedStaging]);
    assert.equal(v.decision, DECISION.ROLLOUT_VERIFIED, JSON.stringify(v.reasons, null, 2));
    assert.equal(v.evidence.find((e) => e.id === "production-quiescence").status, "PASS");
  });

  test("...while a production migration, an untitled run with nothing scheduled, or a pending/ran migrate-production call HOLD", () => {
    for (const run of [
      F.mutatorRun(MIG, { status: "in_progress", displayTitle: "Database Migrations production — migrate", jobs: [job("plan", { status: "in_progress" })] }),
      F.mutatorRun(MIG, { status: "in_progress", displayTitle: "Database Migrations", jobs: [] }), // legacy title: fail closed
      F.mutatorRun(MIG, { status: "waiting", displayTitle: "Database Migrations production — migrate", jobs: [job("migrate-production", { status: "waiting" })] }),
      F.mutatorRun(MIG, { displayTitle: "Database Migrations production — migrate", jobs: [job("migrate-production", { conclusion: "failure" })] }),
      F.mutatorRun(MIG, { displayTitle: "Database Migrations", jobs: [job("migrate-production / migrate")] }),
    ]) {
      const v = post([run]);
      has(v, "production-quiescence:production-changed-after-rollout");
      assert.equal(v.decision, DECISION.HOLD, run.displayTitle);
    }
  });

  test("the policy watches every production mutator named for quiescence", () => {
    assert.deepEqual(Q().workflows.map((w) => w.workflowPath).sort(), [".github/workflows/deploy-production.yml", ".github/workflows/migrations.yml", ".github/workflows/rollback.yml"]);
  });

  // g2 followup: a drill that changes what production SERVES (the model-rollback
  // drill) must be watched before it may target production, but a workflow has
  // no numeric id until it is on the default branch. A watch entry may name it
  // by FILE (no workflowId); every run of that path counts, whatever its id.
  const DRILL = ".github/workflows/ops-drill-model-rollback.yml";
  const drillWatch = { workflowPath: DRILL, mutationJobs: ["rollback"], nonProductionTitle: "^Ops drill model-rollback staging " };
  const watchedPolicy = () => {
    const p = F.policy();
    p.postRolloutQuiescence.workflows.push(structuredClone(drillWatch));
    return p;
  };
  const drillRun = (displayTitle, over = {}) => ({ ...F.mutatorRun(".github/workflows/rollback.yml", { displayTitle, jobs: [job("rollback")], ...over }), workflowId: 987654321, path: DRILL });
  const quietUnder = (policy, runs) =>
    evaluateCandidate({
      policy,
      policySha256: F.POLICY_SHA,
      phase: "post-rollout",
      candidate: F.candidate(),
      scope: F.fullScope(),
      snapshot: F.completeSnapshot("post-rollout", { quiescenceRuns: runs }),
      context: { dbCertification: F.DB_CERT, dbCertificationFloor: F.DB_CERT, ...preMutationContext() },
      currentRun: F.CURRENT_RUN,
      evaluator: F.evaluatorFor("post-rollout", F.CURRENT_RUN.id),
      now: F.NOW,
    }).evidence.find((e) => e.id === "production-quiescence");

  test("a mutator watched by FILE NAME (no numeric id yet) is a valid watch; a malformed id or path is still refused", () => {
    assert.deepEqual(validatePolicy(watchedPolicy()), [], "a watch entry without workflowId is valid");
    for (const bad of [{ ...drillWatch, workflowId: 0 }, { ...drillWatch, workflowId: "ops-drill-model-rollback.yml" }, { ...drillWatch, workflowPath: "ops-drill-model-rollback.yml" }]) {
      const p = F.policy();
      p.postRolloutQuiescence.workflows.push(bad);
      assert.match(validatePolicy(p).join("\n"), /postRolloutQuiescence\.workflows\[\] need workflowPath \+ numeric workflowId/, JSON.stringify(bad));
    }
    const p = F.policy();
    p.releaseCurrency.workflows.push(structuredClone(drillWatch));
    assert.deepEqual(validatePolicy(p), [], "release currency accepts the same watch form");
  });

  test("a production drill run after the rollout HOLDs under a file-name watch, whatever its workflow id; a staging drill run does not", () => {
    for (const run of [drillRun("Ops drill model-rollback production — " + "a".repeat(40) + ": aivo-tutor"), drillRun("Ops drill model-rollback production — x", { status: "waiting", jobs: [job("rollback", { status: "waiting", conclusion: null, completedHoursAgo: 0 })] }), drillRun(null)]) {
      const q = quietUnder(watchedPolicy(), [run]);
      assert.equal(q.status, "HOLD", String(run.displayTitle));
      assert.ok(q.reasons.some((r) => r.code === "production-changed-after-rollout"), JSON.stringify(q.reasons));
    }
    const staging = quietUnder(watchedPolicy(), [drillRun("Ops drill model-rollback staging — " + "a".repeat(40) + ": aivo-tutor")]);
    assert.equal(staging.status, "PASS", JSON.stringify(staging.reasons));
    // Unwatched (the committed policy today) the same run is not judged at all.
    assert.equal(quietUnder(F.policy(), [drillRun("Ops drill model-rollback production — x")]).status, "PASS");
    // An id-pinned watch still matches only its own id (a re-created workflow is another workflow).
    const pinned = F.policy();
    pinned.postRolloutQuiescence.workflows.push({ ...drillWatch, workflowId: 111 });
    assert.equal(quietUnder(pinned, [drillRun("Ops drill model-rollback production — x")]).status, "PASS");
    assert.equal(quietUnder(pinned, [{ ...drillRun("Ops drill model-rollback production — x"), workflowId: 111 }]).status, "HOLD");
  });
});

describe("gates beyond promotion: production migration, mobile OTA, rollback target", () => {
  test("production-migration: the migrated commit's CI + P07 + Security + staging must be green; no manifest needed", () => {
    const cand = { sha: F.SHA, images: [] };
    let v = evaluate({ phase: "production-migration", cand, snapshot: F.completeSnapshot("production-migration", { cand: F.candidate() }) });
    assert.equal(v.decision, DECISION.PHASE_PASS, JSON.stringify(v.reasons, null, 2));
    v = evaluate({ phase: "production-migration", cand, snapshot: F.completeSnapshot("production-migration", { mutate: mutateEvidence("ci", (runs) => { runs[0].conclusion = "failure"; setJob(runs[0], "migration-cycle / migration-cycle", { conclusion: "failure" }); return runs; }) }) });
    has(v, "ci:run-failed");
    v = evaluate({ phase: "production-migration", cand, snapshot: F.completeSnapshot("production-migration", { mutate: mutateEvidence("db-certification", () => []) }) });
    has(v, "db-certification:evidence-missing");
    v = evaluate({ phase: "production-migration", cand, snapshot: F.completeSnapshot("production-migration", { mutate: mutateEvidence("staging", () => []) }) });
    has(v, "staging:evidence-missing");
  });

  test("mobile-ota: needs a verified production release of the exact commit AND its device certification", () => {
    const cand = { sha: F.SHA, images: [] };
    let v = evaluate({ phase: "mobile-ota", cand });
    assert.equal(v.decision, DECISION.PHASE_PASS, JSON.stringify(v.reasons, null, 2));
    assert.equal(v.environment, "mobile-production");
    v = evaluate({ phase: "mobile-ota", cand, snapshot: F.completeSnapshot("mobile-ota", { mutate: mutateEvidence("mobile-device-certification", (runs) => { runs[0].conclusion = "failure"; setJob(runs[0], "mobile-e2e-verdict", { conclusion: "failure" }); return runs; }) }) });
    has(v, "mobile-device-certification:run-failed");
    v = evaluate({ phase: "mobile-ota", cand, snapshot: F.completeSnapshot("mobile-ota", { mutate: mutateEvidence("production-release", () => []) }) });
    has(v, "production-release:evidence-missing");
    v = evaluate({ phase: "mobile-ota", cand, snapshot: F.completeSnapshot("mobile-ota", { mutate: mutateEvidence("ci", (runs) => { runs[0].conclusion = "failure"; return runs; }) }) });
    has(v, "ci:run-failed");
  });

  const rollback = (mutate, { cand = F.candidate(), context = {} } = {}) =>
    evaluate({ phase: "rollback-target", cand, context, snapshot: F.completeSnapshot("rollback-target", { cand, mutate: mutate ? mutateEvidence("production-release", mutate) : null }) });

  test("rollback-target: a manifest production released with a GO (byte-identical) may be re-pinned", () => {
    const v = rollback();
    assert.equal(v.decision, DECISION.PHASE_PASS, JSON.stringify(v.reasons, null, 2));
    assert.deepEqual(requiredEvidence(F.policy(), "rollback-target").map((e) => e.id), ["production-release"], "rollback never re-checks current CI (it must work while evidence is red)");
  });

  test("rollback-target: an unreleased build, a HOLD installation, another manifest, a foreign or forged verdict all HOLD", () => {
    // Never installed by deploy-production (no post-rollout verdict names it).
    has(rollback(() => []), "production-release:evidence-missing");
    // The run's verdict names another commit => identity mismatch => missing.
    has(rollback((runs) => { runs[0].artifacts[0].content = F.releaseVerdict({ runId: runs[0].id, sha: F.OTHER_SHA }); return runs; }), "production-release:identity-sha-mismatch");
    // The newest installation of this commit ended HOLD.
    has(rollback((runs) => { runs[0].artifacts[0].content = F.releaseVerdict({ runId: runs[0].id, decision: DECISION.HOLD }); return runs; }), "production-release:artifact-content-invalid");
    // A release verdict claiming a retired GO name (single GO authority) is never a release record.
    for (const retired of RETIRED_GO_DECISIONS) {
      const v = rollback((runs) => { runs[0].artifacts[0].content = F.releaseVerdict({ runId: runs[0].id, decision: retired }); return runs; });
      has(v, "production-release:artifact-content-invalid");
      assert.match(JSON.stringify(v.reasons), /a retired decision — a candidate-evidence verdict never issues a production GO/);
    }
    // The re-pinned manifest is not the one production released.
    has(rollback((runs) => { runs[0].artifacts[0].content = F.releaseVerdict({ runId: runs[0].id, manifestSha: "f".repeat(64) }); return runs; }), "production-release:manifest-digest-mismatch");
    // A verdict that names another evaluating run (copied into this run's artifact).
    has(rollback((runs) => { runs[0].artifacts[0].content = F.releaseVerdict({ runId: 12345 }); return runs; }), "production-release:identity-run-mismatch");
    // An offline reproduction is never a release record.
    has(rollback((runs) => { runs[0].artifacts[0].content = F.releaseVerdict({ runId: runs[0].id, evaluator: { ...F.evaluatorFor("post-rollout", runs[0].id), mode: "offline-snapshot" } }); return runs; }), "production-release:evaluator-untrusted");
    // Edited after sealing.
    has(rollback((runs) => { runs[0].artifacts[0].content = { ...F.releaseVerdict({ runId: runs[0].id }), decision: DECISION.ROLLOUT_VERIFIED, scope: { mode: "emergency-partial", notApplicable: [], waivers: [] } }; return runs; }), "production-release:artifact-content-invalid");
    // With the signing key configured, an unsigned release verdict is refused.
    has(rollback(null, { context: { hmacKey: F.HMAC_KEY } }), "production-release:artifact-content-invalid");
    // The deploy-production run itself failed (release-metadata never recorded it).
    has(rollback((runs) => { runs[0].conclusion = "failure"; setJob(runs[0], "release-metadata", { conclusion: "failure" }); return runs; }), "production-release:run-failed");
    // Older than the 90-day artifact retention window.
    has(evaluate({ phase: "rollback-target", now: F.NOW + 2200 * 3_600_000, snapshot: F.completeSnapshot("rollback-target") }), "production-release:evidence-stale");
    // No manifest to compare: refused.
    has(evaluate({ phase: "rollback-target", cand: { sha: F.SHA, images: [] }, snapshot: F.completeSnapshot("rollback-target") }), "candidate:manifest-missing");
  });

  test("rollback-target: signed release verdicts verify when the key is configured", () => {
    const v = rollback((runs) => { runs[0].artifacts[0].content = F.releaseVerdict({ runId: runs[0].id, hmacKey: F.HMAC_KEY }); return runs; }, { context: { hmacKey: F.HMAC_KEY } });
    assert.equal(v.decision, DECISION.PHASE_PASS, JSON.stringify(v.reasons, null, 2));
  });
});

describe("scope: explicit, justified, never a full GO when partial", () => {
  const mobileNA = () => F.fullScope({ notApplicable: [{ component: "mobile", justification: "web/backend-only emergency: no store release in this promotion", source: "dispatch" }] });

  test("an emergency partial (justified mobile N/A) yields ROLLOUT_VERIFIED_PARTIAL and NEVER ROLLOUT_VERIFIED", () => {
    const scope = mobileNA();
    assert.equal(scope.mode, "emergency-partial");
    assert.deepEqual(scope.problems, []);
    const v = evaluate({ phase: "post-rollout", scope, context: preMutationContext({ scope }), snapshot: F.completeSnapshot("post-rollout", { skip: scopeSkips(scope) }) });
    assert.equal(v.decision, DECISION.ROLLOUT_VERIFIED_PARTIAL, JSON.stringify(v.reasons, null, 2));
    for (const e of v.evidence.filter((x) => x.component === "mobile")) assert.equal(e.status, "NOT_APPLICABLE");
    // Even with every mobile artifact present, partial stays partial.
    const all = evaluate({ phase: "post-rollout", scope, context: preMutationContext({ scope }) });
    assert.equal(all.decision, DECISION.ROLLOUT_VERIFIED_PARTIAL);
    // A forged verdict claiming FULL on a partial scope is rejected by consumers.
    assert.ok(checkVerdictExpectations({ ...all, decision: DECISION.ROLLOUT_VERIFIED }, {}).some((p) => /non-full scope/.test(p)));
  });

  test("existing-gate waivers (restore drill, governance, Clerk) cap the decision at partial", () => {
    const scope = F.fullScope({ waivers: [{ gate: "restore-drill", justification: "bootstrap: first drill receipt not yet published" }] });
    assert.equal(scope.mode, "emergency-partial");
    const v = evaluate({ phase: "post-rollout", scope, context: preMutationContext({ scope }) });
    assert.equal(v.decision, DECISION.ROLLOUT_VERIFIED_PARTIAL);
  });

  test("invalid scopes HOLD: full with exclusions, non-waivable N/A, no justification, unknown gate, expired approval, empty partial", () => {
    const p = F.policy();
    const bad = [
      resolveScope({ policy: p, requestedMode: "full", notApplicable: [{ component: "mobile", justification: "no store release this time around" }] }),
      resolveScope({ policy: p, notApplicable: [{ component: "ci", justification: "CI is flaky today, ship anyway please" }] }),
      resolveScope({ policy: p, notApplicable: [{ component: "model", justification: "  " }] }),
      resolveScope({ policy: p, waivers: [{ gate: "security", justification: "we accept the risk of shipping" }] }),
      resolveScope({ policy: p, now: F.NOW, scopeFile: { schema: "aivo.production-release-scope/v1", notApplicable: { model: { justification: "stock-only release, no model traffic", ticket: "OPS-1", expires: "2026-09-01" } } } }),
      resolveScope({ policy: p, requestedMode: "emergency-partial" }),
    ];
    for (const scope of bad) {
      assert.ok(scope.problems.length > 0, JSON.stringify(scope));
      const v = evaluate({ scope });
      assert.equal(v.decision, DECISION.HOLD);
      has(v, "scope:scope-invalid");
    }
  });

  test("a committed, unexpired scope-file N/A is honoured and recorded", () => {
    const scope = resolveScope({ policy: F.policy(), now: F.NOW, scopeFile: { schema: "aivo.production-release-scope/v1", notApplicable: { model: { justification: "stock-only release; no model-plane change or traffic", ticket: "OPS-42", expires: "2026-10-01" } } } });
    assert.deepEqual(scope.problems, []);
    assert.equal(scope.notApplicable[0].ticket, "OPS-42");
    const v = evaluate({ scope, snapshot: F.completeSnapshot("pre-mutation", { skip: scopeSkips(scope) }) });
    assert.equal(v.decision, DECISION.PHASE_PASS, JSON.stringify(v.reasons));
  });

  test("the committed default scope is FULL", () => {
    const scopeFile = JSON.parse(readFileSync(join(F.REPO_ROOT, "scripts", "ci", "production-release-scope.json"), "utf8"));
    const scope = resolveScope({ policy: F.policy(), scopeFile, now: F.NOW });
    assert.equal(scope.mode, "full");
    assert.deepEqual(scope.problems, []);
  });
});

// ── post-rollout ─────────────────────────────────────────────────────────────

describe("post-rollout: controlled installation before any GO", () => {
  test("a HELD (not installed) component blocks FULL GO; only a justified N/A scope accepts it", () => {
    const heldSnapshot = (held, scope = F.fullScope()) => F.completeSnapshot("post-rollout", {
      skip: scopeSkips(scope),
      mutate: mutateEvidence("production-rollout", (runs) => { runs[0].artifacts[0].content = F.deployReport({ held }); return runs; }),
    });
    let v = evaluate({ phase: "post-rollout", context: preMutationContext(), snapshot: heldSnapshot(["model-serving-svc"]) });
    has(v, "production-rollout:component-held");
    const modelNA = F.fullScope({ notApplicable: [{ component: "model", justification: "model plane not installed in production yet; traffic stays closed" }] });
    v = evaluate({ phase: "post-rollout", scope: modelNA, context: preMutationContext({ scope: modelNA }), snapshot: heldSnapshot(["model-serving-svc"], modelNA) });
    assert.equal(v.decision, DECISION.ROLLOUT_VERIFIED_PARTIAL, JSON.stringify(v.reasons, null, 2));
    v = evaluate({ phase: "post-rollout", scope: modelNA, context: preMutationContext({ scope: modelNA }), snapshot: heldSnapshot(["identity-svc"], modelNA) });
    has(v, "production-rollout:component-held");
  });

  test("a failed rollout job / failed deploy report / other run's rollout HOLDs", () => {
    let v = evaluate({ phase: "post-rollout", context: preMutationContext(), snapshot: F.completeSnapshot("post-rollout", { mutate: mutateEvidence("production-rollout", (runs) => { setJob(runs[0], "smoke-backend / smoke", { conclusion: "failure" }); return runs; }) }) });
    has(v, "production-rollout:job-failed");
    for (const report of [F.deployReport({ ok: false }), F.deployReport({ dryRun: true })]) {
      v = evaluate({ phase: "post-rollout", context: preMutationContext(), snapshot: F.completeSnapshot("post-rollout", { mutate: mutateEvidence("production-rollout", (runs) => { runs[0].artifacts[0].content = report; return runs; }) }) });
      has(v, "production-rollout:artifact-content-invalid");
    }
    v = evaluate({ phase: "post-rollout", context: preMutationContext(), snapshot: F.completeSnapshot("post-rollout", { mutate: mutateEvidence("production-rollout", (runs) => { runs[0].artifacts[0].content = F.deployReport({ manifestSha: "f".repeat(64) }); return runs; }) }) });
    has(v, "production-rollout:manifest-digest-mismatch");
    v = evaluate({ phase: "post-rollout", context: preMutationContext(), currentRun: { id: 42, attempt: 1 } });
    has(v, "production-rollout:identity-run-mismatch");
  });

  test("the pre-mutation verdict must be THIS run's, untampered, PHASE_PASS, same manifest/scope/policy", () => {
    const post = (context) => evaluate({ phase: "post-rollout", context });
    has(post(preMutationContext({ runId: 12345 })), "pre-mutation-verdict:pre-mutation-verdict-mismatch");
    has(post(preMutationContext({ mutate: (v) => { v.decision = DECISION.PHASE_PASS; v.candidate.sha = F.OTHER_SHA; return v; } })), "pre-mutation-verdict:pre-mutation-verdict-invalid");
    has(post(preMutationContext({ mutate: (v) => sealVerdict({ ...v, decision: DECISION.HOLD }, { hmacKey: F.HMAC_KEY }) })), "pre-mutation-verdict:pre-mutation-verdict-invalid");
    has(post(preMutationContext({ mutate: (v) => sealVerdict({ ...v, policy: { ...v.policy, sha256: "0".repeat(64) } }, { hmacKey: F.HMAC_KEY }) })), "pre-mutation-verdict:pre-mutation-verdict-mismatch");
    // Same run id, but an offline reproduction / another workflow as evaluator.
    for (const evaluator of [{ ...F.evaluatorFor("pre-mutation"), mode: "offline-snapshot" }, { ...F.evaluatorFor("pre-mutation"), workflowRef: `${F.REPO}/.github/workflows/ci.yml@refs/heads/main` }]) {
      has(post(preMutationContext({ mutate: (v) => sealVerdict({ ...v, evaluator }, { hmacKey: F.HMAC_KEY }) })), "pre-mutation-verdict:pre-mutation-verdict-invalid");
    }
  });
});

// ── tamper evidence ──────────────────────────────────────────────────────────

describe("tamper evidence", () => {
  test("canonical JSON is key-order independent", () => {
    assert.equal(canonicalJson({ b: 1, a: [2, { d: null, c: "x" }] }), canonicalJson({ a: [2, { c: "x", d: null }], b: 1 }));
    assert.throws(() => canonicalJson({ a: Number.NaN }));
  });

  test("a sealed verdict verifies; any edit, re-hash without the key, stripped or missing signature fails", () => {
    const sealed = sealVerdict(evaluate(), { hmacKey: F.HMAC_KEY });
    assert.deepEqual(verifyVerdictIntegrity(sealed, { hmacKey: F.HMAC_KEY, requireSignature: true }).errors, []);
    const edited = { ...sealed, decision: DECISION.ROLLOUT_VERIFIED };
    assert.match(verifyVerdictIntegrity(edited, { hmacKey: F.HMAC_KEY }).errors.join(), /altered after sealing/);
    const rehashed = sealVerdict({ ...sealed, decision: DECISION.ROLLOUT_VERIFIED }); // attacker without the key
    assert.match(verifyVerdictIntegrity(rehashed, { hmacKey: F.HMAC_KEY }).errors.join(), /no HMAC/);
    const forgedSig = { ...rehashed, integrity: { ...rehashed.integrity, hmac: { algorithm: "hmac-sha256", value: "a".repeat(64) } } };
    assert.match(verifyVerdictIntegrity(forgedSig, { hmacKey: F.HMAC_KEY }).errors.join(), /does not verify/);
    assert.match(verifyVerdictIntegrity(sealed, { requireSignature: true }).errors.join(), /require-signature/);
    const unsealed = { ...sealed };
    delete unsealed.integrity;
    assert.equal(verifyVerdictIntegrity(unsealed).ok, false);
    // Hash-only verification without a key still catches edits.
    assert.equal(verifyVerdictIntegrity(edited).ok, false);
    assert.equal(verifyVerdictIntegrity(sealed).ok, true);
  });

  test("the operator markdown renders the canonical verdict (decision, reasons, evidence ids)", () => {
    const v = sealVerdict(evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("security", (runs) => { runs[0].conclusion = "failure"; return runs; }) }) }));
    const md = renderVerdictMarkdown(v, { integrity: verifyVerdictIntegrity(v) });
    assert.match(md, /\*\*HOLD\*\*/);
    assert.match(md, /\| security \| HOLD \|/);
    assert.match(md, /run-failed/);
    assert.match(md, /integrity: verified/);
  });
});

// ── operator surfaces consume the SAME verdict ───────────────────────────────

describe("operator surfaces consume the canonical verdict (never re-derive)", () => {
  const fullGo = () => sealVerdict(evaluate({ phase: "post-rollout", context: preMutationContext() }), { hmacKey: F.HMAC_KEY });

  test("the rollout verification section (never the production GO): absent/unreadable/tampered/foreign/unproven => HOLD; valid with provenance => verbatim", () => {
    const P = F.policy();
    assert.equal(productionDecisionSection({}).decision, DECISION.HOLD);
    assert.match(productionDecisionSection({}).markdown, /HOLD — not established/);
    assert.equal(productionDecisionSection({ source: "x.json", readError: "ENOENT" }).decision, DECISION.HOLD);
    const good = fullGo();
    const ok = productionDecisionSection({ source: "post.json", verdict: good, expectSha: F.SHA, hmacKey: F.HMAC_KEY, policy: P, policySha256: F.POLICY_SHA });
    assert.equal(ok.decision, DECISION.ROLLOUT_VERIFIED);
    assert.match(ok.markdown, /Rollout verification: ROLLOUT_VERIFIED\*\* \(post-rollout\)/);
    assert.match(ok.markdown, /provenance: HMAC verified/);
    assert.match(ok.markdown, /verify-candidate-evidence\.mjs verify --run/);
    const tampered = productionDecisionSection({ source: "post.json", verdict: { ...good, scope: { ...good.scope, mode: "full" }, decision: DECISION.ROLLOUT_VERIFIED, generatedAt: "2020-01-01T00:00:00.000Z" }, hmacKey: F.HMAC_KEY, policy: P, policySha256: F.POLICY_SHA });
    assert.equal(tampered.decision, DECISION.HOLD);
    assert.match(tampered.markdown, /INVALID/);
    assert.equal(productionDecisionSection({ source: "post.json", verdict: good, expectSha: F.OTHER_SHA, hmacKey: F.HMAC_KEY, policy: P, policySha256: F.POLICY_SHA }).decision, DECISION.HOLD);
    assert.equal(productionDecisionSection({ source: "post.json", verdict: good, expectSha: F.SHA.slice(0, 12), hmacKey: F.HMAC_KEY, policy: P, policySha256: F.POLICY_SHA }).decision, DECISION.ROLLOUT_VERIFIED, "a short snapshot id binds by prefix");
    // A HOLD verdict stays HOLD on every surface.
    const hold = sealVerdict(evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("ci", (runs) => { runs[0].conclusion = "failure"; return runs; }) }) }));
    assert.equal(assessVerdictForSurface(hold, { policy: P, policySha256: F.POLICY_SHA }).decision, DECISION.HOLD);
  });

  // Single GO authority: exactly one artifact — the P11 production
  // certificate — can claim a production GO. The P01 verdict verifies the
  // rollout; nothing it emits or any surface renders from it reads as a GO.
  test("single GO authority: no P01 decision is a GO; a verified rollout is never rendered as one; retired GO names are refused", () => {
    const P = F.policy();
    assert.deepEqual(Object.values(DECISION).sort(), ["HOLD", "PHASE_PASS", "ROLLOUT_VERIFIED", "ROLLOUT_VERIFIED_PARTIAL"]);
    for (const d of Object.values(DECISION)) assert.doesNotMatch(d, /GO\b/, `${d} must not read as a GO`);
    assert.deepEqual([...ROLLOUT_VERIFIED_DECISIONS].sort(), ["ROLLOUT_VERIFIED", "ROLLOUT_VERIFIED_PARTIAL"]);
    const good = fullGo();
    assert.equal(good.decision, DECISION.ROLLOUT_VERIFIED);
    const section = productionDecisionSection({ source: "post.json", verdict: good, expectSha: F.SHA, hmacKey: F.HMAC_KEY, policy: P, policySha256: F.POLICY_SHA });
    assert.ok(section.markdown.includes(GO_AUTHORITY_NOTE), "the section says the GO is the certificate's");
    assert.ok(section.markdown.startsWith(`## ${ROLLOUT_SECTION_HEADING}`));
    assert.doesNotMatch(section.markdown, /Production decision|production GO: (FULL|PARTIAL)|FULL_PRODUCTION_GO|PARTIAL_SCOPED_GO/);
    assert.match(section.markdown, /--expect-decision ROLLOUT_VERIFIED,ROLLOUT_VERIFIED_PARTIAL/);
    // A verdict claiming a retired GO name — even correctly re-sealed with the key — is refused everywhere.
    for (const retired of RETIRED_GO_DECISIONS) {
      const forged = sealVerdict({ ...good, decision: retired }, { hmacKey: F.HMAC_KEY });
      assert.match(checkVerdictExpectations(forged, {}).join("\n"), /is retired — a candidate-evidence verdict never issues a production GO/);
      const a = assessVerdictForSurface(forged, { expectSha: F.SHA, hmacKey: F.HMAC_KEY, policy: P, policySha256: F.POLICY_SHA });
      assert.equal(a.decision, DECISION.HOLD, retired);
      assert.equal(productionDecisionSection({ source: "forged.json", verdict: forged, expectSha: F.SHA, hmacKey: F.HMAC_KEY, policy: P, policySha256: F.POLICY_SHA }).decision, DECISION.HOLD);
    }
    // No workflow and no release/CI script (tests aside) emits or accepts a
    // retired GO name; the core only lists them to refuse them.
    const retiredRe = /FULL_PRODUCTION_GO|PARTIAL_SCOPED_GO/;
    const offenders = [];
    for (const dir of [".github/workflows", "scripts/ci", "scripts/release"]) {
      for (const f of readdirSync(join(F.REPO_ROOT, dir))) {
        if (!/\.(ya?ml|mjs|json)$/.test(f)) continue;
        const lines = readFileSync(join(F.REPO_ROOT, dir, f), "utf8").split("\n");
        lines.forEach((l, i) => {
          if (retiredRe.test(l) && !(dir === "scripts/ci" && f === "candidate-evidence-core.mjs" && /^export const RETIRED_GO_DECISIONS = /.test(l))) offenders.push(`${dir}/${f}:${i + 1}`);
        });
      }
    }
    assert.deepEqual(offenders, [], "a retired GO decision name is still produced or accepted");
  });

  test("a sha256 seal alone never shows a GO: provenance needs a verified HMAC or the run's own artifact (API)", () => {
    const P = F.policy();
    const good = fullGo();
    // Genuine verdict, no key, no run provenance => HOLD (self-consistency only).
    const noKey = assessVerdictForSurface(good, { expectSha: F.SHA, policy: P, policySha256: F.POLICY_SHA });
    assert.equal(noKey.decision, DECISION.HOLD);
    assert.match(noKey.problems.join("\n"), /provenance not established/);
    // The same bytes read from the trusted run's artifact through the API.
    const viaRun = productionDecisionSection({ source: "workflow run 900000001", verdict: good, expectSha: F.SHA, policy: P, policySha256: F.POLICY_SHA, provenance: { ok: true, problems: [], runId: F.CURRENT_RUN.id } });
    assert.equal(viaRun.decision, DECISION.ROLLOUT_VERIFIED);
    assert.match(viaRun.markdown, /workflow run 900000001 artifact \(API\)/);
    // A failed run-provenance check is never overruled by the verdict itself.
    const badRun = assessVerdictForSurface(good, { policy: P, policySha256: F.POLICY_SHA, provenance: { ok: false, problems: ["run 1 is .github/workflows/ci.yml"] } });
    assert.equal(badRun.decision, DECISION.HOLD);
    // The offline forgery: a hand-written snapshot evaluated offline yields a
    // verdict whose evaluator says so — refused everywhere, even if someone
    // re-seals it with the key.
    const offline = sealVerdict({ ...structuredClone(good), evaluator: { mode: "offline-snapshot", repository: null, workflowRef: null, runId: null } }, { hmacKey: F.HMAC_KEY });
    const a = assessVerdictForSurface(offline, { hmacKey: F.HMAC_KEY, policy: P, policySha256: F.POLICY_SHA });
    assert.equal(a.decision, DECISION.HOLD);
    assert.match(a.problems.join("\n"), /offline-snapshot/);
    // An online evaluation from a non-trusted ref / workflow / repository.
    for (const evaluator of [
      F.evaluatorFor("post-rollout", F.CURRENT_RUN.id, { ref: "refs/heads/feature/x" }),
      { ...F.evaluatorFor("post-rollout"), workflowRef: `${F.REPO}/.github/workflows/ci.yml@refs/heads/main` },
      { ...F.evaluatorFor("post-rollout"), repository: "someone/fork" },
      F.evaluatorFor("post-rollout", F.CURRENT_RUN.id, { mode: "online-local" }),
    ]) {
      const v = sealVerdict({ ...structuredClone(good), evaluator }, { hmacKey: F.HMAC_KEY });
      assert.equal(assessVerdictForSurface(v, { hmacKey: F.HMAC_KEY, policy: P, policySha256: F.POLICY_SHA }).decision, DECISION.HOLD, JSON.stringify(evaluator));
    }
    // Without a policy there is nothing to check the evaluator against.
    assert.equal(assessVerdictForSurface(good, { hmacKey: F.HMAC_KEY }).decision, DECISION.HOLD);
  });

  test("generate-operational-readiness-report renders the verdict's decision (and HOLD when tampered)", () => {
    const dir = mkdtempSync(join(tmpdir(), "p01-ops-report-"));
    try {
      const verdictFile = join(dir, "post-rollout-verdict.json");
      const good = fullGo();
      writeFileSync(verdictFile, JSON.stringify(good, null, 2));
      const out = relative(F.REPO_ROOT, join(dir, "report.md"));
      const gen = (env) => spawnSync(process.execPath, [join(F.REPO_ROOT, "scripts", "ci", "generate-operational-readiness-report.mjs"), "--sha", F.SHA, "--out", out], { encoding: "utf8", cwd: F.REPO_ROOT, env: { PATH: process.env.PATH, ...env } });
      let r = gen({ CANDIDATE_EVIDENCE_VERDICT: verdictFile, CANDIDATE_EVIDENCE_HMAC_KEY: F.HMAC_KEY });
      assert.equal(r.status, 0, r.stderr);
      let md = readFileSync(join(dir, "report.md"), "utf8");
      assert.match(md, /Rollout verification: ROLLOUT_VERIFIED/);
      assert.match(md, /\| production-rollout \| PASS \|/);
      // Single GO authority: a verified rollout is not a GO — without the P11
      // certificate the report's production GO decision is HOLD.
      assert.match(md, /Production GO decision: HOLD — no production certificate/);
      assert.ok(md.indexOf("Production GO decision") < md.indexOf("Rollout verification"), "the GO decision (P11) leads, the rollout verification follows");
      assert.doesNotMatch(md, /Production GO decision: ROLLOUT_VERIFIED|FULL_PRODUCTION_GO|PARTIAL_SCOPED_GO/);
      // The dated certificate (HOLD; older requirements) never turns the report into a GO.
      r = gen({ CANDIDATE_EVIDENCE_VERDICT: verdictFile, CANDIDATE_EVIDENCE_HMAC_KEY: F.HMAC_KEY, PRODUCTION_CERTIFICATE: join(F.REPO_ROOT, "docs", "release", "PRODUCTION_CERTIFICATE_2026-09-23.json") });
      assert.equal(r.status, 0, r.stderr);
      md = readFileSync(join(dir, "report.md"), "utf8");
      assert.match(md, /Production GO decision: HOLD\*\*/);
      writeFileSync(verdictFile, JSON.stringify({ ...good, decision: DECISION.ROLLOUT_VERIFIED, reasons: [], candidate: { ...good.candidate, sha: F.OTHER_SHA } }));
      r = gen({ CANDIDATE_EVIDENCE_VERDICT: verdictFile });
      md = readFileSync(join(dir, "report.md"), "utf8");
      assert.match(md, /Rollout verification: HOLD\*\* — verdict INVALID/);
      r = gen({});
      md = readFileSync(join(dir, "report.md"), "utf8");
      assert.match(md, /Rollout verification: HOLD — not established/);
      // A genuine verdict file WITHOUT the signing key: sha256 proves only
      // self-consistency — the surface refuses to show the GO.
      writeFileSync(verdictFile, JSON.stringify(good, null, 2));
      r = gen({ CANDIDATE_EVIDENCE_VERDICT: verdictFile });
      assert.equal(r.status, 0, r.stderr);
      md = readFileSync(join(dir, "report.md"), "utf8");
      assert.match(md, /Rollout verification: HOLD\*\* — verdict INVALID/);
      assert.match(md, /provenance not established/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// ── hardening residuals (review rounds 1-2, never fixed before) ─────────────

describe("model-production-readiness: only an audit of the PRODUCTION environment is production evidence", () => {
  const def = () => F.defOf("model-production-readiness", "post-rollout");
  // Real staging audit 35845416553: workflow_dispatch, failure, artifact model-readiness-staging-35845416553.
  const stagingAudit = () => {
    const r = F.goodRun(def());
    Object.assign(r, { id: 35845416553, createdAt: F.iso(0.2), updatedAt: F.iso(0.1), conclusion: "failure" });
    for (const j of r.jobs) Object.assign(j, { startedAt: F.iso(0.18), completedAt: F.iso(0.12), conclusion: "failure" });
    r.artifacts = [F.artifact(r, `model-readiness-staging-${r.id}`, { ...F.modelAudit({ exitCode: 1, blockers: ["operator-readiness-http-500"] }), environment: "staging" }, { createdHoursAgo: 0.15 })];
    return r;
  };
  const post = (extra) => evaluate({ phase: "post-rollout", context: preMutationContext(), snapshot: F.completeSnapshot("post-rollout", { mutate: mutateEvidence("model-production-readiness", (runs) => [...runs, ...extra]) }) });

  test("a newer STAGING audit never supersedes the production audit (was: false HOLD artifact-missing)", () => {
    const v = post([stagingAudit()]);
    assert.equal(v.decision, DECISION.ROLLOUT_VERIFIED, JSON.stringify(v.reasons, null, 2));
    const e = v.evidence.find((x) => x.id === "model-production-readiness");
    assert.ok(e.ignoredRuns.some((i) => i.runId === 35845416553 && i.reasons.some((r) => r.code === REASON.IDENTITY_ENVIRONMENT_MISMATCH)), JSON.stringify(e.ignoredRuns));
  });

  test("...but a newer audit of UNKNOWN environment (failed before uploading anything) is never discarded", () => {
    const unknown = stagingAudit();
    unknown.artifacts = [];
    const v = post([unknown]);
    assert.equal(v.decision, DECISION.HOLD);
    has(v, "model-production-readiness:run-failed");
  });

  test("an audit RE-RUN after the rollout counts as observed after it (latest attempt start)", () => {
    const v = evaluate({
      phase: "post-rollout",
      context: preMutationContext(),
      snapshot: F.completeSnapshot("post-rollout", { mutate: mutateEvidence("model-production-readiness", (runs) => { Object.assign(runs[0], { createdAt: F.iso(0.7), runStartedAt: F.iso(0.4), runAttempt: 2 }); return runs; }) }),
    });
    assert.equal(v.decision, DECISION.ROLLOUT_VERIFIED, JSON.stringify(v.reasons, null, 2));
    // ...while one whose latest attempt started before the rollout finished does not.
    const w = evaluate({ phase: "post-rollout", context: preMutationContext(), snapshot: F.completeSnapshot("post-rollout", { mutate: mutateEvidence("model-production-readiness", (runs) => { Object.assign(runs[0], { createdAt: F.iso(0.7), runStartedAt: F.iso(0.6) }); return runs; }) }) });
    has(w, "model-production-readiness:evidence-predates-rollout");
  });

  test("re-running some OTHER job of a pre-rollout audit never makes its old observation post-rollout (evidence start, not attempt start)", () => {
    const v = evaluate({
      phase: "post-rollout",
      context: preMutationContext(),
      snapshot: F.completeSnapshot("post-rollout", {
        mutate: mutateEvidence("model-production-readiness", (runs) => {
          const r = runs[0];
          // Audited 0.68h -> 0.6h ago: BEFORE this rollout completed (0.5h ago).
          Object.assign(r, { createdAt: F.iso(0.7), runStartedAt: F.iso(0.3), runAttempt: 2 });
          setJob(r, "audit", { startedAt: F.iso(0.68), completedAt: F.iso(0.6) });
          r.artifacts[0].createdAt = F.iso(0.64);
          // A non-required job re-run after the rollout resets run_started_at only.
          r.jobs.push(F.job("summary", { startedHoursAgo: 0.3, completedHoursAgo: 0.25, attempt: 2 }));
          return runs;
        }),
      }),
    });
    assert.equal(v.decision, DECISION.HOLD);
    has(v, "model-production-readiness:evidence-predates-rollout");
  });
});

describe("operator surfaces show a decision only for the PRODUCTION post-rollout verdict of a named SHA under the committed policy", () => {
  const P = F.policy();
  const S = { hmacKey: F.HMAC_KEY, policy: P, policySha256: F.POLICY_SHA };
  const fullGo = () => sealVerdict(evaluate({ phase: "post-rollout", context: preMutationContext() }), { hmacKey: F.HMAC_KEY });

  test("a pre-mutation PHASE_PASS is in flight and a staging-certification PHASE_PASS is not production: both HOLD", () => {
    const pre = sealVerdict(evaluate(), { hmacKey: F.HMAC_KEY });
    let s = productionDecisionSection({ source: "pre.json", verdict: pre, expectSha: F.SHA, ...S });
    assert.equal(s.decision, DECISION.HOLD, s.markdown);
    assert.match(s.markdown, /Rollout verification: HOLD\*\* — not the production rollout verdict \(pre-mutation verdict for production\)/);
    assert.match(s.markdown, /IN FLIGHT/);
    const stg = sealVerdict(evaluate({ phase: "staging-certification", cand: { sha: F.SHA, images: [] } }), { hmacKey: F.HMAC_KEY });
    s = productionDecisionSection({ source: "stg.json", verdict: stg, expectSha: F.SHA, ...S });
    assert.equal(s.decision, DECISION.HOLD);
    assert.match(s.markdown, /not the production rollout verdict \(staging-certification verdict for staging\)/);
    // A post-rollout GO re-sealed by a key holder for another environment.
    const good = fullGo();
    const otherEnv = sealVerdict({ ...good, environment: "staging" }, { hmacKey: F.HMAC_KEY });
    s = productionDecisionSection({ source: "x.json", verdict: otherEnv, expectSha: F.SHA, ...S });
    assert.equal(s.decision, DECISION.HOLD);
    assert.match(s.markdown, /environment staging, not production/);
    // The genuine production GO still renders verbatim.
    assert.equal(productionDecisionSection({ source: "post.json", verdict: good, expectSha: F.SHA, ...S }).decision, DECISION.ROLLOUT_VERIFIED);
  });

  test("SHA unknown: an empty or missing expected SHA never shows a decision", () => {
    const good = fullGo();
    for (const expectSha of ["", "   ", null, undefined]) {
      const s = productionDecisionSection({ source: "post.json", verdict: good, expectSha, ...S });
      assert.equal(s.decision, DECISION.HOLD, `expectSha=${JSON.stringify(expectSha)}`);
      assert.match(s.markdown, /SHA unknown/);
    }
  });

  test("a verdict evaluated under another (e.g. weakened) policy is never this policy's decision", () => {
    const good = fullGo();
    const weak = sealVerdict({ ...good, policy: { ...good.policy, sha256: "0".repeat(64) } }, { hmacKey: F.HMAC_KEY });
    const s = productionDecisionSection({ source: "weak.json", verdict: weak, expectSha: F.SHA, ...S });
    assert.equal(s.decision, DECISION.HOLD);
    assert.match(s.markdown, /evaluated under policy sha256 0{64}, not the committed policy/);
    // A surface that cannot name the committed policy digest shows no decision either.
    assert.equal(assessVerdictForSurface(good, { expectSha: F.SHA, hmacKey: F.HMAC_KEY, policy: P }).decision, DECISION.HOLD);
    // The consumer-side check (verify) applies the same rule.
    assert.match(checkVerdictExpectations(weak, { policy: P, policySha256: F.POLICY_SHA }).join("\n"), /evaluated under policy sha256 0{64}/);
    assert.deepEqual(checkVerdictExpectations(good, { policy: P, policySha256: F.POLICY_SHA }), []);
  });

  test("provenance wording is accurate: an HMAC proves a key holder sealed it — run identity comes from the run's artifact", () => {
    const good = fullGo();
    const hmac = productionDecisionSection({ source: "post.json", verdict: good, expectSha: F.SHA, ...S });
    assert.match(hmac.markdown, /provenance: HMAC verified \(sealed by a CANDIDATE_EVIDENCE_HMAC_KEY holder — not run identity; prefer --run\)/);
    const run = productionDecisionSection({ source: "run 1", verdict: good, expectSha: F.SHA, ...S, provenance: { ok: true, problems: [], runId: 1 } });
    assert.match(run.markdown, /workflow run 1 artifact \(API\) — run identity/);
  });
});

describe("a verdict consumed after an approval wait is bounded in age (pre-mutation TOCTOU)", () => {
  const H = 3_600_000;
  test("verdictAgeProblems refuses a stale, future or undated verdict", () => {
    assert.match(verdictAgeProblems({ generatedAt: new Date(F.NOW - 5 * H).toISOString() }, { maxAgeHours: 4, now: F.NOW }).join(), /5h old .* at most 4h/);
    assert.deepEqual(verdictAgeProblems({ generatedAt: new Date(F.NOW - 3 * H).toISOString() }, { maxAgeHours: 4, now: F.NOW }), []);
    assert.match(verdictAgeProblems({ generatedAt: new Date(F.NOW + H).toISOString() }, { maxAgeHours: 4, now: F.NOW }).join(), /in the future/);
    assert.match(verdictAgeProblems({}, { maxAgeHours: 4, now: F.NOW }).join(), /age is unknown/);
  });

  test("the pre-mutation PHASE_PASS evaluated before a days-long approval is refused when it is consumed", () => {
    const pre = sealVerdict(evaluate(), { hmacKey: F.HMAC_KEY }); // generated at F.NOW
    const maxAgeHours = F.policy().phases["pre-mutation"].maxVerdictAgeHours;
    assert.ok(maxAgeHours > 0 && maxAgeHours <= 24, "a short, reviewed bound");
    assert.deepEqual(checkVerdictExpectations(pre, { expectPhase: "pre-mutation", expectDecisions: [DECISION.PHASE_PASS], maxAgeHours, now: F.NOW + 0.5 * H }), []);
    assert.match(checkVerdictExpectations(pre, { expectPhase: "pre-mutation", expectDecisions: [DECISION.PHASE_PASS], maxAgeHours, now: F.NOW + 3 * 24 * H }).join(), /72h old/);
  });
});

describe("P07 DB certification: the release policy and the evaluator-ref manifest pin floors the candidate's own tree cannot shrink", () => {
  const clone = () => structuredClone(F.DB_CERT.manifest);
  const digest = (m) => sha256Hex(Buffer.from(JSON.stringify(m)));
  const snapshotFor = (candManifest, att = null) =>
    F.completeSnapshot("pre-mutation", {
      mutate: mutateEvidence("db-certification", (runs) => {
        runs[0].artifacts[0].content = att ?? F.dbAttestation({ manifest: candManifest, manifestSha: digest(candManifest) });
        return runs;
      }),
    });
  const withDb = (candManifest, { floor = F.DB_CERT, att = null } = {}) =>
    evaluate({ snapshot: snapshotFor(candManifest, att), context: { dbCertification: { manifest: candManifest, sha256: digest(candManifest) }, dbCertificationFloor: floor } });
  const OBS = "src/routes/__tests__/observations-atomic.test.ts";
  const withoutSuite = (file) => {
    const m = clone();
    const iep = m.services.find((s) => s.id === "iep-svc");
    assert.ok(iep.suites.some((s) => s.file === file), `fixture: ${file} is a required iep-svc suite`);
    iep.suites = iep.suites.filter((s) => s.file !== file);
    for (const [g, files] of Object.entries(iep.acceptance)) iep.acceptance[g] = files.filter((f) => f !== file);
    return m;
  };

  test("a candidate that deleted the IEP observation-atomicity suite from its OWN manifest HOLDs (self-consistent attestation)", () => {
    const m = withoutSuite(OBS);
    const v = withDb(m);
    assert.equal(v.decision, DECISION.HOLD);
    has(v, "db-certification:db-certification-below-floor");
    assert.ok(v.reasons.some((r) => r.code === REASON.DB_CERTIFICATION_BELOW_FLOOR && r.detail.includes(OBS) && r.detail.includes("observation-atomicity-and-replay")), JSON.stringify(v.reasons));
    // Each floor alone still HOLDs it; without both the same bytes verified: this is the gap they close.
    const withPolicy = (edit, context) => {
      const p = F.policy();
      edit(p.evidence.find((e) => e.id === "db-certification").artifacts[0]);
      return evaluateCandidate({ policy: p, policySha256: F.POLICY_SHA, phase: "pre-mutation", candidate: F.candidate(), scope: F.fullScope(), snapshot: snapshotFor(m), context, currentRun: F.CURRENT_RUN, evaluator: F.evaluatorFor("pre-mutation"), now: F.NOW });
    };
    const own = { dbCertification: { manifest: m, sha256: digest(m) } };
    has(withPolicy((a) => delete a.floor, own), "db-certification:db-certification-below-floor");
    has(withPolicy((a) => delete a.requiredSuites, { ...own, dbCertificationFloor: F.DB_CERT }), "db-certification:db-certification-below-floor");
    const v0 = withPolicy((a) => {
      delete a.floor;
      delete a.requiredSuites;
    }, own);
    assert.equal(v0.evidence.find((e) => e.id === "db-certification").status, "PASS", JSON.stringify(v0.reasons));
  });

  // Verifier r3 major (probe B): the evaluator ref IS the candidate in the
  // usual promotion of main HEAD, the manifest floor pinned only acceptance
  // groups, and minCases were not pinned. The policy's own requiredSuites is
  // the floor a candidate's tree cannot lower.
  test("the usual promotion — the candidate IS the evaluator ref — that deleted the observation-atomicity suite still HOLDs (probe B1)", () => {
    const m = withoutSuite(OBS);
    const same = { manifest: m, sha256: digest(m) };
    const v = withDb(m, { floor: same });
    assert.equal(v.decision, DECISION.HOLD);
    has(v, "db-certification:db-certification-below-floor");
    assert.ok(v.reasons.some((r) => r.detail.includes(`${OBS} (pinned by the release policy, >= 18 executed) is absent`)), JSON.stringify(v.reasons));
  });

  test("dropping a required NON-acceptance authorization/IDOR/scope suite HOLDs (probe B2)", () => {
    const drop = (svcId, file) => {
      const m = clone();
      const svc = m.services.find((s) => s.id === svcId);
      assert.ok(svc.suites.some((s) => s.file === file), `fixture: ${file} is a required ${svcId} suite`);
      assert.ok(!Object.values(svc.acceptance).flat().includes(file), `fixture: ${file} is NOT in an acceptance group`);
      svc.suites = svc.suites.filter((s) => s.file !== file);
      return m;
    };
    for (const [svcId, file] of [
      ["family-svc", "test/learner-read-authorization.test.ts"],
      ["family-svc", "test/session-notes-authorization.test.ts"],
      ["family-svc", "test/caregiver-invite-idor.test.ts"],
      ["family-svc", "test/therapist-scope.test.ts"],
      ["iep-svc", "src/routes/__tests__/team.test.ts"],
    ]) {
      // Both an older candidate (floor = full trusted manifest) and the evaluator ref itself.
      for (const floorOf of [() => F.DB_CERT, (m) => ({ manifest: m, sha256: digest(m) })]) {
        const m = drop(svcId, file);
        const v = withDb(m, { floor: floorOf(m) });
        assert.equal(v.decision, DECISION.HOLD, `${svcId} ${file}`);
        assert.ok(v.reasons.some((r) => r.code === REASON.DB_CERTIFICATION_BELOW_FLOOR && r.detail.includes(file)), JSON.stringify(v.reasons));
      }
    }
  });

  test("lowering a pinned suite's case count HOLDs: observation atomicity 18 -> 1 (probe B3) or one case short", () => {
    const lowered = (n) => {
      const m = clone();
      m.services.find((s) => s.id === "iep-svc").suites.find((s) => s.file === OBS).minCases = n;
      return m;
    };
    for (const n of [1, 17]) {
      const m = lowered(n); // the attestation executes exactly the candidate's own minCases
      const v = withDb(m, { floor: { manifest: m, sha256: digest(m) } });
      assert.equal(v.decision, DECISION.HOLD, `minCases ${n}`);
      assert.ok(v.reasons.some((r) => r.code === REASON.DB_CERTIFICATION_BELOW_FLOOR && r.detail.includes(`${OBS} executed ${n} case(s)`) && r.detail.includes(">= 18")), JSON.stringify(v.reasons));
    }
    // A suite with a skipped case is below the floor even at full count.
    const m = clone();
    const att = F.dbAttestation({ manifest: m, manifestSha: digest(m) });
    Object.assign(att.services.find((s) => s.service === "iep-svc").suites.find((s) => s.file === OBS).counts, { skipped: 1 });
    has(withDb(m, { att }), "db-certification:db-certification-below-floor");
  });

  test("the policy pins every required family/IEP suite (P07-critical ones named) with at most the manifest's case count", () => {
    const art = F.policy().evidence.find((e) => e.id === "db-certification").artifacts[0];
    const pinned = art.requiredSuites.services;
    assert.deepEqual(Object.keys(pinned).sort(), ["assessment-svc", "family-svc", "iep-svc", "integration-svc", "learning-svc", "tutor-svc", "web"]);
    for (const [svcId, suites] of Object.entries(pinned)) {
      assert.ok(art.requiredServices.includes(svcId));
      const svc = F.DB_CERT.manifest.services.find((s) => s.id === svcId);
      const minCases = new Map(svc.suites.map((s) => [s.file, s.minCases]));
      // Removing or weakening a DB suite in the manifest fails HERE until the policy is changed on purpose.
      for (const [file, min] of Object.entries(suites)) {
        assert.ok(minCases.has(file), `${svcId}: pinned ${file} is no longer in db-certification-manifest.json — removing a required DB suite is a reviewed change to requiredSuites in candidate-evidence-policy.json`);
        assert.ok(min <= minCases.get(file), `${svcId}: ${file} pins ${min} cases, the manifest requires ${minCases.get(file)}`);
      }
    }
    const must = {
      "family-svc": ["test/learner-read-policy-routes.test.ts", "test/learner-read-policy-rls-role.test.ts", "test/revocation-tombstones.test.ts", "test/c01-verify5-probe-role-gates.test.ts", "test/learner-read-authorization.test.ts", "test/session-notes-authorization.test.ts", "test/caregiver-invite-idor.test.ts", "test/therapist-scope.test.ts", "test/teacher-syllabus.test.ts", "test/weekly-plans.test.ts"],
      "iep-svc": [OBS, "src/routes/__tests__/consents-reference-binding.test.ts", "src/routes/__tests__/c07-probe-verify3-deadlock.test.ts", "src/routes/__tests__/signatures.test.ts", "src/routes/__tests__/c06-probe-replay-identity.test.ts", "src/routes/__tests__/team.test.ts"],
    };
    for (const [svcId, files] of Object.entries(must)) for (const f of files) assert.ok(pinned[svcId][f] >= 1, `${svcId} ${f} is pinned`);
    assert.equal(pinned["iep-svc"][OBS], 18, "all 18 observation-atomicity cases");
    // The web leg certifies the P08 two-replica revocation proof and the C09/C10 real-Postgres suites.
    assert.ok(pinned.web["src/server/services/safety/__tests__/p08-revocation-two-replicas.pg.test.ts"] >= 5, "P08 two-replica revocation proof is pinned");
    // The g3a legs: the P11 durable-completion / simultaneous-submission proofs
    // (learning-svc) and the LMS connector contract with disconnect / data
    // delete and the credential-refresh bounded retry (integration-svc). The
    // floor pins EVERY suite of both legs, as it does for family-svc, iep-svc
    // and web, and both legs' jobs are required.
    for (const svcId of ["learning-svc", "integration-svc", "assessment-svc", "tutor-svc"]) {
      const svc = F.DB_CERT.manifest.services.find((s) => s.id === svcId);
      assert.deepEqual(Object.keys(pinned[svcId]).sort(), svc.suites.map((s) => s.file).sort(), `${svcId}: every manifest suite is pinned`);
    }
    // The assessment-svc leg (P07-infra): the transactional baseline finalize,
    // the measurement records + revision writers it persists, the family
    // view's governing revision + guardian acknowledgement, and reviewed-bank
    // serving — both the every-band start and the typed bank_insufficient
    // refusal — at their full measured case counts.
    for (const [f, n] of [["test/baseline-finalize-e2e.test.ts", 7], ["test/baseline-measurement-persistence.test.ts", 15], ["test/family-learning-profile.test.ts", 8], ["test/governing-revision-parity.test.ts", 4], ["test/baseline-grade-coverage.test.ts", 1], ["test/baseline-bank-insufficient.test.ts", 1], ["test/official-evidence-materializer.test.ts", 5], ["test/db-certification-gate.test.ts", 5]]) {
      assert.equal(pinned["assessment-svc"][f], n, `assessment-svc ${f} is pinned at ${n}`);
    }
    for (const [f, n] of [["tests/k-lessons-route.test.ts", 15], ["tests/k12-7-k-lessons-objective.test.ts", 8], ["tests/homework-district-admin-rls-role.test.ts", 4], ["tests/agent-decision-concurrency.test.ts", 20], ["tests/c05-probe-decision-races.test.ts", 4], ["tests/k12-7-agent-plan-paths.test.ts", 6]]) {
      assert.equal(pinned["tutor-svc"][f], n, `tutor-svc ${f} is pinned at ${n}`);
    }
    for (const f of ["tests/lesson-shell-p04-durable-completion.test.ts", "tests/completion-reconciler.test.ts", "tests/lesson-shell-c04-probe-concurrent-writers.test.ts", "tests/lesson-shell-answer-receipts.test.ts", "tests/usage-ledger.test.ts", "tests/entitlement-runtime-tenant-rows.test.ts"]) {
      assert.ok(pinned["learning-svc"][f] >= 1, `learning-svc ${f} is pinned`);
    }
    for (const f of ["src/__tests__/connection-disconnect-data-delete.test.ts", "src/__tests__/connection-credential-refresh-retry.test.ts", "__tests__/classroom-sync-readiness-routes.test.ts", "__tests__/classroom-sync-convergence.test.ts"]) {
      assert.ok(pinned["integration-svc"][f] >= 1, `integration-svc ${f} is pinned`);
    }
    assert.equal(pinned["learning-svc"]["tests/lesson-shell-p04-durable-completion.test.ts"], 11, "all 11 durable-completion cases");
    const dbJobs = F.policy().evidence.find((e) => e.id === "db-certification").requiredJobs;
    for (const j of ["db-certification-learning", "db-certification-integration", "db-certification-assessment", "db-certification-tutor"]) assert.ok(dbJobs.includes(j), `${j} is a required job`);
    assert.deepEqual([...art.requiredServices].sort(), ["assessment-svc", "family-svc", "iep-svc", "integration-svc", "learning-svc", "tutor-svc", "web"]);
    // Malformed pins never validate.
    const bad = (edit) => {
      const p = F.policy();
      edit(p.evidence.find((e) => e.id === "db-certification").artifacts[0], p);
      return validatePolicy(p).join("\n");
    };
    assert.match(bad((a) => (a.requiredSuites.services["iep-svc"][OBS] = 0)), /needs an integer minimum of executed cases >= 1/);
    assert.match(bad((a) => (a.requiredSuites.services["ghost-svc"] = { "x.test.ts": 1 })), /ghost-svc must also be a requiredServices entry/);
    assert.match(bad((a) => (a.requiredSuites = { services: {} })), /needs a non-empty services object/);
    assert.match(bad((a, p) => (p.evidence.find((e) => e.id === "ci").artifacts = [{ name: "x", producerJob: "verify", requiredSuites: { services: { a: { b: 1 } } } }])), /only valid on a db-certification artifact/);
  });

  test("the floor must be provided, and an attested floor suite must be certified and executed", () => {
    has(withDb(clone(), { floor: null }), "db-certification:db-certification-floor-missing");
    const m = clone();
    const att = F.dbAttestation({ manifest: m, manifestSha: digest(m) });
    const suite = att.services.find((s) => s.service === "iep-svc").suites.find((s) => s.file === OBS);
    suite.counts.executed = 0;
    has(withDb(m, { att }), "db-certification:db-certification-below-floor");
    assert.equal(F.policy().evidence.find((e) => e.id === "db-certification").artifacts[0].floor, "trusted-manifest", "the committed policy pins the floor");
  });

  test("required services are data-driven: a service the trusted manifest adds (a third certified DB service 'web') is required once present", () => {
    const floorM = clone();
    if (!floorM.services.some((s) => s.id === "web")) {
      const web = structuredClone(floorM.services.find((s) => s.id === "family-svc"));
      Object.assign(web, { id: "web", dir: "apps/web" });
      floorM.services.push(web);
    }
    const floor = { manifest: floorM, sha256: digest(floorM) };
    // A candidate whose manifest (and attestation) predates the service.
    const older = clone();
    older.services = older.services.filter((s) => s.id !== "web");
    const v = withDb(older, { floor });
    assert.equal(v.decision, DECISION.HOLD);
    assert.ok(v.reasons.some((r) => /db-certification service web not certified/.test(r.detail)), JSON.stringify(v.reasons));
    // A candidate that certifies it passes, and the verdict records the requirement.
    const ok = withDb(floorM, { floor });
    const e = ok.evidence.find((x) => x.id === "db-certification");
    assert.equal(e.status, "PASS", JSON.stringify(ok.reasons));
    assert.ok(e.facts["db-certification-attestation"].requiredServices.includes("web"));
    assert.equal(e.facts["db-certification-attestation"].floorManifestSha256, floor.sha256);
  });
});

describe("mobile-ota: the GO release must be what production currently runs (release currency)", () => {
  const cand = { sha: F.SHA, images: [] };
  // The release run's deploy-backend completed 2h ago (fixture): the anchor.
  const job = (name, over = {}) => F.job(name, { startedHoursAgo: 1.1, completedHoursAgo: 1, ...over });
  const ota = (runs, mutateSnapshot = null) => {
    const snapshot = F.completeSnapshot("mobile-ota", { currencyRuns: runs });
    if (mutateSnapshot) mutateSnapshot(snapshot);
    return evaluate({ phase: "mobile-ota", cand, snapshot });
  };
  const DP = ".github/workflows/deploy-production.yml";
  const RB = ".github/workflows/rollback.yml";

  test("no later production mutation => current; a later promotion that never mutated, a staging rollback or an earlier rollback do not count", () => {
    const v = ota([
      F.mutatorRun(DP, { jobs: [job("verify-candidate-evidence", { conclusion: "failure" }), job("publish-scorecard-secret", { conclusion: "skipped" }), job("deploy / deploy", { conclusion: "skipped" }), job("deploy-backend / deploy", { conclusion: "skipped" })] }),
      F.mutatorRun(RB, { displayTitle: "Rollback staging — web both, backend all", jobs: [job("rollback")] }),
      F.mutatorRun(RB, { displayTitle: "Rollback production — web none, backend all", jobs: [job("rollback", { startedHoursAgo: 3.2, completedHoursAgo: 3 })] }),
    ]);
    assert.equal(v.decision, DECISION.PHASE_PASS, JSON.stringify(v.reasons, null, 2));
    assert.equal(v.evidence.find((e) => e.id === "release-currency").status, "PASS");
  });

  test("a production rollback, a newer promotion or a pending one after the release HOLDs (the OTA would talk to another backend)", () => {
    for (const run of [
      F.mutatorRun(RB, { displayTitle: "Rollback production — web none, backend all", jobs: [job("rollback")] }),
      F.mutatorRun(RB, { displayTitle: "Rollback", jobs: [job("rollback")] }), // legacy title: fail closed
      F.mutatorRun(DP, { jobs: [job("publish-scorecard-secret"), job("deploy / deploy"), job("deploy-backend / deploy")] }),
      F.mutatorRun(DP, { status: "waiting", jobs: [job("publish-scorecard-secret", { status: "waiting" })] }),
    ]) {
      const v = ota([run]);
      has(v, "release-currency:production-changed-after-rollout");
      assert.equal(v.decision, DECISION.HOLD);
    }
  });

  test("the release run itself is not an intervening mutation; unobservable or unanchored currency never passes", () => {
    let v = ota([], (snap) => {
      const rel = snap.evidence["production-release"].runs[0];
      snap.releaseCurrency.runs.push(F.mutatorRun(DP, { id: rel.id, jobs: [job("deploy-backend / deploy", { startedHoursAgo: 2.5, completedHoursAgo: 2 })] }));
    });
    assert.equal(v.decision, DECISION.PHASE_PASS, JSON.stringify(v.reasons, null, 2));
    v = ota([], (snap) => { snap.releaseCurrency = { runs: [], errors: ["GitHub API 503 for /repos/x/actions/workflows/302713691/runs"] }; });
    has(v, "release-currency:evidence-unobservable");
    v = ota([], (snap) => { delete snap.releaseCurrency; });
    has(v, "release-currency:evidence-unobservable");
    v = ota([], (snap) => { snap.evidence["production-release"].runs = []; });
    has(v, "production-release:evidence-missing");
    has(v, "release-currency:evidence-predates-rollout");
  });
});

// ── zip reader + fetch layer ─────────────────────────────────────────────────

/** Minimal zip writer shaped like upload-artifact@v4 (deflate + data-descriptor flag). */
function makeZip(files, { method = 8, corruptCrc = false, encrypt = false } = {}) {
  const local = [];
  const central = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content);
    const comp = method === 8 ? zlib.deflateRawSync(data) : data;
    const crc = (zlib.crc32(data) ^ (corruptCrc ? 1 : 0)) >>> 0;
    const nameBuf = Buffer.from(name);
    const flags = 0x8 | (encrypt ? 1 : 0);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(flags, 6); lh.writeUInt16LE(method, 8);
    lh.writeUInt16LE(nameBuf.length, 26);
    const dd = Buffer.alloc(16);
    dd.writeUInt32LE(0x08074b50, 0); dd.writeUInt32LE(crc, 4); dd.writeUInt32LE(comp.length, 8); dd.writeUInt32LE(data.length, 12);
    local.push(lh, nameBuf, comp, dd);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(flags, 8); ch.writeUInt16LE(method, 10);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt32LE(offset, 42);
    central.push(ch, nameBuf);
    offset += lh.length + nameBuf.length + comp.length + dd.length;
  }
  const cd = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(Object.keys(files).length, 8); eocd.writeUInt16LE(Object.keys(files).length, 10);
  eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, cd, eocd]);
}

describe("zip reader", () => {
  test("extracts deflated and stored entries (data-descriptor layout)", () => {
    for (const method of [8, 0]) {
      const zip = makeZip({ "release-manifest.json": '{"commit":"x"}\n', "dir/other.json": "{}" }, { method });
      const entries = readZipEntries(zip);
      assert.equal(pickZipEntry(entries, "release-manifest.json").toString(), '{"commit":"x"}\n');
      assert.equal(pickZipEntry(entries, "other.json").toString(), "{}");
      assert.throws(() => pickZipEntry(entries, "missing.json"), /not in the artifact/);
    }
  });

  test("refuses corrupt, encrypted, truncated and non-zip input", () => {
    assert.throws(() => readZipEntries(makeZip({ "a.json": "{}" }, { corruptCrc: true })), /CRC mismatch/);
    assert.throws(() => readZipEntries(makeZip({ "a.json": "{}" }, { encrypt: true })), /encrypted/);
    assert.throws(() => readZipEntries(Buffer.from("not a zip at all, definitely not")), /end of central directory/);
    const zip = makeZip({ "a.json": "{}" });
    assert.throws(() => readZipEntries(zip.subarray(10)), /zip:/);
  });
});

/** A fake GitHub API: routes -> {status, body|buffer, headers}. Records every request. */
function fakeFetch(routes) {
  const calls = [];
  const impl = async (url, init = {}) => {
    calls.push({ url, method: init.method, headers: init.headers ?? {}, redirect: init.redirect });
    const u = new URL(url);
    const key = `${u.origin === "https://api.github.com" ? "" : u.origin}${u.pathname}`;
    const route = routes[key] ?? routes[`${key}?${u.searchParams.get("event") ?? ""}`];
    if (!route) return new Response("not found", { status: 404 });
    const r = typeof route === "function" ? route(u) : route;
    if (r.buffer) return new Response(r.buffer, { status: r.status ?? 200, headers: r.headers ?? {} });
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), { status: r.status ?? 200, headers: r.headers ?? { "content-type": "application/json" } });
  };
  return { impl, calls };
}

describe("fetch layer (Actions REST API, GET only)", () => {
  const REPO = "artpromedia/aivo_learning";
  const apiRun = (over = {}) => ({
    id: 555,
    workflow_id: 302784719,
    path: ".github/workflows/security.yml",
    name: "Security & Supply-Chain",
    repository: { full_name: REPO },
    head_repository: { full_name: REPO },
    event: "push",
    head_branch: "main",
    head_sha: F.SHA,
    run_attempt: 1,
    status: "completed",
    conclusion: "success",
    created_at: F.iso(3),
    updated_at: F.iso(2),
    html_url: "https://github.com/x",
    ...over,
  });

  test("normalizes runs and records the latest-attempt jobs", () => {
    const n = normalizeRun(apiRun());
    assert.equal(n.path, ".github/workflows/security.yml");
    assert.equal(n.repository, REPO);
    assert.equal(n.workflowId, 302784719);
  });

  test("collects evidence with GETs only, never forwards the token to the artifact blob, and checks the zip digest", async () => {
    const policy = { ...F.policy(), evidence: F.policy().evidence.filter((e) => e.id === "db-certification"), postRolloutQuiescence: undefined, releaseCurrency: undefined };
    const att = F.dbAttestation();
    const zip = makeZip({ "db-certification-attestation.json": JSON.stringify(att) });
    const good = `sha256:${sha256Hex(zip)}`;
    const ciRun = apiRun({ id: 777, workflow_id: 299163572, path: ".github/workflows/ci.yml" });
    const job = (name, id) => ({ id, name, status: "completed", conclusion: "success", started_at: F.iso(3), completed_at: F.iso(2), run_attempt: 1 });
    const routes = {
      "/repos/artpromedia/aivo_learning/actions/workflows/299163572/runs": { body: { total_count: 1, workflow_runs: [ciRun] } },
      "/repos/artpromedia/aivo_learning/actions/runs/777/jobs": { body: { total_count: 8, jobs: [job("db-certification-family", 1), job("db-certification-iep", 2), job("db-certification-web", 4), job("db-certification-learning", 5), job("db-certification-integration", 6), job("db-certification-assessment", 7), job("db-certification-tutor", 8), job("db-certification", 3)] } },
      "/repos/artpromedia/aivo_learning/actions/runs/777/artifacts": { body: { total_count: 1, artifacts: [{ id: 91, name: "db-certification-attestation", digest: good, expired: false, created_at: F.iso(2.5), workflow_run: { id: 777, head_sha: F.SHA } }] } },
      "/repos/artpromedia/aivo_learning/actions/artifacts/91/zip": { status: 302, headers: { location: "https://blob.example.net/a.zip?sig=secret-signature" } },
      "https://blob.example.net/a.zip": { buffer: zip },
    };
    const { impl, calls } = fakeFetch(routes);
    const client = createGitHubClient({ token: "t0ken-value", fetchImpl: impl, sleep: async () => {} });
    const snapshot = await collectSnapshot({ client, policy, phase: "pre-mutation", candidateSha: F.SHA, now: F.NOW });
    assert.ok(calls.every((c) => c.method === "GET"), "the verifier must only read");
    const blob = calls.find((c) => c.url.startsWith("https://blob.example.net"));
    assert.ok(blob, "artifact blob fetched");
    assert.equal(blob.headers.Authorization, undefined, "the repository token must never reach the blob host");
    assert.ok(calls.filter((c) => c.url.startsWith("https://api.github.com")).every((c) => c.headers.Authorization === "Bearer t0ken-value"));
    const run = snapshot.evidence["db-certification"].runs[0];
    assert.equal(run.jobsComplete, true);
    const a = run.artifacts[0];
    assert.equal(a.contentError, null);
    assert.equal(a.contentSha256, sha256Hex(Buffer.from(JSON.stringify(att))));
    assert.deepEqual(a.content, att);
    // Evaluate the collected snapshot end-to-end through the pure core.
    const v = evaluateCandidate({ policy, policySha256: "x", phase: "pre-mutation", candidate: F.candidate(), scope: resolveScope({ policy }), snapshot, context: { dbCertification: F.DB_CERT, dbCertificationFloor: F.DB_CERT }, now: F.NOW });
    assert.equal(v.evidence[0].status, "PASS", JSON.stringify(v.reasons));

    // A blob whose bytes do not match the API digest is unreadable, not trusted.
    routes["https://blob.example.net/a.zip"] = { buffer: makeZip({ "db-certification-attestation.json": JSON.stringify(F.dbAttestation({ skipped: 0 })) + " " }) };
    const again = await collectSnapshot({ client: createGitHubClient({ token: "t", fetchImpl: fakeFetch(routes).impl, sleep: async () => {} }), policy, phase: "pre-mutation", candidateSha: F.SHA, now: F.NOW });
    assert.match(again.evidence["db-certification"].runs[0].artifacts[0].contentError, /digest/);
    assert.doesNotMatch(JSON.stringify(again), /secret-signature/, "pre-signed URLs never enter the snapshot");
  });

  test("runs cut off by the per-evidence cap are still kept when they can contradict (failed or unfinished, for the candidate)", async () => {
    const base = F.policy();
    const policy = { ...base, defaults: { ...base.defaults, maxRunsPerEvidence: 1 }, evidence: base.evidence.filter((e) => e.id === "security"), postRolloutQuiescence: undefined, releaseCurrency: undefined };
    const R = `/repos/${REPO}`;
    const d = policy.evidence[0];
    const jobsOf = (startedHoursAgo) => d.requiredJobs.map((name, i) => ({ id: i + 1, name, status: "completed", conclusion: "success", started_at: F.iso(startedHoursAgo), completed_at: F.iso(startedHoursAgo - 0.2), run_attempt: 1 }));
    const runs = [
      // 601: older green run, ONE job re-run 1h ago => newest execution; its scans are 29.5h old.
      apiRun({ id: 601, event: "schedule", created_at: F.iso(30), run_started_at: F.iso(1), run_attempt: 2 }),
      apiRun({ id: 603, created_at: F.iso(5), run_started_at: F.iso(5) }),
      // 602: a NEWER failure than 601's evidence, but third by execution (beyond the cap of 2).
      apiRun({ id: 602, created_at: F.iso(10), run_started_at: F.iso(10), conclusion: "failure" }),
      // 604: an old green run beyond the cap: dropped as before.
      apiRun({ id: 604, created_at: F.iso(40), run_started_at: F.iso(40) }),
    ];
    const routes = { [`${R}/actions/workflows/${d.workflowId}/runs`]: { body: { total_count: runs.length, workflow_runs: runs } } };
    for (const [id, started] of [[601, 29.5], [602, 9.8], [603, 4.8], [604, 39.8]]) {
      const jobs = jobsOf(started);
      if (id === 601) Object.assign(jobs.find((j) => j.name === "security-gate"), { started_at: F.iso(0.9), completed_at: F.iso(0.8), run_attempt: 2 });
      if (id === 602) Object.assign(jobs.find((j) => j.name === "trivy-fs"), { conclusion: "failure" });
      routes[`${R}/actions/runs/${id}/jobs`] = { body: { total_count: jobs.length, jobs } };
      routes[`${R}/actions/runs/${id}/artifacts`] = { body: { total_count: 0, artifacts: [] } };
    }
    const client = () => createGitHubClient({ token: "t", fetchImpl: fakeFetch(routes).impl, sleep: async () => {} });
    const snapshot = await collectSnapshot({ client: client(), policy, phase: "pre-mutation", candidateSha: F.SHA, now: F.NOW });
    assert.deepEqual(snapshot.evidence.security.errors, []);
    assert.deepEqual(snapshot.evidence.security.runs.map((r) => r.id), [601, 603, 602], "the failed run beyond the cap is kept; the old green one is not");
    const v = evaluateCandidate({ policy, policySha256: "x", phase: "pre-mutation", candidate: F.candidate(), scope: resolveScope({ policy }), snapshot, now: F.NOW });
    assert.ok(v.reasonCodes.includes("security:newer-run-failed"), JSON.stringify(v.reasonCodes));
    // More contradicting runs than can be observed: unknown, never truncated silently.
    routes[`${R}/actions/workflows/${d.workflowId}/runs`] = {
      body: { total_count: 7, workflow_runs: [...runs, ...[605, 606, 607].map((id) => apiRun({ id, created_at: F.iso(50), run_started_at: F.iso(50), conclusion: "failure" }))] },
    };
    const truncated = await collectSnapshot({ client: client(), policy, phase: "pre-mutation", candidateSha: F.SHA, now: F.NOW });
    assert.match(truncated.evidence.security.errors[0], /negative evidence would be truncated/);
  });

  // Review round 1 (probe-title-case): the run-name carries the RAW dispatch
  // input, so the collector's title match is case-insensitive like the core's.
  test("a failed candidate_sha dispatch for the candidate typed in upper case is kept beyond the cap (bound by its title)", async () => {
    const base = F.policy();
    const policy = { ...base, defaults: { ...base.defaults, maxRunsPerEvidence: 1 }, evidence: base.evidence.filter((e) => e.id === "model-runtime-qualification"), postRolloutQuiescence: undefined, releaseCurrency: undefined };
    const d = policy.evidence[0];
    const R = `/repos/${REPO}`;
    const dispatchRun = (id, hoursAgo, title, conclusion) => apiRun({ id, workflow_id: d.workflowId, path: d.workflowPath, event: "workflow_dispatch", head_sha: F.OTHER_SHA, display_title: title, conclusion, created_at: F.iso(hoursAgo), run_started_at: F.iso(hoursAgo) });
    const runs = [
      dispatchRun(701, 1, `model-runtime-qualification — candidate: ${"c".repeat(40)}`, "success"),
      dispatchRun(702, 2, `model-runtime-qualification — candidate: ${F.SHA.toUpperCase()}`, "failure"),
      dispatchRun(703, 3, `model-runtime-qualification — candidate: ${"d".repeat(40)}`, "failure"),
    ];
    const routes = {
      [`${R}/actions/workflows/${d.workflowId}/runs`]: (u) => ({ body: u.searchParams.get("head_sha") ? { total_count: 0, workflow_runs: [] } : { total_count: runs.length, workflow_runs: runs } }),
    };
    for (const r of runs) {
      routes[`${R}/actions/runs/${r.id}/jobs`] = { body: { total_count: 0, jobs: [] } };
      routes[`${R}/actions/runs/${r.id}/artifacts`] = { body: { total_count: 0, artifacts: [] } };
    }
    const snapshot = await collectSnapshot({ client: createGitHubClient({ token: "t", fetchImpl: fakeFetch(routes).impl, sleep: async () => {} }), policy, phase: "pre-mutation", candidateSha: F.SHA, now: F.NOW });
    assert.deepEqual(snapshot.evidence["model-runtime-qualification"].errors, []);
    assert.deepEqual(snapshot.evidence["model-runtime-qualification"].runs.map((r) => r.id).sort(), [701, 702], "the upper-case-titled failure for the candidate is kept; another SHA's is not");
  });

  // Verifier r4: a cancelled run for the candidate is evidence too (a job that
  // failed before the cancellation, or a failed attempt a cancelled re-run
  // hides) — the cap must not cut it, and a cancelled re-run's earlier
  // attempts are read.
  const securityOnly = (maxRunsPerEvidence = 10) => {
    const base = F.policy();
    return { ...base, defaults: { ...base.defaults, maxRunsPerEvidence }, evidence: base.evidence.filter((e) => e.id === "security"), postRolloutQuiescence: undefined, releaseCurrency: undefined };
  };
  const secJobs = (d, startedHoursAgo, attempt = 1) => d.requiredJobs.map((name, i) => ({ id: attempt * 100 + i + 1, name, status: "completed", conclusion: "success", started_at: F.iso(startedHoursAgo), completed_at: F.iso(startedHoursAgo - 0.2), run_attempt: attempt }));
  const partiallyRerun601 = (routes, d) => {
    const jobs = secJobs(d, 29.5);
    Object.assign(jobs.find((j) => j.name === "security-gate"), { started_at: F.iso(0.9), completed_at: F.iso(0.8), run_attempt: 2 });
    routes[`/repos/${REPO}/actions/runs/601/jobs`] = { body: { total_count: jobs.length, jobs } };
    routes[`/repos/${REPO}/actions/runs/601/artifacts`] = { body: { total_count: 0, artifacts: [] } };
    return apiRun({ id: 601, event: "schedule", created_at: F.iso(30), run_started_at: F.iso(1), run_attempt: 2 });
  };

  test("a CANCELLED run for the candidate beyond the per-evidence cap is still kept (a job failed before the cancel)", async () => {
    const policy = securityOnly(1);
    const d = policy.evidence[0];
    const R = `/repos/${REPO}`;
    const routes = {};
    const runs = [
      partiallyRerun601(routes, d),
      apiRun({ id: 603, created_at: F.iso(5), run_started_at: F.iso(5) }),
      // 602: cancelled 9.5h ago after trivy-fs FAILED at 9.6h — third by execution (beyond the cap of 2).
      apiRun({ id: 602, created_at: F.iso(10), run_started_at: F.iso(10), conclusion: "cancelled" }),
    ];
    routes[`${R}/actions/workflows/${d.workflowId}/runs`] = { body: { total_count: runs.length, workflow_runs: runs } };
    const j603 = secJobs(d, 4.8);
    const j602 = secJobs(d, 9.8).map((j) => ({ ...j, conclusion: "cancelled", completed_at: F.iso(9.5) }));
    Object.assign(j602.find((j) => j.name === "trivy-fs"), { conclusion: "failure", completed_at: F.iso(9.6) });
    for (const [id, jobs] of [[603, j603], [602, j602]]) {
      routes[`${R}/actions/runs/${id}/jobs`] = { body: { total_count: jobs.length, jobs } };
      routes[`${R}/actions/runs/${id}/artifacts`] = { body: { total_count: 0, artifacts: [] } };
    }
    const snapshot = await collectSnapshot({ client: createGitHubClient({ token: "t", fetchImpl: fakeFetch(routes).impl, sleep: async () => {} }), policy, phase: "pre-mutation", candidateSha: F.SHA, now: F.NOW });
    assert.deepEqual(snapshot.evidence.security.errors, []);
    assert.deepEqual(snapshot.evidence.security.runs.map((r) => r.id), [601, 603, 602], "the cancelled run beyond the cap is kept");
    const v = evaluateCandidate({ policy, policySha256: "x", phase: "pre-mutation", candidate: F.candidate(), scope: resolveScope({ policy }), snapshot, now: F.NOW });
    assert.ok(v.reasonCodes.includes("security:newer-run-failed"), JSON.stringify(v.reasonCodes));
  });

  test("a cancelled RE-RUN's earlier attempts are read (GET /attempts/{n} + jobs?filter=all); a read failure is recorded, never 'fine'", async () => {
    const policy = securityOnly();
    const d = policy.evidence[0];
    const R = `/repos/${REPO}`;
    const build = ({ attemptsRoute = true } = {}) => {
      const routes = {};
      const runs = [
        partiallyRerun601(routes, d),
        // 602: attempt 1 (10h ago) FAILED at trivy-fs; attempt 2 ("Re-run failed jobs", 3h ago) was cancelled.
        apiRun({ id: 602, created_at: F.iso(10), run_started_at: F.iso(3), run_attempt: 2, conclusion: "cancelled" }),
      ];
      routes[`${R}/actions/workflows/${d.workflowId}/runs`] = { body: { total_count: runs.length, workflow_runs: runs } };
      const attempt1 = secJobs(d, 9.8, 1);
      Object.assign(attempt1.find((j) => j.name === "trivy-fs"), { conclusion: "failure" });
      Object.assign(attempt1.find((j) => j.name === "security-gate"), { conclusion: "failure" });
      const reran = new Set(["trivy-fs", "security-gate"]);
      const attempt2 = secJobs(d, 3, 2).filter((j) => reran.has(j.name)).map((j) => ({ ...j, conclusion: "cancelled", completed_at: F.iso(2.9) }));
      const latest = [...attempt1.filter((j) => !reran.has(j.name)), ...attempt2];
      routes[`${R}/actions/runs/602/jobs`] = (u) => {
        const jobs = u.searchParams.get("filter") === "all" ? [...attempt1, ...attempt2] : latest;
        return { body: { total_count: jobs.length, jobs } };
      };
      routes[`${R}/actions/runs/602/artifacts`] = { body: { total_count: 0, artifacts: [] } };
      if (attemptsRoute) routes[`${R}/actions/runs/602/attempts/1`] = { body: { id: 602, run_attempt: 1, status: "completed", conclusion: "failure", created_at: F.iso(10), run_started_at: F.iso(10) } };
      return routes;
    };
    let fake = fakeFetch(build());
    let snapshot = await collectSnapshot({ client: createGitHubClient({ token: "t", fetchImpl: fake.impl, sleep: async () => {} }), policy, phase: "pre-mutation", candidateSha: F.SHA, now: F.NOW });
    assert.ok(fake.calls.every((c) => c.method === "GET"), "the verifier must only read");
    assert.ok(fake.calls.some((c) => c.url.includes("/actions/runs/602/jobs") && c.url.includes("filter=all")));
    const r602 = snapshot.evidence.security.runs.find((r) => r.id === 602);
    assert.deepEqual(r602.previousAttempts.map((a) => [a.attempt, a.conclusion, a.runStartedAt]), [[1, "failure", F.iso(10)]]);
    assert.deepEqual(r602.previousAttempts[0].jobs.filter((j) => j.conclusion === "failure").map((j) => j.name).sort(), ["security-gate", "trivy-fs"]);
    assert.equal(snapshot.evidence.security.runs.find((r) => r.id === 601).previousAttempts, undefined, "a successful re-run needs no earlier attempts");
    let v = evaluateCandidate({ policy, policySha256: "x", phase: "pre-mutation", candidate: F.candidate(), scope: resolveScope({ policy }), snapshot, now: F.NOW });
    assert.ok(v.reasonCodes.includes("security:newer-run-failed"), JSON.stringify(v.reasonCodes));
    assert.match(v.reasons.find((r) => r.code === "newer-run-failed").detail, /earlier attempt 1 concluded failure/);
    // The attempts read fails (404): recorded, and the core HOLDs it as inconclusive.
    fake = fakeFetch(build({ attemptsRoute: false }));
    snapshot = await collectSnapshot({ client: createGitHubClient({ token: "t", fetchImpl: fake.impl, sleep: async () => {} }), policy, phase: "pre-mutation", candidateSha: F.SHA, now: F.NOW });
    assert.match(String(snapshot.evidence.security.runs.find((r) => r.id === 602).previousAttemptsError), /404/);
    v = evaluateCandidate({ policy, policySha256: "x", phase: "pre-mutation", candidate: F.candidate(), scope: resolveScope({ policy }), snapshot, now: F.NOW });
    assert.equal(v.decision, DECISION.HOLD);
    assert.ok(v.reasonCodes.includes("security:newer-run-inconclusive"), JSON.stringify(v.reasonCodes));
  });

  test("API failures become evidence-unobservable (never a pass)", async () => {
    const policy = { ...F.policy(), evidence: F.policy().evidence.filter((e) => e.id === "security"), postRolloutQuiescence: undefined, releaseCurrency: undefined };
    const { impl } = fakeFetch({ "/repos/artpromedia/aivo_learning/actions/workflows/302784719/runs": { status: 503, body: { message: "unavailable" } } });
    const snapshot = await collectSnapshot({ client: createGitHubClient({ token: "t", fetchImpl: impl, sleep: async () => {} }), policy, phase: "pre-mutation", candidateSha: F.SHA, now: F.NOW });
    assert.match(snapshot.evidence.security.errors[0], /503/);
    const v = evaluateCandidate({ policy, policySha256: "x", phase: "pre-mutation", candidate: F.candidate(), scope: resolveScope({ policy }), snapshot, now: F.NOW });
    assert.equal(v.decision, DECISION.HOLD);
    assert.ok(v.reasonCodes.includes("security:evidence-unobservable"));
  });

  test("post-rollout collection observes every production mutator active or changed since this run began (GET only)", async () => {
    const policy = F.policy();
    const R = `/repos/${REPO}`;
    const since = F.iso(2);
    const wfRun = (id, w, over = {}) => ({ id, workflow_id: w.workflowId, path: w.workflowPath, display_title: "t", repository: { full_name: REPO }, head_repository: { full_name: REPO }, event: "workflow_dispatch", head_branch: "main", head_sha: F.OTHER_SHA, run_attempt: 1, status: "completed", conclusion: "success", created_at: F.iso(1), updated_at: F.iso(0.5), ...over });
    const [dp, rb, mg] = policy.postRolloutQuiescence.workflows;
    const routes = {
      [`${R}/actions/runs/${F.CURRENT_RUN.id}`]: { body: wfRun(F.CURRENT_RUN.id, dp, { created_at: since, status: "in_progress", conclusion: null }) },
      [`${R}/actions/workflows/${dp.workflowId}/runs`]: { body: { total_count: 2, workflow_runs: [wfRun(F.CURRENT_RUN.id, dp, { created_at: since, status: "in_progress" }), wfRun(11, dp, { created_at: F.iso(90), updated_at: F.iso(80) })] } },
      [`${R}/actions/workflows/${rb.workflowId}/runs`]: { body: { total_count: 1, workflow_runs: [wfRun(21, rb, { display_title: "Rollback production — web none, backend all" })] } },
      [`${R}/actions/workflows/${mg.workflowId}/runs`]: { body: { total_count: 0, workflow_runs: [] } },
      [`${R}/actions/runs/${F.CURRENT_RUN.id}/jobs`]: { body: { total_count: 0, jobs: [] } },
      [`${R}/actions/runs/21/jobs`]: { body: { total_count: 1, jobs: [{ id: 5, name: "rollback", status: "completed", conclusion: "success", started_at: F.iso(0.2), completed_at: F.iso(0.1), run_attempt: 1 }] } },
    };
    const { impl, calls } = fakeFetch(routes);
    const obs = await collectQuiescence({ client: createGitHubClient({ token: "t", fetchImpl: impl, sleep: async () => {} }), policy, currentRun: F.CURRENT_RUN });
    assert.deepEqual(obs.errors, []);
    assert.ok(calls.every((c) => c.method === "GET"));
    assert.deepEqual(obs.runs.map((r) => r.id).sort((a, b) => a - b), [21, F.CURRENT_RUN.id], "runs finished before this run began are not fetched");
    assert.equal(obs.runs.find((r) => r.id === 21).displayTitle, "Rollback production — web none, backend all");
    // End to end through the core: that rollback ran after the rollout => HOLD.
    const snap = F.completeSnapshot("post-rollout");
    snap.quiescence = obs;
    has(evaluate({ phase: "post-rollout", context: preMutationContext(), snapshot: snap }), "production-quiescence:production-changed-after-rollout");
    // collectSnapshot gathers it for the post-rollout phase (and only there).
    const rolloutOnly = { ...policy, evidence: policy.evidence.filter((e) => e.id === "production-rollout") };
    routes[`${R}/actions/runs/${F.CURRENT_RUN.id}/artifacts`] = { body: { total_count: 0, artifacts: [] } };
    const client = createGitHubClient({ token: "t", fetchImpl: fakeFetch(routes).impl, sleep: async () => {} });
    const post = await collectSnapshot({ client, policy: rolloutOnly, phase: "post-rollout", candidateSha: F.SHA, currentRun: F.CURRENT_RUN, now: F.NOW });
    assert.deepEqual(post.quiescence.runs.map((r) => r.id).sort((a, b) => a - b), [21, F.CURRENT_RUN.id]);
    const pre = await collectSnapshot({ client, policy: rolloutOnly, phase: "pre-mutation", candidateSha: F.SHA, currentRun: F.CURRENT_RUN, now: F.NOW });
    assert.equal(pre.quiescence, undefined);
    // An unreadable mutator listing is an observation error, never "quiet".
    delete routes[`${R}/actions/workflows/${mg.workflowId}/runs`];
    const broken = await collectQuiescence({ client: createGitHubClient({ token: "t", fetchImpl: fakeFetch(routes).impl, sleep: async () => {} }), policy, currentRun: F.CURRENT_RUN });
    assert.match(broken.errors[0], /404/);
  });

  test("a mutator watched by file name is listed through workflows/<file>/runs (GET only)", async () => {
    const policy = F.policy();
    const DRILL = ".github/workflows/ops-drill-model-rollback.yml";
    policy.postRolloutQuiescence.workflows = [{ workflowPath: DRILL, mutationJobs: ["rollback"], nonProductionTitle: "^Ops drill model-rollback staging " }];
    const R = `/repos/${REPO}`;
    const since = F.iso(2);
    const run = { id: 61, workflow_id: 555, path: DRILL, display_title: "Ops drill model-rollback production — x", repository: { full_name: REPO }, head_repository: { full_name: REPO }, event: "workflow_dispatch", head_branch: "main", head_sha: F.OTHER_SHA, run_attempt: 1, status: "completed", conclusion: "success", created_at: F.iso(1), updated_at: F.iso(0.5) };
    const routes = {
      [`${R}/actions/runs/${F.CURRENT_RUN.id}`]: { body: { ...run, id: F.CURRENT_RUN.id, path: ".github/workflows/deploy-production.yml", created_at: since, status: "in_progress", conclusion: null } },
      [`${R}/actions/workflows/ops-drill-model-rollback.yml/runs`]: { body: { total_count: 1, workflow_runs: [run] } },
      [`${R}/actions/runs/61/jobs`]: { body: { total_count: 1, jobs: [{ id: 9, name: "rollback", status: "completed", conclusion: "success", started_at: F.iso(0.9), completed_at: F.iso(0.6), run_attempt: 1 }] } },
    };
    const { impl, calls } = fakeFetch(routes);
    const obs = await collectQuiescence({ client: createGitHubClient({ token: "t", fetchImpl: impl, sleep: async () => {} }), policy, currentRun: F.CURRENT_RUN });
    assert.deepEqual(obs.errors, []);
    assert.ok(calls.every((c) => c.method === "GET"));
    assert.ok(calls.some((c) => String(c.url).includes("/actions/workflows/ops-drill-model-rollback.yml/runs")), JSON.stringify(calls.map((c) => c.url)));
    assert.deepEqual(obs.runs.map((r) => [r.id, r.path]), [[61, DRILL]]);
  });

  test("mobile-ota collection observes production mutators since the candidate's release run (GET only)", async () => {
    const policy = F.policy();
    const R = `/repos/${REPO}`;
    const [dp, rb] = policy.releaseCurrency.workflows;
    const wfRun = (id, w, over = {}) => ({ id, workflow_id: w.workflowId, path: w.workflowPath, display_title: "t", repository: { full_name: REPO }, head_repository: { full_name: REPO }, event: "workflow_dispatch", head_branch: "main", head_sha: F.OTHER_SHA, run_attempt: 1, status: "completed", conclusion: "success", created_at: F.iso(20), updated_at: F.iso(19), ...over });
    const release = (id, sha, hoursAgo) => ({ id, createdAt: F.iso(hoursAgo), artifacts: [{ name: "candidate-evidence-post-rollout", workflowRunId: id, content: { candidate: { sha } } }] });
    const snapshot = { evidence: { "production-release": { runs: [release(31, F.SHA, 50), release(32, F.OTHER_SHA, 10)] } } };
    const routes = {
      [`${R}/actions/workflows/${dp.workflowId}/runs`]: { body: { total_count: 2, workflow_runs: [wfRun(41, dp), wfRun(42, dp, { created_at: F.iso(61), updated_at: F.iso(60) })] } },
      [`${R}/actions/workflows/${rb.workflowId}/runs`]: { body: { total_count: 1, workflow_runs: [wfRun(51, rb, { display_title: "Rollback production — web none, backend all", updated_at: F.iso(5) })] } },
      [`${R}/actions/runs/41/jobs`]: { body: { total_count: 0, jobs: [] } },
      [`${R}/actions/runs/51/jobs`]: { body: { total_count: 1, jobs: [{ id: 7, name: "rollback", status: "completed", conclusion: "success", started_at: F.iso(5.2), completed_at: F.iso(5), run_attempt: 1 }] } },
    };
    const { impl, calls } = fakeFetch(routes);
    const client = createGitHubClient({ token: "t", fetchImpl: impl, sleep: async () => {} });
    const obs = await collectReleaseCurrency({ client, policy, snapshot, candidateSha: F.SHA });
    assert.deepEqual(obs.errors, []);
    assert.equal(obs.since, F.iso(50), "anchored on the candidate's release run, not another commit's");
    assert.deepEqual(obs.runs.map((r) => r.id).sort((a, b) => a - b), [41, 51], "runs finished before that release are not fetched");
    assert.ok(calls.every((c) => c.method === "GET"));
    // Nothing names the candidate: nothing to anchor (the core HOLDs).
    const none = await collectReleaseCurrency({ client, policy, snapshot: { evidence: { "production-release": { runs: [release(32, F.OTHER_SHA, 10)] } } }, candidateSha: F.SHA });
    assert.equal(none.since, null);
    assert.deepEqual(none.runs, []);
  });

  test("a client cannot be created without a token", () => {
    assert.throws(() => createGitHubClient({ token: "" }), /token/);
  });
});

// ── CLI ──────────────────────────────────────────────────────────────────────

describe("CLI", () => {
  const scratch = mkdtempSync(join(tmpdir(), "p01-cli-"));
  const run = (args, env = {}) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", env: { PATH: process.env.PATH, ...env } });
  const files = () => {
    const cand = F.candidate();
    const manifest = join(scratch, "release-manifest.json");
    writeFileSync(manifest, F.manifestBytes(cand.manifest.doc));
    const snapshot = join(scratch, "snapshot.json");
    writeFileSync(snapshot, JSON.stringify(F.completeSnapshot("pre-mutation")));
    return { manifest, snapshot };
  };
  const DB_MANIFEST = join(F.REPO_ROOT, "scripts", "ci", "db-certification-manifest.json");
  const base = (f, out, phase = "pre-mutation") => ["evaluate", "--phase", phase, "--sha", F.SHA, "--manifest", f.manifest, "--snapshot", f.snapshot, "--now", new Date(F.NOW).toISOString(), "--db-cert-manifest", DB_MANIFEST, "--scope-file", join(F.REPO_ROOT, "scripts", "ci", "production-release-scope.json"), "--out", out, ...Object.values(F.IMAGES).flatMap((i) => ["--image", i])];
  const ACTIONS_ENV = (workflow, runId = "900000001") => ({ GITHUB_ACTIONS: "true", GITHUB_RUN_ID: runId, GITHUB_RUN_ATTEMPT: "1", GITHUB_REPOSITORY: F.REPO, GITHUB_WORKFLOW_REF: `${F.REPO}/.github/workflows/${workflow}@refs/heads/main` });

  test("an offline reproduction (--snapshot) is never HMAC-signed and never verifies as a decision", () => {
    const f = files();
    const out = join(scratch, "offline.json");
    // Even with the key and Actions-looking variables in the environment.
    const r = run(base(f, out), { CANDIDATE_EVIDENCE_HMAC_KEY: F.HMAC_KEY, ...ACTIONS_ENV("deploy-production.yml") });
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const v = JSON.parse(readFileSync(out, "utf8"));
    assert.equal(v.decision, DECISION.PHASE_PASS, "the reproduction computes the same decision ...");
    assert.equal(v.evaluator.mode, "offline-snapshot");
    assert.equal(v.evaluator.workflowRef, null);
    assert.equal(v.integrity.hmac, null, "... but it is never signed");
    assert.match(r.stderr, /never HMAC-signed/);
    for (const env of [{ CANDIDATE_EVIDENCE_HMAC_KEY: F.HMAC_KEY }, {}]) {
      const bad = run(["verify", "--verdict", out, "--expect-sha", F.SHA, "--expect-phase", "pre-mutation", "--expect-decision", "PHASE_PASS"], env);
      assert.equal(bad.status, 1, bad.stdout);
    }
    // Tampering is still detected.
    writeFileSync(out, JSON.stringify({ ...v, decision: DECISION.ROLLOUT_VERIFIED }));
    const bad = run(["verify", "--verdict", out]);
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /altered after sealing/);
  });

  test("the offline forgery (hand-written snapshot => ROLLOUT_VERIFIED) is refused by verify, with or without a re-hash", () => {
    const f = files();
    writeFileSync(f.snapshot, JSON.stringify(F.completeSnapshot("post-rollout")));
    const pm = join(scratch, "pm.json");
    writeFileSync(pm, JSON.stringify(preMutationContext().preMutation.verdict));
    const post = join(scratch, "forged-post.json");
    const r = run([...base(f, post, "post-rollout"), "--pre-mutation-verdict", pm], { GITHUB_RUN_ID: String(F.CURRENT_RUN.id) });
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const forged = JSON.parse(readFileSync(post, "utf8"));
    assert.equal(forged.decision, DECISION.ROLLOUT_VERIFIED);
    const verifyArgs = (file) => ["verify", "--verdict", file, "--expect-sha", F.SHA, "--expect-phase", "post-rollout", "--expect-decision", "ROLLOUT_VERIFIED,ROLLOUT_VERIFIED_PARTIAL"];
    let v = run(verifyArgs(post));
    assert.equal(v.status, 1, v.stdout);
    assert.match(v.stderr, /offline-snapshot/);
    // The forger rewrites the evaluator to look online and re-hashes (no key).
    const rehashed = join(scratch, "forged-rehashed.json");
    writeFileSync(rehashed, JSON.stringify(sealVerdict({ ...forged, evaluator: F.evaluatorFor("post-rollout") })));
    v = run(verifyArgs(rehashed));
    assert.equal(v.status, 1, v.stdout);
    assert.match(v.stderr, /provenance not established/);
    v = run(verifyArgs(rehashed), { CANDIDATE_EVIDENCE_HMAC_KEY: F.HMAC_KEY });
    assert.equal(v.status, 1);
    assert.match(v.stderr, /no HMAC/);
    // A HOLD verdict can never authorize anything: integrity suffices.
    const hold = join(scratch, "hold-only.json");
    writeFileSync(hold, JSON.stringify(sealVerdict(evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("ci", (runs) => { runs[0].conclusion = "failure"; return runs; }) }) }))));
    assert.equal(run(["verify", "--verdict", hold, "--expect-decision", "HOLD"]).status, 0);
  });

  test("evaluate exits 1 on HOLD with one annotation per reason", () => {
    const f = files();
    writeFileSync(f.snapshot, JSON.stringify(F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("ci", (runs) => { runs[0].conclusion = "failure"; return runs; }) })));
    const out = join(scratch, "hold.json");
    const r = run(base(f, out));
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /Candidate evidence HOLD \(ci:run-failed\)/);
    assert.match(r.stderr, /never HMAC-signed/);
    assert.equal(JSON.parse(readFileSync(out, "utf8")).decision, DECISION.HOLD);
  });

  test("usage errors exit 2: --now outside offline mode, foreign repository, bad phase, missing token", () => {
    const f = files();
    const out = join(scratch, "x.json");
    assert.equal(run(["evaluate", "--phase", "pre-mutation", "--sha", F.SHA, "--out", out, "--now", "2026-01-01T00:00:00Z"], { GITHUB_TOKEN: "t" }).status, 2);
    assert.equal(run(base(f, out), { GITHUB_REPOSITORY: "someone/else" }).status, 2);
    assert.equal(run(["evaluate", "--phase", "yolo", "--sha", F.SHA, "--out", out]).status, 2);
    assert.equal(run(["evaluate", "--phase", "pre-mutation", "--sha", F.SHA, "--out", out, "--manifest", f.manifest]).status, 2);
    assert.equal(run(["evaluate", "--phase", "pre-mutation", "--sha", "abc", "--out", out]).status, 2);
    assert.equal(run(["verify"]).status, 2);
    assert.equal(run(["verify", "--run", "123"]).status, 2, "--run needs a phase");
  });

  test("verify --enforce-max-age refuses a verdict older than the phase's bound (consumed after an approval wait)", () => {
    const H = 3_600_000;
    const pre = sealVerdict(evaluate(), { hmacKey: F.HMAC_KEY });
    const at = (hoursAgo) => {
      const file = join(scratch, `pre-${hoursAgo}h.json`);
      writeFileSync(file, JSON.stringify(sealVerdict({ ...pre, generatedAt: new Date(Date.now() - hoursAgo * H).toISOString() }, { hmacKey: F.HMAC_KEY })));
      return file;
    };
    const args = (file, extra = []) => ["verify", "--verdict", file, "--expect-sha", F.SHA, "--expect-phase", "pre-mutation", "--expect-decision", "PHASE_PASS", ...extra];
    const env = { CANDIDATE_EVIDENCE_HMAC_KEY: F.HMAC_KEY };
    let r = run(args(at(0.5), ["--enforce-max-age"]), env);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.match(r.stdout, /within 4h/);
    r = run(args(at(50), ["--enforce-max-age"]), env);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /verdict is 50h old/);
    r = run(args(at(50), ["--max-age-hours", "72"]), env);
    assert.equal(r.status, 0, r.stderr);
    // Without a bound the old verdict still verifies (it is not a consumption).
    assert.equal(run(args(at(50)), env).status, 0);
    // The bound needs a phase whose policy sets it; a bad number is a usage error.
    assert.equal(run(["verify", "--verdict", at(1), "--enforce-max-age"], env).status, 2);
    assert.equal(run(args(at(1), ["--max-age-hours", "0"]), env).status, 2);
  });

  test("verify --expect-image: a rollout re-check refuses any image the verdict did not evaluate", () => {
    const pre = sealVerdict(evaluate(), { hmacKey: F.HMAC_KEY });
    const file = join(scratch, "pre-images.json");
    writeFileSync(file, JSON.stringify(pre));
    const env = { CANDIDATE_EVIDENCE_HMAC_KEY: F.HMAC_KEY };
    const args = (...images) => ["verify", "--verdict", file, "--expect-sha", F.SHA, "--expect-phase", "pre-mutation", "--expect-decision", "PHASE_PASS", ...images.flatMap((i) => ["--expect-image", i])];
    const evaluated = Object.values(F.IMAGES);
    assert.deepEqual([...pre.candidate.promotedImages].sort(), [...evaluated].sort());
    let r = run(args(...evaluated), env);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.equal(run(args(evaluated[0]), env).status, 0, "a subset of the evaluated images rolls out");
    const [repo] = evaluated[0].split("@");
    r = run(args(evaluated[0], `${repo}@sha256:${"e".repeat(64)}`), env);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /is not one the verdict evaluated/);
    // The pure check is the same rule.
    assert.deepEqual(checkVerdictExpectations(pre, { expectImages: evaluated }), []);
    assert.equal(checkVerdictExpectations({ ...pre, candidate: { ...pre.candidate, promotedImages: [] } }, { expectImages: [evaluated[0]] }).length, 1);
  });

  test("verify refuses a decision evaluated under another policy unless that policy is explicitly chosen (--policy)", () => {
    const pre = sealVerdict(evaluate(), { hmacKey: F.HMAC_KEY });
    const weakPath = join(scratch, "weak-policy.json");
    const weak = F.policy();
    weak.evidence = weak.evidence.filter((e) => e.id !== "security");
    writeFileSync(weakPath, JSON.stringify(weak, null, 2));
    const weakSha = sha256Hex(readFileSync(weakPath));
    const file = join(scratch, "weak-verdict.json");
    writeFileSync(file, JSON.stringify(sealVerdict({ ...pre, policy: { ...pre.policy, sha256: weakSha } }, { hmacKey: F.HMAC_KEY })));
    const env = { CANDIDATE_EVIDENCE_HMAC_KEY: F.HMAC_KEY };
    const expect = ["--expect-sha", F.SHA, "--expect-phase", "pre-mutation", "--expect-decision", "PHASE_PASS"];
    let r = run(["verify", "--verdict", file, ...expect], env);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, new RegExp(`evaluated under policy sha256 ${weakSha}, not the committed policy ${F.POLICY_SHA}`));
    r = run(["verify", "--verdict", file, ...expect, "--policy", weakPath], env);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /provenance: HMAC verified \(sealed by a CANDIDATE_EVIDENCE_HMAC_KEY holder — not run identity/);
    // The genuine verdict verifies under the committed policy.
    const good = join(scratch, "good-pre.json");
    writeFileSync(good, JSON.stringify(pre));
    assert.equal(run(["verify", "--verdict", good, ...expect], env).status, 0);
  });

  test("evaluate: a missing trusted DB-certification floor HOLDs (the floor defaults to the verifier's own manifest)", () => {
    const f = files();
    const out = join(scratch, "no-floor.json");
    const r = run([...base(f, out), "--db-cert-floor", join(scratch, "does-not-exist.json")]);
    assert.equal(r.status, 1, r.stderr);
    assert.ok(JSON.parse(readFileSync(out, "utf8")).reasonCodes.includes("db-certification:db-certification-floor-missing"));
    // Default floor: the committed manifest — the complete fixture passes.
    assert.equal(run(base(f, join(scratch, "default-floor.json"))).status, 0);
  });

  test("--not-applicable and --waiver drive the scope (partial, recorded)", () => {
    const f = files();
    writeFileSync(f.snapshot, JSON.stringify(F.completeSnapshot("pre-mutation", { skip: ["mobile-device-certification", "mobile-store-release"] })));
    const out = join(scratch, "partial.json");
    const r = run([...base(f, out), "--not-applicable", "mobile=web/backend-only emergency promotion, no store release", "--waiver", "restore-drill=bootstrap before the first drill receipt"]);
    assert.equal(r.status, 0, r.stderr);
    const v = JSON.parse(readFileSync(out, "utf8"));
    assert.equal(v.scope.mode, "emergency-partial");
    assert.deepEqual(v.scope.notApplicable.map((n) => n.component), ["mobile"]);
    assert.deepEqual(v.scope.waivers.map((w) => w.gate), ["restore-drill"]);
  });

  // ── online (inside Actions) against a faked Actions API ──────────────────
  describe("online evaluation, signing and run provenance (faked Actions API)", () => {
    const R = `/repos/${F.REPO}`;
    const nowIso = (hoursAgo) => new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
    const apiJob = (name, id, { started = 2.5, completed = 1.5 } = {}) => ({ id, name, status: "completed", conclusion: "success", started_at: nowIso(started), completed_at: nowIso(completed), run_attempt: 1 });
    const STAGING_RUN = 5555;
    const out = join(scratch, "online-verdict.json");
    const routes = {};
    const withFakeApi = async (fn) => {
      const saved = globalThis.fetch;
      globalThis.fetch = fakeFetch(routes).impl;
      const log = console.log;
      const err = console.error;
      const lines = [];
      console.log = (...a) => lines.push(a.join(" "));
      console.error = (...a) => lines.push(a.join(" "));
      try {
        return { code: await fn(), output: lines.join("\n") };
      } finally {
        globalThis.fetch = saved;
        console.log = log;
        console.error = err;
      }
    };
    // CI run for the candidate: every CI + P07 DB-certification job, attestation artifact.
    const ciDef = F.defOf("ci", "staging-certification");
    const dbDef = F.defOf("db-certification", "staging-certification");
    const names = [...ciDef.requiredJobs, ...ciDef.jobPatterns.map((p) => p.pattern.replace("*", "fixture")), ...dbDef.requiredJobs];
    const attZip = makeZip({ "db-certification-attestation.json": JSON.stringify(F.dbAttestation()) });
    Object.assign(routes, {
      [`${R}/actions/workflows/${ciDef.workflowId}/runs`]: { body: { total_count: 1, workflow_runs: [{ id: 4242, workflow_id: ciDef.workflowId, path: ciDef.workflowPath, repository: { full_name: F.REPO }, head_repository: { full_name: F.REPO }, event: "push", head_branch: "main", head_sha: F.SHA, run_attempt: 1, status: "completed", conclusion: "success", created_at: nowIso(3), updated_at: nowIso(1) }] } },
      [`${R}/actions/runs/4242/jobs`]: { body: { total_count: names.length, jobs: names.map((n, i) => apiJob(n, 100 + i)) } },
      [`${R}/actions/runs/4242/artifacts`]: { body: { total_count: 1, artifacts: [{ id: 77, name: "db-certification-attestation", digest: `sha256:${sha256Hex(attZip)}`, expired: false, created_at: nowIso(2), workflow_run: { id: 4242, head_sha: F.SHA } }] } },
      [`${R}/actions/artifacts/77/zip`]: { buffer: attZip },
    });
    const evalArgs = ["evaluate", "--phase", "staging-certification", "--sha", F.SHA, "--db-cert-manifest", DB_MANIFEST, "--out", out];
    const tokenEnv = { GITHUB_TOKEN: "t0ken-value" };

    test("inside the trusted workflow the verdict is online and HMAC-signed; an untrusted workflow ref HOLDs", async () => {
      let r = await withFakeApi(() => main(evalArgs, { ...tokenEnv, ...ACTIONS_ENV("deploy-staging.yml", String(STAGING_RUN)), CANDIDATE_EVIDENCE_HMAC_KEY: F.HMAC_KEY }, () => {}));
      assert.equal(r.code, 0, r.output);
      const v = JSON.parse(readFileSync(out, "utf8"));
      assert.equal(v.decision, DECISION.PHASE_PASS);
      assert.equal(v.evaluator.mode, "online");
      assert.equal(v.evaluator.runId, String(STAGING_RUN));
      assert.match(v.integrity.hmac.value, /^[0-9a-f]{64}$/);
      // Same evidence, evaluated by another workflow (not this phase's gate).
      const elsewhere = join(scratch, "elsewhere.json");
      r = await withFakeApi(() => main([...evalArgs.slice(0, -1), elsewhere], { ...tokenEnv, ...ACTIONS_ENV("ci.yml", "777") }, () => {}));
      assert.equal(r.code, 1, r.output);
      assert.ok(JSON.parse(readFileSync(elsewhere, "utf8")).reasonCodes.includes("evaluator:evaluator-untrusted"));
      // Outside Actions it is a local preview: computed, unsigned, not a decision.
      const preview = join(scratch, "preview.json");
      r = await withFakeApi(() => main([...evalArgs.slice(0, -1), preview], { ...tokenEnv, CANDIDATE_EVIDENCE_HMAC_KEY: F.HMAC_KEY }, () => {}));
      assert.equal(r.code, 0, r.output);
      const p = JSON.parse(readFileSync(preview, "utf8"));
      assert.equal(p.evaluator.mode, "online-local");
      assert.equal(p.integrity.hmac, null);
    });

    test("verify: HMAC with the key; without it only the run's own artifact (--run) or --same-run establishes provenance", async () => {
      const verdictBytes = readFileSync(out);
      const verdictZip = makeZip({ "staging-certification-verdict.json": verdictBytes.toString("utf8") });
      const stagingRun = { id: STAGING_RUN, workflow_id: 302713687, path: ".github/workflows/deploy-staging.yml", repository: { full_name: F.REPO }, head_repository: { full_name: F.REPO }, event: "workflow_run", head_branch: "main", head_sha: F.OTHER_SHA, run_attempt: 1, status: "completed", conclusion: "success", created_at: nowIso(1), updated_at: nowIso(0) };
      Object.assign(routes, {
        [`${R}/actions/runs/${STAGING_RUN}`]: { body: stagingRun },
        [`${R}/actions/runs/${STAGING_RUN}/jobs`]: { body: { total_count: 1, jobs: [apiJob("verify-candidate-ci", 900, { started: 0.5, completed: -0.1 })] } },
        [`${R}/actions/runs/${STAGING_RUN}/artifacts`]: { body: { total_count: 1, artifacts: [{ id: 88, name: "candidate-evidence-staging-certification", digest: `sha256:${sha256Hex(verdictZip)}`, expired: false, created_at: nowIso(0.1), workflow_run: { id: STAGING_RUN, head_sha: F.OTHER_SHA } }] } },
        [`${R}/actions/artifacts/88/zip`]: { buffer: verdictZip },
      });
      const expect = ["--expect-sha", F.SHA, "--expect-phase", "staging-certification", "--expect-decision", "PHASE_PASS"];
      let r = await withFakeApi(() => main(["verify", "--verdict", out, ...expect, "--require-signature"], { CANDIDATE_EVIDENCE_HMAC_KEY: F.HMAC_KEY }));
      assert.equal(r.code, 0, r.output);
      r = await withFakeApi(() => main(["verify", "--verdict", out, ...expect], {}));
      assert.equal(r.code, 1, r.output);
      assert.match(r.output, /provenance not established/);
      // Key-less provenance: read what the trusted run published.
      r = await withFakeApi(() => main(["verify", "--run", String(STAGING_RUN), ...expect], tokenEnv));
      assert.equal(r.code, 0, r.output);
      assert.match(r.output, /provenance: published by run 5555 \(artifact 88, API\)/);
      r = await withFakeApi(() => main(["verify", "--run", String(STAGING_RUN), "--verdict", out, ...expect], tokenEnv));
      assert.equal(r.code, 0, r.output);
      // A local copy that differs from the published one (re-sealed edit).
      const edited = join(scratch, "edited.json");
      writeFileSync(edited, JSON.stringify(sealVerdict({ ...JSON.parse(verdictBytes), generatedAt: new Date().toISOString() })));
      r = await withFakeApi(() => main(["verify", "--run", String(STAGING_RUN), "--verdict", edited, ...expect], tokenEnv));
      assert.equal(r.code, 1, r.output);
      assert.match(r.output, /differs from the one run 5555 published/);
      // --same-run: only inside the run that produced it.
      r = await withFakeApi(() => main(["verify", "--verdict", out, ...expect, "--same-run"], { GITHUB_ACTIONS: "true", GITHUB_RUN_ID: String(STAGING_RUN) }));
      assert.equal(r.code, 0, r.output);
      r = await withFakeApi(() => main(["verify", "--verdict", out, ...expect, "--same-run"], { GITHUB_ACTIONS: "true", GITHUB_RUN_ID: "1" }));
      assert.equal(r.code, 1, r.output);
      // The "run" is some other workflow (e.g. a CI run uploading a look-alike artifact).
      routes[`${R}/actions/runs/${STAGING_RUN}`] = { body: { ...stagingRun, path: ".github/workflows/ci.yml", workflow_id: 299163572 } };
      r = await withFakeApi(() => main(["verify", "--run", String(STAGING_RUN), ...expect], tokenEnv));
      assert.equal(r.code, 1, r.output);
      assert.match(r.output, /not the staging-certification evaluator/);
      routes[`${R}/actions/runs/${STAGING_RUN}`] = { body: stagingRun };
      // Operator surfaces read the same verdict through the API (no key) with
      // run-identity provenance — but a staging-certification PHASE_PASS is
      // never rendered as the PRODUCTION decision (review finding: it was).
      const loaded = await withFakeApi(() => loadVerdictForSurface({ CANDIDATE_EVIDENCE_RUN_ID: String(STAGING_RUN), CANDIDATE_EVIDENCE_PHASE: "staging-certification", ...tokenEnv }));
      assert.equal(loaded.code.provenance.ok, true, JSON.stringify(loaded.code.provenance));
      assert.equal(loaded.code.verdict.decision, DECISION.PHASE_PASS);
      assert.equal(loaded.code.policySha256, F.POLICY_SHA, "the surface compares against the committed policy");
      const section = productionDecisionSection({ ...loaded.code, expectSha: F.SHA });
      assert.equal(section.decision, DECISION.HOLD, section.markdown);
      assert.match(section.markdown, /Rollout verification: HOLD\*\* — not the production rollout verdict \(staging-certification verdict for staging\)/);
    });
  });

  test("cleanup", () => rmSync(scratch, { recursive: true, force: true }));
});

// ── carried merge evidence (policy carryForward) ─────────────────────────────

describe("carried merge evidence: the verifier resolves the PR run itself and judges it like a full run (carryForward)", () => {
  const TREE = "a1b2c3d4".repeat(5);
  const OTHER_TREE = "d4c3b2a1".repeat(5);
  const PR_HEAD = "5eed5eed".repeat(5);
  // The synthetic merge commit the PR run checked out (what its P07 attestation names).
  const PR_MERGE = "4e4e4e4e".repeat(5);
  const PR_NUMBER = 42;
  const CARRY_IDS = ["ci", "db-certification", "e2e-api-ui"];
  const CF = () => F.policy().carryForward;

  const policyIn = (mode) => {
    const p = F.policy();
    p.carryForward.mode = mode;
    return p;
  };
  const ciPlan = (mode = "full") => {
    const body = { schema: "aivo.ci-plan/v1", mode, headSha: PR_HEAD };
    return { ...body, digest: ciPlanDigest(body) };
  };
  const pull = (over = {}) => ({ number: PR_NUMBER, state: "closed", mergedAt: F.iso(1.5), mergeCommitSha: F.SHA, headSha: PR_HEAD, headRepository: F.REPO, baseRef: "main", baseRepository: F.REPO, ...over });

  /** A green, full-mode PR run of `def` for the PR head, with its tested-tree and plan artifacts. */
  function prRun(def) {
    const run = F.goodRun(def, { overrides: { event: "pull_request", headBranch: "feature/carry", headSha: PR_HEAD, displayTitle: `PR #${PR_NUMBER}` } });
    for (const a of run.artifacts) {
      a.workflowRunHeadSha = PR_HEAD;
      if (a.name === "db-certification-attestation") a.content = F.dbAttestation({ sha: PR_MERGE });
    }
    run.artifacts.push(F.artifact(run, CF().testedTreeArtifact.name, TREE), F.artifact(run, CF().planArtifact.name, ciPlan()));
    return run;
  }

  /** The candidate's main push run as the carry job leaves it: suites skipped, marker green, carry.json uploaded. */
  function carrierRun(def, source) {
    const run = F.goodRun(def);
    for (const j of run.jobs) j.conclusion = "skipped";
    run.jobs.push(F.job(CF().markerJob, { startedHoursAgo: 1.2, completedHoursAgo: 1 }));
    run.artifacts = [F.artifact(run, CF().carryArtifact.name, { sourceRunId: source.id, sourceAttempt: source.runAttempt, prNumber: PR_NUMBER, testedTree: TREE }, { createdHoursAgo: 1.1 })];
    return run;
  }
  const pointerOf = (parts) => parts.carrier.artifacts[0].content;

  /** A pre-mutation snapshot whose carried evidence ids stand on PR runs; `edit(parts)` adjusts evidence `only`. */
  function carriedSnapshot({ only = null, edit = null } = {}) {
    const snapshot = F.completeSnapshot("pre-mutation");
    for (const id of CARRY_IDS) {
      const def = F.defOf(id);
      const source = prRun(def);
      const parts = { def, source, carrier: carrierRun(def, source) };
      parts.carry = { carrierRunId: parts.carrier.id, candidateTree: TREE, pulls: [pull()], resolvedRuns: [source], sourceRun: source, commitTrees: { [PR_MERGE]: TREE }, errors: [] };
      if (edit && id === only) edit(parts);
      snapshot.evidence[id] = { runs: [parts.carrier], errors: [], ...(parts.carry ? { carry: parts.carry } : {}) };
    }
    return snapshot;
  }

  const evaluateIn = (mode, snapshot, policy = policyIn(mode)) =>
    evaluateCandidate({
      policy,
      policySha256: F.POLICY_SHA,
      phase: "pre-mutation",
      candidate: F.candidate(),
      scope: F.fullScope(),
      snapshot,
      context: { dbCertification: F.DB_CERT, dbCertificationFloor: F.DB_CERT },
      currentRun: F.CURRENT_RUN,
      evaluator: F.evaluatorFor("pre-mutation"),
      now: F.NOW,
    });
  const carriedCodes = (v, id) => v.evidence.find((e) => e.id === id).carryForward.reasons.map((r) => r.code);

  /** One adverse edit to evidence `id`'s carry: HOLD for `code` when enforced, and recorded (never decided on) in shadow. */
  function assertCarryHolds(id, edit, code) {
    const enforced = evaluateIn("enforce", carriedSnapshot({ only: id, edit }));
    assert.equal(enforced.decision, DECISION.HOLD);
    const e = enforced.evidence.find((x) => x.id === id);
    assert.equal(e.carryForward.carry, "HOLD");
    assert.equal(e.status, "HOLD");
    assert.ok(carriedCodes(enforced, id).includes(code), `expected carried ${code} in ${JSON.stringify(carriedCodes(enforced, id))}`);
    has(enforced, `${id}:${code}`);
    // The other carried evidence stays valid: only the adverse one holds.
    for (const other of CARRY_IDS.filter((x) => x !== id)) assert.equal(enforced.evidence.find((x) => x.id === other).carryForward.carry, "PASS", other);
    const shadow = evaluateIn("shadow", carriedSnapshot({ only: id, edit }));
    assert.equal(shadow.decision, DECISION.HOLD);
    assert.equal(shadow.carryForward.decidedOn, "normal");
    assert.equal(shadow.carryForward.carriedDecision, DECISION.HOLD);
    assert.ok(shadow.carryForward.carriedReasonCodes.includes(`${id}:${code}`));
    assert.ok(!codes(shadow).some((c) => c.includes(":carry-")), "shadow mode never decides on a carry reason");
    return enforced;
  }

  test("the committed policy declares carryForward in shadow mode for ci, db-certification and e2e-api-ui", () => {
    const cf = CF();
    assert.equal(cf.mode, "shadow");
    assert.deepEqual(cf.evidence, ["ci", "db-certification", "e2e-api-ui"]);
    assert.deepEqual(cf.sourceEvents, ["pull_request", "pull_request_review"]);
    assert.equal(cf.markerJob, "evidence-carry-forward");
    for (const key of ["carryArtifact", "testedTreeArtifact", "planArtifact"]) assert.ok(cf[key].name && cf[key].file, key);
    // The staging-certification branch overrides are untouched.
    for (const id of ["ci", "db-certification"]) assert.deepEqual(F.policy().evidence.find((e) => e.id === id).phaseOverrides["staging-certification"].branches, ["main", "claude/**"]);
  });

  test("policy validation refuses a malformed carryForward", () => {
    const bad = (mutate) => {
      const p = F.policy();
      mutate(p.carryForward);
      return validatePolicy(p).join("\n");
    };
    assert.match(bad((cf) => (cf.mode = "on")), /carryForward\.mode must be one of shadow, enforce/);
    assert.match(bad((cf) => (cf.evidence = [])), /carryForward\.evidence must list distinct evidence ids/);
    assert.match(bad((cf) => (cf.evidence = ["staging"])), /only head_sha evidence can be carried/);
    assert.match(bad((cf) => (cf.sourceEvents = ["push"])), /carryForward\.sourceEvents must list distinct events/);
    assert.match(bad((cf) => (cf.sourceEvents = ["pull_request_target"])), /carryForward\.sourceEvents/);
    assert.match(bad((cf) => (cf.markerJob = "")), /carryForward\.markerJob/);
    assert.match(bad((cf) => delete cf.planArtifact), /carryForward\.planArtifact needs \{name, file\}/);
    assert.match(bad((cf) => (cf.planArtifact.name = cf.carryArtifact.name)), /need distinct names/);
    assert.match(bad((cf) => (cf.carryArtifact.file = "carry.txt")), /carryArtifact\.file must be a \.json file/);
    const p = F.policy();
    p.carryForward = "yes";
    assert.match(validatePolicy(p).join("\n"), /carryForward must be an object/);
  });

  test("enforce mode accepts a valid carry", () => {
    const v = evaluateIn("enforce", carriedSnapshot());
    assert.equal(v.decision, DECISION.PHASE_PASS, JSON.stringify(v.reasons));
    for (const id of CARRY_IDS) {
      const e = v.evidence.find((x) => x.id === id);
      assert.equal(e.status, "PASS", id);
      assert.equal(e.carryForward.carry, "PASS", id);
      assert.equal(e.carryForward.normalStatus, "HOLD", id);
      assert.equal(e.carryForward.prNumber, PR_NUMBER);
      assert.equal(e.carryForward.testedTree, TREE);
      assert.equal(e.carryForward.source.event, "pull_request");
      assert.ok(e.carryForward.normalReasons.some((r) => r.code === REASON.JOB_SKIPPED), `${id} records the full-run verdict it replaced`);
    }
    // The carried P07 attestation is still judged (counts, floors) against the tested commit.
    assert.equal(v.evidence.find((x) => x.id === "db-certification").carryForward.source.facts["db-certification-attestation"].verdict, "PASS");
    assert.equal(v.carryForward.decidedOn, "carried");
    assert.equal(v.carryForward.normalDecision, DECISION.HOLD);
    assert.equal(v.carryForward.carriedDecision, DECISION.PHASE_PASS);
    assert.ok(v.carryForward.normalReasonCodes.includes("ci:job-skipped"));
    assert.match(renderVerdictMarkdown(v), /carry-forward \(enforce\): decided on the carried verdict — normal HOLD, carried PHASE_PASS \(DISAGREE\)/);
  });

  test("shadow mode records a valid carry and its disagreement but decides on the full-run verdict", () => {
    const v = evaluateIn("shadow", carriedSnapshot());
    assert.equal(v.decision, DECISION.HOLD);
    has(v, "ci:job-skipped");
    assert.deepEqual(v.carryForward, {
      mode: "shadow",
      decidedOn: "normal",
      normalDecision: DECISION.HOLD,
      carriedDecision: DECISION.PHASE_PASS,
      disagreement: true,
      evidence: v.carryForward.evidence,
      carriedReasonCodes: [],
    });
    for (const row of v.carryForward.evidence) {
      assert.equal(row.carry, "PASS");
      assert.equal(row.normalStatus, "HOLD");
      assert.equal(row.carriedStatus, "PASS");
      assert.equal(row.disagreement, true);
      assert.equal(v.evidence.find((e) => e.id === row.id).status, "HOLD", "the entry keeps its full-run status");
    }
  });

  test("tree mismatch HOLDs: the source run tested a tree the candidate does not have", () => {
    assertCarryHolds("ci", (p) => (p.carry.candidateTree = OTHER_TREE), REASON.CARRY_TREE_MISMATCH);
  });

  test("a PR merged into a different SHA HOLDs", () => {
    assertCarryHolds("ci", (p) => (p.carry.pulls = [pull({ mergeCommitSha: F.OTHER_SHA })]), REASON.CARRY_PR_NOT_MERGED);
  });

  test("a source plan of mode affected HOLDs", () => {
    assertCarryHolds("e2e-api-ui", (p) => (p.source.artifacts.find((a) => a.name === CF().planArtifact.name).content = ciPlan("affected")), REASON.CARRY_PLAN_NOT_FULL);
  });

  test("a required job skipped in the source run HOLDs", () => {
    assertCarryHolds("ci", (p) => setJob(p.source, "verify-test", { conclusion: "skipped" }), REASON.JOB_SKIPPED);
  });

  test("an earlier source attempt failed and a re-run went green: HOLDs (a failure turned green is never carried)", () => {
    const v = assertCarryHolds(
      "ci",
      (p) => {
        Object.assign(p.source, { runAttempt: 2, runStartedAt: F.iso(3.5), previousAttempts: [{ attempt: 1, status: "completed", conclusion: "failure", runStartedAt: F.iso(4), jobs: [] }] });
        pointerOf(p).sourceAttempt = 2;
      },
      REASON.CARRY_SOURCE_ATTEMPT_FAILING,
    );
    assert.ok(!carriedCodes(v, "ci").includes(REASON.CARRY_POINTER_DISAGREES), "the pointer names the green attempt");
  });

  test("expired source artifacts HOLD and report the retention in effect", () => {
    const v = assertCarryHolds(
      "ci",
      (p) => Object.assign(p.source.artifacts.find((a) => a.name === CF().testedTreeArtifact.name), { expired: true, expiresAt: F.iso(0.5) }),
      REASON.CARRY_ARTIFACT_EXPIRED,
    );
    const detail = v.evidence.find((e) => e.id === "ci").carryForward.reasons.find((r) => r.code === REASON.CARRY_ARTIFACT_EXPIRED).detail;
    assert.match(detail, /tested-tree of run \d+ expired \(retention in effect 0\.08 day\(s\); expired /);
  });

  test("a pointer to a run of another workflow HOLDs", () => {
    const v = assertCarryHolds(
      "ci",
      (p) => {
        const other = prRun(F.defOf("security"));
        p.carry.sourceRun = other;
        pointerOf(p).sourceRunId = other.id;
      },
      REASON.IDENTITY_WORKFLOW_MISMATCH,
    );
    assert.ok(carriedCodes(v, "ci").includes(REASON.CARRY_POINTER_DISAGREES));
  });

  test("a pointer to a push run on a non-main branch HOLDs", () => {
    assertCarryHolds(
      "ci",
      (p) => {
        const push = prRun(p.def);
        Object.assign(push, { event: "push", headBranch: "feature/carry" });
        p.carry.sourceRun = push;
        pointerOf(p).sourceRunId = push.id;
      },
      REASON.CARRY_EVENT_NOT_ALLOWED,
    );
  });

  test("a pointer that disagrees with the run the verifier resolves itself HOLDs", () => {
    assertCarryHolds(
      "ci",
      (p) => {
        const newer = prRun(p.def);
        newer.createdAt = F.iso(3.5);
        p.carry.resolvedRuns = [p.source, newer];
      },
      REASON.CARRY_POINTER_DISAGREES,
    );
  });

  test("enforce mode with no carry still requires the full run: skipped required jobs HOLD", () => {
    const v = evaluateIn(
      "enforce",
      carriedSnapshot({
        only: "ci",
        edit: (p) => {
          p.carrier.jobs = p.carrier.jobs.filter((j) => j.name !== CF().markerJob);
          p.carrier.artifacts = [];
          p.carry = null;
        },
      }),
    );
    assert.equal(v.decision, DECISION.HOLD);
    has(v, "ci:job-skipped");
    const e = v.evidence.find((x) => x.id === "ci");
    assert.equal(e.carryForward.carry, "ABSENT");
    assert.equal(e.status, "HOLD");
  });

  test("enforce mode with no carry accepts a green full run exactly as today", () => {
    const v = evaluateIn("enforce", F.completeSnapshot("pre-mutation"));
    assert.equal(v.decision, DECISION.PHASE_PASS, JSON.stringify(v.reasons));
    assert.ok(v.carryForward.evidence.every((r) => r.carry === "ABSENT" && r.normalStatus === "PASS" && r.carriedStatus === "PASS"));
    assert.equal(v.carryForward.disagreement, false);
  });

  test("shadow mode: no existing fixture's verdict changes (decision, reasons and every evidence status equal the policy without carryForward)", () => {
    const without = F.policy();
    delete without.carryForward;
    const scenarios = [];
    for (const phase of PHASES) scenarios.push([phase, () => F.completeSnapshot(phase)]);
    scenarios.push(["pre-mutation", () => F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("ci", (runs) => (setJob(runs[0], "verify-test", { conclusion: "failure" }), runs)) })]);
    scenarios.push(["pre-mutation", () => F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("db-certification", (runs) => ((runs[0].artifacts = []), runs)) })]);
    scenarios.push(["pre-mutation", () => F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("e2e-api-ui", (runs) => (Object.assign(runs[0], { status: "in_progress", conclusion: null }), runs)) })]);
    scenarios.push(["pre-mutation", () => carriedSnapshot()]);
    scenarios.push(["pre-mutation", () => carriedSnapshot({ only: "ci", edit: (p) => (p.carry.candidateTree = OTHER_TREE) })]);
    for (const [phase, snap] of scenarios) {
      const snapshot = snap();
      const run = (policy) =>
        evaluateCandidate({ policy, policySha256: F.POLICY_SHA, phase, candidate: F.candidate(), scope: F.fullScope(), snapshot: structuredClone(snapshot), context: { dbCertification: F.DB_CERT, dbCertificationFloor: F.DB_CERT }, currentRun: F.CURRENT_RUN, evaluator: F.evaluatorFor(phase), now: F.NOW });
      const committed = run(F.policy());
      const baseline = run(without);
      assert.equal(committed.decision, baseline.decision, phase);
      assert.deepEqual(committed.reasonCodes, baseline.reasonCodes, phase);
      assert.deepEqual(committed.reasons, baseline.reasons, phase);
      assert.deepEqual(committed.evidence.map((e) => [e.id, e.status, e.reasons]), baseline.evidence.map((e) => [e.id, e.status, e.reasons]), phase);
      assert.equal(baseline.carryForward, undefined);
    }
  });

  test("fetch layer: resolves the carry with GETs only — carry.json, tree(C), the merged PR, the PR head's runs and the source run", async () => {
    const R = `/repos/${F.REPO}`;
    const def = F.defOf("e2e-api-ui");
    const policy = { ...policyIn("enforce"), evidence: F.policy().evidence.filter((e) => e.id === "e2e-api-ui"), postRolloutQuiescence: undefined, releaseCurrency: undefined };
    const apiRun = (over) => ({ workflow_id: def.workflowId, path: def.workflowPath, repository: { full_name: F.REPO }, head_repository: { full_name: F.REPO }, run_attempt: 1, status: "completed", conclusion: "success", created_at: F.iso(4), updated_at: F.iso(1), ...over });
    const job = (name, id, conclusion = "success", started = 3, completed = 2) => ({ id, name, status: "completed", conclusion, started_at: F.iso(started), completed_at: F.iso(completed), run_attempt: 1 });
    const zipOf = (file, text) => makeZip({ [file]: text });
    const carryZip = zipOf("carry.json", JSON.stringify({ sourceRunId: 702, sourceAttempt: 1, prNumber: PR_NUMBER, testedTree: TREE }));
    const treeZip = zipOf("tested-tree.txt", `${TREE}\n`);
    const planZip = zipOf("plan.json", JSON.stringify(ciPlan()));
    const art = (id, name, runId, headSha, zip, created) => ({ id, name, digest: `sha256:${sha256Hex(zip)}`, expired: false, created_at: F.iso(created), expires_at: F.iso(created - 24 * 14), workflow_run: { id: runId, head_sha: headSha } });
    const carrier = apiRun({ id: 701, event: "push", head_branch: "main", head_sha: F.SHA });
    const source = apiRun({ id: 702, event: "pull_request", head_branch: "feature/carry", head_sha: PR_HEAD });
    const routes = {
      [`${R}/actions/workflows/${def.workflowId}/runs`]: (u) => {
        const head = u.searchParams.get("head_sha");
        const event = u.searchParams.get("event");
        const runs = head === F.SHA && !event ? [carrier] : head === PR_HEAD && event === "pull_request" ? [source] : [];
        return { body: { total_count: runs.length, workflow_runs: runs } };
      },
      [`${R}/actions/runs/701/jobs`]: { body: { total_count: 7, jobs: [...def.requiredJobs.map((n, i) => job(n, 10 + i, "skipped")), job(CF().markerJob, 30, "success", 1.2, 1)] } },
      [`${R}/actions/runs/701/artifacts`]: { body: { total_count: 1, artifacts: [art(81, CF().carryArtifact.name, 701, F.SHA, carryZip, 1.1)] } },
      [`${R}/actions/artifacts/81/zip`]: { buffer: carryZip },
      [`${R}/git/commits/${F.SHA}`]: { body: { sha: F.SHA, tree: { sha: TREE } } },
      [`${R}/commits/${F.SHA}/pulls`]: { body: [{ number: PR_NUMBER, state: "closed", merged_at: F.iso(1.5), merge_commit_sha: F.SHA, head: { sha: PR_HEAD, repo: { full_name: F.REPO } }, base: { ref: "main", repo: { full_name: F.REPO } } }] },
      [`${R}/actions/runs/702`]: { body: source },
      [`${R}/actions/runs/702/jobs`]: { body: { total_count: 6, jobs: def.requiredJobs.map((n, i) => job(n, 40 + i)) } },
      [`${R}/actions/runs/702/artifacts`]: { body: { total_count: 2, artifacts: [art(82, CF().testedTreeArtifact.name, 702, PR_HEAD, treeZip, 2.5), art(83, CF().planArtifact.name, 702, PR_HEAD, planZip, 2.5)] } },
      [`${R}/actions/artifacts/82/zip`]: { buffer: treeZip },
      [`${R}/actions/artifacts/83/zip`]: { buffer: planZip },
    };
    const { impl, calls } = fakeFetch(routes);
    const snapshot = await collectSnapshot({ client: createGitHubClient({ token: "t", fetchImpl: impl, sleep: async () => {} }), policy, phase: "pre-mutation", candidateSha: F.SHA, now: F.NOW });
    assert.ok(calls.every((c) => c.method === "GET"), "the verifier must only read");
    const carry = snapshot.evidence["e2e-api-ui"].carry;
    assert.deepEqual(carry.errors, []);
    assert.equal(carry.carrierRunId, 701);
    assert.equal(carry.candidateTree, TREE);
    assert.equal(carry.pulls[0].mergeCommitSha, F.SHA);
    assert.deepEqual(carry.resolvedRuns.map((r) => r.id), [702]);
    assert.equal(carry.sourceRun.id, 702);
    assert.equal(carry.sourceRun.artifacts.find((a) => a.name === "tested-tree").content, TREE);
    assert.equal(carry.sourceRun.artifacts.find((a) => a.name === "tested-tree").expiresAt, F.iso(2.5 - 24 * 14));
    const v = evaluateIn("enforce", snapshot, policy);
    const e = v.evidence.find((x) => x.id === "e2e-api-ui");
    assert.equal(e.carryForward.carry, "PASS", JSON.stringify(e.carryForward.reasons));
    assert.equal(e.status, "PASS");
    assert.equal(v.decision, DECISION.PHASE_PASS, JSON.stringify(v.reasons));
  });
});
