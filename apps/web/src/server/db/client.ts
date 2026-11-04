/**
 * Database client.
 *
 * Default driver is PGlite (in-process Postgres, persisted to a data dir) so the backend runs
 * and tests with zero external infra. Setting DATABASE_URL switches to managed Postgres 16
 * (postgres-js) — the only change needed for production. Schema is the source of truth; journaled
 * Drizzle migrations in ./migrations are applied on first connect.
 */
import path from "node:path";
import { configureEnrollmentPolicy } from "@aivo/billing-entitlements/qualification";
import * as schema from "./schema";

export type Db = import("drizzle-orm/pglite").PgliteDatabase<typeof schema>;

const migrationsDir = () => path.join(process.cwd(), "src", "server", "db", "migrations");

/**
 * Whether to seed the demo (tenant-demo) data on first connect.
 * UNCONDITIONALLY false in production and staging — there is no operator
 * override (the former AIVO_SEED_DEMO escape hatch is removed). Demo data
 * belongs to development topologies and test entry points only.
 *
 * SEC-3: an allowlist, not a denylist — NODE_ENV must be EXPLICITLY
 * "development" or "test", and AIVO_DEPLOY_ENV (when set) too. An unset or
 * unknown NODE_ENV no longer seeds.
 */
export function shouldSeedDemo(): boolean {
  // Widened: the platform deploys with NODE_ENV=staging, which Next's
  // ambient union ("development" | "production" | "test") does not model.
  const env: string | undefined = process.env.NODE_ENV;
  const deploy = (process.env.AIVO_DEPLOY_ENV ?? "").trim();
  const local = env === "development" || env === "test";
  return local && (deploy === "" || deploy === "development" || deploy === "test");
}

/**
 * Singleton state lives on globalThis, NOT at module scope. `next dev`
 * compiles routes on demand and each compilation can instantiate a fresh
 * copy of this module (observed in CI: the same route recompiled at 1858
 * then 4186 modules); with module-scoped state every copy booted its own
 * PGlite over the same data dir, and the contending WASM instances died
 * with the fatal Emscripten "Aborted()". globalThis is process-wide, so
 * all copies share the one instance.
 */
interface DbSingleton {
  db: Db | null;
  init: Promise<Db> | null;
}
const state: DbSingleton = ((globalThis as { __aivoWebDb?: DbSingleton }).__aivoWebDb ??= {
  db: null,
  init: null,
});

/**
 * Dev/e2e-only resilience for the PGlite path. Emscripten's fatal
 * "Aborted()" kills the WASM instance for good; without recovery the
 * singleton keeps handing out a dead database and EVERY later request
 * 500s until the server restarts (observed as one mid-run abort turning
 * the whole sign-in E2E red). Detect the fatal on any query/exec/
 * transaction, drop the singleton, and let the next request rebuild a
 * fresh instance over the same data dir. The failing request itself
 * still errors honestly — nothing is retried or fabricated here.
 */
export function wirePgliteAbortRecovery(client: {
  close(): Promise<void>;
  [method: string]: unknown;
}): void {
  const isFatalAbort = (err: unknown): boolean =>
    err instanceof Error && err.message.includes("Aborted(");
  for (const method of ["query", "exec", "transaction"]) {
    const original = client[method];
    if (typeof original !== "function") continue;
    const bound = (original as (...args: unknown[]) => Promise<unknown>).bind(client);
    client[method] = async (...args: unknown[]) => {
      try {
        return await bound(...args);
      } catch (err) {
        if (isFatalAbort(err)) {
          state.db = null;
          state.init = null;
          void client.close().catch(() => undefined);
        }
        throw err;
      }
    };
  }
}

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
  wirePgliteAbortRecovery(client as never);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: migrationsDir() });
  return db;
}

/** App-wide singleton. Migrates + seeds (if empty) once, then reuses the connection. */
export async function getDb(): Promise<Db> {
  if (state.db) return state.db;
  if (!state.init) {
    const init = (async () => {
      const db = await connect();
      await configureEnrollmentPolicy(db, process.env, { service: "web" });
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
      state.db = db;
      return db;
    })();
    state.init = init;
    // A rejected init must not be cached: the caller sees the error, but the
    // NEXT request gets a fresh connect attempt instead of the same dead promise.
    init.catch(() => {
      if (state.init === init) state.init = null;
    });
  }
  return state.init;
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
