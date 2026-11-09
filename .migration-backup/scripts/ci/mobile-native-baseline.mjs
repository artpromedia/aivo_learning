#!/usr/bin/env node
// =============================================================================
// scripts/ci/mobile-native-baseline.mjs
// -----------------------------------------------------------------------------
// Store-release carry-forward: decides whether a production candidate needs a
// NEW store build, or whether the binaries already in the stores (the newest
// PASS production Mobile Release — the "store baseline") run its native layer.
//
// apps/mobile/app.json uses the `fingerprint` runtimeVersion policy: EAS
// records each build's native fingerprint as its runtimeVersion, and an OTA
// update is only served to binaries whose runtimeVersion equals the update's.
// So when the candidate's per-platform fingerprint (resolved here with the
// exact expo-updates resolver EAS uses, under the eas.json `production`
// profile env) EQUALS the store baseline's recorded runtimeVersion for BOTH
// platforms, the store binaries are native-identical to the candidate: its
// JavaScript reaches them over the air, and resubmitting to the stores adds
// review time without changing anything that runs natively.
//
// A carry-forward evidence file has the exact shape of a built release's
// mobile-release-evidence.json (every consumer — build-release-manifest,
// verify-release-manifest, candidate evidence — reads it unchanged), with
// gitSha = the candidate, the baseline's store builds/submissions, plus:
//   releaseMode: "carry-forward"
//   nativeBaseline: {gitSha, runId, evidenceSha256, generatedAt} — the Mobile
//     Release run that BUILT those binaries (chains resolve to the root build)
//   carriedFrom:    {gitSha, runId, evidenceSha256} — the evidence it read
//   nativeFingerprints: {ios, android} — the candidate's resolved fingerprints
// Anything that cannot be proven (no baseline, a malformed baseline, an
// unresolvable fingerprint, a mismatch on either platform) decides "build".
//
// CLI:
//   fingerprint --mobile-dir <dir>
//       print {"ios","android"} fingerprints (JSON)
//   decide --candidate-sha <sha> [--baseline <evidence.json> --baseline-run-id <id>]
//          [--mobile-dir <dir> | --fingerprints <json file>] [--tree-sha <sha>]
//          [--out <carry-forward evidence path>] [--decision-out <path>]
//       write {mode: "carry-forward"|"build", reasons, ...}; with --out the
//       carry-forward evidence is written when mode is carry-forward. Exit 0
//       for either decision; 1 on a usage error.
//   verify-carry-forward --evidence <file> --baseline <root build evidence file>
//       re-prove a carry-forward evidence against the root store build's
//       evidence bytes (promotion gate). Exit 1 on any problem.
//
// Unit tests: scripts/ci/__tests__/mobile-native-baseline.test.mjs
// =============================================================================

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const STORE_PLATFORMS = Object.freeze(["ios", "android"]);
export const CARRY_FORWARD = "carry-forward";
const FINGERPRINT_RE = /^[0-9a-f]{40}$/;
const SHA_RE = /^[0-9a-f]{40}$/;
const SHA256_RE = /^[0-9a-f]{64}$/;

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const nonEmpty = (v) => typeof v === "string" && v.trim() !== "";
const buildFor = (doc, platform) => (Array.isArray(doc?.builds) ? doc.builds.find((b) => b?.platform === platform) : undefined);
const submissionFor = (doc, platform) => (Array.isArray(doc?.submissions) ? doc.submissions.find((s) => s?.platform === platform) : undefined);
export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** Problems that disqualify a mobile-release-evidence document as the store baseline. */
export function baselineProblems(doc) {
  if (!isObject(doc)) return ["baseline evidence is not a JSON object"];
  const problems = [];
  if (doc.result !== "PASS") problems.push(`baseline result is ${JSON.stringify(doc.result)}, expected PASS`);
  if (doc.track !== "production") problems.push(`baseline track is ${JSON.stringify(doc.track)}, expected production`);
  if (doc.profile !== "production") problems.push(`baseline profile is ${JSON.stringify(doc.profile)}, expected production`);
  if (doc.submitMode !== "exact-id" || doc.usedLatestFlag === true) problems.push("baseline was not submitted by exact build id");
  if (!SHA_RE.test(String(doc.gitSha ?? ""))) problems.push(`baseline gitSha ${JSON.stringify(doc.gitSha)} is not a 40-hex commit`);
  for (const p of STORE_PLATFORMS) {
    const b = buildFor(doc, p);
    if (!b || !nonEmpty(b.buildId)) problems.push(`baseline has no ${p} build`);
    else if (!FINGERPRINT_RE.test(String(b.runtimeVersion ?? ""))) problems.push(`baseline ${p} build runtimeVersion ${JSON.stringify(b.runtimeVersion)} is not a native fingerprint`);
    if (!nonEmpty(doc[`${p}SubmissionId`])) problems.push(`baseline has no ${p} submission id`);
    const s = submissionFor(doc, p);
    if (!s || s.id !== doc[`${p}SubmissionId`] || String(s.status ?? "").toUpperCase() !== "FINISHED") problems.push(`baseline ${p} submission is not a FINISHED store submission`);
  }
  if (doc.releaseMode === CARRY_FORWARD) problems.push(...nativeBaselineRefProblems(doc.nativeBaseline, "baseline nativeBaseline"));
  else if (doc.releaseMode !== undefined && doc.releaseMode !== "build") problems.push(`baseline releaseMode ${JSON.stringify(doc.releaseMode)} is unknown`);
  return problems;
}

function nativeBaselineRefProblems(ref, where) {
  if (!isObject(ref)) return [`${where} is missing`];
  const problems = [];
  if (!SHA_RE.test(String(ref.gitSha ?? ""))) problems.push(`${where}.gitSha is not a 40-hex commit`);
  if (!/^[1-9][0-9]*$/.test(String(ref.runId ?? ""))) problems.push(`${where}.runId is not a workflow run id`);
  if (!SHA256_RE.test(String(ref.evidenceSha256 ?? ""))) problems.push(`${where}.evidenceSha256 is not a 64-hex sha256`);
  return problems;
}

/** {ios, android} runtimeVersions (native fingerprints) of a store-release evidence document. */
export function runtimeVersions(doc) {
  return Object.fromEntries(STORE_PLATFORMS.map((p) => [p, buildFor(doc, p)?.runtimeVersion ?? null]));
}

/** Platforms whose candidate fingerprint differs from (or cannot be matched to) the baseline. */
export function changedPlatforms(fingerprints, baseline) {
  const base = runtimeVersions(baseline);
  return STORE_PLATFORMS.filter((p) => !FINGERPRINT_RE.test(String(fingerprints?.[p] ?? "")) || fingerprints[p] !== base[p]);
}

/**
 * Decide build vs carry-forward. `baseline` is the parsed evidence (or null),
 * `baselineBytes` its exact bytes, `baselineRunId` the Mobile Release run it came from.
 */
export function decide({ candidateSha, fingerprints, baseline = null, baselineBytes = null, baselineRunId = null }) {
  const reasons = [];
  if (!SHA_RE.test(String(candidateSha ?? ""))) return { mode: "build", reasons: [`candidate ${JSON.stringify(candidateSha)} is not a 40-hex commit`] };
  if (!baseline) return { mode: "build", reasons: ["no PASS production store release exists to carry forward"], fingerprints };
  reasons.push(...baselineProblems(baseline).map((p) => `store baseline unusable: ${p}`));
  if (!/^[1-9][0-9]*$/.test(String(baselineRunId ?? ""))) reasons.push("store baseline run id is missing");
  if (!baselineBytes) reasons.push("store baseline bytes are missing");
  const changed = changedPlatforms(fingerprints, baseline);
  for (const p of changed) reasons.push(`${p} native fingerprint ${fingerprints?.[p] ?? "(unresolved)"} != store baseline runtimeVersion ${runtimeVersions(baseline)[p]}`);
  const result = { mode: reasons.length ? "build" : CARRY_FORWARD, reasons, changed, fingerprints, baselineRuntimeVersions: runtimeVersions(baseline), baselineGitSha: baseline.gitSha ?? null, baselineRunId: baselineRunId === null ? null : String(baselineRunId) };
  return result;
}

/** The carry-forward evidence for `candidateSha` (decide() must have returned carry-forward). */
export function carryForwardEvidence({ candidateSha, treeSha = null, fingerprints, baseline, baselineBytes, baselineRunId, now = new Date() }) {
  const d = decide({ candidateSha, fingerprints, baseline, baselineBytes, baselineRunId });
  if (d.mode !== CARRY_FORWARD) throw new Error(`not carry-forward: ${d.reasons.join("; ")}`);
  const carriedFrom = { gitSha: baseline.gitSha, runId: String(baselineRunId), evidenceSha256: sha256(baselineBytes) };
  const nativeBaseline =
    baseline.releaseMode === CARRY_FORWARD
      ? { ...baseline.nativeBaseline, runId: String(baseline.nativeBaseline.runId) }
      : { ...carriedFrom, generatedAt: baseline.generatedAt ?? null };
  const copy = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  return {
    track: "production",
    version: baseline.version ?? null,
    profile: "production",
    generatedAt: now.toISOString(),
    gitSha: candidateSha,
    treeSha,
    releaseMode: CARRY_FORWARD,
    nativeBaseline,
    carriedFrom,
    nativeFingerprints: { ios: fingerprints.ios, android: fingerprints.android },
    iosBundleId: baseline.iosBundleId,
    androidPackage: baseline.androidPackage,
    submitMode: "exact-id",
    usedLatestFlag: false,
    builds: copy(baseline.builds),
    iosSubmissionId: baseline.iosSubmissionId,
    androidSubmissionId: baseline.androidSubmissionId,
    submissions: copy(baseline.submissions),
    submissionDashboardUrls: copy(baseline.submissionDashboardUrls) ?? null,
    ascAppId: baseline.ascAppId ?? null,
    playTrack: baseline.playTrack ?? null,
    result: "PASS",
    problems: [],
  };
}

/**
 * Promotion-time re-proof of a carry-forward evidence against the ROOT store
 * build's evidence bytes (the run named by evidence.nativeBaseline.runId).
 */
export function carryForwardProblems(evidence, { rootBytes }) {
  if (!isObject(evidence) || evidence.releaseMode !== CARRY_FORWARD) return ["evidence is not a carry-forward store release"];
  const problems = [...nativeBaselineRefProblems(evidence.nativeBaseline, "nativeBaseline")];
  if (!rootBytes) return [...problems, "root store build evidence bytes are missing"];
  if (sha256(rootBytes) !== evidence.nativeBaseline?.evidenceSha256) problems.push("sha256(root store build evidence) != nativeBaseline.evidenceSha256 — not the store build it claims");
  let root = null;
  try {
    root = JSON.parse(Buffer.from(rootBytes).toString("utf8"));
  } catch (err) {
    return [...problems, `root store build evidence is not JSON: ${err.message}`];
  }
  if (root.releaseMode === CARRY_FORWARD) problems.push("nativeBaseline names a carry-forward, not the store build that produced the binaries");
  problems.push(...baselineProblems(root).map((p) => `root store build: ${p}`));
  if (root.gitSha !== evidence.nativeBaseline?.gitSha) problems.push(`root store build gitSha ${root.gitSha} != nativeBaseline.gitSha ${evidence.nativeBaseline?.gitSha}`);
  for (const p of STORE_PLATFORMS) {
    const rb = buildFor(root, p);
    const eb = buildFor(evidence, p);
    if (!rb || !eb || rb.buildId !== eb.buildId) problems.push(`${p} build ${eb?.buildId ?? "(none)"} is not the root store build ${rb?.buildId ?? "(none)"}`);
    if (!rb || !eb || rb.runtimeVersion !== eb.runtimeVersion) problems.push(`${p} runtimeVersion differs from the root store build`);
    if (evidence.nativeFingerprints?.[p] !== rb?.runtimeVersion) problems.push(`${p} candidate fingerprint ${evidence.nativeFingerprints?.[p]} != store binary runtimeVersion ${rb?.runtimeVersion}`);
    if (evidence[`${p}SubmissionId`] !== root[`${p}SubmissionId`]) problems.push(`${p} submission id is not the root store submission`);
  }
  if (evidence.iosBundleId !== root.iosBundleId || evidence.androidPackage !== root.androidPackage) problems.push("store identities differ from the root store build");
  return problems;
}

/** eas.json build-profile env, resolving `extends` chains (child wins). */
export function easProfileEnv(easJson, profile) {
  const seen = new Set();
  const chain = [];
  let name = profile;
  while (name) {
    if (seen.has(name)) throw new Error(`eas.json profile extends cycle at ${name}`);
    seen.add(name);
    const p = easJson?.build?.[name];
    if (!isObject(p)) throw new Error(`eas.json has no build profile ${name}`);
    chain.unshift(p);
    name = p.extends;
  }
  return Object.assign({}, ...chain.map((p) => p.env ?? {}));
}

/** Resolve {ios, android} native fingerprints exactly as EAS does (expo-updates resolver). */
export function resolveFingerprints({ mobileDir, profile = "production", spawn = spawnSync }) {
  const easJson = JSON.parse(readFileSync(join(mobileDir, "eas.json"), "utf8"));
  const env = { ...process.env, ...easProfileEnv(easJson, profile), EAS_BUILD_PROFILE: profile };
  const out = {};
  for (const p of STORE_PLATFORMS) {
    const r = spawn("npx", ["--no-install", "expo-updates", "runtimeversion:resolve", "--platform", p], { cwd: mobileDir, env, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    if (r.status !== 0) throw new Error(`expo-updates runtimeversion:resolve --platform ${p} exited ${r.status}: ${String(r.stderr ?? "").slice(-2000)}`);
    let rv = null;
    try {
      rv = JSON.parse(r.stdout).runtimeVersion;
    } catch (err) {
      throw new Error(`runtimeversion:resolve --platform ${p} printed no JSON: ${err.message}`);
    }
    if (!FINGERPRINT_RE.test(String(rv ?? ""))) throw new Error(`${p} runtimeVersion ${JSON.stringify(rv)} is not a fingerprint — is app.json still on the fingerprint policy?`);
    out[p] = rv;
  }
  return out;
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) args[a.slice(2)] = true;
      else {
        args[a.slice(2)] = next;
        i++;
      }
    } else args._.push(a);
  }
  return args;
}

function main(argv) {
  const args = parseArgs(argv);
  const cmd = args._[0];
  const str = (k) => (typeof args[k] === "string" && args[k] !== "" ? args[k] : null);
  if (cmd === "fingerprint") {
    console.log(JSON.stringify(resolveFingerprints({ mobileDir: resolve(str("mobile-dir") ?? ".") })));
    return 0;
  }
  if (cmd === "decide") {
    const candidateSha = str("candidate-sha");
    const baselinePath = str("baseline");
    let baseline = null;
    let baselineBytes = null;
    if (baselinePath) {
      baselineBytes = readFileSync(baselinePath);
      try {
        baseline = JSON.parse(baselineBytes.toString("utf8"));
      } catch {
        baseline = "unparseable";
      }
    }
    let fingerprints;
    try {
      fingerprints = str("fingerprints") ? JSON.parse(readFileSync(str("fingerprints"), "utf8")) : resolveFingerprints({ mobileDir: resolve(str("mobile-dir") ?? ".") });
    } catch (err) {
      fingerprints = { ios: null, android: null, error: err.message };
    }
    const d = baseline === "unparseable" ? { mode: "build", reasons: ["store baseline evidence is not JSON"], fingerprints } : decide({ candidateSha, fingerprints, baseline, baselineBytes, baselineRunId: str("baseline-run-id") });
    if (fingerprints.error) d.reasons.push(`fingerprint unresolved: ${fingerprints.error}`);
    if (d.mode === CARRY_FORWARD && str("out")) {
      const ev = carryForwardEvidence({ candidateSha, treeSha: str("tree-sha"), fingerprints, baseline, baselineBytes, baselineRunId: str("baseline-run-id") });
      writeFileSync(str("out"), `${JSON.stringify(ev, null, 2)}\n`);
    }
    const text = `${JSON.stringify(d, null, 2)}\n`;
    if (str("decision-out")) writeFileSync(str("decision-out"), text);
    process.stdout.write(text);
    return 0;
  }
  if (cmd === "verify-carry-forward") {
    if (!str("evidence") || !str("baseline")) {
      console.error("usage: verify-carry-forward --evidence <file> --baseline <root store build evidence>");
      return 1;
    }
    const evidence = JSON.parse(readFileSync(str("evidence"), "utf8"));
    const problems = carryForwardProblems(evidence, { rootBytes: readFileSync(str("baseline")) });
    for (const p of problems) console.error(`::error title=Carry-forward store release::${p}`);
    if (problems.length) return 1;
    console.log(`carry-forward VERIFIED: ${evidence.gitSha} runs the native layer of store build ${evidence.nativeBaseline.gitSha} (run ${evidence.nativeBaseline.runId}).`);
    return 0;
  }
  console.error("usage: mobile-native-baseline.mjs fingerprint|decide|verify-carry-forward …");
  return 1;
}

const invokedDirectly = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (invokedDirectly) process.exit(main(process.argv.slice(2)));
