// =============================================================================
// release-dag-seams.test.mjs
// -----------------------------------------------------------------------------
// Static (shellcheck-style) assertions over the release-DAG workflows. These
// are the seams that make post-image agent certification MANDATORY and
// AUTOMATIC; each test pins one of them so a workflow edit cannot silently
// reopen an uncertified release path.
//
// Covered:
//   - agent-certification.yml: the GHCR digest-verification step has NO
//     `exit 0` skip path in release mode — a missing GHCR_PAT fails
//     certification; the only fallback is the workflow_dispatch-gated debug
//     input. The certify job docker-runs BOTH images by exact digest, drives
//     the suite over HTTP (AGENT_EVAL_TARGET_URL), and never uses
//     continue-on-error.
//   - build-artifacts.yml: build-first (matrix-build not gated on the
//     pre-image eval), automatic workflow_call into agent-certification.yml
//     with the exact digests, provider/model from repo variables with
//     fail-if-unset, manifest hard-depends on certify, pre-image artifact
//     renamed, no scorecard embedded into any image build.
//   - deploy-staging.yml / deploy-production.yml: verify-certification gate
//     wiring (runs both verifiers, deployment jobs need it).
//   - all edited workflows parse as valid YAML (via python3 + PyYAML, which
//     the repo toolchain already carries).
//
// Run: node --test scripts/ci/__tests__/release-dag-seams.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..", "..", "..");
const WF = (name) => join(REPO_ROOT, ".github", "workflows", name);
const readWorkflow = (name) => readFileSync(WF(name), "utf8").replaceAll("\r\n", "\n");
const PYTHON = process.platform === "win32" ? "python" : "python3";

const certification = readWorkflow("agent-certification.yml");
const buildArtifacts = readWorkflow("build-artifacts.yml");
const deployStaging = readWorkflow("deploy-staging.yml");
const deployProduction = readWorkflow("deploy-production.yml");

/** Parsed jobs of a workflow (python3 + PyYAML, as elsewhere in this file). */
function parsedJobs(name) {
  const res = spawnSync(
    PYTHON,
    ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", WF(name)],
    { encoding: "utf8" },
  );
  assert.equal(res.status, 0, res.stderr);
  return JSON.parse(res.stdout).jobs;
}

/**
 * Transitive `needs` closure. A12 consolidated deploy-production's gate list
 * into the promotion-ready barrier ("the individual gate list is subsumed by
 * promotion-ready so it cannot drift"), so "job X waits on gate G" means G is
 * an ANCESTOR of X, not necessarily a literal entry of X's needs list.
 */
function upstream(jobs, id) {
  const needsOf = (j) => (j?.needs === undefined ? [] : Array.isArray(j.needs) ? j.needs : [j.needs]);
  const seen = new Set();
  const stack = [...needsOf(jobs[id])];
  while (stack.length) {
    const n = stack.pop();
    if (seen.has(n)) continue;
    seen.add(n);
    stack.push(...needsOf(jobs[n]));
  }
  return seen;
}

/** The lines of the named step's `run:` block (up to the next step/`- name:`). */
function stepBlock(src, stepName) {
  const start = src.indexOf(`- name: ${stepName}`);
  assert.notEqual(start, -1, `step "${stepName}" not found`);
  const rest = src.slice(start + 1);
  const next = rest.search(/\n\s+- name: /);
  return next === -1 ? src.slice(start) : src.slice(start, start + 1 + next);
}

// ── agent-certification.yml ──────────────────────────────────────────────────

test("YAML validity: all edited workflows parse", () => {
  for (const name of [
    "agent-certification.yml",
    "build-artifacts.yml",
    "deploy-staging.yml",
    "deploy-production.yml",
  ]) {
    // encoding is explicit: these workflows contain em-dashes, and Python on
    // Windows defaults open() to cp1252, which fails on them (CI's UTF-8
    // locale hid this).
    const res = spawnSync(
      PYTHON,
      ["-c", "import sys,yaml;yaml.safe_load(open(sys.argv[1],encoding='utf-8'))", WF(name)],
      { encoding: "utf8" },
    );
    assert.equal(res.status, 0, `${name} is not valid YAML: ${res.stderr}`);
  }
});

test("certification: GHCR step has NO exit-0 skip path in release mode", () => {
  const step = stepBlock(certification, "Verify digests exist in GHCR (GHCR_PAT required in release path)");
  // The old defect: a missing GHCR_PAT printed a notice and `exit 0`.
  assert.ok(!/exit 0/.test(step), "the GHCR verification step must never exit 0 on a missing credential");
  // Missing credential must FAIL...
  assert.match(step, /GHCR_PAT required/);
  assert.match(step, /exit 1/);
  // ...and the only tolerated fallback is gated on a manual dispatch input.
  assert.match(step, /github\.event_name == 'workflow_dispatch' && inputs\.allow_missing_ghcr_pat == true/);
  // Both digests are existence-checked in the registry.
  assert.match(step, /imagetools inspect "\$\{AI_SVC_IMAGE\}@\$\{AI_SVC_DIGEST\}"/);
  assert.match(step, /imagetools inspect "\$\{TUTOR_SVC_IMAGE\}@\$\{TUTOR_SVC_DIGEST\}"/);
});

test("certification: debug override input exists ONLY for workflow_dispatch", () => {
  const dispatchBlock = certification.split("workflow_dispatch:")[1].split("workflow_call:")[0];
  const callBlock = certification.split("workflow_call:")[1].split(/\nconcurrency:/)[0];
  assert.match(dispatchBlock, /allow_missing_ghcr_pat:/);
  assert.ok(
    !callBlock.includes("allow_missing_ghcr_pat"),
    "the debug override must NOT be exposed to workflow_call (the release path)"
  );
});

test("certification: Gemini is a first-class provider with an explicit secret surface", () => {
  const callBlock = certification.split("workflow_call:")[1].split(/\nconcurrency:/)[0];
  const inputStep = stepBlock(certification, "Validate inputs (digest + sha formats, provider/model)");
  const keyStep = stepBlock(certification, "Require the provider API key secret (fail-closed)");
  const startStep = stepBlock(certification, "Start the isolated certification environment (exact digests)");
  assert.match(certification, /options: \[anthropic, openai, gemini\]/);
  assert.match(callBlock, /GEMINI_API_KEY:/);
  assert.match(inputStep, /anthropic\|openai\|gemini/);
  assert.match(keyStep, /gemini\) key="\$\{GEMINI_API_KEY\}"/);
  assert.match(startStep, /GEMINI_API_KEY="\$\{GEMINI_API_KEY\}"/);
  assert.match(buildArtifacts, /GEMINI_API_KEY: \$\{\{ secrets\.GEMINI_API_KEY \}\}/);
});

test("certification: both images run by EXACT digest in an isolated network", () => {
  const step = stepBlock(certification, "Start the isolated certification environment (exact digests)");
  assert.match(step, /docker network create "\$\{CERT_NETWORK\}"/);
  assert.match(step, /"\$\{AI_SVC_IMAGE\}@\$\{AI_SVC_DIGEST\}"/);
  assert.match(step, /"\$\{TUTOR_SVC_IMAGE\}@\$\{TUTOR_SVC_DIGEST\}"/);
  // tutor-svc boot minimum: postgres + nats service containers.
  assert.match(step, /postgres:16-alpine/);
  assert.match(step, /nats:2\.10-alpine/);
  assert.match(step, /AIVO_MODEL_GATEWAY_URL="\$\{AIVO_MODEL_GATEWAY_URL\}"/);
  assert.match(step, /AIVO_SELF_HOSTED_MODELS="\$\{AIVO_SELF_HOSTED_MODELS\}"/);
  assert.match(step, /AIVO_WORKLOAD_TOKEN_FILE=\/tmp\/aivo-workload-token/);
  assert.match(step, /AIVO_AGENT_MODELS_TEACH=aivo-tutor/);
  assert.match(step, /AIVO_AGENT_MODELS_PLAN=aivo-reasoner/);
  // The vendor model is not a learner-serving tier override.
  assert.match(step, /AIVO_AGENT_MODELS_DECISION="\$\{AIVO_SELF_HOSTED_DEFAULT_MODEL\}"/);
  // ai-svc stays in production mode, so unrelated speech modules must receive
  // their complete import-time contract. The fake S3 endpoint is never dialed
  // by the tutor-agent eval; credentials and the encryption key are ephemeral.
  assert.match(step, /SPEECH_BUDDY_STT_PROVIDER=owned/);
  assert.match(step, /SPEECH_BUDDY_TTS_PROVIDER=owned/);
  assert.match(step, /SPEECH_BUDDY_JUDGE_PROVIDER=llm/);
  assert.match(step, /SPEECH_BUDDY_TRANSCRIPT_BUCKET=certification-unused/);
  assert.match(step, /SPEECH_BUDDY_TRANSCRIPT_KMS_KEY_ID=certification-unused/);
  assert.match(step, /SPEECH_BUDDY_TRANSCRIPT_MASTER_KEY="\$\{SPEECH_TRANSCRIPT_MASTER_KEY\}"/);
  assert.match(step, /AWS_EC2_METADATA_DISABLED=true/);
});

test("certification: the suite runs in HTTP mode against the running image", () => {
  const step = stepBlock(certification, "Run the live-model agent quality eval (post-image, HTTP)");
  assert.match(step, /AGENT_EVAL_TARGET_URL: http:\/\/127\.0\.0\.1:18080/);
  assert.match(step, /AGENT_EVAL_INTERNAL_AI_TOKEN/);
  assert.match(step, /AGENT_EVAL_REQUIRE_IMAGE_DIGEST: "1"/);
  // No provider key handed to pytest — the key lives inside the container.
  assert.ok(!/ANTHROPIC_API_KEY/.test(step), "the eval step must not receive provider keys directly");
  // Health endpoints are gated before the suite runs.
  assert.match(certification, /Wait for health endpoints \(fail closed\)/);
  // The scorecard's execution mode is asserted post-run.
  assert.match(certification, /Assert the scorecard is post-image \(executionMode\)/);
});

test("certification: no continue-on-error anywhere", () => {
  // Key form only (comments may mention the contract by name).
  assert.ok(!/^\s*continue-on-error:/m.test(certification));
});

test("certification: evidence upload supports explicit SSE-KMS or SSE-C with no plaintext mode", () => {
  const requireStep = stepBlock(certification, "Require evidence-store configuration (fail-closed)");
  assert.match(requireStep, /sse-kms\)/);
  assert.match(requireStep, /AGENT_EVAL_EVIDENCE_KMS_KEY_ID/);
  assert.match(requireStep, /sse-c\)/);
  assert.match(requireStep, /AGENT_EVAL_EVIDENCE_ENDPOINT_URL/);
  assert.match(requireStep, /AGENT_EVAL_EVIDENCE_SSE_C_KEY/);
  assert.match(requireStep, /must be sse-kms or sse-c/);

  const uploadStep = stepBlock(certification, "Upload evidence, write manifest, seal the scorecard");
  for (const secret of [
    "AGENT_EVAL_EVIDENCE_ENDPOINT_URL",
    "AGENT_EVAL_EVIDENCE_ENCRYPTION",
    "AGENT_EVAL_EVIDENCE_SSE_C_KEY",
  ]) {
    assert.match(uploadStep, new RegExp(secret));
    assert.match(buildArtifacts, new RegExp(`${secret}: \\$\\{\\{ secrets\\.${secret} \\}\\}`));
  }
});

// ── build-artifacts.yml ──────────────────────────────────────────────────────

test("build-artifacts: matrix-build is NOT gated on the pre-image eval", () => {
  const matrixBlock = buildArtifacts.split(/\n {2}matrix-build:\n/)[1].split(/\n {2}[a-z][a-z-]*:\n/)[0];
  const needs = matrixBlock.match(/needs:\s*\[([^\]]*)\]/)?.[1] ?? "";
  assert.ok(!needs.includes("agent-eval"), `matrix-build needs [${needs}] must not include agent-eval`);
});

test("build-artifacts: pre-image live eval is a non-blocking signal with explicit artifact routing", () => {
  const agentEvalBlock = buildArtifacts
    .split(/\n {2}agent-eval:\n/)[1]
    .split(/\n {2}[a-z][a-z-]*:\n/)[0];
  const jobHeader = agentEvalBlock.split(/\n {4}steps:\n/)[0];
  assert.ok(
    !/^ {4}continue-on-error:/m.test(jobHeader),
    "job-level continue-on-error hides checkout/install defects and still renders the job red",
  );

  const liveEval = stepBlock(buildArtifacts, "Live agent evaluation (real model, exact SHA)");
  assert.match(liveEval, /id: live_eval/);
  assert.match(liveEval, /continue-on-error: true/);

  const scorecard = stepBlock(
    buildArtifacts,
    "Upload pre-image behavioral scorecard (signal only, never certifies)",
  );
  assert.match(scorecard, /if: steps\.live_eval\.outcome == 'success'/);

  const diagnostics = stepBlock(buildArtifacts, "Upload failed evaluation diagnostics");
  assert.match(diagnostics, /if: always\(\) && steps\.live_eval\.outcome == 'failure'/);
});

test("build-artifacts: artifact uploads retry once without weakening the final failure gate", () => {
  const parsed = spawnSync(
    PYTHON,
    ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", WF("build-artifacts.yml")],
    { encoding: "utf8" },
  );
  assert.equal(parsed.status, 0, parsed.stderr);
  const { jobs } = JSON.parse(parsed.stdout);
  for (const [jobName, uploadId, retryName] of [
    ["agent-eval", "upload_scorecard", "Retry pre-image scorecard upload"],
    ["agent-eval", "upload_diagnostics", "Retry evaluation diagnostics upload"],
    ["matrix-build", "upload_digest", "Retry digest artifact upload"],
  ]) {
    const job = jobs[jobName];
    const uploadIndex = job.steps.findIndex((step) => step.id === uploadId);
    assert.notEqual(uploadIndex, -1, `${uploadId} must exist`);
    const upload = job.steps[uploadIndex];
    const retry = job.steps[uploadIndex + 1];
    assert.equal(upload.uses, "actions/upload-artifact@v4");
    assert.equal(upload["continue-on-error"], true);
    assert.equal(retry.name, retryName);
    assert.equal(retry.uses, upload.uses);
    assert.equal(retry.if, `\${{ !cancelled() && steps.${uploadId}.outcome == 'failure' }}`);
    assert.deepEqual(retry.with, { ...upload.with, overwrite: true });
    assert.equal(retry["continue-on-error"] ?? false, false);
    assert.equal(job["continue-on-error"] ?? false, false);
    assert.equal(upload.with["if-no-files-found"], uploadId === "upload_diagnostics" ? "warn" : "error");
  }
});

test("build-artifacts: certification is invoked automatically with the exact digests", () => {
  assert.match(buildArtifacts, /uses: \.\/\.github\/workflows\/agent-certification\.yml/);
  assert.match(buildArtifacts, /ai_svc_digest: \$\{\{ needs\.certification-inputs\.outputs\.ai_svc_digest \}\}/);
  assert.match(buildArtifacts, /tutor_svc_digest: \$\{\{ needs\.certification-inputs\.outputs\.tutor_svc_digest \}\}/);
  // provider/model come from repo variables and FAIL when unset.
  assert.match(buildArtifacts, /vars\.AGENT_EVAL_PROVIDER/);
  assert.match(buildArtifacts, /vars\.AGENT_EVAL_MODEL/);
  assert.match(buildArtifacts, /AGENT_EVAL_PROVIDER unset/);
  assert.match(buildArtifacts, /AGENT_EVAL_MODEL unset/);
});

test("build-artifacts: the provider probe is fail-closed with a disclosed default-only fallback", () => {
  const step = stepBlock(buildArtifacts, "Probe provider serviceability (fail closed, disclosed fallback)");
  // HTTP 200 is the only pass — a skipped or errored probe can never read as serving.
  assert.match(step, /"\$\{code\}" = "200"/);
  // The ONLY fallback target is the documented platform default…
  assert.match(step, /DEFAULT_PROVIDER: anthropic/);
  assert.match(step, /DEFAULT_MODEL: anthropic\/claude-opus-5/);
  // …the fallback is disclosed, never silent…
  assert.match(step, /::warning title=Certification provider fallback::/);
  assert.match(step, /GITHUB_STEP_SUMMARY/);
  // …and a world where nothing can serve still fails the release, with receipts.
  assert.match(step, /No certification provider can serve/);
  assert.match(step, /exit 1/);
  // The job's provider/model outputs (which certify consumes via needs)
  // come from the PROBED pin, not the raw resolution.
  assert.match(buildArtifacts, /provider: \$\{\{ steps\.probe\.outputs\.provider \}\}/);
  assert.match(buildArtifacts, /model: \$\{\{ steps\.probe\.outputs\.model \}\}/);
});

test("build-artifacts: manifest hard-depends on certify and embeds the sealed scorecard", () => {
  const manifestNeeds = buildArtifacts.match(/\n {2}manifest:\n(?:.*\n)*?\s+needs:\s*\[([^\]]*)\]/)?.[1] ?? "";
  assert.ok(manifestNeeds.includes("certify"), `manifest needs [${manifestNeeds}] must include certify`);
  assert.match(buildArtifacts, /--scorecard release\/certification\/agent-eval-scorecard\.json/);
  assert.match(buildArtifacts, /--evidence-manifest release\/certification\/agent-eval-evidence-manifest\.json/);
});

test("build-artifacts: pre-image artifact is unmistakably non-authoritative", () => {
  assert.match(buildArtifacts, /name: agent-eval-preimage-scorecard/);
  assert.ok(
    !/name: agent-eval-scorecard\n/.test(buildArtifacts),
    "the pre-image artifact must not be named agent-eval-scorecard"
  );
  // No image build downloads a scorecard into its context anymore.
  assert.ok(
    !/Download live-model scorecard into tutor-svc build context/.test(buildArtifacts),
    "no scorecard may be embedded into an image build context"
  );
});

// ── deploy gates ─────────────────────────────────────────────────────────────

for (const [name, src] of [
  ["deploy-staging.yml", deployStaging],
  ["deploy-production.yml", deployProduction],
]) {
  test(`${name}: verify-certification gate exists and runs both verifiers`, () => {
    assert.match(src, /\n {2}verify-certification:\n/);
    assert.match(src, /verify-agent-scorecard\.mjs/);
    assert.match(src, /verify-release-manifest\.mjs/);
    assert.match(src, /agent-certification-scorecard/);
    // stale-sha rejection: the verifier is invoked with the resolved sha.
    assert.match(src, /--git-sha "\$\{SHA\}"/);
  });

  test(`${name}: deployment jobs need verify-certification`, () => {
    const needsBlocks = [...src.matchAll(/\n {2}(deploy|deploy-backend):\n(?:.*\n)*?\s+needs:\s*\n?\s*\[([^\]]*)\]/g)];
    assert.ok(needsBlocks.length >= 2, "expected deploy and deploy-backend jobs with needs lists");
    for (const m of needsBlocks) {
      assert.ok(
        m[2].includes("verify-certification"),
        `${name} job "${m[1]}" needs [${m[2].trim()}] must include verify-certification`
      );
    }
  });

  test(`${name}: the sealed scorecard Secret is published before backend deploy`, () => {
    assert.match(src, /\n {2}publish-scorecard-secret:\n/);
    assert.match(src, /create secret generic agent-eval-scorecard/);
    const backendNeeds = src.match(/\n {2}deploy-backend:\n(?:.*\n)*?\s+needs:\s*\n?\s*\[([^\]]*)\]/)?.[1] ?? "";
    assert.ok(backendNeeds.includes("publish-scorecard-secret"), "deploy-backend must wait for the Secret");
  });

  test(`${name}: no continue-on-error inside verify-certification`, () => {
    const block = src.split(/\n {2}verify-certification:\n/)[1].split(/\n {2}[a-z][a-z-]*:\n/)[0];
    assert.ok(!/^\s*continue-on-error:/m.test(block));
  });

  // ── Pending-migration gate (Deploy — Staging #683) ────────────────────────
  // 0243_learner_subject_programs was merged and deployed but never applied,
  // so every `learners` read 500'd and journey-evidence went red with three
  // failures that read like product defects. These seams keep the gate wired.
  test(`${name}: a pending-migration gate exists and is read-only`, () => {
    assert.match(src, /\n {2}verify-migrations-current:\n/, "verify-migrations-current job must exist");
    const block = src.split(/\n {2}verify-migrations-current:\n/)[1].split(/\n {2}[a-z][a-z-]*:\n/)[0];
    assert.match(block, /uses: \.\/\.github\/workflows\/reusable-db-migrate\.yml/);
    assert.match(block, /verify_pending: true/, "the gate must run in the read-only verify_pending mode");
    assert.ok(!/action: migrate/.test(block), "the gate must never apply migrations");
    assert.ok(!/^\s*continue-on-error:/m.test(block), "the gate must fail closed");
  });

  test(`${name}: backend deploy waits on the pending-migration gate`, () => {
    const up = upstream(parsedJobs(name), "deploy-backend");
    assert.ok(
      up.has("verify-migrations-current"),
      `deploy-backend (upstream: ${[...up].sort().join(", ")}) must wait on verify-migrations-current — otherwise services can roll onto a database missing their columns`,
    );
  });

  // ── B19 (2026-09-17 final pack): the FRONTEND is gated too ────────────────
  // Deploy — Staging #35248161524 failed its migration check (journal
  // 0268–0272 newer than the target database's head); backend deployment and
  // journey certification correctly skipped — but the frontend deployed
  // anyway. Incompatible parts of the stack must never advance separately.
  test(`${name}: frontend deploy waits on the pending-migration gate`, () => {
    const up = upstream(parsedJobs(name), "deploy");
    assert.ok(
      up.has("verify-migrations-current"),
      `deploy (frontend; upstream: ${[...up].sort().join(", ")}) must wait on verify-migrations-current — a failed migration check must block frontend advancement as well as backend changes`,
    );
  });
}

test("deploy-staging supersedes stale Mobile E2E lanes before journey evidence", () => {
  const jobs = parsedJobs("deploy-staging.yml");
  const needsOf = (job) => (job?.needs === undefined ? [] : Array.isArray(job.needs) ? job.needs : [job.needs]);
  const supersede = jobs["supersede-mobile-e2e"];
  assert.ok(supersede, "supersede-mobile-e2e job must exist");
  assert.deepEqual([...needsOf(supersede)].sort(), ["deploy", "resolve", "smoke-backend"]);
  assert.equal(supersede["runs-on"], "ubuntu-latest");
  // 55, not 5: after cancelling, the step waits (bounded, SUPERSEDED_WAIT_SECONDS)
  // for the superseded runs to actually finish, because their fixture leases
  // are released only by their own always() cleanup once they stop.
  assert.equal(supersede["timeout-minutes"], 55);
  assert.deepEqual(supersede.permissions, { contents: "read", actions: "write" });
  assert.ok(needsOf(jobs["journey-evidence"]).includes("supersede-mobile-e2e"));
  assert.ok(needsOf(jobs.certify).includes("journey-evidence"));

  const checkout = supersede.steps.find((step) => String(step.uses ?? "").startsWith("actions/checkout"));
  assert.equal(checkout.with["persist-credentials"], false);
  const step = supersede.steps.find((candidate) => String(candidate.run ?? "").includes("gh run list"));
  assert.ok(step, "supersession step must list the Mobile E2E runs");
  assert.equal(step.env.GH_TOKEN, "${{ secrets.GITHUB_TOKEN }}");
  assert.equal(step.env.GH_REPO, "${{ github.repository }}");
  assert.equal(step.env.SHA, "${{ needs.resolve.outputs.sha }}");
  assert.match(step.run, /gh run list --workflow mobile-e2e\.yml --limit 100 --json databaseId,event,displayTitle,status/);
  assert.match(step.run, /select-superseded-mobile-e2e-runs\.mjs --release-sha "\$SHA"/);
  assert.match(step.run, /gh run cancel "\$run_id"/);
  assert.match(step.run, /::warning::/);
  assert.doesNotMatch(step.run, /\$\{\{/);
  // The wait is bounded by an env knob (never an inline literal), polls the
  // cancelled run's status and lets journey-evidence fall back to its own
  // lease wait once the bound is spent.
  assert.match(step.env.SUPERSEDED_WAIT_SECONDS, /^\d+$/);
  assert.ok(Number(step.env.SUPERSEDED_WAIT_SECONDS) <= (supersede["timeout-minutes"] - 5) * 60, "the wait bound fits inside the job timeout");
  assert.match(step.run, /deadline=\$\(\( \$\(date \+%s\) \+ SUPERSEDED_WAIT_SECONDS \)\)/);
  assert.match(step.run, /gh run view "\$run_id" --json status --jq \.status/);
  assert.match(step.run, /if \[ "\$status" = "completed" \]; then/);
  assert.match(step.run, /journey-evidence will rely on the fixture lease wait/);
});

test("deploy-staging collects journey evidence before enforcing a failed capability preflight", () => {
  const jobs = parsedJobs("deploy-staging.yml");
  const journeyEvidence = jobs["journey-evidence"];
  const { steps } = journeyEvidence;
  const chromium = steps.find((step) => step.name === "Install Chromium");
  const preflight = steps.find((step) => step.id === "capability_preflight");
  const core = steps.find((step) => step.name === "Run exact-SHA journeys against staging");
  const fixtures = steps.find((step) => step.name === "Converge the journey fixture manifest (web lane)");
  const fixtureLane = steps.find((step) => step.name === "Run the fixture-manifest journeys against staging");
  const upload = steps.find((step) => step.name === "Upload journey report");
  const enforce = steps.find((step) => step.name === "Enforce deployed capability preflight");
  const flow = [chromium, preflight, core, fixtures, fixtureLane, upload, enforce];
  assert.ok(flow.every(Boolean));
  assert.deepEqual(steps.filter((step) => flow.includes(step)), flow);

  assert.equal(chromium.id, "journey_chromium");
  const chromiumReady = "${{ !cancelled() && steps.journey_chromium.outcome == 'success' }}";
  assert.equal(core.if, chromiumReady);
  assert.equal(fixtures.if, chromiumReady);
  assert.equal(fixtures.id, "journey_fixture");
  assert.equal(fixtureLane.if, "${{ !cancelled() && steps.journey_fixture.outcome == 'success' }}");

  assert.equal(upload.if, "${{ !cancelled() }}");
  assert.equal(enforce.if, "${{ !cancelled() && steps.capability_preflight.outcome == 'failure' }}");
  assert.match(enforce.run, /^\s*exit 1\s*$/m);
  assert.ok([journeyEvidence, ...steps].every((entry) => !Object.hasOwn(entry, "continue-on-error")));
  assert.ok(jobs.certify.needs.includes("journey-evidence"));
});

// ── reusable-db-migrate.yml: the gate's read-only contract ──────────────────

test("reusable-db-migrate: verify_pending is a declared, default-false input", () => {
  const src = readWorkflow("reusable-db-migrate.yml");
  assert.match(src, /\n {6}verify_pending:\n(?:.*\n)*?\s+default: false/);
});

test("reusable-db-migrate: verify_pending runs --expect-clean and applies nothing", () => {
  const src = readWorkflow("reusable-db-migrate.yml");
  const step = src.split(/- name: Verify no pending migrations[^\n]*\n/)[1]?.split(/\n {6}- name: /)[0] ?? "";
  assert.ok(step, "the verify_pending gate step must exist");
  assert.match(step, /backfill-drizzle-journal\.mjs --expect-clean/);
  assert.match(step, /if: \$\{\{ inputs\.verify_pending \}\}/);
  assert.ok(!/--apply/.test(step), "the gate must never pass --apply");
  assert.ok(!/db:migrate/.test(step), "the gate must never invoke the migrator");
});

test("reusable-db-migrate: the mutating steps are excluded from verify_pending", () => {
  const src = readWorkflow("reusable-db-migrate.yml");
  for (const stepName of ["Run migration preflight", "Backfill the drizzle journal"]) {
    const idx = src.indexOf(`- name: ${stepName}`);
    if (idx === -1) continue; // step renamed elsewhere; the gate seam above still holds
    const cond = src.slice(idx, idx + 400).match(/if: (\$\{\{[^\n]*\}\})/)?.[1] ?? "";
    assert.ok(
      cond.includes("!inputs.verify_pending"),
      `"${stepName}" must not run in the read-only verify_pending mode (condition: ${cond})`,
    );
  }
});
