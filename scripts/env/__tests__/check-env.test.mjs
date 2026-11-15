// `pnpm env:check:production` (scripts/env/check-env.mjs) and the secret
// preflight (scripts/ci/secret-preflight-live.mjs) must judge every matrix
// row the same way: whether it is required for an environment, its effective
// status, and which variables it stands for. check-env.mjs imports the
// preflight's rules; this suite fails when the two disagree on any row, on
// the committed matrix and on rows that exercise each rule (per-environment
// status, deprecated and documented_but_unused rows, conditional rows, name
// overrides).
//
// Run: node --test scripts/env/__tests__/check-env.test.mjs
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { planChecks, VALID_ENVS } from "../../ci/secret-preflight-live.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const SCRIPT = join(ROOT, "scripts/env/check-env.mjs");
const MATRIX_PATH = join(ROOT, "docs/devops/environment-credential-matrix.json");
const tmp = mkdtempSync(join(tmpdir(), "check-env-test-"));
after(() => rmSync(tmp, { recursive: true, force: true }));

function checkEnv(env, matrixPath, extraEnv = {}) {
  const r = spawnSync(process.execPath, [SCRIPT, "--env", env, "--matrix", matrixPath, "--json"], {
    env: { PATH: process.env.PATH, ...extraEnv },
    encoding: "utf8",
  });
  assert.ok(r.stdout, r.stderr);
  return JSON.parse(r.stdout);
}

/** Per row: required, effective status and names, as check-env reports them. */
function checkEnvRows(out) {
  const rows = new Map();
  for (const r of out.results) {
    const row = rows.get(r.id) ?? { required: r.required, status: r.rowStatus, names: [] };
    assert.equal(row.required, r.required, `${r.id}: one required verdict per row`);
    row.names.push(r.name);
    rows.set(r.id, row);
  }
  return rows;
}

/** Every disagreement between the preflight's plan and check-env's view. */
function disagreements(matrix, matrixPath, env, envVars = {}) {
  const ours = checkEnvRows(checkEnv(env, matrixPath, envVars));
  const problems = [];
  for (const plan of planChecks(matrix, env, envVars)) {
    const mine = ours.get(plan.id) ?? { required: false, status: undefined, names: [] };
    if (mine.required !== plan.required) problems.push(`${env} ${plan.id}: required check-env=${mine.required} preflight=${plan.required}`);
    if (plan.names.length && mine.status !== plan.status) problems.push(`${env} ${plan.id}: status check-env=${mine.status} preflight=${plan.status}`);
    if (JSON.stringify(mine.names) !== JSON.stringify(plan.names)) {
      problems.push(`${env} ${plan.id}: names check-env=${mine.names.join(",")} preflight=${plan.names.join(",")}`);
    }
  }
  return problems;
}

const RULE_ROWS = [
  { id: "T-001", name: "PROD_OPTIONAL", category: "t", requiredEnvironments: ["staging", "production"], status: { production: "optional", default: "missing" } },
  { id: "T-002", name: "PROD_MISSING", category: "t", requiredEnvironments: ["staging", "production"], status: { production: "missing", default: "present" } },
  { id: "T-003", name: "OLD_THING", category: "t", requiredEnvironments: ["production"], status: "deprecated" },
  { id: "T-004", name: "UNUSED_THING", category: "t", requiredEnvironments: ["production"], status: "documented_but_unused" },
  { id: "BILL-006", name: "Razorpay / M-Pesa keys", category: "t", requiredEnvironments: ["production"], status: "present", conditionalOn: { env: "AIVO_ALT_PAYMENTS", notEquals: "disabled" } },
  { id: "ID-009", name: "Google OAuth (client id + secret)", category: "t", requiredEnvironments: ["production"], status: "present" },
  { id: "T-005", name: "A_KEY / B_KEY (bundled)", category: "t", requiredEnvironments: ["development"], status: "unsafe_default" },
];
const RULE_MATRIX_PATH = join(tmp, "matrix.json");
writeFileSync(RULE_MATRIX_PATH, JSON.stringify({ credentials: RULE_ROWS }));

test("check-env and the preflight agree on every row of the committed matrix, in every environment", () => {
  const matrix = JSON.parse(readFileSync(MATRIX_PATH, "utf8"));
  for (const env of VALID_ENVS) {
    assert.deepEqual(disagreements(matrix, MATRIX_PATH, env), [], env);
    assert.deepEqual(disagreements(matrix, MATRIX_PATH, env, { AIVO_ALT_PAYMENTS: "disabled" }), [], `${env}, alt payments attested off`);
  }
});

test("check-env and the preflight agree on rows exercising each rule", () => {
  const matrix = { credentials: RULE_ROWS };
  for (const env of VALID_ENVS) {
    assert.deepEqual(disagreements(matrix, RULE_MATRIX_PATH, env), [], env);
    assert.deepEqual(disagreements(matrix, RULE_MATRIX_PATH, env, { AIVO_ALT_PAYMENTS: "disabled" }), [], env);
  }
});

test("per-environment status, deprecated, conditional and override rows, as production sees them", () => {
  const out = checkEnv("production", RULE_MATRIX_PATH);
  const rows = checkEnvRows(out);
  assert.equal(rows.get("T-001").required, false, "production: optional is not required");
  assert.equal(rows.get("T-002").required, true);
  assert.equal(rows.get("T-003").required, false, "deprecated rows are not required");
  assert.equal(rows.get("T-004").required, false, "documented_but_unused rows are not required");
  assert.equal(rows.get("BILL-006").required, true, "a conditional row is required while its condition holds");
  assert.deepEqual(rows.get("BILL-006").names, ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "MPESA_CONSUMER_KEY", "MPESA_CONSUMER_SECRET"]);
  assert.deepEqual(rows.get("ID-009").names, ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"], "bundled display names expand through the overrides");
  assert.ok(
    out.strictFailureDetails.some((f) => f.id === "T-002" && f.reason === "missing_status"),
    "the strict gate reads the production status of a per-environment row",
  );
  assert.ok(!out.strictFailureDetails.some((f) => f.id === "T-001"), "an optional production row raises no strict finding");

  const staging = checkEnvRows(checkEnv("staging", RULE_MATRIX_PATH));
  assert.equal(staging.get("T-001").required, true, "staging falls back to the default status");

  const attested = checkEnvRows(checkEnv("production", RULE_MATRIX_PATH, { AIVO_ALT_PAYMENTS: "disabled" }));
  assert.equal(attested.get("BILL-006").required, false, "an attested-off condition releases the row");
});

test("the inventory prints a per-environment status without [object Object]", () => {
  const r = spawnSync(process.execPath, [SCRIPT, "--inventory", "--matrix", RULE_MATRIX_PATH], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /PROD_OPTIONAL .*\{"production":"optional","default":"missing"\}/);
  assert.doesNotMatch(r.stdout, /\[object Object\]/);
});
