#!/usr/bin/env node
/**
 * AIVO Evidence Program — exact-SHA launch report (release gate).
 *
 * Produces a launch report bound to one exact git SHA and FAILS CLOSED when any
 * of the seven launch criteria is not satisfied AT THAT SHA:
 *
 *   1. staging evidence missing
 *   2. signed mobile artifacts missing
 *   3. post-image certification missing
 *   4. learner P0 defects remain
 *   5. required accessibility combinations partial/untested
 *   6. Focus external requirements false for a Focus-inclusive release
 *   7. analytics schema or ingestion unhealthy
 *
 * Every criterion reads a block of docs/release/launch-evidence.json (the
 * operator-owned ledger; this script never writes it) and requires the block's
 * gitSha to equal the release SHA — evidence produced against another commit
 * does not count. Absence, a pending status, a null, or a SHA mismatch is a
 * FAILURE, never a pass: missing evidence can never render green.
 *
 * Exit codes follow the repo's fail-closed evidence-gate convention
 * (scripts/aivoos/check-release-evidence.mjs, scripts/focus/check-certification-evidence.mjs):
 *   0 = launch-ready (all seven criteria pass at this SHA)
 *   3 = fail-closed (one or more criteria not satisfied — the expected state
 *       until real evidence lands; blocks release)
 *   1 = broken input (unparseable ledger, unresolvable SHA, or a broken detector)
 *
 * Also writes .sweep/findings-evidence-launch.json (the house findings shape) so
 * the zero-tolerance aggregator (scripts/run-all-audits.mjs) blocks on it too.
 *
 * Dependency-free by the scripts/ci convention. Self-tests every run
 * (`--self-test` runs only the self-test) so a broken evaluator fails closed.
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const LEDGER_PATH = path.join(REPO_ROOT, "docs", "release", "launch-evidence.json");
const FOCUS_REQ_PATH = path.join(REPO_ROOT, "docs", "release", "focus-external-requirements.json");
const FINDINGS_PATH = path.join(REPO_ROOT, ".sweep", "findings-evidence-launch.json");
const REPORT_PATH = path.join(REPO_ROOT, ".sweep", "evidence-launch-report.json");

/** Must match LEARNER_ANALYTICS_SCHEMA_VERSION in apps/web/src/lib/learner-analytics.ts. */
const ANALYTICS_SCHEMA_VERSION = 1;

const CRITERIA_TITLES = {
  staging_evidence: "Staging certification present for this SHA",
  signed_mobile_artifacts: "Signed mobile artifacts present for this SHA",
  post_image_certification: "Post-image certification present for this SHA",
  no_learner_p0: "No open learner P0 defects at this SHA",
  a11y_required_combos: "Required accessibility combinations all tested at this SHA",
  focus_external_requirements: "Focus external requirements met for a Focus-inclusive release",
  analytics_healthy: "Analytics schema and ingestion healthy at this SHA",
};

/** A block counts only when it exists and is bound to the exact release SHA. */
function boundTo(block, sha) {
  return !!block && typeof block === "object" && block.gitSha === sha;
}

/**
 * The pure evaluator. Given the ledger, the release SHA, and (optionally) the
 * Focus external-requirements ledger, returns the launch report. Exported so
 * the self-test and the node --test meta-test drive the exact same logic.
 */
export function evaluateLaunch(ledger, sha, opts = {}) {
  const L = ledger && typeof ledger === "object" ? ledger : {};
  const focusReq = opts.focusRequirements ?? null;
  const criteria = [];
  const add = (id, ok, reason) =>
    criteria.push({ id, title: CRITERIA_TITLES[id], status: ok ? "pass" : "fail", reason });

  // 1. Staging evidence.
  {
    const b = L.staging;
    if (!boundTo(b, sha)) add("staging_evidence", false, blockReason(b, sha));
    else if (b.status !== "certified") add("staging_evidence", false, `status=${String(b.status)} (need certified)`);
    else if (!b.evidenceRef) add("staging_evidence", false, "missing evidenceRef");
    else add("staging_evidence", true, "certified");
  }

  // 2. Signed mobile artifacts.
  {
    const b = L.signedMobile;
    if (!boundTo(b, sha)) add("signed_mobile_artifacts", false, blockReason(b, sha));
    else if (b.status !== "pass") add("signed_mobile_artifacts", false, `status=${String(b.status)} (need pass)`);
    else if (b.submitMode !== "exact-id") add("signed_mobile_artifacts", false, "submitMode not exact-id");
    else if (!b.iosBuildId || b.iosBuildId === "latest") add("signed_mobile_artifacts", false, "missing/latest iosBuildId");
    else if (!b.androidBuildId || b.androidBuildId === "latest") add("signed_mobile_artifacts", false, "missing/latest androidBuildId");
    else if (!b.evidenceRef) add("signed_mobile_artifacts", false, "missing evidenceRef");
    else add("signed_mobile_artifacts", true, "signed ios+android build ids present");
  }

  // 3. Post-image certification.
  {
    const b = L.postImageCertification;
    if (!boundTo(b, sha)) add("post_image_certification", false, blockReason(b, sha));
    else if (b.status !== "certified") add("post_image_certification", false, `status=${String(b.status)} (need certified)`);
    else if (b.executionMode !== "post-image-http") add("post_image_certification", false, "executionMode not post-image-http");
    else if (!b.evidenceRef) add("post_image_certification", false, "missing evidenceRef");
    else add("post_image_certification", true, "sealed post-image certification");
  }

  // 4. Learner P0 defects.
  {
    const b = L.learnerDefects;
    if (!boundTo(b, sha)) add("no_learner_p0", false, blockReason(b, sha));
    else if (typeof b.openP0 !== "number") add("no_learner_p0", false, "openP0 not a number (unknown = fail-closed)");
    else if (b.openP0 > 0) add("no_learner_p0", false, `${b.openP0} open learner P0 defect(s)`);
    else add("no_learner_p0", true, "zero open learner P0 defects");
  }

  // 5. Accessibility required combinations.
  {
    const b = L.accessibilityMatrix;
    if (!boundTo(b, sha)) add("a11y_required_combos", false, blockReason(b, sha));
    else if (typeof b.requiredCombos !== "number" || b.requiredCombos <= 0) add("a11y_required_combos", false, "requiredCombos missing (unknown = fail-closed)");
    else if (b.satisfiedCombos !== b.requiredCombos || (Array.isArray(b.unsatisfied) && b.unsatisfied.length > 0)) {
      const n = Array.isArray(b.unsatisfied) ? b.unsatisfied.length : b.requiredCombos - (b.satisfiedCombos ?? 0);
      add("a11y_required_combos", false, `${n} required combination(s) partial/untested`);
    } else if (!b.evidenceRef) add("a11y_required_combos", false, "missing evidenceRef");
    else add("a11y_required_combos", true, `${b.satisfiedCombos}/${b.requiredCombos} combinations tested`);
  }

  // 6. Focus external requirements (only for a Focus-inclusive release).
  {
    const b = L.focus;
    if (b && b.inclusive === false) {
      add("focus_external_requirements", true, "Focus excluded from this release (N/A)");
    } else if (!boundTo(b, sha)) {
      add("focus_external_requirements", false, blockReason(b, sha));
    } else if (b.externalRequirementsMet !== true || !b.evidenceRef) {
      add("focus_external_requirements", false, "externalRequirementsMet false or missing evidenceRef");
    } else if (!focusReq) {
      add("focus_external_requirements", false, "focus-external-requirements ledger unavailable (cannot verify)");
    } else {
      const req = focusReq.requirements ?? {};
      const granted = req.appleFamilyControlsDistributionEntitlement?.granted === true;
      const passed = req.physicalDeviceCertification?.passed === true;
      if (!granted) add("focus_external_requirements", false, "Apple Family Controls distribution entitlement not granted");
      else if (!passed) add("focus_external_requirements", false, "physical-device Focus certification not passed");
      else add("focus_external_requirements", true, "entitlement granted + physical certification passed");
    }
  }

  // 7. Analytics schema + ingestion health.
  {
    const b = L.analytics;
    if (!boundTo(b, sha)) add("analytics_healthy", false, blockReason(b, sha));
    else if (b.schemaVersion !== ANALYTICS_SCHEMA_VERSION) add("analytics_healthy", false, `schemaVersion=${String(b.schemaVersion)} (need ${ANALYTICS_SCHEMA_VERSION})`);
    else if (b.ingestionHealthy !== true) add("analytics_healthy", false, "ingestion not healthy");
    else add("analytics_healthy", true, "schema current + ingestion healthy");
  }

  const failed = criteria.filter((c) => c.status === "fail");
  return { sha, criteria, pass: failed.length === 0, failedCount: failed.length };
}

function blockReason(block, sha) {
  if (!block || typeof block !== "object") return "block missing (absence is never a pass)";
  if (block.gitSha == null) return "block not bound to any SHA";
  if (block.gitSha !== sha) return `evidence bound to ${short(block.gitSha)}, release is ${short(sha)} (sha_mismatch)`;
  return "not satisfied";
}
function short(s) {
  return typeof s === "string" ? s.slice(0, 12) : String(s);
}

/* --------------------------------- report --------------------------------- */

function writeFindings(report) {
  const findings = report.criteria
    .filter((c) => c.status === "fail")
    .map((c) => ({
      severity: "P0",
      rule: c.id,
      file: "docs/release/launch-evidence.json",
      line: 0,
      message: `${c.title}: ${c.reason}`,
      evidence: `release_sha=${short(report.sha)}`,
    }));
  const doc = {
    script: "check-evidence-launch",
    ran_at: null,
    findings,
    summary: { total: findings.length, p0: findings.length, p1: 0, p2: 0, p3: 0 },
  };
  fs.mkdirSync(path.dirname(FINDINGS_PATH), { recursive: true });
  fs.writeFileSync(FINDINGS_PATH, `${JSON.stringify(doc, null, 2)}\n`);
  fs.writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`);
}

function renderMarkdown(report) {
  const lines = [];
  lines.push(`# AIVO Evidence Program — Launch Report`);
  lines.push("");
  lines.push(`Release SHA: \`${report.sha}\``);
  lines.push(`Verdict: **${report.pass ? "LAUNCH-READY" : "BLOCKED"}** (${report.criteria.length - report.failedCount}/${report.criteria.length} criteria pass)`);
  lines.push("");
  lines.push("| # | Criterion | Status | Detail |");
  lines.push("|---|---|---|---|");
  report.criteria.forEach((c, i) => {
    lines.push(`| ${i + 1} | ${c.title} | ${c.status === "pass" ? "PASS" : "FAIL (closed)"} | ${c.reason} |`);
  });
  lines.push("");
  return lines.join("\n");
}

/* -------------------------------- self-test ------------------------------- */

/**
 * Self-test: build a green ledger at a fixture SHA, prove it passes, then prove
 * that removing/mutating each criterion's evidence flips it to fail, that
 * evidence bound to a different SHA does not count, and that an empty ledger can
 * never render green. A broken evaluator fails this and the gate fails closed.
 */
export function runSelfTest() {
  const problems = [];
  const SHA = "f".repeat(40);
  const OTHER = "e".repeat(40);
  const focusReq = {
    requirements: {
      appleFamilyControlsDistributionEntitlement: { granted: true },
      physicalDeviceCertification: { passed: true },
    },
  };
  const green = () => ({
    staging: { gitSha: SHA, status: "certified", evidenceRef: "ci://staging" },
    signedMobile: { gitSha: SHA, status: "pass", submitMode: "exact-id", iosBuildId: "ios-1", androidBuildId: "and-1", evidenceRef: "manifest://mobile" },
    postImageCertification: { gitSha: SHA, status: "certified", executionMode: "post-image-http", evidenceRef: "sealed://scorecard" },
    learnerDefects: { gitSha: SHA, openP0: 0, evidenceRef: "ci://defects" },
    accessibilityMatrix: { gitSha: SHA, requiredCombos: 36, satisfiedCombos: 36, unsatisfied: [], evidenceRef: "acr://matrix" },
    focus: { inclusive: true, gitSha: SHA, externalRequirementsMet: true, evidenceRef: "ci://focus" },
    analytics: { gitSha: SHA, schemaVersion: ANALYTICS_SCHEMA_VERSION, ingestionHealthy: true, evidenceRef: "ci://analytics" },
  });

  const expect = (cond, msg) => {
    if (!cond) problems.push(msg);
  };

  // The all-green ledger passes.
  expect(evaluateLaunch(green(), SHA, { focusRequirements: focusReq }).pass === true, "green ledger should pass");

  // Missing evidence can NEVER render green.
  expect(evaluateLaunch({}, SHA, { focusRequirements: focusReq }).pass === false, "empty ledger must fail");
  expect(evaluateLaunch(null, SHA, {}).pass === false, "null ledger must fail");
  const emptyReport = evaluateLaunch({}, SHA, { focusRequirements: focusReq });
  expect(emptyReport.failedCount === emptyReport.criteria.length, "empty ledger must fail EVERY criterion");

  // Each criterion, individually broken, flips exactly that criterion to fail.
  const mutators = {
    staging_evidence: (l) => { l.staging.status = "pending"; },
    signed_mobile_artifacts: (l) => { l.signedMobile.iosBuildId = "latest"; },
    post_image_certification: (l) => { l.postImageCertification.executionMode = "pre-image"; },
    no_learner_p0: (l) => { l.learnerDefects.openP0 = 1; },
    a11y_required_combos: (l) => { l.accessibilityMatrix.satisfiedCombos = 35; l.accessibilityMatrix.unsatisfied = [{ config: "voiceover", surface: "s3_lesson_shell", status: "untested" }]; },
    focus_external_requirements: (l) => { l.focus.externalRequirementsMet = false; },
    analytics_healthy: (l) => { l.analytics.ingestionHealthy = false; },
  };
  for (const [id, mutate] of Object.entries(mutators)) {
    const l = green();
    mutate(l);
    const r = evaluateLaunch(l, SHA, { focusRequirements: focusReq });
    const c = r.criteria.find((x) => x.id === id);
    expect(c && c.status === "fail", `mutating ${id} should fail that criterion`);
    expect(r.pass === false, `mutating ${id} should block the release`);
  }

  // Exact-SHA binding: green evidence at OTHER sha does not count for SHA.
  expect(evaluateLaunch(green(), OTHER, { focusRequirements: focusReq }).pass === false, "evidence must be bound to the exact release SHA");

  // Focus-inclusive but external requirements not met (real-ledger false) fails.
  const focusFalse = { requirements: { appleFamilyControlsDistributionEntitlement: { granted: false }, physicalDeviceCertification: { passed: true } } };
  expect(evaluateLaunch(green(), SHA, { focusRequirements: focusFalse }).pass === false, "unmet Focus entitlement must block a Focus-inclusive release");

  // A Focus-EXCLUDED release does not require the Focus external requirements.
  const excluded = green();
  excluded.focus = { inclusive: false };
  expect(evaluateLaunch(excluded, SHA, { focusRequirements: focusFalse }).pass === true, "Focus-excluded release should not require Focus external requirements");

  return { ok: problems.length === 0, problems };
}

/* ---------------------------------- main ---------------------------------- */

function resolveSha(args) {
  const flagIdx = args.indexOf("--sha");
  if (flagIdx >= 0 && args[flagIdx + 1]) return args[flagIdx + 1];
  if (process.env.GIT_SHA) return process.env.GIT_SHA;
  try {
    return execSync("git rev-parse HEAD", { cwd: REPO_ROOT, encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

function readJson(p) {
  if (!fs.existsSync(p)) return { present: false, value: null, error: null };
  try {
    return { present: true, value: JSON.parse(fs.readFileSync(p, "utf8")), error: null };
  } catch (e) {
    return { present: true, value: null, error: String(e) };
  }
}

async function main() {
  const args = process.argv.slice(2);
  const quiet = args.includes("--quiet");
  const json = args.includes("--json");

  const self = runSelfTest();
  if (args.includes("--self-test")) {
    if (!self.ok) {
      process.stderr.write(`evidence-launch self-test FAILED:\n${self.problems.map((p) => `  - ${p}`).join("\n")}\n`);
      process.exit(1);
    }
    process.stdout.write("evidence-launch self-test passed\n");
    process.exit(0);
  }
  if (!self.ok) {
    // A broken detector fails closed: write a P0 and exit broken-input.
    writeFindings({ sha: "unknown", criteria: [{ id: "self_test", title: "evidence-launch self-test", status: "fail", reason: self.problems.join("; ") }], pass: false, failedCount: 1 });
    process.stderr.write("evidence-launch self-test failed — detector broken, gate fails closed\n");
    process.exit(1);
  }

  const sha = resolveSha(args);
  if (!sha) {
    process.stderr.write("could not resolve release SHA (pass --sha or set GIT_SHA)\n");
    process.exit(1);
  }

  const ledger = readJson(LEDGER_PATH);
  if (ledger.present && ledger.error) {
    process.stderr.write(`launch-evidence.json is unparseable: ${ledger.error}\n`);
    process.exit(1);
  }
  const focusReq = readJson(FOCUS_REQ_PATH);

  let report = evaluateLaunch(ledger.value, sha, { focusRequirements: focusReq.value });
  const runIndex = args.indexOf("--certificate-run");
  if (runIndex >= 0) {
    // The P11 artifact already evaluated external-ledger provenance. Read that
    // producer, not a hash-only JSON certificate supplied on an operator disk.
    const { loadCertificateForSurface } = await import("../release/production-certificate.mjs");
    const { checkCertificateExpectations } = await import("../release/production-certificate-core.mjs");
    const { sha256Hex } = await import("./candidate-evidence-core.mjs");
    const requirementsSha256 = sha256Hex(fs.readFileSync(path.join(REPO_ROOT, "docs/release/production-certificate-requirements.json")));
    const requirements = readJson(path.join(REPO_ROOT, "docs/release/production-certificate-requirements.json")).value;
    const got = await loadCertificateForSurface({ ...process.env, PRODUCTION_CERTIFICATE: "", PRODUCTION_CERTIFICATE_RUN_ID: args[runIndex + 1] || "invalid" });
    const problems = [...(got.provenance?.problems ?? []), ...(got.provenance?.ok === true ? [] : [got.readError || "certificate run provenance unverified"]), ...checkCertificateExpectations(got.certificate, { expectSha: sha, requirementsSha256, maxAgeHours: requirements.freshness.postRolloutVerdictMaxAgeHours })];
    const block = got.certificate?.conditions?.find((c) => c.kind === "launch-evidence-ledger");
    if (problems.length || !Array.isArray(block?.criteria) || block.criteria.length !== 7) {
      report = { sha, pass: false, failedCount: 1, criteria: [{ id: "ledger_provenance", title: "External launch-ledger provenance", status: "fail", reason: problems.join("; ") || "verified launch-ledger criteria unavailable" }] };
    } else {
      const criteria = block.criteria.map((c) => ({ ...c, title: CRITERIA_TITLES[c.id] ?? c.id }));
      report = { sha, criteria, pass: block.status === "SATISFIED" && criteria.every((c) => c.status === "pass"), failedCount: criteria.filter((c) => c.status !== "pass").length };
    }
  } else {
    // The tracked ledger is only a pending contract/template. Even perfectly
    // self-consistent operator assertions are not an online producer proof.
    report.criteria.push({ id: "ledger_provenance", title: "External launch-ledger provenance", status: "fail", reason: "tracked operator ledger is not evidence; use --certificate-run <P11 run id>" });
    report.pass = false;
    report.failedCount++;
  }
  writeFindings(report);

  if (json) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  else if (!quiet) process.stdout.write(`${renderMarkdown(report)}\n`);

  // 0 = ready, 3 = fail-closed (evidence not yet satisfied), never a silent pass.
  process.exit(report.pass ? 0 : 3);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => { process.stderr.write(`evidence-launch failed closed: ${String(err.message).split("\n")[0]}\n`); process.exitCode = 1; });
}
