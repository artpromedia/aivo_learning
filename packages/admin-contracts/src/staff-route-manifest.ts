/**
 * Published workforce facade contracts. These exact method/template declarations do not
 * mount handlers or grant authority. Each owner must validate the specified gate, current
 * authority, object scope, purpose, projection, audit and command-specific prerequisites.
 * Registered templates use {parameter} notation; never look up a client URL to grant access.
 */
export type StaffRouteGate = "capability" | "target-bound-capability" | "workforce-session"
  | "authorize-each-result" | "start-workforce-auth" | "exchange-single-use-challenge"
  | "verified-invited-identity" | "own-request-or-authorized-review" | "underlying-command-authority"
  | "support-session-and-case";

export interface DeclaredStaffRoute {
  readonly id: string;
  readonly owner: string;
  readonly method: "GET" | "POST" | "PATCH" | "DELETE";
  readonly template: string;
  readonly gate: StaffRouteGate;
  /**
   * For a target-bound capability the owner chooses the unique permission for the stored
   * workflow/domain or selected dataset. Never use "any listed permission" as a gate.
   * Empty means the named gate needs its own resolver, including verified authentication.
   */
  readonly capabilities: readonly string[];
}

function declareRoute(id: string, owner: string, method: DeclaredStaffRoute["method"],
  template: string, gate: StaffRouteGate, ...capabilities: string[]): DeclaredStaffRoute {
  return Object.freeze({ id, owner, method, template, gate, capabilities: Object.freeze(capabilities) });
}

export const DECLARED_STAFF_ROUTES: readonly DeclaredStaffRoute[] = Object.freeze([
  declareRoute("API001", "admin-svc + identity-svc", "GET", "/api/staff/v1/me", "workforce-session"),
  declareRoute("API002", "admin-svc", "POST", "/api/staff/v1/me/active-role", "workforce-session"),
  declareRoute("API003", "admin-svc", "GET", "/api/staff/v1/search", "authorize-each-result"),
  declareRoute("API004", "admin-svc", "POST", "/api/staff/v1/me/saved-views", "capability", "savedViews.create"),
  declareRoute("API005", "admin-svc", "GET", "/api/staff/v1/me/saved-views", "capability", "savedViews.view"),
  declareRoute("API006", "admin-svc", "DELETE", "/api/staff/v1/me/saved-views/{viewId}", "capability", "savedViews.delete"),
  declareRoute("API007", "identity-svc", "POST", "/api/staff/v1/auth/start", "start-workforce-auth"),
  declareRoute("API008", "identity-svc", "POST", "/api/staff/v1/auth/exchange", "exchange-single-use-challenge"),
  declareRoute("API009", "identity-svc", "POST", "/api/staff/v1/auth/step-up", "workforce-session"),
  declareRoute("API010", "identity-svc", "POST", "/api/staff/v1/auth/end", "capability", "sessions.delete"),
  declareRoute("API011", "identity-svc", "GET", "/api/staff/v1/staff", "capability", "staff.view"),
  declareRoute("API012", "identity-svc", "POST", "/api/staff/v1/staff/invitations", "capability", "staff.create"),
  declareRoute("API013", "identity-svc", "POST", "/api/staff/v1/staff/invitations/accept", "verified-invited-identity"),
  declareRoute("API014", "identity-svc", "GET", "/api/staff/v1/access/requests", "capability", "accessRequests.view"),
  declareRoute("API015", "identity-svc", "POST", "/api/staff/v1/access/requests", "capability", "accessRequests.create"),
  declareRoute("API016", "identity-svc", "GET", "/api/staff/v1/staff/{staffId}/assignments", "capability", "assignments.view"),
  declareRoute("API017", "identity-svc", "POST", "/api/staff/v1/staff/{staffId}/assignments", "capability", "assignments.create"),
  declareRoute("API018", "identity-svc", "PATCH", "/api/staff/v1/staff/{staffId}/assignments/{assignmentId}", "capability", "assignments.edit"),
  declareRoute("API019", "identity-svc", "DELETE", "/api/staff/v1/staff/{staffId}/assignments/{assignmentId}", "capability", "assignments.delete"),
  declareRoute("API020", "identity-svc", "POST", "/api/staff/v1/staff/{staffId}/offboarding", "capability", "assignments.delete"),
  declareRoute("API021", "identity-svc + action owner", "GET", "/api/staff/v1/approvals", "own-request-or-authorized-review"),
  declareRoute("API022", "identity-svc + action owner", "POST", "/api/staff/v1/approvals/{actionId}/decision", "target-bound-capability", "assignments.approve", "roles.approve", "refunds.approve", "settings.approve", "featureFlags.approve", "integrations.approve", "retention.approve", "modelOversight.approve", "content.approve", "announcements.approve", "consentContacts.approve", "privacyCases.approve", "deletionRequests.approve"),
  declareRoute("API023", "identity-svc", "POST", "/api/staff/v1/emergency-access", "capability", "emergency.create"),
  declareRoute("API024", "identity-svc", "POST", "/api/staff/v1/emergency-access/{requestId}/decision", "capability", "emergency.approve"),
  declareRoute("API025", "identity-svc", "DELETE", "/api/staff/v1/emergency-access/{grantId}", "capability", "emergency.delete"),
  declareRoute("API026", "audit-svc", "GET", "/api/staff/v1/audit/events", "capability", "auditEvents.view"),
  declareRoute("API027", "audit-svc", "GET", "/api/staff/v1/audit/events/{eventId}", "capability", "auditEvents.view"),
  declareRoute("API028", "audit-svc", "POST", "/api/staff/v1/audit/evidence", "capability", "auditEvents.export"),
  declareRoute("API029", "identity-svc", "GET", "/api/staff/v1/reviews", "capability", "reviews.view"),
  declareRoute("API030", "identity-svc", "POST", "/api/staff/v1/reviews", "capability", "reviews.create"),
  declareRoute("API031", "identity-svc", "PATCH", "/api/staff/v1/reviews/{campaignId}/items/{itemId}", "capability", "reviews.edit"),
  declareRoute("API032", "audit-svc", "POST", "/api/staff/v1/reviews/{campaignId}/evidence", "capability", "reviews.export"),
  declareRoute("API033", "admin-svc", "GET", "/api/staff/v1/support/cases", "capability", "supportCases.view"),
  declareRoute("API034", "admin-svc", "GET", "/api/staff/v1/support/cases/{caseId}", "capability", "supportCases.view"),
  declareRoute("API035", "admin-svc", "PATCH", "/api/staff/v1/support/cases/{caseId}", "capability", "supportCases.edit"),
  declareRoute("API036", "identity-svc + admin-svc", "POST", "/api/staff/v1/support/cases/{caseId}/invite-resends", "capability", "invites.edit"),
  declareRoute("API037", "identity-svc + admin-svc", "POST", "/api/staff/v1/support/cases/{caseId}/recovery", "capability", "authRecovery.create"),
  declareRoute("API038", "identity-svc", "POST", "/api/staff/v1/support/cases/{caseId}/view-sessions", "capability", "viewAs.create"),
  declareRoute("API039", "identity-svc", "DELETE", "/api/staff/v1/support/view-sessions/{sessionId}", "capability", "viewAs.delete"),
  declareRoute("API040", "admin-svc + identity-svc + billing-svc", "GET", "/api/staff/v1/commercial/districts", "capability", "contracts.view"),
  declareRoute("API041", "admin-svc", "POST", "/api/staff/v1/commercial/trials", "capability", "trials.create"),
  declareRoute("API042", "admin-svc", "POST", "/api/staff/v1/commercial/orders/{orderId}/handoff", "capability", "handoffs.create"),
  declareRoute("API043", "admin-svc", "GET", "/api/staff/v1/commercial/orders/{orderId}/handoff", "capability", "handoffs.view"),
  declareRoute("API044", "billing-svc", "GET", "/api/staff/v1/finance/accounts", "target-bound-capability", "subscriptions.view", "invoices.view", "payments.view", "contracts.view", "licenses.view"),
  declareRoute("API045", "billing-svc", "POST", "/api/staff/v1/finance/refunds", "capability", "refunds.create"),
  declareRoute("API046", "billing-svc", "GET", "/api/staff/v1/finance/refunds/{refundId}", "capability", "refunds.view"),
  declareRoute("API047", "admin-svc + billing-svc", "POST", "/api/staff/v1/finance/contracts/{contractId}/renewal-review", "capability", "contracts.edit"),
  declareRoute("API048", "reports-svc", "GET", "/api/staff/v1/progress", "capability", "progress.view"),
  declareRoute("API049", "reports-svc + admin-svc", "POST", "/api/staff/v1/progress/learner-views", "capability", "learnerEvidence.view"),
  declareRoute("API050", "reports-svc", "GET", "/api/staff/v1/progress/learner-views/{viewId}", "capability", "learnerEvidence.view"),
  declareRoute("API051", "reports-svc", "GET", "/api/staff/v1/reports/released-catalog", "capability", "reports.view"),
  declareRoute("API052", "reports-svc", "POST", "/api/staff/v1/reports/{reportId}/snapshots", "capability", "reports.view"),
  declareRoute("API053", "reports-svc", "GET", "/api/staff/v1/report-runs/{runId}", "capability", "reports.view"),
  declareRoute("API054", "reports-svc", "POST", "/api/staff/v1/exports", "capability", "reports.export"),
  declareRoute("API055", "reports-svc", "GET", "/api/staff/v1/exports/{jobId}", "capability", "reports.export"),
  declareRoute("API056", "reports-svc", "POST", "/api/staff/v1/exports/{jobId}/download", "capability", "reports.export"),
  declareRoute("API057", "reports-svc", "GET", "/api/staff/v1/report-schedules", "capability", "schedules.view"),
  declareRoute("API058", "reports-svc", "POST", "/api/staff/v1/report-schedules", "capability", "schedules.create"),
  declareRoute("API059", "reports-svc", "DELETE", "/api/staff/v1/report-schedules/{scheduleId}", "capability", "schedules.delete"),
  declareRoute("API060", "admin-svc + data-governance-svc + comms-svc", "GET", "/api/staff/v1/adult-audiences", "capability", "consentContacts.view"),
  declareRoute("API061", "admin-svc + data-governance-svc + comms-svc", "POST", "/api/staff/v1/adult-audiences/exports", "capability", "consentContacts.export"),
  declareRoute("API062", "admin-svc + integration-svc", "GET", "/api/staff/v1/operations/health", "capability", "health.view"),
  declareRoute("API063", "admin-svc", "GET", "/api/staff/v1/operations/config", "target-bound-capability", "settings.view", "featureFlags.view", "integrations.view", "retention.view"),
  declareRoute("API064", "admin-svc + domain owner", "POST", "/api/staff/v1/operations/config/changes", "target-bound-capability", "settings.edit", "featureFlags.edit", "integrations.edit", "retention.edit"),
  declareRoute("API065", "admin-svc + model-serving-svc / brain-svc", "GET", "/api/staff/v1/operations/ai", "capability", "modelOversight.view"),
  declareRoute("API066", "admin-svc + model-serving-svc / brain-svc", "POST", "/api/staff/v1/operations/ai/holds", "capability", "modelOversight.edit"),
  declareRoute("API067", "admin-svc + comms-svc", "POST", "/api/staff/v1/operations/announcements", "capability", "announcements.create"),
  declareRoute("API068", "admin-svc + comms-svc", "POST", "/api/staff/v1/operations/announcements/{draftId}/publish", "capability", "announcements.approve"),
  declareRoute("API069", "data-governance-svc", "GET", "/api/staff/v1/privacy/cases", "capability", "privacyCases.view"),
  declareRoute("API070", "data-governance-svc", "POST", "/api/staff/v1/privacy/cases", "capability", "privacyCases.create"),
  declareRoute("API071", "data-governance-svc", "POST", "/api/staff/v1/privacy/cases/{caseId}/preview", "capability", "privacyCases.view"),
  declareRoute("API072", "data-governance-svc", "POST", "/api/staff/v1/privacy/cases/{caseId}/execute", "capability", "privacyCases.approve"),
  declareRoute("API073", "identity-svc + admin-svc", "GET", "/api/staff/v1/migrations/access-comparison", "capability", "staff.view"),
  declareRoute("API074", "identity-svc + action owner", "POST", "/api/staff/v1/approvals", "underlying-command-authority"),
  declareRoute("API075", "admin-svc", "GET", "/api/staff/v1/commercial/trials/{trialId}", "capability", "trials.view"),
  declareRoute("API076", "billing-svc", "POST", "/api/staff/v1/finance/refunds/{refundId}/submit", "capability", "refunds.create"),
  declareRoute("API077", "admin-svc + integration-svc", "POST", "/api/staff/v1/operations/incidents", "capability", "health.edit"),
  declareRoute("API078", "data-governance-svc", "PATCH", "/api/staff/v1/privacy/cases/{caseId}", "capability", "privacyCases.edit"),
  declareRoute("API079", "data-governance-svc", "GET", "/api/staff/v1/privacy/cases/{caseId}/receipt", "capability", "privacyCases.view"),
  declareRoute("API080", "identity-svc + admin-svc", "GET", "/api/staff/v1/support/view-sessions/{sessionId}/projection", "support-session-and-case", "viewAs.view"),
  declareRoute("API081", "identity-svc", "GET", "/api/staff/v1/roles", "capability", "roles.view"),
  declareRoute("API082", "identity-svc", "POST", "/api/staff/v1/roles", "capability", "roles.create"),
  declareRoute("API083", "identity-svc", "PATCH", "/api/staff/v1/roles/{roleId}", "capability", "roles.edit"),
  declareRoute("API084", "identity-svc", "POST", "/api/staff/v1/roles/{roleId}/versions/{version}/activate", "capability", "roles.approve"),
  declareRoute("API085", "identity-svc", "GET", "/api/staff/v1/auth/sessions", "capability", "sessions.view"),
  declareRoute("API086", "identity-svc", "DELETE", "/api/staff/v1/auth/sessions/{sessionRef}", "capability", "sessions.delete"),
  declareRoute("API087", "identity-svc", "PATCH", "/api/staff/v1/access/requests/{requestId}", "capability", "accessRequests.edit"),
  declareRoute("API088", "reports-svc", "PATCH", "/api/staff/v1/report-schedules/{scheduleId}", "capability", "schedules.edit"),
  declareRoute("API089", "admin-svc content workflow", "GET", "/api/staff/v1/operations/content-releases", "capability", "content.view"),
  declareRoute("API090", "admin-svc content workflow", "POST", "/api/staff/v1/operations/content-releases/{releaseId}/decision", "capability", "content.approve"),
  declareRoute("API091", "data-governance-svc", "POST", "/api/staff/v1/adult-audiences/exports/prepare", "capability", "consentContacts.export"),
  declareRoute("API092", "identity-svc", "POST", "/api/staff/v1/auth/action-verification", "workforce-session"),
  declareRoute("API093", "identity-svc", "POST", "/api/staff/v1/auth/action-verification/finish", "workforce-session"),
  declareRoute("API094","admin-svc","GET","/api/staff/v1/operations/connectors","capability","integrations.view"),
  declareRoute("API095","admin-svc","POST","/api/staff/v1/operations/connectors/changes","capability","integrations.edit"),
  declareRoute("API096","billing-svc","GET","/api/staff/v1/finance/spend","capability","payments.view"),
  declareRoute("API097","billing-svc","GET","/api/staff/v1/finance/refunds/by-approval/{approvalId}","capability","refunds.view"),
  // Support view session, before it starts: the cases about a user (only those the support
  // assignment names), and the subject's (or a minor's guardian's) consent request and status.
  declareRoute("API098", "identity-svc", "GET", "/api/staff/v1/support/users/{userId}/cases", "capability", "supportCases.view"),
  declareRoute("API099", "identity-svc", "POST", "/api/staff/v1/support/cases/{caseId}/consent-requests", "capability", "viewAs.create"),
  declareRoute("API100", "identity-svc", "GET", "/api/staff/v1/support/cases/{caseId}/consent-requests", "capability", "viewAs.view"),
  declareRoute("API101", "identity-svc", "GET", "/api/staff/v1/support/consent-requests/{requestId}", "capability", "viewAs.view"),
  declareRoute("API102", "identity-svc", "GET", "/api/staff/v1/support/cases/{caseId}/learners/{learnerId}/context", "capability", "supportCases.view", "learners.view"),
]);

const byTemplate = new Map(DECLARED_STAFF_ROUTES.map(route => [route.method + " " + route.template, route]));

/** Exact, case-sensitive match against a server's canonical registered template. */
export function getDeclaredStaffRoute(method: string, template: string): DeclaredStaffRoute | null {
  return byTemplate.get(method + " " + template) ?? null;
}
