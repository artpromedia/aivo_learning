import { Role } from "./roles.js";
import { Permission } from "./permissions.js";
import type { StepUpScope } from "./index.js";

/**
 * Platform control-plane authority (admin.aivolearning.com).
 * ------------------------------------------------------------------
 * The isolated Platform Admin app (apps/platform-admin) and the
 * `/api/platform-admin/**` namespace of admin-svc accept ONLY the roles in
 * `PLATFORM_ADMIN_ROLES`. Every other role — including the customer-facing
 * org roles (DISTRICT_ADMIN, SCHOOL_ADMIN, PRINCIPAL/SPED_LEAD) and all
 * consumer roles — is rejected at the door, even with a valid session.
 *
 * "Do not treat every internal employee role as Platform Admin": PLATFORM_ADMIN
 * carries `*`; the scoped internal roles carry only their granular grants
 * (see rolePermissions in ./permissions.ts). This is the single source of
 * truth shared by the frontend RBAC and the backend authorization layer so
 * the two can never drift. See docs/admin/platform-admin-separation.md §11.
 */
export const PLATFORM_ADMIN_ROLES: readonly Role[] = [
  Role.PLATFORM_ADMIN,
  Role.SALES,
  Role.MARKETING,
  Role.CUSTOMER_CARE,
  Role.SUPPORT,
  Role.FINANCE,
  Role.DEVOPS,
  Role.ENGINEERING,
  Role.SECURITY,
] as const;

/**
 * Customer-facing organization roles. These are the ONLY roles permitted in
 * the enterprise admin app (district.aivolearning.com). They must never be
 * accepted by the platform control plane, and platform roles must never be
 * accepted as an ordinary customer.
 *
 * Sponsor-org admins (NONPROFIT_ADMIN / FOUNDATION_ADMIN, §12) administer a
 * sponsoring tenant through the SAME tenant-scoped enterprise console as a
 * district admin — identity-svc's district hook and the web role mapping
 * already treat them as district-equivalent. Omitting them here made
 * admin-svc's `requireEnterpriseActor` namespace wall 403 the district
 * console landing (overview) on a sponsor admin's very first sign-in.
 */
export const ENTERPRISE_ADMIN_ROLES: readonly Role[] = [
  Role.DISTRICT_ADMIN,
  Role.SCHOOL_ADMIN,
  Role.SPED_LEAD,
  Role.NONPROFIT_ADMIN,
  Role.FOUNDATION_ADMIN,
] as const;

/** True when `role` is authorized for the internal Platform Admin control plane. */
export function isPlatformRole(role: Role | string | null | undefined): boolean {
  return typeof role === "string" && (PLATFORM_ADMIN_ROLES as readonly string[]).includes(role);
}

/** True when `role` is a customer-facing organization administrator. */
export function isEnterpriseAdminRole(role: Role | string | null | undefined): boolean {
  return typeof role === "string" && (ENTERPRISE_ADMIN_ROLES as readonly string[]).includes(role);
}

/**
 * High-risk platform operations that MUST require a fresh step-up assertion
 * (`x-step-up-token`) in addition to the base permission. Maps each operation
 * to the permission it gates and the step-up scope the token must carry.
 * Enforced identically in the frontend action layer and the backend route
 * middleware. See docs/admin/platform-admin-separation.md §12.
 */
export interface HighRiskOperation {
  readonly permission: Permission;
  readonly scope: StepUpScope;
}

export const HIGH_RISK_OPERATIONS = {
  "impersonation.start": { permission: Permission.ImpersonationStart, scope: "user:impersonate" },
  // Remote kill switch for a stuck-active impersonation session (F21 D-09):
  // identity-svc POST /api/impersonation/sessions/:id/end verifies a fresh
  // step-up grant in the SAME user:impersonate scope as /start (both are
  // gated by impersonationStepUpVerifier). Registered so the console's "End
  // session" can complete its step-up exchange — an unregistered key 400s
  // at the exchange and the operator can never elevate.
  "impersonation.remote_end": {
    permission: Permission.ImpersonationStart,
    scope: "user:impersonate",
  },
  "tenant.suspend": { permission: Permission.TenantWrite, scope: "tenant:suspend" },
  "tenant.delete": { permission: Permission.TenantWrite, scope: "tenant:delete" },
  "tenant.create": { permission: Permission.TenantWrite, scope: "district:create" },
  // Pilot/org provisioning (identity-svc POST /api/admin/pilots enforces
  // requireStepUp("pilot:create")). Without this entry the step-up exchange
  // route returns 400 unknown_operation, so the grant is never minted and
  // provisioning can never complete once STEP_UP_AUTH is enforced.
  "pilot.create": { permission: Permission.TenantWrite, scope: "pilot:create" },
  "pilot.convert": { permission: Permission.BillingManage, scope: "config:update" },
  "pilot.end": { permission: Permission.BillingManage, scope: "config:update" },
  "user.delete": { permission: Permission.UserManage, scope: "user:delete" },
  "role.change": { permission: Permission.RoleGrant, scope: "role:change" },
  "feature_flags.write": { permission: Permission.FeatureFlagsWrite, scope: "config:update" },
  "billing.mutate": { permission: Permission.BillingManage, scope: "config:update" },
  "billing.recovery.send": { permission: Permission.BillingManage, scope: "config:update" },
  "security.policy.write": { permission: Permission.SecurityWrite, scope: "config:update" },
  // Platform configuration domain apply/rollback (admin-svc
  // /api/admin-svc/platform-config/:domain/{apply,rollback}). The backend
  // gates both with Permission.SecurityWrite + a fresh `config:update`
  // step-up. Registered as its own operation so the config console passes a
  // CANONICAL key — it previously passed the human-readable dialog label,
  // which the exchange rejected as unknown_operation.
  "config.write": { permission: Permission.SecurityWrite, scope: "config:update" },
  "compliance.export": { permission: Permission.ComplianceManage, scope: "data:export" },
  "data.export": { permission: Permission.AuditRead, scope: "data:export" },
  // DSAR right-to-erasure fulfillment (round 10): data-governance-svc
  // verifies a fresh `data:erase` grant via identity verify-internal for
  // EVERY operator — platform admins included — before the irreversible
  // fan-out runs. Registered so any console driving fulfillment has a
  // canonical exchange key.
  "dsar.erase": { permission: Permission.ComplianceManage, scope: "data:erase" },
  // P6 (D05): content publication makes a pack servable to learners
  // platform-wide; withdrawals/quarantines ride the same scope so a single
  // fresh grant covers one publish-or-withdraw decision and nothing else.
  // Never reuse dsar.erase or compliance export as a content privilege.
  "content.publish": { permission: Permission.ContentManage, scope: "content:publish" },
  // WS4 (redesign addendum C3/C7): district/school admin staff deactivation
  // (identity-svc POST /api/district/staff/:id/deactivate and
  // POST /api/school/teachers/:id/deactivate). Customer consoles initiate
  // the challenge with the scope directly; the key is registered so every
  // console resolves the SAME scope from one canonical name.
  "staff.access.revoke": { permission: Permission.UserManage, scope: "access:revoke" },
  // Round 2 / workstream R (decision 2, 2026-11-02): a school or district
  // admin releasing a learner who left the district or graduated (identity-
  // svc POST /api/school/learners/:learnerId/release and
  // POST /api/district/learners/:id/release). It is an access revocation —
  // the school's and district's access to the learner ends — so it shares
  // the `access:revoke` scope with staff revocation: one fresh grant covers
  // one revoke-access decision by the same admin in the same session, and
  // neither can be replayed into deletion, role changes or exports.
  "learner.district.release": { permission: Permission.UserManage, scope: "access:revoke" },
  "jobs.destructive": { permission: Permission.JobsManage, scope: "config:update" },
  // Redesign addendum C3 (WS1). Enterprise-contract collaboration limits
  // (admin-svc PUT /api/admin-svc/enterprise-contracts/:contractId/
  // collaboration-limits) decide how many parents, caregivers, teachers and
  // therapists may join every learner's care team on a contract — a
  // platform-wide privacy boundary, not a billing toggle — so billing.manage
  // alone no longer suffices. Reuses `config:update` (a new StepUpScope
  // would need identity-svc's initiate/verify tables extended first).
  "contract.collaboration_limits.write": { permission: Permission.BillingManage, scope: "config:update" },
  // Platform LMS provider registry (integration-svc POST
  // /api/platform/providers and /api/platform/providers/:id/publish).
  // Creating a definition and publishing it as the fleet-wide authority each
  // need a fresh grant; publish rolls a snapshot out to every tenant's
  // connections on that canonical id.
  "integration.provider.create": { permission: Permission.IntegrationsManage, scope: "config:update" },
  "integration.provider.publish": { permission: Permission.IntegrationsManage, scope: "config:update" },
  // Round-2 S2: price campaigns (billing-svc POST /api/billing/admin/
  // campaigns/:id/{publish,revoke}). Publishing makes checkout charge a
  // different price; revoking stops it. Each needs a fresh grant on top of
  // billing:manage. Reuses `config:update` (a new StepUpScope would need
  // identity-svc's initiate/verify tables extended first).
  "price_campaigns.publish": { permission: Permission.BillingManage, scope: "pricing:publish" },
  "price_campaigns.revoke": { permission: Permission.BillingManage, scope: "pricing:publish" },
  // RT-08 sales workflow (admin-svc). Issuing a quote freezes a priced,
  // versioned offer and sends it to the customer; authorizing an order is
  // the commercial gate (payment confirmed or approved net terms) that every
  // fulfillment step waits for — nothing is provisioned before it. Each has
  // a dedicated scope (no cross-replay) and the permission its capability
  // resolves to: sales:manage for the issue, billing:manage (Finance) for
  // the authorization.
  "sales.quote.issue": { permission: Permission.SalesManage, scope: "quote:issue" },
  "sales.order.authorize": { permission: Permission.BillingManage, scope: "order:authorize" },
  // Suspending an order suspends the customer's enterprise contract (every
  // contract-governed entitlement fails closed); resuming restores it. Both
  // change access, so both need a fresh grant in their own shared scope.
  "sales.order.suspend": { permission: Permission.BillingManage, scope: "order:suspend" },
  "sales.order.resume": { permission: Permission.BillingManage, scope: "order:suspend" },
  "brain.reset": { permission: Permission.BrainManage, scope: "brain:reset" },
  // AIVO Focus platform ops (Phase 19). Cross-tenant remote release rides the
  // SAME evidence-gated focus_release_commands rail as parent/district
  // releases (state 'requested'; progress only ever comes from device
  // evidence), and quarantine flips a device's protection eligibility — both
  // act on a child's session from the control plane, so both require a fresh
  // step-up grant in the dedicated `focus:release` scope.
  "focus.release.crossTenant": { permission: Permission.DeviceManage, scope: "focus:release" },
  "focus.quarantine": { permission: Permission.DeviceManage, scope: "focus:release" },
  // Tutor Agent Operations (Spec 5). Kill-class and stage/rollout mutations
  // on a tutor agent act platform-wide on every tenant's learners at once,
  // so each requires a fresh step-up grant on top of the platform role.
  // tutor-svc verifies `x-step-up-token` per the platform convention
  // (signature/purpose/scope/subject + single-use jti); requests without a
  // valid token get a typed 403 STEP_UP_REQUIRED.
  "tutor_agent.kill": { permission: Permission.SecurityWrite, scope: "config:update" },
  "tutor_agent.stage.write": { permission: Permission.SecurityWrite, scope: "config:update" },
  "tutor_agent.tool.kill": { permission: Permission.SecurityWrite, scope: "config:update" },
  // Model-program governance (C02). The dated human decisions on the
  // training program — approve (manifest / base-model / campaign draft /
  // source-card / release approval), qualify (evaluating → qualified or
  // rejected) and revoke (source / source-card tombstone) — each require a
  // fresh step-up grant on top of the model_program.* permission. The
  // platform-admin BFF forwards the grant and binds its digest into the
  // human delegation assertion; model-serving-svc verifies both. The
  // existing `config:update` scope is reused on purpose (a new StepUpScope
  // would need identity-svc's initiate/verify tables extended first).
  "model_program.approve": { permission: Permission.ModelProgramApprove, scope: "config:update" },
  "model_program.qualify": { permission: Permission.ModelProgramQualify, scope: "config:update" },
  "model_program.revoke": { permission: Permission.ModelProgramRevoke, scope: "config:update" },
  // Platform placement review (approve / reject) of a learner's pending
  // adaptive-profile revision. assessment-svc verifies the forwarded grant
  // for PLATFORM_ADMIN reviewers via `stepUpRefused` (scope config:update,
  // single-use jti), the same contract as its baseline-policy mutations.
  "learner.profile_review": { permission: Permission.LearnerProfileReview, scope: "config:update" },
  // `as const satisfies` (round 10) instead of a `Record<string, …>`
  // annotation: the annotation collapsed HighRiskOperationKey to `string`,
  // so any prose ("Submit sensitive export", a dialog label, a typo) type-
  // checked as an operation key and died at runtime as unknown_operation.
  // With the literal key union, useStepUp/StepUpDialog only accept
  // registered operations at compile time, while `satisfies` still checks
  // every value against the HighRiskOperation shape.
} as const satisfies Record<string, HighRiskOperation>;

export type HighRiskOperationKey = keyof typeof HIGH_RISK_OPERATIONS;

// C02: the capability decision is re-exported from the SLIM `./platform`
// entry point so apps/platform-admin (which keeps the root `@aivo/security`
// import — jose + the AWS SDK — out of its Next.js bundle) can decide
// model-program capabilities with the canonical function instead of a
// local copy. platform-capabilities.js imports this module for
// isPlatformRole / PLATFORM_ADMIN_ROLES; the cycle is safe because neither
// module reads the other's bindings at evaluation time (only inside
// functions), and tests/platform-capabilities.test.ts exercises both entry
// orders.
export {
  decidePlatformCapability,
  hasPlatformCapability,
  capabilityStepUpScope,
  isPlatformCapability,
  platformDenialEvent,
  type PlatformActorClaims,
  type PlatformCapability,
  type PlatformDecision,
} from "./platform-capabilities.js";

/** Look up the step-up + permission requirement for a high-risk operation. */
export function highRiskOperation(key: string): HighRiskOperation | null {
  // Widened view for the string-keyed lookup — the registry itself now has
  // literal keys, and indexing it with an arbitrary string is a type error.
  const registry: Record<string, HighRiskOperation> = HIGH_RISK_OPERATIONS;
  return Object.prototype.hasOwnProperty.call(registry, key) ? registry[key] : null;
}
