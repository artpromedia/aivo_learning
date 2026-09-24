// =============================================================================
// model-serving-gate-workflow.test.mjs — g2: the post-rollout serving-gate
// PRODUCER (model-production-readiness.yml `serving-gate` job →
// reusable-model-serving-gate.yml) and its identity helper
// (scripts/ci/model-serving-identity.mjs).
//
// Proves, structurally and by executing the helper with synthetic
// assertions: the gate runs only after the SAME run's audit, only for the
// COMMITTED pools, in the target Environment, with exactly two short-lived
// single-audience identities (read, invoke) bound to the reusable file; it
// fails closed without credentials (BLOCKED_REAL_ENV, nothing written); it
// can never request a traffic-opening scope; and its artifact is exactly what
// the P01 policy and the P11 certificate consume.
//
// Run: node --test scripts/ci/__tests__/model-serving-gate-workflow.test.mjs
// =============================================================================

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { GITHUB_OIDC_ISSUER } from "../model-production-readiness.mjs";
import { EXIT, IDENTITY_AUDIENCES, acquireIdentities, main, parseAudienceSpecs, privateDirectory } from "../model-serving-identity.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..", "..", "..");
const CALLER = ".github/workflows/model-production-readiness.yml";
const CALLEE = ".github/workflows/reusable-model-serving-gate.yml";
const REPO = "artpromedia/AIVO-LEARNING-ENTERPRISE-READY";
const NOW_MS = Date.parse("2026-09-24T10:00:00Z");
const secret = "request-credential-must-never-appear";

function loadWorkflow(rel) {
  const res = spawnSync("python3", ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", join(ROOT, rel)], { encoding: "utf8" });
  assert.equal(res.status, 0, res.stderr);
  const doc = JSON.parse(res.stdout);
  doc.on = doc.on ?? doc.true;
  return doc;
}

const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
function oidc({ aud, workflow = CALLEE, environment = "production", lifetime = 300, ...extra }) {
  const iat = Math.floor(NOW_MS / 1000) - 5;
  const ref = `${REPO}/${workflow}@refs/heads/main`;
  const claims = { iss: GITHUB_OIDC_ISSUER, aud, iat, exp: iat + lifetime, environment, job_workflow_ref: ref, sub: `repo:${REPO}:environment:${environment}:job_workflow_ref:${ref}`, jti: secret, ...extra };
  return `${b64({ alg: "RS256" })}.${b64(claims)}.${Buffer.from(secret).toString("base64url")}`;
}
/** A fake OIDC endpoint that answers per requested audience. */
function issuer(answer) {
  const seen = [];
  const request = async (url) => {
    const audience = new URL(url).searchParams.get("audience");
    seen.push(audience);
    const value = answer(audience);
    return value === null ? new Response("denied", { status: 403 }) : new Response(JSON.stringify({ value }), { status: 200 });
  };
  return { request, seen };
}
const OIDC_ENV = { ACTIONS_ID_TOKEN_REQUEST_URL: "https://token.actions.example/_apis/oidc?api-version=2.0", ACTIONS_ID_TOKEN_REQUEST_TOKEN: secret, GITHUB_REPOSITORY: REPO };
const TWO = parseAudienceSpecs(["model-serving:read=read.jwt", "model-serving:invoke=invoke.jwt"]).specs;
const acquire = (answer, extra = {}) => acquireIdentities({ env: OIDC_ENV, now: () => NOW_MS, specs: TWO, workflowPath: CALLEE, environment: "production", repository: REPO, ...issuer(answer), ...extra });

describe("model-serving-identity.mjs: short-lived, single-audience, fail-closed identities", () => {
  test("only read / invoke / rollback can ever be requested — never a traffic-opening scope", () => {
    assert.deepEqual([...IDENTITY_AUDIENCES].sort(), ["model-serving:invoke", "model-serving:read", "model-serving:rollback"]);
    for (const scope of ["promote", "kill-switch", "binding.register", "program.govern", "campaign.run", "internal-eval"]) {
      const { specs, problems } = parseAudienceSpecs([`model-serving:${scope}=x.jwt`]);
      assert.deepEqual(specs, []);
      assert.deepEqual(problems, [`identity-audience-refused:model-serving:${scope}`]);
    }
    assert.deepEqual(parseAudienceSpecs(["model-serving:read=../read.jwt"]).problems, ["identity-file-name-invalid"]);
    assert.deepEqual(parseAudienceSpecs(["model-serving:read=a.jwt", "model-serving:read=b.jwt"]).problems, ["identity-audience-duplicate"]);
    assert.deepEqual(parseAudienceSpecs([]).problems, ["identity-audience-missing"]);
  });

  test("screened assertions for exactly the requested audiences, bound to the reusable file", async () => {
    const got = await acquire((aud) => oidc({ aud }));
    assert.equal(got.exit, EXIT.OK, JSON.stringify(got.codes));
    assert.deepEqual(got.tokens.map((t) => t.file), ["read.jwt", "invoke.jwt"]);
  });

  test("no OIDC grant (id-token not granted) is BLOCKED_REAL_ENV and yields nothing", async () => {
    const got = await acquireIdentities({ env: { GITHUB_REPOSITORY: REPO }, now: () => NOW_MS, specs: TWO, workflowPath: CALLEE, environment: "production", repository: REPO, request: async () => { throw new Error("must not be called"); } });
    assert.equal(got.exit, EXIT.BLOCKED_REAL_ENV);
    assert.deepEqual(got.tokens, []);
    assert.deepEqual(got.codes, ["workload-identity-unconfigured:model-serving:read", "workload-identity-unconfigured:model-serving:invoke"]);
  });

  test("any unusable assertion HOLDs and withholds EVERY token (all or nothing)", async () => {
    const cases = [
      [(aud) => (aud === "model-serving:invoke" ? null : oidc({ aud })), "workload-identity-acquisition-failed:model-serving:invoke"],
      [(aud) => oidc({ aud: aud === "model-serving:invoke" ? "model-serving:promote" : aud }), "workload-identity-audience-invalid:model-serving:invoke"],
      [(aud) => oidc({ aud: [aud, "model-serving:promote"] }), "workload-identity-audience-invalid:model-serving:read"],
      [(aud) => oidc({ aud, lifetime: 3600 }), "workload-identity-lifetime-too-long:model-serving:read"],
      [(aud) => oidc({ aud, lifetime: 10 }), "workload-identity-expired:model-serving:read"],
      [(aud) => oidc({ aud, workflow: ".github/workflows/model-production-readiness.yml" }), "workload-identity-subject-not-workflow-bound:model-serving:read"],
      [(aud) => oidc({ aud, environment: "staging" }), "workload-identity-environment-mismatch:model-serving:read"],
      [(aud) => oidc({ aud, iss: "https://evil.example" }), "workload-identity-issuer-unexpected:model-serving:read"],
      [() => "not-a-jwt", "workload-identity-malformed:model-serving:read"],
    ];
    for (const [answer, code] of cases) {
      const got = await acquire(answer);
      assert.equal(got.exit, EXIT.HOLD, code);
      assert.deepEqual(got.tokens, [], code);
      assert.ok(got.codes.includes(code), `${code} in ${JSON.stringify(got.codes)}`);
    }
    for (const bad of [{ workflowPath: "../x.yml" }, { environment: "prod" }, { repository: "not a repo" }]) {
      assert.equal((await acquire((aud) => oidc({ aud }), bad)).exit, EXIT.HOLD, JSON.stringify(bad));
    }
  });

  test("the CLI writes 0600 tokens into a private RUNNER_TEMP directory and prints no credential", async () => {
    const temp = mkdtempSync(join(tmpdir(), "g2-gate-"));
    try {
      const dir = join(temp, "serving-gate-identity");
      const logs = [];
      const out = (line) => logs.push(String(line));
      const { request } = issuer((aud) => oidc({ aud }));
      const argv = ["identities", "--workflow-path", CALLEE, "--environment", "production", "--dir", dir, "--audience", "model-serving:read=read.jwt", "--audience", "model-serving:invoke=invoke.jwt"];
      const code = await main(argv, { env: { ...OIDC_ENV, RUNNER_TEMP: temp }, request, now: () => NOW_MS, log: out, error: out });
      assert.equal(code, EXIT.OK, logs.join("\n"));
      assert.deepEqual(readdirSync(dir).sort(), ["invoke.jwt", "read.jwt"]);
      assert.equal(statSync(dir).mode & 0o777, 0o700);
      for (const f of readdirSync(dir)) assert.equal(statSync(join(dir, f)).mode & 0o777, 0o600);
      assert.ok(!logs.join("\n").includes(secret) && !logs.join("\n").includes(readFileSync(join(dir, "read.jwt"), "utf8")));
      // Without the OIDC grant: exit 3 (BLOCKED_REAL_ENV) and nothing written.
      const empty = join(temp, "second");
      const blocked = await main(argv.map((a) => (a === dir ? empty : a)), { env: { GITHUB_REPOSITORY: REPO, RUNNER_TEMP: temp }, request, now: () => NOW_MS, log: out, error: out });
      assert.equal(blocked, EXIT.BLOCKED_REAL_ENV);
      assert.equal(existsSync(empty), false);
      // A refused audience is refused before any request.
      const refused = await main(["identities", "--workflow-path", CALLEE, "--environment", "production", "--dir", empty, "--audience", "model-serving:promote=p.jwt"], { env: { ...OIDC_ENV, RUNNER_TEMP: temp }, request: async () => { throw new Error("no request"); }, now: () => NOW_MS, log: out, error: out });
      assert.equal(refused, EXIT.HOLD);
      assert.ok(!logs.join("\n").includes(secret));
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  });

  test("the token directory must really be inside RUNNER_TEMP", () => {
    const temp = mkdtempSync(join(tmpdir(), "g2-dir-"));
    const outside = mkdtempSync(join(tmpdir(), "g2-outside-"));
    try {
      assert.throws(() => privateDirectory(join(temp, "..", "escape"), temp), /outside-runner-temp/);
      assert.throws(() => privateDirectory(outside, temp), /outside-runner-temp/);
      assert.throws(() => privateDirectory(temp, temp), /outside-runner-temp/);
      symlinkSync(outside, join(temp, "link"));
      assert.throws(() => privateDirectory(join(temp, "link"), temp), /identity-directory-invalid|outside-runner-temp/);
      assert.throws(() => privateDirectory(join(temp, "link", "nested"), temp), /outside-runner-temp/);
      assert.throws(() => privateDirectory(join(temp, "x"), undefined), /unset/);
      const ok = privateDirectory(join(temp, "ok"), temp);
      assert.equal(statSync(ok).mode & 0o777, 0o700);
    } finally {
      rmSync(temp, { recursive: true, force: true });
      rmSync(outside, { recursive: true, force: true });
    }
  });

  test("`scope` publishes exactly the committed pools", async () => {
    const temp = mkdtempSync(join(tmpdir(), "g2-scope-"));
    try {
      const outFile = join(temp, "out");
      writeFileSync(outFile, "");
      assert.equal(await main(["scope"], { env: { GITHUB_OUTPUT: outFile }, log: () => {}, error: () => {} }), EXIT.OK);
      const committed = JSON.parse(readFileSync(join(ROOT, "scripts", "ci", "production-release-scope.json"), "utf8")).model;
      assert.equal(readFileSync(outFile, "utf8"), `release_kind=${committed.releaseKind}\npools=${committed.requiredPools.join(",")}\n`);
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  });
});

// ── the workflows ────────────────────────────────────────────────────────────

const TRAFFIC_SCOPES = /model-serving:(promote|kill-switch|binding\.register|program\.govern|campaign\.run|internal-eval|rollback)\b/;
const MUTATING = [
  /\bkubectl\b[^\n]*\s(apply|create|delete|patch|replace|scale|annotate|label|edit|drain|cordon|taint|set|exec|cp|debug|run)\b/,
  /\bkubectl\b[^\n]*\srollout\s+(undo|restart|resume|pause)\b/,
  /\bhelm\s+(upgrade|install|uninstall|rollback|delete)\b/,
  /\/internal\/(deployments|kill-switch)/,
];
const runText = (job) => (job.steps ?? []).map((s) => String(s.run ?? "")).join("\n");

// g2 round 2: the gate job holds id-token: write and, from "Configure selected
// cluster" on, the kubeconfig and both assertions. So it resolves NO package.
// The round-1 job ran `pip install -r services/model-serving-svc/requirements.txt`
// (open ranges, no hashes), and that third-party code then ran next to the
// credentials. Now the CLI runs on the standard library alone.
const PACKAGE_RESOLUTION = [
  /(^|[\s;&|(`'"])(pip3?|pipx|uv|poetry|pdm|conda|mamba|micromamba|easy_install|npm|npx|pnpm|yarn|bun|bunx|gem)\s/m,
  /\b(go|cargo)\s+(install|get|run)\b/,
  /\bpython3?(\s+-\S+)*\s+-m\s+(pip|ensurepip|venv|uv)\b/,
];
/** The only actions the gate job may use, each with only these inputs (no cache, no pip-install). */
const GATE_ACTION_INPUTS = {
  "actions/checkout": ["persist-credentials"],
  "actions/setup-node": ["node-version"],
  "actions/setup-python": ["python-version"],
  "actions/upload-artifact": ["name", "path", "retention-days", "if-no-files-found"],
};
/** The one way the gate job may start Python: no site-packages, no working directory, only the service's src. */
const STDLIB_GATE = "PYTHONPATH=services/model-serving-svc/src python -S -P -m model_serving_svc.serving_gate";

/** A job that holds credentials must resolve no package and start Python only as STDLIB_GATE. */
function packageProblems(job) {
  const problems = [];
  const text = runText(job);
  for (const re of PACKAGE_RESOLUTION) if (re.test(text)) problems.push(`the gate job resolves a package (${re.source}) while it holds id-token: write and the kubeconfig`);
  const pythonRuns = text.match(/\bpython3?\b/g)?.length ?? 0;
  const stdlibRuns = text.split(STDLIB_GATE).length - 1;
  if (pythonRuns === 0 || pythonRuns !== stdlibRuns) problems.push(`every python run in the gate job must be \`${STDLIB_GATE}\` (the standard library alone): ${stdlibRuns} of ${pythonRuns}`);
  for (const step of job.steps ?? []) {
    if (!step.uses) continue;
    const action = String(step.uses).split("@")[0];
    const allowed = GATE_ACTION_INPUTS[action];
    if (!allowed) problems.push(`the gate job may not use ${action}`);
    else for (const key of Object.keys(step.with ?? {})) if (!allowed.includes(key)) problems.push(`${action} with ${key}: the gate job restores no cache and installs no package`);
  }
  const names = (job.steps ?? []).map((s) => s.name);
  const check = (job.steps ?? []).findIndex((s) => String(s.run ?? "").trim() === `${STDLIB_GATE} --help > /dev/null`);
  const firstCredential = names.indexOf("Configure selected cluster");
  if (check < 0 || firstCredential < 0 || check > firstCredential) problems.push("the standard-library check must run before any credential exists");
  return problems;
}

/** Every structural rule the producer must keep (self-tested with mutants below). */
function producerProblems(caller, callee) {
  const problems = [];
  const call = caller.jobs?.["serving-gate"];
  if (!call) return ["model-production-readiness.yml has no serving-gate job"];
  const needs = Array.isArray(call.needs) ? call.needs : [call.needs];
  if (!needs.includes("audit")) problems.push("the gate must need this run's audit");
  if (/\b(always|failure|cancelled|success)\s*\(/i.test(String(call.if ?? ""))) problems.push("the gate's if must not override the implicit success() of the audit");
  if (call.uses !== `./${CALLEE}`) problems.push("the gate must call the reusable serving gate");
  if (JSON.stringify(call.permissions) !== JSON.stringify({ contents: "read", "id-token": "write" })) problems.push(`caller grant ${JSON.stringify(call.permissions)}`);
  if (call.secrets === "inherit" || Object.keys(call.secrets ?? {}).sort().join(",") !== "PRODUCTION_KUBE_CONFIG,STAGING_KUBE_CONFIG") problems.push("only the two kubeconfig secrets may be passed");
  if (JSON.stringify(Object.keys(call.with ?? {}).sort()) !== JSON.stringify(["candidate_sha", "environment"])) problems.push("the gate takes no pools input (the committed scope decides)");
  if (Object.keys(callee.on ?? {}).join(",") !== "workflow_call") problems.push("the reusable gate must be workflow_call only (never dispatched on its own)");
  const jobs = Object.entries(callee.jobs ?? {});
  if (jobs.length !== 1 || jobs[0][0] !== "gate") problems.push("the reusable gate has exactly one job, `gate`");
  const gate = callee.jobs?.gate ?? {};
  if (gate.environment !== "${{ inputs.environment }}") problems.push("the gate job must bind the target Environment");
  if (JSON.stringify(gate.permissions) !== JSON.stringify({ contents: "read", "id-token": "write" })) problems.push(`gate permissions ${JSON.stringify(gate.permissions)}`);
  const text = runText(gate);
  if (TRAFFIC_SCOPES.test(text)) problems.push("the gate requests a traffic-opening or rollback scope");
  for (const re of MUTATING) if (re.test(text)) problems.push(`the gate mutates (${re.source})`);
  const identity = (gate.steps ?? []).find((s) => /model-serving-identity\.mjs identities/.test(String(s.run ?? "")));
  const audiences = [...String(identity?.run ?? "").matchAll(/--audience (\S+)=/g)].map((m) => m[1]).sort();
  if (JSON.stringify(audiences) !== JSON.stringify(["model-serving:invoke", "model-serving:read"])) problems.push(`gate audiences ${JSON.stringify(audiences)}`);
  if (!String(identity?.run ?? "").includes(`--workflow-path ${CALLEE}`)) problems.push("the identities must be bound to the reusable file's own subject");
  problems.push(...packageProblems(gate));
  const run = (gate.steps ?? []).find((s) => String(s.run ?? "").includes(STDLIB_GATE) && String(s.run).includes("--gateway-url"));
  if (!run) problems.push(`no step runs the gate against the gateway (${STDLIB_GATE} --gateway-url …)`);
  else {
    if (run.env?.GATE_POOLS !== "${{ steps.scope.outputs.pools }}") problems.push("the gated pools must be the committed scope's (steps.scope.outputs.pools)");
    for (const flag of ["--environment \"$GATE_ENVIRONMENT\"", "--candidate-sha \"$CANDIDATE_SHA\"", "--out \"$GATE_OUTPUT_DIR/serving-gate-evidence.json\""]) if (!run.run.includes(flag)) problems.push(`the gate run lacks ${flag}`);
  }
  for (const step of gate.steps ?? []) if (step.uses && !/^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/.test(step.uses)) problems.push(`${step.uses} is not SHA-pinned (the job holds id-token: write)`);
  for (const name of ["Remove workload identities", "Remove cluster credentials"]) if ((gate.steps ?? []).find((s) => s.name === name)?.if !== "always()") problems.push(`${name} must run always()`);
  const upload = (gate.steps ?? []).find((s) => String(s.uses ?? "").startsWith("actions/upload-artifact@"));
  if (upload?.with?.name !== "serving-gate-${{ inputs.environment }}" || !String(upload?.with?.path ?? "").endsWith("/serving-gate-evidence.json")) problems.push("the evidence artifact is serving-gate-<environment>/serving-gate-evidence.json");
  return problems;
}

describe("the producer workflow: the same run's audit, the committed pools, least privilege, never traffic", () => {
  const caller = loadWorkflow(CALLER);
  const callee = loadWorkflow(CALLEE);

  test("the committed workflows satisfy every producer rule", () => {
    assert.deepEqual(producerProblems(caller, callee), []);
  });

  test("mutants are caught: each rule fails without its guard", () => {
    const mutants = [
      ["gate without the audit", (a) => { a.jobs["serving-gate"].needs = []; }, /need this run's audit/],
      ["gate that runs after a failed audit", (a) => { a.jobs["serving-gate"].if = "${{ always() && inputs.run_serving_gate }}"; }, /implicit success/],
      ["typed pools input", (a) => { a.jobs["serving-gate"].with.required_pools = "aivo-educore"; }, /takes no pools input/],
      ["inherited secrets", (a) => { a.jobs["serving-gate"].secrets = "inherit"; }, /only the two kubeconfig secrets/],
      ["write grant", (a) => { a.jobs["serving-gate"].permissions.actions = "write"; }, /caller grant/],
      ["dispatchable gate", (_a, b) => { b.on.workflow_dispatch = {}; }, /workflow_call only/],
      ["unbound Environment", (_a, b) => { delete b.jobs.gate.environment; }, /bind the target Environment/],
      ["promote audience", (_a, b) => { b.jobs.gate.steps.find((s) => /identities/.test(String(s.run ?? ""))).run += " --audience model-serving:promote=p.jwt"; }, /traffic-opening|gate audiences/],
      ["audit subject reuse", (_a, b) => { const s = b.jobs.gate.steps.find((x) => /identities/.test(String(x.run ?? ""))); s.run = s.run.replace(CALLEE, CALLER); }, /own subject/],
      ["typed pools in the gate", (_a, b) => { b.jobs.gate.steps.find((s) => /--gateway-url/.test(String(s.run ?? ""))).env.GATE_POOLS = "${{ inputs.pools }}"; }, /committed scope's/],
      ["no subject", (_a, b) => { const s = b.jobs.gate.steps.find((x) => /--gateway-url/.test(String(x.run ?? ""))); s.run = s.run.replace('--candidate-sha "$CANDIDATE_SHA"', ""); }, /lacks --candidate-sha/],
      ["kill switch call", (_a, b) => { b.jobs.gate.steps.push({ run: 'curl -X POST "$GW/api/model-serving/internal/kill-switch"' }); }, /mutates/],
      ["mutable tag", (_a, b) => { b.jobs.gate.steps[0].uses = "actions/checkout@v4"; }, /not SHA-pinned/],
      ["cleanup on success only", (_a, b) => { delete b.jobs.gate.steps.find((s) => s.name === "Remove workload identities").if; }, /must run always/],
      ["renamed artifact", (_a, b) => { b.jobs.gate.steps.find((s) => String(s.uses ?? "").startsWith("actions/upload-artifact@")).with.name = "gate"; }, /serving-gate-<environment>/],
      // g2 round 2: nothing is resolved while the job holds credentials.
      ["the round-1 pip install", (_a, b) => { b.jobs.gate.steps.splice(4, 0, { name: "Install the serving gate CLI", run: "python -m pip install --disable-pip-version-check --no-input -r services/model-serving-svc/requirements.txt" }); }, /resolves a package/],
      ["a hash-less pip3 install", (_a, b) => { b.jobs.gate.steps.push({ run: "pip3 install httpx" }); }, /resolves a package/],
      ["an npx tool", (_a, b) => { b.jobs.gate.steps.push({ run: "npx --yes some-tool" }); }, /resolves a package/],
      ["site-packages back on the path", (_a, b) => { const s = b.jobs.gate.steps.find((x) => /--gateway-url/.test(String(x.run ?? ""))); s.run = s.run.replace(" -S -P -m", " -m"); }, /standard library alone|no step runs the gate/],
      ["the working directory on the path", (_a, b) => { const s = b.jobs.gate.steps.find((x) => /--gateway-url/.test(String(x.run ?? ""))); s.run = s.run.replace(" -S -P -m", " -S -m"); }, /standard library alone|no step runs the gate/],
      ["a second python run", (_a, b) => { b.jobs.gate.steps.push({ run: "python -c 'import httpx'" }); }, /standard library alone/],
      ["a pip cache restore", (_a, b) => { b.jobs.gate.steps.find((s) => String(s.uses ?? "").startsWith("actions/setup-python@")).with.cache = "pip"; }, /with cache/],
      ["setup-python pip-install", (_a, b) => { b.jobs.gate.steps.find((s) => String(s.uses ?? "").startsWith("actions/setup-python@")).with["pip-install"] = "httpx"; }, /with pip-install/],
      ["an unlisted action", (_a, b) => { b.jobs.gate.steps.push({ uses: `astral-sh/setup-uv@${"a".repeat(40)}` }); }, /may not use astral-sh\/setup-uv/],
      ["the stdlib check dropped", (_a, b) => { b.jobs.gate.steps = b.jobs.gate.steps.filter((s) => !/--help/.test(String(s.run ?? ""))); }, /before any credential/],
      ["the stdlib check after the credentials", (_a, b) => { const i = b.jobs.gate.steps.findIndex((s) => /--help/.test(String(s.run ?? ""))); const [s] = b.jobs.gate.steps.splice(i, 1); b.jobs.gate.steps.push(s); }, /before any credential/],
    ];
    for (const [label, mutate, expected] of mutants) {
      const a = structuredClone(caller);
      const b = structuredClone(callee);
      mutate(a, b);
      assert.match(producerProblems(a, b).join("\n"), expected, label);
    }
  });

  test("the workflow's own standard-library check passes as written (no site-packages, nothing installed)", () => {
    const step = callee.jobs.gate.steps.find((s) => String(s.run ?? "").trim() === `${STDLIB_GATE} --help > /dev/null`);
    assert.ok(step, "the check step exists");
    const bin = mkdtempSync(join(tmpdir(), "g2-python-"));
    try {
      // setup-python's `python`; here the local python3 (3.11+ for -P).
      const which = spawnSync("sh", ["-c", "command -v python3"], { encoding: "utf8" });
      assert.equal(which.status, 0, "python3 is available");
      symlinkSync(which.stdout.trim(), join(bin, "python"));
      const res = spawnSync("bash", ["-euo", "pipefail", "-c", step.run], { cwd: ROOT, encoding: "utf8", env: { PATH: `${bin}:${process.env.PATH}` } });
      assert.equal(res.status, 0, res.stderr);
      // With these flags the path is the service's src plus the standard
      // library: no site-packages, no working directory.
      const probe = spawnSync("bash", ["-c", "PYTHONPATH=services/model-serving-svc/src python -S -P -c 'import json, sys; print(json.dumps(sys.path))'"], { cwd: ROOT, encoding: "utf8", env: { PATH: `${bin}:${process.env.PATH}` } });
      assert.equal(probe.status, 0, probe.stderr);
      const path = JSON.parse(probe.stdout);
      assert.equal(path[0], join(ROOT, "services", "model-serving-svc", "src"));
      assert.deepEqual(path.filter((p) => /(site|dist)-packages/.test(p) || p === "" || p === ROOT), [], JSON.stringify(path));
    } finally {
      rmSync(bin, { recursive: true, force: true });
    }
  });

  test("the audit defaults to the committed scope and the gate is an explicit opt-in", () => {
    const inputs = caller.on.workflow_dispatch.inputs;
    assert.equal(inputs.release_scope.default, "committed");
    assert.ok(inputs.release_scope.options.includes("committed"));
    assert.equal(inputs.required_pools.default, "committed");
    assert.equal(inputs.run_serving_gate.type, "boolean");
    assert.equal(inputs.run_serving_gate.default, false);
    assert.match(readFileSync(join(ROOT, CALLER), "utf8"), /^run-name: "Model readiness \$\{\{ inputs\.environment \}\} — \$\{\{ inputs\.candidate_sha \}\}\$\{\{ inputs\.run_serving_gate && ' \+ serving gate' \|\| '' \}\}"$/m);
  });

  test("the P01 policy and the P11 certificate consume exactly this job and artifact", () => {
    const policy = JSON.parse(readFileSync(join(ROOT, "scripts", "ci", "candidate-evidence-policy.json"), "utf8"));
    const e = policy.evidence.find((x) => x.id === "model-production-readiness");
    assert.equal(e.workflowPath, CALLER);
    const gateJob = `serving-gate / ${Object.keys(callee.jobs)[0]}`;
    assert.ok(e.requiredJobs.includes(gateJob), `${gateJob} is a required job`);
    const spec = e.artifacts.find((a) => a.content === "serving-gate");
    assert.deepEqual({ name: spec.name, producerJob: spec.producerJob, file: spec.file }, { name: "serving-gate-production", producerJob: gateJob, file: "serving-gate-evidence.json" });
    const req = JSON.parse(readFileSync(join(ROOT, "docs", "release", "production-certificate-requirements.json"), "utf8"));
    const cond = req.conditions.find((c) => c.id === "model.serving-gate");
    assert.equal(cond.producerGap, undefined, "the producer gap is closed by a real producer");
    assert.deepEqual(cond.producer.artifact, { name: "serving-gate-production", file: "serving-gate-evidence.json" });
    assert.equal(cond.producer.workflowPath, CALLER);
    assert.ok(cond.producer.requiredJobs.includes(gateJob) && cond.producer.requiredJobs.includes("audit"));
    assert.ok(new RegExp(cond.producer.displayTitle).test(`Model readiness production — ${"a".repeat(40)} + serving gate`));
    assert.ok(!new RegExp(cond.producer.displayTitle).test(`Model readiness staging — ${"a".repeat(40)} + serving gate`));
    assert.ok(!new RegExp(cond.producer.displayTitle).test(`Model readiness production — ${"a".repeat(40)}`), "an audit without the gate is not the producer run");
  });
});
