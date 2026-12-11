#!/usr/bin/env node
/**
 * make-sanitized-snapshot.mjs — build a production-SHAPED, fully synthetic
 * database at the PREVIOUS release point of a migration chain.
 *
 * What it does:
 *   1. Resolves the baseline dynamically: all journaled migrations except the
 *      newest N, where N = forward .sql files ADDED relative to origin/main
 *      (BASELINE_REF / --base-ref override; --baseline <n> pins it exactly).
 *      A minimum rollback window (default 3, --min-window) is always kept so
 *      the cycle exercises real steps even when a PR adds no migrations.
 *   2. Applies the chain up to that baseline (real drizzle migrator against
 *      Postgres; file-exec applier with drizzle-compatible bookkeeping in
 *      --pglite local mode).
 *   3. Loads the sanitized seed (scripts/fixtures/sanitized-seed.mjs):
 *      deterministic, multi-tenant, FK-correct, ZERO real PII.
 *
 * Usage (throwaway databases only — the name guard refuses anything else):
 *   DATABASE_URL=postgres://…/aivo_mig_cycle node scripts/make-sanitized-snapshot.mjs
 *   node scripts/make-sanitized-snapshot.mjs --pglite          # local, in-process
 *   … [--system packages-db|web] [--baseline auto|N] [--min-window N] [--base-ref REF]
 *
 * Prints a JSON summary on stdout (baseline, window, seeded row counts) and
 * is also imported by verify-migration-cycle.mjs.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DB_ROOT,
  REPO_ROOT,
  applyJournalRange,
  assertThrowawayDbName,
  createAdapter,
  dbNameOf,
  loadJournal,
  migrateWithDrizzle,
  recreateDatabase,
  resolveBaseline,
  seedFixtures,
  truncatedJournalFolder,
  withDb,
} from "./lib/cycle-lib.mjs";
import {
  buildSanitizedFixtures,
  buildWebSanitizedFixtures,
} from "./fixtures/sanitized-seed.mjs";

export const SYSTEMS = {
  "packages-db": {
    journalDir: path.join(DB_ROOT, "drizzle"),
    gitDir: "packages/db/drizzle",
    fixtures: buildSanitizedFixtures,
  },
  web: {
    journalDir: path.join(REPO_ROOT, "apps", "web", "src", "server", "db", "migrations"),
    gitDir: "apps/web/src/server/db/migrations",
    fixtures: buildWebSanitizedFixtures,
  },
};

export function parseSnapshotArgs(argv) {
  const args = {
    system: "packages-db",
    baseline: "auto",
    minWindow: 3,
    pglite: false,
    baseRef: null,
    recreate: true,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--system") args.system = argv[++i];
    else if (a === "--baseline") args.baseline = argv[++i];
    else if (a === "--min-window") args.minWindow = Number(argv[++i]);
    else if (a === "--base-ref") args.baseRef = argv[++i];
    else if (a === "--pglite") args.pglite = true;
    else if (a === "--no-recreate") args.recreate = false;
  }
  if (!SYSTEMS[args.system]) {
    throw new Error(`--system must be one of: ${Object.keys(SYSTEMS).join(", ")}`);
  }
  return args;
}

/**
 * Build the baseline snapshot. Returns
 *   { adapter, plan: {total,newTags,windowTags,window,baseline}, seeded, skipped }
 * The caller owns adapter.close().
 */
export async function buildSanitizedSnapshot(args) {
  const sys = SYSTEMS[args.system];
  const { entries } = loadJournal(sys.journalDir);
  const plan = resolveBaseline({
    tags: entries.map((e) => e.tag),
    dirForGit: sys.gitDir,
    explicit: args.baseline,
    baseRef: args.baseRef,
    minWindow: args.minWindow,
  });

  let adapter;
  if (args.pglite) {
    adapter = await createAdapter({ pglite: true });
    await applyJournalRange(adapter, sys.journalDir, 0, plan.baseline);
  } else {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is required (or pass --pglite for a local run)");
    const name = dbNameOf(url);
    assertThrowawayDbName(name);
    if (args.recreate) await recreateDatabase(withDb(url, "postgres"), name);
    const folder = truncatedJournalFolder(sys.journalDir, plan.baseline);
    await migrateWithDrizzle(url, folder, args.system);
    adapter = await createAdapter({ url });
  }

  const { seeded, skipped } = await seedFixtures(adapter, sys.fixtures());
  return { adapter, plan, seeded, skipped };
}

async function main() {
  const args = parseSnapshotArgs(process.argv.slice(2));
  const { adapter, plan, seeded, skipped } = await buildSanitizedSnapshot(args);
  await adapter.close();
  const summary = {
    system: args.system,
    mode: args.pglite ? "pglite" : "postgres",
    totalMigrations: plan.total,
    baseline: plan.baseline,
    rollbackWindow: plan.window,
    newMigrations: plan.newTags,
    windowMigrations: plan.windowTags,
    seededRows: seeded,
    skippedTables: skipped,
  };
  console.log(JSON.stringify(summary, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error("[make-sanitized-snapshot] FAIL:", err.message);
    process.exit(1);
  });
}
