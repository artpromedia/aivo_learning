/**
 * Migration 0509 (DV19; Codex's CX13 re-check, finding 5): the safety
 * moderator is a revocable grant, not every PLATFORM_ADMIN. REAL Postgres.
 *
 * The rules under test:
 *   - an active PLATFORM_ADMIN grants another active PLATFORM_ADMIN, with a
 *     reason, never themselves; the grant time is the database's clock;
 *   - one open grant per user; a revoked one can be followed by a new grant;
 *   - a grant is revoked once, by an active PLATFORM_ADMIN, at the database's
 *     clock, and is never otherwise edited or un-revoked;
 *   - the runtime roles read, grant and revoke, and never delete; deleting
 *     the granting user clears that reference only, and deleting the grantee
 *     removes their grants;
 *   - the table carries the privacy-erasure fence;
 *   - the down file refuses while a grant exists, and otherwise reverses the
 *     migration.
 *
 * Needs a migrated database (AIVO_TEST_DATABASE_URL, then DATABASE_URL);
 * skips without one, and fails under AIVO_REQUIRE_DB_CERTIFICATION=1, both
 * when no database is set and when the connecting role cannot act as
 * `app_runtime`. Every case runs in a transaction that is rolled back.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
const strict = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";
if (!url && strict) {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set: the 0509 suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const UP = readFileSync(path.join(DB_ROOT, "drizzle/0509_platform_safety_moderator_grants.sql"), "utf8");
const DOWN = readFileSync(path.join(DB_ROOT, "drizzle/down/0509_platform_safety_moderator_grants.down.sql"), "utf8");
const ROLLBACK = new Error("rollback");

interface PgError {
  code?: string;
  message?: string;
}

type Tx = postgres.TransactionSql;

async function refused(tx: Tx, run: (sp: Tx) => Promise<unknown>): Promise<PgError> {
  try {
    await tx.savepoint((sp) => run(sp));
  } catch (err) {
    return err as PgError;
  }
  throw new Error("expected the statement to be refused");
}

describe.runIf(!!url)("migration 0509 platform safety moderator grants (live Postgres)", () => {
  let sql: postgres.Sql;
  let tenantId: string;
  const userIds: string[] = [];
  let granter: string;
  let moderator: string;
  let teacher: string;
  let retired: string;

  async function user(role: string, deactivated = false) {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role, deactivated_at)
      VALUES (${tenantId}, ${`${role.toLowerCase()}-${randomUUID()}@example.test`}, ${role}, ${role},
              ${deactivated ? sql`now()` : null}) RETURNING id`;
    userIds.push(row!.id);
    return row!.id;
  }

  async function asRuntime(body: (tx: Tx) => Promise<void>) {
    await expect(
      sql.begin(async (tx) => {
        await tx`SET LOCAL ROLE app_runtime`;
        await body(tx);
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  }

  async function asOwner(body: (tx: Tx) => Promise<void>) {
    await expect(
      sql.begin(async (tx) => {
        await body(tx);
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  }

  const grant = (tx: Tx, userId: string, by: string | null = granter, reason = "Safety moderation rota") =>
    tx<{ id: string; granted_at: Date }[]>`
      INSERT INTO platform_safety_moderator_grants (user_id, granted_by, reason, granted_at)
      VALUES (${userId}, ${by}, ${reason}, '2000-01-01T00:00:00Z') RETURNING id, granted_at`;

  const revoke = (tx: Tx, id: string, by: string | null = granter) =>
    tx<{ revoked_at: Date }[]>`
      UPDATE platform_safety_moderator_grants SET revoked_at = '2000-01-01T00:00:00Z', revoked_by = ${by}
       WHERE id = ${id} RETURNING revoked_at`;

  beforeAll(async () => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
    const [{ member }] = await sql<{ member: boolean }[]>`
      SELECT pg_has_role(current_user, 'app_runtime', 'MEMBER') AS member`;
    if (!member && strict) {
      throw new Error(
        "AIVO_REQUIRE_DB_CERTIFICATION=1 but the connecting role cannot SET ROLE app_runtime: the runtime cases must execute, not skip",
      );
    }
    const [tenant] = await sql<{ id: string }[]>`
      INSERT INTO tenants (name, type) VALUES (${`moderation-${randomUUID()}`}, 'B2C_FAMILY') RETURNING id`;
    tenantId = tenant!.id;
    granter = await user("PLATFORM_ADMIN");
    moderator = await user("PLATFORM_ADMIN");
    teacher = await user("TEACHER");
    retired = await user("PLATFORM_ADMIN", true);
  });

  afterAll(async () => {
    if (!sql) return;
    if (userIds.length > 0) {
      await sql`DELETE FROM platform_safety_moderator_grants WHERE user_id IN ${sql(userIds)}`.catch(() => {});
      await sql`DELETE FROM users WHERE id IN ${sql(userIds)}`;
    }
    if (tenantId) await sql`DELETE FROM tenants WHERE id = ${tenantId}`;
    await sql.end({ timeout: 5 });
  });

  it("lets the runtime roles read, grant and revoke, never delete, and fences the table", async () => {
    for (const role of ["app_runtime", "aivo_app"]) {
      const [exists] = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM pg_roles WHERE rolname = ${role}`;
      if (exists!.n === 0) continue;
      const [grants] = await sql`
        SELECT has_table_privilege(${role}, 'platform_safety_moderator_grants', 'SELECT') AS can_select,
               has_table_privilege(${role}, 'platform_safety_moderator_grants', 'INSERT') AS can_insert,
               has_column_privilege(${role}, 'platform_safety_moderator_grants', 'revoked_at', 'UPDATE') AS can_revoke,
               has_column_privilege(${role}, 'platform_safety_moderator_grants', 'reason', 'UPDATE') AS can_edit_reason,
               has_table_privilege(${role}, 'platform_safety_moderator_grants', 'DELETE') AS can_delete`;
      expect(grants, role).toEqual({ can_select: true, can_insert: true, can_revoke: true, can_edit_reason: false, can_delete: false });
    }
    const triggers = await sql<{ tgname: string }[]>`
      SELECT g.tgname FROM pg_trigger g WHERE g.tgrelid = 'public.platform_safety_moderator_grants'::regclass
         AND NOT g.tgisinternal ORDER BY 1`;
    expect(triggers.map((t) => t.tgname)).toEqual(["aivo_privacy_erasure_fence", "platform_safety_moderator_grants_guard"]);
  });

  it("grants an active platform admin, by another, with a reason, at the database's clock", async () => {
    await asRuntime(async (tx) => {
      const [row] = await grant(tx, moderator);
      const [{ now }] = await tx<{ now: Date }[]>`SELECT now() AS now`;
      expect(row!.granted_at.getTime()).toBe(now!.getTime());
      for (const [label, run, code, reason] of [
        ["teacher", (sp: Tx) => grant(sp, teacher), "23514", "safety_moderator_grant_grantee"],
        ["deactivated admin", (sp: Tx) => grant(sp, retired), "23514", "safety_moderator_grant_grantee"],
        ["self", (sp: Tx) => grant(sp, granter, granter), "23514", "chk_platform_safety_moderator_grants_not_self"],
        ["no granter", (sp: Tx) => grant(sp, retired, null), "42501", "safety_moderator_grant_granter"],
        ["teacher granting", (sp: Tx) => grant(sp, granter, teacher), "42501", "safety_moderator_grant_granter"],
        ["blank reason", (sp: Tx) => grant(sp, granter, moderator, "  "), "23514", "chk_platform_safety_moderator_grants_reason"],
        ["second open grant", (sp: Tx) => grant(sp, moderator), "23505", "uniq_platform_safety_moderator_grants_open"],
        [
          "written revoked",
          (sp: Tx) => sp`INSERT INTO platform_safety_moderator_grants (user_id, granted_by, reason, revoked_at, revoked_by)
                         VALUES (${granter}, ${moderator}, 'x', now(), ${moderator})`,
          "23514",
          "safety_moderator_grant_revoked_on_insert",
        ],
      ] as const) {
        const refusal = await refused(tx, run);
        expect(refusal.code, label).toBe(code);
        expect(`${refusal.message} ${(refusal as { constraint_name?: string }).constraint_name ?? ""}`, label).toContain(reason);
      }
    });
  });

  it("revokes once, at the database's clock, and never edits a grant otherwise", async () => {
    await asRuntime(async (tx) => {
      const [row] = await grant(tx, moderator);
      expect((await refused(tx, (sp) => revoke(sp, row!.id, teacher))).message).toContain("safety_moderator_grant_revoker");
      const [revoked] = await revoke(tx, row!.id);
      const [{ now }] = await tx<{ now: Date }[]>`SELECT now() AS now`;
      expect(revoked!.revoked_at.getTime()).toBe(now!.getTime());
      for (const [label, run] of [
        ["re-revoke", (sp: Tx) => revoke(sp, row!.id)],
        ["un-revoke", (sp: Tx) => sp`UPDATE platform_safety_moderator_grants SET revoked_at = NULL, revoked_by = NULL WHERE id = ${row!.id}`],
      ] as const) {
        expect((await refused(tx, run)).message, label).toContain("safety_moderator_grant_append_only");
      }
      // Runtime roles cannot touch the other columns or delete at all.
      expect((await refused(tx, (sp) => sp`UPDATE platform_safety_moderator_grants SET reason = 'x' WHERE id = ${row!.id}`)).code).toBe("42501");
      expect((await refused(tx, (sp) => sp`DELETE FROM platform_safety_moderator_grants WHERE id = ${row!.id}`)).code).toBe("42501");
      // A new grant may follow a revoked one.
      expect(await grant(tx, moderator)).toHaveLength(1);
    });
    await asOwner(async (tx) => {
      const [row] = await grant(tx, moderator);
      // Even the owner cannot edit or delete a grant while the grantee exists.
      expect((await refused(tx, (sp) => sp`UPDATE platform_safety_moderator_grants SET reason = 'x' WHERE id = ${row!.id}`)).message).toContain(
        "safety_moderator_grant_append_only",
      );
      expect((await refused(tx, (sp) => sp`DELETE FROM platform_safety_moderator_grants WHERE id = ${row!.id}`)).message).toContain(
        "safety_moderator_grant_append_only",
      );
    });
  });

  it("clears a deleted granter's reference and removes a deleted grantee's grants", async () => {
    await asOwner(async (tx) => {
      const otherGranter = await tx<{ id: string }[]>`
        INSERT INTO users (tenant_id, email, name, role) VALUES (${tenantId}, ${`pa-${randomUUID()}@example.test`}, 'PA', 'PLATFORM_ADMIN')
        RETURNING id`;
      const [row] = await grant(tx, moderator, otherGranter[0]!.id);
      await revoke(tx, row!.id, otherGranter[0]!.id);
      await tx`DELETE FROM users WHERE id = ${otherGranter[0]!.id}`;
      expect(await tx`SELECT granted_by, revoked_by, revoked_at IS NOT NULL AS revoked FROM platform_safety_moderator_grants WHERE id = ${row!.id}`).toEqual([
        { granted_by: null, revoked_by: null, revoked: true },
      ]);
      const grantee = await tx<{ id: string }[]>`
        INSERT INTO users (tenant_id, email, name, role) VALUES (${tenantId}, ${`pa-${randomUUID()}@example.test`}, 'PA', 'PLATFORM_ADMIN')
        RETURNING id`;
      const [own] = await grant(tx, grantee[0]!.id);
      await tx`DELETE FROM users WHERE id = ${grantee[0]!.id}`;
      expect(await tx`SELECT 1 FROM platform_safety_moderator_grants WHERE id = ${own!.id}`).toHaveLength(0);
    });
  });

  it("the down file refuses while a grant exists, and otherwise reverses the migration", async () => {
    await asOwner(async (tx) => {
      await grant(tx, moderator);
      expect((await refused(tx, (sp) => sp.unsafe(DOWN))).message).toMatch(/\d+ safety moderator grants exist/);
    });
    await asOwner(async (tx) => {
      // Dropping the table drops its foreign keys to users, which takes an
      // ACCESS EXCLUSIVE lock on users after the one on the table itself. A
      // parallel suite deleting a user holds users and then waits for this
      // table (ON DELETE CASCADE), so the two deadlocked (scheduled migration
      // cycle 50231512518). Take the users lock first, so that suite finishes
      // or waits instead.
      await tx`LOCK TABLE users IN ACCESS EXCLUSIVE MODE`;
      const [{ existing }] = await tx<{ existing: number }[]>`SELECT count(*)::int AS existing FROM platform_safety_moderator_grants`;
      if (existing > 0) return; // A shared database with real grants: the refusal above is the case that matters.
      const objects = async () => {
        const [row] = await tx<{ table: string | null; guard: string | null; admin: string | null }[]>`
          SELECT to_regclass('public.platform_safety_moderator_grants')::text AS table,
                 to_regprocedure('public.aivo_safety_moderator_grant_guard()')::text AS guard,
                 to_regprocedure('public.aivo_active_platform_admin(uuid)')::text AS admin`;
        return row!;
      };
      const before = await objects();
      expect(before.table).toBe("platform_safety_moderator_grants");
      await tx.unsafe(DOWN);
      expect(await objects()).toEqual({ table: null, guard: null, admin: null });
      await tx.unsafe(UP);
      expect(await objects()).toEqual(before);
    });
  });
});
