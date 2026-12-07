/**
 * Migration 0511 safety_moderator_grant_enforced, against live Postgres.
 *
 * Proves:
 *   - a family record is destroyed, and a child's disclosure words are read,
 *     as the safety moderator only by an active PLATFORM_ADMIN with an open
 *     0509 grant: not by an ungranted admin, a revoked one, a deactivated one
 *     whose grant is still open, or an id that names no user;
 *   - a refused read writes no read-log row;
 *   - the runtime roles cannot call the grant helper directly;
 *   - the down file restores the earlier functions (the role taken on trust)
 *     and drops the helper, and the up file applies again.
 *
 * Synthetic rows only. Every case runs in a transaction that is rolled back.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { lockSafetyTablesForRoundTrip } from "./safety-round-trip-lock.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
const strict = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";
if (!url && strict) {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set: the 0511 suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const UP = readFileSync(path.join(DB_ROOT, "drizzle/0511_safety_moderator_grant_enforced.sql"), "utf8");
const DOWN = readFileSync(path.join(DB_ROOT, "drizzle/down/0511_safety_moderator_grant_enforced.down.sql"), "utf8");
const ROLLBACK = new Error("rollback");
const WORDS = "synthetic test words, not a real disclosure";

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

const codeWord = (err: PgError) => [err.code, (err.message ?? "").split(":")[0]];

describe.runIf(!!url)("migration 0511 safety moderator grant enforced (live Postgres)", () => {
  let sql: postgres.Sql;
  const tenantIds: string[] = [];
  const userIds: string[] = [];
  const learnerIds: string[] = [];

  let family: { tenantId: string; learnerId: string };
  let granter: string;
  let moderator: string;
  let ungranted: string;
  let revoked: string;
  let deactivated: string;

  async function user(tenantId: string, role: string) {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenantId}, ${`${role.toLowerCase()}-${randomUUID()}@example.test`}, ${role}, ${role}) RETURNING id`;
    userIds.push(row!.id);
    return row!.id;
  }

  async function asOwner(body: (tx: Tx) => Promise<void>) {
    await expect(
      sql.begin(async (tx) => {
        await body(tx);
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  }

  async function runtime(tx: Tx, tenantId: string) {
    await tx`SET LOCAL ROLE app_runtime`;
    await tx`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
  }

  async function familyAlert(tx: Tx, category = "self_harm") {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO learner_adult_alerts
        (tenant_id, learner_id, request_key, reason, urgency, context, safety_category, source_service, service_context, jurisdiction)
      VALUES (${family.tenantId}, ${family.learnerId}, ${`key-${randomUUID()}`}, 'safety_concern', 'immediate', 'home',
              ${category}, 'comms-svc', 'family', 'US')
      RETURNING id`;
    return row!.id;
  }

  async function excerpt(tx: Tx, alertId: string) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO safety_disclosure_excerpts (tenant_id, learner_id, alert_id, safety_category, excerpt, source_surface)
      VALUES (${family.tenantId}, ${family.learnerId}, ${alertId}, 'self_harm', ${WORDS}, 'speech_buddy')
      RETURNING id`;
    return row!.id;
  }

  const destroy = (sp: Tx, alertId: string, by: string) =>
    sp`SELECT public.aivo_destroy_safety_alert(${alertId}, 'custodian_instruction', ${by}, 'safety_moderator') AS id`;
  const read = (sp: Tx, excerptId: string, by: string) =>
    sp<{ text: string }[]>`SELECT public.aivo_read_safety_disclosure_excerpt(${excerptId}, ${by}, 'safety_moderator') AS text`;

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
      INSERT INTO tenants (name, type) VALUES (${`grant-enforced-${randomUUID()}`}, 'B2C_FAMILY') RETURNING id`;
    tenantIds.push(tenant!.id);
    const parentId = await user(tenant!.id, "PARENT");
    const childId = await user(tenant!.id, "LEARNER");
    const [learner] = await sql<{ id: string }[]>`
      INSERT INTO learners (tenant_id, user_id, parent_id, name, date_of_birth)
      VALUES (${tenant!.id}, ${childId}, ${parentId}, 'Synthetic Child', '2016-04-02') RETURNING id`;
    learnerIds.push(learner!.id);
    family = { tenantId: tenant!.id, learnerId: learner!.id };

    granter = await user(tenant!.id, "PLATFORM_ADMIN");
    moderator = await user(tenant!.id, "PLATFORM_ADMIN");
    ungranted = await user(tenant!.id, "PLATFORM_ADMIN");
    revoked = await user(tenant!.id, "PLATFORM_ADMIN");
    deactivated = await user(tenant!.id, "PLATFORM_ADMIN");
    for (const id of [moderator, revoked, deactivated]) {
      await sql`INSERT INTO platform_safety_moderator_grants (user_id, granted_by, reason)
                VALUES (${id}, ${granter}, 'Synthetic moderator rota')`;
    }
    await sql`UPDATE platform_safety_moderator_grants SET revoked_at = now(), revoked_by = ${granter}
              WHERE user_id = ${revoked} AND revoked_at IS NULL`;
    // Deactivated after the grant, which stays open.
    await sql`UPDATE users SET deactivated_at = now() WHERE id = ${deactivated}`;
  });

  afterAll(async () => {
    if (!sql) return;
    if (learnerIds.length > 0) {
      await sql`DELETE FROM learner_adult_alerts WHERE learner_id IN ${sql(learnerIds)}`;
      await sql`DELETE FROM learners WHERE id IN ${sql(learnerIds)}`;
    }
    if (userIds.length > 0) await sql`DELETE FROM users WHERE id IN ${sql(userIds)}`;
    if (tenantIds.length > 0) await sql`DELETE FROM tenants WHERE id IN ${sql(tenantIds)}`;
    await sql.end({ timeout: 5 });
  });

  it("keeps the grant helper from the runtime roles", async () => {
    const [row] = await sql<{ runtime: boolean; app: boolean | null }[]>`
      SELECT has_function_privilege('app_runtime', 'public.aivo_granted_safety_moderator(uuid)', 'EXECUTE') AS runtime,
             CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aivo_app')
                  THEN has_function_privilege('aivo_app', 'public.aivo_granted_safety_moderator(uuid)', 'EXECUTE') END AS app`;
    expect(row!.runtime).toBe(false);
    expect(row!.app ?? false).toBe(false);
  });

  it("destroys a family record only on a granted moderator's instruction", async () => {
    await asOwner(async (tx) => {
      await runtime(tx, family.tenantId);
      const id = await familyAlert(tx);
      for (const by of [ungranted, revoked, deactivated, randomUUID()]) {
        expect(codeWord(await refused(tx, (sp) => destroy(sp, id, by)))).toEqual(["42501", "safety_destruction_not_moderator"]);
      }
      // The role name is still checked first.
      const wrongRole = await refused(tx, (sp) =>
        sp`SELECT public.aivo_destroy_safety_alert(${id}, 'custodian_instruction', ${moderator}, 'records_officer')`);
      expect(codeWord(wrongRole)).toEqual(["42501", "safety_destruction_not_custodian"]);

      const [done] = await destroy(tx, id, moderator);
      const [row] = await tx`SELECT instruction_role, instructed_by FROM safety_record_destructions WHERE id = ${done!.id}`;
      expect(row).toEqual({ instruction_role: "safety_moderator", instructed_by: moderator });
    });
  });

  it("returns a child's words to a moderator only with an open grant, and logs no refused read", async () => {
    await asOwner(async (tx) => {
      await runtime(tx, family.tenantId);
      const id = await excerpt(tx, await familyAlert(tx));
      for (const by of [ungranted, revoked, deactivated, randomUUID()]) {
        expect(codeWord(await refused(tx, (sp) => read(sp, id, by)))).toEqual(["42501", "safety_disclosure_read_not_moderator"]);
      }
      expect(await tx`SELECT 1 FROM safety_disclosure_excerpt_reads WHERE excerpt_id = ${id}`).toHaveLength(0);
      const [row] = await read(tx, id, moderator);
      expect(row!.text).toBe(WORDS);
      const log = await tx`SELECT reader_user_id, reader_role FROM safety_disclosure_excerpt_reads WHERE excerpt_id = ${id}`;
      expect(log).toEqual([{ reader_user_id: moderator, reader_role: "safety_moderator" }]);
    });
  });

  it("the down file restores the earlier functions and drops the helper; the up file applies again", async () => {
    await asOwner(async (tx) => {
      await lockSafetyTablesForRoundTrip(tx);
      const objects = async () => {
        const [row] = await tx<{ helper: string | null; destroy: string; read: string; runtime_destroys: boolean; runtime_reads: boolean }[]>`
          SELECT to_regprocedure('public.aivo_granted_safety_moderator(uuid)')::text AS helper,
                 pg_get_functiondef('public.aivo_destroy_safety_alert(uuid, text, uuid, text)'::regprocedure) AS destroy,
                 pg_get_functiondef('public.aivo_read_safety_disclosure_excerpt(uuid, uuid, text)'::regprocedure) AS read,
                 has_function_privilege('app_runtime', 'public.aivo_destroy_safety_alert(uuid, text, uuid, text)', 'EXECUTE') AS runtime_destroys,
                 has_function_privilege('app_runtime', 'public.aivo_read_safety_disclosure_excerpt(uuid, uuid, text)', 'EXECUTE') AS runtime_reads`;
        return row!;
      };
      const before = await objects();
      expect(before.helper).not.toBeNull();
      expect(before.destroy).toContain("safety_destruction_not_moderator");
      expect(before.read).toContain("safety_disclosure_read_not_moderator");

      await tx.unsafe(DOWN);
      const after = await objects();
      expect(after.helper).toBeNull();
      expect(after.destroy).not.toContain("aivo_granted_safety_moderator");
      expect(after.destroy).toContain("safety_destruction_legal_hold"); // 0508's version, not an older one
      expect(after.read).not.toContain("aivo_granted_safety_moderator");
      expect(after.read).toContain("safety_disclosure_read_not_designated");
      expect([after.runtime_destroys, after.runtime_reads]).toEqual([true, true]);
      // With the earlier function, the role was taken on trust.
      await runtime(tx, family.tenantId);
      await destroy(tx, await familyAlert(tx), ungranted);

      await tx`SET LOCAL ROLE NONE`;
      await tx.unsafe(UP);
      expect(await objects()).toEqual(before);
    });
  });
});
