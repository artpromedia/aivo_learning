/**
 * District curriculum LIBRARY admin client (GEN-ED Curriculum Alignment,
 * ADR 0013). Talks to identity-svc's /api/district/curriculum/library/*
 * surface through the BFF using the same viaService/viaServiceWrite
 * transport as lib/api/index.ts, with honest-unavailable fallbacks (no
 * fabricated empty libraries). Kept as its own module so the curriculum
 * library console can evolve without touching the giant index.ts.
 */
import type { Result } from "@/lib/contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

function identityBackendUnavailable<T>(): Promise<Result<T>> {
  return Promise.resolve({
    status: "error",
    error: {
      code: "IDENTITY_BACKEND_UNAVAILABLE",
      message: "Identity backend is unavailable.",
      ref: "AIVO-IDENTITY-503",
    },
  });
}

function qs(params: Record<string, string | number | boolean | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

// ---------------------------------------------------------------------------
// Types (wire passthrough — identity-svc shapes these responses).
// ---------------------------------------------------------------------------

export interface CurriculumStatusCounts {
  total: number;
  byStatus: Record<string, number>;
}

export interface CurriculumVersionRow {
  id: string;
  title: string;
  subject: string;
  gradeLevel: string | null;
  gradeLevelHigh: string | null;
  academicYear: string | null;
  term: string | null;
  status: string;
  versionNumber: number;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  supersedesVersionId: string | null;
  changeSummary: string | null;
  rejectedReason: string | null;
  submittedForReviewAt: string | null;
  approvedAt: string | null;
  approvedBy: string | null;
  publishedAt: string | null;
  createdAt: string;
}

export interface CurriculumExpiringAssignment {
  id: string;
  scopeType: string;
  scopeId: string;
  subject: string;
  gradeLevel?: string | null;
  effectiveFrom?: string | null;
  effectiveTo: string | null;
  status?: string;
  versionId: string;
  versionTitle: string;
}

export interface CurriculumLibrary {
  summary: {
    sources: CurriculumStatusCounts;
    documents: CurriculumStatusCounts;
    versions: CurriculumStatusCounts;
    assignments: CurriculumStatusCounts;
    reviewQueue: number;
    expiringSoon: number;
  };
  expiringAssignments: CurriculumExpiringAssignment[];
  versions: { items: CurriculumVersionRow[]; total: number; page: number; pageSize: number };
}

export interface CurriculumStandardRow {
  id: string;
  code: string;
  framework: string | null;
  validationStatus: string;
}

export interface CurriculumObjectiveRow {
  id: string;
  orderIndex: number;
  text: string;
  requirement: string;
  cognitiveLevel: string | null;
  confidence: number | null;
  standards: CurriculumStandardRow[];
}

export interface CurriculumUnitRow {
  id: string;
  termNumber: number;
  orderIndex: number;
  title: string;
  durationWeeks: number;
  topics: unknown[];
  vocabulary: unknown[];
  pacingStart: string | null;
  pacingEnd: string | null;
  confidence: number | null;
  objectives: CurriculumObjectiveRow[];
}

export interface CurriculumAssignmentRow {
  id: string;
  scopeType: string;
  scopeId: string;
  scopeName: string | null;
  subject: string;
  gradeLevel: string | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  status: string;
  assignedBy: string;
  endedBy: string | null;
  endedReason: string | null;
  createdAt: string;
}

export interface CurriculumVersionDetail {
  version: CurriculumVersionRow;
  source: {
    id: string;
    authorityType: string;
    authorityName: string;
    verificationStatus: string;
  } | null;
  units: CurriculumUnitRow[];
  standardsSummary: {
    total: number;
    valid: number;
    invalid: number;
    pending: number;
    unrecognized: number;
  };
  assignments: CurriculumAssignmentRow[];
}

export interface CurriculumCoverageSchool {
  schoolId: string | null;
  schoolName: string | null;
  learners: number;
  covered: number;
  overridden: number;
  unmapped: number;
  assignedPct: number;
  schoolSubjects: string[];
  districtSubjects: string[];
}

export interface CurriculumCoverage {
  schools: CurriculumCoverageSchool[];
  districtSubjects: string[];
  districtIds: Array<{ districtId: string; districtName: string | null }>;
  expiring: CurriculumExpiringAssignment[];
  totals: { learners: number; covered: number; overridden: number; unmapped: number };
}

export interface CurriculumDocumentRow {
  id: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
  sha256: string;
  malwareScanStatus: string;
  extractionStatus: string;
  parseStatus: string;
  errorMeta: Record<string, unknown>;
  createdAt: string;
  sourceName: string | null;
  sourceAuthorityType: string | null;
}

export interface PublishCurriculumInput {
  scopeType: "DISTRICT" | "SCHOOL";
  scopeId: string;
  gradeLevel?: string;
  effectiveFrom: string;
  effectiveTo?: string;
  changeSummary?: string;
  acceptUnverifiedStandards?: boolean;
  secondApproval?: boolean;
}

export interface PublishCurriculumResult {
  published: boolean;
  versionId: string;
  assignmentId: string;
  assignmentStatus: string;
  effectiveFrom?: string;
  alreadyAssigned?: boolean;
  supersededVersionIds?: string[];
}

export interface EndAssignmentResult {
  ended: boolean;
  assignmentId: string;
  alreadyEnded?: boolean;
  previousVersionId: string | null;
  previousVersionHasLiveAssignment: boolean;
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

export const getCurriculumLibrary = (
  params: { page?: number; pageSize?: number; status?: string; subject?: string } = {},
) =>
  viaService<CurriculumLibrary, CurriculumLibrary>(
    "identity",
    `/api/district/curriculum/library${qs(params)}`,
    (w) => w,
    identityBackendUnavailable,
  );

export const getCurriculumVersionDetail = (versionId: string) =>
  viaService<CurriculumVersionDetail, CurriculumVersionDetail>(
    "identity",
    `/api/district/curriculum/library/versions/${encodeURIComponent(versionId)}`,
    (w) => w,
    identityBackendUnavailable,
  );

export const getCurriculumCoverage = () =>
  viaService<CurriculumCoverage, CurriculumCoverage>(
    "identity",
    `/api/district/curriculum/library/coverage`,
    (w) => w,
    identityBackendUnavailable,
  );

export const listCurriculumDocuments = (params: { page?: number; pageSize?: number } = {}) =>
  viaService<
    { documents: CurriculumDocumentRow[]; total: number; page: number; pageSize: number },
    { documents: CurriculumDocumentRow[]; total: number; page: number; pageSize: number }
  >(
    "identity",
    `/api/district/curriculum/library/documents${qs(params)}`,
    (w) => w,
    identityBackendUnavailable,
  );

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

export const reviewCurriculumVersion = (
  versionId: string,
  body: { action: "approve" | "reject"; reason?: string },
) =>
  viaServiceWrite<
    { versionId: string; status: string; alreadyInState?: boolean },
    { versionId: string; status: string; alreadyInState?: boolean }
  >(
    "identity",
    `/api/district/curriculum/library/versions/${encodeURIComponent(versionId)}/review`,
    { method: "POST", body },
    (w) => w,
    identityBackendUnavailable,
  );

export const publishCurriculumVersion = (versionId: string, body: PublishCurriculumInput) =>
  viaServiceWrite<PublishCurriculumResult, PublishCurriculumResult>(
    "identity",
    `/api/district/curriculum/library/versions/${encodeURIComponent(versionId)}/publish`,
    { method: "POST", body },
    (w) => w,
    identityBackendUnavailable,
  );

export const endCurriculumAssignment = (assignmentId: string, reason: string) =>
  viaServiceWrite<EndAssignmentResult, EndAssignmentResult>(
    "identity",
    `/api/district/curriculum/library/assignments/${encodeURIComponent(assignmentId)}/end`,
    { method: "POST", body: { reason } },
    (w) => w,
    identityBackendUnavailable,
  );
