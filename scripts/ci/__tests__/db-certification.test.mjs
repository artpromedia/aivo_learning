// =============================================================================
// db-certification.test.mjs — negative harness for the P07 real-Postgres
// certification (scripts/ci/db-certification.mjs).
// -----------------------------------------------------------------------------
// Runs WITHOUT a database: reporter output comes from committed fixtures that
// were captured from REAL node:test (certification reporter) and vitest runs
// (scripts/ci/__fixtures__/db-certification/), and the Postgres checks go
// through an injected fake `psql`. A certification that cannot fail certifies
// nothing, so almost every case here proves a FAIL:
//
//   missing DB / runtime credential, unreachable or over-privileged runtime
//   role (superuser, BYPASSRLS, owner, wrong role, other database), incomplete
//   schema, missing tool, a required suite filtered out, a skipped / todo /
//   failed case, zero executed cases, a suite below its floor, a missing
//   report, a non-zero exit, a timeout, manifest drift, SHA mismatch, tracked
//   changes, RLS probe leaks — and the fan-in / release-binding checks.
//
// It also pins the REAL wiring: the committed manifest equals source
// discovery, the P07 acceptance groups exist, and ci.yml runs both legs
// against postgres:16 and makes `verify` depend on them.
//
// Run: node --test scripts/ci/__tests__/db-certification.test.mjs
// =============================================================================

import { test, describe, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import * as cert from "../db-certification.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");
const FIX = path.join(REPO_ROOT, "scripts", "ci", "__fixtures__", "db-certification");
const CLI = path.join(REPO_ROOT, "scripts", "ci", "db-certification.mjs");
const SCRATCH = fs.mkdtempSync(path.join(os.tmpdir(), "db-certification-"));
after(() => fs.rmSync(SCRATCH, { recursive: true, force: true }));

const SHA = "0123456789abcdef0123456789abcdef01234567";
const OWNER_PASSWORD = "owner-pw-Zq8vN3kL";
const RUNTIME_PASSWORD = "rt-pw-Hj4uY7tR2x";
const OWNER_URL = `postgres://postgres:${OWNER_PASSWORD}@db.internal:5432/aivo_cert`;
const RUNTIME_URL = `postgres://app_runtime:${RUNTIME_PASSWORD}@db.internal:5432/aivo_cert`;
const TENANT = "11111111-2222-4333-8444-555555555555";
const JOURNAL = {
  entries: [
    { tag: "0000_base", when: 1000 },
    { tag: "0001_rls_backstop", when: 2000 },
    { tag: "0002_head", when: 3000 },
  ],
  sha256: "journal-digest",
  latest: { tag: "0002_head", when: 3000 },
};

// ---------------------------------------------------------------------------
// fixture manifest (two services mirroring the real runner kinds)
// ---------------------------------------------------------------------------

function manifest() {
  return {
    schema: cert.MANIFEST_SCHEMA,
    strictEnv: cert.STRICT_ENV,
    artifact: cert.ARTIFACT_NAME,
    services: [
      {
        id: "fam",
        dir: "services/fam",
        runner: "node-test",
        testRoot: "test",
        recursive: false,
        databaseEnv: "DATABASE_URL",
        dbMarkers: ["dbSuiteSkip(", "process.env.DATABASE_URL"],
        runtimeRole: { env: "AIVO_RLS_RUNTIME_DATABASE_URL", role: "app_runtime", usedBySuites: true, probeTables: ["learners"] },
        concurrency: 2,
        timeoutMinutes: 5,
        acceptance: { "runtime-role-read-matrix": ["test/beta.test.mjs"] },
        nonDbSkipGates: [],
        suites: [
          { file: "test/alpha.test.mjs", minCases: 4 },
          { file: "test/beta.test.mjs", minCases: 3, tools: ["tesseract"] },
          { file: "test/gamma.test.mjs", minCases: 1 },
        ],
      },
      {
        id: "iepx",
        dir: "services/iepx",
        runner: "vitest",
        testRoot: "src",
        recursive: true,
        databaseEnv: "AIVO_TEST_DATABASE_URL",
        dbMarkers: ["process.env.AIVO_TEST_DATABASE_URL", "setupTestStack("],
        runtimeRole: { env: "AIVO_RLS_RUNTIME_DATABASE_URL", role: "app_runtime", usedBySuites: false, probeTables: ["sped_iep_plans"] },
        fileParallelism: false,
        timeoutMinutes: 5,
        acceptance: { "observation-atomicity": ["src/obs.test.ts"] },
        nonDbSkipGates: [],
        suites: [
          { file: "src/obs.test.ts", minCases: 2 },
          { file: "src/lib/consent.test.ts", minCases: 2 },
        ],
      },
    ],
  };
}

const MANIFEST_INFO = { path: "scripts/ci/db-certification-manifest.json", sha256: "manifest-digest" };
const readFix = (name) => fs.readFileSync(path.join(FIX, name), "utf8");
const svcOf = (m, id) => m.services.find((s) => s.id === id);

// ---------------------------------------------------------------------------
// fake database
// ---------------------------------------------------------------------------

function fakeDb(overrides = {}) {
  const st = {
    ownerReachable: true,
    runtimeReachable: true,
    applied: JOURNAL.entries.length,
    latestWhen: JOURNAL.latest.when,
    runtimeUser: "app_runtime",
    runtimeDatabase: "aivo_cert",
    rolsuper: false,
    rolbypassrls: false,
    tables: { learners: { owner: "postgres", rls: true }, sped_iep_plans: { owner: "postgres", rls: true } },
    ownerRows: 12,
    tenants: 4,
    top: [TENANT, "5"],
    runtimeNoTenant: 0,
    runtimeScoped: 5,
    ...overrides,
  };
  const calls = [];
  const q = (url, sql) => {
    const u = new URL(url);
    const runtime = u.username === "app_runtime";
    calls.push({ runtime, sql });
    if (runtime && !st.runtimeReachable) throw new Error(`password authentication failed for user "app_runtime" (${url})`);
    if (!runtime && !st.ownerReachable) throw new Error(`could not connect to server: Connection refused (${url})`);
    const t = (b) => (b ? "t" : "f");
    if (sql.includes("current_setting('server_version')")) return [["aivo_cert", "postgres", "t", "16.4"]];
    if (sql.includes("count(*)::int, max(created_at)")) return [[String(st.applied), String(st.latestWhen)]];
    if (sql.includes("order by created_at desc limit 1")) return [[String(st.latestWhen), "migration-hash"]];
    if (sql.includes("r.rolbypassrls from pg_roles r") && sql.includes("current_database()")) {
      return [[st.runtimeUser, st.runtimeDatabase, t(st.rolsuper), t(st.rolbypassrls)]];
    }
    if (sql.includes("from pg_class c")) {
      return Object.entries(st.tables).map(([name, v]) => [name, v.owner === "$runtime" ? st.runtimeUser : v.owner, t(v.rls), "f"]);
    }
    if (sql.includes("count(distinct tenant_id)")) return [[String(st.tenants)]];
    if (sql.includes("group by 1 order by 2 desc")) return st.top ? [st.top] : [];
    if (sql.includes("set local app.tenant_id")) return [[String(st.runtimeScoped)]];
    if (/select count\(\*\)::int from public\.\w+;/.test(sql)) return [[String(runtime ? st.runtimeNoTenant : st.ownerRows)]];
    throw new Error(`fake psql: unexpected SQL: ${sql}`);
  };
  return { q, calls, st };
}

function env(extra = {}) {
  return {
    DATABASE_URL: OWNER_URL,
    AIVO_TEST_DATABASE_URL: OWNER_URL,
    AIVO_RLS_RUNTIME_DATABASE_URL: RUNTIME_URL,
    GITHUB_SHA: SHA,
    GITHUB_REPOSITORY: "artpromedia/AIVO-LEARNING-ENTERPRISE-READY",
    GITHUB_RUN_ID: "1",
    ...extra,
  };
}

function reportFor(svc, text) {
  const dir = path.join("/fixture-root", svc.dir);
  return svc.runner === "node-test" ? cert.parseNodeTestReport(text, dir) : cert.parseVitestReport(JSON.parse(text), dir);
}

/**
 * Certify one fixture service. `report` is the raw reporter text; `run`
 * overrides the runner outcome; `db` / `envExtra` / `git` shape the world.
 */
function certify(id, { m = manifest(), report, run = {}, db = fakeDb(), envExtra = {}, git, tools = () => true, discover } = {}) {
  const svc = svcOf(m, id);
  let executed = false;
  const att = cert.certifyService({
    svc,
    manifestInfo: MANIFEST_INFO,
    env: env(envExtra),
    rawDir: SCRATCH,
    deps: {
      repoRoot: "/fixture-root",
      psql: db.q,
      toolExists: tools,
      fileExists: () => true,
      journal: JOURNAL,
      git: git ?? ((args) => (args[0] === "rev-parse" ? `${SHA}\n` : "")),
      discover: discover ?? ((s) => ({ files: s.suites.map((x) => x.file), db: s.suites.map((x) => x.file), skipOnly: [] })),
      execute: (s) => {
        executed = true;
        const text = report ?? readFix(s.runner === "node-test" ? "node-test-pass.ndjson" : "vitest-pass.json");
        return {
          run: { started: true, exitCode: 0, timedOut: false, reportMissing: false, durationMs: 1, command: "fixture", ...run },
          parsed: run.reportMissing ? null : reportFor(s, text),
        };
      },
    },
  });
  return { att, executed, codes: att.failures.map((f) => f.code) };
}

function assertFails(r, code) {
  assert.equal(r.att.verdict, "FAIL", `expected FAIL, got ${r.att.verdict}`);
  assert.ok(r.codes.includes(code), `expected failure ${code}; got ${JSON.stringify(r.codes)}`);
}

/** Rewrite the NDJSON fixture line by line. */
function mutateNdjson(text, fn) {
  return (
    text
      .split("\n")
      .filter(Boolean)
      .map((l) => fn(JSON.parse(l)))
      .filter(Boolean)
      .map((o) => JSON.stringify(o))
      .join("\n") + "\n"
  );
}

// ---------------------------------------------------------------------------
// the baseline: a complete, honest run certifies
// ---------------------------------------------------------------------------

describe("baseline — a complete run against a provisioned non-privileged role certifies", () => {
  test("node:test leg (fam): PASS, bound to SHA / schema / manifest, every case identified", () => {
    const r = certify("fam");
    assert.deepEqual(r.codes, []);
    assert.equal(r.att.verdict, "PASS");
    assert.equal(r.att.schema, cert.ATTESTATION_SCHEMA);
    assert.equal(r.att.subject.sha, SHA);
    assert.equal(r.att.manifest.sha256, "manifest-digest");
    assert.deepEqual(
      { latest: r.att.schemaRevision.latestMigration, applied: r.att.schemaRevision.appliedCount, complete: r.att.schemaRevision.complete },
      { latest: "0002_head", applied: 3, complete: true },
    );
    // 8 leaf cases: the parent of two subtests is folded into their names.
    assert.deepEqual(r.att.totals, { suites: 3, cases: 8, executed: 8, passed: 8, failed: 0, skipped: 0, todo: 0 });
    assert.deepEqual(
      r.att.suites.find((s) => s.file === "test/beta.test.mjs").cases.map((c) => c.name),
      [
        "beta: runtime role sees zero rows without tenant > owner sees the fixture",
        "beta: runtime role sees zero rows without tenant > runtime sees none",
        "beta: scoped read equals owner count",
      ],
    );
    for (const s of r.att.suites) for (const c of s.cases) assert.match(c.id, /^[0-9a-f]{16}$/);
    assert.deepEqual(
      { user: r.att.runtimeRole.currentUser, su: r.att.runtimeRole.rolsuper, bypass: r.att.runtimeRole.rolbypassrls },
      { user: "app_runtime", su: false, bypass: false },
    );
    assert.deepEqual(r.att.rlsProbe[0], { table: "learners", ownerRows: 12, tenants: 4, runtimeRowsWithoutTenant: 0, ownerRowsInProbeTenant: 5, runtimeRowsInProbeTenant: 5 });
    assert.deepEqual(r.att.acceptance, [{ name: "runtime-role-read-matrix", suites: ["test/beta.test.mjs"], executedCases: 3, verdict: "PASS" }]);
  });

  test("vitest leg (iepx): PASS", () => {
    const r = certify("iepx");
    assert.deepEqual(r.codes, []);
    assert.deepEqual(r.att.totals, { suites: 2, cases: 4, executed: 4, passed: 4, failed: 0, skipped: 0, todo: 0 });
  });

  test("the attestation carries no connection string, password or tenant id", () => {
    const blob = JSON.stringify(certify("fam").att);
    for (const leak of [OWNER_PASSWORD, RUNTIME_PASSWORD, "postgres://", "db.internal", TENANT]) {
      assert.ok(!blob.includes(leak), `attestation leaks ${leak}`);
    }
  });
});

// ---------------------------------------------------------------------------
// prerequisites: missing / unreachable / over-privileged → FAIL, nothing runs
// ---------------------------------------------------------------------------

describe("prerequisites — the certification refuses to run on a broken setup", () => {
  test("DATABASE_URL removed → FAIL, suites never executed", () => {
    const r = certify("fam", { envExtra: { DATABASE_URL: undefined } });
    assertFails(r, "prereq.database-url-missing");
    assert.ok(r.codes.includes("run.not-started"));
    assert.equal(r.executed, false);
    assert.equal(r.att.totals.executed, 0);
  });

  test("runtime credential (AIVO_RLS_RUNTIME_DATABASE_URL) removed → FAIL, suites never executed", () => {
    const r = certify("fam", { envExtra: { AIVO_RLS_RUNTIME_DATABASE_URL: undefined } });
    assertFails(r, "prereq.runtime-url-missing");
    assert.equal(r.executed, false);
  });

  test("the IEP leg's own contract: AIVO_TEST_DATABASE_URL removed → FAIL", () => {
    assertFails(certify("iepx", { envExtra: { AIVO_TEST_DATABASE_URL: undefined } }), "prereq.database-url-missing");
  });

  test("database unreachable → FAIL (error sanitized)", () => {
    const r = certify("fam", { db: fakeDb({ ownerReachable: false }) });
    assertFails(r, "prereq.database-unreachable");
    assert.ok(!JSON.stringify(r.att).includes(OWNER_PASSWORD));
  });

  test("runtime role cannot log in → FAIL (error sanitized)", () => {
    const r = certify("fam", { db: fakeDb({ runtimeReachable: false }) });
    assertFails(r, "prereq.runtime-unreachable");
    assert.ok(!JSON.stringify(r.att).includes(RUNTIME_PASSWORD));
  });

  test("runtime role bypasses RLS (BYPASSRLS) → FAIL", () => {
    assertFails(certify("fam", { db: fakeDb({ rolbypassrls: true }) }), "prereq.runtime-role-bypassrls");
  });

  test("runtime role is a superuser → FAIL", () => {
    assertFails(certify("fam", { db: fakeDb({ rolsuper: true }) }), "prereq.runtime-role-superuser");
  });

  test("the matrix handed the OWNER connection as the runtime role → FAIL", () => {
    const r = certify("fam", { db: fakeDb({ runtimeUser: "postgres", rolsuper: true, rolbypassrls: true }) });
    assertFails(r, "prereq.runtime-role-mismatch");
    assert.ok(r.codes.includes("prereq.runtime-role-superuser"));
  });

  test("runtime role owns a probed table (RLS without FORCE does not bind owners) → FAIL", () => {
    assertFails(certify("fam", { db: fakeDb({ tables: { learners: { owner: "$runtime", rls: true } } }) }), "prereq.runtime-role-owns-table");
  });

  test("RLS not enabled on a probed table → FAIL", () => {
    assertFails(certify("fam", { db: fakeDb({ tables: { learners: { owner: "postgres", rls: false } } }) }), "prereq.rls-disabled");
  });

  test("runtime URL points at a different database than the job's → FAIL", () => {
    const other = RUNTIME_URL.replace("/aivo_cert", "/some_other_db");
    assertFails(certify("fam", { envExtra: { AIVO_RLS_RUNTIME_DATABASE_URL: other } }), "prereq.runtime-target-mismatch");
  });

  test("schema not fully migrated → FAIL", () => {
    assertFails(certify("fam", { db: fakeDb({ applied: 2, latestWhen: 2000 }) }), "prereq.schema-incomplete");
  });

  test("a suite's declared tool is missing → FAIL before running", () => {
    const r = certify("fam", { tools: (t) => t !== "tesseract" });
    assertFails(r, "prereq.tool-missing");
    assert.equal(r.executed, false);
  });
});

// ---------------------------------------------------------------------------
// execution outcomes
// ---------------------------------------------------------------------------

describe("execution — skipped, filtered, failed or empty runs never certify", () => {
  const PASS = readFix("node-test-pass.ndjson");

  test("a required suite filtered out of the run → FAIL (suite.missing)", () => {
    const report = mutateNdjson(PASS, (o) => (o.file?.endsWith("/gamma.test.mjs") ? null : o));
    const r = certify("fam", { report });
    assertFails(r, "suite.missing");
    assert.ok(r.att.failures.some((f) => f.file === "test/gamma.test.mjs"));
  });

  test("one case skipped → FAIL (case.skipped)", () => {
    const report = mutateNdjson(PASS, (o) => (o.name === "gamma: atomic write" ? { ...o, skip: "DATABASE_URL not set" } : o));
    assertFails(certify("fam", { report }), "case.skipped");
  });

  test("one case todo → FAIL (case.todo)", () => {
    const report = mutateNdjson(PASS, (o) => (o.name === "runtime sees none" ? { ...o, todo: true } : o));
    assertFails(certify("fam", { report }), "case.todo");
  });

  test("zero cases executed (everything skipped) → FAIL", () => {
    const report = mutateNdjson(PASS, (o) => (o.event === "pass" && o.type === "test" ? { ...o, skip: true } : o));
    const r = certify("fam", { report });
    assertFails(r, "run.zero-executed");
    assert.ok(r.codes.includes("suite.zero-executed"));
  });

  test("an empty report (nothing collected) → FAIL", () => {
    const r = certify("fam", { report: "" });
    assertFails(r, "run.zero-executed");
    assert.equal(r.codes.filter((c) => c === "suite.missing").length, 3);
  });

  test("a failed case → FAIL (case.failed)", () => {
    const report = mutateNdjson(PASS, (o) => (o.name === "gamma: atomic write" ? { ...o, event: "fail", error: { failureType: "testCodeFailure", message: "expected 1 row" } } : o));
    assertFails(certify("fam", { report }), "case.failed");
  });

  test("a suite below its case floor → FAIL", () => {
    const m = manifest();
    svcOf(m, "fam").suites[2].minCases = 2;
    assertFails(certify("fam", { m }), "suite.below-floor");
  });

  test("no machine-readable report → FAIL", () => {
    assertFails(certify("fam", { run: { reportMissing: true, exitCode: 1 } }), "run.report-missing");
  });

  test("non-zero runner exit with an otherwise clean report → FAIL", () => {
    assertFails(certify("fam", { run: { exitCode: 1 } }), "run.nonzero-exit");
  });

  test("timeout → FAIL", () => {
    assertFails(certify("fam", { run: { timedOut: true, exitCode: null } }), "run.timeout");
  });

  test("real node:test shapes: skip reason, dynamic t.skip, todo, failure and a file that failed to load", () => {
    const r = certify("fam", { report: readFix("node-test-mixed.ndjson") });
    for (const code of ["case.skipped", "case.todo", "case.failed", "suite.load-failed", "suite.below-floor"]) assertFails(r, code);
    const beta = r.att.suites.find((s) => s.file === "test/beta.test.mjs");
    assert.deepEqual(beta.cases.map((c) => c.outcome), ["skipped", "failed"]);
    assert.equal(r.att.suites.find((s) => s.file === "test/alpha.test.mjs").counts.todo, 1);
  });

  test("failure text is sanitized: no credentials, URLs or e-mail addresses reach the attestation", () => {
    const blob = JSON.stringify(certify("fam", { report: readFix("node-test-mixed.ndjson") }).att);
    for (const leak of ["hunter2secret", "postgres://", "guardian-1@test.local"]) assert.ok(!blob.includes(leak), `leaks ${leak}`);
    assert.match(blob, /<redacted-url>/);
  });

  test("real vitest shapes: skipped, todo, failed, and a suite that failed to load", () => {
    const m = manifest();
    svcOf(m, "iepx").suites.push({ file: "src/broken.test.ts", minCases: 1 });
    const r = certify("iepx", { m, report: readFix("vitest-mixed.json") });
    for (const code of ["case.skipped", "case.todo", "case.failed", "suite.load-failed", "suite.zero-executed"]) assertFails(r, code);
  });

  test("a non-manifest file that failed to load still fails the run", () => {
    assertFails(certify("iepx", { report: readFix("vitest-mixed.json") }), "run.unexpected-file-failed");
  });
});

// ---------------------------------------------------------------------------
// the suite process tree (real processes, no DB)
// ---------------------------------------------------------------------------

/** A live, non-zombie process (an orphan reparented to a non-reaping PID 1 lingers as a zombie). */
function isLive(pid) {
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
    return !/^[ZX]$/.test(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[0]);
  } catch {
    try {
      process.kill(pid, 0);
      return !fs.existsSync("/proc/self/stat");
    } catch {
      return false;
    }
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * A tsx-shaped launcher: it starts the real worker in a child process and
 * relays only SIGINT/SIGTERM (a SIGKILL cannot be relayed). The worker keeps
 * writing a heartbeat — the stand-in for a test still writing to the
 * certification database — and, like a stuck test, ignores SIGTERM.
 */
function treeFixture({ launcherExits = false } = {}) {
  const dir = fs.mkdtempSync(path.join(SCRATCH, "tree-"));
  fs.writeFileSync(
    path.join(dir, "worker.mjs"),
    [
      'import fs from "node:fs";',
      'process.on("SIGTERM", () => {});',
      'fs.writeFileSync("worker.pid", String(process.pid));',
      'setInterval(() => fs.appendFileSync("heartbeat", "."), 20);',
      "",
    ].join("\n"),
  );
  fs.writeFileSync(
    path.join(dir, "launcher.mjs"),
    [
      'import { spawn } from "node:child_process";',
      'const child = spawn(process.execPath, ["worker.mjs"], { stdio: "ignore" });',
      'for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => child.kill(s));',
      launcherExits ? "setTimeout(() => process.exit(0), 300);" : 'child.on("exit", (c) => process.exit(c ?? 1));',
      "",
    ].join("\n"),
  );
  return { dir, pidOf: () => Number(fs.readFileSync(path.join(dir, "worker.pid"), "utf8")), beat: () => fs.statSync(path.join(dir, "heartbeat")).size };
}

describe("suite process tree — nothing from the run outlives it", () => {
  test("a timed-out run is killed as a WHOLE tree: the launcher's child that ignores SIGTERM does not keep writing", async () => {
    const fx = treeFixture();
    const r = cert.runSupervised({
      command: process.execPath,
      args: ["launcher.mjs"],
      cwd: fx.dir,
      env: process.env,
      timeoutMs: 700,
      graceMs: 300,
      statusFile: path.join(fx.dir, "status.json"),
      stdio: "ignore",
    });
    assert.equal(r.timedOut, true);
    assert.equal(r.processTreeReaped, true, JSON.stringify(r));
    const pid = fx.pidOf();
    assert.equal(isLive(pid), false, `worker ${pid} survived the timeout`);
    const before = fx.beat();
    await sleep(250);
    assert.equal(fx.beat(), before, "the orphaned worker is still writing after the certifier moved on");
  });

  test("a run that exits on its own but leaves a descendant behind: the stray is terminated and counted", async () => {
    const fx = treeFixture({ launcherExits: true });
    const r = cert.runSupervised({
      command: process.execPath,
      args: ["launcher.mjs"],
      cwd: fx.dir,
      env: process.env,
      timeoutMs: 30_000,
      graceMs: 300,
      statusFile: path.join(fx.dir, "status.json"),
      stdio: "ignore",
    });
    assert.equal(r.timedOut, false);
    assert.equal(r.exitCode, 0);
    assert.equal(r.strayProcesses, 1);
    assert.equal(r.processTreeReaped, true);
    assert.equal(isLive(fx.pidOf()), false);
    const before = fx.beat();
    await sleep(250);
    assert.equal(fx.beat(), before);
  });

  test("a process tree that could not be reaped fails the certification (the post-run checks would race it)", () => {
    assertFails(certify("fam", { run: { processTreeReaped: false } }), "run.process-tree-survived");
  });

  test("the timeout verdict still holds, and the attestation records how the tree ended", () => {
    const r = certify("fam", { run: { timedOut: true, exitCode: null, processTreeReaped: true, strayProcesses: 0 } });
    assertFails(r, "run.timeout");
    assert.equal(r.att.runner.processTreeReaped, true);
  });
});

// ---------------------------------------------------------------------------
// RLS probe after the run
// ---------------------------------------------------------------------------

describe("post-run RLS probe on the runtime role", () => {
  test("rows visible WITHOUT a tenant context → FAIL", () => {
    assertFails(certify("fam", { db: fakeDb({ runtimeNoTenant: 3 }) }), "rls-probe.leak-without-tenant");
  });
  test("tenant-scoped read differs from the owner's count for that tenant → FAIL", () => {
    assertFails(certify("fam", { db: fakeDb({ runtimeScoped: 4 }) }), "rls-probe.scoped-read-mismatch");
  });
  test("one tenant context exposes every tenant's rows → FAIL", () => {
    assertFails(certify("fam", { db: fakeDb({ runtimeScoped: 12, top: [TENANT, "12"] }) }), "rls-probe.cross-tenant");
  });
  test("an empty table proves nothing → FAIL", () => {
    assertFails(certify("fam", { db: fakeDb({ ownerRows: 0, top: null }) }), "rls-probe.vacuous");
  });
});

// ---------------------------------------------------------------------------
// subject binding + manifest drift
// ---------------------------------------------------------------------------

describe("subject + manifest drift", () => {
  test("checked-out HEAD differs from GITHUB_SHA → FAIL", () => {
    assertFails(certify("fam", { envExtra: { GITHUB_SHA: "f".repeat(40) } }), "subject.sha-mismatch");
  });

  test("tracked changes in the tested tree → FAIL", () => {
    const git = (args) => (args[0] === "rev-parse" ? `${SHA}\n` : " M services/fam/test/alpha.test.mjs\n");
    assertFails(certify("fam", { git }), "subject.tracked-changes");
  });

  test("drift from real source discovery: unlisted DB suite, vanished entry, undeclared skip gate", () => {
    const root = fs.mkdtempSync(path.join(SCRATCH, "repo-"));
    const w = (rel, body) => {
      fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      fs.writeFileSync(path.join(root, rel), body);
    };
    w("services/fam/test/alpha.test.ts", "const SKIP = dbSuiteSkip();\n");
    w("services/fam/test/newdb.test.ts", "const url = process.env.DATABASE_URL;\n");
    w("services/fam/test/pure.test.ts", "test('pure', () => {});\n");
    w("services/fam/test/clamd.test.ts", "test('live', { skip: !LIVE }, () => {});\n");
    w("services/fam/test/nested/deep.test.ts", "const SKIP = dbSuiteSkip();\n"); // non-recursive root: not collected
    const svc = {
      ...svcOf(manifest(), "fam"),
      suites: [
        { file: "test/alpha.test.ts", minCases: 1 },
        { file: "test/gone.test.ts", minCases: 1 },
        { file: "test/pure.test.ts", minCases: 1 },
      ],
    };
    const discovered = cert.discoverService(root, svc);
    assert.deepEqual(discovered.db, ["test/alpha.test.ts", "test/newdb.test.ts"]);
    assert.deepEqual(discovered.skipOnly, ["test/clamd.test.ts"]);
    const codes = cert.checkDrift(svc, discovered).map((d) => `${d.code}:${d.file}`).sort();
    assert.deepEqual(codes, [
      "manifest.not-db-gated:test/pure.test.ts",
      "manifest.unexplained-skip-gate:test/clamd.test.ts",
      "manifest.unlisted-db-suite:test/newdb.test.ts",
      "manifest.vanished-suite:test/gone.test.ts",
    ]);
    // …and drift fails a certification that otherwise passes.
    const r = certify("fam", { discover: () => ({ files: ["test/alpha.test.mjs", "test/beta.test.mjs", "test/gamma.test.mjs", "test/newdb.test.mjs"], db: ["test/alpha.test.mjs", "test/beta.test.mjs", "test/gamma.test.mjs", "test/newdb.test.mjs"], skipOnly: [] }) });
    assertFails(r, "manifest.unlisted-db-suite");
  });

  test("a stale non-DB skip-gate entry is drift too", () => {
    const svc = { ...svcOf(manifest(), "fam"), nonDbSkipGates: [{ file: "test/clamd.test.ts", gate: "CLAMAV_HOST", reason: "live clamd" }] };
    const codes = cert.checkDrift(svc, { files: svc.suites.map((s) => s.file), db: svc.suites.map((s) => s.file), skipOnly: [] }).map((d) => d.code);
    assert.deepEqual(codes, ["manifest.stale-skip-gate"]);
  });

  test("runnerEnv tunes tool threads only — it cannot redirect the database, the role or the strict mode", () => {
    for (const key of ["DATABASE_URL", "AIVO_TEST_DATABASE_URL", "AIVO_RLS_RUNTIME_DATABASE_URL", "AIVO_REQUIRE_DB_CERTIFICATION", "PGHOST", "NODE_OPTIONS"]) {
      const m = manifest();
      svcOf(m, "fam").runnerEnv = { [key]: "1" };
      assert.match(cert.validateManifest(m).join("\n"), new RegExp(`runnerEnv may only tune OMP_THREAD_LIMIT — ${key} is not allowed`));
    }
    const m = manifest();
    svcOf(m, "fam").runnerEnv = { OMP_THREAD_LIMIT: "all" };
    assert.match(cert.validateManifest(m).join("\n"), /runnerEnv OMP_THREAD_LIMIT must be a small integer string/);
    svcOf(m, "fam").runnerEnv = { OMP_THREAD_LIMIT: "1" };
    assert.deepEqual(cert.validateManifest(m), []);
    // …and the suites really get it, with strict mode on regardless of the job env.
    const env = cert.suiteEnv(svcOf(m, "fam"), { PATH: "/bin", AIVO_REQUIRE_DB_CERTIFICATION: "0", NODE_TEST_CONTEXT: "child" });
    assert.deepEqual(env, { PATH: "/bin", OMP_THREAD_LIMIT: "1", AIVO_REQUIRE_DB_CERTIFICATION: "1" });
    assert.deepEqual(certify("fam", { m }).att.runner.env, { OMP_THREAD_LIMIT: "1" });
  });

  test("manifest validation rejects acceptance groups naming non-required suites and floors below 1", () => {
    const m = manifest();
    svcOf(m, "fam").acceptance["runtime-role-read-matrix"] = ["test/not-listed.test.mjs"];
    svcOf(m, "iepx").suites[0].minCases = 0;
    const problems = cert.validateManifest(m).join("\n");
    assert.match(problems, /acceptance runtime-role-read-matrix names test\/not-listed\.test\.mjs/);
    assert.match(problems, /minCases must be an integer >= 1/);
  });
});

// ---------------------------------------------------------------------------
// fan-in and the release binding
// ---------------------------------------------------------------------------

describe("combine (fan-in) + verify (release binding)", () => {
  const m = manifest();
  const both = () => [certify("fam").att, certify("iepx").att];
  const combine = (atts, extra = {}) => cert.combineAttestations(atts, { manifest: m, manifestSha: "manifest-digest", expectSha: SHA, ...extra });

  test("both legs PASS on the same SHA and schema → combined PASS, verifiable by SHA", () => {
    const { doc, failures } = combine(both());
    assert.deepEqual(failures, []);
    assert.equal(doc.verdict, "PASS");
    assert.equal(doc.artifact, "db-certification-attestation");
    assert.deepEqual(doc.totals, { suites: 5, cases: 12, executed: 12, passed: 12, failed: 0, skipped: 0, todo: 0 });
    assert.deepEqual(cert.verifyCombined(doc, { expectSha: SHA, manifest: m, manifestSha: "manifest-digest" }), []);
  });

  test("a missing leg (cancelled / skipped job) → FAIL", () => {
    const { doc } = combine([certify("fam").att]);
    assert.equal(doc.verdict, "FAIL");
    assert.ok(doc.failures.some((f) => f.code === "combine.service-missing"));
  });

  test("a red leg → FAIL", () => {
    const { doc } = combine([certify("fam", { envExtra: { DATABASE_URL: undefined } }).att, certify("iepx").att]);
    assert.ok(doc.failures.some((f) => f.code === "combine.service-failed"));
  });

  test("legs on another SHA, another schema revision or another manifest → FAIL", () => {
    assert.ok(combine(both(), { expectSha: "e".repeat(40) }).doc.failures.some((f) => f.code === "combine.sha-mismatch"));
    const [a, b] = both();
    b.schemaRevision = { ...b.schemaRevision, latestMigration: "0001_rls_backstop" };
    assert.ok(combine([a, b]).doc.failures.some((f) => f.code === "combine.schema-mismatch"));
    assert.ok(combine(both(), { manifestSha: "other" }).doc.failures.some((f) => f.code === "combine.manifest-mismatch"));
  });

  test("verify refuses a different SHA and a tampered PASS", () => {
    const { doc } = combine(both());
    assert.ok(cert.verifyCombined(doc, { expectSha: "e".repeat(40), manifest: m, manifestSha: "manifest-digest" }).some((f) => f.code === "combined.sha-mismatch"));
    const tampered = JSON.parse(JSON.stringify(doc));
    tampered.services[0].totals.skipped = 1;
    assert.ok(cert.verifyCombined(tampered, { expectSha: SHA, manifest: m, manifestSha: "manifest-digest" }).some((f) => f.code === "combined.service-counts"));
  });
});

// ---------------------------------------------------------------------------
// reporter + sanitizer + provisioning helpers
// ---------------------------------------------------------------------------

describe("reporter, sanitizer, provisioning helpers", () => {
  test("the certification reporter + parser agree on THIS node's real event stream", () => {
    const dir = fs.mkdtempSync(path.join(SCRATCH, "nt-"));
    fs.mkdirSync(path.join(dir, "test"));
    fs.writeFileSync(
      path.join(dir, "test", "live.test.mjs"),
      [
        'import { test, describe, it } from "node:test";',
        'test("pass", () => {});',
        'test("skip", { skip: "no db" }, () => {});',
        'test("dyn", (t) => { t.skip("role cannot log in"); });',
        'test("todo", { todo: true }, () => {});',
        'describe("grp", () => { it("inner fail", () => { throw new Error("boom"); }); });',
        "",
      ].join("\n"),
    );
    const out = path.join(dir, "out.ndjson");
    const childEnv = { ...process.env };
    delete childEnv.NODE_TEST_CONTEXT; // else the nested runner speaks the internal child protocol
    const res = spawnSync(process.execPath, ["--test", `--test-reporter=${path.join(REPO_ROOT, "scripts", "ci", "db-certification-node-reporter.mjs")}`, `--test-reporter-destination=${out}`, "test/live.test.mjs"], {
      cwd: dir,
      encoding: "utf8",
      env: childEnv,
    });
    assert.equal(res.status, 1, "the synthetic suite has a failing case");
    const parsed = cert.parseNodeTestReport(fs.readFileSync(out, "utf8"), dir);
    assert.deepEqual(
      parsed.cases.map((c) => `${c.file}|${c.name}|${c.outcome}`),
      ["test/live.test.mjs|pass|passed", "test/live.test.mjs|skip|skipped", "test/live.test.mjs|dyn|skipped", "test/live.test.mjs|todo|todo", "test/live.test.mjs|grp > inner fail|failed"],
    );
  });

  test("sanitize redacts secrets, credentialed URLs, tokens and e-mail addresses", () => {
    const s = cert.sanitize(
      "failed for postgres://u:p4ss@h/db token=abc123 Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig a@b.co secretvalue\nsecond line",
      ["secretvalue"],
    );
    assert.equal(s, "failed for <redacted-url> token=<redacted> Bearer <redacted-token> <redacted-email> ***");
  });

  test("a password that is also a public name (CI: postgres/postgres) is masked as a credential, not as a word", () => {
    const weak = cert.secretFor("postgres", ["postgres", "aivo_cert"]);
    assert.deepEqual(weak, { value: "postgres", contextual: true });
    // The diagnostic a reviewer needs survives…
    assert.equal(
      cert.sanitize("runtime connection is postgres, not the production-equivalent app_runtime role", [weak]),
      "runtime connection is postgres, not the production-equivalent app_runtime role",
    );
    // …while every credential context is still redacted.
    const s = cert.sanitize(
      "connect postgres:postgres@127.0.0.1:5432 failed; dsn password=postgres; ALTER ROLE app_runtime PASSWORD 'postgres'; url postgres://postgres:postgres@127.0.0.1:5432/aivo_cert",
      [weak],
    );
    assert.equal(s, "connect postgres:***@127.0.0.1:5432 failed; dsn password=<redacted>; ALTER ROLE app_runtime PASSWORD <redacted>; url <redacted-url>");
    // A real secret is still masked wherever it appears, credential context or not.
    assert.equal(cert.secretFor("Zq8vN3kL-owner", ["postgres"]), "Zq8vN3kL-owner");
    assert.equal(cert.sanitize("echoed Zq8vN3kL-owner in a stack frame", [cert.secretFor("Zq8vN3kL-owner", ["postgres"])]), "echoed *** in a stack frame");
    assert.equal(cert.secretFor("", ["postgres"]), null);
  });

  test("the real adverse run — CI's owner URL (postgres/postgres) handed over as the runtime role — names the owner in the attestation", () => {
    const ciOwner = "postgres://postgres:postgres@127.0.0.1:5432/aivo_cert";
    const r = certify("fam", {
      envExtra: { DATABASE_URL: ciOwner, AIVO_RLS_RUNTIME_DATABASE_URL: ciOwner },
      db: fakeDb({ runtimeUser: "postgres", rolsuper: true, rolbypassrls: true }),
    });
    const messages = r.att.failures.map((f) => f.message);
    assert.ok(messages.includes("fam: runtime connection is postgres, not the production-equivalent app_runtime role"), JSON.stringify(messages));
    assert.ok(messages.includes("fam: runtime role postgres is a superuser — RLS would not be enforced"), JSON.stringify(messages));
    assert.ok(messages.includes("fam: runtime role postgres owns learners — RLS without FORCE does not bind the owner"), JSON.stringify(messages));
    const blob = JSON.stringify(r.att);
    for (const leak of ["postgres:postgres", "postgres://", "***"]) assert.ok(!blob.includes(leak), `attestation carries ${leak}`);
  });

  test("the SCRAM verifier has the server's stored-verifier shape (plaintext never sent)", () => {
    const v = cert.scramVerifier("app_runtime_local", Buffer.alloc(16, 1));
    assert.match(v, /^SCRAM-SHA-256\$4096:[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]{44}:[A-Za-z0-9+/=]{44}$/);
    assert.ok(!v.includes("app_runtime_local"));
    assert.equal(v, cert.scramVerifier("app_runtime_local", Buffer.alloc(16, 1)), "deterministic for a fixed salt");
  });

  test("provisioning refuses a weak password and a missing role, and never logs the password", () => {
    const svc = { ...svcOf(manifest(), "fam") };
    const disposableCluster = true; // db.internal: the operator declared it throwaway
    assert.throws(() => cert.provisionRuntimeRole(svc, { env: { DATABASE_URL: OWNER_URL, AIVO_RUNTIME_ROLE_PASSWORD: "short" }, q: () => [["1"]], disposableCluster, log: () => {} }), /16-128 characters/);
    assert.throws(() => cert.provisionRuntimeRole(svc, { env: { DATABASE_URL: OWNER_URL, AIVO_RUNTIME_ROLE_PASSWORD: "a".repeat(20) }, q: () => [["0"]], disposableCluster, log: () => {} }), /does not exist/);
    const logs = [];
    const sent = [];
    const q = (url, sql) => {
      sent.push(sql);
      if (sql.includes("from pg_roles where rolname = 'app_runtime'")) return [["1"]];
      if (sql.startsWith("alter role")) return [];
      return [["app_runtime", "f", "f"]];
    };
    const { runtimeUrl } = cert.provisionRuntimeRole(svc, { env: { DATABASE_URL: OWNER_URL, AIVO_RUNTIME_ROLE_PASSWORD: "Pw_for_this_run_1234" }, q, validForMinutes: 90, disposableCluster, log: (l) => logs.push(l) });
    assert.equal(new URL(runtimeUrl).username, "app_runtime");
    assert.equal(new URL(runtimeUrl).password, "Pw_for_this_run_1234");
    const alter = sent.find((s) => s.startsWith("alter role"));
    assert.match(alter, /nosuperuser nobypassrls .* password 'SCRAM-SHA-256\$4096:[^']+' valid until '\d{4}-/);
    assert.ok(!alter.includes("Pw_for_this_run_1234"), "the plaintext never reaches the server");
    assert.ok(!logs.join("\n").includes("Pw_for_this_run_1234"));
    assert.match(logs.join("\n"), /on operator-declared disposable cluster/);
  });

  test("provisioning refuses a cluster it cannot know is disposable — before any SQL reaches it", () => {
    const svc = { ...svcOf(manifest(), "fam") };
    const env = (url, extra = {}) => ({ DATABASE_URL: url, AIVO_RUNTIME_ROLE_PASSWORD: "Pw_for_this_run_1234", ...extra });
    const local = OWNER_URL.replace("db.internal", "127.0.0.1");
    const refused = [
      ["a shared / staging / production host, even from a CI job", env(OWNER_URL, { GITHUB_ACTIONS: "true" })],
      ["a developer's (possibly shared) local cluster outside GitHub Actions", env(local)],
      ["a remote host outside CI", env(OWNER_URL)],
    ];
    for (const [why, e] of refused) {
      const sent = [];
      assert.throws(
        () => cert.provisionRuntimeRole(svc, { env: e, q: (url, sql) => (sent.push(sql), [["1"]]), validForMinutes: 90, log: () => {} }),
        /refusing to ALTER the cluster-wide app_runtime role/,
        why,
      );
      assert.deepEqual(sent, [], `${why}: no SQL may reach the cluster`);
    }
    // The CI service container is the one implicit yes; everything else needs the explicit flag.
    const q = (url, sql) => (sql.includes("from pg_roles where rolname") ? [["1"]] : sql.startsWith("alter role") ? [] : [["app_runtime", "f", "f"]]);
    for (const host of ["127.0.0.1", "localhost", "[::1]"]) {
      assert.ok(cert.provisionRuntimeRole(svc, { env: env(OWNER_URL.replace("db.internal", host), { GITHUB_ACTIONS: "true" }), q, log: () => {} }).runtimeUrl);
    }
    assert.ok(cert.provisionRuntimeRole(svc, { env: env(local), q, disposableCluster: true, log: () => {} }).runtimeUrl);
  });

  test("CLI: provision-runtime-role outside CI without --disposable-cluster exits 1 and touches nothing", () => {
    const childEnv = { ...process.env, DATABASE_URL: "postgres://postgres:postgres@127.0.0.1:1/never_contacted", AIVO_RUNTIME_ROLE_PASSWORD: "Pw_for_this_run_1234" };
    delete childEnv.GITHUB_ACTIONS;
    const res = spawnSync(process.execPath, [CLI, "provision-runtime-role", "--service", "family-svc"], { encoding: "utf8", env: childEnv });
    assert.equal(res.status, 1, res.stdout + res.stderr);
    assert.match(res.stderr, /refusing to ALTER the cluster-wide app_runtime role/);
    assert.ok(!`${res.stdout}${res.stderr}`.includes("Pw_for_this_run_1234"));
  });
});

// ---------------------------------------------------------------------------
// the REAL repository: manifest, acceptance groups, CLI, CI wiring
// ---------------------------------------------------------------------------

describe("the committed certification (real repository)", () => {
  const real = cert.loadManifest();

  test("the committed manifest is valid and equals source discovery", () => {
    for (const svc of real.manifest.services) {
      assert.deepEqual(cert.checkDrift(svc, cert.discoverService(REPO_ROOT, svc)), [], `${svc.id} manifest drift`);
    }
  });

  test("P07's named suites are required, in their acceptance groups", () => {
    const fam = cert.serviceConfig(real.manifest, "family-svc");
    const iep = cert.serviceConfig(real.manifest, "iep-svc");
    const need = {
      "family-svc": {
        "runtime-role-read-matrix": ["test/learner-read-policy-rls-role.test.ts"],
        "owner-role-read-matrix": ["test/learner-read-policy-routes.test.ts"],
        "c01-scope-expiry-tombstones": ["test/revocation-tombstones.test.ts", "test/c01-probe-tombstone-legacy.test.ts"],
      },
      "iep-svc": {
        "observation-atomicity-and-replay": ["src/routes/__tests__/observations-atomic.test.ts"],
        "c06-replay-repair-fingerprint": ["src/routes/__tests__/c06-probe-replay-identity.test.ts"],
        "c07-consent-ownership-and-exact-binding": ["src/routes/__tests__/c07-probe-consent-binding.test.ts"],
        "c07-stale-content-and-races": ["src/routes/__tests__/consents-apply-time.test.ts"],
        "lock-order-no-deadlock": ["src/routes/__tests__/c07-probe-verify3-deadlock.test.ts"],
        "signatures-and-human-authority": ["src/routes/__tests__/signatures.test.ts"],
      },
    };
    for (const svc of [fam, iep]) {
      for (const [group, files] of Object.entries(need[svc.id])) {
        for (const f of files) assert.ok(svc.acceptance[group]?.includes(f), `${svc.id} acceptance ${group} must include ${f}`);
      }
      assert.equal(svc.runtimeRole.role, "app_runtime");
    }
    assert.equal(fam.databaseEnv, "DATABASE_URL");
    assert.equal(iep.databaseEnv, "AIVO_TEST_DATABASE_URL");
    assert.equal(fam.runtimeRole.env, "AIVO_RLS_RUNTIME_DATABASE_URL");
    assert.equal(fam.runtimeRole.usedBySuites, true);
  });

  test("a service whose suites shell out to tesseract runs them with one OpenMP thread (no spin-wait timeouts under contention)", () => {
    const ocr = real.manifest.services.filter((s) => s.suites.some((x) => (x.tools ?? []).includes("tesseract")));
    assert.ok(ocr.length > 0, "the family leg's teacher-syllabus suite declares tesseract");
    for (const svc of ocr) assert.equal(svc.runnerEnv?.OMP_THREAD_LIMIT, "1", `${svc.id}: OMP_THREAD_LIMIT=1`);
  });

  test("CLI: removing the database and runtime credential makes a real leg FAIL without running anything", () => {
    for (const service of ["family-svc", "iep-svc"]) {
      const out = fs.mkdtempSync(path.join(SCRATCH, `cli-${service}-`));
      const childEnv = { ...process.env };
      for (const k of ["DATABASE_URL", "AIVO_TEST_DATABASE_URL", "AIVO_RLS_RUNTIME_DATABASE_URL", "GITHUB_SHA", "GITHUB_STEP_SUMMARY", "NODE_TEST_CONTEXT"]) delete childEnv[k];
      const res = spawnSync(process.execPath, [CLI, "run", "--service", service, "--out", out, "--raw-dir", path.join(out, "raw")], { encoding: "utf8", env: childEnv });
      assert.equal(res.status, 1, `${service}: ${res.stdout}${res.stderr}`);
      const att = JSON.parse(fs.readFileSync(path.join(out, `${service}.attestation.json`), "utf8"));
      assert.equal(att.verdict, "FAIL");
      const codes = att.failures.map((f) => f.code);
      for (const c of ["prereq.database-url-missing", "prereq.runtime-url-missing", "run.not-started"]) assert.ok(codes.includes(c), `${service}: ${codes}`);
      assert.equal(att.totals.executed, 0);
      assert.ok(!fs.existsSync(path.join(out, "raw")), "no suite was started");
    }
  });

  test("CLI: check-manifest passes on the committed tree; combine with no legs fails", () => {
    const ok = spawnSync(process.execPath, [CLI, "check-manifest"], { encoding: "utf8" });
    assert.equal(ok.status, 0, ok.stderr);
    const out = path.join(SCRATCH, "combined.json");
    const bad = spawnSync(process.execPath, [CLI, "combine", "--expect-sha", SHA, "--out", out], { encoding: "utf8" });
    assert.equal(bad.status, 1);
    assert.equal(JSON.parse(fs.readFileSync(out, "utf8")).verdict, "FAIL");
  });

  test("ci.yml: both legs run on postgres:16 with provisioning, and `verify` cannot pass without them", () => {
    const py = spawnSync(
      "python3",
      ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", path.join(REPO_ROOT, ".github", "workflows", "ci.yml")],
      { encoding: "utf8" },
    );
    assert.equal(py.status, 0, py.stderr);
    const jobs = JSON.parse(py.stdout).jobs;
    const legs = { "db-certification-family": "family-svc", "db-certification-iep": "iep-svc" };
    for (const [job, service] of Object.entries(legs)) {
      const j = jobs[job];
      assert.ok(j, `ci.yml job ${job} missing`);
      assert.match(j.services.postgres.image, /^postgres:16(\b|-)/);
      assert.equal(j["continue-on-error"], undefined);
      const runs = j.steps.map((s) => s.run ?? "").join("\n");
      assert.match(runs, /pnpm --filter @aivo\/db run db:migrate/);
      assert.match(runs, new RegExp(`db-certification\\.mjs provision-runtime-role --service ${service} --github-env`));
      assert.match(runs, new RegExp(`db-certification\\.mjs run --service ${service}`));
      assert.ok(j.steps.every((s) => s["continue-on-error"] === undefined), `${job}: no tolerated step failure`);
      const upload = j.steps.find((s) => String(s.uses ?? "").startsWith("actions/upload-artifact"));
      assert.equal(upload?.if, "always()");
      assert.equal(upload.with.name, `db-certification-${service}`);
    }
    const fan = jobs["db-certification"];
    assert.deepEqual([...fan.needs].sort(), Object.keys(legs).sort());
    assert.match(String(fan.if), /always\(\)/);
    const fanRuns = fan.steps.map((s) => s.run ?? "").join("\n");
    assert.match(fanRuns, /node --test scripts\/ci\/__tests__\/db-certification\.test\.mjs/);
    assert.match(fanRuns, /db-certification\.mjs combine --expect-sha/);
    assert.equal(fan.steps.find((s) => String(s.uses ?? "").startsWith("actions/upload-artifact"))?.with?.name, "db-certification-attestation");
    for (const need of ["db-certification", ...Object.keys(legs)]) assert.ok(jobs.verify.needs.includes(need), `verify must need ${need}`);
    assert.match(String(jobs.verify.if), /always\(\)/);
  });
});
