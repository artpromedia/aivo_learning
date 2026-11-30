/**
 * DB-04: Enforce one global (tenant_id IS NULL) retention policy per data class.
 *
 * Verifies:
 *  - Deterministic ordering on PostgresRetentionPolicyStore reads
 *    (`updated_at DESC, id DESC`).
 *  - Global upserts target the partial unique index `(data_class) WHERE tenant_id IS NULL`.
 *  - Tenant-scoped upserts target `(data_class, tenant_id)` and preserve tenant overrides.
 *  - Migration 0472 reconciles existing duplicate global rows conservatively
 *    before adding `idx_retention_policies_global_class` (also verified against
 *    real Postgres when DATABASE_URL is configured).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createDb, retentionPolicies } from "@aivo/db";
import { PostgresRetentionPolicyStore } from "../services/catalog-store.js";

const REPO_ROOT = resolve(import.meta.dirname, "../../../..");
const dialect = new PgDialect();

describe("DB-04: global retention policy uniqueness & conflict-safe upserts", () => {
  it("orders reads deterministically and splits conflict targets for global vs tenant upserts", async () => {
    const capturedSelects: Array<{ hasOrderBy: boolean; orderSql: string }> = [];
    const capturedConflicts: Array<{ targetCols: string[]; targetWhereSql: string | null }> = [];

    const mockRow = {
      id: randomUUID(),
      tenantId: null,
      dataClass: "chat_logs",
      retentionDays: 365,
      disposition: "purge",
      legalHold: false,
      updatedById: null,
      updatedAt: new Date("2026-11-29T12:00:00Z"),
      createdAt: new Date("2026-11-29T12:00:00Z"),
    };

    const fakeDb = {
      select() {
        return {
          from() {
            let orderSql = "";
            const chain: any = {
              where() {
                return chain;
              },
              orderBy(...exprs: any[]) {
                orderSql = exprs.map((e) => dialect.sqlToQuery(e).sql).join(", ");
                return chain;
              },
              limit() {
                capturedSelects.push({ hasOrderBy: orderSql.length > 0, orderSql });
                return Promise.resolve([mockRow]);
              },
            };
            return chain;
          },
        };
      },
      insert() {
        return {
          values(vals: any) {
            return {
              onConflictDoUpdate(cfg: any) {
                const targets = Array.isArray(cfg.target) ? cfg.target : [cfg.target];
                const targetCols = targets.map((c: any) => c.name);
                const targetWhereSql = cfg.targetWhere
                  ? dialect.sqlToQuery(cfg.targetWhere).sql
                  : null;
                capturedConflicts.push({ targetCols, targetWhereSql });
                return {
                  returning() {
                    return Promise.resolve([
                      {
                        ...mockRow,
                        ...vals,
                        id: randomUUID(),
                        createdAt: vals.updatedAt,
                      },
                    ]);
                  },
                };
              },
            };
          },
        };
      },
    };

    const store = new PostgresRetentionPolicyStore(fakeDb);

    // 1. Read orders deterministically by updated_at DESC, id DESC.
    await store.getOverride("chat_logs", null);
    expect(capturedSelects).toHaveLength(1);
    expect(capturedSelects[0]!.hasOrderBy).toBe(true);
    expect(capturedSelects[0]!.orderSql).toContain('"updated_at" desc');
    expect(capturedSelects[0]!.orderSql).toContain('"id" desc');

    // 2. Global upsert targets (data_class) WHERE tenant_id IS NULL.
    const globalSaved = await store.upsert({
      dataClass: "chat_logs",
      tenantId: null,
      retentionDays: 730,
      disposition: "purge",
      legalHold: false,
    });
    expect(globalSaved.tenantId).toBeNull();
    expect(capturedConflicts[0]).toEqual({
      targetCols: ["data_class"],
      targetWhereSql: '"retention_policies"."tenant_id" IS NULL',
    });

    // 3. Tenant-scoped upsert targets (data_class, tenant_id) with no partial predicate.
    const tenantId = randomUUID();
    const tenantSaved = await store.upsert({
      dataClass: "chat_logs",
      tenantId,
      retentionDays: 180,
      disposition: "anonymize",
      legalHold: true,
    });
    expect(tenantSaved.tenantId).toBe(tenantId);
    expect(capturedConflicts[1]).toEqual({
      targetCols: ["data_class", "tenant_id"],
      targetWhereSql: null,
    });
  });

  it("includes conservative duplicate reconciliation and partial unique index in both migration chains", () => {
    const platformUp = readFileSync(
      resolve(REPO_ROOT, "packages/db/drizzle/0472_retention_policies_global_unique.sql"),
      "utf8",
    );
    const platformDown = readFileSync(
      resolve(REPO_ROOT, "packages/db/drizzle/down/0472_retention_policies_global_unique.down.sql"),
      "utf8",
    );
    const serviceUp = readFileSync(
      resolve(
        REPO_ROOT,
        "services/data-governance-svc/src/db/migrations/0004_retention_policies_global_unique.sql",
      ),
      "utf8",
    );

    for (const sqlText of [platformUp, serviceUp]) {
      expect(sqlText).toContain("BOOL_OR(legal_hold)");
      expect(sqlText).toContain("BOOL_OR(retention_days IS NULL)");
      expect(sqlText).toContain("MAX(retention_days)");
      expect(sqlText).toContain("CREATE UNIQUE INDEX IF NOT EXISTS \"idx_retention_policies_global_class\"");
      expect(sqlText).toContain('WHERE "tenant_id" IS NULL');
    }
    expect(platformDown).toContain('DROP INDEX IF EXISTS "idx_retention_policies_global_class"');
  });
});

// Real Postgres integration test (runs in CI DB-backed job).
const URL = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || "";
if (process.env.AIVO_REQUIRE_REAL_DB === "1" && !URL) {
  throw new Error("DB-04 suite requires real Postgres when AIVO_REQUIRE_REAL_DB=1");
}
const describeIfRealDb = URL ? describe : describe.skip;

describeIfRealDb("DB-04 (real Postgres): partial unique index & conflict-safe global upserts", () => {
  it("updates the single global row in place while keeping tenant overrides independent", async () => {
    const db = createDb(URL);
    const store = new PostgresRetentionPolicyStore(db);
    const dataClass = `db04_test_${randomUUID().slice(0, 8)}`;
    const tenantA = randomUUID();
    try {
      await store.upsert({
        dataClass,
        tenantId: null,
        retentionDays: 365,
        disposition: "purge",
        legalHold: false,
      });
      await store.upsert({
        dataClass,
        tenantId: null,
        retentionDays: 1095,
        disposition: "anonymize",
        legalHold: true,
      });
      await store.upsert({
        dataClass,
        tenantId: tenantA,
        retentionDays: 180,
        disposition: "purge",
        legalHold: false,
      });

      const globalRows = await db.execute(
        sql`SELECT count(*)::int AS count FROM retention_policies WHERE data_class = ${dataClass} AND tenant_id IS NULL`,
      );
      expect(Number((globalRows as any)[0].count)).toBe(1);

      const globalPolicy = await store.getOverride(dataClass, null);
      expect(globalPolicy?.retentionDays).toBe(1095);
      expect(globalPolicy?.legalHold).toBe(true);
      expect(globalPolicy?.disposition).toBe("anonymize");

      const tenantPolicy = await store.getOverride(dataClass, tenantA);
      expect(tenantPolicy?.tenantId).toBe(tenantA);
      expect(tenantPolicy?.retentionDays).toBe(180);
      expect(tenantPolicy?.legalHold).toBe(false);
    } finally {
      await db.execute(sql`DELETE FROM retention_policies WHERE data_class = ${dataClass}`);
    }
  });
});
