/**
 * Schema ↔ migration parity — every drizzle-mapped column must exist after
 * applying the full journaled migration set.
 *
 * Drizzle emits EVERY mapped column on inserts (unspecified ones as
 * `default`) and bare selects, so a column declared in src/schema/* without
 * a backing migration breaks every write and unprojected read of that table
 * at runtime — on a database that is fully up to date. This has shipped
 * twice: 0178 added revision-provenance columns to four tables but the
 * schema declared them on gradebook_entries too (closed by 0184), and
 * evidence_bundles gained storage_uri/retention_until in code only (closed
 * by 0185). This test makes the drift a CI failure instead of a production
 * incident.
 *
 * Boots a real Postgres (testcontainer, or AIVO_TEST_DATABASE_URL when CI
 * provisions one), applies the FULL migration set, then asserts every
 * pgTable export in the package maps onto a real table and real columns.
 * Skips cleanly when no Docker/Postgres is reachable — same convention as
 * the RLS backstop suite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { getTableColumns, getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import * as schema from "../index.js";

let dbColumns: Map<string, Set<string>> | null = null;
let stopContainer: (() => Promise<void>) | null = null;
let skipReason = "";

async function resolveUrl(): Promise<string | null> {
  if (process.env.AIVO_TEST_DATABASE_URL) return process.env.AIVO_TEST_DATABASE_URL;
  try {
    const { PostgreSqlContainer } = await import("@testcontainers/postgresql");
    const container = await new PostgreSqlContainer("postgres:16").start();
    stopContainer = async () => {
      await container.stop();
    };
    return container.getConnectionUri();
  } catch {
    return null;
  }
}

beforeAll(async () => {
  const url = await resolveUrl();
  if (!url) {
    skipReason = "no Docker/Postgres reachable (set AIVO_TEST_DATABASE_URL or start Docker)";
    return;
  }

  const client = postgres(url, { max: 1 });
  const here = path.dirname(fileURLToPath(import.meta.url));
  await migrate(drizzle(client), {
    migrationsFolder: path.resolve(here, "..", "..", "drizzle"),
  });
  const rows = await client<{ table_name: string; column_name: string }[]>`
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
  `;
  dbColumns = new Map();
  for (const r of rows) {
    let cols = dbColumns.get(r.table_name);
    if (!cols) dbColumns.set(r.table_name, (cols = new Set()));
    cols.add(r.column_name);
  }
  await client.end({ timeout: 5 });
}, 180_000);

afterAll(async () => {
  await stopContainer?.();
});

describe("drizzle schema ↔ journaled migrations", () => {
  it("every mapped table and column exists in a fully-migrated database", (ctx) => {
    if (!dbColumns) return ctx.skip(skipReason);

    const drift: string[] = [];
    for (const table of Object.values(schema)) {
      if (!is(table, PgTable)) continue;
      const tableName = getTableName(table);
      const cols = dbColumns.get(tableName);
      if (!cols) {
        drift.push(`table "${tableName}" is mapped in src/schema but created by no migration`);
        continue;
      }
      for (const column of Object.values(getTableColumns(table))) {
        if (!cols.has(column.name)) {
          drift.push(`column "${tableName}"."${column.name}" is mapped in src/schema but added by no migration`);
        }
      }
    }
    expect(drift, drift.join("\n")).toEqual([]);
  });
});
