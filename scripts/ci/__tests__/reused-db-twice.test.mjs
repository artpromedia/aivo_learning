/**
 * reused-db-twice.mjs — the T3 "pass twice on one database" gate.
 *
 * DB-free: report parsing and verdicts on synthetic reports; the real
 * node:test executor on throwaway suites (pass, fail, all-skipped); the
 * two-run loop with an injected runner (a count mismatch between the runs
 * fails); the child environment (each suite gets its own database, never the
 * parent's test context); the suite list naming files that exist; and the
 * CLI refusing to start without DATABASE_URL or with arguments.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  SUITES,
  RUNS_PER_SUITE,
  judgeRun,
  parseTapSummary,
  parseVitestSummary,
  runAll,
  runSuiteOnce,
  suiteEnv,
  tail,
  webDatabaseUrl,
} from "../reused-db-twice.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const SCRIPT = path.join(ROOT, "scripts", "ci", "reused-db-twice.mjs");

const TAP_OK = ["TAP version 13", "ok 1 - a", "1..1", "# tests 3", "# suites 0", "# pass 2", "# fail 0", "# cancelled 0", "# skipped 1", "# todo 0", "# duration_ms 5"].join("\n");

test("parseTapSummary reads the closing counts; no summary is null", () => {
  assert.deepEqual(parseTapSummary(TAP_OK), { tests: 3, passed: 2, failed: 0, skipped: 1 });
  assert.deepEqual(parseTapSummary(TAP_OK.replace("# fail 0", "# fail 1").replace("# cancelled 0", "# cancelled 2")), { tests: 3, passed: 2, failed: 3, skipped: 1 });
  assert.equal(parseTapSummary("TAP version 13\nnot ok 1 - crashed\n"), null);
});

test("parseVitestSummary counts failed cases, files that failed to load and an unexplained failure", () => {
  assert.deepEqual(parseVitestSummary({ numTotalTests: 15, numPassedTests: 14, numFailedTests: 0, numPendingTests: 1, numTodoTests: 0, success: true, testResults: [] }), { tests: 15, passed: 14, failed: 0, skipped: 1 });
  assert.equal(parseVitestSummary({ numTotalTests: 2, numPassedTests: 1, numFailedTests: 1, success: false, testResults: [] }).failed, 1);
  assert.equal(parseVitestSummary({ numTotalTests: 0, numPassedTests: 0, numFailedTests: 0, success: false, testResults: [{ status: "failed", assertionResults: [] }] }).failed, 1);
  assert.equal(parseVitestSummary({ numTotalTests: 3, numPassedTests: 3, numFailedTests: 0, success: false, testResults: [] }).failed, 1);
  assert.equal(parseVitestSummary({}), null);
});

test("judgeRun: failures, a non-zero exit, zero tests, no report and a timeout all fail", () => {
  const s = (passed, failed, skipped = 0) => ({ tests: passed + failed + skipped, passed, failed, skipped });
  assert.deepEqual(judgeRun({ exitCode: 0, summary: s(3, 0) }), { ok: true, ran: 3, reason: null });
  assert.equal(judgeRun({ exitCode: 1, summary: s(2, 1) }).reason, "1 failed");
  assert.equal(judgeRun({ exitCode: 1, summary: s(3, 0) }).reason, "exit 1");
  assert.equal(judgeRun({ exitCode: 0, summary: s(0, 0, 4) }).reason, "ran zero tests");
  assert.equal(judgeRun({ exitCode: 0, summary: s(0, 0) }).ok, false);
  assert.match(judgeRun({ exitCode: 1, summary: null }).reason, /no test report/);
  assert.equal(judgeRun({ exitCode: 0, timedOut: true, summary: s(3, 0) }).reason, "timed out");
});

/** A throwaway package dir whose `--import tsx` resolves (tsx linked in). */
function fixturePackage() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "reused-db-twice-fixture-"));
  const pkg = path.join(root, "pkg");
  fs.mkdirSync(path.join(pkg, "node_modules"), { recursive: true });
  fs.symlinkSync(fs.realpathSync(path.join(ROOT, "services", "admin-svc", "node_modules", "tsx")), path.join(pkg, "node_modules", "tsx"), "dir");
  const write = (name, body) => fs.writeFileSync(path.join(pkg, name), `import { test } from "node:test";\nimport assert from "node:assert/strict";\n${body}\n`);
  write("pass.test.ts", 'test("one", () => assert.equal(1, 1));\ntest("two", () => assert.equal(process.env.DATABASE_URL, "postgres://fixture/platform"));');
  write("fail.test.ts", 'test("one", () => assert.equal(1, 1));\ntest("two", () => assert.equal(1, 2));');
  write("skip.test.ts", 'test("only skips", { skip: "no database" }, () => {});');
  const workDir = path.join(root, "work");
  fs.mkdirSync(workDir);
  return { root, workDir };
}

test("runSuiteOnce executes a real node:test suite with its database and reads its report", { timeout: 120_000 }, () => {
  const { root, workDir } = fixturePackage();
  const urls = { platform: "postgres://fixture/platform", web: "postgres://fixture/web" };
  const suite = (file) => ({ id: `fixture/${file}`, dir: "pkg", runner: "node-test", file, db: "platform" });
  try {
    const pass = runSuiteOnce(suite("pass.test.ts"), { urls, workDir, runNumber: 1, repoRoot: root });
    assert.equal(pass.exitCode, 0, fs.readFileSync(pass.logPath, "utf8"));
    assert.deepEqual(pass.summary, { tests: 2, passed: 2, failed: 0, skipped: 0 });
    assert.deepEqual(judgeRun(pass), { ok: true, ran: 2, reason: null });

    const fail = runSuiteOnce(suite("fail.test.ts"), { urls, workDir, runNumber: 1, repoRoot: root });
    assert.notEqual(fail.exitCode, 0);
    assert.equal(judgeRun(fail).reason, "1 failed");

    const skip = runSuiteOnce(suite("skip.test.ts"), { urls, workDir, runNumber: 1, repoRoot: root });
    assert.equal(skip.exitCode, 0);
    assert.equal(judgeRun(skip).reason, "ran zero tests");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("runAll runs each suite twice, prints one line per run, and fails a suite whose runs disagree", () => {
  const lines = [];
  const counts = { a: [3, 3], b: [3, 2], c: [2, 2] };
  const calls = [];
  const runOnce = (suite, n) => {
    calls.push(`${suite.id}#${n}`);
    const passed = counts[suite.id][n - 1];
    const failed = suite.id === "c" && n === 2 ? 1 : 0;
    return { exitCode: failed ? 1 : 0, summary: { tests: passed + failed, passed, failed, skipped: 0 } };
  };
  const { ok, results } = runAll([{ id: "a" }, { id: "b" }, { id: "c" }], { runOnce, log: (l) => lines.push(l) });
  assert.equal(RUNS_PER_SUITE, 2);
  assert.deepEqual(calls, ["a#1", "a#2", "b#1", "b#2", "c#1", "c#2"]);
  assert.equal(ok, false);
  assert.deepEqual(results.map((r) => [r.id, r.ok]), [["a", true], ["b", false], ["c", false]]);
  assert.equal(lines.filter((l) => / run \d\/2: /.test(l)).length, 6);
  assert.ok(lines.some((l) => l.includes("c run 2/2: FAIL") && l.includes("1 failed")));
  assert.ok(lines.some((l) => l.includes("b: FAIL — the runs ran different numbers of tests (3 vs 2)")));
  assert.match(lines.at(-1), /1\/3 suites passed 2 consecutive runs on one database; failed: b, c/);

  const green = runAll([{ id: "a" }], { runOnce, log: () => {} });
  assert.equal(green.ok, true);
});

test("each suite gets its own database and never the parent's test context", () => {
  const urls = { platform: "postgres://u:p@h/plat", web: "postgres://u:p@h/plat_reused_web" };
  const base = { NODE_TEST_CONTEXT: "child-v8", DATABASE_URL: "x", AIVO_TEST_DATABASE_URL: "y", AIVO_REUSED_DB_WEB_DATABASE_URL: "z", KEEP: "1" };
  const platform = suiteEnv({ db: "platform" }, urls, base);
  assert.equal(platform.DATABASE_URL, urls.platform);
  assert.equal(platform.AIVO_TEST_DATABASE_URL, urls.platform);
  assert.equal(platform.NODE_TEST_CONTEXT, undefined);
  assert.equal(platform.KEEP, "1");
  const web = suiteEnv({ db: "web" }, urls, base);
  assert.equal(web.DATABASE_URL, urls.web);
  assert.equal(web.AIVO_TEST_DATABASE_URL, undefined);
  assert.equal(web.AIVO_REUSED_DB_WEB_DATABASE_URL, undefined);

  assert.deepEqual(webDatabaseUrl("postgres://u:p@h:5432/aivo_ci", undefined), { url: "postgres://u:p@h:5432/aivo_ci_reused_web", create: "aivo_ci_reused_web" });
  assert.deepEqual(webDatabaseUrl("postgres://u:p@h/aivo_ci", "postgres://u:p@h/web"), { url: "postgres://u:p@h/web", create: null });
  assert.equal(tail("a\npass=s3cret\nb", ["s3cret"]), "a\npass=***\nb");
});

test("the suite list names the nine T3 suites, each an existing file with a known runner", () => {
  assert.equal(SUITES.length, 9);
  assert.equal(new Set(SUITES.map((s) => s.id)).size, 9);
  for (const s of SUITES) {
    assert.ok(fs.existsSync(path.join(ROOT, s.dir, s.file)), `${s.id}: ${s.dir}/${s.file} exists`);
    assert.ok(["node-test", "vitest"].includes(s.runner), s.id);
    assert.ok(["platform", "web"].includes(s.db), s.id);
  }
  assert.deepEqual(SUITES.filter((s) => s.db === "web").map((s) => s.dir), ["apps/web"]);
});

test("the CLI refuses to start without DATABASE_URL, or with arguments", () => {
  const env = { ...process.env };
  delete env.DATABASE_URL;
  delete env.NODE_TEST_CONTEXT;
  const noDb = spawnSync(process.execPath, [SCRIPT], { env, encoding: "utf8" });
  assert.equal(noDb.status, 2);
  assert.match(noDb.stderr, /DATABASE_URL is not set/);
  const withArg = spawnSync(process.execPath, [SCRIPT, "--only", "x"], { env: { ...env, DATABASE_URL: "postgres://u:p@h/db" }, encoding: "utf8" });
  assert.equal(withArg.status, 2);
  assert.match(withArg.stderr, /takes no arguments/);
  assert.ok(!withArg.stderr.includes("u:p@h"), "no connection string printed");
});
