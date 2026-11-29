/** Read-only IEP projections for Family API callers that have already checked access. */
import { and, desc, eq, gte, inArray, isNotNull, isNull, lt, lte, notInArray, or, sql } from "drizzle-orm";
import { loadEffectiveIepVersion } from "./iep-effective-version.js";
import { withTenantContext, type TenantTransaction } from "./tenant-context.js";
import type { Database } from "./index.js";
import {
  spedAccommodations,
  spedAssistiveTechnology,
  spedGoalObservations,
  spedGoals,
  spedIepPlans,
  spedIepVersions,
  spedProgressReports,
  spedServiceDeliveries,
  spedServicePrescriptions,
} from "./schema/index.js";

export type FamilyIepView = "goals" | "profile" | "documents" | "report" | "report-with-profile";

type ReportEntry = { goalId: string; status: string; narrative: string };

export function readCanonicalFamilyIep(db: Database, tenantId: string, learnerId: string, view: FamilyIepView) {
  return withTenantContext(db, tenantId, (tx) => readFamilyProjection(tx, tenantId, learnerId, view));
}

async function readFamilyProjection(tx: TenantTransaction, tenantId: string, learnerId: string, view: FamilyIepView) {
  const active = await loadEffectiveIepVersion(tx, { tenantId, learnerId });
  const version =
    active.status === "in_force" &&
    active.version?.activatedAt &&
    ["active", "superseded"].includes(active.version.state)
      ? active.version
      : null;
  const released = and(
    eq(spedProgressReports.tenantId, tenantId),
    eq(spedProgressReports.learnerId, learnerId),
    isNotNull(spedProgressReports.releasedAt),
  );
  const reportVersion = and(
    eq(spedIepVersions.id, spedProgressReports.versionId),
    eq(spedIepVersions.planId, spedProgressReports.planId),
    eq(spedIepVersions.tenantId, tenantId),
    eq(spedIepVersions.learnerId, learnerId),
  );
  const newest = [
    desc(spedProgressReports.reportingPeriodEnd),
    desc(spedProgressReports.releasedAt),
    spedProgressReports.id,
  ];
  const wantReport = view === "report" || view === "report-with-profile";
  const [latest] =
    wantReport || version
      ? await tx
          .select({
            id: spedProgressReports.id,
            versionId: spedProgressReports.versionId,
            planId: spedProgressReports.planId,
            goals: spedProgressReports.goals,
            label: spedProgressReports.reportingPeriodLabel,
            releasedAt: spedProgressReports.releasedAt,
            starts: spedProgressReports.reportingPeriodStart,
            ends: spedProgressReports.reportingPeriodEnd,
          })
          .from(spedProgressReports)
          .innerJoin(spedIepVersions, reportVersion)
          .where(
            and(released, !wantReport && version ? eq(spedProgressReports.versionId, version.id) : undefined),
          )
          .orderBy(...newest)
          .limit(1)
      : [];
  const goalRows = (planId: string, versionId: string) =>
    tx
      .select({
        id: spedGoals.id,
        learnerId: spedGoals.learnerId,
        iepProfileId: spedGoals.versionId,
        goalText: spedGoals.statement,
        domain: spedGoals.domain,
        baseline: spedGoals.baselineStatement,
        targetCriteria: spedGoals.targetStatement,
        sourceTable: spedGoals.sourceTable,
        sourceId: spedGoals.sourceId,
        createdAt: spedGoals.createdAt,
        updatedAt: spedGoals.updatedAt,
      })
      .from(spedGoals)
      .where(
        and(
          eq(spedGoals.tenantId, tenantId),
          eq(spedGoals.learnerId, learnerId),
          eq(spedGoals.planId, planId),
          eq(spedGoals.versionId, versionId),
        ),
      )
      .orderBy(desc(spedGoals.createdAt), spedGoals.id);
  const current = version ? await goalRows(version.planId, version.id) : [];
  const releasedByGoal = new Map<string, ReportEntry>();
  if (latest && latest.versionId === version?.id)
    for (const entry of latest.goals as ReportEntry[]) releasedByGoal.set(entry.goalId, entry);
  const goals = current.map((g) => ({
    ...g,
    currentProgress: null,
    status: "active",
    progressStatus: releasedByGoal.get(g.id)?.status ?? null,
    narrative: releasedByGoal.get(g.id)?.narrative ?? null,
  }));
  let profile = null;
  if ((view === "profile" || view === "report-with-profile") && version) {
    const [supports, devices] = await Promise.all([
      tx
        .select({ name: spedAccommodations.name, description: spedAccommodations.description })
        .from(spedAccommodations)
        .where(
          and(
            eq(spedAccommodations.tenantId, tenantId),
            eq(spedAccommodations.learnerId, learnerId),
            eq(spedAccommodations.planId, version.planId),
            eq(spedAccommodations.versionId, version.id),
          ),
        ),
      tx
        .select({ device: spedAssistiveTechnology.device, purpose: spedAssistiveTechnology.purpose })
        .from(spedAssistiveTechnology)
        .where(
          and(
            eq(spedAssistiveTechnology.tenantId, tenantId),
            eq(spedAssistiveTechnology.learnerId, learnerId),
            eq(spedAssistiveTechnology.planId, version.planId),
            eq(spedAssistiveTechnology.versionId, version.id),
          ),
        ),
    ]);
    const accommodations = supports.map((item) => item.description || item.name);
    profile = {
      id: version.id,
      learnerId,
      source: "canonical",
      lifecycleState: "finalised",
      goals,
      accommodations,
      acceptedAccommodations: accommodations,
      assistiveTechnology: devices,
      reviewDate: active.plan?.annualReviewDue ?? null,
      updatedAt: version.updatedAt,
    };
  }
  const releasedGoals =
    wantReport && latest && latest.versionId !== version?.id ? await goalRows(latest.planId, latest.versionId) : current;
  const byId = new Map(releasedGoals.map((g) => [g.id, g]));
  const report =
    wantReport && latest
      ? {
          id: latest.id,
          generatedAt: latest.releasedAt,
          period: { start: latest.starts, end: latest.ends, label: latest.label },
          goals: (latest.goals as ReportEntry[]).map((entry) => {
            const goal = byId.get(entry.goalId);
            return {
              goalId: entry.goalId,
              goalText: goal?.goalText ?? null,
              domain: goal?.domain ?? null,
              baseline: goal?.baseline ?? null,
              target: goal?.targetCriteria ?? null,
              status: entry.status,
              evidence: entry.narrative,
              currentMastery: null,
              progressPercent: null,
            };
          }),
        }
      : null;
  const documentRows =
    view === "documents"
      ? await tx
          .select({
            id: spedProgressReports.id,
            label: spedProgressReports.reportingPeriodLabel,
            releasedAt: spedProgressReports.releasedAt,
          })
          .from(spedProgressReports)
          .innerJoin(spedIepVersions, reportVersion)
          .where(released)
          .orderBy(...newest)
      : [];
  const documents = documentRows.map((r) => ({
    id: r.id,
    learnerId,
    fileName: r.label,
    status: "released",
    uploadedAt: r.releasedAt,
    fileUrl: `/api/iep-canonical/progress-reports/${r.id}/download`,
  }));
  const goalProgressReleasedAt = latest && latest.versionId === version?.id ? latest.releasedAt : null;
  return { goals, profile, report, documents, goalProgressReleasedAt };
}

interface FamilyIepReportPeriod {
  startsAt: Date;
  dueAt: Date;
  /** Inclusive civil dates in the family's reporting time zone. */
  periodStart: string;
  periodEnd: string;
}

/** The closed-period subscription bundle presents canonical goal text,
 * observation counts and service minutes. Only a released school report
 * supplies a goal's progress status. No diagnostics or provider notes leave
 * the projection. */
export async function readCanonicalFamilyIepPeriod(
  db: Database,
  tenantId: string,
  learnerId: string,
  { startsAt, dueAt, periodStart, periodEnd }: FamilyIepReportPeriod,
) {
  return withTenantContext(db, tenantId, async (tx) => {
    // Find the latest version that had started on each plan at period close.
    // Keep the end-date check outside this selection: an expired successor
    // must not restore its predecessor, but cannot hide another in-force plan.
    const latestByPlan = tx
      .selectDistinctOn([spedIepVersions.planId], {
        id: spedIepVersions.id,
        planId: spedIepVersions.planId,
        districtId: spedIepVersions.districtId,
        schoolId: spedIepVersions.schoolId,
        effectiveEnd: spedIepVersions.effectiveEnd,
        activatedAt: spedIepVersions.activatedAt,
        versionNumber: spedIepVersions.versionNumber,
      })
      .from(spedIepVersions)
      .innerJoin(spedIepPlans, and(
        eq(spedIepPlans.id, spedIepVersions.planId),
        eq(spedIepPlans.tenantId, spedIepVersions.tenantId),
        eq(spedIepPlans.learnerId, spedIepVersions.learnerId),
        eq(spedIepPlans.districtId, spedIepVersions.districtId),
        eq(spedIepPlans.schoolId, spedIepVersions.schoolId),
      ))
      .where(and(
        eq(spedIepVersions.tenantId, tenantId), eq(spedIepVersions.learnerId, learnerId),
        notInArray(spedIepPlans.lifecycleState, ["archived", "superseded"]),
        inArray(spedIepVersions.state, ["active", "superseded"]),
        lt(spedIepVersions.activatedAt, dueAt),
        or(isNull(spedIepVersions.effectiveStart), lte(spedIepVersions.effectiveStart, periodEnd)),
      ))
      .orderBy(spedIepVersions.planId, desc(spedIepVersions.activatedAt), desc(spedIepVersions.versionNumber), spedIepVersions.id)
      .as("period_versions");
    const [version] = await tx.select().from(latestByPlan)
      .where(or(isNull(latestByPlan.effectiveEnd), gte(latestByPlan.effectiveEnd, periodEnd)))
      .orderBy(desc(latestByPlan.activatedAt), desc(latestByPlan.versionNumber), latestByPlan.id).limit(1);

    // Delivery is tied to the prescription in effect on its service date. It
    // can legitimately span multiple versions when an amendment starts mid-period.
    const [services] = await tx.select({
      minutes: sql<number>`coalesce(sum(${spedServiceDeliveries.deliveredMinutes}), 0)`.mapWith(Number),
      latest: sql<Date | null>`max(${spedServiceDeliveries.createdAt})`.mapWith(spedServiceDeliveries.createdAt),
    }).from(spedServiceDeliveries)
      .innerJoin(spedServicePrescriptions, and(
        eq(spedServicePrescriptions.id, spedServiceDeliveries.servicePrescriptionId),
        eq(spedServicePrescriptions.tenantId, spedServiceDeliveries.tenantId),
        eq(spedServicePrescriptions.learnerId, spedServiceDeliveries.learnerId),
        eq(spedServicePrescriptions.districtId, spedServiceDeliveries.districtId),
        eq(spedServicePrescriptions.schoolId, spedServiceDeliveries.schoolId),
        eq(spedServicePrescriptions.versionId, spedServiceDeliveries.versionId),
        eq(spedServicePrescriptions.planId, spedServiceDeliveries.planId),
      ))
      .where(and(
        eq(spedServiceDeliveries.tenantId, tenantId), eq(spedServiceDeliveries.learnerId, learnerId),
        isNull(spedServiceDeliveries.supersededById),
        inArray(spedServiceDeliveries.outcome, ["delivered", "partial"]),
        gte(spedServiceDeliveries.scheduledFor, startsAt), lt(spedServiceDeliveries.scheduledFor, dueAt),
      ));
    const delivery = { deliveredServiceMinutes: services?.minutes ?? 0, serviceSourceAsOf: services?.latest ?? null };
    if (!version) return { ...delivery, goalRows: [], noteRows: [], reportReleasedAt: null };

    const { planId, districtId, schoolId, id: versionId } = version;
    const goalRows = await tx.select({
      id: spedGoals.id,
      domain: spedGoals.domain,
      goalText: spedGoals.statement,
      baseline: spedGoals.baselineStatement,
      targetCriteria: spedGoals.targetStatement,
      updatedAt: spedGoals.updatedAt,
    }).from(spedGoals).where(and(
      eq(spedGoals.tenantId, tenantId), eq(spedGoals.learnerId, learnerId),
      eq(spedGoals.planId, planId), eq(spedGoals.versionId, versionId),
      eq(spedGoals.districtId, districtId), eq(spedGoals.schoolId, schoolId),
      lt(spedGoals.createdAt, dueAt),
    )).orderBy(spedGoals.createdAt, spedGoals.id);
    if (goalRows.length === 0) return { ...delivery, goalRows: [], noteRows: [], reportReleasedAt: null };

    const goalIds = goalRows.map((goal) => goal.id);
    const [noteRows, [report]] = await Promise.all([
      tx.select({ goalId: spedGoalObservations.goalId, createdAt: spedGoalObservations.observedAt })
        .from(spedGoalObservations).where(and(
          eq(spedGoalObservations.tenantId, tenantId), eq(spedGoalObservations.learnerId, learnerId),
          eq(spedGoalObservations.planId, planId), eq(spedGoalObservations.versionId, versionId),
          eq(spedGoalObservations.districtId, districtId), eq(spedGoalObservations.schoolId, schoolId),
          inArray(spedGoalObservations.goalId, goalIds),
          isNull(spedGoalObservations.excludedAt), isNull(spedGoalObservations.supersededById),
          gte(spedGoalObservations.observedAt, startsAt), lt(spedGoalObservations.observedAt, dueAt),
        )),
      tx.select({ goals: spedProgressReports.goals, releasedAt: spedProgressReports.releasedAt })
        .from(spedProgressReports).where(and(
          eq(spedProgressReports.tenantId, tenantId), eq(spedProgressReports.learnerId, learnerId),
          eq(spedProgressReports.planId, planId), eq(spedProgressReports.versionId, versionId),
          eq(spedProgressReports.districtId, districtId), eq(spedProgressReports.schoolId, schoolId),
          gte(spedProgressReports.reportingPeriodEnd, periodStart),
          lte(spedProgressReports.reportingPeriodEnd, periodEnd),
          isNotNull(spedProgressReports.releasedAt), isNull(spedProgressReports.supersededById),
        )).orderBy(desc(spedProgressReports.reportingPeriodEnd), desc(spedProgressReports.releasedAt), spedProgressReports.id)
        .limit(1),
    ]);
    const statusByGoal = new Map(((report?.goals ?? []) as ReportEntry[]).map((goal) => [goal.goalId, goal.status]));
    return {
      ...delivery,
      reportReleasedAt: report?.releasedAt ?? null,
      goalRows: goalRows.map((goal) => ({ ...goal, currentProgress: null, status: statusByGoal.get(goal.id) ?? null })),
      noteRows,
    };
  });
}
