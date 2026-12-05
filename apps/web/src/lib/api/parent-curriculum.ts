/**
 * AG4 (U4, after D2) — Parent home-curriculum workspace client for DV3's
 * `/api/parent/curriculum/learners/:learnerId/...` routes in family-svc.
 *
 * Eligibility rule (matching DV3 `authorizeParentCurriculumLearner`):
 * Shown ONLY when DV3's `parentHomeschoolCurriculum` feature flag is enabled
 * AND the learner has NO school enrollment (not `in_school`, not `hybrid`,
 * no `schoolId`) and the viewer is not read-only.
 */
import type { Result } from "../contracts/types";
import { parseDraftRevision, parseVersionDetail, type DraftRevision, type TeacherCurriculumDetail } from "./teacher-curriculum";
import { viaService, viaServiceWrite } from "./wire/transport";

const FAMILY = "family";
const enc = encodeURIComponent;

type Wire = Record<string, unknown>;
const isObj = (v: unknown): v is Wire => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

async function down<T>(message: string): Promise<Result<T>> {
  return {
    status: "error",
    error: { code: "FAMILY_SERVICE_UNAVAILABLE", message, ref: "AIVO-PCURR-503" },
  };
}

export interface ParentHomeCurriculumEligibilityInput {
  readOnly: boolean;
  schoolingMode: string | null | undefined;
  schoolId: string | null | undefined;
}

/**
 * Matches DV3's `authorizeParentCurriculumLearner`: a learner enrolled in a
 * school (`schoolId` present or `schoolingMode` in `in_school`/`hybrid`) is
 * NEVER eligible for parent home-curriculum upload — their teacher/school plan
 * remains authoritative.
 */
export function isEligibleForParentHomeCurriculum(input: ParentHomeCurriculumEligibilityInput): boolean {
  if (input.readOnly) return false;
  if (input.schoolId && input.schoolId.trim().length > 0) return false;
  const mode = (input.schoolingMode ?? "").trim().toLowerCase();
  if (mode === "in_school" || mode === "hybrid") return false;
  return true;
}

const parentBase = (learnerId: string) => `/api/parent/curriculum/learners/${enc(learnerId)}`;

export interface ParentCurriculumUploadInput {
  filename: string;
  contentType: string;
  contentBase64: string;
  subject: string;
  title?: string;
  gradeLevel?: string;
}

export interface ParentCurriculumUploadReceipt {
  document: {
    id: string;
    fileName: string;
    byteSize: number;
    malwareScanStatus: string;
    parseStatus: string;
  };
  parseJobId: string | null;
}

export const uploadParentCurriculumDocument = (learnerId: string, input: ParentCurriculumUploadInput) =>
  viaServiceWrite<unknown, ParentCurriculumUploadReceipt | null>(
    FAMILY,
    `${parentBase(learnerId)}/documents`,
    { method: "POST", body: input },
    (w) => {
      if (!isObj(w) || !isObj(w.document) || !str(w.document.id)) return null;
      return {
        document: {
          id: String(w.document.id),
          fileName: str(w.document.fileName) ?? input.filename,
          byteSize: num(w.document.byteSize) ?? 0,
          malwareScanStatus: str(w.document.malwareScanStatus) ?? "unknown",
          parseStatus: str(w.document.parseStatus) ?? "queued",
        },
        parseJobId: str(w.parseJobId),
      };
    },
    () => down<ParentCurriculumUploadReceipt | null>("Could not upload your home curriculum right now."),
  );

export const requeueParentCurriculumParse = (learnerId: string, documentId: string) =>
  viaServiceWrite<unknown, { queued: boolean } | null>(
    FAMILY,
    `${parentBase(learnerId)}/documents/${enc(documentId)}/parse`,
    { method: "POST", body: {} },
    (w) => (isObj(w) ? { queued: w.queued !== false } : null),
    () => down<{ queued: boolean } | null>("Could not retry parsing right now."),
  );

export const getParentCurriculumVersion = (learnerId: string, versionId: string) =>
  viaService<unknown, TeacherCurriculumDetail | null>(
    FAMILY,
    `${parentBase(learnerId)}/versions/${enc(versionId)}`,
    parseVersionDetail,
    () => down<TeacherCurriculumDetail | null>("This home curriculum draft is unavailable right now."),
  );

export interface ParentCurriculumUnitEdit {
  title: string;
  orderIndex: number;
  durationWeeks?: number;
  objectives: Array<{ objectiveText: string }>;
}

export interface ParentCurriculumUnitsSaved {
  ok: boolean;
  revision: DraftRevision;
}

export const saveParentCurriculumUnits = (
  learnerId: string,
  versionId: string,
  input: { expectedRevision: number; units: ParentCurriculumUnitEdit[] },
) =>
  viaServiceWrite<unknown, ParentCurriculumUnitsSaved | null>(
    FAMILY,
    `${parentBase(learnerId)}/versions/${enc(versionId)}/units`,
    { method: "PUT", body: input },
    (w) => {
      if (!isObj(w) || w.ok !== true) return null;
      const revision = parseDraftRevision(w.revision);
      if (!revision) return null;
      return { ok: true, revision };
    },
    () => down<ParentCurriculumUnitsSaved | null>("Could not save your home curriculum edits."),
  );

export interface ParentCurriculumPublishInput {
  expectedRevision: number;
  effectiveFrom?: string;
  effectiveTo?: string;
  changeSummary?: string;
  acceptUnverifiedStandards?: boolean;
}

export interface ParentCurriculumPublishReceipt {
  ok: boolean;
  versionId: string;
  assignmentIds: string[];
}

export const publishParentCurriculumVersion = (
  learnerId: string,
  versionId: string,
  input: ParentCurriculumPublishInput,
) =>
  viaServiceWrite<unknown, ParentCurriculumPublishReceipt | null>(
    FAMILY,
    `${parentBase(learnerId)}/versions/${enc(versionId)}/publish`,
    { method: "POST", body: input },
    (w) => {
      if (!isObj(w) || (w.ok !== true && w.published !== true)) return null;
      return {
        ok: true,
        versionId: str(w.versionId) ?? versionId,
        assignmentIds: Array.isArray(w.assignmentIds) ? w.assignmentIds.map(String) : [],
      };
    },
    () => down<ParentCurriculumPublishReceipt | null>("Could not publish this home curriculum right now."),
  );

export const archiveParentCurriculumVersion = (learnerId: string, versionId: string) =>
  viaServiceWrite<unknown, { archived: boolean } | null>(
    FAMILY,
    `${parentBase(learnerId)}/versions/${enc(versionId)}/archive`,
    { method: "POST", body: {} },
    (w) => (isObj(w) ? { archived: true } : null),
    () => down<{ archived: boolean } | null>("Could not archive this home curriculum right now."),
  );

/** Check if a write error indicates the learner became school-enrolled (409 school_enrolled). */
export function isSchoolEnrolledError(res: Result<unknown>): boolean {
  if (res.status !== "error") return false;
  const details = res.error?.details;
  if (isObj(details) && details.error === "school_enrolled") return true;
  return res.error?.message?.includes("school_enrolled") === true;
}

/** Encode plain text as base64 (UTF-8 safe in browser and jsdom). */
export function encodeTextToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

/** Read a browser File into base64 payload. */
export async function readFileAsBase64(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}
