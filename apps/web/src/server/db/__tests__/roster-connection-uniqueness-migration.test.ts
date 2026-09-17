/**
 * Migration 0061_roster_connection_uniqueness — executable evidence (B02).
 * The pre-fix first-connect was select-then-insert with no DB guarantee, so
 * two racing requests minted two mirror rows for one (tenant, provider).
 * This proves, on real rows:
 *   • the chain applies 0061 and the unique index exists;
 *   • the dedupe keeps the upstream-linked row over an unlinked one, and the
 *     oldest when none is linked — deterministically, not arbitrarily;
 *   • after the migration a duplicate insert FAILS, and the service's
 *     ON CONFLICT DO NOTHING first-connect no-ops instead of duplicating.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sql, and, eq } from "drizzle-orm";
import { createTestDb } from "../client";
import * as s from "../schema";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const UP = path.join(HERE, "../migrations/0061_roster_connection_uniqueness.sql");

const statements = (file: string): string[] =>
  fs
    .readFileSync(file, "utf8")
    .split("--> statement-breakpoint")
    .map((stmt) => stmt.trim())
    .filter(Boolean);

describe("0061_roster_connection_uniqueness", () => {
  it("dedupes race-minted mirror rows (linked wins, then oldest) and enforces one row per tenant+provider", async () => {
    const db = await createTestDb(); // full chain, 0061 included

    const indexExists = async () =>
      (
        await db.execute(
          sql`SELECT indexname FROM pg_indexes WHERE tablename = 'roster_connections' AND indexname = 'roster_conn_tenant_provider_uq'`,
        )
      ).rows.length === 1;
    expect(await indexExists()).toBe(true);

    // Recreate the pre-0061 world: no index, race-minted duplicates exactly
    // as the old select-then-insert produced them.
    await db.execute(sql.raw(`DROP INDEX "roster_conn_tenant_provider_uq"`));
    const T = "tenant-b02";
    await db.execute(
      sql.raw(`
        INSERT INTO roster_connections (id, tenant_id, provider, name, connected, remote_connection_id, created_at) VALUES
          -- google_classroom: the OLDER row is unlinked; the NEWER one carries
          -- the upstream uuid. The linked row must survive (age alone loses).
          ('gc-unlinked', '${T}', 'google_classroom', 'Google Classroom', false, NULL,          '2026-09-01T00:00:00Z'),
          ('gc-linked',   '${T}', 'google_classroom', 'Google Classroom', false, 'conn-uuid-1', '2026-09-02T00:00:00Z'),
          -- clever: neither linked — the oldest survives.
          ('cl-old', '${T}', 'clever', 'Clever', false, NULL, '2026-08-01T00:00:00Z'),
          ('cl-new', '${T}', 'clever', 'Clever', true,  NULL, '2026-08-05T00:00:00Z'),
          -- another tenant's row for the same provider is untouched.
          ('gc-other', 'tenant-other', 'google_classroom', 'Google Classroom', false, NULL, '2026-09-03T00:00:00Z')
      `),
    );

    for (const stmt of statements(UP)) await db.execute(sql.raw(stmt));
    expect(await indexExists()).toBe(true);

    const ids = (
      await db.select({ id: s.rosterConnections.id }).from(s.rosterConnections)
    ).map((r) => r.id).sort();
    expect(ids).toEqual(["cl-old", "gc-linked", "gc-other"]);

    // The guarantee the service now leans on: a raw duplicate insert fails…
    await expect(
      db.execute(
        sql.raw(
          `INSERT INTO roster_connections (id, tenant_id, provider, name) VALUES ('gc-dupe', '${T}', 'google_classroom', 'Google Classroom')`,
        ),
      ),
    ).rejects.toThrow(/roster_conn_tenant_provider_uq|duplicate key/i);

    // …and the first-connect insert (ON CONFLICT DO NOTHING on the index's
    // columns, as connectIntegration issues it) loses quietly: no new row,
    // no returned row — the caller re-reads the winner.
    const raced = await db
      .insert(s.rosterConnections)
      .values({
        tenantId: T,
        provider: "google_classroom",
        name: "Google Classroom",
        connected: false,
      })
      .onConflictDoNothing({
        target: [s.rosterConnections.tenantId, s.rosterConnections.provider],
      })
      .returning();
    expect(raced).toEqual([]);
    const winners = await db
      .select()
      .from(s.rosterConnections)
      .where(
        and(
          eq(s.rosterConnections.tenantId, T),
          eq(s.rosterConnections.provider, "google_classroom"),
        ),
      );
    expect(winners).toHaveLength(1);
    expect(winners[0].id).toBe("gc-linked");

    // Idempotent: re-running the UP changes nothing further.
    for (const stmt of statements(UP)) await db.execute(sql.raw(stmt));
    expect(
      (await db.select({ id: s.rosterConnections.id }).from(s.rosterConnections)).length,
    ).toBe(3);
  }, 120_000);
});
