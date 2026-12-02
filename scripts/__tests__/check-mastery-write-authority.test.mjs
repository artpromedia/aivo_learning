/**
 * Tests for scripts/check-mastery-write-authority.mjs (CC-08).
 *
 * The gate's own --self-test proves mutation detection on synthetic trees;
 * this suite pins (1) that the self-test itself passes, (2) that the gate
 * PASSES on the repository as it stands (with the documented HOLD baseline
 * reported, not failing), (3) that --strict turns the baseline into
 * failures, and (4) the findings file schema run-all-audits consumes.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runChecks } from "../check-mastery-write-authority.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const GATE = path.join(ROOT, "scripts", "check-mastery-write-authority.mjs");

function run(args, { expectExit } = {}) {
  try {
    const stdout = execFileSync("node", [GATE, ...args], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    if (expectExit !== undefined && expectExit !== 0) assert.fail(`expected exit ${expectExit}, got 0`);
    return { code: 0, stdout, stderr: "" };
  } catch (err) {
    const code = err.status ?? 1;
    if (expectExit !== undefined) assert.equal(code, expectExit, String(err.stderr ?? err.stdout));
    return { code, stdout: String(err.stdout ?? ""), stderr: String(err.stderr ?? "") };
  }
}

test("--self-test detects every planted mutation", () => {
  const { stdout } = run(["--self-test"], { expectExit: 0 });
  assert.match(stdout, /self-test: \d+\/\d+ mutation cases detected/);
  assert.ok(!/^FAIL/m.test(stdout), stdout);
});

test("the gate passes on the current repository and reports the ratchet baseline as HOLDs", () => {
  const { stdout } = run([], { expectExit: 0 });
  assert.match(stdout, /PASS — only owning services mutate canonical Brain\/mastery fields/);
  assert.match(stdout, /HOLD CC-08-HOLD-FAMILY-BRAIN-APPROVAL/);
  assert.match(stdout, /HOLD CC-08-HOLD-WEB-HOMEWORK-WRITEBACK/);
  const findings = JSON.parse(readFileSync(path.join(ROOT, ".sweep", "findings-check-mastery-write-authority.json"), "utf8"));
  assert.equal(findings.script, "check-mastery-write-authority");
  assert.equal(typeof findings.summary.total, "number");
  assert.equal(findings.summary.p0, 0, JSON.stringify(findings.findings.filter((f) => f.severity === "P0")));
  // The release-gate engine blocks on ANY P0–P3 finding, so the ratchet baseline is evidence
  // under `holds`, never a finding, in the default mode; `--strict` promotes it (test below).
  assert.equal(findings.findings.length, 0, JSON.stringify(findings.findings));
  assert.ok(Array.isArray(findings.holds) && findings.holds.length > 0, "baseline HOLDs are recorded as evidence");
  assert.ok(findings.holds.every((h) => h.holdId && h.classification && h.file), "every HOLD is classified with an owner entry");
  assert.equal(findings.summary.holds, findings.holds.length);
});

test("--strict fails on the baseline (the target state once every HOLD is remediated)", () => {
  const { code, stderr } = run(["--strict"]);
  assert.equal(code, 1);
  assert.match(stderr, /HOLD CC-08-HOLD-/);
  const findings = JSON.parse(readFileSync(path.join(ROOT, ".sweep", "findings-check-mastery-write-authority.json"), "utf8"));
  assert.ok(findings.findings.length > 0 && findings.findings.every((f) => f.severity === "P1" && f.holdId), "strict mode promotes every HOLD to a P1 finding");
  assert.equal(findings.summary.strict, true);
  run([], { expectExit: 0 }); // leave the default-mode evidence behind for the release gate
});

test("the classified inventory and the gate agree on every baseline writer", () => {
  const inventoryPath = path.join(ROOT, "docs", "aivo-model-program", "evidence", "cc-08", "write-authority-inventory.json");
  if (!existsSync(inventoryPath)) return; // evidence bundle not generated in this checkout
  const inventory = JSON.parse(readFileSync(inventoryPath, "utf8"));
  const gateSrc = readFileSync(GATE, "utf8");
  for (const w of inventory.writers) {
    if (w.holdId) assert.ok(gateSrc.includes(w.holdId), `gate must ratchet ${w.holdId}`);
  }
});

test("a path that vanishes while the tree is walked is skipped, and a real writer beside it is still found", () => {
  // The auditor mutation suite plants and removes probe files in the real
  // tree while the test files run in parallel; the gate used to die with
  // ENOENT on a file it had listed a moment earlier. A dangling symlink is a
  // listed path that cannot be read, which reproduces that without a race.
  const root = mkdtempSync(path.join(os.tmpdir(), "mastery-authority-vanish-"));
  try {
    const dir = path.join(root, "apps", "web", "src", "app", "api");
    mkdirSync(dir, { recursive: true });
    symlinkSync(path.join(dir, "gone-before-read.ts"), path.join(dir, "__mutation_probe__.ts"));
    writeFileSync(path.join(dir, "writer.ts"), "export const run = (db, brainStates) => db.update(brainStates).set({});\n");
    const { failures } = runChecks(root, { known: [], structural: [] });
    assert.equal(failures.length, 1, JSON.stringify(failures));
    assert.match(failures[0], /apps\/web\/src\/app\/api\/writer\.ts/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
