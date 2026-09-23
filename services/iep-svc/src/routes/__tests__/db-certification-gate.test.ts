/**
 * P07 — the AIVO_REQUIRE_DB_CERTIFICATION contract of this service's
 * real-Postgres suites (global-setup.ts + helpers.ts#setupTestStack), proven
 * by running a real route suite in a child `vitest run` process with no
 * database configured:
 *
 *   - an ordinary run SKIPS the suite's cases (the dev convention stays);
 *   - a certification run FAILS — never a green run of skipped cases (green
 *     CI run 35805408452 / job 107004991344 skipped all 159 of them).
 *
 * Needs no database, so it runs in every environment.
 */
import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const SERVICE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const VITEST_CLI = path.join(SERVICE_DIR, "node_modules", "vitest", "vitest.mjs");
const SUITE = "src/routes/__tests__/signatures.test.ts";
const scratch = mkdtempSync(path.join(tmpdir(), "iep-db-cert-gate-"));

afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

function childEnv(overrides: Record<string, string>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [k, v] of Object.entries(process.env)) {
    // Never hand the child this run's database or certification switch, and
    // drop the parent vitest's own worker markers.
    if (k === "AIVO_TEST_DATABASE_URL" || k === "AIVO_REQUIRE_DB_CERTIFICATION") continue;
    if (k.startsWith("VITEST") || k === "TEST") continue;
    env[k] = v;
  }
  return { ...env, ...overrides };
}

function runSuite(label: string, env: NodeJS.ProcessEnv) {
  const report = path.join(scratch, `${label}.json`);
  const res = spawnSync(process.execPath, [VITEST_CLI, "run", SUITE, "--reporter=json", `--outputFile=${report}`], {
    cwd: SERVICE_DIR,
    env,
    encoding: "utf8",
    timeout: 180_000,
  });
  const json = existsSync(report)
    ? (JSON.parse(readFileSync(report, "utf8")) as { numPassedTests: number; numFailedTests: number; numPendingTests: number; numTodoTests: number; success: boolean })
    : null;
  return { status: res.status, out: `${res.stdout ?? ""}${res.stderr ?? ""}`, json };
}

describe("AIVO_REQUIRE_DB_CERTIFICATION — IEP real-Postgres suites never pass as skips in a certification run", () => {
  it("ordinary run without AIVO_TEST_DATABASE_URL: the suite's cases skip", () => {
    const r = runSuite("ordinary", childEnv({}));
    expect(r.status, r.out).toBe(0);
    expect(r.json, r.out).not.toBeNull();
    expect({ passed: r.json!.numPassedTests, failed: r.json!.numFailedTests, skipped: r.json!.numPendingTests }).toEqual({ passed: 0, failed: 0, skipped: 1 });
  }, 200_000);

  it("certification run without AIVO_TEST_DATABASE_URL: the run FAILS with the reason — no skipped-green report", () => {
    const r = runSuite("strict", childEnv({ AIVO_REQUIRE_DB_CERTIFICATION: "1" }));
    expect(r.status, r.out).not.toBe(0);
    expect(r.out).toMatch(/AIVO_REQUIRE_DB_CERTIFICATION=1 but AIVO_TEST_DATABASE_URL is not set/);
    // Either no report at all (the global setup aborted the run) or a failed
    // one — never a successful report of skipped cases.
    if (r.json) {
      expect(r.json.success).toBe(false);
      expect(r.json.numPendingTests + r.json.numTodoTests).toBe(0);
    }
  }, 200_000);
});
