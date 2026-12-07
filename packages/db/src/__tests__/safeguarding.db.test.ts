/**
 * DB-08 (migration 0477): school safeguarding contacts, disclosure excerpts
 * and their read log against REAL Postgres.
 *
 * The rules under test are the ones D14 rests on:
 *   - a school names its designated reporter, counselor and school nurse;
 *     a contact is revoked, never edited, and is an account in the school's
 *     own tenant;
 *   - the runtime roles can store an excerpt of the child's words and list
 *     that it exists, but cannot SELECT its text, update it or delete it;
 *   - the text comes back only through aivo_read_safety_disclosure_excerpt(),
 *     which logs the read first, needs the excerpt's tenant context, and for
 *     a designated reporter needs a named, unrevoked one;
 *   - `counselor` is now a recipient role, and an abuse disclosure still
 *     never reaches a parent.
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
import { safetyDisclosureExcerptReads, safetyDisclosureExcerpts, schoolSafeguardingContacts } from "../schema/index.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
const strict = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";
if (!url && strict) {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the safeguarding suite must execute, not skip",
  );
}

const ROLLBACK = new Error("rollback");
const WORDS = "synthetic test words, not a real disclosure";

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

type Tx = postgres.TransactionSql;

describe.runIf(!!url)("safeguarding contacts and disclosure excerpts (DB-08, live Postgres)", () => {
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
    parentId: string;
    adminId: string;
    reporterId: string;
    counselorId: string;
  }
  let a: District;
  let b: District;
  // A PLATFORM_ADMIN with an open 0509 grant reads as the safety moderator
  // (0511); another without one is refused.
  let moderatorId: string;
  let ungrantedModeratorId: string;

  async function user(tenantId: string, role: string) {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenantId}, ${`${role.toLowerCase()}-${randomUUID()}@example.test`}, ${role}, ${role}) RETURNING id`;
    userIds.push(row!.id);
    return row!.id;
  }

  async function district(label: string): Promise<District> {
    const [tenant] = await sql<{ id: string }[]>`
      INSERT INTO tenants (name, type) VALUES (${`safeguarding-${label}-${randomUUID()}`}, 'B2B_SCHOOL') RETURNING id`;
    tenantIds.push(tenant!.id);
    const tenantId = tenant!.id;
    const [school] = await sql<{ id: string }[]>`
      INSERT INTO schools (tenant_id, name) VALUES (${tenantId}, 'Test School') RETURNING id`;
    schoolIds.push(school!.id);
    const parentId = await user(tenantId, "PARENT");
    const childId = await user(tenantId, "LEARNER");
    const [learner] = await sql<{ id: string }[]>`
      INSERT INTO learners (tenant_id, user_id, parent_id, name)
      VALUES (${tenantId}, ${childId}, ${parentId}, 'Learner') RETURNING id`;
    learnerIds.push(learner!.id);
    return {
      tenantId,
      schoolId: school!.id,
      learnerId: learner!.id,
      parentId,
      adminId: await user(tenantId, "SCHOOL_ADMIN"),
      reporterId: await user(tenantId, "TEACHER"),
      counselorId: await user(tenantId, "COUNSELOR"),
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

  async function name(tx: Tx, d: District, userId: string, role: string, schoolId = d.schoolId) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO school_safeguarding_contacts (tenant_id, school_id, user_id, role, named_by)
      VALUES (${d.tenantId}, ${schoolId}, ${userId}, ${role}, ${d.adminId}) RETURNING id`;
    return row!.id;
  }

  async function safetyAlert(tx: Tx, d: District, category: string | null) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO learner_adult_alerts
        (tenant_id, learner_id, request_key, reason, urgency, context, safety_category, source_service)
      VALUES (${d.tenantId}, ${d.learnerId}, ${`key-${randomUUID()}`},
              ${category ? "safety_concern" : "get_my_adult"}, 'immediate', 'school_session', ${category}, 'comms-svc')
      RETURNING id`;
    return row!.id;
  }

  async function excerpt(tx: Tx, d: District, alertId: string, category: string, words = WORDS) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO safety_disclosure_excerpts (tenant_id, learner_id, alert_id, safety_category, excerpt, source_surface)
      VALUES (${d.tenantId}, ${d.learnerId}, ${alertId}, ${category}, ${words}, 'speech_buddy')
      RETURNING id`;
    return row!.id;
  }

  async function read(tx: Tx, excerptId: string, readerId: string, role: string) {
    const [row] = await tx<{ text: string }[]>`
      SELECT public.aivo_read_safety_disclosure_excerpt(${excerptId}, ${readerId}, ${role}) AS text`;
    return row!.text;
  }

  beforeAll(async () => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
    const [{ member }] = await sql<{ member: boolean }[]>`
      SELECT pg_has_role(current_user, 'app_runtime', 'MEMBER') AS member`;
    canActAsRuntime = member;
    if (!canActAsRuntime && strict) {
      throw new Error(
        "AIVO_REQUIRE_DB_CERTIFICATION=1 but the connecting role cannot SET ROLE app_runtime — the privilege and RLS cases must execute, not skip",
      );
    }
    a = await district("a");
    b = await district("b");
    const granterId = await user(a.tenantId, "PLATFORM_ADMIN");
    moderatorId = await user(a.tenantId, "PLATFORM_ADMIN");
    ungrantedModeratorId = await user(a.tenantId, "PLATFORM_ADMIN");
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

  it("matches the Drizzle schema, with the child's words in one column only", async () => {
    const rows = await sql<{ table_name: string; column_name: string; data_type: string }[]>`
      SELECT table_name, column_name, data_type FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name IN ('school_safeguarding_contacts', 'safety_disclosure_excerpts', 'safety_disclosure_excerpt_reads')
       ORDER BY table_name, ordinal_position`;
    for (const table of [schoolSafeguardingContacts, safetyDisclosureExcerpts, safetyDisclosureExcerptReads]) {
      const config = getTableConfig(table);
      expect(rows.filter((r) => r.table_name === config.name).map((r) => r.column_name)).toEqual(
        config.columns.map((c) => c.name),
      );
    }
    expect(rows.filter((r) => r.data_type === "text").map((r) => `${r.table_name}.${r.column_name}`)).toEqual([
      "safety_disclosure_excerpts.excerpt",
    ]);
  });

  it("lets the runtime roles write an excerpt and list it, but never read, change or delete its text", async () => {
    const [privileges] = await sql`
      SELECT has_column_privilege('app_runtime', 'safety_disclosure_excerpts', 'excerpt', 'SELECT') AS runtime_reads_text,
             has_column_privilege('app_runtime', 'safety_disclosure_excerpts', 'id', 'SELECT') AS runtime_reads_id,
             has_table_privilege('app_runtime', 'safety_disclosure_excerpts', 'INSERT') AS runtime_inserts,
             has_table_privilege('app_runtime', 'safety_disclosure_excerpts', 'UPDATE') AS runtime_updates,
             has_table_privilege('app_runtime', 'safety_disclosure_excerpts', 'DELETE') AS runtime_deletes,
             has_table_privilege('app_runtime', 'safety_disclosure_excerpt_reads', 'INSERT') AS runtime_logs,
             has_table_privilege('app_runtime', 'safety_disclosure_excerpt_reads', 'SELECT') AS runtime_lists_reads,
             has_function_privilege('app_runtime', 'public.aivo_read_safety_disclosure_excerpt(uuid, uuid, text)', 'EXECUTE') AS runtime_calls_reader,
             has_column_privilege('aivo_app', 'safety_disclosure_excerpts', 'excerpt', 'SELECT') AS app_reads_text,
             has_table_privilege('aivo_app', 'safety_disclosure_excerpt_reads', 'INSERT') AS app_logs`;
    expect(privileges).toEqual({
      runtime_reads_text: false,
      runtime_reads_id: true,
      runtime_inserts: true,
      runtime_updates: false,
      runtime_deletes: false,
      runtime_logs: false,
      runtime_lists_reads: true,
      runtime_calls_reader: true,
      app_reads_text: false,
      app_logs: false,
    });
  });

  it("refuses the runtime role a direct read, edit or delete of the text", async (ctx) => {
    if (!canActAsRuntime) ctx.skip();
    await asRuntime(a.tenantId, async (tx) => {
      const alertId = await safetyAlert(tx, a, "abuse_disclosure");
      const id = await excerpt(tx, a, alertId, "abuse_disclosure");
      const listed = await tx`SELECT id, safety_category, source_surface FROM safety_disclosure_excerpts WHERE id = ${id}`;
      expect(listed).toEqual([{ id, safety_category: "abuse_disclosure", source_surface: "speech_buddy" }]);
      const attempts = [
        (sp: Tx) => sp`SELECT excerpt FROM safety_disclosure_excerpts WHERE id = ${id}`,
        (sp: Tx) => sp`SELECT * FROM safety_disclosure_excerpts WHERE id = ${id}`,
        (sp: Tx) => sp`UPDATE safety_disclosure_excerpts SET excerpt = 'x' WHERE id = ${id}`,
        (sp: Tx) => sp`DELETE FROM safety_disclosure_excerpts WHERE id = ${id}`,
        (sp: Tx) => sp`INSERT INTO safety_disclosure_excerpt_reads (tenant_id, learner_id, excerpt_id, reader_user_id, reader_role)
                       VALUES (${a.tenantId}, ${a.learnerId}, ${id}, ${a.reporterId}, 'designated_reporter')`,
      ];
      for (const attempt of attempts) {
        const err = await pgError(() => tx.savepoint((sp) => attempt(sp)));
        expect(err.code).toBe("42501");
      }
    });
  });

  it("returns the text only through the reader function, and logs every read", async (ctx) => {
    if (!canActAsRuntime) ctx.skip();
    await asRuntime(a.tenantId, async (tx) => {
      await name(tx, a, a.reporterId, "designated_reporter");
      const alertId = await safetyAlert(tx, a, "abuse_disclosure");
      const id = await excerpt(tx, a, alertId, "abuse_disclosure");
      expect(await read(tx, id, a.reporterId, "designated_reporter")).toBe(WORDS);
      expect(await read(tx, id, a.reporterId, "designated_reporter")).toBe(WORDS);
      const ungranted = await pgError(() => tx.savepoint((sp) => read(sp, id, ungrantedModeratorId, "safety_moderator")));
      expect([ungranted.code, (ungranted.message ?? "").split(":")[0]]).toEqual(["42501", "safety_disclosure_read_not_moderator"]);
      const stranger = await pgError(() => tx.savepoint((sp) => read(sp, id, randomUUID(), "safety_moderator")));
      expect(stranger.code).toBe("42501");
      expect(await read(tx, id, moderatorId, "safety_moderator")).toBe(WORDS);
      const log = await tx<{ reader_user_id: string; reader_role: string }[]>`
        SELECT reader_user_id, reader_role FROM safety_disclosure_excerpt_reads WHERE excerpt_id = ${id} ORDER BY read_at, reader_role`;
      expect(log.map((r) => r.reader_role).sort()).toEqual([
        "designated_reporter",
        "designated_reporter",
        "safety_moderator",
      ]);
      expect(log.filter((r) => r.reader_user_id === moderatorId)).toHaveLength(1);
    });
  });

  it("refuses a read without the excerpt's tenant, by an unnamed or revoked reporter, or in another role", async (ctx) => {
    if (!canActAsRuntime) ctx.skip();
    await expect(
      sql.begin(async (tx) => {
        await tx`SET LOCAL ROLE app_runtime`;
        await tx`SELECT set_config('app.tenant_id', ${a.tenantId}, true)`;
        const contactId = await name(tx, a, a.reporterId, "designated_reporter");
        const alertId = await safetyAlert(tx, a, "self_harm");
        const id = await excerpt(tx, a, alertId, "self_harm");

        const unnamed = await pgError(() => tx.savepoint((sp) => read(sp, id, a.counselorId, "designated_reporter")));
        expect(unnamed.code).toBe("42501");
        expect(unnamed.message).toContain("safety_disclosure_read_not_designated");

        const badRole = await pgError(() => tx.savepoint((sp) => read(sp, id, a.counselorId, "counselor")));
        expect(badRole.code).toBe("22023");

        await tx`UPDATE school_safeguarding_contacts SET revoked_at = now(), revoked_by = ${a.adminId} WHERE id = ${contactId}`;
        const revoked = await pgError(() => tx.savepoint((sp) => read(sp, id, a.reporterId, "designated_reporter")));
        expect(revoked.message).toContain("safety_disclosure_read_not_designated");

        await tx`SELECT set_config('app.tenant_id', ${b.tenantId}, true)`;
        const otherTenant = await pgError(() => tx.savepoint((sp) => read(sp, id, a.reporterId, "safety_moderator")));
        expect(otherTenant.code).toBe("P0002");

        await tx`SELECT set_config('app.tenant_id', '', true)`;
        const noTenant = await pgError(() => tx.savepoint((sp) => read(sp, id, a.reporterId, "safety_moderator")));
        expect(noTenant.code).toBe("42501");
        expect(noTenant.message).toContain("safety_disclosure_read_no_tenant");

        await tx`SELECT set_config('app.tenant_id', ${a.tenantId}, true)`;
        expect(await tx`SELECT 1 FROM safety_disclosure_excerpt_reads WHERE excerpt_id = ${id}`).toHaveLength(0);
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  });

  it("ties an excerpt to a safety_concern alert of the same category, and bounds it", async () => {
    await expect(
      sql.begin(async (tx) => {
        const plain = await safetyAlert(tx, a, null);
        const suicide = await safetyAlert(tx, a, "suicide");
        for (const [alertId, category] of [
          [plain, "distress"],
          [suicide, "abuse_disclosure"],
        ] as const) {
          const err = await pgError(() => tx.savepoint((sp) => excerpt(sp, a, alertId, category)));
          expect(err.code).toBe("23514");
          expect(err.message).toContain("safety_disclosure_excerpt_alert_mismatch");
        }
        for (const words of ["   ", "x".repeat(2001)]) {
          const err = await pgError(() => tx.savepoint((sp) => excerpt(sp, a, suicide, "suicide", words)));
          expect(err.code).toBe("23514");
          expect(err.message).toContain("chk_safety_disclosure_excerpts_excerpt");
        }
        const inB = await pgError(() =>
          tx.savepoint(
            (sp) => sp`INSERT INTO safety_disclosure_excerpts (tenant_id, learner_id, alert_id, safety_category, excerpt, source_surface)
                       VALUES (${b.tenantId}, ${a.learnerId}, ${suicide}, 'suicide', ${WORDS}, 'tutor_chat')`,
          ),
        );
        expect(inB.code).toBe("23503");

        // Even the owner cannot edit an excerpt or the read log.
        const id = await excerpt(tx, a, suicide, "suicide");
        const edit = await pgError(() => tx.savepoint((sp) => sp`UPDATE safety_disclosure_excerpts SET source_surface = 'x' WHERE id = ${id}`));
        expect(edit.message).toContain("safety_disclosure_excerpt_immutable");
        await tx`INSERT INTO safety_disclosure_excerpt_reads (tenant_id, learner_id, excerpt_id, reader_user_id, reader_role)
                 VALUES (${a.tenantId}, ${a.learnerId}, ${id}, ${a.reporterId}, 'safety_moderator')`;
        const relog = await pgError(() =>
          tx.savepoint((sp) => sp`UPDATE safety_disclosure_excerpt_reads SET reader_role = 'designated_reporter' WHERE excerpt_id = ${id}`),
        );
        expect(relog.message).toContain("safety_disclosure_read_immutable");
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  });

  it("names, revokes and re-names contacts within the school's own tenant", async (ctx) => {
    if (!canActAsRuntime) ctx.skip();
    await asRuntime(a.tenantId, async (tx) => {
      const reporter = await name(tx, a, a.reporterId, "designated_reporter");
      await name(tx, a, a.counselorId, "counselor");
      await name(tx, a, a.counselorId, "school_nurse");

      const twice = await pgError(() => tx.savepoint((sp) => name(sp, a, a.reporterId, "designated_reporter")));
      expect(twice.code).toBe("23505");

      const edit = await pgError(() =>
        tx.savepoint((sp) => sp`UPDATE school_safeguarding_contacts SET role = 'counselor' WHERE id = ${reporter}`),
      );
      expect(edit.message).toContain("safeguarding_contact_immutable");

      const half = await pgError(() =>
        tx.savepoint((sp) => sp`UPDATE school_safeguarding_contacts SET revoked_at = now() WHERE id = ${reporter}`),
      );
      expect(half.message).toContain("chk_school_safeguarding_contacts_revocation");

      await tx`UPDATE school_safeguarding_contacts SET revoked_at = now(), revoked_by = ${a.adminId} WHERE id = ${reporter}`;
      const unrevoke = await pgError(() =>
        tx.savepoint(
          (sp) => sp`UPDATE school_safeguarding_contacts SET revoked_at = NULL, revoked_by = NULL WHERE id = ${reporter}`,
        ),
      );
      expect(unrevoke.message).toContain("safeguarding_contact_immutable");
      await name(tx, a, a.reporterId, "designated_reporter");

      const badRole = await pgError(() => tx.savepoint((sp) => name(sp, a, a.reporterId, "principal")));
      expect(badRole.message).toContain("chk_school_safeguarding_contacts_role");

      const outsider = await pgError(() => tx.savepoint((sp) => name(sp, a, b.reporterId, "designated_reporter")));
      expect(outsider.message).toContain("safeguarding_contact_other_tenant");

      const otherSchool = await pgError(() =>
        tx.savepoint((sp) => name(sp, a, a.reporterId, "school_nurse", b.schoolId)),
      );
      expect(otherSchool.code).toBe("23503");

      const active = await tx<{ role: string }[]>`
        SELECT role FROM school_safeguarding_contacts WHERE school_id = ${a.schoolId} AND revoked_at IS NULL ORDER BY role`;
      expect(active.map((r) => r.role)).toEqual(["counselor", "designated_reporter", "school_nurse"]);
    });
  });

  it("hides another tenant's contacts and excerpts from app_runtime", async (ctx) => {
    if (!canActAsRuntime) ctx.skip();
    await expect(
      sql.begin(async (tx) => {
        await tx`SET LOCAL ROLE app_runtime`;
        await tx`SELECT set_config('app.tenant_id', ${a.tenantId}, true)`;
        await name(tx, a, a.reporterId, "designated_reporter");
        const alertId = await safetyAlert(tx, a, "distress");
        await excerpt(tx, a, alertId, "distress");

        await tx`SELECT set_config('app.tenant_id', ${b.tenantId}, true)`;
        expect(await tx`SELECT id FROM school_safeguarding_contacts WHERE tenant_id = ${a.tenantId}`).toHaveLength(0);
        expect(await tx`SELECT id FROM safety_disclosure_excerpts WHERE tenant_id = ${a.tenantId}`).toHaveLength(0);
        const write = await pgError(() => tx.savepoint((sp) => name(sp, a, a.counselorId, "counselor")));
        expect(write.code).toBe("42501");
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  });

  it("accepts a counselor recipient and still keeps abuse disclosures from the parent", async (ctx) => {
    if (!canActAsRuntime) ctx.skip();
    await asRuntime(a.tenantId, async (tx) => {
      const selfHarm = await safetyAlert(tx, a, "self_harm");
      await tx`INSERT INTO learner_adult_alert_recipients (tenant_id, learner_id, alert_id, role, user_id, status)
               VALUES (${a.tenantId}, ${a.learnerId}, ${selfHarm}, 'counselor', ${a.counselorId}, 'sent')`;
      const abuse = await safetyAlert(tx, a, "abuse_disclosure");
      await tx`INSERT INTO learner_adult_alert_recipients (tenant_id, learner_id, alert_id, role, user_id, status)
               VALUES (${a.tenantId}, ${a.learnerId}, ${abuse}, 'counselor', ${a.counselorId}, 'sent')`;
      const parent = await pgError(() =>
        tx.savepoint(
          (sp) => sp`INSERT INTO learner_adult_alert_recipients (tenant_id, learner_id, alert_id, role, user_id, status)
                     VALUES (${a.tenantId}, ${a.learnerId}, ${abuse}, 'parent', ${a.parentId}, 'sent')`,
        ),
      );
      expect(parent.message).toContain("adult_alert_abuse_disclosure_family_recipient");
    });
  });
});
