/**
 * Helpers for the release-certification full-stack launcher
 * (e2e/fullstack/launcher.ts). The launcher lives outside the pnpm
 * workspace, so it imports THIS file by relative path — every bare import
 * here (postgres) then resolves through packages/db's own dependency
 * graph, keeping the launcher free of duplicated drivers.
 */
import postgres from "postgres";

/** CREATE DATABASE IF NOT EXISTS, via the maintenance database. */
export async function ensureDatabase(pgBase: string, name: string): Promise<void> {
  const sql = postgres(`${pgBase}/postgres`, { max: 1 });
  try {
    const exists = await sql`SELECT 1 FROM pg_database WHERE datname = ${name}`;
    if (exists.length === 0) await sql.unsafe(`CREATE DATABASE "${name}"`);
  } finally {
    await sql.end();
  }
}

/**
 * Pull identity-svc outbox rows that already FAILED back to "due now", so
 * the certification sidecar can walk the retry ladder deterministically
 * even when the service's own cron applied the production 30s backoff.
 * Timing lever only — attempt outcomes stay entirely real.
 */
export async function forceFailedIdentityOutboxDue(databaseUrl: string): Promise<number> {
  const sql = postgres(databaseUrl, { max: 1 });
  try {
    const rows = await sql`
      UPDATE adaptive_event_outbox
      SET next_attempt_at = now()
      WHERE source_service = 'identity-svc' AND status = 'failed'
      RETURNING id`;
    return rows.length;
  } finally {
    await sql.end();
  }
}
