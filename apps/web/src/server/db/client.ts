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
 * UNCONDITIONALLY false in production and staging — there is no operator
 * override (the former AIVO_SEED_DEMO escape hatch is removed). Demo data
 * belongs to development topologies and test entry points only.
 */
export function shouldSeedDemo(): boolean {
  // Widened: the platform deploys with NODE_ENV=staging, which Next's
  // ambient union ("development" | "production" | "test") does not model.
  const env: string | undefined = process.env.NODE_ENV;
  return env !== "production" && env !== "staging";
}

let _db: Db | null = null;
let _initPromise: Promise<Db> | null = null;

/**
 * A production learner platform must never run on the in-process demo
 * database: learner data would live (and die) inside one pod's filesystem,
 * and the whole adaptive pipeline (baseline placement, mastery write-back,
 * recommendations) would run against throwaway state. Production AND
 * staging therefore reject PGlite UNCONDITIONALLY — the former
 * AIVO_ALLOW_PGLITE operator override is removed. PGlite remains available
 * only in development and in the test-only `createTestDb` entry point.
 */
export function assertPgliteAllowed(): void {
  const env: string | undefined = process.env.NODE_ENV;
  if (env !== "production" && env !== "staging") return;
  throw new Error(
    `DATABASE_URL is not set in a ${env} build. Refusing to fall back to the ` +
      "in-process PGlite database — learner data would be ephemeral and invisible to " +
      "the platform services. Set DATABASE_URL (provisioned via Vault → External " +
      "Secrets Operator; see infra/terraform and docs/devops/environment-credential-matrix.json). " +
      "There is no override.",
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
