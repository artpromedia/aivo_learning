/**
 * X-04: Release gate binding — exact candidate_sha binding in
 * reusable-db-migrate.yml and its callers, plus staging certification gated on
 * backend rollout/smoke and real (non-waived) passes of district-fixture-probe
 * and platform-login-gate.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");
const readWf = (name) => fs.readFileSync(path.join(REPO_ROOT, ".github/workflows", name), "utf8");

test("X-04: reusable-db-migrate.yml accepts candidate_sha, checks out ref, and verifies HEAD fail-closed", () => {
  const src = readWf("reusable-db-migrate.yml");
  assert.match(src, /\n {6}candidate_sha:\n(?:.*\n)*?\s+type: string/);
  assert.match(src, /uses: actions\/checkout@v4\n\s+with:\n\s+ref: \$\{\{ inputs\.candidate_sha \}\}/);
  assert.match(src, /Verify checked-out candidate SHA \(fail closed\)/);
  assert.match(src, /ACTUAL_SHA="\$\(git rev-parse HEAD\)"/);
  assert.match(src, /"\$\{ACTUAL_SHA\}" != "\$\{CANDIDATE_SHA\}"/);
  // Optional web BFF DB migration / read-only verify wiring
  assert.match(src, /\n {6}WEB_DATABASE_URL:/);
  assert.match(src, /Migrate web database \(advisory-locked, fail closed\)/);
  assert.match(src, /Verify web database schema \(read-only gate — fail closed\)/);
});

test("X-04: deploy-staging, deploy-production, and migrations.yml bind candidate_sha on every reusable-db-migrate call", () => {
  const staging = readWf("deploy-staging.yml");
  const production = readWf("deploy-production.yml");
  const migrations = readWf("migrations.yml");

  const stagingCalls = staging.match(/uses: \.\/\.github\/workflows\/reusable-db-migrate\.yml[\s\S]*?(?=\n  [a-z])/g) ?? [];
  assert.equal(stagingCalls.length, 2, "deploy-staging should have 2 reusable-db-migrate calls");
  for (const call of stagingCalls) {
    assert.match(call, /candidate_sha: \$\{\{ needs\.resolve\.outputs\.sha \}\}/);
  }

  const prodCalls = production.match(/uses: \.\/\.github\/workflows\/reusable-db-migrate\.yml[\s\S]*?(?=\n  [a-z])/g) ?? [];
  assert.equal(prodCalls.length, 2, "deploy-production should have 2 reusable-db-migrate calls");
  for (const call of prodCalls) {
    assert.match(call, /candidate_sha: \$\{\{ needs\.verify-promotion\.outputs\.sha \}\}/);
  }

  const migCalls = migrations.match(/uses: \.\/\.github\/workflows\/reusable-db-migrate\.yml[\s\S]*?(?=\n  [a-z]|$)/g) ?? [];
  assert.equal(migCalls.length, 3, "migrations.yml should have 3 reusable-db-migrate calls");
  for (const call of migCalls) {
    assert.match(call, /candidate_sha: \$\{\{ github\.sha \}\}/);
  }
});

test("X-04: deploy-staging certify job waits on backend smoke, district-fixture-probe, and platform-login-gate and refuses waived outcomes", () => {
  const staging = readWf("deploy-staging.yml");

  // district-fixture-probe emits probe_outcome=passed|waived
  const probeSection = staging.slice(
    staging.indexOf("  district-fixture-probe:"),
    staging.indexOf("  platform-login-gate:"),
  );
  assert.match(probeSection, /probe_outcome: \$\{\{ steps\.probe\.outputs\.outcome \}\}/);
  assert.match(probeSection, /echo "outcome=waived" >> "\$GITHUB_OUTPUT"/);
  assert.match(probeSection, /node scripts\/smoke\/district-staging-probe\.mjs\n\s+echo "outcome=passed" >> "\$GITHUB_OUTPUT"/);

  // platform-login-gate emits gate_outcome=passed|waived
  const gateSection = staging.slice(
    staging.indexOf("  platform-login-gate:"),
    staging.indexOf("  dispatch-mobile-e2e:"),
  );
  assert.match(gateSection, /gate_outcome: \$\{\{ steps\.gate\.outputs\.outcome \}\}/);
  assert.match(gateSection, /echo "outcome=waived" >> "\$GITHUB_OUTPUT"/);
  assert.match(gateSection, /node scripts\/smoke\/platform-login-gate\.mjs\n\s+echo "outcome=passed" >> "\$GITHUB_OUTPUT"/);

  // certify needs + if conjunct + in-step fail-closed guard
  const certifySection = staging.slice(
    staging.indexOf("  certify:"),
    staging.indexOf("  deploy-backend:"),
  );
  for (const reqJob of [
    "resolve",
    "deploy",
    "deploy-backend",
    "smoke-backend",
    "journey-evidence",
    "district-fixture-probe",
    "platform-login-gate",
    "verify-candidate-ci",
  ]) {
    assert.match(certifySection, new RegExp(`\\b${reqJob}\\b`), `certify must depend on ${reqJob}`);
  }
  assert.match(
    certifySection,
    /needs\.verify-candidate-ci\.outputs\.decision == 'PHASE_PASS' && needs\.district-fixture-probe\.outputs\.probe_outcome == 'passed' && needs\.platform-login-gate\.outputs\.gate_outcome == 'passed'/,
  );
  assert.match(certifySection, /if \[ "\$\{DISTRICT_PROBE_OUTCOME\}" != "passed" \]; then/);
  assert.match(certifySection, /if \[ "\$\{PLATFORM_LOGIN_OUTCOME\}" != "passed" \]; then/);
});
