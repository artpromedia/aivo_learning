import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../install-android-system-image.sh", import.meta.url));

function runInstall(context, failures, apiLevel = "36", licenseFailure = false) {
  const root = mkdtempSync(join(tmpdir(), "android-sdk-test-"));
  context.after(() => rmSync(root, { recursive: true, force: true }));
  const bin = join(root, "cmdline-tools", "latest", "bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(root, "installed-sdk-marker"), "preserve");
  writeFileSync(join(bin, "sdkmanager"), `#!/usr/bin/env bash
set -eu
printf '%s\\n' "$*" >> "$ANDROID_HOME/calls"
if [[ "$*" == *--licenses* ]]; then
  exit "$LICENSE_FAILURE"
fi
count=0
if [[ -f "$ANDROID_HOME/attempts" ]]; then count=$(< "$ANDROID_HOME/attempts"); fi
count=$((count + 1))
echo "$count" > "$ANDROID_HOME/attempts"
if [[ -e "$ANDROID_HOME/.temp/corrupt.zip" ]]; then exit 9; fi
if [[ "$count" -le "$FAILURES" ]]; then
  mkdir -p "$ANDROID_HOME/.temp"
  touch "$ANDROID_HOME/.temp/corrupt.zip"
  echo 'Error on ZipFile unknown archive' >&2
  exit 1
fi
`, { mode: 0o755 });
  const result = spawnSync("bash", [script, apiLevel], {
    encoding: "utf8",
    env: { ...process.env, ANDROID_HOME: root, FAILURES: String(failures), LICENSE_FAILURE: licenseFailure ? "1" : "0" },
  });
  assert.equal(readFileSync(join(root, "installed-sdk-marker"), "utf8"), "preserve");
  return { ...result, root };
}

test("installs the requested image once when the download succeeds", (context) => {
  const result = runInstall(context, 0, "30");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(join(result.root, "attempts"), "utf8").trim(), "1");
  assert.match(readFileSync(join(result.root, "calls"), "utf8"), /--install system-images;android-30;google_apis;x86_64 --channel=0/);
});

test("clears corrupt temporary downloads and recovers on the third attempt", (context) => {
  const result = runInstall(context, 2);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(join(result.root, "attempts"), "utf8").trim(), "3");
  assert.equal(existsSync(join(result.root, ".temp")), false);
});

test("fails after three unsuccessful installs", (context) => {
  const result = runInstall(context, 3);
  assert.equal(result.status, 1);
  assert.equal(readFileSync(join(result.root, "attempts"), "utf8").trim(), "3");
  assert.match(result.stdout, /::error::Android system image installation failed after 3 attempts/);
});

test("does not install if license acceptance fails", (context) => {
  const result = runInstall(context, 0, "36", true);
  assert.equal(result.status, 1);
  assert.equal(existsSync(join(result.root, "attempts")), false);
});

test("rejects invalid API levels before invoking sdkmanager", (context) => {
  const result = runInstall(context, 0, "invalid");
  assert.equal(result.status, 1);
  assert.equal(existsSync(join(result.root, "calls")), false);
});