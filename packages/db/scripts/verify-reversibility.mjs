#!/usr/bin/env node
/**
 * verify-reversibility.mjs — upgrade → rollback → upgrade-again harness.
 *
 * Against a THROWAWAY database (never a shared/dev/prod DB):
 *   a. applies all forward migrations (HEAD);
 *   b. seeds one row into every seedable table (introspects information_schema,
 *      synthesizes NOT NULL values, resolves FK targets; lists tables it
 *      genuinely cannot seed generically);
 *   c. captures state A (row counts + full schema snapshot: tables, columns,
 *      indexes, constraints, RLS policies, enum labels, triggers, functions);
 *   d. rolls back K steps THROUGH THE REAL RUNNER (src/migrate-down.ts);
 *   e. creates a second throwaway DB, migrates it to HEAD-K, and diffs schemas
 *      — proving the down files reproduce the true HEAD-K schema (rollback is
 *      exercised on the primary DB; the fresh DB is only the reference);
 *   f. re-applies forward to HEAD (upgrade-again);
 *   g. verifies state B == state A (schema identical; row counts equal for
 *      preserved tables; rows in tables dropped/recreated during the rollback
 *      window — or covered by an IRREVERSIBLE note in the window's down files
 *      — are reported as expected-lost);
 *   h. smoke INSERT/SELECT/DELETE through a core table after every stage.
 *
 * Usage:
 *   DATABASE_URL=postgres://... node scripts/verify-reversibility.mjs [--k 5]
 *   FULL=1  → roll back the full applied depth instead of K.
 *
 * Invoked by scripts/migrations/test-migration-reversibility.sh which creates
 * the throwaway databases first.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DB_ROOT = path.resolve(HERE, "..");
const DRIZZLE_DIR = path.join(DB_ROOT, "drizzle");
const DOWN_DIR = path.join(DRIZZLE_DIR, "down");

// ----------------------------------------------------------------- arguments
const argv = process.argv.slice(2);
let K = Number(process.env.K ?? 5);
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === "--k") K = Number(argv[++i]);
  else if (argv[i].startsWith("--k=")) K = Number(argv[i].slice(4));
}
const FULL = process.env.FULL === "1";
// SEED=0 → schema-only mode (skip data seeding). Useful with FULL=1: seeded
// full-depth rollback is blocked BY DESIGN at 0094_admin_audit_actor_fk
// (restoring the audit-actor FK fails closed when rows reference non-user
// actors, and the 0005 append-only trigger forbids cleanup).
const SEED = process.env.SEED !== "0";
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("verify-reversibility: DATABASE_URL is required");
  process.exit(1);
}
const REF_DB_SUFFIX = "_ref";

const log = (...a) => console.log("[verify]", ...a);
const failLog = [];
const fail = (msg) => {
  failLog.push(msg);
  console.error("[verify] FAIL:", msg);
};

function dbNameOf(u) {
  return new URL(u).pathname.replace(/^\//, "");
}
function withDb(u, name) {
  const parsed = new URL(u);
  parsed.pathname = `/${name}`;
  return parsed.toString();
}

// ------------------------------------------------------------------ journal
const journal = JSON.parse(
  fs.readFileSync(path.join(DRIZZLE_DIR, "meta", "_journal.json"), "utf8")
);
const entries = journal.entries;

/** materialize a migrations folder truncated to the first n entries */
function truncatedMigrationsFolder(n) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aivo-mig-head-"));
  fs.mkdirSync(path.join(dir, "meta"));
  const truncated = { ...journal, entries: entries.slice(0, n) };
  fs.writeFileSync(path.join(dir, "meta", "_journal.json"), JSON.stringify(truncated, null, 2));
  for (const e of truncated.entries) {
    fs.copyFileSync(path.join(DRIZZLE_DIR, `${e.tag}.sql`), path.join(dir, `${e.tag}.sql`));
  }
  return dir;
}

async function migrateTo(dbUrl, folder) {
  const client = postgres(dbUrl, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle(client), { migrationsFolder: folder });
  } finally {
    await client.end({ timeout: 5 });
  }
}

// ------------------------------------------------------------- schema snapshot
async function snapshot(sql) {
  const tables = (
    await sql`SELECT table_name FROM information_schema.tables
              WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name`
  ).map((r) => r.table_name);

  const columns = await sql`
    SELECT table_name, column_name, data_type, coalesce(character_maximum_length, -1) AS len,
           is_nullable, coalesce(column_default, '') AS column_default,
           coalesce(is_generated, 'NEVER') AS is_generated
    FROM information_schema.columns WHERE table_schema='public'
    ORDER BY table_name, column_name`;

  const indexes = await sql`
    SELECT tablename, indexname, indexdef FROM pg_indexes
    WHERE schemaname='public' ORDER BY tablename, indexname`;

  const constraints = await sql`
    SELECT conrelid::regclass::text AS tbl, conname, pg_get_constraintdef(oid) AS def
    FROM pg_constraint
    WHERE connamespace = 'public'::regnamespace AND conrelid <> 0
    ORDER BY 1, 2`;

  const policies = await sql`
    SELECT tablename, policyname, permissive, coalesce(array_to_string(roles,','),'') AS roles,
           cmd, coalesce(qual,'') AS qual, coalesce(with_check,'') AS with_check
    FROM pg_policies WHERE schemaname='public' ORDER BY tablename, policyname`;

  const rls = await sql`
    SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind IN ('r','p') ORDER BY c.relname`;

  const enums = await sql`
    SELECT t.typname, array_agg(e.enumlabel ORDER BY e.enumsortorder) AS labels
    FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid
    JOIN pg_namespace n ON n.oid=t.typnamespace
    WHERE n.nspname='public' GROUP BY t.typname ORDER BY t.typname`;

  const triggers = await sql`
    SELECT c.relname AS tbl, t.tgname, pg_get_triggerdef(t.oid) AS def
    FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND NOT t.tgisinternal ORDER BY 1,2`;

  const functions = await sql`
    SELECT p.proname, pg_get_functiondef(p.oid) AS def
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    JOIN pg_language l ON l.oid=p.prolang
    WHERE n.nspname='public' AND l.lanname IN ('sql','plpgsql') ORDER BY p.proname`;

  const rowCounts = {};
  for (const t of tables) {
    const [{ c }] = await sql.unsafe(`SELECT count(*)::bigint AS c FROM "${t}"`);
    rowCounts[t] = String(c);
  }

  return {
    tables,
    columns: columns.map((r) => Object.values(r).join("|")),
    indexes: indexes.map((r) => `${r.tablename}|${r.indexname}|${r.indexdef}`),
    constraints: constraints.map((r) => `${r.tbl}|${r.conname}|${r.def}`),
    policies: policies.map((r) => Object.values(r).join("|")),
    rls: rls.map((r) => `${r.relname}|${r.relrowsecurity}|${r.relforcerowsecurity}`),
    enums: enums.map((r) => `${r.typname}|${r.labels.join(",")}`),
    triggers: triggers.map((r) => `${r.tbl}|${r.tgname}|${r.def}`),
    functions: functions.map((r) => `${r.proname}|${r.def.replace(/\s+/g, " ")}`),
    rowCounts,
  };
}

function diffLists(label, a, b, out) {
  const sa = new Set(a);
  const sb = new Set(b);
  const onlyA = a.filter((x) => !sb.has(x));
  const onlyB = b.filter((x) => !sa.has(x));
  for (const x of onlyA) out.push(`  [${label}] only in LEFT : ${x}`);
  for (const x of onlyB) out.push(`  [${label}] only in RIGHT: ${x}`);
  return onlyA.length + onlyB.length;
}

function diffSchemas(nameA, snapA, nameB, snapB) {
  const out = [];
  let n = 0;
  n += diffLists("table", snapA.tables, snapB.tables, out);
  n += diffLists("column", snapA.columns, snapB.columns, out);
  n += diffLists("index", snapA.indexes, snapB.indexes, out);
  n += diffLists("constraint", snapA.constraints, snapB.constraints, out);
  n += diffLists("policy", snapA.policies, snapB.policies, out);
  n += diffLists("rls", snapA.rls, snapB.rls, out);
  n += diffLists("enum", snapA.enums, snapB.enums, out);
  n += diffLists("trigger", snapA.triggers, snapB.triggers, out);
  n += diffLists("function", snapA.functions, snapB.functions, out);
  if (n > 0) {
    console.error(`[verify] schema diff ${nameA} (LEFT) vs ${nameB} (RIGHT): ${n} differences`);
    for (const line of out.slice(0, 80)) console.error(line);
    if (out.length > 80) console.error(`  ... and ${out.length - 80} more`);
  }
  return n;
}

// ---------------------------------------------------------------- seeding
const SEED_MARKER = "aivo-reversibility-seed";

function synthValue(col, enums, uniqueSalt) {
  const t = col.data_type;
  const udt = col.udt_name;
  if (t === "USER-DEFINED") {
    const labels = enums.get(udt);
    if (labels && labels.length) return { v: labels[0], cast: `::"${udt}"` };
    return null;
  }
  switch (t) {
    case "uuid":
      return { v: null, special: "uuid" };
    case "text":
    case "character varying": {
      const len = col.character_maximum_length ?? 255;
      const s = (SEED_MARKER + "-" + uniqueSalt).slice(0, Math.max(1, Math.min(len ?? 64, 64)));
      return { v: s };
    }
    case "character":
      return { v: "x" };
    case "integer":
    case "smallint":
    case "bigint":
    case "numeric":
    case "real":
    case "double precision":
      return { v: "1", raw: true };
    case "boolean":
      return { v: "true", raw: true };
    case "timestamp without time zone":
    case "timestamp with time zone":
    case "date":
      return { v: "now()", raw: true };
    case "time without time zone":
      return { v: "now()::time", raw: true };
    case "jsonb":
    case "json":
      return { v: "{}" };
    case "ARRAY":
      return { v: "{}", cast: `::${col.udt_name.replace(/^_/, "")}[]` };
    case "inet":
      return { v: "127.0.0.1" };
    case "bytea":
      return { v: "\\x00" };
    case "tsvector":
      return null; // generated in practice
    default:
      return null;
  }
}

async function seedAll(sql) {
  const enums = new Map(
    (
      await sql`SELECT t.typname, array_agg(e.enumlabel ORDER BY e.enumsortorder) AS labels
                FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid
                JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public'
                GROUP BY t.typname`
    ).map((r) => [r.typname, r.labels])
  );

  const cols = await sql`
    SELECT c.table_name, c.column_name, c.data_type, c.udt_name,
           c.character_maximum_length, c.is_nullable, c.column_default,
           coalesce(c.is_generated,'NEVER') AS is_generated
    FROM information_schema.columns c
    JOIN information_schema.tables t
      ON t.table_schema=c.table_schema AND t.table_name=c.table_name AND t.table_type='BASE TABLE'
    WHERE c.table_schema='public'
    ORDER BY c.table_name, c.ordinal_position`;

  const fks = await sql`
    SELECT con.conrelid::regclass::text AS tbl,
           att.attname AS col,
           con.confrelid::regclass::text AS ref_tbl,
           refatt.attname AS ref_col
    FROM pg_constraint con
    JOIN unnest(con.conkey) WITH ORDINALITY AS ck(attnum, ord) ON true
    JOIN unnest(con.confkey) WITH ORDINALITY AS cfk(attnum, ord) ON cfk.ord = ck.ord
    JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = ck.attnum
    JOIN pg_attribute refatt ON refatt.attrelid = con.confrelid AND refatt.attnum = cfk.attnum
    WHERE con.contype='f' AND con.connamespace='public'::regnamespace`;

  const fkMap = new Map(); // `${tbl}.${col}` -> {refTbl, refCol}
  for (const f of fks) {
    fkMap.set(`${f.tbl.replace(/"/g, "")}.${f.col}`, {
      refTbl: f.ref_tbl.replace(/"/g, ""),
      refCol: f.ref_col,
    });
  }

  // real primary-key columns (first column of the PK) per table
  const pks = await sql`
    SELECT con.conrelid::regclass::text AS tbl, att.attname AS col
    FROM pg_constraint con
    JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = con.conkey[1]
    WHERE con.contype='p' AND con.connamespace='public'::regnamespace`;
  const pkMap = new Map(pks.map((r) => [r.tbl.replace(/"/g, ""), r.col]));

  // simple single-column CHECK ... IN (...) constraints → first allowed literal
  const checks = await sql`
    SELECT con.conrelid::regclass::text AS tbl, pg_get_constraintdef(con.oid) AS def
    FROM pg_constraint con
    WHERE con.contype='c' AND con.connamespace='public'::regnamespace`;
  const checkAllowed = new Map(); // `${tbl}.${col}` -> first allowed value
  for (const c of checks) {
    const m = /^CHECK \(+\(?"?([a-z0-9_]+)"?\)?::text = ANY \(+ARRAY\[(.+?)\]/i.exec(c.def);
    if (!m) continue;
    const first = /'((?:[^']|'')*)'/.exec(m[2]);
    if (first)
      checkAllowed.set(`${c.tbl.replace(/"/g, "")}.${m[1]}`, first[1].replace(/''/g, "'"));
  }

  const tables = new Map();
  for (const c of cols) {
    if (!tables.has(c.table_name)) tables.set(c.table_name, []);
    tables.get(c.table_name).push(c);
  }

  // Dependency-ordered seeding: a table is attempted once every table its
  // NOT NULL FKs point at has been attempted (seeded or skipped).
  const seeded = new Map(); // table -> {pkCol, id}
  const skipped = [];
  const order = [...tables.keys()];
  const done = new Set();
  let salt = 0;

  async function seedOne(tx, tbl) {
    const tcols = tables.get(tbl);
    const names = [];
    const values = [];
    for (const c of tcols) {
      if (c.is_generated === "ALWAYS") continue;
      const key = `${tbl}.${c.column_name}`;
      const fk = fkMap.get(key);
      const nullable = c.is_nullable === "YES";
      const hasDefault = c.column_default != null && c.column_default !== "";
      if (fk) {
        const target = seeded.get(fk.refTbl);
        if (target && target.pkCol === fk.refCol && target.id != null && fk.refTbl !== tbl) {
          names.push(c.column_name);
          values.push({ v: target.id });
          continue;
        }
        if (nullable || hasDefault) continue; // leave NULL / default
        throw new Error(`unresolvable NOT NULL FK ${key} -> ${fk.refTbl}.${fk.refCol}`);
      }
      if (c.data_type === "uuid") {
        if (hasDefault) continue; // let the default generate it
        names.push(c.column_name);
        values.push({ raw: true, v: "gen_random_uuid()" });
        continue;
      }
      const allowed = checkAllowed.get(key);
      if (allowed !== undefined) {
        names.push(c.column_name);
        values.push({ v: allowed });
        continue;
      }
      const sv = synthValue(c, enums, `${salt++}`);
      if (!sv) {
        if (nullable || hasDefault) continue;
        throw new Error(`cannot synthesize NOT NULL ${key} (${c.data_type})`);
      }
      if (hasDefault && nullable) continue; // prefer column defaults where present
      names.push(c.column_name);
      values.push(sv);
    }
    const params = [];
    const valueSql = values
      .map((v) => {
        if (v.raw) return v.v;
        params.push(v.v);
        return `$${params.length}${v.cast ?? ""}`;
      })
      .join(", ");
    const pkCol = pkMap.get(tbl) ?? (tcols.find((c) => c.column_name === "id") ? "id" : null);
    const insert = names.length
      ? `INSERT INTO "${tbl}" (${names.map((n) => `"${n}"`).join(", ")}) VALUES (${valueSql}) ${pkCol ? `RETURNING "${pkCol}"` : ""}`
      : `INSERT INTO "${tbl}" DEFAULT VALUES ${pkCol ? `RETURNING "${pkCol}"` : ""}`;
    const res = await tx.unsafe(insert, params);
    seeded.set(tbl, { pkCol, id: pkCol && res.length ? res[0][pkCol] : null });
  }

  let progress = true;
  while (progress) {
    progress = false;
    for (const tbl of order) {
      if (done.has(tbl)) continue;
      const deps = tables
        .get(tbl)
        .filter((c) => c.is_nullable === "NO" && fkMap.get(`${tbl}.${c.column_name}`))
        .map((c) => fkMap.get(`${tbl}.${c.column_name}`).refTbl)
        .filter((r) => r !== tbl);
      if (!deps.every((d) => done.has(d))) continue;
      done.add(tbl);
      progress = true;
      try {
        await sql.begin(async (tx) => seedOne(tx, tbl));
      } catch (err) {
        skipped.push({ table: tbl, reason: String(err.message ?? err).split("\n")[0].slice(0, 160) });
      }
    }
  }
  // anything never attempted (circular NOT NULL FK chains)
  for (const tbl of order) {
    if (!done.has(tbl)) skipped.push({ table: tbl, reason: "circular NOT NULL FK dependency" });
  }

  return { seededCount: seeded.size, skipped };
}

// ------------------------------------------------------------------- smoke
async function smoke(sql, stage) {
  try {
    const present = await sql`
      SELECT 1 FROM information_schema.tables
      WHERE table_schema='public' AND table_name='tenants'`;
    if (present.length === 0) {
      log(`smoke ${stage}: skipped — tenants table does not exist at this depth (expected for full-depth rollback)`);
      return true;
    }
    const [row] = await sql`
      INSERT INTO tenants (name) VALUES (${"smoke-" + stage}) RETURNING id`;
    const [{ c }] = await sql`SELECT count(*)::int AS c FROM tenants WHERE id = ${row.id}`;
    if (c !== 1) throw new Error("smoke row not readable");
    await sql`DELETE FROM tenants WHERE id = ${row.id}`;
    log(`smoke ${stage}: INSERT/SELECT/DELETE on tenants OK (id ${row.id})`);
    return true;
  } catch (err) {
    fail(`smoke ${stage}: ${err.message}`);
    return false;
  }
}

// ----------------------------------------------- irreversible-note detection
function windowIrreversibleTables(windowTags) {
  const tables = new Set();
  const notes = [];
  for (const tag of windowTags) {
    const p = path.join(DOWN_DIR, `${tag}.down.sql`);
    if (!fs.existsSync(p)) continue;
    const text = fs.readFileSync(p, "utf8");
    for (const m of text.matchAll(/^--\s*IRREVERSIBLE:([^\n]*)$/gm)) {
      notes.push(`${tag}: ${m[1].trim()}`);
      for (const t of m[1].matchAll(/"([a-z0-9_]+)"/g)) tables.add(t[1]);
    }
  }
  return { tables, notes };
}

/**
 * Copy-style backfill migrations in the window: an up file that INSERTs into
 * a table whose paired down file DELETEs from that same table is a
 * copy/delete backfill (e.g. 0181 legacy-store convergence). After
 * rollback → upgrade-again such a migration legitimately RE-copies source
 * rows that appeared between the two forward passes — in this harness, the
 * generically seeded source-table rows — so GROWTH in exactly those tables
 * is expected. Shrinkage there, and any change elsewhere, still fails: an
 * unguarded duplicate-insert without a deleting down file keeps failing.
 */
function windowBackfillTables(windowTags) {
  const tables = new Set();
  for (const tag of windowTags) {
    const upPath = path.join(DRIZZLE_DIR, `${tag}.sql`);
    const downPath = path.join(DOWN_DIR, `${tag}.down.sql`);
    if (!fs.existsSync(upPath) || !fs.existsSync(downPath)) continue;
    const up = fs.readFileSync(upPath, "utf8");
    const down = fs.readFileSync(downPath, "utf8");
    const inserted = new Set(
      [...up.matchAll(/INSERT INTO\s+"([a-z0-9_]+)"/gi)].map((m) => m[1].toLowerCase()),
    );
    for (const m of down.matchAll(/DELETE FROM\s+"([a-z0-9_]+)"/gi)) {
      const t = m[1].toLowerCase();
      if (inserted.has(t)) tables.add(t);
    }
  }
  return tables;
}

// --------------------------------------------------------------------- main
async function main() {
  const primaryName = dbNameOf(url);
  const refName = primaryName + REF_DB_SUFFIX;
  const refUrl = withDb(url, refName);
  const adminUrl = withDb(url, "postgres");

  if (!/mig_verify|throwaway|_test_/.test(primaryName)) {
    console.error(
      `verify-reversibility: refusing to run against '${primaryName}' — use a throwaway database (name must contain mig_verify/throwaway/_test_).`
    );
    process.exit(1);
  }

  const total = entries.length;
  const steps = FULL ? total : K;
  const headMinusK = total - steps;
  log(`journal: ${total} migrations; rolling back K=${steps}${FULL ? " (FULL mode)" : ""}`);

  // (re)create throwaway DBs
  const admin = postgres(adminUrl, { max: 1, onnotice: () => {} });
  for (const name of [primaryName, refName]) {
    await admin.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await admin.unsafe(`CREATE DATABASE "${name}"`);
  }
  await admin.end({ timeout: 5 });
  log(`created throwaway databases: ${primaryName}, ${refName}`);

  // ---- (a) forward to HEAD
  let t0 = Date.now();
  await migrateTo(url, DRIZZLE_DIR);
  log(`stage a: primary migrated to HEAD (${total} migrations) in ${Date.now() - t0}ms`);

  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await smoke(sql, "post-upgrade");

    // ---- (b) seed
    t0 = Date.now();
    if (SEED) {
      const { seededCount, skipped } = await seedAll(sql);
      log(`stage b: seeded ${seededCount} tables in ${Date.now() - t0}ms; ${skipped.length} skipped`);
      if (skipped.length) {
        log(`  unseedable tables (listed, as designed):`);
        for (const s of skipped) log(`    - ${s.table}: ${s.reason}`);
      }
    } else {
      log("stage b: SEED=0 — schema-only mode, no data seeded");
    }

    // ---- (c) state A
    const stateA = await snapshot(sql);
    const seededTables = Object.entries(stateA.rowCounts).filter(([, c]) => c !== "0").length;
    log(`stage c: state A captured — ${stateA.tables.length} tables, ${seededTables} with rows, ${stateA.indexes.length} indexes, ${stateA.constraints.length} constraints, ${stateA.policies.length} policies, ${stateA.enums.length} enums`);

    // ---- (d) rollback K via the real runner
    t0 = Date.now();
    const runner = spawnSync(
      path.join(DB_ROOT, "node_modules", ".bin", "tsx"),
      [path.join(DB_ROOT, "src", "migrate-down.ts"), "--steps", String(steps), "--yes"],
      {
        cwd: DB_ROOT,
        env: { ...process.env, DATABASE_URL: url },
        stdio: ["ignore", "pipe", "pipe"],
        encoding: "utf8",
      }
    );
    process.stdout.write(runner.stdout ?? "");
    process.stderr.write(runner.stderr ?? "");
    if (runner.status !== 0) {
      fail(`stage d: migrate-down exited ${runner.status}`);
      throw new Error("rollback failed — see runner output above");
    }
    log(`stage d: rolled back ${steps} steps via src/migrate-down.ts in ${Date.now() - t0}ms`);
    await smoke(sql, "post-rollback");

    // bookkeeping must now hold HEAD-K rows
    const [{ c: bkCount }] = await sql`SELECT count(*)::int AS c FROM drizzle.__drizzle_migrations`;
    if (Number(bkCount) !== headMinusK) {
      fail(`bookkeeping row count after rollback = ${bkCount}, expected ${headMinusK}`);
    } else {
      log(`bookkeeping: drizzle.__drizzle_migrations has ${bkCount} rows (= HEAD-K) ✔`);
    }

    // ---- (e) reference DB @ HEAD-K, diff schemas
    const stateRolledBack = await snapshot(sql);
    let refDiff = 0;
    if (headMinusK > 0) {
      t0 = Date.now();
      const folder = truncatedMigrationsFolder(headMinusK);
      await migrateTo(refUrl, folder);
      const refSql = postgres(refUrl, { max: 1, onnotice: () => {} });
      const stateRef = await snapshot(refSql);
      await refSql.end({ timeout: 5 });
      refDiff = diffSchemas("rolled-back primary", stateRolledBack, `fresh @HEAD-${steps}`, stateRef);
      if (refDiff === 0) {
        log(`stage e: rolled-back schema == fresh HEAD-${steps} schema (0 differences) ✔  [ref migrated in ${Date.now() - t0}ms]`);
      } else {
        fail(`stage e: rolled-back schema differs from fresh HEAD-${steps} schema (${refDiff} differences)`);
      }
      fs.rmSync(folder, { recursive: true, force: true });
    } else {
      const leftovers = [
        ...stateRolledBack.tables.map((t) => `table ${t}`),
        ...stateRolledBack.enums.map((e) => `enum ${e.split("|")[0]}`),
        ...stateRolledBack.functions.map((f) => `function ${f.split("|")[0]}`),
        ...stateRolledBack.policies.map((p) => `policy ${p.split("|")[1]}`),
      ];
      if (leftovers.length)
        fail(`full rollback left ${leftovers.length} objects behind: ${leftovers.slice(0, 20).join(", ")}${leftovers.length > 20 ? " ..." : ""}`);
      else log("stage e: full rollback left zero public tables/enums/functions/policies ✔");
    }

    // ---- (f) upgrade again
    t0 = Date.now();
    await migrateTo(url, DRIZZLE_DIR);
    log(`stage f: re-applied forward to HEAD in ${Date.now() - t0}ms`);
    await smoke(sql, "post-reupgrade");

    // ---- (g) state B vs state A
    const stateB = await snapshot(sql);
    const schemaDiff = diffSchemas("state A (pre-rollback)", stateA, "state B (post-reupgrade)", stateB);
    if (schemaDiff === 0) log("stage g: schema A == schema B (0 differences) ✔");
    else fail(`stage g: schema A != schema B (${schemaDiff} differences)`);

    const windowTags = entries.slice(headMinusK).map((e) => e.tag);
    const tablesAtHeadMinusK = new Set(stateRolledBack.tables);
    const { tables: irreversibleTables, notes } = windowIrreversibleTables(windowTags);
    const backfillTables = windowBackfillTables(windowTags);
    const expectedLost = [];
    const expectedRegrown = [];
    const unexpectedLost = [];
    let preservedOk = 0;
    for (const [tbl, countA] of Object.entries(stateA.rowCounts)) {
      const countB = stateB.rowCounts[tbl];
      if (countB === countA) {
        preservedOk++;
        continue;
      }
      if (!tablesAtHeadMinusK.has(tbl)) {
        expectedLost.push(`${tbl}: ${countA} -> ${countB ?? "n/a"} (table dropped+recreated by the rollback window)`);
      } else if (irreversibleTables.has(tbl)) {
        expectedLost.push(`${tbl}: ${countA} -> ${countB ?? "n/a"} (covered by IRREVERSIBLE note in window down files)`);
      } else if (backfillTables.has(tbl) && countB != null && countB > countA) {
        expectedRegrown.push(`${tbl}: ${countA} -> ${countB} (copy backfill in window re-copied seeded source rows)`);
      } else {
        unexpectedLost.push(`${tbl}: ${countA} -> ${countB ?? "n/a"}`);
      }
    }
    log(`stage g: row counts — ${preservedOk} tables preserved exactly; ${expectedLost.length} expected-lost; ${expectedRegrown.length} expected-regrown; ${unexpectedLost.length} UNEXPECTED`);
    for (const e of expectedLost) log(`    expected-lost: ${e}`);
    for (const e of expectedRegrown) log(`    expected-regrown: ${e}`);
    for (const e of unexpectedLost) fail(`row count changed for preserved table — ${e}`);
    if (notes.length) {
      log(`  IRREVERSIBLE notes in window (${notes.length}):`);
      for (const n2 of notes) log(`    - ${n2}`);
    }
  } finally {
    await sql.end({ timeout: 5 });
  }

  if (failLog.length) {
    console.error(`\n[verify] RESULT: FAIL — ${failLog.length} problem(s):`);
    for (const f of failLog) console.error(`  ✖ ${f}`);
    process.exit(1);
  }
  console.log(`\n[verify] RESULT: PASS — upgrade → rollback(K=${steps}) → upgrade-again is clean.`);
}

main().catch((err) => {
  console.error("[verify] fatal:", err);
  process.exit(1);
});
