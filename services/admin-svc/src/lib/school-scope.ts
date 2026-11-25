/**
 * THE school-scope guard for every admin-svc `/admin/schools/:schoolId/*`
 * route (school-scope canonicalization,
 * docs/school-scope-canonicalization.md).
 *
 * Replaces the eight local guard variants that authorized with the id
 * equality `payload.tenantId === :schoolId` ("the school IS a tenant").
 * Authorization now proves the ORGANIZATION and the SCHOOL independently
 * through the shared resolver in @aivo/db:
 *
 *   - the requested `:schoolId` must resolve to a real school record
 *     (schools table → school_tenant_aliases mapping → pre-migration
 *     B2B_SCHOOL tenant adapter);
 *   - its owning tenant must be the caller's `tenantId` claim
 *     (`school_not_in_tenant` otherwise — district admins included);
 *   - SCHOOL_ADMIN / SPED_LEAD additionally need an ACTIVE durable
 *     assignment (`school_not_assigned` / `assignment_revoked`), except in
 *     a single-campus tenant where tenant membership IS the assignment.
 *
 * PLATFORM_ADMIN is deliberately never admitted (redesign P0-4): these are
 * CUSTOMER routes; operators enter only through audited impersonation whose
 * token carries the customer role + tenant + `impersonatedBy` attribution —
 * such tokens pass these gates exactly the way the customer's staff does.
 *
 * The returned `SchoolAccessContext` also answers the DATA question the old
 * equality answered implicitly: `ctx.tenantId` keys the org-scoped tables,
 * `ctx.campusKeys` keys the campus-scoped tables (canonical id + legacy
 * alias), and `ctx.singleCampusTenant` says whether the tenant's data plane
 * IS the campus. Routes must scope every query through the context — never
 * through the raw path param.
 *
 * Denied cross-scope attempts emit a counter + a structured log line
 * (actor, tenant, requested school, code — never learner data).
 */
import { verifyJWT } from "@aivo/security";
import {
  resolveSchoolAccessContext,
  type SchoolAccessContext,
} from "@aivo/db";
import { createCounter, createLogger } from "@aivo/observability";
import { onOwnerPolicyDenial } from "./owner-route-policy.js";

export type { SchoolAccessContext };

const logger = createLogger("admin-svc.school-scope");
const scopeDenials = createCounter("admin_school_scope_denials_total", ["reason", "role"]);

// The owner route policy refuses school routes ahead of requireSchoolScope
// (no bearer, bad token, role, missing tenant claim); those refusals stay on
// this series under the reasons it already used.
const POLICY_DENIAL_REASONS: Readonly<Record<string, string>> = {
  missing_bearer_token: "missing_bearer_token",
  invalid_token: "invalid_token",
  role_forbidden: "forbidden_role",
  school_not_selected: "school_not_selected",
  tenant_claim_required: "tenant_claim_required",
};
onOwnerPolicyDenial((denial) => {
  if (denial.disposition !== "schoolAdmin") return;
  const reason = POLICY_DENIAL_REASONS[denial.code];
  if (reason) scopeDenials.increment(1, { reason, role: denial.role });
});

export interface SchoolScopeActorClaims {
  sub: string;
  role: string;
  tenantId?: string;
  schoolId?: string;
  availableSchoolIds?: string[];
  email?: string;
  /** Display name, when the token carries one (operation receipts show it). */
  name?: string;
  /** Set when this token is an audited impersonation token. */
  impersonatedBy?: string;
}

export interface RequireSchoolScopeOptions {
  /** Roles this route admits (allowlist; unknown roles always refused). */
  roles: readonly string[];
}

/**
 * Verify the bearer token, then resolve + authorize the `:schoolId` path
 * param through the shared resolver. Replies with the structured denial and
 * returns null when refused; returns the full context (actor included) when
 * admitted. Fail closed on every path.
 */
export async function requireSchoolScope(
  req: any,
  reply: any,
  db: any,
  options: RequireSchoolScopeOptions,
): Promise<(SchoolAccessContext & { payload: SchoolScopeActorClaims }) | null> {
  const auth = req.headers.authorization as string | undefined;
  if (!auth?.startsWith("Bearer ")) {
    scopeDenials.increment(1, { reason: "missing_bearer_token", role: "unknown" });
    reply.code(401).send({ error: "missing_bearer_token", code: "missing_bearer_token" });
    return null;
  }
  let payload: SchoolScopeActorClaims;
  try {
    payload = (await verifyJWT(auth.slice(7).trim())) as unknown as SchoolScopeActorClaims;
  } catch {
    scopeDenials.increment(1, { reason: "invalid_token", role: "unknown" });
    reply.code(401).send({ error: "invalid_token", code: "invalid_token" });
    return null;
  }

  if (!options.roles.includes(payload.role)) {
    scopeDenials.increment(1, { reason: "forbidden_role", role: payload.role ?? "unknown" });
    reply.code(403).send({ error: "forbidden", code: "role_forbidden", required_roles: [...options.roles] });
    return null;
  }

  const requestedSchoolId = (req.params as { schoolId?: string } | undefined)?.schoolId;
  if (!requestedSchoolId) {
    // A school route without a :schoolId param is a registration bug — the
    // old guards silently skipped the pin here; this one refuses.
    scopeDenials.increment(1, { reason: "school_not_selected", role: payload.role });
    reply.code(400).send({ error: "school_not_selected", code: "school_not_selected" });
    return null;
  }

  if (!db) {
    // No database: scope cannot be PROVEN, so nothing is served. The old
    // equality check "worked" without a db precisely because it proved
    // nothing.
    reply.code(503).send({ error: "database_unavailable", code: "temporarily_unavailable", retryable: true });
    return null;
  }

  const resolution = await resolveSchoolAccessContext(db, payload, requestedSchoolId, {
    allowedRoles: options.roles,
  });
  if (!resolution.ok) {
    scopeDenials.increment(1, { reason: resolution.code, role: payload.role });
    logger.warn("school scope denied", {
      code: resolution.code,
      actorId: payload.sub ?? null,
      actorRole: payload.role ?? null,
      tenantId: payload.tenantId ?? null,
      requestedSchoolId,
      impersonatedBy: payload.impersonatedBy ?? null,
    });
    // Typed `code` (WS4) next to the legacy `error`, like every B2 denial.
    reply.code(resolution.status).send({ error: resolution.code, code: resolution.code, message: resolution.message });
    return null;
  }

  return { ...resolution.ctx, payload };
}
