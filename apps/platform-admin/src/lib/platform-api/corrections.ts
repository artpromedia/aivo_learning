import { bffGet, bffMutate } from "./client";

export type CorrectionKind =
  "content_version" | "generated_script" | "rubric_version" | "scorer_version";
export type CorrectionStatus =
  | "identified"
  | "impact_previewed"
  | "quarantined"
  | "correcting"
  | "recomputing"
  | "reconciling"
  | "closed"
  | "cancelled";
export type ImpactClassification =
  "known_affected" | "uncertain_lineage" | "already_corrected" | "unaffected";
export type SavedWorkPolicy =
  "keep_saved_work" | "resubmit_against_replacement" | "review_required";
export type ReceiptOutcome =
  | "recomputed"
  | "retracted"
  | "review_required"
  | "preserved_newer"
  | "skipped_unaffected"
  | "already_corrected"
  | "quarantined"
  | "superseded"
  | "failed";

export interface CorrectionIncident {
  id: string;
  incidentKey: string;
  tenantId: string | null;
  kind: CorrectionKind;
  status: CorrectionStatus;
  version: number;
  affectedRef: Record<string, unknown>;
  servingWindow: { start: string; end: string | null };
  authoritativeRefs: Record<string, unknown>;
  reason: string;
  openedBy: string;
  openedByRole: string;
  closedBy: string | null;
  closedAt: string | null;
  closureReason: string | null;
  adultExplanation: string | null;
  createdAt: string;
  updatedAt: string;
  source: { service: "learning-svc"; contract: "product-success/f1@1" };
}

export interface ImpactCounts {
  knownAffected: number;
  uncertainLineage: number;
  alreadyCorrected: number;
  unaffected: number;
  learners: number;
  tenants: number;
}

export interface ImpactReport {
  reportId: string;
  runNo: number;
  coverage: "complete" | "partial";
  counts: ImpactCounts;
  scope: {
    kind: CorrectionKind;
    window: { start: string; end: string | null };
    tenantId: string | null;
    sources: string[];
    truncated: string[];
  };
  asOf: string;
}

export interface CorrectionJob {
  id: string;
  incidentId: string;
  kind: "impact_scan" | "quarantine_fanout" | "recompute" | "reconcile";
  runNo: number;
  status: "pending" | "running" | "completed" | "failed" | "dead_letter";
  batchSize: number;
  checkpoint: Record<string, unknown>;
  totals: Record<string, number>;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  leaseOwner: string | null;
  leaseExpiresAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  updatedAt: string;
}

export interface CorrectionDetail {
  incident: CorrectionIncident;
  impact: ImpactReport | null;
  adjudications: { total: number; delivered: number };
  jobs: CorrectionJob[];
}

export interface ImpactRecord {
  id: string;
  incidentId: string;
  reportId: string;
  recordKind: string;
  recordId: string;
  tenantId: string | null;
  learnerId: string | null;
  classification: ImpactClassification;
  lineage: Record<string, unknown>;
  createdAt: string;
  [field: string]: unknown;
}

export interface CorrectionReceipt {
  id: string;
  jobId: string;
  incidentId: string;
  recordKind: string;
  recordId: string;
  tenantId: string | null;
  learnerId: string | null;
  outcome: ReceiptOutcome;
  detail: Record<string, unknown>;
  createdAt: string;
  [field: string]: unknown;
}

export interface CorrectionExplanation {
  incidentId: string;
  learnerId: string;
  affected: boolean;
  status: CorrectionStatus;
  summary: string;
  skills: Array<{ outcome: string; before: unknown; after: unknown }>;
  humanReviewPending: boolean;
  asOf: string;
}

export interface IncidentListResponse {
  incidents: CorrectionIncident[];
  asOf: string;
}

export interface ImpactRecordsResponse {
  reportId?: string;
  coverage: "complete" | "partial" | null;
  total: number;
  records: ImpactRecord[];
}

export interface ReceiptsResponse {
  total: number;
  receipts: CorrectionReceipt[];
}

export interface ImpactPreviewResponse {
  dryRun: true;
  incident: CorrectionIncident;
  impact: ImpactReport;
}

export interface JobResponse {
  job: CorrectionJob;
}

const INCIDENT_PATH = "learning/api/learning/corrections/incidents";

export async function getCorrectionIncidents() {
  return bffGet<IncidentListResponse>(
    INCIDENT_PATH,
    () => FIXTURE_LIST,
    (wire) => wire as IncidentListResponse,
  );
}

export async function getCorrectionDetail(incidentId: string) {
  return bffGet<CorrectionDetail>(
    `${INCIDENT_PATH}/${encodeURIComponent(incidentId)}`,
    () => FIXTURE_DETAIL,
  );
}

export async function getImpactRecords(
  incidentId: string,
  classification?: ImpactClassification,
) {
  const query = new URLSearchParams({ limit: "100", offset: "0" });
  if (classification) query.set("classification", classification);
  return bffGet<ImpactRecordsResponse>(
    `${INCIDENT_PATH}/${encodeURIComponent(incidentId)}/impact-records?${query}`,
    () => {
      const records = classification
        ? FIXTURE_IMPACT_RECORDS.records.filter(
            (record) => record.classification === classification,
          )
        : FIXTURE_IMPACT_RECORDS.records;
      return { ...FIXTURE_IMPACT_RECORDS, total: records.length, records };
    },
  );
}

export async function getCorrectionReceipts(
  incidentId: string,
  outcome?: ReceiptOutcome,
) {
  const query = new URLSearchParams({ limit: "100", offset: "0" });
  if (outcome) query.set("outcome", outcome);
  return bffGet<ReceiptsResponse>(
    `${INCIDENT_PATH}/${encodeURIComponent(incidentId)}/receipts?${query}`,
    () => {
      const receipts = outcome
        ? FIXTURE_RECEIPTS.receipts.filter(
            (receipt) => receipt.outcome === outcome,
          )
        : FIXTURE_RECEIPTS.receipts;
      return { ...FIXTURE_RECEIPTS, total: receipts.length, receipts };
    },
  );
}

export function openCorrectionIncident(input: {
  incidentKey: string;
  kind: CorrectionKind;
  affectedRef: Record<string, unknown>;
  servingWindowStart: string;
  servingWindowEnd?: string;
  tenantId?: string;
  reason: string;
  authoritativeRefs?: Record<string, unknown>;
  adultExplanation?: string;
}) {
  return bffMutate<{ incident: CorrectionIncident }>(
    "POST",
    INCIDENT_PATH,
    input,
  );
}

export function previewCorrectionImpact(
  incidentId: string,
  expectedVersion: number,
  scanCap?: number,
) {
  return bffMutate<ImpactPreviewResponse>(
    "POST",
    `${INCIDENT_PATH}/${encodeURIComponent(incidentId)}/impact-preview`,
    {
      expectedVersion,
      ...(scanCap ? { scanCap } : {}),
    },
  );
}

export function quarantineCorrectionIncident(
  incidentId: string,
  input: {
    expectedVersion: number;
    reason?: string;
    replacementRef?: Record<string, unknown>;
    savedWorkPolicy?: SavedWorkPolicy;
  },
) {
  return bffMutate<{ incident: CorrectionIncident; quarantines: unknown[] }>(
    "POST",
    `${INCIDENT_PATH}/${encodeURIComponent(incidentId)}/quarantine`,
    input,
  );
}

export interface AdjudicationInput {
  learnerId: string;
  tenantId?: string;
  evidenceKind: "mastery_observation" | "intake_batch" | "lesson_session_item";
  evidenceRef: string;
  adjudication: "retract" | "correct" | "annotate" | "uphold";
  original?: Record<string, unknown>;
  corrected?: { correct: boolean | null };
  reason: string;
}

export function recordCorrectionAdjudications(
  incidentId: string,
  input: {
    expectedVersion: number;
    authoritativeRefs?: Record<string, unknown>;
    adjudications: AdjudicationInput[];
  },
) {
  return bffMutate<{
    incident: CorrectionIncident;
    recorded: number;
    duplicates: number;
  }>(
    "POST",
    `${INCIDENT_PATH}/${encodeURIComponent(incidentId)}/adjudications`,
    input,
  );
}

export function startCorrectionJob(
  incidentId: string,
  kind: "recompute" | "reconcile",
  expectedVersion: number,
) {
  return bffMutate<{ incident: CorrectionIncident; job: CorrectionJob }>(
    "POST",
    `${INCIDENT_PATH}/${encodeURIComponent(incidentId)}/${kind}`,
    { expectedVersion },
  );
}

export function getCorrectionJob(jobId: string) {
  return bffGet<JobResponse>(
    `learning/api/learning/corrections/jobs/${encodeURIComponent(jobId)}`,
    () => FIXTURE_JOB,
  );
}

export function runCorrectionJob(jobId: string, replayDeadLetter = false) {
  return bffMutate<{ job: CorrectionJob }>(
    "POST",
    `learning/api/learning/corrections/jobs/${encodeURIComponent(jobId)}/run`,
    replayDeadLetter ? { replayDeadLetter: true } : {},
  );
}

export function closeCorrectionIncident(
  incidentId: string,
  input: {
    expectedVersion: number;
    closureReason: string;
    acknowledgeReviewRequired?: boolean;
  },
) {
  return bffMutate<{
    incident: CorrectionIncident;
    quarantinesLifted: number;
    reviewRequired: number;
  }>("POST", `${INCIDENT_PATH}/${encodeURIComponent(incidentId)}/close`, input);
}

export function cancelCorrectionIncident(
  incidentId: string,
  input: { expectedVersion: number; reason?: string },
) {
  return bffMutate<{ incident: CorrectionIncident; quarantinesLifted: number }>(
    "POST",
    `${INCIDENT_PATH}/${encodeURIComponent(incidentId)}/cancel`,
    input,
  );
}

const FIXTURE_INCIDENT: CorrectionIncident = {
  id: "6120b211-a110-40aa-bc85-7c6047bb7c0e",
  incidentKey: "fractions-check-1-inverted-key-2026-09",
  tenantId: null,
  kind: "content_version",
  status: "identified",
  version: 1,
  affectedRef: {
    contentVersion:
      "cv1:3b9a5f0e5d9c7c1e0a1f8d2c4b6e8a0c2e4f6a8b0c2d4e6f8a0b2c4d6e8f0a1b",
    itemIds: ["check-1"],
    subject: "Mathematics",
  },
  servingWindow: { start: "2026-09-01T00:00:00.000Z", end: null },
  authoritativeRefs: {
    correctedKeys: { "check-1": "b" },
    replacementContentVersion:
      "cv1:9f0e1d2c3b4a59687766554433221100ffeeddccbbaa99887766554433221100",
    approvalRef: "content-review-2026-09-15",
  },
  reason: "check-1 answer key inverted in the fractions lesson",
  openedBy: "2f0c9f1e-8b4d-4c6a-9e1f-0a2b3c4d5e6f",
  openedByRole: "PLATFORM_ADMIN",
  closedBy: null,
  closedAt: null,
  closureReason: null,
  adultExplanation:
    "We corrected a scoring error in one fractions activity. Your learner's work was fine; their estimate was recalculated.",
  createdAt: "2026-10-16T01:52:23.048Z",
  updatedAt: "2026-10-16T01:52:23.048Z",
  source: { service: "learning-svc", contract: "product-success/f1@1" },
};

const FIXTURE_IMPACT: ImpactReport = {
  reportId: "0d4f7a2c-5e6b-4c8d-9a0b-1c2d3e4f5a6b",
  runNo: 1,
  coverage: "complete",
  counts: {
    knownAffected: 3,
    uncertainLineage: 0,
    alreadyCorrected: 0,
    unaffected: 1,
    learners: 1,
    tenants: 1,
  },
  scope: {
    kind: "content_version",
    window: {
      start: "2026-09-01T00:00:00.000Z",
      end: "2026-10-16T01:52:23.100Z",
    },
    tenantId: "f3d2c1b0-a9f8-4e7d-8c6b-5a4f3e2d1c0b",
    sources: [
      "mastery_observation_intake.content_version",
      "lesson_sessions.legacy_without_intake",
      "gradebook_entries",
      "main_brain_findings",
      "profile_recommendations_v2",
      "notification_tasks",
    ],
    truncated: [],
  },
  asOf: "2026-10-16T01:52:23.100Z",
};

const FIXTURE_LIST: IncidentListResponse = {
  incidents: [FIXTURE_INCIDENT],
  asOf: "2026-10-16T01:52:23.100Z",
};

const FIXTURE_DETAIL: CorrectionDetail = {
  incident: { ...FIXTURE_INCIDENT, status: "impact_previewed", version: 2 },
  impact: FIXTURE_IMPACT,
  adjudications: { total: 0, delivered: 0 },
  jobs: [],
};

const FIXTURE_IMPACT_RECORDS: ImpactRecordsResponse = {
  reportId: FIXTURE_IMPACT.reportId,
  coverage: "complete",
  total: 3,
  records: [
    {
      id: "a1b2c3d4-e5f6-4789-8123-456789abcdef",
      incidentId: FIXTURE_INCIDENT.id,
      reportId: FIXTURE_IMPACT.reportId,
      recordKind: "intake_batch",
      recordId: "b1f0…:attempt-1",
      tenantId: "f3d2…",
      learnerId: "7a6b…",
      classification: "known_affected",
      lineage: {
        via: "content_version",
        contentVersion: "cv1:3b9a…",
        itemIds: ["check-1"],
      },
      createdAt: "2026-10-16T01:52:23.100Z",
    },
    {
      id: "b2c3d4e5-f607-4891-8234-56789abcdef0",
      incidentId: FIXTURE_INCIDENT.id,
      reportId: FIXTURE_IMPACT.reportId,
      recordKind: "mastery_observation",
      recordId: "b1f0…:attempt-1:item:check-1:2026-09-10T10:04:10.000Z",
      tenantId: "f3d2…",
      learnerId: "7a6b…",
      classification: "known_affected",
      lineage: { skillId: "math", via: "content_version" },
      createdAt: "2026-10-16T01:52:23.100Z",
    },
    {
      id: "c3d4e5f6-0718-4912-8345-6789abcdef01",
      incidentId: FIXTURE_INCIDENT.id,
      reportId: FIXTURE_IMPACT.reportId,
      recordKind: "gradebook_entry",
      recordId: "c2e1…",
      tenantId: "f3d2…",
      learnerId: "7a6b…",
      classification: "known_affected",
      lineage: { via: "projection_of_affected_learner" },
      createdAt: "2026-10-16T01:52:23.100Z",
    },
  ],
};

const FIXTURE_RECEIPTS: ReceiptsResponse = {
  total: 2,
  receipts: [
    {
      id: "d4e5f607-1829-4a23-8456-789abcdef012",
      jobId: "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
      incidentId: FIXTURE_INCIDENT.id,
      recordKind: "mastery_observation",
      recordId: "b1f0…:attempt-1:item:check-1:2026-09-10T10:04:10.000Z",
      tenantId: null,
      learnerId: "7a6b…",
      outcome: "retracted",
      detail: { adjudication: "retract" },
      createdAt: "2026-10-16T01:52:25.400Z",
    },
    {
      id: "e5f60718-293a-4b34-8567-89abcdef0123",
      jobId: "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
      incidentId: FIXTURE_INCIDENT.id,
      recordKind: "learner_skill_mastery",
      recordId: "7a6b…:math",
      tenantId: null,
      learnerId: "7a6b…",
      outcome: "recomputed",
      detail: {
        before: { pMastery: 0.42, nObs: 3 },
        after: { pMastery: 0.61, nObs: 2 },
        observationsReplayed: 2,
        retracted: 1,
        corrected: 0,
      },
      createdAt: "2026-10-16T01:52:25.400Z",
    },
  ],
};

const FIXTURE_JOB: JobResponse = {
  job: {
    id: "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
    incidentId: FIXTURE_INCIDENT.id,
    kind: "recompute",
    runNo: 1,
    status: "completed",
    batchSize: 50,
    checkpoint: { lastLearnerId: "7a6b…" },
    totals: {
      processed: 1,
      recomputed: 1,
      retracted: 1,
      corrected: 0,
      reviewRequired: 0,
      unchanged: 0,
      preserved: 0,
      skipped: 0,
      failed: 0,
      superseded: 0,
    },
    attempts: 0,
    maxAttempts: 5,
    lastError: null,
    leaseOwner: null,
    leaseExpiresAt: null,
    startedAt: "2026-10-16T01:52:25.000Z",
    completedAt: "2026-10-16T01:52:25.400Z",
    updatedAt: "2026-10-16T01:52:25.400Z",
  },
};
