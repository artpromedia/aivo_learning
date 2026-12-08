#!/usr/bin/env node
/**
 * Certification-marker invariants gate (red-team rounds 3–4, gap D; staging
 * Clerk policy, Deploy — Staging #926).
 *
 * Statically proves — against the workflow SOURCES, so a refactor cannot
 * silently regress them — that:
 *
 *   deploy-staging.yml
 *     S1. The Clerk-matrix step exports clerk_waived=true on BOTH waiver paths
 *         (case A: Clerk-only prerequisites absent → policy/operator waiver;
 *         case C: partial operator waiver) BEFORE its `exit 0`, and
 *         clerk_waived=false only AFTER the full 21-journey run + zero-skip
 *         ran-count assert on the Clerk lane's OWN report.
 *     S2. Absent Clerk-only prerequisites are decided BEFORE any Clerk suite
 *         runs, produce an explicit recorded waiver (policy default or
 *         operator reason — never a silent pass, never a failure of the
 *         native lanes, never clerk_waived=false), name the missing
 *         prerequisite identifiers, and the policy default exists ONLY in the
 *         staging workflow.
 *     S3. certify derives ONE marker from the flag: the waiver value mints
 *         staging-certified-with-clerk-waiver-<sha>, the clean value mints
 *         staging-certified-<sha>, and an empty/unknown flag hard-fails —
 *         so a waived run can NEVER produce the ordinary marker, and every
 *         image tag uses that single derived marker.
 *     S4. The native lanes are unconditionally required: core and fixture run
 *         with E2E_REQUIRE_STAGING_CREDS=1, are asserted with the enumerated
 *         journey manifest (never ALLOW_SKIPS), carry no continue-on-error and
 *         no `|| true`, and write their own evidence files.
 *         The fixture journeys may run after a failed converge that wrote a
 *         manifest; the converge step still fails the job and the fixture
 *         assert reads the fixture diagnostics (S4k–S4m).
 *
 *   deploy-production.yml
 *     P1. The verify gate resolves the CLEAN marker first, and admits the
 *         waiver marker only inside an accept_clerk_waiver=true dispatch.
 *     P2. A waiver-marker promotion additionally requires
 *         clerk_waiver_ticket and a valid, unexpired clerk_waiver_expiry —
 *         each refusal is an explicit `exit 1`.
 *
 * Scenario table (proven by the assertions above):
 *     full matrix success        → clerk_waived=false → staging-certified-<sha>
 *     prereqs absent, no variable → policy waiver: clerk_waived=true →
 *                                  …-with-clerk-waiver-<sha>, Clerk suites
 *                                  never run, native lanes still required
 *     prereqs absent, variable   → operator waiver: same, operator reason
 *     provisioned + variable     → PARTIAL: both Clerk suites RUN (failures
 *                                  still fail), only credential-gated journeys
 *                                  self-skip (ALLOW_SKIPS assert enumerates
 *                                  them), clerk_waived=true
 *     native lane red            → job fails before certify; no marker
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

const POLICY_REASON =
  "Clerk staging test credentials intentionally unused; native AIVO staging journeys remain required.";

const failures = [];
function assertThat(cond, label) {
  if (!cond) failures.push(label);
}
const count = (text, re) => (text.match(re) ?? []).length;

// The journey-evidence job body (from its header to the next top-level job).
const jobStart = staging.indexOf("\n  journey-evidence:");
const jobEnd = staging.indexOf("\n  verify-candidate-ci:", jobStart);
const job = jobStart !== -1 && jobEnd !== -1 ? staging.slice(jobStart, jobEnd) : "";
assertThat(job.length > 0, "S0: the journey-evidence job must exist ahead of verify-candidate-ci");

// ── S1: clerk_waived setters ───────────────────────────────────────────────

// S1a: every clerk_waived=true is the LAST output written and is immediately
// followed by exit 0 (no fall-through into a matrix run).
assertThat(
  count(job, /echo "clerk_waived=true"\s*\n\s*} >> "\$GITHUB_OUTPUT"\s*\n\s*exit 0/g) === 2,
  "S1a: both waiver branches export clerk_waived=true as their final output and exit 0 immediately",
);
// S1b: clerk_waived=false comes only after the 21-journey run, the exact
// J1–J21 inventory assert on the Clerk lane's own report (fed the runner's
// exit status), and the fail-closed exit on any nonzero runner/assert status.
assertThat(
  !!job.match(
    /npx playwright test --project=staging-clerk-chromium; clerk_rc=\$\?\s*\n(?:\s*#[^\n]*\n)*\s*MIN_JOURNEYS=21 node \.\.\/scripts\/ci\/assert-journeys-ran\.mjs journey-results\.clerk\.json --expect fixtures\/staging-journeys\.expected\.json --lane clerk[^\n]*\n[^\n]*--runner-exit "\$\{clerk_rc\}"[^\n]*clerk_assert_rc=\$\?\s*\n\s*set -e\s*\n[^\n]*\n\s*if \[ \$\(\(exchange_rc \+ exchange_assert_rc \+ clerk_rc \+ clerk_assert_rc\)\) -ne 0 \]; then[\s\S]*?exit 1\s*\n\s*fi\s*\n(?:\s*\{\s*\n)?\s*echo "clerk_execution=passed"[^\n]*\n\s*echo "clerk_waiver_scope=[^\n]*\n\s*echo "clerk_waived=false"/,
  ),
  "S1b: clerk_waived=false must follow the 21-journey run + the all-21 assert on journey-results.clerk.json",
);
// Counted on the shell setters themselves (`echo "clerk_waived=…"`), not on
// prose in comments that explains them.
assertThat(
  count(job, /echo "clerk_waived=false"/g) === 1 && count(job, /echo "clerk_waived=true"/g) === 2,
  "S1c: exactly one false-setter and two true-setters (prerequisites-absent waiver + partial waiver) for clerk_waived",
);
assertThat(
  /MIN_JOURNEYS=21 node \.\.\/scripts\/ci\/assert-journeys-ran\.mjs journey-results\.clerk\.json/.test(job),
  "S1d: the Clerk matrix asserts all 21 journeys ran on its own report",
);
// S1e: the PARTIAL branch must still RUN both Clerk suites and pass the
// allow-skips ran-count assert BEFORE it reports clerk_waived=true.
assertThat(
  !!job.match(
    /E2E_REQUIRE_STAGING_CREDS=0[\s\S]*?--project=staging-clerk-exchange-chromium[\s\S]*?--project=staging-clerk-chromium[\s\S]*?MIN_JOURNEYS=15 ALLOW_SKIPS=1 node \.\.\/scripts\/ci\/assert-journeys-ran\.mjs journey-results\.clerk\.json[\s\S]*?clerk_waived=true/,
  ),
  "S1e: the partial waiver must run both Clerk suites + the ALLOW_SKIPS assert before clerk_waived=true",
);
// S1f: credential requirements are relaxed EXACTLY once (partial path) and
// enforced exactly once (full path); the native lanes pin it in their env.
assertThat(
  count(job, /export E2E_REQUIRE_STAGING_CREDS=0/g) === 1 &&
    count(job, /export E2E_REQUIRE_STAGING_CREDS=1/g) === 1,
  "S1f: REQUIRE_STAGING_CREDS is relaxed exactly once (partial waiver) and enforced exactly once (full path)",
);

// ── S2: staging Clerk policy for absent prerequisites ──────────────────────

const caseA = job.match(/missing=\(\)[\s\S]*?if \[ "\$\{#missing\[@\]}" -gt 0 \]; then([\s\S]*?)\n\s*fi\n\s*if \[ -n "\$\{CLERK_MATRIX_WAIVER}" \]; then/);
assertThat(!!caseA, "S2a: the missing-prerequisite branch is decided first, before any Clerk suite runs");
const caseABody = caseA?.[1] ?? "";
assertThat(
  /reason="\$\{CLERK_STAGING_POLICY_WAIVER}"/.test(caseABody) && /reason="\$\{CLERK_MATRIX_WAIVER}"/.test(caseABody),
  "S2b: absent prerequisites record the staging policy reason by default and the operator reason when STAGING_CLERK_MATRIX_WAIVER is set",
);
assertThat(
  /clerk_waived=true/.test(caseABody) && !/clerk_waived=false/.test(caseABody) && !/exit 1/.test(caseABody),
  "S2c: absent prerequisites never exit 1 and never report clerk_waived=false",
);
assertThat(
  !/npx playwright test/.test(caseABody),
  "S2d: no Clerk suite (and no testing-token acquisition) runs when prerequisites are absent",
);
assertThat(
  /clerk_waiver_reason=/.test(caseABody) && /clerk_waiver_scope=/.test(caseABody) && /clerk_waiver_source=/.test(caseABody) && /missing\[\*\]/.test(caseABody),
  "S2e: the waiver records reason, scope, source and the missing prerequisite identifiers",
);
assertThat(
  job.includes(`CLERK_STAGING_POLICY_WAIVER: "${POLICY_REASON}"`),
  "S2f: the staging policy default reason is declared verbatim",
);
assertThat(
  !production.includes("CLERK_STAGING_POLICY_WAIVER") && !production.includes("intentionally unused"),
  "S2g: the staging policy default must not exist in deploy-production.yml (missing credentials never weaken production)",
);
assertThat(
  !/Clerk journey matrix prerequisites missing[\s\S]{0,600}?exit 1/.test(job),
  "S2h: the old hard-fail on missing Clerk prerequisites is gone (replaced by the explicit recorded waiver)",
);

// ── S3: certify derives ONE marker from the flag, waiver ≠ clean, empty fails.
assertThat(
  !!staging.match(
    /if \[ "\$\{CLERK_WAIVED}" = "true" \]; then\s*\n\s*MARKER="staging-certified-with-clerk-waiver-\$\{SHA}"\s*\n\s*elif \[ "\$\{CLERK_WAIVED}" = "false" \]; then\s*\n\s*MARKER="staging-certified-\$\{SHA}"\s*\n\s*else[\s\S]{0,600}?exit 1/,
  ),
  "S3a: certify must select waiver-marker on true, clean marker on false, and exit 1 on anything else",
);
const certifyBlock = staging.slice(staging.indexOf("Stamp staging-certified marker"));
const tagLines = certifyBlock.match(/imagetools create --tag[^\n]*/g) ?? [];
assertThat(tagLines.length >= 3, "S3b: certify tags all three images");
for (const line of tagLines) {
  assertThat(
    line.includes(":${MARKER}"),
    `S3c: every certify tag must use the derived \${MARKER} (found: ${line.trim()})`,
  );
}

// ── S4: the native lanes stay unconditionally required ─────────────────────

assertThat(
  !/continue-on-error/.test(job),
  "S4a: no step in journey-evidence may carry continue-on-error",
);
assertThat(
  !/npx playwright test[^\n]*\|\|\s*true/.test(job),
  "S4b: no Playwright run in journey-evidence may be masked with `|| true`",
);
assertThat(
  count(job, /run: npx playwright test --project=staging-chromium\b/g) === 1 &&
    count(job, /run: npx playwright test --project=staging-fixture-chromium\b/g) === 1,
  "S4c: the core and fixture lanes each run exactly once, unmasked",
);
assertThat(
  /assert-journeys-ran\.mjs journey-results\.core\.json \\\n\s*--expect fixtures\/staging-journeys\.expected\.json --lane core/.test(job) &&
    /assert-journeys-ran\.mjs journey-results\.fixture\.json \\\n\s*--expect fixtures\/staging-journeys\.expected\.json --lane fixture/.test(job),
  "S4d: core and fixture are asserted against the enumerated journey manifest on their own reports",
);
assertThat(
  !/ALLOW_SKIPS=1 node \.\.\/scripts\/ci\/assert-journeys-ran\.mjs journey-results\.(core|fixture)\.json/.test(job),
  "S4e: the native lanes are never asserted with ALLOW_SKIPS",
);
assertThat(
  /MIN_JOURNEYS: "10"[\s\S]*?journey-results\.core\.json/.test(job) && /MIN_JOURNEYS: "20"[\s\S]*?journey-results\.fixture\.json/.test(job),
  "S4f: the native floors (10 core, 20 fixture) are retained",
);
assertThat(
  count(job, /E2E_REQUIRE_STAGING_CREDS: "1"/g) >= 2,
  "S4g: both native lanes run in certification mode (E2E_REQUIRE_STAGING_CREDS=1)",
);
assertThat(
  /--project=staging-contract-chromium/.test(job) &&
    job.indexOf("--project=staging-contract-chromium") < job.indexOf("id: clerk_matrix"),
  "S4h: the provider-independent contract lane runs outside (before) the Clerk applicability decision",
);
assertThat(
  count(job, /JOURNEY_RESULTS_FILE: journey-results\.(core|fixture|contract|clerk)\.json/g) === 4,
  "S4i: core, fixture, contract and Clerk lanes each write their own evidence file",
);
assertThat(
  /journey-evidence-summary\.mjs[\s\S]*?--lane core=[\s\S]*?--lane fixture=[\s\S]*?--lane clerk=/.test(job),
  "S4j: the final evidence record merges the core, fixture and Clerk lane summaries",
);

// S4k–S4m: the fixture journeys may run after a FAILED converge (so one
// failed alias does not erase the evidence of every other journey), but that
// must never soften the gate: the converge step still exits with the
// controller's status, the journeys only run on a manifest the controller
// wrote, and the fixture assert reads the fixture diagnostics, which fails a
// lane whose converge did not reach ready whatever the journeys reported.
const convergeStep = job.slice(job.indexOf("- name: Converge the journey fixture manifest (web lane)"), job.indexOf("- name: Run the fixture-manifest journeys against staging"));
assertThat(
  /\|\| converge_rc=\$\?\s*\n[\s\S]*?exit "\$\{converge_rc\}"\s*\n/.test(convergeStep) && !/exit 0/.test(convergeStep),
  "S4k: the converge step exits with the controller's own status (a failed converge fails the job)",
);
assertThat(
  /- name: Run the fixture-manifest journeys against staging\n\s*if: \$\{\{ !cancelled\(\) && \(success\(\) \|\| steps\.fixture_converge\.outputs\.manifest == 'present'\) \}\}/.test(job),
  "S4l: the fixture journeys run on success, or after a failed converge only when it wrote a manifest",
);
assertThat(
  /assert-journeys-ran\.mjs journey-results\.fixture\.json \\\n[^\n]*\\\n\s*--fixture-diagnostics journey-fixture-diagnostics\.json/.test(job),
  "S4m: the fixture assert reads the fixture diagnostics (a lane whose converge was not ready cannot pass)",
);
// S4n: the fixture lane is independent of the core lane, as the contract and
// Clerk lanes are: a red core journey must not leave all twenty fixture
// journeys "missing" (run 47952930020 attempt 2).
assertThat(
  /- name: Converge the journey fixture manifest \(web lane\)\n\s*id: fixture_converge\n\s*if: \$\{\{ !cancelled\(\) \}\}\n/.test(job),
  "S4n: the fixture converge runs after a failed core lane (only a cancelled run skips it)",
);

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

// P2: waiver-marker promotions require ticket + valid unexpired expiry.
assertThat(
  !!production.match(
    /staging-certified-with-clerk-waiver-\$\{SHA}[\s\S]{0,1200}?Waiver ticket required[\s\S]{0,400}?exit 1/,
  ),
  "P2a: a waiver-marker promotion without a ticket must exit 1",
);
assertThat(
  !!production.match(/Waiver expiry required[\s\S]{0,400}?exit 1/),
  "P2b: a waiver-marker promotion without a valid YYYY-MM-DD expiry must exit 1",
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
console.log(`${SELF}: OK — waived staging runs cannot mint or promote the ordinary marker; native lanes stay required.`);
