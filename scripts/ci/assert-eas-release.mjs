#!/usr/bin/env node
/**
 * Assert a production `eas build --json` run produced FINISHED, signed
 * builds for every required platform, and write
 * mobile-release-evidence.json (kept even on failure — red runs keep their
 * proof). Extracted from mobile-release.yml so the workflow script stays
 * shellcheck-clean and the assertions are unit-testable.
 *
 * The evidence file is the exact build→submission binding consumed by
 * build-release-manifest.mjs (--mobile-evidence) and verified fail-closed by
 * verify-release-manifest.mjs (--require-mobile-evidence) before production
 * promotion. It records, per platform:
 *   buildId, status, appVersion, appBuildVersion (iOS buildNumber / Android
 *   versionCode as reported by EAS), artifactUrl, runtimeVersion (under the
 *   fingerprint policy this IS the native fingerprint hash), channel,
 *   distribution and the EAS-reported gitCommitHash.
 * Plus run-level: gitSha (RELEASE_SHA when a release_sha dispatch built an
 * older candidate — it must be the checkout's HEAD — else GITHUB_SHA),
 * treeSha (git rev-parse HEAD^{tree}),
 * profile, track, submitMode: "exact-id" (submission NEVER uses --latest),
 * and the contract identities (iOS bundle id / Android package) parsed from
 * packages/mobile-store-contract/src/index.ts — never restated here.
 *
 * Artifact checksums: EAS build JSON does not publish a content digest for
 * the signed archive, and applicationArchiveUrl is a time-limited signed URL
 * (hashing a later download would not prove anything about the submitted
 * bytes either — EAS submits server-side from its own store). The evidence
 * therefore records artifactChecksumSource: "eas-metadata" and binds the
 * build by its immutable EAS buildId + runtimeVersion fingerprint +
 * appBuildVersion + gitCommitHash instead. This is stated explicitly in the
 * evidence rather than fabricating a hash.
 *
 * Usage: node assert-eas-release.mjs <eas-release-build.json> [evidence-out.json]
 * Env:   PLATFORM ("all" | "ios" | "android"), TRACK, VERSION,
 *        PROFILE (default "production"), GITHUB_SHA, RELEASE_SHA (optional),
 *        TREE_SHA (optional —
 *        computed via git when absent), GITHUB_OUTPUT (optional — receives
 *        build-ids=<csv>).
 * Exit:  non-zero when any required platform is missing, unfinished,
 *        id-less, has no signed artifact URL, or the checkout identity
 *        disagrees with the store contract.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadStoreContract } from "../check-mobile-store-identity.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

const input = process.argv[2] ?? "eas-release-build.json";
const out = process.argv[3] ?? "mobile-release-evidence.json";

const raw = JSON.parse(fs.readFileSync(input, "utf8"));
const builds = Array.isArray(raw) ? raw : [raw];
const required = process.env.PLATFORM === "all" ? ["ios", "android"] : [process.env.PLATFORM];
const profile = process.env.PROFILE || "production";

const problems = [];

// --- canonical identity (parsed from the contract package, fail closed) -----
let contract = null;
try {
  contract = loadStoreContract(REPO_ROOT);
} catch (err) {
  problems.push(`store contract unreadable: ${err.message}`);
}

// The checkout that produced this build must carry the contract identity.
// (EAS build JSON does not echo bundle ids; app.json in this exact checkout
// is what EAS built from, and gitSha below binds the checkout.)
let appJson = null;
try {
  appJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "apps", "mobile", "app.json"), "utf8")).expo;
} catch (err) {
  problems.push(`cannot read apps/mobile/app.json: ${err.message}`);
}
if (contract && appJson) {
  if (appJson.ios?.bundleIdentifier !== contract.iosBundleId) {
    problems.push(
      `app.json ios.bundleIdentifier "${appJson.ios?.bundleIdentifier}" != contract ${contract.iosBundleId}`,
    );
  }
  if (appJson.android?.package !== contract.androidPackage) {
    problems.push(`app.json android.package "${appJson.android?.package}" != contract ${contract.androidPackage}`);
  }
}

// P01 release_sha: a dispatch at a newer main HEAD (GITHUB_SHA) that checks
// out and builds an older candidate passes that commit as RELEASE_SHA (GitHub
// never lets a workflow override GITHUB_SHA). gitSha records the commit that
// was BUILT, and must be the checkout's HEAD.
const releaseSha = process.env.RELEASE_SHA || null;
const gitSha = releaseSha || process.env.GITHUB_SHA || null;
if (releaseSha) {
  let head = null;
  try {
    head = execFileSync("git", ["-C", REPO_ROOT, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  } catch {
    head = null;
  }
  if (head !== releaseSha) problems.push(`RELEASE_SHA ${releaseSha} is not the checked-out commit ${head ?? "(unknown)"}`);
}
let treeSha = process.env.TREE_SHA || null;
if (!treeSha) {
  try {
    treeSha = execFileSync("git", ["-C", REPO_ROOT, "rev-parse", "HEAD^{tree}"], { encoding: "utf8" }).trim();
  } catch {
    treeSha = null;
  }
}
if (!gitSha) problems.push("GITHUB_SHA is not set — evidence cannot bind the build to a commit");
if (!treeSha) problems.push("tree SHA unavailable (TREE_SHA unset and git rev-parse failed)");

const evidence = [];
for (const want of required) {
  const b = builds.find((x) => String(x.platform ?? "").toLowerCase() === want);
  if (!b) {
    problems.push(`no ${want} build returned by EAS`);
    continue;
  }
  const artifact = b.artifacts?.applicationArchiveUrl ?? b.artifacts?.buildUrl ?? null;
  if (String(b.status).toUpperCase() !== "FINISHED") {
    problems.push(`${want} build ${b.id} status=${b.status} (expected FINISHED)`);
  }
  if (!b.id) problems.push(`${want} build has no id`);
  if (!artifact) problems.push(`${want} build ${b.id} has no signed artifact URL`);
  const buildGitSha = b.gitCommitHash ?? null;
  if (gitSha && buildGitSha && buildGitSha !== gitSha) {
    problems.push(`${want} build ${b.id} gitCommitHash ${buildGitSha} != workflow commit ${gitSha}`);
  }
  evidence.push({
    platform: want,
    buildId: b.id ?? null,
    status: b.status ?? null,
    appVersion: b.appVersion ?? process.env.VERSION,
    // EAS-reported native build number: iOS CFBundleVersion (buildNumber) /
    // Android versionCode, surfaced uniformly as appBuildVersion.
    appBuildVersion: b.appBuildVersion ?? null,
    artifactUrl: artifact,
    artifactSha256: null,
    artifactChecksumSource:
      "eas-metadata (EAS publishes no archive digest; binding = immutable buildId + runtimeVersion fingerprint + appBuildVersion + gitCommitHash, and eas submit consumes the archive server-side by build id)",
    distribution: b.distribution ?? null,
    channel: b.channel ?? null,
    runtimeVersion: b.runtimeVersion ?? null,
    gitCommitHash: buildGitSha,
  });
}

fs.writeFileSync(
  out,
  JSON.stringify(
    {
      track: process.env.TRACK,
      version: process.env.VERSION,
      profile,
      generatedAt: new Date().toISOString(),
      gitSha,
      treeSha,
      iosBundleId: contract?.iosBundleId ?? null,
      androidPackage: contract?.androidPackage ?? null,
      // Submission happens ONLY via `eas submit --id <exact-build-id>`;
      // assert-eas-submission.mjs appends the per-platform submission ids.
      submitMode: "exact-id",
      usedLatestFlag: false,
      builds: evidence,
      result: problems.length ? "FAIL" : "PASS",
      problems,
    },
    null,
    2,
  ),
);

if (problems.length) {
  for (const p of problems) console.error("ASSERTION FAILED:", p);
  process.exit(1);
}

for (const e of evidence) {
  console.log(`signed artifact OK: ${e.platform} build ${e.buildId} -> ${e.artifactUrl}`);
}
const ids = evidence.map((e) => `${e.platform}:${e.buildId}`).join(",");
if (process.env.GITHUB_OUTPUT) {
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `build-ids=${ids}\n`);
}
