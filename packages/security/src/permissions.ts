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
  ContentRead = "content:read",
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
  // Read/manage SPLIT for the jobs console (platform capability convergence):
  // seeing job health and re-running a job are different authorities. Before
  // this member existed, jobs:manage did double duty as the console's
  // visibility permission, which silently handed read-only Engineering the
  // mutation grant.
  JobsRead = "jobs:read",
  ComplianceRead = "compliance:read",
  ComplianceManage = "compliance:manage",
  // Support-case mutation authority (capability convergence): support:read
  // gates seeing the support console; managing cases is this. Split so
  // Customer Care can work cases without inheriting anything broader.
  SupportManage = "support:manage",
  // --- Model-program governance (C02). Each permission backs exactly one
  // `model_program.*` capability so the platform-admin BFF, the human
  // delegation assertion it mints and model-serving-svc's own role check
  // all name the SAME authority. Reads ride the existing ai:read. None of
  // these is granted to a customer-facing role, ever; SALES / SUPPORT /
  // MARKETING / CUSTOMER_CARE / FINANCE hold none of the mutation grants.
  ModelProgramAuthor = "model_program:author",
  ModelProgramApprove = "model_program:approve",
  ModelProgramQualify = "model_program:qualify",
  ModelProgramOperate = "model_program:operate",
  ModelProgramRevoke = "model_program:revoke",
  // --- Price campaign console (billing-svc /api/billing/admin/campaigns,
  // round-2 S2). Reading campaigns and preparing a draft are their own
  // grants so Marketing can plan seasonal offers without holding
  // billing:manage. Publishing and revoking change what customers are
  // charged: they ride billing:manage PLUS a fresh step-up grant
  // (HIGH_RISK_OPERATIONS "price_campaigns.publish" / ".revoke").
  PriceCampaignsRead = "price_campaigns:read",
  PriceCampaignsDraft = "price_campaigns:draft",
  // --- RT-08 sales workflow (lead → deal → versioned quote → order →
  // fulfillment). Reading deals/quotes/orders and running the sales side of
  // the workflow are their own authorities so the Sales seat can quote and
  // request provisioning without holding billing:manage. Commercial
  // AUTHORIZATION of an order (payment confirmed / net terms approved) is
  // deliberately NOT here: it rides billing:manage (FINANCE), so the seat
  // that sells a deal never also certifies that it was paid for.
  SalesRead = "sales:read",
  SalesManage = "sales:manage",
  // --- Whole-learner (health & SEL) district policy: the SECOND person of
  // the two-person rule. A district admin proposes a policy version; only a
  // DIFFERENT user holding this permission may approve or reject it (the
  // superintendent's designee or compliance officer —
  // docs/redesign/whole-learner-district-policy.md §5's
  // "district.compliance_approve"). Deliberately in NO role bundle: it is
  // granted per user through delegated admin grants, never inherited with
  // DISTRICT_ADMIN, and it does not widen compliance:manage (which also
  // unlocks platform DSAR erase / compliance export). Revoking a policy is
  // one-person and needs no grant.
  WholeLearnerPolicyApprove = "whole_learner_policy:approve",
  // --- Platform placement review of a learner's synthesized adaptive-profile
  // revision (assessment-svc POST …/profile/revisions/:id/review). Consumer
  // learners have no campus reviewer, so the platform console is their only
  // approver; approval makes the revision govern placement. Deliberately in
  // NO role bundle: only PLATFORM_ADMIN holds it (through `*`), matching
  // assessment-svc's REVIEWER_ROLES, which admit no other platform role.
  LearnerProfileReview = "learner:profile_review",
  // --- Sponsor community facilitator role (CMP10). Least-privilege cohort
  // scope: facilitators read assigned cohorts + non-clinical learner summaries,
  // record audited session check-ins, and launch shared-device learner handoff.
  // Management (assign/revoke) stays exclusively with sponsor/org admins.
  FacilitatorCohortsRead = "facilitator:cohorts:read",
  FacilitatorLearnersReadSummary = "facilitator:learners:read_summary",
  FacilitatorCheckinsWrite = "facilitator:checkins:write",
  FacilitatorHandoffLaunch = "facilitator:handoff:launch",
  FacilitatorManage = "facilitator:manage",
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
    Permission.FacilitatorManage,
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
  [Role.COUNSELOR]: [Permission.LearnerRead, Permission.ReportsRead],
  [Role.PARAPROFESSIONAL]: [Permission.ClassRead, Permission.LearnerRead],
  [Role.CASE_MANAGER]: [Permission.LearnerRead, Permission.ReportsRead],
  // Special-needs school staff (owner decision 2026-12-06): no bundled
  // permission. Not even learner:read, which several district and school
  // routes accept without a caseload check. Each service that serves these
  // roles checks the role and the person's assignment itself.
  [Role.INTERVENER]: [],
  [Role.SCHOOL_NURSE]: [],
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
    Permission.FacilitatorManage,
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
    Permission.FacilitatorManage,
  ],
  [Role.COMMUNITY_FACILITATOR]: [
    Permission.FacilitatorCohortsRead,
    Permission.FacilitatorLearnersReadSummary,
    Permission.FacilitatorCheckinsWrite,
    Permission.FacilitatorHandoffLaunch,
  ],
  // Platform-capability convergence (admin-estate Prompt 2): each grant
  // below aligns the backend baseline with the design's access matrix
  // (doc 03, transcribed in apps/platform-admin ROLE_ACCESS) so specialized
  // operators stop getting 403s for capabilities the design grants them.
  // Every addition/removal is an EXPLICIT policy decision asserted by
  // tests/platform-capabilities.test.ts and listed in
  // docs/platform-capability-matrix.md.
  //
  // SALES: tenant lifecycle (provisioning, pilots, suspension) is the
  // Sales/Revenue seat's documented job ("tenants: manage", "provision:
  // manage"). tenant:write's destructive operations (create/suspend/delete,
  // pilot create) additionally require a fresh step-up grant per
  // HIGH_RISK_OPERATIONS — the permission alone never suffices.
  [Role.SALES]: [
    Permission.PlatformRead,
    Permission.TenantRead,
    Permission.TenantWrite,
    Permission.ReportsRead,
    // Read-only billing context ("billing/subscriptions/coupons/seats: read").
    Permission.BillingRead,
    // Sees which price campaigns are live so quotes match checkout; never
    // drafts, publishes or revokes one.
    Permission.PriceCampaignsRead,
    // RT-08: deals, versioned quotes, quote issue (step-up-gated per
    // operation), order creation on acceptance, fulfillment request/retry.
    Permission.SalesRead,
    Permission.SalesManage,
  ],
  // MARKETING (D18 Choice 5): read-only on learner content packs & curriculum
  // mappings; a dedicated content seat (held by PLATFORM_ADMIN until named)
  // owns content:manage writes.
  [Role.MARKETING]: [
    Permission.PlatformRead,
    Permission.ReportsRead,
    Permission.ContentRead,
    Permission.CurriculumRead,
    Permission.TenantRead,
    // Read-only AI governance context ("ai-governance/tutor-ops/model-readiness: read").
    Permission.AiRead,
    // Plans seasonal price campaigns: reads them and prepares drafts. A
    // draft charges nobody; publishing/revoking needs billing:manage.
    Permission.PriceCampaignsRead,
    Permission.PriceCampaignsDraft,
  ],
  // CUSTOMER_CARE: works support cases and reads tenant/learner metadata —
  // Support minus impersonation, by design. No ImpersonationStart, ever.
  [Role.CUSTOMER_CARE]: [
    Permission.PlatformRead,
    Permission.SupportRead,
    Permission.SupportManage,
    Permission.UserRead,
    Permission.TenantRead,
    Permission.LearnerRead,
  ],
  [Role.SUPPORT]: [
    Permission.PlatformRead,
    Permission.SupportRead,
    Permission.SupportManage,
    Permission.UserRead,
    Permission.TenantRead,
    Permission.LearnerRead,
    Permission.ImpersonationStart,
  ],
  // FINANCE: tenants read for billing context ("tenants: read").
  [Role.FINANCE]: [
    Permission.PlatformRead,
    Permission.BillingRead,
    Permission.BillingManage,
    Permission.ReportsRead,
    Permission.ComplianceRead,
    Permission.TenantRead,
    // Price campaigns end to end: read and draft here; publish and revoke
    // through billing:manage plus a step-up grant.
    Permission.PriceCampaignsRead,
    Permission.PriceCampaignsDraft,
    // RT-08: Finance reads deals/orders so it can commercially authorize an
    // order (billing:manage + order:authorize step-up). It cannot draft or
    // issue quotes (no sales:manage).
    Permission.SalesRead,
  ],
  [Role.DEVOPS]: [
    Permission.PlatformRead,
    Permission.SecurityRead,
    Permission.SecurityWrite,
    Permission.AuditRead,
    Permission.TenantRead,
    Permission.FeatureFlagsRead,
    Permission.FeatureFlagsWrite,
    Permission.JobsRead,
    Permission.JobsManage,
    Permission.ComplianceRead,
    // Read-only AI governance context ("ai-governance/generation-health: read").
    Permission.AiRead,
    // Model-program governance (C02): DevOps authors sources / manifests /
    // campaign drafts and operates the queue (queue / cancel / demote).
    // Approval, qualification and revocation are NOT here — those are
    // separate human seats (PLATFORM_ADMIN; SECURITY for revocation).
    Permission.ModelProgramAuthor,
    Permission.ModelProgramOperate,
  ],
  // ENGINEERING is READ-ONLY by design ("it manages nothing by default"):
  // jobs:manage → jobs:read is a privilege REDUCTION closing the one grant
  // that contradicted that — an engineer who needs production changed asks
  // the owning team, and that request leaves a trail.
  [Role.ENGINEERING]: [
    Permission.PlatformRead,
    Permission.SecurityRead,
    Permission.AuditRead,
    Permission.AiRead,
    Permission.CurriculumRead,
    Permission.FeatureFlagsRead,
    Permission.JobsRead,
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
    // Capability convergence: the access matrix gives Security & Trust
    // read-only platform-config ("platform-config: read"); the console's
    // visibility permission is feature_flags:read.
    Permission.FeatureFlagsRead,
    // Model-program governance (C02): Security & Trust may REVOKE a training
    // source / source card (rights withdrawal is a trust decision). It does
    // not author, approve, qualify or operate campaigns.
    Permission.ModelProgramRevoke,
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
