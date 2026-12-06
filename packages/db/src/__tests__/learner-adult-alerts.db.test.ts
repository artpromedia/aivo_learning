/**
 * DB-07 (migration 0476): learner_adult_alerts and
 * learner_adult_alert_recipients against REAL Postgres.
 *
 * What the database itself must refuse, whatever service writes:
 *   - a reason, urgency, context, role or status outside the AdultAlert
 *     contract's closed lists;
 *   - a safety category on anything but `safety_concern`, or a
 *     `safety_concern` without one;
 *   - a parent or co-learning adult as a recipient of an abuse disclosure
 *     (D14), on insert and on update;
 *   - any edit to a stored alert;
 *   - a recipient row in another tenant than its alert;
 *   - reading or writing another tenant's alerts as `app_runtime`.
 * It also checks that neither table has a column for the child's words, and
 * that a learner with alerts is not silently deleted with them.
 *
 * Needs a migrated database (AIVO_TEST_DATABASE_URL, then DATABASE_URL);
 * skips without one, and fails under AIVO_REQUIRE_DB_CERTIFICATION=1, both
 * when no database is set and when the connecting role cannot act as
 * `app_runtime`.
 */
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getTableConfig } from "drizzle-orm/pg-core";
import { learnerAdultAlertRecipients, learnerAdultAlerts } from "../schema/index.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
const strict = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";
if (!url && strict) {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the adult-alert suite must execute, not skip",
  );
}

const ROLLBACK = new Error("rollback");

interface PgError {
  code?: string;
  message?: string;
}

async function pgError(run: () => Promise<unknown>): Promise<PgError> {
  try {
    await run();
  } catch (err) {
    return err as PgError;
  }
  throw new Error("expected the statement to be refused");
}

describe.runIf(!!url)("learner adult alerts (DB-07, live Postgres)", () => {
  let sql: postgres.Sql;
  let canActAsRuntime = false;
  const tenantIds: string[] = [];
  const userIds: string[] = [];
  const learnerIds: string[] = [];
  let tenantA: string;
  let tenantB: string;
  let learnerA: string;
  let teacherA: string;
  let parentA: string;

  async function family(tenantName: string) {
    const [tenant] = await sql<{ id: string }[]>`
      INSERT INTO tenants (name, type) VALUES (${tenantName}, 'B2C_FAMILY') RETURNING id`;
    tenantIds.push(tenant!.id);
    const [parent] = await sql<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenant!.id}, ${`p-${randomUUID()}@example.test`}, 'Parent', 'PARENT') RETURNING id`;
    const [teacher] = await sql<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenant!.id}, ${`t-${randomUUID()}@example.test`}, 'Teacher', 'TEACHER') RETURNING id`;
    const [child] = await sql<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenant!.id}, ${`l-${randomUUID()}@example.test`}, 'Learner', 'LEARNER') RETURNING id`;
    userIds.push(parent!.id, teacher!.id, child!.id);
    const [learner] = await sql<{ id: string }[]>`
      INSERT INTO learners (tenant_id, user_id, parent_id, name)
      VALUES (${tenant!.id}, ${child!.id}, ${parent!.id}, 'Learner') RETURNING id`;
    learnerIds.push(learner!.id);
    return { tenantId: tenant!.id, learnerId: learner!.id, parentId: parent!.id, teacherId: teacher!.id };
  }

  /** Runs `body` as app_runtime under `tenantId` (or none), then rolls back. */
  async function asRuntime(tenantId: string | null, body: (tx: postgres.TransactionSql) => Promise<void>) {
    await expect(
      sql.begin(async (tx) => {
        await tx`SET LOCAL ROLE app_runtime`;
        if (tenantId) await tx`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
        await body(tx);
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  }

  async function alert(
    tx: postgres.TransactionSql,
    fields: Partial<{
      tenantId: string;
      learnerId: string;
      requestKey: string;
      reason: string;
      urgency: string;
      context: string;
      safetyCategory: string | null;
      sourceService: string;
    }> = {},
  ): Promise<string> {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO learner_adult_alerts
        (tenant_id, learner_id, request_key, reason, urgency, context, safety_category, source_service)
      VALUES (
        ${fields.tenantId ?? tenantA}, ${fields.learnerId ?? learnerA},
        ${fields.requestKey ?? `key-${randomUUID()}`}, ${fields.reason ?? "get_my_adult"},
        ${fields.urgency ?? "immediate"}, ${fields.context ?? "school_session"},
        ${fields.safetyCategory ?? null}, ${fields.sourceService ?? "family-svc"}
      ) RETURNING id`;
    return row!.id;
  }

  async function recipient(
    tx: postgres.TransactionSql,
    alertId: string,
    role: string,
    userId: string | null,
    fields: Partial<{ tenantId: string; learnerId: string; status: string }> = {},
  ): Promise<string> {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO learner_adult_alert_recipients (tenant_id, learner_id, alert_id, role, user_id, status)
      VALUES (${fields.tenantId ?? tenantA}, ${fields.learnerId ?? learnerA}, ${alertId}, ${role}, ${userId},
              ${fields.status ?? "sent"})
      RETURNING id`;
    return row!.id;
  }

  beforeAll(async () => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
    const [{ member }] = await sql<{ member: boolean }[]>`
      SELECT pg_has_role(current_user, 'app_runtime', 'MEMBER') AS member`;
    canActAsRuntime = member;
    if (!canActAsRuntime && strict) {
      throw new Error(
        "AIVO_REQUIRE_DB_CERTIFICATION=1 but the connecting role cannot SET ROLE app_runtime — the RLS and trigger cases must execute, not skip",
      );
    }
    const a = await family(`adult-alerts-a-${randomUUID()}`);
    const b = await family(`adult-alerts-b-${randomUUID()}`);
    tenantA = a.tenantId;
    learnerA = a.learnerId;
    parentA = a.parentId;
    teacherA = a.teacherId;
    tenantB = b.tenantId;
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

  it("has no column for the child's words, in the migration or the Drizzle schema", async () => {
    const rows = await sql<{ table_name: string; column_name: string }[]>`
      SELECT table_name, column_name FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name IN ('learner_adult_alerts', 'learner_adult_alert_recipients')
       ORDER BY table_name, ordinal_position`;
    const byTable = (t: string) => rows.filter((r) => r.table_name === t).map((r) => r.column_name);
    const alertColumns = [
      "id",
      "tenant_id",
      "learner_id",
      "request_key",
      "reason",
      "urgency",
      "context",
      "safety_category",
      "source_service",
      "raised_at",
      // 0498 (CC17): where the child is served and the retention decision.
      // None of them holds the child's words.
      "jurisdiction",
      "service_context",
      "served_under_idea",
      "retention_rule_ids",
      "retention_resolved_at",
      "keep_until",
      "delete_due_at",
      // 0500: the school that created a school record, and the retention
      // events the database dates.
      "school_id",
      "services_ended_at",
      "account_closed_at",
    ];
    const recipientColumns = [
      "id",
      "tenant_id",
      "learner_id",
      "alert_id",
      "role",
      "user_id",
      "status",
      "delivery_ref",
      "created_at",
      "updated_at",
    ];
    expect(byTable("learner_adult_alerts")).toEqual(alertColumns);
    expect(byTable("learner_adult_alert_recipients")).toEqual(recipientColumns);
    expect(getTableConfig(learnerAdultAlerts).columns.map((c) => c.name)).toEqual(alertColumns);
    expect(getTableConfig(learnerAdultAlertRecipients).columns.map((c) => c.name)).toEqual(recipientColumns);
  });

  it("keeps both tables under forced row-level security with the privacy fence", async () => {
    const tables = await sql<{ relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }[]>`
      SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class
       WHERE relname IN ('learner_adult_alerts', 'learner_adult_alert_recipients') AND relkind = 'r'
       ORDER BY relname`;
    expect(tables).toEqual([
      { relname: "learner_adult_alert_recipients", relrowsecurity: true, relforcerowsecurity: true },
      { relname: "learner_adult_alerts", relrowsecurity: true, relforcerowsecurity: true },
    ]);
    const triggers = await sql<{ rel: string; tgname: string }[]>`
      SELECT c.relname AS rel, g.tgname FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid
       WHERE c.relname IN ('learner_adult_alerts', 'learner_adult_alert_recipients') AND NOT g.tgisinternal
       ORDER BY 1, 2`;
    expect(triggers).toEqual([
      { rel: "learner_adult_alert_recipients", tgname: "aivo_privacy_erasure_fence" },
      { rel: "learner_adult_alert_recipients", tgname: "learner_adult_alert_recipients_d14" },
      { rel: "learner_adult_alert_recipients", tgname: "learner_adult_alert_recipients_safety_delete_guard" },
      { rel: "learner_adult_alerts", tgname: "aivo_privacy_erasure_fence" },
      { rel: "learner_adult_alerts", tgname: "learner_adult_alerts_immutable" },
      { rel: "learner_adult_alerts", tgname: "learner_adult_alerts_learner_exists" },
      { rel: "learner_adult_alerts", tgname: "learner_adult_alerts_place" },
      { rel: "learner_adult_alerts", tgname: "learner_adult_alerts_safety_delete_guard" },
    ]);
    const [grants] = await sql`
      SELECT has_table_privilege('app_runtime', 'learner_adult_alerts', 'INSERT') AS alert_insert,
             has_table_privilege('app_runtime', 'learner_adult_alerts', 'SELECT') AS alert_select,
             has_table_privilege('app_runtime', 'learner_adult_alert_recipients', 'INSERT') AS recipient_insert,
             has_table_privilege('app_runtime', 'learner_adult_alert_recipients', 'UPDATE') AS recipient_update`;
    expect(grants).toEqual({ alert_insert: true, alert_select: true, recipient_insert: true, recipient_update: true });
  });

  it("stores an alert and its recipients for the tenant in context, and lets a delivery status move", async (ctx) => {
    if (!canActAsRuntime) ctx.skip();
    await asRuntime(tenantA, async (tx) => {
      const id = await alert(tx, { reason: "need_help", urgency: "soon" });
      const teacherRow = await recipient(tx, id, "supervising_teacher", teacherA, { status: "queued" });
      await recipient(tx, id, "parent", parentA);
      await recipient(tx, id, "safety_moderator", null);
      await tx`UPDATE learner_adult_alert_recipients SET status = 'sent', delivery_ref = 'n-1', updated_at = now()
                WHERE id = ${teacherRow}`;
      const rows = await tx<{ role: string; status: string }[]>`
        SELECT role, status FROM learner_adult_alert_recipients WHERE alert_id = ${id} ORDER BY role`;
      expect(rows).toEqual([
        { role: "parent", status: "sent" },
        { role: "safety_moderator", status: "sent" },
        { role: "supervising_teacher", status: "sent" },
      ]);
    });
  });

  it("refuses values outside the contract's closed lists", async () => {
    const cases: Array<[string, Parameters<typeof alert>[1]]> = [
      ["chk_learner_adult_alerts_reason", { reason: "something_else" }],
      ["chk_learner_adult_alerts_urgency", { urgency: "high" }],
      ["chk_learner_adult_alerts_context", { context: "school" }],
      ["chk_learner_adult_alerts_request_key", { requestKey: "   " }],
      ["chk_learner_adult_alerts_source_service", { sourceService: "" }],
    ];
    for (const [constraint, fields] of cases) {
      const err = await pgError(() =>
        sql.begin(async (tx) => {
          await alert(tx, fields);
        }),
      );
      expect(err.code, constraint).toBe("23514");
      expect(err.message, constraint).toContain(constraint);
    }
    for (const [constraint, role, status] of [
      ["chk_learner_adult_alert_recipients_role", "teacher", "sent"],
      ["chk_learner_adult_alert_recipients_status", "case_manager", "delivered"],
    ] as const) {
      const err = await pgError(() =>
        sql.begin(async (tx) => {
          const id = await alert(tx);
          await recipient(tx, id, role, teacherA, { status });
        }),
      );
      expect(err.code, constraint).toBe("23514");
      expect(err.message, constraint).toContain(constraint);
    }
  });

  it("requires a safety category exactly when the reason is safety_concern", async () => {
    for (const fields of [
      { reason: "safety_concern", safetyCategory: null },
      { reason: "need_help", safetyCategory: "distress" },
      { reason: "safety_concern", safetyCategory: "bullying" },
    ]) {
      const err = await pgError(() =>
        sql.begin(async (tx) => {
          await alert(tx, fields);
        }),
      );
      expect(err.code, JSON.stringify(fields)).toBe("23514");
      expect(err.message).toContain("chk_learner_adult_alerts_safety_category");
    }
    await expect(
      sql.begin(async (tx) => {
        for (const category of ["suicide", "self_harm", "abuse_disclosure", "distress"]) {
          await alert(tx, { reason: "safety_concern", safetyCategory: category });
        }
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  });

  it("never lists a parent or co-learning adult for an abuse disclosure (D14), on insert or update", async (ctx) => {
    if (!canActAsRuntime) ctx.skip();
    await asRuntime(tenantA, async (tx) => {
      const abuse = await alert(tx, { reason: "safety_concern", safetyCategory: "abuse_disclosure" });
      await recipient(tx, abuse, "designated_reporter", teacherA);
      await recipient(tx, abuse, "safety_moderator", null);
      for (const role of ["parent", "co_learning_adult"]) {
        const err = await pgError(() => tx.savepoint((sp) => recipient(sp, abuse, role, parentA)));
        expect(err.code, role).toBe("23514");
        expect(err.message, role).toContain("adult_alert_abuse_disclosure_family_recipient");
      }
      const moved = await pgError(() =>
        tx.savepoint((sp) => sp`
          UPDATE learner_adult_alert_recipients SET role = 'parent', user_id = ${parentA}
           WHERE alert_id = ${abuse} AND role = 'designated_reporter'`),
      );
      expect(moved.code).toBe("23514");
      expect(moved.message).toContain("adult_alert_abuse_disclosure_family_recipient");

      // Suicide and self-harm still reach the parent (D14).
      const selfHarm = await alert(tx, { reason: "safety_concern", safetyCategory: "self_harm" });
      await recipient(tx, selfHarm, "parent", parentA);
    });
  });

  it("never edits a stored alert", async (ctx) => {
    if (!canActAsRuntime) ctx.skip();
    await asRuntime(tenantA, async (tx) => {
      const id = await alert(tx, { reason: "safety_concern", safetyCategory: "abuse_disclosure" });
      const changes = [
        (sp: postgres.TransactionSql) =>
          sp`UPDATE learner_adult_alerts SET safety_category = 'distress' WHERE id = ${id}`,
        (sp: postgres.TransactionSql) => sp`UPDATE learner_adult_alerts SET urgency = 'info' WHERE id = ${id}`,
      ];
      for (const change of changes) {
        const err = await pgError(() => tx.savepoint((sp) => change(sp)));
        expect(err.code).toBe("23514");
        expect(err.message).toContain("adult_alert_immutable");
      }
    });
  });

  it("keeps one alert per request key for a learner", async () => {
    const err = await pgError(() =>
      sql.begin(async (tx) => {
        await alert(tx, { requestKey: "press-1" });
        await alert(tx, { requestKey: "press-1", reason: "break", urgency: "soon" });
      }),
    );
    expect(err.code).toBe("23505");
    expect(err.message).toContain("learner_adult_alerts_request_key_uidx");
  });

  it("keeps a recipient in its alert's tenant and learner", async () => {
    const otherLearner = learnerIds[1]!;
    for (const scope of [{ tenantId: tenantB }, { learnerId: otherLearner }]) {
      const err = await pgError(() =>
        sql.begin(async (tx) => {
          const id = await alert(tx);
          await recipient(tx, id, "case_manager", teacherA, scope);
        }),
      );
      expect(err.code, JSON.stringify(scope)).toBe("23503");
      expect(err.message).toContain("learner_adult_alert_recipients_alert_fk");
    }
  });

  it("hides and refuses another tenant's alerts for app_runtime", async (ctx) => {
    if (!canActAsRuntime) ctx.skip();
    await expect(
      sql.begin(async (tx) => {
        const id = await alert(tx);
        await recipient(tx, id, "parent", parentA);

        await tx`SET LOCAL ROLE app_runtime`;
        await tx`SELECT set_config('app.tenant_id', ${tenantB}, true)`;
        expect(await tx`SELECT id FROM learner_adult_alerts WHERE id = ${id}`).toHaveLength(0);
        expect(await tx`SELECT id FROM learner_adult_alert_recipients WHERE alert_id = ${id}`).toHaveLength(0);
        const write = await pgError(() => tx.savepoint((sp) => alert(sp, { tenantId: tenantA })));
        expect(write.code).toBe("42501");

        await tx`SELECT set_config('app.tenant_id', '', true)`;
        expect(await tx`SELECT id FROM learner_adult_alerts WHERE id = ${id}`).toHaveLength(0);

        await tx`SELECT set_config('app.tenant_id', ${tenantA}, true)`;
        expect(await tx`SELECT id FROM learner_adult_alerts WHERE id = ${id}`).toHaveLength(1);
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  });

  it("refuses to delete a learner with an open safety record (0501), and drops recipients with their alert", async () => {
    await expect(
      sql.begin(async (tx) => {
        const id = await alert(tx, { reason: "safety_concern", safetyCategory: "suicide" });
        await recipient(tx, id, "parent", parentA);
        const blocked = await pgError(() => tx.savepoint((sp) => sp`DELETE FROM learners WHERE id = ${learnerA}`));
        expect(blocked.code).toBe("23503");
        expect(blocked.message).toContain("learner_adult_alerts");

        await tx`DELETE FROM learner_adult_alerts WHERE id = ${id}`;
        expect(await tx`SELECT 1 FROM learner_adult_alert_recipients WHERE alert_id = ${id}`).toHaveLength(0);
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  });
});
