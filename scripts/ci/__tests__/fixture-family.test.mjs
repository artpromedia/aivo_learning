/**
 * Fixture families (scripts/ci/fixture-family.mjs), their seeding
 * (scripts/ci/seed-fixture-families.mjs) and the turn gates
 * (scripts/ci/wait-for-platform-turn.mjs): the pieces that let lane groups
 * of one Mobile E2E run overlap without sharing an account.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { resolveFamily, familyEnv, controllerEnv, deriveEmail, ROLES, FAMILIES } from "../fixture-family.mjs";
import { shardPhase, expectedShardIds, listAttemptJobs, waitForTurn, PHASES } from "../wait-for-platform-turn.mjs";
import { familiesOfRun, deviceFlows, parseLeasedSecrets, resolvedEnvOf, childBase, seedFamily, cleanupFamily } from "../seed-fixture-families.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const SHARED = { MAESTRO_PARENT_EMAIL: "Fixture.Parent@example.test", MAESTRO_PARENT_PASSWORD: "Sh4red-Parent!" };

// ── the family ───────────────────────────────────────────────────────────────

test("with only the shared parent pair, the whole iOS family is derived from it", () => {
  const result = resolveFamily("ios", { ...SHARED });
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

  // The device-lane families derive the same way, each under its own tag.
  const androidDev = resolveFamily("android-dev", { ...SHARED });
  const iosDev = resolveFamily("ios-dev", { ...SHARED });
  assert.equal(androidDev.accounts.PARENT.email, "Fixture.Parent+e2e-android-dev@example.test");
  assert.equal(androidDev.accounts.PARENT.password, "Sh4red-Parent!Ad4!");
  assert.equal(androidDev.accounts.TEACHER.email, "Fixture.Parent+e2e-android-dev+e2e-teacher@example.test");
  assert.equal(iosDev.accounts.PARENT.email, "Fixture.Parent+e2e-ios-dev@example.test");
  assert.equal(iosDev.accounts.PARENT.password, "Sh4red-Parent!Id7!");
  // No address is shared by two families, or by a family and the shared one.
  const all = [result, androidDev, iosDev].flatMap((family) => Object.values(family.accounts).map((a) => a.email.toLowerCase()));
  assert.equal(new Set(all).size, 12);
  assert.ok(!all.includes(SHARED.MAESTRO_PARENT_EMAIL.toLowerCase()));
  // A device family takes no explicit secrets: MAESTRO_IOS_* names the iOS shards' family only.
  const withIosSecrets = { ...SHARED, MAESTRO_IOS_PARENT_EMAIL: "ios.parent@example.test", MAESTRO_IOS_PARENT_PASSWORD: "Ios-Parent-1!" };
  assert.equal(resolveFamily("ios-dev", withIosSecrets).accounts.PARENT.email, "Fixture.Parent+e2e-ios-dev@example.test");
  assert.deepEqual(resolveFamily("billing", { ...SHARED }), { ok: false, error: 'unknown fixture family "billing" (expected one of ios, android-dev, ios-dev, pr)' });
});

test("the pull-request family derives from the shared parent pair, takes no secrets and shares no address", () => {
  const pr = resolveFamily("pr", { ...SHARED });
  assert.equal(pr.ok, true);
  assert.equal(FAMILIES.pr.tag, "e2e-pr");
  assert.equal(FAMILIES.pr.secrets, null);
  assert.equal(FAMILIES.pr.wholeRun, true);
  const { PARENT, CAREGIVER, TEACHER, THERAPIST } = pr.accounts;
  assert.equal(PARENT.email, "Fixture.Parent+e2e-pr@example.test");
  assert.equal(PARENT.password, "Sh4red-Parent!Pr2!");
  assert.equal(PARENT.source, "derived:MAESTRO_PARENT_EMAIL/MAESTRO_PARENT_PASSWORD");
  assert.equal(CAREGIVER.email, "Fixture.Parent+e2e-pr+e2e-caregiver@example.test");
  assert.equal(CAREGIVER.password, "Sh4red-Parent!Pr2!Cg5!");
  assert.equal(TEACHER.email, "Fixture.Parent+e2e-pr+e2e-teacher@example.test");
  assert.equal(TEACHER.password, "Sh4red-Parent!Pr2!Tc3!");
  assert.equal(THERAPIST.email, "Fixture.Parent+e2e-pr+e2e-therapist@example.test");
  assert.equal(THERAPIST.password, "Sh4red-Parent!Pr2!Th5!");
  // Every address of every family is its own: 4 families x 4 roles, none of
  // them a shared-family account.
  const families = ["ios", "android-dev", "ios-dev", "pr"].map((name) => resolveFamily(name, { ...SHARED }));
  const all = families.flatMap((family) => Object.values(family.accounts).map((a) => a.email.toLowerCase()));
  assert.equal(new Set(all).size, 16);
  assert.ok(!all.includes(SHARED.MAESTRO_PARENT_EMAIL.toLowerCase()));
  // The shared family's configured role accounts are none of them either.
  const sharedRoles = {
    ...SHARED,
    MAESTRO_CAREGIVER_EMAIL: "fixture.caregiver@example.test",
    MAESTRO_TEACHER_EMAIL: "fixture.teacher@example.test",
    MAESTRO_THERAPIST_EMAIL: "fixture.therapist@example.test",
  };
  const prWithShared = resolveFamily("pr", sharedRoles);
  assert.equal(prWithShared.ok, true);
  for (const [role, account] of Object.entries(prWithShared.accounts)) {
    assert.ok(![sharedRoles.MAESTRO_CAREGIVER_EMAIL, sharedRoles.MAESTRO_TEACHER_EMAIL, sharedRoles.MAESTRO_THERAPIST_EMAIL].includes(account.email.toLowerCase()), role);
  }
  assert.equal(Object.keys(prWithShared.accounts).length, 1 + ROLES.length);
  // It takes no explicit secrets: MAESTRO_IOS_* names the iOS shards' family only.
  const withIosSecrets = { ...SHARED, MAESTRO_IOS_PARENT_EMAIL: "ios.parent@example.test", MAESTRO_IOS_PARENT_PASSWORD: "Ios-Parent-1!" };
  assert.equal(resolveFamily("pr", withIosSecrets).accounts.PARENT.email, "Fixture.Parent+e2e-pr@example.test");
  // A configured family that lands on the pr family's parent is refused.
  const clash = resolveFamily("ios", { ...SHARED, MAESTRO_IOS_PARENT_EMAIL: "fixture.parent+e2e-pr@example.test", MAESTRO_IOS_PARENT_PASSWORD: "x" });
  assert.equal(clash.ok, false);
  assert.match(clash.error, /the ios family's parent is the same address as the pr family's parent/);
  // Its lease key space is valid and its own.
  assert.equal(controllerEnv("pr", pr.accounts).FIXTURE_FAMILY, "pr");
});

test("an explicitly configured family that lands on another family's address is refused", () => {
  const clash = resolveFamily("ios", { ...SHARED, MAESTRO_IOS_PARENT_EMAIL: "fixture.parent+e2e-ios-dev@example.test", MAESTRO_IOS_PARENT_PASSWORD: "x" });
  assert.equal(clash.ok, false);
  assert.match(clash.error, /the ios family's parent is the same address as the ios-dev family's parent: lanes that share an account/);
  // …and the other family sees the same clash from its side.
  const mirror = resolveFamily("ios-dev", { ...SHARED, MAESTRO_IOS_PARENT_EMAIL: "fixture.parent+e2e-ios-dev@example.test", MAESTRO_IOS_PARENT_PASSWORD: "x" });
  assert.equal(mirror.ok, false);
  assert.match(mirror.error, /the ios-dev family's parent is the same address as the ios family's parent/);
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
  // A family's own tag is none of the controller's and none of another
  // family's, so a derived parent is never an account someone else derives.
  const tags = Object.values(FAMILIES).map((family) => family.tag);
  assert.equal(new Set(tags).size, tags.length);
  for (const tag of tags) for (const taken of ["e2e-foreign", "e2e-collab", "e2e-teacher", "e2e-caregiver", "e2e-therapist"]) assert.notEqual(tag, taken);
  const suffixes = Object.values(FAMILIES).map((family) => family.suffix);
  assert.equal(new Set(suffixes).size, suffixes.length);
  for (const suffix of suffixes) assert.ok(suffix.length >= 4);
  // A family name is a lease key space and part of an artifact name.
  for (const name of Object.keys(FAMILIES)) assert.match(name, /^[a-z][a-z0-9-]{0,15}$/);
});

test("explicit iOS secrets win, pair by pair, and the rest still derives from the family's parent", () => {
  const result = resolveFamily("ios", {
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
  assert.equal(resolveFamily("ios", { MAESTRO_IOS_PARENT_EMAIL: "p@example.test", MAESTRO_IOS_PARENT_PASSWORD: "x" }).ok, true);
});

test("a half-set pair, a missing parent, a shared account or a line break stops resolution", () => {
  const error = (env) => {
    const result = resolveFamily("ios", env);
    assert.equal(result.ok, false);
    return result.error;
  };
  assert.match(error({ ...SHARED, MAESTRO_IOS_PARENT_EMAIL: "p@example.test" }), /MAESTRO_IOS_PARENT_\* is half-configured: MAESTRO_IOS_PARENT_PASSWORD is empty/);
  assert.match(error({ ...SHARED, MAESTRO_IOS_CAREGIVER_PASSWORD: "x", MAESTRO_IOS_CAREGIVER_EMAIL: "  " }), /MAESTRO_IOS_CAREGIVER_\* is half-configured: MAESTRO_IOS_CAREGIVER_EMAIL is empty/);
  assert.match(error({ MAESTRO_PARENT_EMAIL: "p@example.test" }), /MAESTRO_PARENT_\* is half-configured/);
  assert.match(error({}), /no parent pair for the ios family and no shared parent pair/);
  assert.match(error({ MAESTRO_PARENT_EMAIL: "", MAESTRO_PARENT_PASSWORD: "" }), /no parent pair for the ios family and no shared parent pair/);
  // The iOS parent IS the shared parent: not a separate family.
  assert.match(
    error({ ...SHARED, MAESTRO_IOS_PARENT_EMAIL: "fixture.parent@EXAMPLE.test", MAESTRO_IOS_PARENT_PASSWORD: "x" }),
    /the ios family's parent is the same address as MAESTRO_PARENT_EMAIL: lanes that share an account/,
  );
  // An iOS role account that the Android lanes also sign in as.
  assert.match(
    error({ ...SHARED, MAESTRO_CAREGIVER_EMAIL: "cg@example.test", MAESTRO_IOS_CAREGIVER_EMAIL: "CG@example.test", MAESTRO_IOS_CAREGIVER_PASSWORD: "x" }),
    /the ios family's caregiver is the same address as MAESTRO_CAREGIVER_EMAIL/,
  );
  assert.match(
    error({ ...SHARED, MAESTRO_ANDROID_TEACHER_EMAIL: "t@example.test", MAESTRO_IOS_TEACHER_EMAIL: "t@example.test", MAESTRO_IOS_TEACHER_PASSWORD: "x" }),
    /same address as MAESTRO_ANDROID_TEACHER_EMAIL/,
  );
  // Two roles of the family on one address.
  assert.match(
    error({ ...SHARED, MAESTRO_IOS_TEACHER_EMAIL: "one@example.test", MAESTRO_IOS_TEACHER_PASSWORD: "x", MAESTRO_IOS_THERAPIST_EMAIL: "ONE@example.test", MAESTRO_IOS_THERAPIST_PASSWORD: "y" }),
    /the ios family's teacher and therapist are the same address/,
  );
  assert.match(error({ MAESTRO_IOS_PARENT_EMAIL: "p@example.test", MAESTRO_IOS_PARENT_PASSWORD: "a\nB=1" }), /contains a line break/);
  // No error ever quotes a value.
  for (const env of [{ ...SHARED, MAESTRO_IOS_PARENT_EMAIL: "fixture.parent@example.test", MAESTRO_IOS_PARENT_PASSWORD: "S3cretValue" }]) {
    const message = error(env);
    assert.ok(!message.includes("S3cretValue") && !message.toLowerCase().includes("fixture.parent@"), message);
  }
});

test("export masks every value before writing it, names the family's lease key space, and never prints a value", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "fixture-family-"));
  const envFile = path.join(dir, "github-env");
  writeFileSync(envFile, "");
  const run = (args, env = SHARED) =>
    spawnSync(process.execPath, [path.join(root, "scripts/ci/fixture-family.mjs"), ...args], {
      env: { PATH: process.env.PATH, GITHUB_ENV: envFile, ...env },
      encoding: "utf8",
    });
  for (const family of Object.keys(FAMILIES)) {
    writeFileSync(envFile, "");
    const out = run(["--family", family, "--mode", "export"]);
    assert.equal(out.status, 0, out.stdout + out.stderr);
    const written = Object.fromEntries(readFileSync(envFile, "utf8").trim().split("\n").map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]));
    assert.deepEqual(Object.keys(written).sort(), [
      "FIXTURE_FAMILY",
      "FAMILY_CAREGIVER_EMAIL", "FAMILY_CAREGIVER_PASSWORD", "FAMILY_PARENT_EMAIL", "FAMILY_PARENT_PASSWORD",
      "FAMILY_TEACHER_EMAIL", "FAMILY_TEACHER_PASSWORD", "FAMILY_THERAPIST_EMAIL", "FAMILY_THERAPIST_PASSWORD",
    ].sort());
    assert.equal(written.FIXTURE_FAMILY, family);
    assert.equal(written.FAMILY_PARENT_EMAIL, `Fixture.Parent+${FAMILIES[family].tag}@example.test`);
    // Every value is masked, and nothing but a mask line carries one.
    const lines = out.stdout.split("\n");
    for (const [name, value] of Object.entries(written)) {
      if (name === "FIXTURE_FAMILY") continue;
      assert.ok(lines.includes(`::add-mask::${value}`), `${name} is masked`);
      for (const line of lines) if (!line.startsWith("::add-mask::")) assert.ok(!line.includes(value), `${name} is printed outside a mask line`);
    }
    // Masks come before anything else is written to the log.
    assert.ok(lines[0].startsWith("::add-mask::"));
  }
  // check: resolves, writes nothing.
  writeFileSync(envFile, "");
  const check = run(["--family", "ios", "--mode", "check"]);
  assert.equal(check.status, 0);
  assert.equal(readFileSync(envFile, "utf8"), "");
  assert.ok(!check.stdout.includes("@"));
  // A failure, an unknown family or no family is an error annotation and a non-zero exit.
  for (const [args, env] of [[["--family", "ios", "--mode", "export"], {}], [["--family", "shared", "--mode", "export"], SHARED], [["--mode", "export"], SHARED]]) {
    writeFileSync(envFile, "");
    const failed = run(args, env);
    assert.equal(failed.status, 1);
    assert.match(failed.stdout, /^::error title=Fixture family unresolved::/);
    assert.equal(readFileSync(envFile, "utf8"), "", "nothing is exported on a failure");
  }
  assert.deepEqual(familyEnv("ios", { PARENT: { email: "a", password: "b" } }), { FIXTURE_FAMILY: "ios", FAMILY_PARENT_EMAIL: "a", FAMILY_PARENT_PASSWORD: "b" });
});

test("a controller acting as a family receives that family under every name it reads, and its lease key space", () => {
  const { accounts } = resolveFamily("android-dev", { ...SHARED });
  const env = controllerEnv("android-dev", accounts);
  assert.equal(env.FIXTURE_FAMILY, "android-dev");
  // The controller prefers E2E_STAGING_PARENT_* and falls back to MAESTRO_PARENT_*: both name the family's parent.
  assert.equal(env.E2E_STAGING_PARENT_EMAIL, accounts.PARENT.email);
  assert.equal(env.MAESTRO_PARENT_EMAIL, accounts.PARENT.email);
  assert.equal(env.E2E_STAGING_PARENT_PASSWORD, accounts.PARENT.password);
  assert.equal(env.MAESTRO_PARENT_PASSWORD, accounts.PARENT.password);
  for (const role of ["CAREGIVER", "TEACHER", "THERAPIST"]) {
    assert.equal(env[`MAESTRO_${role}_EMAIL`], accounts[role].email);
    assert.equal(env[`MAESTRO_${role}_PASSWORD`], accounts[role].password);
  }
  // No collaboration pair: the controller derives the family's own recipient.
  assert.ok(!Object.keys(env).some((name) => name.includes("COLLAB")));
});

// ── seeding the families ─────────────────────────────────────────────────────

const DEVICES = JSON.stringify([
  { label: "small", flows: "login-parent.yaml login-learner.yaml learner-lesson-complete.yaml" },
  { label: "tablet", flows: "login-learner.yaml parent-learner-switch.yaml learner-lesson-complete.yaml" },
]);

test("the families of a run come from the plan's outputs, each slot naming only its own family", () => {
  const plan = { IOS_FAMILY: "ios", ANDROID_DEVICE_FAMILY: "android-dev", IOS_DEVICE_FAMILY: "ios-dev", IOS_SELECTED_FLOWS: " a.yaml b.yaml ", ANDROID_DEVICES: DEVICES, IOS_DEVICES: DEVICES };
  assert.deepEqual(familiesOfRun(plan), [
    { family: "ios", platform: "ios", flows: "a.yaml b.yaml" },
    { family: "android-dev", platform: "android", flows: "login-parent.yaml login-learner.yaml learner-lesson-complete.yaml parent-learner-switch.yaml" },
    { family: "ios-dev", platform: "ios", flows: "login-parent.yaml login-learner.yaml learner-lesson-complete.yaml parent-learner-switch.yaml" },
  ]);
  assert.deepEqual(familiesOfRun({ IOS_FAMILY: "shared", ANDROID_DEVICE_FAMILY: "shared", IOS_DEVICE_FAMILY: "shared" }), []);
  assert.deepEqual(familiesOfRun({ ...plan, IOS_FAMILY: "shared", IOS_DEVICE_FAMILY: "shared" }).map((f) => f.family), ["android-dev"]);
  // A slot that names another slot's family, an unknown value or nothing is an error, never "shared".
  for (const bad of [{ ...plan, IOS_FAMILY: "ios-dev" }, { ...plan, IOS_DEVICE_FAMILY: "ios" }, { ...plan, ANDROID_DEVICE_FAMILY: "none" }, { ...plan, IOS_FAMILY: "" }, { IOS_FAMILY: "shared", ANDROID_DEVICE_FAMILY: "shared" }]) {
    assert.throws(() => familiesOfRun(bad), /must be shared or (ios|android-dev|ios-dev), got/);
  }
  // The pr family is seeded by the seed job's own steps, never by this script.
  for (const slot of ["IOS_FAMILY", "ANDROID_DEVICE_FAMILY", "IOS_DEVICE_FAMILY"]) {
    assert.throws(() => familiesOfRun({ ...plan, [slot]: "pr" }), /must be shared or (ios|android-dev|ios-dev), got "pr"/, slot);
  }
  assert.throws(() => familiesOfRun({ ...plan, IOS_SELECTED_FLOWS: "  " }), /the ios family has no flows to seed for/);
  assert.throws(() => familiesOfRun({ ...plan, ANDROID_DEVICES: "[]" }), /a device matrix is empty/);
  assert.throws(() => familiesOfRun({ ...plan, IOS_DEVICES: "nope" }), /a device matrix is not JSON/);
  assert.throws(() => deviceFlows(JSON.stringify([{ label: "x", flows: "" }])), /lists no flow/);
});

test("a child starts from the step's environment minus every fixture identity and the fixture token", () => {
  const base = childBase({ PATH: "/bin", HOME: "/h", GITHUB_RUN_ID: "7", RUNNER_TEMP: "/t", HTTPS_PROXY: "http://proxy", SUITE: "full", MAESTRO_PARENT_EMAIL: "p", MAESTRO_IOS_PARENT_PASSWORD: "x", E2E_STAGING_COLLAB_EMAIL: "c", FIXTURE_AUTH_TOKEN: "tok", FIXTURE_FAMILY: "other", FIXTURE_BASE: "b", UNDEFINED: undefined });
  assert.deepEqual(base, { PATH: "/bin", HOME: "/h", GITHUB_RUN_ID: "7", RUNNER_TEMP: "/t", HTTPS_PROXY: "http://proxy", SUITE: "full" });
});

test("leased secrets and the manifest's env bridge are re-filtered before a child receives them", () => {
  assert.deepEqual(parseLeasedSecrets("MAESTRO_INVITE_TOKEN=abc=def\n\nbad line\n=x\nlower=1\nMAESTRO_EMPTY=\n"), { MAESTRO_INVITE_TOKEN: "abc=def" });
  assert.deepEqual(
    resolvedEnvOf({ resolvedEnv: { MAESTRO_LEARNER_ID: "l-1", MAESTRO_INVITE_TOKEN: "t", MAESTRO_PARENT_EMAIL: "e", MAESTRO_LEARNER_PIN_D1: "1", OTHER: "x", MAESTRO_QUIZ_ID: "", MAESTRO_BAD: "a\nb", MAESTRO_NUM: 3 } }),
    { MAESTRO_LEARNER_ID: "l-1" },
  );
  assert.deepEqual(resolvedEnvOf({}), {});
});

/** A recording `run` for seedFamily: aliases, required fixtures, converge (writes the manifest), health. */
function fakeRun({ convergeStatus = 0, healthStatus = 0, aliases = "parent.primary,learner.alpha", writeManifest = true } = {}) {
  const calls = [];
  const run = (label, args, opts) => {
    calls.push({ label, args, env: opts.env, cwd: opts.cwd });
    if (label === "select aliases") return { status: aliases ? 0 : 1, stdout: `(node:1) warning line\n${aliases}\n` };
    if (label === "list required fixtures") return { status: 0, stdout: JSON.stringify({ required: ["MAESTRO_PARENT_EMAIL", "MAESTRO_LEARNER_ID"] }) };
    if (label === "converge" || label === "cleanup") {
      if (label === "converge" && convergeStatus === 0 && writeManifest) {
        writeFileSync(args[args.indexOf("--manifest-out") + 1], JSON.stringify({ resolvedEnv: { MAESTRO_LEARNER_ID: "learner-of-family", MAESTRO_INVITE_TOKEN: "never-from-manifest" } }));
        writeFileSync(args[args.indexOf("--secrets-out") + 1], "MAESTRO_INVITE_TOKEN=leased-token-value\n");
      }
      return { status: convergeStatus, stdout: "" };
    }
    if (label === "health") return { status: healthStatus, stdout: "" };
    throw new Error(`unexpected child ${label}`);
  };
  return { calls, run };
}

const SEED_ENV = {
  ...SHARED,
  PATH: "/usr/bin",
  SUITE: "full",
  RELEASE_SHA: "a".repeat(40),
  FIXTURE_BASE: "https://staging.example.test",
  FIXTURE_AUTH_TOKEN: "fixture-token-value",
  MAESTRO_LEARNER_PIN: "4321",
  MAESTRO_CARE_TEAM_INVITE_EMAIL: "care-team@example.test",
  MAESTRO_COLLAB_EMAIL: "shared-collab@example.test",
  E2E_STAGING_COLLAB_PASSWORD: "shared-collab-pw",
  EXPO_PUBLIC_API_URL: "https://staging.example.test",
  MAESTRO_CLERK_EMAIL: "clerk@example.test",
  GITHUB_RUN_ID: "77",
  GITHUB_RUN_ATTEMPT: "2",
};

test("seeding a family converges AS the family, then health-checks the state that converge resolved", () => {
  const tempDir = mkdtempSync(path.join(os.tmpdir(), "seed-families-"));
  const { calls, run } = fakeRun();
  const logged = [];
  seedFamily({ family: "ios-dev", platform: "ios", flows: "login-parent.yaml learner-lesson-complete.yaml" }, { env: SEED_ENV, run, log: (line) => logged.push(line), tempDir });
  assert.deepEqual(calls.map((c) => c.label), ["select aliases", "list required fixtures", "converge", "health"]);
  const { accounts } = resolveFamily("ios-dev", SEED_ENV);

  // The flow-derived selections are computed for this family's platform and flows, with no secret in reach.
  assert.deepEqual(calls[0].args.slice(1), ["scripts/e2e-fixture-aliases.mts", "--suite", "full", "--platforms", " ios", "--android-flows", "", "--ios-flows", "login-parent.yaml learner-lesson-complete.yaml"]);
  assert.ok(calls[0].cwd.endsWith(path.join("apps", "mobile")));
  assert.deepEqual(calls[1].args, ["apps/mobile/scripts/maestro-fixture-manifest.mjs", "--suite", "full", "--platform", "ios", "--flows", "login-parent.yaml learner-lesson-complete.yaml", "--json"]);
  for (const call of calls.slice(0, 2)) assert.ok(!Object.keys(call.env).some((name) => /^(MAESTRO_|E2E_STAGING_|FIXTURE_)/.test(name)), "no identity reaches a selection child");

  // The converge: the shared verb and scope, as the family, in the family's key space, into the family's directory.
  const converge = calls[2];
  assert.deepEqual(converge.args.slice(1, 3), ["scripts/ops/staging-fixture-controller.mts", "converge"]);
  const flag = (name) => converge.args[converge.args.indexOf(name) + 1];
  assert.equal(flag("--base"), "https://staging.example.test");
  assert.equal(flag("--namespace"), "mobile-77-2");
  assert.equal(flag("--platform"), "shared");
  assert.equal(flag("--only"), "parent.primary,learner.alpha");
  assert.equal(flag("--release-sha"), "a".repeat(40));
  assert.equal(flag("--lease-wait-seconds"), "1800");
  assert.equal(flag("--manifest-out"), path.join(tempDir, "fixture-family-ios-dev", "journey-fixture-manifest.json"));
  assert.equal(flag("--audit-log"), path.join(tempDir, "fixture-family-ios-dev", "journey-fixture-audit.jsonl"));
  assert.equal(path.dirname(flag("--secrets-out")), tempDir, "the leased secrets stay outside the uploaded directory");
  assert.equal(converge.env.FIXTURE_FAMILY, "ios-dev");
  assert.equal(converge.env.FIXTURE_AUTH_TOKEN, "fixture-token-value");
  assert.equal(converge.env.E2E_STAGING_PARENT_EMAIL, accounts.PARENT.email);
  assert.equal(converge.env.MAESTRO_PARENT_PASSWORD, accounts.PARENT.password);
  assert.equal(converge.env.MAESTRO_TEACHER_EMAIL, accounts.TEACHER.email);
  assert.equal(converge.env.MAESTRO_LEARNER_PIN, "4321");
  assert.equal(converge.env.MAESTRO_CARE_TEAM_INVITE_EMAIL, "care-team@example.test");
  // Nothing of the shared family reaches it: no shared parent, no shared collaboration pair.
  assert.ok(!JSON.stringify(converge.env).includes(SHARED.MAESTRO_PARENT_EMAIL));
  assert.ok(!Object.keys(converge.env).some((name) => name.includes("COLLAB")));
  // No credential travels in argv.
  for (const call of calls) for (const value of [accounts.PARENT.email, accounts.PARENT.password, "fixture-token-value", "4321"]) assert.ok(!call.args.includes(value));

  // The health check: the family's accounts, the manifest's resolved ids, the leased token, the family's required set.
  const health = calls[3];
  assert.deepEqual(health.args, ["scripts/e2e/staging-fixture-health.mjs"]);
  assert.equal(health.env.MAESTRO_PARENT_EMAIL, accounts.PARENT.email);
  assert.equal(health.env.MAESTRO_LEARNER_ID, "learner-of-family");
  assert.equal(health.env.MAESTRO_INVITE_TOKEN, "leased-token-value", "the token comes from the leased secrets, never from the manifest");
  assert.equal(health.env.REQUIRED_FIXTURES, "MAESTRO_PARENT_EMAIL MAESTRO_LEARNER_ID");
  assert.equal(health.env.EXPO_PUBLIC_API_URL, "https://staging.example.test");
  assert.equal(health.env.MAESTRO_CLERK_EMAIL, "clerk@example.test");
  assert.ok(!("FIXTURE_AUTH_TOKEN" in health.env), "the read-only check does not receive the fixture token");

  // Every credential and the leased token are masked, the masks come first, and no other line carries a value.
  const masked = logged.filter((line) => line.startsWith("::add-mask::")).map((line) => line.slice("::add-mask::".length));
  for (const account of Object.values(accounts)) assert.ok(masked.includes(account.email) && masked.includes(account.password));
  assert.ok(masked.includes("leased-token-value"));
  assert.ok(logged[0].startsWith("::add-mask::"));
  for (const line of logged.filter((l) => !l.startsWith("::add-mask::"))) for (const value of masked) assert.ok(!line.includes(value), line);
});

test("a family that does not converge, writes no manifest or fails health stops the seed with a value-free error", () => {
  const tempDir = mkdtempSync(path.join(os.tmpdir(), "seed-families-"));
  const lane = { family: "android-dev", platform: "android", flows: "login-parent.yaml" };
  const attempt = (options) => {
    const { calls, run } = fakeRun(options);
    let message = "";
    try {
      seedFamily(lane, { env: SEED_ENV, run, log: () => {}, tempDir: mkdtempSync(path.join(tempDir, "t-")) });
    } catch (error) {
      message = error.message;
    }
    return { message, labels: calls.map((c) => c.label), calls };
  };
  const failedConverge = attempt({ convergeStatus: 3 });
  assert.equal(failedConverge.message, "the android-dev family did not converge (controller exit 3)");
  assert.deepEqual(failedConverge.labels, ["select aliases", "list required fixtures", "converge"], "health never runs on an unconverged family");
  assert.equal(attempt({ writeManifest: false }).message, "the android-dev family's converge wrote no manifest");
  assert.equal(attempt({ healthStatus: 1 }).message, "the android-dev family failed the semantic health check (exit 1)");
  const noAliases = attempt({ aliases: "" });
  assert.equal(noAliases.message, "the fixture aliases of the android-dev family could not be selected");
  assert.deepEqual(noAliases.labels, ["select aliases"], "nothing is converged without a scope");
  // Android lanes select with the android flow list.
  assert.deepEqual(failedConverge.calls[0].args.slice(3), ["full", "--platforms", " android", "--android-flows", "login-parent.yaml", "--ios-flows", ""]);
  // An unresolvable family never starts a child.
  const { calls, run } = fakeRun();
  assert.throws(() => seedFamily(lane, { env: { PATH: "/usr/bin" }, run, log: () => {}, tempDir }), /no parent pair for the android-dev family/);
  assert.equal(calls.length, 0);
});

test("cleanup releases as the family, in its key space, and never throws", () => {
  const { calls, run } = fakeRun();
  const logged = [];
  cleanupFamily({ family: "ios", platform: "ios", flows: "a.yaml" }, { env: { ...SEED_ENV, RUNNER_TEMP: "/tmp/rt" }, run, log: (line) => logged.push(line) });
  assert.deepEqual(calls.map((c) => c.label), ["select aliases", "cleanup"]);
  const cleanup = calls[1];
  assert.deepEqual(cleanup.args.slice(1, 3), ["scripts/ops/staging-fixture-controller.mts", "cleanup"]);
  assert.equal(cleanup.env.FIXTURE_FAMILY, "ios");
  assert.equal(cleanup.env.E2E_STAGING_PARENT_EMAIL, resolveFamily("ios", SEED_ENV).accounts.PARENT.email);
  assert.equal(cleanup.args[cleanup.args.indexOf("--namespace") + 1], "mobile-77-2");
  // Failures are notices, never exceptions: the original failure is the one that matters.
  const failing = fakeRun({ convergeStatus: 2 });
  const notes = [];
  cleanupFamily({ family: "ios", platform: "ios", flows: "a.yaml" }, { env: SEED_ENV, run: failing.run, log: (line) => notes.push(line) });
  assert.ok(notes.some((line) => line.startsWith("::notice title=Fixture family lease release best-effort::the ios family's cleanup did not complete cleanly")));
  const unresolved = [];
  cleanupFamily({ family: "ios", platform: "ios", flows: "a.yaml" }, { env: {}, run: () => assert.fail("no child"), log: (line) => unresolved.push(line) });
  assert.match(unresolved[0], /the ios family was never resolved; nothing to release/);
  cleanupFamily({ family: "ios", platform: "ios", flows: "a.yaml" }, { env: SEED_ENV, run: () => { throw new Error("spawn failed"); }, log: (line) => unresolved.push(line) });
  assert.match(unresolved.at(-1), /best-effort::spawn failed/);
});

test("the seed CLI does nothing for an all-shared run and refuses to run half-configured", () => {
  const script = path.join(root, "scripts/ci/seed-fixture-families.mjs");
  const run = (args, env) => spawnSync(process.execPath, [script, ...args], { env: { PATH: process.env.PATH, ...env }, encoding: "utf8" });
  const shared = { IOS_FAMILY: "shared", ANDROID_DEVICE_FAMILY: "shared", IOS_DEVICE_FAMILY: "shared" };
  const none = run(["converge"], shared);
  assert.equal(none.status, 0, none.stdout + none.stderr);
  assert.match(none.stdout, /Every lane of this run is on the shared fixture family/);
  const bad = run(["converge"], { ...shared, IOS_FAMILY: "android-dev" });
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /^::error title=Fixture families unresolved::IOS_FAMILY must be shared or ios/);
  const missing = run(["converge"], { ...shared, IOS_FAMILY: "ios", IOS_SELECTED_FLOWS: "a.yaml" });
  assert.equal(missing.status, 1);
  assert.match(missing.stdout, /^::error title=Fixture families cannot be seeded::FIXTURE_AUTH_TOKEN is not set/);
  assert.equal(run(["verify"], shared).status, 1);
  // cleanup is best effort in every one of those states.
  for (const env of [shared, { ...shared, IOS_FAMILY: "android-dev" }, { ...shared, IOS_FAMILY: "ios", IOS_SELECTED_FLOWS: "a.yaml" }]) assert.equal(run(["cleanup"], env).status, 0);
});

// ── the turn gates ───────────────────────────────────────────────────────────

const SHARDS = JSON.stringify([{ id: 1, flows: "a.yaml" }, { id: 2, flows: "b.yaml" }, { id: 3, flows: "c.yaml" }]);
const IOS_SHARDS = JSON.stringify([{ id: 1, flows: "a.yaml" }, { id: 2, flows: "b.yaml" }]);
const job = (name, status, conclusion = null) => ({ name, status, conclusion });
const shardsOf = (platform, ...states) => states.map(([status, conclusion], i) => job(PHASES[platform].shard(i + 1), status, conclusion));
const shards = (...states) => shardsOf("android", ...states);
const done = ["completed", "success"];

test("the job names the gates wait for are the workflow's own", () => {
  const workflow = readFileSync(path.join(root, ".github/workflows/mobile-e2e.yml"), "utf8");
  assert.equal(PHASES.android.shard(2), "android-e2e (shard 2)");
  assert.equal(PHASES.ios.shard(5), "ios-e2e (shard 5)");
  assert.match(workflow, /^ {4}name: android-e2e \(shard \$\{\{ matrix\.shard\.id \}\}\)$/m);
  assert.match(workflow, /^ {4}name: ios-e2e \(shard \$\{\{ matrix\.shard\.id \}\}\)$/m);
  // The build jobs and the iOS gate carry no display name, so the API lists them by job id.
  for (const id of [PHASES.android.build, PHASES.ios.build, PHASES.ios.gate]) {
    const at = workflow.indexOf(`\n  ${id}:\n`);
    assert.ok(at > 0, `job ${id} exists`);
    const next = workflow.slice(at + 1).search(/\n {2}[a-z0-9-]+:\n/);
    assert.doesNotMatch(workflow.slice(at, at + 1 + next), /^ {4}name: /m, `${id} has no display name`);
  }
  assert.equal(PHASES.android.gate, null);
});

test("a cancelled run starts no device work: the five device gates use !cancelled(), never always()", () => {
  // Staging run 1298 (2026-12-14) cancelled the nightly it superseded; the
  // nightly's iOS gate carried always(), kept running, and its shards started
  // a minute later and held the fixture leases the staging converge needed.
  const workflow = readFileSync(path.join(root, ".github/workflows/mobile-e2e.yml"), "utf8");
  const jobText = (id) => {
    const at = workflow.indexOf(`\n  ${id}:\n`);
    assert.ok(at > 0, `job ${id} exists`);
    const next = workflow.slice(at + 1).search(/\n {2}[a-z0-9-]+:\n/);
    return workflow.slice(at, next < 0 ? undefined : at + 1 + next);
  };
  const jobIf = (id) => {
    const m = /\n {4}if: (?:>-\n((?: {6}.*\n)+)|(.+)\n)/.exec(jobText(id));
    assert.ok(m, `job ${id} has a job-level if`);
    return (m[1] ?? m[2]).replace(/\s+/g, " ").trim();
  };
  // Every job that takes fixture leases on a device, and the two gates that start them.
  for (const id of [PHASES.ios.gate, "device-turn", "ios-e2e", "android-device-e2e", "ios-device-e2e"]) {
    const condition = jobIf(id);
    assert.match(condition, /^!cancelled\(\) && /, `${id} must not start in a cancelled run: ${condition}`);
    assert.doesNotMatch(condition, /always\(\)/, `${id}: always() starts the job in a cancelled run`);
  }
  // iOS still runs when Android FAILS: the gate names no Android result, and
  // !cancelled() replaces the default success() check.
  assert.doesNotMatch(jobIf("ios-e2e"), /android/);
  assert.match(jobIf("ios-e2e"), /needs\.ios-turn\.result == 'success'/);
  // The report jobs take no lease and still report on a cancelled run.
  for (const id of ["android-e2e-cert", "ios-e2e-cert", "mobile-e2e-verdict"]) {
    assert.match(jobIf(id), /^always\(\) && /, `${id} reports on every outcome`);
  }
  // The Android shards have no status function, so the default success() already skips them once cancelled.
  assert.doesNotMatch(jobText("android-e2e"), /\n {4}if:.*(always|cancelled)\(\)/);
});

test("a shard phase is over only when every planned shard of the attempt has completed", () => {
  const ids = expectedShardIds(SHARDS);
  assert.deepEqual(ids, [1, 2, 3]);
  const build = job("android-build", "completed", "success");
  // Build still running, shards not created yet.
  assert.deepEqual(shardPhase("android", [job("android-build", "in_progress")], ids), {
    over: false,
    reason: "waiting for android-e2e (shard 1) (not started), android-e2e (shard 2) (not started), android-e2e (shard 3) (not started)",
  });
  // Build done, matrix not expanded yet: still not over.
  assert.equal(shardPhase("android", [build], ids).over, false);
  assert.equal(shardPhase("android", [build, ...shards(["queued"], ["queued"], ["queued"])], ids).over, false);
  assert.equal(shardPhase("android", [build, ...shards(done, ["in_progress"], done)], ids).over, false);
  // One shard missing from the listing is not "completed".
  assert.equal(shardPhase("android", [build, ...shards(done, done)], ids).over, false);
  // Any conclusion ends the wait: later lanes report when an earlier phase fails.
  for (const conclusions of [["success", "success", "success"], ["failure", "success", "cancelled"], ["failure", "failure", "failure"], ["skipped", "skipped", "skipped"]]) {
    const verdict = shardPhase("android", [build, ...shards(...conclusions.map((c) => ["completed", c]))], ids);
    assert.deepEqual(verdict, { over: true, reason: "all 3 android shard(s) have completed" });
  }
  // Other jobs of the run, in any state, change nothing; the other platform's shards are not this phase's.
  const noise = [job("plan", "completed", "success"), job("seed-preflight", "completed", "success"), job("ios-build", "in_progress"), job("ios-turn", "in_progress"), job("android-e2e-cert", "queued"), job("android-device-e2e (small-phone-api30)", "queued"), ...shardsOf("ios", done, done, done)];
  assert.equal(shardPhase("android", [...noise, build, ...shards(done, done, ["in_progress"])], ids).over, false);
  assert.equal(shardPhase("android", [...noise, build, ...shards(done, done, ["completed", "failure"])], ids).over, true);
});

test("a build that ended without success, or a failed iOS gate, ends the wait: those shards never start", () => {
  const ids = expectedShardIds(SHARDS);
  for (const conclusion of ["failure", "cancelled", "skipped", "timed_out"]) {
    const verdict = shardPhase("android", [job("android-build", "completed", conclusion)], ids);
    assert.equal(verdict.over, true);
    assert.match(verdict.reason, new RegExp(`android-build ended ${conclusion}: the android shards are skipped`));
    assert.equal(shardPhase("ios", [job("ios-build", "completed", conclusion)], ids).over, true);
    // The iOS shards require the ios-turn gate's success.
    const gated = shardPhase("ios", [job("ios-build", "completed", "success"), job("ios-turn", "completed", conclusion)], ids);
    assert.equal(gated.over, true);
    assert.match(gated.reason, new RegExp(`ios-turn ended ${conclusion}: the ios shards are skipped`));
  }
  // A build or gate that is not finished, or that succeeded, says nothing.
  assert.equal(shardPhase("android", [job("android-build", "queued")], ids).over, false);
  assert.equal(shardPhase("ios", [job("ios-build", "completed", "success"), job("ios-turn", "in_progress")], ids).over, false);
  assert.equal(shardPhase("ios", [job("ios-build", "completed", "success"), job("ios-turn", "completed", "success")], ids).over, false);
  assert.equal(shardPhase("android", [], ids).over, false);
  // The Android phase has no gate: an "ios-turn" failure is not its business.
  assert.equal(shardPhase("android", [job("android-build", "completed", "success"), job("ios-turn", "completed", "failure")], ids).over, false);
});

test("a listing that names one job twice is not trusted", () => {
  const ids = expectedShardIds(SHARDS);
  const verdict = shardPhase("android", [...shards(done, done, done), job("android-e2e (shard 1)", "in_progress")], ids);
  assert.equal(verdict.over, false);
  assert.match(verdict.reason, /two jobs are named "android-e2e \(shard 1\)"/);
});

test("the plan's matrix is validated before it is trusted", () => {
  for (const bad of [undefined, "", "not json", "{}", "[]", '[{"flows":"a"}]', '[{"id":0}]', '[{"id":1},{"id":1}]', '[{"id":"1"}]']) {
    assert.throws(() => expectedShardIds(bad, "ANDROID_SHARDS"), /ANDROID_SHARDS/, String(bad));
  }
});

function clock() {
  let t = 0;
  return { now: () => t, sleep: async (ms) => void (t += ms) };
}
const IOS_GATE = { waitFor: "android", runAndroid: "true", runIos: "true", androidShardsJson: SHARDS, iosShardsJson: IOS_SHARDS };
const DEVICE_GATE = { waitFor: "android ios", runAndroid: "true", runIos: "true", androidShardsJson: SHARDS, iosShardsJson: IOS_SHARDS };

test("lanes on families of their own, or with no earlier phase in the run, do not wait and do not read the API", async () => {
  const list = async () => assert.fail("the API must not be read");
  const free = { waitedMs: 0, reason: "every lane behind this gate has a fixture family of its own: nothing to wait for" };
  assert.deepEqual(await waitForTurn({ ...IOS_GATE, laneFamilies: "ios", list }), free);
  assert.deepEqual(await waitForTurn({ ...DEVICE_GATE, laneFamilies: "android-dev ios-dev", list }), free);
  // A lane group that is not in the run does not make the gate wait.
  assert.deepEqual(await waitForTurn({ ...DEVICE_GATE, laneFamilies: "android-dev none", list }), free);
  assert.deepEqual(await waitForTurn({ ...IOS_GATE, laneFamilies: "shared", runAndroid: "false", androidShardsJson: "", list }), { waitedMs: 0, reason: "android is not part of this run" });
  assert.deepEqual(await waitForTurn({ ...DEVICE_GATE, laneFamilies: "shared none", runAndroid: "false", runIos: "false", list }), { waitedMs: 0, reason: "android and ios are not part of this run" });
  // ONE shared lane group behind the gate is enough to wait.
  let read = 0;
  await waitForTurn({ ...DEVICE_GATE, laneFamilies: "android-dev shared", list: async () => { read += 1; return [...shards(done, done, done), ...shardsOf("ios", done, done)]; } });
  assert.equal(read, 1);
  // An unknown mode is an error, never "no wait".
  for (const laneFamilies of [undefined, "", "  ", "split", "IOS", "shared;ios", "ios ios::x"]) {
    await assert.rejects(waitForTurn({ ...IOS_GATE, laneFamilies, list }), /LANE_FAMILIES/, String(laneFamilies));
  }
  for (const waitFor of [undefined, "", "web", "android android", "ios android web"]) {
    await assert.rejects(waitForTurn({ ...IOS_GATE, laneFamilies: "shared", waitFor, list }), /WAIT_FOR must name android and\/or ios once each/);
  }
  for (const runAndroid of [undefined, "", "yes", "1"]) {
    await assert.rejects(waitForTurn({ ...IOS_GATE, laneFamilies: "shared", runAndroid, list }), /RUN_ANDROID must be true or false/);
  }
  await assert.rejects(waitForTurn({ ...DEVICE_GATE, laneFamilies: "shared shared", runIos: "maybe", list }), /RUN_IOS must be true or false/);
  await assert.rejects(waitForTurn({ ...IOS_GATE, laneFamilies: "shared", androidShardsJson: "[]", list }), /ANDROID_SHARDS/);
  await assert.rejects(waitForTurn({ ...DEVICE_GATE, laneFamilies: "shared shared", iosShardsJson: "x", list }), /IOS_SHARDS/);
});

test("on the shared family the iOS shards wait through the Android build and shards", async () => {
  const { now, sleep } = clock();
  const build = job("android-build", "completed", "success");
  const timeline = [
    [job("android-build", "in_progress")],
    [build],
    [build, ...shards(["queued"], ["queued"], ["queued"])],
    [build, ...shards(["in_progress"], ["in_progress"], ["in_progress"])],
    [build, ...shards(done, ["in_progress"], ["completed", "failure"])],
    [build, ...shards(done, done, ["completed", "failure"])],
  ];
  let calls = 0;
  const logged = [];
  const result = await waitForTurn({
    ...IOS_GATE, laneFamilies: "shared", now, sleep, pollMs: 30_000,
    log: (line) => logged.push(line),
    list: async () => timeline[Math.min(calls++, timeline.length - 1)],
  });
  assert.equal(calls, 6, "it returned on the first listing that showed every shard completed");
  assert.equal(result.waitedMs, 5 * 30_000);
  assert.equal(result.reason, "all 3 android shard(s) have completed");
  assert.ok(logged.length >= 3 && new Set(logged).size === logged.length, "progress is logged when it changes, not on every poll");
});

test("on a pull request's pr family the lanes take turns exactly as on the shared family", async () => {
  // The iOS gate reads the API and waits for every Android shard.
  const build = job("android-build", "completed", "success");
  const timeline = [[build, ...shards(["in_progress"], done, done)], [build, ...shards(done, done, done)]];
  let calls = 0;
  const ios = await waitForTurn({ ...IOS_GATE, laneFamilies: "pr", ...clock(), list: async () => timeline[Math.min(calls++, timeline.length - 1)] });
  assert.equal(calls, 2);
  assert.equal(ios.reason, "all 3 android shard(s) have completed");
  // The device gate waits for both platforms when both device groups are on pr,
  // and when only one device group is in the run.
  const builds = [job("android-build", "completed", "success"), job("ios-build", "completed", "success")];
  const turn = job("ios-turn", "completed", "success");
  for (const laneFamilies of ["pr pr", "pr none", "none pr"]) {
    let reads = 0;
    const device = await waitForTurn({ ...DEVICE_GATE, laneFamilies, ...clock(), list: async () => { reads += 1; return [...builds, ...shards(done, done, done), turn, ...shardsOf("ios", done, done)]; } });
    assert.equal(reads, 1, laneFamilies);
    assert.equal(device.reason, "all 3 android shard(s) have completed; all 2 ios shard(s) have completed", laneFamilies);
  }
  // Only the pr family is a whole-run family: the split-mode families still run free.
  assert.deepEqual(Object.keys(FAMILIES).filter((name) => FAMILIES[name].wholeRun === true), ["pr"]);
});

test("on the shared family the device lanes wait for the shards of BOTH platforms", async () => {
  const { now, sleep } = clock();
  const builds = [job("android-build", "completed", "success"), job("ios-build", "completed", "success")];
  const turn = job("ios-turn", "completed", "success");
  const timeline = [
    [...builds, ...shards(["in_progress"], ["in_progress"], ["in_progress"]), job("ios-turn", "in_progress")],
    // Android is done; the iOS shards have not even been created: not the device lanes' turn.
    [...builds, ...shards(done, done, done), turn],
    [...builds, ...shards(done, done, done), turn, ...shardsOf("ios", ["in_progress"], ["queued"])],
    [...builds, ...shards(done, done, done), turn, ...shardsOf("ios", done, ["in_progress"])],
    [...builds, ...shards(done, done, done), turn, ...shardsOf("ios", done, ["completed", "failure"])],
  ];
  let calls = 0;
  const result = await waitForTurn({ ...DEVICE_GATE, laneFamilies: "shared shared", now, sleep, list: async () => timeline[Math.min(calls++, timeline.length - 1)] });
  assert.equal(calls, 5);
  assert.equal(result.reason, "all 3 android shard(s) have completed; all 2 ios shard(s) have completed");

  // An iOS phase that will never run (its gate failed) does not hold the device lanes for ever…
  const skippedIos = await waitForTurn({ ...DEVICE_GATE, laneFamilies: "shared shared", ...clock(), list: async () => [...builds, ...shards(done, done, done), job("ios-turn", "completed", "failure")] });
  assert.match(skippedIos.reason, /ios-turn ended failure: the ios shards are skipped/);
  // …and a platform that is not in the run is not waited for.
  const androidOnly = await waitForTurn({ ...DEVICE_GATE, laneFamilies: "shared none", runIos: "false", iosShardsJson: "", ...clock(), list: async () => [builds[0], ...shards(done, done, done)] });
  assert.equal(androidOnly.reason, "all 3 android shard(s) have completed");
});

test("a gate fails closed: an unreadable API or a phase that never ends is an error, not a turn", async () => {
  {
    const { now, sleep } = clock();
    let calls = 0;
    await assert.rejects(
      waitForTurn({ ...IOS_GATE, laneFamilies: "shared", now, sleep, maxConsecutiveErrors: 4, list: async () => { calls += 1; throw new Error("listing the run's jobs answered 502"); } }),
      /could not be read 4 times in a row: listing the run's jobs answered 502/,
    );
    assert.equal(calls, 4);
  }
  {
    // A transient failure is retried and the count starts again after a good read.
    const { now, sleep } = clock();
    const build = job("android-build", "completed", "success");
    const answers = ["err", "err", [build], "err", "err", [build, ...shards(done, done, done)]];
    let i = 0;
    const result = await waitForTurn({
      ...IOS_GATE, laneFamilies: "shared", now, sleep, maxConsecutiveErrors: 3,
      list: async () => { const a = answers[i++]; if (a === "err") throw new Error("503"); return a; },
    });
    assert.equal(result.reason, "all 3 android shard(s) have completed");
  }
  {
    const { now, sleep } = clock();
    await assert.rejects(
      waitForTurn({ ...IOS_GATE, laneFamilies: "shared", now, sleep, pollMs: 60_000, maxWaitMs: 10 * 60_000, list: async () => [job("android-build", "completed", "success"), ...shards(["in_progress"], done, done)] }),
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

test("the gate CLI exits non-zero with an annotation when the turn cannot be established", () => {
  const script = path.join(root, "scripts/ci/wait-for-platform-turn.mjs");
  const base = { PATH: process.env.PATH, GITHUB_TOKEN: "t", GITHUB_REPOSITORY: "o/r", GITHUB_RUN_ID: "1", GITHUB_RUN_ATTEMPT: "1", WAIT_FOR: "android", RUN_ANDROID: "true", RUN_IOS: "true", ANDROID_SHARDS: SHARDS, IOS_SHARDS };
  const run = (env) => spawnSync(process.execPath, [script], { env, encoding: "utf8" });
  const ok = run({ ...base, LANE_FAMILIES: "ios" });
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /fixture family of its own: nothing to wait for \(waited 0 s\)/);
  const bad = run({ ...base, LANE_FAMILIES: "" });
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /^::error title=Turn not established::LANE_FAMILIES is empty/);
  const { GITHUB_TOKEN: _token, ...noToken } = base;
  const tokenless = run({ ...noToken, LANE_FAMILIES: "shared" });
  assert.equal(tokenless.status, 1);
  assert.match(tokenless.stdout, /GITHUB_TOKEN is not set/);
  assert.equal(run({ ...base, LANE_FAMILIES: "ios", MAX_WAIT_MINUTES: "soon" }).status, 1);
});
