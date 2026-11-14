import { FastifyInstance } from "fastify";
import { and, desc, eq, isNull, or } from "drizzle-orm";
import { consentRecords, learners } from "@aivo/db";
import { authenticateRequest, isUuid, runScoped, verifyParentOwnership, type AuthUser } from "../auth.js";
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
 * learners.id is also resolved) must name a learner the caller owns
 * (`learners.parent_id`, the same check every family write uses) in the
 * caller's tenant. School-admin consent-gap reads count these rows, so an
 * unowned write would forge consent for another family's child. Nothing is
 * revoked, inserted or audited before those checks pass.
 *
 * The role gate is deliberate: a co-parent seat, a caregiver or therapist
 * grant, a teacher link and school / district staff are READ relationships —
 * none of them records a guardian's consent here.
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
  // learners.id resolves to the same learner. Read in the caller's tenant
  // context (the seam every family route uses): on the row-level-secured
  // runtime role a learner of another tenant is not visible at all, and on
  // the owner role the tenant is compared explicitly by the caller below.
  const findLearner = async (claims: Pick<AuthUser, "tenantId" | "sub" | "role">, learnerId: string) => {
    const [learner] = await runScoped(db, claims, (tx) =>
      tx
        .select({ id: learners.id, userId: learners.userId, tenantId: learners.tenantId })
        .from(learners)
        .where(or(eq(learners.userId, learnerId), eq(learners.id, learnerId)))
        .limit(1),
    );
    return learner;
  };

  app.get("/api/family/consent", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = (request.query as { learnerId?: string }) || {};
    let where = eq(consentRecords.parentId, claims.sub);
    if (learnerId) {
      if (!isUuid(learnerId)) return [];
      // Only ever the caller's own rows (parent_id = sub, above); the lookup
      // just lets a learners.id name the same child as its users.id.
      const learner = await findLearner(claims, learnerId).catch(() => undefined);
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
    // The audit row is stamped with the learner's tenant once ownership is
    // proven; an account-level consent carries the caller's own.
    let auditTenantId: string | null = isUuid(claims.tenantId) ? claims.tenantId : null;
    if (body.learnerId !== undefined && body.learnerId !== null) {
      if (!isUuid(body.learnerId)) {
        return reply.code(400).send({ error: "learnerId must be a UUID" });
      }
      // Fail closed: a lookup that cannot answer is a refusal, never a write.
      const learner = await findLearner(claims, body.learnerId).catch(() => undefined);
      // A tenant-scoped caller must be in the learner's tenant. A caller whose
      // tenant claim is not a UUID is decided on parent ownership alone —
      // exactly how verifyParentOwnership treats that claim everywhere else.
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
      auditTenantId = learner.tenantId;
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
        tenantId: auditTenantId,
        learnerId: childId ?? "",
        resourceId: inserted.id,
        details: { consentType, granted: true, version: CONSENT_VERSION },
        actor: { userId: claims.sub, role: claims.role },
      });
      return rowView(inserted);
    }
    await emitFamilyAudit({
      db,
      request,
      eventType: "PARENT_CONSENT_CHANGED",
      tenantId: auditTenantId,
      learnerId: childId ?? "",
      details: { consentType, granted: false },
      actor: { userId: claims.sub, role: claims.role },
    });
    return { status: "revoked", consentType, learnerId: childId };
  });
}
