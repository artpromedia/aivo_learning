/**
 * Cross-cutting read-model routes. Each projection selects ONLY the columns
 * its audience should see — the family overview in particular never
 * SELECTs a meeting's `notes`/`decisions` (team-internal) or a task's
 * internal payload, and every goal-progress figure is worded
 * (`domain/read-models.ts#wordedProgressStatus`), never a bare number.
 */
import { and, desc, eq, gte, isNull, lte, lt, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  spedAccommodations,
  spedConsents,
  spedGoals,
  spedIdeaEvents,
  spedIepPlans,
  spedIepVersions,
  spedImplementationResponsibilities,
  spedMeetings,
  spedNotices,
  spedProgressReports,
  spedProgressSnapshots,
  spedServiceDeliveries,
  spedServicePrescriptions,
  spedSignatures,
  spedTasks,
  spedTeamMemberships,
  type Database,
} from "@aivo/db";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireDistrictScope, requireGuardianOnLearner, requireStaffOnLearner } from "../lib/authz.js";
import { emitIepAudit } from "../lib/audit.js";
import { evaluateTimeline } from "../domain/compliance/timeline.js";
import { FEDERAL_BASELINE_PACK } from "../domain/compliance/packs/federal-baseline.js";
import { suppressSmallCohort, wordedProgressStatus } from "../domain/read-models.js";
import {
  getIepDistrictSummarySchema,
  getIepFamilyOverviewSchema,
  getIepLearnerImplementationSchema,
  getIepProviderServicesSchema,
  getIepStaffCaseloadSchema,
} from "./schemas.js";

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
      return reply.send(rows.filter((r): r is NonNullable<typeof r> => r !== null));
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

      const [plan] = await db.select({ id: spedIepPlans.id, activeVersionId: spedIepPlans.activeVersionId }).from(spedIepPlans).where(eq(spedIepPlans.learnerId, learnerId)).orderBy(desc(spedIepPlans.createdAt)).limit(1);
      if (!plan?.activeVersionId) return reply.send({ responsibilities: [], goals: [], accommodations: [] });

      const [responsibilities, goals, accommodations] = await Promise.all([
        db
          .select({ id: spedImplementationResponsibilities.id, subjectKind: spedImplementationResponsibilities.subjectKind, subjectId: spedImplementationResponsibilities.subjectId, subjectSummary: spedImplementationResponsibilities.subjectSummary, classContext: spedImplementationResponsibilities.classContext, acknowledgedAt: spedImplementationResponsibilities.acknowledgedAt })
          .from(spedImplementationResponsibilities)
          .where(and(eq(spedImplementationResponsibilities.versionId, plan.activeVersionId), eq(spedImplementationResponsibilities.personId, claims.sub))),
        db.select({ id: spedGoals.id, statement: spedGoals.statement, domain: spedGoals.domain }).from(spedGoals).where(eq(spedGoals.versionId, plan.activeVersionId)),
        db.select({ id: spedAccommodations.id, name: spedAccommodations.name, description: spedAccommodations.description, contexts: spedAccommodations.contexts }).from(spedAccommodations).where(eq(spedAccommodations.versionId, plan.activeVersionId)),
      ]);

      if (access.reason === "granted_support_access") {
        await emitIepAudit({ db, request: req, eventType: "IEP_DRILLDOWN_READ", tenantId: claims.tenantId ?? null, learnerId, details: { route: "getIepLearnerImplementation" } });
      }
      return reply.send({ responsibilities, goals, accommodations });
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
      const weekEnd = new Date(weekStart.getTime() + 7 * 24 * 3600 * 1000);

      const [prescriptions, sessions, makeupOwed] = await Promise.all([
        db.select().from(spedServicePrescriptions).where(and(eq(spedServicePrescriptions.tenantId, claims.tenantId), eq(spedServicePrescriptions.providerId, claims.sub))),
        db
          .select()
          .from(spedServiceDeliveries)
          .where(and(eq(spedServiceDeliveries.tenantId, claims.tenantId), eq(spedServiceDeliveries.providerId, claims.sub), gte(spedServiceDeliveries.scheduledFor, weekStart), lte(spedServiceDeliveries.scheduledFor, weekEnd))),
        db
          .select()
          .from(spedServiceDeliveries)
          .where(and(eq(spedServiceDeliveries.tenantId, claims.tenantId), eq(spedServiceDeliveries.providerId, claims.sub), eq(spedServiceDeliveries.makeupRequired, true), isNull(spedServiceDeliveries.makeupOfDeliveryId))),
      ]);

      return reply.send({ prescriptions, sessions, makeupLedger: makeupOwed });
    },
  );

  app.get(
    "/api/iep/family/:learnerId/overview",
    { schema: getIepFamilyOverviewSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const access = await requireGuardianOnLearner(db, claims, learnerId, { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const [plan] = await db.select().from(spedIepPlans).where(eq(spedIepPlans.learnerId, learnerId)).orderBy(desc(spedIepPlans.createdAt)).limit(1);
      if (!plan) return reply.status(404).send({ error: "Not found" });

      let versionSummary: { id: string; versionNumber: number; effectiveStart: string | null; effectiveEnd: string | null } | null = null;
      let goalsWithProgress: { id: string; statement: string; domain: string; progress: string }[] = [];
      if (plan.activeVersionId) {
        const [version] = await db.select({ id: spedIepVersions.id, versionNumber: spedIepVersions.versionNumber, effectiveStart: spedIepVersions.effectiveStart, effectiveEnd: spedIepVersions.effectiveEnd }).from(spedIepVersions).where(eq(spedIepVersions.id, plan.activeVersionId));
        versionSummary = version ?? null;
        const goals = await db.select({ id: spedGoals.id, statement: spedGoals.statement, domain: spedGoals.domain }).from(spedGoals).where(eq(spedGoals.versionId, plan.activeVersionId));
        goalsWithProgress = await Promise.all(
          goals.map(async (g) => {
            const [snapshot] = await db.select({ status: spedProgressSnapshots.status }).from(spedProgressSnapshots).where(eq(spedProgressSnapshots.goalId, g.id)).orderBy(desc(spedProgressSnapshots.computedAt)).limit(1);
            return { ...g, progress: snapshot ? wordedProgressStatus(snapshot.status as never) : "no progress data has been recorded yet" };
          }),
        );
      }

      const [consentsPending, notices, meetings] = await Promise.all([
        db.select({ id: spedConsents.id, kind: spedConsents.kind, requestedAt: spedConsents.requestedAt }).from(spedConsents).where(and(eq(spedConsents.planId, plan.id), eq(spedConsents.state, "pending"))),
        db.select({ id: spedNotices.id, noticeType: spedNotices.noticeType, deliveryState: spedNotices.deliveryState, issuedAt: spedNotices.issuedAt }).from(spedNotices).where(eq(spedNotices.learnerId, learnerId)).orderBy(desc(spedNotices.createdAt)).limit(10),
        // Deliberately EXCLUDES `notes`/`decisions`/`unresolvedIssues` — team-internal fields.
        db.select({ id: spedMeetings.id, meetingType: spedMeetings.meetingType, status: spedMeetings.status, agreedTime: spedMeetings.agreedTime, purpose: spedMeetings.purpose }).from(spedMeetings).where(eq(spedMeetings.planId, plan.id)).orderBy(desc(spedMeetings.createdAt)).limit(10),
      ]);

      await emitIepAudit({ db, request: req, eventType: "IEP_DRILLDOWN_READ", tenantId: claims.tenantId ?? null, learnerId, resourceId: plan.id, details: { route: "getIepFamilyOverview" } });
      return reply.send({ version: versionSummary, goals: goalsWithProgress, consentsPending, notices, meetings });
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
        unsignedActiveVersions: suppressSmallCohort(Number(unsignedRow?.count ?? 0)),
        consentsPending: suppressSmallCohort(Number(consentPendingRow?.count ?? 0)),
      });
    },
  );
}
