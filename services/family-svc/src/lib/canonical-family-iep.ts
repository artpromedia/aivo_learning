import { and, desc, eq, isNotNull } from "drizzle-orm";
import {
  learners,
  loadEffectiveIepVersion,
  spedAccommodations,
  spedAssistiveTechnology,
  spedGoals,
  spedIepVersions,
  spedProgressReports,
  withTenantContext,
  type Database,
} from "@aivo/db";
import { runScoped, type AuthUser } from "../auth.js";
import { isIepCanonicalCutoverEnabled } from "./iep-cutover.js";

type FamilyIepView = "goals" | "profile" | "documents" | "report" | "report-with-profile";

type ReportEntry = { goalId: string; status: string; narrative: string };

/** Called after the endpoint has verified the relationship and subscription.
 * Resolve the learner's tenant before deciding which store supplies this read. */
export async function canonicalFamilyIep(
  db: Database,
  claims: AuthUser,
  learnerId: string,
  view: FamilyIepView = "goals",
  authorizeCanonical?: () => Promise<void>,
) {
  const [learner] = await runScoped(db, claims, (tx) =>
    tx.select({ tenantId: learners.tenantId }).from(learners).where(eq(learners.id, learnerId)),
  );
  if (!learner?.tenantId)
    throw Object.assign(new Error("Cannot select this learner's IEP workspace"), { statusCode: 503 });
  const tenantId = learner.tenantId;
  if (!(await isIepCanonicalCutoverEnabled(tenantId))) return null;
  await authorizeCanonical?.();
  return withTenantContext(db, tenantId, async (tx) => {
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
  });
}
