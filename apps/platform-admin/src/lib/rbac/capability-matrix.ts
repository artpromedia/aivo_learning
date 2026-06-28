import { Permission, permissionsForRole, hasPermission } from "@aivo/security/permissions";
import { PLATFORM_ADMIN_ROLES } from "@aivo/security/platform";
import { Role } from "@aivo/security/roles";
import type { CapabilityMatrix, CapabilityMatrixRow } from "@/lib/platform-api/types";

/**
 * Roles × capability-areas matrix for the Access console.
 * ------------------------------------------------------------------
 * The HANDOFF is explicit: "the source of truth must be the server permission
 * set, not the client." So the matrix is COMPUTED from `@aivo/security`'s real
 * role→permission policy — never a hand-maintained client map. PLATFORM_ADMIN
 * carries `*`, so it resolves to `manage` everywhere; the scoped internal roles
 * resolve per their granular grants. This is rendered read-only as the operator
 * directory's reference; the actual gate is the per-route + per-mutation check.
 */

const ROLE_LABELS: Partial<Record<Role, string>> = {
  [Role.PLATFORM_ADMIN]: "Super admin",
  [Role.DEVOPS]: "DevOps",
  [Role.FINANCE]: "Finance",
  [Role.SALES]: "Sales",
  [Role.MARKETING]: "Marketing",
  [Role.SUPPORT]: "Support",
  [Role.CUSTOMER_CARE]: "Customer care",
  [Role.ENGINEERING]: "Engineering",
};

/** One capability area = a read permission and (optionally) a manage permission. */
interface CapabilityArea {
  area: string;
  description: string;
  read: Permission;
  manage?: Permission;
}

const CAP_AREAS: CapabilityArea[] = [
  { area: "Tenants & districts", description: "Provisioning and lifecycle", read: Permission.TenantRead, manage: Permission.TenantWrite },
  { area: "Learners", description: "FERPA/COPPA learner profiles", read: Permission.LearnerRead },
  { area: "Billing", description: "Cross-tenant billing operations", read: Permission.BillingRead, manage: Permission.BillingManage },
  { area: "Feature flags", description: "Global rollout control", read: Permission.FeatureFlagsRead, manage: Permission.FeatureFlagsWrite },
  { area: "Security operations", description: "Incidents and policy", read: Permission.SecurityRead, manage: Permission.SecurityWrite },
  { area: "Global audit", description: "Hash-chained audit trail", read: Permission.AuditRead },
  { area: "AI governance", description: "Spend, budgets, safety", read: Permission.AiRead },
  { area: "Compliance", description: "Frameworks and evidence", read: Permission.ComplianceRead, manage: Permission.ComplianceManage },
  { area: "Background jobs", description: "Schedules and runners", read: Permission.JobsManage, manage: Permission.JobsManage },
  { area: "Support", description: "Cross-tenant support tooling", read: Permission.SupportRead },
  { area: "Content", description: "Global content library", read: Permission.ContentManage, manage: Permission.ContentManage },
  { area: "Access & operators", description: "Operator directory and roles", read: Permission.UserRead, manage: Permission.RoleGrant },
];

export function buildCapabilityMatrix(): CapabilityMatrix {
  const roles = PLATFORM_ADMIN_ROLES.map((r) => ({ key: r, label: ROLE_LABELS[r] ?? r }));
  const rows: CapabilityMatrixRow[] = CAP_AREAS.map((cap) => {
    const access: Record<string, "manage" | "read" | "none"> = {};
    for (const r of PLATFORM_ADMIN_ROLES) {
      const perms = permissionsForRole(r);
      if (cap.manage && hasPermission(perms, cap.manage)) access[r] = "manage";
      else if (hasPermission(perms, cap.read)) access[r] = "read";
      else access[r] = "none";
    }
    return { area: cap.area, description: cap.description, access };
  });
  return { roles, rows };
}
