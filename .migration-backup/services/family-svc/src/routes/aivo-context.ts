import { FastifyInstance } from "fastify";
import { eq, desc } from "drizzle-orm";
import crypto from "node:crypto";
import {
  learners,
  caregiverObservations,
  learnerBrainProfiles,
  brainProfileChanges,
} from "@aivo/db";
import { authenticateRequest, runScoped } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";

/**
 * Parent free-text → AIVO surface-flip. Two web data-layer functions back
 * onto this file; BOTH take only free text (no learner/tenant id), so the
 * caller is derived from the authenticated claims and the target learner is
 * resolved from the parent's own learner roster (`learners.parent_id`), the
 * same ownership spine `verifyParentOwnership` keys off:
 *
 *  - sendContextToAivo(text)   → POST /api/family/aivo-context
 *      A parent/guardian giving AIVO free-text context about their child
 *      during onboarding / brain-review. Persisted as a caregiver
 *      observation (the existing parent-notes store) with category
 *      "AIVO Context", authored by the caller. Responds { sent: true }.
 *
 *  - submitChangeRequest(text) → POST /api/family/change-request
 *      A parent submitting a free-text change request about their child's
 *      plan / brain profile. Recorded in the existing brain_profile_changes
 *      timeline as a parent amendment (requires_ack), the free text living
 *      in `summary`. Responds { submitted: true }.
 *
 * Auth + db follow the same pattern as reports-recs.ts / recommendations.ts:
 * `authenticateRequest` for claims, `runScoped` for the RLS-scoped learner
 * read, `db` decorated on the app exactly like the sibling routes.
 */
export async function registerAivoContextRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;

  /**
   * Resolve the caller's own learner (parent ownership). When a parent has
   * more than one learner we take their most recently created one — the
   * onboarding / brain-review flows these endpoints back are single-child
   * (the child just being set up), which is the newest learner. Returns null
   * when the caller owns no learner.
   */
  async function resolveParentLearner(
    claims: { tenantId: string; sub: string; role: string },
  ): Promise<{ id: string } | null> {
    const rows = await runScoped(db, claims, (tx) =>
      tx
        .select({ id: learners.id, createdAt: learners.createdAt })
        .from(learners)
        .where(eq(learners.parentId, claims.sub))
        .orderBy(desc(learners.createdAt))
        .limit(1),
    );
    return rows[0] ? { id: rows[0].id } : null;
  }

  // sendContextToAivo — persist the parent's free-text context as a caregiver
  // observation against their child. tenant + author from claims; the text is
  // the observation `notes`, tagged category "AIVO Context".
  app.post("/api/family/aivo-context", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;

    const { text } = (request.body ?? {}) as { text?: string };
    if (typeof text !== "string" || !text.trim()) {
      return reply.code(400).send({ error: "text is required" });
    }

    const learner = await resolveParentLearner(claims);
    if (!learner) {
      return reply.code(404).send({ error: "No learner found for this account" });
    }

    const [obs] = await db
      .insert(caregiverObservations)
      .values({
        tenantId: claims.tenantId,
        learnerId: learner.id,
        submittedBy: claims.sub,
        category: "AIVO Context",
        notes: text,
      })
      .returning();

    await emitFamilyAudit({
      db,
      request,
      eventType: "PARENT_AIVO_CONTEXT_SUBMITTED",
      tenantId: claims.tenantId,
      learnerId: learner.id,
      resourceId: obs?.id ?? null,
      details: { category: "AIVO Context", submittedBy: claims.sub },
    });

    return { sent: true };
  });

  // submitChangeRequest — record the parent's free-text change request on the
  // child's brain-profile change timeline as a parent amendment. The request
  // text lives in `summary`; `requires_ack` marks it for parent follow-up.
  app.post("/api/family/change-request", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;

    const { text } = (request.body ?? {}) as { text?: string };
    if (typeof text !== "string" || !text.trim()) {
      return reply.code(400).send({ error: "text is required" });
    }

    const learner = await resolveParentLearner(claims);
    if (!learner) {
      return reply.code(404).send({ error: "No learner found for this account" });
    }

    // brain_profile_changes is anchored to a learner_brain_profiles revision.
    // Use the learner's current profile (newest) so the change interleaves on
    // the same spine the approvals timeline reads.
    const [profile] = await db
      .select({ id: learnerBrainProfiles.id, revision: learnerBrainProfiles.revision })
      .from(learnerBrainProfiles)
      .where(eq(learnerBrainProfiles.learnerId, learner.id))
      .orderBy(desc(learnerBrainProfiles.revision))
      .limit(1);

    if (!profile) {
      return reply.code(404).send({ error: "No brain profile found for this learner" });
    }

    const changeId = `bpc-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
    await db.insert(brainProfileChanges).values({
      id: changeId,
      tenantId: claims.tenantId,
      learnerId: learner.id,
      brainProfileId: profile.id,
      revision: profile.revision,
      kind: "structural",
      fields: [],
      summary: text,
      source: "amendment",
      requiresAck: true,
      createdAt: new Date().toISOString(),
    });

    await emitFamilyAudit({
      db,
      request,
      eventType: "PARENT_CHANGE_REQUEST_SUBMITTED",
      tenantId: claims.tenantId,
      learnerId: learner.id,
      resourceId: changeId,
      details: { brainProfileId: profile.id, revision: profile.revision },
    });

    return { submitted: true };
  });
}
