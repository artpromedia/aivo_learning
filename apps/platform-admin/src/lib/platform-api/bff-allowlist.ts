/**
 * Platform Admin BFF route allowlist (B01). The control-plane proxy at
 * app/api/bff/[svc]/[...path]/route.ts forwards a request ONLY when
 * (svc, method, path) matches an entry below; anything else gets a 404
 * without the upstream being contacted. It sits after the platform-session
 * check and the service registry, and before any header work.
 *
 * `model-serving` is DELEGATED: its stricter governance allowlist
 * (model-program-operations.ts, C02) already decides every path and verb,
 * so it is not repeated here.
 *
 * The entries were generated from the real call sites in
 * apps/platform-admin/src by `node apps/web/scripts/extract-bff-calls.mjs
 * --target platform-admin`, and CI (`--check`, verify-static job) fails when
 * a console call has no entry.
 *
 * Adding a route:
 *   1. Add `{ method, pattern }` under the service key, in path order.
 *      `pattern` is the upstream path; `:name` matches exactly one segment and
 *      a trailing `/*` matches any remaining segments (prefer `:name`).
 *      Query strings are never part of a pattern.
 *   2. Run `node apps/web/scripts/extract-bff-calls.mjs --check`. If it lists
 *      the call as unresolvable (path or method built at runtime), add a
 *      MANUAL_REVIEW entry with the exact `file` + `expr` it prints and the
 *      narrowest `covers` patterns.
 *
 * Kept free of runtime imports: the --check script loads this file directly.
 */

export type BffMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface BffRoute {
  method: BffMethod;
  pattern: string;
}

export interface ManualReviewEntry {
  /** Repo-relative file of the call site the extractor cannot resolve. */
  file: string;
  /** The site's expression exactly as `--check` prints it. */
  expr: string;
  /** "METHOD svc /pattern" entries (each must also be allowed). */
  covers: string[];
  note: string;
}

export const PLATFORM_BFF_ALLOWLIST: Record<string, BffRoute[]> = {
  admin: [
    { method: "GET", pattern: "/api/admin-svc/platform/notifications" },
    { method: "GET", pattern: "/api/admin-svc/platform/tenants/:param/summary" },
    { method: "POST", pattern: "/api/staff/v1/search" },
    { method: "GET", pattern: "/api/staff/v1/me/saved-views" },
    { method: "GET", pattern: "/api/staff/v1/me/workspace" },
    { method: "GET", pattern: "/api/admin-svc/platform/intel/policy" },
    { method: "GET", pattern: "/api/admin-svc/platform/intel/evaluation-registry" },
    { method: "GET", pattern: "/api/admin-svc/platform/intel/pipeline" },
    { method: "GET", pattern: "/api/admin-svc/platform/workspace-badges" },
    { method: "POST", pattern: "/api/admin-svc/api-keys" },
    { method: "POST", pattern: "/api/admin-svc/api-keys/:param/revoke" },
    { method: "GET", pattern: "/api/admin-svc/audit-log" },
    { method: "GET", pattern: "/api/admin-svc/platform/learning-evidence" },
    { method: "GET", pattern: "/api/admin-svc/billing/accounts" },
    { method: "GET", pattern: "/api/admin-svc/compliance/controls" },
    { method: "GET", pattern: "/api/admin-svc/compliance/evidence/:param" },
    { method: "POST", pattern: "/api/admin-svc/compliance/evidence/run" },
    { method: "GET", pattern: "/api/admin-svc/curriculum/jurisdictions" },
    { method: "POST", pattern: "/api/admin-svc/curriculum/jurisdictions" },
    { method: "PATCH", pattern: "/api/admin-svc/curriculum/jurisdictions/:param" },
    { method: "DELETE", pattern: "/api/admin-svc/curriculum/jurisdictions/:param" },
    { method: "POST", pattern: "/api/admin-svc/curriculum/jurisdictions/preview" },
    { method: "POST", pattern: "/api/admin-svc/deals" },
    { method: "GET", pattern: "/api/admin-svc/deals/:param" },
    { method: "GET", pattern: "/api/admin-svc/deployments/:param/readiness" },
    { method: "POST", pattern: "/api/admin-svc/deals/:param/quotes" },
    { method: "GET", pattern: "/api/admin-svc/domain-items" },
    { method: "POST", pattern: "/api/admin-svc/domain-items" },
    { method: "POST", pattern: "/api/admin-svc/domain-items/:param/approve" },
    { method: "POST", pattern: "/api/admin-svc/domain-items/:param/retire" },
    { method: "POST", pattern: "/api/admin-svc/domain-items/:param/submit" },
    { method: "GET", pattern: "/api/admin-svc/enterprise-contracts/:param/collaboration-limits" },
    { method: "PUT", pattern: "/api/admin-svc/enterprise-contracts/:param/collaboration-limits" },
    { method: "GET", pattern: "/api/admin-svc/feature-flags" },
    { method: "PATCH", pattern: "/api/admin-svc/feature-flags/:param" },
    { method: "GET", pattern: "/api/admin-svc/focus-ops/devices" },
    { method: "GET", pattern: "/api/admin-svc/focus-ops/entitlements" },
    { method: "POST", pattern: "/api/admin-svc/focus-ops/quarantine" },
    { method: "POST", pattern: "/api/admin-svc/focus-ops/release" },
    { method: "GET", pattern: "/api/admin-svc/focus-ops/releases" },
    { method: "GET", pattern: "/api/admin-svc/focus-ops/sessions" },
    { method: "GET", pattern: "/api/admin-svc/jobs" },
    { method: "POST", pattern: "/api/admin-svc/jobs/:param/run-now" },
    { method: "GET", pattern: "/api/admin-svc/leads" },
    { method: "GET", pattern: "/api/admin-svc/leads/:param/deals" },
    { method: "POST", pattern: "/api/admin-svc/leads/:param/handoff/retry" },
    { method: "PATCH", pattern: "/api/admin-svc/leads/:param/owner" },
    { method: "PATCH", pattern: "/api/admin-svc/leads/:param/status" },
    { method: "GET", pattern: "/api/admin-svc/leads/handoff/summary" },
    { method: "GET", pattern: "/api/admin-svc/learners" },
    { method: "PUT", pattern: "/api/admin-svc/me/notification-prefs" },
    { method: "GET", pattern: "/api/admin-svc/moderation" },
    { method: "GET", pattern: "/api/admin-svc/notifications" },
    { method: "DELETE", pattern: "/api/admin-svc/notifications/:param" },
    { method: "POST", pattern: "/api/admin-svc/notifications/:param/read" },
    { method: "POST", pattern: "/api/admin-svc/notifications/:param/unread" },
    { method: "POST", pattern: "/api/admin-svc/notifications/read-all" },
    { method: "GET", pattern: "/api/admin-svc/orders" },
    { method: "POST", pattern: "/api/admin-svc/orders/:param/authorize" },
    { method: "POST", pattern: "/api/admin-svc/orders/:param/fulfillment" },
    { method: "POST", pattern: "/api/admin-svc/orders/:param/fulfillment/retry" },
    { method: "GET", pattern: "/api/admin-svc/pad-waitlist" },
    { method: "POST", pattern: "/api/admin-svc/pad-waitlist/reservations/:param/reconcile" },
    { method: "POST", pattern: "/api/admin-svc/pad-waitlist/reservations/:param/refund" },
    { method: "GET", pattern: "/api/admin-svc/platform-config" },
    { method: "POST", pattern: "/api/admin-svc/platform-config/:param/apply" },
    { method: "POST", pattern: "/api/admin-svc/platform-config/:param/rollback" },
    { method: "POST", pattern: "/api/admin-svc/platform-config/:param/validate" },
    { method: "GET", pattern: "/api/admin-svc/platform/ai-costs" },
    { method: "GET", pattern: "/api/admin-svc/platform/content-sufficiency/scopes" },
    { method: "POST", pattern: "/api/admin-svc/platform/content-sufficiency/scopes" },
    { method: "GET", pattern: "/api/admin-svc/platform/content-sufficiency/scopes/:param" },
    { method: "PATCH", pattern: "/api/admin-svc/platform/content-sufficiency/scopes/:param" },
    { method: "GET", pattern: "/api/admin-svc/platform/content-sufficiency/scopes/:param/forecasts" },
    { method: "POST", pattern: "/api/admin-svc/platform/content-sufficiency/scopes/:param/forecasts" },
    { method: "GET", pattern: "/api/admin-svc/platform/content-sufficiency/scopes/:param/forecasts/:param" },
    { method: "GET", pattern: "/api/admin-svc/platform/content-sufficiency/tasks" },
    { method: "POST", pattern: "/api/admin-svc/platform/content-sufficiency/tasks/:param/review" },
    { method: "GET", pattern: "/api/admin-svc/platform/deployments" },
    { method: "POST", pattern: "/api/admin-svc/platform/deployments" },
    { method: "GET", pattern: "/api/admin-svc/platform/deployments/:param" },
    { method: "PATCH", pattern: "/api/admin-svc/platform/deployments/:param" },
    { method: "POST", pattern: "/api/admin-svc/platform/deployments/:param/milestones/:param/attest" },
    { method: "POST", pattern: "/api/admin-svc/platform/deployments/:param/milestones/:param/block" },
    { method: "POST", pattern: "/api/admin-svc/platform/deployments/:param/milestones/:param/unblock" },
    { method: "POST", pattern: "/api/admin-svc/platform/deployments/:param/refresh-signals" },
    { method: "POST", pattern: "/api/admin-svc/platform/deployments/:param/reviews" },
    { method: "POST", pattern: "/api/admin-svc/platform/deployments/:param/reviews/preview" },
    { method: "POST", pattern: "/api/admin-svc/platform/deployments/:param/tasks" },
    { method: "PATCH", pattern: "/api/admin-svc/platform/deployments/:param/tasks/:param" },
    { method: "POST", pattern: "/api/admin-svc/quotes/:param/accept" },
    { method: "POST", pattern: "/api/admin-svc/quotes/:param/issue" },
    { method: "GET", pattern: "/api/admin-svc/sales/price-options" },
    { method: "GET", pattern: "/api/admin-svc/seats" },
    { method: "GET", pattern: "/api/admin-svc/security/incidents" },
    { method: "POST", pattern: "/api/admin-svc/security/incidents" },
    { method: "PATCH", pattern: "/api/admin-svc/security/incidents/:param" },
    { method: "GET", pattern: "/api/admin-svc/settings/emails" },
    { method: "POST", pattern: "/api/admin-svc/settings/emails/:param/retry" },
    { method: "POST", pattern: "/api/admin-svc/settings/webhooks" },
    { method: "PATCH", pattern: "/api/admin-svc/settings/webhooks/:param" },
    { method: "GET", pattern: "/api/admin-svc/support/tickets" },
    { method: "POST", pattern: "/api/admin-svc/support/tickets" },
    { method: "GET", pattern: "/api/admin-svc/support/tickets/:param" },
    { method: "PATCH", pattern: "/api/admin-svc/support/tickets/:param" },
    { method: "POST", pattern: "/api/admin-svc/support/tickets/:param/comments" },
    { method: "GET", pattern: "/api/admin-svc/tenants" },
    { method: "PATCH", pattern: "/api/admin-svc/tenants/:param" },
    { method: "POST", pattern: "/api/admin-svc/tenants/:param/reactivate" },
    { method: "PATCH", pattern: "/api/admin-svc/tenants/:param/seat-limit" },
    { method: "POST", pattern: "/api/admin-svc/tenants/:param/suspend" },
    { method: "GET", pattern: "/api/admin/content-cms/packs" },
    { method: "POST", pattern: "/api/admin/content-cms/packs" },
    { method: "GET", pattern: "/api/admin/content-cms/packs/:param" },
    // RT D05 (PROPOSED content-workflow/v1): fail-closed until admin-svc ships.
    { method: "POST", pattern: "/api/admin/content-cms/packs/:param/publications" }, // MANUAL_REVIEW
    { method: "POST", pattern: "/api/admin/content-cms/packs/:param/reviews" }, // MANUAL_REVIEW
    { method: "POST", pattern: "/api/admin/content-cms/packs/:param/tasks" }, // MANUAL_REVIEW
    { method: "POST", pattern: "/api/admin/content-cms/packs/:param/withdrawals" }, // MANUAL_REVIEW
    { method: "GET", pattern: "/api/admin/content-cms/packs/:param/workflow" },
    { method: "POST", pattern: "/api/admin/content-cms/packs/validate" },
  ],
  billing: [
    { method: "GET", pattern: "/api/billing/admin/tenants/:param/pilot-lifecycle" },
    { method: "POST", pattern: "/api/billing/admin/tenants/:param/pilot-lifecycle" },
    { method: "GET", pattern: "/api/billing/admin/tenants/:param/subscriptions/:param/recovery-notice" },
    { method: "POST", pattern: "/api/billing/admin/tenants/:param/subscriptions/:param/recovery-notice" },
    { method: "GET", pattern: "/api/billing/admin/tenants/:param/subscriptions/:param/recovery" },
    { method: "GET", pattern: "/api/billing/admin/adjustment-policies" },
    { method: "POST", pattern: "/api/billing/admin/adjustment-policies" },
    { method: "POST", pattern: "/api/billing/admin/adjustment-policies/:param/approve" },
    { method: "GET", pattern: "/api/billing/admin/adjustments" },
    { method: "POST", pattern: "/api/billing/admin/adjustments/:param/reconcile" },
    { method: "POST", pattern: "/api/billing/admin/tenants/:param/subscriptions/:param/revoke" },
    { method: "GET", pattern: "/api/billing/admin/campaign-templates" },
    { method: "GET", pattern: "/api/billing/admin/campaigns" },
    { method: "POST", pattern: "/api/billing/admin/campaigns" },
    { method: "POST", pattern: "/api/billing/admin/campaigns/:param/publish" },
    { method: "POST", pattern: "/api/billing/admin/campaigns/:param/revoke" },
    { method: "POST", pattern: "/api/billing/admin/campaigns/:param/sync" },
    { method: "GET", pattern: "/api/billing/admin/coupons" },
    { method: "POST", pattern: "/api/billing/admin/coupons" },
    { method: "DELETE", pattern: "/api/billing/admin/coupons/:param" },
    { method: "GET", pattern: "/api/billing/admin/coupons/:param/redemptions" },
    { method: "POST", pattern: "/api/billing/admin/coupons/bulk" },
    { method: "GET", pattern: "/api/billing/admin/pilots" },
    { method: "GET", pattern: "/api/billing/admin/pilots/:param" },
    { method: "GET", pattern: "/api/billing/admin/service-cost/alerts" },
    { method: "POST", pattern: "/api/billing/admin/service-cost/allocation-policies" },
    { method: "GET", pattern: "/api/billing/admin/service-cost/periods" },
    { method: "POST", pattern: "/api/billing/admin/service-cost/periods" },
    { method: "GET", pattern: "/api/billing/admin/service-cost/periods/:param" },
    { method: "POST", pattern: "/api/billing/admin/service-cost/periods/:param/close" },
    { method: "POST", pattern: "/api/billing/admin/service-cost/periods/:param/collect" },
    { method: "POST", pattern: "/api/billing/admin/service-cost/periods/:param/components" },
    { method: "GET", pattern: "/api/billing/admin/service-cost/periods/:param/read-model" },
    { method: "POST", pattern: "/api/billing/admin/service-cost/periods/:param/reconcile" },
    { method: "POST", pattern: "/api/billing/admin/service-cost/periods/:param/revenue" },
    { method: "POST", pattern: "/api/billing/admin/service-cost/provider-records" },
    { method: "POST", pattern: "/api/billing/admin/subscriptions/create" },
    { method: "GET", pattern: "/api/billing/ops/recovery" },
    { method: "POST", pattern: "/api/billing/ops/recovery/replay" },
  ],
  family: [
    { method: "POST", pattern: "/api/family/continuity/duplicates/:param/resolve" },
    { method: "POST", pattern: "/api/family/continuity/duplicates/discover" },
    { method: "GET", pattern: "/api/family/continuity/transitions" },
    { method: "POST", pattern: "/api/family/continuity/transitions" },
    { method: "GET", pattern: "/api/family/continuity/transitions/:param" },
    { method: "POST", pattern: "/api/family/continuity/transitions/:param/cancel" },
    { method: "POST", pattern: "/api/family/continuity/transitions/:param/commit" },
    { method: "POST", pattern: "/api/family/continuity/transitions/:param/compensate" },
    { method: "POST", pattern: "/api/family/continuity/transitions/:param/decisions" },
    { method: "POST", pattern: "/api/family/continuity/transitions/:param/preview" },
  ],
  governance: [
    { method: "GET", pattern: "/api/governance/execution/catalog" },
    // RT D05 (PROPOSED privacy-policies/v1, privacy-jobs/v1).
    { method: "GET", pattern: "/api/governance/execution/policies" },
    { method: "GET", pattern: "/api/governance/execution/jobs" },
    { method: "POST", pattern: "/api/governance/execution/policies" },
    { method: "POST", pattern: "/api/governance/execution/policies/:param/approve" },
    { method: "POST", pattern: "/api/governance/execution/policies/:param/revoke" },
    { method: "POST", pattern: "/api/governance/execution/jobs" },
    { method: "GET", pattern: "/api/governance/execution/jobs/:param" },
    { method: "POST", pattern: "/api/governance/execution/jobs/:param/run" },
    { method: "POST", pattern: "/api/governance/execution/jobs/:param/cancel" },
    { method: "GET", pattern: "/api/governance/exports" },
    { method: "POST", pattern: "/api/governance/exports" },
    { method: "POST", pattern: "/api/governance/exports/:param/cancel" },
    { method: "POST", pattern: "/api/governance/exports/:param/download-sign" },
    { method: "POST", pattern: "/api/governance/exports/:param/retry" },
    { method: "POST", pattern: "/api/governance/exports/estimate" },
    { method: "GET", pattern: "/dsar" },
    { method: "GET", pattern: "/dsar/:param" },
  ],
  identity: [
    { method: "GET", pattern: "/api/impersonation/consent-revocations" },
    { method: "GET", pattern: "/api/impersonation/sessions/:param/consent" },
    { method: "POST", pattern: "/api/admin/pilots" },
    { method: "GET", pattern: "/api/admin/staff" },
    { method: "GET", pattern: "/api/admin/staff/assignable-roles" },
    { method: "POST", pattern: "/api/admin/staff" },
    { method: "POST", pattern: "/api/admin/staff/:param/deactivate" },
    // RT D04 (PROPOSED platform-staff-lifecycle.v1 / -invitation.v1 / -operation.v1).
    { method: "POST", pattern: "/api/admin/staff/:param/lifecycle" },
    { method: "POST", pattern: "/api/admin/staff/:param/reactivate" },
    { method: "POST", pattern: "/api/admin/staff/:param/reset-password" },
    { method: "POST", pattern: "/api/admin/staff/invitations" },
    { method: "GET", pattern: "/api/admin/staff/operations/:param" },
    { method: "DELETE", pattern: "/api/auth/sessions/:param" },
    { method: "GET", pattern: "/api/impersonation/history" },
    { method: "GET", pattern: "/api/impersonation/active" },
    { method: "POST", pattern: "/api/impersonation/stop" },
    { method: "POST", pattern: "/api/impersonation/sessions/:param/end" },
    { method: "POST", pattern: "/api/impersonation/start" },
    { method: "GET", pattern: "/api/platform/curriculum-sources" },
    { method: "PATCH", pattern: "/api/platform/curriculum-sources/:param/licensing" },
    { method: "PATCH", pattern: "/api/platform/curriculum-sources/:param/verification" },
    { method: "POST", pattern: "/api/platform/curriculum-sync/connectors/:param/:param" },
    { method: "POST", pattern: "/api/platform/curriculum-sync/connectors/:param/pause" },
    { method: "POST", pattern: "/api/platform/curriculum-sync/diffs/:param/review" },
    { method: "POST", pattern: "/api/platform/curriculum-sync/runs/:param/requeue" },
    { method: "POST", pattern: "/api/platform/curriculum-sync/runs/:param/retry" },
    { method: "POST", pattern: "/api/platform/curriculum-sync/versions/:param/:param" },
  ],
  integration: [
    { method: "POST", pattern: "/api/lti/dynamic-registration/tokens" },
    { method: "GET", pattern: "/api/lti/platforms" },
    { method: "POST", pattern: "/api/lti/platforms" },
    { method: "PUT", pattern: "/api/lti/platforms/:param" },
    { method: "DELETE", pattern: "/api/lti/platforms/:param" },
    { method: "GET", pattern: "/api/lti/posture" },
    { method: "GET", pattern: "/api/lti/tool-configuration" },
    { method: "GET", pattern: "/api/platform/integrations/connections/:param/logs" },
    { method: "POST", pattern: "/api/platform/integrations/connections/:param/retry" },
    { method: "GET", pattern: "/api/platform/integrations/posture" },
    { method: "GET", pattern: "/api/platform/integrations/tenants/:param" },
    { method: "GET", pattern: "/api/platform/integrations/providers/:param/tenants" },
    { method: "GET", pattern: "/api/platform/providers" },
    { method: "POST", pattern: "/api/platform/providers" },
    { method: "GET", pattern: "/api/platform/providers/:param" },
    { method: "PATCH", pattern: "/api/platform/providers/:param" },
    { method: "POST", pattern: "/api/platform/providers/:param/:param" },
    { method: "GET", pattern: "/api/platform/providers/:param/preflight" },
    { method: "POST", pattern: "/api/platform/providers/:param/publish" },
    { method: "POST", pattern: "/api/platform/providers/:param/rollback" },
    { method: "POST", pattern: "/api/platform/providers/:param/test" },
  ],
  learning: [
    { method: "GET", pattern: "/api/learning/content-reviews/queue" },
    { method: "GET", pattern: "/api/learning/content-reviews/items" },
    { method: "POST", pattern: "/api/learning/content-reviews" },
    { method: "GET", pattern: "/api/learning/content-reviewers" },
    { method: "POST", pattern: "/api/learning/content-reviews/assignments" },
    { method: "POST", pattern: "/api/learning/content-reviews/assignments/:param/release" },
    { method: "GET", pattern: "/api/learning/corrections/incidents" },
    { method: "POST", pattern: "/api/learning/corrections/incidents" },
    { method: "GET", pattern: "/api/learning/corrections/incidents/:param" },
    { method: "POST", pattern: "/api/learning/corrections/incidents/:param/:param" },
    { method: "POST", pattern: "/api/learning/corrections/incidents/:param/adjudications" },
    { method: "POST", pattern: "/api/learning/corrections/incidents/:param/cancel" },
    { method: "POST", pattern: "/api/learning/corrections/incidents/:param/close" },
    { method: "POST", pattern: "/api/learning/corrections/incidents/:param/impact-preview" },
    { method: "GET", pattern: "/api/learning/corrections/incidents/:param/impact-records" },
    { method: "POST", pattern: "/api/learning/corrections/incidents/:param/quarantine" },
    { method: "GET", pattern: "/api/learning/corrections/incidents/:param/receipts" },
    { method: "GET", pattern: "/api/learning/corrections/jobs/:param" },
    { method: "POST", pattern: "/api/learning/corrections/jobs/:param/run" },
  ],
  status: [
    { method: "GET", pattern: "/api/statuspage/preview" },
    { method: "PATCH", pattern: "/api/statuspage/components/:param" },
    { method: "POST", pattern: "/api/statuspage/incidents" },
    { method: "PATCH", pattern: "/api/statuspage/incidents/:param" },
    { method: "POST", pattern: "/api/statuspage/incidents/:param/updates" },
    { method: "POST", pattern: "/api/statuspage/maintenances" },
  ],
  tutor: [
    { method: "GET", pattern: "/api/tutor/agent/ops/:param/outcomes" },
    { method: "GET", pattern: "/api/tutor/agent/ops/:param/audit" },
    { method: "POST", pattern: "/api/tutor/agent/ops/:param/:param" },
    { method: "POST", pattern: "/api/tutor/agent/ops/:param/incidents" },
    { method: "POST", pattern: "/api/tutor/agent/ops/:param/incidents/:param/resolve" },
    { method: "POST", pattern: "/api/tutor/agent/ops/:param/lifecycle/:param" },
    { method: "POST", pattern: "/api/tutor/agent/ops/:param/recert/clear" },
    { method: "POST", pattern: "/api/tutor/agent/ops/:param/recert/require" },
    { method: "POST", pattern: "/api/tutor/agent/ops/:param/tools/:param/disable" },
    { method: "POST", pattern: "/api/tutor/agent/ops/:param/tools/:param/enable" },
  ],
};

/** Services whose proxy branch enforces its own, stricter route allowlist. */
export const DELEGATED_SERVICES: ReadonlySet<string> = new Set(["model-serving"]);

/**
 * MANUAL_REVIEW: call sites whose path or method is only known at runtime.
 * Each was read by hand; `covers` names the narrowest patterns that serve it.
 */
export const MANUAL_REVIEW: ManualReviewEntry[] = [
  {
    file: "apps/platform-admin/src/lib/platform-api/d05-write-op.ts",
    expr: "bffMutate(operation.method)",
    covers: [
      "POST governance /api/governance/execution/jobs",
      "POST governance /api/governance/execution/jobs/:param/run",
      "POST governance /api/governance/execution/jobs/:param/cancel",
      "POST admin /api/admin/content-cms/packs/:param/tasks",
      "POST admin /api/admin/content-cms/packs/:param/reviews",
      "POST admin /api/admin/content-cms/packs/:param/publications",
      "POST admin /api/admin/content-cms/packs/:param/withdrawals",
    ],
    note: "runD05WriteOperation() only receives operations built by privacy-execution.ts (job create/run/cancel) and content-lifecycle-workflow.ts (task/review/publication/withdrawal); method is always POST with an Idempotency-Key.",
  },
  {
    file: "apps/platform-admin/src/components/intel/execution/ExecutionActions.tsx",
    expr: "fetchImpl(`/api/bff/${path}`)",
    covers: ["POST model-serving /internal/model-program/campaigns/:param/transition"],
    note: "postExecutionOperation() is injected as `post` and only ever receives transitionPath() (model-serving/internal/model-program/campaigns/<id>/transition); model-serving is delegated to the C02 allowlist.",
  },
];

/** Never proxied, whatever the allowlist says (delegated services keep their own rules). */
const DENIED_SEGMENTS = new Set(["internal", "__governance", "__test__"]);

export type BffDenialReason = "unsafe_segment" | "hard_denied" | "not_allowlisted";

export type BffRouteDecision = { allowed: true } | { allowed: false; reason: BffDenialReason };

function decodeOnce(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

type Compiled = { parts: string[]; rest: boolean };
let compiled: Map<string, Compiled[]> | null = null;

function compile(): Map<string, Compiled[]> {
  const out = new Map<string, Compiled[]>();
  for (const [svc, routes] of Object.entries(PLATFORM_BFF_ALLOWLIST)) {
    for (const route of routes) {
      const parts = route.pattern.split("/").filter(Boolean);
      const rest = parts[parts.length - 1] === "*";
      const key = `${svc} ${route.method}`;
      if (!out.has(key)) out.set(key, []);
      out.get(key)!.push({ parts: rest ? parts.slice(0, -1) : parts, rest });
    }
  }
  return out;
}

function matches(route: Compiled, segments: string[]): boolean {
  if (route.rest ? segments.length < route.parts.length : segments.length !== route.parts.length) return false;
  return route.parts.every((part, i) => part.startsWith(":") || part === segments[i]);
}

/** The proxy's decision for one request. `segments` are the decoded path segments after `<svc>/`. */
export function bffRouteDecision(svc: string, method: string, segments: readonly string[]): BffRouteDecision {
  const clean = segments.filter((s) => s !== "");
  if (clean.some((s) => s === "." || s === ".." || decodeOnce(s) === "." || decodeOnce(s) === "..")) {
    return { allowed: false, reason: "unsafe_segment" };
  }
  if (DELEGATED_SERVICES.has(svc)) return { allowed: true };
  if (clean.some((s) => DENIED_SEGMENTS.has(decodeOnce(s).toLowerCase()))) return { allowed: false, reason: "hard_denied" };
  compiled ??= compile();
  const routes = compiled.get(`${svc} ${method.toUpperCase()}`) ?? [];
  return routes.some((r) => matches(r, clean)) ? { allowed: true } : { allowed: false, reason: "not_allowlisted" };
}

export function isAllowed(svc: string, method: string, segments: readonly string[]): boolean {
  return bffRouteDecision(svc, method, segments).allowed;
}

/** The request path for a denial log line, with id-like segments masked. */
export function normalizedPathForLog(segments: readonly string[]): string {
  return `/${segments
    .filter((s) => s !== "")
    .map((s) => (s.length > 40 || s.includes("@") || (/\d/.test(s) && s.length >= 6) ? ":param" : s))
    .join("/")}`;
}
