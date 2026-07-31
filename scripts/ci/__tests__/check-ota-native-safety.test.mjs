// =============================================================================
// check-ota-native-safety.test.mjs
// -----------------------------------------------------------------------------
// Unit tests (node:test) for scripts/ci/check-ota-native-safety.mjs — the
// blocking PRE-publish OTA gate in .github/workflows/mobile.yml.
//
// Pure-function fixtures prove: fingerprint policy always passes (with the
// stale-binary isolation note), non-fingerprint policies fail on native-
// affecting changes without the matching bump, dependency-section-only
// package.json semantics, path classification, and the unconditional failure
// on an unparsable app.json. A scratch-git smoke test proves the CLI wiring
// (arg parsing, git diff/show, exit codes) end to end.
//
// Run: node --test scripts/ci/__tests__/check-ota-native-safety.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  classifyPath,
  dependencySectionsChanged,
  evaluateOtaSafety,
} from "../check-ota-native-safety.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const GATE = resolve(__dirname, "..", "check-ota-native-safety.mjs");

const appJson = (runtimeVersion, version = "1.0.0") =>
  JSON.stringify({ expo: { name: "AIVO Learning", version, runtimeVersion } });

const FINGERPRINT = { policy: "fingerprint" };
const APPVERSION = { policy: "appVersion" };

// ----------------------------------------------------------------------------- path classification

test("classifyPath: native-affecting paths and OTA-safe paths", () => {
  assert.equal(classifyPath("apps/mobile/package.json"), "package-json");
  for (const p of [
    "apps/mobile/package-lock.json",
    "apps/mobile/app.json",
    "apps/mobile/app.config.js",
    "apps/mobile/app.config.ts",
    "apps/mobile/eas.json",
    "apps/mobile/plugins/withLessonLock.js",
    "apps/mobile/modules/lesson-lock/android/src/main/java/com/aivo/lessonlock/LessonLockModule.kt",
    "apps/mobile/patches/some-native-dep+1.0.0.patch",
    "apps/mobile/android/build.gradle",
    "apps/mobile/ios/Podfile",
  ]) {
    assert.equal(classifyPath(p), "native", p);
  }
  for (const p of [
    "apps/mobile/src/App.tsx",
    "apps/web/src/lib/api.ts",
    "apps/mobile/assets/icon.png",
    "packages/design-tokens/src/index.ts",
    "package.json", // root, not the mobile one
  ]) {
    assert.equal(classifyPath(p), null, p);
  }
});

// ----------------------------------------------------------------------------- dependency sections

test("dependencySectionsChanged: scripts-only edits are OTA-safe; dep edits are not; unreadable is fail-closed", () => {
  const base = JSON.stringify({ scripts: { test: "jest" }, dependencies: { expo: "~52.0.0" } });
  const scriptsOnly = JSON.stringify({ scripts: { test: "jest --ci" }, dependencies: { expo: "~52.0.0" } });
  const depBump = JSON.stringify({ scripts: { test: "jest" }, dependencies: { expo: "~53.0.0" } });
  const devDepAdd = JSON.stringify({ scripts: { test: "jest" }, dependencies: { expo: "~52.0.0" }, devDependencies: { jest: "^29" } });
  assert.equal(dependencySectionsChanged(base, scriptsOnly), false);
  assert.equal(dependencySectionsChanged(base, depBump), true);
  assert.equal(dependencySectionsChanged(base, devDepAdd), true);
  assert.equal(dependencySectionsChanged(null, depBump), true);
  assert.equal(dependencySectionsChanged("not json", base), true);
});

// ----------------------------------------------------------------------------- fingerprint policy

test("fingerprint + native-affecting changes → PASS with the withheld-from-stale-binaries note", () => {
  const r = evaluateOtaSafety({
    headAppJsonText: appJson(FINGERPRINT),
    baseAppJsonText: appJson(FINGERPRINT),
    changedFiles: ["apps/mobile/eas.json", "apps/mobile/src/foo.ts"],
  });
  assert.equal(r.ok, true);
  assert.deepEqual(r.nativeChanged, ["apps/mobile/eas.json"]);
  assert.match(r.notes.join("\n"), /WITHHELD from binaries built before the change/);
});

test("fingerprint + JS-only changes → PASS, reaches every binary", () => {
  const r = evaluateOtaSafety({
    headAppJsonText: appJson(FINGERPRINT),
    baseAppJsonText: appJson(FINGERPRINT),
    changedFiles: ["apps/mobile/src/foo.ts", "apps/web/src/lib/api.ts"],
  });
  assert.equal(r.ok, true);
  assert.equal(r.nativeChanged.length, 0);
  assert.match(r.notes.join("\n"), /reaches every installed binary/);
});

// ----------------------------------------------------------------------------- non-fingerprint policies

test("appVersion + native change WITHOUT version bump → FAIL (exit-1 path)", () => {
  const r = evaluateOtaSafety({
    headAppJsonText: appJson(APPVERSION, "1.0.0"),
    baseAppJsonText: appJson(APPVERSION, "1.0.0"),
    changedFiles: ["apps/mobile/package-lock.json"],
  });
  assert.equal(r.ok, false);
  assert.match(r.failures.join("\n"), /NOT "fingerprint"/);
  assert.match(r.failures.join("\n"), /without a version bump/);
});

test("appVersion + native change WITH version bump → PASS", () => {
  const r = evaluateOtaSafety({
    headAppJsonText: appJson(APPVERSION, "1.1.0"),
    baseAppJsonText: appJson(APPVERSION, "1.0.0"),
    changedFiles: ["apps/mobile/package-lock.json", "apps/mobile/app.json"],
  });
  assert.equal(r.ok, true);
  assert.match(r.notes.join("\n"), /expo\.version \(appVersion policy\) was bumped/);
});

test("appVersion + no native changes → PASS", () => {
  const r = evaluateOtaSafety({
    headAppJsonText: appJson(APPVERSION),
    baseAppJsonText: appJson(APPVERSION),
    changedFiles: ["apps/mobile/src/foo.ts"],
  });
  assert.equal(r.ok, true);
});

test("appVersion + package.json scripts-only change → OTA-safe, PASS", () => {
  const basePkg = JSON.stringify({ scripts: { a: "1" }, dependencies: { expo: "~52.0.0" } });
  const headPkg = JSON.stringify({ scripts: { a: "2" }, dependencies: { expo: "~52.0.0" } });
  const r = evaluateOtaSafety({
    headAppJsonText: appJson(APPVERSION),
    baseAppJsonText: appJson(APPVERSION),
    changedFiles: ["apps/mobile/package.json"],
    basePackageJsonText: basePkg,
    headPackageJsonText: headPkg,
  });
  assert.equal(r.ok, true);
  assert.equal(r.nativeChanged.length, 0);
});

test("appVersion + package.json dependency change without bump → FAIL", () => {
  const basePkg = JSON.stringify({ dependencies: { expo: "~52.0.0" } });
  const headPkg = JSON.stringify({ dependencies: { expo: "~53.0.0" } });
  const r = evaluateOtaSafety({
    headAppJsonText: appJson(APPVERSION, "1.0.0"),
    baseAppJsonText: appJson(APPVERSION, "1.0.0"),
    changedFiles: ["apps/mobile/package.json"],
    basePackageJsonText: basePkg,
    headPackageJsonText: headPkg,
  });
  assert.equal(r.ok, false);
  assert.match(r.nativeChanged.join(","), /dependency sections changed/);
});

test("pinned-string runtimeVersion: unchanged → FAIL on native change; changed → PASS", () => {
  const fail = evaluateOtaSafety({
    headAppJsonText: appJson("1.0.0"),
    baseAppJsonText: appJson("1.0.0"),
    changedFiles: ["apps/mobile/eas.json"],
  });
  assert.equal(fail.ok, false);
  const pass = evaluateOtaSafety({
    headAppJsonText: appJson("2.0.0"),
    baseAppJsonText: appJson("1.0.0"),
    changedFiles: ["apps/mobile/eas.json"],
  });
  assert.equal(pass.ok, true);
});

test("non-fingerprint + native change with an UNREADABLE base app.json → FAIL (cannot prove a bump)", () => {
  const missingBase = evaluateOtaSafety({
    headAppJsonText: appJson(APPVERSION),
    baseAppJsonText: null,
    changedFiles: ["apps/mobile/eas.json"],
  });
  assert.equal(missingBase.ok, false);
  const badBase = evaluateOtaSafety({
    headAppJsonText: appJson(APPVERSION),
    baseAppJsonText: "{ not json",
    changedFiles: ["apps/mobile/eas.json"],
  });
  assert.equal(badBase.ok, false);
});

// ----------------------------------------------------------------------------- unparsable app.json

test("unparsable head app.json → ALWAYS FAIL, even with zero changed files", () => {
  const r = evaluateOtaSafety({
    headAppJsonText: "{ definitely not json",
    baseAppJsonText: appJson(FINGERPRINT),
    changedFiles: [],
  });
  assert.equal(r.ok, false);
  assert.match(r.failures.join("\n"), /failed to parse/);
});

// ----------------------------------------------------------------------------- CLI smoke (scratch git repo)

function sh(cwd, cmd, args) {
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, `${cmd} ${args.join(" ")} failed: ${r.stderr}`);
  return r.stdout.trim();
}

test("CLI: exit 1 under appVersion without a bump; exit 0 once app.json declares fingerprint", () => {
  const repo = mkdtempSync(join(tmpdir(), "ota-gate-"));
  try {
    sh(repo, "git", ["init", "-q"]);
    sh(repo, "git", ["config", "user.email", "ci@test"]);
    sh(repo, "git", ["config", "user.name", "ci"]);
    mkdirSync(join(repo, "apps", "mobile"), { recursive: true });

    writeFileSync(join(repo, "apps/mobile/app.json"), appJson(APPVERSION, "1.0.0"));
    writeFileSync(join(repo, "apps/mobile/eas.json"), JSON.stringify({ cli: { version: 1 } }));
    sh(repo, "git", ["add", "-A"]);
    sh(repo, "git", ["commit", "-qm", "c1"]);
    const c1 = sh(repo, "git", ["rev-parse", "HEAD"]);

    writeFileSync(join(repo, "apps/mobile/eas.json"), JSON.stringify({ cli: { version: 2 } }));
    sh(repo, "git", ["add", "-A"]);
    sh(repo, "git", ["commit", "-qm", "c2 native change, no bump"]);
    const c2 = sh(repo, "git", ["rev-parse", "HEAD"]);

    const blocked = spawnSync(
      process.execPath,
      [GATE, "--base", c1, "--head", c2, "--repo", repo],
      { encoding: "utf8" },
    );
    assert.equal(blocked.status, 1, `expected exit 1, got ${blocked.status}: ${blocked.stdout}${blocked.stderr}`);
    assert.match(blocked.stderr, /NOT "fingerprint"/);

    writeFileSync(join(repo, "apps/mobile/app.json"), appJson(FINGERPRINT, "1.0.0"));
    sh(repo, "git", ["add", "-A"]);
    sh(repo, "git", ["commit", "-qm", "c3 adopt fingerprint"]);
    const c3 = sh(repo, "git", ["rev-parse", "HEAD"]);

    const passed = spawnSync(
      process.execPath,
      [GATE, "--base", c2, "--head", c3, "--repo", repo],
      { encoding: "utf8" },
    );
    assert.equal(passed.status, 0, `expected exit 0, got ${passed.status}: ${passed.stdout}${passed.stderr}`);
    assert.match(passed.stdout, /PASS/);

    // Branch-create push (all-zeros base) falls back to head^.
    const zeros = spawnSync(
      process.execPath,
      [GATE, "--base", "0".repeat(40), "--head", c3, "--repo", repo],
      { encoding: "utf8" },
    );
    assert.equal(zeros.status, 0, `expected exit 0, got ${zeros.status}: ${zeros.stdout}${zeros.stderr}`);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});
