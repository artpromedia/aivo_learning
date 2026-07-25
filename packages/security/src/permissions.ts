import { Role, isRole } from "./roles.js";

/**
 * Canonical permission identifier registry — single source of truth across
 * services and the web admin (ADMIN-RBAC-001 / section 2.5 of the
 * admin-review plan). New permissions are added HERE first; apps/web
 * derives its local Permission union from these strings via the slim
 * `@aivo/security/permissions` entry-point (no AWS SDK / jose in the web
 * bundle). The strings are also stable on the wire — JWTs and audit logs
 * carry them — so the values are part of the public contract and must not
 * be renamed.
 */
export enum Permission {
  All = "*",
  SelfRead = "self:read",
  SelfWrite = "self:write",
  LearnerRead = "learner:read",
  LearnerCreate = "learner:create",
  ClassRead = "class:read",
  ClassWrite = "class:write",
  AssignmentsRead = "assignments:read",
  AssignmentsWrite = "assignments:write",
  ReportsRead = "reports:read",
  BillingRead = "billing:read",
  PlatformRead = "platform:read",
  DistrictRead = "district:read",
  SchoolRead = "school:read",
  SchoolWrite = "school:write",
  SchoolCreate = "school:create",
  StaffRead = "staff:read",
  StaffProvision = "staff:provision",
  TeacherCreate = "teacher:create",
  UserRead = "user:read",
  UserManage = "user:manage",
  RoleGrant = "role:grant",
  TenantRead = "tenant:read",
  AuditRead = "audit:read",
  SecurityRead = "security:read",
  SupportRead = "support:read",
  CurriculumRead = "curriculum:read",
  AiRead = "ai:read",
  // --- Product-feature permissions consumed by apps/web's BFF route
  // handlers (the previously-local apps/web Permission union). Adding them
  // here makes the registry exhaustive and gives identity-svc a single
  // place to define grants that the web layer can also enforce.
  IepRead = "iep:read",
  IepWrite = "iep:write",
  ProgressRead = "progress:read",
  ProgressWrite = "progress:write",
  BrainRead = "brain:read",
  BrainWrite = "brain:write",
  BrainManage = "brain:manage",
  IntegrationsManage = "integrations:manage",
  TrustManage = "trust:manage",
  ContentManage = "content:manage",
  LearnParticipate = "learn:participate",
  DeviceManage = "device:manage",
  BillingManage = "billing:manage",
  AuditWrite = "audit:write",
  // --- Internal Platform-control-plane permissions (admin.aivolearning.com).
  // These gate the isolated Platform Admin app (apps/platform-admin) and the
  // platform namespace of admin-svc. They are deliberately NOT granted to any
  // customer-facing org role (district/school/principal/sped); only
  // PLATFORM_ADMIN (via `*`) and narrowly-scoped internal roles receive them.
  // Cross-tenant or platform-wide authority lives here so it can never leak
  // into a district/school bundle. See docs/admin/platform-admin-separation.md.
  TenantWrite = "tenant:write",
  SecurityWrite = "security:write",
  ImpersonationStart = "impersonation:start",
  FeatureFlagsRead = "feature_flags:read",
  FeatureFlagsWrite = "feature_flags:write",
  JobsManage = "jobs:manage",
  ComplianceRead = "compliance:read",
  ComplianceManage = "compliance:manage",
}

export const rolePermissions: Record<Role, readonly Permission[]> = {
  [Role.PARENT]: [
    Permission.LearnerRead,
    Permission.LearnerCreate,
    Permission.ReportsRead,
    Permission.BillingRead,
  ],
  [Role.LEARNER]: [Permission.SelfRead, Permission.SelfWrite],
  [Role.TEACHER]: [
    Permission.ClassRead,
    Permission.ClassWrite,
    Permission.AssignmentsRead,
    Permission.AssignmentsWrite,
    Permission.LearnerRead,
    Permission.ReportsRead,
  ],
  [Role.CAREGIVER]: [Permission.LearnerRead],
  [Role.THERAPIST]: [Permission.LearnerRead, Permission.ReportsRead],
  [Role.PLATFORM_ADMIN]: [Permission.All],
  [Role.DISTRICT_ADMIN]: [
    Permission.DistrictRead,
    Permission.LearnerRead,
    Permission.SchoolRead,
    Permission.SchoolWrite,
    Permission.SchoolCreate,
    Permission.StaffRead,
    Permission.TeacherCreate,
    Permission.UserRead,
    Permission.UserManage,
    Permission.RoleGrant,
    Permission.ReportsRead,
  ],
  [Role.SCHOOL_ADMIN]: [
    Permission.LearnerRead,
    Permission.SchoolRead,
    Permission.SchoolWrite,
    Permission.StaffRead,
    Permission.TeacherCreate,
    Permission.LearnerCreate,
    Permission.UserRead,
    Permission.UserManage,
    Permission.RoleGrant,
    Permission.ReportsRead,
  ],
  [Role.SPED_LEAD]: [Permission.SchoolRead, Permission.LearnerRead, Permission.ReportsRead],
  // Sponsor-org admins administer their org exactly as a district admin does
  // its district (seats, sub-orgs/schools, staff, sponsored learners).
  [Role.NONPROFIT_ADMIN]: [
    Permission.DistrictRead,
    Permission.LearnerRead,
    Permission.SchoolRead,
    Permission.SchoolWrite,
    Permission.SchoolCreate,
    Permission.StaffRead,
    Permission.TeacherCreate,
    Permission.UserRead,
    Permission.UserManage,
    Permission.RoleGrant,
    Permission.ReportsRead,
  ],
  [Role.FOUNDATION_ADMIN]: [
    Permission.DistrictRead,
    Permission.LearnerRead,
    Permission.SchoolRead,
    Permission.SchoolWrite,
    Permission.SchoolCreate,
    Permission.StaffRead,
    Permission.TeacherCreate,
    Permission.UserRead,
    Permission.UserManage,
    Permission.RoleGrant,
    Permission.ReportsRead,
  ],
  [Role.SALES]: [Permission.PlatformRead, Permission.TenantRead, Permission.ReportsRead],
  [Role.MARKETING]: [Permission.PlatformRead, Permission.ReportsRead],
  [Role.CUSTOMER_CARE]: [Permission.PlatformRead, Permission.SupportRead, Permission.UserRead],
  [Role.SUPPORT]: [Permission.PlatformRead, Permission.SupportRead, Permission.UserRead],
  [Role.FINANCE]: [
    Permission.PlatformRead,
    Permission.BillingRead,
    Permission.BillingManage,
    Permission.ReportsRead,
    Permission.ComplianceRead,
  ],
  [Role.DEVOPS]: [
    Permission.PlatformRead,
    Permission.SecurityRead,
    Permission.SecurityWrite,
    Permission.AuditRead,
    Permission.TenantRead,
    Permission.FeatureFlagsRead,
    Permission.FeatureFlagsWrite,
    Permission.JobsManage,
    Permission.ComplianceRead,
  ],
  [Role.ENGINEERING]: [
    Permission.PlatformRead,
    Permission.SecurityRead,
    Permission.AuditRead,
    Permission.AiRead,
    Permission.CurriculumRead,
    Permission.FeatureFlagsRead,
    Permission.JobsManage,
  ],
  // Security & Trust (design doc 03): security ops + audit + compliance
  // manage, impersonation, AI governance, learner metadata read. Deliberately
  // NOT the wildcard — the family this role exists to stop borrowing.
  [Role.SECURITY]: [
    Permission.PlatformRead,
    Permission.SecurityRead,
    Permission.SecurityWrite,
    Permission.AuditRead,
    Permission.AuditWrite,
    Permission.ComplianceRead,
    Permission.ComplianceManage,
    Permission.ImpersonationStart,
    Permission.AiRead,
    Permission.LearnerRead,
  ],
};

export const allPermissions = Object.values(Permission) as Permission[];

/**
 * True iff `value` is one of the canonical permission strings. Used to
 * validate persisted capability grants (delegated-admin RBAC v2) before a
 * row is written — a grant row must never carry a permission the registry
 * does not know about, and the wildcard `*` is deliberately NOT grantable
 * through delegation (pass `allowWildcard: true` only for token-bag checks).
 */
export function isPermission(
  value: string | null | undefined,
  opts: { allowWildcard?: boolean } = {},
): value is Permission {
  if (typeof value !== "string") return false;
  if (value === Permission.All) return opts.allowWildcard === true;
  return allPermissions.includes(value as Permission);
}

export function permissionsForRole(role: Role | string | null | undefined): Permission[] {
  if (!isRole(role)) return [];
  return [...rolePermissions[role]];
}

export function permissionsForRoles(
  roles: readonly (Role | string | null | undefined)[],
): Permission[] {
  const out = new Set<Permission>();
  for (const role of roles) {
    for (const permission of permissionsForRole(role)) {
      out.add(permission);
    }
  }
  if (out.has(Permission.All)) return [Permission.All];
  return [...out];
}

export function hasPermission(
  roleOrPermissions: Role | string | readonly (Permission | string)[] | null | undefined,
  permission: Permission | string,
): boolean {
  const permissions: readonly (Permission | string)[] = Array.isArray(roleOrPermissions)
    ? roleOrPermissions
    : permissionsForRole(roleOrPermissions as Role | string | null | undefined);
  return permissions.includes(Permission.All) || permissions.includes(permission as Permission);
}

/**
 * THE canonical effective-permission policy (admin remediation, Phase 1).
 * ------------------------------------------------------------------
 * Every layer — identity token creation, platform session build, BFF service-
 * token minting, backend decoding, impersonation, role switching — resolves an
 * actor's authority through THIS function, with one shared meaning:
 *
 *   explicit == null / undefined   the token carried no permission bag →
 *                                  fall back to the static role baseline.
 *   explicit == []                 the token carried an EXPLICITLY EMPTY set →
 *                                  the actor has NO permissions. An empty
 *                                  grant is a decision, not an absence; the
 *                                  old `permissions.length > 0` guards turned
 *                                  a full revocation back into the role's
 *                                  default authority.
 *   explicit == [...]              exactly that set — no union with the role
 *                                  baseline.
 *
 * Wildcard rule: `*` is ROLE authority, not grant authority. It may reach an
 * actor only through the static baseline (PLATFORM_ADMIN). An explicit bag
 * containing `*` for any other role is a smuggling attempt — a delegation or
 * narrowing flow can only have produced it by bug or forgery — so it is
 * stripped, leaving the bag's named permissions intact.
 */
export function effectivePermissions(
  role: Role | string | null | undefined,
  explicit?: readonly (Permission | string)[] | null,
): readonly string[] {
  if (explicit == null) return permissionsForRole(role).map((p) => String(p));
  const roleHoldsWildcard = hasPermission(role, Permission.All);
  return explicit
    .map((p) => String(p))
    .filter((p) => p !== String(Permission.All) || roleHoldsWildcard);
}

/**
 * Canonical decision: does an actor with `role` + optional explicit bag hold
 * `permission`? This is `hasPermission` over `effectivePermissions` — use it
 * anywhere both a role and a possible explicit set are in hand, instead of
 * re-deriving the fallback locally.
 */
export function hasEffectivePermission(
  role: Role | string | null | undefined,
  explicit: readonly (Permission | string)[] | null | undefined,
  permission: Permission | string,
): boolean {
  return hasPermission(effectivePermissions(role, explicit), permission);
}
