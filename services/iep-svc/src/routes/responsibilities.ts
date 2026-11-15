/**
 * Implementation responsibilities + acknowledgment + blocker escalation
 * (design handoff 2026-09, slice S12; red-team P0-08).
 *
 * Before this file `sped_implementation_responsibilities` had readers but
 * NO writer — activation could not operationalize the IEP into accountable
 * classroom/provider work. Now:
 *
 *   POST /api/iep/versions/:versionId/responsibilities      responsibility.assign   (case manager)
 *   GET  /api/iep/versions/:versionId/responsibilities      child.support_read      (staff)
 *   POST /api/iep/responsibilities/:id/acknowledge          responsibility.acknowledge (the assignee, self only)
 *   POST /api/iep/responsibilities/:id/reassign             responsibility.assign   (case manager)
 *   POST /api/iep/responsibilities/:id/blockers             blocker.raise           (the assignee)
 *   POST /api/iep/blockers/:id/respond                      blocker.respond         (case manager)
 *
 * Invariants: idempotent on a client key (a retried assign/ack/raise
 * returns the same row, never a duplicate); acknowledgment confirms RECEIPT
 * and nothing more (exact copy in lib/implementation.ts); a raised blocker
 * notifies the case manager and never pauses the plan; reassignment and
 * supersession keep history (`superseded_by_id`, timestamps) — nothing is
 * erased. Audit rows carry action/policy/authority; outbox payloads carry
 * ids, enums and timestamps only.
 */
import { and, eq, inArray, isNull } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { spedIepVersions, spedImplementationBlockers, spedImplementationResponsibilities, spedTeamMemberships, users, type Database } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { actionAuditStamp, authorizeIepAction, IEP_DENIED_MESSAGE } from "../lib/iep-actions.js";
import { retriggerPlanSagas } from "../lib/apply-saga-runner.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import {
  ACKNOWLEDGEMENT_STATEMENT,
  BLOCKER_RECEIPT_STATEMENT,
  IMPLEMENTER_IDENTITY_ROLES,
  LIVE_RESPONSIBILITY_STATES,
  resolveSubject,
  type ResponsibilitySubjectKind,
} from "../lib/implementation.js";
import {
  acknowledgeIepResponsibilitySchema,
  assignIepResponsibilitySchema,
  listIepVersionResponsibilitiesSchema,
  raiseIepImplementationBlockerSchema,
  reassignIepResponsibilitySchema,
  respondIepImplementationBlockerSchema,
} from "./schemas.js";
import { iepRouteLog } from "../lib/route-log.js";

interface AssignBody {
  personId: string;
  staffRole: string;
  subjectKind: ResponsibilitySubjectKind;
  subjectId: string;
  subjectSummary?: string;
  classContext?: string;
  effectiveStart?: string;
  effectiveEnd?: string;
  idempotencyKey?: string;
}

interface ReassignBody {
  personId: string;
  staffRole?: string;
  classContext?: string;
  effectiveStart?: string;
  reason?: string;
  idempotencyKey?: string;
}

interface BlockerBody {
  reasonCode: string;
  reason: string;
  urgency: string;
  contextCode?: string;
  classContext?: string;
  temporaryMitigation?: string;
  idempotencyKey?: string;
}

async function loadVersion(db: Database, tenantId: string, versionId: string) {
  const [version] = await db.select().from(spedIepVersions).where(and(eq(spedIepVersions.id, versionId), eq(spedIepVersions.tenantId, tenantId))).limit(1);
  return version ?? null;
}

async function loadResponsibility(db: Database, tenantId: string, id: string) {
  const [row] = await db
    .select()
    .from(spedImplementationResponsibilities)
    .where(and(eq(spedImplementationResponsibilities.id, id), eq(spedImplementationResponsibilities.tenantId, tenantId)))
    .limit(1);
  return row ?? null;
}

async function activeCaseManagerId(db: Database, planId: string): Promise<string | null> {
  const [row] = await db
    .select({ personId: spedTeamMemberships.personId })
    .from(spedTeamMemberships)
    .where(and(eq(spedTeamMemberships.planId, planId), eq(spedTeamMemberships.role, "case_manager"), eq(spedTeamMemberships.state, "active")))
    .limit(1);
  return row?.personId ?? null;
}

async function isImplementerIdentity(db: Database, tenantId: string, personId: string): Promise<{ ok: boolean; role?: string }> {
  const [person] = await db.select({ role: users.role }).from(users).where(and(eq(users.id, personId), eq(users.tenantId, tenantId))).limit(1);
  if (!person) return { ok: false };
  const role = String(person.role).toUpperCase();
  return { ok: IMPLEMENTER_IDENTITY_ROLES.has(role), role };
}

function receiptFor(row: { id: string; createdAt: Date; acknowledgedAt?: Date | null }, actorId: string, authorityBasis: string | null, policyVersion: string) {
  return { id: row.id, actorId, authorityBasis, policyVersion, at: row.acknowledgedAt ?? row.createdAt };
}

export function registerResponsibilityRoutes(app: FastifyInstance, db: Database): void {
  /* ------------------------------- Assign ------------------------------- */
  app.post(
    "/api/iep/versions/:versionId/responsibilities",
    { schema: assignIepResponsibilitySchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { versionId } = req.params as { versionId: string };
      const body = req.body as AssignBody;

      const version = await loadVersion(db, claims.tenantId ?? "", versionId);
      if (!version) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "responsibility.assign", { learnerId: version.learnerId, planId: version.planId });
      if (!access) return;
      if (version.state !== "draft" && version.state !== "active") {
        return reply.status(409).send({ error: `Version is "${version.state}" — responsibilities can only be assigned on a draft or the active version.`, code: "version_not_assignable" });
      }

      if (body.idempotencyKey) {
        const [existing] = await db
          .select()
          .from(spedImplementationResponsibilities)
          .where(and(eq(spedImplementationResponsibilities.tenantId, version.tenantId), eq(spedImplementationResponsibilities.idempotencyKey, body.idempotencyKey)))
          .limit(1);
        if (existing) return reply.status(200).send({ responsibility: existing, idempotent: true, receipt: receiptFor(existing, claims.sub, access.authorityBasis ?? null, access.policyVersion) });
      }

      const person = await isImplementerIdentity(db, version.tenantId, body.personId);
      if (!person.ok) return reply.status(400).send({ error: "personId must be a teacher, therapist, or SPED lead in this district.", code: "invalid_implementer_identity" });
      const subject = await resolveSubject(db, versionId, body.subjectKind, body.subjectId);
      if (!subject) return reply.status(400).send({ error: "subjectId does not reference an item on this version.", code: "subject_not_found" });

      const [duplicate] = await db
        .select()
        .from(spedImplementationResponsibilities)
        .where(
          and(
            eq(spedImplementationResponsibilities.versionId, versionId),
            eq(spedImplementationResponsibilities.personId, body.personId),
            eq(spedImplementationResponsibilities.subjectKind, body.subjectKind),
            eq(spedImplementationResponsibilities.subjectId, body.subjectId),
            inArray(spedImplementationResponsibilities.state, [...LIVE_RESPONSIBILITY_STATES]),
          ),
        )
        .limit(1);
      if (duplicate) return reply.status(200).send({ responsibility: duplicate, idempotent: true, receipt: receiptFor(duplicate, claims.sub, access.authorityBasis ?? null, access.policyVersion) });

      const delivered = version.state === "active";
      const row = await db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(spedImplementationResponsibilities)
          .values({
            tenantId: version.tenantId,
            districtId: version.districtId,
            schoolId: version.schoolId,
            learnerId: version.learnerId,
            planId: version.planId,
            versionId,
            personId: body.personId,
            staffRole: body.staffRole,
            subjectKind: body.subjectKind,
            subjectId: body.subjectId,
            subjectSummary: body.subjectSummary?.trim() || subject.summary,
            classContext: body.classContext,
            state: "pending_ack",
            effectiveStart: body.effectiveStart ?? version.effectiveStart ?? undefined,
            effectiveEnd: body.effectiveEnd ?? version.effectiveEnd ?? undefined,
            assignedBy: claims.sub,
            assignedAt: new Date(),
            idempotencyKey: body.idempotencyKey,
            revision: 1,
            createdBy: claims.sub,
            source: "human_entry",
          })
          .returning();
        await enqueueOutboxEvent(tx, {
          eventType: "iep.responsibility.assigned",
          tenantId: version.tenantId,
          learnerId: version.learnerId,
          correlationId: req.id,
          payload: { responsibilityId: inserted!.id, versionId, planId: version.planId, assigneeId: body.personId, subjectKind: body.subjectKind, subjectId: body.subjectId, state: "pending_ack", delivered, idemKey: body.idempotencyKey ?? null },
        });
        return inserted!;
      });

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_RESPONSIBILITY_ASSIGNED",
        tenantId: version.tenantId,
        learnerId: version.learnerId,
        resourceId: row.id,
        resourceType: "sped_implementation_responsibility",
        details: { ...actionAuditStamp(access, { learnerId: version.learnerId, planId: version.planId }), versionId, assigneeId: body.personId, subjectKind: body.subjectKind, subjectId: body.subjectId, delivered },
      });
      // An approved amendment may be waiting on exactly this assignment
      // (`amendment_responsibility_required`): activation refuses while an
      // item that needs an implementer has none.
      if (version.state === "draft") {
        await retriggerPlanSagas(db, version.planId, req.id).catch((err) => {
          iepRouteLog.logger.error({ err, planId: version.planId }, "[iep-svc] saga re-trigger after responsibility assignment failed");
        });
      }
      return reply.status(201).send({ responsibility: row, idempotent: false, receipt: receiptFor(row, claims.sub, access.authorityBasis ?? null, access.policyVersion) });
    },
  );

  /* -------------------------------- List -------------------------------- */
  app.get(
    "/api/iep/versions/:versionId/responsibilities",
    { schema: listIepVersionResponsibilitiesSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { versionId } = req.params as { versionId: string };
      const version = await loadVersion(db, claims.tenantId ?? "", versionId);
      if (!version) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "child.support_read", { learnerId: version.learnerId, planId: version.planId, supportReason: supportReasonFrom(req) });
      if (!access) return;
      const rows = await db.select().from(spedImplementationResponsibilities).where(eq(spedImplementationResponsibilities.versionId, versionId));
      if (access.reason === "granted_support_access") {
        await emitIepAudit({ db, request: req, eventType: "IEP_DRILLDOWN_READ", tenantId: version.tenantId, learnerId: version.learnerId, resourceId: versionId, details: actionAuditStamp(access, { learnerId: version.learnerId, planId: version.planId, supportReason: supportReasonFrom(req) }) });
      }
      return reply.send(rows);
    },
  );

  /* ----------------------------- Acknowledge ---------------------------- */
  app.post(
    "/api/iep/responsibilities/:id/acknowledge",
    { schema: acknowledgeIepResponsibilitySchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = (req.body as { note?: string } | undefined) ?? {};

      const row = await loadResponsibility(db, claims.tenantId ?? "", id);
      if (!row) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "responsibility.acknowledge", { learnerId: row.learnerId, planId: row.planId });
      if (!access) return;
      // Own assignments only — a colleague, a lead, or an admin never
      // acknowledges on someone's behalf. Same generic denial body.
      if (row.personId !== claims.sub) return reply.status(403).send({ error: IEP_DENIED_MESSAGE, code: "IEP_CAPABILITY_REQUIRED" });

      const version = await loadVersion(db, row.tenantId, row.versionId);
      if (!version || version.state !== "active") {
        return reply.status(409).send({
          error: version?.state === "draft" ? "These responsibilities haven't been delivered yet — the version isn't active." : "A newer version is active; this responsibility was superseded.",
          code: version?.state === "draft" ? "not_yet_delivered" : "version_superseded",
        });
      }
      if (row.state === "superseded" || row.state === "reassigned") {
        return reply.status(409).send({ error: "This responsibility is no longer yours to acknowledge.", code: "responsibility_superseded" });
      }

      const respond = (r: typeof row, idempotent: boolean) =>
        reply.status(200).send({
          responsibility: r,
          idempotent,
          receipt: { ...receiptFor(r, claims.sub, access.authorityBasis ?? null, access.policyVersion), acknowledgedAt: r.acknowledgedAt, statement: ACKNOWLEDGEMENT_STATEMENT },
        });
      if (row.acknowledgedAt) return respond(row, true);

      const updated = await db.transaction(async (tx) => {
        const [next] = await tx
          .update(spedImplementationResponsibilities)
          .set({
            state: row.state === "blocked" ? "blocked" : "acknowledged",
            acknowledgedAt: new Date(),
            acknowledgementNote: body.note,
            revision: row.revision + 1,
            updatedBy: claims.sub,
            updatedAt: new Date(),
          })
          .where(and(eq(spedImplementationResponsibilities.id, id), isNull(spedImplementationResponsibilities.acknowledgedAt)))
          .returning();
        if (!next) return null;
        await enqueueOutboxEvent(tx, {
          eventType: EVENTS.IEP_IMPLEMENTATION_ACKNOWLEDGED,
          tenantId: row.tenantId,
          learnerId: row.learnerId,
          correlationId: req.id,
          payload: { responsibilityId: id, versionId: row.versionId, assigneeId: claims.sub, state: next.state, acknowledgedAt: next.acknowledgedAt?.toISOString() ?? null, receiptId: id },
        });
        return next;
      });
      if (!updated) {
        // Lost a race with our own retry — return the committed receipt.
        const committed = await loadResponsibility(db, row.tenantId, id);
        return respond(committed ?? row, true);
      }
      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_RESPONSIBILITY_ACKNOWLEDGED",
        tenantId: row.tenantId,
        learnerId: row.learnerId,
        resourceId: id,
        resourceType: "sped_implementation_responsibility",
        details: { ...actionAuditStamp(access, { learnerId: row.learnerId, planId: row.planId }), versionId: row.versionId, revision: updated.revision, prevRevision: row.revision },
      });
      return respond(updated, false);
    },
  );

  /* ------------------------------- Reassign ----------------------------- */
  app.post(
    "/api/iep/responsibilities/:id/reassign",
    { schema: reassignIepResponsibilitySchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as ReassignBody;

      const row = await loadResponsibility(db, claims.tenantId ?? "", id);
      if (!row) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "responsibility.assign", { learnerId: row.learnerId, planId: row.planId });
      if (!access) return;
      if (!(LIVE_RESPONSIBILITY_STATES as readonly string[]).includes(row.state)) {
        return reply.status(409).send({ error: `Responsibility is "${row.state}" and cannot be reassigned.`, code: "responsibility_not_live" });
      }
      const version = await loadVersion(db, row.tenantId, row.versionId);
      if (!version || (version.state !== "draft" && version.state !== "active")) {
        return reply.status(409).send({ error: "The owning version is no longer assignable.", code: "version_not_assignable" });
      }
      if (body.idempotencyKey) {
        const [existing] = await db.select().from(spedImplementationResponsibilities).where(and(eq(spedImplementationResponsibilities.tenantId, row.tenantId), eq(spedImplementationResponsibilities.idempotencyKey, body.idempotencyKey))).limit(1);
        if (existing) return reply.status(200).send({ responsibility: existing, supersededResponsibilityId: id, idempotent: true, receipt: receiptFor(existing, claims.sub, access.authorityBasis ?? null, access.policyVersion) });
      }
      if (body.personId === row.personId) {
        return reply.status(200).send({ responsibility: row, supersededResponsibilityId: null, idempotent: true, receipt: receiptFor(row, claims.sub, access.authorityBasis ?? null, access.policyVersion) });
      }
      const person = await isImplementerIdentity(db, row.tenantId, body.personId);
      if (!person.ok) return reply.status(400).send({ error: "personId must be a teacher, therapist, or SPED lead in this district.", code: "invalid_implementer_identity" });

      const delivered = version.state === "active";
      const created = await db.transaction(async (tx) => {
        const newId = crypto.randomUUID();
        const [prior] = await tx
          .update(spedImplementationResponsibilities)
          .set({ state: "reassigned", supersededById: newId, supersededAt: new Date(), revision: row.revision + 1, updatedBy: claims.sub, updatedAt: new Date() })
          .where(and(eq(spedImplementationResponsibilities.id, id), inArray(spedImplementationResponsibilities.state, [...LIVE_RESPONSIBILITY_STATES])))
          .returning();
        if (!prior) return null;
        const [next] = await tx
          .insert(spedImplementationResponsibilities)
          .values({
            id: newId,
            tenantId: row.tenantId,
            districtId: row.districtId,
            schoolId: row.schoolId,
            learnerId: row.learnerId,
            planId: row.planId,
            versionId: row.versionId,
            personId: body.personId,
            staffRole: body.staffRole ?? row.staffRole,
            subjectKind: row.subjectKind,
            subjectId: row.subjectId,
            subjectSummary: row.subjectSummary,
            classContext: body.classContext ?? row.classContext,
            state: "pending_ack",
            effectiveStart: body.effectiveStart ?? row.effectiveStart ?? undefined,
            effectiveEnd: row.effectiveEnd ?? undefined,
            assignedBy: claims.sub,
            assignedAt: new Date(),
            idempotencyKey: body.idempotencyKey,
            revision: 1,
            correctionOfId: id,
            correctionReason: body.reason,
            createdBy: claims.sub,
            source: "human_entry",
          })
          .returning();
        await enqueueOutboxEvent(tx, {
          eventType: "iep.responsibility.reassigned",
          tenantId: row.tenantId,
          learnerId: row.learnerId,
          correlationId: req.id,
          payload: { responsibilityId: newId, supersededResponsibilityId: id, versionId: row.versionId, assigneeId: body.personId, previousAssigneeId: row.personId, subjectKind: row.subjectKind, subjectId: row.subjectId, delivered, idemKey: body.idempotencyKey ?? null },
        });
        return next!;
      });
      if (!created) return reply.status(409).send({ error: "Responsibility changed concurrently — retry.", code: "conflict" });

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_RESPONSIBILITY_REASSIGNED",
        tenantId: row.tenantId,
        learnerId: row.learnerId,
        resourceId: created.id,
        resourceType: "sped_implementation_responsibility",
        details: { ...actionAuditStamp(access, { learnerId: row.learnerId, planId: row.planId }), supersededResponsibilityId: id, assigneeId: body.personId, previousAssigneeId: row.personId, reasonProvided: !!body.reason },
      });
      return reply.status(201).send({ responsibility: created, supersededResponsibilityId: id, idempotent: false, receipt: receiptFor(created, claims.sub, access.authorityBasis ?? null, access.policyVersion) });
    },
  );

  /* ---------------------------- Raise blocker --------------------------- */
  app.post(
    "/api/iep/responsibilities/:id/blockers",
    { schema: raiseIepImplementationBlockerSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as BlockerBody;

      const row = await loadResponsibility(db, claims.tenantId ?? "", id);
      if (!row) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "blocker.raise", { learnerId: row.learnerId, planId: row.planId });
      if (!access) return;
      if (row.personId !== claims.sub) return reply.status(403).send({ error: IEP_DENIED_MESSAGE, code: "IEP_CAPABILITY_REQUIRED" });
      const version = await loadVersion(db, row.tenantId, row.versionId);
      if (!version || version.state !== "active") {
        return reply.status(409).send({ error: "Blockers can be raised only against the active version.", code: "version_not_active" });
      }
      if (!(LIVE_RESPONSIBILITY_STATES as readonly string[]).includes(row.state)) {
        return reply.status(409).send({ error: "This responsibility is no longer yours.", code: "responsibility_superseded" });
      }
      if (body.idempotencyKey) {
        const [existing] = await db.select().from(spedImplementationBlockers).where(and(eq(spedImplementationBlockers.tenantId, row.tenantId), eq(spedImplementationBlockers.idempotencyKey, body.idempotencyKey))).limit(1);
        if (existing) {
          return reply.status(200).send({ blocker: existing, idempotent: true, receipt: { id: existing.id, at: existing.createdAt, notifiedCaseManagerId: existing.notifiedCaseManagerId, statement: BLOCKER_RECEIPT_STATEMENT } });
        }
      }

      const caseManagerId = await activeCaseManagerId(db, row.planId);
      const blocker = await db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(spedImplementationBlockers)
          .values({
            tenantId: row.tenantId,
            districtId: row.districtId,
            schoolId: row.schoolId,
            learnerId: row.learnerId,
            planId: row.planId,
            versionId: row.versionId,
            responsibilityId: id,
            raisedBy: claims.sub,
            reasonCode: body.reasonCode,
            reason: body.reason,
            urgency: body.urgency,
            contextCode: body.contextCode,
            classContext: body.classContext ?? row.classContext,
            temporaryMitigation: body.temporaryMitigation,
            state: "open",
            notifiedCaseManagerId: caseManagerId,
            notifiedAt: caseManagerId ? new Date() : null,
            idempotencyKey: body.idempotencyKey,
            createdBy: claims.sub,
            source: "human_entry",
          })
          .returning();
        await tx
          .update(spedImplementationResponsibilities)
          .set({ state: "blocked", revision: row.revision + 1, updatedBy: claims.sub, updatedAt: new Date() })
          .where(eq(spedImplementationResponsibilities.id, id));
        await enqueueOutboxEvent(tx, {
          eventType: "iep.blocker.raised",
          tenantId: row.tenantId,
          learnerId: row.learnerId,
          correlationId: req.id,
          payload: { blockerId: inserted!.id, responsibilityId: id, versionId: row.versionId, planId: row.planId, raisedBy: claims.sub, reasonCode: body.reasonCode, urgencyCode: body.urgency, contextCode: body.contextCode ?? null, notifiedCaseManagerId: caseManagerId },
        });
        return inserted!;
      });

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_IMPLEMENTATION_BLOCKER_RAISED",
        tenantId: row.tenantId,
        learnerId: row.learnerId,
        resourceId: blocker.id,
        resourceType: "sped_implementation_blocker",
        details: { ...actionAuditStamp(access, { learnerId: row.learnerId, planId: row.planId }), responsibilityId: id, reasonCode: body.reasonCode, urgency: body.urgency, contextCode: body.contextCode ?? null, notifiedCaseManagerId: caseManagerId },
      });
      return reply.status(201).send({ blocker, idempotent: false, receipt: { id: blocker.id, at: blocker.createdAt, notifiedCaseManagerId: caseManagerId, statement: BLOCKER_RECEIPT_STATEMENT } });
    },
  );

  /* --------------------------- Respond to blocker ----------------------- */
  app.post(
    "/api/iep/blockers/:id/respond",
    { schema: respondIepImplementationBlockerSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as { response: string; resolve?: boolean };

      const [blocker] = await db.select().from(spedImplementationBlockers).where(and(eq(spedImplementationBlockers.id, id), eq(spedImplementationBlockers.tenantId, claims.tenantId ?? ""))).limit(1);
      if (!blocker) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "blocker.respond", { learnerId: blocker.learnerId, planId: blocker.planId });
      if (!access) return;
      if (blocker.state === "resolved") return reply.status(409).send({ error: "Blocker is already resolved.", code: "already_resolved" });

      const resolve = body.resolve === true;
      const updated = await db.transaction(async (tx) => {
        const [next] = await tx
          .update(spedImplementationBlockers)
          .set({
            state: resolve ? "resolved" : "responded",
            response: body.response,
            respondedBy: claims.sub,
            respondedAt: new Date(),
            resolvedBy: resolve ? claims.sub : null,
            resolvedAt: resolve ? new Date() : null,
            updatedBy: claims.sub,
            updatedAt: new Date(),
          })
          .where(eq(spedImplementationBlockers.id, id))
          .returning();
        if (resolve) {
          const responsibility = await loadResponsibility(tx as unknown as Database, blocker.tenantId, blocker.responsibilityId);
          if (responsibility && responsibility.state === "blocked") {
            await tx
              .update(spedImplementationResponsibilities)
              .set({ state: responsibility.acknowledgedAt ? "acknowledged" : "pending_ack", revision: responsibility.revision + 1, updatedBy: claims.sub, updatedAt: new Date() })
              .where(eq(spedImplementationResponsibilities.id, responsibility.id));
          }
        }
        await enqueueOutboxEvent(tx, {
          eventType: "iep.blocker.responded",
          tenantId: blocker.tenantId,
          learnerId: blocker.learnerId,
          correlationId: req.id,
          payload: { blockerId: id, responsibilityId: blocker.responsibilityId, versionId: blocker.versionId, respondedBy: claims.sub, resolved: resolve, raisedBy: blocker.raisedBy },
        });
        return next!;
      });

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_IMPLEMENTATION_BLOCKER_RESPONDED",
        tenantId: blocker.tenantId,
        learnerId: blocker.learnerId,
        resourceId: id,
        resourceType: "sped_implementation_blocker",
        details: { ...actionAuditStamp(access, { learnerId: blocker.learnerId, planId: blocker.planId }), responsibilityId: blocker.responsibilityId, resolved: resolve },
      });
      return reply.send({ blocker: updated, receipt: { id, at: updated.respondedAt, actorId: claims.sub, authorityBasis: access.authorityBasis ?? null } });
    },
  );
}
