#!/usr/bin/env node
/**
 * verify-migration-cycle.mjs — the blocking migration exercise behind the
 * `migration-cycle` CI job. For a drizzle-journaled migration system
 * (packages/db chain or the apps/web journal) it proves, against a real
 * database, the full production lifecycle:
 *
 *   a. SANITIZED PRODUCTION-LIKE SNAPSHOT — chain applied up to the previous
 *      release point (baseline resolved dynamically from git vs origin/main,
 *      or --baseline), then the deterministic multi-tenant sanitized seed
 *      (make-sanitized-snapshot.mjs; zero real PII).
 *   b. UPGRADE to HEAD (all forward migrations, real drizzle migrator).
 *   c. DATA + CONSTRAINT VERIFICATION — seeded row counts preserved, every
 *      sanitized row still readable, every FK validated at runtime
 *      (pg_constraint anti-joins + convalidated), NOT NULL / CHECK constraints
 *      re-evaluated, down-file coverage (EVERY forward migration must have a
 *      reviewed down file), plus the packages/db drizzle-schema drift check.
 *   d. ROLLBACK through the reviewed down migrations for exactly the window
 *      (new-since-baseline migrations), through the REAL runner
 *      (packages/db: src/migrate-down.ts; web: run-journal-down.mjs), and
 *      assert each expected down migration actually executed.
 *   e. VERIFY the restored schema matches the baseline schema — catalog-level
 *      snapshot diff AND a pg_dump --schema-only normalized diff — and that
 *      the sanitized data survived and is readable.
 *   f. UPGRADE AGAIN to HEAD (down → up is repeatable), re-verify schema
 *      equals the post-upgrade schema and constraints still hold.
 *
 * Application integration tests (step g of the job) run in the workflow after
 * this script leaves the database at HEAD.
 *
 * Usage:
 *   DATABASE_URL=postgres://…/aivo_mig_cycle node scripts/verify-migration-cycle.mjs \
 *     [--system packages-db|web] [--baseline auto|N] [--min-window N] \
 *     [--base-ref REF] [--report out.json]
 *   node scripts/verify-migration-cycle.mjs --pglite   # local dry-run, no server;
 *     uses the file-exec applier instead of the real runner — CI always runs
 *     the postgres path.
 *
 * Exit 0 only when EVERY stage passed. Any missing / irreversible /
 * unexercised down migration in the window fails the run.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  DB_ROOT,
  REPO_ROOT,
  bookkeepingCount,
  createAdapter,
  diffSnapshots,
  firstDumpDifference,
  loadJournal,
  migrateWithDrizzle,
  applyJournalRange,
  pgDumpSchema,
  snapshotSchema,
  verifyFixturesReadable,
  verifyForeignKeys,
  verifyNotNullAndChecks,
} from "./lib/cycle-lib.mjs";
import { SYSTEMS, buildSanitizedSnapshot, parseSnapshotArgs } from "./make-sanitized-snapshot.mjs";
import { rollbackJournal } from "./run-journal-down.mjs";

const log = (...a) => console.log("[cycle]", ...a);
const failures = [];
const fail = (msg) => {
  failures.push(msg);
  console.error("[cycle] FAIL:", msg);
};
const pass = (msg) => console.log("[cycle] PASS:", msg);

function runChild(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    ...opts,
  });
  return res;
}

/** Down-file coverage gate for the system under test. */
function checkDownCoverage(system) {
  if (system === "packages-db") {
    const res = runChild(process.execPath, ["scripts/generate-down-migrations.mjs", "--check"], {
      cwd: DB_ROOT,
    });
    process.stdout.write(res.stdout ?? "");
    if (res.status !== 0) {
      process.stderr.write(res.stderr ?? "");
      fail("down-file coverage check failed (packages/db drizzle + hand-written chains)");
    } else pass("every packages/db forward migration has a reviewed down file");
  } else {
    const res = runChild(
      process.execPath,
      ["scripts/generate-web-down-migrations.mjs", "--check"],
      { cwd: DB_ROOT }
    );
    process.stdout.write(res.stdout ?? "");
    if (res.status !== 0) {
      process.stderr.write(res.stderr ?? "");
      fail("down-file coverage check failed (apps/web journal)");
    } else pass("every apps/web journal migration has a reviewed down file");
  }
}

/** packages/db only: static drizzle-schema drift check (pgTable ⊆ migrations). */
function checkSchemaDrift() {
  const tsxCli = path.join(DB_ROOT, "node_modules", "tsx", "dist", "cli.mjs");
  const res = runChild(process.execPath, [tsxCli, "scripts/check-schema-drift.ts"], { cwd: DB_ROOT });
  process.stdout.write(res.stdout ?? "");
  if (res.status !== 0) {
    process.stderr.write(res.stderr ?? "");
    fail("drizzle schema drift check failed (pgTable() without a CREATE TABLE migration)");
  } else pass("drizzle schema drift check clean");
}

async function verifyConstraints(adapter, stage) {
  const fkFailures = await verifyForeignKeys(adapter);
  if (fkFailures.length) for (const f of fkFailures) fail(`${stage}: ${f}`);
  else pass(`${stage}: every FK is VALIDATED and holds at runtime`);
  const nnFailures = await verifyNotNullAndChecks(adapter);
  if (nnFailures.length) for (const f of nnFailures) fail(`${stage}: ${f}`);
  else pass(`${stage}: NOT NULL + CHECK constraints hold on all rows`);
}

async function main() {
  const argv = process.argv.slice(2);
  const args = parseSnapshotArgs(argv);
  let reportPath = null;
  for (let i = 0; i < argv.length; i++) if (argv[i] === "--report") reportPath = argv[++i];

  const sys = SYSTEMS[args.system];
  const url = process.env.DATABASE_URL ?? null;
  log(`system=${args.system} mode=${args.pglite ? "pglite (LOCAL DRY-RUN)" : "postgres"}`);

  // ---- (a) baseline + sanitized snapshot -----------------------------------
  const { adapter, plan, seeded, skipped } = await buildSanitizedSnapshot(args);
  log(
    `stage a: baseline ${plan.baseline}/${plan.total} applied; rollback window = ${plan.window}` +
      (plan.newTags.length ? ` (new since base: ${plan.newTags.join(", ")})` : " (minimum window)")
  );
  log(`stage a: sanitized seed — ${Object.values(seeded).reduce((s, n) => s + n, 0)} rows across ${Object.keys(seeded).length} tables`);
  if (skipped.length) {
    for (const s of skipped) log(`  (skipped ${s.table}: ${s.reason})`);
  }
  const fixtures = sys.fixtures();
  const baselineSnap = await snapshotSchema(adapter);
  const baselineDump = args.pglite || !url ? null : pgDumpSchema(url);
  if (baselineDump === null && !args.pglite) {
    log("NOTE: pg_dump not found — schema-restore verification uses the catalog snapshot only");
  }

  // Documented data-shaping migrations. When one of these tags is inside the
  // upgrade window, the named seeded table is EXPECTED to change — by exactly
  // the amount the baseline probe measures, corroborated by the migration's
  // own ledger after the upgrade. Any other delta on any seeded table is
  // still a failure, so an accidental insert cannot hide behind a declaration.
  const DECLARED_SEEDED_DELTAS = {
    "0234_school_scope_canonicalization": {
      schools: {
        why: "backfill 2a creates one canonical schools row per B2B_SCHOOL tenant that has none",
        probe:
          "SELECT count(*)::int AS n FROM tenants t WHERE t.type::text = 'B2B_SCHOOL' " +
          "AND NOT EXISTS (SELECT 1 FROM schools s WHERE s.tenant_id = t.id)",
        corroborate:
          "SELECT count(*)::int AS n FROM school_tenant_aliases WHERE created_school",
      },
    },
  };
  /** table -> { delta, tag, corroborate } for tags inside this run's window. */
  const declaredDeltas = {};
  for (const tag of plan.newTags) {
    for (const [tbl, decl] of Object.entries(DECLARED_SEEDED_DELTAS[tag] ?? {})) {
      const rows = await adapter.query(decl.probe);
      const delta = Number(rows?.[0]?.n ?? 0);
      declaredDeltas[tbl] = { delta, tag, corroborate: decl.corroborate };
      log(`stage a: ${tag} declares ${tbl} +${delta} during upgrade (${decl.why})`);
    }
  }

  // ---- (b) upgrade to HEAD --------------------------------------------------
  if (args.pglite) {
    await applyJournalRange(adapter, sys.journalDir, plan.baseline, plan.total);
  } else {
    await migrateWithDrizzle(url, sys.journalDir);
  }
  const bk1 = await bookkeepingCount(adapter);
  if (bk1 !== plan.total) fail(`stage b: bookkeeping has ${bk1} rows, expected ${plan.total}`);
  else pass(`stage b: upgraded to HEAD (${plan.total} migrations applied)`);
  const headSnap = await snapshotSchema(adapter);

  // ---- (c) data + constraint verification at HEAD ---------------------------
  let rowCountFailures = 0;
  for (const [tbl, countAtBaseline] of Object.entries(baselineSnap.rowCounts)) {
    const after = headSnap.rowCounts[tbl];
    // Number(): the postgres adapter returns count(*) as a string.
    const expected = Number(countAtBaseline) + (declaredDeltas[tbl]?.delta ?? 0);
    if (after === undefined) {
      rowCountFailures++;
      fail(`stage c: table ${tbl} disappeared during upgrade`);
    } else if (Number(after) !== expected && seeded[tbl] !== undefined) {
      rowCountFailures++;
      const declared = declaredDeltas[tbl]
        ? ` (${declaredDeltas[tbl].tag} declared +${declaredDeltas[tbl].delta})`
        : "";
      fail(`stage c: seeded table ${tbl} row count changed during upgrade: ${countAtBaseline} -> ${after}${declared}`);
    }
  }
  for (const [tbl, { delta, tag, corroborate }] of Object.entries(declaredDeltas)) {
    const rows = await adapter.query(corroborate);
    const ledger = Number(rows?.[0]?.n ?? -1);
    if (ledger !== delta) {
      rowCountFailures++;
      fail(`stage c: ${tag} ledger reports ${ledger} created ${tbl} row(s), expected exactly ${delta}`);
    }
  }
  if (rowCountFailures === 0) pass("stage c: seeded row counts preserved through the upgrade (declared backfill deltas verified)");
  const readFailures = await verifyFixturesReadable(adapter, fixtures, seeded);
  if (readFailures.length) for (const f of readFailures) fail(`stage c: ${f}`);
  else pass("stage c: every sanitized row is present and readable at HEAD");
  await verifyConstraints(adapter, "stage c");
  checkDownCoverage(args.system);
  if (args.system === "packages-db") checkSchemaDrift();

  // ---- (d) rollback the window through the reviewed down files --------------
  const { entries } = loadJournal(sys.journalDir);
  const windowTags = entries.slice(plan.baseline).map((e) => e.tag);
  let executedDownTags = [];
  if (args.pglite) {
    // Local dry-run: same reviewed down files, generic runner (real-runner
    // parity is exercised in CI where a Postgres server exists).
    const { rolledBack } = await rollbackJournal(adapter, {
      journalDir: sys.journalDir,
      downDir: path.join(sys.journalDir, "down"),
      steps: plan.window,
    });
    executedDownTags = rolledBack;
  } else if (args.system === "packages-db") {
    const tsx = path.join(DB_ROOT, "node_modules", ".bin", "tsx");
    const res = runChild(
      tsx,
      [path.join(DB_ROOT, "src", "migrate-down.ts"), "--steps", String(plan.window), "--yes"],
      { cwd: DB_ROOT, env: { ...process.env, DATABASE_URL: url } }
    );
    process.stdout.write(res.stdout ?? "");
    process.stderr.write(res.stderr ?? "");
    if (res.status !== 0) fail(`stage d: real rollback runner exited ${res.status}`);
    // The runner prints "rolled back <tag>" ONLY after that step's transaction
    // committed — the plan listing alone does not count as exercised.
    executedDownTags = windowTags
      .filter((t) => (res.stdout ?? "").includes(`rolled back ${t}`))
      .reverse();
  } else {
    const { rolledBack } = await rollbackJournal(adapter, {
      journalDir: sys.journalDir,
      downDir: path.join(sys.journalDir, "down"),
      steps: plan.window,
    });
    executedDownTags = rolledBack;
  }
  // Every down migration in the window must have ACTUALLY executed.
  const expectedReverse = [...windowTags].reverse();
  const unexercised = expectedReverse.filter((t) => !executedDownTags.includes(t));
  if (unexercised.length) {
    for (const t of unexercised) fail(`stage d: down migration for ${t} was NOT exercised`);
  } else {
    pass(`stage d: all ${expectedReverse.length} window down migrations executed (${expectedReverse.join(", ")})`);
  }
  const bk2 = await bookkeepingCount(adapter);
  if (bk2 !== plan.baseline) fail(`stage d: bookkeeping has ${bk2} rows after rollback, expected ${plan.baseline}`);

  // ---- (e) restored schema == baseline schema; data survived ----------------
  const restoredSnap = await snapshotSchema(adapter);
  const diff = diffSnapshots("baseline", baselineSnap, "rolled-back", restoredSnap);
  if (diff.length) fail(`stage e: rolled-back schema differs from baseline (${diff.length} differences)`);
  else pass("stage e: rolled-back schema is identical to the baseline schema (catalog diff)");
  if (baselineDump !== null) {
    const restoredDump = pgDumpSchema(url);
    if (restoredDump !== baselineDump) {
      const d = firstDumpDifference(baselineDump, restoredDump);
      fail(
        `stage e: pg_dump --schema-only differs from baseline at line ${d?.line}:\n${d?.excerpt ?? ""}`
      );
    } else pass("stage e: pg_dump --schema-only matches the baseline dump exactly (normalized)");
  }
  for (const [tbl, countAtBaseline] of Object.entries(baselineSnap.rowCounts)) {
    const after = restoredSnap.rowCounts[tbl];
    if (after !== countAtBaseline) {
      fail(`stage e: row count for ${tbl} changed across rollback: ${countAtBaseline} -> ${after ?? "n/a"}`);
    }
  }
  const readAfterRollback = await verifyFixturesReadable(adapter, fixtures, seeded);
  if (readAfterRollback.length) for (const f of readAfterRollback) fail(`stage e: ${f}`);
  else pass("stage e: sanitized data survived the rollback and is readable");

  // ---- (f) upgrade again (down -> up is repeatable) --------------------------
  if (args.pglite) {
    await applyJournalRange(adapter, sys.journalDir, plan.baseline, plan.total);
  } else {
    await migrateWithDrizzle(url, sys.journalDir);
  }
  const bk3 = await bookkeepingCount(adapter);
  if (bk3 !== plan.total) fail(`stage f: bookkeeping has ${bk3} rows after re-upgrade, expected ${plan.total}`);
  const headSnap2 = await snapshotSchema(adapter);
  const diff2 = diffSnapshots("post-upgrade", headSnap, "post-re-upgrade", headSnap2);
  if (diff2.length) fail(`stage f: re-upgraded schema differs from the first upgrade (${diff2.length} differences)`);
  else pass("stage f: down -> up is repeatable (re-upgraded schema identical)");
  const readAtHead2 = await verifyFixturesReadable(adapter, fixtures, seeded);
  if (readAtHead2.length) for (const f of readAtHead2) fail(`stage f: ${f}`);
  else pass("stage f: sanitized data intact after upgrade-again");
  await verifyConstraints(adapter, "stage f");

  await adapter.close();

  if (reportPath) {
    fs.mkdirSync(path.dirname(path.resolve(reportPath)), { recursive: true });
    fs.writeFileSync(
      reportPath,
      JSON.stringify(
        {
          system: args.system,
          mode: args.pglite ? "pglite" : "postgres",
          generatedAt: new Date().toISOString(),
          totalMigrations: plan.total,
          baseline: plan.baseline,
          rollbackWindow: plan.window,
          newMigrations: plan.newTags,
          exercisedDownMigrations: executedDownTags,
          seededRows: seeded,
          skippedFixtureTables: skipped,
          failures,
          result: failures.length ? "FAIL" : "PASS",
        },
        null,
        2
      )
    );
    log(`report written to ${reportPath}`);
  }

  if (failures.length) {
    console.error(`\n[cycle] RESULT: FAIL — ${failures.length} problem(s):`);
    for (const f of failures) console.error(`  ✖ ${f}`);
    process.exit(1);
  }
  console.log(
    `\n[cycle] RESULT: PASS — ${args.system}: baseline(${plan.baseline}) + sanitized seed → HEAD → ` +
      `rollback(${plan.window}) → baseline-verified → HEAD again. All gates green.`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error("[cycle] fatal:", err);
    process.exit(1);
  });
}
