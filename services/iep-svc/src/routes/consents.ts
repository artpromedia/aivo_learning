/**
 * Consent routes. Decisions (grant/decline/revoke) are GUARDIAN-ONLY
 * (`requireGuardianDecisionAuthority` — see `domain/consent.ts` for why this
 * service does not yet honor an eligible-student rights-transfer path).
 * Grant and decline are the SAME code path with no added friction for
 * decline. Consent is never inferred from a signature unless the exact
 * signature cited establishes consent (`linkedSignatureIssues`).
 */
import { and, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { spedConsents, spedSignatures, type Database } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireGuardianDecisionAuthority, requireStaffOnLearner } from "../lib/authz.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { linkedSignatureIssues } from "../domain/consent.js";
import {
  decideIepConsentSchema,
  getIepConsentSchema,
  listIepLearnerConsentsSchema,
  requestIepConsentSchema,
  revokeIepConsentSchema,
} from "./schemas.js";

export function registerConsentsRoutes(app: FastifyInstance, db: Database): void {
  app.post(
    "/api/iep/learners/:learnerId/consents",
    { schema: requestIepConsentSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as { kind: string; consentText: string; planId?: string; versionId?: string; language?: string };
      const access = await requireStaffOnLearner(db, claims, learnerId, "iep_consent_request", { supportReason: supportReasonFrom(req) });
      if (!access.allow || !access.learner) return reply.status(403).send({ error: "Forbidden" });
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
      const guardianAccess = staffAccess.allow ? staffAccess : await requireGuardianDecisionAuthority(db, claims, learnerId);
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
      const guardianAccess = staffAccess.allow ? staffAccess : await requireGuardianDecisionAuthority(db, claims, consent.learnerId);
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

      // GUARDIAN-ONLY — grant and decline follow the exact same authorized
      // path; declining is never gated behind extra confirmation.
      const access = await requireGuardianDecisionAuthority(db, claims, consent.learnerId, { supportReason: supportReasonFrom(req) });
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
      const access = await requireGuardianDecisionAuthority(db, claims, consent.learnerId, { supportReason: supportReasonFrom(req) });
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
