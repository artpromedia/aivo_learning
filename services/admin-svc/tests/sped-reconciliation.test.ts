/**
 * WS-E reconciliation — the district SPED roll-up must agree with direct
 * SQL controls built from the SAME canonical definitions
 * (@aivo/admin-contracts sped-definitions), and its bounded per-school
 * preview must never masquerade as the totals.
 *
 * DATABASE_URL required.
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

test("district SPED totals ≡ direct SQL controls; preview is honest", { skip: SKIP }, async () => {
  const { createDb, closeDb, tenants, schools, users, learners, iepGoals, iepProfiles, caseloadAssignments, interventions } =
    await import("@aivo/db");
  const {
    SPED_ACTIVE_GOAL_STATUS,
    SPED_BY_SCHOOL_PREVIEW_LIMIT,
    SPED_COUNTABLE_IEP_LIFECYCLE,
  } = await import("@aivo/admin-contracts");
  const { createDistrictOverviewReader } = await import("../src/lib/district-overview-read");
  const { createLogger } = await import("@aivo/observability");
  const { sql } = await import("drizzle-orm");

  const db = createDb(process.env.DATABASE_URL!);
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Sped District ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  try {
    // 14 schools (more than the preview limit), learners spread across them.
    const schoolIds: string[] = [];
    for (let i = 0; i < 14; i++) {
      const [s] = await db.insert(schools).values({ tenantId: tenant.id, name: `SpedS${i}-${stamp}` } as any).returning();
      schoolIds.push(s.id);
    }
    const [parent] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name: "P", role: "PARENT", email: `sped-p-${stamp}@t.local` } as any)
      .returning();
    const [lu] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name: "L", role: "LEARNER", email: `sped-l-${stamp}@t.local` } as any)
      .returning();
    const learnerIds: string[] = [];
    for (let i = 0; i < 14; i++) {
      const rows = await db
        .insert(learners)
        .values(
          Array.from({ length: 3 }, (_, k) => ({
            tenantId: tenant.id,
            userId: lu.id,
            parentId: parent.id,
            schoolId: schoolIds[i],
            name: `SpedL${i}-${k}`,
          })) as any,
        )
        .returning();
      learnerIds.push(...rows.map((r: any) => r.id));
    }
    // Active + inactive goals; active + finalised-windowed profiles; active
    // caseload; active interventions — scattered so per-school differs.
    for (let i = 0; i < learnerIds.length; i++) {
      const lid = learnerIds[i];
      if (i % 2 === 0) {
        await db.insert(iepGoals).values({ learnerId: lid, goalText: "g", status: SPED_ACTIVE_GOAL_STATUS } as any);
      }
      if (i % 3 === 0) {
        await db.insert(iepGoals).values({ learnerId: lid, goalText: "done", status: "completed" } as any);
      }
      if (i % 4 === 0) {
        await db.insert(iepProfiles).values({
          learnerId: lid,
          lifecycleState: SPED_COUNTABLE_IEP_LIFECYCLE,
          reviewDate: new Date(Date.now() + 30 * 86400000),
        } as any);
      }
      if (i % 5 === 0) {
        await db.insert(caseloadAssignments).values({
          tenantId: tenant.id,
          therapistUserId: parent.id,
          learnerId: lid,
          schoolId: schoolIds[i % 14],
          status: "active",
          assignedBy: parent.id,
        } as any);
      }
      if (i % 6 === 0) {
        await db.insert(interventions).values({
          learnerId: lid,
          type: "reading",
          startDate: "2026-01-01",
          status: "active",
        } as any);
      }
    }

    const reader = createDistrictOverviewReader({ db, log: createLogger("sped-recon") });
    const now = new Date();
    const sections = await reader.read({
      tenantId: tenant.id,
      requestedPeriod: "90d",
      trendWindowDays: 90,
      trendSinceKey: new Date(now.getTime() - 89 * 86400000).toISOString().slice(0, 10),
      contractVersion: 1,
      now,
    });
    assert.ok(sections.sped.ok, JSON.stringify(sections.sped));
    if (!sections.sped.ok) return;
    const sped = sections.sped.value;

    // Direct SQL controls: same predicates, same definitions.
    const controlGoals: any = await db.execute(sql`
      SELECT count(*)::int AS c FROM iep_goals g
      JOIN learners l ON l.id = g.learner_id
      WHERE l.tenant_id = ${tenant.id} AND g.status = ${SPED_ACTIVE_GOAL_STATUS}
    `);
    assert.equal(sped.activeIepGoals, Number((controlGoals.rows ?? controlGoals)[0].c));

    const controlCaseload: any = await db.execute(sql`
      SELECT count(*)::int AS c FROM caseload_assignments
      WHERE tenant_id = ${tenant.id} AND status = 'active'
    `);
    assert.equal(sped.activeCaseloadAssignments, Number((controlCaseload.rows ?? controlCaseload)[0].c));

    const controlInterventions: any = await db.execute(sql`
      SELECT count(*)::int AS c FROM interventions iv
      JOIN learners l ON l.id = iv.learner_id
      WHERE l.tenant_id = ${tenant.id} AND iv.status = 'active'
    `);
    assert.equal(sped.activeInterventions, Number((controlInterventions.rows ?? controlInterventions)[0].c));

    // Preview honesty: bounded, deterministic, and NEVER the totals source.
    assert.ok(sped.bySchool.length <= SPED_BY_SCHOOL_PREVIEW_LIMIT);
    assert.equal(sped.bySchoolPreviewLimit, SPED_BY_SCHOOL_PREVIEW_LIMIT);
    assert.ok(sped.bySchoolTotal >= sped.bySchool.length);
    const previewGoalSum = sped.bySchool.reduce((a, r) => a + r.activeIepGoals, 0);
    assert.ok(previewGoalSum <= sped.activeIepGoals, "preview sum can never exceed the total");
    // Deterministic order: goals DESC, then caseload DESC, then schoolId.
    for (let i = 1; i < sped.bySchool.length; i++) {
      const prev = sped.bySchool[i - 1];
      const cur = sped.bySchool[i];
      const ordered =
        prev.activeIepGoals > cur.activeIepGoals ||
        (prev.activeIepGoals === cur.activeIepGoals &&
          (prev.activeCaseloadAssignments > cur.activeCaseloadAssignments ||
            (prev.activeCaseloadAssignments === cur.activeCaseloadAssignments &&
              prev.schoolId <= cur.schoolId)));
      assert.ok(ordered, `preview ordering broken at index ${i}`);
    }
  } finally {
    await closeDb(db);
  }
});
