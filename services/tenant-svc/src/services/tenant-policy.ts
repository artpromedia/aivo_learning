import {
  canReadParentPrivateNotes,
  canViewDistrictAnalytics,
  canMutateBrainGovernanceFields,
} from "@aivo/enterprise-core";
import type { TenantRole } from "@aivo/enterprise-core";

export interface TenantPolicyDecision {
  allowed: boolean;
  reason: string;
}

export function decideRosterAccess(role: TenantRole | undefined): TenantPolicyDecision {
  if (!role) return { allowed: false, reason: "missing_role" };
  switch (role) {
    case "school_admin":
    case "district_admin":
    case "platform_admin":
    case "service":
      return { allowed: true, reason: "ok" };
    default:
      return { allowed: false, reason: `role_${role}_cannot_access_roster` };
  }
}

/**
 * Provisioning the tenant hierarchy (create district / school / class) is an
 * administrative action. School admins are intentionally NOT permitted here
 * (they manage rosters within their own school via `decideRosterAccess`, not
 * the district/school topology). The `service` principal is allowed for
 * SIS/roster automation.
 */
export function decideTenantProvisioning(role: TenantRole | undefined): TenantPolicyDecision {
  if (!role) return { allowed: false, reason: "missing_role" };
  switch (role) {
    case "district_admin":
    case "platform_admin":
    case "service":
      return { allowed: true, reason: "ok" };
    default:
      return { allowed: false, reason: `role_${role}_cannot_provision_tenant` };
  }
}

/**
 * Reading the tenant topology (district school list, etc.) is broader than
 * provisioning — school admins legitimately need to enumerate the schools in
 * their district. Per-row tenant scope is enforced in the handler against
 * `enterpriseContext.tenantId`; this gate only filters out roles that have no
 * business reading the tenant hierarchy at all (parents, learners).
 */
export function decideTenantRead(role: TenantRole | undefined): TenantPolicyDecision {
  if (!role) return { allowed: false, reason: "missing_role" };
  switch (role) {
    case "school_admin":
    case "district_admin":
    case "platform_admin":
    case "service":
      return { allowed: true, reason: "ok" };
    default:
      return { allowed: false, reason: `role_${role}_cannot_read_tenant` };
  }
}

export function decideDistrictAnalyticsAccess(role: TenantRole | undefined): TenantPolicyDecision {
  if (canViewDistrictAnalytics(role)) {
    return { allowed: true, reason: "ok" };
  }
  return { allowed: false, reason: `role_${role ?? "none"}_cannot_view_district_analytics` };
}

export function decideParentPrivateNoteAccess(role: TenantRole | undefined): TenantPolicyDecision {
  if (canReadParentPrivateNotes(role)) {
    return { allowed: true, reason: "ok" };
  }
  return { allowed: false, reason: `role_${role ?? "none"}_cannot_read_parent_private_notes` };
}

export function decideBrainMutationAccess(role: TenantRole | undefined): TenantPolicyDecision {
  if (canMutateBrainGovernanceFields(role)) {
    return { allowed: true, reason: "ok" };
  }
  return { allowed: false, reason: `role_${role ?? "none"}_cannot_mutate_brain` };
}
