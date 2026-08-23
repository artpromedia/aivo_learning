#!/usr/bin/env node
/**
 * Certification-marker invariants gate (red-team rounds 3–4, gap D).
 *
 * Statically proves — against the workflow SOURCES, so a refactor cannot
 * silently regress them — that:
 *
 *   deploy-staging.yml
 *     S1. The Clerk-matrix step exports clerk_waived=true on the waiver path
 *         BEFORE its `exit 0`, and clerk_waived=false only AFTER the full
 *         21-journey run + ran-count assert.
 *     S2. Missing prerequisites WITHOUT a waiver exit 1 (workflow fails; no
 *         certification of any kind).
 *     S3. certify derives ONE marker from the flag: the waiver value mints
 *         staging-certified-with-clerk-waiver-<sha>, the clean value mints
 *         staging-certified-<sha>, and an empty/unknown flag hard-fails —
 *         so a waived run can NEVER produce the ordinary marker, and every
 *         image tag uses that single derived marker.
 *
 *   deploy-production.yml
 *     P1. The verify gate resolves the CLEAN marker first, and admits the
 *         waiver marker only inside an accept_clerk_waiver=true dispatch.
 *     P2. accept_clerk_waiver=true additionally requires clerk_waiver_ticket
 *         and a valid, unexpired clerk_waiver_expiry — each refusal is an
 *         explicit `exit 1`.
 *
 * Scenario table (proven by the assertions above):
 *     full matrix success  → clerk_waived=false → staging-certified-<sha>
 *     waiver, fixtures dark → clerk_waived=true → …-with-clerk-waiver-<sha>,
 *                            suites never run, NO ordinary marker
 *     waiver, fixtures live → PARTIAL: both suites RUN (failures still fail
 *                            the step), only credential-gated journeys
 *                            self-skip (ALLOW_SKIPS assert enumerates them),
 *                            clerk_waived=true → …-with-clerk-waiver-<sha>
 *     missing prereqs, no waiver → step exits 1 → workflow fails, no marker
 *
 * Dependency-free by the scripts/ci convention.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SELF = path.relative(ROOT, fileURLToPath(import.meta.url));

const staging = fs.readFileSync(path.join(ROOT, ".github", "workflows", "deploy-staging.yml"), "utf8");
const production = fs.readFileSync(
  path.join(ROOT, ".github", "workflows", "deploy-production.yml"),
  "utf8",
);

const failures = [];
function assertThat(cond, label) {
  if (!cond) failures.push(label);
}

// ── deploy-staging ──────────────────────────────────────────────────────────

// S1a: the waiver branch sets clerk_waived=true and only then exits 0.
const waiverBranch = staging.match(
  /CLERK_MATRIX_WAIVER}"\s*\]; then[\s\S]*?clerk_waived=true[\s\S]*?exit 0/,
);
assertThat(!!waiverBranch, "S1a: waiver branch must export clerk_waived=true before its exit 0");
// …and the waiver branch must not be able to fall through past exit 0.
assertThat(
  !!staging.match(/clerk_waived=true" >> "\$GITHUB_OUTPUT"\s*\n\s*exit 0/),
  "S1a': clerk_waived=true is immediately followed by exit 0 (no fall-through into the matrix run)",
);

// S1b: clerk_waived=false comes only after the full matrix + ran-count assert.
assertThat(
  !!staging.match(
    /staging-clerk-chromium[\s\S]{0,200}assert-journeys-ran\.mjs journey-results\.json\s*\n\s*echo "clerk_waived=false"/,
  ),
  "S1b: clerk_waived=false must follow the 21-journey run + assert-journeys-ran",
);
assertThat(
  (staging.match(/clerk_waived=false/g) ?? []).length === 1 &&
    (staging.match(/clerk_waived=true/g) ?? []).length === 2,
  "S1c: exactly one false-setter and two true-setters (dark-fixture waiver + partial waiver) for clerk_waived",
);
assertThat(
  /MIN_JOURNEYS=21 node \.\.\/scripts\/ci\/assert-journeys-ran\.mjs/.test(staging),
  "S1d: the Clerk matrix asserts all 21 journeys ran",
);
// S1e: the PARTIAL waiver branch (fixtures live, credentials missing) must
// still RUN both suites and pass the allow-skips ran-count assert BEFORE it
// reports clerk_waived=true — a waiver can relax credential-gated journeys
// to enumerated skips, never skip the executable matrix itself.
assertThat(
  !!staging.match(
    /E2E_REQUIRE_STAGING_CREDS=0[\s\S]*?staging-contract-chromium[\s\S]*?staging-clerk-chromium[\s\S]*?ALLOW_SKIPS=1 node \.\.\/scripts\/ci\/assert-journeys-ran\.mjs journey-results\.json[\s\S]*?clerk_waived=true/,
  ),
  "S1e: the partial waiver must run both suites + the ALLOW_SKIPS assert before clerk_waived=true",
);
// S1f: credential requirements are relaxed EXACTLY once, and only on the
// waiver path — the full-certification path keeps E2E_REQUIRE_STAGING_CREDS=1.
assertThat(
  (staging.match(/E2E_REQUIRE_STAGING_CREDS=0/g) ?? []).length === 1 &&
    (staging.match(/export E2E_REQUIRE_STAGING_CREDS=1/g) ?? []).length === 1,
  "S1f: REQUIRE_STAGING_CREDS is relaxed exactly once (waiver path) and enforced exactly once (full path)",
);

// S2: missing prerequisites without a waiver fail the step.
assertThat(
  !!staging.match(/Clerk journey matrix prerequisites missing[\s\S]{0,600}?exit 1/),
  "S2: missing prerequisites without a waiver must exit 1",
);

// S3: certify derives ONE marker from the flag, waiver ≠ clean, empty fails.
assertThat(
  !!staging.match(
    /if \[ "\$\{CLERK_WAIVED}" = "true" \]; then\s*\n\s*MARKER="staging-certified-with-clerk-waiver-\$\{SHA}"\s*\n\s*elif \[ "\$\{CLERK_WAIVED}" = "false" \]; then\s*\n\s*MARKER="staging-certified-\$\{SHA}"\s*\n\s*else[\s\S]{0,600}?exit 1/,
  ),
  "S3a: certify must select waiver-marker on true, clean marker on false, and exit 1 on anything else",
);
// Every image tag in certify uses the derived ${MARKER} — the literal clean
// marker must not be tag-able anywhere in certify's tagging block.
const certifyBlock = staging.slice(staging.indexOf("Stamp staging-certified marker"));
const tagLines = certifyBlock.match(/imagetools create --tag[^\n]*/g) ?? [];
assertThat(tagLines.length >= 3, "S3b: certify tags all three images");
for (const line of tagLines) {
  assertThat(
    line.includes(":${MARKER}"),
    `S3c: every certify tag must use the derived \${MARKER} (found: ${line.trim()})`,
  );
}

// ── deploy-production ───────────────────────────────────────────────────────

// P1: clean marker resolved first; waiver marker admitted only under the input.
assertThat(
  !!production.match(
    /marker="staging-certified-\$\{SHA}"\s*\n\s*certified="\$\(digest_of "\$\{REGISTRY}\/\$\{image}:\$\{marker}"\)"/,
  ),
  "P1a: the gate resolves the CLEAN marker first",
);
assertThat(
  !!production.match(
    /staging-certified-with-clerk-waiver-\$\{SHA}[\s\S]{0,700}?ACCEPT_CLERK_WAIVER}" != "true"[\s\S]{0,700}?exit 1/,
  ),
  "P1b: a waiver-only build must be refused unless accept_clerk_waiver=true",
);

// P2: ticket + valid unexpired expiry are hard requirements of the input.
assertThat(
  !!production.match(/CLERK_WAIVER_TICKET[\s\S]{0,400}?Waiver ticket required[\s\S]{0,300}?exit 1/),
  "P2a: accept_clerk_waiver=true without a ticket must exit 1",
);
assertThat(
  !!production.match(/CLERK_WAIVER_EXPIRY}" =~ \^\[0-9]\{4}-\[0-9]\{2}-\[0-9]\{2}\$[\s\S]{0,400}?exit 1/),
  "P2b: accept_clerk_waiver=true without a valid YYYY-MM-DD expiry must exit 1",
);
assertThat(
  !!production.match(/Waiver expired[\s\S]{0,400}?exit 1/),
  "P2c: an expired waiver date must exit 1",
);
assertThat(
  /clerk_waiver_expiry:/.test(production) && /clerk_waiver_ticket:/.test(production),
  "P2d: both waiver inputs are declared on workflow_dispatch",
);

if (failures.length > 0) {
  console.error(
    `${SELF}: ${failures.length} certification-marker invariant(s) broken:\n` +
      failures.map((f) => `  - ${f}`).join("\n"),
  );
  process.exit(1);
}
console.log(`${SELF}: OK — waived staging runs cannot mint or promote the ordinary marker.`);
