import type { FastifyReply, FastifyRequest } from "fastify";
import { verifyJWT, isPlatformRole, isEnterpriseAdminRole } from "@aivo/security";

/**
 * Namespace role-family guards (admin separation §13).
 * ------------------------------------------------------------------
 * admin-svc serves BOTH the platform control plane and customer org
 * administration. Historically a single loose `requireAdmin` accepted
 * PLATFORM_ADMIN *and* DISTRICT_ADMIN for platform-global endpoints — ambiguous
 * middleware that let a district admin reach cross-tenant operations. These
 * guards run as namespace-level preHandlers so platform and enterprise route
 * groups have CLEARLY separated authorization, independent of (and in addition
 * to) each route's granular `requirePermission`:
 *
 *   - requirePlatformActor   → only internal platform roles (isPlatformRole)
 *   - requireEnterpriseActor → org admins (isEnterpriseAdminRole) ONLY
 *
 * PLATFORM_ADMIN is deliberately NOT admitted to the enterprise namespace
 * (redesign P0-4). A platform operator who needs to see a customer console
 * uses the audited impersonation workflow: identity-svc mints a token that
 * carries the CUSTOMER role being impersonated plus `impersonatedBy`
 * operator attribution, so it passes these gates the same way the
 * customer's own staff does and stays distinguishable in every audit row.
 * Ordinary cross-tenant platform access to customer data was neither
 * attributed nor announced — the service now refuses it.
 *
 * Role family comes from the verified JWT, never a client-supplied header.
 */

interface AdminJwtPayload {
  sub: string;
  role: string;
  email?: string;
}

async function verified(req: FastifyRequest, reply: FastifyReply, acceptWorkforceAccess = false): Promise<AdminJwtPayload | null> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.code(401).send({ error: "missing_bearer_token" });
    return null;
  }
  try {
    const payload = (await verifyJWT(auth.slice("Bearer ".length).trim(), { acceptWorkforceAccess })) as AdminJwtPayload;
    (req as FastifyRequest & { user?: AdminJwtPayload }).user = payload;
    return payload;
  } catch {
    reply.code(401).send({ error: "invalid_token" });
    return null;
  }
}

/** Platform namespace: reject any non-platform role (district/school/consumer). */
export async function requirePlatformActor(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  // Only these owners lock current workforce authority and record disclosure in the same transaction.
  const route = req.routeOptions?.url;
  const checkedRead = (req.method === "GET" || req.method === "HEAD") &&
    (route === "/api/admin-svc/feature-flags" || route === "/api/admin-svc/platform-config");
  const checkedValidate = req.method === "POST" && route === "/api/admin-svc/platform-config/:domain/validate";
  const payload = await verified(req, reply, checkedRead || checkedValidate);
  if (!payload) return;
  if (!isPlatformRole(payload.role)) {
    // `code` is the typed denial the redesign contracts name (additive).
    reply.code(403).send({ error: "platform_namespace_forbidden", code: "platform.forbidden", role: payload.role });
  }
}

/**
 * Enterprise namespace: org admins only. A PLATFORM_ADMIN token is refused
 * here like any other non-customer role — operators enter through audited
 * impersonation, which arrives carrying the customer role (P0-4).
 */
export async function requireEnterpriseActor(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const payload = await verified(req, reply);
  if (!payload) return;
  if (!isEnterpriseAdminRole(payload.role)) {
    reply.code(403).send({ error: "enterprise_namespace_forbidden", code: "enterprise.forbidden", role: payload.role });
  }
}
