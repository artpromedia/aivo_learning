/**
 * P07 — the AIVO_REQUIRE_DB_CERTIFICATION contract of this service's
 * real-Postgres suites (test/helpers/db-gate.ts), proven by running REAL
 * suites in child `tsx --test` processes — one per gate shape:
 * family-learning-profile (dbSuiteSkip, DATABASE_URL only) and
 * baseline-grade-coverage (dbSuiteDatabaseUrl, plus the reviewed-bank
 * prerequisite through prerequisiteSkipOrFail):
 *
 *   - an ordinary run without a database SKIPS their DB cases (the dev
 *     convention stays);
 *   - a certification run without DATABASE_URL FAILS at load — never a skip
 *     (before the db-certification-assessment leg, no CI job gave these
 *     suites a database and verify-test reported their cases as skipped);
 *   - a certification run whose AIVO_TEST_DATABASE_URL names a different
 *     database than DATABASE_URL FAILS at load — the suites may not run
 *     against anything but the database the leg certified;
 *   - (DB-gated, like every real-Postgres suite: it runs in the
 *     certification leg) with the certified database — migrated, the
 *     reviewed v2 bank imported — every case executes, none skipped; and on
 *     a migrated database WITHOUT a reviewed bank the certification run
 *     FAILS on the missing prerequisite instead of the old green skip.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

const SERVICE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TSX_CLI = path.join(SERVICE_DIR, "node_modules", "tsx", "dist", "cli.mjs");
/** dbSuiteSkip() shape: 8 cases, every one DB-backed. */
const SKIP_SHAPE_SUITE = "test/family-learning-profile.test.ts";
const SKIP_SHAPE_CASES = 8;
/** dbSuiteDatabaseUrl() shape + the reviewed-bank prerequisite: 1 case. */
const URL_SHAPE_SUITE = "test/baseline-grade-coverage.test.ts";
const GATE_KEYS = ["DATABASE_URL", "AIVO_TEST_DATABASE_URL", "AIVO_REQUIRE_DB_CERTIFICATION"];
const DB_A = "postgres://nobody@127.0.0.1:1/certified_db";
const DB_B = "postgres://nobody@127.0.0.1:1/some_other_db";

function childEnv(overrides: Record<string, string>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const k of GATE_KEYS) delete env[k];
  // node:test marks its own child processes; a nested runner that inherits
  // the marker reports in the internal child protocol instead of TAP.
  delete env.NODE_TEST_CONTEXT;
  return { ...env, ...overrides };
}

function runSuite(file: string, env: NodeJS.ProcessEnv) {
  const res = spawnSync(process.execPath, [TSX_CLI, "--test", "--test-reporter=tap", file], {
    cwd: SERVICE_DIR,
    env,
    encoding: "utf8",
    timeout: 240_000,
  });
  const out = `${res.stdout ?? ""}${res.stderr ?? ""}`;
  const count = (k: string) => Number(out.match(new RegExp(`^# ${k} (\\d+)$`, "m"))?.[1] ?? Number.NaN);
  return { status: res.status, out, pass: count("pass"), fail: count("fail"), skipped: count("skipped") };
}

test("ordinary run without a database: both gate shapes skip their DB cases (dev convention)", () => {
  const skipShape = runSuite(SKIP_SHAPE_SUITE, childEnv({}));
  assert.equal(skipShape.status, 0, skipShape.out);
  assert.deepEqual([skipShape.pass, skipShape.fail, skipShape.skipped], [0, 0, SKIP_SHAPE_CASES], skipShape.out);
  const urlShape = runSuite(URL_SHAPE_SUITE, childEnv({}));
  assert.equal(urlShape.status, 0, urlShape.out);
  assert.deepEqual([urlShape.pass, urlShape.fail, urlShape.skipped], [0, 0, 1], urlShape.out);
});

test("certification run (AIVO_REQUIRE_DB_CERTIFICATION=1) without DATABASE_URL: both shapes FAIL at load, never skip", () => {
  // AIVO_TEST_DATABASE_URL alone used to satisfy the dbSuiteDatabaseUrl()
  // suites; the certified database is DATABASE_URL.
  for (const file of [SKIP_SHAPE_SUITE, URL_SHAPE_SUITE]) {
    const r = runSuite(file, childEnv({ AIVO_REQUIRE_DB_CERTIFICATION: "1", AIVO_TEST_DATABASE_URL: DB_B }));
    assert.notEqual(r.status, 0, r.out);
    assert.equal(r.skipped, 0, r.out);
    assert.equal(r.pass, 0, r.out);
    assert.ok(r.fail >= 1, r.out);
    assert.match(r.out, /AIVO_REQUIRE_DB_CERTIFICATION=1 but DATABASE_URL is not set — this real-Postgres assessment-svc suite must execute/);
  }
});

test("certification run with an AIVO_TEST_DATABASE_URL naming another database: both shapes FAIL at load", () => {
  for (const file of [SKIP_SHAPE_SUITE, URL_SHAPE_SUITE]) {
    const r = runSuite(file, childEnv({ AIVO_REQUIRE_DB_CERTIFICATION: "1", DATABASE_URL: DB_A, AIVO_TEST_DATABASE_URL: DB_B }));
    assert.notEqual(r.status, 0, r.out);
    assert.equal(r.skipped, 0, r.out);
    assert.equal(r.pass, 0, r.out);
    assert.match(r.out, /AIVO_TEST_DATABASE_URL names a different database than DATABASE_URL/);
  }
});

test("certification run with the certified database: every case of both suites executes, none skipped", { skip: SKIP }, () => {
  const env = childEnv({ AIVO_REQUIRE_DB_CERTIFICATION: "1", DATABASE_URL: process.env.DATABASE_URL! });
  const skipShape = runSuite(SKIP_SHAPE_SUITE, env);
  assert.equal(skipShape.status, 0, skipShape.out);
  assert.deepEqual([skipShape.pass, skipShape.fail, skipShape.skipped], [SKIP_SHAPE_CASES, 0, 0], skipShape.out);
  const urlShape = runSuite(URL_SHAPE_SUITE, env);
  assert.equal(urlShape.status, 0, urlShape.out);
  assert.deepEqual([urlShape.pass, urlShape.fail, urlShape.skipped], [1, 0, 0], urlShape.out);
});

test("certification run on a migrated database WITHOUT a reviewed bank: the bank prerequisite FAILS, never skips", { skip: SKIP }, async () => {
  const { createDb, provisionTestDatabase } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  // Its own database on the certified server, migrated to the same journal,
  // with no bank imported — the shared database's bank must not leak in.
  const name = `assessment_gate_nobank_${process.pid}_${Date.now()}`;
  const admin = createDb(process.env.DATABASE_URL!);
  try {
    await admin.execute(sql.raw(`CREATE DATABASE "${name}"`));
    const url = new URL(process.env.DATABASE_URL!);
    url.pathname = `/${name}`;
    const { teardown } = await provisionTestDatabase(url.toString());
    await teardown();

    const strict = runSuite(URL_SHAPE_SUITE, childEnv({ AIVO_REQUIRE_DB_CERTIFICATION: "1", DATABASE_URL: url.toString() }));
    assert.notEqual(strict.status, 0, strict.out);
    assert.deepEqual([strict.pass, strict.fail, strict.skipped], [0, 1, 0], strict.out);
    assert.match(strict.out, /AIVO_REQUIRE_DB_CERTIFICATION=1: required prerequisite missing — the winning approved bank does not cover all onboarding bands/);

    // The same database on an ordinary run keeps the loud developer skip.
    const ordinary = runSuite(URL_SHAPE_SUITE, childEnv({ DATABASE_URL: url.toString() }));
    assert.equal(ordinary.status, 0, ordinary.out);
    assert.deepEqual([ordinary.pass, ordinary.fail, ordinary.skipped], [0, 0, 1], ordinary.out);
  } finally {
    try {
      await admin.execute(sql.raw(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`));
    } finally {
      await (admin as any).$client?.end?.({ timeout: 2 });
    }
  }
});
