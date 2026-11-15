/**
 * Generic per-tutor family-consent verification (internal, tutor-svc only).
 *
 *   POST /api/family/internal/tutor/consent/verify
 *   headers: x-internal-key: <INTERNAL_SERVICE_KEY>   (the same gate and the
 *            same header tutor-svc already sends to the Speech Buddy verify
 *            route — services/tutor-svc/src/lib/familyConsent.ts)
 *   body:    { tenantId, learnerId, tutorKey, ageBand? }
 *
 * tutor-svc's `verifyTutorConsent` calls this before it plans a session for a
 * tutor whose policy `requiresConsent` (every voice-capable tutor must — the
 * @aivo/tutor-sdk validator's `policy_consent_required_for_voice`). Until this
 * route existed every such call 404'd, which tutor-svc reads as "No consent on
 * file": consent-gated tutors were refused whatever the guardian had decided.
 *
 * What it checks: the guardian's decision in the canonical consent ledger
 * (`consents`, data-governance — written by data-governance-svc's
 * guardian-authorized consent routes) for `child_data_collection`, the
 * COPPA verifiable-parental-consent purpose that covers the child's use of
 * the tutoring service itself. Separate, narrower purposes are deliberately
 * NOT accepted in its place: `ai_personalization` is optional tutor memory
 * (its absence must leave ordinary practice working —
 * tutor-svc/src/lib/personalizationConsent.ts) and `speech_capture` is the
 * microphone (family-svc/src/services/speech-capture-policy.ts). Live Speech
 * Buddy audio keeps its own verifier (speech-buddy-consent.ts).
 *
 * Decision rule (fail closed, the same two gates every purpose check in the
 * ledger applies): the LATEST `child_data_collection` row for the learner, in
 * the learner's own tenant, must be granted, not revoked, and inside its
 * effective window. The learner must be this tenant's learner. Nothing here
 * ever answers granted from an env allow-list or a default — tutor-svc's own
 * dev short-circuit (TUTOR_DEV_CONSENTS) stays on its side.
 *
 *   200 { granted: true, consentRecordId, consentType, tutorKey, grantedAt }
 *   404 { granted: false, code: "tutor_consent_required", reason }
 *         reason ∈ no_record | learner_not_found
 *   403 { granted: false, code: "tutor_consent_required", reason }
 *         reason ∈ withdrawn | revoked | expired | not_yet_effective
 *   400 malformed body · 401 bad / missing internal key (before any query)
 *   503 the ledger could not be read (never a grant)
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { and, desc, eq, inArray } from "drizzle-orm";
import { matchesLegacyInternalSecret } from "@aivo/security";
import { consents, learners, withTenantContext } from "@aivo/db";
import { isUuid } from "../auth.js";
import { errorResponse, passthroughObject } from "./schemas.js";
import { familyRouteLog } from "../lib/route-log.js";

type FamilyDb = ReturnType<typeof import("@aivo/db").createDb>;

/** The ledger purpose a consent-gated tutor session requires. */
export const TUTOR_SESSION_CONSENT_TYPE = "child_data_collection";

const AGE_BANDS = ["3-5", "6-9", "10-12", "13-15"];
const TUTOR_KEY_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

export type TutorConsentRefusal =
  | "no_record"
  | "learner_not_found"
  | "withdrawn"
  | "revoked"
  | "expired"
  | "not_yet_effective";

export type TutorConsentDecision =
  | { granted: true; consentRecordId: string; grantedAt: Date | null }
  | { granted: false; reason: TutorConsentRefusal };

export const internalTutorConsentVerifySchema = {
  tags: ["Family"],
  operationId: "internalTutorConsentVerify",
  summary: "POST /api/family/internal/tutor/consent/verify",
  body: passthroughObject,
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    503: errorResponse,
  },
} as const;

function internalKeyAccepted(headerValue: unknown): boolean {
  const expectedKey =
    internalSenderSecret("INTERNAL_SERVICE_KEY");
  // Constant-time compare; an unset key never matches (SEC-2).
  return matchesLegacyInternalSecret(headerValue, expectedKey);
}

const asDate = (v: unknown): Date | null => (v == null ? null : new Date(v as string | Date));

/**
 * The learner's current tutor-session consent decision in `tenantId`. Throws
 * only on a store error (the route answers 503 — never a grant).
 */
export async function resolveTutorSessionConsent(
  db: FamilyDb,
  tenantId: string,
  learnerId: string,
  now: Date = new Date(),
): Promise<TutorConsentDecision> {
  if (!isUuid(tenantId) || !isUuid(learnerId)) return { granted: false, reason: "learner_not_found" };
  return withTenantContext(db, tenantId, async (tx) => {
    const [learner] = await tx
      .select({ id: learners.id, userId: learners.userId })
      .from(learners)
      .where(and(eq(learners.id, learnerId), eq(learners.tenantId, tenantId)));
    if (!learner) return { granted: false, reason: "learner_not_found" } as const;

    // The ledger subject is the learner (data-governance writes subject_id =
    // learner id); a decision recorded against the learner's own user
    // account is the same child (speech-capture-policy.ts reads both).
    const subjects = [learner.id, learner.userId].filter((v): v is string => isUuid(v));
    const [latest] = await tx
      .select()
      .from(consents)
      .where(
        and(
          inArray(consents.subjectId, subjects),
          eq(consents.tenantId, tenantId),
          eq(consents.consentType, TUTOR_SESSION_CONSENT_TYPE),
        ),
      )
      .orderBy(desc(consents.createdAt), desc(consents.id))
      .limit(1);
    if (!latest) return { granted: false, reason: "no_record" } as const;
    if (latest.granted !== true) return { granted: false, reason: "withdrawn" } as const;
    if (latest.revokedAt) return { granted: false, reason: "revoked" } as const;
    const from = asDate(latest.effectiveFrom);
    const until = asDate(latest.effectiveUntil);
    if (from && from.getTime() > now.getTime()) {
      return { granted: false, reason: "not_yet_effective" } as const;
    }
    if (until && until.getTime() <= now.getTime()) return { granted: false, reason: "expired" } as const;
    return { granted: true, consentRecordId: latest.id, grantedAt: asDate(latest.createdAt) } as const;
  });
}

const REFUSAL_STATUS: Record<TutorConsentRefusal, 403 | 404> = {
  no_record: 404,
  learner_not_found: 404,
  withdrawn: 403,
  revoked: 403,
  expired: 403,
  not_yet_effective: 403,
};

export async function registerTutorConsentRoutes(app: any) {
  const db = (app as any).db as FamilyDb;

  // audit-exempt(internal consent VERIFY: service-to-service read in POST
  // form; mutates nothing — the consent writes themselves are audited where
  // they happen)
  app.post(
    "/api/family/internal/tutor/consent/verify",
    { schema: internalTutorConsentVerifySchema },
    async (req: any, reply: any) => {
      if (!internalKeyAccepted(req.headers["x-internal-key"])) {
        return reply.code(401).send({ error: "Unauthorized" });
      }
      const { tenantId, learnerId, tutorKey, ageBand } = (req.body ?? {}) as Record<string, unknown>;
      if (typeof tenantId !== "string" || !tenantId || typeof learnerId !== "string" || !learnerId) {
        return reply.code(400).send({ error: "tenantId and learnerId required" });
      }
      if (typeof tutorKey !== "string" || !TUTOR_KEY_RE.test(tutorKey)) {
        return reply.code(400).send({ error: "tutorKey required" });
      }
      if (ageBand !== undefined && ageBand !== null && !AGE_BANDS.includes(String(ageBand))) {
        return reply.code(400).send({ error: "ageBand must be 3-5 / 6-9 / 10-12 / 13-15" });
      }

      let decision: TutorConsentDecision;
      try {
        decision = await resolveTutorSessionConsent(db, tenantId, learnerId);
      } catch (err) {
        familyRouteLog.logger.error({ err }, "tutor consent ledger read failed; refusing");
        return reply
          .code(503)
          .send({ error: "Consent store unavailable", granted: false, code: "consent_store_unavailable" });
      }
      if (!decision.granted) {
        return reply.code(REFUSAL_STATUS[decision.reason]).send({
          error:
            decision.reason === "no_record" || decision.reason === "learner_not_found"
              ? "No tutor consent on file for this learner"
              : `Tutor consent is not in effect (${decision.reason})`,
          granted: false,
          code: "tutor_consent_required",
          reason: decision.reason,
          tutorKey,
        });
      }
      return reply.send({
        granted: true,
        consentRecordId: decision.consentRecordId,
        consentType: TUTOR_SESSION_CONSENT_TYPE,
        tutorKey,
        grantedAt: decision.grantedAt ? decision.grantedAt.toISOString() : null,
      });
    },
  );
}
