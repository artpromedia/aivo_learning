/**
 * DV19 / D14: who may act as AIVO's safety moderator. A PLATFORM_ADMIN holds
 * every permission, so moderation is a separate, revocable grant (0509):
 * another active platform admin grants it with a reason and can revoke it.
 * comms-svc checks for an open grant on every moderator request.
 */
import { FastifyInstance } from "fastify";
import { and, desc, eq, isNull } from "drizzle-orm";
import { adminAuditLog, appendAudit, platformSafetyModeratorGrants } from "@aivo/db";
import { capabilityPreHandler } from "../lib/auth.js";
import { requirePlatformCapabilityPolicy } from "../lib/owner-route-policy.js";
import { verifyStepUpViaIdentity } from "../lib/step-up-internal.js";

export const SAFETY_MODERATOR_GRANT_STEP_UP_SCOPE = "safety:moderator-grant";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const GRANT_REFUSALS: Record<string, { status: 409 | 422; code: string }> = {
  chk_platform_safety_moderator_grants_not_self: { status: 409, code: "grant_to_self" },
  safety_moderator_grant_grantee: { status: 422, code: "grantee_not_active_platform_admin" },
  safety_moderator_grant_granter: { status: 409, code: "granter_not_active_platform_admin" },
  safety_moderator_grant_revoker: { status: 409, code: "revoker_not_active_platform_admin" },
  uniq_platform_safety_moderator_grants_open: { status: 409, code: "already_granted" },
  chk_platform_safety_moderator_grants_reason: { status: 422, code: "reason_required" },
};

function grantRefusal(err: any) {
  const text = `${err?.message ?? ""} ${err?.cause?.message ?? ""} ${err?.constraint_name ?? ""} ${err?.cause?.constraint_name ?? ""}`;
  for (const [needle, refusal] of Object.entries(GRANT_REFUSALS)) if (text.includes(needle)) return refusal;
  return null;
}

async function audit(tx: any, req: any, action: string, grantId: string, details: Record<string, unknown>) {
  const actor = req.user;
  await appendAudit(tx, "admin_audit_log", adminAuditLog, {
    action,
    actorId: actor.sub,
    actorEmail: actor.email || "",
    actorRole: actor.role,
    onBehalfOfId: null,
    resourceType: "safety_moderator_grant",
    resourceId: grantId,
    details,
    ipAddress: req.ip || null,
    userAgent: (req.headers["user-agent"] as string) || null,
    tenantId: null,
  });
}

export function registerSafetyModeratorGrantRoutes(app: FastifyInstance, db: any) {
  app.get(
    "/api/admin-svc/safety-moderator-grants",
    { preHandler: [requirePlatformCapabilityPolicy, capabilityPreHandler("security.read")] },
    async (req: any) => {
      const open = (req.query as { open?: string })?.open === "true";
      const rows = await db.select().from(platformSafetyModeratorGrants)
        .where(open ? isNull(platformSafetyModeratorGrants.revokedAt) : undefined)
        .orderBy(desc(platformSafetyModeratorGrants.grantedAt))
        .limit(500);
      return { grants: rows };
    },
  );

  app.post(
    "/api/admin-svc/safety-moderator-grants",
    { preHandler: [requirePlatformCapabilityPolicy, capabilityPreHandler("security.manage")] },
    async (req: any, reply) => {
      if (!(await verifyStepUpViaIdentity(req, SAFETY_MODERATOR_GRANT_STEP_UP_SCOPE))) {
        return reply.status(401).send({ error: "step_up_required", code: "step_up_required", scope: SAFETY_MODERATOR_GRANT_STEP_UP_SCOPE });
      }
      const { userId, reason } = (req.body ?? {}) as { userId?: string; reason?: string };
      if (typeof userId !== "string" || !UUID_RE.test(userId) || typeof reason !== "string" || !reason.trim()) {
        return reply.status(400).send({ error: "userId and a reason are required" });
      }
      try {
        const grant = await db.transaction(async (tx: any) => {
          const [row] = await tx.insert(platformSafetyModeratorGrants)
            .values({ userId, grantedBy: req.user.sub, reason: reason.trim() }).returning();
          await audit(tx, req, "SAFETY_MODERATOR_GRANTED", row.id, { userId });
          return row;
        });
        return reply.status(201).send({ grant });
      } catch (err) {
        const refused = grantRefusal(err);
        if (!refused) throw err;
        return reply.status(refused.status).send({ error: refused.code, code: refused.code });
      }
    },
  );

  app.post(
    "/api/admin-svc/safety-moderator-grants/:id/revoke",
    { preHandler: [requirePlatformCapabilityPolicy, capabilityPreHandler("security.manage")] },
    async (req: any, reply) => {
      if (!(await verifyStepUpViaIdentity(req, SAFETY_MODERATOR_GRANT_STEP_UP_SCOPE))) {
        return reply.status(401).send({ error: "step_up_required", code: "step_up_required", scope: SAFETY_MODERATOR_GRANT_STEP_UP_SCOPE });
      }
      const { id } = req.params as { id: string };
      if (!UUID_RE.test(id)) return reply.status(404).send({ error: "Grant not found" });
      try {
        const outcome = await db.transaction(async (tx: any) => {
          const [row] = await tx.update(platformSafetyModeratorGrants)
            .set({ revokedAt: new Date(), revokedBy: req.user.sub })
            .where(and(eq(platformSafetyModeratorGrants.id, id), isNull(platformSafetyModeratorGrants.revokedAt)))
            .returning();
          if (!row) {
            const [existing] = await tx.select({ id: platformSafetyModeratorGrants.id }).from(platformSafetyModeratorGrants)
              .where(eq(platformSafetyModeratorGrants.id, id));
            return existing ? ({ status: "already_revoked" } as const) : ({ status: "not_found" } as const);
          }
          await audit(tx, req, "SAFETY_MODERATOR_REVOKED", row.id, { userId: row.userId });
          return { status: "revoked", grant: row } as const;
        });
        if (outcome.status === "not_found") return reply.status(404).send({ error: "Grant not found" });
        if (outcome.status === "already_revoked") return { ok: true, alreadyRevoked: true };
        return { ok: true, grant: outcome.grant };
      } catch (err) {
        const refused = grantRefusal(err);
        if (!refused) throw err;
        return reply.status(refused.status).send({ error: refused.code, code: refused.code });
      }
    },
  );
}
