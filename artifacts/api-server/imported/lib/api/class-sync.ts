/**
 * Teacher class-sync API (D03, 2026-09-17 handoff) — typed client for the
 * overview-first journey that replaces the approval inbox:
 *
 *   • integration-svc: GET  /api/classroom-sync/teacher/class-sync/:classId/overview
 *   • family-svc:      POST /api/teacher/syllabus-link
 *                      GET  /api/teacher/sync-jobs/:jobId  (durable parse stage)
 *   • learning-svc:    GET  /api/learning/teacher/target-preview
 *
 * Everything rides the BFF; the browser never sees provider credentials.
 * Corrections reuse `reviewItemAlignment` (action "edit") from
 * `classroom-sync.ts` — the single class-scope-authorized mutation surface.
 */
import type { Result } from "@/lib/contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

const enc = encodeURIComponent;

const unavailable = <T>(): Promise<Result<T>> =>
  Promise.resolve({
    status: "error",
    error: {
      code: "SERVICE_UNCONFIGURED",
      message: "Class sync is not configured",
      ref: "AIVO-CSYNC-503",
    },
  });

// ── Overview ────────────────────────────────────────────────────────────────

/** matched = teacher-corrected · auto = machine-aligned · needs_look = unresolved. */
export type ClassworkMatch = "matched" | "auto" | "needs_look";

export interface ClassSyncProviderInfo {
  provider: string;
  connectionId: string;
  courseName: string | null;
  lastSyncAt: string | null;
  freshness: "fresh" | "stale" | "never";
}

export interface ClassSyncOverviewData {
  classroom: { id: string; name: string; subject: string | null };
  syllabus: { versionId: string; title: string; subject: string } | null;
  /** "none" = no LMS mapping — the direct-upload journey, not an error. */
  provider: ClassSyncProviderInfo | "none";
  focus: {
    unitId: string;
    unitTitle: string;
    objectiveText: string | null;
    week: number;
    /** Always "planned": pacing says what is SCHEDULED, never what was taught. */
    basis: "planned";
  } | null;
  upcoming: Array<{
    itemId: string;
    alignmentId: string | null;
    title: string;
    itemKind: string;
    dueAt: string | null;
    match: ClassworkMatch;
  }>;
  exceptions: Array<{
    alignmentId: string;
    itemId: string;
    title: string;
    rationale: string | null;
    machineState: string | null;
  }>;
  counts: { aligned: number; needsLook: number };
}

export const getClassSyncOverview = (classId: string) =>
  viaService<ClassSyncOverviewData, ClassSyncOverviewData>(
    "integrations",
    `/api/classroom-sync/teacher/class-sync/${enc(classId)}/overview`,
    (w) => w,
    unavailable,
  );

// ── Syllabus link + durable job status ──────────────────────────────────────

export type SyllabusLinkSource = "published" | "upload" | "lms_course";

export interface SyllabusLinkOutcome {
  status: "ready" | "parsing";
  jobId?: string;
  versionId?: string;
  assignmentId?: string;
  alreadyLinked?: boolean;
  syllabusLinked?: boolean;
}

export const postSyllabusLink = (input: {
  classId: string;
  source: SyllabusLinkSource;
  curriculumVersionId?: string;
  documentId?: string;
}) =>
  viaServiceWrite<SyllabusLinkOutcome, SyllabusLinkOutcome>(
    "family",
    "/api/teacher/syllabus-link",
    { method: "POST", body: input },
    (w) => w,
    unavailable,
  );

export interface SyllabusSyncJob {
  stage: "extracting" | "ready" | "failed";
  pct: number;
  jobId: string;
  versionId?: string | null;
  attempts?: number;
  warnings?: unknown[];
}

export const getSyllabusSyncJob = (jobId: string) =>
  viaService<SyllabusSyncJob, SyllabusSyncJob>(
    "family",
    `/api/teacher/sync-jobs/${enc(jobId)}`,
    (w) => w,
    unavailable,
  );

// ── Effective-target preview (same resolver as delivery — R07) ──────────────

export interface TargetPreviewData {
  learnerId: string;
  subject: string;
  /** The delivery resolver's wire contract, verbatim. */
  target: {
    resolutionState: string;
    curriculum: {
      curriculumVersionId: string | null;
      sourceStatus: string;
      gradeTarget: string | null;
    } & Record<string, unknown>;
    degradation: { code: string; retryable: boolean } | null;
  } & Record<string, unknown>;
  plannerTarget: {
    curriculumVersionId?: string | null;
    unitId?: string | null;
    objectiveIds?: string[];
    objectiveText?: string | null;
  } | null;
  plannerTargetSource: "resolver" | "external_alignment" | "none";
  focusEnabled: boolean;
}

export const getTargetPreview = (args: { learnerId: string; subject: string; classId?: string }) => {
  const qs = new URLSearchParams({ learnerId: args.learnerId, subject: args.subject });
  if (args.classId) qs.set("classId", args.classId);
  return viaService<TargetPreviewData, TargetPreviewData>(
    "learning",
    `/api/learning/teacher/target-preview?${qs.toString()}`,
    (w) => w,
    unavailable,
  );
};
