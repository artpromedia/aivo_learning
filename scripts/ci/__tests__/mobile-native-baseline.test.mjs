// Unit tests for scripts/ci/mobile-native-baseline.mjs — the store-release
// carry-forward decision (native fingerprints vs the newest store release).
// Run: node --test scripts/ci/__tests__/mobile-native-baseline.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CARRY_FORWARD,
  baselineProblems,
  carryForwardEvidence,
  carryForwardProblems,
  changedPlatforms,
  decide,
  easProfileEnv,
  resolveFingerprints,
  sha256,
} from "../mobile-native-baseline.mjs";

const SCRIPT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "mobile-native-baseline.mjs");
const BASE_SHA = "da59c1dd3a86a269c873847bf8a60edddac41799";
const CANDIDATE = "731d85f5428be05ab45bc198aa118cd0d30fafab";
const FP = { ios: "081a4f74b8382c9bdf923beb049396205f0d04e6", android: "c6b0758113715f09643a47d77446f1b54d6f6eb8" };

function storeBuild(overrides = {}) {
  return {
    track: "production",
    version: "1.0.0",
    profile: "production",
    generatedAt: "2026-09-28T12:00:00.000Z",
    gitSha: BASE_SHA,
    treeSha: "725fd2e1915071ba2fa61996ae3e60106d0348e7",
    iosBundleId: "com.aivo.app",
    androidPackage: "com.aivo.app",
    submitMode: "exact-id",
    usedLatestFlag: false,
    builds: [
      { platform: "ios", buildId: "ios-build-1", status: "FINISHED", runtimeVersion: FP.ios, gitCommitHash: BASE_SHA },
      { platform: "android", buildId: "android-build-1", status: "FINISHED", runtimeVersion: FP.android, gitCommitHash: BASE_SHA },
    ],
    iosSubmissionId: "0f682cbf-2f29-4c5e-9f5b-fdf8fb825790",
    androidSubmissionId: "e11fb507-9ba1-4f50-9ab1-5d749ffdbb27",
    submissions: [
      { platform: "ios", id: "0f682cbf-2f29-4c5e-9f5b-fdf8fb825790", status: "FINISHED" },
      { platform: "android", id: "e11fb507-9ba1-4f50-9ab1-5d749ffdbb27", status: "FINISHED" },
    ],
    result: "PASS",
    problems: [],
    ...overrides,
  };
}
const bytesOf = (doc) => Buffer.from(`${JSON.stringify(doc, null, 2)}\n`);

test("a PASS production exact-id store build is a usable baseline", () => {
  assert.deepEqual(baselineProblems(storeBuild()), []);
});

test("baselines that do not prove shipped binaries are refused", () => {
  const cases = [
    [{ result: "FAIL" }, /result/],
    [{ track: "internal" }, /track/],
    [{ profile: "preview" }, /profile/],
    [{ submitMode: "latest" }, /exact build id/],
    [{ usedLatestFlag: true }, /exact build id/],
    [{ gitSha: "HEAD" }, /gitSha/],
    [{ iosSubmissionId: "" }, /ios submission/],
    [{ submissions: [{ platform: "ios", id: "0f682cbf-2f29-4c5e-9f5b-fdf8fb825790", status: "IN_PROGRESS" }] }, /FINISHED/],
    [{ builds: [{ platform: "ios", buildId: "b", runtimeVersion: "1.0.0" }] }, /runtimeVersion "1.0.0" is not a native fingerprint|no android build/],
    [{ releaseMode: "carry-forward" }, /nativeBaseline is missing/],
    [{ releaseMode: "mystery" }, /unknown/],
  ];
  for (const [o, re] of cases) assert.ok(baselineProblems(storeBuild(o)).some((p) => re.test(p)), `${JSON.stringify(o)} → ${baselineProblems(storeBuild(o))}`);
  assert.deepEqual(baselineProblems(null), ["baseline evidence is not a JSON object"]);
});

test("same native fingerprints on both platforms → carry-forward (no store release)", () => {
  const baseline = storeBuild();
  const d = decide({ candidateSha: CANDIDATE, fingerprints: { ...FP }, baseline, baselineBytes: bytesOf(baseline), baselineRunId: "36711489703" });
  assert.equal(d.mode, CARRY_FORWARD, d.reasons.join("; "));
  assert.deepEqual(d.changed, []);
});

test("a changed fingerprint on either platform → build (store release required)", () => {
  const baseline = storeBuild();
  for (const p of ["ios", "android"]) {
    const fingerprints = { ...FP, [p]: "f".repeat(40) };
    const d = decide({ candidateSha: CANDIDATE, fingerprints, baseline, baselineBytes: bytesOf(baseline), baselineRunId: "36711489703" });
    assert.equal(d.mode, "build");
    assert.deepEqual(d.changed, [p]);
    assert.ok(d.reasons.some((r) => r.startsWith(`${p} native fingerprint`)));
  }
});

test("missing or unusable baseline, or unresolved fingerprints, fail closed to build", () => {
  const baseline = storeBuild();
  const ok = { candidateSha: CANDIDATE, fingerprints: { ...FP }, baseline, baselineBytes: bytesOf(baseline), baselineRunId: "36711489703" };
  assert.equal(decide({ ...ok, baseline: null }).mode, "build");
  assert.equal(decide({ ...ok, baseline: storeBuild({ result: "FAIL" }) }).mode, "build");
  assert.equal(decide({ ...ok, baselineRunId: null }).mode, "build");
  assert.equal(decide({ ...ok, baselineBytes: null }).mode, "build");
  assert.equal(decide({ ...ok, candidateSha: "731d85f" }).mode, "build");
  assert.equal(decide({ ...ok, fingerprints: { ios: null, android: null } }).mode, "build");
  assert.equal(decide({ ...ok, fingerprints: { ios: "1.0.0", android: "1.0.0" } }).mode, "build", "a non-fingerprint runtimeVersion never matches");
  assert.deepEqual(changedPlatforms({ ios: FP.ios.toUpperCase(), android: FP.android }, baseline), ["ios"]);
});

test("carry-forward evidence: the candidate's gitSha, the store build's exact ids, auditable provenance", () => {
  const baseline = storeBuild();
  const baselineBytes = bytesOf(baseline);
  const ev = carryForwardEvidence({ candidateSha: CANDIDATE, treeSha: "a".repeat(40), fingerprints: { ...FP }, baseline, baselineBytes, baselineRunId: "36711489703", now: new Date("2026-09-30T00:00:00Z") });
  assert.equal(ev.gitSha, CANDIDATE);
  assert.equal(ev.releaseMode, CARRY_FORWARD);
  assert.equal(ev.result, "PASS");
  assert.equal(ev.track, "production");
  assert.equal(ev.profile, "production");
  assert.equal(ev.submitMode, "exact-id");
  assert.equal(ev.usedLatestFlag, false);
  assert.equal(ev.generatedAt, "2026-09-30T00:00:00.000Z");
  assert.deepEqual(ev.builds, baseline.builds);
  assert.equal(ev.iosSubmissionId, baseline.iosSubmissionId);
  assert.deepEqual(ev.nativeFingerprints, FP);
  assert.deepEqual(ev.nativeBaseline, { gitSha: BASE_SHA, runId: "36711489703", evidenceSha256: sha256(baselineBytes), generatedAt: baseline.generatedAt });
  assert.deepEqual(ev.carriedFrom, { gitSha: BASE_SHA, runId: "36711489703", evidenceSha256: sha256(baselineBytes) });
  assert.throws(() => carryForwardEvidence({ candidateSha: CANDIDATE, fingerprints: { ...FP, ios: "e".repeat(40) }, baseline, baselineBytes, baselineRunId: "1" }), /not carry-forward/);
});

test("a carry-forward of a carry-forward still names the ROOT store build", () => {
  const root = storeBuild();
  const rootBytes = bytesOf(root);
  const first = carryForwardEvidence({ candidateSha: CANDIDATE, fingerprints: { ...FP }, baseline: root, baselineBytes: rootBytes, baselineRunId: "100" });
  const firstBytes = bytesOf(first);
  assert.deepEqual(baselineProblems(first), []);
  const next = "b".repeat(40);
  const second = carryForwardEvidence({ candidateSha: next, fingerprints: { ...FP }, baseline: first, baselineBytes: firstBytes, baselineRunId: "200" });
  assert.equal(second.nativeBaseline.runId, "100");
  assert.equal(second.nativeBaseline.evidenceSha256, sha256(rootBytes));
  assert.deepEqual(second.carriedFrom, { gitSha: CANDIDATE, runId: "200", evidenceSha256: sha256(firstBytes) });
  assert.deepEqual(carryForwardProblems(second, { rootBytes }), []);
});

test("promotion re-proof refuses tampered or foreign carry-forward evidence", () => {
  const root = storeBuild();
  const rootBytes = bytesOf(root);
  const ev = carryForwardEvidence({ candidateSha: CANDIDATE, fingerprints: { ...FP }, baseline: root, baselineBytes: rootBytes, baselineRunId: "100" });
  assert.deepEqual(carryForwardProblems(ev, { rootBytes }), []);
  const bad = (mut, re) => {
    const e = JSON.parse(JSON.stringify(ev));
    mut(e);
    assert.ok(carryForwardProblems(e, { rootBytes }).some((p) => re.test(p)), `${re} → ${carryForwardProblems(e, { rootBytes })}`);
  };
  bad((e) => (e.builds[0].buildId = "other"), /ios build other is not the root store build/);
  bad((e) => (e.nativeFingerprints.android = "0".repeat(40)), /android candidate fingerprint/);
  bad((e) => (e.androidSubmissionId = "x"), /android submission id/);
  bad((e) => (e.nativeBaseline.evidenceSha256 = "0".repeat(64)), /not the store build it claims/);
  bad((e) => (e.nativeBaseline.gitSha = "c".repeat(40)), /gitSha/);
  bad((e) => delete e.nativeBaseline, /nativeBaseline is missing/);
  bad((e) => (e.releaseMode = "build"), /not a carry-forward/);
  assert.ok(carryForwardProblems(ev, { rootBytes: Buffer.from("not json") }).length > 0);
  const tampered = bytesOf({ ...root, result: "FAIL" });
  assert.ok(carryForwardProblems(ev, { rootBytes: tampered }).some((p) => /not the store build it claims/.test(p)));
});

test("eas.json profile env resolves extends chains (child wins) and refuses cycles/unknown profiles", () => {
  const eas = { build: { production: { env: { A: "1", B: "1" } }, future: { extends: "production", env: { B: "2" } }, loop: { extends: "loop" } } };
  assert.deepEqual(easProfileEnv(eas, "future"), { A: "1", B: "2" });
  assert.throws(() => easProfileEnv(eas, "loop"), /cycle/);
  assert.throws(() => easProfileEnv(eas, "nope"), /no build profile/);
});

test("fingerprints come from the expo-updates resolver under the production profile env, validated", () => {
  const dir = mkdtempSync(join(tmpdir(), "native-fp-"));
  writeFileSync(join(dir, "eas.json"), JSON.stringify({ build: { production: { env: { EXPO_PUBLIC_FOCUS_ENABLED: "false" } } } }));
  const calls = [];
  const spawn = (cmd, args, opts) => {
    calls.push({ cmd, args, profile: opts.env.EAS_BUILD_PROFILE, focus: opts.env.EXPO_PUBLIC_FOCUS_ENABLED, cwd: opts.cwd });
    const p = args[args.indexOf("--platform") + 1];
    return { status: 0, stdout: JSON.stringify({ runtimeVersion: FP[p] }), stderr: "" };
  };
  assert.deepEqual(resolveFingerprints({ mobileDir: dir, spawn }), FP);
  assert.deepEqual(calls.map((c) => [c.cmd, c.args.join(" "), c.profile, c.focus, c.cwd]), [
    ["npx", "--no-install expo-updates runtimeversion:resolve --platform ios", "production", "false", dir],
    ["npx", "--no-install expo-updates runtimeversion:resolve --platform android", "production", "false", dir],
  ]);
  assert.throws(() => resolveFingerprints({ mobileDir: dir, spawn: () => ({ status: 0, stdout: JSON.stringify({ runtimeVersion: "1.0.0" }) }) }), /not a fingerprint/);
  assert.throws(() => resolveFingerprints({ mobileDir: dir, spawn: () => ({ status: 1, stdout: "", stderr: "boom" }) }), /exited 1/);
  rmSync(dir, { recursive: true, force: true });
});

test("CLI decide writes carry-forward evidence only when the native layer is unchanged", () => {
  const dir = mkdtempSync(join(tmpdir(), "native-cli-"));
  const baselinePath = join(dir, "baseline.json");
  writeFileSync(baselinePath, bytesOf(storeBuild()));
  const run = (fingerprints, extra = []) => {
    const fpPath = join(dir, "fp.json");
    writeFileSync(fpPath, JSON.stringify(fingerprints));
    const out = join(dir, `ev-${Math.random()}.json`);
    const r = spawnSync(process.execPath, [SCRIPT, "decide", "--candidate-sha", CANDIDATE, "--fingerprints", fpPath, "--out", out, ...extra], { encoding: "utf8" });
    return { status: r.status, decision: JSON.parse(r.stdout), evidence: existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : null };
  };
  let r = run(FP, ["--baseline", baselinePath, "--baseline-run-id", "36711489703"]);
  assert.equal(r.status, 0);
  assert.equal(r.decision.mode, CARRY_FORWARD);
  assert.equal(r.evidence.gitSha, CANDIDATE);
  r = run({ ...FP, android: "d".repeat(40) }, ["--baseline", baselinePath, "--baseline-run-id", "36711489703"]);
  assert.equal(r.decision.mode, "build");
  assert.equal(r.evidence, null);
  r = run(FP);
  assert.equal(r.decision.mode, "build", "no baseline");
  assert.equal(r.evidence, null);
  writeFileSync(baselinePath, "{not json");
  r = run(FP, ["--baseline", baselinePath, "--baseline-run-id", "1"]);
  assert.equal(r.decision.mode, "build");
  rmSync(dir, { recursive: true, force: true });
});

test("CLI verify-carry-forward exits 1 on a mismatch and 0 when re-proven", () => {
  const dir = mkdtempSync(join(tmpdir(), "native-verify-"));
  const root = storeBuild();
  const rootBytes = bytesOf(root);
  const ev = carryForwardEvidence({ candidateSha: CANDIDATE, fingerprints: { ...FP }, baseline: root, baselineBytes: rootBytes, baselineRunId: "100" });
  writeFileSync(join(dir, "root.json"), rootBytes);
  writeFileSync(join(dir, "ev.json"), JSON.stringify(ev));
  const verify = () => spawnSync(process.execPath, [SCRIPT, "verify-carry-forward", "--evidence", join(dir, "ev.json"), "--baseline", join(dir, "root.json")], { encoding: "utf8" }).status;
  assert.equal(verify(), 0);
  writeFileSync(join(dir, "ev.json"), JSON.stringify({ ...ev, iosSubmissionId: "other" }));
  assert.equal(verify(), 1);
  rmSync(dir, { recursive: true, force: true });
});

// ── workflow wiring (static): carry-forward never replaces a store build silently ──
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const wf = (f) => readFileSync(join(REPO, ".github", "workflows", f), "utf8");

test("mobile-release.yml: every build/submit step is gated on mode == build; store_build=never fails without a carry-forward", () => {
  const text = wf("mobile-release.yml");
  assert.match(text, /store_build:\n\s+description:[^\n]*\n\s+type: choice\n\s+options: \[auto, always, never\]\n\s+required: false\n\s+default: auto/);
  for (const step of ["EAS build (production profile", "EAS submit by EXACT build id", "Assert signed artifacts", "Assert submission ids + bind into evidence", "Poll submissions to store-accepted terminal state", "Preflight — effective submit config"]) {
    const at = text.indexOf(`- name: ${step}`);
    assert.ok(at > 0, step);
    const block = text.slice(at, text.indexOf("\n      - name:", at + 1));
    assert.match(block, /if: (inputs\.track == 'production' && )?steps\.native\.outputs\.mode == 'build'/, `${step} runs only when building`);
  }
  assert.match(text, /\[ "\$\{STORE_BUILD\}" = "never" \] && \[ "\$\{mode\}" != "carry-forward" \]/);
  assert.match(text, /\[ "\$\{TRACK\}" = "production" \] && \[ "\$\{STORE_BUILD\}" != "always" \]/, "only production runs may carry forward");
  assert.ok(text.indexOf("id: native") < text.indexOf("- name: EAS build"), "the decision precedes the build");
});

test("carry-forward dispatcher: exact main commits after a green exact-release Mobile E2E, store_build=never, no store credentials", () => {
  const text = wf("mobile-release-carry-forward.yml");
  assert.match(text, /workflows: \["Mobile E2E"\]/);
  assert.match(text, /github\.event\.workflow_run\.conclusion == 'success'/);
  assert.match(text, /github\.event\.workflow_run\.event == 'workflow_dispatch'/);
  assert.match(text, /\^\[0-9a-f\]\{40\}\$/);
  assert.match(text, /compare\/\$\{sha\}\.\.\.main/);
  assert.match(text, /npm ci --ignore-scripts/);
  assert.match(text, /-f release_sha="\$\{SHA\}" -f store_build=never/);
  assert.doesNotMatch(text, /EXPO_TOKEN|GOOGLE_PLAY|environment:|eas submit|eas build/);
});

test("deploy-production.yml re-proves a carry-forward against its store build's own run and evidence", () => {
  const text = wf("deploy-production.yml");
  const at = text.indexOf("- name: Re-prove a carry-forward store release");
  assert.ok(at > 0);
  const block = text.slice(at, text.indexOf("\n  # ", at));
  assert.match(block, /if: \$\{\{ inputs\.require_mobile \}\}/);
  assert.match(block, /\.github\/workflows\/mobile-release\.yml workflow_dispatch success/);
  assert.match(block, /mobile-native-baseline\.mjs verify-carry-forward/);
  assert.ok(at > text.indexOf("- name: Verify mobile evidence binding (fail closed)"));
});
