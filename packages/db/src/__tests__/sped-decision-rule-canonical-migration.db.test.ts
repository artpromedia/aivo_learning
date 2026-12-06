/**
 * DB-01 (migration 0478): draft measurement plans move from a legacy
 * decision-rule name to the canonical rule, with a backup, against REAL
 * Postgres.
 *
 * Runs the migration's repair statement and its down restore, read from the
 * migration files, inside a transaction that is rolled back, over real plan,
 * version and goal rows:
 *   - a draft's three_consecutive_below/above_aimline becomes
 *     consecutive_vs_aimline with {consecutive: 3}, the team's own params
 *     winning, and no person credited with the edit;
 *   - a signed version keeps its names; four_point_trend, custom and
 *     canonical rules are untouched; a fenced learner is skipped;
 *   - every change is backed up with the version's previous content hash;
 *   - a second run changes nothing;
 *   - the down restore puts back only what 0478 wrote, and only on drafts.
 *
 * Needs a migrated database (AIVO_TEST_DATABASE_URL, then DATABASE_URL);
 * skips without one, fails under AIVO_REQUIRE_DB_CERTIFICATION=1.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the 0478 repair suite must execute, not skip",
  );
}

const here = path.dirname(fileURLToPath(import.meta.url));
const drizzleDir = path.resolve(here, "../../drizzle");

function statementContaining(file: string, marker: string): string {
  const chunks = readFileSync(file, "utf8").split("--> statement-breakpoint");
  const found = chunks.filter((c) => c.includes(marker));
  expect(found, `${path.basename(file)}: one statement containing ${marker}`).toHaveLength(1);
  return found[0]!;
}

const REPAIR = () =>
  statementContaining(path.join(drizzleDir, "0478_sped_decision_rule_canonical.sql"), "WITH legacy AS");
const RESTORE = () =>
  statementContaining(
    path.join(drizzleDir, "down", "0478_sped_decision_rule_canonical.down.sql"),
    'UPDATE "sped_measurement_plans" p',
  );

const ROLLBACK = new Error("rollback");
type Tx = postgres.TransactionSql;

describe.runIf(!!url)("migration 0478: draft plans move to canonical decision rules (live Postgres)", () => {
  let sql: postgres.Sql;

  beforeAll(() => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
  });
  afterAll(async () => {
    await sql?.end({ timeout: 5 });
  });

  interface Scope {
    tenantId: string;
    learnerId: string;
    districtId: string;
    schoolId: string;
    iepPlanId: string;
    editorId: string;
  }

  async function learnerScope(tx: Tx): Promise<Scope> {
    const [tenant] = await tx<{ id: string }[]>`
      INSERT INTO tenants (name, type) VALUES (${`rule-repair-${randomUUID()}`}, 'B2B_DISTRICT') RETURNING id`;
    const tenantId = tenant!.id;
    const [parent] = await tx<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenantId}, ${`p-${randomUUID()}@example.test`}, 'Parent', 'PARENT') RETURNING id`;
    const [child] = await tx<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenantId}, ${`l-${randomUUID()}@example.test`}, 'Learner', 'LEARNER') RETURNING id`;
    const [learner] = await tx<{ id: string }[]>`
      INSERT INTO learners (tenant_id, user_id, parent_id, name)
      VALUES (${tenantId}, ${child!.id}, ${parent!.id}, 'Learner') RETURNING id`;
    const districtId = randomUUID();
    const schoolId = randomUUID();
    const [plan] = await tx<{ id: string }[]>`
      INSERT INTO sped_iep_plans (tenant_id, district_id, school_id, learner_id)
      VALUES (${tenantId}, ${districtId}, ${schoolId}, ${learner!.id}) RETURNING id`;
    return { tenantId, learnerId: learner!.id, districtId, schoolId, iepPlanId: plan!.id, editorId: randomUUID() };
  }

  async function version(tx: Tx, s: Scope, versionNumber: number, state: string) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO sped_iep_versions (tenant_id, district_id, school_id, learner_id, plan_id, version_number, state, content_hash, reason)
      VALUES (${s.tenantId}, ${s.districtId}, ${s.schoolId}, ${s.learnerId}, ${s.iepPlanId}, ${versionNumber}, ${state},
              ${`hash-${versionNumber}-${state}`}, 'initial')
      RETURNING id`;
    return row!.id;
  }

  async function measurementPlan(tx: Tx, s: Scope, versionId: string, kind: string, params: Record<string, unknown>) {
    const [goal] = await tx<{ id: string }[]>`
      INSERT INTO sped_goals (tenant_id, district_id, school_id, learner_id, plan_id, version_id, statement, domain, baseline_statement, target_statement)
      VALUES (${s.tenantId}, ${s.districtId}, ${s.schoolId}, ${s.learnerId}, ${s.iepPlanId}, ${versionId},
              'Synthetic goal', 'reading', 'Synthetic baseline', 'Synthetic target')
      RETURNING id`;
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO sped_measurement_plans
        (tenant_id, district_id, school_id, learner_id, plan_id, version_id, goal_id, instrument, metric_type, unit,
         direction, baseline_value, baseline_as_of, target_value, target_by, decision_rule_kind, decision_rule_params,
         cadence_period, cadence_per_period, responsible_collector_role, minimum_observations, effective_start, updated_by)
      VALUES (${s.tenantId}, ${s.districtId}, ${s.schoolId}, ${s.learnerId}, ${s.iepPlanId}, ${versionId}, ${goal!.id},
              'probe', 'count', 'words', 'increase', 10, '2026-09-01', 40, '2027-06-01', ${kind}, ${tx.json(params as postgres.JSONValue)},
              'week', 1, 'teacher', 6, '2026-09-01', ${s.editorId})
      RETURNING id`;
    return row!.id;
  }

  async function rule(tx: Tx, planId: string) {
    const [row] = await tx<{ kind: string; params: Record<string, unknown>; updated_by: string | null }[]>`
      SELECT decision_rule_kind AS kind, decision_rule_params AS params, updated_by
        FROM sped_measurement_plans WHERE id = ${planId}`;
    return row!;
  }

  it("repairs drafts only, backs them up, runs once, and restores only what it wrote", async () => {
    await expect(
      sql.begin(async (tx) => {
        const s = await learnerScope(tx);
        const draft = await version(tx, s, 1, "draft");
        const signed = await version(tx, s, 0, "active");

        const below = await measurementPlan(tx, s, draft, "three_consecutive_below_aimline", {});
        const above = await measurementPlan(tx, s, draft, "three_consecutive_above_aimline", { consecutive: 5, tolerance: 1 });
        const fourPoint = await measurementPlan(tx, s, draft, "four_point_trend", {});
        const custom = await measurementPlan(tx, s, draft, "custom", { note: 1 });
        const canonical = await measurementPlan(tx, s, draft, "trend_vs_aimline", { slopeTolerance: 0.1 });
        const signedBelow = await measurementPlan(tx, s, signed, "three_consecutive_below_aimline", {});

        // A learner under an erasure fence is skipped, not written.
        const fenced = await learnerScope(tx);
        const fencedDraft = await version(tx, fenced, 1, "draft");
        const fencedPlan = await measurementPlan(tx, fenced, fencedDraft, "three_consecutive_below_aimline", {});
        await tx`SET LOCAL session_replication_role = replica`; // fixture only: the fence row's job is not under test
        await tx`INSERT INTO privacy_erasure_fences (tenant_id, subject_id, job_id) VALUES (${fenced.tenantId}, ${fenced.learnerId}, ${randomUUID()})`;
        await tx`SET LOCAL session_replication_role = origin`;

        await tx.unsafe(REPAIR());

        expect(await rule(tx, below)).toEqual({ kind: "consecutive_vs_aimline", params: { consecutive: 3 }, updated_by: null });
        expect(await rule(tx, above)).toEqual({
          kind: "consecutive_vs_aimline",
          params: { consecutive: 5, tolerance: 1 },
          updated_by: null,
        });
        for (const [id, kind] of [
          [fourPoint, "four_point_trend"],
          [custom, "custom"],
          [canonical, "trend_vs_aimline"],
          [signedBelow, "three_consecutive_below_aimline"],
          [fencedPlan, "three_consecutive_below_aimline"],
        ] as const) {
          const r = await rule(tx, id);
          expect(r.kind, id).toBe(kind);
          expect(r.updated_by, id).toBe(id === fencedPlan ? fenced.editorId : s.editorId);
        }

        const backups = await tx<
          { plan_id: string; previous_kind: string; previous_updated_by: string; version_content_hash_before: string }[]
        >`SELECT plan_id, previous_kind, previous_updated_by, version_content_hash_before
            FROM sped_measurement_plan_rule_repairs WHERE learner_id IN ${tx([s.learnerId, fenced.learnerId])}
           ORDER BY previous_kind`;
        expect(backups).toEqual([
          { plan_id: above, previous_kind: "three_consecutive_above_aimline", previous_updated_by: s.editorId, version_content_hash_before: "hash-1-draft" },
          { plan_id: below, previous_kind: "three_consecutive_below_aimline", previous_updated_by: s.editorId, version_content_hash_before: "hash-1-draft" },
        ]);

        // A second run changes nothing.
        await tx.unsafe(REPAIR());
        const [{ n }] = await tx<{ n: number }[]>`
          SELECT count(*)::int AS n FROM sped_measurement_plan_rule_repairs WHERE learner_id = ${s.learnerId}`;
        expect(n).toBe(2);

        // Down: a person's later edit and a since-signed version are left alone.
        const edited = await measurementPlan(tx, s, draft, "three_consecutive_below_aimline", {});
        const laterSigned = await version(tx, s, 2, "draft");
        const signedLater = await measurementPlan(tx, s, laterSigned, "three_consecutive_above_aimline", {});
        await tx.unsafe(REPAIR());
        await tx`UPDATE sped_measurement_plans SET decision_rule_params = '{"consecutive": 4}'::jsonb WHERE id = ${edited}`;
        await tx`UPDATE sped_iep_versions SET state = 'active' WHERE id = ${laterSigned}`;

        await tx.unsafe(RESTORE());
        expect(await rule(tx, below)).toEqual({ kind: "three_consecutive_below_aimline", params: {}, updated_by: s.editorId });
        expect(await rule(tx, above)).toEqual({
          kind: "three_consecutive_above_aimline",
          params: { consecutive: 5, tolerance: 1 },
          updated_by: s.editorId,
        });
        expect((await rule(tx, edited)).params).toEqual({ consecutive: 4 });
        expect((await rule(tx, signedLater)).kind).toBe("consecutive_vs_aimline");
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  });

  it("keeps the backup under forced row-level security and the privacy fence", async () => {
    const [table] = await sql`
      SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = 'sped_measurement_plan_rule_repairs'`;
    expect(table).toEqual({ relrowsecurity: true, relforcerowsecurity: true });
    const triggers = await sql`
      SELECT g.tgname FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid
       WHERE c.relname = 'sped_measurement_plan_rule_repairs' AND NOT g.tgisinternal`;
    expect(triggers.map((t) => t.tgname)).toEqual(["aivo_privacy_erasure_fence"]);
  });
});
