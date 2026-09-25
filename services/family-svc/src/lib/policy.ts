/**
 * Learner-scoped authorization resolver — family-svc shim.
 *
 * The engine (grant loading, expiry, canonical tombstones over legacy links,
 * permission keys, sensitive categories, the guardian-seat and teacher
 * relationship decisions and the bulk listings) moved verbatim to @aivo/db
 * (packages/db/src/learner-policy/action-policy.ts) so every service decides
 * learner authority on the same code. This module re-exports it under the
 * names family-svc routes and tests have always imported
 * (`resolveLearnerAccess`, `Decision`, `ResolveOptions`, `PolicyDecision`);
 * @aivo/db names the resolver `resolveLearnerActionAccess` because its own
 * lower-level, relationship-only `resolveLearnerAccess` already exists.
 *
 * Only the Fastify pre-handler (`requireLearnerScopedPermission`) lives here.
 * See docs/caregiver-therapist/05-authorization-model.md for the model and
 * docs/caregiver-therapist/04-permissions-and-policy.md for the catalogue.
 */
import { resolveLearnerActionAccess, type LearnerActionDecision } from "@aivo/db";

export {
  resolveLearnerActionAccess as resolveLearnerAccess,
  resolveTeacherLink,
  listTeacherLearnerIds,
  resolveGuardianSeat,
  resolveEffectivePermissions,
  listAccessibleLearnerGrants,
  loadLearnerGrantEntries,
  listAccessibleLearners,
} from "@aivo/db";
export type {
  LearnerActionDecision as Decision,
  PolicyDenyReason,
  ResolveLearnerActionOptions as ResolveOptions,
  AccessibleLearnerGrant,
} from "@aivo/db";

/**
 * Fastify pre-handler factory. Use as
 *   `app.get("/.../:learnerId/x", { preHandler: requireLearnerScopedPermission("caregiver.progress.view") }, ...)`
 *
 * The pre-handler:
 *  - requires authentication via the existing `authenticateRequest`.
 *  - extracts `learnerId` from `request.params` (configurable via opts).
 *  - calls `resolveLearnerAccess`.
 *  - on deny, returns a 403 with the policy reason and emits an audit row
 *    (`ACCESS_DENIED`).
 *  - on allow, stashes the decision on `request.policy` for downstream
 *    code to read (so route handlers can use the grantId for further
 *    business logic without re-resolving).
 */
export function requireLearnerScopedPermission(
  action: string,
  opts: {
    learnerParam?: string;
    organizationFrom?: (req: any) => string | undefined;
    resourceCategories?: (req: any) => string[];
  } = {},
) {
  const learnerParam = opts.learnerParam ?? "learnerId";
  return async function preHandler(request: any, reply: any) {
    const { authenticateRequest } = await import("../auth.js");
    const { emitFamilyAudit } = await import("./audit.js");
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;

    const learnerId = (request.params ?? {})[learnerParam];
    if (typeof learnerId !== "string") {
      reply.code(400).send({ error: `Missing :${learnerParam}` });
      return;
    }

    const organizationId = opts.organizationFrom?.(request);
    const resourceCategories = opts.resourceCategories?.(request);

    const db = request.server.db ?? (request as any).db;
    if (!db) {
      // The pre-handler should never run without db on request — fail closed.
      reply.code(500).send({ error: "Policy resolver unavailable" });
      return;
    }
    const decision = await resolveLearnerActionAccess(db, {
      user: claims,
      action,
      learnerId,
      organizationId,
      resourceCategories,
    });

    if (!decision.allow) {
      await emitFamilyAudit({
        db,
        request,
        eventType: "ACCESS_DENIED" as any,
        tenantId: claims.tenantId,
        learnerId,
        details: { action, reason: decision.reason },
        actor: { userId: claims.sub, role: claims.role },
      });
      reply.code(403).send({
        error: "Access denied",
        code: decision.reason,
      });
      return;
    }

    (request as any).policy = {
      action,
      learnerId,
      grantId: decision.grantId,
      relationship: decision.relationship,
      claims,
    };
  };
}

export type PolicyDecision = LearnerActionDecision;
