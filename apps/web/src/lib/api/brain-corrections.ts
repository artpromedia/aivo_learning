/**
 * Parent field-level corrections on a child's AIVO Learning Brain profile
 * (design: Adult & Admin Console parent lens — "Approved · revision 4 ·
 * approved by you Jul 12 · 1 correction under review"; handoff §7 "corrections
 * keep their source and AIVO inferences are labeled").
 *
 * Served by family-svc (services/family-svc/src/routes/brain-corrections.ts)
 * through the BFF:
 *
 *   GET  /api/family/learners/:learnerId/brain/corrections
 *   POST /api/family/learners/:learnerId/brain/corrections
 *
 * THE INVARIANT this wire preserves: submitting a correction appends a REVIEW
 * REQUEST. It never edits the governed profile — the learner profile changes
 * only through the authorized review path — so the UI must always render a
 * submitted correction as "under review" on its field, never as the new value.
 *
 * Real data only: there is no fixture for corrections. When family-svc is
 * unconfigured/unreachable the read fails honestly and the caller renders the
 * page without the correction affordance rather than inventing an empty
 * "no corrections" state that a parent could mistake for a served answer.
 */
import type { ID, Result } from "@/lib/contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

const SVC = "family";

/** Derived server-side: a correction is under review until an approval folds it in. */
export type CorrectionStatus = "under_review" | "applied";

export interface BrainProfileCorrection {
  id: string;
  learnerId: string;
  /** Dotted profile field, e.g. "attention.focusWindowMin". */
  fieldPath: string;
  originalValue: string | null;
  correctedValue: string | null;
  note: string | null;
  status: CorrectionStatus;
  profileRevision: number;
  /** True when the reading parent is the one who submitted it ("Your correction"). */
  submittedByYou: boolean;
  createdAt: string;
}

/** The revision a correction anchors to (never invented client-side). */
export interface BrainProfileAnchor {
  brainProfileId: string;
  revision: number;
  approvalStatus: string | null;
}

/** The recorded approval behind "approved by you {date}" — from the approval ledger. */
export interface BrainProfileApprovalState {
  action: string;
  approvedByYou: boolean;
  approvedAt: string;
  profileRevision: number;
}

export interface BrainCorrectionsRead {
  learnerId: string;
  profile: BrainProfileAnchor | null;
  approval: BrainProfileApprovalState | null;
  corrections: BrainProfileCorrection[];
}

export interface SubmitCorrectionInput {
  brainProfileId?: string;
  profileRevision?: number;
  fieldPath: string;
  correctedValue: string;
  /** The value the parent saw, so review keeps the before→after pair. */
  originalValue?: string;
  note?: string;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function adaptCorrection(w: unknown): BrainProfileCorrection | null {
  const r = w as Partial<BrainProfileCorrection> | null;
  if (!r || typeof r.id !== "string" || typeof r.fieldPath !== "string") return null;
  return {
    id: r.id,
    learnerId: typeof r.learnerId === "string" ? r.learnerId : "",
    fieldPath: r.fieldPath,
    originalValue: text(r.originalValue),
    correctedValue: text(r.correctedValue),
    note: text(r.note),
    status: r.status === "applied" ? "applied" : "under_review",
    profileRevision: typeof r.profileRevision === "number" ? r.profileRevision : 0,
    submittedByYou: r.submittedByYou === true,
    createdAt: typeof r.createdAt === "string" ? r.createdAt : "",
  };
}

function unavailable<T>(): Promise<Result<T>> {
  return Promise.resolve({
    status: "error",
    error: {
      code: "SERVICE_UNCONFIGURED",
      message: "Corrections are served by the family service.",
      ref: "AIVO-SVC-503",
    },
  });
}

/** The state line's real inputs + every recorded correction for this learner. */
export function getBrainProfileCorrections(learnerId: ID): Promise<Result<BrainCorrectionsRead>> {
  return viaService<Partial<BrainCorrectionsRead>, BrainCorrectionsRead>(
    SVC,
    `/api/family/learners/${encodeURIComponent(learnerId)}/brain/corrections`,
    (w) => ({
      learnerId: typeof w?.learnerId === "string" ? w.learnerId : String(learnerId),
      profile: w?.profile ?? null,
      approval: w?.approval ?? null,
      corrections: (Array.isArray(w?.corrections) ? w.corrections : [])
        .map(adaptCorrection)
        .filter((c): c is BrainProfileCorrection => c !== null),
    }),
    // No fixture: an unserved read must stay an error so the page hides the
    // affordance instead of promising a review queue that does not exist.
    () => unavailable<BrainCorrectionsRead>(),
  );
}

/**
 * Submit one field-level correction. Resolves to the recorded row (status
 * "under_review"). The governed profile is untouched — the server appends to
 * brain_profile_parent_corrections and writes nothing else.
 */
export async function submitBrainProfileCorrection(
  learnerId: ID,
  input: SubmitCorrectionInput,
): Promise<Result<BrainProfileCorrection>> {
  const result = await viaServiceWrite<{ correction?: unknown }, BrainProfileCorrection | null>(
    SVC,
    `/api/family/learners/${encodeURIComponent(learnerId)}/brain/corrections`,
    {
      method: "POST",
      body: {
        brainProfileId: input.brainProfileId,
        profileRevision: input.profileRevision,
        fieldPath: input.fieldPath,
        correctedValue: input.correctedValue,
        ...(input.originalValue ? { originalValue: input.originalValue } : {}),
        ...(input.note ? { note: input.note } : {}),
      },
    },
    (w) => adaptCorrection(w?.correction),
    () => unavailable<BrainProfileCorrection | null>(),
  );
  if (result.status !== "success") return { status: result.status, error: result.error };
  const row = result.data;
  if (
    !row?.id.trim() || row.learnerId !== String(learnerId) || row.fieldPath !== input.fieldPath ||
    !Number.isInteger(row.profileRevision) || row.profileRevision < 1 ||
    (input.profileRevision !== undefined && row.profileRevision !== input.profileRevision)
  ) {
    return {
      status: "error",
      error: { code: "SVC_PARSE", message: "The correction receipt could not be verified.", ref: "AIVO-SVC-PARSE" },
    };
  }
  return { status: "success", data: row };
}

/** Corrections still waiting on review — the "N correction(s) under review" count. */
export function correctionsUnderReview(
  corrections: BrainProfileCorrection[],
): BrainProfileCorrection[] {
  return corrections.filter((c) => c.status === "under_review");
}

/** The pending corrections recorded against one field path. */
export function correctionsForField(
  corrections: BrainProfileCorrection[],
  fieldPath: string,
): BrainProfileCorrection[] {
  return correctionsUnderReview(corrections).filter((c) => c.fieldPath === fieldPath);
}
