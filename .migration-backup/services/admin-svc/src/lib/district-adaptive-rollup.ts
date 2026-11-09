/**
 * District/school adaptive read model (ADR 0011 Phase 11).
 *
 * Materializes `district_adaptive_daily` — the ONLY source district and
 * school dashboards read for adaptive posture. Aggregate counts only:
 * no learner names, no notes, no child-level fields.
 *
 * Reconciliation by construction: learner-level facts are computed ONCE
 * per tenant and grouped by school; the district row (school_id NULL) is
 * the sum of the school groups plus learners without a school assignment,
 * over the SAME definition windows. Unavailable metrics stay NULL —
 * rendered "unavailable", never zero.
 */
import { and, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import type { Database } from "@aivo/db";
import {
  RECOMMENDATION_V2_OPEN_STATUSES,
  adaptiveMasteryEvidence,
  districtAdaptiveDaily,
  learnerSkillMastery,
  learners,
  districtLearnerFilter,
  mainBrainFindings,
  profileRecommendationsV2,
} from "@aivo/db";

export const ROLLUP_POLICY_VERSION = "district-adaptive-rollup-v1";
export const EVIDENCE_FRESH_DAYS = 14;

/** Cells with fewer than this many learners are suppressed when served. */
export const SMALL_CELL_THRESHOLD = Number(
  process.env.AIVO_SMALL_CELL_THRESHOLD ?? 10,
);

interface SchoolBucket {
  learnersTotal: number;
  learnersWithEvidence: number;
  evidenceFresh: number;
  evidenceStale: number;
  progressing: number;
  plateau: number;
  sustainedRegression: number;
  accessBarrier: number;
  prerequisiteGap: number;
  independentMastery: number;
  supportedMastery: number;
  recommendationsPending: number;
  recommendationsApplied: number;
  recommendationsFailed: number;
  recommendationsDeclined: number;
  rebaselineRequests: number;
  modelCoverage: number;
}

function emptyBucket(): SchoolBucket {
  return {
    learnersTotal: 0,
    learnersWithEvidence: 0,
    evidenceFresh: 0,
    evidenceStale: 0,
    progressing: 0,
    plateau: 0,
    sustainedRegression: 0,
    accessBarrier: 0,
    prerequisiteGap: 0,
    independentMastery: 0,
    supportedMastery: 0,
    recommendationsPending: 0,
    recommendationsApplied: 0,
    recommendationsFailed: 0,
    recommendationsDeclined: 0,
    rebaselineRequests: 0,
    modelCoverage: 0,
  };
}

const UNASSIGNED = "__unassigned__";

/** Refresh one tenant's rows for `day` (UTC date). */
export async function refreshTenantAdaptiveDaily(
  db: Database,
  tenantId: string,
  now: Date = new Date(),
): Promise<{ schools: number; learners: number }> {
  const day = now.toISOString().slice(0, 10);
  const freshCutoff = new Date(now.getTime() - EVIDENCE_FRESH_DAYS * 86_400_000);

  const learnerRows = await db
    .select({ id: learners.id, schoolId: learners.schoolId })
    .from(learners)
    .where(districtLearnerFilter(tenantId));
  if (learnerRows.length === 0) return { schools: 0, learners: 0 };
  const schoolByLearner = new Map<string, string>(
    learnerRows.map((l) => [l.id, l.schoolId ?? UNASSIGNED]),
  );
  const learnerIds = learnerRows.map((l) => l.id);

  const buckets = new Map<string, SchoolBucket>();
  const bucket = (school: string): SchoolBucket => {
    let b = buckets.get(school);
    if (!b) {
      b = emptyBucket();
      buckets.set(school, b);
    }
    return b;
  };
  for (const l of learnerRows) bucket(schoolByLearner.get(l.id)!).learnersTotal += 1;

  // Evidence recency per learner (same window for school AND district rows).
  const evidenceAgg = await db
    .select({
      learnerId: adaptiveMasteryEvidence.learnerId,
      latest: sql<string>`MAX(${adaptiveMasteryEvidence.createdAt})`,
    })
    .from(adaptiveMasteryEvidence)
    .where(inArray(adaptiveMasteryEvidence.learnerId, learnerIds))
    .groupBy(adaptiveMasteryEvidence.learnerId);
  for (const row of evidenceAgg) {
    const b = bucket(schoolByLearner.get(row.learnerId) ?? UNASSIGNED);
    b.learnersWithEvidence += 1;
    if (new Date(row.latest) >= freshCutoff) b.evidenceFresh += 1;
    else b.evidenceStale += 1;
  }

  // Open findings by type (one count per learner per type).
  const findingAgg = await db
    .select({
      learnerId: mainBrainFindings.learnerId,
      findingType: mainBrainFindings.findingType,
    })
    .from(mainBrainFindings)
    .where(
      and(
        eq(mainBrainFindings.tenantId, tenantId),
        eq(mainBrainFindings.status, "open"),
      ),
    )
    .groupBy(mainBrainFindings.learnerId, mainBrainFindings.findingType);
  for (const row of findingAgg) {
    const b = bucket(schoolByLearner.get(row.learnerId) ?? UNASSIGNED);
    if (row.findingType === "plateau") b.plateau += 1;
    else if (row.findingType === "sustained_regression") b.sustainedRegression += 1;
    else if (row.findingType === "access_barrier") b.accessBarrier += 1;
    else if (row.findingType === "prerequisite_gap") b.prerequisiteGap += 1;
    else if (row.findingType === "mastered_independent") b.progressing += 1;
  }

  // Mastery split + model coverage from the canonical per-skill store.
  const masteryAgg = await db
    .select({
      learnerId: learnerSkillMastery.learnerId,
      independent: sql<number>`COUNT(*) FILTER (WHERE ${learnerSkillMastery.masteredIndependently})`,
      supported: sql<number>`COUNT(*) FILTER (WHERE ${learnerSkillMastery.masteredWithSupport})`,
    })
    .from(learnerSkillMastery)
    .where(inArray(learnerSkillMastery.learnerId, learnerIds))
    .groupBy(learnerSkillMastery.learnerId);
  for (const row of masteryAgg) {
    const b = bucket(schoolByLearner.get(row.learnerId) ?? UNASSIGNED);
    b.modelCoverage += 1;
    if (Number(row.independent) > 0) b.independentMastery += 1;
    if (Number(row.supported) > 0) b.supportedMastery += 1;
  }

  // Recommendation lifecycle counts.
  const recAgg = await db
    .select({
      learnerId: profileRecommendationsV2.learnerId,
      status: profileRecommendationsV2.status,
      type: profileRecommendationsV2.type,
      n: sql<number>`COUNT(*)`,
    })
    .from(profileRecommendationsV2)
    .where(eq(profileRecommendationsV2.tenantId, tenantId))
    .groupBy(
      profileRecommendationsV2.learnerId,
      profileRecommendationsV2.status,
      profileRecommendationsV2.type,
    );
  const openStatuses = new Set<string>(RECOMMENDATION_V2_OPEN_STATUSES);
  for (const row of recAgg) {
    const b = bucket(schoolByLearner.get(row.learnerId) ?? UNASSIGNED);
    const n = Number(row.n);
    if (openStatuses.has(row.status)) b.recommendationsPending += n;
    if (row.status === "APPLIED") b.recommendationsApplied += n;
    if (row.status === "FAILED") b.recommendationsFailed += n;
    if (row.status === "DECLINED") b.recommendationsDeclined += n;
    if (row.type === "rebaseline_request") b.rebaselineRequests += n;
  }

  // District row = sum over every bucket (schools + unassigned): the
  // reconciliation invariant is structural, not coincidental.
  const districtBucket = emptyBucket();
  for (const b of buckets.values()) {
    for (const key of Object.keys(districtBucket) as (keyof SchoolBucket)[]) {
      districtBucket[key] += b[key];
    }
  }

  const upsert = async (schoolId: string | null, b: SchoolBucket) => {
    const values = {
      tenantId,
      schoolId,
      day,
      subjectKey: "all",
      ...b,
      policyVersion: ROLLUP_POLICY_VERSION,
      generatedAt: now,
      sourceWatermark: now,
      freshness: "fresh",
    };
    await db
      .insert(districtAdaptiveDaily)
      .values(values)
      .onConflictDoUpdate({
        target: [
          districtAdaptiveDaily.tenantId,
          districtAdaptiveDaily.schoolId,
          districtAdaptiveDaily.day,
          districtAdaptiveDaily.subjectKey,
        ],
        targetWhere: sql`${districtAdaptiveDaily.schoolId} IS NOT NULL`,
        set: { ...b, generatedAt: now, sourceWatermark: now, freshness: "fresh" },
      })
      .catch(async () => {
        // District rows (schoolId NULL) hit the partial-unique sibling
        // index; fall back to delete+insert which is idempotent per day.
        await db
          .delete(districtAdaptiveDaily)
          .where(
            and(
              eq(districtAdaptiveDaily.tenantId, tenantId),
              schoolId === null
                ? isNull(districtAdaptiveDaily.schoolId)
                : eq(districtAdaptiveDaily.schoolId, schoolId),
              eq(districtAdaptiveDaily.day, day),
              eq(districtAdaptiveDaily.subjectKey, "all"),
            ),
          );
        await db.insert(districtAdaptiveDaily).values(values);
      });
  };

  for (const [school, b] of buckets) {
    if (school === UNASSIGNED) continue;
    await upsert(school, b);
  }
  await upsert(null, districtBucket);
  return { schools: buckets.size, learners: learnerRows.length };
}

/** Refresh every tenant that has adaptive activity. */
export async function refreshDistrictAdaptiveDaily(
  db: Database,
  now: Date = new Date(),
): Promise<{ tenants: number }> {
  const tenantsWithActivity = await db
    .select({ tenantId: mainBrainFindings.tenantId })
    .from(mainBrainFindings)
    .groupBy(mainBrainFindings.tenantId);
  const tenantsWithRecs = await db
    .select({ tenantId: profileRecommendationsV2.tenantId })
    .from(profileRecommendationsV2)
    .groupBy(profileRecommendationsV2.tenantId);
  const tenantIds = new Set<string>([
    ...tenantsWithActivity.map((t) => t.tenantId),
    ...tenantsWithRecs.map((t) => t.tenantId),
  ]);
  for (const tenantId of tenantIds) {
    await refreshTenantAdaptiveDaily(db, tenantId, now);
  }
  return { tenants: tenantIds.size };
}

/**
 * Small-cell suppression for served rows: any count-bearing metric in a
 * cell whose learner population is below the threshold is replaced with
 * null and listed in suppressedCells. Totals stay visible (they are the
 * population, not a sensitive subgroup).
 */
export function suppressSmallCells<
  T extends {
    learnersTotal: number | null;
    suppressedCells?: unknown;
  } & Record<string, unknown>,
>(row: T, threshold: number = SMALL_CELL_THRESHOLD): T {
  const population = row.learnersTotal ?? 0;
  if (population >= threshold) return row;
  const suppressed: string[] = [];
  const out: Record<string, unknown> = { ...row };
  for (const [key, value] of Object.entries(row)) {
    if (key === "learnersTotal" || typeof value !== "number") continue;
    if (
      [
        "id",
        "tenantId",
        "schoolId",
        "day",
        "subjectKey",
        "generatedAt",
        "createdAt",
      ].includes(key)
    ) {
      continue;
    }
    out[key] = null;
    suppressed.push(key);
  }
  out.suppressedCells = suppressed;
  return out as T;
}
