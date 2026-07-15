// scripts/release-gate/core.mjs
//
// Zero-tolerance release-gate engine. Every configured gate must:
//   1. exit 0,
//   2. write its findings file fresh during this run (no stale evidence),
//   3. emit schema-valid JSON,
//   4. report zero findings of ANY severity (P0, P1, P2 and P3 all block).
//
// Any deviation — nonzero child exit, missing evidence, stale evidence,
// malformed JSON, schema-invalid findings, or a single finding at any
// severity — marks the gate FAILED and the overall gate run exits nonzero.
//
// The engine is pure/injectable so meta-tests can drive it against fixture
// gates without touching the real audit scripts.

import { execSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { join, dirname, isAbsolute } from "node:path";

export const SEVERITIES = ["P0", "P1", "P2", "P3"];

// ── findings schema ─────────────────────────────────────────────────────────
//
// Every audit script writes:
//   { script: string, findings: Finding[], summary?: object }
//   Finding: { severity: "P0"|"P1"|"P2"|"P3", file?: string, line?: number, ... }
//
// Anything that fails this shape is treated as a blocking evidence error, not
// silently tallied as zero findings.

export function validateFindingsDocument(parsed) {
  const errors = [];
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { valid: false, errors: ["findings document must be a JSON object"] };
  }
  if (!Array.isArray(parsed.findings)) {
    errors.push('findings document must contain a "findings" array');
  } else {
    parsed.findings.forEach((f, i) => {
      if (f === null || typeof f !== "object" || Array.isArray(f)) {
        errors.push(`findings[${i}] must be an object`);
        return;
      }
      const sev = typeof f.severity === "string" ? f.severity.toUpperCase() : null;
      if (!sev || !SEVERITIES.includes(sev)) {
        errors.push(
          `findings[${i}].severity must be one of ${SEVERITIES.join("/")} (got ${JSON.stringify(f.severity)})`
        );
      }
    });
  }
  return { valid: errors.length === 0, errors };
}

export function tallyFindings(findingsAbsPath, { runStartMs = null } = {}) {
  const counts = { P0: 0, P1: 0, P2: 0, P3: 0 };
  const base = {
    counts,
    total: 0,
    present: false,
    fresh: false,
    parseError: null,
    schemaErrors: [],
    mtimeMs: null,
  };

  if (!existsSync(findingsAbsPath)) return base;
  base.present = true;

  try {
    base.mtimeMs = statSync(findingsAbsPath).mtimeMs;
    // Evidence must have been (re)written during this run. A small slack
    // absorbs coarse filesystem mtime granularity.
    if (runStartMs === null || base.mtimeMs >= runStartMs - 50) base.fresh = true;
  } catch (e) {
    base.parseError = `stat failed: ${String(e?.message || e)}`;
    return base;
  }

  let parsed;
  try {
    parsed = JSON.parse(readFileSync(findingsAbsPath, "utf8"));
  } catch (e) {
    base.parseError = String(e?.message || e);
    return base;
  }

  const schema = validateFindingsDocument(parsed);
  if (!schema.valid) {
    base.schemaErrors = schema.errors;
    return base;
  }

  for (const f of parsed.findings) {
    counts[f.severity.toUpperCase()]++;
  }
  base.total = parsed.findings.length;
  return base;
}

// ── gate evaluation ─────────────────────────────────────────────────────────

export function evaluateGate({ key, exitCode, ranOk, tally }) {
  const blockers = [];
  if (!ranOk) blockers.push("gate process failed to launch");
  if (ranOk && exitCode !== 0) blockers.push(`gate exited nonzero (${exitCode})`);
  if (!tally.present) blockers.push("missing evidence: findings file was not written");
  if (tally.present && !tally.fresh) {
    blockers.push("stale evidence: findings file was not regenerated during this run");
  }
  if (tally.parseError) blockers.push(`malformed findings JSON: ${tally.parseError}`);
  if (tally.schemaErrors.length > 0) {
    blockers.push(`invalid findings schema: ${tally.schemaErrors.join("; ")}`);
  }
  for (const sev of SEVERITIES) {
    if (tally.counts[sev] > 0) {
      blockers.push(`${tally.counts[sev]} unresolved ${sev} finding(s)`);
    }
  }
  return { key, passed: blockers.length === 0, blockers };
}

export function runGate(gate, { repoRoot, now = () => Date.now(), exec = execSync }) {
  const startMs = now();
  let exitCode = 0;
  let stdout = "";
  let stderr = "";
  let ranOk = true;
  let runError = null;

  const command = gate.command || `pnpm ${gate.key}`;
  try {
    const buf = exec(command, {
      stdio: "pipe",
      cwd: repoRoot,
      env: process.env,
      maxBuffer: 64 * 1024 * 1024,
    });
    stdout = buf.toString("utf8");
  } catch (err) {
    exitCode = typeof err.status === "number" ? err.status : 1;
    stdout = err.stdout ? err.stdout.toString("utf8") : "";
    stderr = err.stderr ? err.stderr.toString("utf8") : "";
    if (err.status === null || err.status === undefined) {
      ranOk = false;
      runError = String(err.message || err);
    }
  }

  const durationMs = now() - startMs;
  const findingsAbs = isAbsolute(gate.findings) ? gate.findings : join(repoRoot, gate.findings);
  const tally = tallyFindings(findingsAbs, { runStartMs: startMs });
  const verdict = evaluateGate({ key: gate.key, exitCode, ranOk, tally });

  return {
    key: gate.key,
    findingsPath: gate.findings,
    exitCode,
    ranOk,
    runError,
    durationMs,
    stdout,
    stderr,
    counts: tally.counts,
    totalFindings: tally.total,
    findingsPresent: tally.present,
    findingsFresh: tally.fresh,
    parseError: tally.parseError,
    schemaErrors: tally.schemaErrors,
    blockers: verdict.blockers,
    passed: verdict.passed,
  };
}

export function runGates(gates, opts) {
  const results = [];
  for (const gate of gates) {
    if (opts.onGateStart) opts.onGateStart(gate);
    results.push(runGate(gate, opts));
  }
  return results;
}

// ── reporting ───────────────────────────────────────────────────────────────

function fmtDuration(ms) {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

function statusLabel(result) {
  if (!result.ranOk) return "ERROR";
  if (!result.passed) return "FAIL";
  return "PASS";
}

export function renderMarkdownSummary(results) {
  const lines = [];
  lines.push("# Release Gate Summary (zero-tolerance: P0–P3 all block)");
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
  const totalMs = results.reduce((acc, r) => acc + r.durationMs, 0);

  lines.push(`Total gates: ${results.length}`);
  lines.push(`Passed: ${passed}`);
  lines.push(`Failed: ${failed}`);
  lines.push(`Total wall time: ${fmtDuration(totalMs)}`);

  const failing = results.filter((r) => !r.passed);
  if (failing.length > 0) {
    lines.push("");
    lines.push("## Blocking gates");
    for (const r of failing) {
      lines.push(`- **${r.key}** — see \`${r.findingsPath}\``);
      for (const b of r.blockers) lines.push(`  - ${b}`);
    }
  }
  return lines.join("\n") + "\n";
}

export function buildReport(results, { generatedAt = new Date().toISOString() } = {}) {
  const totalMs = results.reduce((acc, r) => acc + r.durationMs, 0);
  return {
    gate: "release:gate",
    policy: "zero-tolerance: nonzero exit, missing/stale evidence, malformed JSON, invalid schema and every P0/P1/P2/P3 finding block",
    generated_at: generatedAt,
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
      findings_fresh: r.findingsFresh,
      total_findings: r.totalFindings,
      counts: r.counts,
      blockers: r.blockers,
      run_error: r.runError,
      parse_error: r.parseError,
      schema_errors: r.schemaErrors,
    })),
  };
}

export function writeReport(results, reportPath, opts = {}) {
  mkdirSync(dirname(reportPath), { recursive: true });
  const report = buildReport(results, opts);
  writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n", "utf8");
  return report;
}
