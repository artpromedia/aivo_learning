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
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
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

for (const platform of ["android", "ios"]) {
  const steps = WORKFLOW.jobs[`${platform}-e2e`].steps;
  const preflight = steps.findIndex((step) => step.name === `Reconverge mutable fixture state (${platform} preflight, blocking)`);
  const leaseIndex = steps.findIndex((step) => step.name === "Lease run-scoped invite tokens (masked, shard-local)");
  const lease = steps[leaseIndex];

  test(`${platform}: fixture ownership precedes invitation rotation and uses the same parent`, () => {
    assert.ok(preflight >= 0 && leaseIndex > preflight);
    for (const key of ["E2E_STAGING_PARENT_EMAIL", "E2E_STAGING_PARENT_PASSWORD", "MAESTRO_PARENT_EMAIL", "MAESTRO_PARENT_PASSWORD"]) {
      assert.equal(lease.env[key], steps[preflight].env[key], key);
    }
  });

  function runLease(overrides = {}) {
    const dir = mkdtempSync(join(tmpdir(), "invite-lease-"));
    const envFile = join(dir, "github-env");
    const script = lease.run
      .replaceAll("${{ github.run_id }}", "123")
      .replaceAll("${{ github.run_attempt }}", "2");
    const fakeController = `
node() {
  # The shard-fixture derivation is REAL (pure YAML read, no network); only
  # the controller renew is faked.
  case "$1" in
    apps/mobile/scripts/e2e-shard-fixtures.mjs) command node "$@"; return $? ;;
  esac
  printf '%s\\n' "$@" > "$RUNNER_TEMP/controller-args"
  printf '%s\\n' "$FAKE_SECRETS" > "$RUNNER_TEMP/invite-lease-secrets.env"
  return "$FAKE_EXIT"
}
`;
    try {
      const result = spawnSync("bash", ["--noprofile", "--norc", "-eo", "pipefail", "-c", fakeController + script], {
        encoding: "utf8",
        env: {
          PATH: process.env.PATH,
          RUNNER_TEMP: dir,
          GITHUB_ENV: envFile,
          GITHUB_EVENT_NAME: "pull_request",
          FIXTURE_AUTH_TOKEN: "fixture-test-only",
          FIXTURE_BASE: "https://staging.example.test",
          SHARD_ID: "2",
          SHARD_FLOWS: "collaboration-invitation-acceptance.yaml",
          E2E_STAGING_COLLAB_EMAIL: "collab@example.test",
          FAKE_SECRETS: "MAESTRO_COLLAB_INVITE_TOKEN=test-collaboration",
          FAKE_EXIT: "0",
          ...overrides,
        },
      });
      return {
        ...result,
        exported: existsSync(envFile) ? readFileSync(envFile, "utf8") : "",
        args: existsSync(join(dir, "controller-args")) ? readFileSync(join(dir, "controller-args"), "utf8") : "",
      };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  for (const event of ["pull_request", "workflow_dispatch"]) {
    test(`${platform}: ${event} leases a fresh collaboration token`, () => {
      const result = runLease({ GITHUB_EVENT_NAME: event });
      assert.equal(result.status, 0, result.stderr);
      assert.match(result.args, /invite\.collaboration_existing_account/);
      assert.equal(result.exported, "LEASED_MAESTRO_COLLAB_INVITE_TOKEN=test-collaboration\n");
      assert.match(result.stdout, /::add-mask::test-collaboration/);
    });
  }

  test(`${platform}: both invite flows require both leased tokens`, () => {
    const options = {
      SHARD_FLOWS: "push-deeplink-open.yaml collaboration-invitation-acceptance.yaml",
      FAKE_SECRETS: "MAESTRO_INVITE_TOKEN=test-identity",
    };
    const incomplete = runLease(options);
    assert.equal(incomplete.status, 1);
    assert.match(incomplete.stdout, /Invite lease incomplete/);
    assert.equal(incomplete.exported, "");
    const complete = runLease({
      ...options,
      FAKE_SECRETS: options.FAKE_SECRETS + "\nMAESTRO_COLLAB_INVITE_TOKEN=test-collaboration",
    });
    assert.equal(complete.status, 0, complete.stderr);
    assert.match(complete.args, /invite\.identity_new_account,invite\.collaboration_existing_account/);
  });

  test(`${platform}: missing authorization or failed renewal stops before Maestro`, () => {
    const missing = runLease({ FIXTURE_AUTH_TOKEN: "" });
    assert.equal(missing.status, 1);
    assert.match(missing.stdout, /FIXTURE_AUTH_TOKEN required/);
    assert.equal(missing.args, "");
    const failed = runLease({ FAKE_EXIT: "1" });
    assert.equal(failed.status, 1);
    assert.equal(failed.exported, "");
  });

  test(`${platform}: unrelated shards do not mint invitations`, () => {
    const result = runLease({ SHARD_FLOWS: "login-parent.yaml", FIXTURE_AUTH_TOKEN: "" });
    assert.equal(result.status, 0);
    assert.equal(result.args, "");
    assert.equal(result.exported, "");
  });
}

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
    'ONLY=$(cd apps/mobile && node --experimental-strip-types scripts/e2e-fixture-aliases.mts --suite "$SUITE" --platforms "$platforms" --android-flows "$ANDROID_SELECTED_FLOWS" --ios-flows "$IOS_SELECTED_FLOWS")',
  ].join("\n");
  assert.ok(converge.run.includes(selection), "converge uses the planned platform and flow selection");
  assert.ok(cleanup.run.includes(selection), "cleanup recomputes the same selected aliases");
  const aliasInvocation = (step) => /ONLY=\$\([^\n]+\)/.exec(step.run)?.[0];
  assert.equal(aliasInvocation(cleanup), aliasInvocation(converge), "cleanup recomputes the identical alias invocation");
  for (const key of ["SUITE", "RUN_ANDROID", "RUN_IOS", "ANDROID_SELECTED_FLOWS", "IOS_SELECTED_FLOWS"]) {
    assert.equal(cleanup.env[key], converge.env[key], `cleanup receives converge's ${key}`);
  }
  assert.deepEqual(Object.keys(cleanup.env).sort(), [
    "ANDROID_SELECTED_FLOWS",
    "E2E_STAGING_PARENT_EMAIL",
    "E2E_STAGING_PARENT_PASSWORD",
    "FIXTURE_AUTH_TOKEN",
    "IOS_SELECTED_FLOWS",
    "FIXTURE_BASE",
    "MAESTRO_PARENT_EMAIL",
    "MAESTRO_PARENT_PASSWORD",
    "RELEASE_SHA",
    "RUN_ANDROID",
    "RUN_FAMILY",
    "RUN_IOS",
    "SUITE",
  ].sort());
  // The release acts as the family converge acted as: the same parent pair
  // and, on a pull request, the pr family the plan named for the run.
  for (const key of ["E2E_STAGING_PARENT_EMAIL", "E2E_STAGING_PARENT_PASSWORD", "MAESTRO_PARENT_EMAIL", "MAESTRO_PARENT_PASSWORD"]) {
    assert.equal(cleanup.env[key], converge.env[key], `cleanup receives converge's ${key}`);
  }
  assert.equal(cleanup.env.RUN_FAMILY, "${{ needs.plan.outputs.android_family }}");
  assert.match(cleanup.run, /scripts\/ops\/staging-fixture-controller\.mts cleanup/);
  assert.match(cleanup.run, /--base "\$FIXTURE_BASE"/);
  assert.match(cleanup.run, /--namespace "mobile-\$\{\{ github\.run_id \}\}-\$\{\{ github\.run_attempt \}\}"/);
  assert.match(cleanup.run, /--platform shared/);
  assert.match(cleanup.run, /--only "\$ONLY"/);
  assert.match(cleanup.run, /--release-sha "\$RELEASE_SHA"/);
  assert.doesNotMatch(cleanup.run, /--lane(?:\s|$)/, "omitting --lane preserves the platform-derived #shared owner");
  assert.match(cleanup.run, /\|\|\s*echo "::notice title=Preflight lease release best-effort::/);
});

test("controller converge and preflight steps with dynamic alias scopes receive the care-team invite email", () => {
  const expectedNames = [
    SEED_CONVERGE_STEP,
    "Reconverge mutable fixture state (android preflight, blocking)",
    "Reconverge mutable fixture state (ios preflight, blocking)",
  ].sort();
  const aliasScopedSteps = Object.values(WORKFLOW.jobs)
    .flatMap((job) => job.steps ?? [])
    .filter((step) =>
      typeof step.run === "string" &&
      /scripts\/ops\/staging-fixture-controller\.mts\s+(?:converge|preflight)\b/.test(step.run) &&
      /--only\s+["']?\$(?:ONLY|PREFLIGHT_ALIASES)\b/.test(step.run),
    );

  assert.deepEqual(aliasScopedSteps.map((step) => step.name).sort(), expectedNames);
  for (const step of aliasScopedSteps) {
    assert.equal(
      step.env?.MAESTRO_CARE_TEAM_INVITE_EMAIL,
      "${{ secrets.MAESTRO_CARE_TEAM_INVITE_EMAIL }}",
      `${step.name} receives the exact fixture invite identity`,
    );
  }
  // The separate fixture families are converged by the same verb through
  // scripts/ci/seed-fixture-families.mjs, which hands the controller the
  // invite identity from this step's environment.
  const familySeed = WORKFLOW.jobs["seed-preflight"].steps.filter((step) => /seed-fixture-families\.mjs converge/.test(step.run ?? ""));
  assert.equal(familySeed.length, 1);
  assert.equal(familySeed[0].env?.MAESTRO_CARE_TEAM_INVITE_EMAIL, "${{ secrets.MAESTRO_CARE_TEAM_INVITE_EMAIL }}");
  assert.match(
    readFileSync(join(ROOT, "scripts/ci/seed-fixture-families.mjs"), "utf8"),
    /MAESTRO_CARE_TEAM_INVITE_EMAIL: env\.MAESTRO_CARE_TEAM_INVITE_EMAIL \?\? ""/,
  );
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
  IS_FORK_PR: "false",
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

test("same-repo pull requests owe planned iOS evidence while fork pull requests do not", () => {
  const sameRepoPr = verdict({
    IS_FORK_PR: "false",
    IOS_BUILD: "skipped",
    IOS: "skipped",
    IOS_CERT: "skipped",
  });
  assert.equal(sameRepoPr.status, 1, sameRepoPr.out);
  assert.match(sameRepoPr.summary, /\| ios-e2e \(all shards\) \| skipped \| 54 \| not_executed \|/);

  const forkPr = verdict({
    IS_FORK_PR: "true",
    IOS_BUILD: "skipped",
    IOS: "skipped",
    IOS_CERT: "skipped",
  });
  assert.equal(forkPr.status, 0, forkPr.out);
  assert.match(forkPr.summary, /\| ios-e2e \(all shards\) \| skipped \| 54 \| not_required \|/);
});

test("partial reruns download plan and app artifacts from their producer attempt", () => {
  const planAttempt = "${{ needs.plan.outputs.plan_attempt || github.run_attempt }}";
  assert.equal(WORKFLOW.jobs.plan.outputs.plan_attempt, "${{ github.run_attempt }}");

  const planDownloads = [];
  const appDownloads = [];
  for (const [jobName, job] of Object.entries(WORKFLOW.jobs)) {
    for (const step of job.steps ?? []) {
      if (step.uses !== "actions/download-artifact@v4") continue;
      const artifact = [step.with?.name, step.with?.pattern].find((value) =>
        typeof value === "string" &&
        (value.startsWith("e2e-test-plan-") || value.startsWith("android-app-") || value.startsWith("ios-app-")),
      );
      if (artifact?.startsWith("e2e-test-plan-")) planDownloads.push({ jobName, step });
      if (artifact?.startsWith("android-app-") || artifact?.startsWith("ios-app-")) {
        appDownloads.push({ jobName, artifact });
      }
    }
  }

  assert.equal(planDownloads.length, 4);
  const expectedPlanArtifact = `e2e-test-plan-\${{ github.run_id }}-${planAttempt}`;
  for (const { jobName, step } of planDownloads) {
    assert.equal(step.with?.pattern, expectedPlanArtifact, `${jobName} keeps the plan download pattern`);
    assert.equal(step.with?.name, undefined, `${jobName} does not switch the plan download to name`);
  }

  for (const buildJob of ["android-build", "ios-build"]) {
    assert.equal(WORKFLOW.jobs[buildJob].outputs.artifact_attempt, "${{ github.run_attempt }}");
  }

  const buildAttempts = {
    android: "${{ needs.android-build.outputs.artifact_attempt || github.run_attempt }}",
    ios: "${{ needs.ios-build.outputs.artifact_attempt || github.run_attempt }}",
  };
  const shardAttempts = {
    android: "${{ needs.android-e2e.outputs.app_attempt || github.run_attempt }}",
    ios: "${{ needs.ios-e2e.outputs.app_attempt || github.run_attempt }}",
  };
  const artifactName = (platform, attempt) => `${platform}-app-\${{ github.run_id }}-${attempt}`;
  const expectedAppArtifacts = {
    "android-e2e": [artifactName("android", buildAttempts.android)],
    "android-e2e-cert": [artifactName("android", buildAttempts.android), artifactName("android", shardAttempts.android)],
    "android-device-e2e": [artifactName("android", buildAttempts.android)],
    "ios-e2e": [artifactName("ios", buildAttempts.ios)],
    "ios-e2e-cert": [artifactName("ios", buildAttempts.ios), artifactName("ios", shardAttempts.ios)],
    "ios-device-e2e": [artifactName("ios", buildAttempts.ios)],
  };

  assert.equal(appDownloads.length, Object.keys(expectedAppArtifacts).length);
  for (const [jobName, expectedNames] of Object.entries(expectedAppArtifacts)) {
    const downloads = appDownloads.filter((download) => download.jobName === jobName);
    assert.equal(downloads.length, 1, `${jobName} has one app artifact download`);
    assert.ok(expectedNames.includes(downloads[0].artifact), `${jobName} uses a producer-attempt artifact name`);
  }

  for (const [platform, shardJob, buildJob] of [
    ["android", "android-e2e", "android-build"],
    ["ios", "ios-e2e", "ios-build"],
  ]) {
    const job = WORKFLOW.jobs[shardJob];
    assert.equal(job.outputs.app_attempt, "${{ steps.capture_app_attempt.outputs.app_attempt }}");
    assert.ok(job.needs.includes(buildJob));
    assert.equal(job.steps[0].id, "capture_app_attempt", `${shardJob} captures the attempt before other steps`);
    const expression = "${{ needs." + buildJob + ".outputs.artifact_attempt || github.run_attempt }}";
    assert.equal(job.steps[0]["working-directory"], "${{ github.workspace }}");
    assert.equal(job.steps[0].env.APP_ATTEMPT, expression);
    assert.equal(
      job.steps[0].run,
      "printf 'app_attempt=%s\\n' \"$APP_ATTEMPT\" >> \"$GITHUB_OUTPUT\"",
      `${platform} shard forwards the build artifact attempt for certification`,
    );
  }
});

// The plan job's harness self-test is split so the suites ci.yml already ran
// on the commit are not repeated in front of every device run. One of them
// took over four minutes by itself when the split was made. It takes about
// 3 s now that it caps its waits, and the split is kept for release commits
// older than that cap (see the comment above the plan job's self-test
// steps). The split is only safe while every suite it skips really is in
// ci.yml, and while nothing dropped out of both.
test("plan: the self-test suites it skips where CI ran them are exactly ci.yml's, and none is lost", () => {
  const suitesOf = (run) => [...String(run ?? "").matchAll(/\S+\.test\.mjs/g)].map((m) => m[0]).sort();
  const loadYaml = (file) => {
    const parsed = spawnSync(
      "python3",
      ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", join(ROOT, file)],
      { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
    );
    assert.equal(parsed.status, 0, parsed.stderr);
    return JSON.parse(parsed.stdout);
  };
  const planSteps = loadWorkflow().jobs.plan.steps;
  const always = planSteps.filter((step) => /harness self-test/.test(step.name ?? "") && !step.if);
  const whereCiHasNot = planSteps.filter((step) => /harness self-test/.test(step.name ?? "") && step.if);
  assert.equal(always.length, 1, "one unconditional self-test step");
  assert.equal(whereCiHasNot.length, 1, "one self-test step for commits CI has not run");

  // CI runs on pull requests and on pushes to main, so only a manual
  // dispatch on another branch has no CI run behind it.
  assert.equal(whereCiHasNot[0].if, "github.event_name == 'workflow_dispatch' && github.ref != 'refs/heads/main'");
  const ci = loadYaml(".github/workflows/ci.yml");
  const triggers = ci.on ?? ci[true];
  assert.deepEqual(triggers.push.branches, ["main"]);
  assert.deepEqual(triggers.pull_request.branches, ["main"]);

  const ciStep = Object.values(ci.jobs)
    .flatMap((job) => job.steps ?? [])
    .find((step) => step.name === "Fixture controller + Mobile E2E verdict self-tests");
  assert.ok(ciStep, "ci.yml runs the fixture controller and verdict self-tests");
  assert.ok(!ciStep.if, "ci.yml runs them unconditionally");
  const skipped = suitesOf(whereCiHasNot[0].run);
  assert.deepEqual(skipped, suitesOf(ciStep.run), "every suite the plan job skips is run by ci.yml");

  // Nothing fell out: together the two steps still run the full harness set.
  const all = [...suitesOf(always[0].run), ...skipped].sort();
  assert.equal(new Set(all).size, all.length, "no suite is listed twice");
  assert.equal(all.length, 18);
  for (const suite of all) assert.ok(existsSync(join(ROOT, suite)), `${suite} exists`);
  for (const required of [
    "scripts/__tests__/staging-fixture-controller.test.mjs",
    "scripts/__tests__/device-family-invitation.test.mjs",
    "scripts/__tests__/device-invitation-issuer.test.mjs",
    "scripts/__tests__/fixture-lease.test.mjs",
    "scripts/ci/__tests__/mobile-e2e-verdict.test.mjs",
    "scripts/ci/__tests__/ios-driver-warmup-pin-scrub.test.mjs",
    "scripts/ci/__tests__/check-pin-exposure.test.mjs",
    "scripts/ci/__tests__/e2e-certification.test.mjs",
    "scripts/ci/__tests__/mobile-binary-fingerprint.test.mjs",
    "scripts/ci/__tests__/fixture-family.test.mjs",
  ]) assert.ok(all.includes(required), `${required} is still in the harness self-test`);
  // The PIN-exposure source gate stays in front of every run.
  assert.match(always[0].run, /check-pin-exposure\.mjs --source \./);
});
