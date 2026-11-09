export interface SupportCaseEvidenceCounts {
  findingCount?: number;
  observationCount?: number;
  recommendationCount?: number;
}

export interface SupportCaseEvidenceRefs extends SupportCaseEvidenceCounts {
  findingIds?: string[];
  observationIds?: string[];
  recommendationIds?: string[];
}

export interface LearnerSupportCase {
  id: string;
  category: string;
  status: string;
  signalCount: number;
  evidenceRefs: SupportCaseEvidenceCounts;
  lastSignalAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  assignedAt?: string | null;
  acknowledgedAt?: string | null;
  nextActionDueAt?: string | null;
  reviewDeadlineAt?: string | null;
  resolvedAt?: string | null;
  closedAt?: string | null;
}

export interface LearnerSupportCaseWire extends Omit<LearnerSupportCase, "evidenceRefs"> {
  evidenceRefs: SupportCaseEvidenceRefs;
}

export interface LearnerSupportCaseListWire {
  cases: LearnerSupportCaseWire[];
  source?: unknown;
  asOf?: string;
}

export interface LearnerSupportCaseList {
  cases: LearnerSupportCase[];
}
