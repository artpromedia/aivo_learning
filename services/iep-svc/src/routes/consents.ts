/**
 * Consent routes. Decisions (grant/decline/revoke) require consent-decision
 * authority (`requireConsentDecisionAuthority`): guardian-only until the
 * plan's `rightsTransferredAt` is set, then eligible-student-only (34
 * C.F.R. §300.520) — the guardian keeps a VIEW path
 * (`requireGuardianOnLearner`, used by the list/read routes below) but loses
 * decision authority. Grant and decline are the SAME code path with no
 * added friction for decline. Consent is never inferred from a signature
 * unless the exact signature cited establishes consent
 * (`linkedSignatureIssues`).
 */
import { and, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { spedConsents, spedIepPlans, spedSignatures, type Database } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireConsentDecisionAuthority, requireGuardianOnLearner, requireStaffOnLearner } from "../lib/authz.js";
import { authorizeIepAction, IEP_DENIED_MESSAGE } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { linkedSignatureIssues } from "../domain/consent.js";
import { retriggerPlanSagas } from "../lib/apply-saga-runner.js";
import {
  decideIepConsentSchema,
  getIepConsentSchema,
  listIepLearnerConsentsSchema,
  requestIepConsentSchema,
  revokeIepConsentSchema,
} from "./schemas.js";

/** Whether the consent's plan (when known) has recorded a rights transfer. */
async function planRightsTransferred(db: Database, planId: string | null): Promise<boolean> {
  if (!planId) return false;
  const [plan] = await db.select({ rightsTransferredAt: spedIepPlans.rightsTransferredAt }).from(spedIepPlans).where(eq(spedIepPlans.id, planId));
  return !!plan?.rightsTransferredAt;
}

export function registerConsentsRoutes(app: FastifyInstance, db: Database): void {
  app.post(
    "/api/iep/learners/:learnerId/consents",
    { schema: requestIepConsentSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as { kind: string; consentText: string; planId?: string; versionId?: string; language?: string };
      const access = await authorizeIepAction(req, reply, db, "consent.request", { learnerId: learnerId });
      if (!access) return;
      if (!access.learner) return reply.status(403).send({ error: IEP_DENIED_MESSAGE, code: "IEP_CAPABILITY_REQUIRED" });
      const { learner } = access;
      if (!learner.schoolId) return reply.status(400).send({ error: "Learner has no school assignment.", code: "no_school_assignment" });

      const [row] = await db
        .insert(spedConsents)
        .values({
          tenantId: learner.tenantId,
          districtId: learner.tenantId,
          schoolId: learner.schoolId,
          learnerId: learner.id,
          planId: body.planId,
          versionId: body.versionId,
          kind: body.kind,
          state: "pending",
          consentText: body.consentText,
          requestedAt: new Date(),
          requestedBy: claims.sub,
          language: body.language ?? "en",
          createdBy: claims.sub,
        })
        .returning();

      await emitIepAudit({ db, request: req, eventType: "IEP_CONSENT_REQUESTED", tenantId: learner.tenantId, learnerId: learner.id, resourceId: row!.id, resourceType: "sped_consent", details: { kind: body.kind } });
      return reply.status(201).send(row);
    },
  );

  app.get(
    "/api/iep/learners/:learnerId/consents",
    { schema: listIepLearnerConsentsSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const staffAccess = await requireStaffOnLearner(db, claims, learnerId, "iep_consent_list", { supportReason: supportReasonFrom(req) });
      const guardianAccess = staffAccess.allow ? staffAccess : await requireGuardianOnLearner(db, claims, learnerId);
      if (!staffAccess.allow && !guardianAccess.allow) return reply.status(403).send({ error: "Forbidden" });

      const rows = await db.select().from(spedConsents).where(eq(spedConsents.learnerId, learnerId)).orderBy(desc(spedConsents.createdAt));
      return reply.send(rows);
    },
  );

  app.get(
    "/api/iep/consents/:id",
    { schema: getIepConsentSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const [consent] = await db.select().from(spedConsents).where(and(eq(spedConsents.id, id), eq(spedConsents.tenantId, claims.tenantId ?? "")));
      if (!consent) return reply.status(404).send({ error: "Not found" });
      const staffAccess = await requireStaffOnLearner(db, claims, consent.learnerId, "iep_consent_read", { supportReason: supportReasonFrom(req) });
      const guardianAccess = staffAccess.allow ? staffAccess : await requireGuardianOnLearner(db, claims, consent.learnerId);
      if (!staffAccess.allow && !guardianAccess.allow) return reply.status(403).send({ error: "Forbidden" });
      return reply.send(consent);
    },
  );

  app.post(
    "/api/iep/consents/:id/decision",
    { schema: decideIepConsentSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as { decision: "granted" | "declined"; decisionMethod?: string; linkedSignatureId?: string };
      const [consent] = await db.select().from(spedConsents).where(and(eq(spedConsents.id, id), eq(spedConsents.tenantId, claims.tenantId ?? "")));
      if (!consent) return reply.status(404).send({ error: "Not found" });

      // Grant and decline follow the exact same authorized path; declining
      // is never gated behind extra confirmation. Decision authority is
      // guardian-only, or eligible-student-only once the plan's rights have
      // transferred.
      const rightsTransferred = await planRightsTransferred(db, consent.planId);
      const access = await requireConsentDecisionAuthority(db, claims, consent.learnerId, rightsTransferred, { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      if (consent.state !== "pending") {
        return reply.status(409).send({ error: `Consent already ${consent.state}.`, code: "already_decided" });
      }

      if (body.linkedSignatureId) {
        const [sig] = await db.select().from(spedSignatures).where(eq(spedSignatures.id, body.linkedSignatureId));
        const issues = linkedSignatureIssues(
          sig ? { consentEstablishing: sig.consentEstablishing, signerPersonId: sig.signerPersonId, validity: sig.validity as "valid" | "voided" } : null,
          claims.sub,
        );
        if (issues.length > 0) {
          return reply.status(400).send({ error: "Linked signature cannot establish this consent.", code: issues[0], issues });
        }
      }

      const decided = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(spedConsents)
          .set({
            state: body.decision,
            decidedByPersonId: claims.sub,
            decidedAt: new Date(),
            decisionMethod: body.decisionMethod ?? (body.linkedSignatureId ? "signature" : "app"),
            linkedSignatureId: body.linkedSignatureId,
            updatedBy: claims.sub,
            updatedAt: new Date(),
          })
          .where(and(eq(spedConsents.id, id), eq(spedConsents.state, "pending")))
          .returning();
        if (row) {
          await enqueueOutboxEvent(tx, {
            eventType: EVENTS.IEP_CONSENT_DECIDED,
            tenantId: consent.tenantId,
            learnerId: consent.learnerId,
            correlationId: req.id,
            payload: { consentId: id, kind: consent.kind, decision: body.decision },
          });
        }
        return row;
      });
      if (!decided) return reply.status(409).send({ error: "Consent already decided.", code: "already_decided" });

      await emitIepAudit({ db, request: req, eventType: "IEP_CONSENT_DECIDED", tenantId: consent.tenantId, learnerId: consent.learnerId, resourceId: id, resourceType: "sped_consent", details: { decision: body.decision, kind: consent.kind } });

      // A granted consent may be exactly the chain-blocking step an open
      // recommendation on this plan was waiting on — re-evaluate now rather
      // than only at the next manual saga-resume call.
      if (body.decision === "granted" && consent.planId) {
        await retriggerPlanSagas(db, consent.planId, req.id).catch((err) => {
          req.log.error({ err: String(err), planId: consent.planId }, "[iep-svc] saga re-trigger after consent decision failed");
        });
      }
      return reply.send(decided);
    },
  );

  app.post(
    "/api/iep/consents/:id/revoke",
    { schema: revokeIepConsentSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as { reason: string };
      const [consent] = await db.select().from(spedConsents).where(and(eq(spedConsents.id, id), eq(spedConsents.tenantId, claims.tenantId ?? "")));
      if (!consent) return reply.status(404).send({ error: "Not found" });
      const rightsTransferred = await planRightsTransferred(db, consent.planId);
      const access = await requireConsentDecisionAuthority(db, claims, consent.learnerId, rightsTransferred, { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      if (consent.state !== "granted") {
        return reply.status(409).send({ error: "Only a granted consent can be revoked.", code: "not_granted" });
      }

      const revoked = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(spedConsents)
          .set({ state: "revoked", revokedAt: new Date(), revocationReason: body.reason, updatedBy: claims.sub, updatedAt: new Date() })
          .where(and(eq(spedConsents.id, id), eq(spedConsents.state, "granted")))
          .returning();
        if (row) {
          await enqueueOutboxEvent(tx, {
            eventType: EVENTS.IEP_CONSENT_DECIDED,
            tenantId: consent.tenantId,
            learnerId: consent.learnerId,
            correlationId: req.id,
            payload: { consentId: id, kind: consent.kind, decision: "revoked" },
          });
        }
        return row;
      });
      if (!revoked) return reply.status(409).send({ error: "Only a granted consent can be revoked.", code: "not_granted" });

      await emitIepAudit({ db, request: req, eventType: "IEP_CONSENT_REVOKED", tenantId: consent.tenantId, learnerId: consent.learnerId, resourceId: id, resourceType: "sped_consent", details: { reason: body.reason } });
      return reply.send(revoked);
    },
  );
}
