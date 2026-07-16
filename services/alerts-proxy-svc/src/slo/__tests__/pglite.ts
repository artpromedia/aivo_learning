/**
 * PGlite-backed test database for the SLO persistence suite.
 *
 * Creates an in-memory Postgres (PGlite), provisions the
 * service_runtime_state table (normally owned by packages/db migration
 * 0050/drizzle-0070) and applies the REAL forward migration SQL from
 * packages/db/migrations/0054_slo_normalized.sql, so the tests exercise the
 * exact DDL + data migration that production runs.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DB_PKG = path.resolve(HERE, "../../../../../packages/db");
const FORWARD_MIGRATION = path.join(DB_PKG, "migrations", "0054_slo_normalized.sql");
const DOWN_MIGRATION = path.join(DB_PKG, "migrations", "down", "0054_slo_normalized.down.sql");

export const SERVICE_RUNTIME_STATE_DDL = `
  CREATE TABLE IF NOT EXISTS service_runtime_state (
    service TEXT PRIMARY KEY,
    state JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
`;

/** The legacy service-local sketch (0001_slo_budget.sql) some DBs carry. */
export const LEGACY_SLO_TABLES_DDL = `
  CREATE TABLE IF NOT EXISTS slos (
    id              TEXT PRIMARY KEY,
    service         TEXT NOT NULL,
    tenant_id       TEXT,
    name            TEXT NOT NULL,
    target          DOUBLE PRECISION NOT NULL CHECK (target > 0 AND target < 1),
    window_days     INTEGER NOT NULL DEFAULT 30,
    indicator_query TEXT NOT NULL DEFAULT '',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS slo_observations (
    service     TEXT NOT NULL,
    tenant_id   TEXT NOT NULL DEFAULT '',
    good_events BIGINT NOT NULL DEFAULT 0,
    bad_events  BIGINT NOT NULL DEFAULT 0,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (service, tenant_id)
  );
`;

export function forwardMigrationSql(): string {
  return fs.readFileSync(FORWARD_MIGRATION, "utf8");
}

export function downMigrationSql(): string {
  return fs.readFileSync(DOWN_MIGRATION, "utf8");
}

export async function applyForwardMigration(pglite: PGlite): Promise<void> {
  await pglite.exec(forwardMigrationSql());
}

export async function applyDownMigration(pglite: PGlite): Promise<void> {
  await pglite.exec(downMigrationSql());
}

export interface TestDb {
  pglite: PGlite;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any;
  close: () => Promise<void>;
}

/** Fresh in-memory database with the normalized SLO schema applied. */
export async function createTestDb(): Promise<TestDb> {
  const pglite = new PGlite();
  await pglite.exec(SERVICE_RUNTIME_STATE_DDL);
  await applyForwardMigration(pglite);
  const db = drizzle(pglite);
  return { pglite, db, close: () => pglite.close() };
}

/** A second, independent drizzle handle over the SAME database — models a
 *  second service replica sharing Postgres. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function secondHandle(t: TestDb): any {
  return drizzle(t.pglite);
}
