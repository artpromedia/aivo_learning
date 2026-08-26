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
//     satisfies a release-critical requirement — supersets certify subsets).
//
// CLI:
//   node scripts/ci/verify-e2e-certification.mjs \
//     --dir <dir with e2e-certification-*.json> \
//     --sha <40hex> \
//     --require-platforms android,ios \
//     [--require-suite release-critical]
//
// Exit 0 = certified. Exit 1 = NOT certified (reasons on stderr).
// Unit tests: scripts/ci/__tests__/e2e-certification.test.mjs
// =============================================================================
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const SUPPORTED_VERSIONS = [1];

/** Pure single-manifest check. Returns a list of problems (empty = OK). */
export function verifyOne(cert, { sha }) {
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
  if (flows.length === 0) problems.push("manifest carries zero flows — a suite that ran nothing certifies nothing");
  if (passed.length !== flows.length) {
    problems.push(`${flows.length - passed.length} flow(s) did not pass (complete flag notwithstanding)`);
  }
  const c = cert.counts ?? {};
  if (c.passed !== passed.length || c.planned !== flows.length) {
    problems.push(`counts disagree with flow records (counts=${JSON.stringify(c)}, records=${flows.length}/${passed.length} passed)`);
  }
  if (!cert.artifact || typeof cert.artifact.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(cert.artifact.sha256)) {
    problems.push("native artifact hash missing — evidence is not bound to a binary");
  }
  if (!cert.runId) problems.push("workflow run id missing");
  if (!cert.journeyCoverage || typeof cert.journeyCoverage !== "object") {
    problems.push("mandatory-journey coverage register missing");
  }
  return problems;
}

/**
 * Verify a directory of manifests for a SHA. requireSuite (optional) uses
 * the fixture manifest's selection so "does this evidence cover suite X"
 * can never drift from the plan's own membership rules.
 */
export async function verifySet({ dir, sha, requirePlatforms, requireSuite = null, loadSelection = null }) {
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
    for (const p of verifyOne(cert, { sha })) problems.push(`${f}: ${p}`);
    if (byPlatform.has(cert.platform)) {
      // Two manifests for one platform (e.g. re-run leftovers): ambiguous
      // evidence fails closed — the caller must download ONE run's set.
      problems.push(`duplicate manifest for platform ${cert.platform} (${byPlatform.get(cert.platform)._file} and ${f})`);
    }
    byPlatform.set(cert.platform, Object.assign(cert, { _file: f }));
  }

  for (const platform of requirePlatforms) {
    const cert = byPlatform.get(platform);
    if (!cert) {
      problems.push(`no certification manifest for required platform ${platform}`);
      continue;
    }
    if (requireSuite && loadSelection) {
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
  const requireSuite = arg("require-suite", "") || null;

  const loadSelection = async (suite, platform) => {
    const { manifest } = await import(new URL("../../apps/mobile/scripts/maestro-fixture-manifest.mjs", import.meta.url));
    return Object.keys(manifest({ suite, platform }));
  };

  const res = await verifySet({ dir, sha, requirePlatforms, requireSuite, loadSelection });
  if (!res.certified) {
    for (const p of res.problems) console.error(`::error title=E2E certification NOT satisfied::${p}`);
    console.error(`SHA ${sha} is NOT certified for [${requirePlatforms.join(", ")}]${requireSuite ? ` (suite ${requireSuite})` : ""}.`);
    process.exit(1);
  }
  console.log(`SHA ${sha} certified: platforms [${res.platforms.join(", ")}]${requireSuite ? `, suite ${requireSuite} covered` : ""}.`);
}
