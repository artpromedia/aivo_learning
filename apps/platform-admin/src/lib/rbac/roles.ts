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
  short: string;
  team: string;
  /** Operator avatar / role badge colour — from the `admin.role` token group. */
  color: string;
}

const team = ADMIN_TOKENS.role;

export const ROLES: Record<PlatformRole, RoleMeta> = {
  super: { label: "Platform Super Admin", short: "PLATFORM_ADMIN", team: "Platform", color: team.super },
  devops: { label: "DevOps / SRE", short: "PLATFORM_SRE", team: "Infrastructure", color: team.devops },
  finance: { label: "Finance Operations", short: "PLATFORM_FINANCE", team: "Finance", color: team.finance },
  sales: { label: "Sales / Revenue", short: "PLATFORM_SALES", team: "Sales", color: team.sales },
  marketing: { label: "Marketing", short: "PLATFORM_MKT", team: "Marketing", color: team.marketing },
  security: { label: "Security & Trust", short: "PLATFORM_SECOPS", team: "Security", color: team.security },
  support: { label: "Customer Support", short: "PLATFORM_SUPPORT", team: "Support", color: team.support },
  engineering: { label: "Engineering", short: "PLATFORM_ENG", team: "Engineering", color: team.engineering },
  care: { label: "Customer Care", short: "PLATFORM_CARE", team: "Customer Care", color: team.care },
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
    overview: "read", notifications: "read", "system-health": "manage", jobs: "manage", tenants: "manage", learners: "manage",
    billing: "manage", padwaitlist: "manage", subscriptions: "manage", coupons: "manage", seats: "manage",
    "collaboration-limits": "manage", security: "manage", "ai-governance": "manage",
    // Tutor Agent Operations (design program Phase 5): same seats as
    // ai-governance — governing the tutor agents is the same trust family.
    "tutor-ops": "manage",
    "model-readiness": "manage",
    "generation-health": "manage",
    compliance: "manage", audit: "manage", "feature-flags": "manage", "platform-config": "manage",
    impersonation: "manage", support: "manage", content: "manage", access: "manage", emails: "manage",
    pilots: "manage", "curriculum-mappings": "manage", provision: "manage", exports: "manage",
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
    "intel-review": "manage", "intel-coverage": "manage", "intel-licenses": "manage",
    "intel-policy": "manage", "intel-alerts": "manage",
    // Model Operations (EduCore Production spec 02): super is the design's
    // Platform Administrator — manage all 13 consoles. Finer capabilities
    // (candidate decisions, dataset approval, release approval, kill switch)
    // live in lib/rbac/model-ops.ts.
    "model-ops-overview": "manage", "model-ops-candidates": "manage", "model-ops-bakeoffs": "manage",
    "model-ops-datasets": "manage", "model-ops-campaigns": "manage", "model-ops-evals": "manage",
    "model-ops-artifacts": "manage", "model-ops-deployments": "manage", "model-ops-tutors": "manage",
    "model-ops-routing": "manage", "model-ops-capacity": "manage", "model-ops-incidents": "manage",
    "model-ops-audit": "manage",
  },
  devops: {
    overview: "read", notifications: "read", "system-health": "manage", jobs: "manage", "feature-flags": "manage",
    "platform-config": "read", "ai-governance": "read", "generation-health": "read", audit: "read",
    "tutor-ops": "read",
    "model-readiness": "read",
    "focus-ops": "read", integrations: "read",
    // Intel consoles: Auditor seat — sees everything, mutates nothing.
    "intel-overview": "read", "intel-sources": "read", "intel-sync": "read",
    "intel-review": "read", "intel-coverage": "read", "intel-licenses": "read",
    "intel-policy": "read", "intel-alerts": "read",
    // Model Operations: devops carries the design's ML Platform Engineer seat
    // (spec 02) — manage on campaigns + capacity, read everywhere else.
    "model-ops-overview": "read", "model-ops-candidates": "read", "model-ops-bakeoffs": "read",
    "model-ops-datasets": "read", "model-ops-campaigns": "manage", "model-ops-evals": "read",
    "model-ops-artifacts": "read", "model-ops-deployments": "read", "model-ops-tutors": "read",
    "model-ops-routing": "read", "model-ops-capacity": "manage", "model-ops-incidents": "read",
    "model-ops-audit": "read",
  },
  finance: {
    overview: "read", notifications: "read", billing: "manage", padwaitlist: "manage", subscriptions: "manage",
    coupons: "manage", seats: "manage", "collaboration-limits": "manage", tenants: "read",
    compliance: "read", exports: "read", integrations: "read",
    // Model Operations: the design's FinOps Reviewer seat (spec 02) — manage
    // on cost guardrails (Capacity & Cost console), read on the overview.
    "model-ops-overview": "read", "model-ops-capacity": "manage",
  },
  sales: {
    overview: "read", notifications: "read", tenants: "manage", billing: "read", padwaitlist: "read", subscriptions: "read",
    coupons: "read", seats: "read", "collaboration-limits": "read", provision: "manage",
    integrations: "read",
  },
  marketing: {
    overview: "read", notifications: "read", content: "manage", "curriculum-mappings": "manage", tenants: "read",
    "ai-governance": "read", "tutor-ops": "read", "model-readiness": "read", emails: "read",
    integrations: "read",
  },
  security: {
    overview: "read", notifications: "read", security: "manage", audit: "manage", compliance: "manage",
    impersonation: "manage", "ai-governance": "manage", "generation-health": "read", learners: "read",
    "tutor-ops": "manage",
    "model-readiness": "read",
    "platform-config": "read", exports: "manage", "focus-ops": "read", integrations: "read",
    // Intel consoles: the design's Legal/Compliance seat (licence decisions,
    // dispute resolution, audit-export approval) rides the family that
    // already manages compliance + audit. Manage is scoped to the licence and
    // alerts/audit consoles; everything else is read.
    "intel-overview": "read", "intel-sources": "read", "intel-sync": "read",
    "intel-review": "read", "intel-coverage": "read", "intel-licenses": "manage",
    "intel-policy": "read", "intel-alerts": "manage",
    // Model Operations: security carries the design's Legal & Compliance,
    // Responsible AI and Security Reviewer seats (spec 02) — manage on
    // candidate decisions, evaluations and incidents; read elsewhere. The
    // audit console is immutable/read-only for everyone by contract.
    "model-ops-overview": "read", "model-ops-candidates": "manage", "model-ops-bakeoffs": "read",
    "model-ops-datasets": "read", "model-ops-campaigns": "read", "model-ops-evals": "manage",
    "model-ops-artifacts": "read", "model-ops-deployments": "read", "model-ops-tutors": "read",
    "model-ops-routing": "read", "model-ops-capacity": "read", "model-ops-incidents": "manage",
    "model-ops-audit": "read",
  },
  support: {
    overview: "read", notifications: "read", support: "manage", impersonation: "manage", tenants: "read",
    learners: "read", exports: "read", "focus-ops": "read", integrations: "read",
    // Model Operations: Support Operator seat (spec 02) — read on the
    // overview, tutor readiness and incidents only.
    "model-ops-overview": "read", "model-ops-tutors": "read", "model-ops-incidents": "read",
  },
  // Read-only across the operational surfaces an engineer needs to debug with.
  // No manage anywhere: an engineer who needs to change production asks the
  // owning team, and that request leaves a trail.
  engineering: {
    overview: "read", notifications: "read", "system-health": "read", jobs: "read", "feature-flags": "read",
    "platform-config": "read", "ai-governance": "read", "generation-health": "read", audit: "read",
    "tutor-ops": "read",
    "model-readiness": "read",
    "focus-ops": "read", integrations: "read",
    // Intel consoles: Auditor seat — read everything, mutate nothing.
    "intel-overview": "read", "intel-sources": "read", "intel-sync": "read",
    "intel-review": "read", "intel-coverage": "read", "intel-licenses": "read",
    "intel-policy": "read", "intel-alerts": "read",
    // Model Operations: the design's Read-Only Auditor seat (spec 02) — read
    // every console, mutate nothing.
    "model-ops-overview": "read", "model-ops-candidates": "read", "model-ops-bakeoffs": "read",
    "model-ops-datasets": "read", "model-ops-campaigns": "read", "model-ops-evals": "read",
    "model-ops-artifacts": "read", "model-ops-deployments": "read", "model-ops-tutors": "read",
    "model-ops-routing": "read", "model-ops-capacity": "read", "model-ops-incidents": "read",
    "model-ops-audit": "read",
  },
  // Support minus impersonation. `impersonation` is absent on purpose and the
  // rbac test asserts it stays absent — this is the whole point of splitting
  // Care out of Support.
  care: {
    overview: "read", notifications: "read", support: "manage", tenants: "read", learners: "read",
    integrations: "read",
    // Model Operations: same Support Operator visibility as `support` — read
    // on the overview, tutor readiness and incidents only.
    "model-ops-overview": "read", "model-ops-tutors": "read", "model-ops-incidents": "read",
  },
};

/**
 * Roles that may ever start an impersonation session. Care is deliberately not
 * here (doc 03); the matrix above already omits the console, and this constant
 * lets the impersonation console and its tests state the rule directly instead
 * of inferring it from an absence.
 */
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
 * Capability matrix rows for the Access & roles console. Each area aggregates the
 * highest access the role holds across its nav keys.
 */
export const CAP_AREAS: { label: string; keys: string[] }[] = [
  { label: "Overview", keys: ["overview"] },
  { label: "Tenancy", keys: ["tenants", "provision", "pilots", "learners", "collaboration-limits"] },
  { label: "Billing", keys: ["billing", "subscriptions", "coupons", "seats", "padwaitlist"] },
  { label: "Trust & safety", keys: ["security", "ai-governance", "tutor-ops", "model-readiness", "generation-health", "compliance", "audit", "focus-ops"] },
  {
    label: "Platform ops",
    keys: [
      "system-health", "jobs", "notifications", "feature-flags", "platform-config", "support", "content",
      "curriculum-mappings", "curriculum-ops", "impersonation", "emails", "integrations",
    ],
  },
  { label: "Governance", keys: ["access", "exports"] },
  {
    label: "Intelligence Operations",
    keys: [
      "intel-overview", "intel-sources", "intel-sync", "intel-review", "intel-coverage",
      "intel-licenses", "intel-policy", "intel-alerts",
    ],
  },
  {
    label: "Model Operations",
    keys: [
      "model-ops-overview", "model-ops-candidates", "model-ops-bakeoffs", "model-ops-datasets",
      "model-ops-campaigns", "model-ops-evals", "model-ops-artifacts", "model-ops-deployments",
      "model-ops-tutors", "model-ops-routing", "model-ops-capacity", "model-ops-incidents",
      "model-ops-audit",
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
  content: Permission.ContentManage,
  "curriculum-mappings": Permission.ContentManage,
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
  "intel-coverage": Permission.PlatformRead,
  "intel-licenses": Permission.PlatformRead,
  "intel-policy": Permission.PlatformRead,
  "intel-alerts": Permission.PlatformRead,
  // Model Operations consoles (EduCore Production spec 02): SEEING any of
  // them is platform-read — the same permission the four absorbed intel
  // consoles carried, and one every granted family (incl. finance/support/
  // care) actually holds. Every mutation is separately authorized server-side
  // (model-serving-svc / tutor-svc routes are PLATFORM_ADMIN-gated, the
  // destructive ones step-up-gated) and finer capabilities live in
  // lib/rbac/model-ops.ts.
  "model-ops-overview": Permission.PlatformRead,
  "model-ops-candidates": Permission.PlatformRead,
  "model-ops-bakeoffs": Permission.PlatformRead,
  "model-ops-datasets": Permission.PlatformRead,
  "model-ops-campaigns": Permission.PlatformRead,
  "model-ops-evals": Permission.PlatformRead,
  "model-ops-artifacts": Permission.PlatformRead,
  "model-ops-deployments": Permission.PlatformRead,
  "model-ops-tutors": Permission.PlatformRead,
  "model-ops-routing": Permission.PlatformRead,
  "model-ops-capacity": Permission.PlatformRead,
  "model-ops-incidents": Permission.PlatformRead,
  "model-ops-audit": Permission.PlatformRead,
};
