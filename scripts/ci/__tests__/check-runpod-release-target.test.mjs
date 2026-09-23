/**
 * check-runpod-release-target.test.mjs — the C01 gate must refuse every
 * planted placeholder class, accept the committed templates in the default
 * lane, refuse them under --deployable while real inputs are missing, and
 * the retired provision.mjs lane must refuse `apply` before touching any
 * credential.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CLI,
  ROOT,
  inventoryCheck,
  plantedCases,
  runPython,
  runSelfTest,
  templateCheck,
} from "../check-runpod-release-target.mjs";

const SCRIPT = path.join(ROOT, "scripts", "ci", "check-runpod-release-target.mjs");
const PROVISION = path.join(ROOT, "infra", "runpod", "provision.mjs");
const FLEET = path.join(ROOT, "infra", "runpod", "fleet.json");

function cleanEnv(extra = {}) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !/^(AIVO_|RUNPOD_)/.test(k)),
  );
  return { ...env, ...extra };
}

test("the python CLI is where the rules live and it is reachable", () => {
  assert.ok(fs.existsSync(CLI));
  const run = runPython(["inventory", "--check", "--summary-only"]);
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.json.kind, "aivo.executable-target-inventory/1");
  assert.deepEqual(run.json.issues, []);
});

test("self-test refuses every planted placeholder class and accepts the control", () => {
  const self = runSelfTest();
  assert.deepEqual(self.problems, []);
  assert.ok(self.detail.some((d) => d.includes("zero-digest")));
  assert.ok(self.detail.some((d) => d.includes("mutable-tag")));
  assert.ok(self.detail.some((d) => d.includes("fixture-host")));
  assert.ok(self.detail.some((d) => d.includes("wrong-environment-url")));
  assert.ok(self.detail.some((d) => d.includes("inline-deployment-id")));
  assert.ok(self.detail.some((d) => d.includes("refused under --deployable")));
});

test("planted cases are written outside the repository and never touch the source template", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rt-planted-"));
  const before = fs.readFileSync(path.join(ROOT, "infra/runpod/deployments/dual-model/aivo-ali-inference-tutor-a.json"), "utf8");
  try {
    const cases = plantedCases(dir);
    assert.ok(cases.length >= 7);
    for (const c of cases) assert.ok(c.file.startsWith(dir));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const after = fs.readFileSync(path.join(ROOT, "infra/runpod/deployments/dual-model/aivo-ali-inference-tutor-a.json"), "utf8");
  assert.equal(before, after);
});

test("default lane passes on the repository; --deployable refuses with unresolved findings", () => {
  const lenient = templateCheck({ deployable: false });
  assert.deepEqual(lenient.findings, []);
  assert.equal(lenient.report.outcome, "ok");
  for (const row of lenient.report.rows) {
    assert.ok(["unpinned", "unresolved", "resolved"].includes(row.status), `${row.path}: ${row.status}`);
    for (const u of row.unresolved ?? []) assert.ok(u.producer && u.requiredAction, `${row.path} ${u.field}`);
  }
  const strict = templateCheck({ deployable: true });
  assert.equal(strict.ok, false);
  assert.ok(strict.findings.every((f) => f.rule === "RELEASE-TARGET-UNRESOLVED" || f.rule === "RELEASE-TARGET-REFUSED"));
  assert.ok(strict.findings.some((f) => f.rule === "RELEASE-TARGET-UNRESOLVED"));
  const inventory = inventoryCheck();
  assert.equal(inventory.ok, true);
  assert.ok(inventory.summary.unresolvedExecutable > 0, "the inventory reports the honest HOLD state");
});

test("the wrapper's exit codes: --self-test 0, default 0 with --json, --deployable 1", () => {
  const self = spawnSync("node", [SCRIPT, "--self-test"], { env: cleanEnv(), encoding: "utf8" });
  assert.equal(self.status, 0, self.stdout + self.stderr);
  assert.match(self.stdout, /self-test PASS/);
  const lenient = spawnSync("node", [SCRIPT, "--json"], { env: cleanEnv(), encoding: "utf8" });
  assert.equal(lenient.status, 0, lenient.stdout + lenient.stderr);
  const doc = JSON.parse(lenient.stdout);
  assert.equal(doc.script, "check-runpod-release-target");
  assert.equal(doc.summary.total, 0);
  assert.equal(doc.check.kind, "aivo.release-target-check/1");
  const strict = spawnSync("node", [SCRIPT, "--deployable", "--json"], { env: cleanEnv(), encoding: "utf8" });
  assert.equal(strict.status, 1);
  const strictDoc = JSON.parse(strict.stdout);
  assert.ok(strictDoc.findings.some((f) => f.rule === "RELEASE-TARGET-UNRESOLVED"));
  assert.doesNotMatch(strict.stdout, /rpa_[A-Za-z0-9]{16,}/);
});

test("provision.mjs apply is refused before any credential is read, and prints the canonical command", () => {
  const refused = spawnSync("node", [PROVISION, "apply"], { env: cleanEnv(), encoding: "utf8" });
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /retired/);
  assert.match(refused.stderr, /release_target\.py/);
  assert.match(refused.stderr, /supervisor run/);
  assert.doesNotMatch(refused.stderr, /RUNPOD_API_KEY is not set/);
  // P09: the former acknowledgement is an environment marker — it no longer
  // admits a paid create; apply is refused before the credential is read
  const acknowledged = spawnSync("node", [PROVISION, "apply"], {
    env: cleanEnv({
      AIVO_RUNPOD_LEGACY_PROVISION: "I-UNDERSTAND-THIS-LANE-IS-RETIRED",
      RUNPOD_API_KEY: "rpa_" + "X".repeat(24),
    }),
    encoding: "utf8",
  });
  assert.equal(acknowledged.status, 1);
  assert.match(acknowledged.stderr, /no longer accepted/);
  assert.doesNotMatch(acknowledged.stderr, /RUNPOD_API_KEY is not set/);
  assert.doesNotMatch(acknowledged.stdout + acknowledged.stderr, /rpa_X{24}/);
  // read-only commands keep working but announce the legacy lane (and still need the key)
  const plan = spawnSync("node", [PROVISION, "plan"], { env: cleanEnv(), encoding: "utf8" });
  assert.equal(plan.status, 1);
  assert.match(plan.stderr, /RUNPOD_API_KEY is not set/);
  const usage = spawnSync("node", [PROVISION, "delete-everything"], { env: cleanEnv(), encoding: "utf8" });
  assert.equal(usage.status, 1);
  assert.match(usage.stderr, /usage/);
});

test("fleet.json marks every specialist/overflow entry and the pool pods retired-do-not-apply", () => {
  const fleet = JSON.parse(fs.readFileSync(FLEET, "utf8"));
  for (const endpoint of fleet.serverless) {
    assert.equal(endpoint.provisioningLane, "retired-do-not-apply", endpoint.name);
  }
  for (const name of ["aivo-tutor-a", "aivo-tutor-b", "aivo-reasoner-a", "aivo-reasoner-b"]) {
    const pod = fleet.pods.find((p) => p.name === name);
    assert.equal(pod?.provisioningLane, "retired-do-not-apply", name);
  }
  assert.ok(fleet.notes.some((n) => n.includes("retired-do-not-apply")));
  // the generated-targets directory is git-ignored except for its README
  const ignore = fs.readFileSync(path.join(ROOT, "infra", "runpod", "release-targets", ".gitignore"), "utf8");
  assert.ok(ignore.includes("*") && ignore.includes("!README.md"));
});

test("this test file is next to the script it exercises", () => {
  assert.equal(path.basename(fileURLToPath(import.meta.url)), "check-runpod-release-target.test.mjs");
});
