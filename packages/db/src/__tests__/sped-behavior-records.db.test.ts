/**
 * DB-06 (migration 0490): behavior plans, ABC events, behavior sessions and
 * incidents, against REAL Postgres.
 *
 * Checks: no column for restraint, seclusion, aversives or behavior
 * function (D6); scope to the tenant and learner, including the plan a
 * record names; plans never edited, retired once, one active per learner,
 * always team-owned; records append-only with one correction each; session
 * measures match the kind; incidents entered by staff of the tenant only;
 * deleting an author clears the reference and keeps the rows; a learner with
 * records is not deleted; tenant isolation for app_runtime.
 *
 * Needs a migrated database (AIVO_TEST_DATABASE_URL, then DATABASE_URL);
 * skips without one, and fails under AIVO_REQUIRE_DB_CERTIFICATION=1.
 * Every case runs in a transaction that is rolled back.
 */
import { randomUUID } from "node:crypto";
import postgres, { type TransactionSql } from "postgres";
import { getTableConfig } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TRIAL_SETTINGS } from "@aivo/aivo-intelligence-contracts";
import { spedBehaviorEvents, spedBehaviorIncidents, spedBehaviorPlans, spedBehaviorSessions } from "../schema/index.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
const strict = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";
if (!url && strict) {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set: the DB-06 suite must execute, not skip",
  );
}

const ROLLBACK = new Error("rollback");
const TABLES = [spedBehaviorPlans, spedBehaviorEvents, spedBehaviorSessions, spedBehaviorIncidents];

interface PgError {
  code?: string;
  message?: string;
  constraint_name?: string;
}

async function refused(tx: TransactionSql, body: (sp: TransactionSql) => Promise<unknown>): Promise<PgError> {
  try {
    await tx.savepoint(body);
  } catch (err) {
    return err as PgError;
  }
  throw new Error("expected the statement to be refused");
}

describe.runIf(!!url)("migration 0490 behavior records (DB-06, live Postgres)", () => {
  let sql: postgres.Sql;
  let canActAsRuntime = false;

  beforeAll(async () => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
    const [{ member }] = await sql<{ member: boolean }[]>`
      SELECT pg_has_role(current_user, 'app_runtime', 'MEMBER') AS member`;
    canActAsRuntime = member;
    if (!canActAsRuntime && strict) {
      throw new Error(
        "AIVO_REQUIRE_DB_CERTIFICATION=1 but the connecting role cannot SET ROLE app_runtime: the RLS case must execute, not skip",
      );
    }
  });
  afterAll(async () => {
    await sql?.end({ timeout: 5 });
  });

  async function rolledBack(body: (tx: TransactionSql) => Promise<void>) {
    await expect(
      sql.begin(async (tx) => {
        await body(tx);
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  }

  async function user(tx: TransactionSql, tenantId: string, role: string) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenantId}, ${`${role.toLowerCase()}-${randomUUID()}@example.test`}, ${role}, ${role}) RETURNING id`;
    return row!.id;
  }

  async function family(tx: TransactionSql) {
    const [tenant] = await tx<{ id: string }[]>`
      INSERT INTO tenants (name, type) VALUES (${`db06-${randomUUID()}`}, 'B2B_DISTRICT') RETURNING id`;
    const tenantId = tenant!.id;
    const parentId = await user(tx, tenantId, "PARENT");
    const teacherId = await user(tx, tenantId, "TEACHER");
    const learnerIds: string[] = [];
    for (const name of ["Learner", "Sibling"]) {
      const childId = await user(tx, tenantId, "LEARNER");
      const [row] = await tx<{ id: string }[]>`
        INSERT INTO learners (tenant_id, user_id, parent_id, name)
        VALUES (${tenantId}, ${childId}, ${parentId}, ${name}) RETURNING id`;
      learnerIds.push(row!.id);
    }
    return { tenantId, learnerId: learnerIds[0]!, siblingId: learnerIds[1]!, parentId, teacherId };
  }

  type Family = Awaited<ReturnType<typeof family>>;

  async function plan(
    tx: TransactionSql,
    f: { tenantId: string; learnerId: string; teacherId: string | null },
    over: { targets?: string; replacement?: string; crisis?: string | null; owned?: boolean } = {},
  ) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO sped_behavior_plans
        (tenant_id, learner_id, target_behaviors, replacement_behaviors, crisis_plan_ref, owned_by_team, created_by)
      VALUES (${f.tenantId}, ${f.learnerId}, ${over.targets ?? '[{"ref": "elopement", "definition": "leaves the area"}]'}::text::jsonb,
              ${over.replacement ?? '[{"ref": "ask_for_break"}]'}::text::jsonb, ${over.crisis === undefined ? "Team crisis plan, March" : over.crisis},
              ${over.owned ?? true}, ${f.teacherId})
      RETURNING id`;
    return row!.id;
  }

  async function event(
    tx: TransactionSql,
    f: { tenantId: string; learnerId: string; recordedBy: string | null },
    over: { planId?: string | null; setting?: string; behavior?: string; correctsId?: string | null } = {},
  ) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO sped_behavior_events
        (tenant_id, learner_id, behavior_plan_id, target_behavior_ref, antecedent, behavior, consequence, setting,
         observed_at, recorder_role, recorded_by, corrects_id)
      VALUES (${f.tenantId}, ${f.learnerId}, ${over.planId ?? null}, 'elopement', 'Transition to math', ${over.behavior ?? "Left the table"},
              'Given a break card', ${over.setting ?? "school"}, now(), 'teacher', ${f.recordedBy}, ${over.correctsId ?? null})
      RETURNING id`;
    return row!.id;
  }

  async function session(
    tx: TransactionSql,
    f: { tenantId: string; learnerId: string; recordedBy: string },
    m: { kind: string; count?: number | null; seconds?: number | null; intervals?: string | null; endOffset?: string },
  ) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO sped_behavior_sessions
        (tenant_id, learner_id, kind, target_behavior_ref, started_at, ended_at, count, duration_seconds, intervals,
         recorder_role, recorded_by)
      VALUES (${f.tenantId}, ${f.learnerId}, ${m.kind}, 'elopement', now(), now() + ${m.endOffset ?? "10 minutes"}::interval,
              ${m.count ?? null}, ${m.seconds ?? null}, ${m.intervals ?? null}::text::jsonb, 'teacher', ${f.recordedBy})
      RETURNING id`;
    return row!.id;
  }

  async function incident(tx: TransactionSql, f: { tenantId: string; learnerId: string; recordedBy: string | null }, correctsId: string | null = null) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO sped_behavior_incidents (tenant_id, learner_id, occurred_at, description, recorder_role, recorded_by, corrects_id)
      VALUES (${f.tenantId}, ${f.learnerId}, now(), 'Left the classroom during transition; returned with staff.', 'teacher',
              ${f.recordedBy}, ${correctsId})
      RETURNING id`;
    return row!.id;
  }

  it("matches the Drizzle schema, has no restraint, seclusion, aversive or function column, and uses the contract settings", async () => {
    for (const table of TABLES) {
      const name = getTableConfig(table).name;
      const cols = await sql<{ column_name: string }[]>`
        SELECT column_name FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = ${name} ORDER BY ordinal_position`;
      expect(cols.map((c) => c.column_name), name).toEqual(getTableConfig(table).columns.map((c) => c.name));
      for (const c of cols) expect(c.column_name, name).not.toMatch(/restrain|seclu|aversive|function/);
    }
    const [check] = await sql<{ def: string }[]>`
      SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'chk_sped_behavior_events_setting'`;
    expect([...check!.def.matchAll(/'([a-z_]+)'::/g)].map((m) => m[1]).sort()).toEqual([...TRIAL_SETTINGS].sort());
  });

  it("plans: team-owned, scoped, never edited, retired once, one active per learner", async () => {
    await rolledBack(async (tx) => {
      const f = await family(tx);
      const other = await family(tx);
      for (const [constraint, over] of [
        ["chk_sped_behavior_plans_targets", { targets: "[]" }],
        ["chk_sped_behavior_plans_targets", { targets: "{}" }],
        ["chk_sped_behavior_plans_lists", { replacement: "{}" }],
        ["chk_sped_behavior_plans_crisis_ref", { crisis: " " }],
        ["chk_sped_behavior_plans_team_owned", { owned: false }],
      ] as const) {
        const err = await refused(tx, (sp) => plan(sp, f, over));
        expect(err.constraint_name, constraint).toBe(constraint);
      }
      const anonymous = await refused(tx, (sp) => plan(sp, { ...f, teacherId: null }));
      expect(anonymous.code).toBe("23502");
      const cross = await refused(tx, (sp) => plan(sp, { ...f, learnerId: other.learnerId }));
      expect(cross.message).toContain("sped_behavior_scope");

      const id = await plan(tx, f, { crisis: null });
      const second = await refused(tx, (sp) => plan(sp, f));
      expect(second.code).toBe("23505");
      for (const body of [
        (sp: TransactionSql) => sp`UPDATE sped_behavior_plans SET reinforcement = '[{"kind": "token"}]'::jsonb WHERE id = ${id}`,
        (sp: TransactionSql) => sp`UPDATE sped_behavior_plans SET crisis_plan_ref = 'Other' WHERE id = ${id}`,
        (sp: TransactionSql) => sp`UPDATE sped_behavior_plans SET created_by = ${f.parentId} WHERE id = ${id}`,
      ]) {
        const err = await refused(tx, body);
        expect(err.message).toContain("sped_behavior_plan_fixed");
      }
      await tx`UPDATE sped_behavior_plans SET retired_at = now() WHERE id = ${id}`;
      const unretire = await refused(tx, (sp) => sp`UPDATE sped_behavior_plans SET retired_at = NULL WHERE id = ${id}`);
      expect(unretire.message).toContain("sped_behavior_plan_fixed");
      const next = await plan(tx, f);
      await tx`DELETE FROM users WHERE id = ${f.teacherId}`;
      const rows = await tx<{ created_by: string | null }[]>`SELECT created_by FROM sped_behavior_plans WHERE id IN (${id}, ${next})`;
      expect(rows.map((r) => r.created_by)).toEqual([null, null]);
    });
  });

  it("ABC events: scoped with their plan, append-only, one correction each", async () => {
    await rolledBack(async (tx) => {
      const f = await family(tx);
      const rec = { ...f, recordedBy: f.teacherId };
      const planId = await plan(tx, f);
      const siblingPlan = await plan(tx, { ...f, learnerId: f.siblingId });
      for (const setting of TRIAL_SETTINGS) await event(tx, rec, { planId, setting });
      const wrongPlan = await refused(tx, (sp) => event(sp, rec, { planId: siblingPlan }));
      expect(wrongPlan.code).toBe("23503");
      const badSetting = await refused(tx, (sp) => event(sp, rec, { setting: "bus" }));
      expect(badSetting.constraint_name).toBe("chk_sped_behavior_events_setting");
      const blank = await refused(tx, (sp) => event(sp, rec, { behavior: " " }));
      expect(blank.constraint_name).toBe("chk_sped_behavior_events_abc");
      const anonymous = await refused(tx, (sp) => event(sp, { ...f, recordedBy: null }));
      expect(anonymous.code).toBe("23502");

      // A parent may record ABC data at home; only incidents are staff-only.
      const home = await event(tx, { ...f, recordedBy: f.parentId }, { setting: "home" });
      const edit = await refused(tx, (sp) => sp`UPDATE sped_behavior_events SET behavior = 'Other' WHERE id = ${home}`);
      expect(edit.message).toContain("sped_behavior_record_append_only");
      await event(tx, { ...f, recordedBy: f.parentId }, { setting: "home", correctsId: home });
      const twice = await refused(tx, (sp) => event(sp, { ...f, recordedBy: f.parentId }, { setting: "home", correctsId: home }));
      expect(twice.code).toBe("23505");
      const uncorrected = await event(tx, rec);
      const otherLearner = await refused(tx, (sp) => event(sp, { ...f, learnerId: f.siblingId, recordedBy: f.parentId }, { correctsId: uncorrected }));
      expect(otherLearner.code).toBe("23503");
    });
  });

  it("sessions: the measure matches the kind and the window runs forward", async () => {
    await rolledBack(async (tx) => {
      const f = await family(tx);
      const rec = { ...f, recordedBy: f.teacherId };
      await session(tx, rec, { kind: "frequency", count: 0 });
      await session(tx, rec, { kind: "duration", seconds: 95 });
      await session(tx, rec, { kind: "interval", intervals: "[true, false, true]" });
      for (const bad of [
        { kind: "frequency" },
        { kind: "frequency", count: -1 },
        { kind: "frequency", count: 3, seconds: 10 },
        { kind: "duration", count: 3 },
        { kind: "interval", intervals: "[]" },
        { kind: "interval", intervals: '{"a": true}' },
        { kind: "interval", intervals: "[true]", count: 1 },
        { kind: "latency", seconds: 5 },
      ]) {
        const err = await refused(tx, (sp) => session(sp, rec, bad));
        expect(err.code, JSON.stringify(bad)).toBe("23514");
      }
      const backwards = await refused(tx, (sp) => session(sp, rec, { kind: "frequency", count: 1, endOffset: "-1 minute" }));
      expect(backwards.constraint_name).toBe("chk_sped_behavior_sessions_window");
    });
  });

  it("incidents: entered by staff of the tenant only, append-only, kept when the recorder is deleted", async () => {
    await rolledBack(async (tx) => {
      const f = await family(tx);
      const other = await family(tx);
      for (const role of ["TEACHER", "COUNSELOR", "CASE_MANAGER", "PARAPROFESSIONAL", "SPED_LEAD"]) {
        await incident(tx, { ...f, recordedBy: await user(tx, f.tenantId, role) });
      }
      for (const recorder of [
        f.parentId,
        await user(tx, f.tenantId, "CAREGIVER"),
        await user(tx, f.tenantId, "LEARNER"),
        await user(tx, f.tenantId, "SALES"),
        other.teacherId,
      ]) {
        const err = await refused(tx, (sp) => incident(sp, { ...f, recordedBy: recorder }));
        expect(err.message).toContain("sped_behavior_incident_staff_only");
      }
      const id = await incident(tx, { ...f, recordedBy: f.teacherId });
      const edit = await refused(tx, (sp) => sp`UPDATE sped_behavior_incidents SET description = 'Changed' WHERE id = ${id}`);
      expect(edit.message).toContain("sped_behavior_record_append_only");
      const correction = await incident(tx, { ...f, recordedBy: f.teacherId }, id);
      expect(correction).toBeTruthy();

      await tx`DELETE FROM users WHERE id = ${f.teacherId}`;
      const rows = await tx<{ recorded_by: string | null }[]>`
        SELECT recorded_by FROM sped_behavior_incidents WHERE id IN (${id}, ${correction})`;
      expect(rows.map((r) => r.recorded_by)).toEqual([null, null]);
      const learner = await refused(tx, (sp) => sp`DELETE FROM learners WHERE id = ${f.learnerId}`);
      expect(learner.code).toBe("23503");
    });
  });

  it("as app_runtime: only its tenant's behavior records, nothing without a tenant", async () => {
    if (!canActAsRuntime) return;
    await rolledBack(async (tx) => {
      const a: Family = await family(tx);
      const b: Family = await family(tx);
      const otherPlan = await plan(tx, b);
      const otherIncident = await incident(tx, { ...b, recordedBy: b.teacherId });
      await tx`SET LOCAL ROLE app_runtime`;
      await tx`SELECT set_config('app.tenant_id', ${a.tenantId}, true)`;
      const ownPlan = await plan(tx, a);
      const ownIncident = await incident(tx, { ...a, recordedBy: a.teacherId });
      expect((await tx<{ id: string }[]>`SELECT id FROM sped_behavior_plans`).map((r) => r.id)).toEqual([ownPlan]);
      const incidents = (await tx<{ id: string }[]>`SELECT id FROM sped_behavior_incidents`).map((r) => r.id);
      expect(incidents).toEqual([ownIncident]);
      expect(incidents).not.toContain(otherIncident);
      expect(otherPlan).toBeTruthy();
      const cross = await refused(tx, (sp) => incident(sp, { ...b, recordedBy: b.teacherId }));
      expect(["42501", "23503", "23514"]).toContain(cross.code);
      await tx`SELECT set_config('app.tenant_id', '', true)`;
      for (const table of ["sped_behavior_plans", "sped_behavior_events", "sped_behavior_sessions", "sped_behavior_incidents"]) {
        expect(await tx.unsafe(`SELECT 1 FROM ${table}`), table).toHaveLength(0);
      }
    });
  });
});
