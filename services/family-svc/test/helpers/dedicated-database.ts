/**
 * A fully migrated database of its own for a test that changes the schema.
 *
 * The certification leg runs this service's suites in parallel processes
 * against ONE database (scripts/ci/db-certification-manifest.json,
 * `concurrency`). Any DDL there is visible to — and locks against — every
 * other suite. A DROP TABLE is the worst case: Postgres also takes an
 * AccessExclusiveLock on every table the dropped one references (to remove
 * the FK's triggers there), so dropping a learner-keyed table exclusively
 * locks tenants, learners and users, and deadlocks any suite whose statement
 * already holds learners while its FK check still needs users/tenants
 * (CI job 126172054654: caregiver-invite-idor's learner insert against
 * care-support-evidence's 0351 rollback). A single transaction cannot close
 * that window; a separate database can — nothing else holds its relations.
 *
 * Created on the shared DATABASE_URL's server (CI and the local harness
 * connect as a role holding CREATEDB), migrated from scratch with the same
 * chain `provisionTestDatabase` applies to the shared database (about ten
 * seconds), and dropped when `fn` settles, whatever happened inside.
 */
export interface DedicatedDatabase {
  /** The migrated database, owner connection (the same kind the suite's shared `db` is). */
  db: import("@aivo/db").Database;
  /** Its connection URL, for a second client (e.g. a runtime-role login). */
  url: string;
  /** Its name on the server. */
  name: string;
}

export async function withDedicatedDatabase<T>(label: string, fn: (dedicated: DedicatedDatabase) => Promise<T>): Promise<T> {
  const { createDb, closeDb, provisionTestDatabase } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const { randomUUID } = await import("node:crypto");
  const base = new URL(process.env.DATABASE_URL as string);
  const tag = label.replace(/[^a-z0-9_]/gi, "_").toLowerCase();
  // Postgres identifiers are 63 bytes: <shared db>_<label>_<12 hex>.
  const name = `${base.pathname.replace(/^\//, "")}_${tag}_${randomUUID().replace(/-/g, "").slice(0, 12)}`.slice(-63);
  const url = new URL(base.toString());
  url.pathname = `/${name}`;
  // CREATE / DROP DATABASE cannot run inside a transaction; `execute` on a
  // plain connection is autocommit.
  const admin = createDb(base.toString());
  try {
    await admin.execute(sql.raw(`CREATE DATABASE "${name}"`));
  } finally {
    await closeDb(admin);
  }
  try {
    const { db, teardown } = await provisionTestDatabase(url.toString());
    try {
      return await fn({ db, url: url.toString(), name });
    } finally {
      await teardown();
    }
  } finally {
    const drop = createDb(base.toString());
    try {
      // FORCE terminates a straggling connection (e.g. a second client the
      // test opened and failed to close) instead of leaking the database.
      await drop.execute(sql.raw(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`));
    } finally {
      await closeDb(drop);
    }
  }
}
