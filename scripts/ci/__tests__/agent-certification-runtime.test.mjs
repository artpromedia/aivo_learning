import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const parsed = spawnSync("python3", ["-c", `
import json, sys, yaml
print(json.dumps(yaml.safe_load(open(sys.argv[1]))))
`, join(root, ".github/workflows/agent-certification.yml")], { encoding: "utf8" });
assert.equal(parsed.status, 0, parsed.stderr);
const workflow = JSON.parse(parsed.stdout);
const steps = workflow.jobs.certify.steps;
const step = (name) => {
  const found = steps.find((entry) => entry.name === name);
  assert.ok(found, `missing step: ${name}`);
  return found;
};
const config = step("Require owned model configuration (fail-closed)");
const start = step("Start the isolated certification environment (exact digests)");
const cleanup = step("Tear down the certification environment");

test("failed synthetic moderation evidence is retained before teardown, separately from certification", (t) => {
  const collect = step("Collect failed certification moderation evidence");
  const upload = step("Upload failed certification diagnostics (never a scorecard)");
  assert.equal(collect.if, "${{ failure() }}");
  assert.equal(upload.if, "${{ failure() }}");
  assert.ok(steps.indexOf(collect) < steps.indexOf(upload));
  assert.ok(steps.indexOf(upload) < steps.indexOf(cleanup));
  assert.equal(upload.with.name, "agent-certification-failure-diagnostics");
  assert.doesNotMatch(upload.with.path, /scorecard/);
  const f = fixture(t);
  assert.equal(run(collect.run, { ...f.env, EVIDENCE_DIR: join(f.dir, "evidence") }).status, 0);
  const copies = readFileSync(f.calls, "utf8").trim().split("\n").map(JSON.parse);
  assert.deepEqual(copies.map((args) => args[1]), [
    "cert-ai-svc:/tmp/aivo_content_moderation.log",
    "cert-ai-svc:/tmp/aivo_circuit_breaker.log",
  ]);
});
const valid = {
  AIVO_MODEL_GATEWAY_URL: "https://models.example.test",
  AIVO_SELF_HOSTED_MODELS: "aivo-tutor,aivo-reasoner,aivo-tts",
  AIVO_SELF_HOSTED_DEFAULT_MODEL: "aivo-tutor",
  RESPONSIBLE_AI_SVC_URL: "https://responsible-ai.example.test",
  WORKLOAD_ASSERTION: "test-workload-assertion",
  INTERNAL_SERVICE_TOKEN: "test-responsible-ai-token",
};

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "agent-certification-runtime-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const envFile = join(dir, "github-env");
  writeFileSync(envFile, "");
  const calls = join(dir, "docker-calls");
  const docker = join(dir, "docker");
  writeFileSync(docker, `#!/usr/bin/env node
import { appendFileSync } from "node:fs";
appendFileSync(process.env.DOCKER_CALLS, JSON.stringify(process.argv.slice(2)) + "\\n");
`, { mode: 0o700 });
  return {
    dir, envFile, calls,
    env: {
      PATH: `${dir}:${process.env.PATH}`,
      RUNNER_TEMP: dir,
      GITHUB_ENV: envFile,
      DOCKER_CALLS: calls,
      ...valid,
    },
  };
}

function run(script, env) {
  return spawnSync("bash", ["-c", script], { env, encoding: "utf8" });
}

function exportedEnv(path) {
  return Object.fromEntries(readFileSync(path, "utf8").trim().split("\n").map((line) => {
    const index = line.indexOf("=");
    return [line.slice(0, index), line.slice(index + 1)];
  }));
}

test("owned runtime inputs are explicitly forwarded through the reusable workflow", () => {
  const caller = spawnSync("python3", ["-c", `
import json, sys, yaml
print(json.dumps(yaml.safe_load(open(sys.argv[1]))["jobs"]["certify"]["secrets"]))
`, join(root, ".github/workflows/build-artifacts.yml")], { encoding: "utf8" });
  assert.equal(caller.status, 0, caller.stderr);
  const secrets = JSON.parse(caller.stdout);
  const declared = workflow.on?.workflow_call ?? workflow.true.workflow_call;
  for (const name of ["AIVO_CONTENT_EVAL_WORKLOAD_TOKEN", "INTERNAL_SERVICE_TOKEN", "AIVO_CERTIFICATION_SSH_KEY"]) {
    assert.ok(Object.hasOwn(declared.secrets, name));
    assert.equal(secrets[name], `\${{ secrets.${name} }}`);
  }
  for (const name of Object.keys(valid).filter((name) => !["WORKLOAD_ASSERTION", "INTERNAL_SERVICE_TOKEN"].includes(name))) {
    assert.equal(workflow.env[name], name === "AIVO_MODEL_GATEWAY_URL"
      ? "${{ vars.AIVO_MODEL_GATEWAY_URL || secrets.AGENT_CERT_MODEL_GATEWAY_URL }}"
      : `\${{ vars.${name} }}`);
  }
  assert.ok(steps.indexOf(config) < steps.indexOf(start));
  assert.ok(steps.indexOf(step("Open restricted staging certification access")) < steps.indexOf(config));
});

test("access-only diagnostics cannot bypass release certification through workflow_call", () => {
  const events = workflow.on ?? workflow.true;
  assert.equal(events.workflow_dispatch.inputs.runtime_access_only.default, false);
  assert.equal(events.workflow_call.inputs.runtime_access_only, undefined);
  assert.equal(workflow.jobs.certify.if, "${{ github.event_name != 'workflow_dispatch' || inputs.runtime_access_only != true }}");
  assert.equal(workflow.jobs["access-preflight"].if, "${{ github.event_name == 'workflow_dispatch' && inputs.runtime_access_only == true }}");
  const preflight = readFileSync(join(root, ".github/workflows/agent-certification-access.yml"), "utf8");
  assert.match(preflight, /--probe/);
  assert.match(preflight, /--refresh/);
  assert.match(preflight, /if: \$\{\{ always\(\) \}\}/);
  assert.doesNotMatch(preflight, /agent_quality_eval|docker run|upload_agent_evidence|upload-artifact/);
});

test("private SSH transport and bridge regression suites pass without external dependencies", () => {
  for (const directory of ["scripts/ci/__tests__", "scripts/ops/tests"]) {
    const result = spawnSync("python3", ["-m", "unittest", "discover", "-s", directory, "-p", "test_agent_certification*.py"], {
      cwd: root, encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
  }
});

test("the installed SSH identity permits only fixed staging loopback forwards", () => {
  const install = readFileSync(join(root, "scripts/ops/install-agent-certification-access.sh"), "utf8");
  assert.match(install, /PermitOpen 127\.0\.0\.1:39080 127\.0\.0\.1:39081/);
  assert.match(install, /AllowTcpForwarding local/);
  assert.match(install, /AllowStreamLocalForwarding no/);
  assert.match(install, /PermitTTY no/);
  assert.match(install, /PermitUserRC no/);
  assert.match(install, /ForceCommand \/usr\/bin\/sudo -n \/usr\/local\/sbin\/aivo-certification-bridge/);
  assert.match(install, /--namespace=aivo-staging port-forward --address=127\.0\.0\.1/);
  assert.doesNotMatch(install, /aivo-prod/);
  assert.match(install, /scopes = \["invoke", "internal-eval"\]/);
  assert.doesNotMatch(install, /"scopes": \["invoke"\]\}/);
  const evaluate = step("Run the live-model agent quality eval (post-image, HTTP)");
  assert.equal(evaluate["timeout-minutes"], 45);
  assert.match(evaluate.run, /agent-certification-access\.py --refresh/);
});

test("missing and non-owned configuration fails before Docker startup", (t) => {
  const f = fixture(t);
  for (const name of Object.keys(valid)) {
    const result = run(config.run, { ...f.env, [name]: "" });
    assert.notEqual(result.status, 0, name);
    assert.match(result.stdout, /::error::/, name);
    assert.equal(readFileSync(f.envFile, "utf8"), "", name);
  }
  for (const overrides of [
    { AIVO_MODEL_GATEWAY_URL: "http://models.example.test" },
    { RESPONSIBLE_AI_SVC_URL: "http://responsible-ai.example.test" },
    { AIVO_SELF_HOSTED_MODELS: "aivo-educore,openai/gpt-4o" },
    { AIVO_SELF_HOSTED_MODELS: "aivo-educore, aivo-tutor" },
    { AIVO_SELF_HOSTED_DEFAULT_MODEL: "aivo-missing" },
    { AIVO_SELF_HOSTED_DEFAULT_MODEL: "anthropic/claude" },
    { AIVO_SELF_HOSTED_MODELS: "aivo-educore", AIVO_SELF_HOSTED_DEFAULT_MODEL: "aivo-educore" },
    { AIVO_SELF_HOSTED_MODELS: "aivo-tutor" },
    { AIVO_SELF_HOSTED_MODELS: "aivo-tutor,aivo-reasoner" },
  ]) {
    const result = run(config.run, { ...f.env, ...overrides });
    assert.notEqual(result.status, 0, JSON.stringify(overrides));
    assert.match(result.stdout, /::error::/);
  }
});

test("startup supplies the actual production boot contract and cleans up the assertion", (t) => {
  const f = fixture(t);
  assert.equal(run(config.run, f.env).status, 0);
  const exported = exportedEnv(f.envFile);
  const tokenPath = exported.CERT_WORKLOAD_TOKEN_FILE;
  assert.equal(readFileSync(tokenPath, "utf8"), valid.WORKLOAD_ASSERTION);
  assert.equal(statSync(dirname(tokenPath)).mode & 0o777, 0o700);
  assert.equal(statSync(tokenPath).mode & 0o777, 0o444);
  const result = run(start.run, {
    ...f.env, ...exported,
    CERT_NETWORK: "test-certification",
    AI_SVC_IMAGE: "test-ai-svc",
    AI_SVC_DIGEST: `sha256:${"a".repeat(64)}`,
    TUTOR_SVC_IMAGE: "test-tutor-svc",
    TUTOR_SVC_DIGEST: `sha256:${"b".repeat(64)}`,
    GIT_SHA: "c".repeat(40),
    MODEL: "anthropic/judge-only",
    ANTHROPIC_API_KEY: "", OPENAI_API_KEY: "", GEMINI_API_KEY: "",
  });
  assert.equal(result.status, 0, result.stderr);
  const calls = readFileSync(f.calls, "utf8").trim().split("\n").map(JSON.parse);
  const ai = calls.find((args) => args.includes("cert-ai-svc"));
  const tutor = calls.find((args) => args.includes("cert-tutor-svc"));
  const envOf = (args) => Object.fromEntries(args.flatMap((arg, index) => {
    if (args[index - 1] !== "-e") return [];
    const separator = arg.indexOf("=");
    return [[arg.slice(0, separator), arg.slice(separator + 1)]];
  }));
  const aiEnv = envOf(ai);
  const tutorEnv = envOf(tutor);
  for (const values of [aiEnv, tutorEnv]) {
    assert.equal(values.NODE_ENV, "production");
    assert.equal(values.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS, "true");
    assert.equal(values.INTERNAL_SERVICE_TOKEN, valid.INTERNAL_SERVICE_TOKEN);
    assert.equal(values.RESPONSIBLE_AI_SVC_URL, valid.RESPONSIBLE_AI_SVC_URL);
  }
  assert.equal(aiEnv.AIVO_MODEL_GATEWAY_URL, valid.AIVO_MODEL_GATEWAY_URL);
  assert.equal(aiEnv.AIVO_SELF_HOSTED_MODELS, valid.AIVO_SELF_HOSTED_MODELS);
  assert.equal(aiEnv.AIVO_AGENT_MODELS_DECISION, valid.AIVO_SELF_HOSTED_DEFAULT_MODEL);
  assert.equal(aiEnv.AIVO_SELF_HOSTED_DEFAULT_MODEL, valid.AIVO_SELF_HOSTED_DEFAULT_MODEL);
  assert.equal(aiEnv.AIVO_SELF_HOSTED_FIRST, "on");
  assert.equal(aiEnv.AIVO_AGENT_MODELS_TEACH, "aivo-tutor");
  assert.equal(aiEnv.AIVO_AGENT_MODELS_PLAN, "aivo-reasoner");
  assert.equal(aiEnv.AIVO_FEATURE_DUAL_MODEL_ROUTING, "true");
  assert.equal(aiEnv.AIVO_DUAL_MODEL_ROLLOUT_STAGE, "internal_eval");
  assert.equal(aiEnv.AIVO_DUAL_MODEL_ROLLOUT_PERCENT, "0");
  assert.equal(aiEnv.AIVO_LESSON_GENERATION_MODEL_CHAIN, "aivo-tutor,aivo-reasoner");
  assert.equal(aiEnv.SPEECH_BUDDY_STT_PROVIDER, "owned");
  assert.equal(aiEnv.SPEECH_BUDDY_TTS_PROVIDER, "owned");
  assert.ok(ai.includes(`type=bind,source=${tokenPath},target=${aiEnv.AIVO_WORKLOAD_TOKEN_FILE},readonly`));
  assert.ok(!Object.values(aiEnv).includes("anthropic/judge-only"));
  const guards = spawnSync("python3", ["-c", `
import ast, json, pathlib, sys
source = pathlib.Path(sys.argv[1]).read_text()
names = {"assert_llm_keys_configured", "assert_no_mock_provider_in_production"}
tree = ast.parse(source)
module = ast.Module(body=[node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name in names], type_ignores=[])
scope = {}
exec(compile(module, sys.argv[1], "exec"), scope)
env = json.loads(sys.argv[2])
for name in names:
    scope[name](env)
`, join(root, "services/ai-svc/src/ai_svc/main.py"), JSON.stringify(aiEnv)], { encoding: "utf8" });
  assert.equal(guards.status, 0, guards.stderr);
  assert.equal(cleanup.if, "${{ always() }}");
  assert.equal(run(cleanup.run, { ...f.env, ...exported, CERT_NETWORK: "test-certification" }).status, 0);
  assert.throws(() => statSync(tokenPath), { code: "ENOENT" });
  assert.throws(() => statSync(dirname(tokenPath)), { code: "ENOENT" });
});

test("an exited image fails health polling without waiting for the timeout", () => {
  const health = step("Wait for health endpoints (fail closed)");
  const result = run(`
docker() { if [ "$1" = inspect ]; then printf 'false'; fi; }
curl() { echo 'unexpected curl'; return 1; }
sleep() { echo 'unexpected sleep'; }
${health.run}
`, { PATH: process.env.PATH, AI_SVC_URL: "http://127.0.0.1:18080" });
  assert.notEqual(result.status, 0);
  assert.match(result.stdout, /ai-svc exited before becoming healthy/);
  assert.doesNotMatch(result.stdout, /unexpected/);
});

test("scorecard and verifier pin the resolved serving model rather than the vendor input", () => {
  const evaluate = step("Run the live-model agent quality eval (post-image, HTTP)");
  assert.equal(evaluate.env.AGENT_EVAL_PROVIDER_NAME, "${{ env.CERT_SERVING_PROVIDER }}");
  assert.equal(evaluate.env.AGENT_EVAL_PROVIDER_MODEL, "${{ env.CERT_SERVING_MODEL }}");
  assert.equal(evaluate.env.AIVO_CERTIFICATION_EXPECTED_MODEL, "${{ env.CERT_SERVING_MODEL }}");
  const verify = steps.find((entry) => entry.run?.includes("node scripts/ci/verify-agent-scorecard.mjs"));
  assert.match(verify.run, /--expect-provider "\$\{CERT_SERVING_PROVIDER\}"/);
  assert.match(verify.run, /--expect-model "\$\{CERT_SERVING_MODEL\}"/);
  assert.doesNotMatch(verify.run, /--expect-model "\$\{MODEL\}"/);
});

const serving = step("Resolve the certification serving mode (owned unless disclosed interim)");
const hostedWindowEnd = "2099-01-01";
const activeHostedWindow = `AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL=${hostedWindowEnd}`;

function runWithHostedWindow(script, env, hostedWindow = activeHostedWindow) {
  return run(`
node() {
  if [[ "$#" != 2 || "$1" != scripts/ci/check-hosted-vendor-window.mjs || "$2" != --active-ai-svc-env ]]; then
    echo 'unexpected node invocation' >&2
    return 1
  fi
  printf '%s\n' "$TEST_HOSTED_WINDOW"
}
${script}
`, { ...env, TEST_HOSTED_WINDOW: hostedWindow });
}

function resolveServing(env, hostedWindow) {
  return runWithHostedWindow(serving.run, env, hostedWindow);
}

test("serving mode defaults to owned and resolves the owned pin", (t) => {
  assert.equal(workflow.env.AIVO_CERTIFICATION_SERVING, "${{ vars.AIVO_CERTIFICATION_SERVING || 'owned' }}");
  assert.ok(steps.indexOf(config) < steps.indexOf(serving));
  assert.ok(steps.indexOf(serving) < steps.indexOf(start));
  const f = fixture(t);
  const result = run(`node() { echo 'owned mode must not resolve the hosted window' >&2; return 1; }\n${serving.run}`, {
    ...f.env, AIVO_CERTIFICATION_SERVING: "owned", ANTHROPIC_API_KEY: "",
  });
  assert.equal(result.status, 0, result.stderr);
  const exported = exportedEnv(f.envFile);
  assert.equal(exported.CERT_SERVING_PROVIDER, "aivo");
  assert.equal(exported.CERT_SERVING_MODEL, "aivo-tutor");
  assert.equal(exported.CERT_HOSTED_WINDOW_ENV, "");
});

test("anthropic-interim requires an active hosted window, a key and an anthropic/ model", (t) => {
  const f = fixture(t);
  const base = { ...f.env, AIVO_CERTIFICATION_SERVING: "anthropic-interim", AIVO_CERTIFICATION_INTERIM_MODEL: "anthropic/claude-opus-5" };
  const ok = resolveServing({ ...base, ANTHROPIC_API_KEY: "k" });
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /::warning title=Interim Anthropic certification::/);
  const exported = exportedEnv(f.envFile);
  assert.equal(exported.CERT_SERVING_PROVIDER, "anthropic");
  assert.equal(exported.CERT_SERVING_MODEL, "anthropic/claude-opus-5");
  assert.equal(exported.CERT_HOSTED_WINDOW_ENV, activeHostedWindow);
  writeFileSync(f.envFile, "");
  const closed = resolveServing({ ...base, ANTHROPIC_API_KEY: "k" }, "");
  assert.notEqual(closed.status, 0);
  assert.match(closed.stdout, /anthropic-interim certification requires an active committed ai-svc hosted-vendor window/);
  assert.equal(readFileSync(f.envFile, "utf8"), "");
  assert.notEqual(resolveServing({ ...base, ANTHROPIC_API_KEY: "" }).status, 0);
  for (const model of ["gemini/gemini-3", "anthropic/", "aivo-tutor"]) {
    assert.notEqual(resolveServing({ ...base, ANTHROPIC_API_KEY: "k", AIVO_CERTIFICATION_INTERIM_MODEL: model }).status, 0, model);
  }
  assert.notEqual(resolveServing({ ...f.env, AIVO_CERTIFICATION_SERVING: "hosted", ANTHROPIC_API_KEY: "k" }).status, 0);
});

// A registry that refuses `pull` a set number of times, and a `sleep` that
// records its argument and returns at once (the fixture directory is first on
// PATH, so the step's own `sleep` resolves to it).
function flakyRegistry(f, pullFailures) {
  const failures = join(f.dir, "docker-pull-failures");
  const sleeps = join(f.dir, "sleep-calls");
  writeFileSync(failures, String(pullFailures));
  writeFileSync(sleeps, "");
  writeFileSync(join(f.dir, "docker"), `#!/usr/bin/env node
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
const args = process.argv.slice(2);
appendFileSync(process.env.DOCKER_CALLS, JSON.stringify(args) + "\\n");
if (args[0] === "pull") {
  const left = Number(readFileSync(process.env.DOCKER_PULL_FAILURES, "utf8"));
  if (left > 0) {
    writeFileSync(process.env.DOCKER_PULL_FAILURES, String(left - 1));
    console.error("not found");
    process.exit(1);
  }
}
`, { mode: 0o700 });
  writeFileSync(join(f.dir, "sleep"), `#!/usr/bin/env bash
echo "$1" >> "$SLEEP_CALLS"
`, { mode: 0o700 });
  return { DOCKER_PULL_FAILURES: failures, SLEEP_CALLS: sleeps };
}

function startWithRegistry(t, pullFailures) {
  const f = fixture(t);
  assert.equal(run(config.run, f.env).status, 0);
  const registry = flakyRegistry(f, pullFailures);
  const result = run(start.run, {
    ...f.env, ...exportedEnv(f.envFile), ...registry,
    CERT_NETWORK: "test-certification",
    AI_SVC_IMAGE: "test-ai-svc", AI_SVC_DIGEST: `sha256:${"a".repeat(64)}`,
    TUTOR_SVC_IMAGE: "test-tutor-svc", TUTOR_SVC_DIGEST: `sha256:${"b".repeat(64)}`,
    GIT_SHA: "c".repeat(40), MODEL: "anthropic/judge-only",
    ANTHROPIC_API_KEY: "", OPENAI_API_KEY: "", GEMINI_API_KEY: "",
  });
  const calls = readFileSync(f.calls, "utf8").trim().split("\n").map(JSON.parse);
  const sleeps = readFileSync(registry.SLEEP_CALLS, "utf8").trim().split("\n").filter(Boolean);
  return { result, calls, sleeps };
}

test("startup retries a refused pull of an exact digest, then starts that same digest", (t) => {
  const aiRef = `test-ai-svc@sha256:${"a".repeat(64)}`;
  const tutorRef = `test-tutor-svc@sha256:${"b".repeat(64)}`;
  const { result, calls, sleeps } = startWithRegistry(t, 2);
  assert.equal(result.status, 0, result.stderr);
  const pulls = calls.filter((args) => args[0] === "pull").map((args) => args.at(-1));
  assert.deepEqual(pulls, [aiRef, aiRef, aiRef, tutorRef]);
  assert.deepEqual(sleeps, ["5", "15"]);
  assert.match(result.stdout, /::warning title=Certification image pull retry::pull 1 of 4 failed/);
  assert.doesNotMatch(result.stdout, /::error/);
  // Both pulls finish before anything is started, and what starts is the
  // digest that was pulled.
  const firstRun = calls.findIndex((args) => args[0] === "run");
  const lastPull = calls.findLastIndex((args) => args[0] === "pull");
  assert.ok(lastPull < firstRun);
  assert.equal(calls.find((args) => args.includes("cert-ai-svc")).at(-1), aiRef);
  assert.equal(calls.find((args) => args.includes("cert-tutor-svc")).at(-1), tutorRef);
});

test("startup fails closed when an exact digest cannot be pulled, and starts nothing", (t) => {
  const { result, calls, sleeps } = startWithRegistry(t, 99);
  assert.notEqual(result.status, 0);
  assert.match(result.stdout, /::error title=Certification image unavailable::test-ai-svc@sha256:a{64} could not be pulled in 4 attempts/);
  assert.equal(calls.filter((args) => args[0] === "pull").length, 4);
  assert.deepEqual(sleeps, ["5", "15", "30"]);
  assert.deepEqual(calls.filter((args) => args[0] !== "pull"), []);
});

test("startup forwards the hosted window and tenant-scoped fallback only in active non-owned modes", (t) => {
  const f = fixture(t);
  assert.equal(run(config.run, f.env).status, 0);
  const exported = exportedEnv(f.envFile);
  const startEnv = (mode, hostedWindow) => {
    writeFileSync(f.calls, "");
    const result = run(start.run, {
      ...f.env, ...exported,
      AIVO_CERTIFICATION_SERVING: mode,
      CERT_SERVING_MODEL: mode === "anthropic-interim" ? "anthropic/claude-opus-5" : "aivo-tutor",
      CERT_HOSTED_WINDOW_ENV: hostedWindow,
      AIVO_CERTIFICATION_INTERIM_MODEL: "anthropic/claude-opus-5",
      CERT_NETWORK: "test-certification",
      AI_SVC_IMAGE: "test-ai-svc", AI_SVC_DIGEST: `sha256:${"a".repeat(64)}`,
      TUTOR_SVC_IMAGE: "test-tutor-svc", TUTOR_SVC_DIGEST: `sha256:${"b".repeat(64)}`,
      GIT_SHA: "c".repeat(40), MODEL: "anthropic/judge-only",
      ANTHROPIC_API_KEY: "k", OPENAI_API_KEY: "", GEMINI_API_KEY: "",
    });
    assert.equal(result.status, 0, result.stderr);
    const ai = readFileSync(f.calls, "utf8").trim().split("\n").map(JSON.parse).find((args) => args.includes("cert-ai-svc"));
    assert.equal(ai.at(-1), `test-ai-svc@sha256:${"a".repeat(64)}`);
    return Object.fromEntries(ai.flatMap((arg, index) => {
      if (ai[index - 1] !== "-e") return [];
      const separator = arg.indexOf("=");
      return [[arg.slice(0, separator), arg.slice(separator + 1)]];
    }));
  };
  for (const unhosted of [startEnv("owned", activeHostedWindow), startEnv("auto", "")]) {
    assert.equal(unhosted.AIVO_ANTHROPIC_FALLBACK_ENABLED, undefined);
    assert.equal(unhosted.AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL, undefined);
    assert.equal(unhosted.DATABASE_URL, undefined);
    assert.equal(unhosted.AIVO_SELF_HOSTED_DEFAULT_MODEL, "aivo-tutor");
  }
  const interim = startEnv("anthropic-interim", activeHostedWindow);
  assert.equal(interim.AIVO_ANTHROPIC_FALLBACK_ENABLED, "true");
  assert.equal(interim.AIVO_ANTHROPIC_FALLBACK_MODEL, "anthropic/claude-opus-5");
  assert.equal(interim.AIVO_ANTHROPIC_FALLBACK_TENANTS, "t_eval");
  assert.equal(interim.AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL, hostedWindowEnd);
  assert.equal(interim.AI_SVC_FLEET_BUDGET, "off");
  assert.match(interim.DATABASE_URL, /@cert-postgres:5432\/certify$/);
  assert.equal(interim.AIVO_SELF_HOSTED_DEFAULT_MODEL, "aivo-tutor");
  assert.equal(interim.AIVO_SELF_HOSTED_FIRST, "on");
  assert.equal(interim.AIVO_AGENT_MODELS_DECISION, "aivo-tutor");
  const auto = startEnv("auto", activeHostedWindow);
  assert.equal(auto.AIVO_ANTHROPIC_FALLBACK_ENABLED, "true");
  assert.equal(auto.AIVO_ANTHROPIC_FALLBACK_MODEL, "anthropic/claude-opus-5");
  assert.equal(auto.AIVO_ANTHROPIC_FALLBACK_TENANTS, "t_eval");
  assert.equal(auto.AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL, hostedWindowEnd);
  assert.equal(auto.AIVO_SELF_HOSTED_DEFAULT_MODEL, "aivo-tutor");
  const seed = step("Seed the synthetic eval consent (anthropic-interim/auto only)");
  assert.equal(seed.if, "${{ env.CERT_HOSTED_WINDOW_ENV != '' }}");
  assert.match(seed.run, /'t_eval', 'lrn_eval', 'third_party_ai', 'active'/);
});

test("auto pins owned and only enables fallback with an active hosted window", (t) => {
  const f = fixture(t);
  const base = { ...f.env, AIVO_CERTIFICATION_SERVING: "auto", AIVO_CERTIFICATION_INTERIM_MODEL: "anthropic/claude-opus-5" };
  const ok = resolveServing({ ...base, ANTHROPIC_API_KEY: "k" });
  assert.equal(ok.status, 0, ok.stderr);
  assert.doesNotMatch(ok.stdout, /::warning/);
  const exported = exportedEnv(f.envFile);
  assert.equal(exported.CERT_SERVING_PROVIDER, "aivo");
  assert.equal(exported.CERT_SERVING_MODEL, "aivo-tutor");
  assert.equal(exported.CERT_HOSTED_WINDOW_ENV, activeHostedWindow);
  assert.notEqual(resolveServing({ ...base, ANTHROPIC_API_KEY: "" }).status, 0);
  assert.notEqual(resolveServing({ ...base, ANTHROPIC_API_KEY: "k", AIVO_CERTIFICATION_INTERIM_MODEL: "aivo-tutor" }).status, 0);

  writeFileSync(f.envFile, "");
  const closed = resolveServing({ ...base, ANTHROPIC_API_KEY: "k" }, "");
  assert.equal(closed.status, 0, closed.stderr);
  assert.match(closed.stdout, /::warning[^\n]*hosted-vendor window/i);
  assert.deepEqual(exportedEnv(f.envFile), {
    CERT_SERVING_PROVIDER: "aivo",
    CERT_SERVING_MODEL: "aivo-tutor",
    CERT_HOSTED_WINDOW_ENV: "",
  });
});

test("branch agent-eval forwards the same hosted window and refuses to boot without it", (t) => {
  const parsedCi = spawnSync("python3", ["-c", `
import json, sys, yaml
print(json.dumps(yaml.safe_load(open(sys.argv[1]))["jobs"]["agent-eval"]["steps"]))
`, join(root, ".github/workflows/ci.yml")], { encoding: "utf8" });
  assert.equal(parsedCi.status, 0, parsedCi.stderr);
  const boot = JSON.parse(parsedCi.stdout).find(({ name }) => name === "Boot the branch ai-svc (production mode, interim Anthropic fallback)");
  assert.ok(boot);
  const bootScript = `
nohup() { printf '%s\n' "$@" > "$NOHUP_CALL"; }
${boot.run}
wait
`;
  const bootEnv = {
    AGENT_EVAL_INTERIM_MODEL: "anthropic/claude-opus-5",
    AGENT_EVAL_DATABASE_URL: "postgresql://test:test@localhost/test",
    AGENT_EVAL_TENANT_ID: "branch-eval-tenant",
    ANTHROPIC_API_KEY: "test-anthropic-key",
    GITHUB_SHA: "c".repeat(40),
  };

  const open = fixture(t);
  const openCall = join(open.dir, "nohup-call");
  const started = runWithHostedWindow(bootScript, { ...open.env, ...bootEnv, NOHUP_CALL: openCall });
  assert.equal(started.status, 0, started.stderr);
  const args = readFileSync(openCall, "utf8").trim().split("\n");
  assert.equal(args[0], "env");
  assert.ok(args.includes(activeHostedWindow));
  assert.ok(args.includes("NODE_ENV=production"));
  assert.ok(args.includes("AIVO_ANTHROPIC_FALLBACK_TENANTS=branch-eval-tenant"));

  const closed = fixture(t);
  const closedCall = join(closed.dir, "nohup-call");
  const refused = runWithHostedWindow(bootScript, { ...closed.env, ...bootEnv, NOHUP_CALL: closedCall }, "");
  assert.notEqual(refused.status, 0);
  assert.match(refused.stdout, /live agent eval requires an active committed ai-svc hosted-vendor window/);
  assert.throws(() => statSync(closedCall), { code: "ENOENT" });
  assert.equal(readFileSync(closed.envFile, "utf8"), "");
});

test("smoke step re-pins the suite to the model that actually served", (t) => {
  const smoke = step("Certification smoke (resolves the serving model)");
  const evaluate = step("Run the live-model agent quality eval (post-image, HTTP)");
  assert.ok(steps.indexOf(smoke) < steps.indexOf(evaluate));
  assert.doesNotMatch(evaluate.run, /smoke\.py/);
  const attempt = (mode, json) => {
    const f = fixture(t);
    const result = run(`python3() { if [ "$1" = -c ]; then command python3 "$@"; else echo 'log line'; echo '${json}'; fi; }\n${smoke.run}`, {
      ...f.env, AIVO_CERTIFICATION_SERVING: mode, CERT_SSH_STATE_DIR: "",
    });
    return { result, exported: result.status === 0 ? exportedEnv(f.envFile) : {} };
  };
  const owned = attempt("auto", '{"servedModel":"aivo-tutor","servedProvider":"aivo"}');
  assert.equal(owned.result.status, 0, owned.result.stderr);
  assert.doesNotMatch(owned.result.stdout, /::warning/);
  assert.equal(owned.exported.CERT_SERVING_PROVIDER, "aivo");
  assert.equal(owned.exported.CERT_SERVING_MODEL, "aivo-tutor");
  const fallback = attempt("auto", '{"servedModel":"anthropic/claude-opus-5","servedProvider":"anthropic"}');
  assert.equal(fallback.result.status, 0, fallback.result.stderr);
  assert.match(fallback.result.stdout, /::warning title=Owned GPUs not serving/);
  assert.equal(fallback.exported.CERT_SERVING_PROVIDER, "anthropic");
  assert.equal(fallback.exported.CERT_SERVING_MODEL, "anthropic/claude-opus-5");
  assert.notEqual(attempt("auto", '{"servedModel":"gemini/x","servedProvider":"anthropic"}').result.status, 0);
  assert.notEqual(attempt("auto", '{"servedModel":"aivo-tutor","servedProvider":"anthropic"}').result.status, 0);
});

