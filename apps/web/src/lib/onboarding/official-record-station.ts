/**
 * Official-record onboarding station — pure display logic (web + native via
 * the `@/` alias, exactly like projection-model.ts).
 *
 * The station sits between the contributor step and the baseline and reuses
 * the EXISTING IEP document pipeline (assessment-svc /api/iep/documents →
 * ingestion review → canonical finalize). This module only maps the server's
 * typed outcomes onto honest display states:
 *
 *   - typed 4xx upload rejections (magic_mismatch, pdf_encrypted, …) get
 *     per-code human copy, falling back to the SERVER's own message verbatim
 *     for unknown codes — never an invented explanation;
 *   - non-reviewable extraction states (no_text / ocr_required / unavailable)
 *     surface the server's extractionMessage VERBATIM;
 *   - the projection's importedOfficialRecord tells a returning guardian
 *     whether a record is already on file.
 *
 * HARD PRODUCT RULE (stated on the station, enforced server-side): an
 * uploaded document NEVER changes placement automatically — a guardian
 * reviews every extracted claim, and only reviewed claims become evidence.
 */
import type { Result } from "@/lib/contracts/types";
import type { IepDocumentUploadResult } from "@/lib/api";
import type { AdaptiveOnboardingProjectionV1 } from "@/lib/api/onboarding-projection";
import { learnerNameParam } from "@/lib/onboarding/learner-name";

// ---------------------------------------------------------------------------
// Typed upload-rejection copy (assessment-svc iep-documents route codes)
// ---------------------------------------------------------------------------

/**
 * Server rejection code → i18n leaf under iep.ingestion.reject.* (shared with
 * the staff ingestion flow). Codes arrive UPPERCASED by the API layer
 * (assessmentRaw normalizes them); this map is keyed on the normalized form.
 * Unknown codes have NO leaf — the surface then shows the server's own error
 * message verbatim instead of guessing.
 */
export const UPLOAD_REJECTION_KEYS: Record<string, string> = {
  EMPTY_FILE: "emptyFile",
  FILE_TOO_LARGE: "fileTooLarge",
  UNSUPPORTED_TYPE: "unsupportedType",
  MIME_MISMATCH: "mimeMismatch",
  MAGIC_MISMATCH: "magicMismatch",
  NOT_A_PDF: "notAPdf",
  PDF_ENCRYPTED: "pdfEncrypted",
  PDF_ACTIVE_CONTENT: "pdfActiveContent",
  TEXT_TOO_LONG: "textTooLong",
  AV_INFECTED: "avInfected",
  AV_UNAVAILABLE: "avUnavailable",
  STORAGE_UNAVAILABLE: "storageUnavailable",
};

export type UploadIssue =
  /** Typed 4xx/5xx rejection. `copyKey` present only for known codes; the
   * server's own message always rides along as the honest fallback. */
  | { kind: "rejected"; code: string; copyKey: string | null; serverMessage: string | null }
  /** Stored + scanned but not reviewable: the server's extractionMessage
   * (verbatim) plus the machine status for the paste-text affordance. */
  | { kind: "not_reviewable"; extractionStatus: string; message: string | null }
  | { kind: "denied" }
  | { kind: "error"; serverMessage: string | null };

/**
 * Classify a createIepIngestion result that did NOT produce a reviewable
 * ingestion. Returns null when the result IS review-ready (ingestion !== null).
 */
export function classifyUploadOutcome(res: Result<IepDocumentUploadResult>): UploadIssue | null {
  if (res.status === "success" && res.data) {
    if (res.data.ingestion) return null;
    return {
      kind: "not_reviewable",
      extractionStatus: res.data.document?.extractionStatus ?? "unavailable",
      message: res.data.extractionMessage ?? null,
    };
  }
  const code = res.status === "error" ? (res.error?.code ?? "") : "";
  if (code === "FORBIDDEN" || code === "UNAUTHENTICATED") return { kind: "denied" };
  const copyKey = UPLOAD_REJECTION_KEYS[code] ?? null;
  const serverMessage = res.status === "error" ? (res.error?.message ?? null) : null;
  if (copyKey || /^[A-Z0-9_]+$/.test(code)) {
    return { kind: "rejected", code, copyKey, serverMessage };
  }
  return { kind: "error", serverMessage };
}

// ---------------------------------------------------------------------------
// Station state from the canonical onboarding projection
// ---------------------------------------------------------------------------

export type OfficialRecordStationState =
  /** Reviewed claims already stand as canonical official evidence. */
  | { kind: "on_file"; reviewedEvidenceCount: number }
  /** An ingestion exists but its claims are not fully reviewed/finalized. */
  | { kind: "in_review" }
  /** Nothing uploaded — the optional station's starting state. */
  | { kind: "none" };

export function stationStateFromProjection(
  projection: Pick<AdaptiveOnboardingProjectionV1, "importedOfficialRecord"> | null | undefined,
): OfficialRecordStationState {
  const rec = projection?.importedOfficialRecord;
  if (!rec) return { kind: "none" };
  if (rec.status === "reviewed") {
    return { kind: "on_file", reviewedEvidenceCount: rec.reviewedEvidenceCount };
  }
  if (rec.status === "in_review") return { kind: "in_review" };
  return { kind: "none" };
}

/** The station's next stop: the topology-aware baseline hand-off owns the
 *  final URL; this only centralizes the station's own address. */
export function officialRecordStationUrl(learnerId: string, name: string): string {
  return `/onboarding/official-record?learnerId=${encodeURIComponent(learnerId)}${learnerNameParam(name)}`;
}
