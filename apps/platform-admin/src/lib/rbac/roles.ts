import { Permission } from "@aivo/security/permissions";

/**
 * Platform operator roles (RBAC UX layer) — the seven teams that share the
 * control plane. This map MIRRORS the server policy for UX (nav filtering,
 * read-only chrome); it is NOT a security boundary. Every request is authorized
 * server-side from the signed session's real `@aivo/security` permission set
 * (see lib/auth/console.ts → requireConsole + the BFF + each service).
 */
export type PlatformRole =
  | "super"
  | "devops"
  | "finance"
  | "sales"
  | "marketing"
  | "security"
  | "support";

export type AccessLevel = "manage" | "read";

export interface RoleMeta {
  label: string;
  short: string;
  team: string;
  color: string; // hex, used for the operator avatar / role badge
}

export const ROLES: Record<PlatformRole, RoleMeta> = {
  super: { label: "Platform Super Admin", short: "PLATFORM_ADMIN", team: "Platform", color: "#7C3AED" },
  devops: { label: "DevOps / SRE", short: "PLATFORM_SRE", team: "Engineering", color: "#06B6D4" },
  finance: { label: "Finance Operations", short: "PLATFORM_FINANCE", team: "Finance", color: "#10B981" },
  sales: { label: "Sales / Revenue", short: "PLATFORM_SALES", team: "Sales", color: "#F59E0B" },
  marketing: { label: "Marketing", short: "PLATFORM_MKT", team: "Marketing", color: "#EC4899" },
  security: { label: "Security & Trust", short: "PLATFORM_SECOPS", team: "Security", color: "#EF4444" },
  support: { label: "Customer Support", short: "PLATFORM_SUPPORT", team: "Support", color: "#6366F1" },
};

/**
 * navKey -> access level per role. A missing key means "no access" (the nav item
 * is hidden and the route redirects server-side). `read` shows the console but
 * hides every mutating control. `settings` is available to everyone.
 */
export const ROLE_ACCESS: Record<PlatformRole, Partial<Record<string, AccessLevel>>> = {
  super: {
    overview: "read", "system-health": "manage", jobs: "manage", tenants: "manage", learners: "manage",
    billing: "manage", padwaitlist: "manage", subscriptions: "manage", coupons: "manage", seats: "manage", "collaboration-limits": "manage", security: "manage", "ai-governance": "manage",
    compliance: "manage", audit: "manage", "feature-flags": "manage", impersonation: "manage",
    support: "manage", content: "manage", access: "manage", emails: "manage", pilots: "manage",
    "curriculum-mappings": "manage", provision: "manage",
  },
  devops: { overview: "read", "system-health": "manage", jobs: "manage", "feature-flags": "manage", "ai-governance": "read", audit: "read" },
  finance: { overview: "read", billing: "manage", padwaitlist: "manage", subscriptions: "manage", coupons: "manage", seats: "manage", "collaboration-limits": "manage", tenants: "read", compliance: "read" },
  sales: { overview: "read", tenants: "manage", billing: "read", padwaitlist: "read", subscriptions: "read", coupons: "read", seats: "read", "collaboration-limits": "read", provision: "manage" },
  marketing: { overview: "read", content: "manage", tenants: "read", "ai-governance": "read" },
  security: { overview: "read", security: "manage", audit: "manage", compliance: "manage", impersonation: "manage", "ai-governance": "manage", learners: "read" },
  support: { overview: "read", support: "manage", impersonation: "manage", tenants: "read", learners: "read" },
};

export function accessLevel(role: PlatformRole, navKey: string): AccessLevel | null {
  if (navKey === "settings") return "manage";
  return ROLE_ACCESS[role]?.[navKey] ?? null;
}
export function canSee(role: PlatformRole, navKey: string): boolean {
  return accessLevel(role, navKey) !== null;
}
export function canManage(role: PlatformRole, navKey: string): boolean {
  return accessLevel(role, navKey) === "manage";
}

/**
 * Capability matrix rows for the Access & roles console. Each area aggregates the
 * highest access the role holds across its nav keys.
 */
export const CAP_AREAS: { label: string; keys: string[] }[] = [
  { label: "Overview", keys: ["overview"] },
  { label: "Tenancy", keys: ["tenants", "provision", "pilots", "learners", "collaboration-limits"] },
  { label: "Billing", keys: ["billing", "subscriptions", "coupons", "seats", "padwaitlist"] },
  { label: "Trust & safety", keys: ["security", "ai-governance", "compliance", "audit"] },
  { label: "Platform ops", keys: ["system-health", "jobs", "feature-flags", "support", "content", "curriculum-mappings", "impersonation", "emails"] },
  { label: "Access", keys: ["access"] },
];

/**
 * Map a console navKey to the underlying `@aivo/security` Permission the server
 * gate requires (the "may see" permission). This keeps the nav registry, the
 * route gate (requireConsole), and the services agreeing on one permission per
 * console.
 */
export const NAV_PERMISSION: Record<string, Permission> = {
  overview: Permission.PlatformRead,
  "system-health": Permission.PlatformRead,
  jobs: Permission.JobsManage,
  emails: Permission.PlatformRead,
  tenants: Permission.TenantRead,
  pilots: Permission.TenantRead,
  provision: Permission.TenantWrite,
  learners: Permission.LearnerRead,
  billing: Permission.BillingRead,
  padwaitlist: Permission.BillingRead,
  subscriptions: Permission.BillingRead,
  coupons: Permission.BillingRead,
  seats: Permission.TenantRead,
  "collaboration-limits": Permission.BillingManage,
  security: Permission.SecurityRead,
  "ai-governance": Permission.AiRead,
  compliance: Permission.ComplianceRead,
  audit: Permission.AuditRead,
  "feature-flags": Permission.FeatureFlagsRead,
  impersonation: Permission.PlatformRead,
  support: Permission.SupportRead,
  content: Permission.ContentManage,
  "curriculum-mappings": Permission.ContentManage,
  access: Permission.UserRead,
  settings: Permission.PlatformRead,
};
