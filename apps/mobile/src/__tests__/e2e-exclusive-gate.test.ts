/**
 * The exclusive-segment gate (P06): the controller invocations the runner's
 * `<gate-cmd> acquire|release` performs around a shard's locale writers.
 *  - acquire drops THIS lane's reader slot (best effort), then takes the
 *    segment's domains EXCLUSIVELY with a bounded wait and re-arms the
 *    account canonical before any writer flow starts (required);
 *  - release restores the domain canonical and releases it (required);
 *  - it is scoped to parent.primary (no roster/plan/subject writes), keeps
 *    credentials off argv, and refuses to run misconfigured.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync } from "node:fs";
// @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
import { acquireWithReaderWait, CONTROLLER, gateCommands } from "../../scripts/e2e-exclusive-gate.mjs";

const env = {
  GATE_RESOURCES: "parent.language-preferences",
  GATE_LANE: "android-shard1",
  GATE_NAMESPACE: "mobile-1-1-android-s1",
  GATE_PLATFORM: "android",
  GATE_WAIT_SECONDS: "812.7",
  FIXTURE_BASE: "https://staging.example.test",
  RELEASE_SHA: "a".repeat(40),
  RUNNER_TEMP: "/runner/temp",
  FIXTURE_AUTH_TOKEN: "fixture-secret-value",
  E2E_STAGING_PARENT_PASSWORD: "parent-password-value",
};

type Step = { args: string[]; required: boolean; why: string };
const flag = (args: string[], name: string) => args[args.indexOf(name) + 1];

test("acquire: drop our own reader slot (best effort), then take the domain exclusively with the bounded wait", () => {
  const steps: Step[] = gateCommands("acquire", env);
  assert.deepEqual(steps.map((s) => [s.args[0], s.required]), [["cleanup", false], ["preflight", true]]);
  const [drop, take] = steps;
  assert.equal(flag(drop.args, "--lease-shared-resources"), "parent.language-preferences");
  assert.equal(drop.args.includes("--lease-resources"), false, "dropping the reader slot must not touch the exclusive record");
  assert.equal(flag(take.args, "--lease-resources"), "parent.language-preferences");
  assert.equal(flag(take.args, "--lease-wait-seconds"), "812");
  assert.equal(flag(take.args, "--release-sha"), "a".repeat(40));
  assert.equal(flag(take.args, "--manifest-out"), "/runner/temp/exclusive-gate-manifest.json");
  for (const s of steps) {
    assert.equal(flag(s.args, "--lane"), "android-shard1", "same owner as the lane preflight");
    assert.equal(flag(s.args, "--namespace"), "mobile-1-1-android-s1");
    assert.equal(flag(s.args, "--only"), "parent.primary", "the gate re-arms the account only — never roster, plan or subject");
  }
});

test("a DEVICE lane's gate takes its writes exclusively and RE-ACQUIRES its reader slots for the segment", () => {
  // learner-lesson-complete writes learner alpha's progress and reads the
  // tenant entitlements + the account language (P06 review): the gate takes
  // the writes and re-enters the lane's reader slot, restarting its expiry
  // for the segment (a lease is never renewed by time).
  const device = {
    ...env,
    GATE_RESOURCES: "learner.alpha.progress,tenant.entitlements",
    GATE_SHARED_RESOURCES: "parent.language-preferences,tenant.entitlements",
    GATE_LANE: "ios-device-ipad",
    GATE_NAMESPACE: "mobile-1-1-ios-d-ipad",
    GATE_PLATFORM: "ios",
  };
  const [drop, take] = gateCommands("acquire", device) as Step[];
  assert.equal(flag(drop.args, "--lease-shared-resources"), "learner.alpha.progress,tenant.entitlements", "drops only reader slots on the WRITE domains");
  assert.equal(flag(take.args, "--lease-resources"), "learner.alpha.progress,tenant.entitlements");
  assert.equal(
    flag(take.args, "--lease-shared-resources"),
    "parent.language-preferences",
    "the reader re-acquisition never names a domain the gate takes exclusively",
  );
  const [release] = gateCommands("release", device) as Step[];
  assert.equal(release.args.includes("--lease-shared-resources"), false, "the lane cleanup — not the gate — gives the reader slot back");
  // A shard gate (no GATE_SHARED_RESOURCES) is unchanged.
  const [, shardTake] = gateCommands("acquire", env) as Step[];
  assert.equal(shardTake.args.includes("--lease-shared-resources"), false);
});

test("release: restore the domain canonical, then release it — required", () => {
  const steps: Step[] = gateCommands("release", env);
  assert.equal(steps.length, 1);
  assert.equal(steps[0].args[0], "cleanup");
  assert.equal(steps[0].required, true);
  assert.equal(flag(steps[0].args, "--lease-resources"), "parent.language-preferences");
  assert.equal(steps[0].args.includes("--lease-wait-seconds"), false);
});

test("credentials never reach argv (they travel in the environment only)", () => {
  for (const phase of ["acquire", "release"]) {
    const argv = (gateCommands(phase, env) as Step[]).flatMap((s) => s.args).join(" ");
    assert.equal(argv.includes("fixture-secret-value"), false);
    assert.equal(argv.includes("parent-password-value"), false);
  }
});

test("a misconfigured gate refuses to run (the runner then records the segment NOT-EXECUTED)", () => {
  assert.throws(() => gateCommands("acquire", { ...env, GATE_RESOURCES: " , " }), /GATE_RESOURCES is empty/);
  assert.throws(() => gateCommands("acquire", { ...env, GATE_LANE: "" }), /GATE_LANE is required/);
  assert.throws(() => gateCommands("acquire", { ...env, FIXTURE_BASE: undefined }), /FIXTURE_BASE is required/);
  assert.throws(() => gateCommands("acquire", { ...env, GATE_WAIT_SECONDS: "-1" }), /non-negative/);
  assert.throws(() => gateCommands("renew", env), /unknown gate phase/);
});

test("the gate drives the in-repo fixture controller", () => {
  assert.ok(existsSync(CONTROLLER), CONTROLLER);
});

const runEnv = {
  GITHUB_REPOSITORY: "artpromedia/aivo_learning",
  GITHUB_RUN_ID: "47167137880",
  GITHUB_RUN_ATTEMPT: "1",
};
const runOwner = `${runEnv.GITHUB_REPOSITORY}/${runEnv.GITHUB_RUN_ID}/1#ios-shard4`;
const resource = "parent.language-preferences";

function readerRefusal(owner: string, expiresAt: number, count = 1) {
  return {
    ok: false,
    manifest: { lease: { mutable: [{
      status: "refused", mode: "exclusive", resource,
      detail: `lease "${resource}": ${count} live reader(s) of another lane still consume it ` +
        `(e.g. ${owner} until ${new Date(expiresAt).toISOString()}) — the exclusive intent is recorded, ` +
        "so no new reader can enter; waiting for these to drain",
    }] } },
  };
}

test("a late same-run reader can release after the planned wait and unblock the gate", async () => {
  let now = 0;
  const calls: Array<number | undefined> = [];
  const acquired = await acquireWithReaderWait({
    env: runEnv,
    deadline: 1_000_000,
    now: () => now,
    wait: async (delay: number) => { now += delay; },
    attempt: async (wait?: number) => {
      calls.push(wait);
      if (wait === undefined) {
        now += 600_000;
        return readerRefusal(runOwner, 900_000);
      }
      return { ok: true };
    },
  });
  assert.equal(acquired, true);
  assert.equal(now, 615_000);
  assert.deepEqual(calls, [undefined, 0]);
});

test("the next acquire runs when a same-run reader expires sooner than the poll interval", async () => {
  let now = 0;
  const acquired = await acquireWithReaderWait({
    env: runEnv,
    deadline: 900_000,
    now: () => now,
    wait: async (delay: number) => { now += delay; },
    attempt: async (wait?: number) => {
      if (wait === undefined) now = 600_000;
      return now < 602_000 ? readerRefusal(runOwner, 602_000) : { ok: true };
    },
  });
  assert.equal(acquired, true);
  assert.equal(now, 602_000);
});

test("a reader from another run attempt or a writer from this run never extends the planned wait", async () => {
  const writerHold = readerRefusal(runOwner, 900_000);
  writerHold.manifest.lease.mutable[0].detail = `lease "${resource}" is held by ${runOwner} until ${new Date(900_000).toISOString()}`;
  const foreign = `${runEnv.GITHUB_REPOSITORY}/${runEnv.GITHUB_RUN_ID}/2#ios-shard4`;
  for (const refusal of [readerRefusal(foreign, 900_000), writerHold]) {
    let calls = 0;
    const acquired = await acquireWithReaderWait({
      env: runEnv,
      deadline: 100_000,
      now: () => 0,
      wait: async () => assert.fail("the gate must stop at the planned wait"),
      attempt: async () => { calls++; return refusal; },
    });
    assert.equal(acquired, false);
    assert.equal(calls, 1);
  }
});

test("a same-run representative does not hide another run's reader in the same lease set", async () => {
  const expiresAt = new Date(900_000).toISOString();
  let reads = 0;
  const acquired = await acquireWithReaderWait({
    env: runEnv,
    deadline: 1_000_000,
    now: () => 600_000,
    attempt: async () => readerRefusal(runOwner, 900_000, 2),
    readReaders: async (key: string) => {
      assert.equal(key, resource);
      reads++;
      return [{ owner: runOwner, expiresAt }, { owner: `${runEnv.GITHUB_REPOSITORY}/999/1#ios-shard4`, expiresAt }];
    },
    wait: async () => assert.fail("a foreign reader must keep the original planned wait"),
  });
  assert.equal(acquired, false);
  assert.equal(reads, 1);
});

test("the gate stops polling at the deadline while the same-run reader is still live", async () => {
  let now = 0;
  const calls: number[] = [];
  const acquired = await acquireWithReaderWait({
    env: runEnv,
    deadline: 617_000,
    now: () => now,
    wait: async (delay: number) => { now += delay; },
    attempt: async (wait?: number) => {
      if (wait === undefined) now = 600_000;
      calls.push(now);
      return readerRefusal(runOwner, 900_000);
    },
  });
  assert.equal(acquired, false);
  assert.equal(now, 617_000);
  assert.deepEqual(calls, [600_000, 615_000]);
});
