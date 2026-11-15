/**
 * Internal guardian roster (service-to-service, C09 cross-slice — see the
 * C09 fix-2 report; family-svc is C01's slice).
 *
 * The web app's child-safety delivery (apps/web/src/server/services/safety/
 * authority.ts `canonicalGuardianRoster`) decides, before every send of a
 * crisis notice and on every notice load / acknowledge, whether an adult is
 * STILL a guardian of the learner. The web `learners.guardianIds` column is
 * an additive-only mirror of this service, so family-svc — the store of
 * record for guardianship — must answer. It answers with ids only.
 *
 *   GET /api/family/internal/learners/:learnerId/guardians?tenantId=<uuid>
 *   headers: x-internal-key: <INTERNAL_SERVICE_KEY>  (the same gate as the
 *            speech-buddy consent verify route)
 *   200 { guardianIds: string[] }  the learner's CURRENT guardians in that
 *        tenant: the owner (learners.parent_id) plus every other user whose
 *        guardian seat the canonical resolver allows RIGHT NOW
 *        (lib/policy.ts resolveGuardianSeat: ACCEPTED/ACTIVE learner_parents
 *        seat or ACCEPTED unexpired `guardian` learner_access_grants row,
 *        and NO revoked/removed/expired/suspended row in either store —
 *        conflicting stores deny). [] when the learner has no guardian.
 *   404 { error }                  the learner is not this tenant's learner in
 *        family-svc, or an id is not a uuid. Deliberately NOT `[]`: "I do not
 *        know this learner" is not "this learner has no guardian". The web
 *        side reads any non-200 as unavailable and fails closed (send
 *        deferred and visible as overdue, notice neutral, ack refused).
 *   401 { error }                  bad or missing internal key.
 *
 * Not rate-limited per IP (see the route registration): a 429 would be read
 * by the web side as "guardian authority unavailable" for the whole pod.
 *
 * The caller decides nothing from names or emails, so none leave here.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { and, eq } from "drizzle-orm";
import { matchesLegacyInternalSecret } from "@aivo/security";
import { learnerAccessGrants, learnerParents, learners, withTenantContext } from "@aivo/db";
import { isUuid } from "../auth.js";
import { resolveGuardianSeat } from "../lib/policy.js";
import { errorResponse } from "./schemas.js";

type FamilyDb = ReturnType<typeof import("@aivo/db").createDb>;

export const internalLearnerGuardiansSchema = {
  tags: ["Family"],
  operationId: "internalLearnerGuardians",
  summary: "GET /api/family/internal/learners/:learnerId/guardians",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  querystring: {
    type: "object",
    required: ["tenantId"],
    additionalProperties: true,
    properties: { tenantId: { type: "string" } },
  },
  response: {
    200: {
      type: "object",
      required: ["guardianIds"],
      additionalProperties: false,
      properties: { guardianIds: { type: "array", items: { type: "string" } } },
    },
    401: errorResponse,
    404: errorResponse,
  },
} as const;

function internalKeyAccepted(headerValue: unknown): boolean {
  const expectedKey =
    internalSenderSecret("INTERNAL_SERVICE_KEY");
  // Constant-time compare; an unset key never matches (SEC-2).
  return matchesLegacyInternalSecret(headerValue, expectedKey);
}

/**
 * The learner's current guardian ids in `tenantId`, or null when the learner
 * is not that tenant's learner here. Owner first, then the other seat holders
 * the canonical resolver allows, de-duplicated, stable order.
 */
export async function currentGuardianIds(
  db: FamilyDb,
  tenantId: string,
  learnerId: string,
  now: Date = new Date(),
): Promise<string[] | null> {
  if (!isUuid(tenantId) || !isUuid(learnerId)) return null;
  const candidates = await withTenantContext(db, tenantId, async (tx) => {
    const [learner] = await tx
      .select({ parentId: learners.parentId })
      .from(learners)
      .where(and(eq(learners.id, learnerId), eq(learners.tenantId, tenantId)));
    if (!learner) return null;
    // Every user with ANY seat or guardian grant row is a candidate; the
    // canonical resolver then decides each one with the tombstone rules.
    const seats = await tx
      .select({ userId: learnerParents.userId })
      .from(learnerParents)
      .where(and(eq(learnerParents.learnerId, learnerId), eq(learnerParents.tenantId, tenantId)));
    const grants = await tx
      .select({ userId: learnerAccessGrants.userId })
      .from(learnerAccessGrants)
      .where(
        and(
          eq(learnerAccessGrants.learnerId, learnerId),
          eq(learnerAccessGrants.tenantId, tenantId),
          eq(learnerAccessGrants.relationship, "guardian"),
        ),
      );
    const others = new Set<string>();
    for (const r of [...seats, ...grants]) {
      if (r.userId && r.userId !== learner.parentId) others.add(r.userId);
    }
    return { ownerId: learner.parentId, others: [...others].sort() };
  });
  if (!candidates) return null;

  const guardianIds = [candidates.ownerId];
  for (const userId of candidates.others) {
    const decision = await resolveGuardianSeat(db, { sub: userId, tenantId }, learnerId, now);
    if (decision.allow) guardianIds.push(userId);
  }
  return guardianIds;
}

export async function registerInternalGuardianRoutes(app: any) {
  const db = (app as any).db as FamilyDb;

  // audit-exempt(internal guardian roster: service-to-service read of ids
  // only; mutates nothing; the web side audits its own safety decisions)
  app.get(
    "/api/family/internal/learners/:learnerId/guardians",
    {
      schema: internalLearnerGuardiansSchema,
      // Service-to-service, key-gated: the internal key IS the gate. This
      // route is deliberately OUTSIDE the global per-IP limiter
      // (@fastify/rate-limit keys by caller IP): in the deployed topology the
      // caller IP is a web pod shared by EVERY guardian safety decision that
      // pod makes (each drain pass up to 100 rows, every notice-page load,
      // every acknowledge), and the web side reads any non-200 — a 429
      // included — as `canonical_unavailable` (send deferred, notice
      // "temporarily unavailable", ack refused, for every guardian on that
      // pod). A per-IP cap here was therefore exhaustible by one signed-in
      // adult reloading their notice page (C09 verify-3 F-3), and a large
      // incident could hit it organically. A leaked key already grants
      // enumeration at any cap, so the cap added no security. The web side
      // asks this route afresh for EVERY guardian decision — it keeps no
      // roster cache (P08: a cached positive answer outlived revocations) —
      // and bounds its own call rate with per-user and per-tenant limits on
      // the notice page and the acknowledge route (apps/web .../safety/
      // authority.ts, NO PROCESS CACHE).
      config: { rateLimit: false },
    },
    async (req: any, reply: any) => {
      if (!internalKeyAccepted(req.headers["x-internal-key"])) {
        return reply.code(401).send({ error: "Unauthorized" });
      }
      const { learnerId } = (req.params ?? {}) as { learnerId?: string };
      const { tenantId } = (req.query ?? {}) as { tenantId?: string };
      const guardianIds = await currentGuardianIds(db, String(tenantId ?? ""), String(learnerId ?? ""));
      if (guardianIds === null) return reply.code(404).send({ error: "Learner not found" });
      return reply.send({ guardianIds });
    },
  );
}
