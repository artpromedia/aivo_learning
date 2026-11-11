/**
 * The iOS fixture family (scripts/ci/fixture-family.mjs) and the iOS phase's
 * turn (scripts/ci/wait-for-platform-turn.mjs): the two pieces that let the
 * iOS device phase overlap the Android one without sharing an account.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { resolveIosFamily, familyEnv, deriveEmail, ROLES, PARENT_EMAIL_TAG, PARENT_PASSWORD_SUFFIX, IOS_FAMILY } from "../fixture-family.mjs";
import { androidPhase, androidShardJob, expectedShardIds, listAttemptJobs, waitForTurn, ANDROID_BUILD_JOB } from "../wait-for-platform-turn.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const SHARED = { MAESTRO_PARENT_EMAIL: "Fixture.Parent@example.test", MAESTRO_PARENT_PASSWORD: "Sh4red-Parent!" };

// ── the family ───────────────────────────────────────────────────────────────

test("with only the shared parent pair, the whole iOS family is derived from it", () => {
  const result = resolveIosFamily({ ...SHARED });
  assert.equal(result.ok, true);
  const { PARENT, CAREGIVER, TEACHER, THERAPIST } = result.accounts;
  assert.equal(PARENT.email, "Fixture.Parent+e2e-ios@example.test");
  assert.equal(PARENT.password, "Sh4red-Parent!Io6!");
  assert.equal(PARENT.source, "derived:MAESTRO_PARENT_EMAIL/MAESTRO_PARENT_PASSWORD");
  assert.equal(CAREGIVER.email, "Fixture.Parent+e2e-ios+e2e-caregiver@example.test");
  assert.equal(CAREGIVER.password, "Sh4red-Parent!Io6!Cg5!");
  assert.equal(TEACHER.email, "Fixture.Parent+e2e-ios+e2e-teacher@example.test");
  assert.equal(TEACHER.password, "Sh4red-Parent!Io6!Tc3!");
  assert.equal(THERAPIST.email, "Fixture.Parent+e2e-ios+e2e-therapist@example.test");
  assert.equal(THERAPIST.password, "Sh4red-Parent!Io6!Th5!");
  assert.equal(new Set(Object.values(result.accounts).map((a) => a.email.toLowerCase())).size, 4);
});

test("the role derivation is the controller's own: same tags, same password suffixes", () => {
  const core = readFileSync(path.join(root, "scripts/ops/staging-fixture-controller-core.mts"), "utf8");
  // function deriveEmail in the controller, behaviour for behaviour.
  assert.match(core, /function deriveEmail\(parentEmail: string, tag: string\): string \{\s*const at = parentEmail\.indexOf\("@"\);\s*if \(at < 0\) return `\$\{parentEmail\}\+\$\{tag\}`;\s*return `\$\{parentEmail\.slice\(0, at\)\}\+\$\{tag\}@\$\{parentEmail\.slice\(at \+ 1\)\}`;/);
  assert.equal(deriveEmail("a@b.test", "t"), "a+t@b.test");
  assert.equal(deriveEmail("nodomain", "t"), "nodomain+t");
  const byRole = Object.fromEntries(ROLES.map((r) => [r.role, r]));
  // caregiver and therapist: the seed-account table.
  for (const role of ["CAREGIVER", "THERAPIST"]) {
    const row = new RegExp(`role: "${role}" as const, tag: "([^"]+)", name: "[^"]+", emailEnv: "MAESTRO_${role}_EMAIL", passwordEnv: "MAESTRO_${role}_PASSWORD", suffix: "([^"]+)"`).exec(core);
    assert.ok(row, `controller row for ${role}`);
    assert.equal(byRole[role].tag, row[1]);
    assert.equal(byRole[role].suffix, row[2]);
  }
  // teacher: derived beside the parent credentials.
  const teacherEmail = /const teacherEmail = nonBlank\(env\.MAESTRO_TEACHER_EMAIL\) \?\? \(parentEmail \? deriveEmail\(parentEmail, "([^"]+)"\) : ""\);/.exec(core);
  const teacherPassword = /const teacherPassword = nonBlank\(env\.MAESTRO_TEACHER_PASSWORD\) \?\? \(parentPassword \? `\$\{parentPassword\}([^`]+)` : ""\);/.exec(core);
  assert.ok(teacherEmail && teacherPassword, "controller teacher derivation");
  assert.equal(byRole.TEACHER.tag, teacherEmail[1]);
  assert.equal(byRole.TEACHER.suffix, teacherPassword[1]);
  // The family's own tag is none of the controller's, so a derived iOS parent is never one of the shared family's derived accounts.
  for (const tag of ["e2e-foreign", "e2e-collab", "e2e-teacher", "e2e-caregiver", "e2e-therapist"]) assert.notEqual(PARENT_EMAIL_TAG, tag);
  assert.ok(PARENT_PASSWORD_SUFFIX.length >= 4);
});

test("explicit iOS secrets win, pair by pair, and the rest still derives from the family's parent", () => {
  const result = resolveIosFamily({
    ...SHARED,
    MAESTRO_IOS_PARENT_EMAIL: " ios.parent@example.test ",
    MAESTRO_IOS_PARENT_PASSWORD: "Ios-Parent-1!",
    MAESTRO_IOS_TEACHER_EMAIL: "ios.teacher@example.test",
    MAESTRO_IOS_TEACHER_PASSWORD: "Ios-Teacher-1!",
  });
  assert.equal(result.ok, true);
  assert.equal(result.accounts.PARENT.email, "ios.parent@example.test");
  assert.equal(result.accounts.PARENT.source, "MAESTRO_IOS_PARENT_EMAIL/MAESTRO_IOS_PARENT_PASSWORD");
  assert.equal(result.accounts.TEACHER.email, "ios.teacher@example.test");
  assert.equal(result.accounts.TEACHER.password, "Ios-Teacher-1!");
  assert.equal(result.accounts.CAREGIVER.email, "ios.parent+e2e-caregiver@example.test");
  assert.equal(result.accounts.CAREGIVER.password, "Ios-Parent-1!Cg5!");
  // An explicit iOS parent needs no shared pair at all.
  assert.equal(resolveIosFamily({ MAESTRO_IOS_PARENT_EMAIL: "p@example.test", MAESTRO_IOS_PARENT_PASSWORD: "x" }).ok, true);
});

test("a half-set pair, a missing parent, a shared account or a line break stops resolution", () => {
  const error = (env) => {
    const result = resolveIosFamily(env);
    assert.equal(result.ok, false);
    return result.error;
  };
  assert.match(error({ ...SHARED, MAESTRO_IOS_PARENT_EMAIL: "p@example.test" }), /MAESTRO_IOS_PARENT_\* is half-configured: MAESTRO_IOS_PARENT_PASSWORD is empty/);
  assert.match(error({ ...SHARED, MAESTRO_IOS_CAREGIVER_PASSWORD: "x", MAESTRO_IOS_CAREGIVER_EMAIL: "  " }), /MAESTRO_IOS_CAREGIVER_\* is half-configured: MAESTRO_IOS_CAREGIVER_EMAIL is empty/);
  assert.match(error({ MAESTRO_PARENT_EMAIL: "p@example.test" }), /MAESTRO_PARENT_\* is half-configured/);
  assert.match(error({}), /no iOS parent pair and no shared parent pair/);
  assert.match(error({ MAESTRO_PARENT_EMAIL: "", MAESTRO_PARENT_PASSWORD: "" }), /no iOS parent pair and no shared parent pair/);
  // The iOS parent IS the shared parent: not a separate family.
  assert.match(
    error({ ...SHARED, MAESTRO_IOS_PARENT_EMAIL: "fixture.parent@EXAMPLE.test", MAESTRO_IOS_PARENT_PASSWORD: "x" }),
    /iOS family's parent is the same address as MAESTRO_PARENT_EMAIL: a family that shares an account/,
  );
  // An iOS role account that the Android lanes also sign in as.
  assert.match(
    error({ ...SHARED, MAESTRO_CAREGIVER_EMAIL: "cg@example.test", MAESTRO_IOS_CAREGIVER_EMAIL: "CG@example.test", MAESTRO_IOS_CAREGIVER_PASSWORD: "x" }),
    /iOS family's caregiver is the same address as MAESTRO_CAREGIVER_EMAIL/,
  );
  assert.match(
    error({ ...SHARED, MAESTRO_ANDROID_TEACHER_EMAIL: "t@example.test", MAESTRO_IOS_TEACHER_EMAIL: "t@example.test", MAESTRO_IOS_TEACHER_PASSWORD: "x" }),
    /same address as MAESTRO_ANDROID_TEACHER_EMAIL/,
  );
  // Two roles of the family on one address.
  assert.match(
    error({ ...SHARED, MAESTRO_IOS_TEACHER_EMAIL: "one@example.test", MAESTRO_IOS_TEACHER_PASSWORD: "x", MAESTRO_IOS_THERAPIST_EMAIL: "ONE@example.test", MAESTRO_IOS_THERAPIST_PASSWORD: "y" }),
    /iOS family's teacher and therapist are the same address/,
  );
  assert.match(error({ MAESTRO_IOS_PARENT_EMAIL: "p@example.test", MAESTRO_IOS_PARENT_PASSWORD: "a\nB=1" }), /contains a line break/);
  // No error ever quotes a value.
  for (const env of [{ ...SHARED, MAESTRO_IOS_PARENT_EMAIL: "fixture.parent@example.test", MAESTRO_IOS_PARENT_PASSWORD: "S3cretValue" }]) {
    const message = error(env);
    assert.ok(!message.includes("S3cretValue") && !message.toLowerCase().includes("fixture.parent@"), message);
  }
});

test("export masks every value before writing it, names the family, and never prints a value", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "fixture-family-"));
  const envFile = path.join(dir, "github-env");
  writeFileSync(envFile, "");
  const run = (args) =>
    spawnSync(process.execPath, [path.join(root, "scripts/ci/fixture-family.mjs"), ...args], {
      env: { PATH: process.env.PATH, GITHUB_ENV: envFile, ...SHARED },
      encoding: "utf8",
    });
  const out = run(["--mode", "export", "--job-wide"]);
  assert.equal(out.status, 0, out.stdout + out.stderr);
  const written = Object.fromEntries(readFileSync(envFile, "utf8").trim().split("\n").map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]));
  assert.deepEqual(Object.keys(written).sort(), [
    "FIXTURE_FAMILY", "IOS_FAMILY",
    "IOS_FAMILY_CAREGIVER_EMAIL", "IOS_FAMILY_CAREGIVER_PASSWORD", "IOS_FAMILY_PARENT_EMAIL", "IOS_FAMILY_PARENT_PASSWORD",
    "IOS_FAMILY_TEACHER_EMAIL", "IOS_FAMILY_TEACHER_PASSWORD", "IOS_FAMILY_THERAPIST_EMAIL", "IOS_FAMILY_THERAPIST_PASSWORD",
  ].sort());
  assert.equal(written.IOS_FAMILY, IOS_FAMILY);
  assert.equal(written.FIXTURE_FAMILY, IOS_FAMILY);
  assert.equal(written.IOS_FAMILY_PARENT_EMAIL, "Fixture.Parent+e2e-ios@example.test");
  // Every value is masked, and nothing but a mask line carries one.
  const lines = out.stdout.split("\n");
  for (const [name, value] of Object.entries(written)) {
    if (name === "IOS_FAMILY" || name === "FIXTURE_FAMILY") continue;
    assert.ok(lines.includes(`::add-mask::${value}`), `${name} is masked`);
    for (const line of lines) if (!line.startsWith("::add-mask::")) assert.ok(!line.includes(value), `${name} is printed outside a mask line`);
  }
  // Masks come before anything else is written to the log.
  assert.ok(lines[0].startsWith("::add-mask::"));

  // Without --job-wide the lease key space is left to the step that asks for it.
  writeFileSync(envFile, "");
  assert.equal(run(["--mode", "export"]).status, 0);
  assert.ok(!readFileSync(envFile, "utf8").includes("FIXTURE_FAMILY="));
  // check: resolves, writes nothing.
  writeFileSync(envFile, "");
  const check = run(["--mode", "check"]);
  assert.equal(check.status, 0);
  assert.equal(readFileSync(envFile, "utf8"), "");
  assert.ok(!check.stdout.includes("@"));
  // A failure is an error annotation and a non-zero exit.
  const failed = spawnSync(process.execPath, [path.join(root, "scripts/ci/fixture-family.mjs"), "--mode", "export"], { env: { PATH: process.env.PATH, GITHUB_ENV: envFile }, encoding: "utf8" });
  assert.equal(failed.status, 1);
  assert.match(failed.stdout, /^::error title=iOS fixture family unresolved::/);
  assert.deepEqual(familyEnv({ PARENT: { email: "a", password: "b" } }), { IOS_FAMILY: "ios", IOS_FAMILY_PARENT_EMAIL: "a", IOS_FAMILY_PARENT_PASSWORD: "b" });
});

// ── the turn ─────────────────────────────────────────────────────────────────

const SHARDS = JSON.stringify([{ id: 1, flows: "a.yaml" }, { id: 2, flows: "b.yaml" }, { id: 3, flows: "c.yaml" }]);
const job = (name, status, conclusion = null) => ({ name, status, conclusion });
const shards = (...states) => states.map(([status, conclusion], i) => job(androidShardJob(i + 1), status, conclusion));

test("the Android phase is over only when every planned shard of the attempt has completed", () => {
  const ids = expectedShardIds(SHARDS);
  assert.deepEqual(ids, [1, 2, 3]);
  const build = job(ANDROID_BUILD_JOB, "completed", "success");
  // Build still running, shards not created yet.
  assert.deepEqual(androidPhase([job(ANDROID_BUILD_JOB, "in_progress")], ids), {
    over: false,
    reason: "waiting for android-e2e (shard 1) (not started), android-e2e (shard 2) (not started), android-e2e (shard 3) (not started)",
  });
  // Build done, matrix not expanded yet: still not over.
  assert.equal(androidPhase([build], ids).over, false);
  assert.equal(androidPhase([build, ...shards(["queued"], ["queued"], ["queued"])], ids).over, false);
  assert.equal(androidPhase([build, ...shards(["completed", "success"], ["in_progress"], ["completed", "success"])], ids).over, false);
  // One shard missing from the listing is not "completed".
  assert.equal(androidPhase([build, ...shards(["completed", "success"], ["completed", "success"])], ids).over, false);
  // Any conclusion ends the wait: iOS reports when Android fails.
  for (const conclusions of [["success", "success", "success"], ["failure", "success", "cancelled"], ["failure", "failure", "failure"], ["skipped", "skipped", "skipped"]]) {
    const verdict = androidPhase([build, ...shards(...conclusions.map((c) => ["completed", c]))], ids);
    assert.deepEqual(verdict, { over: true, reason: "all 3 Android shard(s) have completed" });
  }
  // Other jobs of the run, in any state, change nothing.
  const noise = [job("plan", "completed", "success"), job("seed-preflight", "completed", "success"), job("ios-build", "in_progress"), job("ios-turn", "in_progress"), job("android-e2e-cert", "queued"), job("android-device-e2e (small-phone-api30)", "queued")];
  assert.equal(androidPhase([...noise, build, ...shards(["completed", "success"], ["completed", "success"], ["in_progress"])], ids).over, false);
  assert.equal(androidPhase([...noise, build, ...shards(["completed", "success"], ["completed", "success"], ["completed", "failure"])], ids).over, true);
});

test("a failed, cancelled or skipped Android build ends the wait: its shards never start", () => {
  const ids = expectedShardIds(SHARDS);
  for (const conclusion of ["failure", "cancelled", "skipped", "timed_out"]) {
    const verdict = androidPhase([job(ANDROID_BUILD_JOB, "completed", conclusion)], ids);
    assert.equal(verdict.over, true);
    assert.match(verdict.reason, new RegExp(`android-build ended ${conclusion}`));
  }
  // A build that is not finished says nothing.
  assert.equal(androidPhase([job(ANDROID_BUILD_JOB, "queued")], ids).over, false);
  assert.equal(androidPhase([], ids).over, false);
});

test("a listing that names one job twice is not trusted", () => {
  const ids = expectedShardIds(SHARDS);
  const verdict = androidPhase([...shards(["completed", "success"], ["completed", "success"], ["completed", "success"]), job(androidShardJob(1), "in_progress")], ids);
  assert.equal(verdict.over, false);
  assert.match(verdict.reason, /two jobs are named "android-e2e \(shard 1\)"/);
});

test("the plan's matrix is validated before it is trusted", () => {
  for (const bad of [undefined, "", "not json", "{}", "[]", '[{"flows":"a"}]', '[{"id":0}]', '[{"id":1},{"id":1}]', '[{"id":"1"}]']) {
    assert.throws(() => expectedShardIds(bad), /ANDROID_SHARDS/, String(bad));
  }
});

function clock() {
  let t = 0;
  return { now: () => t, sleep: async (ms) => void (t += ms) };
}

test("a separate iOS family, or a run without Android, does not wait and does not read the API", async () => {
  const list = async () => assert.fail("the API must not be read");
  assert.deepEqual(await waitForTurn({ family: "ios", runAndroid: "true", shardsJson: SHARDS, list }), { waitedMs: 0, reason: "the iOS lanes have a fixture family of their own: nothing to wait for" });
  assert.deepEqual(await waitForTurn({ family: "shared", runAndroid: "false", shardsJson: "", list }), { waitedMs: 0, reason: "Android is not part of this run" });
  // An unknown mode is an error, never "no wait".
  for (const family of [undefined, "", "split", "IOS", "android"]) {
    await assert.rejects(waitForTurn({ family, runAndroid: "true", shardsJson: SHARDS, list }), /IOS_FAMILY must be ios or shared/);
  }
  for (const runAndroid of [undefined, "", "yes", "1"]) {
    await assert.rejects(waitForTurn({ family: "shared", runAndroid, shardsJson: SHARDS, list }), /RUN_ANDROID must be true or false/);
  }
  await assert.rejects(waitForTurn({ family: "shared", runAndroid: "true", shardsJson: "[]", list }), /ANDROID_SHARDS/);
});

test("the shared family waits through the build and the shards, and returns when the last shard completes", async () => {
  const { now, sleep } = clock();
  const build = job(ANDROID_BUILD_JOB, "completed", "success");
  const timeline = [
    [job(ANDROID_BUILD_JOB, "in_progress")],
    [build],
    [build, ...shards(["queued"], ["queued"], ["queued"])],
    [build, ...shards(["in_progress"], ["in_progress"], ["in_progress"])],
    [build, ...shards(["completed", "success"], ["in_progress"], ["completed", "failure"])],
    [build, ...shards(["completed", "success"], ["completed", "success"], ["completed", "failure"])],
  ];
  let calls = 0;
  const logged = [];
  const result = await waitForTurn({
    family: "shared", runAndroid: "true", shardsJson: SHARDS, now, sleep, pollMs: 30_000,
    log: (line) => logged.push(line),
    list: async () => timeline[Math.min(calls++, timeline.length - 1)],
  });
  assert.equal(calls, 6, "it returned on the first listing that showed every shard completed");
  assert.equal(result.waitedMs, 5 * 30_000);
  assert.equal(result.reason, "all 3 Android shard(s) have completed");
  assert.ok(logged.length >= 3 && new Set(logged).size === logged.length, "progress is logged when it changes, not on every poll");
});

test("it fails closed: an unreadable API or a phase that never ends is an error, not a turn", async () => {
  {
    const { now, sleep } = clock();
    let calls = 0;
    await assert.rejects(
      waitForTurn({ family: "shared", runAndroid: "true", shardsJson: SHARDS, now, sleep, maxConsecutiveErrors: 4, list: async () => { calls += 1; throw new Error("listing the run's jobs answered 502"); } }),
      /could not be read 4 times in a row: listing the run's jobs answered 502/,
    );
    assert.equal(calls, 4);
  }
  {
    // A transient failure is retried and the count starts again after a good read.
    const { now, sleep } = clock();
    const build = job(ANDROID_BUILD_JOB, "completed", "success");
    const answers = ["err", "err", [build], "err", "err", [build, ...shards(["completed", "success"], ["completed", "success"], ["completed", "success"])]];
    let i = 0;
    const result = await waitForTurn({
      family: "shared", runAndroid: "true", shardsJson: SHARDS, now, sleep, maxConsecutiveErrors: 3,
      list: async () => { const a = answers[i++]; if (a === "err") throw new Error("503"); return a; },
    });
    assert.equal(result.reason, "all 3 Android shard(s) have completed");
  }
  {
    const { now, sleep } = clock();
    await assert.rejects(
      waitForTurn({ family: "shared", runAndroid: "true", shardsJson: SHARDS, now, sleep, pollMs: 60_000, maxWaitMs: 10 * 60_000, list: async () => [job(ANDROID_BUILD_JOB, "completed", "success"), ...shards(["in_progress"], ["completed", "success"], ["completed", "success"])] }),
      /did not finish within 10 minutes \(waiting for android-e2e \(shard 1\) \(in_progress\)\)/,
    );
  }
});

test("the job listing is read for THIS attempt, page by page, and a bad answer is an error", async () => {
  const requests = [];
  const pages = [
    { total_count: 150, jobs: Array.from({ length: 100 }, (_, i) => ({ name: `job-${i}`, status: "completed", conclusion: "success" })) },
    { total_count: 150, jobs: Array.from({ length: 50 }, (_, i) => ({ name: `job-${100 + i}`, status: "queued", conclusion: null })) },
  ];
  const fetchImpl = async (url, init) => {
    requests.push({ url, init });
    return { ok: true, status: 200, json: async () => pages[requests.length - 1] };
  };
  const jobs = await listAttemptJobs({ fetchImpl, apiUrl: "https://api.example.test", repository: "o/r", runId: "42", attempt: "3", token: "t0ken" });
  assert.equal(jobs.length, 150);
  assert.deepEqual(jobs[149], { name: "job-149", status: "queued", conclusion: null });
  assert.equal(requests.length, 2);
  assert.equal(requests[0].url, "https://api.example.test/repos/o/r/actions/runs/42/attempts/3/jobs?per_page=100&page=1");
  assert.equal(requests[1].url, "https://api.example.test/repos/o/r/actions/runs/42/attempts/3/jobs?per_page=100&page=2");
  assert.equal(requests[0].init.headers.authorization, "Bearer t0ken");
  await assert.rejects(listAttemptJobs({ fetchImpl: async () => ({ ok: false, status: 403, json: async () => ({}) }), apiUrl: "x", repository: "o/r", runId: "1", attempt: "1", token: "t" }), /answered 403/);
  await assert.rejects(listAttemptJobs({ fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ message: "nope" }) }), apiUrl: "x", repository: "o/r", runId: "1", attempt: "1", token: "t" }), /without a jobs list/);
});

test("the CLI exits non-zero with an annotation when the turn cannot be established", () => {
  const script = path.join(root, "scripts/ci/wait-for-platform-turn.mjs");
  const base = { PATH: process.env.PATH, GITHUB_TOKEN: "t", GITHUB_REPOSITORY: "o/r", GITHUB_RUN_ID: "1", GITHUB_RUN_ATTEMPT: "1" };
  const ok = spawnSync(process.execPath, [script], { env: { ...base, IOS_FAMILY: "ios", RUN_ANDROID: "true", ANDROID_SHARDS: SHARDS }, encoding: "utf8" });
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /fixture family of their own: nothing to wait for \(waited 0 s\)/);
  const bad = spawnSync(process.execPath, [script], { env: { ...base, IOS_FAMILY: "", RUN_ANDROID: "true", ANDROID_SHARDS: SHARDS }, encoding: "utf8" });
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /^::error title=iOS turn not established::IOS_FAMILY must be ios or shared/);
  const noToken = spawnSync(process.execPath, [script], { env: { PATH: process.env.PATH, IOS_FAMILY: "shared", RUN_ANDROID: "true", ANDROID_SHARDS: SHARDS }, encoding: "utf8" });
  assert.equal(noToken.status, 1);
  assert.match(noToken.stdout, /GITHUB_TOKEN is not set/);
});
