/**
 * CC17 (migration 0498): safety records are kept, read and destroyed under
 * the law where the child is served (D14 as amended 2026-12-06), against
 * REAL Postgres.
 *
 * The rules under test:
 *   - an alert's place (jurisdiction, service context, IDEA) is set once;
 *     its retention decision may be recomputed; every other column stays
 *     fixed;
 *   - an abuse disclosure never carries a deletion date;
 *   - `aivo_destroy_safety_alert` is the only way a runtime role removes a
 *     safety record: not before `keep_until`; on a custodian instruction only
 *     from the school's named records officer, or AIVO's safety moderator for
 *     a family learner; on a retention rule only once due and never for an
 *     abuse disclosure;
 *   - it leaves one destruction row with no learner id and none of the
 *     child's words, and removes the alert's recipients, excerpt and read log;
 *   - a direct DELETE of a safety alert or its recipients is refused; other
 *     alerts still go with their learner;
 *   - the down file refuses while a destruction row or a records officer
 *     exists, and otherwise reverses the migration.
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
import { getTableConfig } from "drizzle-orm/pg-core";
import { learnerAdultAlerts, safetyRecordDestructions } from "../schema/index.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
const strict = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";
if (!url && strict) {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set: the 0498 suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const UP = readFileSync(path.join(DB_ROOT, "drizzle/0498_safety_record_retention.sql"), "utf8");
const DOWN = readFileSync(path.join(DB_ROOT, "drizzle/down/0498_safety_record_retention.down.sql"), "utf8");
// 0500 to 0502 build on these columns; the round trip takes them off first,
// newest first, and puts them back after.
const LATER = ["0500_safety_record_custody_and_events", "0501_safety_record_subjects", "0502_safety_record_subjects_fence"];
const LATER_UP = LATER.map((tag) => readFileSync(path.join(DB_ROOT, `drizzle/${tag}.sql`), "utf8"));
const LATER_DOWN = LATER.map((tag) => readFileSync(path.join(DB_ROOT, `drizzle/down/${tag}.down.sql`), "utf8")).reverse();
const ROLLBACK = new Error("rollback");
const WORDS = "synthetic test words, not a real disclosure";
const RULE = "us-family-coppa-retention.v1";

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

describe.runIf(!!url)("migration 0498 safety-record retention (CC17, live Postgres)", () => {
  let sql: postgres.Sql;
  let canActAsRuntime = false;
  const tenantIds: string[] = [];
  const userIds: string[] = [];
  const learnerIds: string[] = [];
  const schoolIds: string[] = [];

  interface District {
    tenantId: string;
    schoolId: string;
    learnerId: string;
    adminId: string;
    officerId: string;
    reporterId: string;
  }
  let a: District;
  let b: District;
  // A PLATFORM_ADMIN with an open 0509 grant: since 0511 the database takes a
  // family record's destruction only from a granted moderator.
  let moderatorId: string;

  async function user(tenantId: string, role: string) {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenantId}, ${`${role.toLowerCase()}-${randomUUID()}@example.test`}, ${role}, ${role}) RETURNING id`;
    userIds.push(row!.id);
    return row!.id;
  }

  async function district(label: string): Promise<District> {
    const [tenant] = await sql<{ id: string }[]>`
      INSERT INTO tenants (name, type) VALUES (${`retention-${label}-${randomUUID()}`}, 'B2B_SCHOOL') RETURNING id`;
    tenantIds.push(tenant!.id);
    const tenantId = tenant!.id;
    const [school] = await sql<{ id: string }[]>`
      INSERT INTO schools (tenant_id, name) VALUES (${tenantId}, 'Test School') RETURNING id`;
    schoolIds.push(school!.id);
    const parentId = await user(tenantId, "PARENT");
    const childId = await user(tenantId, "LEARNER");
    // The learner attends the school, so a school record knows its school (0500).
    const [learner] = await sql<{ id: string }[]>`
      INSERT INTO learners (tenant_id, user_id, parent_id, name, school_id)
      VALUES (${tenantId}, ${childId}, ${parentId}, 'Learner', ${school!.id}) RETURNING id`;
    learnerIds.push(learner!.id);
    return {
      tenantId,
      schoolId: school!.id,
      learnerId: learner!.id,
      adminId: await user(tenantId, "SCHOOL_ADMIN"),
      officerId: await user(tenantId, "SCHOOL_ADMIN"),
      reporterId: await user(tenantId, "TEACHER"),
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

  async function name(tx: Tx, d: District, userId: string, role: string) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO school_safeguarding_contacts (tenant_id, school_id, user_id, role, named_by)
      VALUES (${d.tenantId}, ${d.schoolId}, ${userId}, ${role}, ${d.adminId}) RETURNING id`;
    return row!.id;
  }

  interface AlertOptions {
    category?: string | null;
    context?: "school" | "family" | null;
    jurisdiction?: string | null;
    ruleIds?: string[];
    keepUntil?: string | null;
    deleteDueAt?: string | null;
  }

  /** Raises an alert, records its place, and, as the retention job would, its decision. */
  async function alert(tx: Tx, d: District, o: AlertOptions = {}) {
    const category = o.category === undefined ? "self_harm" : o.category;
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO learner_adult_alerts
        (tenant_id, learner_id, request_key, reason, urgency, context, safety_category, source_service,
         jurisdiction, service_context)
      VALUES (${d.tenantId}, ${d.learnerId}, ${`key-${randomUUID()}`},
              ${category ? "safety_concern" : "get_my_adult"}, 'immediate', 'school_session', ${category}, 'comms-svc',
              ${o.jurisdiction === undefined ? "US-IA" : o.jurisdiction},
              ${o.context === undefined ? "school" : o.context})
      RETURNING id`;
    const id = row!.id;
    if (o.ruleIds || o.keepUntil || o.deleteDueAt) {
      await tx`
        UPDATE learner_adult_alerts
           SET retention_rule_ids = ${tx.json(o.ruleIds ?? [])},
               retention_resolved_at = now(),
               keep_until = ${o.keepUntil ?? null},
               delete_due_at = ${o.deleteDueAt ?? null}
         WHERE id = ${id}`;
    }
    return id;
  }

  async function recipient(tx: Tx, d: District, alertId: string, userId: string) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO learner_adult_alert_recipients (tenant_id, learner_id, alert_id, role, user_id, status)
      VALUES (${d.tenantId}, ${d.learnerId}, ${alertId}, 'designated_reporter', ${userId}, 'sent') RETURNING id`;
    return row!.id;
  }

  async function destroy(tx: Tx, alertId: string, basis: string, by: string | null, role: string | null) {
    const [row] = await tx<{ id: string }[]>`
      SELECT public.aivo_destroy_safety_alert(${alertId}, ${basis}, ${by}, ${role}) AS id`;
    return row!.id;
  }

  async function exists(tx: Tx, table: string, id: string): Promise<boolean> {
    const rows = await tx.unsafe(`SELECT 1 FROM ${table} WHERE id = $1`, [id]);
    return rows.length > 0;
  }

  const PAST = "2020-01-01T00:00:00Z";
  const FUTURE = "2999-01-01T00:00:00Z";

  beforeAll(async () => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
    const [{ member }] = await sql<{ member: boolean }[]>`
      SELECT pg_has_role(current_user, 'app_runtime', 'MEMBER') AS member`;
    canActAsRuntime = member;
    if (!canActAsRuntime && strict) {
      throw new Error(
        "AIVO_REQUIRE_DB_CERTIFICATION=1 but the connecting role cannot SET ROLE app_runtime: the destruction and guard cases must execute, not skip",
      );
    }
    a = await district("a");
    b = await district("b");
    const granterId = await user(a.tenantId, "PLATFORM_ADMIN");
    moderatorId = await user(a.tenantId, "PLATFORM_ADMIN");
    await sql`INSERT INTO platform_safety_moderator_grants (user_id, granted_by, reason)
              VALUES (${moderatorId}, ${granterId}, 'Synthetic moderator rota')`;
  });

  afterAll(async () => {
    if (!sql) return;
    if (learnerIds.length > 0) {
      await sql`DELETE FROM learner_adult_alerts WHERE learner_id IN ${sql(learnerIds)}`;
      await sql`DELETE FROM learners WHERE id IN ${sql(learnerIds)}`;
    }
    if (schoolIds.length > 0) await sql`DELETE FROM schools WHERE id IN ${sql(schoolIds)}`;
    if (userIds.length > 0) await sql`DELETE FROM users WHERE id IN ${sql(userIds)}`;
    if (tenantIds.length > 0) await sql`DELETE FROM tenants WHERE id IN ${sql(tenantIds)}`;
    await sql.end({ timeout: 5 });
  });

  it("matches the Drizzle schema; the destruction row has no learner id and no text", async () => {
    const rows = await sql<{ table_name: string; column_name: string; data_type: string }[]>`
      SELECT table_name, column_name, data_type FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name IN ('learner_adult_alerts', 'safety_record_destructions')
       ORDER BY table_name, ordinal_position`;
    for (const table of [learnerAdultAlerts, safetyRecordDestructions]) {
      const config = getTableConfig(table);
      expect(rows.filter((r) => r.table_name === config.name).map((r) => r.column_name)).toEqual(
        config.columns.map((c) => c.name),
      );
    }
    const destruction = rows.filter((r) => r.table_name === "safety_record_destructions");
    expect(destruction.map((r) => r.column_name)).not.toContain("learner_id");
    expect(destruction.filter((r) => r.data_type === "text")).toEqual([]);
  });

  it("gives the runtime roles read access to the destruction record and the function, nothing more", async () => {
    const [privileges] = await sql`
      SELECT has_table_privilege('app_runtime', 'safety_record_destructions', 'SELECT') AS runtime_reads,
             has_table_privilege('app_runtime', 'safety_record_destructions', 'INSERT') AS runtime_inserts,
             has_table_privilege('app_runtime', 'safety_record_destructions', 'UPDATE') AS runtime_updates,
             has_table_privilege('app_runtime', 'safety_record_destructions', 'DELETE') AS runtime_deletes,
             has_function_privilege('app_runtime', 'public.aivo_destroy_safety_alert(uuid, text, uuid, text)', 'EXECUTE') AS runtime_destroys,
             has_table_privilege('aivo_app', 'safety_record_destructions', 'INSERT') AS app_inserts,
             has_function_privilege('aivo_app', 'public.aivo_destroy_safety_alert(uuid, text, uuid, text)', 'EXECUTE') AS app_destroys,
             (SELECT pg_get_userbyid(proowner) FROM pg_proc WHERE proname = 'aivo_destroy_safety_alert') <> 'app_runtime' AS owner_not_runtime,
             (SELECT relforcerowsecurity FROM pg_class WHERE relname = 'safety_record_destructions') AS forced_rls`;
    expect(privileges).toEqual({
      runtime_reads: true,
      runtime_inserts: false,
      runtime_updates: false,
      runtime_deletes: false,
      runtime_destroys: true,
      app_inserts: false,
      app_destroys: true,
      owner_not_runtime: true,
      forced_rls: true,
    });
  });

  it("sets an alert's place once, lets the retention decision change, and keeps the rest fixed", async () => {
    await asOwner(async (tx) => {
      const id = await alert(tx, a, { jurisdiction: null, context: null });
      await tx`UPDATE learner_adult_alerts SET jurisdiction = 'US-IA', service_context = 'school', served_under_idea = true WHERE id = ${id}`;
      for (const change of [
        (sp: Tx) => sp`UPDATE learner_adult_alerts SET jurisdiction = 'US-MN' WHERE id = ${id}`,
        (sp: Tx) => sp`UPDATE learner_adult_alerts SET service_context = 'family' WHERE id = ${id}`,
        (sp: Tx) => sp`UPDATE learner_adult_alerts SET served_under_idea = false WHERE id = ${id}`,
        (sp: Tx) => sp`UPDATE learner_adult_alerts SET jurisdiction = NULL WHERE id = ${id}`,
      ]) {
        expect((await refused(tx, change)).message).toContain("adult_alert_place_fixed");
      }
      expect(
        (await refused(tx, (sp) => sp`UPDATE learner_adult_alerts SET urgency = 'info' WHERE id = ${id}`)).message,
      ).toContain("adult_alert_immutable");
      // The retention job may record, then recompute, its decision.
      await tx`UPDATE learner_adult_alerts SET retention_rule_ids = ${tx.json([RULE])}, keep_until = ${PAST}, delete_due_at = ${FUTURE} WHERE id = ${id}`;
      await tx`UPDATE learner_adult_alerts SET retention_rule_ids = '[]'::jsonb, keep_until = NULL, delete_due_at = NULL WHERE id = ${id}`;
    });
  });

  it("refuses a malformed place and an inconsistent retention decision", async () => {
    await asOwner(async (tx) => {
      expect((await refused(tx, (sp) => alert(sp, a, { jurisdiction: "usa" }))).message).toContain(
        "chk_learner_adult_alerts_jurisdiction",
      );
      expect((await refused(tx, (sp) => alert(sp, a, { jurisdiction: "US-" }))).message).toContain(
        "chk_learner_adult_alerts_jurisdiction",
      );
      expect(
        (await refused(tx, (sp) => sp`
          INSERT INTO learner_adult_alerts (tenant_id, learner_id, request_key, reason, urgency, context, source_service, service_context)
          VALUES (${a.tenantId}, ${a.learnerId}, ${`key-${randomUUID()}`}, 'get_my_adult', 'soon', 'home', 'family-svc', 'clinic')`))
          .message,
      ).toContain("chk_learner_adult_alerts_service_context");
      // A deletion date needs a rule, and comes no earlier than the keep date.
      expect((await refused(tx, (sp) => alert(sp, a, { deleteDueAt: PAST }))).message).toContain(
        "chk_learner_adult_alerts_retention_dates",
      );
      expect(
        (await refused(tx, (sp) => alert(sp, a, { ruleIds: [RULE], keepUntil: FUTURE, deleteDueAt: PAST }))).message,
      ).toContain("chk_learner_adult_alerts_retention_dates");
      const id = await alert(tx, a);
      expect(
        (await refused(tx, (sp) => sp`UPDATE learner_adult_alerts SET retention_rule_ids = '{}'::jsonb WHERE id = ${id}`)).message,
      ).toContain("chk_learner_adult_alerts_retention_rule_ids");
    });
  });

  it("never gives an abuse disclosure a deletion date", async () => {
    await asOwner(async (tx) => {
      const err = await refused(tx, (sp) =>
        alert(sp, a, { category: "abuse_disclosure", ruleIds: [RULE], deleteDueAt: PAST }),
      );
      expect(err.message).toContain("chk_learner_adult_alerts_abuse_not_timed");
      // It may still carry a keep date.
      await alert(tx, a, { category: "abuse_disclosure", ruleIds: [RULE], keepUntil: FUTURE });
    });
  });

  it("destroys a school record on the named records officer's instruction, leaving only the destruction row", async (ctx) => {
    if (!canActAsRuntime) ctx.skip();
    await asRuntime(a.tenantId, async (tx) => {
      await name(tx, a, a.officerId, "records_officer");
      await name(tx, a, a.reporterId, "designated_reporter");
      const id = await alert(tx, a, { category: "abuse_disclosure", ruleIds: [RULE], keepUntil: PAST });
      const recipientId = await recipient(tx, a, id, a.reporterId);
      const [ex] = await tx<{ id: string }[]>`
        INSERT INTO safety_disclosure_excerpts (tenant_id, learner_id, alert_id, safety_category, excerpt, source_surface)
        VALUES (${a.tenantId}, ${a.learnerId}, ${id}, 'abuse_disclosure', ${WORDS}, 'speech_buddy') RETURNING id`;
      await tx`SELECT public.aivo_read_safety_disclosure_excerpt(${ex!.id}, ${a.reporterId}, 'designated_reporter')`;
      expect(await tx`SELECT 1 FROM safety_disclosure_excerpt_reads WHERE excerpt_id = ${ex!.id}`).toHaveLength(1);

      const destructionId = await destroy(tx, id, "custodian_instruction", a.officerId, "records_officer");

      expect(await exists(tx, "learner_adult_alerts", id)).toBe(false);
      expect(await exists(tx, "learner_adult_alert_recipients", recipientId)).toBe(false);
      expect(await exists(tx, "safety_disclosure_excerpts", ex!.id)).toBe(false);
      expect(await tx`SELECT 1 FROM safety_disclosure_excerpt_reads WHERE excerpt_id = ${ex!.id}`).toHaveLength(0);
      const [row] = await tx`SELECT * FROM safety_record_destructions WHERE id = ${destructionId}`;
      expect(row).toMatchObject({
        tenant_id: a.tenantId,
        alert_id: id,
        safety_category: "abuse_disclosure",
        service_context: "school",
        jurisdiction: "US-IA",
        basis: "custodian_instruction",
        retention_rule_ids: [RULE],
        instructed_by: a.officerId,
        instruction_role: "records_officer",
      });
      expect(Object.values(row!)).not.toContain(a.learnerId);
      // A record is destroyed once; the destruction row is never edited.
      expect((await refused(tx, (sp) => destroy(sp, id, "custodian_instruction", a.officerId, "records_officer"))).code).toBe(
        "P0002",
      );
      expect(
        (await refused(tx, (sp) => sp`UPDATE safety_record_destructions SET basis = 'retention_rule' WHERE id = ${destructionId}`))
          .code,
      ).toBe("42501");
    });
    // The trigger, not only the privilege, keeps the row fixed.
    await asOwner(async (tx) => {
      await tx`SELECT set_config('app.tenant_id', ${a.tenantId}, true)`;
      const id = await alert(tx, a, { context: "family", jurisdiction: "US" });
      const destructionId = await destroy(tx, id, "custodian_instruction", moderatorId, "safety_moderator");
      expect(
        (await refused(tx, (sp) => sp`UPDATE safety_record_destructions SET basis = 'retention_rule' WHERE id = ${destructionId}`))
          .message,
      ).toContain("safety_record_destruction_immutable");
    });
  });

  it("refuses a school record's destruction by anyone but a named, unrevoked records officer", async (ctx) => {
    if (!canActAsRuntime) ctx.skip();
    await asRuntime(a.tenantId, async (tx) => {
      await name(tx, a, a.reporterId, "designated_reporter");
      const id = await alert(tx, a, { category: "abuse_disclosure" });
      for (const [by, role] of [
        [a.reporterId, "records_officer"], // not named as one
        [a.reporterId, "designated_reporter"],
        [a.officerId, "safety_moderator"], // the moderator does not instruct a school record
        [b.officerId, "records_officer"], // another district's officer
      ] as const) {
        const err = await refused(tx, (sp) => destroy(sp, id, "custodian_instruction", by, role));
        expect(err.code).toBe("42501");
        expect(err.message).toContain("safety_destruction_not_custodian");
      }
      const contactId = await name(tx, a, a.officerId, "records_officer");
      await tx`UPDATE school_safeguarding_contacts SET revoked_at = now(), revoked_by = ${a.adminId} WHERE id = ${contactId}`;
      expect((await refused(tx, (sp) => destroy(sp, id, "custodian_instruction", a.officerId, "records_officer"))).message).toContain(
        "safety_destruction_not_custodian",
      );
      expect(
        (await refused(tx, (sp) => destroy(sp, id, "custodian_instruction", null, "records_officer"))).message,
      ).toContain("safety_destruction_instruction");
      expect(await exists(tx, "learner_adult_alerts", id)).toBe(true);
    });
  });

  it("destroys a family record only on the safety moderator's instruction, and never one of unknown context", async (ctx) => {
    if (!canActAsRuntime) ctx.skip();
    await asRuntime(a.tenantId, async (tx) => {
      await name(tx, a, a.officerId, "records_officer");
      const family = await alert(tx, a, { category: "abuse_disclosure", context: "family", jurisdiction: "US" });
      expect(
        (await refused(tx, (sp) => destroy(sp, family, "custodian_instruction", a.officerId, "records_officer"))).message,
      ).toContain("safety_destruction_not_custodian");
      const ungranted = await refused(tx, (sp) => destroy(sp, family, "custodian_instruction", randomUUID(), "safety_moderator"));
      expect([ungranted.code, (ungranted.message ?? "").split(":")[0]]).toEqual(["42501", "safety_destruction_not_moderator"]);
      const destructionId = await destroy(tx, family, "custodian_instruction", moderatorId, "safety_moderator");
      const [row] = await tx`SELECT service_context, instruction_role, instructed_by FROM safety_record_destructions WHERE id = ${destructionId}`;
      expect(row).toEqual({ service_context: "family", instruction_role: "safety_moderator", instructed_by: moderatorId });

      const unknown = await alert(tx, a, { context: null, jurisdiction: null });
      expect(
        (await refused(tx, (sp) => destroy(sp, unknown, "custodian_instruction", randomUUID(), "safety_moderator"))).message,
      ).toContain("safety_destruction_context_unknown");
    });
  });

  it("destroys on a retention rule only once due, never an abuse disclosure, and names no person", async (ctx) => {
    if (!canActAsRuntime) ctx.skip();
    await asRuntime(a.tenantId, async (tx) => {
      const notTimed = await alert(tx, a, { context: "family", jurisdiction: "US" });
      const notYet = await alert(tx, a, { context: "family", jurisdiction: "US", ruleIds: [RULE], deleteDueAt: FUTURE });
      for (const id of [notTimed, notYet]) {
        expect((await refused(tx, (sp) => destroy(sp, id, "retention_rule", null, null))).message).toContain(
          "safety_destruction_not_due",
        );
      }
      const abuse = await alert(tx, a, { category: "abuse_disclosure", context: "family", jurisdiction: "US", ruleIds: [RULE] });
      expect((await refused(tx, (sp) => destroy(sp, abuse, "retention_rule", null, null))).message).toContain(
        "safety_destruction_abuse_needs_custodian",
      );
      const due = await alert(tx, a, { context: "family", jurisdiction: "US", ruleIds: [RULE], keepUntil: PAST, deleteDueAt: PAST });
      expect(
        (await refused(tx, (sp) => destroy(sp, due, "retention_rule", randomUUID(), "safety_moderator"))).message,
      ).toContain("safety_destruction_instruction");
      const destructionId = await destroy(tx, due, "retention_rule", null, null);
      const [row] = await tx`SELECT basis, retention_rule_ids, instructed_by, instruction_role FROM safety_record_destructions WHERE id = ${destructionId}`;
      expect(row).toEqual({ basis: "retention_rule", retention_rule_ids: [RULE], instructed_by: null, instruction_role: null });
      expect(await exists(tx, "learner_adult_alerts", due)).toBe(false);
    });
  });

  it("refuses any destruction before the keep date, of a non-safety alert, or outside the alert's tenant", async (ctx) => {
    if (!canActAsRuntime) ctx.skip();
    await asRuntime(a.tenantId, async (tx) => {
      await name(tx, a, a.officerId, "records_officer");
      const kept = await alert(tx, a, { ruleIds: [RULE], keepUntil: FUTURE });
      expect(
        (await refused(tx, (sp) => destroy(sp, kept, "custodian_instruction", a.officerId, "records_officer"))).message,
      ).toContain("safety_destruction_before_keep_until");
      const ordinary = await alert(tx, a, { category: null });
      expect(
        (await refused(tx, (sp) => destroy(sp, ordinary, "custodian_instruction", a.officerId, "records_officer"))).message,
      ).toContain("safety_destruction_not_safety_record");
      expect((await refused(tx, (sp) => destroy(sp, kept, "shredder", null, null))).code).toBe("22023");
    });
    await asRuntime(a.tenantId, async (tx) => {
      const id = await alert(tx, a, { context: "family", jurisdiction: "US", ruleIds: [RULE], deleteDueAt: PAST });
      await tx`SELECT set_config('app.tenant_id', ${b.tenantId}, true)`;
      expect((await refused(tx, (sp) => destroy(sp, id, "retention_rule", null, null))).code).toBe("P0002");
    });
    await asRuntime(null, async (tx) => {
      expect((await refused(tx, (sp) => destroy(sp, randomUUID(), "retention_rule", null, null))).message).toContain(
        "safety_destruction_no_tenant",
      );
    });
  });

  it("refuses a direct DELETE of a safety alert or its recipients; other alerts still go", async (ctx) => {
    if (!canActAsRuntime) ctx.skip();
    await asRuntime(a.tenantId, async (tx) => {
      const safety = await alert(tx, a, { category: "abuse_disclosure" });
      const recipientId = await recipient(tx, a, safety, a.reporterId);
      for (const remove of [
        (sp: Tx) => sp`DELETE FROM learner_adult_alert_recipients WHERE id = ${recipientId}`,
        (sp: Tx) => sp`DELETE FROM learner_adult_alerts WHERE id = ${safety}`,
        (sp: Tx) => sp`DELETE FROM learner_adult_alerts WHERE learner_id = ${a.learnerId}`,
      ]) {
        const err = await refused(tx, remove);
        expect(err.code).toBe("42501");
        expect(err.message).toContain("safety_record_kept");
      }
      const ordinary = await alert(tx, a, { category: null });
      await recipient(tx, a, ordinary, a.reporterId);
      await tx`DELETE FROM learner_adult_alerts WHERE id = ${ordinary}`;
      expect(await exists(tx, "learner_adult_alerts", ordinary)).toBe(false);
      expect(await exists(tx, "learner_adult_alerts", safety)).toBe(true);
      expect(await exists(tx, "learner_adult_alert_recipients", recipientId)).toBe(true);
    });
  });

  it("the down file refuses while a destruction row or a records officer exists", async () => {
    await asOwner(async (tx) => {
      await name(tx, a, a.officerId, "records_officer");
      // Other suites name officers of their own, so the count is at least this one.
      expect((await refused(tx, (sp) => sp.unsafe(DOWN))).message).toMatch(/0 destruction records and [1-9]\d* named records officers exist/);
    });
    await asOwner(async (tx) => {
      await tx`SELECT set_config('app.tenant_id', ${a.tenantId}, true)`;
      const id = await alert(tx, a, { context: "family", jurisdiction: "US" });
      await destroy(tx, id, "custodian_instruction", moderatorId, "safety_moderator");
      expect((await refused(tx, (sp) => sp.unsafe(DOWN))).message).toContain("destruction records");
    });
  });

  it("the down file reverses the migration, and the up file applies again", async () => {
    await asOwner(async (tx) => {
      // The down file alters learner_adult_alerts; hold the safety tables
      // first, so a parallel suite waits instead of deadlocking.
      await lockSafetyTablesForRoundTrip(tx);
      const columns = async () =>
        (
          await tx<{ column_name: string }[]>`
            SELECT column_name FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'learner_adult_alerts' ORDER BY ordinal_position`
        ).map((r) => r.column_name);
      const before = await columns();
      for (const file of LATER_DOWN) await tx.unsafe(file);
      const without0500 = await columns();
      expect(without0500).toEqual(before.slice(0, -3));
      await tx.unsafe(DOWN);
      const after = await columns();
      const added = ["jurisdiction", "service_context", "served_under_idea", "retention_rule_ids", "retention_resolved_at", "keep_until", "delete_due_at"];
      expect(without0500.slice(-7)).toEqual(added);
      expect(after).toEqual(without0500.slice(0, -7));
      expect(await tx`SELECT to_regclass('public.safety_record_destructions') AS t`).toEqual([{ t: null }]);
      expect(await tx`SELECT 1 FROM pg_proc WHERE proname IN ('aivo_destroy_safety_alert', 'aivo_safety_record_delete_guard')`).toHaveLength(0);
      const id = await tx<{ id: string }[]>`
        INSERT INTO learner_adult_alerts (tenant_id, learner_id, request_key, reason, urgency, context, source_service)
        VALUES (${a.tenantId}, ${a.learnerId}, ${`key-${randomUUID()}`}, 'get_my_adult', 'soon', 'home', 'family-svc') RETURNING id`;
      expect(
        (await refused(tx, (sp) => sp`UPDATE learner_adult_alerts SET urgency = 'info' WHERE id = ${id[0]!.id}`)).message,
      ).toContain("adult_alert_immutable");
      expect(
        (await refused(tx, (sp) => name(sp, a, a.officerId, "records_officer"))).message,
      ).toContain("chk_school_safeguarding_contacts_role");
      await tx.unsafe(UP);
      for (const file of LATER_UP) await tx.unsafe(file);
      expect(await columns()).toEqual(before);
    });
  });
});
