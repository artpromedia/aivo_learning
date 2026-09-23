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
//   emergency partial never yields FULL_PRODUCTION_GO; a tampered verdict
//   fails verification.
//
// Run: node --test scripts/ci/__tests__/verify-candidate-evidence.test.mjs
// =============================================================================

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import zlib from "node:zlib";
import {
  DECISION,
  REASON,
  assessVerdictForSurface,
  canonicalJson,
  checkVerdictExpectations,
  evaluateCandidate,
  globMatch,
  productionDecisionSection,
  renderVerdictMarkdown,
  requiredEvidence,
  resolveScope,
  sealVerdict,
  sha256Hex,
  validatePolicy,
  verifyVerdictIntegrity,
} from "../candidate-evidence-core.mjs";
import {
  collectSnapshot,
  createGitHubClient,
  normalizeRun,
  pickZipEntry,
  readZipEntries,
} from "../candidate-evidence-github.mjs";
import * as F from "../__fixtures__/candidate-evidence/fixtures.mjs";

const CLI = join(F.REPO_ROOT, "scripts", "ci", "verify-candidate-evidence.mjs");

function evaluate({ phase = "pre-mutation", snapshot, cand = F.candidate(), scope = F.fullScope(), context = {}, now = F.NOW, currentRun = F.CURRENT_RUN, evaluatorRunId = F.CURRENT_RUN.id } = {}) {
  return evaluateCandidate({
    policy: F.policy(),
    policySha256: F.POLICY_SHA,
    phase,
    candidate: cand,
    scope,
    snapshot: snapshot ?? F.completeSnapshot(phase, { cand }),
    context: { dbCertification: F.DB_CERT, ...context },
    currentRun,
    evaluator: { runId: String(evaluatorRunId) },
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
    assert.ok(checkVerdictExpectations(pre, { expectDecisions: [DECISION.FULL_PRODUCTION_GO] }).length > 0);
    // Post-rollout without this run's rollout evidence / pre-mutation verdict HOLDs.
    const post = evaluate({ phase: "post-rollout", snapshot: F.completeSnapshot("pre-mutation") });
    assert.equal(post.decision, DECISION.HOLD);
    has(post, "production-rollout:evidence-unobservable");
    has(post, "pre-mutation-verdict:pre-mutation-verdict-missing");
  });

  test("post-rollout with full scope and every component => FULL_PRODUCTION_GO", () => {
    const v = evaluate({ phase: "post-rollout", context: preMutationContext() });
    assert.equal(v.decision, DECISION.FULL_PRODUCTION_GO, JSON.stringify(v.reasons, null, 2));
    assert.deepEqual(checkVerdictExpectations(v, { expectPhase: "post-rollout", expectDecisions: [DECISION.FULL_PRODUCTION_GO] }), []);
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
    assert.equal(v.evidence.find((e) => e.id === "ci").status, "PASS", "the rest of CI is green");
    has(v, "db-certification:job-missing");
    has(v, "db-certification:artifact-missing");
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

// ── scope ────────────────────────────────────────────────────────────────────

describe("scope: explicit, justified, never a full GO when partial", () => {
  const mobileNA = () => F.fullScope({ notApplicable: [{ component: "mobile", justification: "web/backend-only emergency: no store release in this promotion", source: "dispatch" }] });

  test("an emergency partial (justified mobile N/A) yields PARTIAL_SCOPED_GO and NEVER FULL_PRODUCTION_GO", () => {
    const scope = mobileNA();
    assert.equal(scope.mode, "emergency-partial");
    assert.deepEqual(scope.problems, []);
    const v = evaluate({ phase: "post-rollout", scope, context: preMutationContext({ scope }), snapshot: F.completeSnapshot("post-rollout", { skip: scopeSkips(scope) }) });
    assert.equal(v.decision, DECISION.PARTIAL_SCOPED_GO, JSON.stringify(v.reasons, null, 2));
    for (const e of v.evidence.filter((x) => x.component === "mobile")) assert.equal(e.status, "NOT_APPLICABLE");
    // Even with every mobile artifact present, partial stays partial.
    const all = evaluate({ phase: "post-rollout", scope, context: preMutationContext({ scope }) });
    assert.equal(all.decision, DECISION.PARTIAL_SCOPED_GO);
    // A forged verdict claiming FULL on a partial scope is rejected by consumers.
    assert.ok(checkVerdictExpectations({ ...all, decision: DECISION.FULL_PRODUCTION_GO }, {}).some((p) => /non-full scope/.test(p)));
  });

  test("existing-gate waivers (restore drill, governance, Clerk) cap the decision at partial", () => {
    const scope = F.fullScope({ waivers: [{ gate: "restore-drill", justification: "bootstrap: first drill receipt not yet published" }] });
    assert.equal(scope.mode, "emergency-partial");
    const v = evaluate({ phase: "post-rollout", scope, context: preMutationContext({ scope }) });
    assert.equal(v.decision, DECISION.PARTIAL_SCOPED_GO);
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
    assert.equal(v.decision, DECISION.PARTIAL_SCOPED_GO, JSON.stringify(v.reasons, null, 2));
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
    const edited = { ...sealed, decision: DECISION.FULL_PRODUCTION_GO };
    assert.match(verifyVerdictIntegrity(edited, { hmacKey: F.HMAC_KEY }).errors.join(), /altered after sealing/);
    const rehashed = sealVerdict({ ...sealed, decision: DECISION.FULL_PRODUCTION_GO }); // attacker without the key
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

  test("the production decision section: absent/unreadable/tampered/foreign => HOLD; valid => verbatim", () => {
    assert.equal(productionDecisionSection({}).decision, DECISION.HOLD);
    assert.match(productionDecisionSection({}).markdown, /HOLD — not established/);
    assert.equal(productionDecisionSection({ source: "x.json", readError: "ENOENT" }).decision, DECISION.HOLD);
    const good = fullGo();
    const ok = productionDecisionSection({ source: "post.json", verdict: good, expectSha: F.SHA, hmacKey: F.HMAC_KEY });
    assert.equal(ok.decision, DECISION.FULL_PRODUCTION_GO);
    assert.match(ok.markdown, /Production decision: FULL_PRODUCTION_GO\*\* \(post-rollout\)/);
    assert.match(ok.markdown, /verify-candidate-evidence\.mjs verify --verdict/);
    const tampered = productionDecisionSection({ source: "post.json", verdict: { ...good, scope: { ...good.scope, mode: "full" }, decision: DECISION.FULL_PRODUCTION_GO, generatedAt: "2020-01-01T00:00:00.000Z" }, hmacKey: F.HMAC_KEY });
    assert.equal(tampered.decision, DECISION.HOLD);
    assert.match(tampered.markdown, /INVALID/);
    assert.equal(productionDecisionSection({ source: "post.json", verdict: good, expectSha: F.OTHER_SHA }).decision, DECISION.HOLD);
    assert.equal(productionDecisionSection({ source: "post.json", verdict: good, expectSha: F.SHA.slice(0, 12) }).decision, DECISION.FULL_PRODUCTION_GO, "a short snapshot id binds by prefix");
    // A HOLD verdict stays HOLD on every surface.
    const hold = sealVerdict(evaluate({ snapshot: F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("ci", (runs) => { runs[0].conclusion = "failure"; return runs; }) }) }));
    assert.equal(assessVerdictForSurface(hold).decision, DECISION.HOLD);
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
      assert.match(md, /Production decision: FULL_PRODUCTION_GO/);
      assert.match(md, /\| production-rollout \| PASS \|/);
      writeFileSync(verdictFile, JSON.stringify({ ...good, decision: DECISION.FULL_PRODUCTION_GO, reasons: [], candidate: { ...good.candidate, sha: F.OTHER_SHA } }));
      r = gen({ CANDIDATE_EVIDENCE_VERDICT: verdictFile });
      md = readFileSync(join(dir, "report.md"), "utf8");
      assert.match(md, /Production decision: HOLD\*\* — verdict INVALID/);
      r = gen({});
      md = readFileSync(join(dir, "report.md"), "utf8");
      assert.match(md, /Production decision: HOLD — not established/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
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
  const REPO = "artpromedia/AIVO-LEARNING-ENTERPRISE-READY";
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
    const policy = { ...F.policy(), evidence: F.policy().evidence.filter((e) => e.id === "db-certification") };
    const att = F.dbAttestation();
    const zip = makeZip({ "db-certification-attestation.json": JSON.stringify(att) });
    const good = `sha256:${sha256Hex(zip)}`;
    const ciRun = apiRun({ id: 777, workflow_id: 299163572, path: ".github/workflows/ci.yml" });
    const job = (name, id) => ({ id, name, status: "completed", conclusion: "success", started_at: F.iso(3), completed_at: F.iso(2), run_attempt: 1 });
    const routes = {
      "/repos/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/workflows/299163572/runs": { body: { total_count: 1, workflow_runs: [ciRun] } },
      "/repos/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/777/jobs": { body: { total_count: 3, jobs: [job("db-certification-family", 1), job("db-certification-iep", 2), job("db-certification", 3)] } },
      "/repos/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/777/artifacts": { body: { total_count: 1, artifacts: [{ id: 91, name: "db-certification-attestation", digest: good, expired: false, created_at: F.iso(2.5), workflow_run: { id: 777, head_sha: F.SHA } }] } },
      "/repos/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/artifacts/91/zip": { status: 302, headers: { location: "https://blob.example.net/a.zip?sig=secret-signature" } },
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
    const v = evaluateCandidate({ policy, policySha256: "x", phase: "pre-mutation", candidate: F.candidate(), scope: resolveScope({ policy }), snapshot, context: { dbCertification: F.DB_CERT }, now: F.NOW });
    assert.equal(v.evidence[0].status, "PASS", JSON.stringify(v.reasons));

    // A blob whose bytes do not match the API digest is unreadable, not trusted.
    routes["https://blob.example.net/a.zip"] = { buffer: makeZip({ "db-certification-attestation.json": JSON.stringify(F.dbAttestation({ skipped: 0 })) + " " }) };
    const again = await collectSnapshot({ client: createGitHubClient({ token: "t", fetchImpl: fakeFetch(routes).impl, sleep: async () => {} }), policy, phase: "pre-mutation", candidateSha: F.SHA, now: F.NOW });
    assert.match(again.evidence["db-certification"].runs[0].artifacts[0].contentError, /digest/);
    assert.doesNotMatch(JSON.stringify(again), /secret-signature/, "pre-signed URLs never enter the snapshot");
  });

  test("API failures become evidence-unobservable (never a pass)", async () => {
    const policy = { ...F.policy(), evidence: F.policy().evidence.filter((e) => e.id === "security") };
    const { impl } = fakeFetch({ "/repos/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/workflows/302784719/runs": { status: 503, body: { message: "unavailable" } } });
    const snapshot = await collectSnapshot({ client: createGitHubClient({ token: "t", fetchImpl: impl, sleep: async () => {} }), policy, phase: "pre-mutation", candidateSha: F.SHA, now: F.NOW });
    assert.match(snapshot.evidence.security.errors[0], /503/);
    const v = evaluateCandidate({ policy, policySha256: "x", phase: "pre-mutation", candidate: F.candidate(), scope: resolveScope({ policy }), snapshot, now: F.NOW });
    assert.equal(v.decision, DECISION.HOLD);
    assert.ok(v.reasonCodes.includes("security:evidence-unobservable"));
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
  const base = (f, out) => ["evaluate", "--phase", "pre-mutation", "--sha", F.SHA, "--manifest", f.manifest, "--snapshot", f.snapshot, "--now", new Date(F.NOW).toISOString(), "--db-cert-manifest", join(F.REPO_ROOT, "scripts", "ci", "db-certification-manifest.json"), "--scope-file", join(F.REPO_ROOT, "scripts", "ci", "production-release-scope.json"), "--out", out, ...Object.values(F.IMAGES).flatMap((i) => ["--image", i])];

  test("evaluate writes a sealed PHASE_PASS verdict (exit 0) and verify accepts it for its phase only", () => {
    const f = files();
    const out = join(scratch, "pass.json");
    const outputs = join(scratch, "gh-output");
    writeFileSync(outputs, "");
    const r = run(base(f, out), { CANDIDATE_EVIDENCE_HMAC_KEY: F.HMAC_KEY, GITHUB_OUTPUT: outputs });
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const v = JSON.parse(readFileSync(out, "utf8"));
    assert.equal(v.decision, DECISION.PHASE_PASS);
    assert.match(readFileSync(outputs, "utf8"), /^decision=PHASE_PASS$/m);
    const ok = run(["verify", "--verdict", out, "--expect-sha", F.SHA, "--expect-phase", "pre-mutation", "--expect-decision", "PHASE_PASS", "--require-signature"], { CANDIDATE_EVIDENCE_HMAC_KEY: F.HMAC_KEY });
    assert.equal(ok.status, 0, ok.stderr);
    const wrongPhase = run(["verify", "--verdict", out, "--expect-phase", "post-rollout"], { CANDIDATE_EVIDENCE_HMAC_KEY: F.HMAC_KEY });
    assert.equal(wrongPhase.status, 1);
    // Tamper with the file: verification fails.
    writeFileSync(out, JSON.stringify({ ...v, decision: DECISION.FULL_PRODUCTION_GO }));
    const bad = run(["verify", "--verdict", out], { CANDIDATE_EVIDENCE_HMAC_KEY: F.HMAC_KEY });
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /altered after sealing/);
  });

  test("evaluate exits 1 on HOLD with one annotation per reason", () => {
    const f = files();
    writeFileSync(f.snapshot, JSON.stringify(F.completeSnapshot("pre-mutation", { mutate: mutateEvidence("ci", (runs) => { runs[0].conclusion = "failure"; return runs; }) })));
    const out = join(scratch, "hold.json");
    const r = run(base(f, out));
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /Candidate evidence HOLD \(ci:run-failed\)/);
    assert.match(r.stderr, /unsigned/);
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

  test("cleanup", () => rmSync(scratch, { recursive: true, force: true }));
});
