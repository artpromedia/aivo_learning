/**
 * cycle-lib.mjs — shared machinery for the blocking `migration-cycle` CI job.
 *
 * Driver-agnostic helpers used by:
 *   - make-sanitized-snapshot.mjs      (baseline DB + sanitized production-shaped seed)
 *   - verify-migration-cycle.mjs       (upgrade → verify → rollback → verify → upgrade-again)
 *   - verify-sql-migrations-cycle.mjs  (plain numbered-SQL chains: services/*, packages/db/migrations)
 *   - run-journal-down.mjs             (generic drizzle-journal rollback runner, e.g. apps/web)
 *
 * Two adapters over the same interface:
 *   - postgres  (CI: a real Postgres 16 service container, via the `postgres` driver)
 *   - pglite    (local: @electric-sql/pglite resolved from apps/web — full local dry-runs
 *                without a Postgres server; CI always uses real Postgres)
 *
 * Everything here is deliberately dependency-light so it can run from any cwd
 * with only the workspace install present.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DB_ROOT = path.resolve(HERE, "..", "..");
export const REPO_ROOT = path.resolve(DB_ROOT, "..", "..");

// ---------------------------------------------------------------------------
// Adapters
// ---------------------------------------------------------------------------

/**
 * Create a database adapter.
 *   createAdapter({ url })            → real Postgres via the `postgres` driver
 *   createAdapter({ pglite: true })   → in-process PGlite (fresh, in-memory)
 *
 * Interface:
 *   kind        'postgres' | 'pglite'
 *   query(text) → rows (single statement)
 *   exec(text)  → void  (multi-statement script)
 *   execTx(text)→ void  (multi-statement script inside ONE transaction)
 *   close()
 */
export async function createAdapter(opts) {
  if (opts.pglite) {
    const req = createRequire(path.join(REPO_ROOT, "apps", "web", "package.json"));
    const modPath = req.resolve("@electric-sql/pglite");
    const { PGlite } = await import(pathToFileURL(modPath).href);
    const pg = new PGlite(opts.dataDir);
    return {
      kind: "pglite",
      async query(text) {
        const res = await pg.query(text);
        return res.rows;
      },
      async exec(text) {
        await pg.exec(text);
      },
      async execTx(text) {
        await pg.exec("BEGIN");
        try {
          await pg.exec(text);
          await pg.exec("COMMIT");
        } catch (err) {
          await pg.exec("ROLLBACK").catch(() => {});
          throw err;
        }
      },
      async close() {
        await pg.close();
      },
    };
  }
  const req = createRequire(path.join(DB_ROOT, "package.json"));
  const postgres = req("postgres");
  const sql = postgres(opts.url, { max: 1, onnotice: () => {}, prepare: false });
  return {
    kind: "postgres",
    url: opts.url,
    async query(text) {
      return await sql.unsafe(text);
    },
    async exec(text) {
      await sql.unsafe(text);
    },
    async execTx(text) {
      await sql.begin(async (tx) => {
        await tx.unsafe(text);
      });
    },
    async close() {
      await sql.end({ timeout: 5 });
    },
  };
}

/** Parse the database name out of a URL. */
export function dbNameOf(url) {
  return new URL(url).pathname.replace(/^\//, "");
}

/** Same URL pointed at another database. */
export function withDb(url, name) {
  const parsed = new URL(url);
  parsed.pathname = `/${name}`;
  return parsed.toString();
}

/** Fail-closed guard: cycle scripts only ever touch throwaway databases. */
export function assertThrowawayDbName(name) {
  if (!/mig_cycle|mig_verify|throwaway|_test_|_ci\b|_ci_/.test(name)) {
    throw new Error(
      `refusing to run against database '${name}' — the migration cycle only runs on ` +
        `throwaway databases (name must contain mig_cycle/mig_verify/throwaway/_test_/_ci).`
    );
  }
}

/** (Re)create a throwaway database (postgres adapter only). */
export async function recreateDatabase(adminUrl, name) {
  assertThrowawayDbName(name);
  const admin = await createAdapter({ url: adminUrl });
  try {
    await admin.exec(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await admin.exec(`CREATE DATABASE "${name}"`);
  } finally {
    await admin.close();
  }
}

// ---------------------------------------------------------------------------
// Drizzle journals
// ---------------------------------------------------------------------------

export function loadJournal(journalDir) {
  const journalPath = path.join(journalDir, "meta", "_journal.json");
  const journal = JSON.parse(fs.readFileSync(journalPath, "utf8"));
  return { journal, entries: journal.entries };
}

/** Materialize a copy of the journal folder truncated to the first n entries. */
export function truncatedJournalFolder(journalDir, n) {
  const { journal, entries } = loadJournal(journalDir);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aivo-mig-baseline-"));
  fs.mkdirSync(path.join(dir, "meta"));
  const truncated = { ...journal, entries: entries.slice(0, n) };
  fs.writeFileSync(path.join(dir, "meta", "_journal.json"), JSON.stringify(truncated, null, 2));
  for (const e of truncated.entries) {
    fs.copyFileSync(path.join(journalDir, `${e.tag}.sql`), path.join(dir, `${e.tag}.sql`));
  }
  return dir;
}

/**
 * Apply journal entries [from, to) with the file-exec applier and write
 * drizzle-compatible bookkeeping rows, so the REAL drizzle migrator (and the
 * real rollback runner) interoperate with databases prepared this way.
 * Used in --pglite local mode; CI uses the real drizzle migrator.
 */
export async function applyJournalRange(adapter, journalDir, from, to) {
  const { entries } = loadJournal(journalDir);
  await adapter.exec(`CREATE SCHEMA IF NOT EXISTS "drizzle"`);
  await adapter.exec(
    `CREATE TABLE IF NOT EXISTS "drizzle"."__drizzle_migrations" (
       id SERIAL PRIMARY KEY, hash text NOT NULL, created_at bigint)`
  );
  for (const e of entries.slice(from, to)) {
    const file = path.join(journalDir, `${e.tag}.sql`);
    const text = fs.readFileSync(file, "utf8");
    try {
      await adapter.execTx(text);
    } catch (err) {
      throw new Error(`forward migration ${e.tag} failed: ${err.message}`, { cause: err });
    }
    const hash = crypto.createHash("sha256").update(text).digest("hex");
    await adapter.exec(
      `INSERT INTO "drizzle"."__drizzle_migrations" (hash, created_at) VALUES ('${hash}', ${e.when})`
    );
  }
}

/** Apply a journal with the REAL drizzle migrator (postgres adapter / CI path). */
export async function migrateWithDrizzle(url, migrationsFolder, system) {
  // Bare dynamic imports resolve from packages/db/node_modules (this file
  // lives inside packages/db) — same resolution as verify-reversibility.mjs.
  const req = createRequire(path.join(DB_ROOT, "package.json"));
  const postgres = req("postgres");
  const { drizzle } = await import("drizzle-orm/postgres-js");
  const { migrate } = await import("drizzle-orm/postgres-js/migrator");
  const client = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const db = drizzle(client);
    if (system === "web") {
      const { migrateWeb } = await import("../../../../apps/web/src/server/db/migrate-web.mjs");
      await migrateWeb(db, migrationsFolder, migrate);
    } else {
      await migrate(db, { migrationsFolder });
    }
  } finally {
    await client.end({ timeout: 5 });
  }
}

/** Count bookkeeping rows (0 when the table does not exist yet). */
export async function bookkeepingCount(adapter) {
  const rows = await adapter.query(
    `SELECT count(*)::int AS c
     FROM information_schema.tables t
     WHERE t.table_schema = 'drizzle' AND t.table_name = '__drizzle_migrations'`
  );
  if (Number(rows[0].c) === 0) return 0;
  const r = await adapter.query(`SELECT count(*)::int AS c FROM "drizzle"."__drizzle_migrations"`);
  return Number(r[0].c);
}

// ---------------------------------------------------------------------------
// Baseline resolution (previous release point)
// ---------------------------------------------------------------------------

/**
 * Resolve the rollback window for a migration chain.
 *
 *   - explicit  : a number passed via --baseline (count of migrations to KEEP)
 *   - git       : new forward .sql files added relative to BASE ref
 *                 (origin/main by default, BASELINE_REF / --base-ref override)
 *   - minWindow : the cycle always exercises at least this many steps, so the
 *                 machinery is proven even on PRs that add no migrations.
 *
 * `tags` is the ordered list of forward migration identifiers (journal tags or
 * sorted file basenames). `newTags` are Git-new; `windowTags` are every tag the
 * cycle will execute, including the minimum window.
 */
export function resolveBaseline({ tags, dirForGit, explicit, baseRef, minWindow = 3 }) {
  const total = tags.length;
  if (explicit != null && explicit !== "auto") {
    const b = Number(explicit);
    if (!Number.isInteger(b) || b < 0 || b > total) {
      throw new Error(`--baseline must be an integer in [0, ${total}] (got ${explicit})`);
    }
    const windowTags = tags.slice(b);
    return { total, newTags: windowTags, windowTags, window: total - b, baseline: b };
  }
  const ref = baseRef || process.env.BASELINE_REF || "origin/main";
  let newFiles = [];
  const res = spawnSync(
    "git",
    ["diff", "--name-only", "--diff-filter=A", `${ref}...HEAD`, "--", dirForGit],
    { cwd: REPO_ROOT, encoding: "utf8" }
  );
  if (res.status === 0) {
    newFiles = res.stdout
      .split("\n")
      .filter((f) => f.endsWith(".sql") && !f.includes("/down/"))
      .map((f) => path.basename(f, ".sql"));
  } else {
    console.warn(
      `[cycle] WARN: git diff against ${ref} failed (${(res.stderr || "").trim() || "no git"}); ` +
        `falling back to the minimum window of ${minWindow}.`
    );
  }
  // Also count UNCOMMITTED new forward files (agents add migrations in the
  // working tree before committing).
  const st = spawnSync("git", ["status", "--porcelain", "--", dirForGit], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
  if (st.status === 0) {
    for (const line of st.stdout.split("\n")) {
      const m = /^\?\?\s+(.+\.sql)$/.exec(line.trim());
      if (m && !m[1].includes("/down/")) newFiles.push(path.basename(m[1], ".sql"));
    }
  }
  const newSet = new Set(newFiles);
  const newTags = tags.filter((t) => newSet.has(t));
  const window = Math.min(total, Math.max(newTags.length, minWindow));
  const baseline = total - window;
  return { total, newTags, windowTags: tags.slice(baseline), window, baseline };
}

// ---------------------------------------------------------------------------
// Schema snapshot + diff (catalog-level; same coverage as verify-reversibility)
// ---------------------------------------------------------------------------

export async function snapshotSchema(adapter, { rowCounts = true } = {}) {
  const q = (text) => adapter.query(text);

  const tables = (
    await q(`SELECT table_name FROM information_schema.tables
             WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name`)
  ).map((r) => r.table_name);

  const columns = await q(`
    SELECT table_name, column_name, data_type, coalesce(character_maximum_length, -1) AS len,
           is_nullable, coalesce(column_default, '') AS column_default,
           coalesce(is_generated, 'NEVER') AS is_generated
    FROM information_schema.columns WHERE table_schema='public'
    ORDER BY table_name, column_name`);

  const indexes = await q(`
    SELECT tablename, indexname, indexdef FROM pg_indexes
    WHERE schemaname='public' ORDER BY tablename, indexname`);

  const constraints = await q(`
    SELECT conrelid::regclass::text AS tbl, conname, pg_get_constraintdef(oid) AS def
    FROM pg_constraint
    WHERE connamespace = 'public'::regnamespace AND conrelid <> 0
    ORDER BY 1, 2`);

  const policies = await q(`
    SELECT tablename, policyname, permissive, coalesce(array_to_string(roles,','),'') AS roles,
           cmd, coalesce(qual,'') AS qual, coalesce(with_check,'') AS with_check
    FROM pg_policies WHERE schemaname='public' ORDER BY tablename, policyname`);

  const rls = await q(`
    SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind IN ('r','p') ORDER BY c.relname`);

  const enums = await q(`
    SELECT t.typname, array_to_string(array_agg(e.enumlabel ORDER BY e.enumsortorder), ',') AS labels
    FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid
    JOIN pg_namespace n ON n.oid=t.typnamespace
    WHERE n.nspname='public' GROUP BY t.typname ORDER BY t.typname`);

  const triggers = await q(`
    SELECT c.relname AS tbl, t.tgname, pg_get_triggerdef(t.oid) AS def
    FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND NOT t.tgisinternal ORDER BY 1,2`);

  const functions = await q(`
    SELECT p.proname, pg_get_functiondef(p.oid) AS def
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    JOIN pg_language l ON l.oid=p.prolang
    WHERE n.nspname='public' AND l.lanname IN ('sql','plpgsql') ORDER BY p.proname`);

  const counts = {};
  if (rowCounts) {
    for (const t of tables) {
      const r = await q(`SELECT count(*)::bigint AS c FROM "${t}"`);
      counts[t] = String(r[0].c);
    }
  }

  return {
    tables,
    columns: columns.map((r) => Object.values(r).join("|")),
    indexes: indexes.map((r) => `${r.tablename}|${r.indexname}|${r.indexdef}`),
    constraints: constraints.map((r) => `${r.tbl}|${r.conname}|${r.def}`),
    policies: policies.map((r) => Object.values(r).join("|")),
    rls: rls.map((r) => `${r.relname}|${r.relrowsecurity}|${r.relforcerowsecurity}`),
    enums: enums.map((r) => `${r.typname}|${r.labels}`),
    triggers: triggers.map((r) => `${r.tbl}|${r.tgname}|${r.def}`),
    functions: functions.map((r) => `${r.proname}|${String(r.def).replace(/\s+/g, " ")}`),
    rowCounts: counts,
  };
}

export function diffSnapshots(nameA, snapA, nameB, snapB, { log = console.error } = {}) {
  const out = [];
  const diffLists = (label, a, b) => {
    const sa = new Set(a);
    const sb = new Set(b);
    for (const x of a) if (!sb.has(x)) out.push(`  [${label}] only in ${nameA}: ${x}`);
    for (const x of b) if (!sa.has(x)) out.push(`  [${label}] only in ${nameB}: ${x}`);
  };
  diffLists("table", snapA.tables, snapB.tables);
  diffLists("column", snapA.columns, snapB.columns);
  diffLists("index", snapA.indexes, snapB.indexes);
  diffLists("constraint", snapA.constraints, snapB.constraints);
  diffLists("policy", snapA.policies, snapB.policies);
  diffLists("rls", snapA.rls, snapB.rls);
  diffLists("enum", snapA.enums, snapB.enums);
  diffLists("trigger", snapA.triggers, snapB.triggers);
  diffLists("function", snapA.functions, snapB.functions);
  if (out.length) {
    log(`[cycle] schema diff ${nameA} vs ${nameB}: ${out.length} differences`);
    for (const line of out.slice(0, 80)) log(line);
    if (out.length > 80) log(`  ... and ${out.length - 80} more`);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Runtime data + constraint verification (post-migration gates)
// ---------------------------------------------------------------------------

/**
 * Verify every FK in `public`:
 *   1. is VALIDATED in the catalog (convalidated) — a NOT VALID constraint is
 *      a migration that skipped checking existing rows;
 *   2. holds at runtime: an anti-join proves no orphaned referencing rows.
 * Returns a list of failure strings (empty = pass).
 */
export async function verifyForeignKeys(adapter) {
  const failures = [];
  const fks = await adapter.query(`
    SELECT con.conname,
           con.convalidated,
           con.conrelid::regclass::text  AS tbl,
           con.confrelid::regclass::text AS ref,
           (SELECT array_to_string(array_agg(quote_ident(a.attname) ORDER BY x.ord), ',')
              FROM unnest(con.conkey) WITH ORDINALITY AS x(attnum, ord)
              JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = x.attnum) AS cols,
           (SELECT array_to_string(array_agg(quote_ident(a.attname) ORDER BY x.ord), ',')
              FROM unnest(con.confkey) WITH ORDINALITY AS x(attnum, ord)
              JOIN pg_attribute a ON a.attrelid = con.confrelid AND a.attnum = x.attnum) AS refcols
    FROM pg_constraint con
    WHERE con.contype = 'f' AND con.connamespace = 'public'::regnamespace
    ORDER BY 3, 1`);
  for (const fk of fks) {
    if (fk.convalidated === false || fk.convalidated === "f") {
      // Deliberate expand/validate pattern (e.g. drizzle 0129): the FK is
      // added NOT VALID with a documented DBA VALIDATE follow-up. Prove that
      // the follow-up WOULD succeed on this dataset (validate inside a
      // transaction, then roll back so the catalog state is untouched); only
      // an un-validatable constraint fails the gate.
      let validated = false;
      let validateErr = "";
      try {
        await adapter.exec("BEGIN");
        await adapter.exec(`ALTER TABLE ${fk.tbl} VALIDATE CONSTRAINT "${fk.conname}"`);
        validated = true;
      } catch (err) {
        validateErr = err.message;
      } finally {
        await adapter.exec("ROLLBACK").catch(() => {});
      }
      if (!validated) {
        failures.push(
          `FK ${fk.conname} on ${fk.tbl} is NOT VALID and VALIDATE CONSTRAINT fails: ${validateErr}`
        );
      } else {
        console.log(
          `[cycle] note: FK ${fk.conname} on ${fk.tbl} is NOT VALID by design (deferred DBA ` +
            `validation) — VALIDATE CONSTRAINT proven to succeed on this dataset`
        );
      }
    }
    const cols = fk.cols.split(",");
    const refcols = fk.refcols.split(",");
    const notNull = cols.map((c) => `t.${c} IS NOT NULL`).join(" AND ");
    const join = cols.map((c, i) => `r.${refcols[i]} = t.${c}`).join(" AND ");
    const sqlText = `SELECT count(*)::bigint AS c FROM ${fk.tbl} t
      WHERE ${notNull} AND NOT EXISTS (SELECT 1 FROM ${fk.ref} r WHERE ${join})`;
    try {
      const r = await adapter.query(sqlText);
      const orphans = Number(r[0].c);
      if (orphans > 0) {
        failures.push(`FK ${fk.conname}: ${orphans} orphaned row(s) in ${fk.tbl} → ${fk.ref}`);
      }
    } catch (err) {
      failures.push(`FK ${fk.conname} runtime check errored: ${err.message}`);
    }
  }
  return failures;
}

/**
 * Verify NOT NULL columns hold (one query per table) and every CHECK
 * constraint is validated + passes when re-evaluated against current rows.
 * Returns a list of failure strings (empty = pass).
 */
export async function verifyNotNullAndChecks(adapter) {
  const failures = [];
  const cols = await adapter.query(`
    SELECT c.table_name, c.column_name
    FROM information_schema.columns c
    JOIN information_schema.tables t
      ON t.table_schema = c.table_schema AND t.table_name = c.table_name
     AND t.table_type = 'BASE TABLE'
    WHERE c.table_schema = 'public' AND c.is_nullable = 'NO'
    ORDER BY c.table_name, c.ordinal_position`);
  const byTable = new Map();
  for (const c of cols) {
    if (!byTable.has(c.table_name)) byTable.set(c.table_name, []);
    byTable.get(c.table_name).push(c.column_name);
  }
  for (const [tbl, names] of byTable) {
    const pred = names.map((n) => `"${n}" IS NULL`).join(" OR ");
    try {
      const r = await adapter.query(`SELECT count(*)::bigint AS c FROM "${tbl}" WHERE ${pred}`);
      if (Number(r[0].c) > 0) {
        failures.push(`NOT NULL violated: ${r[0].c} row(s) in ${tbl} (${names.join(", ")})`);
      }
    } catch (err) {
      failures.push(`NOT NULL scan on ${tbl} errored: ${err.message}`);
    }
  }
  const checks = await adapter.query(`
    SELECT con.conname, con.convalidated,
           con.conrelid::regclass::text AS tbl,
           pg_get_constraintdef(con.oid) AS def
    FROM pg_constraint con
    WHERE con.contype = 'c' AND con.connamespace = 'public'::regnamespace AND con.conrelid <> 0
    ORDER BY 3, 1`);
  for (const ck of checks) {
    if (ck.convalidated === false || ck.convalidated === "f") {
      let validated = false;
      let validateErr = "";
      try {
        await adapter.exec("BEGIN");
        await adapter.exec(`ALTER TABLE ${ck.tbl} VALIDATE CONSTRAINT "${ck.conname}"`);
        validated = true;
      } catch (err) {
        validateErr = err.message;
      } finally {
        await adapter.exec("ROLLBACK").catch(() => {});
      }
      if (!validated) {
        failures.push(
          `CHECK ${ck.conname} on ${ck.tbl} is NOT VALID and VALIDATE CONSTRAINT fails: ${validateErr}`
        );
      } else {
        console.log(
          `[cycle] note: CHECK ${ck.conname} on ${ck.tbl} is NOT VALID by design — VALIDATE ` +
            `CONSTRAINT proven to succeed on this dataset`
        );
      }
    }
    const m = /^CHECK\s*\((?<expr>[\s\S]+)\)\s*$/i.exec(ck.def.trim());
    if (!m) continue;
    // SQL CHECK semantics: NULL passes — count rows where the expression is
    // definitively false.
    try {
      const r = await adapter.query(
        `SELECT count(*)::bigint AS c FROM ${ck.tbl} WHERE NOT (${m.groups.expr})`
      );
      if (Number(r[0].c) > 0) {
        failures.push(`CHECK ${ck.conname} on ${ck.tbl}: ${r[0].c} row(s) violate ${ck.def}`);
      }
    } catch (err) {
      failures.push(`CHECK ${ck.conname} on ${ck.tbl} re-evaluation errored: ${err.message}`);
    }
  }
  return failures;
}

// ---------------------------------------------------------------------------
// pg_dump --schema-only normalized diff (CI / postgres mode)
// ---------------------------------------------------------------------------

/**
 * Normalize a pg_dump --schema-only output for comparison: strip comments,
 * SET/SELECT preamble, blank lines and version banners. DDL statements are
 * preserved verbatim, except the server-managed `pg_attver` column option:
 * newer postgres:16-alpine builds dump it and bump it whenever DDL rewrites a
 * column (e.g. ALTER COLUMN … TYPE in a down migration), so it records DDL
 * history, not schema. CI run 43328756471 failed stage e on it alone while
 * the catalog diff proved the rolled-back schema identical.
 */
export function normalizeSchemaDump(text) {
  return text
    .split("\n")
    .map((l) =>
      l
        .replace(/ SET \(([^()]*)\);$/, (whole, opts) => {
          if (!opts.includes("pg_attver=")) return whole;
          const kept = opts.split(/,\s*/).filter((o) => !o.startsWith("pg_attver="));
          return ` SET (${kept.join(", ")});`;
        })
        .replace(/\s+$/, "")
    )
    .filter(
      (l) =>
        !/^\s*--/.test(l) &&
        !/^\s*$/.test(l) &&
        !/^SET\s/.test(l) &&
        !/^SELECT pg_catalog\./.test(l) &&
        !/^\\(connect|restrict|unrestrict)/.test(l) &&
        !/^ALTER TABLE ONLY \S+ ALTER COLUMN \S+ SET \(\);$/.test(l)
    )
    .join("\n");
}

/** Run pg_dump --schema-only for a URL; returns null when pg_dump is absent. */
export function pgDumpSchema(url) {
  const res = spawnSync(
    "pg_dump",
    ["--schema-only", "--no-owner", "--no-privileges", "--dbname", url],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }
  );
  if (res.error && res.error.code === "ENOENT") return null;
  if (res.status !== 0) {
    throw new Error(`pg_dump failed: ${(res.stderr || "").slice(0, 500)}`);
  }
  return normalizeSchemaDump(res.stdout);
}

/** First differing lines of two normalized dumps (for diagnostics). */
export function firstDumpDifference(a, b, context = 3) {
  const la = a.split("\n");
  const lb = b.split("\n");
  const n = Math.max(la.length, lb.length);
  for (let i = 0; i < n; i++) {
    if (la[i] !== lb[i]) {
      const from = Math.max(0, i - context);
      const to = Math.min(n, i + context + 1);
      const lines = [];
      for (let j = from; j < to; j++) {
        if (la[j] !== lb[j]) {
          lines.push(`- ${la[j] ?? "<absent>"}`);
          lines.push(`+ ${lb[j] ?? "<absent>"}`);
        } else lines.push(`  ${la[j]}`);
      }
      return { line: i + 1, excerpt: lines.join("\n") };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Deterministic ids + values for the sanitized seed
// ---------------------------------------------------------------------------

/** Deterministic UUID (v4-shaped, sha256-derived) from a label. */
export function uuidOf(label) {
  const h = crypto.createHash("sha256").update(`aivo-sanitized-seed:${label}`).digest("hex");
  return (
    h.slice(0, 8) +
    "-" +
    h.slice(8, 12) +
    "-4" +
    h.slice(13, 16) +
    "-8" +
    h.slice(17, 20) +
    "-" +
    h.slice(20, 32)
  );
}

/** Deterministic PRNG (mulberry32) so synthesized filler values are stable. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Escape a JS value into a SQL literal. */
export function sqlLiteral(v) {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number" || typeof v === "bigint") return String(v);
  if (typeof v === "boolean") return v ? "true" : "false";
  if (v instanceof Date) return `'${v.toISOString()}'`;
  if (typeof v === "object") return `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
  return `'${String(v).replace(/'/g, "''")}'`;
}

// ---------------------------------------------------------------------------
// Sanitized fixture seeding (schema-aware, deterministic)
// ---------------------------------------------------------------------------

/**
 * Insert fixture rows, adapting to the LIVE schema:
 *   - tables absent at this migration depth are skipped (reported);
 *   - fixture columns that don't exist yet are dropped from the INSERT;
 *   - NOT NULL columns without a default that the fixture doesn't cover are
 *     synthesized deterministically (strings/numbers/enums/bools/timestamps);
 *   - enum-typed values are validated against live labels (first label is the
 *     deterministic fallback when a fixture value predates the label).
 *
 * fixtures: [{ table, rows: [ { col: value, ... } ] }] in FK dependency order.
 * Returns { seeded: {table: n}, skipped: [{table, reason}] }.
 */
export async function seedFixtures(adapter, fixtures) {
  const seeded = {};
  const skipped = [];

  const enumRows = await adapter.query(`
    SELECT t.typname, e.enumlabel, e.enumsortorder
    FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid
    JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname='public'
    ORDER BY t.typname, e.enumsortorder`);
  const enums = new Map();
  for (const r of enumRows) {
    if (!enums.has(r.typname)) enums.set(r.typname, []);
    enums.get(r.typname).push(r.enumlabel);
  }

  const rand = mulberry32(424242);

  for (const fx of fixtures) {
    const cols = await adapter.query(`
      SELECT c.column_name, c.data_type, c.udt_name, c.is_nullable,
             c.column_default, coalesce(c.is_generated, 'NEVER') AS is_generated,
             c.character_maximum_length
      FROM information_schema.columns c
      JOIN information_schema.tables t
        ON t.table_schema = c.table_schema AND t.table_name = c.table_name
       AND t.table_type = 'BASE TABLE'
      WHERE c.table_schema='public' AND c.table_name='${fx.table}'
      ORDER BY c.ordinal_position`);
    if (!cols.length) {
      skipped.push({ table: fx.table, reason: "table absent at this migration depth" });
      continue;
    }
    const colMap = new Map(cols.map((c) => [c.column_name, c]));
    let inserted = 0;
    for (const row of fx.rows) {
      const names = [];
      const values = [];
      for (const [k, v] of Object.entries(row)) {
        const col = colMap.get(k);
        if (!col || col.is_generated === "ALWAYS") continue;
        let value = v;
        if (col.data_type === "USER-DEFINED") {
          const labels = enums.get(col.udt_name) ?? [];
          if (labels.length && !labels.includes(String(v))) value = labels[0];
          names.push(`"${k}"`);
          values.push(`${sqlLiteral(String(value))}::"${col.udt_name}"`);
          continue;
        }
        names.push(`"${k}"`);
        values.push(sqlLiteral(value));
      }
      // Synthesize any required column the fixture doesn't provide.
      for (const c of cols) {
        if (row[c.column_name] !== undefined) continue;
        if (c.is_generated === "ALWAYS") continue;
        if (c.is_nullable === "YES") continue;
        if (c.column_default != null && c.column_default !== "") continue;
        const synth = synthesizeValue(c, enums, rand);
        if (synth === null) {
          throw new Error(
            `cannot synthesize required column ${fx.table}.${c.column_name} (${c.data_type})`
          );
        }
        names.push(`"${c.column_name}"`);
        values.push(synth);
      }
      const stmt = `INSERT INTO "${fx.table}" (${names.join(", ")}) VALUES (${values.join(", ")})`;
      try {
        await adapter.exec(stmt);
        inserted++;
      } catch (err) {
        throw new Error(`sanitized seed insert into ${fx.table} failed: ${err.message}`, {
          cause: err,
        });
      }
    }
    seeded[fx.table] = inserted;
  }
  return { seeded, skipped };
}

function synthesizeValue(col, enums, rand) {
  switch (col.data_type) {
    case "uuid":
      return sqlLiteral(uuidOf(`synth:${col.column_name}:${Math.floor(rand() * 1e9)}`));
    case "text":
    case "character varying": {
      const s = `sanitized-${col.column_name}-${Math.floor(rand() * 1e6)}`;
      const len = col.character_maximum_length ?? 64;
      return sqlLiteral(s.slice(0, Math.max(1, Math.min(len || 64, 64))));
    }
    case "character":
      return sqlLiteral("x");
    case "integer":
    case "smallint":
    case "bigint":
      return String(1 + Math.floor(rand() * 100));
    case "numeric":
    case "real":
    case "double precision":
      return "1.0";
    case "boolean":
      return "false";
    case "timestamp without time zone":
    case "timestamp with time zone":
    case "date":
      return sqlLiteral(new Date("2026-01-15T12:00:00.000Z"));
    case "jsonb":
    case "json":
      return `'{}'::jsonb`;
    case "USER-DEFINED": {
      const labels = enums.get(col.udt_name) ?? [];
      return labels.length ? `${sqlLiteral(labels[0])}::"${col.udt_name}"` : null;
    }
    case "ARRAY":
      return `'{}'::${col.udt_name.replace(/^_/, "")}[]`;
    default:
      return null;
  }
}

/**
 * Verify fixture rows are still present + readable by primary key.
 * `presentTables` limits the assertion to tables that existed when the seed
 * ran. Returns failure strings (empty = pass).
 */
export async function verifyFixturesReadable(adapter, fixtures, seededTables) {
  const failures = [];
  for (const fx of fixtures) {
    if (!(fx.table in seededTables)) continue;
    for (const row of fx.rows) {
      if (!row.id) continue;
      try {
        const r = await adapter.query(
          `SELECT count(*)::int AS c FROM "${fx.table}" WHERE id = ${sqlLiteral(row.id)}`
        );
        if (Number(r[0].c) !== 1) {
          failures.push(`sanitized row ${fx.table}[${row.id}] missing (count=${r[0].c})`);
        }
      } catch (err) {
        failures.push(`sanitized row ${fx.table}[${row.id}] unreadable: ${err.message}`);
      }
    }
  }
  return failures;
}

// ---------------------------------------------------------------------------
// Plain numbered-SQL chains (services/*/src/db/migrations, packages/db/migrations)
// ---------------------------------------------------------------------------

/** Ordered forward .sql files of a plain SQL migration dir (excluding down/). */
export function listSqlMigrations(dir) {
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".sql") && fs.statSync(path.join(dir, f)).isFile())
    .sort();
}

/**
 * Every forward file must have a non-empty down companion in `<dir>/down/`.
 * Returns { missing: [...], pairs: [{ name, forward, down }] }.
 */
export function checkSqlDownCoverage(dir) {
  const missing = [];
  const pairs = [];
  for (const f of listSqlMigrations(dir)) {
    const name = f.replace(/\.sql$/, "");
    const downPath = path.join(dir, "down", `${name}.down.sql`);
    if (!fs.existsSync(downPath) || !fs.readFileSync(downPath, "utf8").trim()) {
      missing.push(`${path.relative(REPO_ROOT, dir)}/down/${name}.down.sql`);
    } else {
      pairs.push({ name, forward: path.join(dir, f), down: downPath });
    }
  }
  return { missing, pairs };
}
