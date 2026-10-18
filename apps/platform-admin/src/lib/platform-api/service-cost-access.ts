import type { PlatformRole } from "@/lib/rbac/roles";

export const SERVICE_COST_ALLOWED_ROLES = ["super", "finance"] as const;

export function canAccessServiceCost(role: PlatformRole): role is (typeof SERVICE_COST_ALLOWED_ROLES)[number] {
  return SERVICE_COST_ALLOWED_ROLES.includes(role as (typeof SERVICE_COST_ALLOWED_ROLES)[number]);
}
