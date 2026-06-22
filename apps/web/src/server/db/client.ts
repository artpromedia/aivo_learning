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

let _db: Db | null = null;
let _initPromise: Promise<Db> | null = null;

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const postgres = (await import("postgres")).default;
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const client = postgres(url, { max: 10 });
    const db = drizzle(client, { schema }) as unknown as Db;
    await migrate(db as never, { migrationsFolder: migrationsDir() });
    return db;
  }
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
      const { seedIfEmpty } = await import("./seed");
      await seedIfEmpty(db);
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
