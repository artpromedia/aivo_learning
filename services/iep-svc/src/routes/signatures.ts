/**
 * Signature routes. A signature binds to the version's EXACT current
 * content hash (`versionHash` must match `sped_iep_versions.content_hash`,
 * 409 otherwise) and never establishes consent unless the signed language
 * itself does (`consentEstablishing`, caller-declared and audited — never
 * inferred). `authorityBasis` comes from an ACTIVE team membership matching
 * the exact signing role, or the verified guardian relationship for a
 * `parent_guardian` signer — never from a bare role claim. `ip`/`user-agent`
 * are stored ONLY as sha256 hashes.
 *
 * B06: a guardian signs as `parent_guardian` only while the learner's rights
 * have NOT transferred at the age of majority (after transfer the eligible
 * student decides), and nobody signs a superseded, historical or voided
 * version. Families read what they are signing through
 * `GET /versions/:id/family-signature-status`, authorized by the same
 * decision right — the staff status read stays staff-only.
 */
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  learnerAccessGrants,
  learnerParents,
  learners,
  spedIepPlans,
  spedIepVersions,
  spedSignatures,
  spedTeamMemberships,
  type Database,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireStaffOnLearner } from "../lib/authz.js";
import { authorizeIepAction } from "../lib/iep-actions.js";
import { evaluateSignerPolicy } from "../lib/signer-policy.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { retriggerPlanSagas } from "../lib/apply-saga-runner.js";
import { hashOrNull } from "../lib/signatures.js";
import { resolveIepLearnerAccess } from "../lib/authz.js";
import { resolveConsentDecisionAuthority } from "../lib/consent-binding.js";
import {
  familySigningRelationship,
  guardianAuthorityBasis,
  resolveTeamAuthorityBasis,
  evaluateSignatureEvidence,
  versionHashMismatch,
  versionNotSignableReason,
} from "../domain/signatures.js";
import { SIGNING_STEP_UP_SCOPE, signingStepUpRequired, verifySigningStepUp } from "../lib/step-up.js";
import {
  createIepSignatureSchema,
  getIepVersionFamilySignatureStatusSchema,
  getIepVersionSignatureStatusSchema,
  listIepVersionSignaturesSchema,
} from "./schemas.js";
import { iepRouteLog } from "../lib/route-log.js";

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

      // `signature.sign` admits the verified guardian / self relationship and
      // NAMED team members (case manager, roster members, current service
      // providers) — never a bare roster teacher or an admin role. Which
      // ROLE the actor may sign as is then matched against an ACTIVE team
      // membership for the exact role below (or the guardian relationship
      // for a parent_guardian signer).
      const isGuardianSigner = body.signerRole === "parent_guardian";
      const access = await authorizeIepAction(req, reply, db, "signature.sign", { learnerId: version.learnerId, planId: version.planId });
      if (!access) return;

      const notSignable = versionNotSignableReason(version.state);
      if (notSignable) {
        await emitIepAudit({ db, request: req, eventType: "IEP_SIGNATURE_REJECTED", tenantId: version.tenantId, learnerId: version.learnerId, resourceId: versionId, details: { reason: notSignable } });
        return reply.status(409).send({ error: "This version is no longer open for signature.", code: "version_not_signable", versionState: version.state });
      }

      // Method evidence is checked by the server, never taken on the
      // caller's word (`domain/signatures.ts`).
      const evidence = evaluateSignatureEvidence(body);
      if (!evidence.ok) {
        await emitIepAudit({ db, request: req, eventType: "IEP_SIGNATURE_REJECTED", tenantId: version.tenantId, learnerId: version.learnerId, resourceId: versionId, details: { reason: evidence.code, signatureKind: body.signatureKind } });
        return reply.status(evidence.status).send({ error: evidence.message, code: evidence.code });
      }

      if (versionHashMismatch(body.versionHash, version.contentHash)) {
        await emitIepAudit({ db, request: req, eventType: "IEP_SIGNATURE_REJECTED", tenantId: version.tenantId, learnerId: version.learnerId, resourceId: versionId, details: { reason: "version_hash_mismatch" } });
        return reply.status(409).send({ error: "The version's content has changed since it was presented for signature.", code: "version_hash_mismatch" });
      }

      let authorityBasis: string | null = null;
      if (isGuardianSigner) {
        // Re-checked at signing time: after an age-of-majority rights
        // transfer the guardian relationship no longer carries the decision.
        const { rightsTransferred } = await resolveConsentDecisionAuthority(db, version);
        if (familySigningRelationship(access.relationships, rightsTransferred) === "guardian") {
          authorityBasis = guardianAuthorityBasis();
        }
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

      // Step-up: the LAST check, because a real grant is single-use — it is
      // spent only once everything else about this signature is in order. A
      // grant that was presented and is not good refuses the signature: the
      // signer believes they stepped up, and a record saying otherwise would
      // be a different act from the one they performed.
      const stepUp = await verifySigningStepUp(req);
      if (stepUp.status === "refused") {
        await emitIepAudit({ db, request: req, eventType: "IEP_SIGNATURE_REJECTED", tenantId: version.tenantId, learnerId: version.learnerId, resourceId: versionId, details: { reason: `step_up_${stepUp.reason}` } });
        return stepUp.reason === "unavailable"
          ? reply.status(503).send({ error: "Step-up could not be verified right now. Nothing was signed — try again.", code: "step_up_unavailable" })
          : reply.status(403).send({ error: "The step-up confirmation is not valid for this signature. Confirm again, then sign.", code: "step_up_invalid", scope: SIGNING_STEP_UP_SCOPE });
      }
      if (stepUp.status === "absent" && signingStepUpRequired()) {
        await emitIepAudit({ db, request: req, eventType: "IEP_SIGNATURE_REJECTED", tenantId: version.tenantId, learnerId: version.learnerId, resourceId: versionId, details: { reason: "step_up_required" } });
        return reply.status(403).send({ error: "Confirm it is you before signing.", code: "step_up_required", scope: SIGNING_STEP_UP_SCOPE });
      }
      const stepUpVerified = stepUp.status === "verified";

      const capture = await db.transaction(async (tx) => {
        // Identity verification can take seconds. Do not hold database locks
        // across that call, but never capture on the pre-verification snapshot.
        // Follow the consent/activation lock order: version before plan.
        const [held] = await tx
          .select({ state: spedIepVersions.state, contentHash: spedIepVersions.contentHash })
          .from(spedIepVersions)
          .where(and(
            eq(spedIepVersions.id, versionId),
            eq(spedIepVersions.tenantId, version.tenantId),
            eq(spedIepVersions.learnerId, version.learnerId),
            eq(spedIepVersions.planId, version.planId),
          ))
          .for("share");
        if (!held) return { code: "missing" } as const;
        const closed = versionNotSignableReason(held.state);
        if (closed) return { code: "version_not_signable", reason: closed, versionState: held.state } as const;
        if (versionHashMismatch(body.versionHash, held.contentHash)) {
          return { code: "version_hash_mismatch", reason: "version_hash_mismatch" } as const;
        }

        // Hold the sources of signing authority until the signature and
        // outbox event commit. A parent may hold a direct, seat or grant link.
        const [learner] = await tx.select({ released: learners.districtReleasedAt }).from(learners)
          .where(and(eq(learners.id, version.learnerId), eq(learners.tenantId, version.tenantId)))
          .for("share");
        if (!learner) return { code: "missing" } as const;
        let currentBasis: string | null = null;
        if (isGuardianSigner) {
          await tx.select({ id: spedIepPlans.id }).from(spedIepPlans)
            .where(and(eq(spedIepPlans.tenantId, version.tenantId), eq(spedIepPlans.learnerId, version.learnerId)))
            .for("share");
          await tx.select({ id: learnerParents.id }).from(learnerParents)
            .where(and(eq(learnerParents.learnerId, version.learnerId), eq(learnerParents.userId, claims.sub)))
            .for("share");
          await tx.select({ id: learnerAccessGrants.id }).from(learnerAccessGrants)
            .where(and(eq(learnerAccessGrants.learnerId, version.learnerId), eq(learnerAccessGrants.userId, claims.sub)))
            .for("share");
          const { rightsTransferred } = await resolveConsentDecisionAuthority(tx, version);
          const current = await resolveIepLearnerAccess(tx as unknown as Database, claims, version.learnerId, { planId: version.planId });
          if (current.allow && familySigningRelationship(current.relationships, rightsTransferred) === "guardian") {
            currentBasis = guardianAuthorityBasis();
          }
        } else {
          const active = await tx
            .select({ role: spedTeamMemberships.role, relationshipBasis: spedTeamMemberships.relationshipBasis, expiresAt: spedTeamMemberships.expiresAt })
            .from(spedTeamMemberships)
            .where(and(
              eq(spedTeamMemberships.tenantId, version.tenantId),
              eq(spedTeamMemberships.learnerId, version.learnerId),
              eq(spedTeamMemberships.planId, version.planId),
              eq(spedTeamMemberships.personId, claims.sub),
              eq(spedTeamMemberships.role, body.signerRole),
              eq(spedTeamMemberships.state, "active"),
            ))
            .for("share");
          if (!learner.released || body.signerRole === "eligible_student") {
            currentBasis = resolveTeamAuthorityBasis(body.signerRole, active.filter((m) => !m.expiresAt || m.expiresAt.getTime() > Date.now()));
          }
        }
        if (!currentBasis) return { code: "no_signing_authority", reason: "no_signing_authority" } as const;

        const [row] = await tx
          .insert(spedSignatures)
          .values({
            tenantId: version.tenantId,
            districtId: version.districtId,
            schoolId: version.schoolId,
            learnerId: version.learnerId,
            planId: version.planId,
            versionId,
            versionHash: held.contentHash,
            signerPersonId: claims.sub,
            signerRole: body.signerRole,
            authorityBasis: currentBasis,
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
            // True only when identity-svc verified and consumed an
            // `iep:sign` grant for this person and login session just above.
            // A `stepUpVerified: true` in the request body is the caller's
            // claim, and a claim is never stored as verification.
            stepUpVerified,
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
        return { signature: row! };
      });

      if ("code" in capture) {
        if (capture.code === "missing") return reply.status(404).send({ error: "Not found" });
        await emitIepAudit({ db, request: req, eventType: "IEP_SIGNATURE_REJECTED", tenantId: version.tenantId, learnerId: version.learnerId, resourceId: versionId, details: { reason: capture.reason } });
        if (capture.code === "no_signing_authority") {
          return reply.status(403).send({ error: "No active authority for the requested signing role.", code: capture.code });
        }
        if (capture.code === "version_not_signable") {
          return reply.status(409).send({ error: "This version is no longer open for signature.", code: capture.code, versionState: capture.versionState });
        }
        return reply.status(409).send({ error: "The version's content has changed since it was presented for signature.", code: capture.code });
      }
      const { signature } = capture;
      await emitIepAudit({ db, request: req, eventType: "IEP_SIGNATURE_CREATED", tenantId: version.tenantId, learnerId: version.learnerId, resourceId: signature.id, resourceType: "sped_signature", details: { versionId, signerRole: body.signerRole, signatureKind: body.signatureKind, stepUpVerified, ...(stepUp.status === "verified" && stepUp.jti ? { stepUpGrantId: stepUp.jti } : {}), ...(body.stepUpVerified && !stepUpVerified ? { stepUpAssertionDiscarded: true } : {}) } });

      // A captured signature may be exactly what a `waiting_signatures`
      // apply saga on this plan needed to complete its required set.
      await retriggerPlanSagas(db, version.planId, req.id).catch((err) => {
        iepRouteLog.logger.error({ err, planId: version.planId }, "[iep-svc] saga re-trigger after signature capture failed");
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

      // The shared signer policy (`lib/signer-policy.ts`) — the same verdict
      // the activation gate and the amendment saga act on: a required signer
      // counts only with a valid signature on this EXACT content hash, in the
      // role they still hold. A signature captured before an edit shows as
      // `resignRequired`, never as signed.
      const policy = await evaluateSignerPolicy(db, { planId: version.planId, versionId, contentHash: version.contentHash });
      return reply.send({
        versionId,
        contentHash: version.contentHash,
        required: policy.required.map((r) => ({ personId: r.personId, role: r.role, signed: r.signed, resignRequired: r.resignRequired })),
        complete: policy.complete,
        collectedCount: policy.currentValidCount,
        staleCount: policy.staleValidCount,
      });
    },
  );

  /**
   * B06 — the family's signing projection. Admits exactly the person who
   * holds the family decision right on this learner (guardian before an
   * age-of-majority transfer, the eligible student after), re-resolved on
   * every read. Returns the exact content hash a signature must present, the
   * role the caller signs as, whether the version is open for signature, and
   * the caller's OWN signatures — never other signers, team roster or
   * staff-only metadata. Missing version → 404; no decision right → 403
   * IEP_CAPABILITY_REQUIRED (same body as every IEP denial).
   */
  app.get(
    "/api/iep/versions/:versionId/family-signature-status",
    { schema: getIepVersionFamilySignatureStatusSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { versionId } = req.params as { versionId: string };
      reply.header("cache-control", "private, no-store");
      const [version] = await db.select().from(spedIepVersions).where(and(eq(spedIepVersions.id, versionId), eq(spedIepVersions.tenantId, claims.tenantId ?? "")));
      if (!version) return reply.status(404).send({ error: "Not found" });

      const decision = await resolveIepLearnerAccess(db, claims, version.learnerId);
      const { rightsTransferred } = await resolveConsentDecisionAuthority(db, version);
      const relationship = decision.allow ? familySigningRelationship(decision.relationships, rightsTransferred) : null;
      if (!relationship) {
        await emitIepAudit({
          db,
          request: req,
          eventType: "IEP_ACCESS_DENIED",
          tenantId: claims.tenantId ?? null,
          learnerId: version.learnerId,
          details: { action: "signature.family_status", reason: decision.allow ? (rightsTransferred ? "rights_transferred" : "not_family_decision_holder") : decision.reason },
        });
        return reply.status(403).send({ error: "You do not have access to this IEP action.", code: "IEP_CAPABILITY_REQUIRED" });
      }

      // The role the caller signs as: the guardian line, or the eligible
      // student's own ACTIVE membership (the sign route requires one).
      const myMemberships = await db
        .select({ role: spedTeamMemberships.role, signatureRequired: spedTeamMemberships.signatureRequired })
        .from(spedTeamMemberships)
        .where(and(eq(spedTeamMemberships.planId, version.planId), eq(spedTeamMemberships.personId, claims.sub), eq(spedTeamMemberships.state, "active")));
      const signerRole =
        relationship === "guardian"
          ? "parent_guardian"
          : (myMemberships.find((m) => m.role === "eligible_student")?.role ?? null);
      const notSignable = versionNotSignableReason(version.state);

      const mine = await db
        .select({
          id: spedSignatures.id,
          signerRole: spedSignatures.signerRole,
          intent: spedSignatures.intent,
          signatureKind: spedSignatures.signatureKind,
          consentEstablishing: spedSignatures.consentEstablishing,
          signedAt: spedSignatures.signedAt,
          validity: spedSignatures.validity,
          versionHash: spedSignatures.versionHash,
        })
        .from(spedSignatures)
        .where(and(eq(spedSignatures.versionId, versionId), eq(spedSignatures.signerPersonId, claims.sub)));
      // "Signed" means signed on the content as it is NOW. A valid signature
      // captured against earlier content stays on the caller's record (with
      // the hash it was captured against) and surfaces as a re-sign
      // requirement — it does not close the signing action.
      const valid = mine.filter((s) => s.validity === "valid" && s.versionHash === version.contentHash);
      const resignRequired = valid.length === 0 && mine.some((s) => s.validity === "valid" && s.versionHash !== version.contentHash);

      return reply.send({
        versionId,
        versionNumber: version.versionNumber,
        versionState: version.state,
        /** The exact hash a new signature must present as `versionHash`. */
        contentHash: version.contentHash,
        relationship,
        signerRole,
        signatureRequired: relationship === "guardian" ? true : myMemberships.some((m) => m.role === signerRole && m.signatureRequired),
        signable: !notSignable && signerRole !== null && valid.length === 0,
        notSignableReason: notSignable ?? (signerRole === null ? "no_signing_role" : valid.length > 0 ? "already_signed" : null),
        signed: valid.length > 0,
        resignRequired,
        mySignatures: mine.map((s) => ({ ...s, signedAt: s.signedAt instanceof Date ? s.signedAt.toISOString() : s.signedAt })),
        asOf: new Date().toISOString(),
      });
    },
  );
}
