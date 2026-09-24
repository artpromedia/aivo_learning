/**
 * P07 — the AIVO_REQUIRE_DB_CERTIFICATION contract of this service's
 * real-Postgres suites (src/__tests__/helpers/db-gate.ts).
 *
 *   - the helper, per environment: ordinary runs keep each suite's old
 *     database selection (DATABASE_URL; AIVO_TEST_DATABASE_URL first where
 *     the suite accepted it) and skip without one; a certification run
 *     THROWS without DATABASE_URL, or when AIVO_TEST_DATABASE_URL names a
 *     different database than the certified one;
 *   - a REAL suite (the platform provider registry) run in a child vitest:
 *     skipped in an ordinary run without a database, FAILED at collection in
 *     a certification run without one — never a skip; and (DB-gated, like
 *     every real-Postgres suite: it runs in the db-certification-integration
 *     leg) every case executed with the database, none skipped.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

const SERVICE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const VITEST_CLI = path.join(SERVICE_DIR, "node_modules", "vitest", "vitest.mjs");
const SUITE = "__tests__/provider-registry.test.ts";
const GATE_KEYS = ["DATABASE_URL", "AIVO_TEST_DATABASE_URL", "AIVO_REQUIRE_DB_CERTIFICATION"];
const DB_A = "postgres://nobody@127.0.0.1:1/certified_db";
const DB_B = "postgres://nobody@127.0.0.1:1/some_other_db";

type Gate = typeof import("./helpers/db-gate.js");

async function gateWith(env: Record<string, string | undefined>): Promise<Gate> {
  for (const k of GATE_KEYS) vi.stubEnv(k, env[k] as string);
  vi.resetModules();
  return import("./helpers/db-gate.js");
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("the strict gate helper", () => {
  it("ordinary run: no database skips; each suite keeps its old database selection", async () => {
    let g = await gateWith({});
    expect(g.dbSuiteSkip()).toBe(true);
    expect(g.dbSuiteDatabaseUrl()).toBeUndefined();
    g = await gateWith({ AIVO_TEST_DATABASE_URL: DB_B });
    expect(g.dbSuiteDatabaseUrl()).toBe(DB_B);
    expect(g.dbSuiteSkip()).toBe(true); // a DATABASE_URL-only suite still skips
    g = await gateWith({ DATABASE_URL: DB_A, AIVO_TEST_DATABASE_URL: DB_B });
    expect(g.dbSuiteDatabaseUrl()).toBe(DB_B);
    expect(g.dbSuiteSkip()).toBe(false);
  });

  it("certification run without DATABASE_URL: both gates THROW (never a skip)", async () => {
    const g = await gateWith({ AIVO_REQUIRE_DB_CERTIFICATION: "1", AIVO_TEST_DATABASE_URL: DB_B });
    expect(() => g.dbSuiteSkip()).toThrow(/AIVO_REQUIRE_DB_CERTIFICATION=1 but DATABASE_URL is not set/);
    expect(() => g.dbSuiteDatabaseUrl()).toThrow(/AIVO_REQUIRE_DB_CERTIFICATION=1 but DATABASE_URL is not set/);
  });

  it("certification run: an AIVO_TEST_DATABASE_URL naming another database is refused; the certified DATABASE_URL is used", async () => {
    let g = await gateWith({ AIVO_REQUIRE_DB_CERTIFICATION: "1", DATABASE_URL: DB_A, AIVO_TEST_DATABASE_URL: DB_B });
    expect(() => g.dbSuiteDatabaseUrl()).toThrow(/names a different database than DATABASE_URL/);
    expect(() => g.dbSuiteSkip()).toThrow(/names a different database than DATABASE_URL/);
    g = await gateWith({ AIVO_REQUIRE_DB_CERTIFICATION: "1", DATABASE_URL: DB_A, AIVO_TEST_DATABASE_URL: DB_A });
    expect(g.dbSuiteDatabaseUrl()).toBe(DB_A);
    g = await gateWith({ AIVO_REQUIRE_DB_CERTIFICATION: "1", DATABASE_URL: DB_A });
    expect(g.dbSuiteDatabaseUrl()).toBe(DB_A);
    expect(g.dbSuiteSkip()).toBe(false);
  });
});

function childEnv(overrides: Record<string, string>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [k, v] of Object.entries(process.env)) {
    // Neither the gate inputs nor this vitest worker's own markers reach the nested run.
    if (GATE_KEYS.includes(k) || k.startsWith("VITEST") || k === "TEST" || k === "NODE_ENV") continue;
    env[k] = v;
  }
  return { ...env, ...overrides };
}

function runSuite(env: NodeJS.ProcessEnv) {
  const dir = mkdtempSync(path.join(tmpdir(), "integration-db-gate-"));
  try {
    const out = path.join(dir, "report.json");
    const res = spawnSync(process.execPath, [VITEST_CLI, "run", "--reporter=json", `--outputFile=${out}`, SUITE], {
      cwd: SERVICE_DIR,
      env,
      encoding: "utf8",
      timeout: 240_000,
    });
    const log = `${res.stdout ?? ""}${res.stderr ?? ""}`;
    const report = JSON.parse(readFileSync(out, "utf8")) as {
      numPassedTests: number;
      numFailedTests: number;
      numPendingTests: number;
      numTodoTests: number;
      testResults: Array<{ status: string; message?: string }>;
    };
    return { status: res.status, log, report };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("a real suite under the gate (child vitest)", () => {
  it("ordinary run without a database: the suite's cases skip (dev convention)", () => {
    const r = runSuite(childEnv({}));
    expect(r.status, r.log).toBe(0);
    expect(r.report.numFailedTests).toBe(0);
    expect(r.report.numPassedTests).toBe(0);
    expect(r.report.numPendingTests).toBeGreaterThan(0);
  }, 240_000);

  it("certification run without DATABASE_URL: the suite FAILS at collection, nothing skipped", () => {
    const r = runSuite(childEnv({ AIVO_REQUIRE_DB_CERTIFICATION: "1" }));
    expect(r.status, r.log).not.toBe(0);
    expect(r.report.numPendingTests).toBe(0);
    expect(r.report.numPassedTests).toBe(0);
    expect(r.report.testResults.map((t) => t.status)).toEqual(["failed"]);
    expect(r.report.testResults[0].message).toMatch(/AIVO_REQUIRE_DB_CERTIFICATION=1 but DATABASE_URL is not set/);
  }, 240_000);

  it.skipIf(SKIP)("certification run with the database: every case executes, none skipped", () => {
    const r = runSuite(childEnv({ AIVO_REQUIRE_DB_CERTIFICATION: "1", DATABASE_URL: process.env.DATABASE_URL! }));
    expect(r.status, r.log).toBe(0);
    expect(r.report.numFailedTests).toBe(0);
    expect(r.report.numPendingTests).toBe(0);
    expect(r.report.numTodoTests).toBe(0);
    expect(r.report.numPassedTests).toBeGreaterThan(0);
  }, 240_000);
});
