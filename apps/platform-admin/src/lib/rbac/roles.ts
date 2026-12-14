import { Permission } from "@aivo/security/permissions";
import { ADMIN_TOKENS } from "@aivo/design-tokens";

/**
 * Platform operator roles (RBAC UX layer) — the NINE teams that share the
 * control plane. This map MIRRORS the server policy for UX (nav filtering,
 * read-only chrome); it is NOT a security boundary. Every request is authorized
 * server-side from the signed session's real `@aivo/security` permission set
 * (see lib/auth/console.ts → requireConsole + the BFF + each service).
 *
 * Seven families shipped first. Doc 03 of the admin enterprise design adds the
 * two the control plane had been folding into their nearest neighbour:
 *
 *   · `engineering` — product engineers who are not SRE. They were being mapped
 *     onto `security`, which handed every engineer Security-ops manage, audit
 *     manage, compliance manage AND impersonation. Engineering reads
 *     system-health, jobs, feature flags, AI governance and the audit trail;
 *     it manages nothing by default.
 *   · `care` — Customer Care, a strict subset of Support: it manages support
 *     cases and reads tenant/learner metadata, and it is **excluded from
 *     impersonation by design**. It was being mapped onto `support`, which
 *     carries impersonation.
 *
 * Both changes are privilege REDUCTIONS for the operators they affect.
 */
export type PlatformRole =
  | "super"
  | "devops"
  | "finance"
  | "sales"
  | "marketing"
  | "security"
  | "support"
  | "engineering"
  | "care";

export type AccessLevel = "manage" | "read";

export interface RoleMeta {
  label: string;
  labelKey: string;
  teamKey: string;
  short: string;
  team: string;
  /** Operator avatar / role badge colour — from the `admin.role` token group. */
  color: string;
}

const team = ADMIN_TOKENS.role;

export const ROLES: Record<PlatformRole, RoleMeta> = {
  super: { label: "Platform Super Admin", labelKey: "profile.roles.super", teamKey: "teams.super", short: "PLATFORM_ADMIN", team: "Platform", color: team.super },
  devops: { label: "DevOps / SRE", labelKey: "profile.roles.devops", teamKey: "teams.devops", short: "PLATFORM_SRE", team: "Infrastructure", color: team.devops },
  finance: { label: "Finance Operations", labelKey: "profile.roles.finance", teamKey: "teams.finance", short: "PLATFORM_FINANCE", team: "Finance", color: team.finance },
  sales: { label: "Sales / Revenue", labelKey: "profile.roles.sales", teamKey: "teams.sales", short: "PLATFORM_SALES", team: "Sales", color: team.sales },
  marketing: { label: "Marketing", labelKey: "profile.roles.marketing", teamKey: "teams.marketing", short: "PLATFORM_MKT", team: "Marketing", color: team.marketing },
  security: { label: "Security & Trust", labelKey: "profile.roles.security", teamKey: "teams.security", short: "PLATFORM_SECOPS", team: "Security", color: team.security },
  support: { label: "Customer Support", labelKey: "profile.roles.support", teamKey: "teams.support", short: "PLATFORM_SUPPORT", team: "Support", color: team.support },
  engineering: { label: "Engineering", labelKey: "profile.roles.engineering", teamKey: "teams.engineering", short: "PLATFORM_ENG", team: "Engineering", color: team.engineering },
  care: { label: "Customer Care", labelKey: "profile.roles.care", teamKey: "teams.care", short: "PLATFORM_CARE", team: "Customer Care", color: team.care },
};

/**
 * navKey -> access level per role. A missing key means "no access" (the nav item
 * is hidden and the route redirects server-side). `read` shows the console but
 * hides every mutating control. `settings` is available to everyone.
 *
 * This is the access matrix in doc 03, transcribed row for row. Two consoles are
 * new in this design: `platform-config` (the versioned configuration-change
 * flow that splits out of Settings) and `exports` (the export job queue). WHICH
 * datasets a role may export is a separate, finer question answered by the
 * export policy matrix — this map only says who reaches the console.
 */
export const ROLE_ACCESS: Record<PlatformRole, Partial<Record<string, AccessLevel>>> = {
  super: {
    overview: "read", notifications: "read", "system-health": "manage", jobs: "manage", tenants: "manage", learners: "manage", "learning-evidence": "read",
    // Public status page ops (WS5): manage is super-only because
    // status-page-svc itself only accepts PLATFORM_ADMIN writes.
    "status-page": "manage",
    billing: "manage", padwaitlist: "manage", subscriptions: "manage", coupons: "manage", campaigns: "manage", seats: "manage",
    "collaboration-limits": "manage", security: "manage", "ai-governance": "manage",
    // Tutor Agent Operations (design program Phase 5): control mutations
    // require PLATFORM_ADMIN + AiAdmin/Security; Security seat is read-only.
    "tutor-ops": "manage",
    "model-readiness": "manage",
    "generation-health": "manage",
    continuity: "manage",
    compliance: "manage", audit: "manage", "feature-flags": "manage", "platform-config": "manage",
    impersonation: "manage", support: "manage", content: "manage", "content-sufficiency": "manage", "item-bank": "manage", access: "manage", emails: "manage",
    pilots: "manage", corrections: "manage", "curriculum-mappings": "manage", provision: "manage", exports: "manage",
    // Sales inbox (D01 §5 / C12): the public discovery + partner enquiry
    // queue. admin-svc itself admits only PLATFORM_ADMIN / SALES.
    leads: "manage",
    "curriculum-ops": "manage",
    // AIVO Focus Ops (Phase 19). MANAGE (cross-tenant release / quarantine)
    // additionally requires Permission.DeviceManage + a fresh `focus:release`
    // step-up server-side — only super's wildcard carries device:manage, so
    // every other family below is read-only BY CONSTRUCTION, not just by map.
    "focus-ops": "manage",
    // Classroom Sync fleet health — read-only aggregates by contract (ADR
    // 0044); read even for super because there is nothing to manage.
    integrations: "read",
    // Intelligence Operations (design handoff): super is the design's
    // Platform Admin seat — manage everywhere. Finer per-area capabilities
    // (who may publish vs approve datasets vs throw the kill switch) live in
    // lib/rbac/intel.ts, not in this coarse console map.
    "intel-overview": "manage", "intel-sources": "manage", "intel-sync": "manage",
    "intel-review": "manage", "intel-licenses": "manage",
    "intel-datasets": "manage", "intel-campaigns": "manage", "intel-evals": "manage",
    "intel-deployments": "manage", "intel-policy": "manage", "intel-alerts": "manage",
  },
  devops: {
    overview: "read", notifications: "read", "system-health": "manage", jobs: "manage", "feature-flags": "manage",
    "status-page": "read",
    "platform-config": "read", "ai-governance": "read", "generation-health": "read", audit: "read",
    "tutor-ops": "read",
    "model-readiness": "read",
    "focus-ops": "read", integrations: "read",
    // Intel consoles: Auditor seat — sees everything, mutates nothing.
    "intel-overview": "read", "intel-sources": "read", "intel-sync": "read",
    "intel-review": "read", "intel-licenses": "read",
    "intel-datasets": "read", "intel-campaigns": "read", "intel-evals": "read",
    "intel-deployments": "read", "intel-policy": "read", "intel-alerts": "read",
  },
  finance: {
    overview: "read", notifications: "read", billing: "manage", padwaitlist: "manage", subscriptions: "manage",
    coupons: "manage", campaigns: "manage", seats: "manage", "collaboration-limits": "manage", tenants: "read",
    compliance: "read", exports: "read", integrations: "read",
  },
  sales: {
    overview: "read", notifications: "read", tenants: "manage", billing: "read", padwaitlist: "read", subscriptions: "read",
    coupons: "read", campaigns: "read", seats: "read", "collaboration-limits": "read", provision: "manage",
    integrations: "read",
    // The sales inbox is the Sales/Revenue seat's own queue: assign, move the
    // lifecycle forward, retry a failed CRM handoff. Server-gated to the same
    // two roles (admin-svc requireLeadAccess).
    leads: "manage",
    // D18 T3 (SJ-4, SJ-8): Sales creates pilots (provision) and now opens the
    // pilots page and gets its pilot figures on the sales home. Backed by the
    // SALES baseline's tenant:write, the same permission provision rests on.
    pilots: "manage",
  },
  marketing: {
    // D18 choice 5 (owner, 2026-12-14): Marketing reads what learners see and
    // no longer authors or approves it. Content, corrections, the item bank
    // and curriculum mappings are managed by the content seat, which super
    // holds until someone is named.
    overview: "read", notifications: "read", content: "read", corrections: "read", "content-sufficiency": "read", "curriculum-mappings": "read", "item-bank": "read", tenants: "read",
    campaigns: "manage",
    // D18 T2 (MK-2): no `emails`. The outbox shows parent addresses beside
    // learners' names in subjects, and Marketing holds no reason to read them.
    "ai-governance": "read", "tutor-ops": "read", "model-readiness": "read",
    integrations: "read",
  },
  security: {
    overview: "read", notifications: "read", "status-page": "read", security: "manage", audit: "manage", compliance: "manage",
    impersonation: "manage", "ai-governance": "manage", "generation-health": "read", learners: "read",
    "tutor-ops": "read",
    "model-readiness": "read",
    "platform-config": "read", exports: "manage", "focus-ops": "read", integrations: "read",
    // Intel consoles: the design's Legal/Compliance seat (licence decisions,
    // dispute resolution, audit-export approval) rides the family that
    // already manages compliance + audit. Manage is scoped to the licence and
    // alerts/audit consoles; everything else is read.
    "intel-overview": "read", "intel-sources": "read", "intel-sync": "read",
    "intel-review": "read", "intel-licenses": "manage",
    "intel-datasets": "read", "intel-campaigns": "read", "intel-evals": "read",
    "intel-deployments": "read", "intel-policy": "read", "intel-alerts": "manage",
  },
  support: {
    overview: "read", notifications: "read", "status-page": "read", support: "manage", impersonation: "manage", tenants: "read",
    learners: "read", exports: "read", "focus-ops": "read", integrations: "read",
  },
  // Read-only across the operational surfaces an engineer needs to debug with.
  // No manage anywhere: an engineer who needs to change production asks the
  // owning team, and that request leaves a trail.
  engineering: {
    overview: "read", notifications: "read", "system-health": "read", "status-page": "read", jobs: "read", "feature-flags": "read",
    "platform-config": "read", "ai-governance": "read", "generation-health": "read", audit: "read",
    "tutor-ops": "read",
    "model-readiness": "read",
    "focus-ops": "read", integrations: "read",
    // Intel consoles: Auditor seat — read everything, mutate nothing.
    "intel-overview": "read", "intel-sources": "read", "intel-sync": "read",
    "intel-review": "read", "intel-licenses": "read",
    "intel-datasets": "read", "intel-campaigns": "read", "intel-evals": "read",
    "intel-deployments": "read", "intel-policy": "read", "intel-alerts": "read",
  },
  // Support minus impersonation. `impersonation` is absent on purpose and the
  // rbac test asserts it stays absent — this is the whole point of splitting
  // Care out of Support.
  care: {
    overview: "read", notifications: "read", support: "manage", tenants: "read", learners: "read",
    integrations: "read",
    // D18 choice 7 (owner, 2026-12-14): Care answers "is it down?" and "why is
    // my child's device locked?", so it reads the status page and Focus ops.
    "status-page": "read", "focus-ops": "read",
  },
};

/**
 * Roles that may ever start an impersonation session. Care is deliberately not
 * here (doc 03); the matrix above already omits the console, and this constant
 * lets the impersonation console and its tests state the rule directly instead
 * of inferring it from an absence.
 */
/**
 * D18 choice 8 (owner, 2026-12-14): who may declare and update incidents on
 * the public status page. Narrower than `status-page: manage`, which also
 * covers components and maintenance and stays with super. status-page-svc
 * holds the same two roles for its incident routes (statuspage/rbac.ts,
 * INCIDENT_OPERATOR_ROLES) and audits the actor.
 */
export const STATUS_INCIDENT_ROLES: readonly PlatformRole[] = ["super", "devops"] as const;
export function canManageStatusIncidents(role: PlatformRole): boolean {
  return STATUS_INCIDENT_ROLES.includes(role) && canSee(role, "status-page");
}

export const IMPERSONATION_ROLES: readonly PlatformRole[] = ["super", "security", "support"] as const;

/**
 * Map a wire/JWT role to the design's lowercase PlatformRole.
 *
 * Total over `PLATFORM_ADMIN_ROLES` — nothing else reaches this function,
 * because `validatePlatformClaims` has already rejected any session whose role
 * is not a platform role. Two mappings changed with the nine-family split, both
 * privilege reductions:
 *
 *   ENGINEERING    was → "security", now → "engineering". Mapping engineers
 *                  onto Security & Trust gave every one of them Security-ops
 *                  manage, compliance manage, audit manage and impersonation.
 *   CUSTOMER_CARE  was → "support", now → "care". Support carries
 *                  impersonation; Care is defined by not having it.
 *
 * An unrecognized role returns `null` and the caller sends the operator to the
 * denied page. The old `default: "support"` silently handed any role this
 * function had not been taught about support manage AND impersonation — a
 * fallback that grew more authority the less it understood.
 */
export function platformRoleFromWire(wireRole: string): PlatformRole | null {
  switch (wireRole.toUpperCase()) {
    case "PLATFORM_ADMIN": return "super";
    case "DEVOPS": return "devops";
    case "FINANCE": return "finance";
    case "SALES": return "sales";
    case "MARKETING": return "marketing";
    case "SUPPORT": return "support";
    case "ENGINEERING": return "engineering";
    case "CUSTOMER_CARE": return "care";
    // Security & Trust signs in as itself: Role.SECURITY carries the family's
    // own grant (security/audit/compliance manage + impersonation) instead of
    // borrowing PLATFORM_ADMIN's wildcard.
    case "SECURITY": return "security";
    default: return null;
  }
}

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
 * Consoles a role does NOT hold, given the standard grant for its family. The
 * read-only and narrowed-access chrome (doc 12) needs to name what is missing —
 * "you can't do that" without saying what "that" is teaches an operator nothing.
 */
export function navKeysWithout(role: PlatformRole, allNavKeys: readonly string[]): string[] {
  return allNavKeys.filter((key) => !canSee(role, key));
}

/**
 * Console navKey → the `@aivo/security` Permission the canonical platform
 * capability policy requires for MANAGE-level actions on that console.
 * Consoles without an entry fall back to their visibility permission (their
 * "manage" is a UX aggregation with no distinct mutation permission — the
 * services still re-authorize every write). `Permission.All` marks the
 * documented super-admin-only consoles. `mayManage` (lib/auth/console.ts)
 * requires BOTH the UX matrix row above AND this permission from the real
 * session — the matrix can narrow the policy, never widen it, and the
 * capability-parity test pins that direction.
 */
export const NAV_MANAGE_PERMISSION: Record<string, Permission> = {
  "system-health": Permission.JobsManage,
  jobs: Permission.JobsManage,
  tenants: Permission.TenantWrite,
  provision: Permission.TenantWrite,
  pilots: Permission.TenantWrite,
  learners: Permission.UserManage,
  "learning-evidence": Permission.PlatformRead,
  billing: Permission.BillingManage,
  padwaitlist: Permission.BillingManage,
  subscriptions: Permission.BillingManage,
  coupons: Permission.BillingManage,
  campaigns: Permission.PriceCampaignsDraft,
  seats: Permission.BillingManage,
  "collaboration-limits": Permission.BillingManage,
  security: Permission.SecurityWrite,
  "ai-governance": Permission.SecurityWrite,
  "tutor-ops": Permission.All,
  compliance: Permission.ComplianceManage,
  audit: Permission.AuditWrite,
  "feature-flags": Permission.FeatureFlagsWrite,
  "platform-config": Permission.SecurityWrite,
  impersonation: Permission.ImpersonationStart,
  support: Permission.SupportManage,
  content: Permission.ContentManage,
  corrections: Permission.ContentManage,
  "content-sufficiency": Permission.ContentManage,
  "curriculum-mappings": Permission.ContentManage,
  "curriculum-ops": Permission.All,
  "item-bank": Permission.ContentManage,
  "status-page": Permission.All,
  continuity: Permission.All,
  emails: Permission.SecurityWrite,
  integrations: Permission.IntegrationsManage,
  "focus-ops": Permission.DeviceManage,
  access: Permission.RoleGrant,
  "intel-licenses": Permission.ComplianceManage,
  "intel-alerts": Permission.SecurityWrite,
};

/** The permission MANAGE-level actions on a console require (falls back to
 *  the console's visibility permission). */
export function navManagePermission(navKey: string): Permission | undefined {
  return NAV_MANAGE_PERMISSION[navKey] ?? NAV_PERMISSION[navKey];
}

/**
 * Capability matrix rows for the Access & roles console. Each area aggregates the
 * highest access the role holds across its nav keys.
 */
export const CAP_AREAS: { label: string; labelKey: string; keys: string[] }[] = [
  { label: "Overview", labelKey: "capabilities.overview", keys: ["overview"] },
  { label: "Tenancy", labelKey: "capabilities.tenancy", keys: ["tenants", "provision", "pilots", "leads", "learners", "learning-evidence", "collaboration-limits"] },
  { label: "Billing", labelKey: "capabilities.billing", keys: ["billing", "subscriptions", "coupons", "campaigns", "seats", "padwaitlist"] },
  { label: "Trust & safety", labelKey: "capabilities.trust", keys: ["security", "ai-governance", "tutor-ops", "model-readiness", "generation-health", "compliance", "audit", "focus-ops"] },
  {
    label: "Platform ops", labelKey: "capabilities.operations",
    keys: [
      "system-health", "status-page", "jobs", "notifications", "feature-flags", "platform-config", "support", "content",
      "corrections", "content-sufficiency", "curriculum-mappings", "curriculum-ops", "item-bank", "continuity", "impersonation", "emails", "integrations",
    ],
  },
  { label: "Governance", labelKey: "capabilities.governance", keys: ["access", "exports"] },
  {
    label: "Intelligence Operations", labelKey: "capabilities.intelligence",
    keys: [
      "intel-overview", "intel-sources", "intel-sync", "intel-review",
      "intel-licenses", "intel-datasets", "intel-campaigns", "intel-evals",
      "intel-deployments", "intel-policy", "intel-alerts",
    ],
  },
];

/**
 * Map a console navKey to the underlying `@aivo/security` Permission the server
 * gate requires (the "may see" permission). This keeps the nav registry, the
 * route gate (requireConsole), and the services agreeing on one permission per
 * console.
 */
export const NAV_PERMISSION: Record<string, Permission> = {
  overview: Permission.PlatformRead,
  // Operator-personal feed: reachable by every platform role (like settings).
  notifications: Permission.PlatformRead,
  "system-health": Permission.PlatformRead,
  // Public status page ops (WS5): SEEING the console is platform-read; every
  // mutation is re-authorized by status-page-svc itself (PLATFORM_ADMIN-only
  // writes via its own rbac).
  "status-page": Permission.PlatformRead,
  continuity: Permission.All,
  // Read/manage split (capability convergence): SEEING job health is
  // jobs:read — jobs:manage doubling as the visibility permission is what
  // silently handed read-only Engineering the mutation grant.
  jobs: Permission.JobsRead,
  emails: Permission.PlatformRead,
  tenants: Permission.TenantRead,
  pilots: Permission.TenantRead,
  // Sales inbox (D01 §5): SEEING the queue is platform-read (both admitted
  // families hold it); every read and mutation is re-authorized by admin-svc's
  // own PLATFORM_ADMIN / SALES gate, which is the real wall.
  leads: Permission.PlatformRead,
  provision: Permission.TenantWrite,
  learners: Permission.LearnerRead,
  "learning-evidence": Permission.PlatformRead,
  billing: Permission.BillingRead,
  padwaitlist: Permission.BillingRead,
  subscriptions: Permission.BillingRead,
  coupons: Permission.BillingRead,
  campaigns: Permission.PriceCampaignsRead,
  seats: Permission.TenantRead,
  // Visibility is a READ question — gating the console on the MANAGE
  // permission denied Sales/Finance read seats the matrix grants.
  "collaboration-limits": Permission.BillingRead,
  security: Permission.SecurityRead,
  "ai-governance": Permission.AiRead,
  // Tutor Agent Operations: SEEING the matrix is AI-read; the four control
  // mutations (pause/resume/kill/restore) are separately authorized by
  // tutor-svc itself (PLATFORM_ADMIN/service role gate on every ops route).
  "tutor-ops": Permission.AiRead,
  "model-readiness": Permission.AiRead,
  // Baseline & Generation health (ADR 0014, board 1i): read-only operational
  // aggregates (metrics families, outbox backlog, certification scorecards).
  "generation-health": Permission.AiRead,
  compliance: Permission.ComplianceRead,
  audit: Permission.AuditRead,
  "feature-flags": Permission.FeatureFlagsRead,
  // Platform configuration splits out of Settings. Seeing it is the same
  // authority as seeing a feature flag; APPLYING a change additionally needs a
  // fresh `platform.config` step-up grant and a change reference (flow #12).
  "platform-config": Permission.FeatureFlagsRead,
  impersonation: Permission.PlatformRead,
  // Classroom Sync fleet health — its own navKey (command-center spec §3).
  // Read-only aggregates; the same PlatformRead it carried on the settings key.
  integrations: Permission.PlatformRead,
  // AIVO Focus Ops (Phase 19): SEEING the console is platform-read; the two
  // mutations (cross-tenant release, quarantine) are gated separately by
  // Permission.DeviceManage + the `focus:release` step-up scope in admin-svc.
  "focus-ops": Permission.PlatformRead,
  support: Permission.SupportRead,
  // D18 choice 5: seeing learner content is content:read; changing it stays
  // content:manage (NAV_MANAGE_PERMISSION), which the content seat holds.
  content: Permission.ContentRead,
  corrections: Permission.ContentRead,
  "content-sufficiency": Permission.ContentRead,
  "curriculum-mappings": Permission.ContentRead,
  "item-bank": Permission.ContentRead,
  // Curriculum ingestion/coverage ops feed — read-only observability, so the
  // broad platform-read permission gates the console; the identity-svc route
  // itself is PLATFORM_ADMIN-only.
  "curriculum-ops": Permission.PlatformRead,
  access: Permission.UserRead,
  // Reaching the export queue is broad on purpose — an operator should be able
  // to see the status of a job they requested. WHAT may be exported is decided
  // per dataset by the export policy matrix, not by this permission.
  exports: Permission.PlatformRead,
  settings: Permission.PlatformRead,
  // Intelligence Operations consoles: SEEING any of them is platform-read;
  // every mutation is separately authorized server-side (identity-svc /
  // model-serving-svc routes are PLATFORM_ADMIN-gated, destructive ones
  // step-up-gated) and finer intel capabilities live in lib/rbac/intel.ts.
  "intel-overview": Permission.PlatformRead,
  "intel-sources": Permission.PlatformRead,
  "intel-sync": Permission.PlatformRead,
  "intel-review": Permission.PlatformRead,
  "intel-licenses": Permission.PlatformRead,
  "intel-datasets": Permission.PlatformRead,
  "intel-campaigns": Permission.PlatformRead,
  "intel-evals": Permission.PlatformRead,
  "intel-deployments": Permission.PlatformRead,
  "intel-policy": Permission.PlatformRead,
  "intel-alerts": Permission.PlatformRead,
};
