import { and, isNull, sql } from "drizzle-orm";
import { selectEffectiveIepVersion, spedIepPlans, spedIepVersions, spedPlacements } from "@aivo/db";
import { createTenantFlagResolver, type TenantOverrides } from "@aivo/feature-flags";

const rows = (result: any): any[] => Array.isArray(result) ? result : result.rows;
const iso = (value: Date | string | null) => value instanceof Date ? value.toISOString() : value;

/** Read the same district settings used by identity-svc, in the same snapshot
 * as the report. A failed settings read never falls through to legacy rows. */
async function cohorts(tx: any, tenantId?: string) {
  const settings = rows(await tx.execute(sql`
    SELECT t.id, s.feature_overrides FROM tenants t
    LEFT JOIN district_settings s ON s.tenant_id = t.id
    ${tenantId ? sql`WHERE t.id = ${tenantId}::uuid` : sql``}`));
  if (tenantId && settings.length !== 1) throw new Error("tenant settings unavailable");
  const overrides = new Map<string, TenantOverrides>();
  for (const row of settings) {
    const enabled = row.feature_overrides?.iepCanonicalCutover;
    overrides.set(row.id, typeof enabled === "boolean" ? { iepCanonicalCutover: enabled } : {});
  }
  const resolver = createTenantFlagResolver({
    requireOverrideRead: true, cacheTtlMs: 0, loadOverrides: async id => overrides.get(id),
  });
  const canonical: string[] = [];
  const legacy: string[] = [];
  for (const id of overrides.keys()) {
    const decision = await resolver.resolveForTenant(id);
    (decision.iepCanonicalCutover ? canonical : legacy).push(id);
  }
  return { canonical, legacy };
}

const snapshot = { isolationLevel: "repeatable read", accessMode: "read only" } as const;
const ids = (list: string[]) => sql`SELECT value::uuid FROM jsonb_array_elements_text(${JSON.stringify(list)}::jsonb)`;

/** Resolve placements for the visible, overdue canonical plans in batches. A
 * signed replacement may already be the head while the prior version still
 * governs. Reuse the service's calendar-date selection and scope the placement
 * to that learner, plan, district, school, and immutable version. */
async function dueLegalDetails(tx: any, due: Array<{ id: string; tenant_id: string | null; learner_id: string }>) {
  const scoped = due.filter(r => r.tenant_id);
  const details = new Map<string, { versionNumber: number; placement: string | null }>();
  if (!scoped.length) return details;
  const subjects = sql`SELECT tenant_id,learner_id FROM jsonb_to_recordset(
    ${JSON.stringify(scoped.map(r => ({ tenant_id: r.tenant_id, learner_id: r.learner_id })))}::jsonb)
    AS subject(tenant_id uuid,learner_id uuid)`;
  const plans: (typeof spedIepPlans.$inferSelect)[] = await tx.select().from(spedIepPlans).where(and(
    sql`(${spedIepPlans.tenantId},${spedIepPlans.learnerId}) IN (${subjects})`, isNull(spedIepPlans.supersededById)));
  const versions: (typeof spedIepVersions.$inferSelect)[] = await tx.select().from(spedIepVersions)
    .where(sql`(${spedIepVersions.tenantId},${spedIepVersions.learnerId}) IN (${subjects})`);
  const selected = [];
  for (const row of scoped) {
    const match = (r: { tenantId: string; learnerId: string }) => r.tenantId === row.tenant_id && r.learnerId === row.learner_id;
    const choice = selectEffectiveIepVersion(plans.filter(match), versions.filter(match), new Date());
    if (choice.status !== "in_force" || choice.plan?.id !== row.id || !choice.version ||
        choice.version.districtId !== choice.plan.districtId || choice.version.schoolId !== choice.plan.schoolId) continue;
    selected.push(choice.version);
    details.set(row.id, { versionNumber: choice.version.versionNumber, placement: null });
  }
  if (!selected.length) return details;
  const keys = selected.map(v => ({ tenant_id: v.tenantId, learner_id: v.learnerId, district_id: v.districtId,
    school_id: v.schoolId, plan_id: v.planId, version_id: v.id }));
  const placements = await tx.select({ planId: spedPlacements.planId, description: spedPlacements.placementDescription })
    .from(spedPlacements).where(and(isNull(spedPlacements.supersededById), sql`(
      ${spedPlacements.tenantId},${spedPlacements.learnerId},${spedPlacements.districtId},${spedPlacements.schoolId},${spedPlacements.planId},${spedPlacements.versionId}
    ) IN (SELECT * FROM jsonb_to_recordset(${JSON.stringify(keys)}::jsonb)
      AS v(tenant_id uuid, learner_id uuid, district_id uuid, school_id uuid, plan_id uuid, version_id uuid))`))
    .orderBy(spedPlacements.id);
  for (const [planId, detail] of details) {
    detail.placement = placements.filter((p: { planId: string }) => p.planId === planId)
      .map((p: { description: string }) => p.description).join(" / ") || null;
  }
  return details;
}

export async function profileOversight(db: any) {
  return db.transaction(async (tx: any) => {
    const { canonical, legacy } = await cohorts(tx);
    const profileRows = sql`
      SELECT p.id, NULL::uuid AS tenant_id, p.learner_id, p.grade_level, p.placement, p.lifecycle_state, p.review_date,
        p.revision_counter, p.review_date < now() AS due
        FROM iep_profiles p JOIN learners l ON l.id = p.learner_id
        WHERE l.tenant_id IN (${ids(legacy)})
      UNION ALL
      SELECT p.id, p.tenant_id, p.learner_id, l.grade_level, NULL::text AS placement, p.lifecycle_state,
        p.annual_review_due::timestamp AS review_date, NULL::integer AS revision_counter,
        p.annual_review_due < CURRENT_DATE AND p.lifecycle_state <> 'archived' AS due
        FROM sped_iep_plans p
        LEFT JOIN learners l ON l.id = p.learner_id AND l.tenant_id = p.tenant_id
        WHERE p.tenant_id IN (${ids(canonical)}) AND p.superseded_by_id IS NULL`;
    const groups = rows(await tx.execute(sql`WITH profiles AS (${profileRows})
      SELECT lifecycle_state, count(*) AS n, count(*) FILTER (WHERE due) AS due FROM profiles GROUP BY lifecycle_state`));
    const dueRows = rows(await tx.execute(sql`WITH profiles AS (${profileRows})
      SELECT * FROM profiles WHERE due ORDER BY review_date, id LIMIT 200`));
    const details = await dueLegalDetails(tx, dueRows);
    return {
      counts: Object.fromEntries(groups.map(g => [g.lifecycle_state, Number(g.n)])),
      reviewDue: groups.reduce((total, g) => total + Number(g.due), 0),
      profiles: dueRows.map(r => ({ id: r.id, learnerId: r.learner_id, gradeLevel: r.grade_level,
        placement: details.get(r.id)?.placement ?? r.placement, lifecycleState: r.lifecycle_state, reviewDate: iso(r.review_date),
        revisionCounter: r.revision_counter ?? null, ...(r.tenant_id ? { versionNumber: details.get(r.id)?.versionNumber ?? null } : {}) })),
    };
  }, snapshot);
}

/** Assessment owns the evidence-gathering workflow. After cutover its older
 * decisions remain historical evidence; only a canonical decision event or
 * an attributed, dated team decision establishes a current decision record.
 * Neither representation contains a boolean judgment of eligibility. */
export async function evaluationOversight(db: any, tenantId: string) {
  return db.transaction(async (tx: any) => {
    const { canonical } = await cohorts(tx, tenantId);
    const isCanonical = canonical.length === 1;
    const legacy = sql`SELECT e.id, e.learner_id, e.tenant_id, e.status, e.referral_reason, e.decision_eligible,
      e.submitted_at, e.decided_at, e.created_at, e.updated_at, 'assessment'::text AS source
      FROM iep_evaluations e WHERE e.tenant_id = ${tenantId}::uuid`;
    const current = sql`
      SELECT p.id, p.learner_id, p.tenant_id, 'eligibility_decision_recorded'::text AS status,
        NULL::text AS referral_reason, NULL::text AS decision_eligible, NULL::timestamptz AS submitted_at,
        p.eligibility_decided_at::timestamptz AS decided_at, p.created_at, p.updated_at, 'iep'::text AS source
      FROM sped_iep_plans p WHERE p.tenant_id = ${tenantId}::uuid AND p.superseded_by_id IS NULL
        AND p.eligibility_decided_at IS NOT NULL AND p.eligibility_entered_by IS NOT NULL
        AND NULLIF(trim(p.eligibility_primary_category), '') IS NOT NULL
      UNION ALL
      SELECT e.id, e.learner_id, e.tenant_id, e.event_type, NULL, NULL, NULL,
        CASE WHEN e.event_type = 'eligibility_decision_recorded' THEN e.occurred_at END,
        e.created_at, e.occurred_at, 'iep'
      FROM sped_idea_events e WHERE e.tenant_id = ${tenantId}::uuid AND e.superseded_by_id IS NULL
        AND e.event_type IN ('referral','initial_evaluation_request','evaluation_completed','eligibility_meeting','eligibility_decision_recorded','reevaluation')
        AND NOT (e.event_type = 'eligibility_decision_recorded' AND EXISTS (
          SELECT 1 FROM sped_iep_plans p WHERE p.id=e.plan_id AND p.tenant_id=e.tenant_id AND p.learner_id=e.learner_id
            AND p.district_id=e.district_id AND p.superseded_by_id IS NULL AND p.eligibility_entered_by IS NOT NULL
            AND NULLIF(trim(p.eligibility_primary_category), '') IS NOT NULL
            AND p.eligibility_decided_at = (e.occurred_at AT TIME ZONE 'UTC')::date))`;
    const source = isCanonical ? current : legacy;
    const groups = rows(await tx.execute(sql`WITH records AS (${source}) SELECT status, count(*) AS n FROM records GROUP BY status`));
    const recent = rows(await tx.execute(sql`WITH records AS (${source}) SELECT * FROM records ORDER BY updated_at DESC, id LIMIT 200`));
    const evidence = isCanonical ? rows(await tx.execute(sql`WITH evidence AS (${legacy})
      SELECT id, learner_id, status, referral_reason, submitted_at, updated_at FROM evidence ORDER BY updated_at DESC, id LIMIT 200`)) : [];
    return {
      counts: Object.fromEntries(groups.map(g => [g.status, Number(g.n)])),
      evaluations: recent.map(r => ({ id: r.id, learnerId: r.learner_id, tenantId: r.tenant_id, status: r.status,
        referralReason: r.referral_reason, decisionEligible: r.decision_eligible, submittedAt: iso(r.submitted_at),
        decidedAt: iso(r.decided_at), createdAt: iso(r.created_at), updatedAt: iso(r.updated_at), source: r.source })),
      ...(isCanonical ? { countBasis: "canonical_evaluation_events", assessmentEvidence: evidence.map(r => ({
        id: r.id, learnerId: r.learner_id, status: r.status,
        referralReason: r.referral_reason, submittedAt: iso(r.submitted_at), updatedAt: iso(r.updated_at) })) } : {}),
    };
  }, snapshot);
}
