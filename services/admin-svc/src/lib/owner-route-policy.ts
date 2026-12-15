import { createHash, timingSafeEqual } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import {
  Permission,
  hasEffectivePermission,
  isPlatformRole,
  matchesInternalServiceToken,
  matchesLegacyInternalSecret,
  verifyJWT,
  type PlatformCapability,
} from "@aivo/security";
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { requireAnyCapability, requireCapability } from "./auth.js";

export type OwnerPolicyDisposition =
  | "internalService"
  | "schoolAdmin"
  | "districtAdmin"
  | "platformCapability"
  | "platformPermission"
  | "dualAdmin";

export type OwnerRoutePolicy =
  | {
      disposition: "internalService";
      resource: string;
      action: "read" | "write";
      scope: "internal-machine";
      secretMode: "internal-jobs-secret" | "internal-service-key" | "internal-service-token" | "governance-internal-key";
    }
  | {
      disposition: "schoolAdmin";
      resource: string;
      action: "read" | "write";
      scope: "school-tenant";
      roles: readonly string[];
    }
  | {
      disposition: "districtAdmin";
      resource: string;
      action: "read" | "write";
      scope: "district-tenant";
      roles: readonly string[];
      tenantParam?: "districtId" | "tenantId";
      allowCurrentAlias?: boolean;
    }
  | {
      disposition: "platformCapability";
      resource: string;
      action: "read" | "write";
      scope: "platform";
      capability?: PlatformCapability;
      anyOf?: readonly [PlatformCapability, ...PlatformCapability[]];
    }
  | {
      disposition: "platformPermission";
      resource: string;
      action: "read" | "write";
      scope: "platform";
      permission?: Permission | string;
      roles?: readonly string[];
    }
  | {
      disposition: "dualAdmin";
      resource: string;
      action: "read" | "write";
      scope: "platform-or-tenant";
      permission: Permission | string;
      customerRoles: readonly string[];
    };

const SCHOOL_MGMT_ROLES = ["DISTRICT_ADMIN", "SCHOOL_ADMIN"] as const;
const SCHOOL_OVERVIEW_ROLES = ["SCHOOL_ADMIN", "SPED_LEAD", "DISTRICT_ADMIN"] as const;
const SCHOOL_ACTION_ROLES = ["SCHOOL_ADMIN", "SPED_LEAD"] as const;
const DISTRICT_ONLY_ROLES = ["DISTRICT_ADMIN"] as const;
const DISTRICT_ORG_ROLES = ["DISTRICT_ADMIN", "NONPROFIT_ADMIN", "FOUNDATION_ADMIN"] as const;
const DISTRICT_ADAPTIVE_ROLES = [
  "DISTRICT_ADMIN",
  "NONPROFIT_ADMIN",
  "FOUNDATION_ADMIN",
  "SCHOOL_ADMIN",
  "SPED_LEAD",
] as const;
const RECEIPT_ROLES = ["DISTRICT_ADMIN", "SCHOOL_ADMIN", "SPED_LEAD"] as const;
const LEAD_ROLES = ["PLATFORM_ADMIN", "SALES"] as const;
const READINESS_ROLES = [
  "PLATFORM_ADMIN",
  "SUPER_ADMIN",
  "OPS_ADMIN",
  "SUPPORT_AGENT",
  "SALES_ADMIN",
] as const;
const PLATFORM_ADMIN_ONLY = ["PLATFORM_ADMIN"] as const;
const CONTENT_READ = ["content.read", "content.manage"] as const;
const CONTENT_SUFFICIENCY_READ = ["content.read", "curriculum.read", "content.manage"] as const;
const DEPLOYMENT_READ = ["tenants.read", "tenants.manage"] as const;

const cap = (
  resource: string,
  action: "read" | "write",
  capability: PlatformCapability,
): OwnerRoutePolicy => ({
  disposition: "platformCapability",
  resource,
  action,
  scope: "platform",
  capability,
});

const anyCap = (
  resource: string,
  action: "read" | "write",
  anyOf: readonly [PlatformCapability, ...PlatformCapability[]],
): OwnerRoutePolicy => ({
  disposition: "platformCapability",
  resource,
  action,
  scope: "platform",
  anyOf,
});

const perm = (
  resource: string,
  action: "read" | "write",
  permission?: Permission | string,
  roles?: readonly string[],
): OwnerRoutePolicy => ({
  disposition: "platformPermission",
  resource,
  action,
  scope: "platform",
  ...(permission ? { permission } : {}),
  ...(roles ? { roles } : {}),
});

const school = (
  resource: string,
  action: "read" | "write",
  roles: readonly string[] = SCHOOL_MGMT_ROLES,
): OwnerRoutePolicy => ({
  disposition: "schoolAdmin",
  resource,
  action,
  scope: "school-tenant",
  roles,
});

const district = (
  resource: string,
  action: "read" | "write",
  roles: readonly string[],
  tenantParam?: "districtId" | "tenantId",
  allowCurrentAlias?: boolean,
): OwnerRoutePolicy => ({
  disposition: "districtAdmin",
  resource,
  action,
  scope: "district-tenant",
  roles,
  ...(tenantParam ? { tenantParam } : {}),
  ...(allowCurrentAlias ? { allowCurrentAlias } : {}),
});

const dual = (
  resource: string,
  action: "read" | "write",
  permission: Permission | string,
  customerRoles: readonly string[] = DISTRICT_ORG_ROLES,
): OwnerRoutePolicy => ({
  disposition: "dualAdmin",
  resource,
  action,
  scope: "platform-or-tenant",
  permission,
  customerRoles,
});

const internal = (
  resource: string,
  secretMode: "internal-jobs-secret" | "internal-service-key" | "internal-service-token" | "governance-internal-key",
): OwnerRoutePolicy => ({
  disposition: "internalService",
  resource,
  action: "write",
  scope: "internal-machine",
  secretMode,
});

/**
 * Authoritative per-route owner policy catalog for every active business route
 * in admin-svc (excluding retired aliases, probes, test-only seams, and the
 * standalone workforce/compliance handlers verified directly by function identity).
 */
export const OWNER_ROUTE_POLICIES: Readonly<Record<string, OwnerRoutePolicy>> = Object.freeze({
  // ── Internal machine-to-machine routes (5) ────────────────────────────────
  "POST /__governance/erase": internal("governance.erase", "governance-internal-key"),
  "POST /__governance/export": internal("governance.export", "governance-internal-key"),
  "POST /internal/jobs/:jobName/run-now": internal("jobs.internal-trigger", "internal-jobs-secret"),
  "POST /api/admin-svc/internal/moderation": internal("moderation.ingest", "internal-service-key"),
  // The help center holds INTERNAL_SERVICE_TOKEN, not INTERNAL_SERVICE_KEY, so
  // this route takes the shared service token on either header.
  "POST /api/admin-svc/internal/support/intake": internal("support.intake", "internal-service-token"),

  // ── School-scoped customer-admin routes (23) ──────────────────────────────
  "GET /admin/schools/:schoolId/overview": school("school.overview", "read", SCHOOL_OVERVIEW_ROLES),
  "GET /admin/schools/:schoolId/caseload/:therapistId": school("school.caseload", "read", SCHOOL_OVERVIEW_ROLES),
  "GET /admin/schools/:schoolId/classrooms": school("school.classrooms", "read"),
  "POST /admin/schools/:schoolId/classrooms": school("school.classrooms", "write"),
  "GET /admin/schools/:schoolId/classrooms/:id": school("school.classrooms", "read"),
  "PATCH /admin/schools/:schoolId/classrooms/:id": school("school.classrooms", "write"),
  "DELETE /admin/schools/:schoolId/classrooms/:id": school("school.classrooms", "write"),
  "GET /admin/schools/:schoolId/classrooms/:id/roster": school("school.classroom-roster", "read"),
  "POST /admin/schools/:schoolId/classrooms/:id/roster": school("school.classroom-roster", "write"),
  "POST /admin/schools/:schoolId/consent/:learnerId/resend": school("school.consent", "write", SCHOOL_ACTION_ROLES),
  "POST /admin/schools/:schoolId/iep/:learnerId/escalate": school("school.iep", "write", SCHOOL_ACTION_ROLES),
  "GET /admin/schools/:schoolId/learners/import/template": school("school.learner-import", "read"),
  "POST /admin/schools/:schoolId/learners/import/validate": school("school.learner-import", "write"),
  "POST /admin/schools/:schoolId/learners/import/run": school("school.learner-import", "write"),
  "GET /admin/schools/:schoolId/learners/import/:jobId": school("school.learner-import", "read"),
  "GET /admin/schools/:schoolId/notifications": school("school.notifications", "read"),
  "PUT /admin/schools/:schoolId/notifications": school("school.notifications", "write"),
  "GET /admin/schools/:schoolId/reports": school("school.reports", "read"),
  "POST /admin/schools/:schoolId/reports/:reportId/run": school("school.reports", "write"),
  "GET /admin/schools/:schoolId/roster-discrepancies": school("school.roster-discrepancies", "read"),
  "PATCH /admin/schools/:schoolId/roster-discrepancies/:issueId": school("school.roster-discrepancies", "write"),

  // ── District / org-scoped customer-admin routes (20) ──────────────────────
  "GET /admin/districts/:districtId/overview": district("district.overview", "read", DISTRICT_ORG_ROLES, "districtId"),
  "GET /api/admin-svc/district/:tenantId/adaptive-daily": district(
    "district.adaptive-daily",
    "read",
    DISTRICT_ADAPTIVE_ROLES,
    "tenantId",
    true,
  ),
  "GET /admin/receipts": district("org.receipts", "read", RECEIPT_ROLES),
  "GET /admin/receipts/:operationId": district("org.receipts", "read", RECEIPT_ROLES),
  "POST /admin/receipts/:operationId/retry": district("org.receipts", "write", RECEIPT_ROLES),
  "GET /api/admin-svc/schools/import/template": district("org.school-import", "read", SCHOOL_MGMT_ROLES),
  "POST /api/admin-svc/schools/import/validate": district("org.school-import", "write", SCHOOL_MGMT_ROLES),
  "POST /api/admin-svc/schools/import/run": district("org.school-import", "write", SCHOOL_MGMT_ROLES),
  "GET /api/admin-svc/teachers/import/template": district("org.teacher-import", "read", SCHOOL_MGMT_ROLES),
  "POST /api/admin-svc/teachers/import/validate": district("org.teacher-import", "write", SCHOOL_MGMT_ROLES),
  "POST /api/admin-svc/teachers/import/run": district("org.teacher-import", "write", SCHOOL_MGMT_ROLES),
  "GET /api/admin-svc/scim-tokens": district("org.scim-tokens", "read", DISTRICT_ONLY_ROLES),
  "POST /api/admin-svc/scim-tokens": district("org.scim-tokens", "write", DISTRICT_ONLY_ROLES),
  "POST /api/admin-svc/scim-tokens/:id/rotate": district("org.scim-tokens", "write", DISTRICT_ONLY_ROLES),
  "POST /api/admin-svc/scim-tokens/:id/revoke": district("org.scim-tokens", "write", DISTRICT_ONLY_ROLES),
  "GET /api/admin-svc/scim-unmapped-groups": district("org.scim-groups", "read", DISTRICT_ONLY_ROLES),
  "POST /api/admin-svc/scim-unmapped-groups/:id/resolve": district("org.scim-groups", "write", DISTRICT_ONLY_ROLES),
  "GET /api/admin-svc/scim-activity": district("org.scim-activity", "read", DISTRICT_ONLY_ROLES),
  "GET /api/admin-svc/scim-activity/rows": district("org.scim-activity", "read", DISTRICT_ONLY_ROLES),
  "GET /api/admin-svc/iep/evaluations": district("org.iep-evaluations", "read", DISTRICT_ONLY_ROLES),

  // ── Dual-use (platform or tenant-pinned org admin) audit write route (1) ──
  "POST /api/admin-svc/audit-log/read-events": dual("audit.read-events", "write", Permission.UserRead),

  // ── Platform AuditRead routes (4) ─────────────────────────────────────────
  "GET /api/admin-svc/audit-log": perm("platform.audit-log", "read", Permission.AuditRead),
  "GET /api/admin-svc/audit-log/export.csv": perm("platform.audit-log-export", "read", Permission.AuditRead),
  "GET /api/admin-svc/audit-log/receipts/:operationId": perm("platform.audit-receipt", "read", Permission.AuditRead),
  "GET /api/admin-svc/activity": perm("platform.audit-activity", "read", Permission.AuditRead),

  // ── Platform capability-governed routes ───────────────────────────────────
  "GET /api/admin-svc/api-keys": cap("platform.api-keys", "read", "security.read"),
  "POST /api/admin-svc/api-keys": cap("platform.api-keys", "write", "security.manage"),
  "POST /api/admin-svc/api-keys/:id/rotate": cap("platform.api-keys", "write", "security.manage"),
  "POST /api/admin-svc/api-keys/:id/revoke": cap("platform.api-keys", "write", "security.manage"),
  "GET /api/admin-svc/safety-moderator-grants": cap("platform.safety-moderators", "read", "security.read"),
  "POST /api/admin-svc/safety-moderator-grants": cap("platform.safety-moderators", "write", "security.manage"),
  "POST /api/admin-svc/safety-moderator-grants/:id/revoke": cap("platform.safety-moderators", "write", "security.manage"),
  "GET /api/admin-svc/audit-log/verify": cap("platform.audit-verify", "read", "audit.read"),
  "GET /api/admin-svc/audio/pronunciation": cap("platform.pronunciation", "read", "content.manage"),
  "POST /api/admin-svc/audio/pronunciation": cap("platform.pronunciation", "write", "content.manage"),
  "DELETE /api/admin-svc/audio/pronunciation/:id": cap("platform.pronunciation", "write", "content.manage"),
  "GET /api/admin-svc/baseline/metrics": cap("platform.baseline", "read", "ai.read"),
  "GET /api/admin-svc/baseline/recalibration": cap("platform.baseline", "read", "ai.read"),
  "GET /api/admin-svc/billing/coupons": cap("platform.billing-coupons", "read", "billing.read"),
  "GET /api/admin-svc/billing/coupons/analytics": cap("platform.billing-coupons", "read", "billing.read"),
  "GET /api/admin-svc/billing/coupons/:code": cap("platform.billing-coupons", "read", "billing.read"),
  "GET /api/admin-svc/billing/coupons/:code/redemptions": cap("platform.billing-coupons", "read", "billing.read"),
  "POST /api/admin-svc/billing/coupons": cap("platform.billing-coupons", "write", "billing.manage"),
  "POST /api/admin-svc/billing/coupons/bulk": cap("platform.billing-coupons", "write", "billing.manage"),
  "DELETE /api/admin-svc/billing/coupons/:code": cap("platform.billing-coupons", "write", "billing.manage"),
  "GET /api/admin-svc/compliance/controls": cap("platform.compliance-controls", "read", "compliance.read"),
  "GET /api/admin-svc/compliance/vendor-risk": cap("platform.compliance-vendor-risk", "read", "security.read"),
  "GET /api/admin-svc/compliance/vulnerabilities": cap("platform.compliance-vulns", "read", "security.read"),
  "GET /api/admin-svc/curriculum/jurisdictions": anyCap("platform.curriculum", "read", CONTENT_READ),
  "POST /api/admin-svc/curriculum/jurisdictions": cap("platform.curriculum", "write", "content.manage"),
  "PATCH /api/admin-svc/curriculum/jurisdictions/:id": cap("platform.curriculum", "write", "content.manage"),
  "DELETE /api/admin-svc/curriculum/jurisdictions/:id": cap("platform.curriculum", "write", "content.manage"),
  "POST /api/admin-svc/curriculum/jurisdictions/preview": anyCap("platform.curriculum", "read", CONTENT_READ),
  "GET /api/admin-svc/leads/:leadId/deals": cap("sales.deals", "read", "sales.read"),
  "GET /api/admin-svc/orders": cap("sales.orders", "read", "sales.read"),
  "GET /api/admin-svc/deals/:dealId": cap("sales.deals", "read", "sales.read"),
  "GET /api/admin-svc/sales/price-options": cap("sales.price-options", "read", "sales.read"),
  "POST /api/admin-svc/deals": cap("sales.deals", "write", "sales.quote.create"),
  "POST /api/admin-svc/deals/:dealId/quotes": cap("sales.quotes", "write", "sales.quote.create"),
  "POST /api/admin-svc/quotes/:quoteId/issue": cap("sales.quotes", "write", "sales.quote.issue"),
  "POST /api/admin-svc/quotes/:quoteId/accept": cap("sales.quotes", "write", "sales.order.create"),
  "POST /api/admin-svc/orders/:orderId/authorize": cap("sales.orders", "write", "sales.order.authorize"),
  "POST /api/admin-svc/orders/:orderId/fulfillment": cap("sales.orders", "write", "sales.fulfillment.request"),
  "POST /api/admin-svc/orders/:orderId/fulfillment/retry": cap("sales.orders", "write", "sales.fulfillment.retry"),
  "POST /api/admin-svc/deals/:dealId/close": cap("sales.deals", "write", "sales.deal.close"),
  "POST /api/admin-svc/orders/:orderId/cancel": cap("sales.orders", "write", "sales.order.cancel"),
  "POST /api/admin-svc/orders/:orderId/suspend": cap("sales.orders", "write", "sales.order.suspend"),
  "POST /api/admin-svc/orders/:orderId/resume": cap("sales.orders", "write", "sales.order.suspend"),
  "GET /api/admin-svc/domain-items/summary": anyCap("platform.domain-items", "read", CONTENT_READ),
  "GET /api/admin-svc/domain-items": anyCap("platform.domain-items", "read", CONTENT_READ),
  "POST /api/admin-svc/domain-items": cap("platform.domain-items", "write", "content.manage"),
  "POST /api/admin-svc/domain-items/:id/submit": cap("platform.domain-items", "write", "content.manage"),
  "POST /api/admin-svc/domain-items/:id/approve": cap("platform.domain-items", "write", "content.manage"),
  "POST /api/admin-svc/domain-items/:id/retire": cap("platform.domain-items", "write", "content.manage"),
  "GET /api/admin-svc/domain-items/:id/stats": anyCap("platform.domain-items", "read", CONTENT_READ),
  "GET /api/admin-svc/enterprise-contracts/:contractId/collaboration-limits": cap(
    "platform.collaboration-limits",
    "read",
    "billing.read",
  ),
  "PUT /api/admin-svc/enterprise-contracts/:contractId/collaboration-limits": cap(
    "platform.collaboration-limits",
    "write",
    "billing.manage",
  ),
  "GET /api/admin-svc/jobs": cap("platform.jobs", "read", "jobs.read"),
  "GET /api/admin-svc/jobs/runs.csv": cap("platform.jobs", "read", "jobs.read"),
  "GET /api/admin-svc/jobs/:jobName/runs": cap("platform.jobs", "read", "jobs.read"),
  "GET /api/admin-svc/jobs/:jobName/runs.csv": cap("platform.jobs", "read", "jobs.read"),
  "POST /api/admin-svc/jobs/:jobName/run-now": cap("platform.jobs", "write", "jobs.manage"),
  "GET /api/admin-svc/jobs/run-requests": cap("platform.jobs", "read", "jobs.read"),
  "GET /api/admin-svc/jobs/freshness": cap("platform.jobs", "read", "jobs.read"),
  "DELETE /api/admin-svc/jobs/discovery/:jobName": cap("platform.jobs", "write", "jobs.manage"),
  "GET /api/admin-svc/moderation": cap("platform.moderation", "read", "content.manage"),
  "GET /api/admin-svc/moderation/:id": cap("platform.moderation", "read", "content.manage"),
  "PATCH /api/admin-svc/moderation/:id": cap("platform.moderation", "write", "content.manage"),
  "GET /api/admin-svc/moderation/stats": cap("platform.moderation", "read", "content.manage"),
  "GET /api/admin-svc/platform/content-sufficiency/scopes": anyCap(
    "platform.content-sufficiency",
    "read",
    CONTENT_SUFFICIENCY_READ,
  ),
  "POST /api/admin-svc/platform/content-sufficiency/scopes": cap(
    "platform.content-sufficiency",
    "write",
    "content.manage",
  ),
  "GET /api/admin-svc/platform/content-sufficiency/scopes/:id": anyCap(
    "platform.content-sufficiency",
    "read",
    CONTENT_SUFFICIENCY_READ,
  ),
  "PATCH /api/admin-svc/platform/content-sufficiency/scopes/:id": cap(
    "platform.content-sufficiency",
    "write",
    "content.manage",
  ),
  "GET /api/admin-svc/platform/content-sufficiency/scopes/:id/forecasts": anyCap(
    "platform.content-sufficiency",
    "read",
    CONTENT_SUFFICIENCY_READ,
  ),
  "POST /api/admin-svc/platform/content-sufficiency/scopes/:id/forecasts": cap(
    "platform.content-sufficiency",
    "write",
    "content.manage",
  ),
  "GET /api/admin-svc/platform/content-sufficiency/scopes/:id/forecasts/:forecastId": anyCap(
    "platform.content-sufficiency",
    "read",
    CONTENT_SUFFICIENCY_READ,
  ),
  "GET /api/admin-svc/platform/content-sufficiency/tasks": anyCap(
    "platform.content-sufficiency",
    "read",
    CONTENT_SUFFICIENCY_READ,
  ),
  "POST /api/admin-svc/platform/content-sufficiency/tasks/:id/review": cap(
    "platform.content-sufficiency",
    "write",
    "content.manage",
  ),
  "GET /api/admin-svc/platform/deployments": anyCap("platform.deployments", "read", DEPLOYMENT_READ),
  "POST /api/admin-svc/platform/deployments": cap("platform.deployments", "write", "tenants.manage"),
  "GET /api/admin-svc/platform/deployments/:id": anyCap("platform.deployments", "read", DEPLOYMENT_READ),
  "PATCH /api/admin-svc/platform/deployments/:id": cap("platform.deployments", "write", "tenants.manage"),
  "GET /api/admin-svc/platform/deployments/:id/device-signal": anyCap("platform.deployments", "read", DEPLOYMENT_READ),
  "GET /api/admin-svc/platform/deployments/:id/history": anyCap("platform.deployments", "read", DEPLOYMENT_READ),
  "POST /api/admin-svc/platform/deployments/:id/milestones/:key/attest": cap(
    "platform.deployments",
    "write",
    "tenants.manage",
  ),
  "POST /api/admin-svc/platform/deployments/:id/milestones/:key/block": cap(
    "platform.deployments",
    "write",
    "tenants.manage",
  ),
  "POST /api/admin-svc/platform/deployments/:id/milestones/:key/unblock": cap(
    "platform.deployments",
    "write",
    "tenants.manage",
  ),
  "POST /api/admin-svc/platform/deployments/:id/refresh-signals": cap("platform.deployments", "write", "tenants.manage"),
  "POST /api/admin-svc/platform/deployments/:id/reviews": cap("platform.deployments", "write", "tenants.manage"),
  "POST /api/admin-svc/platform/deployments/:id/reviews/preview": cap("platform.deployments", "write", "tenants.manage"),
  "POST /api/admin-svc/platform/deployments/:id/tasks": cap("platform.deployments", "write", "tenants.manage"),
  "PATCH /api/admin-svc/platform/deployments/:id/tasks/:taskId": cap("platform.deployments", "write", "tenants.manage"),
  "GET /api/admin-svc/security/controls": cap("platform.security.controls", "read", "security.read"),
  "GET /api/admin-svc/security/controls/:id": cap("platform.security.controls", "read", "security.read"),
  "POST /api/admin-svc/security/controls": cap("platform.security.controls", "write", "security.manage"),
  "PATCH /api/admin-svc/security/controls/:id": cap("platform.security.controls", "write", "security.manage"),
  "GET /api/admin-svc/security/incidents": cap("platform.security.incidents", "read", "security.read"),
  "GET /api/admin-svc/security/incidents/summary": cap("platform.security.incidents", "read", "security.read"),
  "POST /api/admin-svc/security/incidents": cap("platform.security.incidents", "write", "security.manage"),
  "PATCH /api/admin-svc/security/incidents/:id": cap("platform.security.incidents", "write", "security.manage"),
  "GET /api/admin-svc/security/risks": cap("platform.security.risks", "read", "security.read"),
  "POST /api/admin-svc/security/risks": cap("platform.security.risks", "write", "security.manage"),
  "PATCH /api/admin-svc/security/risks/:id": cap("platform.security.risks", "write", "security.manage"),
  "GET /api/admin-svc/security/vendors": cap("platform.security.vendors", "read", "security.read"),
  "POST /api/admin-svc/security/vendors": cap("platform.security.vendors", "write", "security.manage"),
  "PATCH /api/admin-svc/security/vendors/:id": cap("platform.security.vendors", "write", "security.manage"),
  "GET /api/admin-svc/security/vulnerabilities": cap("platform.security.vulns", "read", "security.read"),
  "POST /api/admin-svc/security/vulnerabilities": cap("platform.security.vulns", "write", "security.manage"),
  "PATCH /api/admin-svc/security/vulnerabilities/:id": cap("platform.security.vulns", "write", "security.manage"),
  "GET /api/admin-svc/settings/emails": cap("platform.settings.emails", "read", "platform.read"),
  "GET /api/admin-svc/settings/emails/daily": cap("platform.settings.emails", "read", "platform.read"),
  "POST /api/admin-svc/settings/emails/:id/retry": cap("platform.settings.emails", "write", "settings.manage"),
  "GET /api/admin-svc/settings/webhooks": cap("platform.settings.webhooks", "read", "platform.read"),
  "POST /api/admin-svc/settings/webhooks": cap("platform.settings.webhooks", "write", "settings.manage"),
  "PATCH /api/admin-svc/settings/webhooks/:id": cap("platform.settings.webhooks", "write", "settings.manage"),
  "GET /api/admin-svc/settings/platform": cap("platform.settings", "read", "platform.read"),
  "POST /api/admin-svc/standards": cap("platform.standards", "write", "content.manage"),
  "POST /api/admin-svc/settings/audit-logging": cap("platform.settings", "write", "security.manage"),
  "POST /api/admin-svc/settings/admin-mfa-required": cap("platform.settings", "write", "security.manage"),
  "POST /api/admin-svc/settings/scheduled-exports": cap("platform.settings", "write", "compliance.manage"),
  "POST /api/admin-svc/invites": cap("platform.invites", "write", "users.manage"),
  "POST /api/admin-svc/lessons/:lessonId/steps": cap("platform.lesson-steps", "write", "content.manage"),
  "GET /api/admin-svc/services": cap("platform.services", "read", "platform.read"),
  "GET /api/admin-svc/support/tickets": cap("platform.support", "read", "support.read"),
  "GET /api/admin-svc/support/tickets/summary": cap("platform.support", "read", "support.read"),
  "POST /api/admin-svc/support/tickets": cap("platform.support", "write", "support.manage"),
  "GET /api/admin-svc/support/tickets/:id": cap("platform.support", "read", "support.read"),
  "PATCH /api/admin-svc/support/tickets/:id": cap("platform.support", "write", "support.manage"),
  "POST /api/admin-svc/support/tickets/:id/comments": cap("platform.support", "write", "support.manage"),
  "POST /api/admin-svc/support/tickets/:id/replies": cap("platform.support", "write", "support.manage"),
  "POST /api/admin-svc/support/tickets/:id/actions/resend-invite": cap("platform.support", "write", "support.manage"),
  "POST /api/admin-svc/support/tickets/:id/actions/recover-signin": cap("platform.support", "write", "support.manage"),
  "POST /api/admin-svc/support/tickets/:id/actions/reset-mfa": cap("platform.support", "write", "support.manage"),
  "POST /api/admin-svc/support/tickets/:id/handoffs": cap("platform.support", "write", "support.manage"),
  "GET /api/admin-svc/support/handoffs": anyCap("platform.support", "read", [
    "support.read",
    "billing.read",
    "security.read",
    "platform.read",
    "content.read",
    "content.manage",
  ]),
  "PATCH /api/admin-svc/support/handoffs/:handoffId": anyCap("platform.support", "write", [
    "billing.manage",
    "billing.read",
    "security.read",
    "platform.read",
    "content.manage",
  ]),
  "GET /api/admin-svc/support/lookup": cap("platform.support", "read", "support.read"),
  "GET /api/admin-svc/support/cases/:caseId/learner-context": cap("platform.support", "read", "support.read"),
  "POST /api/admin-svc/support/cases/:caseId/support-view/request": cap("platform.support", "write", "impersonation.start"),
  "GET /api/admin/content-cms/packs": anyCap("platform.content-cms", "read", CONTENT_READ),
  "GET /api/admin/content-cms/packs/:id": anyCap("platform.content-cms", "read", CONTENT_READ),
  "POST /api/admin/content-cms/packs/validate": cap("platform.content-cms", "write", "content.manage"),
  "POST /api/admin/content-cms/packs": cap("platform.content-cms", "write", "content.manage"),
  "POST /api/admin/content-cms/packs/:id/publish": cap("platform.content-cms", "write", "content.publish"),
  "GET /api/admin/content-cms/packs/:id/workflow": anyCap("platform.content-workflow", "read", CONTENT_READ),
  "POST /api/admin/content-cms/packs/:id/tasks": cap("platform.content-workflow", "write", "content.author"),
  "POST /api/admin/content-cms/packs/:id/reviews": cap("platform.content-workflow", "write", "content.review"),
  "POST /api/admin/content-cms/packs/:id/publications": cap("platform.content-workflow", "write", "content.publish"),
  "POST /api/admin/content-cms/packs/:id/withdrawals": cap("platform.content-workflow", "write", "content.withdraw"),

  // ── Platform permission / operator-role governed routes ───────────────────
  "GET /api/admin-svc/stats": perm("platform.stats", "read", Permission.PlatformRead),
  "GET /api/admin-svc/platform/usage-trends": perm("platform.usage-trends", "read", Permission.PlatformRead),
  "GET /api/admin-svc/platform/system-health": perm("platform.system-health", "read", Permission.PlatformRead),
  "GET /api/admin-svc/platform/ai-activity": perm("platform.ai-activity", "read", Permission.AiRead),
  "GET /api/admin-svc/platform/ai-costs": perm("platform.ai-costs", "read", Permission.AiRead),
  "GET /api/admin-svc/users": perm("platform.users", "read", Permission.UserRead),
  "GET /api/admin-svc/users/:id": perm("platform.users", "read", Permission.UserRead),
  "GET /api/admin-svc/notifications": perm("platform.notifications", "read"),
  "GET /api/admin-svc/notifications/unread-count": perm("platform.notifications", "read"),
  "POST /api/admin-svc/notifications/:id/read": perm("platform.notifications", "write"),
  "POST /api/admin-svc/notifications/:id/unread": perm("platform.notifications", "write"),
  "POST /api/admin-svc/notifications/read-all": perm("platform.notifications", "write"),
  "DELETE /api/admin-svc/notifications/:id": perm("platform.notifications", "write"),
  "GET /api/admin-svc/me/notification-prefs": perm("platform.notification-prefs", "read"),
  "PUT /api/admin-svc/me/notification-prefs": perm("platform.notification-prefs", "write"),
  "GET /api/admin-svc/integrations": perm("platform.integrations", "read"),
  "GET /api/admin-svc/tenants": perm("platform.tenants", "read", Permission.TenantRead),
  "GET /api/admin-svc/tenants/:id": perm("platform.tenants", "read", Permission.TenantRead),
  "POST /api/admin-svc/tenants/:id/suspend": perm("platform.tenants", "write", Permission.TenantWrite),
  "POST /api/admin-svc/tenants/:id/reactivate": perm("platform.tenants", "write", Permission.TenantWrite),
  "PATCH /api/admin-svc/tenants/:id": perm("platform.tenants", "write", Permission.TenantWrite),
  "GET /api/admin-svc/seats": perm("platform.seats", "read", Permission.TenantRead),
  "PATCH /api/admin-svc/tenants/:id/seat-limit": perm("platform.seats", "write", Permission.TenantWrite),
  "GET /api/admin-svc/billing/accounts": perm("platform.billing-accounts", "read", Permission.BillingRead),
  "GET /api/admin-svc/billing/trials/conversion": perm("platform.billing-trials", "read", Permission.BillingRead),
  "POST /api/admin-svc/ai/playground": perm("platform.ai-playground", "write"),
  "GET /api/admin-svc/compliance/evidence": perm("platform.compliance-evidence", "read", Permission.ComplianceManage),
  "GET /api/admin-svc/compliance/evidence/:date": perm("platform.compliance-evidence", "read", Permission.ComplianceManage),
  "POST /api/admin-svc/compliance/evidence/run": perm("platform.compliance-evidence", "write", Permission.ComplianceManage),
  "GET /api/admin-svc/focus-ops/summary": perm("platform.focus-ops", "read", Permission.PlatformRead),
  "GET /api/admin-svc/focus-ops/sessions": perm("platform.focus-ops", "read", Permission.PlatformRead),
  "GET /api/admin-svc/focus-ops/devices": perm("platform.focus-ops", "read", Permission.PlatformRead),
  "GET /api/admin-svc/focus-ops/releases": perm("platform.focus-ops", "read", Permission.PlatformRead),
  "GET /api/admin-svc/focus-ops/entitlements": perm("platform.focus-ops", "read", Permission.PlatformRead),
  "POST /api/admin-svc/focus-ops/release": perm("platform.focus-ops", "write", Permission.DeviceManage),
  "POST /api/admin-svc/focus-ops/quarantine": perm("platform.focus-ops", "write", Permission.DeviceManage),
  "POST /api/admin-svc/leads": perm("platform.leads", "write", undefined, LEAD_ROLES),
  "GET /api/admin-svc/leads": perm("platform.leads", "read", undefined, LEAD_ROLES),
  "GET /api/admin-svc/leads/totals": perm("platform.leads", "read", undefined, LEAD_ROLES),
  "GET /api/admin-svc/leads/export.csv": perm("platform.leads", "read", undefined, LEAD_ROLES),
  "GET /api/admin-svc/leads/handoff/summary": perm("platform.leads", "read", undefined, LEAD_ROLES),
  "GET /api/admin-svc/leads/:id": perm("platform.leads", "read", undefined, LEAD_ROLES),
  "PATCH /api/admin-svc/leads/:id/owner": perm("platform.leads", "write", undefined, LEAD_ROLES),
  "POST /api/admin-svc/leads/:id/handoff/retry": perm("platform.leads", "write", undefined, LEAD_ROLES),
  "PATCH /api/admin-svc/leads/:id/status": perm("platform.leads", "write", undefined, LEAD_ROLES),
  "POST /api/admin-svc/newsletter": perm("platform.newsletter", "write", undefined, LEAD_ROLES),
  "GET /api/admin-svc/pad-waitlist": perm("platform.pad-waitlist", "read", Permission.BillingRead),
  "POST /api/admin-svc/pad-waitlist/reservations/:id/refund": perm("platform.pad-waitlist", "write", Permission.BillingManage),
  "POST /api/admin-svc/pad-waitlist/reservations/:id/reconcile": perm("platform.pad-waitlist", "write", Permission.BillingManage),
  "GET /api/admin-svc/platform/learning-evidence": perm("platform.learning-evidence", "read", Permission.AuditRead),
  "GET /api/admin-svc/platform/receipts/:operationId": perm("platform.receipts", "read", Permission.AuditRead),
  "GET /api/admin-svc/deployments/:districtId/readiness": perm("platform.deployment-readiness", "read", undefined, READINESS_ROLES),
  "GET /api/admin-svc/iep/profiles": perm("platform.iep-profiles", "read", undefined, PLATFORM_ADMIN_ONLY),
  "GET /api/admin-svc/search": perm("platform.search", "read", undefined, PLATFORM_ADMIN_ONLY),
  "GET /api/admin/brain/master": perm("platform.brain", "read", undefined, PLATFORM_ADMIN_ONLY),
  "GET /api/admin/brain/clones": perm("platform.brain", "read", undefined, PLATFORM_ADMIN_ONLY),
  "GET /api/admin/brain/pipeline": perm("platform.brain", "read", undefined, PLATFORM_ADMIN_ONLY),
});

interface VerifiedJwt {
  sub?: string;
  role?: string;
  tenantId?: string;
  email?: string;
  permissions?: readonly string[];
  imp?: boolean;
  impersonatedBy?: string;
}

function policyFor(req: FastifyRequest): OwnerRoutePolicy | null {
  const method = req.method === "HEAD" ? "GET" : req.method;
  const template = req.routeOptions?.url;
  if (!template) return null;
  const key = `${method} ${template}`;
  return Object.hasOwn(OWNER_ROUTE_POLICIES, key) ? OWNER_ROUTE_POLICIES[key] : null;
}

function digestSha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

function secretMatchesSha256(presented: unknown, expected: string): boolean {
  if (typeof presented !== "string" || presented.length === 0) return false;
  return timingSafeEqual(digestSha256(presented), digestSha256(expected));
}

/**
 * A typed refusal the owner policy answered. The policy runs ahead of the
 * route's own guard, so a route that exports its own denial series (the
 * district overview's `district_overview_authz_denials_total`, the school
 * scope's `admin_school_scope_denials_total`) never sees these refusals
 * unless it listens here. Machine codes only: never ids or claims.
 */
export interface OwnerPolicyDenial {
  disposition: OwnerPolicyDisposition;
  resource: string;
  /** Machine code of the refusal ("missing_bearer_token", "role_forbidden", ...). */
  code: string;
  /** Role claim of a verified token; "unknown" before the token verified. */
  role: string;
}

const denialListeners = new Set<(denial: OwnerPolicyDenial) => void>();

/** Observe owner-policy refusals (metrics only). Returns the unsubscribe. */
export function onOwnerPolicyDenial(listener: (denial: OwnerPolicyDenial) => void): () => void {
  denialListeners.add(listener);
  return () => {
    denialListeners.delete(listener);
  };
}

function notifyDenial(policy: OwnerRoutePolicy, code: string, role: string | undefined): void {
  const denial: OwnerPolicyDenial = {
    disposition: policy.disposition,
    resource: policy.resource,
    code,
    role: role ?? "unknown",
  };
  for (const listener of denialListeners) {
    try {
      listener(denial);
    } catch {
      // An observer never changes the refusal.
    }
  }
}

async function decodeBearer(
  req: FastifyRequest,
  reply: FastifyReply,
  policy: OwnerRoutePolicy,
): Promise<VerifiedJwt | null> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    notifyDenial(policy, "missing_bearer_token", undefined);
    reply.code(401).send({ error: "missing_bearer_token", code: "missing_bearer_token" });
    return null;
  }
  try {
    const payload = (await verifyJWT(auth.slice("Bearer ".length).trim())) as VerifiedJwt;
    if (!payload?.sub || !payload?.role) {
      notifyDenial(policy, "invalid_token", undefined);
      reply.code(401).send({ error: "invalid_token", code: "invalid_token" });
      return null;
    }
    return payload;
  } catch {
    notifyDenial(policy, "invalid_token", undefined);
    reply.code(401).send({ error: "invalid_token", code: "invalid_token" });
    return null;
  }
}

/** Internal machine-to-machine routes (constant-time shared secret). */
export async function requireInternalServicePolicy(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const policy = policyFor(req);
  if (!policy || policy.disposition !== "internalService") {
    reply.code(403).send({ error: "route_policy_unregistered" });
    return;
  }
  if (policy.secretMode === "internal-jobs-secret") {
    const expected = process.env.AIVO_INTERNAL_SECRET;
    if (!expected) {
      reply.code(503).send({ error: "internal_secret_unconfigured" });
      return;
    }
    if (!secretMatchesSha256(req.headers["x-aivo-internal-secret"], expected)) {
      reply.code(401).send({ error: "internal_secret_required" });
    }
    return;
  }
  if (policy.secretMode === "internal-service-token") {
    // What a sender built on the shared service token presents: either
    // header, matched against every configured internal service secret.
    const key = req.headers["x-internal-key"];
    const token = req.headers["x-service-token"];
    const offered = (typeof key === "string" && key) || (typeof token === "string" && token) || "";
    if (!offered || !matchesInternalServiceToken(offered)) {
      reply.code(401).send({ error: "internal_auth_required", code: "internal_auth_required" });
    }
    return;
  }
  const expected = internalSenderSecret("INTERNAL_SERVICE_KEY");
  const presented = req.headers["x-internal-key"];
  if (policy.secretMode === "governance-internal-key") {
    if (!expected) {
      if (process.env.NODE_ENV === "production") {
        reply.code(401).send({ error: "internal key required" });
      }
      return;
    }
    if (!matchesLegacyInternalSecret(presented, expected)) {
      reply.code(401).send({ error: "internal key required" });
    }
    return;
  }
  if (!matchesLegacyInternalSecret(presented, expected)) {
    reply.code(401).send({ error: "Unauthorized" });
  }
}

/** School-scoped customer-admin routes (/admin/schools/:schoolId/*). */
export async function requireSchoolAdminPolicy(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const policy = policyFor(req);
  if (!policy || policy.disposition !== "schoolAdmin") {
    reply.code(403).send({ error: "route_policy_unregistered" });
    return;
  }
  const payload = await decodeBearer(req, reply, policy);
  if (!payload) return;
  if (isPlatformRole(payload.role!) || !policy.roles.includes(payload.role!)) {
    notifyDenial(policy, "role_forbidden", payload.role);
    reply.code(403).send({ error: "forbidden", code: "role_forbidden", required_roles: [...policy.roles] });
    return;
  }
  const schoolId = (req.params as { schoolId?: string } | undefined)?.schoolId;
  if (!schoolId) {
    notifyDenial(policy, "school_not_selected", payload.role);
    reply.code(400).send({ error: "school_not_selected", code: "school_not_selected" });
    return;
  }
  if (!payload.tenantId) {
    notifyDenial(policy, "tenant_claim_required", payload.role);
    reply.code(403).send({ error: "tenant_claim_required", code: "tenant_claim_required" });
    return;
  }
  (req as FastifyRequest & { user?: VerifiedJwt }).user = payload;
}

/** District / org-scoped customer-admin routes. */
export async function requireDistrictAdminPolicy(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const policy = policyFor(req);
  if (!policy || policy.disposition !== "districtAdmin") {
    reply.code(403).send({ error: "route_policy_unregistered" });
    return;
  }
  const payload = await decodeBearer(req, reply, policy);
  if (!payload) return;
  if (isPlatformRole(payload.role!) || !policy.roles.includes(payload.role!)) {
    notifyDenial(policy, "role_forbidden", payload.role);
    reply.code(403).send({ error: "forbidden", required_roles: [...policy.roles] });
    return;
  }
  if (!payload.tenantId) {
    notifyDenial(policy, "tenant_claim_required", payload.role);
    reply.code(403).send({ error: "tenant_claim_required", code: "tenant_claim_required" });
    return;
  }
  if (policy.tenantParam) {
    const requested = (req.params as Record<string, string | undefined> | undefined)?.[policy.tenantParam];
    const effective = policy.allowCurrentAlias && requested === "current" ? payload.tenantId : requested;
    if (!effective || effective !== payload.tenantId) {
      notifyDenial(policy, "forbidden_cross_tenant", payload.role);
      reply.code(403).send({ error: "forbidden_cross_tenant" });
      return;
    }
  }
  (req as FastifyRequest & { user?: VerifiedJwt }).user = payload;
}

/** Platform control-plane routes authorized by canonical PlatformCapability. */
export async function requirePlatformCapabilityPolicy(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const policy = policyFor(req);
  if (!policy || policy.disposition !== "platformCapability") {
    reply.code(403).send({ error: "route_policy_unregistered" });
    return;
  }
  if (policy.anyOf) {
    await requireAnyCapability(req, reply, policy.anyOf);
    return;
  }
  if (policy.capability) {
    await requireCapability(req, reply, policy.capability);
    return;
  }
  reply.code(403).send({ error: "route_policy_misconfigured" });
}

/** Platform control-plane routes authorized by canonical Permission or explicit platform role allowlist. */
export async function requirePlatformPermissionPolicy(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const policy = policyFor(req);
  if (!policy || policy.disposition !== "platformPermission") {
    reply.code(403).send({ error: "route_policy_unregistered" });
    return;
  }
  const payload = await decodeBearer(req, reply, policy);
  if (!payload) return;
  if (payload.imp === true || payload.impersonatedBy || !isPlatformRole(payload.role!)) {
    reply.code(403).send({ error: "forbidden", code: "platform.forbidden" });
    return;
  }
  if (policy.roles && !policy.roles.includes(payload.role!)) {
    reply.code(403).send({ error: "forbidden", code: "platform.forbidden", required_roles: [...policy.roles] });
    return;
  }
  if (policy.permission) {
    const explicit = Array.isArray(payload.permissions) ? payload.permissions : null;
    if (!hasEffectivePermission(payload.role!, explicit, policy.permission)) {
      reply.code(403).send({
        error: "forbidden",
        code: "permission_required",
        required_permission: policy.permission,
      });
      return;
    }
  }
  (req as FastifyRequest & { user?: VerifiedJwt }).user = payload;
}

/** Legitimately dual-use routes (platform audit/read or tenant-pinned district admin). */
export async function requireDualAdminPolicy(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const policy = policyFor(req);
  if (!policy || policy.disposition !== "dualAdmin") {
    reply.code(403).send({ error: "route_policy_unregistered" });
    return;
  }
  const payload = await decodeBearer(req, reply, policy);
  if (!payload) return;
  const explicit = Array.isArray(payload.permissions) ? payload.permissions : null;
  if (!hasEffectivePermission(payload.role!, explicit, policy.permission)) {
    reply.code(403).send({
      error: "forbidden",
      code: "permission_required",
      required_permission: policy.permission,
    });
    return;
  }
  if (isPlatformRole(payload.role!)) {
    if (payload.imp === true || payload.impersonatedBy) {
      reply.code(403).send({ error: "forbidden", code: "impersonation_not_permitted" });
      return;
    }
    (req as FastifyRequest & { user?: VerifiedJwt }).user = payload;
    return;
  }
  if (!policy.customerRoles.includes(payload.role!) || !payload.tenantId) {
    reply.code(403).send({ error: "forbidden", code: "tenant_scope_required" });
    return;
  }
  const queryTenant = (req.query as { tenantId?: string } | undefined)?.tenantId;
  if (queryTenant && queryTenant !== payload.tenantId) {
    reply.code(403).send({ error: "forbidden_cross_tenant" });
    return;
  }
  (req as FastifyRequest & { user?: VerifiedJwt }).user = payload;
}

export const OWNER_POLICY_GUARDS = Object.freeze({
  internalService: requireInternalServicePolicy,
  schoolAdmin: requireSchoolAdminPolicy,
  districtAdmin: requireDistrictAdminPolicy,
  platformCapability: requirePlatformCapabilityPolicy,
  platformPermission: requirePlatformPermissionPolicy,
  dualAdmin: requireDualAdminPolicy,
});

export function verifyOwnerPolicyCatalog(expected: Readonly<Record<string, string>>): string[] {
  const errors: string[] = [];
  const managed = new Set<string>(Object.keys(OWNER_POLICY_GUARDS));
  for (const [routeKey, disposition] of Object.entries(expected)) {
    if (!managed.has(disposition)) continue;
    const entry = Object.hasOwn(OWNER_ROUTE_POLICIES, routeKey) ? OWNER_ROUTE_POLICIES[routeKey] : undefined;
    if (!entry) {
      errors.push(`Missing OWNER_ROUTE_POLICIES entry: ${routeKey} (${disposition})`);
    } else if (entry.disposition !== disposition) {
      errors.push(`Mismatched OWNER_ROUTE_POLICIES disposition: ${routeKey} (${entry.disposition} !== ${disposition})`);
    }
  }
  for (const routeKey of Object.keys(OWNER_ROUTE_POLICIES)) {
    if (!Object.hasOwn(expected, routeKey)) {
      errors.push(`Orphan OWNER_ROUTE_POLICIES entry not in adminRouteReview: ${routeKey}`);
    }
  }
  return errors;
}
