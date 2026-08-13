/**
 * Signature routes. A signature binds to the version's EXACT current
 * content hash (`versionHash` must match `sped_iep_versions.content_hash`,
 * 409 otherwise) and never establishes consent unless the signed language
 * itself does (`consentEstablishing`, caller-declared and audited — never
 * inferred). `authorityBasis` comes from an ACTIVE team membership matching
 * the exact signing role, or the verified guardian relationship for a
 * `parent_guardian` signer — never from a bare role claim. `ip`/`user-agent`
 * are stored ONLY as sha256 hashes.
 */
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { spedIepVersions, spedSignatures, spedTeamMemberships, type Database } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireGuardianOnLearner, requireStaffOnLearner } from "../lib/authz.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { retriggerPlanSagas } from "../lib/apply-saga-runner.js";
import { hashOrNull } from "../lib/signatures.js";
import { guardianAuthorityBasis, resolveTeamAuthorityBasis, versionHashMismatch } from "../domain/signatures.js";
import { createIepSignatureSchema, getIepVersionSignatureStatusSchema, listIepVersionSignaturesSchema } from "./schemas.js";

export function registerSignaturesRoutes(app: FastifyInstance, db: Database): void {
  app.post(
    "/api/iep/versions/:versionId/signatures",
    { schema: createIepSignatureSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { versionId } = req.params as { versionId: string };
      const body = req.body as {
        signerRole: string;
        intent: string;
        consentEstablishing?: boolean;
        signedText: string;
        signatureKind: string;
        typedName?: string;
        drawnSignatureDocumentId?: string;
        externalEnvelopeId?: string;
        versionHash: string;
        stepUpVerified?: boolean;
      };
      const [version] = await db.select().from(spedIepVersions).where(and(eq(spedIepVersions.id, versionId), eq(spedIepVersions.tenantId, claims.tenantId ?? "")));
      if (!version) return reply.status(404).send({ error: "Not found" });

      // A `parent_guardian` signer authorizes off the verified GUARDIAN
      // relationship (requireGuardianOnLearner) — never off staff
      // membership, which a bare guardian never holds. Every other signer
      // role is unchanged: staff authority (requireStaffOnLearner), then
      // matched against an ACTIVE team membership for the exact role below.
      // Gating every signer behind requireStaffOnLearner FIRST (the prior
      // bug) stripped the guardian relationship before the parent_guardian
      // branch below could ever see it — this module's own doc comment
      // ("...OR the verified guardian relationship for a parent_guardian
      // signer") describes the behavior restored here.
      const isGuardianSigner = body.signerRole === "parent_guardian";
      const access = isGuardianSigner
        ? await requireGuardianOnLearner(db, claims, version.learnerId, { supportReason: supportReasonFrom(req) })
        : await requireStaffOnLearner(db, claims, version.learnerId, "iep_signature_create", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      if (versionHashMismatch(body.versionHash, version.contentHash)) {
        await emitIepAudit({ db, request: req, eventType: "IEP_SIGNATURE_REJECTED", tenantId: version.tenantId, learnerId: version.learnerId, resourceId: versionId, details: { reason: "version_hash_mismatch" } });
        return reply.status(409).send({ error: "The version's content has changed since it was presented for signature.", code: "version_hash_mismatch" });
      }

      let authorityBasis: string | null = null;
      if (isGuardianSigner) {
        if (access.relationships.includes("guardian")) authorityBasis = guardianAuthorityBasis();
      } else {
        const memberships = await db
          .select({ role: spedTeamMemberships.role, relationshipBasis: spedTeamMemberships.relationshipBasis })
          .from(spedTeamMemberships)
          .where(and(eq(spedTeamMemberships.planId, version.planId), eq(spedTeamMemberships.personId, claims.sub), eq(spedTeamMemberships.state, "active")));
        authorityBasis = resolveTeamAuthorityBasis(body.signerRole, memberships);
      }
      if (!authorityBasis) {
        return reply.status(403).send({ error: "No active authority for the requested signing role.", code: "no_signing_authority" });
      }

      const signature = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(spedSignatures)
          .values({
            tenantId: version.tenantId,
            districtId: version.districtId,
            schoolId: version.schoolId,
            learnerId: version.learnerId,
            planId: version.planId,
            versionId,
            versionHash: version.contentHash,
            signerPersonId: claims.sub,
            signerRole: body.signerRole,
            authorityBasis,
            intent: body.intent,
            consentEstablishing: body.consentEstablishing ?? false,
            signedText: body.signedText,
            signatureKind: body.signatureKind,
            typedName: body.typedName,
            drawnSignatureDocumentId: body.drawnSignatureDocumentId,
            externalEnvelopeId: body.externalEnvelopeId,
            signedAt: new Date(),
            ipHash: hashOrNull((req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() ?? req.ip),
            userAgentHash: hashOrNull(req.headers["user-agent"]),
            stepUpVerified: body.stepUpVerified ?? false,
            validity: "valid",
            createdBy: claims.sub,
          })
          .returning();
        await enqueueOutboxEvent(tx, {
          eventType: EVENTS.IEP_SIGNATURE_CAPTURED,
          tenantId: version.tenantId,
          learnerId: version.learnerId,
          correlationId: req.id,
          payload: { signatureId: row!.id, versionId, signerRole: body.signerRole, intent: body.intent, consentEstablishing: row!.consentEstablishing },
        });
        return row!;
      });

      await emitIepAudit({ db, request: req, eventType: "IEP_SIGNATURE_CREATED", tenantId: version.tenantId, learnerId: version.learnerId, resourceId: signature.id, resourceType: "sped_signature", details: { versionId, signerRole: body.signerRole } });

      // A captured signature may be exactly what a `waiting_signatures`
      // apply saga on this plan needed to complete its required set.
      await retriggerPlanSagas(db, version.planId, req.id).catch((err) => {
        req.log.error({ err: String(err), planId: version.planId }, "[iep-svc] saga re-trigger after signature capture failed");
      });
      return reply.status(201).send(signature);
    },
  );

  app.get(
    "/api/iep/versions/:versionId/signatures",
    { schema: listIepVersionSignaturesSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { versionId } = req.params as { versionId: string };
      const [version] = await db.select().from(spedIepVersions).where(and(eq(spedIepVersions.id, versionId), eq(spedIepVersions.tenantId, claims.tenantId ?? "")));
      if (!version) return reply.status(404).send({ error: "Not found" });
      const access = await requireStaffOnLearner(db, claims, version.learnerId, "iep_signature_list", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const rows = await db.select().from(spedSignatures).where(eq(spedSignatures.versionId, versionId));
      return reply.send(rows);
    },
  );

  app.get(
    "/api/iep/versions/:versionId/signature-status",
    { schema: getIepVersionSignatureStatusSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { versionId } = req.params as { versionId: string };
      const [version] = await db.select().from(spedIepVersions).where(and(eq(spedIepVersions.id, versionId), eq(spedIepVersions.tenantId, claims.tenantId ?? "")));
      if (!version) return reply.status(404).send({ error: "Not found" });
      const access = await requireStaffOnLearner(db, claims, version.learnerId, "iep_signature_status", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const [requiredMemberships, signatures] = await Promise.all([
        db.select().from(spedTeamMemberships).where(and(eq(spedTeamMemberships.planId, version.planId), eq(spedTeamMemberships.state, "active"), eq(spedTeamMemberships.signatureRequired, true))),
        db.select().from(spedSignatures).where(and(eq(spedSignatures.versionId, versionId), eq(spedSignatures.validity, "valid"))),
      ]);
      const signedPersonIds = new Set(signatures.map((s) => s.signerPersonId));
      const required = requiredMemberships.map((m) => ({
        personId: m.personId,
        role: m.role,
        signed: signedPersonIds.has(m.personId),
      }));
      return reply.send({
        versionId,
        contentHash: version.contentHash,
        required,
        complete: required.every((r) => r.signed),
        collectedCount: signatures.length,
      });
    },
  );
}
