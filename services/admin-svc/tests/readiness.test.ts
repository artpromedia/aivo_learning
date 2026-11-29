/**
 * admin-svc /ready — real readiness (2026-08 /admin outage repair, P0-C).
 *
 * /health stays dependency-free liveness. /ready answers 200 only when the
 * pod can actually serve the district reporting suite:
 *   - process initialized + build metadata
 *   - DATABASE_URL configured and the database reachable (bounded SELECT 1)
 *   - district-overview schema objects present
 *   - migrations at or above the district read-model floor (0120)
 *   - district capability state internally consistent (invalid flag value
 *     FAILS readiness — fail closed with a clear configuration error)
 *   - district overview routes actually registered
 * Structured checks, no credentials, no PII. 503 on any failure.
 *
 * DATABASE_URL required (integration: real migrated database). The
 * unreachable-database and empty-database cases build their own handles.
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;
const FLAG = "AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE";

async function bootApp(db?: unknown) {
  const { buildApp } = await import("../src/index");
  const { createDb } = await import("@aivo/db");
  const app = await buildApp({}, (db ?? createDb(process.env.DATABASE_URL!)) as never);
  await app.ready();
  return app;
}

test("/ready → 200 with structured checks on a migrated database", { skip: SKIP }, async () => {
  delete process.env[FLAG];
  const app = await bootApp();
  try {
    const res = await app.inject({ method: "GET", url: "/ready" });
    assert.strictEqual(res.statusCode, 200, res.body);
    const body = res.json();
    assert.strictEqual(body.status, "ready");
    assert.strictEqual(body.service, "admin-svc");
    for (const check of [
      "process",
      "database_url",
      "database",
      "district_schema",
      "migrations",
      "district_capability",
      "district_routes",
      "enterprise_config",
      "build",
    ]) {
      assert.ok(body.checks[check], `missing check: ${check}`);
      assert.strictEqual(body.checks[check].ok, true, `${check}: ${JSON.stringify(body.checks[check])}`);
    }
    // The capability check reports the effective state for operators.
    assert.strictEqual(body.checks.district_capability.enabled, true);
    // No secrets: the payload must never echo a connection string.
    assert.doesNotMatch(res.body, /postgres:\/\//);
    assert.doesNotMatch(res.body, /password/i);
  } finally {
    await app.close();
  }
});

test("/health stays dependency-free liveness (200 even with no usable db)", async () => {
  delete process.env[FLAG];
  // A db handle that would fail every query — /health must not touch it.
  const deadDb = { execute: async () => { throw new Error("no db"); } };
  const app = await bootApp(deadDb);
  const keys = ["GIT_SHA", "AGENT_BUILD_SHA"] as const;
  const prior = keys.map((key) => process.env[key]);
  const imageSha = "a".repeat(40);
  const agentSha = "b".repeat(40);
  try {
    for (const [gitSha, agentBuildSha, expected] of [
      [imageSha, agentSha, imageSha],
      ["", agentSha, agentSha],
      [undefined, undefined, null],
    ] as const) {
      for (const [key, value] of [["GIT_SHA", gitSha], ["AGENT_BUILD_SHA", agentBuildSha]] as const) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      const res = await app.inject({ method: "GET", url: "/health" });
      assert.strictEqual(res.statusCode, 200, res.body);
      const { status, service, sha } = res.json();
      assert.deepEqual({ status, service, sha }, { status: "ok", service: "admin-svc", sha: expected });
    }
  } finally {
    keys.forEach((key, index) => {
      const value = prior[index];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
    await app.close();
  }
});

test("/ready → 503 when the database is unreachable (bounded, no hang)", { skip: SKIP }, async () => {
  delete process.env[FLAG];
  const { createDb } = await import("@aivo/db");
  // Connection-refused endpoint: the bounded SELECT 1 must fail fast.
  const dead = createDb("postgres://aivo:aivo@127.0.0.1:59999/nope");
  const app = await bootApp(dead);
  try {
    const started = Date.now();
    const res = await app.inject({ method: "GET", url: "/ready" });
    const elapsed = Date.now() - started;
    assert.strictEqual(res.statusCode, 503);
    const body = res.json();
    assert.strictEqual(body.status, "not_ready");
    assert.strictEqual(body.checks.database.ok, false);
    assert.ok(elapsed < 10_000, `readiness db probe not bounded: ${elapsed}ms`);
    assert.doesNotMatch(res.body, /postgres:\/\//);
  } finally {
    await app.close();
  }
});

test("/ready → 503 when required district schema/migrations are missing", { skip: SKIP }, async () => {
  delete process.env[FLAG];
  // An EMPTY database (no drizzle bookkeeping, no district tables): both the
  // schema-objects check and the migration-floor check must fail closed.
  const url = new URL(process.env.DATABASE_URL!);
  const adminDbName = url.pathname.slice(1);
  const emptyName = `${adminDbName}_ready_empty`;
  const { createDb, closeDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const admin = createDb(process.env.DATABASE_URL!);
  await (admin as any).execute(sql.raw(`DROP DATABASE IF EXISTS ${emptyName}`));
  await (admin as any).execute(sql.raw(`CREATE DATABASE ${emptyName}`));
  const emptyUrl = new URL(process.env.DATABASE_URL!);
  emptyUrl.pathname = `/${emptyName}`;
  const empty = createDb(emptyUrl.toString());
  const app = await bootApp(empty);
  try {
    const res = await app.inject({ method: "GET", url: "/ready" });
    assert.strictEqual(res.statusCode, 503);
    const body = res.json();
    assert.strictEqual(body.checks.district_schema.ok, false);
    assert.strictEqual(body.checks.migrations.ok, false);
    // Failure details name table/migration identifiers only — never data.
    assert.doesNotMatch(res.body, /postgres:\/\//);
  } finally {
    await app.close();
    await closeDb(admin).catch(() => {});
  }
});

test("/ready → 503 with a clear configuration error when the flag value is INVALID", { skip: SKIP }, async () => {
  process.env[FLAG] = "definitely-not-a-boolean";
  try {
    const app = await bootApp();
    try {
      const res = await app.inject({ method: "GET", url: "/ready" });
      assert.strictEqual(res.statusCode, 503);
      const body = res.json();
      assert.strictEqual(body.checks.district_capability.ok, false);
      assert.match(String(body.checks.district_capability.error), /AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE/);
      assert.match(String(body.checks.district_capability.error), /invalid/i);
    } finally {
      await app.close();
    }
  } finally {
    delete process.env[FLAG];
  }
});

test("/ready → 200 when the kill switch is DELIBERATELY off (consistent state)", { skip: SKIP }, async () => {
  // An explicit, valid `false` is a healthy deployment decision: routes
  // answer the typed 503, readiness stays green (a kill must never drain
  // the whole admin surface out of rotation).
  process.env[FLAG] = "false";
  try {
    const app = await bootApp();
    try {
      const res = await app.inject({ method: "GET", url: "/ready" });
      assert.strictEqual(res.statusCode, 200, res.body);
      const body = res.json();
      assert.strictEqual(body.checks.district_capability.ok, true);
      assert.strictEqual(body.checks.district_capability.enabled, false);
    } finally {
      await app.close();
    }
  } finally {
    delete process.env[FLAG];
  }
});
