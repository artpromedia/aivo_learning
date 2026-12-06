/**
 * DB-03 (migration 0481): `learners.support_profile*` and
 * `learner_support_evidence` against REAL Postgres.
 *
 * What the database itself must refuse, whatever service writes:
 *   - a profile without its revision and time, or a revision without a
 *     profile;
 *   - a profile about another learner, a non-object, or one without a
 *     numeric contract version;
 *   - a health field beyond the two D15 flags, or a non-boolean flag, in the
 *     profile or in evidence;
 *   - a changed profile whose revision is not the previous one plus one (the
 *     lost-update case), and a revision bump without a change;
 *   - an evidence section or source outside the contract's lists;
 *   - editing a stored evidence row;
 *   - evidence pointing at a learner in another tenant, and reading or
 *     writing another tenant's evidence as `app_runtime`.
 * It also checks that the lists in the migration are the contract's lists,
 * and that evidence goes with the learner row.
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
import {
  HEALTH_SAFETY_FIELDS,
  SUPPORT_EVIDENCE_SOURCES,
  SUPPORT_PROVENANCE_SECTIONS,
} from "@aivo/aivo-intelligence-contracts";
import { learnerSupportEvidence, learners } from "../schema/index.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
const strict = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";
if (!url && strict) {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the support-profile suite must execute, not skip",
  );
}

const ROLLBACK = new Error("rollback");

interface PgError {
  code?: string;
  message?: string;
  constraint_name?: string;
}

async function pgError(run: () => Promise<unknown>): Promise<PgError> {
  try {
    await run();
  } catch (err) {
    return err as PgError;
  }
  throw new Error("expected the statement to be refused");
}

/** The minimum the database inspects; the writer validates the rest with the Zod schema. */
function profile(learnerId: string, health: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    version: 1,
    learnerId,
    healthSafety: { seizurePlanOnFile: false, checkWhenUnresponsive: true, ...health },
  };
}

describe.runIf(!!url)("learner support profile and evidence (DB-03, live Postgres)", () => {
  let sql: postgres.Sql;
  let canActAsRuntime = false;
  const tenantIds: string[] = [];
  const userIds: string[] = [];
  const learnerIds: string[] = [];
  let tenantA: string;
  let tenantB: string;
  let learnerA: string;
  let learnerB: string;
  let adultA: string;

  async function family(tenantName: string) {
    const [tenant] = await sql<{ id: string }[]>`
      INSERT INTO tenants (name, type) VALUES (${tenantName}, 'B2C_FAMILY') RETURNING id`;
    tenantIds.push(tenant!.id);
    const [parent] = await sql<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenant!.id}, ${`p-${randomUUID()}@example.test`}, 'Parent', 'PARENT') RETURNING id`;
    const [child] = await sql<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenant!.id}, ${`l-${randomUUID()}@example.test`}, 'Learner', 'LEARNER') RETURNING id`;
    userIds.push(parent!.id, child!.id);
    const [learner] = await sql<{ id: string }[]>`
      INSERT INTO learners (tenant_id, user_id, parent_id, name)
      VALUES (${tenant!.id}, ${child!.id}, ${parent!.id}, 'Learner') RETURNING id`;
    learnerIds.push(learner!.id);
    return { tenantId: tenant!.id, learnerId: learner!.id, parentId: parent!.id };
  }

  /** Runs `body` in a transaction that always rolls back. */
  async function rolledBack(body: (tx: postgres.TransactionSql) => Promise<void>) {
    await expect(
      sql.begin(async (tx) => {
        await body(tx);
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  }

  function writeProfile(
    tx: postgres.TransactionSql,
    learnerId: string,
    body: Record<string, unknown> | null,
    version: number | null,
    expected: number | null,
  ) {
    const doc = body === null ? null : JSON.stringify(body);
    return tx<{ id: string }[]>`
      UPDATE learners
         SET support_profile = ${doc}::text::jsonb,
             support_profile_version = ${version},
             support_profile_updated_at = ${body === null ? null : new Date()},
             support_profile_updated_by = ${body === null ? null : adultA}
       WHERE id = ${learnerId}
         AND support_profile_version IS NOT DISTINCT FROM ${expected}
      RETURNING id`;
  }

  async function evidence(
    tx: postgres.TransactionSql,
    fields: Partial<{
      tenantId: string;
      learnerId: string;
      axis: string;
      field: string;
      value: unknown;
      source: string;
      reporterRole: string;
    }> = {},
  ): Promise<string> {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO learner_support_evidence (tenant_id, learner_id, axis, field, value, source, reporter_role, recorded_by)
      VALUES (
        ${fields.tenantId ?? tenantA}, ${fields.learnerId ?? learnerA},
        ${fields.axis ?? "communication"}, ${fields.field ?? "primary"},
        ${JSON.stringify(fields.value ?? "aac")}::text::jsonb,
        ${fields.source ?? "intake"}, ${fields.reporterRole ?? "parent"}, ${adultA}
      ) RETURNING id`;
    return row!.id;
  }

  beforeAll(async () => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
    const [{ member }] = await sql<{ member: boolean }[]>`
      SELECT pg_has_role(current_user, 'app_runtime', 'MEMBER') AS member`;
    canActAsRuntime = member;
    if (!canActAsRuntime && strict) {
      throw new Error(
        "AIVO_REQUIRE_DB_CERTIFICATION=1 but the connecting role cannot SET ROLE app_runtime — the RLS cases must execute, not skip",
      );
    }
    const a = await family(`support-profile-a-${randomUUID()}`);
    const b = await family(`support-profile-b-${randomUUID()}`);
    tenantA = a.tenantId;
    learnerA = a.learnerId;
    adultA = a.parentId;
    tenantB = b.tenantId;
    learnerB = b.learnerId;
  });

  afterAll(async () => {
    if (!sql) return;
    if (learnerIds.length > 0) await sql`DELETE FROM learners WHERE id IN ${sql(learnerIds)}`;
    if (userIds.length > 0) await sql`DELETE FROM users WHERE id IN ${sql(userIds)}`;
    if (tenantIds.length > 0) await sql`DELETE FROM tenants WHERE id IN ${sql(tenantIds)}`;
    await sql.end({ timeout: 5 });
  });

  it("matches the Drizzle schema and the contract's lists", async () => {
    const cols = await sql<{ column_name: string; data_type: string; is_nullable: string }[]>`
      SELECT column_name, data_type, is_nullable FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'learners' AND column_name LIKE 'support_profile%'
       ORDER BY column_name`;
    expect(cols).toEqual([
      { column_name: "support_profile", data_type: "jsonb", is_nullable: "YES" },
      { column_name: "support_profile_updated_at", data_type: "timestamp with time zone", is_nullable: "YES" },
      { column_name: "support_profile_updated_by", data_type: "uuid", is_nullable: "YES" },
      { column_name: "support_profile_version", data_type: "integer", is_nullable: "YES" },
    ]);
    const drizzleLearnerCols = getTableConfig(learners).columns.map((c) => c.name).filter((n) => n.startsWith("support_profile"));
    expect(drizzleLearnerCols.sort()).toEqual(cols.map((c) => c.column_name));

    const evidenceCols = await sql<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'learner_support_evidence' ORDER BY ordinal_position`;
    expect(evidenceCols.map((c) => c.column_name)).toEqual(getTableConfig(learnerSupportEvidence).columns.map((c) => c.name));

    const checks = await sql<{ conname: string; def: string }[]>`
      SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint
       WHERE conrelid = 'learner_support_evidence'::regclass AND contype = 'c'`;
    const listIn = (name: string) =>
      [...checks.find((c) => c.conname === name)!.def.matchAll(/'([A-Za-z_]+)'::/g)].map((m) => m[1]).sort();
    expect(listIn("chk_learner_support_evidence_axis")).toEqual([...SUPPORT_PROVENANCE_SECTIONS].sort());
    expect(listIn("chk_learner_support_evidence_source")).toEqual([...SUPPORT_EVIDENCE_SOURCES].sort());
    expect(
      listIn("chk_learner_support_evidence_health_d15").filter((v) => v !== "healthSafety" && v !== "boolean"),
    ).toEqual([...HEALTH_SAFETY_FIELDS].sort());
  });

  it("stores a first profile as revision 1 and a change as revision 2", async () => {
    await rolledBack(async (tx) => {
      expect(await writeProfile(tx, learnerA, profile(learnerA), 1, null)).toHaveLength(1);
      expect(await writeProfile(tx, learnerA, profile(learnerA, { seizurePlanOnFile: true }), 2, 1)).toHaveLength(1);
      const [row] = await tx<{ v: number; seizure: boolean }[]>`
        SELECT support_profile_version AS v, (support_profile -> 'healthSafety' ->> 'seizurePlanOnFile')::boolean AS seizure
          FROM learners WHERE id = ${learnerA}`;
      expect(row).toEqual({ v: 2, seizure: true });
    });
  });

  it("refuses a lost update: a second writer that read revision 1 cannot save over revision 2", async () => {
    await rolledBack(async (tx) => {
      await writeProfile(tx, learnerA, profile(learnerA), 1, null);
      await writeProfile(tx, learnerA, profile(learnerA, { seizurePlanOnFile: true }), 2, 1);
      // A writer that guards on the revision it read matches nothing.
      expect(await writeProfile(tx, learnerA, profile(learnerA), 2, 1)).toHaveLength(0);
      // One that does not guard, and reuses revision 2, is refused.
      const err = await pgError(() => tx.savepoint((sp) => writeProfile(sp, learnerA, profile(learnerA), 2, 2)));
      expect(err.code).toBe("40001");
      expect(err.message).toContain("learner_support_profile_revision");
      // Skipping a revision is refused too.
      const skip = await pgError(() => tx.savepoint((sp) => writeProfile(sp, learnerA, profile(learnerA), 4, 2)));
      expect(skip.code).toBe("40001");
    });
  });

  it("refuses a revision bump without a change, and a first profile above revision 1", async () => {
    await rolledBack(async (tx) => {
      const first = await pgError(() => tx.savepoint((sp) => writeProfile(sp, learnerA, profile(learnerA), 3, null)));
      expect(first.code).toBe("40001");
      await writeProfile(tx, learnerA, profile(learnerA), 1, null);
      const bump = await pgError(() =>
        tx.savepoint((sp) => sp`UPDATE learners SET support_profile_version = 2 WHERE id = ${learnerA}`),
      );
      expect(bump.code).toBe("23514");
    });
  });

  it("lets a profile be cleared, with all four columns, and restarts at revision 1", async () => {
    await rolledBack(async (tx) => {
      await writeProfile(tx, learnerA, profile(learnerA), 1, null);
      expect(await writeProfile(tx, learnerA, null, null, 1)).toHaveLength(1);
      expect(await writeProfile(tx, learnerA, profile(learnerA), 1, null)).toHaveLength(1);
    });
  });

  it("refuses profile columns set apart", async () => {
    await rolledBack(async (tx) => {
      for (const run of [
        // A profile and its revision, but no time.
        (sp: postgres.TransactionSql) =>
          sp`UPDATE learners SET support_profile = ${JSON.stringify(profile(learnerA))}::text::jsonb, support_profile_version = 1
              WHERE id = ${learnerA}`,
        (sp: postgres.TransactionSql) =>
          sp`UPDATE learners SET support_profile_updated_by = ${adultA} WHERE id = ${learnerA}`,
        (sp: postgres.TransactionSql) =>
          sp`UPDATE learners SET support_profile_updated_at = now() WHERE id = ${learnerA}`,
      ]) {
        const err = await pgError(() => tx.savepoint(run));
        expect(err.code).toBe("23514");
        expect(err.constraint_name).toBe("chk_learners_support_profile_set_together");
      }
    });
  });

  it("refuses a profile about another learner, a non-object, or one with no numeric version", async () => {
    await rolledBack(async (tx) => {
      const bodies: unknown[] = [
        profile(learnerB),
        { ...profile(learnerA), learnerId: undefined },
        { ...profile(learnerA), version: "1" },
      ];
      for (const body of bodies) {
        const err = await pgError(() =>
          tx.savepoint(
            (sp) => sp`
              UPDATE learners SET support_profile = ${JSON.stringify(body)}::text::jsonb, support_profile_version = 1,
                     support_profile_updated_at = now()
               WHERE id = ${learnerA}`,
          ),
        );
        expect(err.code, JSON.stringify(body)).toBe("23514");
        expect(err.constraint_name).toBe("chk_learners_support_profile_shape");
      }
      // An array fails the shape check and the D15 check; either may report it.
      const arr = await pgError(() => tx.savepoint((sp) => writeProfile(sp, learnerA, [profile(learnerA)] as never, 1, null)));
      expect(arr.code).toBe("23514");
      expect(["chk_learners_support_profile_shape", "chk_learners_support_profile_health_d15"]).toContain(arr.constraint_name);
    });
  });

  it("D15: refuses any health field beyond the two flags, a non-boolean flag, or no health object", async () => {
    await rolledBack(async (tx) => {
      const bodies = [
        profile(learnerA, { medication: "x" }),
        profile(learnerA, { seizureNotes: "x" }),
        profile(learnerA, { seizurePlanOnFile: "yes" }),
        { version: 1, learnerId: learnerA },
        { version: 1, learnerId: learnerA, healthSafety: { seizurePlanOnFile: true } },
      ];
      for (const body of bodies) {
        const err = await pgError(() => tx.savepoint((sp) => writeProfile(sp, learnerA, body, 1, null)));
        expect(err.code, JSON.stringify(body)).toBe("23514");
        expect(err.constraint_name).toBe("chk_learners_support_profile_health_d15");
      }
    });
  });

  it("stores evidence for each section and source, and refuses values outside the lists", async () => {
    await rolledBack(async (tx) => {
      for (const axis of SUPPORT_PROVENANCE_SECTIONS) {
        const value = axis === "healthSafety" ? true : "x";
        const field = axis === "healthSafety" ? "seizurePlanOnFile" : "f";
        await evidence(tx, { axis, field, value });
      }
      for (const source of SUPPORT_EVIDENCE_SOURCES) await evidence(tx, { source });
      for (const bad of [{ axis: "health" }, { axis: "functioningLevel" }, { source: "guess" }, { field: " " }, { reporterRole: "" }]) {
        const err = await pgError(() => tx.savepoint((sp) => evidence(sp, bad)));
        expect(err.code, JSON.stringify(bad)).toBe("23514");
      }
    });
  });

  it("D15: health evidence holds only the two flags, as booleans", async () => {
    await rolledBack(async (tx) => {
      await evidence(tx, { axis: "healthSafety", field: "checkWhenUnresponsive", value: false });
      for (const bad of [
        { field: "medication", value: "x" },
        { field: "diagnosis", value: true },
        { field: "seizurePlanOnFile", value: "on file at school" },
      ]) {
        const err = await pgError(() => tx.savepoint((sp) => evidence(sp, { axis: "healthSafety", ...bad })));
        expect(err.code, JSON.stringify(bad)).toBe("23514");
        expect(err.constraint_name).toBe("chk_learner_support_evidence_health_d15");
      }
    });
  });

  it("never edits a stored evidence row", async () => {
    await rolledBack(async (tx) => {
      const id = await evidence(tx);
      const err = await pgError(() =>
        tx.savepoint((sp) => sp`UPDATE learner_support_evidence SET value = '"speech"'::jsonb WHERE id = ${id}`),
      );
      expect(err.code).toBe("23514");
      expect(err.message).toContain("learner_support_evidence_append_only");
    });
  });

  it("refuses evidence about a learner in another tenant", async () => {
    await rolledBack(async (tx) => {
      const err = await pgError(() => tx.savepoint((sp) => evidence(sp, { tenantId: tenantA, learnerId: learnerB })));
      expect(err.code).toBe("23503");
      expect(err.message).toContain("learner_support_evidence_scope");
    });
  });

  it("goes with the learner row", async () => {
    await rolledBack(async (tx) => {
      await evidence(tx);
      await tx`DELETE FROM learners WHERE id = ${learnerA}`;
      const [{ n }] = await tx<{ n: number }[]>`
        SELECT count(*)::int AS n FROM learner_support_evidence WHERE learner_id = ${learnerA}`;
      expect(n).toBe(0);
    });
  });

  it("as app_runtime: tenant-scoped reads and writes, nothing without a tenant", async () => {
    if (!canActAsRuntime) return;
    await rolledBack(async (tx) => {
      // Tenant B's row is written by the owner first, in the same transaction.
      const otherId = await evidence(tx, { tenantId: tenantB, learnerId: learnerB });
      await tx`SET LOCAL ROLE app_runtime`;
      await tx`SELECT set_config('app.tenant_id', ${tenantA}, true)`;
      const ownId = await evidence(tx, { tenantId: tenantA, learnerId: learnerA });
      const rows = await tx<{ id: string; tenant_id: string }[]>`SELECT id, tenant_id FROM learner_support_evidence`;
      expect(rows.map((r) => r.id)).toContain(ownId);
      expect(rows.map((r) => r.id)).not.toContain(otherId);
      expect(rows.every((r) => r.tenant_id === tenantA)).toBe(true);
      const err = await pgError(() => tx.savepoint((sp) => evidence(sp, { tenantId: tenantB, learnerId: learnerB })));
      expect(["42501", "23503"]).toContain(err.code);
      await tx`SELECT set_config('app.tenant_id', '', true)`;
      expect(await tx`SELECT 1 FROM learner_support_evidence`).toHaveLength(0);
    });
  });
});
