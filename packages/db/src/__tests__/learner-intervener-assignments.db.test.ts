/**
 * DB-24 (migration 0499): which learners an intervener works with, against
 * REAL Postgres.
 *
 * The rules under test:
 *   - only an active INTERVENER account of the tenant is assigned, only to a
 *     learner who attends the assigning school, and only by a school admin,
 *     SPED lead or district admin of the tenant;
 *   - an assignment is revoked once, by such an admin, and never edited or
 *     deleted by the runtime roles;
 *   - `aivo_intervener_assignment_current` is true only for a current
 *     assignment: not revoked, the learner still at the school, the account
 *     still an active INTERVENER, and the caller in the tenant's context;
 *   - the down file refuses while an assignment exists, and otherwise
 *     reverses the migration.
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
import { getTableConfig } from "drizzle-orm/pg-core";
import { learnerIntervenerAssignments } from "../schema/index.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
const strict = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";
if (!url && strict) {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set: the 0499 suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const UP = readFileSync(path.join(DB_ROOT, "drizzle/0499_learner_intervener_assignments.sql"), "utf8");
const DOWN = readFileSync(path.join(DB_ROOT, "drizzle/down/0499_learner_intervener_assignments.down.sql"), "utf8");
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

describe.runIf(!!url)("migration 0499 learner intervener assignments (DB-24, live Postgres)", () => {
  let sql: postgres.Sql;
  let canActAsRuntime = false;
  const tenantIds: string[] = [];
  const userIds: string[] = [];
  const learnerIds: string[] = [];
  const schoolIds: string[] = [];

  interface District {
    tenantId: string;
    schoolId: string;
    otherSchoolId: string;
    learnerId: string;
    otherLearnerId: string;
    schoolAdminId: string;
    spedLeadId: string;
    districtAdminId: string;
    teacherId: string;
    intervenerId: string;
    secondIntervenerId: string;
  }
  let a: District;
  let b: District;

  async function user(tenantId: string, role: string) {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenantId}, ${`${role.toLowerCase()}-${randomUUID()}@example.test`}, ${role}, ${role}) RETURNING id`;
    userIds.push(row!.id);
    return row!.id;
  }

  async function school(tenantId: string) {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO schools (tenant_id, name) VALUES (${tenantId}, 'Test School') RETURNING id`;
    schoolIds.push(row!.id);
    return row!.id;
  }

  async function learner(tenantId: string, schoolId: string | null) {
    const parentId = await user(tenantId, "PARENT");
    const childId = await user(tenantId, "LEARNER");
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO learners (tenant_id, user_id, parent_id, name, school_id)
      VALUES (${tenantId}, ${childId}, ${parentId}, 'Learner', ${schoolId}) RETURNING id`;
    learnerIds.push(row!.id);
    return row!.id;
  }

  async function district(label: string): Promise<District> {
    const [tenant] = await sql<{ id: string }[]>`
      INSERT INTO tenants (name, type) VALUES (${`intervener-${label}-${randomUUID()}`}, 'B2B_DISTRICT') RETURNING id`;
    tenantIds.push(tenant!.id);
    const tenantId = tenant!.id;
    const schoolId = await school(tenantId);
    const otherSchoolId = await school(tenantId);
    return {
      tenantId,
      schoolId,
      otherSchoolId,
      learnerId: await learner(tenantId, schoolId),
      otherLearnerId: await learner(tenantId, otherSchoolId),
      schoolAdminId: await user(tenantId, "SCHOOL_ADMIN"),
      spedLeadId: await user(tenantId, "SPED_LEAD"),
      districtAdminId: await user(tenantId, "DISTRICT_ADMIN"),
      teacherId: await user(tenantId, "TEACHER"),
      intervenerId: await user(tenantId, "INTERVENER"),
      secondIntervenerId: await user(tenantId, "INTERVENER"),
    };
  }

  /** Runs `body` as app_runtime under `tenantId` (or none), then rolls back. */
  async function asRuntime(tenantId: string | null, body: (tx: Tx) => Promise<void>) {
    await expect(
      sql.begin(async (tx) => {
        await tx`SET LOCAL ROLE app_runtime`;
        if (tenantId) await tx`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
        await body(tx);
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  }

  /** Runs `body` as the connecting (migrating) role, then rolls back. */
  async function asOwner(body: (tx: Tx) => Promise<void>) {
    await expect(
      sql.begin(async (tx) => {
        await body(tx);
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  }

  async function assign(
    tx: Tx,
    d: District,
    o: { learnerId?: string; intervenerId?: string; by?: string; schoolId?: string } = {},
  ) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO learner_intervener_assignments (tenant_id, school_id, learner_id, intervener_user_id, assigned_by)
      VALUES (${d.tenantId}, ${o.schoolId ?? d.schoolId}, ${o.learnerId ?? d.learnerId},
              ${o.intervenerId ?? d.intervenerId}, ${o.by ?? d.schoolAdminId})
      RETURNING id`;
    return row!.id;
  }

  async function revoke(tx: Tx, id: string, by: string) {
    await tx`UPDATE learner_intervener_assignments SET revoked_at = now(), revoked_by = ${by} WHERE id = ${id}`;
  }

  async function current(tx: Tx, intervenerId: string, learnerId: string): Promise<boolean> {
    const [row] = await tx<{ ok: boolean }[]>`
      SELECT public.aivo_intervener_assignment_current(${intervenerId}, ${learnerId}) AS ok`;
    return row!.ok;
  }

  beforeAll(async () => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
    const [{ member }] = await sql<{ member: boolean }[]>`
      SELECT pg_has_role(current_user, 'app_runtime', 'MEMBER') AS member`;
    canActAsRuntime = member;
    if (!canActAsRuntime && strict) {
      throw new Error(
        "AIVO_REQUIRE_DB_CERTIFICATION=1 but the connecting role cannot SET ROLE app_runtime: the assignment cases must execute, not skip",
      );
    }
    a = await district("a");
    b = await district("b");
  });

  afterAll(async () => {
    if (!sql) return;
    if (learnerIds.length > 0) await sql`DELETE FROM learners WHERE id IN ${sql(learnerIds)}`;
    if (schoolIds.length > 0) await sql`DELETE FROM schools WHERE id IN ${sql(schoolIds)}`;
    if (userIds.length > 0) await sql`DELETE FROM users WHERE id IN ${sql(userIds)}`;
    if (tenantIds.length > 0) await sql`DELETE FROM tenants WHERE id IN ${sql(tenantIds)}`;
    await sql.end({ timeout: 5 });
  });

  it("matches the Drizzle schema, under forced row-level security with the privacy fence", async () => {
    const columns = await sql<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'learner_intervener_assignments' ORDER BY ordinal_position`;
    expect(columns.map((c) => c.column_name)).toEqual(getTableConfig(learnerIntervenerAssignments).columns.map((c) => c.name));
    const [table] = await sql`
      SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = 'learner_intervener_assignments' AND relkind = 'r'`;
    expect(table).toEqual({ relrowsecurity: true, relforcerowsecurity: true });
    const triggers = await sql<{ tgname: string }[]>`
      SELECT g.tgname FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid
       WHERE c.relname = 'learner_intervener_assignments' AND NOT g.tgisinternal ORDER BY 1`;
    expect(triggers.map((t) => t.tgname)).toEqual(["aivo_privacy_erasure_fence", "learner_intervener_assignments_guard"]);
  });

  it("lets the runtime roles read, assign and revoke, but never edit the pair or delete", async () => {
    const [privileges] = await sql`
      SELECT has_table_privilege('app_runtime', 'learner_intervener_assignments', 'SELECT') AS reads,
             has_table_privilege('app_runtime', 'learner_intervener_assignments', 'INSERT') AS assigns,
             has_column_privilege('app_runtime', 'learner_intervener_assignments', 'revoked_at', 'UPDATE') AS revokes,
             has_column_privilege('app_runtime', 'learner_intervener_assignments', 'learner_id', 'UPDATE') AS moves_learner,
             has_column_privilege('app_runtime', 'learner_intervener_assignments', 'intervener_user_id', 'UPDATE') AS moves_intervener,
             has_table_privilege('app_runtime', 'learner_intervener_assignments', 'DELETE') AS deletes,
             has_table_privilege('aivo_app', 'learner_intervener_assignments', 'DELETE') AS app_deletes,
             has_function_privilege('app_runtime', 'public.aivo_intervener_assignment_current(uuid, uuid)', 'EXECUTE') AS tests_current`;
    expect(privileges).toEqual({
      reads: true,
      assigns: true,
      revokes: true,
      moves_learner: false,
      moves_intervener: false,
      deletes: false,
      app_deletes: false,
      tests_current: true,
    });
  });

  it("assigns an intervener on an admin's instruction, and the pair alone becomes current", async (ctx) => {
    if (!canActAsRuntime) ctx.skip();
    await asRuntime(a.tenantId, async (tx) => {
      expect(await current(tx, a.intervenerId, a.learnerId)).toBe(false);
      await assign(tx, a, { by: a.schoolAdminId });
      expect(await current(tx, a.intervenerId, a.learnerId)).toBe(true);
      expect(await current(tx, a.intervenerId, a.otherLearnerId)).toBe(false);
      expect(await current(tx, a.teacherId, a.learnerId)).toBe(false);
      // A SPED lead and a district admin may assign too.
      await assign(tx, a, { learnerId: a.otherLearnerId, schoolId: a.otherSchoolId, by: a.spedLeadId });
      await assign(tx, a, { intervenerId: a.secondIntervenerId, by: a.districtAdminId });
      expect(await current(tx, a.secondIntervenerId, a.learnerId)).toBe(true);
      // One current assignment per pair.
      expect((await refused(tx, (sp) => assign(sp, a))).code).toBe("23505");
    });
  });

  it("refuses the wrong account, the wrong assigner and a learner from another school", async (ctx) => {
    if (!canActAsRuntime) ctx.skip();
    await asRuntime(a.tenantId, async (tx) => {
      for (const intervenerId of [a.teacherId, b.intervenerId, a.schoolAdminId]) {
        expect((await refused(tx, (sp) => assign(sp, a, { intervenerId }))).message).toContain(
          "intervener_assignment_not_intervener",
        );
      }
      for (const by of [a.teacherId, a.intervenerId, b.schoolAdminId, randomUUID()]) {
        const err = await refused(tx, (sp) => assign(sp, a, { by }));
        expect(err.code).toBe("42501");
        expect(err.message).toContain("intervener_assignment_not_admin");
      }
      expect((await refused(tx, (sp) => assign(sp, a, { learnerId: a.otherLearnerId }))).message).toContain(
        "intervener_assignment_learner_not_at_school",
      );
      expect((await refused(tx, (sp) => assign(sp, a, { learnerId: b.learnerId }))).message).toContain(
        "intervener_assignment_learner_not_at_school",
      );
      expect(
        (await refused(tx, (sp) => sp`
          INSERT INTO learner_intervener_assignments (tenant_id, school_id, learner_id, intervener_user_id, assigned_by, revoked_at, revoked_by)
          VALUES (${a.tenantId}, ${a.schoolId}, ${a.learnerId}, ${a.intervenerId}, ${a.schoolAdminId}, now(), ${a.schoolAdminId})`))
          .message,
      ).toContain("intervener_assignment_immutable");
      // Another tenant's rows are refused by the policy.
      expect((await refused(tx, (sp) => assign(sp, b))).code).toBe("42501");
    });
  });

  it("refuses a deactivated intervener or admin", async () => {
    await asOwner(async (tx) => {
      await tx`UPDATE users SET deactivated_at = now() WHERE id = ${a.intervenerId}`;
      expect((await refused(tx, (sp) => assign(sp, a))).message).toContain("intervener_assignment_not_intervener");
    });
    await asOwner(async (tx) => {
      await tx`UPDATE users SET deactivated_at = now() WHERE id = ${a.schoolAdminId}`;
      expect((await refused(tx, (sp) => assign(sp, a))).message).toContain("intervener_assignment_not_admin");
    });
  });

  it("revokes once, by an admin, and then the pair may be assigned again", async (ctx) => {
    if (!canActAsRuntime) ctx.skip();
    await asRuntime(a.tenantId, async (tx) => {
      const id = await assign(tx, a);
      const err = await refused(tx, (sp) => revoke(sp, id, a.intervenerId));
      expect(err.code).toBe("42501");
      expect(err.message).toContain("intervener_assignment_not_admin");
      expect((await refused(tx, (sp) => sp`UPDATE learner_intervener_assignments SET learner_id = ${a.otherLearnerId} WHERE id = ${id}`)).code).toBe(
        "42501",
      );
      expect((await refused(tx, (sp) => sp`DELETE FROM learner_intervener_assignments WHERE id = ${id}`)).code).toBe("42501");
      await revoke(tx, id, a.spedLeadId);
      expect(await current(tx, a.intervenerId, a.learnerId)).toBe(false);
      expect((await refused(tx, (sp) => revoke(sp, id, a.schoolAdminId))).message).toContain("intervener_assignment_immutable");
      await assign(tx, a);
      expect(await current(tx, a.intervenerId, a.learnerId)).toBe(true);
      const rows = await tx`SELECT revoked_at IS NULL AS live FROM learner_intervener_assignments WHERE learner_id = ${a.learnerId} ORDER BY assigned_at, live`;
      expect(rows).toHaveLength(2);
    });
    await asOwner(async (tx) => {
      const id = await assign(tx, a);
      expect((await refused(tx, (sp) => sp`UPDATE learner_intervener_assignments SET learner_id = ${a.otherLearnerId} WHERE id = ${id}`)).message).toContain(
        "intervener_assignment_immutable",
      );
    });
  });

  it("stops being current when the learner changes school or the account stops being an active intervener", async () => {
    for (const change of [
      (tx: Tx) => tx`UPDATE learners SET school_id = ${a.otherSchoolId} WHERE id = ${a.learnerId}`,
      (tx: Tx) => tx`UPDATE users SET role = 'TEACHER' WHERE id = ${a.intervenerId}`,
      (tx: Tx) => tx`UPDATE users SET deactivated_at = now() WHERE id = ${a.intervenerId}`,
    ]) {
      await asOwner(async (tx) => {
        await tx`SELECT set_config('app.tenant_id', ${a.tenantId}, true)`;
        await assign(tx, a);
        expect(await current(tx, a.intervenerId, a.learnerId)).toBe(true);
        await change(tx);
        expect(await current(tx, a.intervenerId, a.learnerId)).toBe(false);
      });
    }
  });

  it("answers false outside the learner's tenant", async (ctx) => {
    if (!canActAsRuntime) ctx.skip();
    await asRuntime(a.tenantId, async (tx) => {
      await assign(tx, a);
      expect(await current(tx, a.intervenerId, a.learnerId)).toBe(true);
      await tx`SELECT set_config('app.tenant_id', ${b.tenantId}, true)`;
      expect(await current(tx, a.intervenerId, a.learnerId)).toBe(false);
      await tx`SELECT set_config('app.tenant_id', '', true)`;
      expect(await current(tx, a.intervenerId, a.learnerId)).toBe(false);
    });
  });

  it("the down file refuses while an assignment exists, and otherwise reverses the migration", async () => {
    await asOwner(async (tx) => {
      await assign(tx, a);
      expect((await refused(tx, (sp) => sp.unsafe(DOWN))).message).toContain("1 intervener assignments exist");
    });
    await asOwner(async (tx) => {
      await tx`LOCK TABLE tenants, users, learners IN SHARE ROW EXCLUSIVE MODE`;
      await tx.unsafe(DOWN);
      expect(await tx`SELECT to_regclass('public.learner_intervener_assignments') AS t`).toEqual([{ t: null }]);
      expect(
        await tx`SELECT 1 FROM pg_proc WHERE proname IN ('aivo_intervener_assignment_current', 'aivo_intervener_assignment_guard')`,
      ).toHaveLength(0);
      await tx.unsafe(UP);
      expect(await tx`SELECT to_regclass('public.learner_intervener_assignments') AS t`).toEqual([
        { t: "learner_intervener_assignments" },
      ]);
    });
  });
});
