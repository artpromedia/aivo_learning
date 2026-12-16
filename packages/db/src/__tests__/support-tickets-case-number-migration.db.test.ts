/**
 * S9 (B6.1): Migration 0513 (`support_tickets_case_number_and_sla`) against
 * REAL Postgres, running the statement text of the migration file itself.
 *
 * Production is at 0511. If any support_tickets row belongs to a user under a
 * `privacy_erasure_fences` hold when 0513 backfills `case_number`, the
 * `aivo_privacy_erasure_fence` BEFORE UPDATE trigger refuses the UPDATE with
 * SQLSTATE 23514 (`subject_erasure_fenced`) and rolls back the migration run.
 *
 * Six pinned cases (from lead-status.md S9 review):
 *   1. Fenced user's ticket in the fence's tenant -> keeps case_number NULL
 *   2. Same fenced user's ticket with tenant_id NULL -> keeps case_number NULL
 *   3. Same user in another tenant -> numbered SUP-000001
 *   4. Ticket with user_id NULL -> numbered SUP-000002
 *   5. Other user 1's ticket -> numbered SUP-000003
 *   6. Other user 2's ticket -> numbered SUP-000004
 *   + Post-migration ticket insert -> automatically gets SUP-000005
 *
 * Runs inside a rolled-back transaction so no rows or schema changes persist.
 * Needs a MIGRATED database: AIVO_TEST_DATABASE_URL first, then DATABASE_URL.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres, { type Sql, type TransactionSql } from "postgres";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the 0513 migration suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const UP = readFileSync(
  path.join(DB_ROOT, "drizzle/0513_support_tickets_case_number_and_sla.sql"),
  "utf8",
);

const ROLLBACK = new Error("rollback (test)");
async function rolledBack(sql: Sql, fn: (tx: TransactionSql) => Promise<void>): Promise<void> {
  try {
    await sql.begin(async (tx) => {
      await fn(tx);
      throw ROLLBACK;
    });
  } catch (err) {
    if (err !== ROLLBACK) throw err;
  }
}

describe.skipIf(!url)("0513_support_tickets_case_number_and_sla (S9 privacy-fence guard)", () => {
  let sql: Sql;

  beforeAll(() => {
    sql = postgres(url!, { max: 2, onnotice: () => {} });
  });

  afterAll(async () => {
    await sql?.end();
  });

  it("skips fenced users' tickets in the fenced tenant or with NULL tenant while numbering all other tickets deterministically", async () => {
    await rolledBack(sql, async (tx) => {
      // Clear any existing tickets and revert 0513 artifacts inside this rolled-back tx
      // so we execute 0513 from the exact pre-0513 table state.
      await tx.unsafe(`
        DELETE FROM "support_tickets";
        DROP INDEX IF EXISTS "idx_support_tickets_case_number";
        ALTER TABLE "support_tickets"
          DROP COLUMN IF EXISTS "case_number",
          DROP COLUMN IF EXISTS "first_response_at";
        DROP SEQUENCE IF EXISTS "support_ticket_number_seq";
      `);

      const tenantA = randomUUID();
      const tenantB = randomUUID();
      const fencedUser = randomUUID();
      const otherUser1 = randomUUID();
      const otherUser2 = randomUUID();
      const policyProposer = randomUUID();
      const policyId = randomUUID();
      const jobId = randomUUID();

      await tx`
        INSERT INTO tenants (id, name, type)
        VALUES
          (${tenantA}, 'S9 Tenant A', 'B2C_FAMILY'),
          (${tenantB}, 'S9 Tenant B', 'B2C_FAMILY')
      `;

      await tx`
        INSERT INTO users (id, tenant_id, email, name, role, password_hash)
        VALUES
          (${fencedUser}, ${tenantA}, ${`fenced-${fencedUser.slice(0, 8)}@example.test`}, 'Fenced User', 'PARENT', 'x'),
          (${otherUser1}, ${tenantA}, ${`u1-${otherUser1.slice(0, 8)}@example.test`}, 'Other User 1', 'PARENT', 'x'),
          (${otherUser2}, ${tenantB}, ${`u2-${otherUser2.slice(0, 8)}@example.test`}, 'Other User 2', 'PARENT', 'x'),
          (${policyProposer}, ${tenantA}, ${`admin-${policyProposer.slice(0, 8)}@example.test`}, 'Admin', 'PLATFORM_ADMIN', 'x')
      `;

      const t1 = randomUUID(); // fenced user in tenantA (fenced -> stays NULL)
      const t2 = randomUUID(); // fenced user with NULL tenant_id (fenced -> stays NULL)
      const t3 = randomUUID(); // same user in tenantB (not fenced -> SUP-000001)
      const t4 = randomUUID(); // NULL user_id in tenantA (not fenced -> SUP-000002)
      const t5 = randomUUID(); // otherUser1 in tenantA (not fenced -> SUP-000003)
      const t6 = randomUUID(); // otherUser2 in tenantB (not fenced -> SUP-000004)

      await tx`
        INSERT INTO support_tickets (id, tenant_id, user_id, subject, body, created_at)
        VALUES
          (${t1}, ${tenantA}, ${fencedUser}, 'Fenced same tenant', 'body', '2026-12-01T00:01:00Z'),
          (${t2}, ${null},    ${fencedUser}, 'Fenced null tenant', 'body', '2026-12-01T00:02:00Z'),
          (${t3}, ${tenantB}, ${fencedUser}, 'Same user other tenant', 'body', '2026-12-01T00:03:00Z'),
          (${t4}, ${tenantA}, ${null},       'Null user ticket', 'body', '2026-12-01T00:04:00Z'),
          (${t5}, ${tenantA}, ${otherUser1}, 'Other user 1', 'body', '2026-12-01T00:05:00Z'),
          (${t6}, ${tenantB}, ${otherUser2}, 'Other user 2', 'body', '2026-12-01T00:06:00Z')
      `;

      // Now fence fencedUser in tenantA (simulating an in-progress erasure job).
      await tx`
        INSERT INTO privacy_execution_policies (id, version, manifest_json, manifest_hash, proposed_by)
        VALUES (${policyId}, ${`s9-${policyId.slice(0, 8)}`}, '{}'::jsonb, ${"a".repeat(64)}, ${policyProposer})
      `;
      await tx`
        INSERT INTO privacy_execution_jobs (id, tenant_id, subject_id, operation, policy_id, requested_by, operation_hash, request_hash, status, plan_json)
        VALUES (${jobId}, ${tenantA}, ${fencedUser}, 'erase', ${policyId}, ${policyProposer}, ${`op-${jobId.slice(0, 8)}`}, ${`req-${jobId.slice(0, 8)}`}, 'running', '{}'::jsonb)
      `;
      await tx`
        INSERT INTO privacy_erasure_fences (tenant_id, subject_id, job_id)
        VALUES (${tenantA}, ${fencedUser}, ${jobId})
      `;

      // Run migration 0513 verbatim.
      await tx.unsafe(UP);

      const rows = await tx<{ id: string; case_number: string | null }[]>`
        SELECT id, case_number
        FROM support_tickets
        WHERE id IN (${t1}, ${t2}, ${t3}, ${t4}, ${t5}, ${t6})
      `;
      const byId = new Map(rows.map((r) => [r.id, r.case_number]));

      expect(byId.get(t1)).toBeNull();
      expect(byId.get(t2)).toBeNull();
      expect(byId.get(t3)).toBe("SUP-000001");
      expect(byId.get(t4)).toBe("SUP-000002");
      expect(byId.get(t5)).toBe("SUP-000003");
      expect(byId.get(t6)).toBe("SUP-000004");

      // A ticket created after 0513 receives SUP-000005 via the sequence default.
      const [afterRow] = await tx<{ case_number: string | null }[]>`
        INSERT INTO support_tickets (tenant_id, user_id, subject, body)
        VALUES (${tenantA}, ${otherUser1}, 'Created after 0513', 'body')
        RETURNING case_number
      `;
      expect(afterRow?.case_number).toBe("SUP-000005");

      // Re-running 0513 is idempotent and leaves existing case numbers untouched.
      await tx.unsafe(UP);
      const rerunRows = await tx<{ id: string; case_number: string | null }[]>`
        SELECT id, case_number
        FROM support_tickets
        WHERE id IN (${t1}, ${t2}, ${t3}, ${t4}, ${t5}, ${t6})
      `;
      const rerunById = new Map(rerunRows.map((r) => [r.id, r.case_number]));
      expect(rerunById.get(t1)).toBeNull();
      expect(rerunById.get(t2)).toBeNull();
      expect(rerunById.get(t3)).toBe("SUP-000001");
      expect(rerunById.get(t6)).toBe("SUP-000004");
    });
  });
});
