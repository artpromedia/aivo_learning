import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { bootstrapBackupDr } from "../../deploy/bootstrap-backup-dr.mjs";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const sha = "a".repeat(40);
const digest = `sha256:${"b".repeat(64)}`;
const hmacKey = "c".repeat(64);
const sentinel = "tenants:id:operator-selected-test-tenant";
const template = readFileSync(join(root, "infra/backup/restore-verify-cronjob.yaml"), "utf8");
const manifest = {
  commit: sha,
  opsImages: { "backup-dr": { repository: "ghcr.io/artpromedia/aivo-pgbackrest", digest, tag: `sha-${sha}` } },
};
const backupData = Object.fromEntries([...template.matchAll(/secretKeyRef: \{ name: backup-dr-secrets, key: ([A-Z0-9_]+) \}/g)]
  .map((match) => [match[1], Buffer.from("test-only").toString("base64")]));

function cluster(overrides = {}) {
  const resources = {
    "secret/backup-dr-secrets": { data: backupData },
    "jobs/": { items: [] },
    ...overrides,
  };
  const calls = [];
  const kubectl = (args, input) => {
    calls.push({ args, input });
    if (args[0] === "get") {
      const name = args[2] === "--ignore-not-found" ? "" : args[2];
      const value = resources[`${args[1]}/${name}`];
      return value ? JSON.stringify(value) : "";
    }
    if (args[0] === "apply") {
      assert.ok(args[2].endsWith("/infra/backup/restore-verify-support.yaml"));
      for (const [kind, name] of [
        ["serviceaccount", "backup-dr"], ["role", "backup-dr-receipt-publisher"],
        ["rolebinding", "backup-dr-receipt-publisher"], ["pvc", "backup-dr-receipts"],
      ]) resources[`${kind}/${name}`] = { metadata: { name } };
    } else if (input.startsWith("{")) {
      const value = JSON.parse(input);
      resources[`${value.kind.toLowerCase()}/${value.metadata.name}`] = value;
    } else {
      assert.match(input, new RegExp(`image: ghcr.io/artpromedia/aivo-pgbackrest@${digest}`));
      assert.doesNotMatch(input, /__RELEASE_MANIFEST_[A-Z0-9_]+__/);
      resources["cronjob/backup-restore-verify"] = {
        spec: { suspend: input.includes("suspend: true"), jobTemplate: { spec: { template: { spec: { containers: [{ image: `ghcr.io/artpromedia/aivo-pgbackrest@${digest}` }] } } } } },
      };
    }
    return "";
  };
  return { resources, calls, kubectl };
}

function run(state, options = {}) {
  return bootstrapBackupDr({ manifest, sha, mode: "apply", hmacKey, sentinel, kubectl: state.kubectl, ...options });
}
const mutations = (state) => state.calls.filter(({ args }) => args[0] !== "get");

test("plan performs only reads and never reports recovery certification", () => {
  const state = cluster();
  const result = run(state, { mode: "plan" });
  assert.equal(mutations(state).length, 0);
  assert.equal(result.image, `ghcr.io/artpromedia/aivo-pgbackrest@${digest}`);
  assert.equal(result.recoveryCertified, false);
  assert.equal(result.scheduledDrillsEnabled, false);
  assert.deepEqual(result.missingResources, [
    "secret/backup-dr-receipt-signing", "configmap/backup-dr-drill-config",
    "serviceaccount/backup-dr", "role/backup-dr-receipt-publisher",
    "rolebinding/backup-dr-receipt-publisher", "pvc/backup-dr-receipts", "cronjob/backup-restore-verify",
  ]);
  assert.equal(result.resources.find((resource) => resource.resource === "secret/backup-dr-secrets").action, "preserve");
  assert.ok(!JSON.stringify(result).includes(hmacKey));
  assert.ok(!JSON.stringify(result).includes(sentinel));
});

test("apply installs only the two missing inputs, support objects, and rendered CronJob", () => {
  const state = cluster();
  assert.equal(run(state).recoveryCertified, false);
  assert.deepEqual(mutations(state).map(({ args }) => args[0]), ["create", "create", "apply", "create"]);
  const signing = state.resources["secret/backup-dr-receipt-signing"];
  assert.equal(signing.data.hmacKey, Buffer.from(hmacKey).toString("base64"));
  assert.equal(signing.metadata.namespace, "aivo-system");
  assert.equal(state.resources["configmap/backup-dr-drill-config"].data.RESTORE_SENTINEL, sentinel);
  assert.equal(state.resources["configmap/backup-restore-receipt"], undefined);
  assert.equal(state.resources["cronjob/backup-restore-verify"].spec.suspend, true);
  assert.ok(state.calls.every(({ args }) => !args.join(" ").includes(hmacKey) && !args.join(" ").includes(sentinel)));
});

test("plan distinguishes present support from missing resources without mutations", () => {
  const state = cluster({ "serviceaccount/backup-dr": { metadata: { name: "backup-dr" } } });
  const result = run(state, { mode: "plan" });
  assert.equal(result.resources.find((resource) => resource.resource === "serviceaccount/backup-dr").present, true);
  assert.ok(!result.missingResources.includes("serviceaccount/backup-dr"));
  assert.equal(mutations(state).length, 0);
});

test("plan inventories operator-owned absent or incomplete backup secrets while apply stays blocked", () => {
  for (const backup of [null, { data: {} }]) {
    const state = cluster({ "secret/backup-dr-secrets": backup });
    const plan = run(state, { mode: "plan" });
    assert.equal(plan.readyToApply, false);
    assert.ok(plan.missingBackupKeys.length > 0);
    assert.equal(plan.resources[0].action, "operator-provision");
    assert.equal(plan.resources[0].present, Boolean(backup));
    assert.equal(mutations(state).length, 0);
    assert.throws(() => run(state), /must be provisioned|lacks nonempty keys/);
    assert.equal(mutations(state).length, 0);
  }
});

test("support access failure stops plan rather than reporting a missing resource", () => {
  const state = cluster();
  const invoke = state.kubectl;
  state.kubectl = (args, input) => {
    if (args[1] === "role") throw new Error("role access unavailable");
    return invoke(args, input);
  };
  assert.throws(() => run(state, { mode: "plan" }), /role access unavailable/);
  assert.equal(mutations(state).length, 0);
});

test("unsuspended readback cannot report bootstrap success", () => {
  const state = cluster();
  const invoke = state.kubectl;
  state.kubectl = (args, input) => {
    const result = invoke(args, input);
    if (args[0] === "create" && !input.startsWith("{")) state.resources["cronjob/backup-restore-verify"].spec.suspend = false;
    return result;
  };
  assert.throws(() => run(state), /not suspended/);
});

test("matching existing key and sentinel are preserved without rotation", () => {
  const state = cluster({
    "secret/backup-dr-receipt-signing": { data: { hmacKey: Buffer.from(hmacKey).toString("base64") } },
    "configmap/backup-dr-drill-config": { data: { RESTORE_SENTINEL: sentinel } },
  });
  run(state);
  assert.deepEqual(mutations(state).map(({ args }) => args[0]), ["apply", "create"]);
});

for (const [label, options, message] of [
  ["invalid mode", { mode: "anything" }, /mode must/],
  ["wrong SHA", { sha: "d".repeat(40) }, /match the verified manifest/],
  ["missing signing key", { hmacKey: "" }, /operator-provisioned/],
  ["invalid signing key", { hmacKey: "not-a-key" }, /operator-provisioned/],
  ["missing sentinel", { sentinel: "" }, /nonempty table/],
  ["empty sentinel value", { sentinel: "tenants:id:" }, /nonempty table/],
  ["invalid sentinel identifier", { sentinel: "tenants;DELETE:id:1" }, /nonempty table/],
  ["newline in sentinel", { sentinel: "tenants:id:1\n2" }, /nonempty table/],
  ["empty sentinel entry", { sentinel: "tenants:id:1;" }, /nonempty table/],
  ["zero image pin", { manifest: { ...manifest, opsImages: { "backup-dr": { ...manifest.opsImages["backup-dr"], digest: `sha256:${"0".repeat(64)}` } } } }, /zero pin/],
]) {
  test(`invalid input fails before cluster access: ${label}`, () => {
    const state = cluster();
    assert.throws(() => run(state, options), message);
    assert.equal(state.calls.length, 0);
  });
}

for (const [label, resources, message] of [
  ["existing CronJob", { "cronjob/backup-restore-verify": {} }, /already exists/],
  ["existing receipt", { "configmap/backup-restore-receipt": {} }, /existing restore receipt/],
  ["missing backup credentials", { "secret/backup-dr-secrets": null }, /backup operator/],
  ["incomplete backup credentials", { "secret/backup-dr-secrets": { data: {} } }, /nonempty keys/],
  ["different signing key", { "secret/backup-dr-receipt-signing": { data: { hmacKey: "different" } } }, /refusing rotation/],
  ["different sentinel", { "configmap/backup-dr-drill-config": { data: { RESTORE_SENTINEL: "tenants:id:different" } } }, /refusing replacement/],
  ["unknown job state", { "jobs/": {} }, /Cannot determine/],
  ["unfinished manual drill", { "jobs/": { items: [{ metadata: { name: "restore-drill-old" } }] } }, /unfinished restore job/],
  ["unfinished scheduled drill", { "jobs/": { items: [{ metadata: { name: "scheduled", ownerReferences: [{ kind: "CronJob", name: "backup-restore-verify" }] } }] } }, /unfinished restore job/],
]) {
  test(`preflight fails without mutations: ${label}`, () => {
    const state = cluster(resources);
    assert.throws(() => run(state), message);
    assert.equal(mutations(state).length, 0);
  });
}

test("finished drills and unrelated jobs do not block bootstrap", () => {
  const state = cluster({ "jobs/": { items: [
    { metadata: { name: "restore-drill-old" }, status: { conditions: [{ type: "Failed", status: "True" }] } },
    { metadata: { name: "unrelated" } },
  ] } });
  run(state);
  assert.equal(mutations(state).length, 4);
});

test("failed or mismatched post-install readback is never reported as success", () => {
  const state = cluster();
  const invoke = state.kubectl;
  state.kubectl = (args, input) => {
    const result = invoke(args, input);
    if (args[0] === "create" && !input.startsWith("{")) {
      state.resources["cronjob/backup-restore-verify"].spec.jobTemplate.spec.template.spec.containers[0].image = "wrong";
    }
    return result;
  };
  assert.throws(() => run(state), /does not match the verified release digest/);
});

test("kubectl failures suppress API error bodies and secret values", () => {
  const dir = mkdtempSync(join(tmpdir(), "restore-bootstrap-test-"));
  try {
    const input = join(dir, "manifest.json");
    writeFileSync(input, JSON.stringify(manifest));
    writeFileSync(join(dir, "kubectl"), `#!/bin/sh\nprintf '%s' "$BACKUP_DR_RECEIPT_HMAC_KEY" >&2\nexit 1\n`, { mode: 0o700 });
    const result = spawnSync(process.execPath, [join(root, "scripts/deploy/bootstrap-backup-dr.mjs"), input], {
      encoding: "utf8",
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, RELEASE_SHA: sha, BOOTSTRAP_MODE: "apply",
        BACKUP_DR_RECEIPT_HMAC_KEY: hmacKey, BACKUP_DR_RESTORE_SENTINEL: sentinel },
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /kubectl get cronjob failed/);
    assert.ok(!`${result.stdout}${result.stderr}`.includes(hmacKey));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const workflowPath = join(root, ".github/workflows/backup-restore-bootstrap.yml");
const parsed = spawnSync("python3", ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1]))))", workflowPath], { encoding: "utf8" });
assert.equal(parsed.status, 0, parsed.stderr);
const workflow = JSON.parse(parsed.stdout);
const job = workflow.jobs.bootstrap;
test("bootstrap is manual, main-only, approval-bound, serialized, and defaults to plan", () => {
  assert.deepEqual(Object.keys(workflow.on ?? workflow.true), ["workflow_dispatch"]);
  assert.equal((workflow.on ?? workflow.true).workflow_dispatch.inputs.mode.default, "plan");
  assert.equal(job.if, "${{ github.ref == 'refs/heads/main' }}");
  assert.equal(job.environment, "production");
  assert.deepEqual(workflow.permissions, { contents: "read", actions: "read" });
  assert.deepEqual(workflow.concurrency, { group: "deploy-production", "cancel-in-progress": false });
  for (const step of job.steps) assert.equal(step["continue-on-error"], undefined);
  const cleanup = job.steps.at(-1);
  assert.equal(cleanup.if, "${{ always() }}");
  assert.match(cleanup.run, /rm -f -- "\$RUNNER_TEMP\/restore-bootstrap-kubeconfig"/);
});

test("workflow pins build provenance, artifact attempt, manifest binding, and rechecks before mutation", () => {
  const source = readFileSync(workflowPath, "utf8");
  for (const text of [
    ".workflow_id == 302784704", '.path == ".github/workflows/build-artifacts.yml"',
    '.head_branch == "main"', ".head_sha == $sha", ".head_repository.full_name == $repo",
    '.conclusion == "success"', ".created_at >= $run[0].run_started_at",
    ".workflow_run.head_sha == $run[0].head_sha", "length == 1",
    "verify-release-manifest.mjs", "--scorecard", "--evidence-manifest", ".commit == $sha",
    ".run_attempt == $original[0].run_attempt", "sha256sum --check",
  ]) assert.ok(source.includes(text), text);
  assert.doesNotMatch(source, /require_restore_drill|accept_clerk_waiver|upload-artifact|--admin/);
  const mutation = job.steps.find((step) => step.name === "Recheck build attempt and bootstrap only restore infrastructure");
  assert.equal(mutation.env.BACKUP_DR_RESTORE_SENTINEL, "${{ secrets.BACKUP_DR_RESTORE_SENTINEL }}");
  assert.ok(mutation.run.indexOf(".run_attempt") < mutation.run.indexOf("bootstrap-backup-dr.mjs"));
});

test("real workflow provenance filters reject wrong, stale, duplicate and reattempted build evidence", () => {
  const filters = [...readFileSync(workflowPath, "utf8").matchAll(/jq -e [^\n]*'\n([\s\S]*?)\n\s*'/g)].map((match) => match[1]);
  assert.equal(filters.length, 3);
  const build = {
    workflow_id: 302784704, path: ".github/workflows/build-artifacts.yml",
    head_branch: "main", head_sha: sha, head_repository: { full_name: "owner/repo" },
    status: "completed", conclusion: "success", event: "push", run_attempt: 1,
    run_started_at: "2026-10-11T15:00:00Z", updated_at: "2026-10-11T16:00:00Z",
  };
  const artifact = {
    name: "release-manifest", expired: false, created_at: "2026-10-11T15:30:00Z",
    workflow_run: { head_sha: sha },
  };
  const dir = mkdtempSync(join(tmpdir(), "restore-provenance-test-"));
  try {
    const buildPath = join(dir, "run.json");
    writeFileSync(buildPath, JSON.stringify(build));
    const evaluate = (filter, data) => {
      const result = spawnSync("jq", ["-e", "--arg", "sha", sha, "--arg", "repo", "owner/repo",
        "--arg", "name", "release-manifest", "--slurpfile", "run", buildPath,
        "--slurpfile", "original", buildPath, filter], { input: JSON.stringify(data), encoding: "utf8" });
      assert.ifError(result.error);
      assert.ok([0, 1].includes(result.status), result.stderr);
      return result.status === 0;
    };
    assert.ok(evaluate(filters[0], build));
    for (const change of [
      { workflow_id: 1 }, { path: ".github/workflows/other.yml" }, { head_branch: "feature" },
      { head_sha: "d".repeat(40) }, { head_repository: { full_name: "fork/repo" } },
      { status: "in_progress" }, { conclusion: "failure" }, { event: "pull_request" },
    ]) assert.equal(evaluate(filters[0], { ...build, ...change }), false);
    assert.ok(evaluate(filters[1], [{ artifacts: [artifact] }]));
    for (const artifacts of [
      [], [artifact, artifact], [{ ...artifact, expired: true }],
      [{ ...artifact, created_at: "2026-10-11T14:59:59Z" }],
      [{ ...artifact, created_at: "2026-10-11T16:00:01Z" }],
      [{ ...artifact, workflow_run: { head_sha: "d".repeat(40) } }],
    ]) assert.equal(evaluate(filters[1], [{ artifacts }]), false);
    assert.ok(evaluate(filters[2], build));
    for (const change of [{ run_attempt: 2 }, { status: "queued" }, { conclusion: "failure" }, { head_sha: "d".repeat(40) }]) {
      assert.equal(evaluate(filters[2], { ...build, ...change }), false);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
