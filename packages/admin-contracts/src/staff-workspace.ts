/** Staff-console wire types. IDs are opaque. Access to a referenced record is checked separately. */
export type WorkforceRoleId = "sys" | "sales" | "marketing" | "support" | "finance" | "audit" | "ops" | "privacy";

export interface StaffPage<Row> {
  items: readonly Row[];
  nextCursor: string | null;
}

export type StaffOperationState = "pending_approval" | "accepted_by_owner" | "running" |
  "succeeded" | "partial" | "failed" | "revoked" | "expired";

export interface StaffOperationReceipt {
  operationId: string;
  requestId: string;
  actorRef: string;
  authorizedScopeDigest: string;
  state: StaffOperationState;
  occurredAt: string;
  policyVersion: string;
  auditRef: string;
  ownerResult?: string;
  deliveryResult?: string;
}

export interface StaffMigrationImpact {
  pseudonymousStaffRef: string;
  priorEffectiveHash: string;
  proposedHash: string;
  gainKeys: readonly string[];
  lossKeys: readonly string[];
  quarantineState: "review_required" | "intersection_only" | "no_access";
}
export interface StaffMigrationComparisonQuery {
  batchRef: string;
  status?: StaffMigrationImpact["quarantineState"];
  cursor?: string;
  limit?: number;
}
export type StaffMigrationComparisonPage = StaffPage<StaffMigrationImpact>;

/** The identity source does not collect a device or location for workforce sessions. */
export interface StaffSessionSummary {
  sessionRef: string;
  deviceClass: null;
  maskedLocation: null;
  lastSeen: string;
  expiresAt: string;
  state: "active" | "expired" | "revoked";
  current: boolean;
  revision: string;
}
export type StaffSessionPage = StaffPage<StaffSessionSummary>;
/**
 * API098: a workforce support case about one user, as the support console
 * lists it. Only cases the caller's support assignment names (`case:<id>`)
 * appear; fields are projected by the staff policy for the support-case scope.
 */
export interface StaffSupportCaseSummary {
  caseRef: string;
  status: "open" | "in_progress" | "escalated" | "resolved" | "closed";
  priority: "low" | "normal" | "high" | "urgent";
  title: string;
  openedAt: string;
  updatedAt: string;
  assignedToMe: boolean;
  /** The caller could ask for consent and start a view session on this case now. */
  viewSessionEligible: boolean;
}
export interface StaffSupportCasePage extends StaffPage<StaffSupportCaseSummary> {
  contract: "aivo.staff.support-cases/1";
  subjectRef: string;
  /** open: open, in progress or escalated. recent: any status, updated in the last 30 days. */
  state: "open" | "recent";
}

/** Derived on every read; nothing stores it. */
export type SupportConsentRequestStatus = "pending" | "granted" | "declined" | "expired" | "revoked";

/** API099-API101: a pre-session consent request for a support view session. */
export interface StaffSupportConsentRequest {
  contract: "aivo.staff.support-consent-request/1";
  requestRef: string;
  caseRef: string;
  subjectRef: string;
  /** Who answers: the subject, or the current guardian of a minor learner. */
  consenter: "subject" | "guardian";
  status: SupportConsentRequestStatus;
  reasonCode: string;
  scope: "read_only";
  policyVersion: string;
  /** The consent window a grant opens. */
  durationSeconds: number;
  requestedAt: string;
  /** An unanswered request lapses here. */
  expiresAt: string;
  decidedAt: string | null;
  consentRef: string | null;
  consentExpiresAt: string | null;
  /** The first view session started under the granted consent, if any. */
  viewSessionRef: string | null;
  viewSessionStartedAt: string | null;
  readAt: string;
}
export type StaffSupportConsentRequestPage = StaffPage<StaffSupportConsentRequest>;

export interface StaffSessionEndReceipt extends StaffOperationReceipt {
  endedAt: string;
  /** Identity-wide epoch at the time of revocation. Ending one login leaves other logins usable. */
  revocationEpoch: number;
  sessionRef: string;
}
