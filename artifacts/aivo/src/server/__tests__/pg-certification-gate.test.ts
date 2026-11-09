// @vitest-environment node
/**
 * The AIVO_REQUIRE_DB_CERTIFICATION contract of this app's real-Postgres
 * suites (src/test/pg-gate.ts), proven by running a real `*.pg.test.ts` suite
 * in a child `vitest run` with no database configured:
 *
 *   - an ordinary run (verify-test: PGlite, no DATABASE_URL) SKIPS its cases;
 *   - a certification run (the `db-certification-web` CI leg's strict env)
 *     FAILS with the reason. Never a green report of skipped cases, which is
 *     what green CI showed for every one of these suites before the leg existed.
 *
 * It needs no database, so it runs in every environment.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { afterAll, describe, expect, it } from "vitest";

const APP_DIR = process.cwd();
const VITEST_CLI = path.join(APP_DIR, "node_modules", "vitest", "vitest.mjs");
const SUITE = "src/server/__tests__/c10-probe3-legacy-ledger.pg.test.ts";
const scratch = mkdtempSync(path.join(tmpdir(), "web-pg-cert-gate-"));

afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

function childEnv(overrides: Record<string, string>): NodeJS.ProcessEnv {
  const env: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(process.env)) {
    // Never hand the child this run's database or certification switch, and
    // drop the parent vitest's own worker markers.
    if (k === "DATABASE_URL" || k === "AIVO_REQUIRE_DB_CERTIFICATION") continue;
    if (k.startsWith("VITEST") || k === "TEST") continue;
    env[k] = v;
  }
  return { ...env, ...overrides } as NodeJS.ProcessEnv;
}

type Report = { numPassedTests: number; numFailedTests: number; numPendingTests: number; numTodoTests: number; success: boolean };

function runSuite(label: string, env: NodeJS.ProcessEnv) {
  const report = path.join(scratch, `${label}.json`);
  const res = spawnSync(process.execPath, [VITEST_CLI, "run", SUITE, "--reporter=json", `--outputFile=${report}`], {
    cwd: APP_DIR,
    env,
    encoding: "utf8",
    timeout: 180_000,
  });
  const raw = existsSync(report) ? readFileSync(report, "utf8") : "";
  const json = raw ? (JSON.parse(raw) as Report) : null;
  // A collection-time failure is reported inside the JSON report (testResults[].message).
  return { status: res.status, out: `${res.stdout ?? ""}${res.stderr ?? ""}${raw}`, json };
}

describe("AIVO_REQUIRE_DB_CERTIFICATION: apps/web real-Postgres suites never pass as skips in a certification run", () => {
  it("ordinary run without DATABASE_URL: the suite's cases skip (the PGlite convention stays)", () => {
    const r = runSuite("ordinary", childEnv({}));
    expect(r.status, r.out).toBe(0);
    expect(r.json, r.out).not.toBeNull();
    expect({ passed: r.json!.numPassedTests, failed: r.json!.numFailedTests, skipped: r.json!.numPendingTests }).toEqual({ passed: 0, failed: 0, skipped: 2 });
  }, 200_000);

  it("certification run without DATABASE_URL: the run FAILS with the reason, with no skipped-green report", () => {
    const r = runSuite("strict", childEnv({ AIVO_REQUIRE_DB_CERTIFICATION: "1" }));
    expect(r.status, r.out).not.toBe(0);
    expect(r.out).toMatch(/AIVO_REQUIRE_DB_CERTIFICATION=1 but DATABASE_URL is not set/);
    expect(r.json, r.out).not.toBeNull();
    expect(r.json!.success).toBe(false);
    expect(r.json!.numPendingTests + r.json!.numTodoTests + r.json!.numPassedTests).toBe(0);
  }, 200_000);
});
