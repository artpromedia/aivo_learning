/**
 * Migration 0501 (CC17; D14 as amended 2026-12-06, and the owner's answers
 * of that day): a family's safety records outlive the child's profile, so
 * erasing a family account is no longer vetoed by them. REAL Postgres.
 *
 * The rules under test:
 *   - `learner_adult_alerts.learner_id` has no foreign key; an insert still
 *     needs the learner in the alert's tenant;
 *   - deleting a learner is refused (23503) while they have a safety record
 *     that is not a family record with `account_closed_at` set: a school
 *     record, a record whose context is unknown, or an unclosed family one;
 *   - otherwise the learner's other alerts go with them, the safety records
 *     stay under the old learner id, and the child's name and date of birth
 *     are kept in `safety_record_subjects`;
 *   - in a family tenant, a verified family erasure that removes the profile
 *     records a family context on a safety record whose context is unknown,
 *     and dates the closure (0508); elsewhere the context stays unknown;
 *   - the runtime roles only read a kept subject, within its tenant; a kept
 *     subject is never edited, carries the privacy-erasure fence (0502),
 *     and goes with the learner's last record;
 *   - the down file refuses while a subject is kept, and otherwise reverses
 *     the migration.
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
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set: the 0501 suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const UP = readFileSync(path.join(DB_ROOT, "drizzle/0501_safety_record_subjects.sql"), "utf8");
const DOWN = readFileSync(path.join(DB_ROOT, "drizzle/down/0501_safety_record_subjects.down.sql"), "utf8");
// 0502 puts the privacy-erasure fence on the table and 0508 replaces the
// functions; the round trip takes them off first, newest first, and puts them back after.
const FENCE_UP = readFileSync(path.join(DB_ROOT, "drizzle/0502_safety_record_subjects_fence.sql"), "utf8");
const FENCE_DOWN = readFileSync(path.join(DB_ROOT, "drizzle/down/0502_safety_record_subjects_fence.down.sql"), "utf8");
const HOLDS_UP = readFileSync(path.join(DB_ROOT, "drizzle/0508_safety_record_holds_and_closure.sql"), "utf8");
const HOLDS_DOWN = readFileSync(path.join(DB_ROOT, "drizzle/down/0508_safety_record_holds_and_closure.down.sql"), "utf8");
// 0511 replaces the destruction function again (a granted moderator).
const GRANT_UP = readFileSync(path.join(DB_ROOT, "drizzle/0511_safety_moderator_grant_enforced.sql"), "utf8");
const GRANT_DOWN = readFileSync(path.join(DB_ROOT, "drizzle/down/0511_safety_moderator_grant_enforced.down.sql"), "utf8");
const ROLLBACK = new Error("rollback");
const CHILD_NAME = "Synthetic Child";
const CHILD_DOB = "2016-04-02";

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

describe.runIf(!!url)("migration 0501 safety-record subjects (live Postgres)", () => {
  let sql: postgres.Sql;
  const tenantIds: string[] = [];
  const userIds: string[] = [];
  const learnerIds: string[] = [];
  const schoolIds: string[] = [];

  interface Family {
    tenantId: string;
    parentId: string;
    guardianId: string;
    learnerId: string;
  }
  interface District {
    tenantId: string;
    parentId: string;
    schoolLearnerId: string;
    unplacedLearnerId: string;
  }
  let f: Family;
  // A PLATFORM_ADMIN with an open 0509 grant: since 0511 the database takes a
  // family record's destruction only from a granted moderator.
  let moderatorId: string;
  let d: District;

  async function user(tenantId: string, role: string) {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenantId}, ${`${role.toLowerCase()}-${randomUUID()}@example.test`}, ${role}, ${role}) RETURNING id`;
    userIds.push(row!.id);
    return row!.id;
  }

  async function tenant(type: string) {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO tenants (name, type) VALUES (${`subjects-${randomUUID()}`}, ${type}) RETURNING id`;
    tenantIds.push(row!.id);
    return row!.id;
  }

  async function learner(tenantId: string, parentId: string, schoolId: string | null) {
    const childId = await user(tenantId, "LEARNER");
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO learners (tenant_id, user_id, parent_id, name, date_of_birth, school_id)
      VALUES (${tenantId}, ${childId}, ${parentId}, ${CHILD_NAME}, ${CHILD_DOB}, ${schoolId}) RETURNING id`;
    learnerIds.push(row!.id);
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

  async function owner(tx: Tx) {
    await tx`SET LOCAL ROLE NONE`;
    await tx`SELECT set_config('app.tenant_id', '', true)`;
  }

  async function alert(
    tx: Tx,
    tenantId: string,
    learnerId: string,
    o: { context?: "school" | "family" | null; reason?: string } = {},
  ) {
    const safety = (o.reason ?? "safety_concern") === "safety_concern";
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO learner_adult_alerts
        (tenant_id, learner_id, request_key, reason, urgency, context, safety_category, source_service, service_context)
      VALUES (${tenantId}, ${learnerId}, ${`key-${randomUUID()}`}, ${o.reason ?? "safety_concern"},
              ${safety ? "immediate" : "soon"}, ${o.context === "school" ? "school_session" : "home"},
              ${safety ? "self_harm" : null}, 'comms-svc', ${safety ? (o.context === undefined ? "family" : o.context) : null})
      RETURNING id`;
    return row!.id;
  }

  async function recipient(tx: Tx, tenantId: string, learnerId: string, alertId: string, userId: string) {
    await tx`
      INSERT INTO learner_adult_alert_recipients (tenant_id, learner_id, alert_id, role, user_id, status)
      VALUES (${tenantId}, ${learnerId}, ${alertId}, 'parent', ${userId}, 'sent')`;
  }

  /** A family deletion request being carried out for the learner: processing,
   * with an identity-verified erasure DSAR in `fulfilling` (0508). */
  async function verifiedErasure(tx: Tx, tenantId: string, parentId: string, learnerId: string) {
    const [request] = await tx<{ id: string }[]>`
      INSERT INTO account_deletion_requests (tenant_id, user_id, learner_id, scope, status)
      VALUES (${tenantId}, ${parentId}, ${learnerId}, 'learner', 'processing') RETURNING id`;
    const [dsar] = await tx<{ id: string }[]>`
      INSERT INTO dsar_requests (tenant_id, type, subject_id, subject_type, requester_id, requester_role, on_behalf_of_minor, status, identity_verified)
      VALUES (${tenantId}, 'erasure', ${learnerId}, 'learner', ${parentId}, 'parent', true, 'fulfilling', true) RETURNING id`;
    await tx`
      INSERT INTO family_deletion_subjects (request_id, subject_id, subject_type, dsar_id, disposition)
      VALUES (${request!.id}, ${learnerId}, 'learner', ${dsar!.id}, 'erase')`;
  }

  async function erase(tx: Tx, learnerId: string) {
    return tx`DELETE FROM learners WHERE id = ${learnerId} RETURNING id`;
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
    const familyParent = await user(familyTenant, "PARENT");
    f = {
      tenantId: familyTenant,
      parentId: familyParent,
      guardianId: await user(familyTenant, "PARENT"),
      learnerId: await learner(familyTenant, familyParent, null),
    };
    const granterId = await user(familyTenant, "PLATFORM_ADMIN");
    moderatorId = await user(familyTenant, "PLATFORM_ADMIN");
    await sql`INSERT INTO platform_safety_moderator_grants (user_id, granted_by, reason)
              VALUES (${moderatorId}, ${granterId}, 'Synthetic moderator rota')`;
    const districtTenant = await tenant("B2B_DISTRICT");
    const [school] = await sql<{ id: string }[]>`
      INSERT INTO schools (tenant_id, name) VALUES (${districtTenant}, 'North School') RETURNING id`;
    schoolIds.push(school!.id);
    const districtParent = await user(districtTenant, "PARENT");
    d = {
      tenantId: districtTenant,
      parentId: districtParent,
      schoolLearnerId: await learner(districtTenant, districtParent, school!.id),
      unplacedLearnerId: await learner(districtTenant, districtParent, null),
    };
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

  it("replaces the learner foreign key with an insert check, and lets the runtime roles only read kept subjects", async () => {
    expect(
      await sql`SELECT 1 FROM pg_constraint WHERE conname = 'learner_adult_alerts_learner_id_fkey'`,
    ).toHaveLength(0);
    const triggers = await sql<{ rel: string; tgname: string }[]>`
      SELECT c.relname AS rel, g.tgname FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid
       WHERE g.tgname IN ('learner_adult_alerts_learner_exists', 'learners_safety_records', 'safety_record_subjects_immutable')
          OR (c.relname = 'safety_record_subjects' AND g.tgname = 'aivo_privacy_erasure_fence')
       ORDER BY 1, 2`;
    expect(triggers).toEqual([
      { rel: "learner_adult_alerts", tgname: "learner_adult_alerts_learner_exists" },
      { rel: "learners", tgname: "learners_safety_records" },
      { rel: "safety_record_subjects", tgname: "aivo_privacy_erasure_fence" },
      { rel: "safety_record_subjects", tgname: "safety_record_subjects_immutable" },
    ]);
    const [table] = await sql<{ relrowsecurity: boolean; relforcerowsecurity: boolean }[]>`
      SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE oid = 'public.safety_record_subjects'::regclass`;
    expect(table).toEqual({ relrowsecurity: true, relforcerowsecurity: true });
    for (const role of ["app_runtime", "aivo_app"]) {
      const [exists] = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM pg_roles WHERE rolname = ${role}`;
      if (exists!.n === 0) continue;
      const [grants] = await sql`
        SELECT has_table_privilege(${role}, 'safety_record_subjects', 'SELECT') AS can_select,
               has_table_privilege(${role}, 'safety_record_subjects', 'INSERT') AS can_insert,
               has_table_privilege(${role}, 'safety_record_subjects', 'UPDATE') AS can_update,
               has_table_privilege(${role}, 'safety_record_subjects', 'DELETE') AS can_delete`;
      expect(grants, role).toEqual({ can_select: true, can_insert: false, can_update: false, can_delete: false });
    }
    await asOwner(async (tx) => {
      const missing = await refused(tx, (sp) => alert(sp, f.tenantId, randomUUID()));
      expect(missing.code).toBe("23503");
      expect(missing.message).toContain("adult_alert_learner_missing");
      // A learner from another tenant is not found either.
      expect((await refused(tx, (sp) => alert(sp, f.tenantId, d.schoolLearnerId))).message).toContain(
        "adult_alert_learner_missing",
      );
    });
  });

  it("refuses to delete a learner while a school, unknown or unclosed family safety record is kept", async () => {
    await asOwner(async (tx) => {
      await alert(tx, d.tenantId, d.schoolLearnerId, { context: "school" });
      await runtime(tx, d.tenantId);
      const school = await refused(tx, (sp) => erase(sp, d.schoolLearnerId));
      expect(school.code).toBe("23503");
      expect(school.message).toContain("safety_record_retained");
    });
    await asOwner(async (tx) => {
      await alert(tx, f.tenantId, f.learnerId, { context: null });
      await runtime(tx, f.tenantId);
      expect((await refused(tx, (sp) => erase(sp, f.learnerId))).message).toContain("safety_record_retained");
    });
    await asOwner(async (tx) => {
      await alert(tx, f.tenantId, f.learnerId);
      await runtime(tx, f.tenantId);
      expect((await refused(tx, (sp) => erase(sp, f.learnerId))).message).toContain("safety_record_retained");
      expect(await tx`SELECT id FROM learners WHERE id = ${f.learnerId}`).toHaveLength(1);
    });
  });

  it("erases a learner's other alerts with them when no safety record is kept", async () => {
    await asOwner(async (tx) => {
      const other = await alert(tx, f.tenantId, f.learnerId, { reason: "break" });
      await recipient(tx, f.tenantId, f.learnerId, other, f.guardianId);
      await runtime(tx, f.tenantId);
      expect(await erase(tx, f.learnerId)).toHaveLength(1);
      await owner(tx);
      expect(await tx`SELECT 1 FROM learner_adult_alerts WHERE id = ${other}`).toHaveLength(0);
      expect(await tx`SELECT 1 FROM learner_adult_alert_recipients WHERE alert_id = ${other}`).toHaveLength(0);
      expect(await tx`SELECT 1 FROM safety_record_subjects WHERE learner_id = ${f.learnerId}`).toHaveLength(0);
    });
  });

  it("erases a family learner under a verified erasure, dating the records and keeping them, the name and date of birth", async () => {
    await asOwner(async (tx) => {
      const family = await alert(tx, f.tenantId, f.learnerId);
      const unknown = await alert(tx, f.tenantId, f.learnerId, { context: null });
      const other = await alert(tx, f.tenantId, f.learnerId, { reason: "break" });
      await recipient(tx, f.tenantId, f.learnerId, family, f.guardianId);
      await verifiedErasure(tx, f.tenantId, f.parentId, f.learnerId);

      await runtime(tx, f.tenantId);
      expect(await erase(tx, f.learnerId)).toHaveLength(1);
      // The unknown context became a family context in a family tenant, and both are dated.
      const placed = await tx<{ id: string; service_context: string; closed: boolean }[]>`
        SELECT id, service_context, account_closed_at IS NOT NULL AS closed
          FROM learner_adult_alerts WHERE id IN ${tx([family, unknown])} ORDER BY id`;
      expect(placed).toHaveLength(2);
      expect(placed.every((r) => r.service_context === "family" && r.closed)).toBe(true);
      expect(await tx`SELECT id FROM learners WHERE id = ${f.learnerId}`).toHaveLength(0);
      const kept = await tx<{ id: string; learner_id: string }[]>`
        SELECT id, learner_id FROM learner_adult_alerts WHERE learner_id = ${f.learnerId} ORDER BY id`;
      expect(kept.map((r) => r.id).sort()).toEqual([family, unknown].sort());
      expect(await tx`SELECT 1 FROM learner_adult_alerts WHERE id = ${other}`).toHaveLength(0);

      // The runtime reads the kept subject in its tenant only, and never writes it.
      const subject = await tx<{ name: string; dob: string }[]>`
        SELECT name, to_char(date_of_birth, 'YYYY-MM-DD') AS dob FROM safety_record_subjects WHERE learner_id = ${f.learnerId}`;
      expect(subject).toEqual([{ name: CHILD_NAME, dob: CHILD_DOB }]);
      await tx`SELECT set_config('app.tenant_id', ${d.tenantId}, true)`;
      expect(await tx`SELECT 1 FROM safety_record_subjects WHERE learner_id = ${f.learnerId}`).toHaveLength(0);
      await tx`SELECT set_config('app.tenant_id', ${f.tenantId}, true)`;
      for (const write of [
        (sp: Tx) => sp`INSERT INTO safety_record_subjects (tenant_id, learner_id, name) VALUES (${f.tenantId}, ${randomUUID()}, 'X')`,
        (sp: Tx) => sp`UPDATE safety_record_subjects SET name = 'X' WHERE learner_id = ${f.learnerId}`,
        (sp: Tx) => sp`DELETE FROM safety_record_subjects WHERE learner_id = ${f.learnerId}`,
      ]) {
        expect((await refused(tx, write)).code).toBe("42501");
      }
      await owner(tx);
      expect(
        (await refused(tx, (sp) => sp`UPDATE safety_record_subjects SET name = 'X' WHERE learner_id = ${f.learnerId}`)).message,
      ).toContain("safety_record_subject_immutable");

      // Deleting an adult the record went to doesn't touch the record.
      await tx`DELETE FROM users WHERE id = ${f.guardianId}`;
      expect(await tx`SELECT user_id FROM learner_adult_alert_recipients WHERE alert_id = ${family}`).toEqual([
        { user_id: null },
      ]);

      // The kept subject goes with the learner's last safety record.
      await runtime(tx, f.tenantId);
      const destroy = (id: string) =>
        tx`SELECT public.aivo_destroy_safety_alert(${id}, 'custodian_instruction', ${moderatorId}, 'safety_moderator')`;
      await destroy(family);
      expect(await tx`SELECT 1 FROM safety_record_subjects WHERE learner_id = ${f.learnerId}`).toHaveLength(1);
      await destroy(unknown);
      expect(await tx`SELECT 1 FROM safety_record_subjects WHERE learner_id = ${f.learnerId}`).toHaveLength(0);
      expect(
        await tx`SELECT 1 FROM safety_record_destructions WHERE alert_id IN ${tx([family, unknown])}`,
      ).toHaveLength(2);
    });
  });

  it("leaves an unknown context unknown outside a family tenant, so the learner is kept", async () => {
    await asOwner(async (tx) => {
      const unknown = await alert(tx, d.tenantId, d.unplacedLearnerId, { context: null });
      await verifiedErasure(tx, d.tenantId, d.parentId, d.unplacedLearnerId);
      await runtime(tx, d.tenantId);
      expect((await refused(tx, (sp) => erase(sp, d.unplacedLearnerId))).message).toContain("safety_record_retained");
      expect(await tx`SELECT service_context, account_closed_at FROM learner_adult_alerts WHERE id = ${unknown}`).toEqual([
        { service_context: null, account_closed_at: null },
      ]);
    });
  });

  it("the down file refuses while a subject is kept, and otherwise reverses the migration", async () => {
    await asOwner(async (tx) => {
      await alert(tx, f.tenantId, f.learnerId);
      await verifiedErasure(tx, f.tenantId, f.parentId, f.learnerId);
      await runtime(tx, f.tenantId);
      await erase(tx, f.learnerId);
      await owner(tx);
      expect((await refused(tx, (sp) => sp.unsafe(DOWN))).message).toMatch(
        /1 kept subjects and 1 alerts whose learner row is gone/,
      );
    });
    await asOwner(async (tx) => {
      await lockSafetyTablesForRoundTrip(tx);
      const objects = async () => {
        const [row] = await tx<{ fk: number; subjects: string | null; triggers: number; destroy: string; closed: string }[]>`
          SELECT (SELECT count(*)::int FROM pg_constraint WHERE conname = 'learner_adult_alerts_learner_id_fkey') AS fk,
                 to_regclass('public.safety_record_subjects')::text AS subjects,
                 (SELECT count(*)::int FROM pg_trigger
                   WHERE tgname IN ('learner_adult_alerts_learner_exists', 'learners_safety_records')) AS triggers,
                 pg_get_functiondef('public.aivo_destroy_safety_alert(uuid, text, uuid, text)'::regprocedure) AS destroy,
                 pg_get_functiondef(to_regprocedure('public.aivo_safety_record_account_closed(uuid)')) AS closed`;
        return row!;
      };
      const before = await objects();
      expect(before).toMatchObject({ fk: 0, subjects: "safety_record_subjects", triggers: 2, closed: null });
      await tx.unsafe(GRANT_DOWN);
      await tx.unsafe(HOLDS_DOWN);
      await tx.unsafe(FENCE_DOWN);
      await tx.unsafe(DOWN);
      const after = await objects();
      expect(after).toMatchObject({ fk: 1, subjects: null, triggers: 0 });
      expect(after.destroy).not.toContain("safety_record_subjects");
      expect(after.closed).not.toContain("B2C_FAMILY");
      await tx.unsafe(UP);
      await tx.unsafe(FENCE_UP);
      await tx.unsafe(HOLDS_UP);
      await tx.unsafe(GRANT_UP);
      expect(await objects()).toEqual(before);
    });
  });
});
