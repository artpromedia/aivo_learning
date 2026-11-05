/**
 * SEC-4 — per-topic parent consent for sensitive whole-learner (P8 health &
 * SEL) content. family-svc owns the decision; it lives in the canonical
 * consent ledger (`consents`, consentType `whole_learner.<topic>`, method
 * `family_whole_learner_consent`) and binds to the district policy version
 * the parent was shown.
 *
 *   GET /api/family/learners/:learnerId/whole-learner/consents
 *   PUT /api/family/learners/:learnerId/whole-learner/consents
 *       body { topic, granted, policyVersion }
 *       guardian of record of the learner only (owner or an ACCEPTED
 *       co-parent seat / guardian grant), learner in the caller's verified
 *       tenant. Audited (WHOLE_LEARNER_CONSENT_CHANGED).
 *
 *   GET /api/family/internal/learners/:learnerId/whole-learner/consents
 *       service-to-service (x-service-token via @aivo/security
 *       resolveServiceIdentity, caller learning-svc only); tenant from the
 *       service identity, never a query parameter. learning-svc's serve
 *       gate reads this before any sensitive step, and treats every non-200
 *       as "no consent" (fail closed).
 *
 * Binding: a consent counts only while its policyVersion equals the
 * topic's current binding in the district's approved policy. A newer policy
 * version that changes a topic's terms re-binds it, so older consents for
 * that topic stop counting; an unchanged topic keeps its binding.
 *
 * Not live yet (stated in docs/whole-learner/wire-contract.md): parent
 * notice delivery, so a notice_opt_out topic is served only after an
 * explicit grant and reads `not_granted` until then; the student's own
 * consent once rights transfer (18); the PPRA materials view
 * (materialsHref is always null).
 */
import { and, desc, eq, isNull } from "drizzle-orm";
import { resolveServiceIdentity } from "@aivo/security";
import {
  consents,
  districtSettings,
  learners,
  parseWholeLearnerSetting,
  resolveGuardianSeat,
  topicOfferedFor,
  withTenantContext,
  wholeLearnerConsentType,
  wholeLearnerGradeBandFor,
  wholeLearnerRightsTransferred,
  isWholeLearnerSensitiveTopic,
  WHOLE_LEARNER_CONSENT_METHOD,
  WHOLE_LEARNER_SENSITIVE_TOPICS,
  type WholeLearnerSensitiveTopic,
  type WholeLearnerSetting,
} from "@aivo/db";
import { authenticateRequest, isUuid, verifyParentOwnership, type AuthUser } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { passthroughObject } from "./schemas.js";

type FamilyDb = ReturnType<typeof import("@aivo/db").createDb>;

export const WHOLE_LEARNER_CONSENTS_PATH = "/api/family/learners/:learnerId/whole-learner/consents";
export const INTERNAL_WHOLE_LEARNER_CONSENTS_PATH = "/api/family/internal/learners/:learnerId/whole-learner/consents";

const schemaFor = (operationId: string, summary: string, extra: Record<string, unknown> = {}) => ({
  tags: ["Family"],
  operationId,
  summary,
  ...extra,
  response: {
    200: passthroughObject,
    // Guardian routes answer the `{ error: { code, … } }` envelope; the
    // internal route and the auth gate answer `{ error: string }`. Both pass.
    400: passthroughObject,
    401: passthroughObject,
    403: passthroughObject,
    404: passthroughObject,
    409: passthroughObject,
    503: passthroughObject,
  },
});

/** Services allowed to read the internal consent decision. */
const INTERNAL_CALLERS = new Set(["learning-svc"]);

interface LearnerFacts {
  id: string;
  tenantId: string;
  band: ReturnType<typeof wholeLearnerGradeBandFor>;
  rightsTransferred: boolean;
}

interface LatestDecision {
  id: string;
  granted: boolean;
  policyVersion: string | null;
  decidedAt: Date | null;
  effectiveUntil: Date | null;
}

export interface TopicConsentView {
  topic: WholeLearnerSensitiveTopic;
  offered: boolean;
  consentMode: string | null;
  state: "granted" | "not_granted" | "included_unless_opted_out" | "opted_out" | "rights_transferred" | null;
  policyVersion: string | null;
  materialsHref: string | null;
}

const asDate = (v: unknown): Date | null => (v == null ? null : new Date(v as string | Date));

async function loadLearner(tx: any, tenantId: string, learnerId: string): Promise<LearnerFacts | null> {
  const [row] = await tx
    .select({ id: learners.id, tenantId: learners.tenantId, gradeLevel: learners.gradeLevel, dateOfBirth: learners.dateOfBirth })
    .from(learners)
    .where(and(eq(learners.id, learnerId), eq(learners.tenantId, tenantId)))
    .limit(1);
  if (!row) return null;
  return {
    id: row.id,
    tenantId: row.tenantId,
    band: wholeLearnerGradeBandFor(row.gradeLevel),
    rightsTransferred: wholeLearnerRightsTransferred(row.dateOfBirth),
  };
}

async function loadSetting(tx: any, tenantId: string): Promise<WholeLearnerSetting | null> {
  const [row] = await tx
    .select({ featureOverrides: districtSettings.featureOverrides })
    .from(districtSettings)
    .where(eq(districtSettings.tenantId, tenantId))
    .limit(1);
  return parseWholeLearnerSetting(row?.featureOverrides ?? null);
}

/** The learner's latest live family-svc decision per topic (revoked rows never count). */
async function loadDecisions(tx: any, learner: LearnerFacts): Promise<Map<WholeLearnerSensitiveTopic, LatestDecision>> {
  const out = new Map<WholeLearnerSensitiveTopic, LatestDecision>();
  for (const topic of WHOLE_LEARNER_SENSITIVE_TOPICS) {
    const [row] = await tx
      .select()
      .from(consents)
      .where(
        and(
          eq(consents.tenantId, learner.tenantId),
          eq(consents.subjectId, learner.id),
          eq(consents.consentType, wholeLearnerConsentType(topic)),
          eq(consents.method, WHOLE_LEARNER_CONSENT_METHOD),
          isNull(consents.revokedAt),
        ),
      )
      .orderBy(desc(consents.createdAt), desc(consents.id))
      .limit(1);
    if (row) {
      out.set(topic, {
        id: row.id,
        granted: row.granted === true,
        policyVersion: row.policyVersion ?? null,
        decidedAt: asDate(row.createdAt),
        effectiveUntil: asDate(row.effectiveUntil),
      });
    }
  }
  return out;
}

/** A decision counts as a grant only for the topic's CURRENT binding and inside its window. */
export function decisionGrants(decision: LatestDecision | undefined, binding: string, now: Date = new Date()): boolean {
  if (!decision || decision.granted !== true) return false;
  if (decision.policyVersion !== binding) return false;
  if (decision.effectiveUntil && decision.effectiveUntil.getTime() <= now.getTime()) return false;
  return true;
}

function topicView(
  topic: WholeLearnerSensitiveTopic,
  learner: LearnerFacts,
  setting: WholeLearnerSetting | null,
  decisions: Map<WholeLearnerSensitiveTopic, LatestDecision>,
): TopicConsentView {
  const offered = topicOfferedFor(setting, topic, learner.band);
  if (!offered) return { topic, offered: false, consentMode: null, state: null, policyVersion: null, materialsHref: null };
  const decision = decisions.get(topic);
  let state: TopicConsentView["state"];
  if (learner.rightsTransferred) state = "rights_transferred";
  else if (decisionGrants(decision, offered.binding)) state = "granted";
  else if (decision && decision.granted === false && offered.consentMode === "notice_opt_out") state = "opted_out";
  // No notice-delivery record exists yet, so an opt-out topic is never
  // "included unless opted out": it is not served until a parent grants it.
  else state = "not_granted";
  return { topic, offered: true, consentMode: offered.consentMode, state, policyVersion: offered.binding, materialsHref: null };
}

async function isGuardianOf(db: FamilyDb, claims: AuthUser, learnerId: string): Promise<boolean> {
  if (claims.role !== "PARENT" || !isUuid(claims.sub) || !isUuid(claims.tenantId) || !isUuid(learnerId)) return false;
  try {
    if (await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId)) return true;
    return (await resolveGuardianSeat(db, claims, learnerId)).allow;
  } catch {
    return false;
  }
}

/**
 * Guardian-route refusals use the programme error envelope the web client
 * reads with `contractErrors`: `{ error: { code, message, retryable, ...details } }`.
 */
function deny(reply: any, status: number, code: string, message: string, extra: Record<string, unknown> = {}) {
  return reply.code(status).send({ error: { code, message, retryable: status === 503, ...extra } });
}

export async function registerWholeLearnerConsentRoutes(app: any) {
  const db = (app as any).db as FamilyDb;

  async function guardianContext(request: any, reply: any): Promise<{ claims: AuthUser; learnerId: string } | null> {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return null;
    const { learnerId } = (request.params ?? {}) as { learnerId?: string };
    // Tenant comes from the verified token; the learner must be in it and
    // the caller must be its guardian of record. One refusal for both, so
    // the route cannot be used to probe which learners exist elsewhere.
    if (typeof learnerId !== "string" || !(await isGuardianOf(db, claims, learnerId))) {
      deny(reply, 403, "consent.guardian_required", "Only a guardian of this learner can view or change these choices");
      return null;
    }
    return { claims, learnerId };
  }

  app.get(
    WHOLE_LEARNER_CONSENTS_PATH,
    { schema: schemaFor("getWholeLearnerConsents", `GET ${WHOLE_LEARNER_CONSENTS_PATH}`) },
    async (request: any, reply: any) => {
      const ctx = await guardianContext(request, reply);
      if (!ctx) return;
      try {
        const topics = await withTenantContext(db, ctx.claims.tenantId, async (tx) => {
          const learner = await loadLearner(tx, ctx.claims.tenantId, ctx.learnerId);
          if (!learner) return null;
          const [setting, decisions] = await Promise.all([loadSetting(tx, learner.tenantId), loadDecisions(tx, learner)]);
          return WHOLE_LEARNER_SENSITIVE_TOPICS.map((topic) => topicView(topic, learner, setting, decisions));
        });
        if (!topics)
          return deny(reply, 403, "consent.guardian_required", "Only a guardian of this learner can view or change these choices");
        return reply.send({ topics });
      } catch (err) {
        request.log?.error?.({ err }, "whole-learner consent read failed");
        return deny(reply, 503, "consent.store_unavailable", "Consent choices are unavailable right now");
      }
    },
  );

  app.put(
    WHOLE_LEARNER_CONSENTS_PATH,
    { schema: schemaFor("putWholeLearnerConsent", `PUT ${WHOLE_LEARNER_CONSENTS_PATH}`, { body: passthroughObject }) },
    async (request: any, reply: any) => {
      const ctx = await guardianContext(request, reply);
      if (!ctx) return;
      const body = (request.body && typeof request.body === "object" ? request.body : {}) as Record<string, unknown>;
      if (!isWholeLearnerSensitiveTopic(body.topic)) {
        return deny(reply, 400, "consent.unknown_topic", "topic must be a whole-learner topic");
      }
      if (typeof body.granted !== "boolean" || typeof body.policyVersion !== "string" || !body.policyVersion) {
        return deny(reply, 400, "consent.invalid_body", "granted (boolean) and policyVersion (string) are required");
      }
      const topic = body.topic;
      const granted = body.granted;
      const policyVersion = body.policyVersion;

      type Outcome =
        | { ok: true; view: TopicConsentView; consentId: string; consentMode: string; replacedId: string | null }
        | { ok: false; status: number; code: string; error: string; extra?: Record<string, unknown> };
      let outcome: Outcome;
      try {
        outcome = await withTenantContext(db, ctx.claims.tenantId, async (tx): Promise<Outcome> => {
          const learner = await loadLearner(tx, ctx.claims.tenantId, ctx.learnerId);
          if (!learner)
            return {
              ok: false,
              status: 403,
              code: "consent.guardian_required",
              error: "Only a guardian of this learner can change these choices",
            };
          const setting = await loadSetting(tx, learner.tenantId);
          const offered = topicOfferedFor(setting, topic, learner.band);
          if (!offered) {
            return {
              ok: false,
              status: 409,
              code: "consent.not_required",
              error: "This topic is not offered to this learner, so there is nothing to decide",
            };
          }
          if (learner.rightsTransferred) {
            return { ok: false, status: 409, code: "consent.rights_transferred", error: "This learner now decides for themselves" };
          }
          if (policyVersion !== offered.binding) {
            return {
              ok: false,
              status: 409,
              code: "consent.policy_version_stale",
              error: "The district's policy for this topic changed; review it again before deciding",
              extra: { policyVersion: offered.binding },
            };
          }
          const consentType = wholeLearnerConsentType(topic);
          const now = new Date();
          // One live decision per topic: earlier rows are revoked (kept for history).
          const replaced = await tx
            .update(consents)
            .set({ revokedAt: now })
            .where(
              and(
                eq(consents.tenantId, learner.tenantId),
                eq(consents.subjectId, learner.id),
                eq(consents.consentType, consentType),
                isNull(consents.revokedAt),
              ),
            )
            .returning({ id: consents.id });
          const [row] = await tx
            .insert(consents)
            .values({
              tenantId: learner.tenantId,
              subjectId: learner.id,
              subjectType: "learner",
              consentType,
              granted,
              actorId: ctx.claims.sub,
              actorRole: "parent",
              method: WHOLE_LEARNER_CONSENT_METHOD,
              policyVersion: offered.binding,
              effectiveFrom: now,
            })
            .returning({ id: consents.id });
          const decisions = await loadDecisions(tx, learner);
          return {
            ok: true,
            view: topicView(topic, learner, setting, decisions),
            consentId: row.id,
            consentMode: offered.consentMode,
            replacedId: replaced[0]?.id ?? null,
          };
        });
      } catch (err) {
        request.log?.error?.({ err }, "whole-learner consent write failed");
        return deny(reply, 503, "consent.store_unavailable", "Consent choices are unavailable right now");
      }
      if (!outcome.ok) return deny(reply, outcome.status, outcome.code, outcome.error, outcome.extra ?? {});
      await emitFamilyAudit({
        db,
        request,
        eventType: "WHOLE_LEARNER_CONSENT_CHANGED",
        tenantId: ctx.claims.tenantId,
        learnerId: ctx.learnerId,
        resourceId: outcome.consentId,
        actor: { userId: ctx.claims.sub, role: ctx.claims.role },
        details: {
          topic,
          granted,
          policyVersion,
          consentMode: outcome.consentMode,
          replacedConsentId: outcome.replacedId,
        },
      });
      return reply.send(outcome.view);
    },
  );

  // audit-exempt(internal consent READ: service-to-service, ids/booleans
  // only; mutates nothing — the decisions themselves are audited on write)
  app.get(
    INTERNAL_WHOLE_LEARNER_CONSENTS_PATH,
    {
      schema: schemaFor("internalWholeLearnerConsents", `GET ${INTERNAL_WHOLE_LEARNER_CONSENTS_PATH}`),
      // Service-to-service: the verified service identity is the gate. Kept
      // outside the per-IP limiter (as the internal guardian roster is): a
      // 429 would read as "no consent" for every learner on a pod.
      config: { rateLimit: false },
    },
    async (request: any, reply: any) => {
      const identity = resolveServiceIdentity(request.headers ?? {}, { audience: "family-svc" });
      if (identity.kind !== "service" || !INTERNAL_CALLERS.has(identity.identity.serviceName)) {
        return reply.code(401).send({ error: "Service identity required", code: "service_identity_required" });
      }
      const tenantId = identity.identity.tenantId;
      const { learnerId } = (request.params ?? {}) as { learnerId?: string };
      if (!isUuid(tenantId) || !isUuid(learnerId)) {
        return reply
          .code(400)
          .send({ error: "A tenant-scoped service identity and a learner id are required", code: "tenant_scope_required" });
      }
      try {
        const result = await withTenantContext(db, tenantId, async (tx) => {
          const learner = await loadLearner(tx, tenantId, learnerId);
          if (!learner) return null;
          const decisions = await loadDecisions(tx, learner);
          return {
            learnerId: learner.id,
            tenantId: learner.tenantId,
            rightsTransferred: learner.rightsTransferred,
            consents: [...decisions.entries()].map(([topic, d]) => ({
              topic,
              granted: d.granted,
              policyVersion: d.policyVersion,
              decidedAt: d.decidedAt ? d.decidedAt.toISOString() : null,
              effectiveUntil: d.effectiveUntil ? d.effectiveUntil.toISOString() : null,
            })),
          };
        });
        if (!result) return reply.code(404).send({ error: "Learner not found", code: "learner_not_found" });
        return reply.send(result);
      } catch (err) {
        request.log?.error?.({ err }, "internal whole-learner consent read failed");
        return reply.code(503).send({ error: "Consent store unavailable", code: "consent.store_unavailable" });
      }
    },
  );
}
