#!/usr/bin/env node
// scripts/run-all-audits.mjs
//
// Release gate: runs every audit script in sequence, captures exit codes,
// counts findings by severity from the per-script JSON file, writes a
// consolidated report to .sweep/release-gate-report.json, prints a markdown
// summary table to stdout, and exits 1 if any gate produced P0/P1 findings
// or if any gate failed to execute at all.

import { execSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const REPO_ROOT = dirname(dirname(__filename));
const SWEEP_DIR = join(REPO_ROOT, ".sweep");
const REPORT_PATH = join(SWEEP_DIR, "release-gate-report.json");

// Every gate key wired into package.json scripts (the ones added in this phase
// plus the pre-existing audit-shaped gates). Each entry knows where its
// per-script findings JSON lives so we can tally severities.
const GATES = [
  { key: "check:no-coming-soon",   findings: ".sweep/findings-check-no-coming-soon.json" },
  { key: "prod:no-demo",           findings: ".sweep/findings-check-prod-no-demo.json" },
  { key: "prod:gaps",              findings: ".sweep/findings-prod-gaps.json" },
  { key: "prod:surface-contract",  findings: ".sweep/findings-prod-surface-contract.json" },
  { key: "persistence:stubs",      findings: ".sweep/findings-persistence-stubs.json" },
  { key: "route:audit",            findings: ".sweep/findings-check-route-audit.json" },
  { key: "admin:separation",       findings: ".sweep/findings-admin-separation.json" },
  { key: "rbac:audit",             findings: ".sweep/findings-rbac-audit.json" },
  { key: "audit-trail:audit",      findings: ".sweep/findings-audit-trail.json" },
  { key: "forms:audit",            findings: ".sweep/findings-check-forms-audit.json" },
  { key: "clicks:audit",           findings: ".sweep/findings-check-clicks-audit.json" },
  { key: "backend:parity",         findings: ".sweep/findings-backend-parity.json" },
  { key: "ux:parity",              findings: ".sweep/findings-ux-parity.json" },
  { key: "onboarding:audit",       findings: ".sweep/findings-check-onboarding-audit.json" },
  { key: "lessonrun:audit",        findings: ".sweep/findings-check-lessonrun-audit.json" },
  { key: "billing:audit",          findings: ".sweep/findings-billing-audit.json" },
  { key: "rostering:audit",        findings: ".sweep/findings-rostering-audit.json" },
  { key: "comms:audit",            findings: ".sweep/findings-comms-audit.json" },
  { key: "feature-flag:audit",     findings: ".sweep/findings-check-feature-flag-audit.json" },
  { key: "mobile:audit",           findings: ".sweep/findings-check-mobile-audit.json" },
  { key: "mobile:role-audit",      findings: ".sweep/findings-check-mobile-role-audit.json" },
  { key: "mobile:parity:strict",   findings: ".sweep/findings-check-mobile-parity-strict.json" },
  { key: "i18n:audit",             findings: ".sweep/findings-i18n-audit.json" },
  // Exit-code gates: no findings JSON — pass/fail is the process exit code.
  // The mutation gate plants known violations and asserts the auditors still
  // catch them, so an over-broad allowlist can't silently defang the checks.
  { key: "audit:mutation",         exitCodeGate: true },
];

function ensureSweepDir() {
  if (!existsSync(SWEEP_DIR)) mkdirSync(SWEEP_DIR, { recursive: true });
}

function tallyFindings(findingsPath) {
  const counts = { P0: 0, P1: 0, P2: 0, P3: 0 };
  const abs = join(REPO_ROOT, findingsPath);
  if (!existsSync(abs)) return { counts, total: 0, present: false };
  try {
    const raw = readFileSync(abs, "utf8");
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed?.findings) ? parsed.findings : [];
    for (const f of list) {
      const sev = String(f?.severity || "").toUpperCase();
      if (sev in counts) counts[sev]++;
    }
    return { counts, total: list.length, present: true };
  } catch (e) {
    return { counts, total: 0, present: true, parseError: String(e?.message || e) };
  }
}

function runGate(gate) {
  const start = Date.now();
  let exitCode = 0;
  let stdout = "";
  let stderr = "";
  let ranOk = true;
  let runError = null;

  try {
    const buf = execSync(`pnpm ${gate.key}`, {
      stdio: "pipe",
      cwd: REPO_ROOT,
      env: process.env,
      maxBuffer: 64 * 1024 * 1024,
    });
    stdout = buf.toString("utf8");
    exitCode = 0;
  } catch (err) {
    // execSync throws on non-zero exit. status === null means uncaught
    // launch failure (binary missing, etc.) — that's an actual error.
    exitCode = typeof err.status === "number" ? err.status : 1;
    stdout = err.stdout ? err.stdout.toString("utf8") : "";
    stderr = err.stderr ? err.stderr.toString("utf8") : "";
    if (err.status === null || err.status === undefined) {
      ranOk = false;
      runError = String(err.message || err);
    }
  }

  const durationMs = Date.now() - start;
  // Exit-code gates have no findings JSON: a non-zero exit IS the failure.
  const tally = gate.exitCodeGate
    ? { counts: { P0: 0, P1: 0, P2: 0, P3: 0 }, total: 0, present: false }
    : tallyFindings(gate.findings);
  const blocking = tally.counts.P0 + tally.counts.P1;
  // For an exit-code gate, treat a non-zero exit as one blocking failure so it
  // shows up in the summary and forces a red gate.
  const exitCodeFailure = Boolean(gate.exitCodeGate && ranOk && exitCode !== 0);

  return {
    key: gate.key,
    findingsPath: gate.findings || null,
    exitCode,
    ranOk,
    runError,
    durationMs,
    stdout,
    stderr,
    counts: tally.counts,
    totalFindings: tally.total,
    findingsPresent: tally.present,
    parseError: tally.parseError || null,
    blocking: blocking + (exitCodeFailure ? 1 : 0),
    exitCodeGate: Boolean(gate.exitCodeGate),
    exitCodeFailure,
    // A gate is "passed" if it ran AND emitted no P0/P1 AND (for exit-code
    // gates) exited zero.
    passed: ranOk && blocking === 0 && !exitCodeFailure,
  };
}

function fmtDuration(ms) {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

function statusLabel(result) {
  if (!result.ranOk) return "ERROR";
  if (result.blocking > 0) return "FAIL";
  return "PASS";
}

function printMarkdownSummary(results) {
  const lines = [];
  lines.push("# Release Gate Summary");
  lines.push("");
  lines.push("| Gate | Status | P0 | P1 | P2 | P3 | Duration |");
  lines.push("|---|---|---|---|---|---|---|");
  for (const r of results) {
    const c = r.counts;
    lines.push(
      `| ${r.key} | ${statusLabel(r)} | ${c.P0} | ${c.P1} | ${c.P2} | ${c.P3} | ${fmtDuration(r.durationMs)} |`
    );
  }
  lines.push("");

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  const errors = results.filter((r) => !r.ranOk);
  const totalMs = results.reduce((acc, r) => acc + r.durationMs, 0);

  lines.push(`Total gates: ${results.length}`);
  lines.push(`Passed: ${passed}`);
  lines.push(`Failed (P0/P1): ${failed}`);
  lines.push(`Execution errors: ${errors.length}`);
  lines.push(`Total wall time: ${fmtDuration(totalMs)}`);

  if (errors.length > 0) {
    lines.push("");
    lines.push("## Execution errors");
    for (const r of errors) {
      lines.push(`- **${r.key}**: ${r.runError || "non-zero exit without findings file"}`);
    }
  }

  const blockingGates = results.filter((r) => r.ranOk && r.blocking > 0);
  if (blockingGates.length > 0) {
    lines.push("");
    lines.push("## Blocking gates (P0/P1)");
    for (const r of blockingGates) {
      lines.push(`- **${r.key}**: ${r.counts.P0} P0, ${r.counts.P1} P1 — see \`${r.findingsPath}\``);
    }
  }

  process.stdout.write(lines.join("\n") + "\n");
}

function writeReport(results) {
  ensureSweepDir();
  const totalMs = results.reduce((acc, r) => acc + r.durationMs, 0);
  const report = {
    gate: "release:gate",
    generated_at: null,
    total: results.length,
    passed: results.filter((r) => r.passed).length,
    failed: results.filter((r) => !r.passed).length,
    execution_errors: results.filter((r) => !r.ranOk).length,
    total_duration_ms: totalMs,
    durations: Object.fromEntries(results.map((r) => [r.key, r.durationMs])),
    counts: Object.fromEntries(results.map((r) => [r.key, r.counts])),
    gates: results.map((r) => ({
      key: r.key,
      passed: r.passed,
      ran_ok: r.ranOk,
      exit_code: r.exitCode,
      duration_ms: r.durationMs,
      findings_path: r.findingsPath,
      findings_present: r.findingsPresent,
      total_findings: r.totalFindings,
      counts: r.counts,
      blocking: r.blocking,
      run_error: r.runError,
      parse_error: r.parseError,
    })),
  };
  writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + "\n", "utf8");
}

function main() {
  const results = [];
  for (const gate of GATES) {
    process.stderr.write(`[release:gate] running ${gate.key}...\n`);
    results.push(runGate(gate));
  }

  writeReport(results);
  printMarkdownSummary(results);

  const blocking = results.some((r) => !r.ranOk || r.blocking > 0);
  process.exit(blocking ? 1 : 0);
}

main();
