/**
 * R3 — contributor status is FIVE separate fields, never one blended status
 * (design closure pack 01, R3; shared vocabulary §15 D-row).
 *
 * `mapContributorRow` is a pure mapper from whatever canonical reads a
 * surface already holds (the family-svc invite/relationship row, the
 * requirement join, and any review facts) into the five fields. A field with
 * no source in the given input stays undefined — and its pill is NOT
 * rendered — rather than being invented. "optional never blocks readiness"
 * is enforced by `blocksReadiness` on the caller side: only `required` may.
 *
 * PURE. Shared verbatim with apps/mobile through the `@/` alias.
 */
import { inviteStateFor, type InviteState, type InviteStateInput } from "./invite-states";

export type ContributorAccess = "active" | "revoked" | "withdrawn";
export type ContributorSubmissionState = "invited" | "started" | "submitted" | "declined" | "expired";
export type ContributorPolicy = "required" | "recommended" | "optional";
export type ContributorReviewState = "none" | "under_review" | "reviewed" | "returned";

export interface ContributorRow {
  /** Access to the learner's data: active, revoked, withdrawn (suspended). */
  access?: ContributorAccess;
  /** The contributor's own input task, if one was ever invited. */
  submission?: {
    state: ContributorSubmissionState;
    /** Instrument version submitted, when the read carries it. */
    version?: string | null;
    /** Submitted at (ISO), when known. */
    at?: string | null;
    /** Invite expiry (ISO), when known. */
    expiresAt?: string | null;
  };
  /** Requirement policy for this contribution; absent when not joined. */
  policy?: ContributorPolicy;
  /** Staff review of the submitted input; absent when no review read exists. */
  review?: { state: ContributorReviewState; rev?: number | null };
  /** Conflicting values between two source rows, named not hidden. */
  conflicts: string[];
  /** Fields that real inputs touched (for diagnostics, never for display). */
  touchedFields: string[];
}

export interface ContributorRowInput extends InviteStateInput {
  /**
   * Requirement join: "required" | "recommended" | "optional" from the
   * canonical requirement read; null when the surface has none.
   */
  required?: ContributorPolicy | null;
  /** Staff review state of this contributor's submitted input, if read. */
  reviewState?: ContributorReviewState | null;
  /** Review revision number, if read. */
  reviewRev?: number | null;
  /** Invite expiry / submitted-at / instrument version, when read. */
  inviteExpiresAt?: string | null;
  submittedAt?: string | null;
  instrumentVersion?: string | null;
}

/** Map a 15-state invite matrix row onto the 5-field contributor row. */
function submissionFor(state: InviteState, input: ContributorRowInput): ContributorRow["submission"] | undefined {
  switch (state) {
    case "not_invited":
      return undefined; // nothing was ever asked — no pill, not a false "invited"
    case "sent":
    case "sending":
    case "delivery_failed":
      return { state: "invited", expiresAt: input.inviteExpiresAt ?? null };
    case "accepted":
    case "accepted_not_started":
      return { state: "invited", expiresAt: input.inviteExpiresAt ?? null };
    case "in_progress":
      return { state: "started" };
    case "submitted_confirming":
    case "complete":
      return {
        state: "submitted",
        at: input.submittedAt ?? null,
        version: input.instrumentVersion ?? null,
      };
    case "declined":
      return { state: "declined" };
    case "expired":
      return { state: "expired", expiresAt: input.inviteExpiresAt ?? null };
    default:
      return undefined; // revoked/suspended/seat_limit/duplicate: access story, not submission
  }
}

function accessFor(state: InviteState, relationshipStatus: string | null | undefined): ContributorAccess | undefined {
  const rel = (relationshipStatus ?? "").trim().toLowerCase();
  if (rel === "revoked" || state === "revoked") return "revoked";
  if (rel === "suspended" || state === "suspended") return "withdrawn";
  if (rel === "active") return "active";
  // An accepted invite without an explicit relationship row is still access.
  if (state === "complete" || state === "submitted_confirming" || state === "in_progress" || state === "accepted") return "active";
  return undefined;
}

export function mapContributorRow(input: ContributorRowInput): ContributorRow {
  const state = inviteStateFor(input);
  const touchedFields: string[] = [];
  const conflicts: string[] = [];

  if (input.inviteStatus != null) touchedFields.push("inviteStatus");
  if (input.relationshipStatus != null) touchedFields.push("relationshipStatus");
  if (input.assessmentStatus != null) touchedFields.push("assessmentStatus");
  if (input.required != null) touchedFields.push("policy");
  if (input.reviewState != null) touchedFields.push("review");

  // A relationship said active while the invite ended — name the conflict
  // instead of letting one row silently win.
  const rel = (input.relationshipStatus ?? "").trim().toLowerCase();
  if (rel === "active" && (state === "expired" || state === "declined")) {
    conflicts.push(`relationship active but invite ${state}`);
  }

  const access = accessFor(state, input.relationshipStatus);
  const submission = submissionFor(state, input);
  return {
    ...(access ? { access } : {}),
    ...(submission ? { submission } : {}),
    ...(input.required ? { policy: input.required } : {}),
    ...(input.reviewState
      ? { review: { state: input.reviewState, rev: input.reviewRev ?? null } }
      : {}),
    conflicts,
    touchedFields,
  };
}

/**
 * Canonical TeamMember.status vocabulary (family-svc) → the inputs
 * inviteStateFor already understands. The shared seats read carries a
 * six-value member status, not the 15-state invite matrix, so this is the
 * honest bridge: it maps only what the status can actually mean.
 */
export function memberStatusInputs(status: string): Pick<ContributorRowInput, "inviteStatus" | "assessmentStatus" | "relationshipStatus"> {
  switch (status) {
    case "revoked":
      return { relationshipStatus: "revoked", inviteStatus: "revoked" };
    case "declined":
      return { inviteStatus: "declined" };
    case "expired":
      return { inviteStatus: "expired" };
    case "contributed":
      return { inviteStatus: "accepted", assessmentStatus: "completed" };
    case "accepted":
      return { inviteStatus: "accepted" };
    case "invited":
      return { inviteStatus: "pending" };
    default:
      return {};
  }
}
