/**
 * Migration 0508 (CC17; Codex's CX13 re-check of 2026-12-07): legal holds at
 * destruction, the closure date at removal, and a destruction path for a
 * record whose learner is under the privacy-erasure fence. REAL Postgres.
 *
 * The rules under test:
 *   - an unreleased, unexpired legal hold on the record's tenant, learner or
 *     district refuses destruction on either basis (23514
 *     `safety_destruction_legal_hold`); a released or expired hold, or one in
 *     another tenant, does not;
 *   - a district hold still covers a family record after the learner row is
 *     gone, through the district kept on `safety_record_subjects`;
 *   - destruction waits for the hold-placement lock (`privacy-hold:<tenant>`);
 *   - deleting a learner dates their family records only under a family
 *     deletion request that is processing with an identity-verified erasure
 *     DSAR in `fulfilling`; a pending request, an unverified or rejected
 *     DSAR, or an access DSAR leaves the records undated and the learner kept;
 *   - `aivo_destroy_fenced_safety_alert` acts only for a fenced learner, on a
 *     named checked rule whose due date has passed, never on an abuse
 *     disclosure, never before keep-until, and never under a legal hold;
 *   - the runtime roles may call both destruction functions but not the hold
 *     check, and the closure function is gone;
 *   - the down file refuses while a kept subject records a district, and
 *     otherwise reverses the migration.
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
import { lockSafetyTablesForRoundTrip } from "./safety-round-trip-lock.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
const strict = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";
if (!url && strict) {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set: the 0508 suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const UP = readFileSync(path.join(DB_ROOT, "drizzle/0508_safety_record_holds_and_closure.sql"), "utf8");
const DOWN = readFileSync(path.join(DB_ROOT, "drizzle/down/0508_safety_record_holds_and_closure.down.sql"), "utf8");
// 0511 replaces the destruction function again (a granted moderator); the
// round trip takes it off first and puts it back after.
const GRANT_UP = readFileSync(path.join(DB_ROOT, "drizzle/0511_safety_moderator_grant_enforced.sql"), "utf8");
const GRANT_DOWN = readFileSync(path.join(DB_ROOT, "drizzle/down/0511_safety_moderator_grant_enforced.down.sql"), "utf8");
const ROLLBACK = new Error("rollback");
const DISTRICT = "district-0508";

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

describe.runIf(!!url)("migration 0508 safety-record holds and closure (live Postgres)", () => {
  let sql: postgres.Sql;
  let other: postgres.Sql;
  const tenantIds: string[] = [];
  const userIds: string[] = [];
  const learnerIds: string[] = [];

  interface Family {
    tenantId: string;
    parentId: string;
    learnerId: string;
  }
  let f: Family;
  // A PLATFORM_ADMIN with an open 0509 grant: since 0511 the database takes a
  // family record's destruction only from a granted moderator.
  let moderatorId: string;
  let otherTenantId: string;

  async function user(tenantId: string, role: string) {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenantId}, ${`${role.toLowerCase()}-${randomUUID()}@example.test`}, ${role}, ${role}) RETURNING id`;
    userIds.push(row!.id);
    return row!.id;
  }

  async function tenant(type: string) {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO tenants (name, type) VALUES (${`holds-${randomUUID()}`}, ${type}) RETURNING id`;
    tenantIds.push(row!.id);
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

  async function owner(tx: Tx, tenantId = "") {
    await tx`SET LOCAL ROLE NONE`;
    await tx`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
  }

  async function alert(tx: Tx, tenantId: string, learnerId: string, category = "self_harm") {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO learner_adult_alerts
        (tenant_id, learner_id, request_key, reason, urgency, context, safety_category, source_service, service_context, jurisdiction)
      VALUES (${tenantId}, ${learnerId}, ${`key-${randomUUID()}`}, 'safety_concern', 'immediate', 'home',
              ${category}, 'comms-svc', 'family', 'US')
      RETURNING id`;
    return row!.id;
  }

  /** A family deletion request for the learner, with an erasure DSAR. */
  async function deletion(
    tx: Tx,
    o: { requestStatus?: string; dsarStatus?: string; verified?: boolean; type?: string } = {},
  ) {
    const [request] = await tx<{ id: string }[]>`
      INSERT INTO account_deletion_requests (tenant_id, user_id, learner_id, scope, status)
      VALUES (${f.tenantId}, ${f.parentId}, ${f.learnerId}, 'learner', ${o.requestStatus ?? "processing"}) RETURNING id`;
    const [dsar] = await tx<{ id: string }[]>`
      INSERT INTO dsar_requests (tenant_id, type, subject_id, subject_type, requester_id, requester_role, on_behalf_of_minor, status, identity_verified)
      VALUES (${f.tenantId}, ${o.type ?? "erasure"}, ${f.learnerId}, 'learner', ${f.parentId}, 'parent', true,
              ${o.dsarStatus ?? "fulfilling"}, ${o.verified ?? true}) RETURNING id`;
    await tx`
      INSERT INTO family_deletion_subjects (request_id, subject_id, subject_type, dsar_id, disposition, district_id)
      VALUES (${request!.id}, ${f.learnerId}, 'learner', ${dsar!.id}, 'erase', ${DISTRICT})`;
  }

  async function erase(tx: Tx) {
    return tx`DELETE FROM learners WHERE id = ${f.learnerId} RETURNING id`;
  }

  async function hold(
    tx: Tx,
    scopeType: string,
    scopeId: string,
    o: { tenantId?: string; released?: boolean; expired?: boolean } = {},
  ) {
    await tx`
      INSERT INTO legal_holds (tenant_id, scope_type, scope_id, reason, custodian, expires_at, released_at)
      VALUES (${o.tenantId ?? f.tenantId}, ${scopeType}, ${scopeId}, 'Synthetic matter', 'Synthetic counsel',
              ${o.expired ? sql`now() - interval '1 day'` : null}, ${o.released ? sql`now()` : null})`;
  }

  /** A closed family record whose learner row is gone, due by rule. */
  async function keptRecord(tx: Tx) {
    const id = await alert(tx, f.tenantId, f.learnerId);
    await deletion(tx);
    await runtime(tx, f.tenantId);
    expect(await erase(tx)).toHaveLength(1);
    await owner(tx);
    await tx`UPDATE learner_adult_alerts SET retention_rule_ids = '["fixture.v1"]'::jsonb, delete_due_at = now() - interval '1 day'
              WHERE id = ${id}`;
    await runtime(tx, f.tenantId);
    return id;
  }

  const moderatorDestroy = (sp: Tx, id: string) =>
    sp`SELECT public.aivo_destroy_safety_alert(${id}, 'custodian_instruction', ${moderatorId}, 'safety_moderator')`;
  const ruleDestroy = (sp: Tx, id: string) => sp`SELECT public.aivo_destroy_safety_alert(${id}, 'retention_rule', null, null)`;

  async function fence(tx: Tx) {
    const [policy] = await tx<{ id: string }[]>`
      INSERT INTO privacy_execution_policies (version, manifest_json, manifest_hash, proposed_by)
      VALUES (${`holds-fence-${randomUUID()}`}, '{}'::jsonb, ${"a".repeat(64)}, ${f.parentId}) RETURNING id`;
    const [job] = await tx<{ id: string }[]>`
      INSERT INTO privacy_execution_jobs
        (tenant_id, subject_id, operation, policy_id, requested_by, operation_hash, request_hash, plan_json, status)
      VALUES (${f.tenantId}, ${f.learnerId}, 'erase', ${policy!.id}, ${f.parentId}, ${"b".repeat(64)}, ${"c".repeat(64)}, '{}', 'running')
      RETURNING id`;
    await tx`INSERT INTO privacy_erasure_fences (tenant_id, subject_id, job_id) VALUES (${f.tenantId}, ${f.learnerId}, ${job!.id})`;
  }

  const fencedDestroy = (
    sp: Tx,
    id: string,
    o: { rules?: string; due?: string; keepUntil?: string | null } = {},
  ) =>
    sp`SELECT public.aivo_destroy_fenced_safety_alert(${id}, ${o.rules ?? '["fixture.v1"]'}::text::jsonb,
         ${o.due ?? "2000-01-01T00:00:00Z"}::timestamptz, ${o.keepUntil ?? null}::timestamptz)`;

  beforeAll(async () => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
    other = postgres(url!, { max: 1, onnotice: () => {} });
    const [{ member }] = await sql<{ member: boolean }[]>`
      SELECT pg_has_role(current_user, 'app_runtime', 'MEMBER') AS member`;
    if (!member && strict) {
      throw new Error(
        "AIVO_REQUIRE_DB_CERTIFICATION=1 but the connecting role cannot SET ROLE app_runtime: the runtime cases must execute, not skip",
      );
    }
    const familyTenant = await tenant("B2C_FAMILY");
    const parentId = await user(familyTenant, "PARENT");
    const childId = await user(familyTenant, "LEARNER");
    const [learner] = await sql<{ id: string }[]>`
      INSERT INTO learners (tenant_id, user_id, parent_id, name, date_of_birth, district_id)
      VALUES (${familyTenant}, ${childId}, ${parentId}, 'Synthetic Child', '2016-04-02', ${DISTRICT}) RETURNING id`;
    learnerIds.push(learner!.id);
    f = { tenantId: familyTenant, parentId, learnerId: learner!.id };
    const granterId = await user(familyTenant, "PLATFORM_ADMIN");
    moderatorId = await user(familyTenant, "PLATFORM_ADMIN");
    await sql`INSERT INTO platform_safety_moderator_grants (user_id, granted_by, reason)
              VALUES (${moderatorId}, ${granterId}, 'Synthetic moderator rota')`;
    otherTenantId = await tenant("B2C_FAMILY");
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
    await other.end({ timeout: 5 });
  });

  it("keeps the district, lets the runtime roles call both destruction functions, and drops the closure function", async () => {
    const [column] = await sql<{ data_type: string; max: number }[]>`
      SELECT data_type, character_maximum_length AS max FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'safety_record_subjects' AND column_name = 'district_id'`;
    expect(column).toEqual({ data_type: "character varying", max: 100 });
    const [functions] = await sql`
      SELECT to_regprocedure('public.aivo_safety_record_account_closed(uuid)') IS NULL AS closure_dropped,
             has_function_privilege('app_runtime', 'public.aivo_destroy_safety_alert(uuid, text, uuid, text)', 'EXECUTE') AS destroy,
             has_function_privilege('app_runtime', 'public.aivo_destroy_fenced_safety_alert(uuid, jsonb, timestamptz, timestamptz)', 'EXECUTE') AS fenced,
             has_function_privilege('app_runtime', 'public.aivo_safety_record_held(uuid, uuid)', 'EXECUTE') AS held`;
    expect(functions).toEqual({ closure_dropped: true, destroy: true, fenced: true, held: false });
  });

  it("dates a family record only when a verified erasure removes the profile", async () => {
    for (const [label, o] of [
      ["pending request", { requestStatus: "pending" }],
      ["identity not yet verified", { verified: false, dsarStatus: "identity_verification" }],
      ["rejected DSAR", { dsarStatus: "rejected" }],
      ["access DSAR", { type: "access" }],
    ] as const) {
      await asOwner(async (tx) => {
        const id = await alert(tx, f.tenantId, f.learnerId);
        await deletion(tx, o);
        await runtime(tx, f.tenantId);
        expect((await refused(tx, (sp) => erase(sp))).message, label).toContain("safety_record_retained");
        await owner(tx, f.tenantId);
        expect(await tx`SELECT account_closed_at FROM learner_adult_alerts WHERE id = ${id}`, label).toEqual([
          { account_closed_at: null },
        ]);
        expect(await tx`SELECT 1 FROM learners WHERE id = ${f.learnerId}`, label).toHaveLength(1);
      });
    }
    await asOwner(async (tx) => {
      const id = await alert(tx, f.tenantId, f.learnerId);
      await deletion(tx);
      await runtime(tx, f.tenantId);
      expect(await erase(tx)).toHaveLength(1);
      await owner(tx, f.tenantId);
      const [row] = await tx<{ same: boolean }[]>`
        SELECT account_closed_at = now() AS same FROM learner_adult_alerts WHERE id = ${id}`;
      expect(row).toEqual({ same: true });
      expect(await tx`SELECT district_id FROM safety_record_subjects WHERE learner_id = ${f.learnerId}`).toEqual([
        { district_id: DISTRICT },
      ]);
    });
  });

  it("refuses destruction on either basis under an active tenant, learner or district hold", async () => {
    for (const [scopeType, scopeId] of [
      ["tenant", () => f.tenantId],
      // A learner hold placed with an upper-case id still matches.
      ["learner", () => f.learnerId.toUpperCase()],
      // The learner row is gone; the kept subject's district carries the hold.
      ["district", () => DISTRICT],
    ] as const) {
      await asOwner(async (tx) => {
        const id = await keptRecord(tx);
        await owner(tx);
        await hold(tx, scopeType, scopeId());
        await runtime(tx, f.tenantId);
        for (const destroy of [moderatorDestroy, ruleDestroy]) {
          const held = await refused(tx, (sp) => destroy(sp, id));
          expect(held.code, scopeType).toBe("23514");
          expect(held.message, scopeType).toContain("safety_destruction_legal_hold");
        }
        expect(await tx`SELECT 1 FROM learner_adult_alerts WHERE id = ${id}`).toHaveLength(1);
      });
    }
  });

  it("destroys once the hold is released or expired, and ignores a hold in another tenant", async () => {
    for (const o of [{ released: true }, { expired: true }, { tenantId: "other" }] as const) {
      await asOwner(async (tx) => {
        const id = await keptRecord(tx);
        await owner(tx);
        await hold(tx, "learner", f.learnerId, "tenantId" in o ? { tenantId: otherTenantId } : o);
        await runtime(tx, f.tenantId);
        await ruleDestroy(tx, id);
        expect(await tx`SELECT 1 FROM learner_adult_alerts WHERE id = ${id}`).toHaveLength(0);
        // The kept subject goes with the last record.
        expect(await tx`SELECT 1 FROM safety_record_subjects WHERE learner_id = ${f.learnerId}`).toHaveLength(0);
      });
    }
  });

  it("waits for the hold-placement lock", async () => {
    await asOwner(async (tx) => {
      const id = await keptRecord(tx);
      // Another transaction is placing a hold in this tenant.
      await other.begin(async (placing) => {
        await placing`SELECT pg_advisory_xact_lock(hashtextextended(${`privacy-hold:${f.tenantId}`}, 0))`;
        await tx`SET LOCAL lock_timeout = '200ms'`;
        const waited = await refused(tx, (sp) => ruleDestroy(sp, id));
        expect(waited.code).toBe("55P03");
      });
      await tx`SET LOCAL lock_timeout = 0`;
      await ruleDestroy(tx, id);
      expect(await tx`SELECT 1 FROM learner_adult_alerts WHERE id = ${id}`).toHaveLength(0);
    });
  });

  it("destroys a fenced learner's record on the sweep's decision, with the same limits as the rule basis", async () => {
    await asOwner(async (tx) => {
      const id = await alert(tx, f.tenantId, f.learnerId);
      const abuse = await alert(tx, f.tenantId, f.learnerId, "abuse_disclosure");
      await runtime(tx, f.tenantId);
      const notFenced = await refused(tx, (sp) => fencedDestroy(sp, id));
      expect(notFenced.code).toBe("22023");
      expect(notFenced.message).toContain("safety_destruction_not_fenced");

      await owner(tx);
      await fence(tx);
      await runtime(tx, f.tenantId);
      // The fence still refuses the sweep's own write of the decision.
      expect(
        (await refused(tx, (sp) => sp`UPDATE learner_adult_alerts SET delete_due_at = now() WHERE id = ${id}`)).message,
      ).toBe("subject_erasure_fenced");
      for (const [label, run, reason] of [
        ["abuse disclosure", (sp: Tx) => fencedDestroy(sp, abuse), "safety_destruction_abuse_needs_custodian"],
        ["no rule", (sp: Tx) => fencedDestroy(sp, id, { rules: "[]" }), "safety_destruction_not_due"],
        ["not due", (sp: Tx) => fencedDestroy(sp, id, { due: "2999-01-01T00:00:00Z" }), "safety_destruction_not_due"],
        ["kept", (sp: Tx) => fencedDestroy(sp, id, { keepUntil: "2999-01-01T00:00:00Z" }), "safety_destruction_before_keep_until"],
      ] as const) {
        const refusal = await refused(tx, run);
        expect(refusal.code, label).toBe("23514");
        expect(refusal.message, label).toContain(reason);
      }
      await owner(tx);
      await hold(tx, "district", DISTRICT);
      await runtime(tx, f.tenantId);
      expect((await refused(tx, (sp) => fencedDestroy(sp, id))).message).toContain("safety_destruction_legal_hold");
      await owner(tx);
      await tx`UPDATE legal_holds SET released_at = now() WHERE tenant_id = ${f.tenantId}`;
      await runtime(tx, f.tenantId);
      await fencedDestroy(tx, id);
      const destruction = await tx<{ basis: string; retention_rule_ids: string[]; instructed_by: string | null }[]>`
        SELECT basis, retention_rule_ids, instructed_by FROM safety_record_destructions WHERE alert_id = ${id}`;
      expect(destruction).toEqual([{ basis: "retention_rule", retention_rule_ids: ["fixture.v1"], instructed_by: null }]);
      expect(await tx`SELECT 1 FROM learner_adult_alerts WHERE id = ${id}`).toHaveLength(0);
    });
  });

  it("the down file refuses while a kept subject records a district, and otherwise reverses the migration", async () => {
    await asOwner(async (tx) => {
      await keptRecord(tx);
      await owner(tx);
      expect((await refused(tx, (sp) => sp.unsafe(DOWN))).message).toMatch(/\d+ kept subjects record a district/);
    });
    await asOwner(async (tx) => {
      await lockSafetyTablesForRoundTrip(tx);
      const objects = async () => {
        const [row] = await tx<{ district: number; held: string | null; fenced: string | null; closed: string | null; destroy: string; trigger: string }[]>`
          SELECT (SELECT count(*)::int FROM information_schema.columns
                   WHERE table_name = 'safety_record_subjects' AND column_name = 'district_id') AS district,
                 to_regprocedure('public.aivo_safety_record_held(uuid, uuid)')::text AS held,
                 to_regprocedure('public.aivo_destroy_fenced_safety_alert(uuid, jsonb, timestamptz, timestamptz)')::text AS fenced,
                 to_regprocedure('public.aivo_safety_record_account_closed(uuid)')::text AS closed,
                 pg_get_functiondef('public.aivo_destroy_safety_alert(uuid, text, uuid, text)'::regprocedure) AS destroy,
                 pg_get_functiondef('public.aivo_learner_delete_safety_records()'::regprocedure) AS trigger`;
        return row!;
      };
      const before = await objects();
      expect(before).toMatchObject({ district: 1, closed: null });
      expect(before.destroy).toContain("safety_destruction_legal_hold");
      expect(before.trigger).toContain("family_deletion_subjects");
      await tx.unsafe(GRANT_DOWN);
      await tx.unsafe(DOWN);
      const after = await objects();
      expect(after).toMatchObject({ district: 0, held: null, fenced: null });
      expect(after.closed).not.toBeNull();
      expect(after.destroy).not.toContain("legal_holds");
      expect(after.trigger).not.toContain("family_deletion_subjects");
      const [grants] = await tx`
        SELECT has_function_privilege('app_runtime', 'public.aivo_safety_record_account_closed(uuid)', 'EXECUTE') AS runtime_closes`;
      expect(grants).toEqual({ runtime_closes: true });
      await tx.unsafe(UP);
      await tx.unsafe(GRANT_UP);
      expect(await objects()).toEqual(before);
    });
  });
});
