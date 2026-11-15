/**
 * Consent routes. Decisions (grant/decline/revoke) require consent-decision
 * authority (`requireConsentDecisionAuthority`): guardian-only until the
 * plan's `rightsTransferredAt` is set, then eligible-student-only (34
 * C.F.R. §300.520) — the guardian keeps a VIEW path
 * (`requireGuardianOnLearner`, used by the list/read routes below) but loses
 * decision authority. Grant and decline are the SAME code path with no
 * added friction for decline. Consent is never inferred from a signature
 * unless the exact signature cited establishes consent
 * (`linkedSignatureIssues`) — and was captured on THIS consent's own
 * learner / plan / version (a sibling's or another plan's signature is
 * refused exactly like an unknown id).
 *
 * Reference binding (C07): every `planId` / `versionId` /
 * `linkedRecommendationId` a request names — for EVERY consent kind — is
 * resolved by `lib/consent-binding.ts` inside the authenticated tenant and
 * the authorized learner (a version must be of the same plan; contradictory
 * ids are refused, canonical ids derived server-side), and the same
 * resolver re-verifies the stored binding and the CURRENT decision
 * authority on grant / decline / revoke. Decision authority is a
 * learner-level fact over the learner's OWN plans — a consent without a
 * plan never bypasses an applicable rights transfer, and a stored plan that
 * is not this learner's is never consulted. `sped_consents` additionally
 * carries composite FKs (migration 0285) so a foreign plan/version is
 * unstorable even if a future write path forgets.
 *
 * Decisions are check-and-act in ONE transaction: the consent row is locked
 * `FOR UPDATE`, then the cited signature row (when one is named), the bound
 * version row AND the learner's plan rows `FOR SHARE` — in that order, the
 * same consent → signature → version → plan order the apply saga writes in
 * (consent `FOR SHARE` → void the plan's signatures → UPDATE the versions →
 * UPDATE the plan) and the activation route follows, so no deadlock can
 * form — (a version activation and a rights transfer both UPDATE the plan
 * row; an in-place draft edit UPDATEs the version row's content hash; a
 * material apply voids the plan's signatures — so each serializes against
 * the decision), and authority, replay state and the binding are resolved
 * under those locks right before the UPDATE — no window in which a grant
 * can commit against a version that just became stale (retired, moved
 * past, or edited), a signature that was just voided, or an authority that
 * just moved. A cited signature must also have signed the exact content the
 * consent pins (`linked-signature-stale-content`).
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  spedConsents,
  spedIepPlans,
  spedIepVersions,
  spedRecommendations,
  spedSignatures,
  type Database,
  type SpedConsentRow,
  type SpedSignatureRow,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireConsentDecisionAuthority, requireGuardianOnLearner, requireStaffOnLearner } from "../lib/authz.js";
import { authorizeIepAction, IEP_ACTION_POLICY_VERSION, IEP_DENIED_MESSAGE } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { linkedSignatureIssues } from "../domain/consent.js";
import { retriggerPlanSagas } from "../lib/apply-saga-runner.js";
import {
  CONSENT_REFUSALS,
  consentDecisionRefusal,
  describeConsentBinding,
  resolveConsentBindings,
  resolveConsentDecisionAuthority,
  resolveConsentRequestReferences,
  type ConsentBindingDb,
  type ConsentBindingResolution,
  type ConsentBindingWire,
  type ConsentDecisionAuthorityContext,
  type ConsentRefusal,
} from "../lib/consent-binding.js";
import {
  decideIepConsentSchema,
  getIepConsentSchema,
  listIepLearnerConsentsSchema,
  requestIepConsentSchema,
  revokeIepConsentSchema,
} from "./schemas.js";
import { iepRouteLog } from "../lib/route-log.js";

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

export type ConsentWithBoundChange = SpedConsentRow & { boundChange: ConsentBoundChange | null; binding: ConsentBindingWire | null };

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
 *
 * Every row ALSO gains `binding` (C07) — the server's verdict on the stored
 * plan/version reference (`lib/consent-binding.ts#describeConsentBinding`):
 * `null` when the consent carries no plan or when the stored reference does
 * not resolve inside the consent's own tenant + learner (+ plan), otherwise
 * the bound version's number, the plan's current active version and
 * `state` = `waiting` | `stale` | `null`. No client re-derives staleness.
 */
export async function attachBoundChanges(db: ConsentBindingDb, rows: SpedConsentRow[]): Promise<ConsentWithBoundChange[]> {
  const bindings = await resolveConsentBindings(db, rows);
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
    const resolution = bindings.get(consent.id) ?? { reference: "invalid" as const, plan: null, version: null, activeVersion: null, requestedContentHash: null };
    const rec = consent.linkedRecommendationId ? recommendationById.get(consent.linkedRecommendationId) : undefined;
    if (!rec || rec.tenantId !== consent.tenantId || rec.learnerId !== consent.learnerId) {
      return { ...consent, boundChange: null, binding: describeConsentBinding(consent, resolution, null) };
    }
    return {
      ...consent,
      binding: describeConsentBinding(consent, resolution, rec.state),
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

/** The transaction handle a decision runs in — the same query surface the canonical resolver takes. */
type DecisionTx = Parameters<Parameters<Database["transaction"]>[0]>[0];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** What a decision holds for the rest of its transaction (`lockConsentForDecision`). */
interface ConsentDecisionLocks {
  consent: SpedConsentRow;
  /**
   * The cited `linkedSignatureId` row, held `FOR SHARE` inside the consent's
   * own tenant + learner — `null` when none was cited, the id is malformed,
   * or no such row is this learner's (a sibling's or another plan's id reads
   * exactly like an unknown id). The domain rule (`linkedSignatureIssues`)
   * judges this locked row, never a later re-read.
   */
  signature: SpedSignatureRow | null;
}

/**
 * Lock the consent row (`FOR UPDATE`), then — when the decision cites one —
 * the signature row, then the bound version row and the learner's plan rows
 * in the consent's tenant (`FOR SHARE`) for the rest of the transaction. A
 * version activation (`routes/versions.ts`, the apply saga) and a rights
 * transfer (`routes/plans.ts`) both UPDATE the plan row, an in-place draft
 * edit UPDATEs the version row, and a material apply voids the plan's
 * signatures, so any of them landing concurrently serializes against this
 * decision: whichever commits first is what the other one sees. Returns
 * `null` for an unknown / other-tenant consent (404, nothing locked).
 *
 * LOCK ORDER — consent → signature → version → plan — is the ONE order
 * every writer of these rows takes: the apply saga (`apply-saga-runner.ts`:
 * consent `FOR SHARE` → `create_amendment` voids the plan's signatures
 * (`lib/signatures.ts#voidOpenSignaturesForPlan`, UPDATE `sped_signatures`)
 * → `activateVersion`: UPDATE the versions → UPDATE the plan) and the
 * activation route (`versions.ts`: the plan's consents `FOR SHARE` → the
 * version row `FOR UPDATE` → UPDATE the versions → UPDATE the plan). Taking
 * the plan rows BEFORE the version row here deadlocked with a saga holding
 * the base version and about to update the plan; taking the cited
 * signature AFTER the version and plan rows deadlocked with a saga that had
 * voided that signature and was about to update the base version (a
 * guardian's grant answered 500, or the saga died as a durable `failed`
 * row). With every row taken in the saga's own order no side can hold what
 * the other waits on.
 */
async function lockConsentForDecision(tx: DecisionTx, id: string, tenantId: string, linkedSignatureId?: string): Promise<ConsentDecisionLocks | null> {
  const [consent] = await tx
    .select()
    .from(spedConsents)
    .where(and(eq(spedConsents.id, id), eq(spedConsents.tenantId, tenantId)))
    .for("update");
  if (!consent) return null;
  // The cited SIGNATURE row next (C07): it is a consent reference too, looked
  // up inside the consent's own tenant + learner and held `FOR SHARE` so a
  // concurrent void (a material apply on this plan) serializes with this
  // decision — a void already in flight makes this wait until it commits
  // (the row is then read as `voided` → `linked-signature-voided`, or the
  // binding it superseded as stale); a void arriving second blocks until
  // the decision commits. A malformed id locks nothing and resolves to
  // `null`, exactly like an unknown one.
  const [signature] =
    linkedSignatureId && UUID_RE.test(linkedSignatureId)
      ? await tx
          .select()
          .from(spedSignatures)
          .where(and(eq(spedSignatures.id, linkedSignatureId), eq(spedSignatures.tenantId, consent.tenantId), eq(spedSignatures.learnerId, consent.learnerId)))
          .for("share")
      : [];
  // The bound VERSION row: a draft is edited in place (section / goal /
  // prescription routes rewrite `sped_iep_versions.content_hash` and touch
  // nothing else), so the content pin (0289) is only check-and-act if that
  // row is held. An edit already in flight makes this wait until it commits
  // (the pin is then read as drifted → `CONSENT_BINDING_STALE`); an edit
  // arriving second blocks until the decision commits.
  if (consent.versionId) {
    await tx
      .select({ id: spedIepVersions.id })
      .from(spedIepVersions)
      .where(eq(spedIepVersions.id, consent.versionId))
      .for("share");
  }
  await tx
    .select({ id: spedIepPlans.id })
    .from(spedIepPlans)
    .where(and(eq(spedIepPlans.tenantId, consent.tenantId), eq(spedIepPlans.learnerId, consent.learnerId)))
    .for("share");
  return { consent, signature: signature ?? null };
}

interface ConsentDecisionDenial {
  reason: string;
  authority: ConsentDecisionAuthorityContext;
}

/**
 * Consent-DECISION authority for grant / decline / revoke, resolved from
 * the CURRENT state of the learner's own plans (`resolveConsentDecisionAuthority`)
 * under the locks above — never from the row's stored `plan_id` alone and
 * never from what the caller read earlier. Returns the denial (for the
 * audit row) or `null` when the caller may decide.
 */
async function consentDecisionDenial(tx: DecisionTx, req: FastifyRequest, consent: SpedConsentRow): Promise<ConsentDecisionDenial | null> {
  const claims = req.auth!;
  const authority = await resolveConsentDecisionAuthority(tx, consent);
  const access = await requireConsentDecisionAuthority(tx as unknown as Database, claims, consent.learnerId, authority.rightsTransferred, { supportReason: supportReasonFrom(req) });
  if (access.allow) return null;
  return { reason: access.reason ?? "consent_decision_denied", authority };
}

/**
 * A denial answers `CONSENT_DECISION_DENIED` with the one verbatim message
 * whatever the underlying case (no relationship, or rights transferred to
 * the eligible student) and audits it — reason and transferred plan ids
 * stay on the audit row, never on the wire.
 */
async function replyConsentDecisionDenied(
  req: FastifyRequest,
  reply: FastifyReply,
  db: Database,
  consent: SpedConsentRow,
  action: "consent.decide" | "consent.revoke",
  denial: ConsentDecisionDenial,
): Promise<void> {
  await emitIepAudit({
    db,
    request: req,
    eventType: "IEP_ACCESS_DENIED",
    tenantId: consent.tenantId,
    learnerId: consent.learnerId,
    resourceId: consent.id,
    resourceType: "sped_consent",
    details: {
      action,
      policyVersion: IEP_ACTION_POLICY_VERSION,
      reason: denial.reason,
      denialCode: "CONSENT_DECISION_DENIED",
      rightsTransferred: denial.authority.rightsTransferred,
      transferredPlanIds: denial.authority.transferredPlanIds,
    },
  });
  await reply.status(CONSENT_REFUSALS.CONSENT_DECISION_DENIED.status).send({ error: CONSENT_REFUSALS.CONSENT_DECISION_DENIED.message, code: "CONSENT_DECISION_DENIED" });
}

/** What the decision transaction resolved to — every branch but `decided` wrote nothing (the transaction only read under its locks). */
type ConsentDecisionOutcome =
  | { kind: "not_found" }
  | { kind: "denied"; consent: SpedConsentRow; denial: ConsentDecisionDenial }
  | { kind: "already_decided"; consent: SpedConsentRow }
  | { kind: "refused"; consent: SpedConsentRow; refusal: ConsentRefusal<409>; resolution: ConsentBindingResolution }
  | { kind: "signature_rejected"; consent: SpedConsentRow; issues: string[] }
  | { kind: "decided"; consent: SpedConsentRow; row: SpedConsentRow };

type ConsentRevokeOutcome =
  | { kind: "not_found" }
  | { kind: "denied"; consent: SpedConsentRow; denial: ConsentDecisionDenial }
  | { kind: "not_granted"; consent: SpedConsentRow }
  | { kind: "revoked"; consent: SpedConsentRow; row: SpedConsentRow };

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

      // EVERY reference the body names — for every consent kind — is resolved
      // inside the authenticated tenant and the learner the caller was just
      // authorized on (C07). A linked consent binds to the EXACT
      // recommendation + base version (F11): the material chain's
      // parent_consent step is satisfied only by a granted amendment consent
      // carrying this binding, so a dangling/foreign/mismatched link is
      // refused, never silently stored, and plan/version derive from the
      // recommendation so the stored row always carries the exact content
      // the family is being asked about. A bare plan/version pair is
      // verified the same way (a version must be of the same plan; a version
      // alone derives its plan; a version the plan already moved past is
      // refused). An `amendment` must bind an exact version — directly or
      // through its recommendation. Denials write nothing and name no
      // foreign record.
      const refs = await resolveConsentRequestReferences(
        db,
        { tenantId: learner.tenantId, learnerId: learner.id },
        { kind: body.kind, planId: body.planId, versionId: body.versionId, linkedRecommendationId: body.linkedRecommendationId },
      );
      if (!refs.ok) return reply.status(refs.status).send({ error: refs.error, code: refs.code });

      let row: SpedConsentRow | undefined;
      try {
        [row] = await db
          .insert(spedConsents)
          .values({
            tenantId: learner.tenantId,
            districtId: learner.tenantId,
            schoolId: learner.schoolId,
            learnerId: learner.id,
            planId: refs.planId,
            versionId: refs.versionId,
            versionContentHash: refs.versionContentHash,
            linkedRecommendationId: refs.linkedRecommendationId,
            kind: body.kind,
            state: "pending",
            consentText: body.consentText,
            requestedAt: new Date(),
            requestedBy: claims.sub,
            language: body.language ?? "en",
            createdBy: claims.sub,
          })
          .returning();
      } catch (err) {
        // The composite ownership FKs / CHECK on sped_consents (0285) are the
        // structural backstop behind the resolver above. A race that lands
        // there (plan re-homed between resolve and insert) is refused like
        // any other invalid reference — never a 500 that hints at the row.
        const pgCode = (err as { code?: string } | null)?.code;
        if (pgCode === "23503" || pgCode === "23514") {
          return reply.status(400).send({ error: CONSENT_REFUSALS.CONSENT_REFERENCE_INVALID.message, code: "CONSENT_REFERENCE_INVALID" });
        }
        throw err;
      }

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_CONSENT_REQUESTED",
        tenantId: learner.tenantId,
        learnerId: learner.id,
        resourceId: row!.id,
        resourceType: "sped_consent",
        details: { kind: body.kind, planId: refs.planId, versionId: refs.versionId, linkedRecommendationId: refs.linkedRecommendationId },
      });
      const [serialized] = await attachBoundChanges(db, [row!]);
      return reply.status(201).send(serialized);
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

      // Everything from "who may decide" to the UPDATE runs under the locks
      // taken by `lockConsentForDecision`: authority, replay state and the
      // binding are the row's CURRENT facts at the moment the decision is
      // recorded, not what a stale read saw. Every early return below leaves
      // the transaction having only read — nothing is written on a refusal.
      const outcome = await db.transaction(async (tx): Promise<ConsentDecisionOutcome> => {
        const locks = await lockConsentForDecision(tx, id, claims.tenantId ?? "", body.linkedSignatureId);
        if (!locks) return { kind: "not_found" };
        const { consent, signature: sig } = locks;

        // Grant and decline follow the exact same authorized path; declining
        // is never gated behind extra confirmation. Decision authority is
        // guardian-only, or eligible-student-only once the learner's rights
        // have transferred — resolved NOW, from the learner's own plans.
        const denial = await consentDecisionDenial(tx, req, consent);
        if (denial) return { kind: "denied", consent, denial };

        if (consent.state !== "pending") return { kind: "already_decided", consent };

        // Re-verify the stored binding at decision time: a reference that is
        // not this learner's blocks both outcomes (quarantined until the team
        // corrects it); a base version the plan has moved past — or whose
        // content changed since the request — blocks the GRANT only.
        const resolution = (await resolveConsentBindings(tx, [consent])).get(consent.id)!;
        const [readable] = await attachBoundChanges(tx, [consent]);
        const refusal = consentDecisionRefusal(body.decision, resolution, readable?.boundChange?.state ?? null);
        if (refusal) return { kind: "refused", consent, refusal, resolution };

        if (body.linkedSignatureId) {
          // The cited signature is a consent reference too (C07): it was
          // looked up inside the consent's own tenant + learner and held
          // `FOR SHARE` by `lockConsentForDecision` (consent → signature →
          // version → plan), so a concurrent void serialized with this
          // decision, and the domain rule now requires that locked row to
          // be captured on this consent's own plan / version and content.
          // A sibling's or another plan's signature id (or a malformed one)
          // reads exactly like an unknown id — nothing is written, nothing
          // about it is confirmed. The binding refusal above still precedes
          // this signature refusal.
          const issues = linkedSignatureIssues(
            sig
              ? {
                  consentEstablishing: sig.consentEstablishing,
                  signerPersonId: sig.signerPersonId,
                  validity: sig.validity as "valid" | "voided",
                  tenantId: sig.tenantId,
                  learnerId: sig.learnerId,
                  planId: sig.planId,
                  versionId: sig.versionId,
                  versionHash: sig.versionHash,
                }
              : null,
            claims.sub,
            consent,
          );
          if (issues.length > 0) return { kind: "signature_rejected", consent, issues };
        }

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
        // The row is locked, so the guard above cannot lose a race; it stays
        // as the structural statement of the rule.
        if (!row) return { kind: "already_decided", consent };
        await enqueueOutboxEvent(tx, {
          eventType: EVENTS.IEP_CONSENT_DECIDED,
          tenantId: consent.tenantId,
          learnerId: consent.learnerId,
          correlationId: req.id,
          payload: { consentId: id, kind: consent.kind, decision: body.decision },
        });
        return { kind: "decided", consent, row };
      });

      if (outcome.kind === "not_found") return reply.status(404).send({ error: "Not found" });
      if (outcome.kind === "denied") return replyConsentDecisionDenied(req, reply, db, outcome.consent, "consent.decide", outcome.denial);
      if (outcome.kind === "already_decided") {
        return reply.status(409).send({ error: `Consent already ${outcome.consent.state}.`, code: "already_decided" });
      }
      if (outcome.kind === "refused") {
        await emitIepAudit({
          db,
          request: req,
          eventType: "IEP_ACCESS_DENIED",
          tenantId: outcome.consent.tenantId,
          learnerId: outcome.consent.learnerId,
          resourceId: outcome.consent.id,
          resourceType: "sped_consent",
          details: { action: "consent.decide", policyVersion: IEP_ACTION_POLICY_VERSION, reason: outcome.refusal.code, decision: body.decision, reference: outcome.resolution.reference },
        });
        return reply.status(outcome.refusal.status).send({ error: outcome.refusal.error, code: outcome.refusal.code });
      }
      if (outcome.kind === "signature_rejected") {
        return reply.status(400).send({ error: "Linked signature cannot establish this consent.", code: outcome.issues[0], issues: outcome.issues });
      }
      const { consent, row: decided } = outcome;

      await emitIepAudit({ db, request: req, eventType: "IEP_CONSENT_DECIDED", tenantId: consent.tenantId, learnerId: consent.learnerId, resourceId: id, resourceType: "sped_consent", details: { decision: body.decision, kind: consent.kind } });

      // A granted consent may be exactly the chain-blocking step an open
      // recommendation on this plan was waiting on — re-evaluate now rather
      // than only at the next manual saga-resume call.
      if (body.decision === "granted" && consent.planId) {
        await retriggerPlanSagas(db, consent.planId, req.id).catch((err) => {
          iepRouteLog.logger.error({ err, planId: consent.planId }, "[iep-svc] saga re-trigger after consent decision failed");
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
      // Withdrawal needs the same CURRENT authority as the grant did,
      // resolved under the same locks; the stored binding is not a gate here
      // (a family may always withdraw — a stale or invalid reference makes
      // withdrawal more urgent, not less).
      const outcome = await db.transaction(async (tx): Promise<ConsentRevokeOutcome> => {
        const locks = await lockConsentForDecision(tx, id, claims.tenantId ?? "");
        if (!locks) return { kind: "not_found" };
        const { consent } = locks;
        const denial = await consentDecisionDenial(tx, req, consent);
        if (denial) return { kind: "denied", consent, denial };
        if (consent.state !== "granted") return { kind: "not_granted", consent };
        const [row] = await tx
          .update(spedConsents)
          .set({ state: "revoked", revokedAt: new Date(), revocationReason: body.reason, updatedBy: claims.sub, updatedAt: new Date() })
          .where(and(eq(spedConsents.id, id), eq(spedConsents.state, "granted")))
          .returning();
        if (!row) return { kind: "not_granted", consent };
        await enqueueOutboxEvent(tx, {
          eventType: EVENTS.IEP_CONSENT_DECIDED,
          tenantId: consent.tenantId,
          learnerId: consent.learnerId,
          correlationId: req.id,
          payload: { consentId: id, kind: consent.kind, decision: "revoked" },
        });
        return { kind: "revoked", consent, row };
      });
      if (outcome.kind === "not_found") return reply.status(404).send({ error: "Not found" });
      if (outcome.kind === "denied") return replyConsentDecisionDenied(req, reply, db, outcome.consent, "consent.revoke", outcome.denial);
      if (outcome.kind === "not_granted") return reply.status(409).send({ error: "Only a granted consent can be revoked.", code: "not_granted" });
      const { consent, row: revoked } = outcome;

      await emitIepAudit({ db, request: req, eventType: "IEP_CONSENT_REVOKED", tenantId: consent.tenantId, learnerId: consent.learnerId, resourceId: id, resourceType: "sped_consent", details: { reason: body.reason } });
      // Same row shape as the reads and the decision response (see above).
      const [revokedWithBoundChange] = await attachBoundChanges(db, [revoked]);
      return reply.send(revokedWithBoundChange);
    },
  );
}
