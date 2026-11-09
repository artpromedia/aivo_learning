#!/usr/bin/env node
/**
 * verify-sql-migrations-cycle.mjs — upgrade → rollback → upgrade-again for the
 * PLAIN numbered-SQL migration chains (no drizzle journal):
 *
 *   services/<svc>/src/db/migrations/      (service-local SQL; globbed
 *                                           dynamically — new dirs/files are
 *                                           picked up automatically)
 *   packages/db/migrations/                (the hand-written out-of-band chain,
 *                                           e.g. 0044…0054_slo_normalized)
 *
 * For every chain, against a fresh throwaway database (or PGlite locally):
 *   0. FAIL if any forward .sql lacks a non-empty down/<name>.down.sql.
 *   1. Bootstrap prerequisites when the chain references core tables it does
 *      not create (tenants/users/learners/… come from the packages/db journal
 *      prefix — detected dynamically from REFERENCES targets).
 *   2. Snapshot S0 → apply all forwards in order → snapshot S1.
 *   3. Seed one deterministic synthetic row into every table the chain
 *      created (best-effort; skips are reported) and re-verify FK/CHECK/NOT
 *      NULL constraints hold.
 *   4. Apply every down in REVERSE order (one transaction per step) —
 *      each down file is thereby EXERCISED, not just present.
 *   5. Snapshot S2: must equal S0 (the chain removes exactly what it added).
 *   6. Re-apply all forwards: snapshot S3 must equal S1 (down → up repeats).
 *
 * Usage:
 *   DATABASE_URL=postgres://…/aivo_mig_cycle node scripts/verify-sql-migrations-cycle.mjs [--auto]
 *   node scripts/verify-sql-migrations-cycle.mjs --pglite            # local
 *   … [--dir <path>]...   explicit chain dirs instead of --auto discovery
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DB_ROOT,
  REPO_ROOT,
  applyJournalRange,
  assertThrowawayDbName,
  checkSqlDownCoverage,
  createAdapter,
  dbNameOf,
  diffSnapshots,
  listSqlMigrations,
  loadJournal,
  mulberry32,
  recreateDatabase,
  snapshotSchema,
  sqlLiteral,
  uuidOf,
  verifyForeignKeys,
  verifyNotNullAndChecks,
  withDb,
} from "./lib/cycle-lib.mjs";

const log = (...a) => console.log("[sql-cycle]", ...a);
const failures = [];
const fail = (msg) => {
  failures.push(msg);
  console.error("[sql-cycle] FAIL:", msg);
};
const pass = (msg) => console.log("[sql-cycle] PASS:", msg);

function discoverChains() {
  const dirs = [];
  const servicesRoot = path.join(REPO_ROOT, "services");
  for (const svc of fs.readdirSync(servicesRoot).sort()) {
    const dir = path.join(servicesRoot, svc, "src", "db", "migrations");
    if (fs.existsSync(dir) && listSqlMigrations(dir).length) dirs.push(dir);
  }
  const hand = path.join(DB_ROOT, "migrations");
  if (fs.existsSync(hand) && listSqlMigrations(hand).length) dirs.push(hand);
  return dirs;
}

/** Tables created by the chain itself (regex-level; guards prereq detection). */
function tablesCreatedIn(dir) {
  const created = new Set();
  for (const f of listSqlMigrations(dir)) {
    const text = fs.readFileSync(path.join(dir, f), "utf8");
    for (const m of text.matchAll(
      /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?"?([a-z0-9_]+)"?/gi
    )) {
      created.add(m[1].toLowerCase());
    }
  }
  return created;
}

/**
 * External tables the chain touches but does not create: FK REFERENCES,
 * ALTER TABLE targets, CREATE INDEX … ON and CREATE/DROP TRIGGER … ON.
 */
function externalRefsOf(dir) {
  const created = tablesCreatedIn(dir);
  const refs = new Set();
  const add = (t) => {
    t = t.toLowerCase();
    if (!created.has(t)) refs.add(t);
  };
  for (const f of listSqlMigrations(dir)) {
    const text = fs.readFileSync(path.join(dir, f), "utf8");
    for (const m of text.matchAll(/REFERENCES\s+"?([a-z0-9_]+)"?/gi)) add(m[1]);
    for (const m of text.matchAll(/ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?"?([a-z0-9_]+)"?/gi))
      add(m[1]);
    for (const m of text.matchAll(
      /CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:CONCURRENTLY\s+)?(?:IF\s+NOT\s+EXISTS\s+)?"?[a-z0-9_]+"?\s+ON\s+(?:ONLY\s+)?"?([a-z0-9_]+)"?/gi
    ))
      add(m[1]);
    for (const m of text.matchAll(/(?:CREATE|DROP)\s+TRIGGER\s+(?:IF\s+EXISTS\s+)?"?[a-z0-9_]+"?[\s\S]*?\sON\s+"?([a-z0-9_]+)"?/gi))
      add(m[1]);
  }
  return refs;
}

/**
 * Apply packages/db journal entries until every table in `needed` exists.
 * Returns the number of prefix entries applied. Fails if the whole journal
 * cannot satisfy the prerequisites.
 */
async function bootstrapPrereqs(adapter, needed) {
  const journalDir = path.join(DB_ROOT, "drizzle");
  const { entries } = loadJournal(journalDir);
  let applied = 0;
  const missing = async () => {
    const rows = await adapter.query(
      `SELECT count(*)::int AS c FROM information_schema.tables
       WHERE table_schema='public' AND table_name IN (${[...needed]
         .map((t) => `'${t}'`)
         .join(",")})`
    );
    return Number(rows[0].c) < needed.size;
  };
  while ((await missing()) && applied < entries.length) {
    await applyJournalRange(adapter, journalDir, applied, applied + 1);
    applied++;
  }
  if (await missing()) {
    throw new Error(
      `prerequisite tables ${[...needed].join(", ")} not satisfiable from the packages/db journal`
    );
  }
  return applied;
}

/** Seed one deterministic synthetic row per newly-created table (best effort). */
async function seedNewTables(adapter, newTables) {
  const rand = mulberry32(171717);
  const seeded = [];
  const skipped = [];
  for (const tbl of newTables) {
    const cols = await adapter.query(`
      SELECT c.column_name, c.data_type, c.udt_name, c.is_nullable, c.column_default,
             coalesce(c.is_generated,'NEVER') AS is_generated, c.character_maximum_length
      FROM information_schema.columns c
      WHERE c.table_schema='public' AND c.table_name='${tbl}'
      ORDER BY c.ordinal_position`);
    if (!cols.length) continue;
    const fks = await adapter.query(`
      SELECT att.attname AS col, con.confrelid::regclass::text AS ref_tbl,
             refatt.attname AS ref_col
      FROM pg_constraint con
      JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = con.conkey[1]
      JOIN pg_attribute refatt ON refatt.attrelid = con.confrelid AND refatt.attnum = con.confkey[1]
      WHERE con.contype='f' AND con.conrelid = '"${tbl}"'::regclass AND array_length(con.conkey,1)=1`);
    const fkMap = new Map(fks.map((f) => [f.col, f]));
    const names = [];
    const values = [];
    let ok = true;
    for (const c of cols) {
      if (c.is_generated === "ALWAYS") continue;
      const required = c.is_nullable === "NO" && (c.column_default == null || c.column_default === "");
      const fk = fkMap.get(c.column_name);
      if (fk) {
        const refTbl = fk.ref_tbl.replace(/"/g, "");
        const r = await adapter.query(
          `SELECT "${fk.ref_col}" AS v FROM ${fk.ref_tbl} LIMIT 1`
        );
        if (r.length) {
          names.push(`"${c.column_name}"`);
          values.push(sqlLiteral(r[0].v));
        } else if (required) {
          skipped.push({ table: tbl, reason: `no row in FK target ${refTbl}` });
          ok = false;
          break;
        }
        continue;
      }
      if (!required) continue;
      let v;
      switch (c.data_type) {
        case "uuid":
          v = sqlLiteral(uuidOf(`sqlcycle:${tbl}:${c.column_name}`));
          break;
        case "text":
        case "character varying": {
          const s = `sanitized-${tbl}-${Math.floor(rand() * 1e6)}`;
          v = sqlLiteral(s.slice(0, Math.max(1, Math.min(c.character_maximum_length ?? 64, 24))));
          break;
        }
        case "integer":
        case "smallint":
        case "bigint":
        case "numeric":
        case "real":
        case "double precision":
          v = "1";
          break;
        case "boolean":
          v = "false";
          break;
        case "timestamp without time zone":
        case "timestamp with time zone":
        case "date":
          v = "'2026-01-15T12:00:00Z'";
          break;
        case "jsonb":
        case "json":
          v = `'{}'::jsonb`;
          break;
        default:
          v = null;
      }
      if (v === null) {
        skipped.push({ table: tbl, reason: `cannot synthesize ${c.column_name} (${c.data_type})` });
        ok = false;
        break;
      }
      names.push(`"${c.column_name}"`);
      values.push(v);
    }
    if (!ok) continue;
    try {
      await adapter.exec(
        names.length
          ? `INSERT INTO "${tbl}" (${names.join(", ")}) VALUES (${values.join(", ")})`
          : `INSERT INTO "${tbl}" DEFAULT VALUES`
      );
      seeded.push(tbl);
    } catch (err) {
      skipped.push({ table: tbl, reason: String(err.message).split("\n")[0].slice(0, 120) });
    }
  }
  return { seeded, skipped };
}

async function cycleChain(dir, { pglite, urlBase, index }) {
  const rel = path.relative(REPO_ROOT, dir);
  log(`=== chain ${rel} ===`);

  // 0. Down-file coverage is a hard gate.
  const { missing, pairs } = checkSqlDownCoverage(dir);
  if (missing.length) {
    for (const m of missing) fail(`${rel}: missing/empty down file ${m}`);
    return;
  }
  pass(`${rel}: all ${pairs.length} forward migration(s) have a reviewed down file`);

  let adapter;
  if (pglite) {
    adapter = await createAdapter({ pglite: true });
  } else {
    const name = `${dbNameOf(urlBase)}_sqlc${index}`;
    assertThrowawayDbName(name);
    await recreateDatabase(withDb(urlBase, "postgres"), name);
    adapter = await createAdapter({ url: withDb(urlBase, name) });
  }

  try {
    // 1. Prerequisites (chains that REFERENCE core packages/db tables).
    const external = externalRefsOf(dir);
    if (external.size) {
      const applied = await bootstrapPrereqs(adapter, external);
      log(`${rel}: bootstrapped ${applied} packages/db journal entries for prereqs: ${[...external].join(", ")}`);
    }

    const s0 = await snapshotSchema(adapter, { rowCounts: false });

    // 2. Forward (files own their transactions where they declare them).
    for (const p of pairs) {
      try {
        await adapter.exec(fs.readFileSync(p.forward, "utf8"));
      } catch (err) {
        fail(`${rel}: forward ${p.name} failed: ${err.message}`);
        return;
      }
    }
    const s1 = await snapshotSchema(adapter, { rowCounts: false });
    const newTables = s1.tables.filter((t) => !s0.tables.includes(t));
    pass(`${rel}: forward chain applied (${pairs.length} file(s), ${newTables.length} new table(s))`);

    // 3. Seed + constraint verification on the populated schema.
    const { seeded, skipped } = await seedNewTables(adapter, newTables);
    log(`${rel}: seeded ${seeded.length}/${newTables.length} new tables` +
        (skipped.length ? ` (skipped: ${skipped.map((s) => s.table).join(", ")})` : ""));
    const fkF = await verifyForeignKeys(adapter);
    for (const f of fkF) fail(`${rel}: ${f}`);
    const nnF = await verifyNotNullAndChecks(adapter);
    for (const f of nnF) fail(`${rel}: ${f}`);
    if (!fkF.length && !nnF.length) pass(`${rel}: FK/NOT NULL/CHECK constraints hold`);

    // 4. Rollback in reverse — every down file EXECUTES.
    for (const p of [...pairs].reverse()) {
      try {
        await adapter.execTx(fs.readFileSync(p.down, "utf8"));
        log(`${rel}: rolled back ${p.name}`);
      } catch (err) {
        fail(`${rel}: down ${p.name} failed: ${err.message}`);
        return;
      }
    }

    // 5. Restored == pre-chain.
    const s2 = await snapshotSchema(adapter, { rowCounts: false });
    const d20 = diffSnapshots(`${rel}@pre-chain`, s0, `${rel}@rolled-back`, s2);
    if (d20.length) fail(`${rel}: rollback left/removed objects (${d20.length} differences)`);
    else pass(`${rel}: rollback restores the exact pre-chain schema`);

    // 6. Upgrade again.
    for (const p of pairs) {
      try {
        await adapter.exec(fs.readFileSync(p.forward, "utf8"));
      } catch (err) {
        fail(`${rel}: re-apply ${p.name} failed: ${err.message}`);
        return;
      }
    }
    const s3 = await snapshotSchema(adapter, { rowCounts: false });
    const d31 = diffSnapshots(`${rel}@first-apply`, s1, `${rel}@re-apply`, s3);
    if (d31.length) fail(`${rel}: down -> up not repeatable (${d31.length} differences)`);
    else pass(`${rel}: down -> up is repeatable`);
  } finally {
    await adapter.close();
  }
}

async function main() {
  const argv = process.argv.slice(2);
  const dirs = [];
  let pglite = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--dir") dirs.push(path.resolve(argv[++i]));
    else if (argv[i] === "--pglite") pglite = true;
    else if (argv[i] === "--auto") dirs.push(...discoverChains());
  }
  if (!dirs.length) dirs.push(...discoverChains());

  let urlBase = null;
  if (!pglite) {
    urlBase = process.env.DATABASE_URL;
    if (!urlBase) {
      console.error("[sql-cycle] DATABASE_URL is required (or pass --pglite for a local run)");
      process.exit(1);
    }
    assertThrowawayDbName(dbNameOf(urlBase));
  }

  log(`chains under test (${dirs.length}):`);
  for (const d of dirs) log(`  - ${path.relative(REPO_ROOT, d)}`);

  let i = 0;
  for (const dir of dirs) {
    await cycleChain(dir, { pglite, urlBase, index: i++ });
  }

  if (failures.length) {
    console.error(`\n[sql-cycle] RESULT: FAIL — ${failures.length} problem(s):`);
    for (const f of failures) console.error(`  ✖ ${f}`);
    process.exit(1);
  }
  console.log(`\n[sql-cycle] RESULT: PASS — ${dirs.length} plain-SQL chain(s) cycle cleanly (up → down → up).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error("[sql-cycle] fatal:", err);
    process.exit(1);
  });
}
