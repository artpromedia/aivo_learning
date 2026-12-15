/**
 * The canonical platform capability policy (admin-estate Prompt 2).
 * ------------------------------------------------------------------
 * ONE least-privilege policy that platform-admin navigation, UI action
 * gating, BFF routes and every backend service consume. A capability is a
 * NAMED authority ("billing.manage", "impersonation.start") that resolves
 * to exactly one wire permission from the registry in ./permissions.ts —
 * tokens keep carrying permissions, services keep verifying signed tokens,
 * and this module is the single place that says which named authority
 * means which permission, what kind it is (read / manage / impersonation),
 * whether it additionally demands a fresh step-up assertion, and whether
 * it is intentionally super-admin-only.
 *
 * Ground rules (all fail-closed):
 *  - An unknown role holds NOTHING. An unknown capability authorizes
 *    NOBODY.
 *  - Only platform-family roles (PLATFORM_ADMIN_ROLES) can hold ANY
 *    platform capability — a district admin's user:manage never opens a
 *    platform door, and an impersonation token (which carries a CUSTOMER
 *    role + impersonatedBy) is refused by construction and by an explicit
 *    check.
 *  - The signed token's explicit permission bag is authoritative when
 *    present (effectivePermissions): a narrowed operator loses capabilities
 *    with it; frontend claims never widen anything.
 *  - `superAdminOnly` capabilities resolve to the wildcard, which is ROLE
 *    authority (PLATFORM_ADMIN baseline) and can never arrive via a bag.
 *
 * Frontend and backend both call `decidePlatformCapability` (or helpers
 * derived from it), so visibility and enforcement cannot drift; the
 * generated matrix in docs/platform-capability-matrix.md is produced from
 * these tables (scripts/generate-capability-matrix.mjs) for security
 * review, and tests/platform-capabilities.test.ts pins the full role ×
 * capability matrix.
 */
import { Role, isRole } from "./roles.js";
import { Permission, effectivePermissions, hasPermission } from "./permissions.js";
import { isPlatformRole, PLATFORM_ADMIN_ROLES } from "./platform.js";
import type { StepUpScope } from "./index.js";

export type PlatformCapabilityKind = "read" | "manage" | "impersonation";

export interface PlatformCapabilityDef {
  /** The wire permission that grants this capability (Permission.All ⇒
   *  super-admin-only: `*` is role authority and never grantable via bag). */
  readonly permission: Permission;
  readonly kind: PlatformCapabilityKind;
  /** Set when every use of the capability must ALSO present a fresh
   *  step-up assertion in this scope (HIGH_RISK_OPERATIONS enforce the
   *  per-operation pairing; this field marks the capability class). */
  readonly stepUpScope?: StepUpScope;
  /** Documented wildcard-only authority (DoD: allowed only when
   *  intentional and documented — the doc generator lists these). */
  readonly superAdminOnly?: boolean;
  readonly description: string;
}

export const PLATFORM_CAPABILITIES = {
  // ── Read capabilities ────────────────────────────────────────────────
  "platform.read": {
    permission: Permission.PlatformRead,
    kind: "read",
    description: "Base control-plane visibility (overview, notifications, exports queue).",
  },
  "tenants.read": {
    permission: Permission.TenantRead,
    kind: "read",
    description: "Tenant/org directory and pilot metadata.",
  },
  "learners.read": {
    permission: Permission.LearnerRead,
    kind: "read",
    description: "Learner metadata for support/security context (never gradebook content).",
  },
  "users.read": {
    permission: Permission.UserRead,
    kind: "read",
    description: "Account directory lookups.",
  },
  "billing.read": {
    permission: Permission.BillingRead,
    kind: "read",
    description: "Billing, subscription, coupon and seat visibility.",
  },
  "security.read": {
    permission: Permission.SecurityRead,
    kind: "read",
    description: "Security operations dashboards and API-key inventory.",
  },
  "audit.read": {
    permission: Permission.AuditRead,
    kind: "read",
    description: "Audit trail reads, chain verification and audit exports.",
  },
  "compliance.read": {
    permission: Permission.ComplianceRead,
    kind: "read",
    description: "Compliance posture and evidence reads.",
  },
  "support.read": {
    permission: Permission.SupportRead,
    kind: "read",
    description: "Support-case visibility.",
  },
  "ai.read": {
    permission: Permission.AiRead,
    kind: "read",
    description: "AI governance, model readiness and generation-health reads.",
  },
  "curriculum.read": {
    permission: Permission.CurriculumRead,
    kind: "read",
    description: "Curriculum registry reads.",
  },
  "flags.read": {
    permission: Permission.FeatureFlagsRead,
    kind: "read",
    description: "Feature flag and platform-config visibility.",
  },
  "jobs.read": {
    permission: Permission.JobsRead,
    kind: "read",
    description: "Background-job registry, run history and health.",
  },

  // ── Manage capabilities ──────────────────────────────────────────────
  "tenants.manage": {
    permission: Permission.TenantWrite,
    kind: "manage",
    description:
      "Tenant lifecycle: provisioning, pilots, suspension. Destructive transitions " +
      "(create/suspend/delete, pilot create) each additionally require their " +
      "HIGH_RISK_OPERATIONS step-up grant.",
  },
  "users.manage": {
    permission: Permission.UserManage,
    kind: "manage",
    stepUpScope: "user:delete",
    description:
      "Platform-side account administration (role change, deactivate/reactivate, delete); " +
      "role change and delete are step-up-gated per operation.",
  },
  "billing.manage": {
    permission: Permission.BillingManage,
    kind: "manage",
    description: "Coupons, subscriptions, seats, collaboration limits.",
  },
  "security.manage": {
    permission: Permission.SecurityWrite,
    kind: "manage",
    description: "Security policy writes, API-key create/rotate/revoke, kill switches.",
  },
  "compliance.manage": {
    permission: Permission.ComplianceManage,
    kind: "manage",
    description: "Compliance controls and DSAR fulfilment (erasure is step-up-gated).",
  },
  "content.read": {
    permission: Permission.ContentRead,
    kind: "read",
    description: "Read learner content packs and content workflow status (read-only; no authoring or publish).",
  },
  "content.manage": {
    permission: Permission.ContentManage,
    kind: "manage",
    description: "Content packs, moderation decisions, curriculum mappings, pronunciation.",
  },
  // ── Content workflow (P6/D05): the granular lanes the content-workflow
  // routes gate on. Same wire permission as content.manage — a bag can
  // revoke each lane individually — with publication and withdrawal
  // additionally step-up-gated in their own content:publish scope.
  "content.author": {
    permission: Permission.ContentManage,
    kind: "manage",
    description: "Open/author content workflow tasks on a pack.",
  },
  "content.review": {
    permission: Permission.ContentManage,
    kind: "manage",
    description: "Record independent content reviews (reviewer is never the author).",
  },
  "content.publish": {
    permission: Permission.ContentManage,
    kind: "manage",
    stepUpScope: "content:publish",
    description:
      "Publish a reviewed pack version to serving (step-up-gated; publisher is never the approving reviewer).",
  },
  "content.withdraw": {
    permission: Permission.ContentManage,
    kind: "manage",
    stepUpScope: "content:publish",
    description: "Withdraw or quarantine a published version from serving (step-up-gated).",
  },
  "flags.manage": {
    permission: Permission.FeatureFlagsWrite,
    kind: "manage",
    stepUpScope: "config:update",
    description: "Feature-flag and platform-config writes (step-up-gated per operation).",
  },
  "jobs.manage": {
    permission: Permission.JobsManage,
    kind: "manage",
    description: "Run/requeue/clear background jobs (destructive ones step-up-gated).",
  },
  "support.manage": {
    permission: Permission.SupportManage,
    kind: "manage",
    description: "Work support cases (assign, respond, close).",
  },
  "devices.manage": {
    permission: Permission.DeviceManage,
    kind: "manage",
    stepUpScope: "focus:release",
    description: "Focus device operations: cross-tenant release, quarantine (step-up-gated).",
  },
  "settings.manage": {
    permission: Permission.SecurityWrite,
    kind: "manage",
    description: "Platform delivery settings: email outbox retry, webhook endpoints.",
  },

  // ── RT-08 sales workflow (lead → deal → quote → order → fulfillment) ──
  // Read and manage are split so Finance can see the orders it authorizes
  // without being able to draft or issue quotes. Commercial authorization is
  // its own capability on billing:manage: the Sales seat never certifies
  // that its own deal was paid for. Issue and authorize are step-up-gated
  // per operation in their own scopes (HIGH_RISK_OPERATIONS).
  "sales.read": {
    permission: Permission.SalesRead,
    kind: "read",
    description: "Deals, quote revisions, orders and fulfillment state for a lead (counts only for partner inventory).",
  },
  "sales.quote.create": {
    permission: Permission.SalesManage,
    kind: "manage",
    description: "Open a deal from a lead and save draft quote revisions priced by the server from the plan catalog.",
  },
  "sales.quote.issue": {
    permission: Permission.SalesManage,
    kind: "manage",
    stepUpScope: "quote:issue",
    description: "Issue a validated draft quote to the customer; it becomes immutable (step-up-gated).",
  },
  "sales.order.create": {
    permission: Permission.SalesManage,
    kind: "manage",
    description: "Record the customer's acceptance of an issued quote, which opens the order (pending authorization).",
  },
  "sales.order.authorize": {
    permission: Permission.BillingManage,
    kind: "manage",
    stepUpScope: "order:authorize",
    description:
      "Commercially authorize an order: payment confirmed or net terms approved (step-up-gated). " +
      "Nothing is provisioned before this.",
  },
  "sales.fulfillment.request": {
    permission: Permission.SalesManage,
    kind: "manage",
    description: "Start fulfillment of an authorized order for a provisioned customer tenant.",
  },
  "sales.fulfillment.retry": {
    permission: Permission.SalesManage,
    kind: "manage",
    description: "Retry one failed fulfillment step without re-running completed steps.",
  },
  "sales.deal.close": {
    permission: Permission.SalesManage,
    kind: "manage",
    description: "Close an open deal as lost, with a reason (its open quotes are withdrawn).",
  },
  "sales.order.cancel": {
    permission: Permission.SalesManage,
    kind: "manage",
    description: "Cancel an order before fulfillment starts; nothing has been provisioned for it.",
  },
  "sales.order.suspend": {
    permission: Permission.BillingManage,
    kind: "manage",
    stepUpScope: "order:suspend",
    description:
      "Suspend or resume an active order: suspends or restores the customer's enterprise contract (step-up-gated).",
  },

  // ── Model-program governance (C02) ───────────────────────────────────
  // The platform-admin BFF allowlists model-serving-svc's governance routes
  // and decides EXACTLY one of these per operation (lib/platform-api/
  // model-program-operations.ts); the human delegation assertion it mints
  // names the operation, and model-serving-svc re-checks the delegation's
  // role against the same matrix (human_delegation.py). Approve / qualify
  // / revoke are dated human decisions and step-up-gated (config:update —
  // an existing scope; a dedicated scope would need identity-svc changes).
  "model_program.read": {
    permission: Permission.AiRead,
    kind: "read",
    description: "Model-program registry reads: sources, manifests, base models, campaigns, deployments, readiness.",
  },
  "model_program.author": {
    permission: Permission.ModelProgramAuthor,
    kind: "manage",
    description:
      "Author model-program inputs: register sources and grants, create/build manifests, submit " +
      "reports, register base models and evaluations, draft campaigns, seed dataset releases.",
  },
  "model_program.approve": {
    permission: Permission.ModelProgramApprove,
    kind: "manage",
    stepUpScope: "config:update",
    description:
      "Dated human approval decisions: manifest decision, base-model decision, campaign draft → approved, " +
      "source-card classification, dataset-release approvals (step-up-gated; two-person rules apply).",
  },
  "model_program.qualify": {
    permission: Permission.ModelProgramQualify,
    kind: "manage",
    stepUpScope: "config:update",
    description:
      "Campaign qualification: evaluating → qualified / rejected over a verified scorecard (step-up-gated; " +
      "the qualifier must differ from author and approver).",
  },
  "model_program.operate": {
    permission: Permission.ModelProgramOperate,
    kind: "manage",
    description:
      "Queue operations: queue / cancel / demote campaigns, refresh source-card state, activate or roll " +
      "back dataset releases. Never a promotion, approval or revocation.",
  },
  "model_program.revoke": {
    permission: Permission.ModelProgramRevoke,
    kind: "manage",
    stepUpScope: "config:update",
    description:
      "Revoke a training source or source card and propagate the tombstone (step-up-gated).",
  },

  // ── Price campaigns (round-2 S2) ─────────────────────────────────────
  // billing-svc /api/billing/admin/campaigns. Read and draft have their own
  // wire permissions (Marketing plans offers without billing:manage).
  // Publish and revoke change what customers are charged, so they ride
  // billing:manage and each needs a fresh pricing:publish step-up grant
  // (HIGH_RISK_OPERATIONS "price_campaigns.publish" / ".revoke").
  "price_campaigns.read": {
    permission: Permission.PriceCampaignsRead,
    kind: "read",
    description:
      "Price campaign list/detail, with reservation usage and ledger-confirmed outcomes.",
  },
  "price_campaigns.draft": {
    permission: Permission.PriceCampaignsDraft,
    kind: "manage",
    description: "Create a price campaign draft (inactive: charges nobody until published).",
  },
  "price_campaigns.publish": {
    permission: Permission.BillingManage,
    kind: "manage",
    stepUpScope: "pricing:publish",
    description:
      "Publish a draft so checkout applies it (step-up-gated), and push or retry its payment-provider coupon.",
  },
  "price_campaigns.revoke": {
    permission: Permission.BillingManage,
    kind: "manage",
    stepUpScope: "pricing:publish",
    description: "Revoke a published price campaign so new checkouts stop applying it (step-up-gated).",
  },

  // ── Impersonation ────────────────────────────────────────────────────
  "impersonation.start": {
    permission: Permission.ImpersonationStart,
    kind: "impersonation",
    stepUpScope: "user:impersonate",
    description:
      "Start (or remotely end) an audited impersonation session. Always step-up-gated; " +
      "the minted token carries the CUSTOMER role plus impersonatedBy attribution.",
  },

  // ── Documented super-admin-only capabilities ─────────────────────────
  // `*` is role authority: only the PLATFORM_ADMIN baseline carries it and
  // no permission bag can smuggle it in (effectivePermissions strips it).
  "statusPage.manage": {
    permission: Permission.All,
    kind: "manage",
    superAdminOnly: true,
    description:
      "Public status page writes (components, incidents, maintenance). Super-admin-only: " +
      "the public status page speaks for the company.",
  },
  "curriculumSources.manage": {
    permission: Permission.All,
    kind: "manage",
    superAdminOnly: true,
    description:
      "Global curriculum authority connectors: register/sync/approve external sources. " +
      "Super-admin-only until the ingestion review workflow gets its own operator seat.",
  },
} as const satisfies Record<string, PlatformCapabilityDef>;

export type PlatformCapability = keyof typeof PLATFORM_CAPABILITIES;

export const allPlatformCapabilities = Object.keys(PLATFORM_CAPABILITIES) as PlatformCapability[];

export function isPlatformCapability(value: string | null | undefined): value is PlatformCapability {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(PLATFORM_CAPABILITIES, value)
  );
}

/** The verified claims a platform authorization decision consumes. Role and
 *  bag come from the SIGNED token — never from client-supplied fields. */
export interface PlatformActorClaims {
  sub?: string;
  role?: string | null;
  /** Explicit effective-permission bag when the token carries one. */
  permissions?: readonly string[] | null;
  /** Present on impersonation tokens (operator attribution). */
  impersonatedBy?: string | null;
  /** Some impersonation tokens flag themselves instead. */
  imp?: boolean;
  tenantId?: string | null;
}

export type PlatformDecision =
  | { allowed: true; capability: PlatformCapability; permission: Permission }
  | {
      allowed: false;
      capability: string;
      /** Machine reason — also the structured denial event's code. */
      reason:
        | "unknown_capability"
        | "not_platform_role"
        | "impersonated_token"
        | "missing_permission";
      /** The permission that would have been required (when known). */
      permission?: Permission;
    };

/**
 * THE platform authorization decision. Fail-closed on every path:
 * unknown capability, missing/unknown/non-platform role, impersonation
 * tokens, and permission bags that don't carry the capability's permission
 * all deny. Callers surface `reason` in their structured denial event.
 */
export function decidePlatformCapability(
  claims: PlatformActorClaims | null | undefined,
  capability: PlatformCapability | string,
): PlatformDecision {
  if (!isPlatformCapability(capability)) {
    return { allowed: false, capability: String(capability), reason: "unknown_capability" };
  }
  const def: PlatformCapabilityDef = PLATFORM_CAPABILITIES[capability];
  const role = claims?.role ?? null;
  if (!isPlatformRole(role)) {
    return { allowed: false, capability, reason: "not_platform_role", permission: def.permission };
  }
  // An impersonation token authorizes CUSTOMER surfaces as the customer
  // role it carries — never the platform control plane, even if a future
  // bug ever minted one with a platform role.
  if (claims?.impersonatedBy || claims?.imp === true) {
    return { allowed: false, capability, reason: "impersonated_token", permission: def.permission };
  }
  const explicit = Array.isArray(claims?.permissions) ? claims.permissions : null;
  const effective = effectivePermissions(role, explicit);
  if (!hasPermission(effective, def.permission)) {
    return { allowed: false, capability, reason: "missing_permission", permission: def.permission };
  }
  return { allowed: true, capability, permission: def.permission };
}

/** Convenience predicate over the same decision. */
export function hasPlatformCapability(
  claims: PlatformActorClaims | null | undefined,
  capability: PlatformCapability | string,
): boolean {
  return decidePlatformCapability(claims, capability).allowed;
}

/**
 * Every capability a role's STATIC BASELINE holds (no bag) — the source
 * for the generated matrix, nav derivation and the role-matrix tests.
 * Unknown roles hold nothing.
 */
export function platformCapabilitiesForRole(
  role: Role | string | null | undefined,
): PlatformCapability[] {
  if (!isRole(role) || !isPlatformRole(role)) return [];
  return allPlatformCapabilities.filter(
    (capability) => decidePlatformCapability({ role }, capability).allowed,
  );
}

/** Step-up requirement for a capability (class-level; per-operation scopes
 *  in HIGH_RISK_OPERATIONS refine this). */
export function capabilityStepUpScope(
  capability: PlatformCapability | string,
): StepUpScope | null {
  if (!isPlatformCapability(capability)) return null;
  const def: PlatformCapabilityDef = PLATFORM_CAPABILITIES[capability];
  return def.stepUpScope ?? null;
}

/** The roles whose baseline includes `capability` — documentation/tests. */
export function rolesWithPlatformCapability(capability: PlatformCapability): Role[] {
  return PLATFORM_ADMIN_ROLES.filter(
    (role) => decidePlatformCapability({ role }, capability).allowed,
  ) as Role[];
}

/**
 * Structured denial event payload for logs/metrics — one shape everywhere
 * so denied privileged actions are queryable across services. Never
 * includes tokens or request bodies.
 */
export function platformDenialEvent(
  decision: Extract<PlatformDecision, { allowed: false }>,
  claims: PlatformActorClaims | null | undefined,
  context: { service: string; method?: string; path?: string },
): Record<string, unknown> {
  return {
    event: "platform_authz_denied",
    service: context.service,
    method: context.method,
    path: context.path,
    capability: decision.capability,
    reason: decision.reason,
    requiredPermission: decision.permission ?? null,
    actorId: claims?.sub ?? null,
    actorRole: claims?.role ?? null,
    impersonated: Boolean(claims?.impersonatedBy || claims?.imp),
    tenantId: claims?.tenantId ?? null,
  };
}
