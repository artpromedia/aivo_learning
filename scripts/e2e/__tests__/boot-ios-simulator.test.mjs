// =============================================================================
// boot-ios-simulator — the bounded provisioning state machine (incident
// 2026-08-28, run 33147208992):
//  - corrupted-runtime detection ("Data Migration Failed", boot timeouts,
//    nonzero bootstatus, a device that never reaches Booted);
//  - the deterministic recovery ladder: boot → erase+boot → re-create+boot,
//    and NOT ONE step more (bounded — never an unbounded retry loop);
//  - deterministic device selection (exact name / newest-iPhone pick with
//    SDK-major preference);
//  - a provisioning failure classifies as infra_failure, never a product
//    verdict.
// =============================================================================
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyKeyboardPrefs,
  BOOT_PROBLEM_SIGNATURES,
  detectBootProblem,
  KEYBOARD_PREFS,
  pickDevice,
  pickDeviceType,
  pickRuntime,
  provisionSimulator,
  ProvisionError,
} from "../boot-ios-simulator.mjs";

// ── detectBootProblem ────────────────────────────────────────────────────────

test("healthy boot → no problem", () => {
  assert.equal(
    detectBootProblem({ output: "Monitoring boot status for device.\nFinished", exitCode: 0, listedState: "Booted" }),
    null,
  );
});

test("Data Migration Failed is a recognized corrupted-runtime condition", () => {
  assert.equal(
    detectBootProblem({ output: "Waiting on Data Migration\n   Data Migration Failed", exitCode: 0, listedState: "Booted" }),
    "data-migration-failed",
  );
});

test("bootstatus timeout kill → boot-timeout (the 26-minute ipad hang class)", () => {
  assert.equal(detectBootProblem({ output: "Waiting on Data Migration", exitCode: -1, timedOut: true }), "boot-timeout");
});

test("nonzero bootstatus exit with a clean transcript is still a failure", () => {
  assert.equal(detectBootProblem({ output: "", exitCode: 164, listedState: "Booted" }), "bootstatus-exit-164");
});

test("a device that never reaches Booted fails even when bootstatus exited 0", () => {
  assert.equal(detectBootProblem({ output: "", exitCode: 0, listedState: "Shutdown" }), "post-boot-state-Shutdown");
});

test("every signature regex actually matches its own class", () => {
  for (const { re } of BOOT_PROBLEM_SIGNATURES) assert.ok(re instanceof RegExp);
  assert.equal(detectBootProblem({ output: "Failed to boot: runtime missing", exitCode: 0 }), "boot-failed");
  assert.equal(detectBootProblem({ output: "Invalid device state (creating)", exitCode: 0 }), "invalid-device-state");
});

// ── device selection ─────────────────────────────────────────────────────────

const DEVICES = {
  devices: {
    "com.apple.CoreSimulator.SimRuntime.iOS-18-4": [
      { name: "iPhone SE (3rd generation)", udid: "SE-18", isAvailable: true },
      { name: "iPhone 16 Pro", udid: "16P-18", isAvailable: true },
      { name: "iPad (10th generation)", udid: "PAD-18", isAvailable: true },
    ],
    "com.apple.CoreSimulator.SimRuntime.iOS-26-2": [
      { name: "iPhone SE (3rd generation)", udid: "SE-26", isAvailable: true },
      { name: "iPhone 17 Pro Max", udid: "17PM-26", isAvailable: true },
      { name: "iPhone 12", udid: "12-26", isAvailable: false },
    ],
    "com.apple.CoreSimulator.SimRuntime.watchOS-11-0": [
      { name: "Apple Watch Series 10", udid: "W-11", isAvailable: true },
    ],
  },
};

test("by-name pick prefers the SDK-major runtime over the globally newest", () => {
  const d = pickDevice(DEVICES, { deviceName: "iPhone SE (3rd generation)", sdkMajor: 18 });
  assert.equal(d.udid, "SE-18");
});

test("by-name pick without an SDK match takes the newest runtime", () => {
  const d = pickDevice(DEVICES, { deviceName: "iPhone SE (3rd generation)", sdkMajor: 0 });
  assert.equal(d.udid, "SE-26");
});

test("by-name pick returns null when the device is absent (caller creates)", () => {
  assert.equal(pickDevice(DEVICES, { deviceName: "iPhone 99", sdkMajor: 18 }), null);
});

test("newest-iphone pick: SDK-major match first, then version/model/tier; iPads and watches never picked", () => {
  const d = pickDevice(DEVICES, { deviceName: null, sdkMajor: 18 });
  assert.equal(d.udid, "16P-18"); // SDK match beats the newer 26.2 runtime
  const d2 = pickDevice(DEVICES, { deviceName: null, sdkMajor: 0 });
  assert.equal(d2.udid, "17PM-26"); // no SDK preference → newest runtime, best model
});

test("unavailable devices are never picked", () => {
  const only = {
    devices: { "com.apple.CoreSimulator.SimRuntime.iOS-26-2": [{ name: "iPhone 12", udid: "X", isAvailable: false }] },
  };
  assert.equal(pickDevice(only, { deviceName: null, sdkMajor: 0 }), null);
});

test("pickDeviceType and pickRuntime resolve identifiers for re-creation", () => {
  const types = { devicetypes: [{ name: "iPhone SE (3rd generation)", identifier: "com.apple.CoreSimulator.SimDeviceType.iPhone-SE-3rd-generation" }] };
  assert.equal(pickDeviceType(types, "iPhone SE (3rd generation)"), "com.apple.CoreSimulator.SimDeviceType.iPhone-SE-3rd-generation");
  assert.equal(pickDeviceType(types, "iPhone 99"), null);
  const runtimes = {
    runtimes: [
      { identifier: "com.apple.CoreSimulator.SimRuntime.iOS-18-4", isAvailable: true },
      { identifier: "com.apple.CoreSimulator.SimRuntime.iOS-26-2", isAvailable: true },
      { identifier: "com.apple.CoreSimulator.SimRuntime.iOS-27-0", isAvailable: false },
    ],
  };
  assert.equal(pickRuntime(runtimes, 18), "com.apple.CoreSimulator.SimRuntime.iOS-18-4");
  assert.equal(pickRuntime(runtimes, 0), "com.apple.CoreSimulator.SimRuntime.iOS-26-2");
});

function fakeKeyboardPrefsExec({ writeCode = 0, readValues = {} } = {}) {
  const calls = [];
  const exec = (cmd, args, options) => {
    calls.push({ cmd, args, options });
    const operation = args[4];
    const key = args[6];
    if (operation === "write") {
      return { stdout: "", stderr: writeCode === 0 ? "" : "write failed", code: writeCode };
    }
    const value = readValues[key] ?? (KEYBOARD_PREFS[key] ? "1" : "0");
    return { stdout: `${value}\n`, stderr: "", code: 0 };
  };
  return { calls, exec };
}

test("keyboard preferences are written, read back, and returned as the applied map", () => {
  const { calls, exec } = fakeKeyboardPrefsExec();
  const applied = applyKeyboardPrefs({ udid: "SIM-1", exec });
  const entries = Object.entries(KEYBOARD_PREFS);
  const writeCalls = calls.slice(0, entries.length);
  const readCalls = calls.slice(entries.length);

  assert.deepEqual(applied, KEYBOARD_PREFS);
  assert.deepEqual(
    writeCalls.map(({ cmd, args }) => [cmd, ...args]),
    entries.map(([key, enabled]) => [
      "xcrun",
      "simctl",
      "spawn",
      "SIM-1",
      "defaults",
      "write",
      "com.apple.Preferences",
      key,
      "-bool",
      enabled ? "YES" : "NO",
    ]),
  );
  assert.deepEqual(
    readCalls.map(({ cmd, args }) => [cmd, ...args]),
    entries.map(([key]) => [
      "xcrun",
      "simctl",
      "spawn",
      "SIM-1",
      "defaults",
      "read",
      "com.apple.Preferences",
      key,
    ]),
  );
  assert.ok(calls.every(({ options }) => options.timeoutSeconds === 60));
});

test("keyboard preference read-back mismatch throws ProvisionError naming the key", () => {
  const { exec } = fakeKeyboardPrefsExec({ readValues: { KeyboardPrediction: "1" } });
  assert.throws(
    () => applyKeyboardPrefs({ udid: "SIM-1", exec }),
    (err) => {
      assert.ok(err instanceof ProvisionError);
      assert.match(err.reason, /keyboard-prefs: KeyboardPrediction read "1"/);
      return true;
    },
  );
});

test("keyboard preference write failure throws ProvisionError", () => {
  const { calls, exec } = fakeKeyboardPrefsExec({ writeCode: 7 });
  assert.throws(
    () => applyKeyboardPrefs({ udid: "SIM-1", exec }),
    (err) => {
      assert.ok(err instanceof ProvisionError);
      assert.match(err.reason, /keyboard-prefs: KeyboardAutocorrection wrote exit 7/);
      return true;
    },
  );
  assert.equal(calls.length, 1);
});

// ── the recovery ladder (injected exec) ─────────────────────────────────────

/**
 * Scripted simctl fake. `bootOutcomes` is consumed one per bootstatus call;
 * every admin command is recorded for ladder-order assertions.
 */
function fakeSimctl({ bootOutcomes, devicesJson = DEVICES, state = "Booted" }) {
  const calls = [];
  let boots = 0;
  const exec = (cmd, args) => {
    const sub = args[1];
    calls.push(args.join(" "));
    if (sub === "list" && args[2] === "devices" && args.includes("available")) {
      return { stdout: JSON.stringify(devicesJson), stderr: "", code: 0 };
    }
    if (sub === "list" && args[2] === "devices") {
      // stateOf: report every known udid (+ any created) in the scripted state
      const all = { devices: { r: [{ udid: "SE-18", state }, { udid: "SE-26", state }, { udid: "NEW-UDID", state }] } };
      return { stdout: JSON.stringify(all), stderr: "", code: 0 };
    }
    if (sub === "list" && args[2] === "devicetypes") {
      return {
        stdout: JSON.stringify({ devicetypes: [{ name: "iPhone SE (3rd generation)", identifier: "dt.se3" }] }),
        stderr: "",
        code: 0,
      };
    }
    if (sub === "list" && args[2] === "runtimes") {
      return {
        stdout: JSON.stringify({ runtimes: [{ identifier: "com.apple.CoreSimulator.SimRuntime.iOS-18-4", isAvailable: true }] }),
        stderr: "",
        code: 0,
      };
    }
    if (sub === "bootstatus") {
      const o = bootOutcomes[Math.min(boots, bootOutcomes.length - 1)];
      boots += 1;
      return { stdout: o.output ?? "", stderr: "", code: o.code ?? 0, timedOut: o.timedOut ?? false };
    }
    if (sub === "create") return { stdout: "NEW-UDID\n", stderr: "", code: 0 };
    return { stdout: "", stderr: "", code: 0 }; // shutdown / erase / delete / spawn
  };
  return { exec, calls };
}

test("healthy first boot: no recovery commands issued", async () => {
  const { exec, calls } = fakeSimctl({ bootOutcomes: [{ output: "Finished" }] });
  const device = await provisionSimulator({ deviceName: "iPhone SE (3rd generation)", sdkMajor: 18, exec });
  assert.equal(device.udid, "SE-18");
  assert.equal(device.attempts.length, 1);
  assert.ok(!calls.some((c) => c.startsWith("simctl erase") || c.startsWith("simctl delete")));
});

test("corrupted runtime heals at the erase step (ladder stage 2)", async () => {
  const { exec, calls } = fakeSimctl({
    bootOutcomes: [{ output: "Data Migration Failed" }, { output: "Finished" }],
  });
  const device = await provisionSimulator({ deviceName: "iPhone SE (3rd generation)", sdkMajor: 18, exec });
  assert.equal(device.udid, "SE-18");
  assert.deepEqual(device.attempts.map((a) => a.stage), ["boot", "erase+boot"]);
  assert.ok(calls.includes("simctl shutdown SE-18"));
  assert.ok(calls.includes("simctl erase SE-18"));
  assert.ok(!calls.some((c) => c.startsWith("simctl delete")));
});

test("still corrupted after erase → delete + re-create from the intended device type/runtime", async () => {
  const { exec, calls } = fakeSimctl({
    bootOutcomes: [{ output: "Data Migration Failed" }, { output: "Data Migration Failed" }, { output: "Finished" }],
  });
  const device = await provisionSimulator({ deviceName: "iPhone SE (3rd generation)", sdkMajor: 18, exec });
  assert.equal(device.udid, "NEW-UDID");
  assert.deepEqual(device.attempts.map((a) => a.stage), ["boot", "erase+boot", "recreate+boot"]);
  assert.ok(calls.includes("simctl delete SE-18"));
  assert.ok(calls.some((c) => c.startsWith("simctl create iPhone SE (3rd generation) (e2e) dt.se3")));
});

test("ladder is BOUNDED: three unhealthy boots → ProvisionError, exactly three attempts", async () => {
  const { exec } = fakeSimctl({
    bootOutcomes: [{ output: "Data Migration Failed" }, { timedOut: true, code: -1 }, { code: 164 }],
  });
  await assert.rejects(
    provisionSimulator({ deviceName: "iPhone SE (3rd generation)", sdkMajor: 18, exec }),
    (err) => {
      assert.ok(err instanceof ProvisionError);
      assert.equal(err.attempts.length, 3);
      assert.equal(err.reason, "bootstatus-exit-164");
      return true;
    },
  );
});

test("device absent entirely → created from the intended device type before the first boot", async () => {
  const empty = { devices: {} };
  const { exec, calls } = fakeSimctl({ bootOutcomes: [{ output: "Finished" }], devicesJson: empty });
  const device = await provisionSimulator({ deviceName: "iPhone SE (3rd generation)", sdkMajor: 18, exec });
  assert.equal(device.udid, "NEW-UDID");
  assert.ok(calls.some((c) => c.startsWith("simctl create")));
});
