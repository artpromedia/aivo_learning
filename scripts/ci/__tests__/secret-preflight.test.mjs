// =============================================================================
// secret-preflight.test.mjs
// -----------------------------------------------------------------------------
// Offline unit tests for the PARSING/DECISION logic of
// scripts/ci/secret-preflight-live.mjs: which rows are required per
// environment, string vs per-env status handling, name expansion, shape
// semantics, conditional (BILL-006) gating, and the skip-live escape hatch.
// Pure logic only — probes are stubbed, NO live calls, no secrets.
//
// Run: node --test scripts/ci/__tests__/secret-preflight.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  effectiveStatus,
  expandNames,
  isRowRequired,
  rowConditionActive,
  planChecks,
  shapeIssue,
  crossFieldIssues,
  runPreflight,
  ROW_NAME_OVERRIDES,
  PIPELINE_ONLY_ROWS,
} from "../secret-preflight-live.mjs";

/* ------------------------------ fixtures -------------------------------- */

function fixtureMatrix() {
  return {
    credentials: [
      {
        id: "DB-001",
        name: "DATABASE_URL",
        requiredEnvironments: ["development", "staging", "production"],
        secret: true,
        status: "missing",
      },
      {
        id: "BILL-001",
        name: "STRIPE_SECRET_KEY",
        requiredEnvironments: ["staging", "production"],
        secret: true,
        status: "missing",
      },
      {
        id: "BILL-006",
        name: "RAZORPAY_* / MPESA_* (alt payment providers)",
        requiredEnvironments: ["production"],
        secret: true,
        status: "missing",
        conditionalOn: { env: "AIVO_ALT_PAYMENTS", notEquals: "disabled" },
      },
      {
        id: "OPT-001",
        name: "GEOCODIO_API_KEY",
        requiredEnvironments: ["production"],
        secret: true,
        status: "optional",
      },
      {
        id: "ENVOBJ-001",
        name: "PER_ENV_STATUS_VAR",
        requiredEnvironments: ["staging", "production"],
        secret: true,
        // per-env status object form (schema statusPerEnvironment)
        status: { staging: "present", production: "missing" },
      },
      {
        id: "K8S-001",
        name: "STAGING_KUBE_CONFIG",
        requiredEnvironments: ["staging"],
        secret: true,
        status: "present",
      },
      {
        id: "ID-003",
        name: "JWT_PRIVATE_KEY / JWT_PUBLIC_KEY (JWT_KEY_DIR)",
        requiredEnvironments: ["production"],
        secret: true,
        status: "present",
      },
    ],
  };
}

function writeFixture(matrix) {
  const dir = mkdtempSync(join(tmpdir(), "preflight-test-"));
  const path = join(dir, "matrix.json");
  writeFileSync(path, JSON.stringify(matrix));
  return { dir, path };
}

/** Stub probe registry: every family passes (or fails when told to). */
function stubProbes(outcome = { ok: true, method: "stub" }) {
  return new Proxy({}, { get: () => async () => outcome });
}

/* ---------------------------- effectiveStatus ---------------------------- */

test("effectiveStatus: plain string statuses pass through", () => {
  assert.equal(effectiveStatus("missing", "production"), "missing");
  assert.equal(effectiveStatus("present", "staging"), "present");
});

test("effectiveStatus: per-environment object selects the env key", () => {
  const st = { staging: "present", production: "missing" };
  assert.equal(effectiveStatus(st, "staging"), "present");
  assert.equal(effectiveStatus(st, "production"), "missing");
});

test("effectiveStatus: per-environment object falls back to default, then unknown", () => {
  assert.equal(effectiveStatus({ default: "present" }, "production"), "present");
  assert.equal(effectiveStatus({ staging: "present" }, "production"), "unknown");
  assert.equal(effectiveStatus(null, "production"), "unknown");
  assert.equal(effectiveStatus(42, "production"), "unknown");
});

/* ------------------------------ expandNames ------------------------------ */

test("expandNames: bundled names split on slash, parentheticals dropped", () => {
  assert.deepEqual(expandNames("JWT_PRIVATE_KEY / JWT_PUBLIC_KEY (JWT_KEY_DIR)"), [
    "JWT_PRIVATE_KEY",
    "JWT_PUBLIC_KEY",
  ]);
  assert.deepEqual(expandNames("DATABASE_URL"), ["DATABASE_URL"]);
  assert.deepEqual(expandNames("lowercase_not_a_var"), []);
});

test("ROW_NAME_OVERRIDES covers rows whose display name is not machine-expandable", () => {
  assert.deepEqual(ROW_NAME_OVERRIDES["ID-009"], ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]);
  assert.ok(ROW_NAME_OVERRIDES["ID-015"].includes("CLASSLINK_CLIENT_SECRET"));
  assert.ok(ROW_NAME_OVERRIDES["BILL-006"].includes("MPESA_CONSUMER_KEY"));
});

/* ----------------------------- isRowRequired ----------------------------- */

test("isRowRequired: required env list gates the row", () => {
  const m = fixtureMatrix();
  const bill = m.credentials.find((c) => c.id === "BILL-001");
  assert.equal(isRowRequired(bill, "production"), true);
  assert.equal(isRowRequired(bill, "staging"), true);
  assert.equal(isRowRequired(bill, "development"), false);
});

test("isRowRequired: optional/deprecated statuses are never required", () => {
  const m = fixtureMatrix();
  const opt = m.credentials.find((c) => c.id === "OPT-001");
  assert.equal(isRowRequired(opt, "production"), false);
  assert.equal(isRowRequired({ ...opt, status: "deprecated" }, "production"), false);
  assert.equal(isRowRequired({ ...opt, status: "documented_but_unused" }, "production"), false);
});

test("isRowRequired: per-env status object still gates required-ness by env list", () => {
  const m = fixtureMatrix();
  const row = m.credentials.find((c) => c.id === "ENVOBJ-001");
  assert.equal(isRowRequired(row, "staging"), true);
  assert.equal(isRowRequired(row, "production"), true);
  assert.equal(isRowRequired(row, "development"), false);
  // per-env optional wins for that env only
  const row2 = { ...row, status: { staging: "optional", production: "missing" } };
  assert.equal(isRowRequired(row2, "staging"), false);
  assert.equal(isRowRequired(row2, "production"), true);
});

/* --------------------------- conditional rows ---------------------------- */

test("BILL-006: conditional row is required unless the attestation env is set", () => {
  const m = fixtureMatrix();
  const row = m.credentials.find((c) => c.id === "BILL-006");
  assert.equal(rowConditionActive(row, {}), true);
  assert.equal(isRowRequired(row, "production", {}), true);
  assert.equal(rowConditionActive(row, { AIVO_ALT_PAYMENTS: "disabled" }), false);
  assert.equal(isRowRequired(row, "production", { AIVO_ALT_PAYMENTS: "disabled" }), false);
  // and it is never required outside production regardless
  assert.equal(isRowRequired(row, "staging", {}), false);
});

test("rowConditionActive: equals form and missing condition", () => {
  assert.equal(rowConditionActive({ conditionalOn: { env: "X", equals: "on" } }, { X: "on" }), true);
  assert.equal(rowConditionActive({ conditionalOn: { env: "X", equals: "on" } }, {}), false);
  assert.equal(rowConditionActive({}, {}), true);
});

/* ------------------------------- planChecks ------------------------------ */

test("planChecks: pipeline-only rows are excluded, probes are attached", () => {
  const m = fixtureMatrix();
  const checks = planChecks(m, "production", {});
  const ids = checks.map((c) => c.id);
  assert.ok(!ids.includes("K8S-001"), "pipeline-only row must not be gated here");
  assert.ok(PIPELINE_ONLY_ROWS.has("K8S-001"));
  const db = checks.find((c) => c.id === "DB-001");
  assert.equal(db.probe, "postgres");
  assert.equal(db.required, true);
  const bill = checks.find((c) => c.id === "BILL-001");
  assert.equal(bill.probe, "stripe");
});

/* -------------------------------- shapes -------------------------------- */

test("shapeIssue: stripe key mode must match the environment", () => {
  assert.equal(shapeIssue("STRIPE_SECRET_KEY", "sk_live_x", "production"), null);
  assert.match(shapeIssue("STRIPE_SECRET_KEY", "sk_test_x", "production"), /sk_live_/);
  assert.match(shapeIssue("STRIPE_SECRET_KEY", "sk_live_x", "staging"), /sk_test_/);
  assert.equal(shapeIssue("STRIPE_SECRET_KEY", "sk_test_x", "staging"), null);
});

test("shapeIssue: placeholders and short secrets are rejected", () => {
  assert.match(shapeIssue("COOKIE_SECRET", "dev-cookie", "production"), /placeholder/);
  assert.match(shapeIssue("COOKIE_SECRET", "short", "production"), /32 chars/);
  assert.equal(shapeIssue("COOKIE_SECRET", "x".repeat(40), "production"), null);
});

test("shapeIssue: CORS_ORIGINS environment separation", () => {
  assert.equal(
    shapeIssue("CORS_ORIGINS", "https://app.aivolearning.com,https://admin.aivolearning.com", "production"),
    null,
  );
  assert.match(shapeIssue("CORS_ORIGINS", "https://app.staging.aivolearning.com", "production"), /staging host/);
  assert.match(shapeIssue("CORS_ORIGINS", "https://app.aivolearning.com", "staging"), /non-staging/);
  assert.match(shapeIssue("CORS_ORIGINS", "http://app.aivolearning.com", "production"), /non-https/);
  assert.match(shapeIssue("CORS_ORIGINS", "https://*.aivolearning.com", "production"), /wildcard/);
  assert.match(shapeIssue("CORS_ORIGINS", "", "production"), /empty/);
});

test("shapeIssue: 32-byte base64 keys", () => {
  const good = Buffer.alloc(32, 7).toString("base64");
  assert.equal(shapeIssue("MFA_ENCRYPTION_KEY", good, "production"), null);
  assert.match(shapeIssue("MFA_ENCRYPTION_KEY", "dG9vc2hvcnQ=", "production"), /32-byte/);
});

test("shapeIssue: localhost URLs rejected outside development", () => {
  assert.match(shapeIssue("DATABASE_URL", "postgres://u:p@localhost:5432/db", "production"), /local development/);
  assert.equal(shapeIssue("DATABASE_URL", "postgres://u:p@localhost:5432/db", "development"), null);
});

/* ---------------------------- cross-field rules --------------------------- */

test("crossFieldIssues: INTERNAL_SERVICE_KEY must equal INTERNAL_SERVICE_TOKEN", () => {
  assert.equal(crossFieldIssues({ INTERNAL_SERVICE_TOKEN: "a".repeat(32), INTERNAL_SERVICE_KEY: "a".repeat(32) }).length, 0);
  const issues = crossFieldIssues({ INTERNAL_SERVICE_TOKEN: "a".repeat(32), INTERNAL_SERVICE_KEY: "b".repeat(32) });
  assert.equal(issues.length, 1);
  assert.equal(issues[0].id, "ID-005");
});

/* ------------------------------ runPreflight ----------------------------- */

test("runPreflight: required missing row fails and lists its id", async () => {
  const { dir, path } = writeFixture(fixtureMatrix());
  try {
    const out = await runPreflight({
      env: "staging",
      matrixPath: path,
      envVars: { STRIPE_SECRET_KEY: "sk_test_abc", PER_ENV_STATUS_VAR: "x".repeat(40) },
      probes: stubProbes(),
    });
    assert.ok(out.failedRows.includes("DB-001"), "DATABASE_URL missing must fail DB-001");
    assert.ok(!out.failedRows.includes("BILL-001"), "present+probed row must not fail");
    assert.ok(!out.failedRows.includes("BILL-006"), "production-only row must not gate staging");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("runPreflight: live probe failure fails the row", async () => {
  const { dir, path } = writeFixture(fixtureMatrix());
  try {
    const out = await runPreflight({
      env: "staging",
      matrixPath: path,
      envVars: {
        DATABASE_URL: "postgres://u:p@db.internal:5432/aivo",
        STRIPE_SECRET_KEY: "sk_test_abc",
        PER_ENV_STATUS_VAR: "x".repeat(40),
      },
      probes: stubProbes({ ok: false, detail: "stub failure" }),
    });
    assert.ok(out.failedRows.includes("DB-001"));
    assert.ok(out.failedRows.includes("BILL-001"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("runPreflight: AIVO_PREFLIGHT_SKIP_LIVE honored ONLY for development", async () => {
  const { dir, path } = writeFixture(fixtureMatrix());
  const envVars = {
    AIVO_PREFLIGHT_SKIP_LIVE: "1",
    DATABASE_URL: "postgres://u:p@db.internal:5432/aivo",
    STRIPE_SECRET_KEY: "sk_test_abc",
    PER_ENV_STATUS_VAR: "x".repeat(40),
  };
  const failingProbes = stubProbes({ ok: false, detail: "stub failure" });
  try {
    const dev = await runPreflight({ env: "development", matrixPath: path, envVars, probes: failingProbes });
    assert.equal(dev.skipLive, true);
    assert.ok(!dev.failedRows.includes("DB-001"), "development skip-live must bypass probes");

    const prod = await runPreflight({ env: "production", matrixPath: path, envVars, probes: failingProbes });
    assert.equal(prod.skipLive, false);
    assert.equal(prod.skipLiveIgnored, true, "production must report the ignored escape hatch");
    assert.ok(prod.failedRows.includes("DB-001"), "production must still run (failing) probes");

    const stg = await runPreflight({ env: "staging", matrixPath: path, envVars, probes: failingProbes });
    assert.equal(stg.skipLive, false, "staging must not honor the escape hatch");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("runPreflight: BILL-006 attestation relaxes only the conditional row", async () => {
  const { dir, path } = writeFixture(fixtureMatrix());
  try {
    const out = await runPreflight({
      env: "production",
      matrixPath: path,
      envVars: {
        AIVO_ALT_PAYMENTS: "disabled",
        DATABASE_URL: "postgres://u:p@db.internal:5432/aivo",
        STRIPE_SECRET_KEY: "sk_live_abc",
        PER_ENV_STATUS_VAR: "x".repeat(40),
      },
      probes: stubProbes(),
    });
    assert.ok(!out.failedRows.includes("BILL-006"), "attested-off alt payments must not gate");
    assert.ok(!out.failedRows.includes("DB-001"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("runPreflight: --only style restriction via only[]", async () => {
  const { dir, path } = writeFixture(fixtureMatrix());
  try {
    const out = await runPreflight({
      env: "production",
      matrixPath: path,
      envVars: {},
      only: ["BILL-001"],
      probes: stubProbes(),
    });
    assert.deepEqual(out.failedRows, ["BILL-001"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
