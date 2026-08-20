#!/usr/bin/env node
// =============================================================================
// check-journey-manifest.mjs — CI gate for the executable journey contract
// (AIVO-DR-0021-C · Prompt 4).
// -----------------------------------------------------------------------------
// Validates e2e/journeys/journey-manifest.yaml against the repo it describes.
// The YAML is parsed with the dependency-free yaml-lite subset parser in
// scripts/ci/journey-manifest-lib.mjs (neither `yaml` nor `js-yaml` is
// importable from the repo root) and then checked for:
//
//   FAIL (exit 1, one ::error line each):
//     - unknown fixture alias (not in e2e/fixtures/schema.ts FIXTURE_ALIASES)
//     - a required platform with neither an existing evidence file nor a debt
//     - an evidence path that does not exist on disk
//     - a debt object past its expiry
//     - duplicate journey ids
//     - criticality P0 with debt on a required platform, unless the debt
//       reason starts with "device-lab:" or "provider:" (environment-bound
//       debt is disclosable; product debt is not)
//     - zero journeys for a required role
//     - structural violations (missing fields, bad enums, null mobileScreen
//       without approvedSurfaceDifference)
//
//   CROSS-CHECK (never invents coverage): every Android evidence flow either
//   carries a deeplink|login|clerk tag (PR-blocking subset of mobile-e2e.yml)
//   or is executed by the nightly full set — membership in the nightly set IS
//   file presence (`maestro test .maestro` runs every flow), so presence is
//   the check and nightly-only P0 flows are surfaced as ::notice.
//
// Usage:
//   node scripts/ci/check-journey-manifest.mjs
//     [--manifest e2e/journeys/journey-manifest.yaml]
//     [--repo-root <dir>]           (default: the repo containing this script)
//     [--today yyyy-mm-dd]          (for deterministic tests only)
//     [--quiet]                     (suppress the OK summary + debt table)
// =============================================================================

import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  loadManifest,
  loadFixtureAliases,
  validateManifest,
  MANIFEST_RELPATH,
} from "./journey-manifest-lib.mjs";

export function runCheck({ repoRoot, manifestPath, today }) {
  const manifest = loadManifest(manifestPath);
  const aliases = loadFixtureAliases(repoRoot);
  return { ...validateManifest({ manifest, repoRoot, aliases, today }), manifest };
}

function main(argv) {
  const args = argv.slice(2);
  const flag = (name) => {
    const i = args.indexOf(name);
    return i !== -1 ? args[i + 1] : undefined;
  };
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(flag("--repo-root") ?? path.join(scriptDir, "..", ".."));
  const manifestPath = path.resolve(flag("--manifest") ?? path.join(repoRoot, MANIFEST_RELPATH));
  const today = flag("--today");
  const quiet = args.includes("--quiet");

  let result;
  try {
    result = runCheck({ repoRoot, manifestPath, today });
  } catch (err) {
    console.error(`::error::journey manifest unreadable: ${err.message}`);
    return 1;
  }

  const { errors, notices, debts, manifest } = result;

  for (const n of notices) console.log(`::notice::${n}`);
  for (const e of errors) console.error(`::error::${e.message}`);

  if (errors.length > 0) {
    console.error(
      `\nFAIL: ${errors.length} journey-contract violation(s) in ${path.relative(repoRoot, manifestPath)}.\n` +
        `      The manifest exists to surface the honest state — record a debt object\n` +
        `      ({debt, expires, owner}) where evidence is missing; never invent a path.`,
    );
    return 1;
  }

  if (!quiet) {
    const journeys = manifest.journeys ?? [];
    const byPlatform = { web: 0, android: 0, ios: 0 };
    for (const d of debts) if (d.platform in byPlatform) byPlatform[d.platform] += 1;
    const envBound = debts.filter(
      (d) => d.reason.startsWith("device-lab:") || d.reason.startsWith("provider:"),
    ).length;
    console.log(
      `OK: ${journeys.length} journeys validated (revision ${manifest.revision}, fixtureRevision ${manifest.fixtureRevision}).`,
    );
    console.log(
      `  accepted coverage debt: ${debts.length} total — web ${byPlatform.web}, android ${byPlatform.android}, ios ${byPlatform.ios} ` +
        `(${envBound} environment-bound, ${debts.length - envBound} product)`,
    );
    for (const d of debts) {
      console.log(`  - [${d.criticality}] ${d.journeyId} ${d.platform}: ${d.reason} (owner ${d.owner}, expires ${d.expires})`);
    }
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exit(main(process.argv));
}
