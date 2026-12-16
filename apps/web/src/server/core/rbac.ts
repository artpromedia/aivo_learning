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
// the UX-layer default. `brain:write` lets a SPED lead approve the Virtual
// Brain of a district learner with no parent on record (S11 / D-14); brain-svc
// admits SPED_LEAD as a district approver and enforces the tenant itself.
const P = CanonicalPermission;
const ROLE_PERMS: Record<Role, Permission[]> = {
  teacher: [P.IepRead, P.IepWrite, P.ProgressRead, P.ProgressWrite, P.BrainRead, P.BrainWrite, P.LearnParticipate, P.AuditWrite],
  therapist: [P.IepRead, P.IepWrite, P.ProgressRead, P.ProgressWrite, P.BrainRead, P.BrainWrite, P.LearnParticipate, P.AuditWrite],
  counselor: [P.IepRead, P.ProgressRead, P.BrainRead, P.AuditWrite],
  paraprofessional: [P.ProgressRead, P.BrainRead, P.LearnParticipate],
  case_manager: [P.IepRead, P.IepWrite, P.ProgressRead, P.ProgressWrite, P.BrainRead, P.AuditWrite],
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
  // Community facilitators hold zero legacy IEP/billing/brain/device grants;
  // their 4 least-privilege `facilitator:*` permissions come from @aivo/security
  // and are enforced per active cohort assignment in family-svc.
  community_facilitator: [],
  platform_admin: ALL,
  district_admin: ALL,
  // Sponsor org admins (NONPROFIT_ADMIN / FOUNDATION_ADMIN) manage sponsor
  // vouchers, cohorts, facilitators, and audit within their own tenant.
  // Backend services (billing-svc, family-svc) re-enforce tenant + role.
  sponsor_admin: [P.BillingManage, P.AuditRead, P.AuditWrite],
  school_admin: ALL,
  sped_lead: [P.IepRead, P.IepWrite, P.ProgressRead, P.ProgressWrite, P.BrainRead, P.BrainWrite, P.AuditRead, P.AuditWrite],
};

export interface Actor {
  id: string;
  role: Role;
  tenantId: string;
  /**
   * Permission bag resolved from the session. Carried as opaque strings so
   * JWT-issued identifiers (the `@aivo/security` Permission enum values like
   * "iep:read", "school:write") interoperate with our local Permission
   * union. `undefined` → role baseline; `[]` → nothing; a bag naming product
   * permissions → exactly that set (see `effectiveProductPermissions`).
   * (ADMIN-RBAC-002 / section 2.5 of the admin-review plan; P0-02.)
   */
  permissions?: readonly string[];
  /**
   * Explicit denials that override grants and role defaults. Same opaque-
   * string representation as `permissions`. A permission listed here is
   * always denied, even if it's present in `permissions` or the role default.
   */
  denies?: readonly string[];
}

/** The product-permission facet this app's gates decide on (the `Permission` union above). */
const PRODUCT_FACET: ReadonlySet<string> = new Set(ALL);

/**
 * The actor's EFFECTIVE product-permission set — the same three-way
 * semantics as `@aivo/security` `effectivePermissions` (red-team 2026-09-03
 * P0-02 / design handoff S2), applied to this app's product vocabulary:
 *
 *   permissions == null / undefined  → the role baseline (`ROLE_PERMS`).
 *   permissions == []                → NOTHING. An explicitly empty bag is a
 *                                      decision (a revocation), not an
 *                                      absence — it never falls back.
 *   permissions == [...product perms] → EXACTLY that set. No union with the
 *                                      role baseline; a narrowed bag narrows.
 *
 * Vocabulary bridge: identity-svc mints every session bag in ITS vocabulary
 * (`learner:read`, `class:write`, `school:read`, … — `@aivo/security`
 * `rolePermissions`) and no customer role there carries a single product
 * permission (`iep:read`, `progress:read`, `brain:*`, …). A non-empty bag
 * with ZERO product entries therefore says nothing about product gates and
 * the product baseline applies — that is the ONLY case in which a bag and
 * the baseline are combined, and it is by construction the identity-svc
 * baseline bag, never a narrowed one. The moment a bag names ANY product
 * permission it is authoritative for the whole facet.
 *
 * Wildcard is ROLE authority, never grant authority (canonical policy,
 * Phase 1): a `*` in the bag counts only for the admin roles whose own
 * baseline is ALL — honouring it for any role let a mis-minted or forged bag
 * hand a teacher every permission in the app.
 */
export function effectiveProductPermissions(actor: Pick<Actor, "role" | "permissions">): readonly string[] {
  return resolveProductPermissions(actor, ROLE_PERMS[actor.role] ?? []);
}

function resolveProductPermissions(actor: Pick<Actor, "permissions">, baseline: readonly string[]): readonly string[] {
  const bag = actor.permissions;
  if (bag == null) return baseline;
  if (bag.includes("*") && baseline === ALL) return ALL;
  // `*` is stripped for every other role (canonical `effectivePermissions`);
  // a bag that named ONLY a smuggled wildcard is an empty bag — nothing.
  const named = bag.filter((p) => p !== "*");
  if (named.length === 0) return [];
  const product = named.filter((p) => PRODUCT_FACET.has(p));
  return product.length === 0 ? baseline : product;
}

/**
 * Decide whether the actor may perform `perm`.
 *
 * Resolution order (deny-by-default, denies win):
 *   1. `denies` — if listed, deny outright.
 *   2. product permission → membership in {@link effectiveProductPermissions}.
 *   3. opaque (non-product) identifier, e.g. `staff:read` from identity-svc →
 *      explicit presence in the bag only; the role baseline never implies it.
 */
export function can(actor: Actor, perm: Permission): boolean {
  const target = perm as string;
  if (actor.denies?.includes(target)) return false;
  if (!PRODUCT_FACET.has(target)) return actor.permissions?.includes(target) ?? false;
  return effectiveProductPermissions(actor).includes(target);
}

/** The canonical district review can accept these staff approvals without
 * granting write access to the other Brain routes. */
export function canWriteDistrictBrainReview(actor: Actor): boolean {
  if (actor.role !== "case_manager" && actor.role !== "counselor") return can(actor, P.BrainWrite);
  return !actor.denies?.includes(P.BrainWrite) &&
    resolveProductPermissions(actor, [...ROLE_PERMS[actor.role], P.BrainWrite]).includes(P.BrainWrite);
}

export function isAdmin(role: Role): boolean {
  return role === "platform_admin"
    || role === "district_admin"
    || role === "sponsor_admin"
    || role === "school_admin"
    || role === "sped_lead";
}

/** Parent/caregiver are scoped to learners they guard; staff/admin are tenant-scoped. */
export function isReadScopedRole(role: Role): boolean {
  return role === "parent" || role === "caregiver";
}
