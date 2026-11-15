/**
 * IEP team meeting routes: scheduling, participants, excusals, documented
 * parent-participation attempts, human-recorded decisions, and required-role
 * readiness (`domain/compliance/evaluate.ts#evaluateMeetingReadiness`).
 *
 * Every write here is staff-authorized on the learner via
 * `requireStaffOnLearner`; meeting decisions additionally require a HUMAN
 * actor (`claims.sub !== "service"`) — a service credential or the IEP
 * Agent can never be `recordedBy` on a team decision.
 */
import { and, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  spedExcusals,
  spedIepPlans,
  spedMeetingParticipants,
  spedMeetings,
  spedParentParticipationAttempts,
  spedRecommendations,
  type Database,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireStaffOnLearner } from "../lib/authz.js";
import { authorizeIepAction, IEP_DENIED_MESSAGE } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { retriggerPlanSagas } from "../lib/apply-saga-runner.js";
import { evaluateMeetingReadiness } from "../domain/compliance/evaluate.js";
import { computeMeetingRoleSatisfaction, excusalGrantIssues, excusalRequestIssues } from "../domain/meetings.js";
import {
  addIepMeetingParticipantSchema,
  listIepMeetingExcusalsSchema,
  listIepMeetingParticipantsSchema,
  createIepMeetingSchema,
  decideIepExcusalSchema,
  getIepMeetingReadinessSchema,
  getIepMeetingSchema,
  listIepPlanMeetingsSchema,
  recordIepMeetingDecisionSchema,
  recordParentParticipationAttemptSchema,
  requestIepExcusalSchema,
  updateIepMeetingParticipantSchema,
  updateIepMeetingSchema,
} from "./schemas.js";
import { iepRouteLog } from "../lib/route-log.js";

async function loadMeetingWithPlan(db: Database, meetingId: string, tenantId: string) {
  const [meeting] = await db
    .select()
    .from(spedMeetings)
    .where(and(eq(spedMeetings.id, meetingId), eq(spedMeetings.tenantId, tenantId)));
  return meeting ?? null;
}

/**
 * A `linkedRecommendationId` must reference a recommendation on the SAME
 * plan in the SAME tenant — the binding is what lets a held amendment
 * meeting satisfy that one recommendation's chain step (F11), so a dangling
 * or foreign link is refused at write time, never silently stored.
 * Returns null when valid; an error message otherwise.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function linkedRecommendationIssue(
  db: Database,
  tenantId: string,
  planId: string,
  linkedRecommendationId: string,
): Promise<string | null> {
  // The shared uuidString body schema only enforces non-empty — refuse a
  // malformed id here (400) instead of 500ing on the Postgres uuid cast.
  if (!UUID_RE.test(linkedRecommendationId)) return "linkedRecommendationId must be a uuid.";
  const [rec] = await db
    .select({ id: spedRecommendations.id, planId: spedRecommendations.planId })
    .from(spedRecommendations)
    .where(and(eq(spedRecommendations.id, linkedRecommendationId), eq(spedRecommendations.tenantId, tenantId)));
  if (!rec) return "linkedRecommendationId does not reference a recommendation in this tenant.";
  if (rec.planId !== planId) return "linkedRecommendationId references a recommendation on a different plan.";
  return null;
}

export function registerMeetingsRoutes(app: FastifyInstance, db: Database): void {
  app.post(
    "/api/iep/plans/:planId/meetings",
    { schema: createIepMeetingSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { planId } = req.params as { planId: string };
      const body = req.body as {
        meetingType: string;
        purpose: string;
        proposedTimes?: string[];
        timezone: string;
        location?: unknown;
        requiredRoles?: string[];
        interpreter?: unknown;
        parentLanguage?: string;
        communicationMode?: string;
        agenda?: unknown[];
        documentIds?: string[];
        linkedRecommendationId?: string;
      };

      const [plan] = await db.select().from(spedIepPlans).where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.tenantId, claims.tenantId ?? "")));
      if (!plan) return reply.status(404).send({ error: "Not found" });

      const access = await authorizeIepAction(req, reply, db, "meeting.coordinate", { learnerId: plan.learnerId, planId: plan.id });
      if (!access) return;

      if (body.linkedRecommendationId) {
        const issue = await linkedRecommendationIssue(db, plan.tenantId, planId, body.linkedRecommendationId);
        if (issue) return reply.status(400).send({ error: issue, code: "invalid_linked_recommendation" });
      }

      const meeting = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(spedMeetings)
          .values({
            tenantId: plan.tenantId,
            districtId: plan.districtId,
            schoolId: plan.schoolId,
            learnerId: plan.learnerId,
            planId,
            linkedRecommendationId: body.linkedRecommendationId,
            meetingType: body.meetingType,
            purpose: body.purpose,
            proposedTimes: body.proposedTimes ?? [],
            timezone: body.timezone,
            location: body.location,
            requiredRoles: body.requiredRoles ?? [],
            interpreter: body.interpreter,
            parentLanguage: body.parentLanguage,
            communicationMode: body.communicationMode,
            agenda: body.agenda ?? [],
            documentIds: body.documentIds ?? [],
            createdBy: claims.sub,
          })
          .returning();
        await enqueueOutboxEvent(tx, {
          eventType: EVENTS.IEP_MEETING_SCHEDULED,
          tenantId: plan.tenantId,
          learnerId: plan.learnerId,
          correlationId: req.id,
          payload: { meetingId: row!.id, planId, meetingType: body.meetingType },
        });
        return row!;
      });

      await emitIepAudit({ db, request: req, eventType: "IEP_MEETING_CREATED", tenantId: plan.tenantId, learnerId: plan.learnerId, resourceId: meeting.id, resourceType: "sped_meeting" });
      return reply.status(201).send(meeting);
    },
  );

  app.get(
    "/api/iep/plans/:planId/meetings",
    { schema: listIepPlanMeetingsSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { planId } = req.params as { planId: string };
      const [plan] = await db.select().from(spedIepPlans).where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.tenantId, claims.tenantId ?? "")));
      if (!plan) return reply.status(404).send({ error: "Not found" });
      const access = await requireStaffOnLearner(db, claims, plan.learnerId, "iep_meeting_list", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const rows = await db.select().from(spedMeetings).where(eq(spedMeetings.planId, planId)).orderBy(desc(spedMeetings.createdAt));
      return reply.send(rows);
    },
  );

  app.get(
    "/api/iep/meetings/:id",
    { schema: getIepMeetingSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const meeting = await loadMeetingWithPlan(db, id, claims.tenantId ?? "");
      if (!meeting) return reply.status(404).send({ error: "Not found" });
      const access = await requireStaffOnLearner(db, claims, meeting.learnerId, "iep_meeting_read", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      return reply.send(meeting);
    },
  );

  app.patch(
    "/api/iep/meetings/:id",
    { schema: updateIepMeetingSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as Record<string, unknown>;
      const meeting = await loadMeetingWithPlan(db, id, claims.tenantId ?? "");
      if (!meeting) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "meeting.coordinate", { learnerId: meeting.learnerId, planId: meeting.planId });
      if (!access) return;

      if (typeof body.linkedRecommendationId === "string") {
        const issue = await linkedRecommendationIssue(db, meeting.tenantId, meeting.planId, body.linkedRecommendationId);
        if (issue) return reply.status(400).send({ error: issue, code: "invalid_linked_recommendation" });
      }

      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(spedMeetings)
          .set({
            ...(body.agreedTime !== undefined ? { agreedTime: new Date(body.agreedTime as string) } : {}),
            ...(body.location !== undefined ? { location: body.location } : {}),
            ...(body.interpreter !== undefined ? { interpreter: body.interpreter } : {}),
            ...(body.parentLanguage !== undefined ? { parentLanguage: body.parentLanguage as string } : {}),
            ...(body.communicationMode !== undefined ? { communicationMode: body.communicationMode as string } : {}),
            ...(body.agenda !== undefined ? { agenda: body.agenda } : {}),
            ...(body.documentIds !== undefined ? { documentIds: body.documentIds } : {}),
            ...(body.notes !== undefined ? { notes: body.notes as string } : {}),
            ...(body.unresolvedIssues !== undefined ? { unresolvedIssues: body.unresolvedIssues } : {}),
            ...(body.recordingPolicy !== undefined ? { recordingPolicy: body.recordingPolicy as string } : {}),
            ...(body.status !== undefined ? { status: body.status as string } : {}),
            ...(body.linkedRecommendationId !== undefined ? { linkedRecommendationId: body.linkedRecommendationId as string } : {}),
            updatedBy: claims.sub,
            updatedAt: new Date(),
          })
          .where(eq(spedMeetings.id, id))
          .returning();
        if (body.status === "held") {
          await enqueueOutboxEvent(tx, {
            eventType: EVENTS.IEP_MEETING_HELD,
            tenantId: meeting.tenantId,
            learnerId: meeting.learnerId,
            correlationId: req.id,
            payload: { meetingId: id, planId: meeting.planId },
          });
        }
        return row!;
      });

      await emitIepAudit({ db, request: req, eventType: "IEP_MEETING_UPDATED", tenantId: meeting.tenantId, learnerId: meeting.learnerId, resourceId: id, resourceType: "sped_meeting", details: { fields: Object.keys(body) } });

      // A meeting turning HELD (or being retro-linked to its recommendation)
      // may be exactly the chain step an approved recommendation was waiting
      // on — re-evaluate now, same best-effort contract as the consent and
      // notice paths.
      if (body.status === "held" || body.linkedRecommendationId !== undefined) {
        await retriggerPlanSagas(db, meeting.planId, req.id).catch((err) => {
          iepRouteLog.logger.error({ err, planId: meeting.planId }, "[iep-svc] saga re-trigger after meeting update failed");
        });
      }
      return reply.send(updated);
    },
  );

  app.get(
    "/api/iep/meetings/:id/participants",
    { schema: listIepMeetingParticipantsSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const meeting = await loadMeetingWithPlan(db, id, claims.tenantId ?? "");
      if (!meeting) return reply.status(404).send({ error: "Not found" });
      const access = await requireStaffOnLearner(db, claims, meeting.learnerId, "iep_meeting_read", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const rows = await db
        .select()
        .from(spedMeetingParticipants)
        .where(and(eq(spedMeetingParticipants.meetingId, id), eq(spedMeetingParticipants.tenantId, meeting.tenantId)));
      return reply.send(rows);
    },
  );

  app.get(
    "/api/iep/meetings/:id/excusals",
    { schema: listIepMeetingExcusalsSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const meeting = await loadMeetingWithPlan(db, id, claims.tenantId ?? "");
      if (!meeting) return reply.status(404).send({ error: "Not found" });
      const access = await requireStaffOnLearner(db, claims, meeting.learnerId, "iep_meeting_read", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const rows = await db
        .select()
        .from(spedExcusals)
        .where(and(eq(spedExcusals.meetingId, id), eq(spedExcusals.tenantId, meeting.tenantId)));
      return reply.send(rows);
    },
  );

  app.post(
    "/api/iep/meetings/:id/participants",
    { schema: addIepMeetingParticipantSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as { personId?: string; displayRole: string; required?: boolean; attendance?: string };
      const meeting = await loadMeetingWithPlan(db, id, claims.tenantId ?? "");
      if (!meeting) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "meeting.coordinate", { learnerId: meeting.learnerId, planId: meeting.planId });
      if (!access) return;

      const [row] = await db
        .insert(spedMeetingParticipants)
        .values({
          tenantId: meeting.tenantId,
          districtId: meeting.districtId,
          schoolId: meeting.schoolId,
          learnerId: meeting.learnerId,
          meetingId: id,
          personId: body.personId,
          displayRole: body.displayRole,
          required: body.required ?? false,
          attendance: body.attendance ?? "invited",
          createdBy: claims.sub,
        })
        .returning();

      await emitIepAudit({ db, request: req, eventType: "IEP_MEETING_PARTICIPANT_ADDED", tenantId: meeting.tenantId, learnerId: meeting.learnerId, resourceId: row!.id, resourceType: "sped_meeting_participant", details: { meetingId: id, displayRole: body.displayRole } });
      return reply.status(201).send(row);
    },
  );

  app.patch(
    "/api/iep/meetings/:meetingId/participants/:participantId",
    { schema: updateIepMeetingParticipantSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { meetingId, participantId } = req.params as { meetingId: string; participantId: string };
      const body = req.body as { attendance?: string; writtenInputDocumentId?: string };
      const meeting = await loadMeetingWithPlan(db, meetingId, claims.tenantId ?? "");
      if (!meeting) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "meeting.coordinate", { learnerId: meeting.learnerId, planId: meeting.planId });
      if (!access) return;

      const [row] = await db
        .update(spedMeetingParticipants)
        .set({
          ...(body.attendance !== undefined ? { attendance: body.attendance } : {}),
          ...(body.writtenInputDocumentId !== undefined ? { writtenInputDocumentId: body.writtenInputDocumentId } : {}),
          updatedBy: claims.sub,
          updatedAt: new Date(),
        })
        .where(and(eq(spedMeetingParticipants.id, participantId), eq(spedMeetingParticipants.meetingId, meetingId)))
        .returning();
      if (!row) return reply.status(404).send({ error: "Not found" });

      await emitIepAudit({ db, request: req, eventType: "IEP_MEETING_PARTICIPANT_UPDATED", tenantId: meeting.tenantId, learnerId: meeting.learnerId, resourceId: participantId, resourceType: "sped_meeting_participant", details: { meetingId } });
      return reply.send(row);
    },
  );

  app.post(
    "/api/iep/meetings/:meetingId/excusals",
    { schema: requestIepExcusalSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { meetingId } = req.params as { meetingId: string };
      const body = req.body as { participantId: string; role: string; areaDiscussed: boolean; writtenInputDocumentId?: string };
      const meeting = await loadMeetingWithPlan(db, meetingId, claims.tenantId ?? "");
      if (!meeting) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "meeting.coordinate", { learnerId: meeting.learnerId, planId: meeting.planId });
      if (!access) return;

      const issues = excusalRequestIssues({ role: body.role, areaDiscussed: body.areaDiscussed });
      if (issues.length > 0) {
        return reply.status(400).send({ error: "Excusal not permitted for this role.", code: issues[0] });
      }

      const [row] = await db
        .insert(spedExcusals)
        .values({
          tenantId: meeting.tenantId,
          districtId: meeting.districtId,
          schoolId: meeting.schoolId,
          learnerId: meeting.learnerId,
          meetingId,
          participantId: body.participantId,
          role: body.role,
          areaDiscussed: body.areaDiscussed,
          writtenInputDocumentId: body.writtenInputDocumentId,
          state: "requested",
          createdBy: claims.sub,
        })
        .returning();

      await emitIepAudit({ db, request: req, eventType: "IEP_EXCUSAL_REQUESTED", tenantId: meeting.tenantId, learnerId: meeting.learnerId, resourceId: row!.id, resourceType: "sped_excusal", details: { meetingId, role: body.role } });
      return reply.status(201).send(row);
    },
  );

  app.patch(
    "/api/iep/excusals/:id",
    { schema: decideIepExcusalSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as {
        state: "parent_agreed" | "denied" | "withdrawn";
        parentAgreementDocumentId?: string;
        parentConsentId?: string;
        writtenInputDocumentId?: string;
      };
      const [excusal] = await db.select().from(spedExcusals).where(and(eq(spedExcusals.id, id), eq(spedExcusals.tenantId, claims.tenantId ?? "")));
      if (!excusal) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "meeting.coordinate", { learnerId: excusal.learnerId });
      if (!access) return;

      if (body.state === "parent_agreed") {
        const issues = excusalGrantIssues({
          role: excusal.role,
          areaDiscussed: excusal.areaDiscussed,
          parentAgreementDocumentId: body.parentAgreementDocumentId ?? excusal.parentAgreementDocumentId,
          parentConsentId: body.parentConsentId ?? excusal.parentConsentId,
          writtenInputDocumentId: body.writtenInputDocumentId ?? excusal.writtenInputDocumentId,
        });
        if (issues.length > 0) {
          return reply.status(409).send({ error: "Excusal grant requirements not met.", code: issues[0], issues });
        }
      }

      const [row] = await db
        .update(spedExcusals)
        .set({
          state: body.state,
          parentAgreementDocumentId: body.parentAgreementDocumentId ?? excusal.parentAgreementDocumentId,
          parentConsentId: body.parentConsentId ?? excusal.parentConsentId,
          writtenInputDocumentId: body.writtenInputDocumentId ?? excusal.writtenInputDocumentId,
          updatedBy: claims.sub,
          updatedAt: new Date(),
        })
        .where(eq(spedExcusals.id, id))
        .returning();

      await emitIepAudit({ db, request: req, eventType: "IEP_EXCUSAL_DECIDED", tenantId: excusal.tenantId, learnerId: excusal.learnerId, resourceId: id, resourceType: "sped_excusal", details: { state: body.state, role: excusal.role } });
      return reply.send(row);
    },
  );

  app.post(
    "/api/iep/learners/:learnerId/parent-participation-attempts",
    { schema: recordParentParticipationAttemptSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as { meetingId?: string; method: string; attemptedAt: string; outcome: string; detail?: string };
      const access = await authorizeIepAction(req, reply, db, "meeting.coordinate", { learnerId: learnerId });
      if (!access) return;
      if (!access.learner) return reply.status(403).send({ error: IEP_DENIED_MESSAGE, code: "IEP_CAPABILITY_REQUIRED" });
      const { learner } = access;
      if (!learner.schoolId) return reply.status(400).send({ error: "Learner has no school assignment.", code: "no_school_assignment" });

      const [row] = await db
        .insert(spedParentParticipationAttempts)
        .values({
          tenantId: learner.tenantId,
          districtId: learner.tenantId,
          schoolId: learner.schoolId,
          learnerId: learner.id,
          meetingId: body.meetingId,
          method: body.method,
          attemptedAt: new Date(body.attemptedAt),
          outcome: body.outcome,
          detail: body.detail,
          createdBy: claims.sub,
        })
        .returning();

      await emitIepAudit({ db, request: req, eventType: "IEP_PARENT_PARTICIPATION_ATTEMPT_RECORDED", tenantId: learner.tenantId, learnerId: learner.id, resourceId: row!.id, resourceType: "sped_parent_participation_attempt", details: { outcome: body.outcome, method: body.method } });
      return reply.status(201).send(row);
    },
  );

  app.post(
    "/api/iep/meetings/:id/decisions",
    { schema: recordIepMeetingDecisionSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as { subject: string; decision: string };
      // Only a HUMAN team member may record a decision — a service token or
      // the IEP Agent (which never authenticates as a human JWT subject)
      // can never appear as `recordedBy` on a team decision.
      if (!claims.sub || claims.sub === "service") {
        return reply.status(403).send({ error: "Meeting decisions must be recorded by a human team member.", code: "human_actor_required" });
      }
      const meeting = await loadMeetingWithPlan(db, id, claims.tenantId ?? "");
      if (!meeting) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "meeting.coordinate", { learnerId: meeting.learnerId, planId: meeting.planId });
      if (!access) return;

      const decidedAt = new Date().toISOString();
      const nextDecisions = [
        ...(meeting.decisions as unknown[]),
        { subject: body.subject, decision: body.decision, decidedAt, recordedBy: claims.sub },
      ];
      const [row] = await db
        .update(spedMeetings)
        .set({ decisions: nextDecisions, updatedBy: claims.sub, updatedAt: new Date() })
        .where(eq(spedMeetings.id, id))
        .returning();

      await emitIepAudit({ db, request: req, eventType: "IEP_MEETING_DECISION_RECORDED", tenantId: meeting.tenantId, learnerId: meeting.learnerId, resourceId: id, resourceType: "sped_meeting", details: { subject: body.subject } });
      return reply.status(201).send(row);
    },
  );

  app.get(
    "/api/iep/meetings/:id/readiness",
    { schema: getIepMeetingReadinessSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const meeting = await loadMeetingWithPlan(db, id, claims.tenantId ?? "");
      if (!meeting) return reply.status(404).send({ error: "Not found" });
      const access = await requireStaffOnLearner(db, claims, meeting.learnerId, "iep_meeting_readiness_read", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const [participants, excusals] = await Promise.all([
        db.select().from(spedMeetingParticipants).where(eq(spedMeetingParticipants.meetingId, id)),
        db.select().from(spedExcusals).where(eq(spedExcusals.meetingId, id)),
      ]);
      const satisfaction = computeMeetingRoleSatisfaction(
        participants.map((p) => ({ displayRole: p.displayRole, attendance: p.attendance })),
        excusals.map((e) => ({ role: e.role, state: e.state })),
      );
      const checks = evaluateMeetingReadiness(meeting.meetingType, satisfaction);
      const ready = checks.every((c) => c.passed);

      if (access.reason === "granted_support_access") {
        await emitIepAudit({ db, request: req, eventType: "IEP_MEETING_READINESS_READ", tenantId: meeting.tenantId, learnerId: meeting.learnerId, resourceId: id, details: { ready } });
      }
      return reply.send({ meetingId: id, meetingType: meeting.meetingType, ready, checks });
    },
  );
}
