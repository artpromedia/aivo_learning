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

export const CORRECTION_INCIDENT_KINDS = [
  "content_version",
  "generated_script",
  "rubric_version",
  "scorer_version",
] as const;
export type CorrectionIncidentKind = (typeof CORRECTION_INCIDENT_KINDS)[number];

export const CORRECTION_INCIDENT_STATUSES = [
  "identified",
  "impact_previewed",
  "quarantined",
  "correcting",
  "recomputing",
  "reconciling",
  "closed",
  "cancelled",
] as const;
export type CorrectionIncidentStatus = (typeof CORRECTION_INCIDENT_STATUSES)[number];

export const CORRECTION_JOB_KINDS = [
  "impact_scan",
  "quarantine_fanout",
  "recompute",
  "reconcile",
] as const;
export type CorrectionJobKind = (typeof CORRECTION_JOB_KINDS)[number];

export const CORRECTION_JOB_STATUSES = [
  "pending",
  "running",
  "completed",
  "failed",
  "dead_letter",
] as const;
export type CorrectionJobStatus = (typeof CORRECTION_JOB_STATUSES)[number];

export const CORRECTION_IMPACT_COUNT_KEYS = [
  "knownAffected",
  "uncertainLineage",
  "alreadyCorrected",
  "unaffected",
  "learners",
  "tenants",
] as const;
export type CorrectionImpactCountKey = (typeof CORRECTION_IMPACT_COUNT_KEYS)[number];

export type CorrectionCoverage = "complete" | "partial";

export interface CorrectionAffectedRef extends Record<string, unknown> {
  contentVersion?: string;
  generatedScriptId?: string;
  templateId?: string;
  itemIds?: string[];
  rubricVersion?: string;
  scorerVersion?: string;
  subject?: string;
  skillIds?: string[];
}

export interface CorrectionImpactScope {
  kind: CorrectionIncidentKind;
  affectedRef: CorrectionAffectedRef;
  window: { start: string; end: string };
  tenantId: string | null;
  sources: string[];
  truncated: string[];
}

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
  kind: CorrectionIncidentKind;
  status: CorrectionIncidentStatus;
  version: number;
  affectedRef: CorrectionAffectedRef;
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
    coverage: CorrectionCoverage;
    counts: Record<CorrectionImpactCountKey, number>;
    scope: CorrectionImpactScope;
    asOf: string;
  };
  adjudications: { total: number; delivered: number };
  jobs: Array<{
    id: string;
    incidentId: string;
    kind: CorrectionJobKind;
    runNo: number;
    status: CorrectionJobStatus;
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
