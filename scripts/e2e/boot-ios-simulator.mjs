#!/usr/bin/env node
// =============================================================================
// scripts/e2e/boot-ios-simulator.mjs
// -----------------------------------------------------------------------------
// Deterministic, bounded iOS-simulator provisioning for the Mobile E2E lanes
// (incident 2026-08-28, run 33147208992: the small-iphone lane's runtime came
// up "Data Migration Failed" and the job then died on an invalid
// `simctl ui … content-size` spelling — no journal, no diagnostics).
//
// Contract:
//   * SELECT the intended simulator (by exact name, or the deterministic
//     newest-iPhone pick the shard lane uses) — or CREATE it when the image
//     does not ship it.
//   * BOOT with `simctl bootstatus <udid> -b` under a HARD wall-clock cap —
//     bootstatus is the readiness primitive, never an arbitrary sleep. The
//     ipad lane sat "Waiting on Data Migration" for 26 minutes; the cap turns
//     that into a classified, recoverable condition.
//   * VERIFY the post-boot state (`simctl list` must say Booted) and scan the
//     bootstatus transcript for recognized corrupted-runtime conditions
//     ("Data Migration Failed" et al).
//   * RECOVER deterministically and boundedly — the ladder is:
//       attempt 1: boot as-is
//       attempt 2: shutdown → erase → boot        (content reset)
//       attempt 3: shutdown → delete → re-create from the intended device
//                  type + runtime → boot          (identity reset)
//     Still corrupted after attempt 3 → exit 86 (EXIT_INFRA) with a
//     machine-readable lane-result JSON naming the class: infra_failure.
//     No flow, install, ui, locale or permission command runs before a
//     confirmed healthy boot.
//   * DISABLE and read back the simulator keyboard's text-processing
//     preferences before collecting device metadata or running any flows.
//   * RECORD everything: a provisioning transcript (--log-out) and the
//     selected device's metadata (--device-info-out) for the evidence
//     artifact, plus SIM_* exports for the workflow (--github-env).
//
// Exit codes: 0 healthy · 86 infrastructure (provisioning) failure ·
//             2 usage/argument error.
//
// Unit tests: scripts/e2e/__tests__/boot-ios-simulator.test.mjs
// =============================================================================
import { appendFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const EXIT_INFRA = 86;

/** Bounded wall-clock caps (seconds). Deterministic — never tuned per run. */
export const BOOT_STATUS_TIMEOUT_S = 480;
export const SIMCTL_ADMIN_TIMEOUT_S = 180;
export const KEYBOARD_PREFS = {
  KeyboardAutocorrection: false,
  KeyboardPrediction: false,
  KeyboardCheckSpelling: false,
  KeyboardContinuousPathEnabled: false,
  KeyboardPeriodShortcut: false,
  DidShowContinuousPathIntroduction: true,
};

/**
 * Recognized corrupted-runtime / failed-boot conditions in a bootstatus (or
 * boot) transcript. Grounded in observed lanes: run 33147208992's
 * "Data Migration Failed" (small-iphone) and the 26-minute
 * "Waiting on Data Migration" hang (ipad).
 */
export const BOOT_PROBLEM_SIGNATURES = [
  { reason: "data-migration-failed", re: /Data Migration Failed/i },
  { reason: "boot-failed", re: /(failed to boot|unable to boot|Booting error)/i },
  { reason: "invalid-device-state", re: /invalid device state/i },
  { reason: "device-not-found", re: /Invalid device|device .* not found/i },
];

/**
 * Classify one boot attempt. Returns null when healthy, else a reason string.
 * A timeout kill and a nonzero exit are boot failures even with a clean
 * transcript; a "Booted" verdict from `simctl list` is required either way.
 */
export function detectBootProblem({ output = "", exitCode = 0, timedOut = false, listedState = "Booted" }) {
  for (const { reason, re } of BOOT_PROBLEM_SIGNATURES) {
    if (re.test(output)) return reason;
  }
  if (timedOut) return "boot-timeout";
  if (exitCode !== 0) return `bootstatus-exit-${exitCode}`;
  if (listedState !== "Booted") return `post-boot-state-${listedState || "unknown"}`;
  return null;
}

/** Rank an iPhone name for the deterministic newest-iPhone pick. */
function iphoneRank(name) {
  const m = /^iPhone (\d+)( Pro Max| Pro| Plus)?$/.exec(name);
  if (!m) return null;
  const tier = { undefined: 0, " Plus": 1, " Pro": 2, " Pro Max": 3 }[m[2]];
  return [Number(m[1]), tier];
}

function runtimeVersion(runtimeId) {
  const m = /iOS-(\d+)-(\d+)/.exec(runtimeId);
  return m ? [Number(m[1]), Number(m[2])] : [0, 0];
}

/**
 * Pick the device to provision from `simctl list devices available -j`.
 *  - deviceName mode: exact-name match; prefer the SDK-major runtime, then
 *    the newest runtime (deterministic tiebreak).
 *  - newest-iphone mode: the shard lane's documented pick — SDK-major match
 *    first, then runtime version, model number, tier.
 * Returns { udid, name, runtime } or null (absent — caller creates).
 */
export function pickDevice(devicesJson, { deviceName = null, sdkMajor = 0 }) {
  const candidates = [];
  for (const [runtime, devs] of Object.entries(devicesJson.devices ?? {})) {
    if (!runtime.includes("iOS")) continue;
    const ver = runtimeVersion(runtime);
    for (const d of devs) {
      if (!d.isAvailable) continue;
      if (deviceName !== null) {
        if (d.name === deviceName) {
          candidates.push({ key: [ver[0] === sdkMajor ? 1 : 0, ...ver], udid: d.udid, name: d.name, runtime });
        }
        continue;
      }
      const rank = iphoneRank(d.name);
      if (!rank) continue;
      candidates.push({ key: [ver[0] === sdkMajor ? 1 : 0, ...ver, ...rank], udid: d.udid, name: d.name, runtime });
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    for (let i = 0; i < Math.max(a.key.length, b.key.length); i++) {
      const d = (b.key[i] ?? 0) - (a.key[i] ?? 0);
      if (d !== 0) return d;
    }
    return a.udid < b.udid ? -1 : 1; // total order — two identical sims tie-break on udid
  });
  const best = candidates[0];
  return { udid: best.udid, name: best.name, runtime: best.runtime };
}

/** Resolve a device-type identifier for `simctl create` from its name. */
export function pickDeviceType(deviceTypesJson, deviceName) {
  const t = (deviceTypesJson.devicetypes ?? []).find((d) => d.name === deviceName);
  return t ? t.identifier : null;
}

/** Newest AVAILABLE iOS runtime, preferring an SDK-major match. */
export function pickRuntime(runtimesJson, sdkMajor = 0) {
  const runtimes = (runtimesJson.runtimes ?? [])
    .filter((r) => r.isAvailable && /iOS/.test(r.identifier))
    .map((r) => ({ id: r.identifier, ver: runtimeVersion(r.identifier) }))
    .sort((a, b) => {
      const am = a.ver[0] === sdkMajor ? 1 : 0;
      const bm = b.ver[0] === sdkMajor ? 1 : 0;
      if (am !== bm) return bm - am;
      return b.ver[0] - a.ver[0] || b.ver[1] - a.ver[1];
    });
  return runtimes[0]?.id ?? null;
}

/** Default exec: spawnSync with a bounded timeout, never throws. */
export function realExec(cmd, args, { timeoutSeconds }) {
  const res = spawnSync(cmd, args, {
    encoding: "utf8",
    timeout: timeoutSeconds * 1000,
    killSignal: "SIGKILL",
  });
  return {
    stdout: res.stdout ?? "",
    stderr: res.stderr ?? "",
    code: res.status ?? -1,
    timedOut: res.error?.code === "ETIMEDOUT",
  };
}

/**
 * The full provisioning state machine. `exec` is injected for tests.
 * Returns { udid, name, runtime, attempts } on success; throws
 * ProvisionError (with .reason and .attempts) after the bounded ladder.
 */
export class ProvisionError extends Error {
  constructor(reason, attempts) {
    super(`simulator provisioning failed after ${attempts.length} attempt(s): ${reason}`);
    this.reason = reason;
    this.attempts = attempts;
  }
}

export function applyKeyboardPrefs({ udid, exec = realExec, log = () => {} }) {
  const preferences = Object.entries(KEYBOARD_PREFS);
  const run = (args) => {
    const res = exec("xcrun", ["simctl", "spawn", udid, "defaults", ...args], { timeoutSeconds: 60 });
    log(`$ xcrun simctl spawn ${udid} defaults ${args.join(" ")}\n  → exit ${res.code}${res.timedOut ? " (TIMED OUT)" : ""}`);
    const output = `${res.stdout ?? ""}\n${res.stderr ?? ""}`.trim();
    if (output) log(output.split("\n").map((line) => `  ${line}`).join("\n"));
    return res;
  };

  for (const [key, enabled] of preferences) {
    const res = run(["write", "com.apple.Preferences", key, "-bool", enabled ? "YES" : "NO"]);
    if (res.code !== 0) {
      const detail = String(res.stderr ?? "").trim();
      throw new ProvisionError(
        `keyboard-prefs: ${key} wrote exit ${res.code}${res.timedOut ? " (TIMED OUT)" : ""}${detail ? `: ${detail}` : ""}`,
        [],
      );
    }
  }

  for (const [key, enabled] of preferences) {
    const res = run(["read", "com.apple.Preferences", key]);
    const expected = enabled ? "1" : "0";
    const value = String(res.stdout ?? "").trim();
    if (res.code !== 0) {
      const detail = String(res.stderr ?? "").trim();
      throw new ProvisionError(
        `keyboard-prefs: ${key} read exit ${res.code}${res.timedOut ? " (TIMED OUT)" : ""}${detail ? `: ${detail}` : ""}`,
        [],
      );
    }
    if (value !== expected) {
      throw new ProvisionError(`keyboard-prefs: ${key} read ${JSON.stringify(value)} (expected ${expected})`, []);
    }
  }

  return { ...KEYBOARD_PREFS };
}

export async function provisionSimulator({
  deviceName = null,
  pick = null,
  sdkMajor = 0,
  exec = realExec,
  log = () => {},
}) {
  const simctl = (args, timeoutSeconds = SIMCTL_ADMIN_TIMEOUT_S) => {
    const res = exec("xcrun", ["simctl", ...args], { timeoutSeconds });
    log(`$ xcrun simctl ${args.join(" ")}\n  → exit ${res.code}${res.timedOut ? " (TIMED OUT)" : ""}`);
    const trimmed = `${res.stdout}\n${res.stderr}`.trim();
    if (trimmed) log(trimmed.split("\n").map((l) => `  ${l}`).join("\n"));
    return res;
  };

  const listDevices = () => {
    const res = simctl(["list", "devices", "available", "-j"]);
    try {
      return JSON.parse(res.stdout);
    } catch {
      return { devices: {} };
    }
  };

  const stateOf = (udid) => {
    const res = exec("xcrun", ["simctl", "list", "devices", "-j"], { timeoutSeconds: SIMCTL_ADMIN_TIMEOUT_S });
    try {
      for (const devs of Object.values(JSON.parse(res.stdout).devices ?? {})) {
        const hit = devs.find((d) => d.udid === udid);
        if (hit) return hit.state ?? "unknown";
      }
    } catch {
      /* fall through */
    }
    return "unknown";
  };

  const bootAttempt = (udid) => {
    // bootstatus -b boots the device if needed and blocks until the boot
    // (including data migration) finishes — the supported readiness check.
    const res = simctl(["bootstatus", udid, "-b"], BOOT_STATUS_TIMEOUT_S);
    const problem = detectBootProblem({
      output: `${res.stdout}\n${res.stderr}`,
      exitCode: res.code,
      timedOut: res.timedOut === true,
      listedState: stateOf(udid),
    });
    return problem;
  };

  const createDevice = () => {
    const name = deviceName ?? "iPhone 16";
    const typesRes = simctl(["list", "devicetypes", "-j"]);
    const runtimesRes = simctl(["list", "runtimes", "-j"]);
    let deviceType = null;
    let runtime = null;
    try {
      deviceType = pickDeviceType(JSON.parse(typesRes.stdout), name);
      runtime = pickRuntime(JSON.parse(runtimesRes.stdout), sdkMajor);
    } catch {
      /* handled below */
    }
    if (!deviceType || !runtime) {
      throw new ProvisionError(`cannot re-create '${name}': deviceType=${deviceType} runtime=${runtime}`, attempts);
    }
    const createRes = simctl(["create", `${name} (e2e)`, deviceType, runtime]);
    if (createRes.code !== 0) throw new ProvisionError(`simctl create failed (exit ${createRes.code})`, attempts);
    return { udid: createRes.stdout.trim(), name: `${name} (e2e)`, runtime };
  };

  const attempts = [];
  let device = pickDevice(listDevices(), { deviceName, sdkMajor });
  if (!device) {
    log(`no available simulator matches ${deviceName ?? pick} — creating one`);
    device = createDevice();
  }
  log(`selected simulator: ${device.name} (${device.runtime}) ${device.udid}`);

  // Attempt 1: boot as selected.
  let problem = bootAttempt(device.udid);
  attempts.push({ stage: "boot", udid: device.udid, problem });
  if (!problem) return { ...device, attempts };

  // Attempt 2: shutdown → erase → boot (content reset).
  log(`::warning title=Simulator boot unhealthy (${problem})::recovery 1/2 — erase and re-boot ${device.udid}`);
  simctl(["shutdown", device.udid]);
  simctl(["erase", device.udid]);
  problem = bootAttempt(device.udid);
  attempts.push({ stage: "erase+boot", udid: device.udid, problem });
  if (!problem) return { ...device, attempts };

  // Attempt 3: shutdown → delete → re-create from the intended device type +
  // runtime → boot (identity reset).
  log(`::warning title=Simulator still unhealthy (${problem})::recovery 2/2 — delete and re-create from the intended runtime/device type`);
  simctl(["shutdown", device.udid]);
  simctl(["delete", device.udid]);
  device = createDevice();
  log(`re-created simulator: ${device.name} (${device.runtime}) ${device.udid}`);
  problem = bootAttempt(device.udid);
  attempts.push({ stage: "recreate+boot", udid: device.udid, problem });
  if (!problem) return { ...device, attempts };

  throw new ProvisionError(problem, attempts);
}

/** Post-boot metadata for the evidence artifact (never fails the lane). */
export function collectDeviceInfo({ device, exec = realExec, lane = null, a11y = false }) {
  const tryExec = (args) => {
    const res = exec("xcrun", ["simctl", ...args], { timeoutSeconds: 60 });
    return res.code === 0 ? res.stdout.trim() : null;
  };
  const locale = tryExec(["spawn", device.udid, "defaults", "read", "-g", "AppleLocale"]);
  return {
    platform: "ios",
    lane,
    formFactor: /ipad/i.test(device.name) ? "tablet" : "phone",
    deviceName: device.name,
    runtime: device.runtime,
    osVersion: (/iOS-(\d+)-(\d+)/.exec(device.runtime) ?? [null, "?", "?"]).slice(1).join("."),
    udid: device.udid,
    locale: locale ?? "unknown",
    a11y,
    contentSize: null, // recorded by the a11y step after it applies + verifies
    provisionAttempts: undefined, // filled by the CLI
  };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const arg = (name, dflt = null) => {
    const i = process.argv.indexOf(`--${name}`);
    return i >= 0 ? process.argv[i + 1] : dflt;
  };
  const deviceName = arg("device-name");
  const pick = arg("pick");
  if (!deviceName && pick !== "newest-iphone") {
    console.error("::error title=boot-ios-simulator::pass --device-name '<simctl name>' or --pick newest-iphone.");
    process.exit(2);
  }
  const sdkMajor = Number(arg("sdk-major", "0")) || 0;
  const githubEnv = arg("github-env", process.env.GITHUB_ENV ?? null);
  const deviceInfoOut = arg("device-info-out");
  const logOut = arg("log-out");
  const laneResultOut = arg("lane-result-out");
  const lane = arg("lane", deviceName ?? "ios");
  const a11y = arg("a11y", "false") === "true";

  const log = (line) => {
    console.error(line);
    if (logOut) appendFileSync(logOut, `${line}\n`);
  };

  try {
    const device = await provisionSimulator({ deviceName, pick, sdkMajor, log });
    applyKeyboardPrefs({ udid: device.udid, log });
    log(`keyboard prefs applied and verified: ${Object.keys(KEYBOARD_PREFS).join(", ")}`);
    const info = collectDeviceInfo({ device, lane, a11y });
    info.keyboard = KEYBOARD_PREFS;
    info.provisionAttempts = device.attempts;
    if (deviceInfoOut) writeFileSync(deviceInfoOut, `${JSON.stringify(info, null, 2)}\n`);
    if (githubEnv) {
      appendFileSync(
        githubEnv,
        [
          `SIM_UDID=${device.udid}`,
          `SIM_NAME=${device.name}`,
          `SIM_RUNTIME=${device.runtime}`,
          "",
        ].join("\n"),
      );
    }
    log(`simulator healthy: ${device.name} (${device.runtime}) ${device.udid} — boot confirmed by bootstatus`);
  } catch (err) {
    const reason = err instanceof ProvisionError ? err.reason : String(err.message ?? err);
    const attempts = err instanceof ProvisionError ? err.attempts : [];
    if (laneResultOut) {
      writeFileSync(
        laneResultOut,
        `${JSON.stringify(
          {
            lane,
            platform: "ios",
            ok: false,
            failureClasses: ["infra_failure"],
            reason: `simulator provisioning failed: ${reason}`,
            provisionAttempts: attempts,
            counts: { planned: null, executed: 0, passed: 0, failed: 0, notExecuted: null, missing: null },
          },
          null,
          2,
        )}\n`,
      );
    }
    console.error(
      `::error title=Simulator provisioning failed (infra_failure)::${reason} — bounded recovery (erase → re-create) exhausted. No test executed; this is an infrastructure failure, not a product verdict.`,
    );
    process.exit(EXIT_INFRA);
  }
}
