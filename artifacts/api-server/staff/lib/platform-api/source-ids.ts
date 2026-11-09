/**
 * Client-safe source ids for section state (F12). Each value is the exact
 * provenance label the server read uses (`readSource({ source })` in
 * server.ts), so a StatStrip and a grid share failure state only when they
 * read the same source. Pinned against server.ts by source-ids.test.ts.
 */
export const SOURCE_IDS = {
  tenants: "admin-svc · tenants",
  seats: "admin-svc · seats",
  emailOutbox: "admin-svc · email outbox",
  billingAccounts: "admin-svc · billing accounts",
  jobs: "admin-svc · jobs",
  securityIncidents: "admin-svc · security incidents",
  learners: "admin-svc · learners",
  pilots: "billing-svc · pilots",
  auditLog: "admin-svc · audit log",
  supportTickets: "admin-svc · support tickets",
  aiCosts: "admin-svc · ai costs",
  moderation: "admin-svc · moderation",
  coupons: "billing-svc · coupons",
  padWaitlist: "admin-svc · pad waitlist",
  curriculumJurisdictions: "admin-svc · curriculum jurisdictions",
  impersonation: "identity-svc · impersonation",
  modelReadiness: "model-serving-svc · readiness",
  tutorOpsReadiness: "tutor-svc · agent ops readiness",
  integrationsFleet: "admin-svc · integrations fleet",
  domainItems: "admin-svc · domain item bank",
  statusComponents: "status-page-svc · components",
  statusIncidents: "status-page-svc · incidents",
  statusMaintenances: "status-page-svc · maintenances",
  featureFlags: "admin-svc · feature flags",
  platformStaff: "identity-svc · platform staff",
} as const;

export const WORKFLOW_SOURCE_IDS = {
  continuity: "family-svc · continuity",
  continuityTransition: "family-svc · transitions",
  corrections: "learning-svc · corrections",
  correctionIncident: "learning-svc · incident",
  correctionImpact: "learning-svc · impact-records",
  correctionReceipts: "learning-svc · receipts",
} as const;

export const LEARNING_EVIDENCE_SOURCE_ID = "admin-svc · learning evidence";

/** Focus Ops reads its tiles and each grid from separate admin-svc endpoints. */
export const FOCUS_SOURCE_IDS = {
  summary: "admin-svc · focus-ops summary",
  sessions: "admin-svc · focus-ops sessions",
  devices: "admin-svc · focus-ops devices",
  releases: "admin-svc · focus-ops releases",
  entitlements: "admin-svc · focus-ops entitlements",
} as const;

export const BILLING_SOURCE_IDS = {
  recovery: "billing-svc · recovery",
  serviceCost: "billing-svc · product-success/v1",
  campaigns: "billing-svc · campaigns",
  couponLedger: "billing-svc · coupon ledger",
} as const;

export const CONTENT_SOURCE_IDS = {
  packs: "admin-svc · /content-cms/packs",
  pack: "content-cms · pack",
  workflow: "content-cms · workflow",
  sufficiency: "admin-svc · content-sufficiency",
  ops: "identity-svc · /platform/curriculum-ops",
  metrics: "learning-svc · metrics",
  backlog: "learning-svc · backlog",
} as const;
