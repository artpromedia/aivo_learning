/**
 * DB-05: Pre-write target isolation guard for manual fixture seeders
 * (`seed-demo.ts`, `seed-enterprise-qa.ts`, `seed-release-certification.ts`).
 */
import { test } from "vitest";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  IsolatedSeedTargetRefusedError,
  assertIsolatedSeedTarget,
  decideIsolatedSeedTarget,
} from "../local-fixture-guard.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PKG_DIR = path.resolve(__dirname, "../..");

test("DB-05: rejects production, live, unknown, ambiguous, and remote database targets", () => {
  // Missing / unparseable URL
  assert.equal(decideIsolatedSeedTarget({ NODE_ENV: "development" }, "").reason, "database_url_missing");
  assert.equal(
    decideIsolatedSeedTarget({ NODE_ENV: "development" }, "not-a-url").reason,
    "database_url_unparseable",
  );
  // Production / live environment markers — unconditionally refused
  assert.equal(
    decideIsolatedSeedTarget(
      { NODE_ENV: "production" },
      "postgres://user:pass@localhost:5432/aivo_dev",
    ).reason,
    "production_environment_marker",
  );
  assert.equal(
    decideIsolatedSeedTarget(
      { NODE_ENV: "development", AIVO_DEPLOY_ENV: "production" },
      "postgres://user:pass@localhost:5432/aivo_dev",
    ).reason,
    "production_environment_marker",
  );
  // Production database host or database name — unconditionally refused even with allowlist
  assert.equal(
    decideIsolatedSeedTarget(
      {
        NODE_ENV: "development",
        AIVO_SEED_TARGET_ENV: "staging_disposable",
        AIVO_SEED_ALLOW_DISPOSABLE_HOST: "db.aivo-prod.internal",
      },
      "postgres://user:pass@db.aivo-prod.internal:5432/aivo",
    ).reason,
    "production_database_target",
  );
  assert.equal(
    decideIsolatedSeedTarget(
      { NODE_ENV: "development" },
      "postgres://user:pass@localhost:5432/aivo_production",
    ).reason,
    "production_database_target",
  );
  // Ambiguous missing DB name
  assert.equal(
    decideIsolatedSeedTarget({ NODE_ENV: "development" }, "postgres://user:pass@localhost:5432/").reason,
    "database_name_missing",
  );
  // Unknown / unset NODE_ENV
  assert.equal(
    decideIsolatedSeedTarget({}, "postgres://user:pass@localhost:5432/aivo_dev").reason,
    "environment_unknown_or_ambiguous",
  );
  // Unknown remote host
  assert.equal(
    decideIsolatedSeedTarget(
      { NODE_ENV: "development" },
      "postgres://user:pass@rds-cluster.example.net:5432/aivo_qa",
    ).reason,
    "unknown_or_remote_database_host",
  );

  assert.throws(
    () =>
      assertIsolatedSeedTarget(
        "seed:demo",
        { NODE_ENV: "production" },
        "postgres://user:pass@localhost:5432/aivo_dev",
      ),
    IsolatedSeedTargetRefusedError,
  );
});

test("DB-05: permits authorized local and explicitly allowlisted disposable targets", () => {
  assert.deepEqual(
    decideIsolatedSeedTarget(
      { NODE_ENV: "development" },
      "postgres://user:pass@localhost:5432/aivo_dev",
    ),
    { allowed: true },
  );
  assert.deepEqual(
    decideIsolatedSeedTarget(
      { NODE_ENV: "test" },
      "postgres://user:pass@127.0.0.1:5432/aivo_test",
    ),
    { allowed: true },
  );
  assert.deepEqual(
    decideIsolatedSeedTarget(
      {
        AIVO_SEED_TARGET_ENV: "staging_disposable",
        AIVO_SEED_ALLOW_DISPOSABLE_HOST: "ephemeral-pg.staging.internal",
      },
      "postgres://user:pass@ephemeral-pg.staging.internal:5432/aivo_cert",
    ),
    { allowed: true },
  );
});

test("DB-05: all three manual seed scripts refuse production and unknown targets before DB connection", () => {
  for (const script of ["src/seed-demo.ts", "src/seed-enterprise-qa.ts", "src/seed-release-certification.ts"]) {
    const prodRes = spawnSync("pnpm", ["exec", "tsx", script], {
      cwd: DB_PKG_DIR,
      encoding: "utf8",
      env: {
        ...process.env,
        NODE_ENV: "production",
        DATABASE_URL: "postgres://user:pass@127.0.0.1:59999/aivo_dev",
      },
    });
    assert.notEqual(prodRes.status, 0, `${script} must refuse NODE_ENV=production`);
    assert.match(prodRes.stderr, /production_environment_marker/);

    const remoteRes = spawnSync("pnpm", ["exec", "tsx", script], {
      cwd: DB_PKG_DIR,
      encoding: "utf8",
      env: {
        ...process.env,
        NODE_ENV: "development",
        DATABASE_URL: "postgres://user:pass@unknown-rds.example.com:5432/aivo_db",
      },
    });
    assert.notEqual(remoteRes.status, 0, `${script} must refuse unknown remote host`);
    assert.match(remoteRes.stderr, /unknown_or_remote_database_host/);
  }
}, 60_000);
