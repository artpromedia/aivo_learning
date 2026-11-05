// =============================================================================
// db-certification.test.mjs — negative harness for the P07 real-Postgres
// certification (scripts/ci/db-certification.mjs).
// -----------------------------------------------------------------------------
// Runs WITHOUT a database: reporter output comes from committed fixtures
// SHAPED from real node:test (certification reporter) and vitest output —
// normalised, not verbatim: paths rewritten to /fixture-root/…, durations set
// to 1 ms, credentials and e-mail addresses planted to prove the sanitizer
// (scripts/ci/__fixtures__/db-certification/) — plus vitest reports built in
// the test for the web-shaped service. One case runs the real certification
// reporter against a live node:test process, so the parser is also checked
// against this node's genuine event stream. The Postgres checks go through an
// injected fake `psql`; the process-tree cases spawn real processes. A
// certification that cannot fail certifies nothing, so almost every case
// here proves a FAIL:
//
//   missing DB / runtime credential, unreachable or over-privileged runtime
//   role (superuser, BYPASSRLS, owner, wrong role, other database), incomplete
//   schema, missing tool, a required suite filtered out, a skipped / todo /
//   failed case, zero executed cases, a suite below its floor, a missing
//   report, a non-zero exit, a timeout, a suite process tree that outlives
//   the run, manifest drift, SHA mismatch, tracked changes, RLS probe leaks,
//   a web leg on another journal's database, a provisioning target that is
//   not disposable, a runner whose version cannot be read, a SEC-3 slice
//   table the runtime role can read or write across tenants (or that shows
//   rows with no tenant, lacks RLS, drifts from its pinned FORCE state, or
//   grants more than DML) — and the fan-in / release-binding checks. The worker flags are pinned per vitest major
//   (vitest 4 has no --minWorkers) against each leg's locked vitest.
//
// It also pins the REAL wiring: the committed manifest equals source
// discovery, the P07 acceptance groups exist, and ci.yml runs one leg per
// manifest service (family, IEP, web, learning, integration, assessment)
// against postgres:16 and makes `verify` depend on all of them.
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
/** The web-shaped service's OWN journal (apps/web keeps a second one). */
const WEBX_JOURNAL_PATH = "apps/webx/src/server/db/migrations/meta/_journal.json";
const WEB_JOURNAL = {
  entries: [
    { tag: "0000_web_init", when: 500 },
    { tag: "0001_web_safety_leases", when: 900 },
  ],
  sha256: "web-journal-digest",
  latest: { tag: "0001_web_safety_leases", when: 900 },
};
const journalFor = (s) => (s.schema ? WEB_JOURNAL : JOURNAL);

// ---------------------------------------------------------------------------
// fixture manifest (three services mirroring the real runner kinds)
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
        runtimeRole: { env: "AIVO_RLS_RUNTIME_DATABASE_URL", role: "app_runtime", usedBySuites: true, probeTables: ["learners"], isolation: "packages/db/rls/fixture-slices.json" },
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
      {
        // apps/web-shaped: vitest, its OWN journal + database, no runtime role,
        // two test roots, and a DB-gated file of another database contract.
        id: "webx",
        dir: "apps/webx",
        runner: "vitest",
        testRoot: ["src", "scripts"],
        recursive: true,
        databaseEnv: "DATABASE_URL",
        dbMarkers: ["pgSuiteDatabaseUrl(", "process.env.DATABASE_URL"],
        schema: { journal: WEBX_JOURNAL_PATH, migrate: { migrator: "drizzle-postgres-js", migrationsFolder: "src/server/db/migrations" } },
        fileParallelism: false,
        timeoutMinutes: 5,
        acceptance: { "p08-two-replica-revocation": ["src/p08-two-replicas.pg.test.ts"] },
        nonDbSkipGates: [],
        otherDbContractSuites: [{ file: "src/c12-live-intake.test.ts", contract: "the platform database", reason: "not the web database" }],
        suites: [
          { file: "src/c09-lease.pg.test.ts", minCases: 2 },
          { file: "src/p08-two-replicas.pg.test.ts", minCases: 1 },
        ],
      },
    ],
  };
}

/** A vitest JSON report (the real reporter's shape) with every case of `cases` = { file: [[title, status], …] }. */
function vitestReport(svc, cases) {
  const testResults = Object.entries(cases).map(([file, rows]) => ({
    name: path.join("/fixture-root", svc.dir, file),
    status: rows.some(([, st]) => st === "failed") ? "failed" : "passed",
    message: "",
    assertionResults: rows.map(([title, status]) => ({ ancestorTitles: ["real Postgres"], title, status, duration: 3, failureMessages: status === "failed" ? ["expected one row"] : [] })),
  }));
  const all = Object.values(cases).flat();
  const n = (st) => all.filter(([, s]) => s === st).length;
  return JSON.stringify({ numTotalTests: all.length, numPassedTests: n("passed"), numFailedTests: n("failed"), numPendingTests: n("pending") + n("skipped"), numTodoTests: n("todo"), testResults });
}

const WEBX_PASS = {
  "src/c09-lease.pg.test.ts": [["two drainers, one send", "passed"], ["takeover once", "passed"]],
  "src/p08-two-replicas.pg.test.ts": [["revoked on both replicas: nothing disclosed or mutated", "passed"]],
};

const MANIFEST_INFO = { path: "scripts/ci/db-certification-manifest.json", sha256: "manifest-digest" };
const readFix = (name) => fs.readFileSync(path.join(FIX, name), "utf8");
const svcOf = (m, id) => m.services.find((s) => s.id === id);

// ---------------------------------------------------------------------------
// SEC-3 isolation spec (fixture) and the isolated world a passing probe sees
// ---------------------------------------------------------------------------

const ISOLATION_SPEC = {
  schema: cert.RLS_ISOLATION_SCHEMA,
  role: "app_runtime",
  tenantSetting: "app.tenant_id",
  fixture: {
    ids: ["tenant", "user", "learner"],
    setup: [
      "INSERT INTO tenants (id, name, type) VALUES ({{tenant}}, {{label}}, 'B2C_FAMILY')",
      "INSERT INTO users (id, tenant_id, name, email, role) VALUES ({{user}}, {{tenant}}, {{label}}, {{email}}, 'PARENT')",
      "INSERT INTO learners (id, tenant_id, user_id, parent_id, name) VALUES ({{learner}}, {{tenant}}, {{user}}, {{user}}, {{label}})",
    ],
  },
  tables: [
    { table: "learners", slice: 1, force: false, insert: "INSERT INTO learners (id, tenant_id, user_id, parent_id, name) VALUES ({{row}}, {{tenant}}, {{user}}, {{user}}, {{label}})" },
    { table: "iep_evaluations", slice: 1, force: false, insert: "INSERT INTO iep_evaluations (id, tenant_id, learner_id, initiated_by_user_id) VALUES ({{row}}, {{tenant}}, {{learner}}, {{user}})" },
    { table: "tenant_consent", slice: 1, force: false, key: { column: "tenant_id", value: "tenant" }, insert: "INSERT INTO tenant_consent (tenant_id, basis) VALUES ({{tenant}}, 'ferpa_school_official')" },
  ],
};
const ISOLATION_SPEC_INFO = { spec: ISOLATION_SPEC, sha256: "isolation-spec-digest", path: "packages/db/rls/fixture-slices.json" };

/** Catalog facts + probe outcomes of a table that IS tenant-isolated for app_runtime. */
const isolatedTable = () => ({
  rls: true,
  force: false,
  ownedByRole: false,
  privileges: { SELECT: true, INSERT: true, UPDATE: true, DELETE: true, TRUNCATE: false, REFERENCES: false, TRIGGER: false },
  policies: 1,
  probe: {
    seedA: "ok",
    seedB: "ok",
    ownRowVisible: 1,
    otherRowVisible: 0,
    otherTenantRows: 0,
    insertOther: "42501",
    updateToOther: "42501",
    updateOther: "accepted:0",
    deleteOther: "accepted:0",
    rowsWithoutTenant: 0,
  },
});
/** The same table before the slice migration: no RLS, so tenant A's context reaches tenant B. */
const unprotectedTable = () => ({
  ...isolatedTable(),
  rls: false,
  policies: 0,
  probe: {
    ...isolatedTable().probe,
    otherRowVisible: 1,
    otherTenantRows: 1,
    insertOther: "accepted:1",
    updateToOther: "accepted:1",
    updateOther: "accepted:1",
    deleteOther: "accepted:1",
    rowsWithoutTenant: 2,
  },
});
/** `tables` overrides per table name; null = the table does not exist. */
function isolationWorld(tables = {}) {
  const out = {};
  for (const t of ISOLATION_SPEC.tables) {
    const v = t.table in tables ? tables[t.table] : isolatedTable();
    if (v !== null) out[t.table] = v;
  }
  return { role: { sessionUser: "app_runtime", currentUser: "app_runtime", rolsuper: false, rolbypassrls: false, rowSecurity: "on" }, tables: out };
}
/** Override one table's probe outcome (or catalog facts) in an otherwise isolated world. */
const isoWith = (table, patch) => {
  const base = isolatedTable();
  return isolationWorld({ [table]: { ...base, ...patch, probe: { ...base.probe, ...(patch.probe ?? {}) }, privileges: { ...base.privileges, ...(patch.privileges ?? {}) } } });
};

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
    isolation: isolationWorld(),
    isolationError: null,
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
    // SEC-3 isolation probe (matched first: its catalog query reads pg_class too).
    if (sql.includes("-- aivo:rls-isolation:catalog")) {
      return Object.entries(st.isolation.tables).map(([name, v]) => [
        name, t(v.rls), t(v.force), t(v.ownedByRole),
        ...["SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER"].map((p) => t(v.privileges[p])),
        String(v.policies),
      ]);
    }
    if (sql.includes("-- aivo:rls-isolation:probe")) {
      if (st.isolationError) throw new Error(st.isolationError);
      return [[JSON.stringify({ ...st.isolation.role, tables: Object.fromEntries(Object.entries(st.isolation.tables).map(([n, v]) => [n, v.probe])) })]];
    }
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

/** A database migrated with the web-shaped service's OWN journal. */
const webDb = (overrides = {}) => fakeDb({ applied: WEB_JOURNAL.entries.length, latestWhen: WEB_JOURNAL.latest.when, ...overrides });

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

/** The runner package each fixture service's CLI resolves to — as in the repo: tsx 4, an IEP-shaped vitest 4, a web-shaped vitest 2. */
const FIXTURE_RUNNER_VERSIONS = { "services/fam/": "4.22.4", "services/iepx/": "4.1.9", "apps/webx/": "2.1.9" };
const fixtureRunnerVersion = (cli) => Object.entries(FIXTURE_RUNNER_VERSIONS).find(([dir]) => cli.startsWith(`/fixture-root/${dir}`))?.[1] ?? null;

/**
 * Certify one fixture service. `report` is the raw reporter text; `run`
 * overrides the runner outcome; `db` / `envExtra` / `git` shape the world;
 * `concurrency` is the CLI's --concurrency; `onExecute` sees what the real
 * executor would be handed.
 */
function certify(id, { m = manifest(), report, run = {}, db = fakeDb(), envExtra = {}, git, tools = () => true, discover, runnerVersion = fixtureRunnerVersion, concurrency, onExecute, isolationSpec = () => ISOLATION_SPEC_INFO } = {}) {
  const svc = svcOf(m, id);
  let executed = false;
  const att = cert.certifyService({
    svc,
    manifestInfo: MANIFEST_INFO,
    env: env(envExtra),
    rawDir: SCRATCH,
    concurrency,
    deps: {
      repoRoot: "/fixture-root",
      psql: db.q,
      toolExists: tools,
      fileExists: () => true,
      runnerVersion,
      loadIsolationSpec: isolationSpec,
      journal: journalFor,
      git: git ?? ((args) => (args[0] === "rev-parse" ? `${SHA}\n` : "")),
      discover:
        discover ??
        ((s) => {
          const other = (s.otherDbContractSuites ?? []).map((g) => g.file);
          const files = [...s.suites.map((x) => x.file), ...other];
          return { files, db: files, skipOnly: [] };
        }),
      execute: (s, prereqs, rawDir, cap) => {
        executed = true;
        onExecute?.(s, prereqs, cap);
        const text = report ?? (s.id === "webx" ? vitestReport(s, WEBX_PASS) : readFix(s.runner === "node-test" ? "node-test-pass.ndjson" : "vitest-pass.json"));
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
    assert.deepEqual(
      { verdict: r.att.rlsIsolation.verdict, spec: r.att.rlsIsolation.spec, mode: r.att.rlsIsolation.mode, user: r.att.rlsIsolation.currentUser, tables: r.att.rlsIsolation.tables.map((t) => t.table) },
      { verdict: "PASS", spec: "packages/db/rls/fixture-slices.json", mode: "login", user: "app_runtime", tables: ["learners", "iep_evaluations", "tenant_consent"] },
    );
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
// the apps/web-shaped leg: own journal, own database, no runtime role
// ---------------------------------------------------------------------------

describe("apps/web-shaped leg — its own journal and database, files serialized", () => {
  const noRuntime = { AIVO_RLS_RUNTIME_DATABASE_URL: undefined };
  const webx = () => svcOf(manifest(), "webx");

  test("a complete run on its own journal certifies with no runtime role; the other-contract suite is recorded as NOT certified", () => {
    const r = certify("webx", { db: webDb(), envExtra: noRuntime });
    assert.deepEqual(r.codes, []);
    assert.equal(r.att.verdict, "PASS");
    assert.deepEqual(r.att.totals, { suites: 2, cases: 3, executed: 3, passed: 3, failed: 0, skipped: 0, todo: 0 });
    assert.deepEqual(
      { journal: r.att.schemaRevision.journal, head: r.att.schemaRevision.latestMigration, complete: r.att.schemaRevision.complete },
      { journal: WEBX_JOURNAL_PATH, head: "0001_web_safety_leases", complete: true },
    );
    assert.equal(r.att.runtimeRole, null);
    assert.equal(r.att.rlsProbe, null);
    assert.deepEqual(r.att.otherDbContractSuites, [{ file: "src/c12-live-intake.test.ts", contract: "the platform database", certifiedByThisLeg: false }]);
    assert.deepEqual(r.att.acceptance, [{ name: "p08-two-replica-revocation", suites: ["src/p08-two-replicas.pg.test.ts"], executedCases: 1, verdict: "PASS" }]);
  });

  test("DATABASE_URL removed → FAIL, nothing runs", () => {
    const r = certify("webx", { db: webDb(), envExtra: { ...noRuntime, DATABASE_URL: undefined } });
    assertFails(r, "prereq.database-url-missing");
    assert.ok(r.codes.includes("run.not-started"));
    assert.equal(r.executed, false);
  });

  test("its database carries the PLATFORM (packages/db) journal instead of the web one → FAIL before any suite runs", () => {
    const r = certify("webx", { db: fakeDb(), envExtra: noRuntime });
    assertFails(r, "prereq.schema-incomplete");
    assert.equal(r.executed, false);
    assert.match(r.att.failures.find((f) => f.code === "prereq.schema-incomplete").message, /apps\/webx\/.*_journal\.json migrations applied .*migrate --service webx/);
  });

  test("the web journal only partly applied → FAIL", () => {
    assertFails(certify("webx", { db: webDb({ applied: 1, latestWhen: 500 }), envExtra: noRuntime }), "prereq.schema-incomplete");
  });

  test("the P08 two-replica suite filtered out of the run → FAIL (suite.missing, acceptance not certified)", () => {
    const report = vitestReport(webx(), { "src/c09-lease.pg.test.ts": WEBX_PASS["src/c09-lease.pg.test.ts"] });
    const r = certify("webx", { db: webDb(), envExtra: noRuntime, report });
    assertFails(r, "suite.missing");
    assert.ok(r.codes.includes("acceptance.failed"));
  });

  test("a suite that skipped (no database reached it) → FAIL", () => {
    const report = vitestReport(webx(), { ...WEBX_PASS, "src/p08-two-replicas.pg.test.ts": [["revoked on both replicas: nothing disclosed or mutated", "pending"]] });
    const r = certify("webx", { db: webDb(), envExtra: noRuntime, report });
    assertFails(r, "case.skipped");
    assert.ok(r.codes.includes("suite.zero-executed"));
  });

  test("a suite whose strict gate threw at collection (no DATABASE_URL in the suite process) → FAIL", () => {
    const report = JSON.parse(vitestReport(webx(), WEBX_PASS));
    const p08 = report.testResults.find((t) => t.name.endsWith("p08-two-replicas.pg.test.ts"));
    Object.assign(p08, { status: "failed", assertionResults: [], message: "AIVO_REQUIRE_DB_CERTIFICATION=1 but DATABASE_URL is not set" });
    const r = certify("webx", { db: webDb(), envExtra: noRuntime, report: JSON.stringify(report), run: { exitCode: 1 } });
    assertFails(r, "suite.load-failed");
  });

  test("the vitest invocation runs exactly the manifest files, serialized", () => {
    const args = cert.buildRunnerArgs(webx(), { runnerCli: "/x/vitest.mjs" }, "/tmp/web.json");
    assert.ok(args.includes("--no-file-parallelism"));
    assert.deepEqual(args.slice(-2), ["src/c09-lease.pg.test.ts", "src/p08-two-replicas.pg.test.ts"]);
    // vitest 2 rejects a worker cap below its default minimum unless the minimum is lowered too.
    const capped = cert.buildRunnerArgs(webx(), { runnerCli: "/x/vitest.mjs", runnerVersion: "2.1.9" }, "/tmp/web.json", 1);
    assert.ok(capped.includes("--minWorkers=1") && capped.includes("--maxWorkers=1"));
  });
});

// ---------------------------------------------------------------------------
// the runner invocation matches the runner that is actually installed
// ---------------------------------------------------------------------------

/**
 * Worker flags each vitest major's CLI accepts, read from `vitest run --help`
 * of the installed CLIs: apps/web's 2.1.9 lists --maxWorkers and --minWorkers;
 * services/iep-svc's 4.1.9 lists only --maxWorkers and throws "CACError:
 * Unknown option `--minWorkers`". A manifest service locked to a major that is
 * not listed here fails the real-repository case below until someone checks
 * that CLI's flags.
 */
const VITEST_WORKER_FLAGS = { 2: ["--maxWorkers", "--minWorkers"], 4: ["--maxWorkers"] };
const workerFlags = (args) => args.filter((a) => /^--(min|max)Workers=/.test(a));

/** The version pnpm-lock.yaml resolves `dep` to for the workspace importer `dir` (no install needed). */
function lockedVersion(dir, dep) {
  const lines = fs.readFileSync(path.join(REPO_ROOT, "pnpm-lock.yaml"), "utf8").split("\n");
  const start = lines.indexOf(`  ${dir}:`);
  assert.ok(start > 0, `pnpm-lock.yaml has no importer ${dir}`);
  for (let i = start + 1; i < lines.length && !/^ {2}\S/.test(lines[i]); i++) {
    if (lines[i] === `      ${dep}:`) return /^\s+version: (\d+\.\d+\.\d+)/.exec(lines[i + 2] ?? "")?.[1] ?? null;
  }
  return null;
}

describe("runner invocation — the worker flags match the installed runner (vitest 2 vs 4)", () => {
  const iepx = () => svcOf(manifest(), "iepx");
  const webx = () => svcOf(manifest(), "webx");
  const cli = { runnerCli: "/x/vitest.mjs" };

  test("vitest 4 (the IEP leg's runner) + a worker cap → --maxWorkers only: vitest 4 has no --minWorkers", () => {
    const args = cert.buildRunnerArgs(iepx(), { ...cli, runnerVersion: "4.1.9" }, "/tmp/iep.json", 2);
    assert.deepEqual(workerFlags(args), ["--maxWorkers=2"]);
    assert.ok(args.includes("--no-file-parallelism"));
  });

  test("vitest 2 / 3 + a worker cap → the minimum is lowered with it (else minThreads and maxThreads conflict)", () => {
    for (const v of ["2.1.9", "3.2.4"]) {
      assert.deepEqual(workerFlags(cert.buildRunnerArgs(webx(), { ...cli, runnerVersion: v }, "/tmp/w.json", 1)), ["--minWorkers=1", "--maxWorkers=1"], v);
    }
  });

  test("no worker cap → no worker flag, whatever the version", () => {
    for (const v of ["2.1.9", "4.1.9", null]) assert.deepEqual(workerFlags(cert.buildRunnerArgs(iepx(), { ...cli, runnerVersion: v }, "/tmp/i.json")), [], String(v));
  });

  test("a worker cap on a vitest whose version is unknown → refused, never guessed", () => {
    for (const v of [null, undefined, "", "next"]) {
      assert.throws(() => cert.buildRunnerArgs(iepx(), { ...cli, runnerVersion: v }, "/tmp/i.json", 2), /refusing to guess/, String(v));
    }
  });

  test("--concurrency reaches each leg with the flags of that service's OWN vitest", () => {
    const seen = {};
    const onExecute = (s, prereqs, cap) => {
      seen[s.id] = { version: prereqs.runnerVersion, flags: workerFlags(cert.buildRunnerArgs(s, prereqs, "/tmp/r.json", cap)) };
    };
    assert.deepEqual(certify("iepx", { concurrency: 2, onExecute }).codes, []);
    assert.deepEqual(certify("webx", { concurrency: 2, onExecute, db: webDb(), envExtra: { AIVO_RLS_RUNTIME_DATABASE_URL: undefined } }).codes, []);
    assert.deepEqual(seen, {
      iepx: { version: "4.1.9", flags: ["--maxWorkers=2"] },
      webx: { version: "2.1.9", flags: ["--minWorkers=1", "--maxWorkers=2"] },
    });
  });

  test("the attestation records the runner version that executed the suites", () => {
    assert.equal(certify("iepx").att.runner.version, "4.1.9");
    assert.equal(certify("fam").att.runner.version, "4.22.4");
  });

  test("an installed runner whose version cannot be read → FAIL before any suite runs", () => {
    const r = certify("iepx", { runnerVersion: () => null });
    assertFails(r, "prereq.runner-version-unknown");
    assert.equal(r.executed, false);
    assert.ok(r.codes.includes("run.not-started"));
  });

  test("readRunnerVersion reads the resolved runner package's own package.json, and only that package's", () => {
    const root = fs.mkdtempSync(path.join(SCRATCH, "runner-version-"));
    const put = (rel, body) => {
      fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      fs.writeFileSync(path.join(root, rel), body);
    };
    put("v4/node_modules/vitest/vitest.mjs", "");
    put("v4/node_modules/vitest/package.json", JSON.stringify({ name: "vitest", version: "4.1.9" }));
    put("tsx/node_modules/tsx/dist/cli.mjs", "");
    put("tsx/node_modules/tsx/package.json", JSON.stringify({ name: "tsx", version: "4.22.4" }));
    put("imposter/node_modules/vitest/vitest.mjs", "");
    put("imposter/node_modules/vitest/package.json", JSON.stringify({ name: "not-vitest", version: "9.9.9" }));
    put("noversion/node_modules/vitest/vitest.mjs", "");
    put("noversion/node_modules/vitest/package.json", JSON.stringify({ name: "vitest" }));
    put("garbled/node_modules/vitest/vitest.mjs", "");
    put("garbled/node_modules/vitest/package.json", "{not json");
    assert.equal(cert.readRunnerVersion(path.join(root, "v4/node_modules/vitest/vitest.mjs"), "vitest"), "4.1.9");
    assert.equal(cert.readRunnerVersion(path.join(root, "tsx/node_modules/tsx/dist/cli.mjs"), "node-test"), "4.22.4");
    for (const bad of ["imposter", "noversion", "garbled", "missing"]) {
      assert.equal(cert.readRunnerVersion(path.join(root, bad, "node_modules/vitest/vitest.mjs"), "vitest"), null, bad);
    }
  });

  test("real repository: each vitest leg's LOCKED vitest accepts every worker flag the certifier would pass it", () => {
    const real = cert.loadManifest().manifest;
    const vitestLegs = real.services.filter((s) => s.runner === "vitest");
    assert.deepEqual(vitestLegs.map((s) => s.id).sort(), ["iep-svc", "integration-svc", "web"]);
    for (const svc of vitestLegs) {
      const version = lockedVersion(svc.dir, "vitest");
      assert.match(version ?? "", /^\d+\.\d+\.\d+$/, `${svc.id}: vitest is locked in pnpm-lock.yaml`);
      const accepted = VITEST_WORKER_FLAGS[Number(version.split(".")[0])];
      assert.ok(accepted, `${svc.id}: vitest ${version} — check its \`vitest run --help\` worker flags into VITEST_WORKER_FLAGS first`);
      for (const n of [1, 2]) {
        const flags = workerFlags(cert.buildRunnerArgs(svc, { runnerCli: "/x/vitest.mjs", runnerVersion: version }, "/tmp/r.json", n));
        for (const f of flags) assert.ok(accepted.includes(f.split("=")[0]), `${svc.id} (vitest ${version}) would be passed ${f}, which its CLI rejects`);
        assert.ok(flags.includes(`--maxWorkers=${n}`), `${svc.id}: the cap is passed`);
      }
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
// SEC-3: tenant isolation proven on the runtime role
// ---------------------------------------------------------------------------

describe("SEC-3 tenant isolation on the runtime role (runtimeRole.isolation)", () => {
  const isoCodes = (r) => r.att.failures.filter((f) => f.code.startsWith("rls-isolation.")).map((f) => f.code);
  const isoFails = (db, code, table) => {
    const r = certify("fam", { db });
    assertFails(r, code);
    if (table) assert.ok(r.att.failures.some((f) => f.code === code && f.table === table), `${code} names ${table}: ${JSON.stringify(r.att.failures)}`);
    return r;
  };

  test("an isolated world certifies; the attestation records catalog facts and outcomes, never fixture ids", () => {
    const r = certify("fam");
    assert.deepEqual(isoCodes(r), []);
    const row = r.att.rlsIsolation.tables.find((t) => t.table === "tenant_consent");
    assert.deepEqual(row.probe, { seeded: true, ownRowVisible: 1, otherRowVisible: 0, otherTenantRows: 0, insertOther: "sqlstate:42501", updateToOther: "sqlstate:42501", updateOther: "accepted:0", deleteOther: "accepted:0", rowsWithoutTenant: 0 });
    assert.equal(row.rlsEnabled, true);
    assert.equal(row.privileges.TRUNCATE, false);
    assert.doesNotMatch(JSON.stringify(r.att.rlsIsolation), /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i, "no tenant or row id reaches the attestation");
  });

  test("BEFORE the slice migration (no RLS on two tables): every cross-tenant read and write, and the no-tenant leak, FAIL — only on those tables", () => {
    const db = fakeDb({ isolation: isolationWorld({ iep_evaluations: unprotectedTable(), tenant_consent: unprotectedTable() }) });
    const r = certify("fam", { db });
    assert.equal(r.att.verdict, "FAIL");
    for (const table of ["iep_evaluations", "tenant_consent"]) {
      const codes = r.att.failures.filter((f) => f.table === table).map((f) => f.code);
      for (const c of ["rls-disabled", "cross-tenant-read", "cross-tenant-insert", "cross-tenant-update", "cross-tenant-write", "leak-without-tenant"]) {
        assert.ok(codes.includes(`rls-isolation.${c}`), `${table}: ${c} in ${codes}`);
      }
    }
    assert.ok(!r.att.failures.some((f) => f.table === "learners"), "the protected table is not blamed");
    assert.equal(r.att.rlsIsolation.verdict, "FAIL");
  });

  test("an INSERT carrying tenant B's id refused by something OTHER than row security (a unique key) proves nothing → FAIL", () => {
    isoFails(fakeDb({ isolation: isoWith("tenant_consent", { probe: { insertOther: "23505" } }) }), "rls-isolation.cross-tenant-insert", "tenant_consent");
  });

  test("moving tenant A's row to tenant B accepted (no WITH CHECK) → FAIL", () => {
    isoFails(fakeDb({ isolation: isoWith("iep_evaluations", { probe: { updateToOther: "accepted:1" } }) }), "rls-isolation.cross-tenant-update", "iep_evaluations");
  });

  test("tenant B's row visible, or updatable / deletable, from tenant A's context → FAIL", () => {
    isoFails(fakeDb({ isolation: isoWith("learners", { probe: { otherTenantRows: 3 } }) }), "rls-isolation.cross-tenant-read", "learners");
    isoFails(fakeDb({ isolation: isoWith("learners", { probe: { deleteOther: "accepted:1" } }) }), "rls-isolation.cross-tenant-write", "learners");
    isoFails(fakeDb({ isolation: isoWith("learners", { probe: { updateOther: "40001" } }) }), "rls-isolation.cross-tenant-write", "learners");
  });

  test("rows visible with NO tenant set → FAIL", () => {
    isoFails(fakeDb({ isolation: isoWith("iep_evaluations", { probe: { rowsWithoutTenant: 3 } }) }), "rls-isolation.leak-without-tenant", "iep_evaluations");
  });

  test("a policy that refuses even a same-tenant write (or a broken fixture) never passes vacuously → FAIL", () => {
    const r = isoFails(
      fakeDb({ isolation: isoWith("iep_evaluations", { probe: { seedA: "42501: new row violates row-level security policy", ownRowVisible: 0 } }) }),
      "rls-isolation.seed-refused",
      "iep_evaluations",
    );
    assert.ok(r.codes.includes("rls-isolation.vacuous"));
  });

  test("FORCE drifting from the slice plan → FAIL, in either direction", () => {
    isoFails(fakeDb({ isolation: isoWith("learners", { force: true }) }), "rls-isolation.force-mismatch", "learners");
    const forced = { ...ISOLATION_SPEC_INFO, spec: { ...ISOLATION_SPEC, tables: ISOLATION_SPEC.tables.map((t) => (t.table === "learners" ? { ...t, force: true } : t)) } };
    const r = certify("fam", { isolationSpec: () => forced });
    assertFails(r, "rls-isolation.force-mismatch");
  });

  test("app_runtime holding TRUNCATE (bypasses row security), REFERENCES or TRIGGER, or missing DML → FAIL", () => {
    isoFails(fakeDb({ isolation: isoWith("learners", { privileges: { TRUNCATE: true } }) }), "rls-isolation.privileges-not-dml", "learners");
    isoFails(fakeDb({ isolation: isoWith("learners", { privileges: { TRIGGER: true } }) }), "rls-isolation.privileges-not-dml", "learners");
    isoFails(fakeDb({ isolation: isoWith("learners", { privileges: { INSERT: false } }) }), "rls-isolation.privileges-missing", "learners");
  });

  test("app_runtime owning a slice table, RLS disabled on it, or the table missing → FAIL", () => {
    isoFails(fakeDb({ isolation: isoWith("learners", { ownedByRole: true }) }), "rls-isolation.runtime-owns-table", "learners");
    isoFails(fakeDb({ isolation: isoWith("learners", { rls: false }) }), "rls-isolation.rls-disabled", "learners");
    isoFails(fakeDb({ isolation: isolationWorld({ iep_evaluations: null }) }), "rls-isolation.table-missing", "iep_evaluations");
  });

  test("the probe did not run as a plain app_runtime with row security on → FAIL", () => {
    const role = (patch) => fakeDb({ isolation: { ...isolationWorld(), role: { ...isolationWorld().role, ...patch } } });
    isoFails(role({ currentUser: "postgres" }), "rls-isolation.role-mismatch");
    isoFails(role({ rolsuper: true }), "rls-isolation.role-superuser");
    isoFails(role({ rolbypassrls: true }), "rls-isolation.role-bypassrls");
    isoFails(role({ rowSecurity: "off" }), "rls-isolation.row-security-off");
  });

  test("SET ROLE from another login is recorded as such and certifies like a direct login", () => {
    const db = fakeDb({ isolation: { ...isolationWorld(), role: { ...isolationWorld().role, sessionUser: "postgres" } } });
    const r = certify("fam", { db });
    assert.deepEqual(isoCodes(r), []);
    assert.deepEqual({ mode: r.att.rlsIsolation.mode, session: r.att.rlsIsolation.sessionUser }, { mode: "set-role", session: "postgres" });
  });

  test("the probe failing outright, or the spec not loading → FAIL, sanitized", () => {
    const r = isoFails(fakeDb({ isolationError: `permission denied to set role "app_runtime" (${RUNTIME_URL})` }), "rls-isolation.error");
    assert.ok(!JSON.stringify(r.att).includes(RUNTIME_PASSWORD), "the runtime credential never reaches the attestation");
    const bad = certify("fam", { isolationSpec: () => { throw new Error("ENOENT: no such file"); } });
    assertFails(bad, "rls-isolation.spec-invalid");
  });

  test("the probe SQL: one transaction as the runtime role with row security on, always rolled back, every placeholder filled", () => {
    const ids = cert.isolationIdentities(ISOLATION_SPEC);
    const sql = cert.buildIsolationProbeSql(ISOLATION_SPEC, ids);
    assert.match(sql, /^-- aivo:rls-isolation:probe\nBEGIN;\nSET LOCAL ROLE app_runtime;\nSET LOCAL row_security = on;\n/);
    assert.match(sql, /\nROLLBACK;\n$/);
    assert.doesNotMatch(sql, /\bCOMMIT\b/);
    assert.doesNotMatch(sql, /\{\{/);
    for (const t of ISOLATION_SPEC.tables) {
      assert.ok(sql.includes(`DELETE FROM ${t.table} WHERE`), `${t.table}: cross-tenant DELETE attempted`);
      assert.ok(sql.includes(`UPDATE ${t.table} SET tenant_id = '${ids.B.tenant}'`), `${t.table}: re-tenanting UPDATE attempted`);
    }
    assert.ok(sql.includes(`WHERE tenant_id = '${ids.A.tenant}'`), "the key-by-tenant table is addressed by its tenant");
    // seeds B then A, and tenant A's checks run before the context is cleared
    const order = [ids.B.tenant, ids.A.tenant].map((t) => sql.indexOf(`set_config('app.tenant_id', '${t}', true)`));
    assert.ok(order[0] > 0 && order[1] > order[0]);
    assert.ok(sql.lastIndexOf("set_config('app.tenant_id', '', true)") > sql.lastIndexOf(`set_config('app.tenant_id', '${ids.A.tenant}', true)`));
  });

  test("a fixture value that is not a plain identifier is refused before any SQL is built (no injection through the spec)", () => {
    const ids = cert.isolationIdentities(ISOLATION_SPEC);
    ids.A.label = "x'); DROP TABLE learners; --";
    assert.throws(() => cert.buildIsolationProbeSql(ISOLATION_SPEC, ids), /refusing to inline fixture value/);
  });

  test("spec validation: INSERT-only fixtures without $ or ;, known placeholders, boolean force, setup without {{row}}", () => {
    assert.deepEqual(cert.validateIsolationSpec(ISOLATION_SPEC), []);
    const withTable = (patch) => ({ ...ISOLATION_SPEC, tables: [{ ...ISOLATION_SPEC.tables[0], ...patch }] });
    const problems = (s) => cert.validateIsolationSpec(s).join("; ");
    assert.match(problems(withTable({ insert: "DELETE FROM learners" })), /must be one INSERT statement/);
    assert.match(problems(withTable({ insert: "INSERT INTO learners (id) VALUES ({{row}}); DROP TABLE x" })), /must not contain \$ or ;/);
    assert.match(problems(withTable({ insert: "INSERT INTO learners (id) VALUES ({{nope}})" })), /unknown placeholder \{\{nope\}\}/);
    assert.match(problems(withTable({ force: "no" })), /force must be boolean/);
    assert.match(problems({ ...ISOLATION_SPEC, fixture: { ...ISOLATION_SPEC.fixture, setup: ["INSERT INTO t (id) VALUES ({{row}})"] } }), /cannot use \{\{row\}\}/);
    assert.match(problems({ ...ISOLATION_SPEC, tenantSetting: "app.other" }), /tenantSetting must be app.tenant_id/);
    assert.match(problems({ ...ISOLATION_SPEC, tables: [] }), /non-empty/);
  });

  test("manifest validation: runtimeRole.isolation must be a repo-relative .json spec", () => {
    const m = manifest();
    svcOf(m, "fam").runtimeRole.isolation = "/etc/spec.json";
    assert.ok(cert.validateManifest(m).some((p) => /runtimeRole.isolation/.test(p)));
    svcOf(m, "fam").runtimeRole.isolation = "../outside.json";
    assert.ok(cert.validateManifest(m).some((p) => /runtimeRole.isolation/.test(p)));
    svcOf(m, "fam").runtimeRole.isolation = "packages/db/rls/fixture-slices.json";
    assert.deepEqual(cert.validateManifest(m), []);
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

  test("discovery walks every test root, sees .test.tsx, skips hidden build dirs; an other-contract DB suite is named, not unlisted", () => {
    const root = fs.mkdtempSync(path.join(SCRATCH, "webrepo-"));
    const w = (rel, body) => {
      fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      fs.writeFileSync(path.join(root, rel), body);
    };
    w("apps/webx/src/c09-lease.pg.test.ts", "const URL_ = pgSuiteDatabaseUrl();\n");
    w("apps/webx/src/p08-two-replicas.pg.test.ts", "const URL_ = pgSuiteDatabaseUrl();\n");
    w("apps/webx/src/c12-live-intake.test.ts", "const DB_URL = process.env.DATABASE_URL;\n");
    w("apps/webx/src/new-race.pg.test.tsx", "const URL_ = pgSuiteDatabaseUrl();\n");
    w("apps/webx/scripts/backfill.test.ts", "const url = process.env.DATABASE_URL;\n");
    w("apps/webx/src/nats.contract.test.ts", "describe.skipIf(!process.env.NATS_URL)('live', () => {});\n");
    w("apps/webx/src/pure.test.tsx", "it('renders', () => {});\n");
    w("apps/webx/.next/server/copied.test.ts", "const url = process.env.DATABASE_URL;\n");
    const svc = svcOf(manifest(), "webx");
    const discovered = cert.discoverService(root, svc);
    assert.deepEqual(discovered.db, [
      "scripts/backfill.test.ts",
      "src/c09-lease.pg.test.ts",
      "src/c12-live-intake.test.ts",
      "src/new-race.pg.test.tsx",
      "src/p08-two-replicas.pg.test.ts",
    ]);
    assert.ok(discovered.files.includes("src/pure.test.tsx"));
    assert.ok(!discovered.files.some((f) => f.includes(".next")));
    const codes = cert.checkDrift(svc, discovered).map((d) => `${d.code}:${d.file}`).sort();
    assert.deepEqual(codes, [
      "manifest.unexplained-skip-gate:src/nats.contract.test.ts",
      "manifest.unlisted-db-suite:scripts/backfill.test.ts",
      "manifest.unlisted-db-suite:src/new-race.pg.test.tsx",
    ]);
  });

  test("other-contract DB suites: a stale entry is drift; listing one as a required suite too, or without a reason, is invalid", () => {
    const svc = svcOf(manifest(), "webx");
    const files = svc.suites.map((s) => s.file);
    assert.deepEqual(cert.checkDrift(svc, { files, db: files, skipOnly: [] }).map((d) => d.code), ["manifest.stale-other-db-contract-suite"]);
    const m = manifest();
    svcOf(m, "webx").otherDbContractSuites.push({ file: "src/p08-two-replicas.pg.test.ts", contract: "x", reason: "y" }, { file: "src/z.test.ts", contract: "x" });
    const problems = cert.validateManifest(m).join("\n");
    assert.match(problems, /src\/p08-two-replicas\.pg\.test\.ts cannot be both a required suite and another database contract's suite/);
    assert.match(problems, /otherDbContractSuites entries need file, contract, reason/);
  });

  test("schema validation: a repo-relative drizzle journal, and a migrate folder that IS that journal's folder", () => {
    const bad = (schema) => {
      const m = manifest();
      svcOf(m, "webx").schema = schema;
      return cert.validateManifest(m).join("\n");
    };
    assert.match(bad({ journal: "/etc/_journal.json" }), /schema\.journal must be a repo-relative drizzle meta\/_journal\.json path/);
    assert.match(bad({ journal: "apps/webx/../x/meta/_journal.json" }), /schema\.journal must be/);
    assert.match(bad({ journal: WEBX_JOURNAL_PATH, migrate: { migrator: "psql", migrationsFolder: "src/server/db/migrations" } }), /schema\.migrate needs migrator "drizzle-postgres-js"/);
    assert.match(bad({ journal: WEBX_JOURNAL_PATH, migrate: { migrator: "drizzle-postgres-js", migrationsFolder: "src/other" } }), /migrationsFolder must be the folder whose meta\/_journal\.json is schema\.journal/);
    assert.match(bad(undefined) || "ok", /ok/);
    const m = manifest();
    svcOf(m, "webx").testRoot = [];
    assert.match(cert.validateManifest(m).join("\n"), /testRoot must be a service-relative directory or a non-empty list of them/);
  });

  test("a stale non-DB skip-gate entry is drift too", () => {
    const svc = { ...svcOf(manifest(), "fam"), nonDbSkipGates: [{ file: "test/clamd.test.ts", gate: "CLAMAV_HOST", reason: "live clamd" }] };
    const codes = cert.checkDrift(svc, { files: svc.suites.map((s) => s.file), db: svc.suites.map((s) => s.file), skipOnly: [] }).map((d) => d.code);
    assert.deepEqual(codes, ["manifest.stale-skip-gate"]);
  });

  test("strict gate: a required suite that never calls its service's strict gate is drift — it would SKIP, not fail, without a database", () => {
    const root = fs.mkdtempSync(path.join(SCRATCH, "gaterepo-"));
    const w = (rel, body) => {
      fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      fs.writeFileSync(path.join(root, rel), body);
    };
    // learning-svc-shaped: node:test over three non-recursive roots; the gate is dbSuiteSkip().
    w("services/lrn/tests/gated.test.ts", 'import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";\nconst SKIP = dbSuiteSkip();\n');
    w("services/lrn/src/routes/__tests__/also-gated.test.ts", 'import { dbSuiteSkip } from "./helpers/db-gate.js";\nconst SKIP = dbSuiteSkip();\n');
    // The shape every learning-svc suite had before the leg: it reads the env itself and skips.
    w("services/lrn/tests/old-style.test.ts", "const SKIP = !process.env.DATABASE_URL;\ntest('x', { skip: SKIP }, () => {});\n");
    w("services/lrn/evals/__tests__/pure.test.ts", "test('pure', () => {});\n");
    const svc = {
      id: "lrn",
      dir: "services/lrn",
      runner: "node-test",
      testRoot: ["tests", "src/routes/__tests__", "evals/__tests__"],
      recursive: false,
      databaseEnv: "DATABASE_URL",
      dbMarkers: ["dbSuiteSkip(", "process.env.DATABASE_URL"],
      strictGateMarkers: ["dbSuiteSkip("],
      timeoutMinutes: 5,
      acceptance: { durable: ["tests/gated.test.ts"] },
      suites: ["src/routes/__tests__/also-gated.test.ts", "tests/gated.test.ts", "tests/old-style.test.ts"].map((file) => ({ file, minCases: 1 })),
    };
    assert.deepEqual(cert.validateManifest({ schema: cert.MANIFEST_SCHEMA, strictEnv: cert.STRICT_ENV, services: [svc] }), []);
    const discovered = cert.discoverService(root, svc);
    assert.deepEqual(discovered.db, ["src/routes/__tests__/also-gated.test.ts", "tests/gated.test.ts", "tests/old-style.test.ts"]);
    assert.deepEqual(discovered.ungated, ["tests/old-style.test.ts"]);
    assert.deepEqual(cert.checkDrift(svc, discovered).map((d) => `${d.code}:${d.file}`), ["manifest.ungated-suite:tests/old-style.test.ts"]);
    assert.match(cert.checkDrift(svc, discovered)[0].message, /does not go through the strict gate \(dbSuiteSkip\(\)/);
    // Routed through the gate, the same tree is clean.
    w("services/lrn/tests/old-style.test.ts", 'import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";\nconst SKIP = dbSuiteSkip();\n');
    assert.deepEqual(cert.checkDrift(svc, cert.discoverService(root, svc)), []);
    // …and the drift fails a certification that otherwise passes.
    const m = manifest();
    svcOf(m, "fam").strictGateMarkers = ["dbSuiteSkip("];
    const r = certify("fam", {
      m,
      discover: (s) => {
        const files = s.suites.map((x) => x.file);
        return { files, db: files, skipOnly: [], ungated: ["test/gamma.test.mjs"] };
      },
    });
    assertFails(r, "manifest.ungated-suite");
  });

  test("strict gate markers are validated: a non-empty list of dbMarkers", () => {
    const bad = (markers) => {
      const m = manifest();
      svcOf(m, "fam").strictGateMarkers = markers;
      return cert.validateManifest(m).join("\n");
    };
    for (const markers of [[], "dbSuiteSkip(", [""], [1]]) assert.match(bad(markers), /strictGateMarkers must be a non-empty list/, JSON.stringify(markers));
    assert.match(bad(["pgSuiteDatabaseUrl("]), /strict gate marker pgSuiteDatabaseUrl\( must also be a dbMarker/);
    assert.equal(bad(["dbSuiteSkip("]), "");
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
  const web = () => certify("webx", { db: webDb(), envExtra: { AIVO_RLS_RUNTIME_DATABASE_URL: undefined } }).att;
  const all = () => [certify("fam").att, certify("iepx").att, web()];
  const combine = (atts, extra = {}) => cert.combineAttestations(atts, { manifest: m, manifestSha: "manifest-digest", expectSha: SHA, ...extra });

  test("every leg PASS on the same SHA, one revision per journal → combined PASS, verifiable by SHA", () => {
    const { doc, failures } = combine(all());
    assert.deepEqual(failures, []);
    assert.equal(doc.verdict, "PASS");
    assert.equal(doc.artifact, "db-certification-attestation");
    assert.deepEqual(doc.totals, { suites: 7, cases: 15, executed: 15, passed: 15, failed: 0, skipped: 0, todo: 0 });
    assert.deepEqual(doc.services.map((s) => s.service), ["fam", "iepx", "webx"]);
    // The packages/db revision stays the headline; each journal is recorded with its legs.
    assert.equal(doc.schemaRevision.latestMigration, "0002_head");
    assert.deepEqual(
      doc.schemaRevisions.map((r) => [r.journal, r.latestMigration, r.services]),
      [
        ["packages/db/drizzle/meta/_journal.json", "0002_head", ["fam", "iepx"]],
        [WEBX_JOURNAL_PATH, "0001_web_safety_leases", ["webx"]],
      ],
    );
    assert.deepEqual(cert.verifyCombined(doc, { expectSha: SHA, manifest: m, manifestSha: "manifest-digest" }), []);
  });

  test("a missing leg (cancelled / skipped job) → FAIL — the web leg as much as family or IEP", () => {
    const { doc } = combine([certify("fam").att]);
    assert.equal(doc.verdict, "FAIL");
    assert.ok(doc.failures.some((f) => f.code === "combine.service-missing"));
    const noWeb = combine([certify("fam").att, certify("iepx").att]).doc;
    assert.equal(noWeb.verdict, "FAIL");
    assert.deepEqual(noWeb.failures.map((f) => f.code), ["combine.service-missing"]);
    assert.match(noWeb.failures[0].message, /no attestation for webx/);
  });

  test("a red leg → FAIL", () => {
    const { doc } = combine([certify("fam", { envExtra: { DATABASE_URL: undefined } }).att, certify("iepx").att, web()]);
    assert.ok(doc.failures.some((f) => f.code === "combine.service-failed"));
  });

  test("legs on another SHA, another schema revision or another manifest → FAIL", () => {
    assert.ok(combine(all(), { expectSha: "e".repeat(40) }).doc.failures.some((f) => f.code === "combine.sha-mismatch"));
    const [a, b, c] = all();
    b.schemaRevision = { ...b.schemaRevision, latestMigration: "0001_rls_backstop" };
    assert.ok(combine([a, b, c]).doc.failures.some((f) => f.code === "combine.schema-mismatch"));
    assert.ok(combine(all(), { manifestSha: "other" }).doc.failures.some((f) => f.code === "combine.manifest-mismatch"));
  });

  test("a web leg that certified the packages/db journal instead of its own → FAIL", () => {
    const [a, b, c] = all();
    c.schemaRevision = { ...a.schemaRevision };
    const { doc } = combine([a, b, c]);
    assert.equal(doc.verdict, "FAIL");
    assert.ok(doc.failures.some((f) => f.code === "combine.schema-journal-mismatch" && /webx certified packages\/db/.test(f.message)), JSON.stringify(doc.failures));
  });

  test("verify refuses a different SHA and a tampered PASS", () => {
    const { doc } = combine(all());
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

// ---------------------------------------------------------------------------
// migrate: applying a service-owned journal (apps/web)
// ---------------------------------------------------------------------------

describe("migrate — the web app's own journal, applied and proven complete", () => {
  const real = cert.loadManifest().manifest;
  const web = cert.serviceConfig(real, "web");
  const journal = cert.loadJournal(REPO_ROOT, cert.journalPathOf(web));
  const WEB_URL = "postgres://postgres:S3cr3t-web-pw-91x@127.0.0.1:5432/aivo_web_cert";
  const ledger = (applied, when) => (url, sql) => {
    if (sql.includes("count(*)::int, max(created_at)")) return [[String(applied), String(when)]];
    if (sql.includes("order by created_at desc limit 1")) return [[String(when), "hash"]];
    throw new Error(`unexpected SQL ${sql}`);
  };
  const ok = () => ({ status: 0, stdout: "", stderr: "" });

  test("runs the app's own drizzle migrator in apps/web — the URL never reaches argv — then proves the ledger equals the journal", () => {
    const calls = [];
    const rev = cert.migrateService(web, {
      env: { DATABASE_URL: WEB_URL },
      q: ledger(journal.entries.length, journal.latest.when),
      spawn: (cmd, args, opts) => (calls.push({ cmd, args, opts }), ok()),
      log: () => {},
    });
    assert.equal(rev.complete, true);
    assert.equal(rev.journal, "apps/web/src/server/db/migrations/meta/_journal.json");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].opts.cwd, path.join(REPO_ROOT, "apps", "web"));
    assert.ok(calls[0].args.includes("--input-type=module"));
    assert.match(calls[0].args[calls[0].args.indexOf("-e") + 1], /drizzle-orm\/postgres-js\/migrator/);
    assert.deepEqual(calls[0].args.slice(-2), [path.join(REPO_ROOT, "apps", "web", "src", "server", "db", "migrations"), "DATABASE_URL"]);
    assert.ok(!JSON.stringify(calls[0].args).includes("S3cr3t"), "the credential is passed by env var name only");
  });

  test("a database whose ledger is ANOTHER journal's (the platform one) is refused after migrating", () => {
    assert.throws(
      () => cert.migrateService(web, { env: { DATABASE_URL: WEB_URL }, q: ledger(296, 1790000000000), spawn: ok, log: () => {} }),
      /holds 296\/\d+ apps\/web\/.*migrations .* is it another journal's database\?/,
    );
  });

  test("a migrator failure is reported, sanitized", () => {
    const spawn = () => ({ status: 1, stdout: "", stderr: `file:///x.mjs:1\nPostgresError: relation "users" already exists (postgres://postgres:S3cr3t-web-pw-91x@127.0.0.1:5432/aivo_web_cert)\n    at stack` });
    assert.throws(
      () => cert.migrateService(web, { env: { DATABASE_URL: WEB_URL }, q: ledger(0, 0), spawn, log: () => {} }),
      (err) => /applying apps\/web\/.*_journal\.json failed: PostgresError: relation "users" already exists \(<redacted-url>/.test(err.message) && !err.message.includes("S3cr3t"),
    );
  });

  test("services on the platform journal are not migrated by this tool; the database is required", () => {
    assert.throws(() => cert.migrateService(cert.serviceConfig(real, "iep-svc"), { env: { AIVO_TEST_DATABASE_URL: WEB_URL }, spawn: ok }), /does not own a journal this tool applies/);
    assert.throws(() => cert.migrateService(web, { env: {}, spawn: ok }), /DATABASE_URL is not set/);
  });
});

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
        // The web's P08 two-replica proofs revoke through a stand-in; this suite holds it to the REAL routes.
        "p08-web-stand-in-matches-real-family-routes": ["test/p08-family-stand-in-contract.test.ts"],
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

  test("CLI: removing the database (and runtime credential) makes EVERY real leg FAIL without running anything", () => {
    assert.deepEqual(real.manifest.services.map((s) => s.id), ["family-svc", "iep-svc", "web", "learning-svc", "integration-svc", "assessment-svc"]);
    for (const svc of real.manifest.services) {
      const service = svc.id;
      const out = fs.mkdtempSync(path.join(SCRATCH, `cli-${service}-`));
      const childEnv = { ...process.env };
      for (const k of ["DATABASE_URL", "AIVO_TEST_DATABASE_URL", "AIVO_RLS_RUNTIME_DATABASE_URL", "GITHUB_SHA", "GITHUB_STEP_SUMMARY", "NODE_TEST_CONTEXT"]) delete childEnv[k];
      const res = spawnSync(process.execPath, [CLI, "run", "--service", service, "--out", out, "--raw-dir", path.join(out, "raw")], { encoding: "utf8", env: childEnv });
      assert.equal(res.status, 1, `${service}: ${res.stdout}${res.stderr}`);
      const att = JSON.parse(fs.readFileSync(path.join(out, `${service}.attestation.json`), "utf8"));
      assert.equal(att.verdict, "FAIL");
      const codes = att.failures.map((f) => f.code);
      const expected = ["prereq.database-url-missing", "run.not-started", ...(svc.runtimeRole ? ["prereq.runtime-url-missing"] : [])];
      for (const c of expected) assert.ok(codes.includes(c), `${service}: ${codes}`);
      assert.equal(att.totals.executed, 0);
      assert.ok(!fs.existsSync(path.join(out, "raw")), "no suite was started");
    }
  });

  test("CLI: run --concurrency that is not a positive whole number exits 2 before anything runs", () => {
    for (const bad of ["0", "-1", "abc", "1.5", "2e3"]) {
      const out = fs.mkdtempSync(path.join(SCRATCH, "cli-concurrency-"));
      const res = spawnSync(process.execPath, [CLI, "run", "--service", "iep-svc", "--out", out, "--raw-dir", path.join(out, "raw"), `--concurrency=${bad}`], { encoding: "utf8" });
      assert.equal(res.status, 2, `${bad}: ${res.stdout}${res.stderr}`);
      assert.match(res.stderr, /--concurrency needs a positive whole number/);
      assert.deepEqual(fs.readdirSync(out), [], `${bad}: no attestation, no raw dir`);
    }
    const bare = spawnSync(process.execPath, [CLI, "run", "--service", "iep-svc", "--out", SCRATCH, "--concurrency"], { encoding: "utf8" });
    assert.equal(bare.status, 2);
  });

  test("apps/web is certified as its own service: own journal and database, serial files, exactly its *.pg.test.ts suites", () => {
    const web = cert.serviceConfig(real.manifest, "web");
    assert.deepEqual(
      { dir: web.dir, runner: web.runner, fileParallelism: web.fileParallelism, databaseEnv: web.databaseEnv, runtimeRole: web.runtimeRole },
      { dir: "apps/web", runner: "vitest", fileParallelism: false, databaseEnv: "DATABASE_URL", runtimeRole: undefined },
    );
    // The web app's OWN journal, never the packages/db one, and the certifier applies it.
    assert.equal(cert.journalPathOf(web), "apps/web/src/server/db/migrations/meta/_journal.json");
    assert.notEqual(cert.journalPathOf(web), cert.journalPathOf(cert.serviceConfig(real.manifest, "family-svc")));
    assert.ok(fs.existsSync(path.join(REPO_ROOT, cert.journalPathOf(web))));
    assert.deepEqual(web.schema.migrate, { migrator: "drizzle-postgres-js", migrationsFolder: "src/server/db/migrations" });
    // Every *.pg.test.ts(x) in the app is a required suite, and nothing else is.
    const pg = cert.listTestFiles(path.join(REPO_ROOT, "apps/web"), ["src", "scripts"], true).filter((f) => /\.pg\.test\.tsx?$/.test(f));
    assert.deepEqual(web.suites.map((s) => s.file).sort(), pg);
    assert.equal(pg.length, 6);
    for (const f of pg) {
      assert.match(fs.readFileSync(path.join(REPO_ROOT, "apps/web", f), "utf8"), /const URL_ = pgSuiteDatabaseUrl\(\)/, `${f} goes through the strict gate`);
    }
    const need = {
      "c09-safety-lease-takeover-and-delivery-races": ["delivery-concurrency.pg.test.ts", "c09-probe-v2-concurrent-takeover.pg.test.ts", "c09-probe-v7-concurrent-recompute.pg.test.ts"],
      "c10-durable-event-claims-and-legacy-ledger": ["event-consumer-claims.pg.test.ts", "c10-probe3-legacy-ledger.pg.test.ts"],
      "p08-two-replica-revocation": ["p08-revocation-two-replicas.pg.test.ts"],
    };
    for (const [group, names] of Object.entries(need)) {
      for (const n of names) assert.ok(web.acceptance[group]?.some((f) => f.endsWith(`/${n}`)), `web acceptance ${group} must include ${n}`);
    }
    assert.equal(web.suites.reduce((n, s) => n + s.minCases, 0), 18);
    // The one DB-gated web file of ANOTHER contract is named, and stays uncertified here.
    assert.deepEqual(web.otherDbContractSuites.map((g) => g.file), ["src/app/api/marketing/enquiry/__tests__/c12-probe-live-intake.test.ts"]);
  });

  test("learning-svc and integration-svc are certified as their own legs: packages/db journal, DATABASE_URL, no runtime role, exactly their DB-gated suites", () => {
    const shape = (svc) => ({ runner: svc.runner, databaseEnv: svc.databaseEnv, runtimeRole: svc.runtimeRole, journal: cert.journalPathOf(svc), migrate: svc.schema?.migrate });
    const learning = cert.serviceConfig(real.manifest, "learning-svc");
    const integration = cert.serviceConfig(real.manifest, "integration-svc");
    // Their suites run inside billing-integration against a packages/db-migrated DATABASE_URL as the owner.
    assert.deepEqual(shape(learning), { runner: "node-test", databaseEnv: "DATABASE_URL", runtimeRole: undefined, journal: "packages/db/drizzle/meta/_journal.json", migrate: undefined });
    assert.deepEqual(shape(integration), { runner: "vitest", databaseEnv: "DATABASE_URL", runtimeRole: undefined, journal: "packages/db/drizzle/meta/_journal.json", migrate: undefined });
    // Discovery covers exactly what the service's own `test` collects.
    const pkg = (dir) => JSON.parse(fs.readFileSync(path.join(REPO_ROOT, dir, "package.json"), "utf8"));
    assert.match(pkg(learning.dir).scripts.test, /tsx --test tests\/\*\.test\.ts src\/routes\/__tests__\/\*\.test\.ts evals\/__tests__\/\*\.test\.ts$/);
    assert.deepEqual({ roots: learning.testRoot, recursive: learning.recursive }, { roots: ["tests", "src/routes/__tests__", "evals/__tests__"], recursive: false });
    assert.match(fs.readFileSync(path.join(REPO_ROOT, integration.dir, "vitest.config.ts"), "utf8"), /include: \["src\/__tests__\/\*\*\/\*\.test\.ts", "__tests__\/\*\*\/\*\.test\.ts"\]/);
    assert.deepEqual({ roots: integration.testRoot, recursive: integration.recursive }, { roots: ["src/__tests__", "__tests__"], recursive: true });
    // Every DB suite goes through the strict gate (the drift check enforces it; the markers are pinned here).
    assert.deepEqual(learning.strictGateMarkers, ["dbSuiteSkip("]);
    assert.deepEqual(integration.strictGateMarkers, ["dbSuiteSkip(", "dbSuiteDatabaseUrl("]);
    for (const svc of [learning, integration]) {
      assert.equal(svc.suites.length, cert.discoverService(REPO_ROOT, svc).db.length);
      assert.deepEqual(cert.discoverService(REPO_ROOT, svc).ungated, [], `${svc.id}: every DB suite calls the strict gate`);
      for (const s of svc.suites) assert.ok(s.minCases >= 1);
    }
    assert.ok(learning.suites.reduce((n, s) => n + s.minCases, 0) >= 170, "learning-svc: ~170 real-Postgres cases");
    // The P11 durable-completion / simultaneous-submission and LMS connector evidence are required suites in named groups.
    const need = {
      "learning-svc": {
        "p04-durable-completion-and-recovery": ["tests/lesson-shell-p04-durable-completion.test.ts", "tests/completion-reconciler.test.ts"],
        "c04-simultaneous-submissions-and-concurrent-writers": ["tests/lesson-shell-c04-probe-concurrent-writers.test.ts", "tests/lesson-shell-answer-receipts.test.ts"],
        "free-plan-weekly-usage-ledger": ["tests/usage-ledger.test.ts"],
      },
      "integration-svc": {
        "lms-classroom-sync-readiness-and-convergence": ["__tests__/classroom-sync-readiness-routes.test.ts", "__tests__/classroom-sync-convergence.test.ts"],
        "lms-push-inbox-and-sis-import-recovery": ["src/__tests__/classroom-sync-notification-inbox.test.ts", "__tests__/sis-idempotency.test.ts"],
        "lms-class-relationship-authority": ["src/__tests__/classroom-sync-item-learners-authority.test.ts"],
        // P11 lms-connector-contract: disconnect / data delete and the credential-refresh bounded retry.
        "lms-disconnect-data-delete-and-credential-retry": [
          "src/__tests__/connection-disconnect-data-delete.test.ts",
          "src/__tests__/connection-credential-refresh-retry.test.ts",
        ],
        "lms-district-connect-oauth-and-tenant-pilot-flags": [
          "src/__tests__/lms-oauth-connect-routes.test.ts",
          "__tests__/classroom-sync-tenant-flags.test.ts",
        ],
      },
    };
    for (const svc of [learning, integration]) {
      for (const [group, files] of Object.entries(need[svc.id])) for (const f of files) assert.ok(svc.acceptance[group]?.includes(f), `${svc.id} acceptance ${group} must include ${f}`);
    }
    // The live-provider suites are named non-DB gates, never silently required or ignored.
    assert.deepEqual(integration.nonDbSkipGates.map((g) => g.file).sort(), ["__tests__/sis-connectors.live.test.ts", "src/__tests__/canvas-live.gated.test.ts", "src/__tests__/clever-live.gated.test.ts", "src/__tests__/google-classroom-live.gated.test.ts"]);
  });

  test("assessment-svc is certified as its own leg: packages/db journal, DATABASE_URL, no runtime role, the reviewed v2 bank imported before the run", () => {
    const svc = cert.serviceConfig(real.manifest, "assessment-svc");
    assert.deepEqual(
      { runner: svc.runner, databaseEnv: svc.databaseEnv, runtimeRole: svc.runtimeRole, journal: cert.journalPathOf(svc), migrate: svc.schema?.migrate },
      { runner: "node-test", databaseEnv: "DATABASE_URL", runtimeRole: undefined, journal: "packages/db/drizzle/meta/_journal.json", migrate: undefined },
    );
    // Discovery covers exactly what the package's own `test` script collects.
    const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, svc.dir, "package.json"), "utf8"));
    assert.match(pkg.scripts.test, /tsx --test test\/\*\.test\.ts$/);
    assert.deepEqual({ roots: svc.testRoot, recursive: svc.recursive }, { roots: "test", recursive: false });
    // Every DB suite goes through the strict gate, including the two that used to skip themselves on a bank topology.
    const found = cert.discoverService(REPO_ROOT, svc);
    assert.equal(svc.suites.length, found.db.length);
    assert.deepEqual(found.ungated, [], "assessment-svc: every DB suite calls the strict gate");
    const need = {
      "baseline-transactional-finalize-and-idempotency": ["test/baseline-finalize-e2e.test.ts"],
      "family-profile-governing-revision-and-guardian-ack": ["test/family-learning-profile.test.ts", "test/governing-revision-parity.test.ts"],
      // The grade-band suite needs the v2 bank; the refusal suite brings its own database — both run in one leg.
      "reviewed-bank-serving-and-adequacy": ["test/baseline-grade-coverage.test.ts", "test/baseline-bank-insufficient.test.ts"],
      "official-evidence-and-retired-iep-ingestion": ["test/official-evidence-materializer.test.ts"],
      "strict-gate-self-test": ["test/db-certification-gate.test.ts"],
    };
    for (const [group, files] of Object.entries(need)) for (const f of files) assert.ok(svc.acceptance[group]?.includes(f), `assessment-svc acceptance ${group} must include ${f}`);
    const src = (f) => fs.readFileSync(path.join(REPO_ROOT, svc.dir, f), "utf8");
    assert.match(src("test/baseline-grade-coverage.test.ts"), /prerequisiteSkipOrFail\(/, "a missing or inadequate bank FAILS the certification run");
    assert.doesNotMatch(src("test/baseline-bank-insufficient.test.ts"), /t\.skip\(/, "the refusal suite never skips itself on the leg's bank");
    assert.ok(svc.suites.reduce((n, s) => n + s.minCases, 0) >= 170, "assessment-svc: ~180 real-Postgres cases");
    // ci.yml: the leg imports the reviewed bank after migrating and before certifying.
    const py = spawnSync(
      "python3",
      ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", path.join(REPO_ROOT, ".github", "workflows", "ci.yml")],
      { encoding: "utf8" },
    );
    assert.equal(py.status, 0, py.stderr);
    const runs = JSON.parse(py.stdout).jobs["db-certification-assessment"].steps.map((st) => st.run ?? "");
    const at = (re) => runs.findIndex((r) => re.test(r));
    const [migrate, bank, run] = [at(/pnpm --filter @aivo\/db run db:migrate/), at(/^pnpm assessment:bank:import:v2$/), at(/db-certification\.mjs run --service assessment-svc /)];
    assert.ok(migrate >= 0 && bank > migrate && run > bank, `migrate (${migrate}) → import the v2 bank (${bank}) → certify (${run})`);
    const rootPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
    assert.match(rootPkg.scripts["assessment:bank:import:v2"], /import-assessment-bank\.ts \.\.\/item-bank\/data\/assessment-bank-v2\.json$/);
  });

  test("every service whose suites share one strict gate helper pins it, so a new ungated suite is drift", () => {
    const pinned = Object.fromEntries(real.manifest.services.filter((s) => s.strictGateMarkers).map((s) => [s.id, s.strictGateMarkers]));
    assert.deepEqual(pinned, {
      "family-svc": ["dbSuiteSkip("],
      web: ["pgSuiteDatabaseUrl("],
      "learning-svc": ["dbSuiteSkip("],
      "integration-svc": ["dbSuiteSkip(", "dbSuiteDatabaseUrl("],
      "assessment-svc": ["dbSuiteSkip(", "dbSuiteDatabaseUrl("],
    });
  });

  test("CLI: migrate applies only a service-owned journal, and needs the database", () => {
    const childEnv = { ...process.env };
    delete childEnv.DATABASE_URL;
    const fam = spawnSync(process.execPath, [CLI, "migrate", "--service", "family-svc"], { encoding: "utf8", env: { ...childEnv, DATABASE_URL: "postgres://nobody@127.0.0.1:1/x" } });
    assert.equal(fam.status, 1);
    assert.match(fam.stderr, /family-svc does not own a journal this tool applies — its database is migrated with pnpm --filter @aivo\/db run db:migrate/);
    const web = spawnSync(process.execPath, [CLI, "migrate", "--service", "web"], { encoding: "utf8", env: childEnv });
    assert.equal(web.status, 1);
    assert.match(web.stderr, /DATABASE_URL is not set/);
  });

  test("CLI: check-manifest passes on the committed tree; combine with no legs fails", () => {
    const ok = spawnSync(process.execPath, [CLI, "check-manifest"], { encoding: "utf8" });
    assert.equal(ok.status, 0, ok.stderr);
    const out = path.join(SCRATCH, "combined.json");
    const bad = spawnSync(process.execPath, [CLI, "combine", "--expect-sha", SHA, "--out", out], { encoding: "utf8" });
    assert.equal(bad.status, 1);
    assert.equal(JSON.parse(fs.readFileSync(out, "utf8")).verdict, "FAIL");
  });

  test("launch migration round trip uses the package Vitest runner and requires a real database", () => {
    const py = spawnSync(
      "python3",
      ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", path.join(REPO_ROOT, ".github", "workflows", "launch-backend-completion.yml")],
      { encoding: "utf8" },
    );
    assert.equal(py.status, 0, py.stderr);
    const job = JSON.parse(py.stdout).jobs.database;
    const step = job.steps.find((s) => s.name === "Migration down and up on disposable database");
    assert.equal(step?.run, "pnpm --filter @aivo/db test src/__tests__/launch-completion-migration.test.ts");
    const dbPackage = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "packages/db/package.json"), "utf8"));
    assert.equal(dbPackage.scripts.test, "vitest run");
    assert.equal(job.env.AIVO_REQUIRE_DB_CERTIFICATION, "1");
    assert.ok(job.env.DATABASE_URL);
    assert.ok(job.services.postgres);
    assert.equal(step["continue-on-error"], undefined);
    assert.equal(job["continue-on-error"], undefined);
  });

  test("SEC-3: the family and IEP legs prove the committed isolation spec, and the spec agrees with the journaled migrations", () => {
    const { spec, path: specPath } = cert.loadIsolationSpec(cert.DEFAULT_ISOLATION_SPEC);
    assert.equal(specPath, "packages/db/rls/runtime-role-slices.json");
    for (const id of ["family-svc", "iep-svc"]) assert.equal(cert.serviceConfig(real.manifest, id).runtimeRole.isolation, specPath, `${id} certifies the isolation spec`);
    assert.equal(spec.role, "app_runtime");
    // Replay every journaled migration (drizzle's array order) for the RLS state of each table.
    const drizzleDir = path.join(REPO_ROOT, "packages", "db", "drizzle");
    const strip = (s) => s.replace(/--[^\n]*/g, "");
    const state = new Map();
    const of = (t) => (state.has(t) ? state.get(t) : state.set(t, { rls: false, force: false, policies: new Set() }).get(t));
    const ident = String.raw`"?(?:public"?\."?)?(\w+)"?`;
    for (const e of JSON.parse(fs.readFileSync(path.join(drizzleDir, "meta", "_journal.json"), "utf8")).entries) {
      const sql = strip(fs.readFileSync(path.join(drizzleDir, `${e.tag}.sql`), "utf8"));
      for (const m of sql.matchAll(new RegExp(String.raw`ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?${ident}\s+(ENABLE|DISABLE|FORCE|NO\s+FORCE)\s+ROW\s+LEVEL\s+SECURITY`, "gi"))) {
        const verb = m[2].toUpperCase().replace(/\s+/g, " ");
        if (verb === "ENABLE" || verb === "DISABLE") of(m[1]).rls = verb === "ENABLE";
        else of(m[1]).force = verb === "FORCE";
      }
      for (const m of sql.matchAll(new RegExp(String.raw`DROP\s+POLICY\s+(?:IF\s+EXISTS\s+)?"?(\w+)"?\s+ON\s+${ident}`, "gi"))) of(m[2]).policies.delete(m[1]);
      for (const m of sql.matchAll(new RegExp(String.raw`CREATE\s+POLICY\s+"?(\w+)"?\s+ON\s+${ident}`, "gi"))) of(m[2]).policies.add(m[1]);
    }
    for (const t of spec.tables) {
      const s = state.get(t.table);
      assert.ok(s?.rls, `${t.table}: a journaled migration enables row level security`);
      assert.ok(s.policies.size > 0, `${t.table}: a journaled migration leaves a policy on it`);
      assert.equal(s.force, t.force, `${t.table}: FORCE in the migrations (${s.force}) equals the spec (${t.force})`);
    }
    // The slice-1 migration grants DML on, and revokes non-DML from, exactly the spec's slice-1 tables.
    const slice1 = strip(fs.readFileSync(path.join(drizzleDir, "0382_rls_runtime_role_slice1.sql"), "utf8"));
    const listed = (re) => (re.exec(slice1)?.[1] ?? "").split(",").map((s) => s.trim()).filter(Boolean).sort();
    const want = spec.tables.filter((t) => t.slice === 1).map((t) => t.table).sort();
    assert.deepEqual(listed(/GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE([\s\S]*?)TO app_runtime/), want);
    assert.deepEqual(listed(/REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE([\s\S]*?)FROM app_runtime/), want);
  });

  test("CLI: rls-isolation needs a database (exit 2) and fails closed, sanitized, when it cannot reach one (exit 1)", () => {
    const childEnv = { ...process.env };
    for (const k of ["DATABASE_URL", "AIVO_TEST_DATABASE_URL", "AIVO_RLS_RUNTIME_DATABASE_URL", "PGHOST", "PGPASSWORD", "NODE_TEST_CONTEXT"]) delete childEnv[k];
    const none = spawnSync(process.execPath, [CLI, "rls-isolation", "--service", "family-svc"], { encoding: "utf8", env: childEnv });
    assert.equal(none.status, 2, none.stderr);
    assert.match(none.stderr, /rls-isolation needs AIVO_RLS_RUNTIME_DATABASE_URL or DATABASE_URL/);
    const noSpec = spawnSync(process.execPath, [CLI, "rls-isolation", "--service", "learning-svc"], { encoding: "utf8", env: { ...childEnv, DATABASE_URL: OWNER_URL } });
    assert.equal(noSpec.status, 2, noSpec.stderr);
    assert.match(noSpec.stderr, /names no isolation spec/);
    const out = path.join(SCRATCH, "rls-isolation-unreachable.json");
    const secret = "Unreach4bleS3cretPw";
    const res = spawnSync(process.execPath, [CLI, "rls-isolation", "--service", "family-svc", "--out", out], {
      encoding: "utf8",
      env: { ...childEnv, DATABASE_URL: `postgres://postgres:${secret}@127.0.0.1:1/aivo_cert` },
      timeout: 60_000,
    });
    assert.equal(res.status, 1, `${res.stdout}${res.stderr}`);
    const doc = JSON.parse(fs.readFileSync(out, "utf8"));
    assert.equal(doc.verdict, "FAIL");
    assert.deepEqual(doc.failures.map((f) => f.code), ["rls-isolation.error"]);
    assert.ok(!`${res.stdout}${res.stderr}${JSON.stringify(doc)}`.includes(secret), "the credential is never printed");
  });

  test("ci.yml: one postgres:16 leg per manifest service, each fed to the fan-in, and `verify` cannot pass without them", () => {
    const py = spawnSync(
      "python3",
      ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", path.join(REPO_ROOT, ".github", "workflows", "ci.yml")],
      { encoding: "utf8" },
    );
    assert.equal(py.status, 0, py.stderr);
    const jobs = JSON.parse(py.stdout).jobs;
    const legs = {
      "db-certification-family": "family-svc",
      "db-certification-iep": "iep-svc",
      "db-certification-web": "web",
      "db-certification-learning": "learning-svc",
      "db-certification-integration": "integration-svc",
      "db-certification-assessment": "assessment-svc",
    };
    assert.deepEqual(Object.values(legs).sort(), real.manifest.services.map((s) => s.id).sort(), "a leg for every manifest service, and no other");
    const fan = jobs["db-certification"];
    const download = fan.steps.find((s) => String(s.uses ?? "").startsWith("actions/download-artifact"));
    const globRe = new RegExp(`^${String(download.with.pattern).split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);
    for (const [job, service] of Object.entries(legs)) {
      const svc = cert.serviceConfig(real.manifest, service);
      const j = jobs[job];
      assert.ok(j, `ci.yml job ${job} missing`);
      assert.match(j.services.postgres.image, /^postgres:16(\b|-)/);
      assert.equal(j["continue-on-error"], undefined);
      assert.equal(j.env?.[svc.databaseEnv] !== undefined, true, `${job} sets ${svc.databaseEnv}`);
      const runs = j.steps.map((s) => s.run ?? "").join("\n");
      if (svc.schema?.migrate) {
        // A service-owned journal (apps/web) is applied by the certifier — never the packages/db one.
        assert.match(runs, new RegExp(`db-certification\\.mjs migrate --service ${service}`));
        assert.doesNotMatch(runs, /@aivo\/db run db:migrate/);
      } else {
        assert.match(runs, /pnpm --filter @aivo\/db run db:migrate/);
      }
      if (svc.runtimeRole) assert.match(runs, new RegExp(`db-certification\\.mjs provision-runtime-role --service ${service} --github-env`));
      else assert.doesNotMatch(runs, /provision-runtime-role/);
      assert.doesNotMatch(runs, /--disposable-cluster/, `${job}: CI provisions only its own loopback service container`);
      assert.match(runs, new RegExp(`db-certification\\.mjs run --service ${service} `));
      assert.ok(j.steps.every((s) => s["continue-on-error"] === undefined), `${job}: no tolerated step failure`);
      const upload = j.steps.find((s) => String(s.uses ?? "").startsWith("actions/upload-artifact"));
      assert.equal(upload?.if, "always()");
      assert.equal(upload.with.name, `db-certification-${service}`);
      assert.match(upload.with.name, globRe, `the fan-in downloads ${upload.with.name}`);
    }
    assert.deepEqual([...fan.needs].sort(), Object.keys(legs).sort());
    assert.match(String(fan.if), /always\(\)/);
    const fanRuns = fan.steps.map((s) => s.run ?? "").join("\n");
    assert.match(fanRuns, /node --test scripts\/ci\/__tests__\/db-certification\.test\.mjs/);
    assert.match(fanRuns, /db-certification\.mjs combine --expect-sha/);
    assert.match(fanRuns, /files=\(legs\/\*\.attestation\.json\)/, "combine sees every leg's attestation; the manifest decides which are required");
    assert.equal(fan.steps.find((s) => String(s.uses ?? "").startsWith("actions/upload-artifact"))?.with?.name, "db-certification-attestation");
    for (const need of ["db-certification", ...Object.keys(legs)]) assert.ok(jobs.verify.needs.includes(need), `verify must need ${need}`);
    assert.match(String(jobs.verify.if), /always\(\)/);
  });
});
