#!/usr/bin/env node
// =============================================================================
// scripts/ci/verify-e2e-certification.mjs
// -----------------------------------------------------------------------------
// Validates a SET of E2E certification manifests for one release SHA
// (Prompt 4 WS6/WS7). Two consumers:
//
//   * mobile-e2e.yml's `mobile-e2e-verdict` job — cross-platform fan-in:
//     both platforms' manifests must be complete for the SAME SHA.
//   * mobile-release.yml's certification gate — refuses to build/submit a
//     SHA whose certification manifests are missing, incomplete, or for a
//     different commit. The release workflow NEVER runs uncertified SHAs.
//
// A manifest passes only when:
//   - e2eCertificationVersion is a version this verifier understands;
//   - its sha equals --sha (the exact release under test);
//   - complete === true AND counts agree with the per-flow records
//     (belt-and-braces: a hand-edited "complete": true with failed rows is
//     caught);
//   - the native artifact hash is present (evidence must bind to a binary);
//   - when --require-suite is given, the manifest's PASSED flow set covers
//     that suite's selection for its platform (a full-suite cert therefore
//     satisfies a release-critical requirement — supersets certify subsets);
//   - when --require-flows-* is given, every explicitly planned flow passed;
//   - with requireReleaseBinding (--require-release-binding; ALWAYS for the
//     P01 candidate validator, candidate-evidence-core.mjs), the manifest
//     also identifies the release it ran against (releaseBindingProblems):
//     the executed test plan (digest recomputed from the embedded record,
//     made for this SHA, whose lane lists exactly the certified flows) and
//     seed-preflight's verified served-service SHAs (every fixture surface
//     served THIS SHA).
//
// CLI:
//   node scripts/ci/verify-e2e-certification.mjs \
//     --dir <dir with e2e-certification-*.json> \
//     --sha <40hex> \
//     --require-platforms android,ios \
//     [--require-suite release-critical] \
//     [--require-flows-android "flow-a.yaml flow-b.yaml"] \
//     [--require-flows-ios "flow-c.yaml"] \
//     [--require-release-binding]
//
// Exit 0 = certified. Exit 1 = NOT certified (reasons on stderr).
// Unit tests: scripts/ci/__tests__/e2e-certification.test.mjs
// =============================================================================
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { TEST_PLAN_SCHEMA, laneFlows, testPlanDigest } from "../../apps/mobile/scripts/e2e-test-plan.mjs";

export const SUPPORTED_VERSIONS = [1];

/**
 * The surfaces seed-preflight's release verification observes
 * (scripts/e2e/staging-release-verify.mjs SURFACES — pinned by a contract
 * test). Every one must have served the candidate.
 */
export const REQUIRED_SERVED_SURFACES = Object.freeze(["web", "identity-svc", "family-svc", "tutor-svc", "learning-svc"]);

const HEX64 = /^[0-9a-f]{64}$/;
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/**
 * Does the manifest identify the release it certified? Pure. Problems (empty
 * = bound):
 *   - the executed test plan: present, its digest recomputed from the
 *     embedded record (an edited record or digest is caught), made for THIS
 *     sha, timing-baseline and journey-group digests present, and its lane
 *     lists exactly the certified flows (a dropped or added flow is caught);
 *   - the served release: seed-preflight's verification recorded as verified,
 *     every required surface present once, answering 200 with THIS sha.
 * Unknown is never bound: a missing field is a problem, not a pass.
 */
export function releaseBindingProblems(cert, { sha }) {
  const problems = [];
  const want = String(sha ?? "").toLowerCase();
  const tp = cert?.testPlan;
  if (!isObject(tp)) {
    problems.push("test-plan digest missing — the manifest does not identify the plan it executed");
  } else if (tp.schema !== TEST_PLAN_SCHEMA || !isObject(tp.record) || tp.record.schema !== TEST_PLAN_SCHEMA) {
    problems.push(`test plan is not a ${TEST_PLAN_SCHEMA} record`);
  } else {
    let digest = null;
    try {
      digest = testPlanDigest(tp.record);
    } catch {
      problems.push("test-plan record cannot be canonicalized");
    }
    if (digest && (!HEX64.test(String(tp.digest ?? "")) || tp.digest !== digest)) {
      problems.push(`test-plan digest ${tp.digest} does not match its recorded plan (${digest})`);
    }
    if (String(tp.record.releaseSha ?? "").toLowerCase() !== want) {
      problems.push(`test plan was made for release ${tp.record.releaseSha ?? "(none)"}, not ${sha}`);
    }
    if (!HEX64.test(String(tp.record.timingBaselineSha256 ?? ""))) problems.push("test plan carries no timing-baseline digest");
    if (!HEX64.test(String(tp.record.journeyGroupsSha256 ?? ""))) problems.push("test plan carries no journey-group digest");
    const lane = String(tp.lane ?? "");
    if (!(lane === cert.platform || lane.startsWith(`${cert.platform}-device:`))) {
      problems.push(`test-plan lane ${lane || "(none)"} is not a ${cert.platform} lane`);
    }
    const lf = laneFlows(tp.record, lane);
    const certified = (Array.isArray(cert.flows) ? cert.flows : []).map((f) => f?.flow);
    if (!lf) {
      problems.push(`test plan has no lane ${lane || "(none)"}`);
    } else {
      const a = [...new Set(lf)].sort();
      const b = [...new Set(certified)].sort();
      if (a.length !== lf.length || b.length !== certified.length || a.join("\n") !== b.join("\n")) {
        problems.push(`certified flows are not the plan's ${lane} lane (plan ${lf.length}, manifest ${certified.length})`);
      }
    }
  }
  const sr = cert?.servedRelease;
  if (!isObject(sr) || !Array.isArray(sr.surfaces)) {
    problems.push("served-service SHAs missing — seed-preflight's release verification is not recorded");
  } else {
    if (sr.verified !== true) problems.push("seed-preflight's release verification did not pass");
    for (const name of REQUIRED_SERVED_SURFACES) {
      const seen = sr.surfaces.filter((s) => s?.name === name);
      if (seen.length === 0) problems.push(`served release: ${name} not observed`);
      else if (seen.length > 1) problems.push(`served release: ${name} observed ${seen.length} times`);
      else if (seen[0].status !== 200 || String(seen[0].sha ?? "").toLowerCase() !== want) {
        problems.push(`served release: ${name} served ${seen[0].sha ?? "no sha"} (HTTP ${seen[0].status}), not ${sha}`);
      }
    }
  }
  return problems;
}

/** Pure single-manifest check. Returns a list of problems (empty = OK). */
export function verifyOne(cert, { sha, requireReleaseBinding = false }) {
  const problems = [];
  if (!SUPPORTED_VERSIONS.includes(cert.e2eCertificationVersion)) {
    problems.push(`unsupported e2eCertificationVersion ${cert.e2eCertificationVersion}`);
    return problems; // shape unknown — nothing else is trustworthy
  }
  if (typeof cert.sha !== "string" || cert.sha.toLowerCase() !== sha.toLowerCase()) {
    problems.push(`sha mismatch: manifest certifies ${cert.sha}, release is ${sha}`);
  }
  if (cert.complete !== true) {
    problems.push(`manifest is not complete (${(cert.problems ?? []).length} recorded problems)`);
  }
  const flows = Array.isArray(cert.flows) ? cert.flows : [];
  const passed = flows.filter((f) => f.status === "passed");
  const failed = flows.filter((f) => f.status === "failed");
  const notExecuted = flows.filter((f) => f.status === "not-executed");
  const missing = flows.filter((f) => f.status === "missing");
  const executed = passed.length + failed.length;
  if (flows.length === 0) problems.push("manifest carries zero flows — a suite that ran nothing certifies nothing");
  // A lane with zero EXECUTED tests must never be green even when the flow
  // list is nonempty (all-missing / all-not-executed: run 33147208992's
  // small-iphone lane never started the runner).
  if (flows.length > 0 && executed === 0) {
    problems.push("zero flows executed (all missing or not-executed) — provisioning died before any test ran");
  }
  if (passed.length !== flows.length) {
    problems.push(`${flows.length - passed.length} flow(s) did not pass (complete flag notwithstanding)`);
  }
  const c = cert.counts ?? {};
  // Full count identities — every recorded number must agree with the
  // per-flow records: planned == passed+failed+notExecuted+missing and
  // each individual count matches (a hand-edited counts block is caught).
  if (
    c.passed !== passed.length ||
    c.planned !== flows.length ||
    (c.failed ?? 0) !== failed.length ||
    (c.notExecuted ?? 0) !== notExecuted.length ||
    (c.missing ?? 0) !== missing.length
  ) {
    problems.push(`counts disagree with flow records (counts=${JSON.stringify(c)}, records planned=${flows.length} passed=${passed.length} failed=${failed.length} notExecuted=${notExecuted.length} missing=${missing.length})`);
  }
  if (flows.length !== executed + notExecuted.length + missing.length) {
    problems.push(`flow accounting broken: planned ${flows.length} != executed ${executed} + notExecuted ${notExecuted.length} + missing ${missing.length}`);
  }
  if (!cert.artifact || typeof cert.artifact.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(cert.artifact.sha256)) {
    problems.push("native artifact hash missing — evidence is not bound to a binary");
  }
  if (!cert.runId) problems.push("workflow run id missing");
  if (!cert.journeyCoverage || typeof cert.journeyCoverage !== "object") {
    problems.push("mandatory-journey coverage register missing");
  }
  if (requireReleaseBinding) problems.push(...releaseBindingProblems(cert, { sha }));
  return problems;
}

/**
 * Failure classes present in a manifest's flow records (incident 2026-08-28):
 *   infra_failure         — flows whose failure classification is
 *                           "infrastructure" (device/driver/install death)
 *   product_test_failure  — flows with classification "product-failure"
 *                           (the app executed; an assertion failed)
 *   test_plan_failure     — zero planned flows, zero executed flows, missing
 *                           records, or not-executed flows
 * The verdict fails on ALL of them; the classes make the red diagnosable
 * without reading logs.
 */
export function classifyCertFailures(cert) {
  const flows = Array.isArray(cert.flows) ? cert.flows : [];
  const classes = new Set();
  for (const f of flows) {
    if (f.status !== "failed") continue;
    if (f.classification === "infrastructure") classes.add("infra_failure");
    else classes.add("product_test_failure");
  }
  const executed = flows.filter((f) => f.status === "passed" || f.status === "failed").length;
  if (
    flows.length === 0 ||
    executed === 0 ||
    flows.some((f) => f.status === "missing" || f.status === "not-executed")
  ) {
    classes.add("test_plan_failure");
  }
  return [...classes].sort();
}

/**
 * Verify a directory of manifests for a SHA. requireSuite (optional) uses
 * the fixture manifest's selection; requireFlows (optional) checks explicit
 * per-platform planned flow lists.
 */
/**
 * The suite's required flow selection — the KEYS OF manifest().flows.
 * manifest() returns { suite, platform, flows: { <name>: {...} }, required:
 * [env vars] }; run 33587934938 (the first with a green android lane to
 * reach the verify step) failed on Object.keys of the whole envelope — the
 * "required flows" came back as suite/platform/flows/required, so a green
 * certification could never verify. Exported so the contract stays tested.
 */
export async function defaultLoadSelection(suite, platform) {
  const { manifest } = await import(new URL("../../apps/mobile/scripts/maestro-fixture-manifest.mjs", import.meta.url));
  return Object.keys(manifest({ suite, platform }).flows);
}

export async function verifySet({
  dir,
  sha,
  requirePlatforms,
  requireSuite = null,
  requireFlows = null,
  loadSelection = null,
  requireReleaseBinding = false,
}) {
  const problems = [];
  const files = readdirSync(dir).filter((f) => /^e2e-certification-.*\.json$/.test(f)).sort();
  const byPlatform = new Map();
  for (const f of files) {
    let cert;
    try {
      cert = JSON.parse(readFileSync(join(dir, f), "utf8"));
    } catch {
      problems.push(`${f}: unparseable JSON`);
      continue;
    }
    for (const p of verifyOne(cert, { sha, requireReleaseBinding })) problems.push(`${f}: ${p}`);
    if (byPlatform.has(cert.platform)) {
      // Two manifests for one platform (e.g. re-run leftovers): ambiguous
      // evidence fails closed — the caller must download ONE run's set.
      problems.push(`duplicate manifest for platform ${cert.platform} (${byPlatform.get(cert.platform)._file} and ${f})`);
    }
    byPlatform.set(cert.platform, Object.assign(cert, { _file: f }));
  }

  for (const platform of requirePlatforms) {
    const requiredFlows = requireFlows?.[platform];
    if (requireFlows && (!Array.isArray(requiredFlows) || requiredFlows.length === 0)) {
      problems.push(`${platform}: no planned flows to certify (fail closed)`);
    }
    const cert = byPlatform.get(platform);
    if (!cert) {
      problems.push(`no certification manifest for required platform ${platform}`);
      continue;
    }
    if (requireFlows) {
      const passedSet = new Set((cert.flows ?? []).filter((f) => f.status === "passed").map((f) => f.flow));
      for (const f of Array.isArray(requiredFlows) ? requiredFlows : []) {
        if (!passedSet.has(f)) problems.push(`${platform}: required planned flow not certified passed: ${f}`);
      }
    } else if (requireSuite && loadSelection) {
      const requiredFlows = await loadSelection(requireSuite, platform);
      const passedSet = new Set((cert.flows ?? []).filter((f) => f.status === "passed").map((f) => f.flow));
      for (const f of requiredFlows) {
        if (!passedSet.has(f)) problems.push(`${platform}: required ${requireSuite} flow not certified passed: ${f}`);
      }
    }
  }
  return { problems, platforms: [...byPlatform.keys()].sort(), certified: problems.length === 0 };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const arg = (name, dflt) => {
    const i = process.argv.indexOf(`--${name}`);
    return i >= 0 ? process.argv[i + 1] : dflt;
  };
  const sha = (arg("sha", "") ?? "").toLowerCase();
  if (!/^[0-9a-f]{40}$/.test(sha)) {
    console.error("::error title=verify-e2e-certification::--sha must be a full 40-hex commit SHA (fail closed).");
    process.exit(1);
  }
  const dir = arg("dir", "");
  if (!dir) {
    console.error("::error title=verify-e2e-certification::--dir is required.");
    process.exit(1);
  }
  const requirePlatforms = (arg("require-platforms", "android,ios") ?? "").split(",").filter(Boolean);
  const requireSuitePresent = process.argv.includes("--require-suite");
  const requireSuite = arg("require-suite", "") || null;
  const flowArgsPresent = ["require-flows-android", "require-flows-ios"]
    .some((name) => process.argv.includes(`--${name}`));
  if (requireSuitePresent && flowArgsPresent) {
    console.error("::error title=verify-e2e-certification::--require-suite and --require-flows-* are mutually exclusive.");
    process.exit(1);
  }
  const parseFlows = (name) => (arg(name, "") ?? "").trim().split(/\s+/).filter(Boolean);
  const requireFlows = flowArgsPresent
    ? {
      android: parseFlows("require-flows-android"),
      ios: parseFlows("require-flows-ios"),
    }
    : null;
  const requireReleaseBinding = process.argv.includes("--require-release-binding");

  const res = await verifySet({
    dir,
    sha,
    requirePlatforms,
    requireSuite,
    requireFlows,
    loadSelection: defaultLoadSelection,
    requireReleaseBinding,
  });
  // Per-manifest failure classes (infra_failure / product_test_failure /
  // test_plan_failure) — printed for BOTH outcomes so a red verdict is
  // diagnosable from the job log alone (incident 2026-08-28).
  for (const f of readdirSync(dir).filter((f) => /^e2e-certification-.*\.json$/.test(f)).sort()) {
    try {
      const cert = JSON.parse(readFileSync(join(dir, f), "utf8"));
      const classes = classifyCertFailures(cert);
      console.error(`${f}: failureClasses=${classes.length ? classes.join(",") : "none"} counts=${JSON.stringify(cert.counts ?? {})}`);
    } catch {
      /* unparseable — already a named problem above */
    }
  }
  if (!res.certified) {
    for (const p of res.problems) console.error(`::error title=E2E certification NOT satisfied::${p}`);
    const coverageSummary = requireFlows
      ? "planned flows covered"
      : requireSuite
        ? `suite ${requireSuite}`
        : null;
    console.error(`SHA ${sha} is NOT certified for [${requirePlatforms.join(", ")}]${coverageSummary ? ` (${coverageSummary})` : ""}.`);
    process.exit(1);
  }
  const coverageSummary = requireFlows
    ? "planned flows covered"
    : requireSuite
      ? `suite ${requireSuite} covered`
      : null;
  console.log(`SHA ${sha} certified: platforms [${res.platforms.join(", ")}]${coverageSummary ? `, ${coverageSummary}` : ""}.`);
}
