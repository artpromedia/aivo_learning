/**
 * Cross-cutting read-model routes. Each projection selects ONLY the columns
 * its audience should see — the family overview in particular never
 * SELECTs a meeting's `notes`/`decisions` (team-internal) or a task's
 * internal payload, and every goal-progress figure is worded
 * (`domain/read-models.ts#wordedProgressStatus`), never a bare number.
 */
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, lt, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  learners,
  spedAccommodations,
  spedConsents,
  spedGoalObservations,
  spedGoals,
  spedIdeaEvents,
  spedIepPlans,
  spedIepVersions,
  spedImplementationResponsibilities,
  spedMeasurementPlans,
  spedMeetings,
  spedNotices,
  spedNoticeFamilyReceipts,
  isTenantContextId,
  withTenantContext,
  spedProgressReports,
  spedProgressSnapshots,
  spedRecommendationDecisions,
  spedRecommendations,
  spedServiceDeliveries,
  spedServicePrescriptions,
  spedSignatures,
  spedTasks,
  spedTeamMemberships,
  loadEffectiveIepVersion,
  type Database,
} from "@aivo/db";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import {
  requireDistrictScope,
  requireDurableSchoolScope,
  requireGuardianOnLearner,
  requireSchoolCaseloadScope,
  requireStaffOnLearner,
} from "../lib/authz.js";
import { loadPlanReportSchedule } from "../lib/report-schedule.js";
import { reportPeriodsNeedingAction } from "../domain/progress/report-schedule.js";
import { emitIepAudit } from "../lib/audit.js";
import { evaluateTimeline } from "../domain/compliance/timeline.js";
import { FEDERAL_BASELINE_PACK } from "../domain/compliance/packs/federal-baseline.js";
import { cadencePeriodDays, suppressSmallCohort, wordedProgressStatus, type CohortCount } from "../domain/read-models.js";
import { resolveActiveTimelineRules } from "../lib/active-compliance.js";
import { assembleVersionContent } from "../lib/version-content.js";
import { listOwnPlanConsents } from "../lib/consent-binding.js";
import { familyReleasedNoticeWhere } from "../lib/family-release.js";
import { loadFamilyGoalProgress } from "../lib/goal-progress-view.js";
import { LIVE_RESPONSIBILITY_STATES } from "../lib/implementation.js";
import { toIdeaEvent } from "./idea-events.js";
import {
  getIepCaseloadActionsSchema,
  getIepDistrictSummarySchema,
  getIepEvidenceReadinessSchema,
  getIepFamilyOverviewSchema,
  getIepLearnerImplementationSchema,
  getIepProviderServicesSchema,
  getIepRecommendationPipelineSchema,
  getIepSchoolCaseloadSchema,
  getIepSchoolQueuesSchema,
  getIepStaffCaseloadSchema,
} from "./schemas.js";
import { iepRouteLog } from "../lib/route-log.js";

/**
 * Batch-resolve learner display names for a set of learnerIds, ALWAYS
 * additionally scoped to `tenantId` — the row set itself was already
 * authorized (staff caseload, school-scoped roster, or a single
 * guardian-authorized learner) before this runs, so name resolution never
 * opens a second, unscoped identity lookup. A learnerId with no matching row
 * (deleted / data-integrity gap) resolves to `null`, never a fabricated
 * placeholder — callers surface that as `learnerName: null`.
 */
async function resolveLearnerNames(db: Database, tenantId: string, learnerIds: string[]): Promise<Map<string, string>> {
  const ids = [...new Set(learnerIds)];
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ id: learners.id, name: learners.name })
    .from(learners)
    .where(and(inArray(learners.id, ids), eq(learners.tenantId, tenantId)));
  return new Map(rows.map((r) => [r.id, r.name]));
}

/**
 * Per-goal evidence-gap count for one version: a goal counts as a GAP when it
 * has no active team-approved measurement plan, OR its non-excluded
 * observation count is below the plan's own `minimumObservations` — the same
 * per-goal rule `getIepEvidenceReadiness` applies, reduced to a bare count
 * for the school-caseload roster row.
 */
async function evidenceGapCountForVersion(db: Database, versionId: string): Promise<number> {
  const goals = await db
    .select({ id: spedGoals.id, measurementPlanId: spedGoals.measurementPlanId })
    .from(spedGoals)
    .where(eq(spedGoals.versionId, versionId));
  if (goals.length === 0) return 0;

  const mpIds = [...new Set(goals.map((g) => g.measurementPlanId).filter((id): id is string => !!id))];
  const mps = mpIds.length > 0 ? await db.select().from(spedMeasurementPlans).where(inArray(spedMeasurementPlans.id, mpIds)) : [];
  const mpById = new Map(mps.map((mp) => [mp.id, mp]));

  let gaps = 0;
  for (const goal of goals) {
    const mp = goal.measurementPlanId ? mpById.get(goal.measurementPlanId) : undefined;
    if (!mp) {
      gaps += 1;
      continue;
    }
    const [row] = await db
      .select({ count: sql<number>`COUNT(*)` })
      .from(spedGoalObservations)
      .where(
        and(
          eq(spedGoalObservations.goalId, goal.id),
          eq(spedGoalObservations.measurementPlanId, mp.id),
          eq(spedGoalObservations.measurementPlanVersion, mp.planVersion),
          isNull(spedGoalObservations.excludedAt),
        ),
      );
    if (Number(row?.count ?? 0) < mp.minimumObservations) gaps += 1;
  }
  return gaps;
}

export function registerReadModelRoutes(app: FastifyInstance, db: Database): void {
  app.get(
    "/api/iep/staff/me/caseload",
    { schema: getIepStaffCaseloadSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      if (!claims.tenantId || !claims.sub) return reply.status(403).send({ error: "Forbidden" });

      const memberships = await db
        .select()
        .from(spedTeamMemberships)
        .where(and(eq(spedTeamMemberships.tenantId, claims.tenantId), eq(spedTeamMemberships.personId, claims.sub), eq(spedTeamMemberships.role, "case_manager"), eq(spedTeamMemberships.state, "active")));

      const now = new Date().toISOString();
      const rows = await Promise.all(
        memberships.map(async (m) => {
          const [plan] = await db.select().from(spedIepPlans).where(eq(spedIepPlans.id, m.planId));
          if (!plan) return null;
          const events = await db.select().from(spedIdeaEvents).where(eq(spedIdeaEvents.learnerId, plan.learnerId));
          const timeline = evaluateTimeline(
            FEDERAL_BASELINE_PACK.timelineRules as never,
            events.map((e) => ({ ...e, occurredAt: e.occurredAt.toISOString() })) as never,
            now,
          );
          const nextDeadline = timeline.open[0] ?? null;
          const [openTaskCount] = await db
            .select({ count: sql<number>`COUNT(*)` })
            .from(spedTasks)
            .where(and(eq(spedTasks.learnerId, plan.learnerId), eq(spedTasks.state, "open")));
          const [latestReport] = await db
            .select({ id: spedProgressReports.id, releasedAt: spedProgressReports.releasedAt })
            .from(spedProgressReports)
            .where(eq(spedProgressReports.planId, plan.id))
            .orderBy(desc(spedProgressReports.reportingPeriodStart))
            .limit(1);
          return {
            learnerId: plan.learnerId,
            planId: plan.id,
            lifecycleState: plan.lifecycleState,
            nextDeadline,
            openTaskCount: Number(openTaskCount?.count ?? 0),
            latestReportStatus: latestReport ? (latestReport.releasedAt ? "released" : "drafted") : "none",
          };
        }),
      );
      const liveRows = rows.filter((r): r is NonNullable<typeof r> => r !== null);
      const namesByLearner = await resolveLearnerNames(db, claims.tenantId, liveRows.map((r) => r.learnerId));
      return reply.send(liveRows.map((r) => ({ ...r, learnerName: namesByLearner.get(r.learnerId) ?? null })));
    },
  );

  app.get(
    "/api/iep/learners/:learnerId/implementation",
    { schema: getIepLearnerImplementationSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const access = await requireStaffOnLearner(db, claims, learnerId, "iep_implementation_read", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      // The version in force (shared selector), tenant-scoped. Before: the
      // newest plan CREATED with no tenant filter, so a second draft plan
      // head blanked this view, and duties included superseded rows.
      if (!access.learner) return reply.status(403).send({ error: "Forbidden" });
      const tenantId = access.learner.tenantId;
      const selection = await loadEffectiveIepVersion(db, { tenantId, learnerId });
      const inForceId = selection.version?.id ?? (selection.status === "scheduled_only" ? selection.scheduled?.version.id : undefined);
      if (!inForceId) return reply.send({ responsibilities: [], goals: [], accommodations: [], planStatus: selection.status, version: null, scheduledVersion: null });
      const dutyVersionIds = [inForceId, ...(selection.scheduled && selection.scheduled.version.id !== inForceId ? [selection.scheduled.version.id] : [])];

      const [responsibilities, goals, accommodations] = await Promise.all([
        db
          .select({ id: spedImplementationResponsibilities.id, versionId: spedImplementationResponsibilities.versionId, subjectKind: spedImplementationResponsibilities.subjectKind, subjectId: spedImplementationResponsibilities.subjectId, subjectSummary: spedImplementationResponsibilities.subjectSummary, classContext: spedImplementationResponsibilities.classContext, state: spedImplementationResponsibilities.state, effectiveStart: spedImplementationResponsibilities.effectiveStart, acknowledgedAt: spedImplementationResponsibilities.acknowledgedAt })
          .from(spedImplementationResponsibilities)
          .where(
            and(
              eq(spedImplementationResponsibilities.tenantId, tenantId),
              inArray(spedImplementationResponsibilities.versionId, dutyVersionIds),
              eq(spedImplementationResponsibilities.personId, claims.sub),
              inArray(spedImplementationResponsibilities.state, [...LIVE_RESPONSIBILITY_STATES]),
            ),
          ),
        db.select({ id: spedGoals.id, statement: spedGoals.statement, domain: spedGoals.domain }).from(spedGoals).where(and(eq(spedGoals.tenantId, tenantId), eq(spedGoals.versionId, inForceId))),
        db.select({ id: spedAccommodations.id, name: spedAccommodations.name, description: spedAccommodations.description, contexts: spedAccommodations.contexts }).from(spedAccommodations).where(and(eq(spedAccommodations.tenantId, tenantId), eq(spedAccommodations.versionId, inForceId))),
      ]);

      if (access.reason === "granted_support_access") {
        await emitIepAudit({ db, request: req, eventType: "IEP_DRILLDOWN_READ", tenantId: claims.tenantId ?? null, learnerId, details: { route: "getIepLearnerImplementation" } });
      }
      return reply.send({
        responsibilities,
        goals,
        accommodations,
        planStatus: selection.status,
        version: selection.version ? { id: selection.version.id, versionNumber: selection.version.versionNumber, effectiveStart: selection.version.effectiveStart } : null,
        scheduledVersion: selection.scheduled ? { id: selection.scheduled.version.id, versionNumber: selection.scheduled.version.versionNumber, effectiveStart: selection.scheduled.version.effectiveStart } : null,
      });
    },
  );

  app.get(
    "/api/iep/providers/me/services",
    { schema: getIepProviderServicesSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { week } = req.query as { week?: string };
      if (!claims.tenantId || !claims.sub) return reply.status(403).send({ error: "Forbidden" });

      const weekStart = week ? new Date(week) : new Date();
      if (!week) {
        weekStart.setUTCHours(0, 0, 0, 0);
        weekStart.setUTCDate(weekStart.getUTCDate() - (weekStart.getUTCDay() + 6) % 7);
      }
      const weekEnd = new Date(weekStart.getTime() + 7 * 24 * 3600 * 1000);

      const [prescriptions, sessions, makeupOwed] = await Promise.all([
        db.select().from(spedServicePrescriptions).where(and(eq(spedServicePrescriptions.tenantId, claims.tenantId), eq(spedServicePrescriptions.providerId, claims.sub))),
        db
          .select()
          .from(spedServiceDeliveries)
          .where(and(eq(spedServiceDeliveries.tenantId, claims.tenantId), eq(spedServiceDeliveries.providerId, claims.sub), gte(spedServiceDeliveries.scheduledFor, weekStart), lt(spedServiceDeliveries.scheduledFor, weekEnd))),
        db
          .select()
          .from(spedServiceDeliveries)
          .where(and(eq(spedServiceDeliveries.tenantId, claims.tenantId), eq(spedServiceDeliveries.providerId, claims.sub), eq(spedServiceDeliveries.makeupRequired, true), isNull(spedServiceDeliveries.makeupOfDeliveryId),
            sql`(${spedServiceDeliveries.deliveredMinutes} + coalesce((
              select sum(m.delivered_minutes) from sped_service_deliveries m
              where m.tenant_id = ${spedServiceDeliveries.tenantId}
                and m.service_prescription_id = ${spedServiceDeliveries.servicePrescriptionId}
                and m.makeup_of_delivery_id = ${spedServiceDeliveries.id}
            ), 0)) < (
              select p.session_minutes from sped_service_prescriptions p where p.id = ${spedServiceDeliveries.servicePrescriptionId}
            )`)),
      ]);

      // Current service lines only: prescriptions of each learner's version
      // in force, plus a replacement activated for a later start (flagged).
      // Before: every prescription the provider was ever named on, so a
      // superseded V1 service kept showing beside its revised V2 line.
      // Sessions and the makeup ledger are delivery records and stay whole.
      const allowedVersionIds = new Map<string, "in_force" | "scheduled">();
      for (const learnerId of new Set(prescriptions.map((p) => p.learnerId))) {
        const selection = await loadEffectiveIepVersion(db, { tenantId: claims.tenantId, learnerId });
        const inForce = selection.status === "in_force" ? selection.version?.id : undefined;
        if (inForce) allowedVersionIds.set(inForce, "in_force");
        if (selection.scheduled && selection.scheduled.version.id !== inForce) allowedVersionIds.set(selection.scheduled.version.id, "scheduled");
      }
      const currentPrescriptions = prescriptions
        .filter((p) => allowedVersionIds.has(p.versionId))
        .map((p) => ({ ...p, appliesFromScheduledVersion: allowedVersionIds.get(p.versionId) === "scheduled" }));

      return reply.send({ prescriptions: currentPrescriptions, sessions, makeupLedger: makeupOwed });
    },
  );

  app.get(
    "/api/iep/family/:learnerId/overview",
    { schema: getIepFamilyOverviewSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const access = await requireGuardianOnLearner(db, claims, learnerId, { supportReason: supportReasonFrom(req) });
      if (!access.allow || !access.learner) return reply.status(403).send({ error: "Forbidden" });

      // The version the family is shown is the one IN FORCE today, chosen by
      // the shared selector every family and staff reader uses
      // (`@aivo/db` selectEffectiveIepVersion): a newer draft plan head never
      // blanks it out, an activated replacement with a later start date is
      // reported as `scheduled` while the prior version stays in force, and
      // archived plans never govern. Tenant-scoped.
      const selection = await loadEffectiveIepVersion(db, { tenantId: access.learner.tenantId, learnerId });
      const plan = selection.plan ?? selection.newestPlan;
      const shownVersion = selection.version;
      const versionSummary = shownVersion
        ? { id: shownVersion.id, versionNumber: shownVersion.versionNumber, effectiveStart: shownVersion.effectiveStart, effectiveEnd: shownVersion.effectiveEnd }
        : null;
      const goalsWithProgress = shownVersion
        ? await loadFamilyGoalProgress(db, { tenantId: access.learner.tenantId, versionId: shownVersion.id, noDataWording: "no progress data has been recorded yet" })
        : [];

      // Plan-level items the family is deliberately asked to act on (pending
      // consents, meetings) can belong to the plan in force OR to a newer
      // plan head under review — both are listed, never only one.
      const contextPlans = plan ? [plan, ...(selection.newestPlan && selection.newestPlan.id !== plan.id ? [selection.newestPlan] : [])] : [];
      const [consentsPending, notices, meetings] = await Promise.all([
        // The learner's OWN pending consents (C07): tenant + learner + plan
        // scoped and re-resolved, never `plan_id` alone — a legacy row of
        // another learner is not this family's decision to see or make.
        Promise.all(contextPlans.map((p) => listOwnPlanConsents(db, p))).then((lists) =>
          lists.flat().filter((c) => c.state === "pending").map((c) => ({ id: c.id, kind: c.kind, requestedAt: c.requestedAt })),
        ),
        // Released notices only (lib/family-release.ts): the release filter
        // is in the WHERE clause, so drafts can neither appear nor push an
        // issued notice out of the limit.
        db
          .select({ id: spedNotices.id, noticeType: spedNotices.noticeType, deliveryState: spedNotices.deliveryState, issuedAt: spedNotices.issuedAt })
          .from(spedNotices)
          .where(familyReleasedNoticeWhere(access.learner.tenantId, learnerId))
          .orderBy(desc(spedNotices.issuedAt))
          .limit(10),
        // Deliberately EXCLUDES `notes`/`decisions`/`unresolvedIssues` — team-internal fields.
        db
          .select({ id: spedMeetings.id, meetingType: spedMeetings.meetingType, status: spedMeetings.status, agreedTime: spedMeetings.agreedTime, purpose: spedMeetings.purpose })
          .from(spedMeetings)
          .where(and(eq(spedMeetings.tenantId, access.learner.tenantId), inArray(spedMeetings.planId, contextPlans.map((p) => p.id))))
          .orderBy(desc(spedMeetings.createdAt))
          .limit(10),
      ]);

      // A school may release safeguards or a notice before creating a plan.
      if (!plan && !notices.length) return reply.status(404).send({ error: "Not found" });
      const guardian = access.relationships.includes("guardian") && isTenantContextId(claims.sub);
      const eligibleNoticeIds = notices.filter((n) => n.noticeType === "procedural_safeguards" || n.noticeType === "prior_written_notice").map((n) => n.id);
      const receipts = guardian && eligibleNoticeIds.length
        ? await withTenantContext(db, access.learner.tenantId, (tx) => tx.select({
          noticeId: spedNoticeFamilyReceipts.noticeId, at: spedNoticeFamilyReceipts.acknowledgedAt,
        }).from(spedNoticeFamilyReceipts).where(and(
          eq(spedNoticeFamilyReceipts.tenantId, access.learner!.tenantId), eq(spedNoticeFamilyReceipts.recipientId, claims.sub),
          inArray(spedNoticeFamilyReceipts.noticeId, eligibleNoticeIds),
        )), { userId: claims.sub })
        : [];
      const received = new Map(receipts.map((r) => [r.noticeId, r.at]));
      const namesByLearner = await resolveLearnerNames(db, access.learner.tenantId, [learnerId]);

      await emitIepAudit({ db, request: req, eventType: "IEP_DRILLDOWN_READ", tenantId: claims.tenantId ?? null, learnerId, resourceId: plan?.id ?? null, details: { route: "getIepFamilyOverview" } });
      return reply.send({
        learnerId,
        learnerName: namesByLearner.get(learnerId) ?? null,
        version: versionSummary,
        hasSchoolPlan: Boolean(plan),
        // Additive: why `version` is what it is, and the replacement already
        // agreed for a later date (shown as upcoming, never as current).
        planStatus: selection.status,
        scheduledVersion: selection.scheduled
          ? { id: selection.scheduled.version.id, versionNumber: selection.scheduled.version.versionNumber, effectiveStart: selection.scheduled.version.effectiveStart, effectiveEnd: selection.scheduled.version.effectiveEnd }
          : null,
        goals: goalsWithProgress,
        consentsPending,
        notices: notices.map((n) => ({ ...n, canAcknowledgeReceipt: guardian && eligibleNoticeIds.includes(n.id),
          acknowledgedByMeAt: received.get(n.id) ?? null })),
        meetings,
      });
    },
  );

  app.get(
    "/api/iep/district/:districtId/summary",
    { schema: getIepDistrictSummarySchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { districtId } = req.params as { districtId: string };
      const access = requireDistrictScope(claims, districtId);
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const tenantId = claims.tenantId ?? "";

      const lifecycleRows = await db
        .select({ lifecycleState: spedIepPlans.lifecycleState, count: sql<number>`COUNT(*)` })
        .from(spedIepPlans)
        .where(and(eq(spedIepPlans.tenantId, tenantId), eq(spedIepPlans.districtId, districtId)))
        .groupBy(spedIepPlans.lifecycleState);
      const byLifecycle: Record<string, ReturnType<typeof suppressSmallCohort>> = {};
      for (const row of lifecycleRows) byLifecycle[row.lifecycleState] = suppressSmallCohort(Number(row.count));

      const [overdueRow] = await db
        .select({ count: sql<number>`COUNT(*)` })
        .from(spedIepPlans)
        .where(and(eq(spedIepPlans.tenantId, tenantId), eq(spedIepPlans.districtId, districtId), lt(spedIepPlans.annualReviewDue, new Date().toISOString().slice(0, 10))));

      // Additive (district dashboard WS-E): reviews coming due inside 30
      // days — same cohort-suppression rule as every other aggregate here.
      const todayKey = new Date().toISOString().slice(0, 10);
      const in30Key = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
      const [dueSoonRow] = await db
        .select({ count: sql<number>`COUNT(*)` })
        .from(spedIepPlans)
        .where(
          and(
            eq(spedIepPlans.tenantId, tenantId),
            eq(spedIepPlans.districtId, districtId),
            gte(spedIepPlans.annualReviewDue, todayKey),
            lte(spedIepPlans.annualReviewDue, in30Key),
          ),
        );

      const [unsignedRow] = await db
        .select({ count: sql<number>`COUNT(DISTINCT ${spedIepVersions.id})` })
        .from(spedIepVersions)
        .leftJoin(spedSignatures, and(eq(spedSignatures.versionId, spedIepVersions.id), eq(spedSignatures.validity, "valid")))
        .where(and(eq(spedIepVersions.tenantId, tenantId), eq(spedIepVersions.districtId, districtId), eq(spedIepVersions.state, "active"), isNull(spedSignatures.id)));

      const [consentPendingRow] = await db
        .select({ count: sql<number>`COUNT(*)` })
        .from(spedConsents)
        .where(and(eq(spedConsents.tenantId, tenantId), eq(spedConsents.districtId, districtId), eq(spedConsents.state, "pending")));

      await emitIepAudit({ db, request: req, eventType: "IEP_READ_MODEL_ACCESSED", tenantId, details: { route: "getIepDistrictSummary", districtId } });
      return reply.send({
        districtId,
        byLifecycle,
        overdueAnnualReviews: suppressSmallCohort(Number(overdueRow?.count ?? 0)),
        reviewsDueIn30Days: suppressSmallCohort(Number(dueSoonRow?.count ?? 0)),
        unsignedActiveVersions: suppressSmallCohort(Number(unsignedRow?.count ?? 0)),
        consentsPending: suppressSmallCohort(Number(consentPendingRow?.count ?? 0)),
      });
    },
  );

  /**
   * Per-goal + per-requirement evidence readiness for a learner's ACTIVE
   * version. Every count comes from a real row scan (observations,
   * exclusions, unlinked-evidence backlog) — a goal with no active
   * measurement plan reports `measurementPlan: null` and an EvidenceState of
   * "missing", never a fabricated zero pretending to be a real count.
   * "Per-requirement" here means the measurement plan's own two
   * requirements (observation-count vs `minimumObservations`, and
   * freshness vs cadence) — federal-baseline required-SECTION findings
   * already have their own authoritative evaluator at the activation gate
   * (`domain/compliance/evaluate.ts` `evaluateRequiredSections`, wired in
   * `routes/versions.ts`); this route does not re-implement that logic a
   * second time.
   */
  app.get(
    "/api/iep/learners/:learnerId/evidence-readiness",
    { schema: getIepEvidenceReadinessSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const access = await requireStaffOnLearner(db, claims, learnerId, "iep_evidence_readiness_read", { supportReason: supportReasonFrom(req) });
      if (!access.allow || !access.learner) return reply.status(403).send({ error: "Forbidden" });

      // Readiness is measured on the version IN FORCE (shared selector), not
      // on whichever plan head was created last: a second draft plan head
      // used to report "no active version" for a learner being served.
      const selection = await loadEffectiveIepVersion(db, { tenantId: access.learner.tenantId, learnerId });
      const plan = selection.plan ?? selection.newestPlan;
      if (!plan) return reply.status(404).send({ error: "Not found" });
      const inForceVersionId = selection.version?.id ?? null;

      // Source-document ledger state is deliberately NOT fabricated: this
      // service has no `sped_source_documents`-shaped table (evidence
      // ingestion/extraction is a separate pipeline this service only
      // CONSUMES via `lib/evidence-ingestion.ts`) — reported honestly as
      // unavailable rather than invented.
      const sourceDocuments = {
        state: "missing" as const,
        count: null as number | null,
        unavailableReason: "iep-svc has no source-document ledger table; document upload/extraction state is owned by the evidence-ingestion pipeline outside this service's schema",
      };

      if (!inForceVersionId) {
        return reply.send({
          learnerId,
          planId: plan.id,
          versionId: null,
          goals: [],
          unlinkedEvidence: { count: null, unavailableReason: "plan has no active version yet" },
          evidenceSnapshot: null,
          sourceDocuments,
        });
      }

      const [content, version, unlinkedRow] = await Promise.all([
        assembleVersionContent(db, inForceVersionId),
        db
          .select({ id: spedIepVersions.id, evidenceSnapshotId: spedIepVersions.evidenceSnapshotId, evidenceSnapshotHash: spedIepVersions.evidenceSnapshotHash })
          .from(spedIepVersions)
          .where(eq(spedIepVersions.id, inForceVersionId)),
        db
          .select({ count: sql<number>`COUNT(*)` })
          .from(spedGoalObservations)
          .where(and(eq(spedGoalObservations.tenantId, access.learner.tenantId), eq(spedGoalObservations.learnerId, learnerId), isNull(spedGoalObservations.goalId))),
      ]);

      const measurementPlansById = new Map((content.measurementPlans as { id: string }[]).map((mp) => [mp.id, mp as typeof spedMeasurementPlans.$inferSelect]));
      const now = Date.now();

      const goals = await Promise.all(
        (content.goals as (typeof spedGoals.$inferSelect)[]).map(async (goal) => {
          const mp = goal.measurementPlanId ? measurementPlansById.get(goal.measurementPlanId) : undefined;
          if (!mp) {
            return {
              goalId: goal.id,
              statement: goal.statement,
              measurementPlan: null,
              observations: { state: "missing" as const, count: null, minimumRequired: null, reason: "no active team-approved measurement plan for this goal" },
              freshness: { state: "missing" as const, latestObservedAt: null, reason: "no active measurement plan for this goal" },
              excluded: { count: 0 },
            };
          }
          const obsRows = await db
            .select()
            .from(spedGoalObservations)
            .where(
              and(
                eq(spedGoalObservations.goalId, goal.id),
                eq(spedGoalObservations.measurementPlanId, mp.id),
                eq(spedGoalObservations.measurementPlanVersion, mp.planVersion),
              ),
            );
          const included = obsRows.filter((o) => !o.excludedAt);
          const excluded = obsRows.filter((o) => o.excludedAt);
          const minimum = mp.minimumObservations;
          const observationsState = included.length >= minimum ? "ok" : "missing";
          const latestObservedAt = included.length ? included.map((o) => o.observedAt.toISOString()).sort().slice(-1)[0]! : null;
          const periodDays = cadencePeriodDays(mp.cadencePeriod as "daily" | "weekly" | "biweekly" | "monthly" | "quarterly");

          let freshness: { state: "ok" | "missing" | "stale"; latestObservedAt: string | null; reason?: string };
          if (!latestObservedAt) {
            freshness = { state: "missing", latestObservedAt: null, reason: "no observations recorded yet" };
          } else {
            const ageDays = (now - Date.parse(latestObservedAt)) / (24 * 3600 * 1000);
            freshness =
              ageDays > periodDays * 2
                ? { state: "stale", latestObservedAt, reason: `latest observation is ${Math.round(ageDays)} day(s) old against a ${periodDays}-day cadence` }
                : { state: "ok", latestObservedAt };
          }

          return {
            goalId: goal.id,
            statement: goal.statement,
            measurementPlan: { id: mp.id, minimumObservations: minimum, cadence: { period: mp.cadencePeriod, perPeriod: mp.cadencePerPeriod } },
            observations: {
              state: observationsState,
              count: included.length,
              minimumRequired: minimum,
              reason: observationsState === "missing" ? `${included.length} of ${minimum} required observations recorded` : undefined,
            },
            freshness,
            excluded: { count: excluded.length },
          };
        }),
      );

      if (access.reason === "granted_support_access") {
        await emitIepAudit({ db, request: req, eventType: "IEP_EVIDENCE_READINESS_READ", tenantId: access.learner.tenantId, learnerId, resourceId: plan.id, details: { route: "getIepEvidenceReadiness" } });
      }
      return reply.send({
        learnerId,
        planId: plan.id,
        versionId: inForceVersionId,
        goals,
        unlinkedEvidence: { count: Number(unlinkedRow[0]?.count ?? 0) },
        evidenceSnapshot: version[0]?.evidenceSnapshotId ? { id: version[0].evidenceSnapshotId, hash: version[0].evidenceSnapshotHash } : null,
        sourceDocuments,
      });
    },
  );

  /**
   * School workspace queues (SPED_LEAD/SCHOOL_ADMIN with a DURABLE assignment
   * on this campus; DISTRICT_ADMIN for own-tenant schools). Every queue is either
   * a real count computed from `sped_*` rows scoped to `schoolId`, or an
   * explicit `unavailableReason` when this service's schema genuinely
   * cannot answer the question scoped to one school — never a fabricated
   * number. `overdue-deadlines` evaluates the pure timeline engine per
   * learner in the school under the tenant's active compliance-pack rule
   * set (`lib/active-compliance.ts`).
   */
  app.get(
    "/api/iep/schools/:schoolId/sped/queues",
    { schema: getIepSchoolQueuesSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { schoolId } = req.params as { schoolId: string };
      // Red-team P0-04: aggregate queue COUNTS are still school-scoped data
      // — a SPED_LEAD/SCHOOL_ADMIN must hold a live school_admin_assignments
      // row for THIS campus (same-tenant wrong-campus URL edits are denied),
      // and a DISTRICT_ADMIN may only read schools inside their own tenant.
      const access = await requireDurableSchoolScope(db, claims, schoolId, { sensitivity: "aggregate" });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const tenantId = claims.tenantId ?? "";

      const now = new Date();
      const weekEnd = new Date(now.getTime() + 7 * 24 * 3600 * 1000);

      const [meetingsRow, missingConsentsRow, unlinkedRow, unsignedRow, planRows] = await Promise.all([
        db
          .select({ count: sql<number>`COUNT(*)` })
          .from(spedMeetings)
          .where(
            and(
              eq(spedMeetings.tenantId, tenantId),
              eq(spedMeetings.schoolId, schoolId),
              inArray(spedMeetings.status, ["proposed", "scheduled"]),
              gte(spedMeetings.agreedTime, now),
              lte(spedMeetings.agreedTime, weekEnd),
            ),
          ),
        db
          .select({ count: sql<number>`COUNT(*)` })
          .from(spedConsents)
          .where(and(eq(spedConsents.tenantId, tenantId), eq(spedConsents.schoolId, schoolId), eq(spedConsents.state, "pending"))),
        db
          .select({ count: sql<number>`COUNT(*)` })
          .from(spedGoalObservations)
          .where(and(eq(spedGoalObservations.tenantId, tenantId), eq(spedGoalObservations.schoolId, schoolId), isNull(spedGoalObservations.goalId))),
        db
          .select({ count: sql<number>`COUNT(DISTINCT ${spedIepVersions.id})` })
          .from(spedIepVersions)
          .leftJoin(spedSignatures, and(eq(spedSignatures.versionId, spedIepVersions.id), eq(spedSignatures.validity, "valid")))
          .where(and(eq(spedIepVersions.tenantId, tenantId), eq(spedIepVersions.schoolId, schoolId), eq(spedIepVersions.state, "active"), isNull(spedSignatures.id))),
        db.select({ learnerId: spedIepPlans.learnerId }).from(spedIepPlans).where(and(eq(spedIepPlans.tenantId, tenantId), eq(spedIepPlans.schoolId, schoolId))),
      ]);

      const learnerIds = [...new Set(planRows.map((p) => p.learnerId))];
      let overdueDeadlines = 0;
      if (learnerIds.length > 0) {
        const [events, rules] = await Promise.all([
          db.select().from(spedIdeaEvents).where(and(eq(spedIdeaEvents.tenantId, tenantId), inArray(spedIdeaEvents.learnerId, learnerIds))),
          resolveActiveTimelineRules(db, tenantId, { log: iepRouteLog.logger as never }),
        ]);
        const byLearner = new Map<string, typeof events>();
        for (const e of events) {
          const arr = byLearner.get(e.learnerId) ?? [];
          arr.push(e);
          byLearner.set(e.learnerId, arr);
        }
        const nowIso = now.toISOString();
        for (const learnerId of learnerIds) {
          const evaluation = evaluateTimeline(rules, (byLearner.get(learnerId) ?? []).map(toIdeaEvent), nowIso);
          overdueDeadlines += evaluation.open.filter((d) => d.overdue).length;
        }
      }

      // Progress reports owed: per-plan schedules from the approved cadence
      // and the school's reporting calendar (lib/report-schedule.ts), counted
      // over this school's plans in force. A plan whose calendar is not
      // configured has an UNKNOWN schedule — it is reported as such, never
      // folded into the count as "nothing due".
      const plansInForce = await db
        .select()
        .from(spedIepPlans)
        .where(and(eq(spedIepPlans.tenantId, tenantId), eq(spedIepPlans.schoolId, schoolId), isNotNull(spedIepPlans.activeVersionId)));
      let reportPeriodsDue = 0;
      let plansWithoutCalendar = 0;
      for (const p of plansInForce) {
        const schedule = await loadPlanReportSchedule(db, p, now.toISOString());
        if (schedule.status === "ok") reportPeriodsDue += reportPeriodsNeedingAction(schedule.periods).length;
        else if (schedule.reason === "calendar_not_configured") plansWithoutCalendar += 1;
      }
      const progressReportsDue: { key: string; count: number | null; unavailableReason?: string; unknownCount?: number } =
        plansInForce.length > 0 && plansWithoutCalendar === plansInForce.length
          ? { key: "progress-reports-due", count: null, unavailableReason: "no reporting calendar (school_calendars terms) is configured for this school's learners — the due schedule cannot be computed" }
          : { key: "progress-reports-due", count: reportPeriodsDue, ...(plansWithoutCalendar > 0 ? { unknownCount: plansWithoutCalendar, unavailableReason: `${plansWithoutCalendar} plan(s) have no reporting calendar and are not included in this count` } : {}) };

      const queues: { key: string; count: number | null; unavailableReason?: string; unknownCount?: number }[] = [
        { key: "meetings-this-week", count: Number(meetingsRow[0]?.count ?? 0) },
        { key: "overdue-deadlines", count: overdueDeadlines },
        { key: "missing-consents", count: Number(missingConsentsRow[0]?.count ?? 0) },
        { key: "unsigned-versions", count: Number(unsignedRow[0]?.count ?? 0) },
        progressReportsDue,
        { key: "unlinked-evidence", count: Number(unlinkedRow[0]?.count ?? 0) },
        {
          key: "transfers-pending",
          count: null,
          unavailableReason: "sped_migration_runs is tenant/district-scoped only (no school_id column) — cannot be scoped to one school",
        },
      ];

      await emitIepAudit({ db, request: req, eventType: "IEP_SCHOOL_QUEUES_READ", tenantId, details: { route: "getIepSchoolSpedQueues", schoolId } });
      return reply.send(queues);
    },
  );

  /**
   * School-wide SPED caseload enumeration — every learner at the school with
   * an IEP plan, one row each, closing the gap the school-workspace UI
   * documents explicitly: `/api/iep/staff/me/caseload` is the SIGNED-IN
   * case manager's own list only, never a whole-school roster.
   *
   * Authz is `requireSchoolCaseloadScope` (`lib/authz.ts`) — the IDENTIFIED
   * sensitivity of the same durable resolver the queues route uses: a
   * roster of learner NAMES is materially more sensitive than queue counts,
   * so SPED_LEAD/SCHOOL_ADMIN must hold a verified `school_admin_assignments`
   * row for `schoolId`, and DISTRICT_ADMIN/PLATFORM_ADMIN must supply an
   * explicit `x-support-reason` — audited below as `IEP_DRILLDOWN_READ`
   * exactly like every other admin drilldown in this service, while an
   * ordinary school-scoped staff read is audited as `IEP_SCHOOL_CASELOAD_READ`
   * and needs no support reason.
   *
   * Open-item counts and the evidence-gap count reuse the SAME rules the
   * per-learner read models already apply (`getIepStaffCaseloadActions`'s
   * missing-signature logic, the timeline engine's `overdue` flag,
   * `getIepEvidenceReadiness`'s per-goal minimum-observations rule) —
   * nothing here invents a new definition of "open" or "gap".
   */
  app.get(
    "/api/iep/schools/:schoolId/sped/caseload",
    { schema: getIepSchoolCaseloadSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { schoolId } = req.params as { schoolId: string };
      const { limit: limitRaw, offset: offsetRaw } = req.query as { limit?: string; offset?: string };
      const limit = Math.min(Math.max(Number.parseInt(limitRaw ?? "50", 10) || 50, 1), 200);
      const offset = Math.max(Number.parseInt(offsetRaw ?? "0", 10) || 0, 0);

      const access = await requireSchoolCaseloadScope(db, claims, schoolId, { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const tenantId = claims.tenantId ?? "";
      const isDrilldown = access.reason === "granted_support_access";

      const whereClause = and(eq(spedIepPlans.tenantId, tenantId), eq(spedIepPlans.schoolId, schoolId));
      const [totalRow] = await db.select({ count: sql<number>`COUNT(*)` }).from(spedIepPlans).where(whereClause);
      const total = Number(totalRow?.count ?? 0);

      const plans = await db.select().from(spedIepPlans).where(whereClause).orderBy(asc(spedIepPlans.learnerId)).limit(limit).offset(offset);

      if (plans.length === 0) {
        await emitIepAudit({
          db,
          request: req,
          eventType: isDrilldown ? "IEP_DRILLDOWN_READ" : "IEP_SCHOOL_CASELOAD_READ",
          tenantId,
          details: { route: "getIepSchoolSpedCaseload", schoolId, limit, offset, rowCount: 0, total },
        });
        return reply.send({ schoolId, rows: [], limit, offset, total });
      }

      const learnerIds = plans.map((p) => p.learnerId);
      const planIds = plans.map((p) => p.id);
      const activeVersionIds = plans.map((p) => p.activeVersionId).filter((id): id is string => !!id);
      const nowIso = new Date().toISOString();

      const [
        namesByLearner,
        caseManagerRows,
        pendingConsentRows,
        requiredSignerRows,
        validSignatureRows,
        activeVersionRows,
        rules,
        ideaEvents,
        evidenceGapEntries,
      ] = await Promise.all([
        resolveLearnerNames(db, tenantId, learnerIds),
        db
          .select({ planId: spedTeamMemberships.planId, personId: spedTeamMemberships.personId, createdAt: spedTeamMemberships.createdAt })
          .from(spedTeamMemberships)
          .where(and(inArray(spedTeamMemberships.planId, planIds), eq(spedTeamMemberships.role, "case_manager"), eq(spedTeamMemberships.state, "active"))),
        db
          .select({ planId: spedConsents.planId, count: sql<number>`COUNT(*)` })
          .from(spedConsents)
          .where(and(inArray(spedConsents.planId, planIds), eq(spedConsents.state, "pending")))
          .groupBy(spedConsents.planId),
        db
          .select({ planId: spedTeamMemberships.planId, personId: spedTeamMemberships.personId })
          .from(spedTeamMemberships)
          .where(and(inArray(spedTeamMemberships.planId, planIds), eq(spedTeamMemberships.signatureRequired, true), eq(spedTeamMemberships.state, "active"))),
        activeVersionIds.length > 0
          ? db
              .select({ versionId: spedSignatures.versionId, signerPersonId: spedSignatures.signerPersonId })
              .from(spedSignatures)
              .where(and(inArray(spedSignatures.versionId, activeVersionIds), eq(spedSignatures.validity, "valid")))
          : Promise.resolve([]),
        activeVersionIds.length > 0
          ? db
              .select({ id: spedIepVersions.id, effectiveStart: spedIepVersions.effectiveStart, effectiveEnd: spedIepVersions.effectiveEnd })
              .from(spedIepVersions)
              .where(inArray(spedIepVersions.id, activeVersionIds))
          : Promise.resolve([]),
        resolveActiveTimelineRules(db, tenantId, { log: iepRouteLog.logger as never }),
        db.select().from(spedIdeaEvents).where(and(eq(spedIdeaEvents.tenantId, tenantId), inArray(spedIdeaEvents.learnerId, learnerIds))),
        Promise.all(plans.map(async (plan) => [plan.id, plan.activeVersionId ? await evidenceGapCountForVersion(db, plan.activeVersionId) : 0] as const)),
      ]);

      const caseManagerByPlan = new Map<string, string>();
      for (const row of [...caseManagerRows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
        if (!caseManagerByPlan.has(row.planId)) caseManagerByPlan.set(row.planId, row.personId);
      }
      const pendingByPlan = new Map(pendingConsentRows.map((r) => [r.planId as string, Number(r.count)]));
      const requiredByPlan = new Map<string, Set<string>>();
      for (const row of requiredSignerRows) {
        const set = requiredByPlan.get(row.planId) ?? new Set<string>();
        set.add(row.personId);
        requiredByPlan.set(row.planId, set);
      }
      const signedByVersion = new Map<string, Set<string>>();
      for (const row of validSignatureRows) {
        const set = signedByVersion.get(row.versionId) ?? new Set<string>();
        set.add(row.signerPersonId);
        signedByVersion.set(row.versionId, set);
      }
      const versionById = new Map(activeVersionRows.map((v) => [v.id, v]));
      const eventsByLearner = new Map<string, typeof ideaEvents>();
      for (const e of ideaEvents) {
        const arr = eventsByLearner.get(e.learnerId) ?? [];
        arr.push(e);
        eventsByLearner.set(e.learnerId, arr);
      }
      const evidenceGapByPlan = new Map(evidenceGapEntries);

      const rows = plans.map((plan) => {
        const caseManagerPersonId = caseManagerByPlan.get(plan.id) ?? null;
        const requiredIds = requiredByPlan.get(plan.id) ?? new Set<string>();
        const signedIds = plan.activeVersionId ? signedByVersion.get(plan.activeVersionId) ?? new Set<string>() : new Set<string>();
        const unsignedRequiredSignatures = [...requiredIds].filter((id) => !signedIds.has(id)).length;
        const evaluation = evaluateTimeline(rules, (eventsByLearner.get(plan.learnerId) ?? []).map(toIdeaEvent), nowIso);
        const activeVersion = plan.activeVersionId ? versionById.get(plan.activeVersionId) : undefined;

        return {
          learnerId: plan.learnerId,
          learnerName: namesByLearner.get(plan.learnerId) ?? null,
          planId: plan.id,
          caseManager: caseManagerPersonId ? { personId: caseManagerPersonId } : null,
          caseManagerUnavailableReason: caseManagerPersonId ? null : "no active case_manager membership on this plan",
          lifecycleState: plan.lifecycleState,
          activeVersion: activeVersion
            ? { id: activeVersion.id, effectiveStart: activeVersion.effectiveStart, effectiveEnd: activeVersion.effectiveEnd }
            : null,
          openItems: {
            pendingConsents: pendingByPlan.get(plan.id) ?? 0,
            unsignedRequiredSignatures,
            overdueDeadlines: evaluation.open.filter((d) => d.overdue).length,
          },
          evidenceGapCount: evidenceGapByPlan.get(plan.id) ?? 0,
        };
      });

      await emitIepAudit({
        db,
        request: req,
        eventType: isDrilldown ? "IEP_DRILLDOWN_READ" : "IEP_SCHOOL_CASELOAD_READ",
        tenantId,
        details: { route: "getIepSchoolSpedCaseload", schoolId, limit, offset, rowCount: rows.length, total },
      });
      return reply.send({ schoolId, rows, limit, offset, total });
    },
  );

  /**
   * Case-manager next-action list: derived from the SAME caseload
   * (`sped_team_memberships`, role `case_manager`, state `active`) the
   * existing `/api/iep/staff/me/caseload` route uses, but flattened into
   * per-learner actionable items — open timeline deadlines, pending
   * consents, missing required signatures on the active version, and open
   * recommendation decisions awaiting the team.
   */
  app.get(
    "/api/iep/staff/me/caseload-actions",
    { schema: getIepCaseloadActionsSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      if (!claims.tenantId || !claims.sub) return reply.status(403).send({ error: "Forbidden" });

      const memberships = await db
        .select()
        .from(spedTeamMemberships)
        .where(and(eq(spedTeamMemberships.tenantId, claims.tenantId), eq(spedTeamMemberships.personId, claims.sub), eq(spedTeamMemberships.role, "case_manager"), eq(spedTeamMemberships.state, "active")));

      const rules = await resolveActiveTimelineRules(db, claims.tenantId, { log: iepRouteLog.logger as never });
      const nowIso = new Date().toISOString();

      interface CaseloadAction {
        learnerId: string;
        planId: string;
        kind: "deadline" | "consent" | "signature" | "decision";
        description: string;
        dueAt: string | null;
        severity: "blocking" | "required" | "advisory";
      }
      const actions: CaseloadAction[] = [];

      for (const membership of memberships) {
        const [plan] = await db.select().from(spedIepPlans).where(eq(spedIepPlans.id, membership.planId));
        if (!plan) continue;

        const events = await db.select().from(spedIdeaEvents).where(and(eq(spedIdeaEvents.tenantId, claims.tenantId), eq(spedIdeaEvents.learnerId, plan.learnerId)));
        const evaluation = evaluateTimeline(rules, events.map(toIdeaEvent), nowIso);
        for (const deadline of evaluation.open) {
          actions.push({
            learnerId: plan.learnerId,
            planId: plan.id,
            kind: "deadline",
            description: deadline.description,
            dueAt: deadline.dueDate,
            severity: deadline.severity,
          });
        }

        const pendingConsents = (await listOwnPlanConsents(db, plan)).filter((c) => c.state === "pending");
        for (const consent of pendingConsents) {
          actions.push({
            learnerId: plan.learnerId,
            planId: plan.id,
            kind: "consent",
            description: `"${consent.kind}" consent has been pending since ${consent.requestedAt.toISOString().slice(0, 10)}`,
            dueAt: null,
            severity: "blocking",
          });
        }

        if (plan.activeVersionId) {
          const [requiredMemberships, validSignatures] = await Promise.all([
            db.select().from(spedTeamMemberships).where(and(eq(spedTeamMemberships.planId, plan.id), eq(spedTeamMemberships.state, "active"), eq(spedTeamMemberships.signatureRequired, true))),
            db.select({ signerPersonId: spedSignatures.signerPersonId }).from(spedSignatures).where(and(eq(spedSignatures.versionId, plan.activeVersionId), eq(spedSignatures.validity, "valid"))),
          ]);
          const signedPersonIds = new Set(validSignatures.map((s) => s.signerPersonId));
          const missingCount = requiredMemberships.filter((m) => !signedPersonIds.has(m.personId)).length;
          if (missingCount > 0) {
            actions.push({
              learnerId: plan.learnerId,
              planId: plan.id,
              kind: "signature",
              description: `${missingCount} required signature(s) outstanding on the active version`,
              dueAt: null,
              severity: "required",
            });
          }
        }

        const openRecommendations = await db
          .select()
          .from(spedRecommendations)
          .where(and(eq(spedRecommendations.planId, plan.id), eq(spedRecommendations.state, "open")));
        for (const rec of openRecommendations) {
          actions.push({
            learnerId: plan.learnerId,
            planId: plan.id,
            kind: "decision",
            description: `Recommendation "${rec.title}" is awaiting a team decision`,
            dueAt: rec.expiresAt ? rec.expiresAt.toISOString() : null,
            severity: rec.materiality === "material" ? "required" : "advisory",
          });
        }
      }

      actions.sort((a, b) => (a.dueAt ?? "9999") .localeCompare(b.dueAt ?? "9999"));
      const namesByLearner = await resolveLearnerNames(db, claims.tenantId, actions.map((a) => a.learnerId));
      await emitIepAudit({ db, request: req, eventType: "IEP_CASELOAD_ACTIONS_READ", tenantId: claims.tenantId, details: { route: "getIepStaffCaseloadActions", count: actions.length } });
      return reply.send(actions.map((a) => ({ ...a, learnerName: namesByLearner.get(a.learnerId) ?? null })));
    },
  );

  /**
   * District recommendation-pipeline aggregate: counts by (state,
   * materiality) plus decision-latency percentiles (hours from
   * recommendation creation to team decision) over DECIDED recommendations.
   * Small cohorts are suppressed exactly like `getIepDistrictSummary` above
   * — a percentile computed over fewer than 10 decisions is exactly as
   * re-identifying as a bare count, so the same threshold nulls it out.
   */
  app.get(
    "/api/iep/district/:districtId/sped/recommendation-pipeline",
    { schema: getIepRecommendationPipelineSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { districtId } = req.params as { districtId: string };
      const access = requireDistrictScope(claims, districtId);
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const tenantId = claims.tenantId ?? "";

      const stateRows = await db
        .select({ state: spedRecommendations.state, materiality: spedRecommendations.materiality, count: sql<number>`COUNT(*)` })
        .from(spedRecommendations)
        .where(and(eq(spedRecommendations.tenantId, tenantId), eq(spedRecommendations.districtId, districtId)))
        .groupBy(spedRecommendations.state, spedRecommendations.materiality);
      const byStateMateriality = stateRows.map((row) => ({
        state: row.state,
        materiality: row.materiality,
        ...suppressSmallCohort(Number(row.count)),
      }));

      const latencyRows = await db
        .select({
          materiality: spedRecommendations.materiality,
          n: sql<number>`COUNT(*)`,
          p50Seconds: sql<number>`percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (${spedRecommendationDecisions.decidedAt} - ${spedRecommendations.createdAt})))`,
          p90Seconds: sql<number>`percentile_cont(0.9) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (${spedRecommendationDecisions.decidedAt} - ${spedRecommendations.createdAt})))`,
        })
        .from(spedRecommendations)
        .innerJoin(spedRecommendationDecisions, eq(spedRecommendationDecisions.recommendationId, spedRecommendations.id))
        .where(and(eq(spedRecommendations.tenantId, tenantId), eq(spedRecommendations.districtId, districtId)))
        .groupBy(spedRecommendations.materiality);

      const decisionLatency = latencyRows.map((row) => {
        const cohort = suppressSmallCohort(Number(row.n));
        const suppressed = cohort.count === null;
        return {
          materiality: row.materiality,
          decidedCount: cohort as CohortCount,
          p50Hours: suppressed || row.p50Seconds == null ? null : Math.round((Number(row.p50Seconds) / 3600) * 10) / 10,
          p90Hours: suppressed || row.p90Seconds == null ? null : Math.round((Number(row.p90Seconds) / 3600) * 10) / 10,
          ...(suppressed ? { unavailableReason: "suppressed_small_cohort" as const } : {}),
        };
      });

      await emitIepAudit({ db, request: req, eventType: "IEP_RECOMMENDATION_PIPELINE_READ", tenantId, details: { route: "getIepDistrictRecommendationPipeline", districtId } });
      return reply.send({ districtId, byStateMateriality, decisionLatency });
    },
  );
}
