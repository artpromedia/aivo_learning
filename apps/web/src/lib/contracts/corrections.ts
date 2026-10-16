export interface CorrectionExplanation {
  incidentId: string;
  learnerId: string;
  affected: boolean;
  status: string;
  summary: string;
  skills: Array<{ outcome: string; before: unknown; after: unknown }>;
  humanReviewPending: boolean;
  asOf: string;
}

export type SavedWorkPolicy =
  | "keep_saved_work"
  | "resubmit_against_replacement"
  | "review_required";

export interface ContentRevalidationAnswer {
  contentVersion: string;
  status: "serving" | "quarantined";
  incidentId?: string;
  savedWorkPolicy?: SavedWorkPolicy;
  replacementRef?: Record<string, unknown> | null;
  note?: string;
}

export interface CorrectionIncident {
  id: string;
  incidentKey: string;
  tenantId: string | null;
  kind: string;
  status: string;
  version: number;
  affectedRef: Record<string, unknown>;
  servingWindow: { start: string; end: string | null };
  authoritativeRefs: unknown;
  reason: string;
  openedBy: string;
  openedByRole: string;
  closedBy: string | null;
  closedAt: string | null;
  closureReason: string | null;
  adultExplanation: string | null;
  createdAt: string;
  updatedAt: string;
  source: { service: string; contract: string };
}

export interface CorrectionIncidentList {
  incidents: CorrectionIncident[];
  asOf: string;
}

export interface CorrectionIncidentDetail {
  incident: CorrectionIncident;
  impact: null | {
    reportId: string;
    runNo: number;
    coverage: Record<string, unknown>;
    counts: Record<string, number>;
    scope: Record<string, unknown>;
    asOf: string;
  };
  adjudications: { total: number; delivered: number };
  jobs: Array<{
    id: string;
    incidentId: string;
    kind: string;
    runNo: number;
    status: string;
    batchSize: number;
    checkpoint: unknown;
    totals: Record<string, unknown> | null;
    attempts: number;
    maxAttempts: number;
    lastError: string | null;
    leaseOwner: string | null;
    leaseExpiresAt: string | null;
    startedAt: string | null;
    completedAt: string | null;
    updatedAt: string;
  }>;
}
