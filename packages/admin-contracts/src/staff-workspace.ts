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
export interface StaffSessionEndReceipt extends StaffOperationReceipt {
  endedAt: string;
  /** Identity-wide epoch at the time of revocation. Ending one login leaves other logins usable. */
  revocationEpoch: number;
  sessionRef: string;
}
