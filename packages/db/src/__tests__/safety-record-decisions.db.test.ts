/**
 * Migration 0510 (Codex's CX13 re-check of 2026-12-07, finding 4): an abuse
 * disclosure's decision date, its custodian's keep decisions, and the
 * escalation the sweep records. REAL Postgres.
 *
 * The rules under test:
 *   - only an abuse disclosure has a decision target, in its own tenant and
 *     service context; the database sets `decision_due_at` (the later of the
 *     rule's date and the latest keep decision's review date) and replaces
 *     any value written;
 *   - an escalation is counted one at a time on the database's clock, and is
 *     cleared when the date moves later or is not yet due;
 *   - `aivo_keep_abuse_disclosure` accepts only the record's custodian (its
 *     school's records officer; a PLATFORM_ADMIN with an open moderator
 *     grant for a family record), a reason, and a review date after today and
 *     at most a year away; it moves the decision date and clears escalation;
 *   - a keep decision is never edited or deleted, except that the deciding
 *     user's deletion clears `decided_by`;
 *   - `aivo_destroy_abuse_disclosure_at_decision` destroys a family abuse
 *     disclosure for a granted moderator once its date has come, never
 *     before, never a school record, never under a legal hold, and takes the
 *     target and keep decisions with it;
 *   - both tables are written for a learner under the privacy-erasure fence;
 *   - the runtime roles read targets, write every target column except
 *     `decision_due_at`, only read keep decisions, and call the two functions;
 *   - the down file refuses while a keep decision exists, and otherwise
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
import { lockSafetyTablesForRoundTrip } from "./safety-round-trip-lock.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
const strict = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";
if (!url && strict) {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set: the 0510 suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const UP = readFileSync(path.join(DB_ROOT, "drizzle/0510_safety_record_decisions.sql"), "utf8");
const DOWN = readFileSync(path.join(DB_ROOT, "drizzle/down/0510_safety_record_decisions.down.sql"), "utf8");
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

describe.runIf(!!url)("migration 0510 safety-record decisions (live Postgres)", () => {
  let sql: postgres.Sql;
  const tenantIds: string[] = [];
  const userIds: string[] = [];
  const learnerIds: string[] = [];
  const schoolIds: string[] = [];

  let family: { tenantId: string; parentId: string; learnerId: string };
  let school: { tenantId: string; schoolId: string; otherSchoolId: string; learnerId: string; adminId: string; officerId: string; otherOfficerId: string };
  let granter: string;
  let moderator: string;
  let ungranted: string;

  async function user(tenantId: string, role: string) {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenantId}, ${`${role.toLowerCase()}-${randomUUID()}@example.test`}, ${role}, ${role}) RETURNING id`;
    userIds.push(row!.id);
    return row!.id;
  }

  async function tenant(type: string) {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO tenants (name, type) VALUES (${`decisions-${randomUUID()}`}, ${type}) RETURNING id`;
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

  async function familyAlert(tx: Tx, category = "abuse_disclosure") {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO learner_adult_alerts
        (tenant_id, learner_id, request_key, reason, urgency, context, safety_category, source_service, service_context, jurisdiction)
      VALUES (${family.tenantId}, ${family.learnerId}, ${`key-${randomUUID()}`}, 'safety_concern', 'immediate', 'home',
              ${category}, 'comms-svc', 'family', 'US')
      RETURNING id`;
    return row!.id;
  }

  async function schoolAlert(tx: Tx) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO learner_adult_alerts
        (tenant_id, learner_id, request_key, reason, urgency, context, safety_category, source_service,
         jurisdiction, service_context, school_id)
      VALUES (${school.tenantId}, ${school.learnerId}, ${`key-${randomUUID()}`}, 'safety_concern', 'immediate',
              'school_session', 'abuse_disclosure', 'comms-svc', 'US-IA', 'school', ${school.schoolId})
      RETURNING id`;
    return row!.id;
  }

  /** The sweep's write: a target whose rule date is `days` from now. */
  async function target(tx: Tx, alertId: string, tenantId: string, context: string, days: number) {
    await tx`
      INSERT INTO safety_record_decision_targets (alert_id, tenant_id, service_context, retention_rule_ids, rule_due_at, decision_due_at)
      VALUES (${alertId}, ${tenantId}, ${context}, '["fixture.v1"]'::jsonb, now() + make_interval(days => ${days}),
              now() + interval '50 years')`;
  }

  async function read(tx: Tx, alertId: string) {
    const [row] = await tx<
      { rule_due_at: Date; decision_due_at: Date; escalated_at: Date | null; escalation_count: number; now: Date }[]
    >`SELECT rule_due_at, decision_due_at, escalated_at, escalation_count, now() AS now
        FROM safety_record_decision_targets WHERE alert_id = ${alertId}`;
    return row;
  }

  async function grant(tx: Tx, userId: string) {
    await tx`INSERT INTO platform_safety_moderator_grants (user_id, granted_by, reason)
              VALUES (${userId}, ${granter}, 'Synthetic moderator rota')`;
  }

  const keep = (sp: Tx, alertId: string, by: string, role: string, o: { reason?: string; review?: string } = {}) =>
    sp`SELECT public.aivo_keep_abuse_disclosure(${alertId}, ${by}, ${role}, ${o.reason ?? "Open child-protection referral"},
         now() + ${o.review ?? "180 days"}::interval) AS id`;

  const destroyAtDecision = (sp: Tx, alertId: string, by: string) =>
    sp`SELECT public.aivo_destroy_abuse_disclosure_at_decision(${alertId}, ${by}) AS id`;

  async function fence(tx: Tx) {
    const [policy] = await tx<{ id: string }[]>`
      INSERT INTO privacy_execution_policies (version, manifest_json, manifest_hash, proposed_by)
      VALUES (${`decisions-fence-${randomUUID()}`}, '{}'::jsonb, ${"a".repeat(64)}, ${family.parentId}) RETURNING id`;
    const [job] = await tx<{ id: string }[]>`
      INSERT INTO privacy_execution_jobs
        (tenant_id, subject_id, operation, policy_id, requested_by, operation_hash, request_hash, plan_json, status)
      VALUES (${family.tenantId}, ${family.learnerId}, 'erase', ${policy!.id}, ${family.parentId}, ${"b".repeat(64)}, ${"c".repeat(64)}, '{}', 'running')
      RETURNING id`;
    await tx`INSERT INTO privacy_erasure_fences (tenant_id, subject_id, job_id) VALUES (${family.tenantId}, ${family.learnerId}, ${job!.id})`;
  }

  beforeAll(async () => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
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
      INSERT INTO learners (tenant_id, user_id, parent_id, name, date_of_birth)
      VALUES (${familyTenant}, ${childId}, ${parentId}, 'Synthetic Child', '2016-04-02') RETURNING id`;
    learnerIds.push(learner!.id);
    family = { tenantId: familyTenant, parentId, learnerId: learner!.id };
    granter = await user(familyTenant, "PLATFORM_ADMIN");
    moderator = await user(familyTenant, "PLATFORM_ADMIN");
    ungranted = await user(familyTenant, "PLATFORM_ADMIN");

    const districtTenant = await tenant("B2B_DISTRICT");
    const [north] = await sql<{ id: string }[]>`INSERT INTO schools (tenant_id, name) VALUES (${districtTenant}, 'North School') RETURNING id`;
    const [south] = await sql<{ id: string }[]>`INSERT INTO schools (tenant_id, name) VALUES (${districtTenant}, 'South School') RETURNING id`;
    schoolIds.push(north!.id, south!.id);
    const sParent = await user(districtTenant, "PARENT");
    const sChild = await user(districtTenant, "LEARNER");
    const [sLearner] = await sql<{ id: string }[]>`
      INSERT INTO learners (tenant_id, user_id, parent_id, name, school_id)
      VALUES (${districtTenant}, ${sChild}, ${sParent}, 'Learner', ${north!.id}) RETURNING id`;
    learnerIds.push(sLearner!.id);
    school = {
      tenantId: districtTenant,
      schoolId: north!.id,
      otherSchoolId: south!.id,
      learnerId: sLearner!.id,
      adminId: await user(districtTenant, "SCHOOL_ADMIN"),
      officerId: await user(districtTenant, "SCHOOL_ADMIN"),
      otherOfficerId: await user(districtTenant, "SCHOOL_ADMIN"),
    };
    await sql`
      INSERT INTO school_safeguarding_contacts (tenant_id, school_id, user_id, role, named_by)
      VALUES (${districtTenant}, ${north!.id}, ${school.officerId}, 'records_officer', ${school.adminId}),
             (${districtTenant}, ${south!.id}, ${school.otherOfficerId}, 'records_officer', ${school.adminId})`;
  });

  afterAll(async () => {
    if (!sql) return;
    if (learnerIds.length > 0) {
      await sql`DELETE FROM learner_adult_alerts WHERE learner_id IN ${sql(learnerIds)}`;
      await sql`DELETE FROM learners WHERE id IN ${sql(learnerIds)}`;
    }
    if (tenantIds.length > 0) await sql`DELETE FROM school_safeguarding_contacts WHERE tenant_id IN ${sql(tenantIds)}`;
    if (schoolIds.length > 0) await sql`DELETE FROM schools WHERE id IN ${sql(schoolIds)}`;
    if (userIds.length > 0) await sql`DELETE FROM users WHERE id IN ${sql(userIds)}`;
    if (tenantIds.length > 0) await sql`DELETE FROM tenants WHERE id IN ${sql(tenantIds)}`;
    await sql.end({ timeout: 5 });
  });

  it("gives the runtime roles only the writes the sweep and the two functions need", async () => {
    const [grants] = await sql<
      { target_select: boolean; target_insert: boolean; target_delete: boolean; rule_update: boolean; due_update: boolean;
        keep_select: boolean; keep_insert: boolean; keep_update: boolean; keep_delete: boolean;
        keep_fn: boolean; destroy_fn: boolean; custodian_fn: boolean; forced: boolean }[]
    >`
      SELECT has_table_privilege('app_runtime', 'safety_record_decision_targets', 'SELECT') AS target_select,
             has_table_privilege('app_runtime', 'safety_record_decision_targets', 'INSERT') AS target_insert,
             has_table_privilege('app_runtime', 'safety_record_decision_targets', 'DELETE') AS target_delete,
             has_column_privilege('app_runtime', 'safety_record_decision_targets', 'rule_due_at', 'UPDATE') AS rule_update,
             has_column_privilege('app_runtime', 'safety_record_decision_targets', 'decision_due_at', 'UPDATE') AS due_update,
             has_table_privilege('app_runtime', 'safety_record_keep_decisions', 'SELECT') AS keep_select,
             has_table_privilege('app_runtime', 'safety_record_keep_decisions', 'INSERT') AS keep_insert,
             has_table_privilege('app_runtime', 'safety_record_keep_decisions', 'UPDATE') AS keep_update,
             has_table_privilege('app_runtime', 'safety_record_keep_decisions', 'DELETE') AS keep_delete,
             has_function_privilege('app_runtime', 'public.aivo_keep_abuse_disclosure(uuid, uuid, text, text, timestamptz)', 'EXECUTE') AS keep_fn,
             has_function_privilege('app_runtime', 'public.aivo_destroy_abuse_disclosure_at_decision(uuid, uuid)', 'EXECUTE') AS destroy_fn,
             has_function_privilege('app_runtime', 'public.aivo_safety_record_custodian(public.learner_adult_alerts, uuid, text)', 'EXECUTE') AS custodian_fn,
             (SELECT bool_and(relforcerowsecurity) FROM pg_class
               WHERE relname IN ('safety_record_decision_targets', 'safety_record_keep_decisions')) AS forced`;
    expect(grants).toEqual({
      target_select: true, target_insert: true, target_delete: true, rule_update: true, due_update: false,
      keep_select: true, keep_insert: false, keep_update: false, keep_delete: false,
      keep_fn: true, destroy_fn: true, custodian_fn: false, forced: true,
    });
  });

  it("dates only an abuse disclosure, in its own tenant and context, and sets the date itself", async () => {
    await asOwner(async (tx) => {
      const abuse = await familyAlert(tx);
      const selfHarm = await familyAlert(tx, "self_harm");
      await runtime(tx, family.tenantId);
      expect((await refused(tx, (sp) => target(sp, selfHarm, family.tenantId, "family", -1))).message)
        .toMatch(/^safety_decision_target_not_abuse_disclosure/);
      expect((await refused(tx, (sp) => target(sp, abuse, family.tenantId, "school", -1))).message)
        .toMatch(/^safety_decision_target_context/);
      expect((await refused(tx, (sp) => target(sp, abuse, school.tenantId, "family", -1))).message)
        .toMatch(/^safety_decision_target_tenant/);

      await target(tx, abuse, family.tenantId, "family", -1);
      const row = await read(tx, abuse);
      expect(row!.decision_due_at.getTime()).toBe(row!.rule_due_at.getTime());
      expect(row!.escalation_count).toBe(0);
      expect((await refused(tx, (sp) => sp`UPDATE safety_record_decision_targets SET decision_due_at = now() WHERE alert_id = ${abuse}`)).code)
        .toBe("42501");
      expect((await refused(tx, (sp) => sp`UPDATE safety_record_decision_targets SET tenant_id = ${school.tenantId} WHERE alert_id = ${abuse}`)).code)
        .toBe("42501");
    });
  });

  it("counts escalations one at a time and starts over when the date moves", async () => {
    await asOwner(async (tx) => {
      const abuse = await familyAlert(tx);
      await runtime(tx, family.tenantId);
      await target(tx, abuse, family.tenantId, "family", -1);
      await tx`UPDATE safety_record_decision_targets SET escalation_count = escalation_count + 1, escalated_at = '2000-01-01'
                WHERE alert_id = ${abuse}`;
      let row = await read(tx, abuse);
      expect(row!.escalation_count).toBe(1);
      expect(row!.escalated_at!.getTime()).toBe(row!.now.getTime());
      expect((await refused(tx, (sp) => sp`UPDATE safety_record_decision_targets SET escalation_count = 3 WHERE alert_id = ${abuse}`)).message)
        .toMatch(/^safety_decision_target_escalation/);

      // A rule date that moves into the future is not due: no escalation.
      await tx`UPDATE safety_record_decision_targets SET rule_due_at = now() + interval '30 days' WHERE alert_id = ${abuse}`;
      row = await read(tx, abuse);
      expect(row!.escalation_count).toBe(0);
      expect(row!.escalated_at).toBeNull();
      expect(row!.decision_due_at.getTime()).toBe(row!.rule_due_at.getTime());
    });
  });

  it("lets a school record's own records officer keep it, and nobody else", async () => {
    await asOwner(async (tx) => {
      const id = await schoolAlert(tx);
      await runtime(tx, school.tenantId);
      expect((await refused(tx, (sp) => keep(sp, id, school.officerId, "records_officer"))).message)
        .toMatch(/^safety_keep_no_decision_date/);
      await target(tx, id, school.tenantId, "school", -1);
      await tx`UPDATE safety_record_decision_targets SET escalation_count = 1, escalated_at = now() WHERE alert_id = ${id}`;

      expect((await refused(tx, (sp) => keep(sp, id, school.otherOfficerId, "records_officer"))).code).toBe("42501");
      expect((await refused(tx, (sp) => keep(sp, id, school.officerId, "safety_moderator"))).code).toBe("42501");
      expect((await refused(tx, (sp) => keep(sp, id, school.officerId, "records_officer", { review: "-1 day" }))).message)
        .toMatch(/^safety_keep_review_date/);
      expect((await refused(tx, (sp) => keep(sp, id, school.officerId, "records_officer", { review: "400 days" }))).message)
        .toMatch(/^safety_keep_review_date/);
      expect((await refused(tx, (sp) => keep(sp, id, school.officerId, "records_officer", { reason: "   " }))).message)
        .toMatch(/chk_safety_record_keep_decisions_reason/);
      expect((await refused(tx, (sp) => sp`
        INSERT INTO safety_record_keep_decisions (tenant_id, alert_id, decided_by, decider_role, reason, review_at)
        VALUES (${school.tenantId}, ${id}, ${school.officerId}, 'records_officer', 'Direct', now() + interval '1 day')`)).code).toBe("42501");

      const [kept] = await keep(tx, id, school.officerId, "records_officer");
      expect(kept!.id).toMatch(/^[0-9a-f-]{36}$/);
      const [decision] = await tx<{ review_at: Date; decided_at: Date; decider_role: string; reason: string }[]>`
        SELECT review_at, decided_at, decider_role, reason FROM safety_record_keep_decisions WHERE id = ${kept!.id}`;
      expect(decision!.decider_role).toBe("records_officer");
      expect(decision!.reason).toBe("Open child-protection referral");
      const row = await read(tx, id);
      expect(decision!.decided_at.getTime()).toBe(row!.now.getTime());
      expect(row!.decision_due_at.getTime()).toBe(decision!.review_at.getTime());
      expect(row!.escalation_count).toBe(0);
      expect(row!.escalated_at).toBeNull();

      // The sweep rewriting the rule's date keeps the later review date.
      await tx`UPDATE safety_record_decision_targets SET rule_due_at = now() - interval '2 days', computed_at = now() WHERE alert_id = ${id}`;
      expect((await read(tx, id))!.decision_due_at.getTime()).toBe(decision!.review_at.getTime());

      // Never edited or deleted, except that deleting the decider clears decided_by.
      await owner(tx, school.tenantId);
      expect((await refused(tx, (sp) => sp`UPDATE safety_record_keep_decisions SET reason = 'Changed' WHERE id = ${kept!.id}`)).message)
        .toMatch(/^safety_keep_decision_append_only/);
      expect((await refused(tx, (sp) => sp`DELETE FROM safety_record_keep_decisions WHERE id = ${kept!.id}`)).message)
        .toMatch(/^safety_keep_decision_append_only/);
      await tx`UPDATE safety_record_keep_decisions SET decided_by = NULL WHERE id = ${kept!.id}`;
    });
  });

  it("lets only a granted moderator keep or destroy a family abuse disclosure, and only once its date has come", async () => {
    await asOwner(async (tx) => {
      const id = await familyAlert(tx);
      const later = await familyAlert(tx);
      await grant(tx, moderator);
      await runtime(tx, family.tenantId);
      await target(tx, id, family.tenantId, "family", -1);
      await target(tx, later, family.tenantId, "family", 10);

      expect((await refused(tx, (sp) => keep(sp, id, ungranted, "safety_moderator"))).code).toBe("42501");
      expect((await refused(tx, (sp) => destroyAtDecision(sp, id, ungranted))).code).toBe("42501");
      expect((await refused(tx, (sp) => destroyAtDecision(sp, later, moderator))).message)
        .toMatch(/^safety_destruction_decision_not_due/);

      // A legal hold still refuses, through aivo_destroy_safety_alert. The
      // savepoint's rollback removes the hold and restores the runtime role.
      const held = await refused(tx, async (sp) => {
        await owner(sp);
        await sp`INSERT INTO legal_holds (tenant_id, scope_type, scope_id, reason, custodian)
                  VALUES (${family.tenantId}, 'learner', ${family.learnerId}, 'Synthetic matter', 'Synthetic counsel')`;
        await runtime(sp, family.tenantId);
        await destroyAtDecision(sp, id, moderator);
      });
      expect(held.message).toMatch(/^safety_destruction_legal_hold/);

      await keep(tx, later, moderator, "safety_moderator", { review: "200 days" });
      const [{ id: destructionId }] = await destroyAtDecision(tx, id, moderator);
      const [destruction] = await tx<{ basis: string; instruction_role: string; instructed_by: string }[]>`
        SELECT basis, instruction_role, instructed_by FROM safety_record_destructions WHERE id = ${destructionId}`;
      expect(destruction).toEqual({ basis: "custodian_instruction", instruction_role: "safety_moderator", instructed_by: moderator });
      expect(await tx`SELECT 1 FROM safety_record_decision_targets WHERE alert_id = ${id}`).toHaveLength(0);

      // A revoked grant no longer keeps anything.
      await owner(tx);
      await tx`UPDATE platform_safety_moderator_grants SET revoked_at = now(), revoked_by = ${granter}
                WHERE user_id = ${moderator} AND revoked_at IS NULL`;
      await runtime(tx, family.tenantId);
      expect((await refused(tx, (sp) => keep(sp, later, moderator, "safety_moderator"))).code).toBe("42501");
      // Nor does the destruction function take the revoked moderator's
      // instruction (0511).
      const direct = await refused(tx, (sp) =>
        sp`SELECT public.aivo_destroy_safety_alert(${later}, 'custodian_instruction', ${moderator}, 'safety_moderator')`);
      expect([direct.code, (direct.message ?? "").split(":")[0]]).toEqual(["42501", "safety_destruction_not_moderator"]);

      // Destroying the record takes its keep decisions with it.
      await owner(tx);
      await grant(tx, moderator);
      await owner(tx, family.tenantId);
      await tx`SELECT public.aivo_destroy_safety_alert(${later}, 'custodian_instruction', ${moderator}, 'safety_moderator')`;
      expect(await tx`SELECT 1 FROM safety_record_keep_decisions WHERE alert_id = ${later}`).toHaveLength(0);
    });
  });

  it("refuses the decision path for a school record or a record that is not an abuse disclosure", async () => {
    await asOwner(async (tx) => {
      const schoolRecord = await schoolAlert(tx);
      await grant(tx, moderator);
      await runtime(tx, school.tenantId);
      await target(tx, schoolRecord, school.tenantId, "school", -1);
      expect((await refused(tx, (sp) => destroyAtDecision(sp, schoolRecord, moderator))).message)
        .toMatch(/^safety_destruction_not_family_abuse_disclosure/);
      await owner(tx);
      const selfHarm = await familyAlert(tx, "self_harm");
      await runtime(tx, family.tenantId);
      expect((await refused(tx, (sp) => keep(sp, selfHarm, moderator, "safety_moderator"))).message)
        .toMatch(/^safety_keep_not_abuse_disclosure/);
      expect((await refused(tx, (sp) => destroyAtDecision(sp, selfHarm, moderator))).message)
        .toMatch(/^safety_destruction_not_family_abuse_disclosure/);
    });
  });

  it("dates, keeps and destroys the record of a learner under the privacy-erasure fence", async () => {
    await asOwner(async (tx) => {
      const id = await familyAlert(tx);
      await grant(tx, moderator);
      await fence(tx);
      await runtime(tx, family.tenantId);
      // The alert itself is fenced; its decision date is not.
      expect((await refused(tx, (sp) => sp`UPDATE learner_adult_alerts SET keep_until = now() WHERE id = ${id}`)).message)
        .toMatch(/^subject_erasure_fenced/);
      await target(tx, id, family.tenantId, "family", -1);
      await keep(tx, id, moderator, "safety_moderator", { review: "1 day" });
      expect((await refused(tx, (sp) => destroyAtDecision(sp, id, moderator))).message)
        .toMatch(/^safety_destruction_decision_not_due/);
      await owner(tx, family.tenantId);
      await tx`ALTER TABLE safety_record_keep_decisions DISABLE TRIGGER safety_record_keep_decisions_guard`;
      await tx`UPDATE safety_record_keep_decisions SET decided_at = now() - interval '2 days', review_at = now() - interval '1 day' WHERE alert_id = ${id}`;
      await tx`ALTER TABLE safety_record_keep_decisions ENABLE TRIGGER safety_record_keep_decisions_guard`;
      await tx`UPDATE safety_record_decision_targets SET computed_at = now() WHERE alert_id = ${id}`;
      await runtime(tx, family.tenantId);
      const [{ id: destructionId }] = await destroyAtDecision(tx, id, moderator);
      expect(destructionId).toMatch(/^[0-9a-f-]{36}$/);
    });
  });

  it("down refuses while a keep decision exists, then reverses the migration", async () => {
    await asOwner(async (tx) => {
      const id = await schoolAlert(tx);
      await runtime(tx, school.tenantId);
      await target(tx, id, school.tenantId, "school", -1);
      await keep(tx, id, school.officerId, "records_officer");
      await owner(tx);
      expect((await refused(tx, (sp) => sp.unsafe(DOWN))).message).toMatch(/^0510 down: 1 keep decisions exist/);
    });
    await asOwner(async (tx) => {
      await lockSafetyTablesForRoundTrip(tx);
      await tx.unsafe(DOWN);
      const [gone] = await tx<{ targets: string | null; keeps: string | null; keep_fn: string | null }[]>`
        SELECT to_regclass('safety_record_decision_targets')::text AS targets,
               to_regclass('safety_record_keep_decisions')::text AS keeps,
               to_regprocedure('public.aivo_keep_abuse_disclosure(uuid, uuid, text, text, timestamptz)')::text AS keep_fn`;
      expect(gone).toEqual({ targets: null, keeps: null, keep_fn: null });
      await tx.unsafe(UP);
      const [back] = await tx<{ targets: string | null }[]>`SELECT to_regclass('safety_record_decision_targets')::text AS targets`;
      expect(back!.targets).toBe("safety_record_decision_targets");
    });
  });
});
