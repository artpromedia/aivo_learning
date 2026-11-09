// scripts/__tests__/run-all-audits.test.mjs
//
// Meta-tests for the release-gate aggregator (scripts/run-all-audits.mjs).
// Run with:  node --test scripts/__tests__/
//
// Strategy: these tests NEVER run the real audit suite. Each test builds a
// throwaway fixture repo (fs.mkdtempSync in os.tmpdir()) containing:
//   - a package.json whose "scripts" are tiny fake gates (all delegate to a
//     shared gate.mjs helper that writes/withholds/corrupts a findings file
//     and exits with a chosen code),
//   - a .sweep dir,
//   - a gates.json injected via the runner's --gates flag.
// The aggregator itself is exercised end-to-end as a child process through
// its real code path:
//   node scripts/run-all-audits.mjs --repo <tmp> --gates <tmp>/gates.json \
//        --runner "npm run --silent {key}"
// The --runner template exists because the fixture repo is not a pnpm
// workspace; production default remains "pnpm {key}" (asserted below by not
// passing --runner anywhere except through this template). npm resolves the
// same package.json "scripts" entries, so the missing-script cross-check and
// the actual execution stay faithful to production behavior.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  existsSync,
  utimesSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// Importing the module must NOT auto-execute main() — the import guard makes
// this safe (argv[1] here is the test file, not the runner). If the guard
// ever regresses, this import would kick off the entire real audit suite and
// every test below would fail loudly.
import { GATES, validateFindingsSchema } from "../run-all-audits.mjs";

const RUNNER = join(dirname(dirname(fileURLToPath(import.meta.url))), "run-all-audits.mjs");
const NPM_RUNNER_TEMPLATE = "npm run --silent {key}";

// Shared fake-gate helper written into every fixture repo. Modes:
//   pass         → writes { findings: [] }, exits 0
//   p2           → writes one valid P2 finding (extra fields allowed), exits 0
//   exit1-clean  → writes a clean findings file, exits 1
//   no-write     → writes nothing, exits 0
//   malformed    → writes invalid JSON, exits 0
//   no-severity  → writes an entry without severity, exits 0
//   bad-severity → writes an entry with an unknown severity, exits 0
//   p0           → writes one P0 finding, exits 0
//   old-mtime    → writes a clean findings file, then backdates its mtime
const GATE_HELPER = `
import { writeFileSync, mkdirSync, utimesSync } from "node:fs";
import { dirname } from "node:path";
const [, , out, mode] = process.argv;
const write = (data) => {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, typeof data === "string" ? data : JSON.stringify(data, null, 2));
};
switch (mode) {
  case "pass": write({ findings: [] }); break;
  case "p2": write({ findings: [{ severity: "p2", note: "minor", extra: { anything: true } }] }); break;
  case "exit1-clean": write({ findings: [] }); process.exit(1);
  case "no-write": break;
  case "malformed": write("{ this is not json"); break;
  case "no-severity": write({ findings: [{ message: "entry without severity" }] }); break;
  case "bad-severity": write({ findings: [{ severity: "CRITICAL" }] }); break;
  case "p0": write({ findings: [{ severity: "P0", message: "boom" }] }); break;
  case "old-mtime": {
    write({ findings: [] });
    const old = new Date(Date.now() - 3600_000);
    utimesSync(out, old, old);
    break;
  }
  default: process.exit(3);
}
process.exit(0);
`;

/**
 * Build a fixture repo. `gates` is [{ key, findings, mode }]; each gate gets
 * a package.json script "node gate.mjs <findings> <mode>". Pass mode: null to
 * register the gate in gates.json but NOT in package.json scripts (for the
 * missing-script test).
 */
function makeRepo(gates) {
  const dir = mkdtempSync(join(tmpdir(), "release-gate-meta-"));
  mkdirSync(join(dir, ".sweep"), { recursive: true });
  writeFileSync(join(dir, "gate.mjs"), GATE_HELPER);

  const scripts = {};
  for (const g of gates) {
    if (g.mode !== null) scripts[g.key] = `node gate.mjs ${g.findings} ${g.mode}`;
  }
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify({ name: "release-gate-fixture", private: true, scripts }, null, 2)
  );
  writeFileSync(
    join(dir, "gates.json"),
    JSON.stringify(gates.map(({ key, findings }) => ({ key, findings })), null, 2)
  );
  return dir;
}

function runAggregate(dir) {
  const res = spawnSync(
    process.execPath,
    [RUNNER, "--repo", dir, "--gates", join(dir, "gates.json"), "--runner", NPM_RUNNER_TEMPLATE],
    { encoding: "utf8", timeout: 120_000 }
  );
  const reportPath = join(dir, ".sweep", "release-gate-report.json");
  const report = existsSync(reportPath) ? JSON.parse(readFileSync(reportPath, "utf8")) : null;
  return { status: res.status, stdout: res.stdout, stderr: res.stderr, report };
}

test("nonzero child exit fails the aggregate even with a clean findings file", () => {
  const dir = makeRepo([
    { key: "fake:exit1", findings: ".sweep/findings-fake-exit1.json", mode: "exit1-clean" },
  ]);
  const { status, stdout, report } = runAggregate(dir);
  assert.equal(status, 1);
  assert.deepEqual(report.failed_reasons["fake:exit1"], ["nonzero_exit"]);
  const g = report.gates[0];
  assert.equal(g.passed, false);
  assert.equal(g.exit_code, 1);
  assert.equal(g.findings_present, true);
  assert.equal(g.fresh, true);
  assert.equal(g.schema_valid, true);
  // markdown summary must surface the reason
  assert.match(stdout, /## Failed gates/);
  assert.match(stdout, /fake:exit1.*nonzero_exit/);
});

test("gate that exits 0 but writes no findings file fails with missing_findings", () => {
  const dir = makeRepo([
    { key: "fake:nowrite", findings: ".sweep/findings-fake-nowrite.json", mode: "no-write" },
  ]);
  const { status, report } = runAggregate(dir);
  assert.equal(status, 1);
  assert.deepEqual(report.failed_reasons["fake:nowrite"], ["missing_findings"]);
  assert.equal(report.gates[0].exit_code, 0);
  assert.equal(report.gates[0].findings_present, false);
});

test("pre-seeded stale findings are swept and never tallied", () => {
  const dir = makeRepo([
    { key: "fake:stale", findings: ".sweep/findings-fake-stale.json", mode: "no-write" },
  ]);
  // Pre-seed a stale findings file from a "previous run", full of P0s, with
  // an hour-old mtime. The run-start sweep must delete it; the gate then
  // writes nothing, so the aggregate must fail as missing/stale — and it
  // must NOT count the stale P0s as this run's evidence.
  const stalePath = join(dir, ".sweep", "findings-fake-stale.json");
  writeFileSync(stalePath, JSON.stringify({ findings: [{ severity: "P0", message: "old" }] }));
  const old = new Date(Date.now() - 3600_000);
  utimesSync(stalePath, old, old);

  const { status, report } = runAggregate(dir);
  assert.equal(status, 1);
  const reasons = report.failed_reasons["fake:stale"];
  assert.ok(
    reasons.includes("missing_findings") || reasons.includes("stale_findings"),
    `expected missing/stale, got ${JSON.stringify(reasons)}`
  );
  assert.ok(!reasons.includes("blocking_findings"), "stale P0s must not be tallied");
  assert.equal(report.gates[0].counts.P0, 0);
  assert.equal(existsSync(stalePath), false, "sweep must delete stale findings-*.json");
});

test("findings file written but backdated (mtime before run start) fails with stale_findings", () => {
  const dir = makeRepo([
    { key: "fake:backdate", findings: ".sweep/findings-fake-backdate.json", mode: "old-mtime" },
  ]);
  const { status, report } = runAggregate(dir);
  assert.equal(status, 1);
  assert.deepEqual(report.failed_reasons["fake:backdate"], ["stale_findings"]);
  assert.equal(report.gates[0].findings_present, true);
  assert.equal(report.gates[0].fresh, false);
});

test("malformed findings JSON fails with parse_error", () => {
  const dir = makeRepo([
    { key: "fake:malformed", findings: ".sweep/findings-fake-malformed.json", mode: "malformed" },
  ]);
  const { status, stdout, report } = runAggregate(dir);
  assert.equal(status, 1);
  assert.deepEqual(report.failed_reasons["fake:malformed"], ["parse_error"]);
  assert.equal(report.gates[0].schema_valid, false);
  assert.ok(report.gates[0].parse_error);
  assert.match(stdout, /fake:malformed.*parse_error/);
});

test("schema-invalid findings (entry without severity / unknown severity) fail with schema_invalid", () => {
  const dir = makeRepo([
    { key: "fake:nosev", findings: ".sweep/findings-fake-nosev.json", mode: "no-severity" },
    { key: "fake:badsev", findings: ".sweep/findings-fake-badsev.json", mode: "bad-severity" },
  ]);
  const { status, report } = runAggregate(dir);
  assert.equal(status, 1);
  assert.deepEqual(report.failed_reasons["fake:nosev"], ["schema_invalid"]);
  assert.deepEqual(report.failed_reasons["fake:badsev"], ["schema_invalid"]);
  for (const g of report.gates) {
    assert.equal(g.schema_valid, false);
    assert.ok(g.schema_errors.length > 0);
  }
});

test("gate writing a P0 finding fails with blocking_findings", () => {
  const dir = makeRepo([
    { key: "fake:p0", findings: ".sweep/findings-fake-p0.json", mode: "p0" },
  ]);
  const { status, stdout, report } = runAggregate(dir);
  assert.equal(status, 1);
  assert.deepEqual(report.failed_reasons["fake:p0"], ["blocking_findings"]);
  assert.equal(report.gates[0].counts.P0, 1);
  assert.equal(report.gates[0].blocking, 1);
  assert.match(stdout, /fake:p0.*blocking_findings/);
});

test("all gates green exits 0 with a clean report", () => {
  const dir = makeRepo([
    { key: "fake:pass", findings: ".sweep/findings-fake-pass.json", mode: "pass" },
    { key: "fake:pass2", findings: ".sweep/findings-fake-pass2.json", mode: "pass" },
  ]);
  const { status, report } = runAggregate(dir);
  assert.equal(status, 0);
  assert.equal(report.failed, 0);
  assert.equal(report.passed, 2);
  assert.deepEqual(report.failed_reasons, {});
  assert.equal(typeof report.started_at, "number");
  for (const g of report.gates) {
    assert.equal(g.passed, true);
    assert.equal(g.exit_code, 0);
    assert.equal(g.findings_present, true);
    assert.equal(g.fresh, true);
    assert.equal(g.schema_valid, true);
    assert.equal(g.blocking, 0);
  }
});

test("a P2 finding BLOCKS — zero tolerance means no severity is advisory", () => {
  // Under the zero-tolerance release policy P0–P3 all block; lower-case
  // severities still count case-insensitively.
  const dir = makeRepo([
    { key: "fake:p2", findings: ".sweep/findings-fake-p2.json", mode: "p2" },
  ]);
  const { status, report } = runAggregate(dir);
  assert.equal(status, 1);
  assert.deepEqual(report.failed_reasons["fake:p2"], ["blocking_findings"]);
  assert.equal(report.gates[0].counts.P2, 1);
  assert.equal(report.gates[0].blocking, 1);
});

test("GATES entry referencing a nonexistent package.json script fails with missing_script", () => {
  const dir = makeRepo([
    { key: "fake:pass", findings: ".sweep/findings-fake-pass.json", mode: "pass" },
    { key: "fake:ghost", findings: ".sweep/findings-fake-ghost.json", mode: null },
  ]);
  const { status, stdout, report } = runAggregate(dir);
  assert.equal(status, 1);
  assert.deepEqual(report.failed_reasons["fake:ghost"], ["missing_script"]);
  const ghost = report.gates.find((g) => g.key === "fake:ghost");
  assert.equal(ghost.ran_ok, false);
  assert.equal(ghost.findings_present, false);
  // the healthy gate still ran and passed
  const ok = report.gates.find((g) => g.key === "fake:pass");
  assert.equal(ok.passed, true);
  assert.match(stdout, /fake:ghost.*missing_script/);
});

test("importing the module does not auto-execute the audit suite (guard)", () => {
  const res = spawnSync(
    process.execPath,
    ["-e", `import(${JSON.stringify(pathToFileURL(RUNNER).href)}).then(() => console.log("no-auto-exec"))`],
    { encoding: "utf8", timeout: 30_000 }
  );
  assert.equal(res.status, 0);
  assert.match(res.stdout, /no-auto-exec/);
});

test("real GATES list: agentic:release points at the hyphenated findings file and paths are unique", () => {
  const agentic = GATES.find((g) => g.key === "agentic:release");
  assert.equal(agentic.findings, ".sweep/findings-check-agentic-release.json");
  assert.ok(!agentic.findings.includes(":"), "findings filename must not contain a literal colon");
  const paths = GATES.map((g) => g.findings);
  assert.equal(new Set(paths).size, paths.length, "no two gates may share a findings file");
});

test("validateFindingsSchema unit checks", () => {
  assert.deepEqual(validateFindingsSchema({ findings: [] }), []);
  assert.deepEqual(validateFindingsSchema({ findings: [{ severity: "p1", any: 1 }] }), []);
  assert.ok(validateFindingsSchema([]).length > 0, "array document is invalid");
  assert.ok(validateFindingsSchema({}).length > 0, "missing findings array is invalid");
  assert.ok(validateFindingsSchema({ findings: [{}] }).length > 0, "entry without severity is invalid");
  assert.ok(validateFindingsSchema({ findings: [{ severity: "SEV1" }] }).length > 0, "unknown severity is invalid");
  assert.ok(validateFindingsSchema({ findings: ["x"] }).length > 0, "non-object entry is invalid");
});
