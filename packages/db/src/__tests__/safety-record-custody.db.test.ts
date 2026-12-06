/**
 * Migration 0500 (CC17 follow-up, D14 as amended 2026-12-06): a school
 * safety record belongs to the school that created it, and the database
 * dates the events its retention rules count from. REAL Postgres.
 *
 * The rules under test:
 *   - a school record's `school_id` comes from the learner's school, or their
 *     one active classroom enrollment; a writer can't name a school the
 *     learner doesn't attend, can't change it, and a family record has none;
 *   - `served_under_idea` is true when AIVO holds an in-force IEP, otherwise
 *     null; `false` is refused, and a family record carries no value;
 *   - only the creating school's named records officer instructs a school
 *     record's destruction, and a record whose school is unknown is refused;
 *   - `services_ended_at` is set when the learner stops attending the
 *     record's school and cleared, with `delete_due_at`, if they return;
 *   - `account_closed_at` is set only by `aivo_safety_record_account_closed`,
 *     and only once a deletion request covering the learner is processing
 *     or completed;
 *   - no runtime role writes either date directly;
 *   - the down file refuses while an event date exists, and otherwise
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

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
const strict = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";
if (!url && strict) {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set: the 0500 suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const UP = readFileSync(path.join(DB_ROOT, "drizzle/0500_safety_record_custody_and_events.sql"), "utf8");
const DOWN = readFileSync(path.join(DB_ROOT, "drizzle/down/0500_safety_record_custody_and_events.down.sql"), "utf8");
// 0501 and 0502 build on 0500; the round trip takes them off first, newest
// first, and puts them back after.
const LATER = ["0501_safety_record_subjects", "0502_safety_record_subjects_fence"];
const LATER_UP = LATER.map((tag) => readFileSync(path.join(DB_ROOT, `drizzle/${tag}.sql`), "utf8"));
const LATER_DOWN = LATER.map((tag) => readFileSync(path.join(DB_ROOT, `drizzle/down/${tag}.down.sql`), "utf8")).reverse();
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

describe.runIf(!!url)("migration 0500 safety-record custody and events (live Postgres)", () => {
  let sql: postgres.Sql;
  const tenantIds: string[] = [];
  const userIds: string[] = [];
  const learnerIds: string[] = [];
  const schoolIds: string[] = [];
  const classroomIds: string[] = [];

  interface District {
    tenantId: string;
    schoolId: string;
    otherSchoolId: string;
    learnerId: string;
    parentId: string;
    adminId: string;
    officerId: string;
    otherOfficerId: string;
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

  async function school(tenantId: string, name: string) {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO schools (tenant_id, name) VALUES (${tenantId}, ${name}) RETURNING id`;
    schoolIds.push(row!.id);
    return row!.id;
  }

  async function district(label: string): Promise<District> {
    const [tenant] = await sql<{ id: string }[]>`
      INSERT INTO tenants (name, type) VALUES (${`custody-${label}-${randomUUID()}`}, 'B2B_DISTRICT') RETURNING id`;
    tenantIds.push(tenant!.id);
    const tenantId = tenant!.id;
    const schoolId = await school(tenantId, "North School");
    const otherSchoolId = await school(tenantId, "South School");
    const parentId = await user(tenantId, "PARENT");
    const childId = await user(tenantId, "LEARNER");
    const [learner] = await sql<{ id: string }[]>`
      INSERT INTO learners (tenant_id, user_id, parent_id, name, school_id)
      VALUES (${tenantId}, ${childId}, ${parentId}, 'Learner', ${schoolId}) RETURNING id`;
    learnerIds.push(learner!.id);
    return {
      tenantId,
      schoolId,
      otherSchoolId,
      learnerId: learner!.id,
      parentId,
      adminId: await user(tenantId, "SCHOOL_ADMIN"),
      officerId: await user(tenantId, "SCHOOL_ADMIN"),
      otherOfficerId: await user(tenantId, "SCHOOL_ADMIN"),
    };
  }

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

  async function asOwner(body: (tx: Tx) => Promise<void>) {
    await expect(
      sql.begin(async (tx) => {
        await body(tx);
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  }

  async function officer(tx: Tx, d: District, schoolId: string, userId: string) {
    await tx`
      INSERT INTO school_safeguarding_contacts (tenant_id, school_id, user_id, role, named_by)
      VALUES (${d.tenantId}, ${schoolId}, ${userId}, 'records_officer', ${d.adminId})`;
  }

  interface AlertOptions {
    context?: "school" | "family" | null;
    schoolId?: string | null;
    idea?: boolean | null;
    category?: string;
  }

  async function alert(tx: Tx, d: District, o: AlertOptions = {}) {
    const [row] = await tx<{ id: string; school_id: string | null; served_under_idea: boolean | null }[]>`
      INSERT INTO learner_adult_alerts
        (tenant_id, learner_id, request_key, reason, urgency, context, safety_category, source_service,
         jurisdiction, service_context, school_id, served_under_idea)
      VALUES (${d.tenantId}, ${d.learnerId}, ${`key-${randomUUID()}`}, 'safety_concern', 'immediate',
              ${o.context === "family" ? "home" : "school_session"}, ${o.category ?? "self_harm"}, 'comms-svc',
              'US-IA', ${o.context === undefined ? "school" : o.context}, ${o.schoolId ?? null}, ${o.idea ?? null})
      RETURNING id, school_id, served_under_idea`;
    return row!;
  }

  async function dates(tx: Tx, id: string) {
    const [row] = await tx<{ services_ended_at: Date | null; account_closed_at: Date | null; delete_due_at: Date | null }[]>`
      SELECT services_ended_at, account_closed_at, delete_due_at FROM learner_adult_alerts WHERE id = ${id}`;
    return row!;
  }

  async function classroom(tx: Tx, d: District, schoolId: string) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO classrooms (tenant_id, school_id, name) VALUES (${d.tenantId}, ${schoolId}, 'Room') RETURNING id`;
    classroomIds.push(row!.id);
    return row!.id;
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
    a = await district("a");
    b = await district("b");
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

  it("lets the runtime roles date an account closure, and nothing else of the event machinery", async () => {
    const [privileges] = await sql`
      SELECT has_function_privilege('app_runtime', 'public.aivo_safety_record_account_closed(uuid)', 'EXECUTE') AS runtime_closes,
             has_function_privilege('aivo_app', 'public.aivo_safety_record_account_closed(uuid)', 'EXECUTE') AS app_closes,
             has_function_privilege('app_runtime', 'public.aivo_safety_school_attendance_sync(uuid, uuid)', 'EXECUTE') AS runtime_syncs,
             (SELECT pg_get_userbyid(proowner) FROM pg_proc WHERE proname = 'aivo_safety_school_attendance_sync') <> 'app_runtime' AS owner_not_runtime`;
    expect(privileges).toEqual({ runtime_closes: true, app_closes: true, runtime_syncs: false, owner_not_runtime: true });
    const triggers = await sql<{ rel: string; tgname: string }[]>`
      SELECT c.relname AS rel, g.tgname FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid
       WHERE g.tgname IN ('learner_adult_alerts_place', 'learners_safety_attendance', 'classroom_enrollments_safety_attendance')
       ORDER BY 1, 2`;
    expect(triggers).toEqual([
      { rel: "classroom_enrollments", tgname: "classroom_enrollments_safety_attendance" },
      { rel: "learner_adult_alerts", tgname: "learner_adult_alerts_place" },
      { rel: "learners", tgname: "learners_safety_attendance" },
    ]);
  });

  it("records the school that raised a school record, and only a school the learner attends", async () => {
    await asRuntime(a.tenantId, async (tx) => {
      expect((await alert(tx, a)).school_id).toBe(a.schoolId);
      expect((await alert(tx, a, { schoolId: a.schoolId })).school_id).toBe(a.schoolId);
      expect(
        (await refused(tx, (sp) => alert(sp, a, { schoolId: a.otherSchoolId }))).message,
      ).toContain("adult_alert_school_not_attended");
      expect((await refused(tx, (sp) => alert(sp, a, { context: "family", schoolId: a.schoolId }))).message).toContain(
        "chk_learner_adult_alerts_custody_context",
      );
      expect((await alert(tx, a, { context: "family" })).school_id).toBeNull();
      const raised = await alert(tx, a);
      expect(
        (await refused(tx, (sp) => sp`UPDATE learner_adult_alerts SET school_id = ${a.otherSchoolId} WHERE id = ${raised.id}`)).message,
      ).toContain("adult_alert_place_fixed");
    });
    await asOwner(async (tx) => {
      // No school on the learner: one active enrollment names it; two leave it unknown.
      await tx`UPDATE learners SET school_id = NULL WHERE id = ${a.learnerId}`;
      const north = await classroom(tx, a, a.schoolId);
      await tx`INSERT INTO classroom_enrollments (classroom_id, learner_id) VALUES (${north}, ${a.learnerId})`;
      expect((await alert(tx, a)).school_id).toBe(a.schoolId);
      const south = await classroom(tx, a, a.otherSchoolId);
      await tx`INSERT INTO classroom_enrollments (classroom_id, learner_id) VALUES (${south}, ${a.learnerId})`;
      expect((await alert(tx, a)).school_id).toBeNull();
    });
  });

  it("marks a school record as served under IDEA only from an in-force IEP, and never as not served", async () => {
    await asOwner(async (tx) => {
      expect((await alert(tx, a)).served_under_idea).toBeNull();
      expect((await refused(tx, (sp) => alert(sp, a, { idea: false }))).message).toContain("adult_alert_idea_unknown");
      expect((await refused(tx, (sp) => alert(sp, a, { context: "family", idea: true }))).message).toContain(
        "chk_learner_adult_alerts_custody_context",
      );
      await tx`
        INSERT INTO sped_iep_plans (tenant_id, district_id, school_id, learner_id, lifecycle_state, plan_type, active_version_id)
        VALUES (${a.tenantId}, ${randomUUID()}, ${a.schoolId}, ${a.learnerId}, 'draft', 'iep', NULL)`;
      expect((await alert(tx, a)).served_under_idea).toBeNull();
      await tx`
        INSERT INTO sped_iep_plans (tenant_id, district_id, school_id, learner_id, lifecycle_state, plan_type, active_version_id)
        VALUES (${a.tenantId}, ${randomUUID()}, ${a.schoolId}, ${a.learnerId}, 'active', 'section_504', ${randomUUID()})`;
      expect((await alert(tx, a)).served_under_idea).toBeNull();
      await tx`
        INSERT INTO sped_iep_plans (tenant_id, district_id, school_id, learner_id, lifecycle_state, plan_type, active_version_id)
        VALUES (${a.tenantId}, ${randomUUID()}, ${a.schoolId}, ${a.learnerId}, 'active', 'iep', ${randomUUID()})`;
      expect((await alert(tx, a)).served_under_idea).toBe(true);
      expect((await alert(tx, a, { context: "family" })).served_under_idea).toBeNull();
    });
  });

  it("takes a school record's destruction only from the records officer of the school that created it", async () => {
    await asRuntime(a.tenantId, async (tx) => {
      await tx`SET LOCAL ROLE NONE`;
      await officer(tx, a, a.otherSchoolId, a.otherOfficerId);
      await officer(tx, a, a.schoolId, a.officerId);
      await tx`SET LOCAL ROLE app_runtime`;
      const record = await alert(tx, a, { category: "abuse_disclosure" });
      const destroy = (sp: Tx, by: string) =>
        sp`SELECT public.aivo_destroy_safety_alert(${record.id}, 'custodian_instruction', ${by}, 'records_officer')`;
      expect((await refused(tx, (sp) => destroy(sp, a.otherOfficerId))).message).toContain("safety_destruction_not_custodian");
      await destroy(tx, a.officerId);
      const [row] = await tx<{ school_id: string; instructed_by: string }[]>`
        SELECT school_id, instructed_by FROM safety_record_destructions WHERE alert_id = ${record.id}`;
      expect(row).toEqual({ school_id: a.schoolId, instructed_by: a.officerId });
    });
    await asOwner(async (tx) => {
      // A school record whose school is unknown (two schools, no learner school).
      await tx`UPDATE learners SET school_id = NULL WHERE id = ${a.learnerId}`;
      for (const s of [a.schoolId, a.otherSchoolId]) {
        await tx`INSERT INTO classroom_enrollments (classroom_id, learner_id) VALUES (${await classroom(tx, a, s)}, ${a.learnerId})`;
      }
      await officer(tx, a, a.schoolId, a.officerId);
      const unknown = await alert(tx, a);
      expect(unknown.school_id).toBeNull();
      await tx`SELECT set_config('app.tenant_id', ${a.tenantId}, true)`;
      expect(
        (await refused(tx, (sp) => sp`SELECT public.aivo_destroy_safety_alert(${unknown.id}, 'custodian_instruction', ${a.officerId}, 'records_officer')`)).message,
      ).toContain("safety_destruction_school_unknown");
    });
  });

  it("dates services_ended_at when the learner leaves the record's school, and clears it when they return", async () => {
    await asRuntime(a.tenantId, async (tx) => {
      const record = await alert(tx, a);
      const family = await alert(tx, a, { context: "family" });
      expect((await refused(tx, (sp) => sp`UPDATE learner_adult_alerts SET services_ended_at = now() WHERE id = ${record.id}`)).message).toContain(
        "adult_alert_event_dates",
      );
      expect((await dates(tx, record.id)).services_ended_at).toBeNull();
      await tx`UPDATE learners SET school_id = ${a.otherSchoolId} WHERE id = ${a.learnerId}`;
      expect((await dates(tx, record.id)).services_ended_at).toBeInstanceOf(Date);
      expect((await dates(tx, family.id)).services_ended_at).toBeNull();
      await tx`
        UPDATE learner_adult_alerts SET retention_rule_ids = '["fixture.v1"]'::jsonb, retention_resolved_at = now(),
               delete_due_at = now() + interval '1 day' WHERE id = ${record.id}`;
      await tx`UPDATE learners SET school_id = ${a.schoolId} WHERE id = ${a.learnerId}`;
      expect(await dates(tx, record.id)).toMatchObject({ services_ended_at: null, delete_due_at: null });
    });
    await asOwner(async (tx) => {
      // Attendance by enrollment: the learner has no school of their own.
      await tx`UPDATE learners SET school_id = NULL WHERE id = ${a.learnerId}`;
      const room = await classroom(tx, a, a.schoolId);
      await tx`INSERT INTO classroom_enrollments (classroom_id, learner_id) VALUES (${room}, ${a.learnerId})`;
      const record = await alert(tx, a);
      expect(record.school_id).toBe(a.schoolId);
      await tx`UPDATE classroom_enrollments SET removed_at = now() WHERE classroom_id = ${room} AND learner_id = ${a.learnerId}`;
      expect((await dates(tx, record.id)).services_ended_at).toBeInstanceOf(Date);
      await tx`UPDATE classroom_enrollments SET removed_at = NULL WHERE classroom_id = ${room} AND learner_id = ${a.learnerId}`;
      expect((await dates(tx, record.id)).services_ended_at).toBeNull();
      await tx`DELETE FROM classroom_enrollments WHERE classroom_id = ${room} AND learner_id = ${a.learnerId}`;
      expect((await dates(tx, record.id)).services_ended_at).toBeInstanceOf(Date);
    });
  });

  it("dates account_closed_at only once a deletion request covering the learner is carried out", async () => {
    await asRuntime(a.tenantId, async (tx) => {
      const family = await alert(tx, a, { context: "family" });
      const school = await alert(tx, a);
      const close = (sp: Tx) => sp<{ n: number }[]>`SELECT public.aivo_safety_record_account_closed(${a.learnerId}) AS n`;
      expect((await refused(tx, close)).message).toContain("safety_account_not_closed");
      expect((await refused(tx, (sp) => sp`UPDATE learner_adult_alerts SET account_closed_at = now() WHERE id = ${family.id}`)).message).toContain(
        "adult_alert_event_dates",
      );
      await tx`SET LOCAL ROLE NONE`;
      const [request] = await tx<{ id: string }[]>`
        INSERT INTO account_deletion_requests (tenant_id, user_id, scope, status)
        VALUES (${a.tenantId}, ${a.parentId}, 'account', 'pending') RETURNING id`;
      await tx`SET LOCAL ROLE app_runtime`;
      expect((await refused(tx, close)).message).toContain("safety_account_not_closed");
      await tx`SET LOCAL ROLE NONE`;
      await tx`UPDATE account_deletion_requests SET status = 'processing' WHERE id = ${request!.id}`;
      await tx`SET LOCAL ROLE app_runtime`;
      expect((await close(tx))[0]!.n).toBe(1);
      expect((await dates(tx, family.id)).account_closed_at).toBeInstanceOf(Date);
      expect((await dates(tx, school.id)).account_closed_at).toBeNull();
      expect((await close(tx))[0]!.n).toBe(0);
    });
    await asRuntime(b.tenantId, async (tx) => {
      // Another tenant's learner is not found from here.
      expect(
        (await refused(tx, (sp) => sp`SELECT public.aivo_safety_record_account_closed(${a.learnerId})`)).message,
      ).toContain("safety_account_closed_not_found");
    });
    await asRuntime(null, async (tx) => {
      expect(
        (await refused(tx, (sp) => sp`SELECT public.aivo_safety_record_account_closed(${a.learnerId})`)).message,
      ).toContain("safety_account_closed_no_tenant");
    });
  });

  it("the down file refuses while an event date exists, and otherwise reverses the migration", async () => {
    await asOwner(async (tx) => {
      const record = await alert(tx, a);
      await tx`UPDATE learners SET school_id = ${a.otherSchoolId} WHERE id = ${a.learnerId}`;
      expect((await dates(tx, record.id)).services_ended_at).toBeInstanceOf(Date);
      expect((await refused(tx, (sp) => sp.unsafe(DOWN))).message).toMatch(/1 safety records carry an event date/);
    });
    await asOwner(async (tx) => {
      await tx`LOCK TABLE tenants, users, learners, learner_adult_alerts IN SHARE ROW EXCLUSIVE MODE`;
      const columns = async () =>
        (
          await tx<{ column_name: string }[]>`
            SELECT column_name FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'learner_adult_alerts' ORDER BY ordinal_position`
        ).map((r) => r.column_name);
      const before = await columns();
      expect(before.slice(-3)).toEqual(["school_id", "services_ended_at", "account_closed_at"]);
      for (const file of LATER_DOWN) await tx.unsafe(file);
      await tx.unsafe(DOWN);
      expect(await columns()).toEqual(before.slice(0, -3));
      expect(
        await tx`SELECT proname FROM pg_proc WHERE proname IN ('aivo_safety_record_account_closed', 'aivo_safety_school_attendance_sync', 'aivo_adult_alert_place')`,
      ).toHaveLength(0);
      expect(await tx`SELECT 1 FROM pg_proc WHERE proname = 'aivo_destroy_safety_alert'`).toHaveLength(1);
      await tx.unsafe(UP);
      for (const file of LATER_UP) await tx.unsafe(file);
      expect(await columns()).toEqual(before);
    });
  });
});
