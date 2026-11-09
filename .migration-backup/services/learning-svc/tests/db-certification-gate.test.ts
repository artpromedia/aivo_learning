/**
 * P07 — the AIVO_REQUIRE_DB_CERTIFICATION contract of this service's
 * real-Postgres suites (src/routes/__tests__/helpers/db-gate.ts), proven by
 * running a REAL suite (the F05 completion reconciler, P11 durable-completion
 * evidence) in a child `tsx --test` process:
 *
 *   - an ordinary run without DATABASE_URL SKIPS its DB cases (the dev
 *     convention stays);
 *   - a certification run without DATABASE_URL FAILS at load — never a skip
 *     (before the db-certification-learning leg, billing-integration ran
 *     these suites and its job conclusion never showed which executed);
 *   - a certification run WITH the database executes every case, none
 *     skipped (DB-gated like every real-Postgres suite: it runs in the
 *     certification leg).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

const SERVICE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TSX_CLI = path.join(SERVICE_DIR, "node_modules", "tsx", "dist", "cli.mjs");
const SUITE = "tests/completion-reconciler.test.ts";
const SUITE_CASES = 2;
const GATE_KEYS = ["DATABASE_URL", "AIVO_REQUIRE_DB_CERTIFICATION"];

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

test("ordinary run without DATABASE_URL: a real-Postgres suite skips (dev convention)", () => {
  const r = runSuite(SUITE, childEnv({}));
  assert.equal(r.status, 0, r.out);
  assert.equal(r.fail, 0, r.out);
  assert.equal(r.pass, 0, r.out);
  assert.equal(r.skipped, SUITE_CASES, r.out);
});

test("certification run (AIVO_REQUIRE_DB_CERTIFICATION=1) without DATABASE_URL: the suite FAILS, never skips", () => {
  const r = runSuite(SUITE, childEnv({ AIVO_REQUIRE_DB_CERTIFICATION: "1" }));
  assert.notEqual(r.status, 0, r.out);
  assert.equal(r.skipped, 0, r.out);
  assert.equal(r.pass, 0, r.out);
  assert.ok(r.fail >= 1, r.out);
  assert.match(r.out, /AIVO_REQUIRE_DB_CERTIFICATION=1 but DATABASE_URL is not set — this real-Postgres learning-svc suite must execute/);
});

test("certification run with the database: every case of the suite executes, none skipped", { skip: SKIP }, () => {
  const r = runSuite(SUITE, childEnv({ AIVO_REQUIRE_DB_CERTIFICATION: "1", DATABASE_URL: process.env.DATABASE_URL! }));
  assert.equal(r.status, 0, r.out);
  assert.equal(r.skipped, 0, r.out);
  assert.equal(r.fail, 0, r.out);
  assert.equal(r.pass, SUITE_CASES, r.out);
});
