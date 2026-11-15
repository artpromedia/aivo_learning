import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const workflowPath = join(root, ".github/workflows/backup-restore-drill.yml");
const parsed = spawnSync("python3", [
  "-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))",
  workflowPath,
], { encoding: "utf8" });
assert.equal(parsed.status, 0, parsed.stderr);
const workflow = JSON.parse(parsed.stdout);
const job = workflow.jobs["restore-drill"];
const step = (name) => {
  const found = job.steps.find((candidate) => candidate.name === name);
  assert.ok(found, name);
  return found;
};
const check = step("Check prerequisites without exposing values");
const run = step("Run the existing isolated restore job");
const verify = step("Verify the newly published signed receipt");

test("restore maintenance is manual, main-only, approval-bound, and read-only by default", () => {
  assert.deepEqual(Object.keys(workflow.on ?? workflow.true), ["workflow_dispatch"]);
  const mode = (workflow.on ?? workflow.true).workflow_dispatch.inputs.mode;
  assert.equal(mode.default, "check");
  assert.deepEqual(mode.options, ["check", "run"]);
  assert.equal(job.if, "${{ github.ref == 'refs/heads/main' }}");
  assert.equal(job.environment, "production");
  assert.equal(job["timeout-minutes"], 75);
  assert.deepEqual(workflow.permissions, { contents: "read" });
  assert.deepEqual(workflow.concurrency, { group: "deploy-production", "cancel-in-progress": false });
  assert.equal(run.if, "${{ inputs.mode == 'run' }}");
  assert.equal(verify.if, run.if);
  assert.equal(step("Configure production access").env.KUBE_CONFIG, "${{ secrets.PRODUCTION_KUBE_CONFIG }}");
  for (const item of job.steps) assert.equal(item["continue-on-error"], undefined);
});

test("workflow exposes no secret values, raw pod logs, or uploaded receipts", () => {
  assert.match(check.run, /get "\$resource" --ignore-not-found -o name/);
  const source = readFileSync(workflowPath, "utf8");
  assert.doesNotMatch(source, /kubectl[^\n]*\s(logs|describe|exec|apply|delete|patch)\b/);
  assert.doesNotMatch(source, /upload-artifact|require_restore_drill|accept_clerk_waiver/);
  assert.match(step("Install verified kubectl").run, /sha256sum --check/);
  assert.equal(step("Remove local credentials and receipt files").if, "${{ always() }}");
  assert.match(step("Remove local credentials and receipt files").run, /rm -f -- "\$KUBECONFIG"/);
});

test("receipt verification retains the production signature, identity and recovery contract", () => {
  assert.equal(verify.env.RESTORE_RECEIPT_HMAC_KEY, "${{ secrets.BACKUP_DR_RECEIPT_HMAC_KEY }}");
  for (const option of [
    "--require-signature", '--image-digest "$IMAGE_DIGEST"', "--stanza aivo",
    "--recovery-db aivo", "--required-tables tenants,learners,iep_profiles,audit_events",
    "--max-age-hours 48", "--max-recovery-lag-hours 26",
  ]) assert.ok(verify.run.includes(option), option);
  assert.match(verify.run, /generated < started/);
  assert.match(verify.run, /Number\.isFinite\(generated\)/);
});

function execute(block, overrides = {}) {
  const dir = mkdtempSync(join(tmpdir(), "restore-workflow-"));
  try {
    const kubectl = join(dir, "kubectl");
    writeFileSync(kubectl, `#!/usr/bin/env node
import { appendFileSync } from "node:fs";
const args = process.argv.slice(2);
appendFileSync(process.env.CALLS, JSON.stringify(args) + "\\n");
if (args.includes(process.env.MISSING_RESOURCE)) {
  process.exit(0);
}
if (args.includes(process.env.FORBIDDEN_RESOURCE)) {
  console.error("Forbidden: sensitive error body suppressed");
  process.exit(1);
}
if (args.includes("-o") && args[args.indexOf("-o") + 1] === "name") {
  if (!args.includes("backup-restore-receipt")) console.log(args[args.indexOf("get") + 1]);
} else if (args.includes("cronjob")) {
  console.log(JSON.stringify({spec:{jobTemplate:{spec:{
    backoffLimit: 0,
    activeDeadlineSeconds: process.env.BAD_DEADLINE ? 7200 : 3600,
    template:{spec:{containers:[{image:process.env.IMAGE}]}}
  }}}}));
} else if (args.includes("jobs") && args.includes("json")) {
  console.log(JSON.stringify({items:process.env.ACTIVE ? [{
    metadata:{name:"scheduled-drill",ownerReferences:[{kind:"CronJob",name:"backup-restore-verify"}]},
    status:{active:1}
  }] : []}));
} else if (args.includes("create")) {
  console.log("job created");
} else if (args.includes("job") && args.includes("get")) {
  const type = process.env.JOB_RESULT || "Complete";
  console.log(JSON.stringify({status:{conditions:type === "Pending" ? [] : [{type,status:"True"}]}}));
}
`, { mode: 0o755 });
    // Limit only the test harness's polling loop, not the deployed timeout.
    writeFileSync(join(dir, "seq"), "#!/bin/sh\nprintf '1\\n'\n", { mode: 0o755 });
    writeFileSync(join(dir, "sleep"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    const callsPath = join(dir, "calls.jsonl");
    writeFileSync(callsPath, "");
    const output = join(dir, "output");
    writeFileSync(output, "");
    const res = spawnSync("bash", ["-c", block], {
      cwd: resolve(root),
      encoding: "utf8",
      timeout: 10000,
      env: {
        PATH: `${dir}:${process.env.PATH}`, HOME: dir,
        CALLS: callsPath, GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: join(dir, "summary"),
        GITHUB_RUN_ID: "123", GITHUB_RUN_ATTEMPT: "2",
        RESTORE_RECEIPT_HMAC_KEY: "test-only-key-not-for-production",
        IMAGE: `ghcr.io/artpromedia/aivo-pgbackrest@sha256:${"a".repeat(64)}`,
        ...overrides,
      },
    });
    assert.ifError(res.error);
    return {
      ...res,
      calls: readFileSync(callsPath, "utf8").trim().split("\n").filter(Boolean).map(JSON.parse),
      output: readFileSync(output, "utf8"),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("check mode reports an absent receipt without mutating the cluster", () => {
  const result = execute(check.run);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /No restore receipt exists yet/);
  assert.ok(result.calls.every((args) => args.includes("get")));
});

test("missing prerequisites fail explicitly and all prerequisites are checked", () => {
  const result = execute(check.run, { MISSING_RESOURCE: "secret/backup-dr-secrets" });
  assert.notEqual(result.status, 0);
  assert.match(result.stdout, /Missing prerequisite secret\/backup-dr-secrets/);
  assert.ok(result.calls.some((args) => args.includes("pvc/backup-dr-receipts")));
});

test("access failures never assert a prerequisite is absent or export API bodies", () => {
  const result = execute(check.run, { FORBIDDEN_RESOURCE: "secret/backup-dr-secrets" });
  assert.notEqual(result.status, 0);
  assert.match(result.stdout, /Cannot read prerequisite secret\/backup-dr-secrets/);
  assert.doesNotMatch(result.stdout, /Missing prerequisite secret\/backup-dr-secrets/);
  assert.doesNotMatch(result.stderr, /sensitive error body/);
});

test("receipt access failure cannot become an absent-receipt warning", () => {
  const result = execute(check.run, { FORBIDDEN_RESOURCE: "backup-restore-receipt" });
  assert.notEqual(result.status, 0);
  assert.match(result.stdout, /Cannot read the restore receipt; absence is unknown/);
  assert.doesNotMatch(result.stdout, /No restore receipt exists/);
});

for (const [label, env, message] of [
  ["missing signing key", { RESTORE_RECEIPT_HMAC_KEY: "" }, /HMAC_KEY is required/],
  ["mutable image", { IMAGE: "ghcr.io/artpromedia/aivo-pgbackrest:latest" }, /digest-pinned/],
  ["zero digest", { IMAGE: `ghcr.io/artpromedia/aivo-pgbackrest@sha256:${"0".repeat(64)}` }, /digest-pinned/],
  ["unbounded job", { BAD_DEADLINE: "1" }, /deadline of at most/],
  ["unfinished scheduled drill", { ACTIVE: "1" }, /already unfinished/],
]) {
  test(`run refuses ${label} before creating a job`, () => {
    const result = execute(run.run, env);
    assert.notEqual(result.status, 0);
    assert.match(result.stdout, message);
    assert.ok(result.calls.every((args) => !args.includes("create")));
  });
}

test("run creates exactly one CronJob-derived job and records its pinned image", () => {
  const result = execute(run.run);
  assert.equal(result.status, 0, result.stderr);
  const creates = result.calls.filter((args) => args.includes("create"));
  assert.deepEqual(creates, [[
    "--request-timeout=30s", "-n", "aivo-system", "create", "job",
    "restore-drill-123-2", "--from=cronjob/backup-restore-verify",
  ]]);
  assert.match(result.output, /job=restore-drill-123-2/);
  assert.match(result.output, /image_digest=sha256:a{64}/);
});

for (const [result, message] of [["Failed", /failed/], ["Pending", /Timed out/]]) {
  test(`run fails closed when the job is ${result}`, () => {
    const outcome = execute(run.run, { JOB_RESULT: result });
    assert.notEqual(outcome.status, 0);
    assert.match(outcome.stdout, message);
    assert.equal(outcome.calls.filter((args) => args.includes("create")).length, 1);
  });
}

// P7 (owner accepted the recommended default on 2026-11-15): the drill can
// pass --require-audit-content-verification, as a dispatch input that is OFF
// by default; the release owner turns it on only after the P5 dry run passed
// on restored production data.
function runVerify(overrides = {}) {
  const dir = mkdtempSync(join(tmpdir(), "restore-verify-"));
  try {
    const calls = join(dir, "node-calls.jsonl");
    writeFileSync(calls, "");
    writeFileSync(join(dir, "node"), `#!/bin/sh\nprintf '%s\\n' "$*" >> "${calls}"\nexit 0\n`, { mode: 0o755 });
    // The receipt fetch is exercised by restore-drill-gate.test.mjs; here it is a stub in the step's cwd.
    spawnSync("mkdir", ["-p", join(dir, "work", "scripts", "ci")]);
    writeFileSync(join(dir, "work", "scripts", "ci", "fetch-restore-receipt.sh"), "exit 0\n");
    const res = spawnSync("bash", ["-c", verify.run], {
      cwd: join(dir, "work"),
      encoding: "utf8",
      timeout: 10000,
      env: {
        PATH: `${dir}:${process.env.PATH}`, HOME: dir, RECEIPT_DIR: join(dir, "receipt"),
        GITHUB_STEP_SUMMARY: join(dir, "summary"), IMAGE_DIGEST: `sha256:${"a".repeat(64)}`,
        STARTED_AT: "2026-11-15T00:00:00Z", RESTORE_RECEIPT_HMAC_KEY: "test-only-key-not-for-production",
        ...overrides,
      },
    });
    assert.ifError(res.error);
    assert.equal(res.status, 0, res.stderr);
    return readFileSync(calls, "utf8").split("\n").filter((l) => l.includes("verify-restore-receipt.mjs"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("P7: --require-audit-content-verification is a dispatch input that defaults to off", () => {
  const input = (workflow.on ?? workflow.true).workflow_dispatch.inputs.require_audit_content_verification;
  assert.equal(input.type, "boolean");
  assert.equal(input.default, false);
  assert.match(input.description, /P5 dry run/);
  assert.equal(verify.env.REQUIRE_AUDIT_CONTENT_VERIFICATION, "${{ inputs.require_audit_content_verification }}");
});

test("P7: off (default or false) judges the receipt as before; on passes the flag to the receipt verifier", () => {
  for (const off of [undefined, "", "false"]) {
    const [call] = runVerify(off === undefined ? {} : { REQUIRE_AUDIT_CONTENT_VERIFICATION: off });
    assert.ok(call, "the receipt verifier ran");
    assert.ok(!call.includes("--require-audit-content-verification"), `off (${JSON.stringify(off)}) adds no flag`);
    assert.ok(call.includes("--recovery-db aivo") && call.includes("--max-recovery-lag-hours 26"), "the pinned contract is unchanged");
  }
  const [on] = runVerify({ REQUIRE_AUDIT_CONTENT_VERIFICATION: "true" });
  assert.ok(on.includes("--require-audit-content-verification"), "on passes the flag");
});
