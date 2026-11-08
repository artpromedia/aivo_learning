import { FastifyInstance } from "fastify";
import { and, desc, eq, isNull, or } from "drizzle-orm";
import { consentRecords, learners } from "@aivo/db";
import { authenticateRequest, isUuid, verifyParentOwnership } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";

/**
 * Parent consent records (mobile + web consent center).
 *
 *   GET  /api/family/consent            → all of the parent's records
 *   GET  /api/family/consent?learnerId= → records scoped to one learner
 *   POST /api/family/consent            → grant/revoke a consent type
 *
 * Backed by the canonical `consent_records` table. A "grant" inserts a
 * fresh non-revoked row for the (parent, type, learner) tuple; a
 * "revoke" stamps `revokedAt` on the active rows. The current grant
 * state for a type is "most recent row is non-revoked".
 *
 * Writes are PARENT-only, the `consentType` must be on the allowlist, and a
 * `learnerId` (the child's users.id, which `child_id` references; a
 * learners.id is also resolved) must name a learner the caller owns in the
 * caller's tenant. school admin consent-gap reads count these rows, so an
 * unowned write would forge consent for another family's child.
 */

const CONSENT_VERSION = "1.0";

export const FAMILY_CONSENT_TYPES: ReadonlySet<string> = new Set([
  "child_data_collection",
  "ai_personalization",
  "research_participation",
  "model_training",
  "service_improvement",
  "speech_capture",
  "communication",
  "MEDIA_RELEASE",
  "COPPA_PARENTAL",
]);

interface ConsentBody {
  consentType?: string;
  learnerId?: string | null;
  granted?: boolean;
}

function rowView(r: typeof consentRecords.$inferSelect) {
  return {
    id: r.id,
    consentType: r.consentType,
    learnerId: r.childId,
    version: r.version,
    acceptedAt: r.grantedAt instanceof Date ? r.grantedAt.toISOString() : r.grantedAt,
    revokedAt: r.revokedAt instanceof Date ? r.revokedAt.toISOString() : r.revokedAt,
  };
}

export async function registerConsentRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;

  // `learnerId` is the child's users.id (what `child_id` references); a
  // learners.id resolves to the same learner.
  const findLearner = async (learnerId: string) => {
    const [learner] = await db
      .select({ id: learners.id, userId: learners.userId, tenantId: learners.tenantId })
      .from(learners)
      .where(or(eq(learners.userId, learnerId), eq(learners.id, learnerId)))
      .limit(1);
    return learner;
  };

  app.get("/api/family/consent", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = (request.query as { learnerId?: string }) || {};
    let where = eq(consentRecords.parentId, claims.sub);
    if (learnerId) {
      if (!isUuid(learnerId)) return [];
      const learner = await findLearner(learnerId);
      where = and(where, eq(consentRecords.childId, learner?.userId ?? learnerId))!;
    }
    const rows = await db
      .select()
      .from(consentRecords)
      .where(where)
      .orderBy(desc(consentRecords.grantedAt));
    return rows.map(rowView);
  });

  app.post("/api/family/consent", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (claims.role !== "PARENT") {
      return reply.code(403).send({ error: "Only parents can record consent" });
    }
    const body = (request.body as ConsentBody) || {};
    const consentType = typeof body.consentType === "string" ? body.consentType.trim() : "";
    if (!consentType) {
      return reply.code(400).send({ error: "consentType required" });
    }
    if (!FAMILY_CONSENT_TYPES.has(consentType)) {
      return reply.code(400).send({ error: "unsupported consentType" });
    }
    let childId: string | null = null;
    if (body.learnerId !== undefined && body.learnerId !== null) {
      if (!isUuid(body.learnerId)) {
        return reply.code(400).send({ error: "learnerId must be a UUID" });
      }
      const learner = await findLearner(body.learnerId);
      const sameTenant = !learner || !isUuid(claims.tenantId) || learner.tenantId === claims.tenantId;
      if (
        !learner ||
        !learner.userId ||
        !sameTenant ||
        !(await verifyParentOwnership(db, claims.tenantId, claims.sub, learner.id))
      ) {
        return reply.code(403).send({ error: "Learner does not belong to this parent" });
      }
      childId = learner.userId;
    }

    // Revoke any currently-active rows for this (parent, type, learner).
    const activeWhere = and(
      eq(consentRecords.parentId, claims.sub),
      eq(consentRecords.consentType, consentType),
      childId ? eq(consentRecords.childId, childId) : isNull(consentRecords.childId),
      isNull(consentRecords.revokedAt),
    );
    await db.update(consentRecords).set({ revokedAt: new Date() }).where(activeWhere);

    if (body.granted) {
      const [inserted] = await db
        .insert(consentRecords)
        .values({
          parentId: claims.sub,
          childId,
          consentType,
          version: CONSENT_VERSION,
        })
        .returning();
      await emitFamilyAudit({
        db,
        request,
        eventType: "PARENT_CONSENT_CHANGED",
        tenantId: claims.tenantId || null,
        learnerId: childId ?? "",
        resourceId: inserted.id,
        details: { consentType, granted: true, version: CONSENT_VERSION },
      });
      return rowView(inserted);
    }
    await emitFamilyAudit({
      db,
      request,
      eventType: "PARENT_CONSENT_CHANGED",
      tenantId: claims.tenantId || null,
      learnerId: childId ?? "",
      details: { consentType, granted: false },
    });
    return { status: "revoked", consentType, learnerId: childId };
  });
}
