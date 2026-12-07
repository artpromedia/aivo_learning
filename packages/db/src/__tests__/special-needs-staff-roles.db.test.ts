/**
 * Migration 0497: the INTERVENER and SCHOOL_NURSE user roles (owner decision
 * 2026-12-06), against REAL Postgres.
 *
 * Checks: `user_role` holds both values and the same set as the Drizzle enum;
 * a user can hold either role; the down file refuses to drop a value a user
 * still holds, and otherwise removes both and leaves every other role.
 *
 * Needs a migrated database (AIVO_TEST_DATABASE_URL, then DATABASE_URL);
 * skips without one, and fails under AIVO_REQUIRE_DB_CERTIFICATION=1.
 * Every case runs in a transaction that is rolled back.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres, { type TransactionSql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { userRoleEnum } from "../schema/index.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set: the 0497 suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const DOWN = readFileSync(path.join(DB_ROOT, "drizzle/down/0497_special_needs_staff_roles.down.sql"), "utf8");
const ROLLBACK = new Error("rollback");
const NEW_ROLES = ["INTERVENER", "SCHOOL_NURSE"] as const;

describe.runIf(!!url)("migration 0497 special-needs staff roles (live Postgres)", () => {
  let sql: postgres.Sql;

  beforeAll(() => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
  });
  afterAll(async () => {
    await sql?.end({ timeout: 5 });
  });

  async function rolledBack(body: (tx: TransactionSql) => Promise<void>): Promise<void> {
    await expect(
      sql.begin(async (tx) => {
        await body(tx);
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  }

  async function labels(tx: TransactionSql | postgres.Sql): Promise<string[]> {
    const rows = await tx<{ enumlabel: string }[]>`
      SELECT e.enumlabel FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
       WHERE t.typname = 'user_role' ORDER BY e.enumsortorder`;
    return rows.map((r) => r.enumlabel);
  }

  async function staff(tx: TransactionSql, role: string): Promise<string> {
    const [tenant] = await tx<{ id: string }[]>`
      INSERT INTO tenants (name, type) VALUES (${`r0497-${randomUUID()}`}, 'B2B_DISTRICT') RETURNING id`;
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenant!.id}, ${`${role.toLowerCase()}-${randomUUID()}@example.test`}, ${role}, ${role}) RETURNING id`;
    return row!.id;
  }

  it("holds both roles, after every earlier one, and the Drizzle enum has the same set", async () => {
    const db = await labels(sql);
    expect(db.slice(-2)).toEqual([...NEW_ROLES]);
    expect([...db].sort()).toEqual([...userRoleEnum.enumValues].sort());
  });

  it("lets a user hold either role", async () => {
    await rolledBack(async (tx) => {
      for (const role of NEW_ROLES) {
        const id = await staff(tx, role);
        const [row] = await tx<{ role: string }[]>`SELECT role::text AS role FROM users WHERE id = ${id}`;
        expect(row!.role).toBe(role);
      }
    });
  });

  it("the down file refuses while a user holds a removed role", async () => {
    for (const role of NEW_ROLES) {
      await rolledBack(async (tx) => {
        await staff(tx, role);
        await expect(tx.unsafe(DOWN)).rejects.toMatchObject({
          message: expect.stringContaining("still use removed value(s) INTERVENER/SCHOOL_NURSE"),
        });
      });
    }
  });

  it("the down file removes only the two roles", async () => {
    await rolledBack(async (tx) => {
      const before = await labels(tx);
      // The rebuild rewrites every user_role column; take the lock the other
      // suites take first, so a parallel suite waits instead of deadlocking.
      await tx`LOCK TABLE tenants, users IN SHARE ROW EXCLUSIVE MODE`;
      await tx.unsafe(DOWN);
      expect(await labels(tx)).toEqual(before.filter((l) => !(NEW_ROLES as readonly string[]).includes(l)));
    });
  });
});
