export type MeasurementProtocolStatus = "draft" | "active" | "amended" | "closed";
export type MeasurementProtocolPurpose = "operational_pilot" | "research_study";

export interface MeasurementProtocolListItem {
  id: string;
  title: string;
  purpose: MeasurementProtocolPurpose;
  status: MeasurementProtocolStatus;
  tenantId: string | null;
  participantCount: number;
  reviewerRole?: string | null;
}

export interface MeasurementProtocolList {
  source?: string;
  asOf?: string;
  protocols: MeasurementProtocolListItem[];
}

export interface MeasurementDenominators {
  eligible: number;
  invited: number | "unknown";
  consented: number;
  enrolled: number;
  activated: number;
  assessed: number;
  retained: number;
  withdrawn: number;
  excluded: number;
  lostToFollowUp: number;
}

export interface MeasurementProtocolDetail {
  protocol: {
    id: string;
    title: string;
    purpose: MeasurementProtocolPurpose;
    status: MeasurementProtocolStatus;
    version: number;
  };
  amendments: Array<Record<string, unknown>>;
  reviewerAssignments: Array<Record<string, unknown>>;
  exports: Array<{
    id: string;
    exportVersion: number;
    protocolVersion: number;
    digest: string;
    createdAt: string;
  }>;
  denominators: MeasurementDenominators;
}

export interface MeasurementExport {
  id: string;
  protocolId: string;
  protocolVersion: number;
  exportVersion: number;
  denominators: MeasurementDenominators;
  results: Array<Record<string, unknown>>;
  completeness: Record<string, unknown>;
  correctionHistory: unknown[];
  claimEligibility: Record<string, unknown>;
  provenance: Record<string, unknown>;
  digest: string;
  requestedBy: string;
  createdAt: string;
}

export interface MeasurementObservationCount {
  window: string;
  evidenceClass: "independent" | "supported" | "access_barrier" | "not_assessed";
  count: number;
}

export interface MeasurementParticipation {
  participantId: string;
  protocol: {
    id: string;
    title: string;
    purpose: MeasurementProtocolPurpose;
    status: MeasurementProtocolStatus;
    consentPurpose: string | null;
  };
  stage: string;
  stageTimes: Record<string, string>;
  exit: "withdrawn" | "excluded" | "lost_to_follow_up" | null;
  exitReason: string | null;
  observationCounts: MeasurementObservationCount[];
}

export interface MeasurementParticipationList {
  source?: string;
  asOf?: string;
  participants: MeasurementParticipation[];
}
