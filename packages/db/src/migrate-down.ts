/**
 * CLI entrypoint for `pnpm --filter @aivo/db run db:migrate:down [-- --steps N]`.
 *
 * Rolls back the most recent N applied Drizzle migrations (default 1) by
 * applying `drizzle/down/<tag>.down.sql` files in reverse journal order —
 * one transaction per step — and deleting the corresponding
 * `drizzle.__drizzle_migrations` bookkeeping rows so a subsequent
 * `db:migrate` re-applies the rolled-back migrations cleanly.
 *
 * Fail-closed guarantees:
 *   - refuses to run without DATABASE_URL;
 *   - refuses when a down file is missing for ANY step in range;
 *   - refuses when the requested depth would leave the journal in a state the
 *     drizzle migrator cannot cleanly re-apply (the migrator only applies
 *     entries with `when` > max(created_at) of the remaining rows; the journal
 *     contains one historical `when` inversion at 0062_backfill_pgtable_drift,
 *     which makes certain depths unsafe — the runner computes and reports the
 *     nearest safe depths instead of proceeding);
 *   - takes the same cluster-wide advisory lock as migration-preflight.sh
 *     (key 4242042042 by default) so it can never race a forward migration;
 *   - statement_timeout / lock_timeout inside every step transaction;
 *   - a failing statement aborts THAT step's transaction: the database is left
 *     at the boundary of the last fully rolled-back migration, bookkeeping
 *     consistent;
 *   - in production (MIGRATE_ENV=production or NODE_ENV=production) it
 *     additionally requires ROLLBACK_APPROVED=1.
 *
 * Destructive-rollback exports: `drizzle/down/destructive-exports.json`
 * maps journal tags to the row selections their down migration destroys
 * (dropped tables, deleted rows, nulled columns). Before applying ANY step,
 * every listed selection for the whole rollback range is exported to JSONL
 * under `.rollback-exports/<timestamp>/` (override dir with
 * ROLLBACK_EXPORT_DIR) — and an export failure aborts the rollback, so a
 * rollback is lossless-by-default instead of depending on an operator
 * remembering to dump tables first. `--skip-export` /
 * ROLLBACK_SKIP_EXPORT=1 opts out explicitly.
 *
 * Flags / env:
 *   --steps N | ROLLBACK_STEPS=N   number of migrations to roll back (default 1)
 *   --dry-run                      print the plan, apply nothing
 *   --yes                          skip the interactive confirmation (CI)
 *   --skip-export                  skip the destructive-rollback exports
 *   ROLLBACK_EXPORT_DIR            where export JSONL files land
 *   ADVISORY_LOCK_KEY              advisory lock key (default 4242042042)
 *   STATEMENT_TIMEOUT_MS           per-statement timeout (default 300000)
 *   LOCK_TIMEOUT_MS                lock acquisition timeout (default 15000)
 */
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import postgres from "postgres";

interface JournalEntry {
  /** position in journal.entries — the ORDER DRIZZLE APPLIES IN. The journal's
   * `idx` FIELD is not trustworthy: the live journal contains stale/duplicate
   * idx values (0093/0094 carry idx 73/74 at positions 96/97), and the drizzle
   * migrator itself iterates entries in array order, ignoring `idx`. */
  pos: number;
  idx: number;
  when: number;
  tag: string;
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DRIZZLE_DIR = path.resolve(HERE, "..", "drizzle");
const DOWN_DIR = path.join(DRIZZLE_DIR, "down");

function parseArgs(): { steps: number; dryRun: boolean; yes: boolean; skipExport: boolean } {
  const argv = process.argv.slice(2);
  let steps = Number(process.env.ROLLBACK_STEPS ?? 1);
  let dryRun = false;
  let yes = false;
  let skipExport = process.env.ROLLBACK_SKIP_EXPORT === "1";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--steps") steps = Number(argv[++i]);
    else if (argv[i].startsWith("--steps=")) steps = Number(argv[i].slice(8));
    else if (argv[i] === "--dry-run") dryRun = true;
    else if (argv[i] === "--yes" || argv[i] === "-y") yes = true;
    else if (argv[i] === "--skip-export") skipExport = true;
  }
  if (!Number.isInteger(steps) || steps < 1) {
    throw new Error(`--steps must be a positive integer (got ${steps})`);
  }
  return { steps, dryRun, yes, skipExport };
}

// ---------------------------------------------------------------------------
// Destructive-rollback exports
// ---------------------------------------------------------------------------

interface ExportSpec {
  table: string;
  columns?: string[];
  where?: string;
}

const SQL_IDENT = /^[a-z_][a-z0-9_]*$/;

function loadDestructiveExportManifest(): Record<string, ExportSpec[]> {
  const manifestPath = path.join(DOWN_DIR, "destructive-exports.json");
  if (!fs.existsSync(manifestPath)) return {};
  const raw = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as Record<string, unknown>;
  const out: Record<string, ExportSpec[]> = {};
  for (const [tag, specs] of Object.entries(raw)) {
    if (tag.startsWith("$") || !Array.isArray(specs)) continue;
    out[tag] = specs as ExportSpec[];
  }
  return out;
}

/**
 * Export every destructive selection for the rollback range to JSONL files,
 * BEFORE any step applies (step 1's transaction could destroy rows step 2's
 * entry exports). The manifest is repo-controlled and its `where` clauses
 * are trusted SQL by design (they need subqueries); table/column
 * identifiers are validated fail-closed, and `where` is refused if it
 * carries statement separators or comment tokens so a malformed manifest
 * cannot chain statements. A manifest table that does not exist in the
 * database is an ERROR (the rollback-range migrations are applied, so
 * their tables must exist — a miss means the manifest is out of date and
 * the safety copy would silently not happen). Throws on any failure — the
 * caller aborts the rollback.
 */
async function exportDestructiveRows(
  sql: ReturnType<typeof postgres>,
  toRollBack: { tag: string }[],
  manifest: Record<string, ExportSpec[]>
): Promise<void> {
  const planned = toRollBack.filter((e) => (manifest[e.tag] ?? []).length > 0);
  if (planned.length === 0) return;

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const exportDir =
    process.env.ROLLBACK_EXPORT_DIR ?? path.resolve(HERE, "..", ".rollback-exports", stamp);
  fs.mkdirSync(exportDir, { recursive: true });

  for (const e of planned) {
    for (const spec of manifest[e.tag]) {
      if (!SQL_IDENT.test(spec.table)) {
        throw new Error(`destructive-exports.json: invalid table identifier ${spec.table}`);
      }
      for (const col of spec.columns ?? []) {
        if (!SQL_IDENT.test(col)) {
          throw new Error(`destructive-exports.json: invalid column identifier ${col}`);
        }
      }
      if (spec.where && /;|--|\/\*/.test(spec.where)) {
        throw new Error(
          `destructive-exports.json: where clause for ${spec.table} contains a statement separator or comment token`
        );
      }
      const [{ exists }] = await sql<{ exists: boolean }[]>`
        SELECT to_regclass(${spec.table}) IS NOT NULL AS exists`;
      const file = path.join(exportDir, `${e.tag}__${spec.table}.jsonl`);
      if (!exists) {
        // Fail CLOSED: the migrations being rolled back are applied, so
        // every manifest table must exist. A miss means a typo or a
        // renamed table — proceeding would silently skip the safety copy.
        throw new Error(
          `destructive-exports.json names table ${spec.table} for ${e.tag}, but it does not exist in this database — fix the manifest (or pass --skip-export to explicitly forgo the safety copy)`
        );
      }
      const cols = spec.columns?.length ? spec.columns.join(", ") : "*";
      const query = `SELECT row_to_json(t)::text AS r FROM (SELECT ${cols} FROM ${spec.table}${
        spec.where ? ` WHERE ${spec.where}` : ""
      }) t`;
      const rows = (await sql.unsafe(query)) as unknown as { r: string }[];
      fs.writeFileSync(file, rows.map((row) => row.r + "\n").join(""), "utf8");
      console.log(
        `[db:migrate:down] export: ${rows.length} row(s) of ${spec.table} → ${path.relative(
          process.cwd(),
          file
        )}`
      );
    }
  }
  console.log(`[db:migrate:down] destructive-rollback exports written to ${exportDir}`);
}

/**
 * Split a .down.sql file into individually executable statements
 * (dollar-quote / quote / comment aware) for precise error reporting.
 */
export function splitSqlStatements(sqlText: string): string[] {
  const out: string[] = [];
  let cur = "";
  let i = 0;
  const n = sqlText.length;
  type State = null | "sq" | "dq" | "line" | "block" | { dollar: string };
  let state: State = null;
  while (i < n) {
    const ch = sqlText[i];
    const two = sqlText.slice(i, i + 2);
    if (state === null) {
      if (ch === "'") state = "sq";
      else if (ch === '"') state = "dq";
      else if (two === "--") state = "line";
      else if (two === "/*") state = "block";
      else if (ch === "$") {
        const m = /^\$[A-Za-z_0-9]*\$/.exec(sqlText.slice(i));
        if (m) {
          state = { dollar: m[0] };
          cur += m[0];
          i += m[0].length;
          continue;
        }
      } else if (ch === ";") {
        out.push(cur);
        cur = "";
        i++;
        continue;
      }
    } else if (state === "sq") {
      if (ch === "'" && sqlText[i + 1] === "'") {
        cur += "''";
        i += 2;
        continue;
      }
      if (ch === "'") state = null;
    } else if (state === "dq") {
      if (ch === '"') state = null;
    } else if (state === "line") {
      if (ch === "\n") state = null;
    } else if (state === "block") {
      if (two === "*/") {
        cur += two;
        i += 2;
        state = null;
        continue;
      }
    } else if (typeof state === "object" && state.dollar) {
      if (sqlText.startsWith(state.dollar, i)) {
        cur += state.dollar;
        i += state.dollar.length;
        state = null;
        continue;
      }
    }
    cur += ch;
    i++;
  }
  out.push(cur);
  // keep only statements with actual SQL (not pure comments/whitespace)
  return out
    .map((s) => s.trim())
    .filter((s) =>
      s
        .replace(/--[^\n]*/g, "")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .trim()
        .length > 0
    );
}

async function main(): Promise<void> {
  const { steps, dryRun, yes, skipExport } = parseArgs();
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("[db:migrate:down] DATABASE_URL is not set; refusing to run.");
    process.exit(1);
  }
  const env = process.env.MIGRATE_ENV ?? process.env.NODE_ENV ?? "";
  if (env === "production" && process.env.ROLLBACK_APPROVED !== "1") {
    console.error(
      "[db:migrate:down] production rollback requires ROLLBACK_APPROVED=1 (run through scripts/migrations/migration-preflight.sh --action rollback)."
    );
    process.exit(1);
  }

  const journal = JSON.parse(
    fs.readFileSync(path.join(DRIZZLE_DIR, "meta", "_journal.json"), "utf8")
  ) as { entries: Omit<JournalEntry, "pos">[] };
  const entries: JournalEntry[] = journal.entries.map((e, pos) => ({ ...e, pos }));

  const lockKey = String(BigInt(process.env.ADVISORY_LOCK_KEY ?? "4242042042"));
  const stmtTimeoutMs = Number(process.env.STATEMENT_TIMEOUT_MS ?? 300_000);
  const lockTimeoutMs = Number(process.env.LOCK_TIMEOUT_MS ?? 15_000);

  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    // ------------------------------------------------------------------ state
    const tableExists = await sql`
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'drizzle' AND table_name = '__drizzle_migrations'`;
    if (tableExists.length === 0) {
      console.error(
        "[db:migrate:down] drizzle.__drizzle_migrations does not exist — nothing to roll back."
      );
      process.exit(1);
    }
    const rows = await sql<{ id: number; hash: string; created_at: string }[]>`
      SELECT id, hash, created_at FROM drizzle.__drizzle_migrations ORDER BY created_at ASC`;

    // Map bookkeeping rows onto journal entries by created_at == when.
    const byWhen = new Map(entries.map((e) => [String(e.when), e] as const));
    const applied: (JournalEntry & { rowId: number; hash: string })[] = [];
    for (const r of rows) {
      const e = byWhen.get(String(r.created_at));
      if (!e) {
        console.error(
          `[db:migrate:down] bookkeeping row id=${r.id} created_at=${r.created_at} does not match any journal entry — refusing to guess. Reconcile drizzle.__drizzle_migrations manually.`
        );
        process.exit(1);
      }
      applied.push({ ...e, rowId: r.id, hash: r.hash });
    }
    applied.sort((a, b) => a.pos - b.pos); // drizzle apply order = journal array order

    if (applied.length === 0) {
      console.log("[db:migrate:down] no applied migrations recorded — nothing to roll back.");
      return;
    }
    if (steps > applied.length) {
      console.error(
        `[db:migrate:down] requested ${steps} step(s) but only ${applied.length} migrations are applied — refusing.`
      );
      process.exit(1);
    }

    const toRollBack = applied.slice(applied.length - steps).reverse(); // newest first
    const remaining = applied.slice(0, applied.length - steps);

    // -------------------------------------------------- fail-closed checks
    // 1. every step must have a down file
    const missing = toRollBack.filter(
      (e) => !fs.existsSync(path.join(DOWN_DIR, `${e.tag}.down.sql`))
    );
    if (missing.length) {
      console.error(
        `[db:migrate:down] missing down file(s) for ${missing.length} step(s) in range — refusing to roll back ANY step:`
      );
      for (const m of missing) console.error(`  - drizzle/down/${m.tag}.down.sql`);
      process.exit(1);
    }
    // 2. re-apply safety: drizzle re-applies entries with when > max(created_at
    //    of remaining rows). Every rolled-back entry must satisfy that.
    const maxRemaining = remaining.length
      ? Math.max(...remaining.map((e) => e.when))
      : -Infinity;
    const unsafe = toRollBack.filter((e) => e.when <= maxRemaining);
    if (unsafe.length) {
      const safeDepths: number[] = [];
      for (let k = 1; k <= applied.length; k++) {
        const rb = applied.slice(applied.length - k);
        const rem = applied.slice(0, applied.length - k);
        const mx = rem.length ? Math.max(...rem.map((e) => e.when)) : -Infinity;
        if (rb.every((e) => e.when > mx)) safeDepths.push(k);
      }
      console.error(
        `[db:migrate:down] depth ${steps} is NOT cleanly re-appliable: the journal 'when' inversion means db:migrate would skip ${unsafe
          .map((e) => e.tag)
          .join(", ")} on re-apply.`
      );
      console.error(
        `[db:migrate:down] nearest safe depths: ${safeDepths
          .filter((k) => Math.abs(k - steps) <= 20)
          .join(", ")} (all safe depths computed from the live journal). Refusing.`
      );
      process.exit(1);
    }
    // 3. warn (not fail) if file hash drifted since apply
    for (const e of toRollBack) {
      const fwd = path.join(DRIZZLE_DIR, `${e.tag}.sql`);
      if (fs.existsSync(fwd)) {
        const h = crypto.createHash("sha256").update(fs.readFileSync(fwd, "utf8")).digest("hex");
        if (h !== e.hash) {
          console.warn(
            `[db:migrate:down] WARNING: ${e.tag}.sql content hash differs from the applied hash — the forward file changed after it was applied.`
          );
        }
      }
    }

    console.log(`[db:migrate:down] plan (${steps} step(s), newest first):`);
    for (const e of toRollBack) console.log(`  - ${e.pos.toString().padStart(3)} ${e.tag}`);
    console.log(
      `[db:migrate:down] database will be left at: ${
        remaining.length ? remaining[remaining.length - 1].tag : "(empty — before all migrations)"
      }`
    );
    const exportManifest = skipExport ? {} : loadDestructiveExportManifest();
    const exportPlanned = toRollBack.filter((e) => (exportManifest[e.tag] ?? []).length > 0);
    for (const e of exportPlanned) {
      console.log(
        `[db:migrate:down] ${e.tag} destroys data — will export: ${exportManifest[e.tag]
          .map((s) => s.table)
          .join(", ")}`
      );
    }
    if (skipExport) {
      console.log("[db:migrate:down] destructive-rollback exports SKIPPED by explicit request.");
    }
    if (dryRun) {
      console.log("[db:migrate:down] --dry-run: nothing applied, nothing exported.");
      return;
    }
    if (!yes && process.stdout.isTTY && process.stdin.isTTY) {
      process.stdout.write("Proceed? Type 'rollback' to continue: ");
      const answer: string = await new Promise((resolve) => {
        process.stdin.resume();
        process.stdin.once("data", (d) => resolve(String(d).trim()));
      });
      process.stdin.pause();
      if (answer !== "rollback") {
        console.error("[db:migrate:down] aborted by operator.");
        process.exit(1);
      }
    }

    // -------------------------------------------------------- advisory lock
    const [{ locked }] = await sql<{ locked: boolean }[]>`
      SELECT pg_try_advisory_lock(${lockKey}::bigint) AS locked`;
    if (!locked) {
      console.error(
        `[db:migrate:down] another migration runner holds advisory lock ${lockKey} — refusing to run concurrently.`
      );
      process.exit(1);
    }

    try {
      // ------------------------------------- destructive exports (all steps
      // up front: step 1's transaction could destroy rows step 2 exports)
      if (exportPlanned.length > 0) {
        try {
          await exportDestructiveRows(sql, toRollBack, exportManifest);
        } catch (err) {
          console.error(
            `[db:migrate:down] destructive-rollback export FAILED — refusing to roll back (re-run with --skip-export to proceed without the safety copy): ${
              (err as Error).message
            }`
          );
          process.exit(1);
        }
      }

      // ------------------------------------------------- one txn per step
      for (const e of toRollBack) {
        const downPath = path.join(DOWN_DIR, `${e.tag}.down.sql`);
        const downSql = fs.readFileSync(downPath, "utf8");
        const stmts = splitSqlStatements(downSql);
        const t0 = Date.now();
        await (sql.begin(async (tx) => {
          await tx.unsafe(`SET LOCAL statement_timeout = '${stmtTimeoutMs}ms'`);
          await tx.unsafe(`SET LOCAL lock_timeout = '${lockTimeoutMs}ms'`);
          for (let si = 0; si < stmts.length; si++) {
            try {
              await tx.unsafe(stmts[si]);
            } catch (err) {
              throw new Error(
                `step ${e.tag}, statement ${si + 1}/${stmts.length} failed: ${
                  (err as Error).message
                }\n--- statement ---\n${stmts[si]}`
              );
            }
          }
          const deleted = await tx`
            DELETE FROM drizzle.__drizzle_migrations WHERE created_at = ${e.when} RETURNING id`;
          if (deleted.length !== 1) {
            throw new Error(
              `bookkeeping delete for ${e.tag} (created_at=${e.when}) affected ${deleted.length} rows (expected 1) — aborting this step`
            );
          }
        }) as unknown as Promise<void>);
        console.log(
          `[db:migrate:down] rolled back ${e.tag} (${stmts.length} statements, ${Date.now() - t0}ms)`
        );
      }
      console.log(
        `[db:migrate:down] done — ${steps} migration(s) rolled back. Run db:migrate to re-apply.`
      );
    } finally {
      await sql`SELECT pg_advisory_unlock(${lockKey}::bigint)`;
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error("[db:migrate:down] failed:", err);
  process.exit(1);
});
