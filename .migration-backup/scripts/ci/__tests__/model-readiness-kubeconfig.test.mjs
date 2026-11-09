// =============================================================================
// model-readiness-kubeconfig.test.mjs — the audit's cluster credential
// lifecycle, executed from the workflow's OWN step scripts (P03).
// -----------------------------------------------------------------------------
// Release review 2026-09-23 (F3): the Model Production Readiness Audit wrote
// its kubeconfig with write-kubeconfig.sh's DEFAULT path ($HOME/.kube/config)
// while its always() cleanup removed "$KUBECONFIG" — which nothing had set —
// so the credential was never removed. The workflow now prepares ONE private
// path under RUNNER_TEMP, exports it as KUBECONFIG before any credential
// exists, writes exactly there, and removes exactly there on success, failure
// and cancellation (scripts/ci/remove-kubeconfig.sh, `if: always()`).
//
// These tests extract the run: scripts of the real workflow steps and execute
// them the way the runner does (`bash -e {0}`, its default when a step names no
// shell — as the audit job logs show — and GITHUB_ENV propagation),
// with a harmless SYNTHETIC kubeconfig carrying a canary token and a fake
// kubectl that records which kubeconfig it was handed and then fails like an
// unreachable cluster — a failed observation. They assert the credential lived
// only at the private path (0600 in a 0700 dir), was the one every dependent
// step used, is gone afterwards, and that no report or summary carries the
// canary, the server URL or kubectl's raw error text.
//
// Run: node --test scripts/ci/__tests__/model-readiness-kubeconfig.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..");
const WORKFLOW = join(ROOT, ".github", "workflows", "model-production-readiness.yml");

const CANARY = "S3CRET-KUBE-CANARY-4b7f09";
const SERVER = "https://audit-canary-apiserver.invalid:6443";
const RAW_KUBECTL_ERROR = "dial tcp 10.99.0.1:6443: i/o timeout";
const SYNTHETIC_KUBECONFIG = `apiVersion: v1
clusters:
- cluster:
    server: ${SERVER}
  name: synthetic
contexts:
- context:
    cluster: synthetic
    user: auditor
  name: synthetic
current-context: synthetic
kind: Config
users:
- name: auditor
  user:
    token: ${CANARY}
`;

/** The workflow's steps: name, if, env (raw) and the run: script. */
function workflowSteps(text = readFileSync(WORKFLOW, "utf8")) {
  const steps = [];
  let current = null;
  let block = null;
  let section = null;
  for (const line of text.split("\n")) {
    if (block !== null) {
      if (line.trim() === "" || line.startsWith(" ".repeat(10))) {
        block.push(line.slice(10));
        continue;
      }
      current.run = block.join("\n").trimEnd();
      block = null;
    }
    const start = /^ {6}- (?:name: (.*)|uses: (.*))$/.exec(line);
    if (start) {
      current = { name: start[1] ?? null, uses: start[2] ?? null, if: null, env: {}, run: null };
      steps.push(current);
      section = null;
      continue;
    }
    if (!current) continue;
    let match;
    if ((match = /^ {8}name: (.*)$/.exec(line))) current.name = match[1];
    else if ((match = /^ {8}if: (.*)$/.exec(line))) current.if = match[1];
    else if (/^ {8}run: \|$/.test(line)) block = [];
    else if ((match = /^ {8}run: (.*)$/.exec(line))) current.run = match[1];
    else if (/^ {8}env:$/.test(line)) section = "env";
    else if (section === "env" && (match = /^ {10}([A-Z_]+): (.*)$/.exec(line))) current.env[match[1]] = match[2];
    else if (/^ {8}\S/.test(line)) section = null;
  }
  if (block !== null) current.run = block.join("\n").trimEnd();
  return steps;
}

const step = (steps, name) => {
  const found = steps.find((entry) => entry.name === name);
  assert.ok(found, `workflow step "${name}" missing`);
  return found;
};

/** A fresh runner: RUNNER_TEMP, HOME, GITHUB_ENV/PATH files and a fake kubectl. */
function runner() {
  const root = mkdtempSync(join(tmpdir(), "p03-runner-"));
  const dirs = { temp: join(root, "runner-temp"), home: join(root, "home"), bin: join(root, "bin") };
  for (const dir of Object.values(dirs)) mkdirSync(dir, { recursive: true });
  const githubEnv = join(root, "github_env");
  writeFileSync(githubEnv, "");
  const seen = join(root, "kubectl-saw");
  // Records the KUBECONFIG it was given (and whether that file existed), then
  // fails with raw text that must never reach the report.
  writeFileSync(join(dirs.bin, "kubectl"), `#!/usr/bin/env bash
if [ -n "\${KUBECONFIG:-}" ] && [ -f "\${KUBECONFIG}" ]; then state=present; else state=absent; fi
printf '%s|%s\\n' "\${KUBECONFIG:-unset}" "\${state}" >> "${seen}"
echo "Unable to connect to the server: ${RAW_KUBECTL_ERROR} (${SERVER})" >&2
exit 1
`);
  chmodSync(join(dirs.bin, "kubectl"), 0o755);
  const env = {
    PATH: `${dirs.bin}:${process.env.PATH}`,
    HOME: dirs.home,
    RUNNER_TEMP: dirs.temp,
    GITHUB_ENV: githubEnv,
    GITHUB_PATH: join(root, "github_path"),
    GITHUB_STEP_SUMMARY: join(root, "step_summary"),
    GITHUB_REPOSITORY: "artpromedia/AIVO-LEARNING-ENTERPRISE-READY",
    AUDIT_ENVIRONMENT: "staging",
  };
  return { root, dirs, env, seen, githubEnv };
}

/** Run one step's script as the runner does, then fold GITHUB_ENV into the env. */
function runStep(ctx, definition, extraEnv = {}) {
  const result = spawnSync("bash", ["-e", "-c", definition.run], {
    cwd: ROOT, env: { ...ctx.env, ...extraEnv }, encoding: "utf8", timeout: 60000,
  });
  for (const line of readFileSync(ctx.githubEnv, "utf8").split("\n")) {
    const at = line.indexOf("=");
    if (at > 0) ctx.env[line.slice(0, at)] = line.slice(at + 1);
  }
  return { status: result.status, output: `${result.stdout ?? ""}${result.stderr ?? ""}` };
}

function filesUnder(dir) {
  if (!existsSync(dir)) return [];
  const found = [];
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) walk(path);
      else found.push(path);
    }
  };
  walk(dir);
  return found;
}

/** The audit step's `${{ inputs.* }}` values, as a dispatcher would give them. */
const AUDIT_INPUTS = {
  AUDIT_IDENTITY_SOURCE: "github-oidc",
  AUDIT_CANDIDATE_SHA: "",
  AUDIT_RELEASE_SCOPE: "unspecified",
  AUDIT_REQUIRED_POOLS: "",
};

test("the kubeconfig lives only at the private RUNNER_TEMP path, is what kubectl used, and is removed after a FAILED observation", () => {
  const steps = workflowSteps();
  const ctx = runner();
  try {
    assert.equal(runStep(ctx, step(steps, "Prepare private audit paths")).status, 0);
    const kubeconfig = ctx.env.KUBECONFIG;
    const privateDir = join(ctx.dirs.temp, "model-readiness-kube");
    assert.equal(kubeconfig, join(privateDir, "config"));
    assert.equal(statSync(privateDir).mode & 0o777, 0o700);
    // The observation directory is a sibling: the upload can never include it.
    assert.ok(!kubeconfig.startsWith(`${ctx.env.AUDIT_OUTPUT_DIR}/`));

    const configure = runStep(ctx, step(steps, "Configure selected cluster"), { STAGING_KUBE_CONFIG: SYNTHETIC_KUBECONFIG });
    assert.equal(configure.status, 0, configure.output);
    assert.equal(readFileSync(kubeconfig, "utf8"), SYNTHETIC_KUBECONFIG);
    assert.equal(statSync(kubeconfig).mode & 0o777, 0o600);
    // Never the helper's default location.
    assert.equal(existsSync(join(ctx.dirs.home, ".kube", "config")), false);
    assert.ok(!configure.output.includes(CANARY));

    const audit = runStep(ctx, step(steps, "Observe model readiness without mutations"), AUDIT_INPUTS);
    assert.equal(audit.status, 2, "a failed observation must fail the step");
    // Every kubectl call got exactly the private kubeconfig, which existed.
    const calls = readFileSync(ctx.seen, "utf8").trim().split("\n");
    assert.ok(calls.length >= 1);
    for (const call of calls) assert.equal(call, `${kubeconfig}|present`);

    const cleanup = step(steps, "Remove cluster credentials");
    assert.equal(cleanup.if, "always()");
    const removed = runStep(ctx, cleanup);
    assert.equal(removed.status, 0, removed.output);
    assert.equal(existsSync(kubeconfig), false);
    assert.equal(existsSync(privateDir), false);

    // Nothing the job leaves behind (reports, summary, env files) carries the
    // credential, the API server or kubectl's raw error.
    const report = JSON.parse(readFileSync(join(ctx.env.AUDIT_OUTPUT_DIR, "model-readiness.json"), "utf8"));
    assert.ok(report.blockers.includes("cluster-unreachable:deployment"));
    assert.ok(report.blockers.includes("audit-identity-unconfigured"));
    assert.ok(report.blockers.includes("release-scope-undefined"));
    assert.equal(report.exitCode, 2);
    for (const file of filesUnder(ctx.root).filter((path) => !path.endsWith("/kubectl"))) {
      const text = readFileSync(file, "utf8");
      for (const needle of [CANARY, SERVER, RAW_KUBECTL_ERROR, "audit-canary-apiserver"]) {
        assert.ok(!text.includes(needle), `${needle} leaked into ${file}`);
      }
    }
    for (const needle of [CANARY, SERVER, RAW_KUBECTL_ERROR]) assert.ok(!audit.output.includes(needle));
  } finally {
    rmSync(ctx.root, { recursive: true, force: true });
  }
});

test("a cancelled audit (observation never ran) and a rejected secret still leave nothing behind", () => {
  const steps = workflowSteps();
  // Cancelled after the credential was written: only always() steps run.
  const cancelled = runner();
  try {
    runStep(cancelled, step(steps, "Prepare private audit paths"));
    runStep(cancelled, step(steps, "Configure selected cluster"), { STAGING_KUBE_CONFIG: SYNTHETIC_KUBECONFIG });
    assert.equal(existsSync(cancelled.env.KUBECONFIG), true);
    assert.equal(runStep(cancelled, step(steps, "Remove cluster credentials")).status, 0);
    assert.deepEqual(filesUnder(cancelled.dirs.temp), []);
  } finally {
    rmSync(cancelled.root, { recursive: true, force: true });
  }
  // The secret is rejected by the helper: the step fails, nothing lands.
  const rejected = runner();
  try {
    runStep(rejected, step(steps, "Prepare private audit paths"));
    const configure = runStep(rejected, step(steps, "Configure selected cluster"), { STAGING_KUBE_CONFIG: `not a kubeconfig ${CANARY}` });
    assert.notEqual(configure.status, 0);
    assert.ok(!configure.output.includes(CANARY));
    assert.equal(runStep(rejected, step(steps, "Remove cluster credentials")).status, 0);
    assert.deepEqual(filesUnder(rejected.dirs.temp), []);
    assert.deepEqual(filesUnder(rejected.dirs.home), []);
  } finally {
    rmSync(rejected.root, { recursive: true, force: true });
  }
});

test("the candidate's release manifest is resolved read-only, by deploy-production's rule, and every lookup outcome is named", () => {
  const steps = workflowSteps();
  const resolveStep = step(steps, "Resolve the candidate's release manifest");
  const sha = "a".repeat(40);
  const fakeGh = (ctx, body) => {
    writeFileSync(join(ctx.dirs.bin, "gh"), `#!/usr/bin/env bash\nprintf '%s\\n' "$*" >> "${join(ctx.root, "gh-calls")}"\n${body}\n`);
    chmodSync(join(ctx.dirs.bin, "gh"), 0o755);
  };
  const DOWNLOAD = `if [ "$1 $2" = "run download" ]; then while [ $# -gt 0 ]; do [ "$1" = --dir ] && d="$2"; shift; done; echo '{}' > "$d/release-manifest.json"; exit 0; fi`;
  const BOTH = "printf 'release-manifest\\nagent-certification-scorecard\\nsbom\\n'";
  const cases = [
    // The newest run with both artifacts: its manifest is exported to the audit step.
    [sha, `if [ "$1 $2" = "run list" ]; then echo 4242; exit 0; fi
if [ "$1" = api ]; then ${BOTH}; exit 0; fi
${DOWNLOAD}
exit 1`, "found", 4242],
    // Review finding (P03): '.[0]' took the newest successful run even when
    // it lacks the sealed certification — deploy-production would promote
    // the older run that has both. The audit now compares against THAT one.
    [sha, `if [ "$1 $2" = "run list" ]; then printf '5555\\n4242\\n'; exit 0; fi
if [ "$1" = api ] && [[ "$*" == */runs/5555/* ]]; then printf 'release-manifest\\nsbom\\n'; exit 0; fi
if [ "$1" = api ] && [[ "$*" == */runs/4242/* ]]; then ${BOTH}; exit 0; fi
${DOWNLOAD}
exit 1`, "found", 4242],
    // gh itself fails (auth, API): a distinct outcome, never "no build".
    [sha, "exit 1", "build-lookup-failed", null],
    [sha, `if [ "$1 $2" = "run list" ]; then echo 4242; exit 0; fi; exit 1`, "build-lookup-failed", null],
    // No successful run at all, or none carrying both artifacts.
    [sha, `if [ "$1 $2" = "run list" ]; then exit 0; fi; exit 1`, "no-deployable-build", null],
    [sha, `if [ "$1 $2" = "run list" ]; then echo 4242; exit 0; fi
if [ "$1" = api ]; then echo release-manifest; exit 0; fi
exit 1`, "no-deployable-build", null],
    // The selected run's manifest cannot be downloaded.
    [sha, `if [ "$1 $2" = "run list" ]; then echo 4242; exit 0; fi
if [ "$1" = api ]; then ${BOTH}; exit 0; fi
exit 1`, "manifest-download-failed", null],
    ["not-a-sha; rm -rf /", "exit 1", "candidate-sha-invalid", null], // never reaches gh
  ];
  for (const [candidate, body, outcome, runId] of cases) {
    const ctx = runner();
    try {
      fakeGh(ctx, body);
      const result = runStep(ctx, resolveStep, { CANDIDATE_SHA: candidate, GH_TOKEN: "synthetic" });
      assert.equal(result.status, 0, result.output);
      assert.equal(ctx.env.AUDIT_MANIFEST_LOOKUP, outcome, `${outcome}: ${result.output}`);
      if (outcome === "found") {
        assert.equal(ctx.env.AUDIT_RELEASE_MANIFEST, join(ctx.dirs.temp, "model-readiness-manifest", "release-manifest.json"));
        const calls = readFileSync(join(ctx.root, "gh-calls"), "utf8");
        assert.match(calls, /run list --repo artpromedia\/AIVO-LEARNING-ENTERPRISE-READY --workflow Build & Publish Artifacts --commit a{40} --status success/);
        assert.match(calls, new RegExp(`run download ${runId} --repo artpromedia/AIVO-LEARNING-ENTERPRISE-READY --name release-manifest`));
        assert.doesNotMatch(calls, /run download 5555/);
      } else {
        assert.equal(ctx.env.AUDIT_RELEASE_MANIFEST, undefined);
      }
      if (outcome === "build-lookup-failed") assert.match(result.output, /Build lookup failed/);
      if (!/^[0-9a-f]{40}$/.test(candidate)) assert.equal(existsSync(join(ctx.root, "gh-calls")), false);
    } finally {
      rmSync(ctx.root, { recursive: true, force: true });
    }
  }
  // The same selection rule as the canonical deploy (deploy-production.yml).
  const deploy = readFileSync(join(ROOT, ".github", "workflows", "deploy-production.yml"), "utf8");
  for (const needle of ["grep -Fxq 'release-manifest'", "grep -Fxq 'agent-certification-scorecard'", "select(.expired == false)"]) {
    assert.ok(deploy.includes(needle), `deploy-production no longer uses ${needle}: re-align the audit's selection`);
    assert.ok(resolveStep.run.includes(needle), `the audit's selection lacks ${needle}`);
  }
});

test("every action in the audit job (which holds id-token: write) is pinned to a commit SHA", () => {
  const steps = workflowSteps();
  const actions = steps.filter((entry) => entry.uses);
  const text = readFileSync(WORKFLOW, "utf8");
  const uses = [...text.matchAll(/^\s+(?:- )?uses: (\S+)/gm)].map((match) => match[1]);
  assert.ok(uses.length >= 3 && actions.length >= 2, "the parser stopped seeing the job's actions");
  // A LOCAL reusable workflow (g2: the serving-gate job) runs at this run's
  // own commit — it is pinned by construction — and every action IT uses must
  // be SHA-pinned in turn (its job holds id-token: write as well).
  const local = uses.filter((ref) => /^\.\/\.github\/workflows\/[\w.-]+\.ya?ml$/.test(ref));
  for (const ref of uses.filter((r) => !local.includes(r))) assert.match(ref, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/, `${ref} is not SHA-pinned`);
  for (const ref of local) {
    const called = readFileSync(join(ROOT, ref.slice(2)), "utf8");
    const nested = [...called.matchAll(/^\s+(?:- )?uses: (\S+)/gm)].map((match) => match[1]);
    assert.ok(nested.length >= 1, `${ref}: the parser stopped seeing its actions`);
    for (const inner of nested) assert.match(inner, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/, `${ref}: ${inner} is not SHA-pinned`);
  }
  assert.match(text, /id-token: write/);
});

test("the workflow orders the credential lifecycle and keeps credentials out of the artifact", () => {
  const steps = workflowSteps();
  const index = (name) => steps.findIndex((entry) => entry.name === name);
  const prepare = index("Prepare private audit paths");
  const configure = index("Configure selected cluster");
  const audit = index("Observe model readiness without mutations");
  const cleanup = index("Remove cluster credentials");
  const upload = index("Retain sanitized observations");
  assert.ok(prepare >= 0 && prepare < configure && configure < audit && audit < cleanup && cleanup < upload);
  assert.equal(steps[cleanup].run, 'bash scripts/ci/remove-kubeconfig.sh "${KUBECONFIG:-}"');
  assert.equal(steps[cleanup].if, "always()");
  // Only the private path is ever used — nothing mentions the helper default.
  const text = readFileSync(WORKFLOW, "utf8");
  assert.doesNotMatch(text, /\$HOME\/\.kube|~\/\.kube/);
  assert.match(steps[prepare].run, /KUBECONFIG=%s\\n' "\$RUNNER_TEMP\/model-readiness-kube\/config"/);
  // The audit identity is requested in-process with the job's OIDC permission;
  // no step echoes the request token or passes a secret to the collector.
  assert.equal(steps[audit].env.AUDIT_IDENTITY_SOURCE, "github-oidc");
  assert.doesNotMatch(JSON.stringify(steps[audit].env), /secrets\./);
  assert.doesNotMatch(text, /ACTIONS_ID_TOKEN_REQUEST_(?:TOKEN|URL)/);
});

test("mutation killed: a cleanup that ignores the prepared path leaves the credential behind", () => {
  // The pre-P03 shape: the kubeconfig written to the helper default while the
  // cleanup removes "$KUBECONFIG". Detected by the same residue check the
  // lifecycle test makes against the real workflow.
  const steps = workflowSteps();
  const mutated = steps.map((entry) => ({ ...entry }));
  const prepare = step(mutated, "Prepare private audit paths");
  prepare.run = prepare.run.replace(/\n\s*printf 'KUBECONFIG=%s\\n' "\$RUNNER_TEMP\/model-readiness-kube\/config"/, "");
  step(mutated, "Configure selected cluster").run = [
    "set -euo pipefail",
    'if [[ "$AUDIT_ENVIRONMENT" == "production" ]]; then',
    "  bash scripts/ci/write-kubeconfig.sh PRODUCTION_KUBE_CONFIG",
    "else",
    "  bash scripts/ci/write-kubeconfig.sh STAGING_KUBE_CONFIG",
    "fi",
  ].join("\n");
  assert.notEqual(prepare.run, step(steps, "Prepare private audit paths").run, "mutation did not apply");
  const ctx = runner();
  try {
    runStep(ctx, step(mutated, "Prepare private audit paths"));
    runStep(ctx, step(mutated, "Configure selected cluster"), { STAGING_KUBE_CONFIG: SYNTHETIC_KUBECONFIG });
    runStep(ctx, step(mutated, "Remove cluster credentials"));
    const residue = [...filesUnder(ctx.dirs.temp), ...filesUnder(ctx.dirs.home)]
      .filter((file) => readFileSync(file, "utf8").includes(CANARY));
    assert.ok(residue.length > 0, "the mutant must leave the credential behind (else this test guards nothing)");
  } finally {
    rmSync(ctx.root, { recursive: true, force: true });
  }
});
