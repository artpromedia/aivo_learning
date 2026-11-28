import { and, eq, inArray, sql } from "drizzle-orm";
import {
  iepGoals,
  selectEffectiveIepVersion,
  spedGoals,
  spedIepPlans,
  spedIepVersions,
  withTenantContext,
  type Database,
} from "@aivo/db";
import { isIepCanonicalCutoverEnabled } from "./iep-cutover.js";

interface RosterMember {
  id: string;
  tenantId: string | null;
}
interface CurrentIep {
  tenantId: string;
  planId: string;
  versionId: string;
  annualReviewDue: string | null;
}
interface IepSummary {
  goals: number;
  hasIep: boolean;
  reviewDate: Date | null;
}

function groupBy<T>(rows: readonly T[], key: (row: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const id = key(row);
    const group = groups.get(id);
    if (group) group.push(row);
    else groups.set(id, [row]);
  }
  return groups;
}

/** Resolve each authorized learner's actual tenant once, then select the same
 * in-force version as the individual legal-record reader in bounded queries. */
export async function partitionRosterIep(db: Database, learners: readonly RosterMember[], asOf = new Date()) {
  const canonical = new Map<string, CurrentIep>();
  const legacy: string[] = [];
  for (const [tenantId, members] of groupBy(learners, (member) => member.tenantId ?? "")) {
    if (!tenantId) throw Object.assign(new Error("Learner IEP tenant is unavailable"), { statusCode: 503 });
    const ids = members.map((member) => member.id);
    if (!(await isIepCanonicalCutoverEnabled(tenantId))) {
      legacy.push(...ids);
      continue;
    }
    const [plans, versions] = await withTenantContext(db, tenantId, (tx) =>
      Promise.all([
        tx
          .select({
            id: spedIepPlans.id,
            learnerId: spedIepPlans.learnerId,
            lifecycleState: spedIepPlans.lifecycleState,
            activeVersionId: spedIepPlans.activeVersionId,
            annualReviewDue: spedIepPlans.annualReviewDue,
            createdAt: spedIepPlans.createdAt,
          })
          .from(spedIepPlans)
          .where(and(eq(spedIepPlans.tenantId, tenantId), inArray(spedIepPlans.learnerId, ids))),
        tx
          .select({
            id: spedIepVersions.id,
            learnerId: spedIepVersions.learnerId,
            planId: spedIepVersions.planId,
            versionNumber: spedIepVersions.versionNumber,
            state: spedIepVersions.state,
            contentHash: spedIepVersions.contentHash,
            effectiveStart: spedIepVersions.effectiveStart,
            effectiveEnd: spedIepVersions.effectiveEnd,
            activatedAt: spedIepVersions.activatedAt,
            supersededAt: spedIepVersions.supersededAt,
          })
          .from(spedIepVersions)
          .where(
            and(
              eq(spedIepVersions.tenantId, tenantId),
              inArray(spedIepVersions.learnerId, ids),
              inArray(spedIepVersions.state, ["active", "superseded", "draft"]),
            ),
          ),
      ]),
    );
    const plansByLearner = groupBy(plans, (p) => p.learnerId);
    const versionsByLearner = groupBy(versions, (v) => v.learnerId);
    for (const id of ids) {
      const selection = selectEffectiveIepVersion(
        plansByLearner.get(id) ?? [],
        versionsByLearner.get(id) ?? [],
        asOf,
      );
      if (
        selection.status !== "in_force" ||
        !selection.plan ||
        !selection.version?.activatedAt ||
        !["active", "superseded"].includes(selection.version.state)
      )
        continue;
      canonical.set(id, {
        tenantId,
        planId: selection.plan.id,
        versionId: selection.version.id,
        annualReviewDue: selection.plan.annualReviewDue,
      });
    }
  }
  return { canonical, legacy };
}

export async function rosterIepSummaries(db: Database, learners: readonly RosterMember[], asOf = new Date()) {
  const { canonical, legacy } = await partitionRosterIep(db, learners, asOf);
  const result = new Map<string, IepSummary>();
  if (legacy.length) {
    const rows = await db
      .select({
        learnerId: iepGoals.learnerId,
        goals: sql<number>`count(*)::int`,
        latestUpdate: sql<string | Date | null>`max(${iepGoals.updatedAt})`,
      })
      .from(iepGoals)
      .where(inArray(iepGoals.learnerId, legacy))
      .groupBy(iepGoals.learnerId);
    for (const row of rows) {
      const due = row.latestUpdate ? new Date(row.latestUpdate) : null;
      if (due) due.setFullYear(due.getFullYear() + 1);
      result.set(row.learnerId, { goals: Number(row.goals), hasIep: row.goals > 0, reviewDate: due });
    }
  }
  for (const [tenantId, group] of groupBy([...canonical], ([, plan]) => plan.tenantId)) {
    for (const [id, plan] of group)
      result.set(id, {
        goals: 0,
        hasIep: true,
        reviewDate: plan.annualReviewDue ? new Date(plan.annualReviewDue + "T00:00:00Z") : null,
      });
    const rows = await withTenantContext(db, tenantId, (tx) =>
      tx
        .select({
          learnerId: spedGoals.learnerId,
          planId: spedGoals.planId,
          versionId: spedGoals.versionId,
          goals: sql<number>`count(*)::int`,
        })
        .from(spedGoals)
        .where(
          and(
            eq(spedGoals.tenantId, tenantId),
            inArray(
              spedGoals.versionId,
              group.map(([, plan]) => plan.versionId),
            ),
          ),
        )
        .groupBy(spedGoals.learnerId, spedGoals.planId, spedGoals.versionId),
    );
    for (const row of rows) {
      const current = canonical.get(row.learnerId);
      if (current?.planId === row.planId && current.versionId === row.versionId)
        result.get(row.learnerId)!.goals = row.goals;
    }
  }
  return result;
}
