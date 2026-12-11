import { sql } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";

// 0052 is older than 0051 by timestamp. Drizzle compares all pending entries
// with the highest timestamp from the previous run. Keep the original journal
// and SQL immutable, and make only this reviewed exception to that rule.
const ANALYTICS = 52;
const PREDECESSOR = 1787616100000;
const TIMESTAMP = 1787616000002;
const CHECKSUM = "982ce9bb5c1bf8df60d734330110b22aff73298684846d7df8d55602ff790509";

// Postgres.js returns an array. PGlite returns a result with a rows property.
async function rows(tx, query) {
  const result = await tx.execute(query);
  return result.rows ?? result;
}

export function validateWebHistory(files, history) {
  const positions = new Map(files.map((file, index) => [file.folderMillis, index]));
  if (positions.size !== files.length) throw new Error("Duplicate timestamp in web journal");
  let maxTimestamp = -Infinity;
  for (const [index, file] of files.entries()) {
    if (
      !Number.isSafeInteger(file.folderMillis) ||
      (index !== ANALYTICS && file.folderMillis <= maxTimestamp)
    ) {
      throw new Error("Unexpected web journal timestamp at " + index);
    }
    maxTimestamp = Math.max(maxTimestamp, file.folderMillis);
  }
  const applied = new Set();
  let last = -1;
  for (const row of history) {
    const index = positions.get(Number(row.created_at));
    if (index === undefined || applied.has(index)) {
      throw new Error("Unexpected or duplicate web migration in database");
    }
    if (files[index].hash !== row.hash)
      throw new Error("Web migration checksum mismatch at " + index);
    applied.add(index);
    last = Math.max(last, index);
  }
  for (let i = 0; i < last; i++) {
    if (!applied.has(i) && i !== ANALYTICS) throw new Error("Unexpected web migration gap at " + i);
  }
  return applied;
}

// Every CREATE in 0052 uses IF NOT EXISTS. Never allow a partial or conflicting
// installation to masquerade as a successful migration, even for an empty ledger.
// Check the column contracts and index keys, not just the relation names.
// Each signature lists the columns in the order the reviewed SQL declares.
const columns = {
  product_analytics_events:
    "id session_id user_id? name schema_version platform app_version build_number locale occurred_at:timestamptz props idempotency_key created_at:timestamptz",
  analytics_experiments: "id name variants active:bool metrics_doc created_at:timestamptz",
  analytics_experiment_assignments: "id session_id experiment_id variant assigned_at:timestamptz",
};
const indexes = {
  product_analytics_events_pkey: "unique product_analytics_events(id)",
  analytics_experiments_pkey: "unique analytics_experiments(id)",
  analytics_experiment_assignments_pkey: "unique analytics_experiment_assignments(id)",
  analytics_experiments_name_unique: "unique analytics_experiments(name)",
  product_analytics_idem_idx: "unique product_analytics_events(idempotency_key)",
  product_analytics_session_idx: "product_analytics_events(session_id,occurred_at)",
  product_analytics_name_idx: "product_analytics_events(name,occurred_at)",
  product_analytics_user_idx: "product_analytics_events(user_id)",
  analytics_assignment_idx: "unique analytics_experiment_assignments(session_id,experiment_id)",
};

async function checkObjects(tx, installed) {
  const expected = { ...columns, ...indexes };
  const names = Object.keys(expected);
  const found = await rows(
    tx,
    sql`
    SELECT c.relname,
      CASE WHEN c.relkind = 'r' THEN (
        SELECT string_agg(a.attname ||
          CASE WHEN t.typname = 'text' THEN '' ELSE ':' || t.typname END ||
          CASE WHEN a.attnotnull THEN '' ELSE '?' END, ' ' ORDER BY a.attnum)
        FROM pg_catalog.pg_attribute a
        JOIN pg_catalog.pg_type t ON t.oid = a.atttypid
        WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
      ) WHEN c.relkind = 'i' AND i.indisvalid AND i.indpred IS NULL THEN
        (CASE WHEN i.indisunique THEN 'unique ' ELSE '' END) || parent.relname ||
        '(' || (SELECT string_agg(a.attname, ',' ORDER BY k.pos)
          FROM unnest(i.indkey) WITH ORDINALITY AS k(attnum, pos)
          JOIN pg_catalog.pg_attribute a ON a.attrelid = parent.oid AND a.attnum = k.attnum) || ')'
      END AS signature
    FROM pg_catalog.pg_class c
    LEFT JOIN pg_catalog.pg_index i ON i.indexrelid = c.oid
    LEFT JOIN pg_catalog.pg_class parent ON parent.oid = i.indrelid
    WHERE c.relnamespace = current_schema()::regnamespace
      AND c.relname IN (${sql.join(
        names.map((name) => sql`${name}`),
        sql`, `,
      )})`,
  );
  const complete =
    found.length === names.length && found.every((row) => row.signature === expected[row.relname]);
  if (installed ? !complete : found.length !== 0) {
    throw new Error("0052_product_analytics schema conflicts with migration history");
  }
}

async function history(tx) {
  const [row] = await rows(tx, sql`SELECT to_regclass('drizzle.__drizzle_migrations') AS ledger`);
  if (!row.ledger) return [];
  return rows(tx, sql`SELECT hash, created_at FROM drizzle.__drizzle_migrations`);
}

/**
 * Both the web app and the Postgres migration cycle call this entry point.
 * The driver migrator still owns initial install and ordinary forward work.
 */
export async function migrateWeb(db, migrationsFolder, migrate) {
  const config = { migrationsFolder };
  const files = readMigrationFiles(config);
  const analytics = files[ANALYTICS];
  if (
    analytics &&
    (analytics.hash !== CHECKSUM ||
      analytics.folderMillis !== TIMESTAMP ||
      files[ANALYTICS - 1].folderMillis !== PREDECESSOR)
  ) {
    throw new Error("Unrecognized 0052_product_analytics migration");
  }
  await db.transaction(async (tx) => {
    // Concurrent repair attempts must observe the committed result of the first.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(161873, 52)`);
    const applied = validateWebHistory(files, await history(tx));
    if (!analytics) return;
    await checkObjects(tx, applied.has(ANALYTICS));
    if (!applied.has(ANALYTICS - 1) || applied.has(ANALYTICS)) return;

    // Covers both a 52-entry baseline and the hole in an already upgraded DB.
    // Like Drizzle, execute the file's exact statements and record its digest
    // only after they succeed. Any error rolls back both DDL and bookkeeping.
    for (const statement of analytics.sql) await tx.execute(sql.raw(statement));
    await checkObjects(tx, true);
    await tx.execute(sql`
      INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
      VALUES (${analytics.hash}, ${analytics.folderMillis})`);
  });

  await migrate(db, config);
  const applied = validateWebHistory(files, await history(db));
  if (applied.size !== files.length) throw new Error("Web migration history is incomplete");
  if (analytics) await checkObjects(db, true);
}
