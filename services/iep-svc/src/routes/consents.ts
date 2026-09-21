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
import { and, desc, eq, inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  spedConsents,
  spedIepPlans,
  spedIepVersions,
  spedRecommendations,
  spedSignatures,
  type Database,
  type SpedConsentRow,
} from "@aivo/db";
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

/**
 * The recommendation a consent was collected for, as the consent's OWN
 * readers may see it (D03 §2 / A08). The list and read routes below admit a
 * guardian on the learner, and the recommendation routes do not — so this is
 * the one guardian-readable view of the exact change a consent decides, and
 * it travels only on a consent row that reader is already authorized to
 * read. Evidence refs stay off it (the count is the honest claim; the
 * citations are staff material) and so does the requesting user's id —
 * `origin` names the responsible source. `patches` is the recommendation's
 * own array, unchanged, so the client prints the exact from→to values under
 * their canonical labels.
 */
export interface ConsentBoundChange {
  recommendationId: string;
  title: string;
  rationale: string;
  origin: string;
  state: string;
  materiality: string;
  impact: string;
  baseVersionId: string;
  /** `sped_iep_versions.version_number` of the base; `null` when that row is missing. */
  baseVersionNumber: number | null;
  patches: unknown[];
  evidenceCount: number;
  createdAt: string;
}

export type ConsentWithBoundChange = SpedConsentRow & { boundChange: ConsentBoundChange | null };

/**
 * Serializes consent rows for the wire — the list, the single read, and the
 * decision and revoke responses all answer with this ONE shape, so a client
 * that replaces a listed row with a decision's response never loses the
 * change it was showing. Every row gains `boundChange` — `null` when the
 * consent is unbound, and ALSO `null` when the linked row is not in the same
 * tenant AND for the same learner as the consent itself. The request route
 * refuses such a link, but the read path re-checks it per row (never
 * trusting the id column alone), so a foreign recommendation is never
 * exposed and a dangling one never 500s. Two batched reads per call
 * (recommendations, then their base versions), not one pair per row.
 */
export async function attachBoundChanges(db: Database, rows: SpedConsentRow[]): Promise<ConsentWithBoundChange[]> {
  const linkedIds = [...new Set(rows.map((row) => row.linkedRecommendationId).filter((id): id is string => !!id))];
  const recommendations =
    linkedIds.length === 0
      ? []
      : await db
          .select({
            id: spedRecommendations.id,
            tenantId: spedRecommendations.tenantId,
            learnerId: spedRecommendations.learnerId,
            title: spedRecommendations.title,
            rationale: spedRecommendations.rationale,
            origin: spedRecommendations.origin,
            state: spedRecommendations.state,
            materiality: spedRecommendations.materiality,
            impact: spedRecommendations.impact,
            baseVersionId: spedRecommendations.baseVersionId,
            patches: spedRecommendations.patches,
            evidence: spedRecommendations.evidence,
            createdAt: spedRecommendations.createdAt,
          })
          .from(spedRecommendations)
          .where(inArray(spedRecommendations.id, linkedIds));
  const baseVersionIds = [...new Set(recommendations.map((rec) => rec.baseVersionId))];
  const versions =
    baseVersionIds.length === 0
      ? []
      : await db
          .select({ id: spedIepVersions.id, versionNumber: spedIepVersions.versionNumber })
          .from(spedIepVersions)
          .where(inArray(spedIepVersions.id, baseVersionIds));
  const versionNumberById = new Map(versions.map((version) => [version.id, version.versionNumber]));
  const recommendationById = new Map(recommendations.map((rec) => [rec.id, rec]));

  return rows.map((consent) => {
    const rec = consent.linkedRecommendationId ? recommendationById.get(consent.linkedRecommendationId) : undefined;
    if (!rec || rec.tenantId !== consent.tenantId || rec.learnerId !== consent.learnerId) {
      return { ...consent, boundChange: null };
    }
    return {
      ...consent,
      boundChange: {
        recommendationId: rec.id,
        title: rec.title,
        rationale: rec.rationale,
        origin: rec.origin,
        state: rec.state,
        materiality: rec.materiality,
        impact: rec.impact,
        baseVersionId: rec.baseVersionId,
        baseVersionNumber: versionNumberById.get(rec.baseVersionId) ?? null,
        patches: Array.isArray(rec.patches) ? rec.patches : [],
        evidenceCount: Array.isArray(rec.evidence) ? rec.evidence.length : 0,
        createdAt: rec.createdAt.toISOString(),
      },
    };
  });
}

export function registerConsentsRoutes(app: FastifyInstance, db: Database): void {
  app.post(
    "/api/iep/learners/:learnerId/consents",
    { schema: requestIepConsentSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as {
        kind: string;
        consentText: string;
        planId?: string;
        versionId?: string;
        language?: string;
        linkedRecommendationId?: string;
      };
      const access = await authorizeIepAction(req, reply, db, "consent.request", { learnerId: learnerId });
      if (!access) return;
      if (!access.learner) return reply.status(403).send({ error: IEP_DENIED_MESSAGE, code: "IEP_CAPABILITY_REQUIRED" });
      const { learner } = access;
      if (!learner.schoolId) return reply.status(400).send({ error: "Learner has no school assignment.", code: "no_school_assignment" });

      // A linked consent binds to the EXACT recommendation + base version
      // (F11): the material chain's parent_consent step is satisfied only by
      // a granted amendment consent carrying this binding, so the reference
      // is validated here — a dangling/foreign/mismatched link is refused,
      // never silently stored. plan/version default from the recommendation
      // so the stored row always carries the exact content the family is
      // being asked about.
      let planId = body.planId;
      let versionId = body.versionId;
      if (body.linkedRecommendationId) {
        // The shared uuidString body schema only enforces non-empty — refuse
        // a malformed id here (400) instead of 500ing on the uuid cast.
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.linkedRecommendationId)) {
          return reply.status(400).send({ error: "linkedRecommendationId must be a uuid.", code: "invalid_linked_recommendation" });
        }
        const [rec] = await db
          .select()
          .from(spedRecommendations)
          .where(and(eq(spedRecommendations.id, body.linkedRecommendationId), eq(spedRecommendations.tenantId, learner.tenantId)));
        const issue = !rec
          ? "linkedRecommendationId does not reference a recommendation in this tenant."
          : rec.learnerId !== learner.id
            ? "linkedRecommendationId references a recommendation for a different learner."
            : planId && planId !== rec.planId
              ? "planId does not match the linked recommendation's plan."
              : versionId && versionId !== rec.baseVersionId
                ? "versionId does not match the linked recommendation's base version."
                : null;
        if (issue) return reply.status(400).send({ error: issue, code: "invalid_linked_recommendation" });
        planId = planId ?? rec!.planId;
        versionId = versionId ?? rec!.baseVersionId;
      }

      const [row] = await db
        .insert(spedConsents)
        .values({
          tenantId: learner.tenantId,
          districtId: learner.tenantId,
          schoolId: learner.schoolId,
          learnerId: learner.id,
          planId,
          versionId,
          linkedRecommendationId: body.linkedRecommendationId,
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
      return reply.send(await attachBoundChanges(db, rows));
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
      const [withBoundChange] = await attachBoundChanges(db, [consent]);
      return reply.send(withBoundChange);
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
      // The same row shape the reads carry, serialized AFTER the re-trigger so
      // `boundChange.state` on the response is the recommendation's state
      // once this decision has been accounted for — the decider is already
      // authorized on this learner, so the bound change is theirs to read.
      const [decidedWithBoundChange] = await attachBoundChanges(db, [decided]);
      return reply.send(decidedWithBoundChange);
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
      // Same row shape as the reads and the decision response (see above).
      const [revokedWithBoundChange] = await attachBoundChanges(db, [revoked]);
      return reply.send(revokedWithBoundChange);
    },
  );
}
