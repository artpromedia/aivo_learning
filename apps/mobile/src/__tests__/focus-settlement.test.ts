/**
 * AIVO Focus release-safety matrix — the deterministic half.
 *
 * One test per documented fault mode. Every one asserts the SAME two things
 * on top of its own specifics, because they are the invariants the whole
 * feature rests on:
 *
 *   A. `released`/`idle` is reachable ONLY with native evidence of release.
 *   B. Anything else lands in recovery_required with the durable session —
 *      and therefore the adult recovery channel — intact.
 *
 * Transition legality is checked against the CANONICAL contract build, not
 * the mobile mirror, so a mirror that drifted could not make an illegal
 * sequence look legal here.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as canonical from "../../../../packages/focus-contract/dist/session.js";
import {
  BEGIN,
  makeHarness,
  restart,
  type Harness,
} from "./helpers/focusSettlementHarness.ts";

/* ------------------------------ shared asserts --------------------------- */

function assertLegalTrail(h: Harness): void {
  for (const { from, to } of h.transitions) {
    assert.ok(
      canonical.isFocusSessionTransitionAllowed(from, to),
      `illegal transition taken: ${from} -> ${to}`,
    );
  }
}

/** The two invariants, checked together on every terminal outcome. */
function assertHonestOutcome(h: Harness): void {
  assertLegalTrail(h);
  const snap = h.machine.snapshot();
  const terminal = h.terminalCalls.at(-1);
  if (snap.state === "idle") {
    assert.ok(
      terminal === undefined || terminal.releaseVerified === true,
      "idle is only reachable behind a VERIFIED release",
    );
    assert.equal(h.persisted(), null, "a verified settlement clears the durable record");
    return;
  }
  if (snap.state === "recovery_required") {
    assert.ok(snap.session, "recovery_required must retain the durable session");
    assert.ok(h.persisted(), "recovery_required must retain the PERSISTED session");
    assert.equal(
      h.persisted()?.clientOperationId,
      snap.session?.clientOperationId,
      "recovery keeps the operation identity that settles the terminal",
    );
    if (terminal) assert.equal(terminal.releaseVerified, false, "never claims a verified release");
    assert.ok(snap.emergencyAvailable, "emergency assistance stays reachable in recovery");
  }
}

/* ------------------------- 1. missing native adapter --------------------- */

test("missing native adapter: a native capability with NO adapter never reports released", async () => {
  // Engage on a real adapter, then the adapter vanishes (a stale native
  // binary, a JS-only build, an OTA update that dropped the module).
  const h = makeHarness();
  await h.machine.begin(BEGIN);
  assert.equal(h.machine.snapshot().state, "active");

  const h2 = restart(h, { faults: { androidAdapter: false } });
  await h2.machine.recover();
  await h2.machine.complete();

  assert.equal(h2.machine.snapshot().state, "recovery_required");
  assert.equal(h2.machine.snapshot().nativeReleaseEvidence, "unknown");
  const attempt = h2.persisted()?.releaseAttempts.at(-1);
  assert.equal(attempt?.channel, "no_adapter");
  assert.equal(attempt?.error, "E_NO_NATIVE_ADAPTER");
  assert.equal(h2.terminalCalls.at(-1)?.releaseVerified, false);
  assert.equal(h2.terminalCalls.at(-1)?.releaseEvidence, "unknown");
  assertHonestOutcome(h2);
});

test("platform 'none' with a native verified capability is unknown, not released", async () => {
  const h = makeHarness();
  await h.machine.begin(BEGIN);
  const h2 = restart(h, { platform: "none" });
  await h2.machine.recover();
  await h2.machine.complete();
  assert.equal(h2.machine.snapshot().state, "recovery_required");
  assertHonestOutcome(h2);
});

/* ---------------------- 2. native release returns false ------------------ */

test("native release returns false: bounded retries, then honest recovery", async () => {
  const h = makeHarness({
    faults: { releaseVerified: false, lockStateMode: "LOCK_TASK_MODE_LOCKED" },
  });
  await h.machine.begin(BEGIN);
  await h.machine.complete();

  assert.equal(h.machine.snapshot().state, "recovery_required");
  assert.equal(h.machine.snapshot().nativeReleaseEvidence, "held");
  const attempts = h.persisted()?.releaseAttempts ?? [];
  assert.equal(attempts.length, 3, "bounded retry policy: 3 attempts, no more, no fewer");
  assert.deepEqual(
    attempts.map((a) => a.attempt),
    [1, 2, 3],
  );
  assert.equal(h.terminalCalls.length, 1, "ONE terminal per settlement");
  assert.equal(h.terminalCalls[0].releaseVerified, false);
  assert.equal(h.terminalCalls[0].releaseAttempts, 3);
  assertHonestOutcome(h);
});

test("a release the OS later confirms settles the SAME operation as verified", async () => {
  const h = makeHarness({
    faults: { releaseVerified: false, lockStateMode: "LOCK_TASK_MODE_LOCKED" },
  });
  await h.machine.begin(BEGIN);
  const operation = h.machine.snapshot().session?.clientOperationId;
  await h.machine.complete();
  assert.equal(h.machine.snapshot().state, "recovery_required");

  // The adult power-cycles the tablet; the OS lets go.
  h.faults.releaseVerified = true;
  h.faults.lockStateMode = "LOCK_TASK_MODE_NONE";
  await h.machine.retrySettlement();

  assert.equal(h.machine.snapshot().state, "idle");
  assert.equal(h.terminalCalls.length, 2, "a second terminal carries the upgraded verdict");
  assert.equal(h.terminalCalls[0].releaseVerified, false);
  assert.equal(h.terminalCalls[1].releaseVerified, true);
  assert.equal(
    h.terminalCalls[1].clientOperationId,
    operation,
    "the verified release settles the SAME clientOperationId",
  );
  assert.equal(h.terminalCalls[1].reason, h.terminalCalls[0].reason, "the reason is not rewritten");
  assertHonestOutcome(h);
});

/* --------------------------- 3. native call throws ----------------------- */

test("native release throws: unknown evidence, never a silent success", async () => {
  const h = makeHarness({ faults: { releaseThrows: true, lockStateThrows: true } });
  await h.machine.begin(BEGIN);
  await h.machine.complete();
  assert.equal(h.machine.snapshot().state, "recovery_required");
  assert.equal(h.machine.snapshot().nativeReleaseEvidence, "unknown");
  assert.equal(h.persisted()?.releaseAttempts.at(-1)?.error, "E_LESSON_LOCK_STOP");
  assertHonestOutcome(h);
});

test("release throws but the independent query says clear: the QUERY decides", async () => {
  const h = makeHarness({
    faults: { releaseThrows: true, lockStateMode: "LOCK_TASK_MODE_NONE" },
  });
  await h.machine.begin(BEGIN);
  await h.machine.complete();
  // A throw with a definitive "not pinned" read is a released device: the
  // independent query is the whole reason it is made.
  assert.equal(h.machine.snapshot().state, "idle");
  assert.equal(h.terminalCalls.at(-1)?.releaseVerified, true);
  assertHonestOutcome(h);
});

/* ------- 4. native release succeeds but the state query stays active ------ */

test("release reports success while the OS still reports pinned: HELD wins", async () => {
  const h = makeHarness({
    faults: { releaseVerified: true, lockStateMode: "LOCK_TASK_MODE_PINNED" },
  });
  await h.machine.begin(BEGIN);
  await h.machine.complete();
  assert.equal(h.machine.snapshot().state, "recovery_required");
  assert.equal(h.machine.snapshot().nativeReleaseEvidence, "held");
  const attempt = h.persisted()?.releaseAttempts.at(-1);
  assert.equal(attempt?.reported, true, "the module claimed success");
  assert.equal(attempt?.probed, true, "the OS disagreed, and the OS wins");
  assertHonestOutcome(h);
});

/* ----------------------- 5. server / queue unavailable ------------------- */

test("server unavailable: the terminal queues with the REAL verdict and the release still verifies", async () => {
  const h = makeHarness({ faults: { terminalOk: false } });
  await h.machine.begin(BEGIN);
  await h.machine.complete();
  assert.equal(h.machine.snapshot().state, "idle", "server reachability never gates a real release");
  const queued = h.queue.get(`focus-terminal:${h.terminalCalls[0].clientOperationId}`);
  assert.ok(queued, "the terminal is durable");
  assert.equal((queued as { releaseVerified: boolean }).releaseVerified, true);
  assertHonestOutcome(h);
});

test("server unavailable AND release unverified: recovery, with the false verdict queued", async () => {
  const h = makeHarness({
    faults: { terminalOk: false, releaseVerified: false, lockStateMode: "LOCK_TASK_MODE_LOCKED" },
  });
  await h.machine.begin(BEGIN);
  await h.machine.complete();
  assert.equal(h.machine.snapshot().state, "recovery_required");
  const op = h.machine.snapshot().session?.clientOperationId;
  const queued = h.queue.get(`focus-terminal:${op}`) as { releaseVerified: boolean } | undefined;
  assert.equal(queued?.releaseVerified, false, "a lost response never becomes a verified release");
  assertHonestOutcome(h);
});

test("terminal queue unavailable: the settlement still lands honestly", async () => {
  const h = makeHarness({ faults: { terminalOk: false, queueOk: false } });
  await h.machine.begin(BEGIN);
  // enqueueTerminal throws; the settlement must not be left half-applied.
  await assert.rejects(() => h.machine.complete());
  // The durable record still exists and still knows the settlement is open,
  // so the next process (or the retry) resumes it rather than losing it.
  const persisted = h.persisted();
  assert.ok(persisted, "the session survives a queue failure");
  assert.ok(persisted?.settlement, "the settlement intent survives a queue failure");
  assert.equal(persisted?.settlement?.terminalSubmitted, false);
});

test("storage refuses writes: the machine never claims a settled state it could not persist", async () => {
  const h = makeHarness();
  await h.machine.begin(BEGIN);
  h.faults.storageOk = false;
  h.faults.releaseVerified = false;
  h.faults.lockStateMode = "LOCK_TASK_MODE_LOCKED";
  await h.machine.complete();
  assert.equal(h.machine.snapshot().state, "recovery_required");
  // The in-memory truth is honest even when the disk would not take it.
  assert.equal(h.machine.snapshot().nativeReleaseEvidence, "held");
});

/* --------------------- 6. app killed / device restarted ------------------ */

test("app killed mid-release: the next process RESUMES the same settlement", async () => {
  const h = makeHarness({
    faults: { releaseVerified: false, lockStateMode: "LOCK_TASK_MODE_LOCKED" },
  });
  await h.machine.begin(BEGIN);
  const operation = h.machine.snapshot().session?.clientOperationId;
  await h.machine.complete();
  assert.equal(h.machine.snapshot().state, "recovery_required");

  const h2 = restart(h, { faults: { releaseVerified: true, lockStateMode: "LOCK_TASK_MODE_NONE" } });
  await h2.machine.recover();

  assert.equal(h2.machine.snapshot().state, "idle");
  assert.equal(h2.terminalCalls.length, 1);
  assert.equal(h2.terminalCalls[0].clientOperationId, operation, "same operation, no second identity");
  assert.equal(h2.terminalCalls[0].releaseVerified, true);
  assert.equal(h2.terminalCalls[0].reason, "completed", "the original reason survives the restart");
  assertHonestOutcome(h2);
});

test("device restarted after the deadline with the OS still holding: offline expiry recovers, never idles", async () => {
  const h = makeHarness();
  await h.machine.begin(BEGIN);
  const h2 = restart(h, {
    faults: { releaseVerified: false, lockStateMode: "LOCK_TASK_MODE_LOCKED" },
  });
  h2.now.value = (h.persisted()?.localDeadline ?? 0) + 60_000;
  await h2.machine.recover();

  assert.equal(h2.machine.snapshot().state, "recovery_required");
  assert.equal(h2.terminalCalls.at(-1)?.reason, "offline_deadline");
  assert.equal(h2.terminalCalls.at(-1)?.releaseVerified, false);
  assertHonestOutcome(h2);
});

test("device restarted after the deadline with the OS clear: verified offline expiry", async () => {
  const h = makeHarness();
  await h.machine.begin(BEGIN);
  const h2 = restart(h);
  h2.now.value = (h.persisted()?.localDeadline ?? 0) + 60_000;
  await h2.machine.recover();
  assert.equal(h2.machine.snapshot().state, "idle");
  assert.equal(h2.terminalCalls.at(-1)?.reason, "offline_deadline");
  assert.equal(h2.terminalCalls.at(-1)?.releaseVerified, true);
  assertHonestOutcome(h2);
});

test("a persisted 'released' record whose native release was never confirmed is NOT cleanup", async () => {
  const h = makeHarness();
  await h.machine.begin(BEGIN);
  const base = h.persisted();
  assert.ok(base);
  // Simulate the pre-fix bug's artefact: a record parked at `released` while
  // the platform evidence says the device is still held.
  h.stored.raw = JSON.stringify({
    ...base,
    state: "released",
    nativeReleaseEvidence: "held",
  });
  const h2 = restart(h, { faults: { releaseVerified: false, lockStateMode: "LOCK_TASK_MODE_LOCKED" } });
  await h2.machine.recover();
  assert.equal(h2.machine.snapshot().state, "recovery_required");
  assert.ok(h2.persisted(), "the record is not dropped");
});

/* --------------------- 7. Android pinning + owner drift ------------------ */

test("Android pinning confirmation cancelled: nothing is claimed, and the abandon still probes", async () => {
  // The REAL dialog-up payload from the native module: the state stays
  // LOCK_TASK_MODE_NONE while the OS dialog is open, verified:false,
  // recoverable:true, on a non-device-owner device. (A null state is the
  // separate could-not-read shape, covered by the harness default tests.)
  const h = makeHarness({
    policy: { requiredCapability: "android_screen_pinning", reducedProtectionAllowed: "never" },
    faults: {
      engageVerified: false,
      engageRecoverable: true,
      engageLockState: "LOCK_TASK_MODE_NONE",
      isDeviceOwner: false,
      engageCapability: "android_screen_pinning",
      lockStateMode: "LOCK_TASK_MODE_NONE",
    },
  });
  const res = await h.machine.begin(BEGIN);
  assert.equal(res.ok, true);
  assert.equal(h.machine.snapshot().state, "awaiting_platform_confirmation");

  // A bare poll while the dialog may still be up resolves NOTHING: NONE is
  // what the OS reports the whole time the dialog is open.
  await h.machine.confirmPlatform();
  assert.equal(h.machine.snapshot().state, "awaiting_platform_confirmation");

  // The honest 10s window closes with the OS still reporting NONE: the
  // learner cancelled (or never answered). Nothing is claimed.
  h.now.value += 11_000;
  await h.machine.checkDeadline();
  assert.equal(h.machine.snapshot().state, "idle", "a cancelled pin claims nothing");
  assert.equal(h.persisted(), null);
  assertLegalTrail(h);
});

test("Android pinning confirmation cancelled while the task is STILL pinned: recovery, not idle", async () => {
  const h = makeHarness({
    policy: { requiredCapability: "android_screen_pinning", reducedProtectionAllowed: "never" },
    faults: {
      engageVerified: false,
      engageRecoverable: true,
      engageLockState: "LOCK_TASK_MODE_NONE",
      isDeviceOwner: false,
      engageCapability: "android_screen_pinning",
      lockStateMode: "LOCK_TASK_MODE_NONE",
    },
  });
  await h.machine.begin(BEGIN);
  // The dialog reports NONE (dismissed) but the device is in fact pinned by
  // the time the release runs — the exact race the abandon path must survive.
  // The first getLockState answers NONE (confirmPlatform's read), every read
  // after it answers PINNED (the release probe).
  h.faults.releaseVerified = false;
  h.faults.releaseLockState = "LOCK_TASK_MODE_PINNED";
  h.faults.lockStateSequence = ["LOCK_TASK_MODE_NONE"];
  h.faults.lockStateMode = "LOCK_TASK_MODE_PINNED";
  h.now.value += 11_000;
  await h.machine.checkDeadline();
  assert.equal(h.machine.snapshot().state, "recovery_required");
  assert.ok(h.persisted(), "the durable record survives the abandon");
  assertHonestOutcome(h);
});

test("Android pinning exited mid-session: degradation is PERSISTED, including during a break", async () => {
  const h = makeHarness({
    policy: { requiredCapability: "android_screen_pinning", reducedProtectionAllowed: "allow" },
    faults: { engageCapability: "android_screen_pinning" },
  });
  await h.machine.begin(BEGIN);
  assert.equal(await h.machine.startBreak(), true);
  await h.machine.handlePlatformDrop("pinning_exited");

  assert.equal(h.machine.snapshot().state, "break", "the learner keeps their break");
  const persisted = h.persisted();
  assert.equal(persisted?.verifiedCapability, "in_app_focus_only", "the reduction is durable");
  assert.equal(persisted?.degradedCause, "pinning_exited", "the cause is durable");

  // A process restart must not resurrect the tier the platform already dropped.
  const h2 = restart(h);
  await h2.machine.recover();
  assert.equal(h2.machine.snapshot().degradedCause, "pinning_exited");
});

test("managed Android device-owner drift: a downgraded tier is recorded, never re-claimed", async () => {
  const h = makeHarness({ policy: { reducedProtectionAllowed: "allow" } });
  await h.machine.begin(BEGIN);
  assert.equal(h.machine.snapshot().session?.verifiedCapability, "managed_android_lock_task");

  // Device owner revoked between sessions: the OS can now only offer pinning.
  const h2 = restart(h, {
    policy: { reducedProtectionAllowed: "allow" },
    faults: {
      isDeviceOwner: false,
      engageCapability: "android_screen_pinning",
      engageLockState: "LOCK_TASK_MODE_PINNED",
    },
  });
  await h2.machine.recover();
  assert.equal(
    h2.machine.snapshot().session?.verifiedCapability,
    "android_screen_pinning",
    "re-engagement records the LOWER tier the OS actually gave",
  );
});

/* ------------------------------- 8. iOS ---------------------------------- */

test("iOS authorization revoked: shields cannot engage and nothing claims they did", async () => {
  const h = makeHarness({
    platform: "ios",
    policy: { requiredCapability: "ios_family_controls", reducedProtectionAllowed: "never" },
    faults: { iosAuthorization: "denied" },
  });
  const res = await h.machine.begin(BEGIN);
  assert.equal(res.ok, false);
  assert.equal(res.ok === false && res.refusal, "authorization_required");
  assert.equal(h.machine.snapshot().state, "authorization_required");
});

test("iOS startShieldedInterval returns shieldActive:false — engagement is refused, not assumed", async () => {
  const h = makeHarness({
    platform: "ios",
    policy: { requiredCapability: "ios_family_controls", reducedProtectionAllowed: "never" },
    faults: { iosStartShieldActive: false },
  });
  const res = await h.machine.begin(BEGIN);
  assert.equal(res.ok, false);
  assert.equal(h.machine.snapshot().state, "idle");
  assert.equal(h.persisted(), null);
});

test("iOS reEngage VERIFIES the returned shieldActive and degrades when the OS refused", async () => {
  const h = makeHarness({
    platform: "ios",
    policy: { requiredCapability: "ios_family_controls", reducedProtectionAllowed: "allow" },
  });
  await h.machine.begin(BEGIN);
  assert.equal(h.machine.snapshot().session?.verifiedCapability, "ios_family_controls");

  // The extension cleared while the app was dead; the re-assert is refused.
  h.faults.iosGetShieldActive = false;
  h.faults.iosStartShieldActive = false;
  await h.machine.reEngage();

  assert.equal(h.machine.snapshot().state, "degraded", "a refused re-assert degrades honestly");
  assert.equal(h.persisted()?.verifiedCapability, "in_app_focus_only");
  assert.equal(h.persisted()?.degradedCause, "shield_removed");
});

test("iOS reEngage accepts a re-assert the OS confirms", async () => {
  const h = makeHarness({
    platform: "ios",
    policy: { requiredCapability: "ios_family_controls", reducedProtectionAllowed: "allow" },
  });
  await h.machine.begin(BEGIN);
  h.faults.iosGetShieldActive = false;
  h.faults.iosStartShieldActive = true;
  await h.machine.reEngage();
  assert.equal(h.machine.snapshot().state, "active");
  assert.equal(h.machine.snapshot().session?.verifiedCapability, "ios_family_controls");
});

test("iOS extension cleared while the app was dead: recovery re-asserts or degrades, never lies", async () => {
  const h = makeHarness({
    platform: "ios",
    policy: { requiredCapability: "ios_family_controls", reducedProtectionAllowed: "allow" },
  });
  await h.machine.begin(BEGIN);
  const h2 = restart(h, {
    platform: "ios",
    policy: { requiredCapability: "ios_family_controls", reducedProtectionAllowed: "allow" },
    faults: { iosGetShieldActive: false, iosStartShieldActive: false },
  });
  await h2.machine.recover();
  assert.equal(h2.machine.snapshot().state, "degraded");
  assert.equal(h2.persisted()?.verifiedCapability, "in_app_focus_only");
});

test("iOS module absent at release time is unknown, not a verified clear", async () => {
  const h = makeHarness({
    platform: "ios",
    policy: { requiredCapability: "ios_family_controls", reducedProtectionAllowed: "never" },
  });
  await h.machine.begin(BEGIN);
  h.faults.iosStopSource = "module_absent";
  h.faults.iosGetSource = "module_absent";
  await h.machine.complete();
  assert.equal(h.machine.snapshot().state, "recovery_required");
  assert.equal(h.machine.snapshot().nativeReleaseEvidence, "unknown");
  assertHonestOutcome(h);
});

test("iOS stop says clear but the shield query says active: HELD wins", async () => {
  const h = makeHarness({
    platform: "ios",
    policy: { requiredCapability: "ios_family_controls", reducedProtectionAllowed: "never" },
  });
  await h.machine.begin(BEGIN);
  h.faults.iosStopShieldActive = false;
  h.faults.iosGetShieldActive = true;
  await h.machine.complete();
  assert.equal(h.machine.snapshot().state, "recovery_required");
  assert.equal(h.machine.snapshot().nativeReleaseEvidence, "held");
  assertHonestOutcome(h);
});

/* ------------------------------ 9. quarantine ---------------------------- */

test("quarantine during an ACTIVE session: real verdict, quarantined only after a verified release", async () => {
  const h = makeHarness();
  await h.machine.begin(BEGIN);
  await h.machine.quarantine();
  assert.equal(h.machine.snapshot().state, "quarantined");
  const terminal = h.terminalCalls.at(-1);
  assert.equal(terminal?.releaseVerified, true, "the verdict is measured, not assumed");
  assert.equal(terminal?.reason, "quarantined", "quarantine is its own reason, not a release");
  assert.equal(terminal?.outcome, "overridden");
  assert.ok(h.persisted(), "a quarantined device stays visible to the operator");
  assertLegalTrail(h);
});

test("quarantine with an UNVERIFIED release lands in recovery, and quarantines once it verifies", async () => {
  const h = makeHarness({
    faults: { releaseVerified: false, lockStateMode: "LOCK_TASK_MODE_LOCKED" },
  });
  await h.machine.begin(BEGIN);
  await h.machine.quarantine();
  assert.equal(
    h.machine.snapshot().state,
    "recovery_required",
    "quarantine is not a substitute for a release",
  );
  assert.equal(h.terminalCalls.at(-1)?.releaseVerified, false);
  assert.equal(h.persisted()?.settlement?.disposition, "quarantined", "the intent is retained");

  h.faults.releaseVerified = true;
  h.faults.lockStateMode = "LOCK_TASK_MODE_NONE";
  await h.machine.retrySettlement();
  assert.equal(h.machine.snapshot().state, "quarantined");
  assert.equal(h.terminalCalls.at(-1)?.releaseVerified, true);
  assertLegalTrail(h);
});

test("quarantine during a DEGRADED session releases the guard-only session honestly", async () => {
  const h = makeHarness({ policy: { reducedProtectionAllowed: "allow" } });
  await h.machine.begin(BEGIN);
  await h.machine.handlePlatformDrop("pinning_exited");
  assert.equal(h.machine.snapshot().state, "degraded");
  await h.machine.quarantine();
  assert.equal(h.machine.snapshot().state, "quarantined");
  assert.equal(h.terminalCalls.at(-1)?.releaseVerified, true);
  assertLegalTrail(h);
});

test("quarantine while ALREADY in recovery keeps the recovery channel open", async () => {
  const h = makeHarness({
    faults: { releaseVerified: false, lockStateMode: "LOCK_TASK_MODE_LOCKED" },
  });
  await h.machine.begin(BEGIN);
  await h.machine.complete();
  assert.equal(h.machine.snapshot().state, "recovery_required");
  await h.machine.quarantine();
  assert.equal(h.machine.snapshot().state, "recovery_required");
  assert.ok(h.persisted(), "recovery state is never deleted by a quarantine command");
  assertLegalTrail(h);
});

test("clearQuarantine refuses to drop a record whose native protection is unresolved", async () => {
  // A device that quarantined on a verified release, then lost its native
  // module: the operator lifts the quarantine while nobody can confirm the
  // device is free. Clearing would delete the recovery channel.
  const h = makeHarness();
  await h.machine.begin(BEGIN);
  await h.machine.quarantine();
  assert.equal(h.machine.snapshot().state, "quarantined");
  const persisted = h.persisted();
  assert.ok(persisted);
  h.stored.raw = JSON.stringify({ ...persisted, nativeReleaseEvidence: "unknown" });

  const h2 = restart(h, { faults: { androidAdapter: false } });
  await h2.machine.recover();
  // Recovery re-ran the settlement and STILL could not confirm, so the record
  // survives and the lift is refused rather than silently accepted.
  assert.equal(h2.machine.snapshot().state, "recovery_required");
  await h2.machine.clearQuarantine();
  assert.notEqual(h2.machine.snapshot().state, "idle");
  assert.ok(h2.persisted(), "the recovery channel outlives an operator lift");
});

/* -------------------------- 10. emergency assistance --------------------- */

const ENGAGEMENT_CASES = [
  "active",
  "degraded",
  "break",
  "awaiting_platform_confirmation",
  "recovery_required",
  "quarantined",
] as const;

for (const situation of ENGAGEMENT_CASES) {
  test(`emergency assistance is reachable and honest in ${situation}`, async () => {
    const h = makeHarness({
      policy: {
        reducedProtectionAllowed: "allow",
        ...(situation === "awaiting_platform_confirmation"
          ? { requiredCapability: "android_screen_pinning" as const }
          : {}),
      },
      faults:
        situation === "awaiting_platform_confirmation"
          ? {
              engageVerified: false,
              engageRecoverable: true,
              engageLockState: "LOCK_TASK_MODE_NONE",
              isDeviceOwner: false,
              engageCapability: "android_screen_pinning",
            }
          : {},
    });
    await h.machine.begin(BEGIN);
    if (situation === "degraded") await h.machine.handlePlatformDrop("pinning_exited");
    if (situation === "break") await h.machine.startBreak();
    if (situation === "recovery_required" || situation === "quarantined") {
      h.faults.releaseVerified = false;
      h.faults.lockStateMode = "LOCK_TASK_MODE_LOCKED";
      if (situation === "quarantined") {
        h.faults.releaseVerified = true;
        h.faults.lockStateMode = "LOCK_TASK_MODE_NONE";
        await h.machine.quarantine();
      } else {
        await h.machine.complete();
      }
    }
    assert.ok(
      h.machine.snapshot().emergencyAvailable,
      `emergency must be available in ${situation}`,
    );

    const before = h.machine.snapshot().session?.clientOperationId ?? null;
    const outcome = await h.machine.emergencyRelease();
    assert.ok(
      h.events.some((e) => e.kind === "emergency_release"),
      "the emergency ask is always recorded, whatever the outcome",
    );
    if (outcome.settled) {
      if (outcome.verified) {
        assert.ok(["idle", "quarantined"].includes(h.machine.snapshot().state));
      } else {
        assert.equal(h.machine.snapshot().state, "recovery_required");
        assert.equal(
          h.persisted()?.clientOperationId,
          before,
          "an unverified emergency release NEVER clears the durable recovery state",
        );
      }
    }
    assertLegalTrail(h);
  });
}

test("emergency assistance with an unverified release keeps the session and the channel", async () => {
  const h = makeHarness({
    faults: { releaseVerified: false, lockStateMode: "LOCK_TASK_MODE_LOCKED" },
  });
  await h.machine.begin(BEGIN);
  const operation = h.machine.snapshot().session?.clientOperationId;
  const outcome = await h.machine.emergencyRelease();
  assert.equal(outcome.verified, false, "emergency never fakes a release");
  assert.equal(h.machine.snapshot().state, "recovery_required");
  assert.equal(h.persisted()?.clientOperationId, operation);
  assert.ok(h.machine.snapshot().emergencyAvailable);
  assertHonestOutcome(h);
});

/* ---------------------- 11. entitlement + billing ------------------------ */

test("entitlement expires offline: safe settlement, never a strand", async () => {
  const h = makeHarness({
    entitlement: { ...makeGranted(), validUntil: 1_000_000 + 10 * 60_000 },
    faults: { startOk: false, terminalOk: false },
  });
  await h.machine.begin(BEGIN);
  h.now.value += 20 * 60_000;
  await h.machine.checkDeadline();
  assert.equal(h.machine.snapshot().state, "idle");
  assert.equal(h.terminalCalls.at(-1)?.reason, "entitlement_ended");
  assert.equal(h.terminalCalls.at(-1)?.releaseVerified, true);
  assertHonestOutcome(h);
});

test("entitlement ends while the platform still holds: recovery keeps the channel open", async () => {
  const h = makeHarness({
    entitlement: { ...makeGranted(), validUntil: 1_000_000 + 10 * 60_000 },
    faults: { releaseVerified: false, lockStateMode: "LOCK_TASK_MODE_LOCKED" },
  });
  await h.machine.begin(BEGIN);
  h.now.value += 20 * 60_000;
  await h.machine.checkDeadline();
  assert.equal(h.machine.snapshot().state, "recovery_required");
  assert.ok(h.persisted(), "a billing change never deletes the recovery channel");
  assertHonestOutcome(h);
});

function makeGranted() {
  return {
    granted: true,
    decision: "consumer_active" as const,
    source: "stripe" as const,
    status: "active" as const,
    validUntil: null as number | null,
    reconciliationDelayed: false,
  };
}

/* ------------------- 12. duplicates, clock, stale, corrupt --------------- */

test("repeated release commands collapse onto ONE settlement and ONE terminal", async () => {
  const h = makeHarness();
  await h.machine.begin(BEGIN);
  const results = await Promise.all([
    h.machine.adultRelease("remote"),
    h.machine.adultRelease("remote"),
    h.machine.complete(),
    h.machine.emergencyRelease(),
  ]);
  assert.equal(results.length, 4);
  assert.equal(h.machine.snapshot().state, "idle");
  assert.equal(h.terminalCalls.length, 1, "duplicate commands produce ONE terminal");
  assert.equal(h.log.filter((l) => l === "native.release").length, 1, "and ONE native release");
  assertHonestOutcome(h);
});

test("a duplicate settle AFTER one finished does not re-open a settled operation", async () => {
  const h = makeHarness();
  await h.machine.begin(BEGIN);
  await h.machine.complete();
  assert.equal(h.machine.snapshot().state, "idle");
  await h.machine.complete();
  await h.machine.emergencyRelease();
  assert.equal(h.terminalCalls.length, 1);
  assert.equal(h.machine.snapshot().state, "idle");
});

test("clock jump backwards does not resurrect an expired session", async () => {
  const h = makeHarness();
  await h.machine.begin(BEGIN);
  const deadline = h.persisted()?.localDeadline ?? 0;
  h.now.value = deadline + 1000;
  await h.machine.checkDeadline();
  assert.equal(h.machine.snapshot().state, "idle");
  h.now.value = 1_000; // clock jumps far backwards
  await h.machine.checkDeadline();
  assert.equal(h.machine.snapshot().state, "idle", "no session is resurrected");
  assert.equal(h.terminalCalls.length, 1);
});

test("clock jump forwards past the deadline expires exactly once", async () => {
  const h = makeHarness();
  await h.machine.begin(BEGIN);
  h.now.value += 10 * 365 * 24 * 3600_000;
  await h.machine.checkDeadline();
  await h.machine.checkDeadline();
  assert.equal(h.machine.snapshot().state, "idle");
  assert.equal(h.terminalCalls.length, 1);
  assertHonestOutcome(h);
});

test("stale policy is a readiness stop, and never engages anything", async () => {
  const h = makeHarness({ policyFresh: false });
  const res = await h.machine.begin(BEGIN);
  assert.equal(res.ok, false);
  assert.equal(res.ok === false && res.refusal, "policy_stale");
  assert.equal(h.log.filter((l) => l.startsWith("native.engage")).length, 0);
  assert.equal(h.persisted(), null);
});

test("a policy that goes stale mid-session never blocks the settlement", async () => {
  const h = makeHarness();
  await h.machine.begin(BEGIN);
  h.setPolicy(null); // the cached policy fell away entirely
  await h.machine.complete();
  assert.equal(h.machine.snapshot().state, "idle", "settlement never depends on a readable policy");
  assertHonestOutcome(h);
});

test("corrupted persisted session: unparseable JSON loads as nothing, not as a fake session", async () => {
  const h = makeHarness({ storedRaw: "{not json" });
  await h.machine.recover();
  assert.equal(h.machine.snapshot().state, "idle");
  assert.equal(h.machine.snapshot().session, null);
});

test("corrupted persisted session: a record with no operation identity is refused", async () => {
  const h = makeHarness({ storedRaw: JSON.stringify({ state: "active", sessionType: "quiz" }) });
  await h.machine.recover();
  assert.equal(h.machine.snapshot().state, "idle");
  assert.equal(h.machine.snapshot().session, null);
});

test("a record written by an OLDER build (no release-evidence fields) recovers safely", async () => {
  const h = makeHarness();
  await h.machine.begin(BEGIN);
  const persisted = h.persisted();
  assert.ok(persisted);
  const legacy: Record<string, unknown> = { ...persisted };
  delete legacy.nativeReleaseEvidence;
  delete legacy.releaseAttempts;
  delete legacy.settlement;
  delete legacy.degradedCause;
  h.stored.raw = JSON.stringify(legacy);

  const h2 = restart(h, { faults: { releaseVerified: false, lockStateMode: "LOCK_TASK_MODE_LOCKED" } });
  await h2.machine.recover();
  assert.equal(h2.machine.snapshot().session?.clientOperationId, persisted.clientOperationId);
  // Missing evidence reads as unknown, so a legacy record can never idle out
  // from under an unresolved native protection.
  await h2.machine.complete();
  assert.equal(h2.machine.snapshot().state, "recovery_required");
  assertHonestOutcome(h2);
});

test("a record with a garbage state or garbage attempts is normalized, not trusted", async () => {
  const h = makeHarness();
  await h.machine.begin(BEGIN);
  const persisted = h.persisted();
  assert.ok(persisted);
  h.stored.raw = JSON.stringify({
    ...persisted,
    nativeReleaseEvidence: "totally-released",
    releaseAttempts: [{ nonsense: true }, { at: 5, evidence: "released" }],
    settlement: { outcome: "not-an-outcome", reason: "nope" },
  });
  const h2 = restart(h, { faults: { releaseVerified: false, lockStateMode: "LOCK_TASK_MODE_LOCKED" } });
  await h2.machine.recover();
  const loaded = h2.persisted();
  assert.equal(loaded?.nativeReleaseEvidence, null, "a bogus evidence value is not honored");
  assert.equal(loaded?.settlement?.outcome, undefined, "a bogus settlement is dropped, not run");
});

/* ------------------------- 12b. bounded backoff -------------------------- */

test("the retry loop sleeps the contract backoff between attempts, through the injected sleep", async () => {
  const slept: number[] = [];
  const h = makeHarness({
    faults: { releaseVerified: false, lockStateMode: "LOCK_TASK_MODE_LOCKED" },
    sleepLog: slept,
  });
  await h.machine.begin(BEGIN);
  await h.machine.complete();
  const attempts = h.persisted()?.releaseAttempts ?? [];
  assert.equal(attempts.length, 3);
  // Attempt 1 never waits; attempts 2 and 3 wait the contract's backoff.
  // (backoffMs[attempt-1], and index 0 — the first attempt — is 0/skipped.)
  assert.deepEqual(slept, [250, 1000], "the FOCUS_RELEASE_RETRY backoff is actually wired");
  for (let i = 1; i < attempts.length; i += 1) {
    assert.ok(attempts[i].at >= attempts[i - 1].at, "attempt timestamps are ordered");
  }
});

/* ---------------------------- 13. guard-only ----------------------------- */

test("a guard-only session settles verified with no native call at all", async () => {
  const h = makeHarness({
    policy: { requiredCapability: "in_app_focus_only" },
  });
  await h.machine.begin(BEGIN);
  await h.machine.complete();
  assert.equal(h.machine.snapshot().state, "idle");
  assert.equal(h.log.filter((l) => l === "native.release").length, 0);
  assert.equal(h.terminalCalls.at(-1)?.releaseVerified, true);
  assert.equal(h.terminalCalls.at(-1)?.releaseEvidence, "released");
  assertHonestOutcome(h);
});

test("a guard-only session is unaffected by a missing native adapter", async () => {
  const h = makeHarness({
    policy: { requiredCapability: "in_app_focus_only" },
    faults: { androidAdapter: false },
  });
  await h.machine.begin(BEGIN);
  await h.machine.complete();
  assert.equal(h.machine.snapshot().state, "idle");
  assertHonestOutcome(h);
});
