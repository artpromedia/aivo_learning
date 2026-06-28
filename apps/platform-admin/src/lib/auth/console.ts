import { Permission } from "@aivo/security/permissions";
import { requirePlatform, type PlatformGuardResult } from "./session";
import { can, type PlatformActor } from "./rbac";

/**
 * Per-console authorization (the HANDOFF's `requireConsole(key)` route gate).
 * ------------------------------------------------------------------
 * This is the SECOND of the three enforcement layers (nav filtering → route
 * gate → mutation gate). Each console maps to exactly one READ permission (what
 * the role must hold to *see* the console) and, where the console has mutating
 * UI, one MANAGE permission (what the role must additionally hold for the
 * mutating controls to render).
 *
 * Both maps are the UX mirror of the server policy: `requireConsole` redirects
 * to /platform/denied when the read permission is missing, and `mayManage`
 * hides mutating controls when the manage permission is missing — but neither
 * is a security boundary. Every mutation re-checks the real permission server-
 * side (BFF route + downstream service) and adds `requireStepUp` for high-risk
 * operations. See docs/admin/platform-admin-separation.md §11/§12.
 */
export type ConsoleKey =
  | "overview"
  | "tenants"
  | "learners"
  | "impersonation"
  | "billing"
  | "collaboration-limits"
  | "feature-flags"
  | "security"
  | "audit"
  | "ai-governance"
  | "system-health"
  | "jobs"
  | "compliance"
  | "support"
  | "content"
  | "access"
  | "settings";

/** Permission an operator must hold to VIEW the console (route gate). */
export const CONSOLE_READ_PERMISSION: Record<ConsoleKey, Permission> = {
  overview: Permission.PlatformRead,
  tenants: Permission.TenantRead,
  learners: Permission.LearnerRead,
  impersonation: Permission.PlatformRead,
  billing: Permission.BillingRead,
  "collaboration-limits": Permission.BillingManage,
  "feature-flags": Permission.FeatureFlagsRead,
  security: Permission.SecurityRead,
  audit: Permission.AuditRead,
  "ai-governance": Permission.AiRead,
  "system-health": Permission.PlatformRead,
  jobs: Permission.JobsManage,
  compliance: Permission.ComplianceRead,
  support: Permission.SupportRead,
  content: Permission.ContentManage,
  access: Permission.UserRead,
  // Settings is the operator's own profile/sessions/keys — visible to every
  // authenticated platform operator (PlatformRead is the floor for all of them).
  settings: Permission.PlatformRead,
};

/**
 * Permission an operator must additionally hold for the console's MUTATING
 * controls to render. A console absent from this map is read-only for everyone.
 */
export const CONSOLE_MANAGE_PERMISSION: Partial<Record<ConsoleKey, Permission>> = {
  tenants: Permission.TenantWrite,
  // The only learner-console mutation is the gated, audited "log in to learner"
  // flow — itself super-admin-only via the ImpersonationStart grant.
  learners: Permission.ImpersonationStart,
  impersonation: Permission.ImpersonationStart,
  billing: Permission.BillingManage,
  "collaboration-limits": Permission.BillingManage,
  "feature-flags": Permission.FeatureFlagsWrite,
  security: Permission.SecurityWrite,
  jobs: Permission.JobsManage,
  compliance: Permission.ComplianceManage,
  content: Permission.ContentManage,
  access: Permission.RoleGrant,
  // Self-service settings: any authenticated operator manages their own.
  settings: Permission.PlatformRead,
};

/**
 * Route gate. Redirects unauthenticated → /login, MFA-pending → /login/mfa,
 * and authenticated-but-unauthorized → /platform/denied. Returns the validated
 * session + actor so the page can derive `canManage` and fetch data.
 */
export async function requireConsole(key: ConsoleKey): Promise<PlatformGuardResult> {
  return requirePlatform([CONSOLE_READ_PERMISSION[key]]);
}

/** True when the actor may see/invoke the console's mutating controls (UX only). */
export function mayManage(actor: PlatformActor, key: ConsoleKey): boolean {
  const perm = CONSOLE_MANAGE_PERMISSION[key];
  return perm ? can(actor, perm) : false;
}
