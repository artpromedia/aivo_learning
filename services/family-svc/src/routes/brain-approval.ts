import { FastifyInstance } from "fastify";
import { desc, eq } from "drizzle-orm";
import { brainStates, brainStateSnapshots, learners, canTeach } from "@aivo/db";
import { authenticateRequest, verifyParentOwnership } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { postLearnersByLearnerIdBrainApprovalSchema } from "./schemas.js";
import { familyRouteLog } from "../lib/route-log.js";

/**
 * Shared-DB brain-approval sync (P0 — the microservices teach gate).
 *
 * In the web-BFF onboarding, the parent reviews and approves the Brain Clone
 * on the web, which records the approval ONLY in the web app's LOCAL
 * brain_states. But learning-svc gates lesson-session starts on a SHARED-DB
 * brain_states row existing (brain-svc GET 404 → 503 fail-closed) and gates
 * learning-path init on `canTeach(approval_status)` — and no production path
 * created that row for web-onboarded learners, so their sessions could never
 * start in the microservices topology.
 *
 * POST /api/family/learners/:learnerId/brain-approval
 *
 * Mirrors the parent approval that JUST happened on the web into the shared
 * store. The parent-approval gate is NOT weakened:
 *   - WRITE-gated on parent ownership (`learners.parent_id === caller`,
 *     re-verified here server-side) or PLATFORM_ADMIN — the general read
 *     union (verifyLearnerAccess) is deliberately NOT accepted for this
 *     mutation.
 *   - It only records `approved`/`amended` — the statuses brain-svc's own
 *     approve/amend endpoints write after the same human decision.
 *   - If a richer brain-svc-built row already exists, ONLY its approval
 *     status moves (never its profile data); an already-teachable row is a
 *     no-op.
 *   - When no row exists (web-local onboarding never called brain-svc's
 *     clone), a minimal row is created carrying the web profile fields the
 *     caller supplies, `xai_explanation` recording the sync provenance, and a
 *     `parent_approved` snapshot — the same trigger brain-svc stamps.
 */
/**
 * ADR 0012 consolidation flag (GL-A1-2/GL-A1-6): when canonical Brain writes
 * are enforced, this workaround route is RETIRED — the web BFF must call
 * brain-svc's own approve/amend endpoints so the canonical store has exactly
 * one writer. Default OFF (legacy behavior unchanged) until the product lane
 * lands the direct call; every legacy use is logged so the dual-write window
 * is measurable, and flipping the flag needs no deploy on this service.
 */
function canonicalBrainWritesEnforced(): boolean {
  const v = String(process.env.AIVO_BRAIN_CANONICAL_WRITES ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "on" || v === "yes";
}

export async function registerBrainApprovalRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;

  app.post(
    "/api/family/learners/:learnerId/brain-approval",
    { schema: postLearnersByLearnerIdBrainApprovalSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const { learnerId } = request.params as { learnerId: string };

      if (canonicalBrainWritesEnforced()) {
        // Retired, honestly: the same human decision must land through the
        // canonical writer. 410 (not 404) so the caller knows the route is
        // gone on purpose, with the canonical target named.
        familyRouteLog.logger.warn(
          { learnerId, event: "brain_approval_sync_retired" },
          "brain-approval sync called with canonical writes enforced",
        );
        await emitFamilyAudit({
          db,
          request,
          eventType: "BRAIN_APPROVAL_SYNC_RETIRED",
          tenantId: claims.tenantId,
          learnerId,
          resourceId: learnerId,
          details: { canonical: "brain-svc POST /api/brain/{learnerId}/approve" },
          actor: { userId: claims.sub, role: claims.role },
        });
        return reply.code(410).send({
          error: "brain_approval_sync_retired",
          code: "use_canonical_brain_svc",
          canonical: "brain-svc POST /api/brain/{learnerId}/approve",
        });
      }
      familyRouteLog.logger.warn(
        { learnerId, event: "brain_approval_sync_legacy_use" },
        "DEPRECATED brain-approval sync used (ADR 0012 consolidation window)",
      );

      // Mutation gate: parent-owner or platform admin ONLY (never the broader
      // care-team read union — approving a child's brain is a guardian act).
      const isAdmin = claims.role === "PLATFORM_ADMIN";
      if (!isAdmin && !(await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId))) {
        return reply.code(403).send({ error: "Access denied" });
      }

      const body = (request.body ?? {}) as {
        approvalStatus?: string;
        functioningLevel?: string;
        masteryLevels?: Record<string, unknown>;
      };
      const approvalStatus = body.approvalStatus === "amended" ? "amended" : "approved";

      // The shared brain_states row FK-references the shared learners table; a
      // learner that only exists web-locally (pure self-contained topology)
      // cannot be synced — report it distinctly so the caller logs, not 500s.
      const [learner] = await db
        .select({ id: learners.id, tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, learnerId))
        .limit(1);
      if (!learner) {
        return reply.code(404).send({ error: "Learner not found in shared store" });
      }

      const [existing] = await db
        .select()
        .from(brainStates)
        .where(eq(brainStates.learnerId, learnerId))
        .orderBy(desc(brainStates.version))
        .limit(1);

      if (existing) {
        // Already teachable (approved/amended, e.g. via brain-svc's own
        // approve) → nothing to move; report the current truth.
        if (canTeach(existing.approvalStatus)) {
          return {
            learnerId,
            approvalStatus: existing.approvalStatus as string,
            version: existing.version ?? 1,
            created: false,
          };
        }
        // Flip ONLY the approval status — never overwrite a service-built
        // profile with the web's thinner one.
        await db
          .update(brainStates)
          .set({ approvalStatus, updatedAt: new Date() })
          .where(eq(brainStates.id, existing.id));
        await db.insert(brainStateSnapshots).values({
          brainStateId: existing.id,
          learnerId,
          version: existing.version ?? 1,
          trigger: approvalStatus === "amended" ? "parent_amended" : "parent_approved",
          snapshot: { ...existing, approvalStatus },
        });
        await emitFamilyAudit({
          db,
          request,
          eventType: "BRAIN_APPROVAL_SYNCED",
          tenantId: learner.tenantId,
          learnerId,
          resourceId: existing.id,
          details: { approvalStatus, created: false, source: "web-bff" },
          actor: { userId: claims.sub, role: claims.role },
        });
        return { learnerId, approvalStatus, version: existing.version ?? 1, created: false };
      }

      // No shared row yet (web-local onboarding never reached brain-svc's
      // clone pipeline): create the minimal approved row so learning-svc's
      // gates open. Mastery scale note: web-local masteryLevels are 0..1 —
      // the same scale brain-svc's clone pipeline writes.
      const masteryLevels =
        body.masteryLevels && typeof body.masteryLevels === "object" && !Array.isArray(body.masteryLevels)
          ? body.masteryLevels
          : {};
      const functioningLevel =
        typeof body.functioningLevel === "string" && body.functioningLevel.trim()
          ? body.functioningLevel.trim()
          : "STANDARD";
      const [created] = await db
        .insert(brainStates)
        .values({
          tenantId: learner.tenantId,
          learnerId,
          version: 1,
          masteryLevels,
          functioningLevelProfile: { level: functioningLevel },
          approvalStatus,
          xaiExplanation: {
            source: "web_bff_approval_sync",
            approvedBy: claims.sub,
            approvedAt: new Date().toISOString(),
          },
        })
        .returning();
      await db.insert(brainStateSnapshots).values({
        brainStateId: created.id,
        learnerId,
        version: 1,
        trigger: approvalStatus === "amended" ? "parent_amended" : "parent_approved",
        snapshot: { ...created },
      });
      await emitFamilyAudit({
        db,
        request,
        eventType: "BRAIN_APPROVAL_SYNCED",
        tenantId: learner.tenantId,
        learnerId,
        resourceId: created.id,
        details: { approvalStatus, created: true, source: "web-bff" },
        actor: { userId: claims.sub, role: claims.role },
      });
      return { learnerId, approvalStatus, version: 1, created: true };
    },
  );
}
