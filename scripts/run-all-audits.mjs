#!/usr/bin/env node
// scripts/run-all-audits.mjs
//
// Release gate: runs every audit script in sequence, captures exit codes,
// counts findings by severity from the per-script JSON file, writes a
// consolidated report to .sweep/release-gate-report.json, prints a markdown
// summary table to stdout, and exits 1 if ANY gate fails for ANY of these
// reasons:
//
//   - missing_script      the gate key has no entry in package.json "scripts"
//                         (checked up-front, before anything runs)
//   - run_error           the child process could not be launched at all
//   - nonzero_exit        the child exited with a nonzero status — even if
//                         its findings file is clean
//   - missing_findings    no findings JSON exists after the gate ran
//   - stale_findings      the findings JSON was not (re)written during this
//                         run (mtime predates run start; all findings-*.json
//                         are also deleted once at run start, so a leftover
//                         file from a previous run can never be tallied)
//   - parse_error         the findings JSON is not valid JSON
//   - schema_invalid      the findings JSON is not { findings: [...] } with
//                         every entry an object carrying a string severity
//                         in {P0,P1,P2,P3} (case-insensitive)
//   - blocking_findings   the gate produced P0 or P1 findings
//
// Testability: the runner is fully parameterizable. CLI flags:
//   --repo <dir>        repo root (default: parent of this script's dir)
//   --gates <file>      JSON file with [{ "key", "findings" }, ...] replacing
//                       the built-in GATES list (findings paths are relative
//                       to the repo root)
//   --runner <template> command template; every "{key}" is replaced with the
//                       gate key. Default: "pnpm {key}". Meta-tests use
//                       "npm run --silent {key}" so temp fixture repos don't
//                       need a pnpm workspace.
//
// Production behavior is unchanged: `node scripts/run-all-audits.mjs` from
// the repo root runs `pnpm <key>` for the real GATES list below.
//
// The module only auto-executes when invoked directly (import guard at the
// bottom), so scripts/__tests__/run-all-audits.test.mjs can import helpers
// without triggering a full audit run.

import { execSync } from "node:child_process";
import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  unlinkSync,
  statSync,
} from "node:fs";
import { join, dirname, resolve, isAbsolute } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const DEFAULT_REPO_ROOT = dirname(dirname(__filename));
const DEFAULT_RUNNER_TEMPLATE = "pnpm {key}";

// Filesystems with coarse mtime granularity (1s) can stamp a file written
// milliseconds after run start with an mtime slightly BEFORE run start.
// Allow a small slack so freshly written files are never misread as stale.
const FRESHNESS_SLACK_MS = 2000;

const VALID_SEVERITIES = new Set(["P0", "P1", "P2", "P3"]);

// Every gate key wired into package.json scripts (the ones added in this phase
// plus the pre-existing audit-shaped gates). Each entry knows where its
// per-script findings JSON lives so we can tally severities.
//
// Note: every findings path below is unique (no two gates share a file). If a
// future gate ever shares a findings file, per-gate freshness still works
// because it is verified by mtime after each gate runs, and the sweep-dir
// cleanup happens exactly once at run start — never between gates.
export const GATES = [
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
  { key: "caregiver:scope-runtime", findings: ".sweep/findings-check-caregiver-scope.json" },
  { key: "mobile:identity-fail-closed", findings: ".sweep/findings-check-mobile-identity.json" },
  { key: "no-fabricated-read-fallbacks", findings: ".sweep/findings-check-fabricated-reads.json" },
  { key: "no-placeholder-exports", findings: ".sweep/findings-check-no-placeholder-exports.json" },
  { key: "no-not-wired-exports",   findings: ".sweep/findings-check-no-not-wired-exports.json" },
  { key: "agentic:release",        findings: ".sweep/findings-check-agentic-release.json" },
  { key: "reports:production-source-wiring", findings: ".sweep/findings-check-reports-source-wiring.json" },
  { key: "i18n:audit",             findings: ".sweep/findings-i18n-audit.json" },
  { key: "mobile:i18n-consumption", findings: ".sweep/findings-mobile-i18n-consumption.json" },
  { key: "adaptive:no-bypass",     findings: ".sweep/findings-check-adaptive-no-bypass.json" },
  { key: "ports:contract",         findings: ".sweep/findings-check-service-port-contract.json" },
  { key: "platform-admin:no-fixtures", findings: ".sweep/findings-check-platform-admin-no-fixtures.json" },
  { key: "check:admin-e2e-wiring", findings: ".sweep/findings-check-admin-e2e-wiring.json" },
  { key: "check:mobile-web-parity", findings: ".sweep/findings-check-mobile-web-parity.json" },
];

function ensureSweepDir(sweepDir) {
  if (!existsSync(sweepDir)) mkdirSync(sweepDir, { recursive: true });
}

// Delete stale evidence ONCE at run start: only files matching
// findings-*.json directly inside .sweep — never the directory itself and
// never anything else (release-gate-report.json etc. are untouched).
export function cleanStaleFindings(sweepDir) {
  if (!existsSync(sweepDir)) return [];
  const removed = [];
  for (const name of readdirSync(sweepDir)) {
    if (/^findings-.*\.json$/.test(name)) {
      unlinkSync(join(sweepDir, name));
      removed.push(name);
    }
  }
  return removed;
}

// Validate the findings document shape: an object (not an array) with a
// `findings` array whose entries are objects each carrying a string
// `severity` in {P0,P1,P2,P3} (case-insensitive). Other entry fields are
// accepted without constraint. Returns a list of human-readable schema
// errors (empty = valid).
export function validateFindingsSchema(parsed) {
  const errors = [];
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    errors.push("document is not a JSON object");
    return errors;
  }
  if (!Array.isArray(parsed.findings)) {
    errors.push("`findings` is missing or not an array");
    return errors;
  }
  parsed.findings.forEach((f, i) => {
    if (f === null || typeof f !== "object" || Array.isArray(f)) {
      errors.push(`findings[${i}] is not an object`);
      return;
    }
    if (typeof f.severity !== "string") {
      errors.push(`findings[${i}] is missing a string \`severity\``);
      return;
    }
    if (!VALID_SEVERITIES.has(f.severity.toUpperCase())) {
      errors.push(`findings[${i}] has unknown severity ${JSON.stringify(f.severity)}`);
    }
  });
  return errors;
}

// Tally a findings file. `runStartMs` (epoch ms) is the freshness floor: a
// file whose mtime predates it (minus slack) was not written during this run.
export function tallyFindings(findingsPath, repoRoot, runStartMs) {
  const counts = { P0: 0, P1: 0, P2: 0, P3: 0 };
  const abs = isAbsolute(findingsPath) ? findingsPath : join(repoRoot, findingsPath);

  if (!existsSync(abs)) {
    return { counts, total: 0, present: false, fresh: false, schemaValid: false, parseError: null, schemaErrors: [] };
  }

  const mtimeMs = statSync(abs).mtimeMs;
  const fresh = typeof runStartMs === "number" ? mtimeMs >= runStartMs - FRESHNESS_SLACK_MS : true;

  let parsed;
  try {
    parsed = JSON.parse(readFileSync(abs, "utf8"));
  } catch (e) {
    return {
      counts, total: 0, present: true, fresh, schemaValid: false,
      parseError: String(e?.message || e), schemaErrors: [],
    };
  }

  const schemaErrors = validateFindingsSchema(parsed);
  const schemaValid = schemaErrors.length === 0;
  const list = Array.isArray(parsed?.findings) ? parsed.findings : [];
  for (const f of list) {
    const sev = String(f?.severity || "").toUpperCase();
    if (sev in counts) counts[sev]++;
  }
  return { counts, total: list.length, present: true, fresh, schemaValid, parseError: null, schemaErrors };
}

// Derive the failure reasons for a gate result; empty array = passed.
export function failureReasons(r) {
  const reasons = [];
  if (r.missingScript) reasons.push("missing_script");
  if (!r.ranOk && !r.missingScript) reasons.push("run_error");
  if (r.ranOk && r.exitCode !== 0) reasons.push("nonzero_exit");
  if (!r.missingScript) {
    if (!r.findingsPresent) reasons.push("missing_findings");
    else if (!r.fresh) reasons.push("stale_findings");
    if (r.parseError) reasons.push("parse_error");
    if (r.findingsPresent && !r.parseError && !r.schemaValid) reasons.push("schema_invalid");
    if (r.blocking > 0) reasons.push("blocking_findings");
  }
  return reasons;
}

// Result placeholder for a gate whose pnpm script does not exist in
// package.json — the gate is never executed and the aggregate must fail.
export function missingScriptResult(gate) {
  const counts = { P0: 0, P1: 0, P2: 0, P3: 0 };
  const r = {
    key: gate.key,
    findingsPath: gate.findings,
    exitCode: null,
    ranOk: false,
    missingScript: true,
    runError: `package.json has no "${gate.key}" script — GATES entry is broken`,
    durationMs: 0,
    stdout: "",
    stderr: "",
    counts,
    totalFindings: 0,
    findingsPresent: false,
    fresh: false,
    schemaValid: false,
    parseError: null,
    schemaErrors: [],
    blocking: 0,
  };
  r.reasons = failureReasons(r);
  r.passed = false;
  return r;
}

export function runGate(gate, { repoRoot, runnerTemplate = DEFAULT_RUNNER_TEMPLATE, runStartMs, env = process.env } = {}) {
  const start = Date.now();
  let exitCode = 0;
  let stdout = "";
  let stderr = "";
  let ranOk = true;
  let runError = null;

  const command = runnerTemplate.replaceAll("{key}", gate.key);
  try {
    const buf = execSync(command, {
      stdio: "pipe",
      cwd: repoRoot,
      env,
      maxBuffer: 64 * 1024 * 1024,
    });
    stdout = buf.toString("utf8");
    exitCode = 0;
  } catch (err) {
    // execSync throws on non-zero exit. status === null/undefined means the
    // launch itself failed (binary missing, signal, etc.).
    exitCode = typeof err.status === "number" ? err.status : null;
    stdout = err.stdout ? err.stdout.toString("utf8") : "";
    stderr = err.stderr ? err.stderr.toString("utf8") : "";
    if (typeof err.status !== "number") {
      ranOk = false;
      runError = String(err.message || err);
    }
  }

  const durationMs = Date.now() - start;
  const tally = tallyFindings(gate.findings, repoRoot, runStartMs);
  const blocking = tally.counts.P0 + tally.counts.P1;

  const result = {
    key: gate.key,
    findingsPath: gate.findings,
    exitCode,
    ranOk,
    missingScript: false,
    runError,
    durationMs,
    stdout,
    stderr,
    counts: tally.counts,
    totalFindings: tally.total,
    findingsPresent: tally.present,
    fresh: tally.fresh,
    schemaValid: tally.schemaValid,
    parseError: tally.parseError || null,
    schemaErrors: tally.schemaErrors,
    blocking,
  };
  result.reasons = failureReasons(result);
  // A gate passes only when: it ran, exited 0, its findings file exists, was
  // written during this run, parses, matches the schema, and has no P0/P1.
  result.passed = result.reasons.length === 0;
  return result;
}

function fmtDuration(ms) {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

function statusLabel(result) {
  if (result.missingScript || !result.ranOk) return "ERROR";
  if (!result.passed) return "FAIL";
  return "PASS";
}

export function printMarkdownSummary(results, out = process.stdout) {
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
  lines.push(`Failed: ${failed}`);
  lines.push(`Execution errors: ${errors.length}`);
  lines.push(`Total wall time: ${fmtDuration(totalMs)}`);

  const failing = results.filter((r) => !r.passed);
  if (failing.length > 0) {
    lines.push("");
    lines.push("## Failed gates");
    for (const r of failing) {
      lines.push(`- **${r.key}**: ${r.reasons.join(", ")}`);
      if (r.runError) lines.push(`  - run error: ${r.runError}`);
      if (r.parseError) lines.push(`  - parse error: ${r.parseError}`);
      for (const se of r.schemaErrors || []) lines.push(`  - schema: ${se}`);
      if (r.blocking > 0) {
        lines.push(`  - ${r.counts.P0} P0, ${r.counts.P1} P1 — see \`${r.findingsPath}\``);
      }
    }
  }

  out.write(lines.join("\n") + "\n");
}

export function buildReport(results, { startedAt }) {
  const totalMs = results.reduce((acc, r) => acc + r.durationMs, 0);
  return {
    gate: "release:gate",
    generated_at: null,
    started_at: startedAt,
    total: results.length,
    passed: results.filter((r) => r.passed).length,
    failed: results.filter((r) => !r.passed).length,
    execution_errors: results.filter((r) => !r.ranOk).length,
    total_duration_ms: totalMs,
    durations: Object.fromEntries(results.map((r) => [r.key, r.durationMs])),
    counts: Object.fromEntries(results.map((r) => [r.key, r.counts])),
    failed_reasons: Object.fromEntries(
      results.filter((r) => !r.passed).map((r) => [r.key, r.reasons])
    ),
    gates: results.map((r) => ({
      key: r.key,
      passed: r.passed,
      ran_ok: r.ranOk,
      exit_code: r.exitCode,
      duration_ms: r.durationMs,
      findings_path: r.findingsPath,
      findings_present: r.findingsPresent,
      fresh: r.fresh,
      schema_valid: r.schemaValid,
      total_findings: r.totalFindings,
      counts: r.counts,
      blocking: r.blocking,
      run_error: r.runError,
      parse_error: r.parseError,
      schema_errors: r.schemaErrors,
      failure_reasons: r.reasons,
    })),
  };
}

function readPackageScripts(repoRoot) {
  try {
    const pkg = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8"));
    return pkg && typeof pkg.scripts === "object" && pkg.scripts !== null ? pkg.scripts : {};
  } catch {
    return {};
  }
}

// Run the full aggregate. Returns { ok, results, report }.
export function runAllAudits({
  gates = GATES,
  repoRoot = DEFAULT_REPO_ROOT,
  runnerTemplate = DEFAULT_RUNNER_TEMPLATE,
  env = process.env,
  log = (s) => process.stderr.write(s),
  out = process.stdout,
} = {}) {
  const startedAt = Date.now();
  const sweepDir = join(repoRoot, ".sweep");
  ensureSweepDir(sweepDir);

  // One-time cleanup of prior evidence — before any gate runs, never between
  // gates (gates may legitimately share findings files; per-gate freshness is
  // enforced by mtime instead).
  const removed = cleanStaleFindings(sweepDir);
  if (removed.length > 0) {
    log(`[release:gate] cleared ${removed.length} stale findings file(s) from .sweep\n`);
  }

  // Startup cross-check: every GATES entry must reference a real package.json
  // script. A missing script is an immediate aggregate failure, not a silent
  // skip.
  const scripts = readPackageScripts(repoRoot);

  const results = [];
  for (const gate of gates) {
    if (!(gate.key in scripts)) {
      log(`[release:gate] MISSING SCRIPT for gate ${gate.key} — not running it\n`);
      results.push(missingScriptResult(gate));
      continue;
    }
    log(`[release:gate] running ${gate.key}...\n`);
    results.push(runGate(gate, { repoRoot, runnerTemplate, runStartMs: startedAt, env }));
  }

  const report = buildReport(results, { startedAt });
  writeFileSync(join(sweepDir, "release-gate-report.json"), JSON.stringify(report, null, 2) + "\n", "utf8");
  printMarkdownSummary(results, out);

  const ok = results.every((r) => r.passed);
  return { ok, results, report };
}

export function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--repo") opts.repoRoot = resolve(argv[++i]);
    else if (a === "--gates") opts.gatesFile = resolve(argv[++i]);
    else if (a === "--runner") opts.runnerTemplate = argv[++i];
    else {
      throw new Error(`unknown argument: ${a}`);
    }
  }
  return opts;
}

export function main(argv = process.argv.slice(2)) {
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (e) {
    process.stderr.write(`${e.message}\nusage: run-all-audits.mjs [--repo <dir>] [--gates <json-file>] [--runner <template>]\n`);
    process.exit(2);
  }

  let gates = GATES;
  if (opts.gatesFile) {
    const parsed = JSON.parse(readFileSync(opts.gatesFile, "utf8"));
    if (!Array.isArray(parsed) || parsed.some((g) => typeof g?.key !== "string" || typeof g?.findings !== "string")) {
      process.stderr.write("--gates file must be a JSON array of { key, findings }\n");
      process.exit(2);
    }
    gates = parsed;
  }

  const { ok } = runAllAudits({
    gates,
    repoRoot: opts.repoRoot ?? DEFAULT_REPO_ROOT,
    runnerTemplate: opts.runnerTemplate ?? DEFAULT_RUNNER_TEMPLATE,
  });
  process.exit(ok ? 0 : 1);
}

// Only auto-execute when invoked directly (`node scripts/run-all-audits.mjs`),
// not when imported by tests.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
