/**
 * The unit tests beside the E2E helpers (e2e/utils/*.test.ts) must run in a
 * required CI job. Before this pin no job ran them (invitation-lease.test.ts
 * existed and nothing executed it).
 *
 * Run: node --test scripts/__tests__/e2e-helper-tests-ci.test.mjs
 * (also run by release:gate:meta)
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PYTHON = process.platform === "win32" ? "python" : "python3";

function loadCi() {
  const res = spawnSync(
    PYTHON,
    ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", join(ROOT, ".github/workflows/ci.yml")],
    { encoding: "utf8" },
  );
  assert.equal(res.status, 0, res.stderr);
  return JSON.parse(res.stdout);
}

test("e2e/utils holds helper unit tests for the lease, the enquiry stack and the lesson waits", () => {
  const tests = readdirSync(join(ROOT, "e2e/utils")).filter((f) => f.endsWith(".test.ts"));
  for (const expected of ["invitation-lease.test.ts", "public-enquiry-stack.test.ts", "learner-shell.test.ts"]) {
    assert.ok(tests.includes(expected), `e2e/utils/${expected} exists`);
  }
});

test("ci.yml verify-static installs the e2e package and runs every e2e/utils/*.test.ts with node --test", () => {
  const steps = loadCi().jobs["verify-static"].steps;
  const installAt = steps.findIndex(
    (s) => s["working-directory"] === "e2e" && /\bnpm (install|ci)\b/.test(String(s.run ?? "")),
  );
  const runAt = steps.findIndex(
    (s) => s["working-directory"] === "e2e" && /utils\/\*\.test\.ts/.test(String(s.run ?? "")) && /node --test/.test(String(s.run ?? "")),
  );
  assert.ok(installAt >= 0, "an npm install step in e2e/");
  assert.ok(runAt > installAt, "a node --test step over utils/*.test.ts after the install");
  const run = String(steps[runAt].run);
  assert.match(run, /set -euo pipefail/);
  assert.match(run, /exit 1/, "an empty glob fails the step instead of passing it");
  assert.equal(steps[runAt]["continue-on-error"], undefined, "the step is blocking");
  assert.equal(steps[runAt].if, undefined, "the step always runs");
});
