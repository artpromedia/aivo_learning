/**
 * The Mobile E2E verdict fails closed.
 *
 * `mobile-e2e-verdict` ("Compute the honest terminal status per platform" in
 * .github/workflows/mobile-e2e.yml) is the aggregate gate beside
 * android-e2e-cert / ios-e2e-cert. Its logic is inline shell, so these tests
 * run THAT script, extracted from the workflow file, under bash with the job
 * results GitHub would pass it:
 *
 *   - a failed or cancelled seed-preflight can never certify (Mobile E2E #595:
 *     the fixture converge failed on a 429 and every device job was skipped);
 *   - a skipped, cancelled or failed required stage, a zero-flow suite and a
 *     failed plan job are all failures, never "passed";
 *   - one platform's failure does not erase the other platform's row;
 *   - only an all-green run with nonzero flow selections passes, and iOS is
 *     owed only where the plan owes it (not on pull_request).
 *
 *   node --test scripts/ci/__tests__/mobile-e2e-verdict.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const STEP = "Compute the honest terminal status per platform";
const SEED_CONVERGE_STEP = "Converge staging fixtures (provision + reset + verify, blocking)";

function loadWorkflow() {
  const res = spawnSync(
    "python3",
    ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", join(ROOT, ".github/workflows/mobile-e2e.yml")],
    { encoding: "utf8" },
  );
  assert.equal(res.status, 0, res.stderr);
  return JSON.parse(res.stdout);
}

const WORKFLOW = loadWorkflow();

function verdictScript() {
  const job = WORKFLOW.jobs["mobile-e2e-verdict"];
  assert.ok(job, "the workflow still has a mobile-e2e-verdict job");
  const step = job.steps.find((s) => s.name === STEP);
  assert.ok(step?.run, `the verdict job still has the "${STEP}" step`);
  return step.run;
}
const SCRIPT = verdictScript();

test("failed or cancelled seed converge best-effort releases the same shared lease owner", () => {
  const steps = WORKFLOW.jobs["seed-preflight"].steps;
  const convergeIndex = steps.findIndex((s) => s.name === SEED_CONVERGE_STEP);
  assert.notEqual(convergeIndex, -1, "the seed-preflight converge step exists");
  const converge = steps[convergeIndex];
  const cleanup = steps[convergeIndex + 1];
  assert.equal(cleanup.name, "Release preflight leases (cancelled/failed converge)");
  assert.equal(cleanup.if, "cancelled() || failure()");

  const selection = [
    'platforms=""',
    '[ "$RUN_ANDROID" = "true" ] && platforms="$platforms android"',
    '[ "$RUN_IOS" = "true" ] && platforms="$platforms ios"',
    'ONLY=$(cd apps/mobile && node --experimental-strip-types scripts/e2e-fixture-aliases.mts --suite "$SUITE" --platforms "$platforms")',
  ].join("\n");
  assert.ok(converge.run.includes(selection), "cleanup uses the converge step's platform and alias selection");
  assert.ok(cleanup.run.includes(selection), "cleanup recomputes the same selected aliases");
  assert.deepEqual(Object.keys(cleanup.env).sort(), [
    "E2E_STAGING_PARENT_EMAIL",
    "E2E_STAGING_PARENT_PASSWORD",
    "FIXTURE_AUTH_TOKEN",
    "FIXTURE_BASE",
    "MAESTRO_PARENT_EMAIL",
    "MAESTRO_PARENT_PASSWORD",
    "RELEASE_SHA",
    "RUN_ANDROID",
    "RUN_IOS",
    "SUITE",
  ].sort());
  assert.match(cleanup.run, /scripts\/ops\/staging-fixture-controller\.mts cleanup/);
  assert.match(cleanup.run, /--base "\$FIXTURE_BASE"/);
  assert.match(cleanup.run, /--namespace "mobile-\$\{\{ github\.run_id \}\}-\$\{\{ github\.run_attempt \}\}"/);
  assert.match(cleanup.run, /--platform shared/);
  assert.match(cleanup.run, /--only "\$ONLY"/);
  assert.match(cleanup.run, /--release-sha "\$RELEASE_SHA"/);
  assert.doesNotMatch(cleanup.run, /--lane(?:\s|$)/, "omitting --lane preserves the platform-derived #shared owner");
  assert.match(cleanup.run, /\|\|\s*echo "::notice title=Preflight lease release best-effort::/);
});

const GREEN = {
  PLAN: "success",
  PREFLIGHT: "success",
  ANDROID_BUILD: "success",
  ANDROID: "success",
  ANDROID_CERT: "success",
  IOS_BUILD: "success",
  IOS: "success",
  IOS_CERT: "success",
  ANDROID_DEVICES: "success",
  IOS_DEVICES: "success",
  PLANNED_ANDROID: "true",
  PLANNED_IOS: "true",
  ANDROID_FLOWS: "57",
  IOS_FLOWS: "54",
  DEVICE_MATRIX: "false",
  EVENT: "workflow_dispatch",
};

function verdict(overrides = {}) {
  const dir = mkdtempSync(join(tmpdir(), "verdict-"));
  const summary = join(dir, "summary.md");
  try {
    // GitHub runs `run:` blocks as `bash --noprofile --norc -eo pipefail {0}`.
    const r = spawnSync("bash", ["--noprofile", "--norc", "-eo", "pipefail", "-c", SCRIPT], {
      encoding: "utf8",
      env: { PATH: process.env.PATH, ...GREEN, ...overrides, GITHUB_STEP_SUMMARY: summary },
    });
    let table = "";
    try {
      table = readFileSync(summary, "utf8");
    } catch {
      /* no summary written */
    }
    return { status: r.status, out: r.stdout + r.stderr, summary: table };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("an all-green run with nonzero flow selections passes", () => {
  const r = verdict();
  assert.equal(r.status, 0, r.out);
  assert.match(r.summary, /Every planned stage executed green with a nonzero flow selection/);
});

test("#595: a failed or cancelled seed-preflight can never certify, whatever the device jobs say", () => {
  for (const PREFLIGHT of ["failure", "cancelled", "skipped"]) {
    const r = verdict({ PREFLIGHT });
    assert.equal(r.status, 1, PREFLIGHT);
    assert.match(r.summary, new RegExp(`\\| seed-preflight \\| ${PREFLIGHT} \\| — \\| fixture_or_plan_failed \\|`));
    assert.match(r.out, /no device evidence exists for this run/);
  }
});

test("a failed plan job fails before anything else is read", () => {
  const r = verdict({ PLAN: "failure" });
  assert.equal(r.status, 1);
  assert.match(r.out, /the plan job did not succeed/);
});

test("a skipped, cancelled or failed REQUIRED stage is never passed", () => {
  for (const [key, value, status] of [
    ["ANDROID", "skipped", "not_executed"],
    ["IOS", "cancelled", "infrastructure_cancelled"],
    ["ANDROID_CERT", "failure", "assertion_or_infra_failed"],
    ["IOS_BUILD", "skipped", "not_executed"],
    ["IOS_CERT", "skipped", "not_executed"],
  ]) {
    const r = verdict({ [key]: value });
    assert.equal(r.status, 1, `${key}=${value}`);
    assert.match(r.summary, new RegExp(`\\| ${value} \\| [^|]+ \\| ${status} \\|`), `${key}=${value} → ${status}`);
  }
});

test("a flow-running suite with zero (or missing) selected flows is zero_flows, never passed", () => {
  for (const flows of ["0", "", "not-a-number"]) {
    const r = verdict({ ANDROID_FLOWS: flows });
    assert.equal(r.status, 1, JSON.stringify(flows));
    assert.match(r.summary, /\| android-e2e \(all shards\) \| success \| [^|]+ \| zero_flows \|/);
  }
});

test("one platform's failure never erases the other platform's diagnostic row", () => {
  const r = verdict({ ANDROID: "failure" });
  assert.equal(r.status, 1);
  assert.match(r.summary, /\| android-e2e \(all shards\) \| failure \| 57 \| assertion_or_infra_failed \|/);
  assert.match(r.summary, /\| ios-e2e \(all shards\) \| success \| 54 \| passed \|/);
  assert.match(r.summary, /\| ios-e2e-cert \| success \| — \| passed \|/);
});

test("the supplemental device matrix is required when the plan selects it", () => {
  const r = verdict({ DEVICE_MATRIX: "true", IOS_DEVICES: "skipped" });
  assert.equal(r.status, 1);
  assert.match(r.summary, /\| ios-device-e2e \(matrix\) \| skipped \| — \| not_executed \|/);
  assert.equal(verdict({ DEVICE_MATRIX: "true" }).status, 0);
});

test("iOS is owed only where the plan owes it: a pull_request run does not demand iOS evidence", () => {
  const pr = verdict({ EVENT: "pull_request", IOS_BUILD: "skipped", IOS: "skipped", IOS_CERT: "skipped" });
  assert.equal(pr.status, 0, pr.out);
  assert.match(pr.summary, /\| ios-e2e \(all shards\) \| skipped \| 54 \| not_required \|/);
  // …but a dispatched run that planned iOS and skipped it is a failure.
  assert.equal(verdict({ IOS: "skipped" }).status, 1);
});
