#!/usr/bin/env node
/**
 * run-journal-down.mjs — generic, fail-closed rollback runner for ANY drizzle
 * journal + reviewed down files. The apps/web journal (a SECOND migration
 * system, separate database) has no bespoke runner like packages/db's
 * src/migrate-down.ts — this fills that gap and is what the blocking
 * migration-cycle CI job uses to roll the web journal back.
 *
 * Semantics (mirrors packages/db/src/migrate-down.ts):
 *   - rolls back the last N applied entries in REVERSE JOURNAL ORDER by
 *     applying <down-dir>/<tag>.down.sql, ONE TRANSACTION PER STEP;
 *   - deletes the matching drizzle.__drizzle_migrations bookkeeping row
 *     (matched by created_at == journal `when`) so the drizzle migrator
 *     re-applies the rolled-back entries cleanly;
 *   - REFUSES to start when a down file is missing/empty for ANY step in
 *     range, when the bookkeeping row count doesn't line up with the journal,
 *     or when a bookkeeping row for a step is absent. A failing statement
 *     aborts that step's transaction; earlier completed steps stay applied.
 *
 * Usage:
 *   DATABASE_URL=postgres://…  node run-journal-down.mjs \
 *     --journal-dir apps/web/src/server/db/migrations [--down-dir <dir>] \
 *     --steps N [--dry-run]
 *
 * Also importable: rollbackJournal(adapter, { journalDir, downDir, steps }).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createAdapter, loadJournal } from "./lib/cycle-lib.mjs";

/**
 * Roll back the last `steps` journal entries via reviewed down files.
 * Returns { rolledBack: [tags in execution order] }.
 */
export async function rollbackJournal(adapter, { journalDir, downDir, steps, dryRun = false }) {
  downDir = downDir ?? path.join(journalDir, "down");
  const { entries } = loadJournal(journalDir);
  if (!Number.isInteger(steps) || steps < 1) {
    throw new Error(`steps must be a positive integer (got ${steps})`);
  }

  const bkExists = await adapter.query(`
    SELECT count(*)::int AS c FROM information_schema.tables
    WHERE table_schema='drizzle' AND table_name='__drizzle_migrations'`);
  if (Number(bkExists[0].c) === 0) {
    throw new Error("no drizzle.__drizzle_migrations bookkeeping table — nothing to roll back");
  }
  const bkRows = await adapter.query(
    `SELECT created_at FROM "drizzle"."__drizzle_migrations" ORDER BY created_at ASC, id ASC`
  );
  const appliedCount = bkRows.length;
  if (appliedCount > entries.length) {
    throw new Error(
      `bookkeeping has ${appliedCount} rows but the journal only has ${entries.length} entries — ` +
        `refusing (database is ahead of this checkout)`
    );
  }
  if (steps > appliedCount) {
    throw new Error(`cannot roll back ${steps} steps: only ${appliedCount} applied`);
  }

  // The last `appliedCount` bookkeeping rows must correspond to the first
  // `appliedCount` journal entries (drizzle applies in array order).
  const applied = entries.slice(0, appliedCount);
  const targets = applied.slice(appliedCount - steps).reverse(); // newest first

  // Fail closed BEFORE touching anything: every down file must exist and the
  // bookkeeping row for every step must be present.
  const missing = [];
  for (const e of targets) {
    const p = path.join(downDir, `${e.tag}.down.sql`);
    if (!fs.existsSync(p) || !fs.readFileSync(p, "utf8").trim()) {
      missing.push(path.basename(p));
    }
  }
  if (missing.length) {
    throw new Error(
      `refusing to roll back — ${missing.length} step(s) lack a reviewed down file: ${missing.join(", ")}`
    );
  }
  for (const e of targets) {
    const r = await adapter.query(
      `SELECT count(*)::int AS c FROM "drizzle"."__drizzle_migrations" WHERE created_at = ${e.when}`
    );
    if (Number(r[0].c) !== 1) {
      throw new Error(
        `bookkeeping row for ${e.tag} (created_at=${e.when}) not found uniquely (count=${r[0].c}) — ` +
          `journal/database mismatch, refusing`
      );
    }
  }

  const rolledBack = [];
  for (const e of targets) {
    const p = path.join(downDir, `${e.tag}.down.sql`);
    const sqlText = fs.readFileSync(p, "utf8");
    if (dryRun) {
      console.log(`[journal-down] DRY-RUN would roll back ${e.tag} (${path.basename(p)})`);
      continue;
    }
    try {
      await adapter.execTx(
        `${sqlText}\n;DELETE FROM "drizzle"."__drizzle_migrations" WHERE created_at = ${e.when};`
      );
    } catch (err) {
      throw new Error(`down migration ${e.tag} failed: ${err.message}`, { cause: err });
    }
    rolledBack.push(e.tag);
    console.log(`[journal-down] rolled back ${e.tag}`);
  }
  return { rolledBack };
}

async function main() {
  const argv = process.argv.slice(2);
  const args = { steps: 1, dryRun: false, journalDir: null, downDir: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--journal-dir") args.journalDir = path.resolve(argv[++i]);
    else if (argv[i] === "--down-dir") args.downDir = path.resolve(argv[++i]);
    else if (argv[i] === "--steps") args.steps = Number(argv[++i]);
    else if (argv[i] === "--dry-run") args.dryRun = true;
  }
  if (!args.journalDir) {
    console.error("[journal-down] --journal-dir is required");
    process.exit(1);
  }
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("[journal-down] DATABASE_URL is not set; refusing to run.");
    process.exit(1);
  }
  const adapter = await createAdapter({ url });
  try {
    const { rolledBack } = await rollbackJournal(adapter, args);
    console.log(
      `[journal-down] done — rolled back ${rolledBack.length} step(s): ${rolledBack.join(", ")}`
    );
  } finally {
    await adapter.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error("[journal-down] FAIL:", err.message);
    process.exit(1);
  });
}
