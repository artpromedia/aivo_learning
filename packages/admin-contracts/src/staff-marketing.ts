/** Browser documents for governed adult outreach. Contact bytes are available only to the bound comms destination. */
export interface StaffAdultAudienceQuery {
  campaignRef?: string;
  purpose: string;
  channel: "email";
  /** UTC calendar month, YYYY-MM. */
  period: string;
  region?: string;
  cursor?: string;
  limit?: number;
}
export interface StaffAdultAudiencePage {
  items: {
    adultContactRef: string;
    maskedAddress: string;
    consentAt: string;
    policyVersion: string;
    eligibility: "eligible";
  }[];
  nextCursor: string | null;
}
export interface StaffAudienceExportDestination {
  campaignRef: string;
  purpose: string;
  channel: "email";
  scope: string;
  recipientEndpointRef: string;
  format: "csv" | "pdf";
}
export interface PrepareStaffAudience extends StaffAudienceExportDestination { period: string }
export interface PreparedStaffAudience {
  intentId: string;
  consentSnapshotId: string;
  approvalId: string;
  actionHash: string;
  state: "pending_approval";
  memberCount: number;
  expiresAt: string;
  fields: "emailAddress"[];
}
export interface ReleaseStaffAudience extends StaffAudienceExportDestination { approvalId: string }
export interface StaffAudienceReleaseReceipt {
  exportJobId: string;
  consentSnapshotId: string;
  state: "ready_for_delivery" | "claimed_by_destination";
}
