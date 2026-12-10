/**
 * Invitation-gate reason taxonomy (AIVO-DR-0021-C §02.5 — web parity with the
 * mobile invite gate). One closed union names every state the pre-auth invite
 * surface can land in, so components render translated copy + stable testids
 * (`invite-unavailable-<reason>`) instead of branching on raw HTTP statuses.
 *
 * The copy for each reason lives in the `mobile.pages.inviteGate.*` message
 * namespace (shared with the mobile app — one taxonomy, both platforms).
 */
export type InviteReason =
  | "identity_valid"
  | "collaboration"
  | "invalid"
  | "unknown"
  | "expired"
  | "consumed"
  | "revoked"
  | "rate_limited"
  | "offline"
  | "server_error"
  | "verification_required"
  | "sign_in_required"
  | "wrong_account"
  | "seat_limit";

/**
 * family-svc accept denials (RT-04/RT-05) that outrank the HTTP status: a
 * 403 here is a recoverable identity/seat state, not a revoked invitation.
 */
const CODE_REASON: Record<string, InviteReason> = {
  "policy.denied_email_unverified": "verification_required",
  "policy.denied_recipient_mismatch": "wrong_account",
  "policy.denied_seat_limit": "seat_limit",
};

/**
 * Map an invite preview/accept HTTP response onto the reason taxonomy.
 *
 * `code` is the machine-readable error code from the response body when the
 * service provides one — a 404 carrying `NOT_IDENTITY_INVITE` means "this
 * token exists but is not an identity invite", which routes to the signed-in
 * collaboration flow rather than a terminal state.
 */
export function inviteReasonFromPreview(status: number, code?: string | null): InviteReason {
  // The invitation is still pending. The current sign-in method cannot accept it.
  if (status === 403 && code === "verified_invitation_required") return "sign_in_required";
  if (code && CODE_REASON[code]) return CODE_REASON[code];
  if (status === 404 && code === "NOT_IDENTITY_INVITE") return "collaboration";
  if (status === 404) return "unknown";
  if (status === 409) return "consumed";
  if (status === 410) return "expired";
  if (status === 403) return "revoked";
  if (status === 429) return "rate_limited";
  if (status >= 500) return "server_error";
  return "invalid";
}
