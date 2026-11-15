/**
 * Whether a federated sign-in (SAML ACS, OIDC callback) may issue a session
 * for the account the IdP asserted, and the refusal it answers otherwise
 * (P1 review, "SSO refusals").
 *
 * The routes refused a deactivated account, an account holding a stored
 * platform role, and a suspended tenant without a log line, so an operator
 * could not tell a locked-out district user from an IdP outage. Both routes
 * now take the decision here and refuse through `refuseSsoSignIn`, which
 * logs the refusal with the hashed address (`emailLogHash`), the user id,
 * the tenant and a reason code, through the identity route log (Fastify's
 * `req.log` is a no-op in this service).
 *
 * Precedence: deactivated, then a stored platform role, then tenant
 * suspension. That was SAML's order; OIDC checked the tenant before the
 * platform role, but the tenant check always allows a platform-role account
 * in its home tenant (decideTenantSessionAccess, basis "platform_staff"),
 * and the account is looked up in the IdP's tenant, so both orders answer
 * the same. A new (JIT) account is checked against tenant suspension only; the role
 * and cross-tenant checks stay in the routes, before or after this as they
 * were.
 */
import { emailLogHash, isPlatformRole } from "@aivo/security";
import { platformAdminLoginUrl } from "./platform-links.js";
import { decideTenantSessionAccess, tenantSessionRefusalBody } from "./released-family.js";
import { identityRouteLog } from "./route-log.js";

export type SsoRail = "saml" | "oidc";

export type SsoRefusalReason = "account_deactivated" | "platform_role_stored" | "tenant_suspended";

export type SsoAccountDecision =
  | { allowed: true; provision: boolean }
  | {
      allowed: false;
      reason: SsoRefusalReason;
      status: number;
      body: Record<string, unknown>;
      /** The tenant's status when the tenant refused (suspended, missing, …). */
      tenantStatus?: string;
    };

export interface SsoAccountSubject {
  /** The existing account in the IdP's tenant, or null for a JIT sign-in. */
  user: { id: string; role: string; tenantId: string | null; deactivatedAt?: Date | string | null } | null;
  /** The role a JIT account would get. */
  role: string;
  tenantId: string;
}

const DEACTIVATED = { error: "Account has been deactivated. Contact support." };

export async function decideSsoAccountAccess(
  db: any,
  subject: SsoAccountSubject,
): Promise<SsoAccountDecision> {
  const { user } = subject;
  if (user?.deactivatedAt) {
    return { allowed: false, reason: "account_deactivated", status: 403, body: DEACTIVATED };
  }
  if (user && isPlatformRole(user.role)) {
    // A STORED platform-plane identity (whatever the IdP asserted) never
    // receives a customer session from a district IdP: the same boundary as
    // district-login and the Clerk exchange. Typed, and disclosed only after
    // the IdP proved the identity (§17 carve-out).
    return {
      allowed: false,
      reason: "platform_role_stored",
      status: 403,
      body: { error: "platform_surface_required", next: platformAdminLoginUrl() },
    };
  }
  const tenantAccess = await decideTenantSessionAccess(
    db,
    user ?? { id: null, role: subject.role, tenantId: subject.tenantId },
  );
  if (!tenantAccess.allowed) {
    return {
      allowed: false,
      reason: "tenant_suspended",
      status: tenantAccess.status,
      body: tenantSessionRefusalBody(),
      tenantStatus: tenantAccess.tenantStatus,
    };
  }
  return { allowed: true, provision: !user };
}

/** Logs a refused federated sign-in (hashed address, ids, reason code) and sends the refusal. */
export function refuseSsoSignIn(
  reply: any,
  rail: SsoRail,
  ctx: { slug: string; email: string; userId: string | null; tenantId: string },
  decision: Extract<SsoAccountDecision, { allowed: false }>,
) {
  identityRouteLog.logger.warn(
    {
      event: "sso_signin_refused",
      rail,
      reason: decision.reason,
      slug: ctx.slug,
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      emailHash: emailLogHash(ctx.email),
      ...(decision.tenantStatus ? { tenantStatus: decision.tenantStatus } : {}),
    },
    `${rail === "saml" ? "SAML" : "OIDC"} sign-in refused: ${decision.reason}`,
  );
  return reply.status(decision.status).send(decision.body);
}
