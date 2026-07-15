// Meta-tests for the zero-tolerance release-gate engine.
//
// These pin the failure semantics of scripts/release-gate/core.mjs itself:
// a gate that exits nonzero, produces no evidence, produces stale evidence,
// produces malformed JSON, produces schema-invalid findings, or reports a
// finding at ANY severity (P0, P1, P2, P3) must block the release. If any
// of these regress, release certification is meaningless — so the engine
// has its own test suite.
//
// Run: node --test scripts/release-gate/__tests__/

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync, utimesSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import {
  tallyFindings,
  evaluateGate,
  validateFindingsDocument,
  runGate,
  runGates,
  buildReport,
  renderMarkdownSummary,
  SEVERITIES,
} from "../core.mjs";

function tempDir() {
  return mkdtempSync(join(tmpdir(), "release-gate-meta-"));
}

function writeFindings(dir, name, doc) {
  const p = join(dir, name);
  writeFileSync(p, typeof doc === "string" ? doc : JSON.stringify(doc), "utf8");
  return p;
}

const CLEAN_DOC = { script: "fixture", findings: [], summary: { total: 0 } };

function findingsDoc(severity) {
  return {
    script: "fixture",
    findings: [{ severity, file: "src/x.ts", line: 1, message: "fixture finding" }],
  };
}

// A fixture gate command that writes a findings file and exits with a code.
// Runs through the real execSync path so freshness (mtime) is genuine.
function fixtureGate(dir, { name, doc, exitCode = 0, skipWrite = false }) {
  const findingsPath = join(dir, `${name}.json`);
  const script = join(dir, `${name}.cjs`);
  const body = [
    skipWrite
      ? "// intentionally writes no evidence"
      : `require("node:fs").writeFileSync(${JSON.stringify(findingsPath)}, ${JSON.stringify(
          typeof doc === "string" ? doc : JSON.stringify(doc)
        )});`,
    `process.exit(${exitCode});`,
  ].join("\n");
  writeFileSync(script, body, "utf8");
  return { key: name, command: `node ${script}`, findings: findingsPath };
}

// ── severity blocking: every one of P0, P1, P2, P3 blocks ───────────────────

for (const sev of SEVERITIES) {
  test(`a single ${sev} finding blocks the gate`, () => {
    const dir = tempDir();
    try {
      const gate = fixtureGate(dir, { name: `sev-${sev}`, doc: findingsDoc(sev) });
      const [result] = runGates([gate], { repoRoot: dir });
      assert.equal(result.passed, false, `${sev} must block`);
      assert.equal(result.counts[sev], 1);
      assert.ok(
        result.blockers.some((b) => b.includes(`${sev} finding`)),
        `blockers must name the ${sev} finding: ${JSON.stringify(result.blockers)}`
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

test("lower-case severities are normalized and still block", () => {
  const dir = tempDir();
  try {
    const gate = fixtureGate(dir, { name: "sev-lower", doc: findingsDoc("p3") });
    const [result] = runGates([gate], { repoRoot: dir });
    assert.equal(result.passed, false);
    assert.equal(result.counts.P3, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ── nonzero child exit blocks even with clean findings ──────────────────────

test("nonzero child exit blocks even when the findings file is clean", () => {
  const dir = tempDir();
  try {
    const gate = fixtureGate(dir, { name: "exit-1", doc: CLEAN_DOC, exitCode: 1 });
    const [result] = runGates([gate], { repoRoot: dir });
    assert.equal(result.passed, false);
    assert.equal(result.exitCode, 1);
    assert.ok(result.blockers.some((b) => b.includes("exited nonzero")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("launch failure (missing binary) blocks", () => {
  const dir = tempDir();
  try {
    const findingsPath = writeFindings(dir, "launch.json", CLEAN_DOC);
    const gate = {
      key: "launch-fail",
      command: "definitely-not-a-real-binary-xyz --flag",
      findings: findingsPath,
    };
    const [result] = runGates([gate], { repoRoot: dir });
    assert.equal(result.passed, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ── missing evidence blocks ──────────────────────────────────────────────────

test("missing evidence (gate never writes findings) blocks", () => {
  const dir = tempDir();
  try {
    const gate = fixtureGate(dir, { name: "no-evidence", skipWrite: true });
    const [result] = runGates([gate], { repoRoot: dir });
    assert.equal(result.passed, false);
    assert.equal(result.findingsPresent, false);
    assert.ok(result.blockers.some((b) => b.includes("missing evidence")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ── stale evidence blocks ────────────────────────────────────────────────────

test("stale evidence (findings file predates the run) blocks", () => {
  const dir = tempDir();
  try {
    // Evidence written BEFORE the run, and the gate does not refresh it.
    const findingsPath = writeFindings(dir, "stale.json", CLEAN_DOC);
    const old = (Date.now() - 60 * 60 * 1000) / 1000; // one hour ago
    utimesSync(findingsPath, old, old);
    const gate = { key: "stale", command: "node -e \"process.exit(0)\"", findings: findingsPath };
    const [result] = runGates([gate], { repoRoot: dir });
    assert.equal(result.passed, false);
    assert.equal(result.findingsFresh, false);
    assert.ok(result.blockers.some((b) => b.includes("stale evidence")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ── malformed JSON blocks ────────────────────────────────────────────────────

test("malformed findings JSON blocks", () => {
  const dir = tempDir();
  try {
    const gate = fixtureGate(dir, { name: "bad-json", doc: "{ not json ][" });
    const [result] = runGates([gate], { repoRoot: dir });
    assert.equal(result.passed, false);
    assert.ok(result.parseError, "parse error must be captured");
    assert.ok(result.blockers.some((b) => b.includes("malformed findings JSON")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ── invalid schema blocks ────────────────────────────────────────────────────

test("findings document without a findings array blocks", () => {
  const dir = tempDir();
  try {
    const gate = fixtureGate(dir, { name: "no-array", doc: { script: "x", summary: {} } });
    const [result] = runGates([gate], { repoRoot: dir });
    assert.equal(result.passed, false);
    assert.ok(result.blockers.some((b) => b.includes("invalid findings schema")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("finding with an unknown severity blocks as schema-invalid", () => {
  const dir = tempDir();
  try {
    const doc = { script: "x", findings: [{ severity: "CRITICAL", file: "a", line: 1 }] };
    const gate = fixtureGate(dir, { name: "bad-sev", doc });
    const [result] = runGates([gate], { repoRoot: dir });
    assert.equal(result.passed, false);
    assert.ok(result.blockers.some((b) => b.includes("invalid findings schema")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("finding missing severity entirely blocks as schema-invalid", () => {
  const doc = { findings: [{ file: "a", line: 1 }] };
  const { valid, errors } = validateFindingsDocument(doc);
  assert.equal(valid, false);
  assert.ok(errors[0].includes("severity"));
});

test("top-level array instead of object is schema-invalid", () => {
  const { valid } = validateFindingsDocument([{ severity: "P0" }]);
  assert.equal(valid, false);
});

// ── the clean path passes ────────────────────────────────────────────────────

test("clean gate (exit 0, fresh valid evidence, zero findings) passes", () => {
  const dir = tempDir();
  try {
    const gate = fixtureGate(dir, { name: "clean", doc: CLEAN_DOC });
    const [result] = runGates([gate], { repoRoot: dir });
    assert.equal(result.passed, true, JSON.stringify(result.blockers));
    assert.deepEqual(result.counts, { P0: 0, P1: 0, P2: 0, P3: 0 });
    assert.equal(result.findingsFresh, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ── evaluateGate unit coverage (no allowlist/waiver escape hatch) ────────────

test("evaluateGate has no severity that is advisory", () => {
  for (const sev of SEVERITIES) {
    const tally = {
      counts: { P0: 0, P1: 0, P2: 0, P3: 0, [sev]: 1 },
      present: true,
      fresh: true,
      parseError: null,
      schemaErrors: [],
    };
    const verdict = evaluateGate({ key: "x", exitCode: 0, ranOk: true, tally });
    assert.equal(verdict.passed, false, `${sev} must not be advisory`);
  }
});

test("report and summary reflect blockers", () => {
  const dir = tempDir();
  try {
    const gates = [
      fixtureGate(dir, { name: "ok", doc: CLEAN_DOC }),
      fixtureGate(dir, { name: "bad", doc: findingsDoc("P2") }),
    ];
    const results = runGates(gates, { repoRoot: dir });
    const report = buildReport(results, { generatedAt: "2026-01-01T00:00:00.000Z" });
    assert.equal(report.total, 2);
    assert.equal(report.passed, 1);
    assert.equal(report.failed, 1);
    assert.equal(report.generated_at, "2026-01-01T00:00:00.000Z");
    const md = renderMarkdownSummary(results);
    assert.ok(md.includes("Blocking gates"));
    assert.ok(md.includes("unresolved P2"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ── tallyFindings behavior on filesystem edge cases ─────────────────────────

test("tallyFindings marks absent file as not-present", () => {
  const dir = tempDir();
  try {
    mkdirSync(join(dir, "empty"), { recursive: true });
    const tally = tallyFindings(join(dir, "empty", "nope.json"), { runStartMs: Date.now() });
    assert.equal(tally.present, false);
    assert.equal(tally.fresh, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
