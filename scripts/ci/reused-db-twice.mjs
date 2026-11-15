#!/usr/bin/env node
/**
 * reused-db-twice — proves the T3 suites pass on a database an earlier run
 * already used.
 *
 * Every suite in SUITES runs TWICE IN A ROW, in separate processes, against
 * the same database: the second run meets every row, lock and backoff the
 * first one left behind. A suite that hard-codes tenant or row ids, leaves
 * rows another run then counts, or waits on the wall clock fails its second
 * run here even though it passes on a fresh database (deferred.md T3).
 *
 *   node scripts/ci/reused-db-twice.mjs
 *
 * Environment (the same variables the DB-marked jobs in ci.yml set):
 *   DATABASE_URL  required. The platform database (packages/db journal). The
 *                 script builds @aivo/db if stale and applies its journal
 *                 first, so a fresh service-container database works.
 *                 Platform suites get it as DATABASE_URL and
 *                 AIVO_TEST_DATABASE_URL.
 *   AIVO_REUSED_DB_WEB_DATABASE_URL  optional. The apps/web database (the web
 *                 journal; its suite migrates it itself). Unset, the script
 *                 creates `<DATABASE_URL's database>_reused_web` next to it
 *                 with psql, which needs CREATEDB on DATABASE_URL's role (the
 *                 CI service container's superuser has it). Web and platform
 *                 schemas both define tables such as tenants, so they never
 *                 share one database.
 *
 * Output: one line per suite and run, then a summary. Exit 0 only when every
 * run of every suite exited 0, reported no failure, ran at least one test
 * (a suite whose cases all skipped ran nothing), and both runs of a suite
 * ran the same number of tests. Exit 2 on a setup error. Connection strings
 * are never printed.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const RUNS_PER_SUITE = 2;
const RUN_TIMEOUT_MS = 15 * 60_000;

/**
 * The T3 suites (deferred.md T3, burndown-plan.md section I). `db` names the
 * database the suite gets: "platform" = DATABASE_URL, "web" = the web one.
 * `nodeArgs` mirror the flags the package's own test script passes.
 */
export const SUITES = Object.freeze([
  { id: "admin-svc/seats", dir: "services/admin-svc", runner: "node-test", file: "tests/seats.test.ts", db: "platform", nodeArgs: ["--test-force-exit"] },
  { id: "admin-svc/lead-intake-backfill-recovery", dir: "services/admin-svc", runner: "node-test", file: "tests/lead-intake-backfill-recovery.test.ts", db: "platform", nodeArgs: ["--test-force-exit"] },
  { id: "learning-svc/cross-domain-governance", dir: "services/learning-svc", runner: "node-test", file: "tests/cross-domain-governance.integration.test.ts", db: "platform" },
  { id: "assessment-svc/n5-document-retention", dir: "services/assessment-svc", runner: "node-test", file: "test/n5-document-retention.test.ts", db: "platform" },
  { id: "billing-svc/ops-recovery", dir: "services/billing-svc", runner: "node-test", file: "tests/ops-recovery.test.ts", db: "platform" },
  { id: "engagement-svc/bx04-review-fixes", dir: "services/engagement-svc", runner: "node-test", file: "tests/bx04-review-fixes.test.ts", db: "platform" },
  { id: "family-svc/sca-ingestion-parse-jobs", dir: "services/family-svc", runner: "node-test", file: "test/sca-ingestion-parse-jobs.test.ts", db: "platform" },
  { id: "db/admin-operations", dir: "packages/db", runner: "vitest", file: "src/__tests__/admin-operations.integration.test.ts", db: "platform" },
  { id: "web/consent-decision-authority", dir: "apps/web", runner: "vitest", file: "src/server/__tests__/consent-decision-authority.pg.test.ts", db: "web" },
]);

// ---------------------------------------------------------------------------
// reports
// ---------------------------------------------------------------------------

/** node:test TAP → counts from its closing `# tests N` … block (null when absent). */
export function parseTapSummary(text) {
  const read = (name) => {
    const m = new RegExp(`^# ${name} (\\d+)\\s*$`, "m").exec(text);
    return m ? Number(m[1]) : null;
  };
  const tests = read("tests");
  if (tests === null) return null;
  return {
    tests,
    passed: read("pass") ?? 0,
    failed: (read("fail") ?? 0) + (read("cancelled") ?? 0),
    skipped: (read("skipped") ?? 0) + (read("todo") ?? 0),
  };
}

/** vitest `--reporter=json` → the same counts (null when unreadable). */
export function parseVitestSummary(json) {
  if (!json || typeof json.numTotalTests !== "number") return null;
  // A file that failed to load (import error, beforeAll throw before any
  // case) has no assertion results; count it as a failure too.
  const fileErrors = Array.isArray(json.testResults)
    ? json.testResults.filter((r) => r && r.status === "failed" && (!Array.isArray(r.assertionResults) || r.assertionResults.length === 0)).length
    : 0;
  let failed = (json.numFailedTests ?? 0) + fileErrors;
  // vitest says the run failed but no case or file did: still a failure.
  if (json.success === false && failed === 0) failed = 1;
  return {
    tests: json.numTotalTests,
    passed: json.numPassedTests ?? 0,
    failed,
    skipped: (json.numPendingTests ?? 0) + (json.numTodoTests ?? 0),
  };
}

/** One run's verdict: { ok, ran, reason }. */
export function judgeRun({ exitCode, timedOut = false, summary }) {
  if (timedOut) return { ok: false, ran: summary ? summary.passed + summary.failed : 0, reason: "timed out" };
  if (!summary) return { ok: false, ran: 0, reason: `no test report (exit ${exitCode})` };
  const ran = summary.passed + summary.failed;
  if (summary.failed > 0) return { ok: false, ran, reason: `${summary.failed} failed` };
  if (exitCode !== 0) return { ok: false, ran, reason: `exit ${exitCode}` };
  if (ran === 0) return { ok: false, ran, reason: "ran zero tests" };
  return { ok: true, ran, reason: null };
}

// ---------------------------------------------------------------------------
// running
// ---------------------------------------------------------------------------

/** The child environment for one suite: its database, never the runner's test context. */
export function suiteEnv(suite, urls, base = process.env) {
  const env = { ...base };
  delete env.NODE_TEST_CONTEXT;
  delete env.AIVO_REUSED_DB_WEB_DATABASE_URL;
  if (suite.db === "web") {
    env.DATABASE_URL = urls.web;
    delete env.AIVO_TEST_DATABASE_URL;
  } else {
    env.DATABASE_URL = urls.platform;
    env.AIVO_TEST_DATABASE_URL = urls.platform;
  }
  return env;
}

export function commandFor(suite, reportPath, repoRoot = REPO_ROOT) {
  const cwd = path.join(repoRoot, suite.dir);
  if (suite.runner === "node-test") {
    return {
      cwd,
      command: process.execPath,
      args: [
        "--import",
        "tsx",
        "--test",
        ...(suite.nodeArgs ?? []),
        "--test-reporter=tap",
        `--test-reporter-destination=${reportPath}`,
        suite.file,
      ],
    };
  }
  if (suite.runner === "vitest") {
    return {
      cwd,
      command: path.join(cwd, "node_modules", ".bin", "vitest"),
      args: ["run", "--reporter=json", `--outputFile=${reportPath}`, suite.file],
    };
  }
  throw new Error(`${suite.id}: unknown runner ${suite.runner}`);
}

/** Run one suite once; returns { exitCode, timedOut, summary, logPath }. */
export function runSuiteOnce(suite, { urls, workDir, runNumber, repoRoot = REPO_ROOT, timeoutMs = RUN_TIMEOUT_MS }) {
  const slug = `${suite.id.replace(/[^A-Za-z0-9._-]/g, "_")}.run${runNumber}`;
  const reportPath = path.join(workDir, `${slug}.${suite.runner === "vitest" ? "json" : "tap"}`);
  const logPath = path.join(workDir, `${slug}.log`);
  fs.rmSync(reportPath, { force: true });
  const { cwd, command, args } = commandFor(suite, reportPath, repoRoot);
  const res = spawnSync(command, args, {
    cwd,
    env: suiteEnv(suite, urls),
    encoding: "utf8",
    timeout: timeoutMs,
    killSignal: "SIGKILL",
    maxBuffer: 256 * 1024 * 1024,
  });
  fs.writeFileSync(logPath, `${res.stdout ?? ""}\n${res.stderr ?? ""}\n${res.error ? `spawn error: ${res.error.message}\n` : ""}`);
  let summary = null;
  if (fs.existsSync(reportPath)) {
    const raw = fs.readFileSync(reportPath, "utf8");
    try {
      summary = suite.runner === "vitest" ? parseVitestSummary(JSON.parse(raw)) : parseTapSummary(raw);
    } catch {
      summary = null;
    }
  }
  return {
    exitCode: res.status ?? (res.signal ? `signal ${res.signal}` : "unknown"),
    timedOut: res.error?.code === "ETIMEDOUT",
    summary,
    logPath,
  };
}

/** Last lines of a log, with every given secret masked. */
export function tail(text, secrets = [], lines = 40) {
  let out = text.split("\n").slice(-lines).join("\n");
  for (const s of secrets) if (s) out = out.split(s).join("***");
  return out;
}

/**
 * Run every suite RUNS_PER_SUITE times in a row. `runOnce` is injectable for
 * the self-test. Returns { ok, results }.
 */
export function runAll(suites, { runOnce, log = console.log, secrets = [] }) {
  const results = [];
  for (const suite of suites) {
    const runs = [];
    for (let n = 1; n <= RUNS_PER_SUITE; n++) {
      const started = Date.now();
      const r = runOnce(suite, n);
      const verdict = judgeRun(r);
      const s = r.summary;
      const counts = s ? `${verdict.ran} ran, ${s.passed} passed, ${s.failed} failed, ${s.skipped} skipped` : "no report";
      const secs = ((Date.now() - started) / 1000).toFixed(1);
      log(`[reused-db-twice] ${suite.id} run ${n}/${RUNS_PER_SUITE}: ${verdict.ok ? "PASS" : "FAIL"} (${counts}; ${secs}s)${verdict.reason ? ` — ${verdict.reason}` : ""}`);
      if (!verdict.ok && r.logPath && fs.existsSync(r.logPath)) {
        log(tail(fs.readFileSync(r.logPath, "utf8"), secrets).replace(/^/gm, "    "));
      }
      runs.push({ ...verdict, summary: s });
    }
    let ok = runs.every((r) => r.ok);
    const ranCounts = runs.map((r) => r.ran);
    if (ok && new Set(ranCounts).size > 1) {
      ok = false;
      log(`[reused-db-twice] ${suite.id}: FAIL — the runs ran different numbers of tests (${ranCounts.join(" vs ")})`);
    }
    results.push({ id: suite.id, ok, runs });
  }
  const failed = results.filter((r) => !r.ok);
  log(`[reused-db-twice] ${results.length - failed.length}/${results.length} suites passed ${RUNS_PER_SUITE} consecutive runs on one database${failed.length ? `; failed: ${failed.map((r) => r.id).join(", ")}` : ""}`);
  return { ok: failed.length === 0, results };
}

// ---------------------------------------------------------------------------
// setup
// ---------------------------------------------------------------------------

/** libpq environment for a URL, so no password reaches argv. */
export function pgEnv(url, base = process.env) {
  const u = new URL(url);
  return {
    ...base,
    PGHOST: decodeURIComponent(u.hostname),
    PGPORT: u.port || "5432",
    PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password),
    PGDATABASE: decodeURIComponent(u.pathname.replace(/^\//, "")),
  };
}

/** The web database's URL: the configured one, or `<db>_reused_web` beside DATABASE_URL. */
export function webDatabaseUrl(platformUrl, configured) {
  if (configured) return { url: configured, create: null };
  const u = new URL(platformUrl);
  const name = `${decodeURIComponent(u.pathname.replace(/^\//, "")) || "postgres"}_reused_web`;
  if (!/^[A-Za-z0-9_]{1,63}$/.test(name)) throw new Error("cannot derive a web database name from DATABASE_URL's database; set AIVO_REUSED_DB_WEB_DATABASE_URL");
  u.pathname = `/${name}`;
  return { url: u.toString(), create: name };
}

function ensureDatabase(platformUrl, name) {
  const run = (sqlText) =>
    spawnSync("psql", ["-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-d", "postgres"], {
      input: sqlText,
      env: { ...pgEnv(platformUrl), PGDATABASE: "postgres" },
      encoding: "utf8",
      timeout: 60_000,
    });
  const exists = run(`SELECT 1 FROM pg_database WHERE datname = '${name}';`);
  if (exists.error || exists.status !== 0) throw new Error(`psql could not reach the server: ${(exists.error?.message ?? exists.stderr ?? "").trim().split("\n")[0]}`);
  if (exists.stdout.trim() === "1") return false;
  const made = run(`CREATE DATABASE "${name}";`);
  if (made.status !== 0) throw new Error(`CREATE DATABASE ${name} failed: ${(made.stderr ?? "").trim().split("\n")[0]}`);
  return true;
}

function pnpm(args, env) {
  const res = spawnSync("pnpm", args, { cwd: REPO_ROOT, env, stdio: ["ignore", "inherit", "inherit"], timeout: 20 * 60_000 });
  if (res.status !== 0) throw new Error(`pnpm ${args.join(" ")} failed (exit ${res.status ?? res.signal})`);
}

function main() {
  if (process.argv.length > 2) {
    console.error("[reused-db-twice] takes no arguments; the suite list is SUITES in this file");
    return 2;
  }
  const platform = process.env.DATABASE_URL;
  if (!platform) {
    console.error("[reused-db-twice] DATABASE_URL is not set — run this in a job with a PostgreSQL service");
    return 2;
  }
  const secrets = [];
  let web;
  try {
    secrets.push(decodeURIComponent(new URL(platform).password));
    web = webDatabaseUrl(platform, process.env.AIVO_REUSED_DB_WEB_DATABASE_URL);
    secrets.push(decodeURIComponent(new URL(web.url).password));
    console.log("[reused-db-twice] building @aivo/db (if stale) and applying its journal to DATABASE_URL");
    pnpm(["--filter", "@aivo/db", "run", "build:if-stale"], process.env);
    pnpm(["--filter", "@aivo/db", "run", "db:migrate"], process.env);
    if (web.create) {
      const created = ensureDatabase(platform, web.create);
      console.log(`[reused-db-twice] web database ${web.create} ${created ? "created" : "already present"} (its suite applies the web journal)`);
    }
  } catch (err) {
    console.error(`[reused-db-twice] setup failed: ${tail(String(err.message), secrets, 5)}`);
    return 2;
  }
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "reused-db-twice-"));
  console.log(`[reused-db-twice] ${SUITES.length} suites × ${RUNS_PER_SUITE} runs; reports and logs in ${workDir}`);
  const urls = { platform, web: web.url };
  const { ok } = runAll(SUITES, {
    runOnce: (suite, n) => runSuiteOnce(suite, { urls, workDir, runNumber: n }),
    secrets,
  });
  return ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main();
}
