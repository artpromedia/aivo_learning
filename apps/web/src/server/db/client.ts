/**
 * Database client.
 *
 * Default driver is PGlite (in-process Postgres, persisted to a data dir) so the backend runs
 * and tests with zero external infra. Setting DATABASE_URL switches to managed Postgres 16
 * (postgres-js) — the only change needed for production. Schema is the source of truth; journaled
 * Drizzle migrations in ./migrations are applied on first connect.
 */
import path from "node:path";
import * as schema from "./schema";

export type Db = import("drizzle-orm/pglite").PgliteDatabase<typeof schema>;

const migrationsDir = () => path.join(process.cwd(), "src", "server", "db", "migrations");

/**
 * Whether to seed the demo (tenant-demo) data on first connect.
 * Never in production unless an operator explicitly opts in via AIVO_SEED_DEMO
 * (truthy: "1" / "true"). Keeps the demo tenant + blog posts out of prod DBs.
 */
export function shouldSeedDemo(): boolean {
  const flag = (process.env.AIVO_SEED_DEMO ?? "").toLowerCase();
  if (flag === "1" || flag === "true") return true;
  if (flag === "0" || flag === "false") return false;
  return process.env.NODE_ENV !== "production";
}

let _db: Db | null = null;
let _initPromise: Promise<Db> | null = null;

/**
 * A production learner platform must never silently run on the in-process
 * demo database: learner data would live (and die) inside one pod's
 * filesystem, and the whole adaptive pipeline (baseline placement, mastery
 * write-back, recommendations) would run against throwaway state. PGlite in
 * production is opt-in only, for the explicitly self-contained topology
 * (AIVO_ALLOW_PGLITE=1 — single-tenant demo boxes, e2e-realinfra containers).
 */
export function assertPgliteAllowed(): void {
  if (process.env.NODE_ENV !== "production") return;
  const optIn = (process.env.AIVO_ALLOW_PGLITE ?? "").toLowerCase();
  if (optIn === "1" || optIn === "true") return;
  throw new Error(
    "DATABASE_URL is not set in a production build. Refusing to fall back to the " +
      "in-process PGlite database — learner data would be ephemeral and invisible to " +
      "the platform services. Set DATABASE_URL (aivo-common-env), or set " +
      "AIVO_ALLOW_PGLITE=1 to explicitly run the self-contained demo topology.",
  );
}

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const postgres = (await import("postgres")).default;
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const client = postgres(url, { max: 10 });
    const db = drizzle(client, { schema }) as unknown as Db;
    try {
      await migrate(db as never, { migrationsFolder: migrationsDir() });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(
        `web-app migration failed: ${msg}. If DATABASE_URL points at the platform ` +
          "services' database (packages/db), give the web app its OWN database instead " +
          "(scripts/ops/provision-web-db.sh) — the BFF keeps a separate schema and " +
          "migration journal, and the two collide on shared tables.",
        { cause: err },
      );
    }
    return db;
  }
  assertPgliteAllowed();
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dataDir = process.env.PGLITE_DATA_DIR ?? path.join(process.cwd(), ".aivo-data");
  const client = new PGlite(dataDir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: migrationsDir() });
  return db;
}

/** App-wide singleton. Migrates + seeds (if empty) once, then reuses the connection. */
export async function getDb(): Promise<Db> {
  if (_db) return _db;
  if (!_initPromise) {
    _initPromise = (async () => {
      const db = await connect();
      // Demo/tenant-demo seed data must NEVER land in a production database.
      // Seed only in non-production, OR when an operator explicitly opts in via
      // AIVO_SEED_DEMO (e.g. to prime a staging/demo Postgres). A fresh prod DB
      // (NODE_ENV=production, flag unset) stays empty — no demo tenant, learners,
      // or blog posts.
      if (shouldSeedDemo()) {
        const { seedIfEmpty } = await import("./seed");
        await seedIfEmpty(db);
      }
      const { bootstrapSubscribers, bootstrapTransport } = await import("../bootstrap");
      bootstrapSubscribers();
      await bootstrapTransport(db); // no-op unless NATS_URL is set (P4)
      _db = db;
      return db;
    })();
  }
  return _initPromise;
}

/** Fresh, isolated in-memory database for tests (migrated, optionally seeded by the caller). */
export async function createTestDb(): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const client = new PGlite(); // in-memory
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: migrationsDir() });
  return db;
}
