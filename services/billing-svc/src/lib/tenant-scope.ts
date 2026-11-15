import type { JWTPayload } from "@aivo/security";

/**
 * Canonical spelling of the two roles this helper decides on. Tokens and
 * service-local guards carry both the enum spelling (`DISTRICT_ADMIN`) and
 * the lowercase spelling (`district_admin`); `seats.ts` has always accepted
 * both, so the shared helper does too. Only those two exact spellings are
 * recognised, the same set `seats.ts` `isPlatform` / `isDistrict` accept:
 * a mixed-case or padded value is not a role.
 */
function scopeRole(role: unknown): "PLATFORM_ADMIN" | "DISTRICT_ADMIN" | null {
  if (role === "PLATFORM_ADMIN" || role === "platform_admin") return "PLATFORM_ADMIN";
  if (role === "DISTRICT_ADMIN" || role === "district_admin") return "DISTRICT_ADMIN";
  return null;
}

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
  const role = scopeRole(user.role);
  if (role === "PLATFORM_ADMIN") return true;
  if (role === "DISTRICT_ADMIN") {
    return Boolean(user.tenantId && targetTenantId && user.tenantId === targetTenantId);
  }
  return false;
}
