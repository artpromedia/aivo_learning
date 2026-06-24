import type { FastifyReply, FastifyRequest } from "fastify";
import type { TenantRole } from "@aivo/enterprise-core";
import type { TenantPolicyDecision } from "../services/tenant-policy.js";

/**
 * Enforce a tenant-policy decision against the caller's role from the
 * enterprise auth context. Returns `true` when allowed; on denial it sends the
 * 401/403 response and returns `false` so the handler can `return` immediately.
 *
 * `registerEnterpriseAuthHook` has already verified the JWT and populated
 * `request.enterpriseContext.actorRole` (a lowercase `TenantRole`). Until now
 * tenant-svc routes were gated only by token-presence — this adds the missing
 * per-route role authorization (closes the "any authenticated principal can
 * provision districts/schools/classes or import rosters" gap).
 */
export function enforceTenantPolicy(
  request: FastifyRequest,
  reply: FastifyReply,
  decide: (role: TenantRole | undefined) => TenantPolicyDecision,
): boolean {
  const role = request.enterpriseContext?.actorRole;
  if (!role) {
    reply.code(401).send({ error: "authentication_required" });
    return false;
  }
  const decision = decide(role);
  if (!decision.allowed) {
    reply.code(403).send({ error: "forbidden", reason: decision.reason });
    return false;
  }
  return true;
}
