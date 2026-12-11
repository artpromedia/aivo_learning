/**
 * Pure classification for POST /api/auth/clerk/accept-invite responses.
 * Separated from Playwright runtime imports so unit tests run directly under
 * `node --test`.
 */

export type AcceptInviteOutcomeKind =
  | "accepted"
  | "identity_review"
  | "invitation_changed"
  | "expired"
  | "mfa_required"
  | "identity_mismatch"
  | "transient"
  | "refused";

export type NonAcceptedInviteOutcomeKind = Exclude<AcceptInviteOutcomeKind, "accepted">;

export interface AcceptedInviteClassification {
  kind: "accepted";
  status: number;
  error: null;
}

export interface NonAcceptedInviteClassification {
  kind: NonAcceptedInviteOutcomeKind;
  status: number;
  error: string | null;
}

export type AcceptInviteClassification =
  | AcceptedInviteClassification
  | NonAcceptedInviteClassification;

export function readAcceptInviteErrorCode(body: unknown): string | null {
  if (typeof body !== "object" || body === null) return null;
  const error = (body as { error?: unknown }).error;
  return typeof error === "string" && error.trim().length > 0 ? error.trim() : null;
}

export function classifyAcceptInvite(status: number, body: unknown): AcceptInviteClassification {
  const error = readAcceptInviteErrorCode(body);
  if (status >= 200 && status < 300) {
    return { kind: "accepted", status, error: null };
  }
  if (status === 409 && error === "identity_review") {
    return { kind: "identity_review", status, error };
  }
  if (status === 409 && error === "invitation_changed") {
    return { kind: "invitation_changed", status, error };
  }
  if (status === 410) {
    return { kind: "expired", status, error };
  }
  if (status === 403 && error === "mfa_required") {
    return { kind: "mfa_required", status, error };
  }
  if (status === 403 && (error === "identity_mismatch" || error === "invite_email_mismatch")) {
    return { kind: "identity_mismatch", status, error };
  }
  if (status >= 500) {
    return { kind: "transient", status, error };
  }
  return { kind: "refused", status, error };
}

export class AcceptInviteRefusalError extends Error {
  readonly status: number;
  readonly errorCode: string | null;
  readonly kind: NonAcceptedInviteOutcomeKind;

  constructor(classification: NonAcceptedInviteClassification) {
    const codeLabel = classification.error ?? "error code not read";
    super(
      `accept-invite-refused: POST /api/auth/clerk/accept-invite answered HTTP ${classification.status} (${codeLabel})`,
    );
    this.name = "AcceptInviteRefusalError";
    this.status = classification.status;
    this.errorCode = classification.error;
    this.kind = classification.kind;
  }
}
