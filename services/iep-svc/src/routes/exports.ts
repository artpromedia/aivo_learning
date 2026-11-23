/**
 * Export routes (wave-3 item 4).
 *
 * Three JSON exports share one canonical per-plan bundle
 * (`buildPlanExportBundle`) — the complete plan export IS that bundle; the
 * transfer packet is that bundle repeated for every plan the learner has
 * ever had; the parent package is a SEPARATE, narrower family projection
 * (`buildParentPackage`) that excludes internal-only fields (audit/
 * migration provenance, signature ip/user-agent hashes, team-internal
 * meeting notes/decisions) and renders progress in plain language
 * (`domain/read-models.ts` `wordedProgressStatus`), mirroring
 * `routes/read-models.ts`'s family-overview convention.
 *
 * Two CSV exports aggregate district-wide (never one row per learner) and
 * carry no clinical notes/free-text fields — permission-gated the same way
 * `routes/read-models.ts`'s district summary is (`requireDistrictScope`).
 *
 * Every export writes an audit event naming the requester + purpose and
 * returns a receipt id in the `x-export-receipt-id` response header.
 *
 * Accessible-PDF export is explicitly OUT of scope for this wave — no route
 * or stub for it exists here.
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  spedAccommodations,
  spedApplySagas,
  spedAssistiveTechnology,
  spedCompliancePacks,
  spedComplianceResults,
  spedExcusals,
  spedGoalObservations,
  spedGoals,
  spedIepPlans,
  spedIepVersions,
  spedMeasurementPlans,
  spedMeetingParticipants,
  spedMeetings,
  spedModifications,
  spedNotices,
  spedPriorWrittenNotices,
  spedProgressSnapshots,
  spedRecommendationDecisions,
  spedRecommendations,
  spedServiceDeliveries,
  spedServicePrescriptions,
  spedSignatures,
  spedSupplementaryAids,
  spedTeamMemberships,
  loadEffectiveIepVersion,
  type Database,
  type SpedIepPlanRow,
} from "@aivo/db";
import { IEP_CONTRACTS_VERSION } from "@aivo/iep-contracts";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireDistrictScope, requireGuardianOnLearner } from "../lib/authz.js";
import { authorizeIepAction } from "../lib/iep-actions.js";
import { emitIepAudit, type IepAuditEventType } from "../lib/audit.js";
import { assembleVersionContent } from "../lib/version-content.js";
import { listOwnPlanConsents } from "../lib/consent-binding.js";
import { familyReleasedNoticeWhere } from "../lib/family-release.js";
import { loadFamilyGoalProgress } from "../lib/goal-progress-view.js";
import {
  exportIepGoalProgressCsvSchema,
  exportIepParentPackageSchema,
  exportIepPlanJsonSchema,
  exportIepServiceDeliveryCsvSchema,
  exportIepTransferPacketSchema,
} from "./schemas.js";

/** Emit the export audit event and stamp the receipt-id header. Callers still `reply.send(...)` themselves. */
async function recordExportReceipt(
  db: Database,
  req: Parameters<typeof emitIepAudit>[0]["request"],
  reply: { header(name: string, value: string): unknown },
  eventType: IepAuditEventType,
  tenantId: string | null,
  learnerId: string | null | undefined,
  resourceId: string | undefined,
  purpose: string,
): Promise<string> {
  const receiptId = crypto.randomUUID();
  reply.header("x-export-receipt-id", receiptId);
  await emitIepAudit({
    db,
    request: req,
    eventType,
    tenantId,
    learnerId: learnerId ?? undefined,
    resourceId,
    resourceType: "sped_export",
    details: { purpose, receiptId },
  });
  return receiptId;
}

/** The complete, contract-shaped export of ONE plan — shared by the plan-json and transfer-packet routes. */
async function buildPlanExportBundle(db: Database, plan: SpedIepPlanRow) {
  const [
    versions,
    goals,
    measurementPlans,
    observations,
    accommodations,
    modifications,
    supplementaryAids,
    assistiveTechnology,
    servicePrescriptions,
    serviceDeliveries,
    meetings,
    notices,
    consents,
    signatures,
    team,
    recommendations,
    complianceResults,
    compliancePack,
  ] = await Promise.all([
    db.select().from(spedIepVersions).where(eq(spedIepVersions.planId, plan.id)).orderBy(desc(spedIepVersions.versionNumber)),
    db.select().from(spedGoals).where(eq(spedGoals.planId, plan.id)),
    db.select().from(spedMeasurementPlans).where(eq(spedMeasurementPlans.planId, plan.id)),
    // Includes EXCLUDED rows — the canonical export never hides an
    // observation, it keeps the excluded_reason/by/at trail visible.
    db.select().from(spedGoalObservations).where(eq(spedGoalObservations.planId, plan.id)),
    db.select().from(spedAccommodations).where(eq(spedAccommodations.planId, plan.id)),
    db.select().from(spedModifications).where(eq(spedModifications.planId, plan.id)),
    db.select().from(spedSupplementaryAids).where(eq(spedSupplementaryAids.planId, plan.id)),
    db.select().from(spedAssistiveTechnology).where(eq(spedAssistiveTechnology.planId, plan.id)),
    db.select().from(spedServicePrescriptions).where(eq(spedServicePrescriptions.planId, plan.id)),
    db.select().from(spedServiceDeliveries).where(eq(spedServiceDeliveries.planId, plan.id)),
    db.select().from(spedMeetings).where(eq(spedMeetings.planId, plan.id)),
    db.select().from(spedNotices).where(eq(spedNotices.planId, plan.id)),
    // The plan's learner's OWN consents (C07), re-resolved — a legacy row of
    // another learner carrying this plan's id never travels in an export.
    listOwnPlanConsents(db, plan),
    db.select().from(spedSignatures).where(eq(spedSignatures.planId, plan.id)),
    db.select().from(spedTeamMemberships).where(eq(spedTeamMemberships.planId, plan.id)),
    db.select().from(spedRecommendations).where(eq(spedRecommendations.planId, plan.id)),
    db.select().from(spedComplianceResults).where(eq(spedComplianceResults.planId, plan.id)),
    plan.compliancePackVersionId
      ? db.select().from(spedCompliancePacks).where(eq(spedCompliancePacks.id, plan.compliancePackVersionId))
      : Promise.resolve([]),
  ]);

  const meetingIds = meetings.map((m) => m.id);
  const [participants, excusals] = meetingIds.length
    ? await Promise.all([
        db.select().from(spedMeetingParticipants).where(inArray(spedMeetingParticipants.meetingId, meetingIds)),
        db.select().from(spedExcusals).where(inArray(spedExcusals.meetingId, meetingIds)),
      ])
    : [[], []];

  const noticeIds = notices.map((n) => n.id);
  const pwns = noticeIds.length
    ? await db.select().from(spedPriorWrittenNotices).where(inArray(spedPriorWrittenNotices.noticeId, noticeIds))
    : [];

  const recommendationIds = recommendations.map((r) => r.id);
  const [decisions, sagas] = recommendationIds.length
    ? await Promise.all([
        db.select().from(spedRecommendationDecisions).where(inArray(spedRecommendationDecisions.recommendationId, recommendationIds)),
        db.select().from(spedApplySagas).where(inArray(spedApplySagas.recommendationId, recommendationIds)),
      ])
    : [[], []];

  const versionContents = await Promise.all(
    versions.map(async (v) => ({ ...v, content: await assembleVersionContent(db, v.id) })),
  );

  return {
    plan,
    compliancePack: compliancePack[0] ?? null,
    versions: versionContents,
    goals,
    measurementPlans,
    observations,
    supports: { accommodations, modifications, supplementaryAids, assistiveTechnology },
    servicesAndDelivery: { prescriptions: servicePrescriptions, deliveries: serviceDeliveries },
    meetings: meetings.map((m) => ({
      ...m,
      participants: participants.filter((p) => p.meetingId === m.id),
      excusals: excusals.filter((e) => e.meetingId === m.id),
    })),
    noticesAndPwn: { notices, priorWrittenNotices: pwns },
    consents,
    // Signature validity + the exact content hash it binds to — never the
    // raw ip/user-agent hashes (`ip_hash`/`user_agent_hash` stay on the row
    // as sha256 digests already; they are kept here since this IS the
    // internal canonical export, unlike the parent-package projection).
    signatures,
    team,
    recommendationsAndDecisions: recommendations.map((r) => ({
      ...r,
      decisions: decisions.filter((d) => d.recommendationId === r.id),
      applySagas: sagas.filter((s) => s.recommendationId === r.id),
    })),
    complianceResults,
  };
}

export function registerExportsRoutes(app: FastifyInstance, db: Database): void {
  app.get(
    "/api/iep/plans/:planId/export/json",
    { schema: exportIepPlanJsonSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { planId } = req.params as { planId: string };
      const [plan] = await db.select().from(spedIepPlans).where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.tenantId, claims.tenantId ?? "")));
      if (!plan) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "export.admin", { learnerId: plan.learnerId, planId: planId, supportReason: supportReasonFrom(req) });
      if (!access) return;

      const bundle = await buildPlanExportBundle(db, plan);
      const receiptId = await recordExportReceipt(db, req, reply, "IEP_EXPORT_PLAN_JSON", plan.tenantId, plan.learnerId, planId, "iep_export_plan_json");

      return reply.send({ contractsVersion: IEP_CONTRACTS_VERSION, exportedAt: new Date().toISOString(), receiptId, ...bundle });
    },
  );

  app.get(
    "/api/iep/learners/:learnerId/export/transfer-packet",
    { schema: exportIepTransferPacketSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const access = await authorizeIepAction(req, reply, db, "export.admin", { learnerId: learnerId, supportReason: supportReasonFrom(req) });
      if (!access) return;

      const plans = await db.select().from(spedIepPlans).where(eq(spedIepPlans.learnerId, learnerId)).orderBy(desc(spedIepPlans.createdAt));
      if (plans.length === 0) return reply.status(404).send({ error: "Not found" });

      const bundles = await Promise.all(plans.map((p) => buildPlanExportBundle(db, p)));
      const receiptId = await recordExportReceipt(db, req, reply, "IEP_EXPORT_TRANSFER_PACKET", plans[0]!.tenantId, learnerId, undefined, "iep_export_transfer_packet");

      return reply.send({
        contractsVersion: IEP_CONTRACTS_VERSION,
        exportedAt: new Date().toISOString(),
        receiptId,
        learnerId,
        planCount: plans.length,
        plans: bundles,
      });
    },
  );

  app.get(
    "/api/iep/learners/:learnerId/export/parent-package",
    { schema: exportIepParentPackageSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const access = await requireGuardianOnLearner(db, claims, learnerId, { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      if (!access.learner) return reply.status(403).send({ error: "Forbidden" });
      const tenantId = access.learner.tenantId;

      // The SAME version the family overview shows (`@aivo/db`
      // selectEffectiveIepVersion). This route used to take the newest plan
      // CREATED, so a second draft plan head produced a download with no
      // effective version, goals or accommodations beside a correct overview.
      const selection = await loadEffectiveIepVersion(db, { tenantId, learnerId });
      const plan = selection.plan ?? selection.newestPlan;
      if (!plan) return reply.status(404).send({ error: "Not found" });
      const inForce = selection.version;

      const activeVersion: { id: string; versionNumber: number; effectiveStart: string | null; effectiveEnd: string | null; contentHash: string } | null = inForce
        ? { id: inForce.id, versionNumber: inForce.versionNumber, effectiveStart: inForce.effectiveStart, effectiveEnd: inForce.effectiveEnd, contentHash: inForce.contentHash }
        : null;
      let goals: Awaited<ReturnType<typeof loadFamilyGoalProgress>> = [];
      let accommodations: { id: string; name: string; description: string; settings: unknown }[] = [];
      let servicePrescriptions: { id: string; serviceType: string; frequencyCount: number; frequencyPeriod: string; sessionMinutes: number }[] = [];
      if (inForce) {
        // Same freshest-evidence progress rule as the overview (lib/goal-progress-view.ts).
        goals = await loadFamilyGoalProgress(db, { tenantId, versionId: inForce.id, noDataWording: "not enough data has been collected yet to say" });
        accommodations = await db
          .select({ id: spedAccommodations.id, name: spedAccommodations.name, description: spedAccommodations.description, settings: spedAccommodations.settings })
          .from(spedAccommodations)
          .where(and(eq(spedAccommodations.tenantId, tenantId), eq(spedAccommodations.versionId, inForce.id)));
        servicePrescriptions = await db
          .select({ id: spedServicePrescriptions.id, serviceType: spedServicePrescriptions.serviceType, frequencyCount: spedServicePrescriptions.frequencyCount, frequencyPeriod: spedServicePrescriptions.frequencyPeriod, sessionMinutes: spedServicePrescriptions.sessionMinutes })
          .from(spedServicePrescriptions)
          .where(and(eq(spedServicePrescriptions.tenantId, tenantId), eq(spedServicePrescriptions.versionId, inForce.id)));
      }

      const contextPlans = [plan, ...(selection.newestPlan && selection.newestPlan.id !== plan.id ? [selection.newestPlan] : [])];
      const [consents, notices, signatureStatuses] = await Promise.all([
        Promise.all(contextPlans.map((p) => listOwnPlanConsents(db, p))).then((lists) =>
          lists.flat().map((c) => ({ id: c.id, kind: c.kind, state: c.state, requestedAt: c.requestedAt, decidedAt: c.decidedAt })),
        ),
        // Released notices only, filtered before ORDER BY / LIMIT (lib/family-release.ts).
        db
          .select({ id: spedNotices.id, noticeType: spedNotices.noticeType, deliveryState: spedNotices.deliveryState, issuedAt: spedNotices.issuedAt, deliveredAt: spedNotices.deliveredAt })
          .from(spedNotices)
          .where(familyReleasedNoticeWhere(tenantId, learnerId))
          .orderBy(desc(spedNotices.issuedAt))
          .limit(25),
        inForce
          ? db.select({ id: spedSignatures.id, signerRole: spedSignatures.signerRole, intent: spedSignatures.intent, validity: spedSignatures.validity, signedAt: spedSignatures.signedAt }).from(spedSignatures).where(eq(spedSignatures.versionId, inForce.id))
          : Promise.resolve([]),
      ]);

      // Deliberately EXCLUDES notes/decisions/unresolvedIssues (team-internal)
      // and any signature ip/user-agent/content-hash field — never surfaced
      // to the family projection.
      const meetings = await db
        .select({ id: spedMeetings.id, meetingType: spedMeetings.meetingType, status: spedMeetings.status, agreedTime: spedMeetings.agreedTime, purpose: spedMeetings.purpose })
        .from(spedMeetings)
        .where(and(eq(spedMeetings.tenantId, tenantId), inArray(spedMeetings.planId, contextPlans.map((p) => p.id))))
        .orderBy(desc(spedMeetings.createdAt))
        .limit(25);

      const receiptId = await recordExportReceipt(db, req, reply, "IEP_EXPORT_PARENT_PACKAGE", plan.tenantId, learnerId, plan.id, "iep_export_parent_package");

      return reply.send({
        contractsVersion: IEP_CONTRACTS_VERSION,
        exportedAt: new Date().toISOString(),
        receiptId,
        learnerId,
        plan: { id: plan.id, lifecycleState: plan.lifecycleState, effectiveStart: plan.effectiveStart, effectiveEnd: plan.effectiveEnd, annualReviewDue: plan.annualReviewDue },
        activeVersion,
        // Additive: the selection status, and an already-agreed replacement
        // that takes effect later (listed as upcoming, never as current).
        planStatus: selection.status,
        scheduledVersion: selection.scheduled
          ? { id: selection.scheduled.version.id, versionNumber: selection.scheduled.version.versionNumber, effectiveStart: selection.scheduled.version.effectiveStart }
          : null,
        goals,
        accommodations,
        servicePrescriptions,
        consents,
        notices,
        meetings,
        signatures: signatureStatuses,
      });
    },
  );

  app.get(
    "/api/iep/district/:districtId/export/service-delivery.csv",
    { schema: exportIepServiceDeliveryCsvSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { districtId } = req.params as { districtId: string };
      const access = requireDistrictScope(claims, districtId);
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const tenantId = claims.tenantId ?? "";

      const prescriptions = await db
        .select({ id: spedServicePrescriptions.id, category: spedServicePrescriptions.category, serviceType: spedServicePrescriptions.serviceType })
        .from(spedServicePrescriptions)
        .where(and(eq(spedServicePrescriptions.tenantId, tenantId), eq(spedServicePrescriptions.districtId, districtId)));
      const byPrescription = new Map(prescriptions.map((p) => [p.id, p]));
      const deliveries = prescriptions.length
        ? await db
            .select({ servicePrescriptionId: spedServiceDeliveries.servicePrescriptionId, outcome: spedServiceDeliveries.outcome, deliveredMinutes: spedServiceDeliveries.deliveredMinutes, learnerAttended: spedServiceDeliveries.learnerAttended }
            )
            .from(spedServiceDeliveries)
            .where(and(eq(spedServiceDeliveries.tenantId, tenantId), eq(spedServiceDeliveries.districtId, districtId)))
        : [];

      // Aggregate by (category, serviceType, outcome) — NEVER one row per
      // learner/session, and never a clinical note/free-text field.
      const buckets = new Map<string, { category: string; serviceType: string; outcome: string; sessionCount: number; totalDeliveredMinutes: number; attendedCount: number }>();
      for (const d of deliveries) {
        const rx = byPrescription.get(d.servicePrescriptionId);
        if (!rx) continue;
        const key = `${rx.category} ${rx.serviceType} ${d.outcome}`;
        const bucket = buckets.get(key) ?? { category: rx.category, serviceType: rx.serviceType, outcome: d.outcome, sessionCount: 0, totalDeliveredMinutes: 0, attendedCount: 0 };
        bucket.sessionCount += 1;
        bucket.totalDeliveredMinutes += d.deliveredMinutes;
        if (d.learnerAttended) bucket.attendedCount += 1;
        buckets.set(key, bucket);
      }

      const rows = [...buckets.values()].sort((a, b) => a.category.localeCompare(b.category) || a.serviceType.localeCompare(b.serviceType) || a.outcome.localeCompare(b.outcome));
      const csv = toCsv(
        ["category", "service_type", "outcome", "session_count", "total_delivered_minutes", "attended_count"],
        rows.map((r) => [r.category, r.serviceType, r.outcome, r.sessionCount, r.totalDeliveredMinutes, r.attendedCount]),
      );

      await recordExportReceipt(db, req, reply, "IEP_EXPORT_SERVICE_DELIVERY_CSV", tenantId, undefined, districtId, "iep_export_service_delivery_csv");
      reply.header("content-type", "text/csv; charset=utf-8");
      reply.header("content-disposition", `attachment; filename="service-delivery-${districtId}.csv"`);
      return reply.send(csv);
    },
  );

  app.get(
    "/api/iep/district/:districtId/export/goal-progress.csv",
    { schema: exportIepGoalProgressCsvSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { districtId } = req.params as { districtId: string };
      const access = requireDistrictScope(claims, districtId);
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const tenantId = claims.tenantId ?? "";

      const goals = await db
        .select({ id: spedGoals.id, domain: spedGoals.domain })
        .from(spedGoals)
        .where(and(eq(spedGoals.tenantId, tenantId), eq(spedGoals.districtId, districtId)));
      const domainByGoal = new Map(goals.map((g) => [g.id, g.domain]));

      const snapshots = goals.length
        ? await db
            .select({ goalId: spedProgressSnapshots.goalId, status: spedProgressSnapshots.status, computedAt: spedProgressSnapshots.computedAt })
            .from(spedProgressSnapshots)
            .where(and(eq(spedProgressSnapshots.tenantId, tenantId), eq(spedProgressSnapshots.districtId, districtId)))
            // Freshest underlying evidence first (same rule as lib/goal-progress-view.ts):
            // recomputing an old period must not make it the goal's current status.
            .orderBy(desc(spedProgressSnapshots.dataFreshAsOf), desc(spedProgressSnapshots.computedAt))
        : [];

      // Latest-evidence snapshot per goal only (rows are ordered freshest-first above).
      const latestByGoal = new Map<string, { goalId: string; status: string }>();
      for (const s of snapshots) {
        if (!latestByGoal.has(s.goalId)) latestByGoal.set(s.goalId, { goalId: s.goalId, status: s.status });
      }

      // Aggregate by (domain, status) — NEVER one row per learner/goal.
      const buckets = new Map<string, { domain: string; status: string; goalCount: number }>();
      for (const s of latestByGoal.values()) {
        const domain = domainByGoal.get(s.goalId) ?? "unknown";
        const key = `${domain} ${s.status}`;
        const bucket = buckets.get(key) ?? { domain, status: s.status, goalCount: 0 };
        bucket.goalCount += 1;
        buckets.set(key, bucket);
      }

      const rows = [...buckets.values()].sort((a, b) => a.domain.localeCompare(b.domain) || a.status.localeCompare(b.status));
      const csv = toCsv(["domain", "status", "goal_count"], rows.map((r) => [r.domain, r.status, r.goalCount]));

      await recordExportReceipt(db, req, reply, "IEP_EXPORT_GOAL_PROGRESS_CSV", tenantId, undefined, districtId, "iep_export_goal_progress_csv");
      reply.header("content-type", "text/csv; charset=utf-8");
      reply.header("content-disposition", `attachment; filename="goal-progress-${districtId}.csv"`);
      return reply.send(csv);
    },
  );
}

/** Minimal RFC 4180 CSV serializer — quotes any field containing a comma/quote/newline. */
function toCsv(header: string[], rows: (string | number)[][]): string {
  const esc = (v: string | number): string => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [header.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n") + "\n";
}
