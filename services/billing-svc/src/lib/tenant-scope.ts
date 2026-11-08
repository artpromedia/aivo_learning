import type { JWTPayload } from "@aivo/security";

/**
 * Cross-tenant guard for privileged roles: PLATFORM_ADMIN acts globally;
 * DISTRICT_ADMIN is a customer-org role and may only act inside their OWN
 * tenant — a district A admin must never read or mutate an unrelated
 * tenant's billing (mirror of seats.ts ensureOwnTenant).
 */
export function adminScopeAllows(
  user: JWTPayload,
  targetTenantId: string | null | undefined,
): boolean {
  if (user.role === "PLATFORM_ADMIN") return true;
  if (user.role === "DISTRICT_ADMIN") {
    return Boolean(user.tenantId && targetTenantId && user.tenantId === targetTenantId);
  }
  return false;
}
