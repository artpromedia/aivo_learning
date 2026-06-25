/**
 * Lazy Postgres client for the help-center store. Only created when DATABASE_URL
 * is set; otherwise everything falls back to the file store (src/lib/store.ts).
 * The schema is applied best-effort on first use (the migration is idempotent —
 * CREATE … IF NOT EXISTS); if the DB was already migrated by the platform job,
 * the statements are no-ops.
 */
import postgres from "postgres";
import { promises as fs } from "node:fs";
import path from "node:path";

type Sql = ReturnType<typeof postgres>;

let client: Sql | null = null;
let schemaReady: Promise<void> | null = null;

/** The postgres client, or null when no DATABASE_URL is configured. */
export function getDb(): Sql | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  if (!client) {
    client = postgres(url, { max: 5, idle_timeout: 20 });
  }
  return client;
}

export function hasDb(): boolean {
  return !!process.env.DATABASE_URL;
}

/** Apply the help-center schema once per process (idempotent). */
export async function ensureSchema(): Promise<void> {
  const sql = getDb();
  if (!sql) return;
  if (!schemaReady) {
    schemaReady = (async () => {
      const candidates = [
        path.join(process.cwd(), "apps/help-center/src/server/db/migrations/0001_help_center.sql"),
        path.join(process.cwd(), "src/server/db/migrations/0001_help_center.sql"),
      ];
      for (const p of candidates) {
        try {
          const ddl = await fs.readFile(p, "utf8");
          await sql.unsafe(ddl);
          return;
        } catch {
          /* try the next candidate path */
        }
      }
      // Migration file not found at runtime → assume the DB was migrated externally.
    })();
  }
  return schemaReady;
}
