// =============================================================================
// check-db-connection-budget.test.mjs — B14 / G-009 gate self-test.
//
// Covered:
//   over-budget fixture        → exit 1, names the sum and the limit
//   missing PG_POOLER          → exit 1 (prepare:false gate)
//   variant disagreement       → exit 1 (Case A vs Case B max_client_conn)
//   server pool over 180       → exit 1
//   unset PG_POOL_MAX          → counted at the CODE default of 10
//   in-budget fixture          → exit 0
//   the real repository        → exit 0 (current values fit the budget)
//
// Run: node --test scripts/ci/__tests__/check-db-connection-budget.test.mjs
// =============================================================================
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..");
const SCRIPT = join(ROOT, "scripts", "ci", "check-db-connection-budget.mjs");

function run(root) {
  const args = [SCRIPT];
  if (root) args.push("--root", root);
  return spawnSync(process.execPath, args, { encoding: "utf8" });
}

/**
 * Builds a minimal fixture tree the gate can read: N @aivo/db services, the
 * shared values files, and both pooler variants.
 */
function fixture({
  services = 4,
  sharedPoolMax = "5",
  maxReplicas = 10,
  pgPooler = "transaction",
  tfMaxClientConn = 2000,
  k8sMaxClientConn = 2000,
  defaultPoolSize = 40,
  poolerInstances = 2,
  perService = {},
  omitSharedPoolMax = false,
} = {}) {
  const root = mkdtempSync(join(tmpdir(), "db-budget-"));
  for (let i = 0; i < services; i++) {
    const dir = join(root, "services", `svc-${i}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: `svc-${i}`, dependencies: { "@aivo/db": "workspace:*" } }));
  }
  const helmDir = join(root, "infra", "helm", "aivo-service");
  mkdirSync(helmDir, { recursive: true });
  for (const env of ["production", "staging"]) {
    writeFileSync(
      join(helmDir, `values-${env}.yaml`),
      [
        "autoscaling:",
        "  enabled: true",
        `  maxReplicas: ${maxReplicas}`,
        "env:",
        ...(omitSharedPoolMax ? [] : [`  PG_POOL_MAX: "${sharedPoolMax}"`]),
        `  PG_POOLER: "${pgPooler}"`,
        "",
      ].join("\n"),
    );
    const tfDir = join(root, "infra", "terraform", "envs", env);
    mkdirSync(tfDir, { recursive: true });
    writeFileSync(
      join(tfDir, "main.tf"),
      [
        'module "postgres" {',
        "  pooler = {",
        "    enabled           = true",
        `    instances         = ${poolerInstances}`,
        `    default_pool_size = ${defaultPoolSize}`,
        `    max_client_conn   = ${tfMaxClientConn}`,
        "  }",
        "}",
        "",
      ].join("\n"),
    );
  }
  for (const [svc, overrides] of Object.entries(perService)) {
    for (const env of ["production", "staging"]) {
      writeFileSync(
        join(helmDir, `values-${env}-${svc}.yaml`),
        ["env:", `  PG_POOL_MAX: "${overrides.poolMax}"`, ""].join("\n"),
      );
    }
  }
  const pgbDir = join(root, "infra", "k8s", "base", "pgbouncer");
  mkdirSync(pgbDir, { recursive: true });
  writeFileSync(
    join(pgbDir, "pgbouncer.yaml"),
    [
      "spec:",
      "  replicas: 2",
      "        - name: pgbouncer",
      "          env:",
      "            - name: POOL_MODE",
      '              value: "transaction"',
      "            - name: MAX_CLIENT_CONN",
      `              value: "${k8sMaxClientConn}"`,
      "            - name: DEFAULT_POOL_SIZE",
      `              value: "${defaultPoolSize}"`,
      "",
    ].join("\n"),
  );
  return root;
}

test("over-budget fixture fails with the arithmetic", () => {
  // 4 services × 10 replicas × 60 pool = 2400 > 2000
  const root = fixture({ sharedPoolMax: "60" });
  try {
    const r = run(root);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Σ\(maxReplicas × PG_POOL_MAX\) = 2400/);
    assert.match(r.stderr, /max_client_conn=2000/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("missing PG_POOLER=transaction fails (prepare:false gate)", () => {
  const root = fixture({ pgPooler: "session" });
  try {
    const r = run(root);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /PG_POOLER must be "transaction"/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("variant disagreement on max_client_conn fails", () => {
  const root = fixture({ k8sMaxClientConn: 1500 });
  try {
    const r = run(root);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /disagree on max_client_conn/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("server pool over 180 fails", () => {
  const root = fixture({ defaultPoolSize: 100, poolerInstances: 2 });
  try {
    const r = run(root);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /100×2 = 200 exceeds 180/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("unset PG_POOL_MAX counts at the code default of 10", () => {
  // 4 services × 10 replicas × 10 (code default) = 400 ≤ 2000: passes, but
  // the printed sum must reflect the honest default, not 0.
  const root = fixture({ omitSharedPoolMax: true });
  try {
    const r = run(root);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /= 400 /);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("per-service override is honoured", () => {
  // 3 services at 5 + one overridden to 8: 10 × (3×5 + 8) = 230.
  const root = fixture({ perService: { "svc-0": { poolMax: 8 } } });
  try {
    const r = run(root);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /= 230 /);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("in-budget fixture passes", () => {
  const root = fixture();
  try {
    const r = run(root);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /db connection budget: OK/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the real repository fits the budget", () => {
  const r = run(null);
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
  assert.match(r.stdout, /db connection budget: OK/);
});
