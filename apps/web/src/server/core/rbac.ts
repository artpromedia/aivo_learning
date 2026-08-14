/**
 * RBAC + tenant context. Roles match the frontend contract (src/lib/contracts/types Role).
 * Every enterprise capability is permission-gated; parent/caregiver are read-scoped to their
 * own learners (enforced in the IEP/progress services via guardianIds).
 *
 * Permission identifiers are derived from the canonical `@aivo/security`
 * registry (ADMIN-RBAC-001 / section 2.5 of the admin-review plan) — adding a
 * new permission to identity-svc + apps/web is a single edit. We import the
 * slim `@aivo/security/permissions` entry-point so the AWS SDK / jose graph
 * stays out of the web bundle; the `Permission` enum it exports is pure data.
 */
import type { Role } from "@/lib/contracts/types";
import { Permission as CanonicalPermission } from "@aivo/security/permissions";

/** Single-tenant demo scope. All seeded enterprise data lives here; tests use distinct ids. */
export const DEFAULT_TENANT_ID = "tenant-demo";

/**
 * The subset of the canonical Permission registry this app's BFF route
 * handlers gate on — IEP/progress/brain/integrations/trust/content/device/
 * billing/audit/learn-participate. Service-side permissions (StaffRead,
 * SchoolWrite, etc.) come over the wire on the actor's session permissions
 * and pass through `can()` as opaque strings.
 *
 * Defined as the string-literal value of each canonical enum member via
 * `${CanonicalPermission.X}` template-literal types so existing call-sites
 * that pass a raw literal (`authorize("iep:read")`) keep type-checking
 * while ROLE_PERMS can still assign canonical enum members. The strings
 * are by definition identical to `@aivo/security` — there's no second
 * source of truth.
 */
export type Permission =
  | `${CanonicalPermission.IepRead}`
  | `${CanonicalPermission.IepWrite}`
  | `${CanonicalPermission.ProgressRead}`
  | `${CanonicalPermission.ProgressWrite}`
  | `${CanonicalPermission.BrainRead}`
  | `${CanonicalPermission.BrainWrite}`
  | `${CanonicalPermission.BrainManage}`
  | `${CanonicalPermission.IntegrationsManage}`
  | `${CanonicalPermission.TrustManage}`
  | `${CanonicalPermission.ContentManage}`
  | `${CanonicalPermission.LearnParticipate}`
  | `${CanonicalPermission.DeviceManage}`
  | `${CanonicalPermission.BillingManage}`
  | `${CanonicalPermission.AuditRead}`
  | `${CanonicalPermission.AuditWrite}`;

const ALL: Permission[] = [
  CanonicalPermission.IepRead,
  CanonicalPermission.IepWrite,
  CanonicalPermission.ProgressRead,
  CanonicalPermission.ProgressWrite,
  CanonicalPermission.BrainRead,
  CanonicalPermission.BrainWrite,
  CanonicalPermission.BrainManage,
  CanonicalPermission.IntegrationsManage,
  CanonicalPermission.TrustManage,
  CanonicalPermission.ContentManage,
  CanonicalPermission.LearnParticipate,
  CanonicalPermission.DeviceManage,
  CanonicalPermission.BillingManage,
  CanonicalPermission.AuditRead,
  CanonicalPermission.AuditWrite,
];

// `brain:write` gates the Brain-Clone review gate (regenerate / approve). The parent is the
// consent authority for their own learner; staff who own the IEP may also regenerate. Learner-scope
// (own learner) is enforced separately via assertCanReadLearner at the call site.
//
// `sped_lead` is a school-scoped SPED administrator: write access to IEP/progress
// (their core domain) and learner participation, but denied billing, device, and
// integration management — those are principal/district powers (section 5 of
// admin-review). The owning backend service re-enforces school scope; this is
// the UX-layer default.
const P = CanonicalPermission;
const ROLE_PERMS: Record<Role, Permission[]> = {
  teacher: [P.IepRead, P.IepWrite, P.ProgressRead, P.ProgressWrite, P.BrainRead, P.BrainWrite, P.LearnParticipate, P.AuditWrite],
  therapist: [P.IepRead, P.IepWrite, P.ProgressRead, P.ProgressWrite, P.BrainRead, P.BrainWrite, P.LearnParticipate, P.AuditWrite],
  caregiver: [P.IepRead, P.ProgressRead, P.BrainRead, P.LearnParticipate, P.AuditWrite],
  // The parent is the billing owner of a consumer/family tenant: plan
  // selection, trial checkout, cancel/resume, and card management are theirs
  // (learners and care-team roles stay denied — billing-svc enforces the
  // same split server-side via ensureBillingAccess).
  parent: [P.IepRead, P.ProgressRead, P.BrainRead, P.BrainWrite, P.LearnParticipate, P.AuditWrite, P.BillingManage],
  // Deliberately NOT `iep:read` — the eligible-student self-service read
  // (`/family/:learnerId/transition`, StudentTransition.tsx) is admitted by
  // a narrow, route-scoped override in the canonical proxy itself
  // (`authorizeIepCanonicalRead`, `server/core/http.ts`), never by widening
  // this role default. `iep:read` is checked by SEVERAL legacy `/api/iep/*`
  // routes that do no further self-scoping of their own (e.g.
  // `app/api/iep/[learnerId]/route.ts`) — granting it here would let a
  // learner read an ARBITRARY learnerId's legacy record, not just their own
  // (see `server/__tests__/route.test.ts`'s "learner has no iep:read" case).
  learner: [P.LearnParticipate],
  platform_admin: ALL,
  district_admin: ALL,
  school_admin: ALL,
  sped_lead: [P.IepRead, P.IepWrite, P.ProgressRead, P.ProgressWrite, P.BrainRead, P.AuditRead, P.AuditWrite],
};

export interface Actor {
  id: string;
  role: Role;
  tenantId: string;
  /**
   * Effective permissions resolved from the session — overrides the static
   * role default when present. Carried as opaque strings so JWT-issued
   * permission identifiers (e.g. the `@aivo/security` Permission enum values
   * like "iep:read", "school:write") interoperate with our local Permission
   * union. When absent, `can()` falls back to ROLE_PERMS[role].
   * (ADMIN-RBAC-002 / section 2.5 of the admin-review plan.)
   */
  permissions?: readonly string[];
  /**
   * Explicit denials that override grants and role defaults. Same opaque-
   * string representation as `permissions`. A permission listed here is
   * always denied, even if it's present in `permissions` or the role default.
   */
  denies?: readonly string[];
}

/**
 * Decide whether the actor may perform `perm`.
 *
 * Resolution order (deny-by-default, denies win):
 *   1. `denies` — if listed, deny outright.
 *   2. `permissions` wildcard "*" or explicit grant of `perm` → allow.
 *   3. role default (`ROLE_PERMS[role]`) — allow if listed.
 *
 * Session-supplied `permissions` are ADDITIVE to the role default rather than
 * a replacement. Required because identity-svc emits a different permission
 * vocabulary (`learner:read`, `learner:create`, …) than the gates this app
 * uses (`progress:read`, `brain:write`, …); without the role-default fallback
 * every gate 403s for any user whose session carries identity-svc claims.
 * `denies` still wins, so an admin can still strip a permission explicitly.
 */
export function can(actor: Actor, perm: Permission): boolean {
  const target = perm as string;
  if (actor.denies?.includes(target)) return false;
  // Wildcard is ROLE authority, never grant authority (canonical policy,
  // Phase 1): a `*` in the session bag counts only for the admin roles whose
  // own baseline is ALL. Honouring it for any role let a mis-minted or forged
  // bag hand a teacher every permission in the app.
  if (actor.permissions?.includes("*") && (ROLE_PERMS[actor.role] ?? []) === ALL) return true;
  if (actor.permissions?.includes(target)) return true;
  return (ROLE_PERMS[actor.role] ?? []).includes(perm);
}

export function isAdmin(role: Role): boolean {
  return role === "platform_admin"
    || role === "district_admin"
    || role === "school_admin"
    || role === "sped_lead";
}

/** Parent/caregiver are scoped to learners they guard; staff/admin are tenant-scoped. */
export function isReadScopedRole(role: Role): boolean {
  return role === "parent" || role === "caregiver";
}
