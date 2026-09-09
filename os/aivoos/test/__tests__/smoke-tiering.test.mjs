/**
 * Self-test for the AivoOS smoke gate's TIERING truth (audit F12), driven
 * through a stubbed `adb` so the decision logic is exercised without a
 * device: ship tier requires the INSTRUMENTED lock-task suite green on BOTH
 * halves (engage LOCKED, release to NONE after task end); a skipped or
 * half-passed suite tops out at bring-up; and the structured JSON report
 * carries the same verdict as the exit code, step by step.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SMOKE = path.join(HERE, "..", "smoke.sh");

/**
 * Build a fake `adb` that answers the exact queries smoke.sh makes. The
 * lock-task read is stateful: before force-stop it answers `engaged`, after
 * it answers `released` (a marker file flips on `am force-stop`).
 */
function fakeAdb(dir, { engaged, released, enforce = "Enforcing", marker = "1" }) {
  const stopMarker = path.join(dir, "stopped.marker");
  const script = `#!/usr/bin/env bash
# Fake adb for smoke.sh self-tests. Answers only what the gate asks.
args="$*"
case "$args" in
  *wait-for-device*) exit 0 ;;
  *"getprop sys.boot_completed"*) echo 1 ;;
  *"pm path"*) echo "package:/system/priv-app/AivoLearning.apk" ;;
  *"dumpsys package"*) echo "    versionName=9.9.9-test" ;;
  *"getprop ro.setupwizard.mode"*) echo DISABLED ;;
  *"getprop ro.aivoos.version"*) echo 1.0.0-test ;;
  *"dpm list-owners"*) echo "admin=com.aivo.mobile/com.aivo.lessonlock.LessonLockAdminReceiver" ;;
  *"getprop persist.aivoos.provisioned"*) echo "${marker}" ;;
  *getenforce*) echo "${enforce}" ;;
  *"am force-stop"*) touch "${stopMarker}" ;;
  *"dumpsys activity lockTaskMode"*)
    if [ -f "${stopMarker}" ]; then echo "lockTaskModeState=${released}"; else echo "lockTaskModeState=${engaged}"; fi ;;
  *) exit 0 ;;
esac
`;
  const adbPath = path.join(dir, "adb");
  fs.writeFileSync(adbPath, script, { mode: 0o755 });
}

function runSmoke({ instrumented, engaged = "LOCKED", released = "NONE", enforce, marker }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aivoos-smoke-"));
  fakeAdb(dir, { engaged, released, enforce, marker });
  const report = path.join(dir, "report.json");
  let code = 0;
  let output = "";
  try {
    output = execFileSync("bash", [SMOKE], {
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: `${dir}:${process.env.PATH}`,
        INSTRUMENTED: instrumented ? "1" : "0",
        SMOKE_REPORT: report,
        TARGET_VARIANT: "user",
        AIVOOS_SOURCE_SHA: "f".repeat(40),
      },
    });
  } catch (error) {
    code = error.status ?? 1;
    output = String(error.stdout ?? "");
  }
  const parsed = fs.existsSync(report) ? JSON.parse(fs.readFileSync(report, "utf8")) : null;
  fs.rmSync(dir, { recursive: true, force: true });
  return { code, output, report: parsed };
}

test("instrumented engage LOCKED + release NONE is the ONLY ship-green shape", () => {
  const run = runSmoke({ instrumented: true });
  assert.equal(run.code, 0, run.output);
  assert.equal(run.report.tier, "ship");
  assert.equal(run.report.lockTask, "locked");
  assert.equal(run.report.lockTaskRelease, "none");
  assert.equal(run.report.sourceSha, "f".repeat(40), "identity binding recorded verbatim");
  const step = (id) => run.report.steps.find((s) => s.id === id)?.result;
  assert.equal(step("lock_task_engaged"), "passed");
  assert.equal(step("lock_task_released"), "passed");
});

test("INSTRUMENTED=0 can no longer reach ship tier, however green the static checks are (F12)", () => {
  const run = runSmoke({ instrumented: false });
  assert.equal(run.code, 2, run.output);
  assert.equal(run.report.tier, "bring-up");
  assert.equal(run.report.lockTask, "not-run");
  const step = (id) => run.report.steps.find((s) => s.id === id)?.result;
  assert.equal(step("lock_task_engaged"), "skipped");
  assert.equal(step("lock_task_released"), "skipped");
});

test("an image that engages but cannot RELEASE is bring-up, never ship", () => {
  const run = runSmoke({ instrumented: true, released: "LOCKED" });
  assert.equal(run.code, 2, run.output);
  assert.equal(run.report.tier, "bring-up");
  assert.equal(run.report.lockTaskRelease, "locked");
  assert.equal(run.report.steps.find((s) => s.id === "lock_task_released")?.result, "failed");
});

test("PINNED is never presented as locked", () => {
  const run = runSmoke({ instrumented: true, engaged: "PINNED" });
  assert.equal(run.code, 2, run.output);
  assert.equal(run.report.lockTask, "pinned");
  assert.equal(run.report.steps.find((s) => s.id === "lock_task_engaged")?.result, "failed");
});

test("a permissive user build is a HARD fail with a failed report", () => {
  const run = runSmoke({ instrumented: true, enforce: "Permissive" });
  assert.equal(run.code, 1);
  assert.equal(run.report.outcome, "fail");
  assert.equal(run.report.tier, "failed");
});
