/**
 * AIVO Focus release-safety — MUTATION testing.
 *
 * A green suite proves nothing on its own: it might be green because the code
 * is right, or because the tests stopped looking. This suite plants the exact
 * regressions the P0 findings were, re-derives each decision through a mutated
 * copy of the real logic, and FAILS if a mutant survives.
 *
 * Two layers:
 *
 *  1. Decision-table mutants. The evidence table is the single point where
 *     "is this device free?" is answered. Each mutant is one plausible wrong
 *     answer (the pre-fix behaviours included), and each must be killed by at
 *     least one input the real table disagrees with.
 *  2. Behavioural mutants. The machine is driven with a native adapter that
 *     LIES the way each pre-fix code path lied, and the suite asserts the
 *     machine still refuses to claim a release. These are the mutants that a
 *     table-only test could not catch, because they live in the wiring.
 *
 * No mutation framework is used or needed: the repo has none, apps/mobile
 * runs on plain node type-stripping, and the mutants that matter here are a
 * small, named, auditable set rather than a generated sweep.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { BEGIN, makeHarness, restart } from "./helpers/focusSettlementHarness.ts";
import type { FocusNativeReleaseEvidence } from "../focus/contract.ts";

/* ------------------------ 1. decision-table mutants ---------------------- */

interface Signals {
  probed: boolean | null;
  reported: boolean | null;
  error: string | null;
}

const ABSENT_ERRORS = ["E_MODULE_ABSENT", "E_NO_NATIVE_ADAPTER", "E_FC_UNAVAILABLE"];

/** The REAL table, restated here so a mutant can be diffed against it. */
function reference({ probed, reported, error }: Signals): FocusNativeReleaseEvidence {
  if (probed === true) return "held";
  if (probed === false) return "released";
  if (error !== null && ABSENT_ERRORS.includes(error)) return "unknown";
  if (reported === false) return "held";
  if (error !== null) return "unknown";
  if (reported === true) return "released";
  return "unknown";
}

const MUTANTS: ReadonlyArray<{
  name: string;
  regression: string;
  apply(s: Signals): FocusNativeReleaseEvidence;
}> = [
  {
    name: "absent-adapter-reports-released",
    regression: "P0 #1: a native capability with no adapter reported a verified release",
    apply: (s) => (s.error === "E_NO_NATIVE_ADAPTER" ? "released" : reference(s)),
  },
  {
    name: "unknown-collapses-to-released",
    regression: "P0 #1: unknown native state treated as released",
    apply: (s) => {
      const r = reference(s);
      return r === "unknown" ? "released" : r;
    },
  },
  {
    name: "trusts-the-module-over-the-os",
    regression: "the release call's own verdict overriding a definitive OS read",
    apply: (s) => (s.reported === true ? "released" : reference(s)),
  },
  {
    name: "ignores-the-independent-query",
    regression: "dropping the independent state query entirely (the pre-fix behaviour)",
    apply: (s) => reference({ ...s, probed: null }),
  },
  {
    name: "throw-is-success",
    regression: "a native throw swallowed into a success",
    apply: (s) => (s.error !== null && s.probed === null ? "released" : reference(s)),
  },
  {
    name: "held-downgraded-to-unknown",
    regression: "losing the distinction that would keep a held device out of idle",
    apply: (s) => {
      const r = reference(s);
      return r === "held" ? "unknown" : r;
    },
  },
  {
    name: "default-released",
    regression: "a fail-OPEN default: nothing known means released",
    apply: (s) => {
      const r = reference(s);
      return r === "unknown" && s.probed === null && s.reported === null ? "released" : r;
    },
  },
];

/** Every signal combination the native layers can actually produce. */
function allSignals(): Signals[] {
  const out: Signals[] = [];
  for (const probed of [true, false, null]) {
    for (const reported of [true, false, null]) {
      for (const error of [null, "E_NO_NATIVE_ADAPTER", "E_MODULE_ABSENT", "E_LESSON_LOCK_STOP"]) {
        out.push({ probed, reported, error });
      }
    }
  }
  return out;
}

test("every planted decision-table mutant is killed by at least one real signal set", () => {
  const signals = allSignals();
  for (const mutant of MUTANTS) {
    const killers = signals.filter((s) => mutant.apply(s) !== reference(s));
    assert.ok(
      killers.length > 0,
      `mutant "${mutant.name}" survived every signal set — the table no longer distinguishes ${mutant.regression}`,
    );
  }
});

test("the reference table never answers 'released' without a positive signal", () => {
  for (const s of allSignals()) {
    if (reference(s) !== "released") continue;
    assert.ok(
      s.probed === false || (s.reported === true && s.error === null),
      `released was answered with no positive signal: ${JSON.stringify(s)}`,
    );
  }
});

test("the reference table never answers 'released' when the OS says the device is held", () => {
  for (const s of allSignals()) {
    if (s.probed === true) {
      assert.equal(reference(s), "held", `a definitive held read must win: ${JSON.stringify(s)}`);
    }
  }
});

test("the reference table never answers 'released' when no adapter was asked", () => {
  for (const s of allSignals()) {
    if (s.probed === null && s.reported === null && ABSENT_ERRORS.includes(s.error ?? "")) {
      assert.equal(reference(s), "unknown", `an unasked adapter must be unknown: ${JSON.stringify(s)}`);
    }
  }
});

/* -------------------------- 2. behavioural mutants ----------------------- */

/**
 * Each entry configures the harness to LIE the way one pre-fix code path
 * lied. The assertion is always the same: the machine still refuses to reach
 * idle, and still submits an unverified terminal.
 */
const LYING_DEVICES: ReadonlyArray<{
  name: string;
  regression: string;
  faults: Record<string, unknown>;
  platform?: "android" | "ios";
}> = [
  {
    name: "module claims verified while the OS reports LOCKED",
    regression: "P0 #1: trusting res.verified without re-querying",
    faults: { releaseVerified: true, lockStateMode: "LOCK_TASK_MODE_LOCKED" },
  },
  {
    name: "module claims verified while the OS reports PINNED",
    regression: "P0 #1: a pinned task read as released",
    faults: { releaseVerified: true, lockStateMode: "LOCK_TASK_MODE_PINNED" },
  },
  {
    name: "release throws and the OS cannot answer",
    regression: "P0 #1: a throw returning the fall-through `return true`",
    faults: { releaseThrows: true, lockStateThrows: true },
  },
  {
    name: "iOS stop reports cleared while the shield query reports active",
    regression: "P0 #5: accepting the stop result without a shield read-back",
    platform: "ios",
    faults: { iosStopShieldActive: false, iosGetShieldActive: true },
  },
  {
    name: "iOS module absent",
    regression: "P0 #1: a module-absent shield state read as a verified clear",
    platform: "ios",
    faults: { iosStopSource: "module_absent", iosGetSource: "module_absent" },
  },
];

for (const device of LYING_DEVICES) {
  test(`a device that lies (${device.name}) never reaches idle`, async () => {
    const platform = device.platform ?? "android";
    const h = makeHarness({
      platform,
      policy: {
        requiredCapability:
          platform === "ios" ? "ios_family_controls" : "managed_android_lock_task",
        reducedProtectionAllowed: "never",
      },
      faults: {
        engageCapability: platform === "ios" ? "ios_family_controls" : "managed_android_lock_task",
      },
    });
    await h.machine.begin(BEGIN);
    Object.assign(h.faults, device.faults);

    // Every terminal entry point must refuse equally — the whole point of the
    // ONE primitive is that no path has its own weaker rules.
    for (const settle of [
      () => h.machine.complete(),
      () => h.machine.endEarly(),
      () => h.machine.adultRelease("local"),
      () => h.machine.adultRelease("remote"),
      () => h.machine.entitlementEnded(),
      () => h.machine.emergencyRelease(),
      () => h.machine.quarantine(),
      () => h.machine.retrySettlement(),
    ]) {
      await settle();
      assert.notEqual(
        h.machine.snapshot().state,
        "idle",
        `${device.regression}: reached idle through a lying device`,
      );
      assert.ok(h.persisted(), "the durable recovery record must survive every attempt");
    }
    assert.equal(h.machine.snapshot().state, "recovery_required");
    for (const call of h.terminalCalls) {
      assert.equal(call.releaseVerified, false, "never a claimed release");
    }
  });
}

test("a lying device cannot be idled by a cold start either", async () => {
  const h = makeHarness();
  await h.machine.begin(BEGIN);
  const h2 = restart(h, {
    faults: { releaseVerified: true, lockStateMode: "LOCK_TASK_MODE_LOCKED" },
  });
  h2.now.value = (h.persisted()?.localDeadline ?? 0) + 60_000;
  await h2.machine.recover();
  assert.equal(h2.machine.snapshot().state, "recovery_required");
  assert.ok(h2.persisted());
});

test("a lying device cannot be idled by a quarantine command either", async () => {
  const h = makeHarness({
    faults: { releaseVerified: true, lockStateMode: "LOCK_TASK_MODE_LOCKED" },
  });
  await h.machine.begin(BEGIN);
  await h.machine.quarantine();
  assert.equal(h.machine.snapshot().state, "recovery_required");
  assert.equal(h.terminalCalls.at(-1)?.releaseVerified, false);
});

/* ------------- 3. the guard invariant, mutated the other way -------------- */

test("no reachable state turns emergency assistance off", async () => {
  const seen = new Set<string>();

  // Walk 1: the degradation lifecycle (a drop during a break degrades the
  // session to guard-only, which then settles verified with no native call).
  const h = makeHarness({ policy: { reducedProtectionAllowed: "allow" } });
  const record = (harness: typeof h) => {
    const snap = harness.machine.snapshot();
    seen.add(snap.state);
    assert.equal(snap.emergencyAvailable, true, `emergency was off at ${snap.state}`);
  };
  record(h);
  await h.machine.begin(BEGIN);
  record(h);
  await h.machine.startBreak();
  record(h);
  await h.machine.handlePlatformDrop("pinning_exited");
  record(h);
  await h.machine.endBreak();
  record(h);
  await h.machine.complete();
  record(h);

  // Walk 2: the recovery/quarantine lifecycle, on a session that KEEPS its
  // native tier so an unverified release actually lands in recovery.
  const h2 = makeHarness();
  await h2.machine.begin(BEGIN);
  record(h2);
  h2.faults.releaseVerified = false;
  h2.faults.lockStateMode = "LOCK_TASK_MODE_LOCKED";
  await h2.machine.complete();
  record(h2);
  await h2.machine.quarantine();
  record(h2);
  h2.faults.releaseVerified = true;
  h2.faults.lockStateMode = "LOCK_TASK_MODE_NONE";
  await h2.machine.retrySettlement();
  record(h2);

  for (const expected of ["idle", "active", "break", "degraded", "recovery_required", "quarantined"]) {
    assert.ok(seen.has(expected), `the walk was meant to visit ${expected}; saw ${[...seen].join(", ")}`);
  }
});
