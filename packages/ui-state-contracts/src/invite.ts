/**
 * Invitation/auth lifecycle contract (docs 04 + 09).
 *
 * Model truth stays in apps/mobile/src/inviteGateModel.ts (reason → copy
 * keys, hold disposition) — reuse, don't fork. This module names the gate
 * STATES and the id registry both platforms and the E2E suites select by.
 */
export type InviteReason =
  | "identity_valid"
  | "collaboration"
  | "invalid"
  | "unknown"
  | "revoked"
  | "expired"
  | "consumed"
  | "rate_limited"
  | "offline"
  | "server_error";

export type UnavailableReason = Exclude<InviteReason, "identity_valid" | "collaboration">;

export type UnavailableReasonKebab =
  | "invalid"
  | "unknown"
  | "revoked"
  | "expired"
  | "consumed"
  | "rate-limited"
  | "offline"
  | "server-error";

export type InviteGateState =
  | "probing"
  | "identity-welcome"
  | "collab-sign-in"
  | "mismatch"
  | "accepted"
  | `unavailable-${UnavailableReasonKebab}`;

export const INVITE_GATE_STATES: readonly InviteGateState[] = [
  "probing",
  "identity-welcome",
  "collab-sign-in",
  "mismatch",
  "accepted",
  "unavailable-invalid",
  "unavailable-unknown",
  "unavailable-revoked",
  "unavailable-expired",
  "unavailable-consumed",
  "unavailable-rate-limited",
  "unavailable-offline",
  "unavailable-server-error",
];

export const toKebab = (r: UnavailableReason): UnavailableReasonKebab =>
  r.replace(/_/g, "-") as UnavailableReasonKebab;

export function gateStateForProbe(reason: InviteReason, needsSignIn: boolean): InviteGateState {
  if (reason === "identity_valid") return "identity-welcome";
  if (reason === "collaboration") return needsSignIn ? "collab-sign-in" : "identity-welcome";
  return `unavailable-${toKebab(reason)}`;
}

/**
 * Enumeration safety: these reasons share ONE title/body face — the layouts
 * must be byte-identical so the UI never reveals which one occurred.
 */
export const ENUMERATION_SAFE_REASONS: ReadonlySet<UnavailableReason> = new Set([
  "invalid",
  "unknown",
  "revoked",
]);

export const AUTH_IDS = {
  rootSignedOut: "auth-root-signed-out",
  rootSignedIn: "auth-root-signed-in",
  rootPersistenceCleared: "auth-root-persistence-cleared",
  gate: "auth-invite-gate", // existing
  gateProbing: "auth-invite-gate-probing", // existing
  gateSignIn: "auth-invite-gate-signin", // existing
  mismatch: "auth-invite-mismatch", // existing
  unavailableFor: (r: UnavailableReasonKebab) => `auth-invite-unavailable-${r}` as const,
  accepted: "auth-invite-accepted",
  acceptedContinue: "auth-invite-accepted-continue",
  /** THE one back action — present and LAST in focus order in every branch except `accepted`. */
  backToSignIn: "auth-invite-back-to-sign-in",
  accept: "auth-invite-accept",
  continueSignIn: "auth-invite-continue-sign-in",
  retry: "auth-invite-retry",
  requestNew: "auth-invite-request-new",
  goSignIn: "auth-invite-go-sign-in",
  pendingBanner: "auth-invite-pending-banner",
  persistenceClearedNote: "auth-persistence-cleared-note",
  signoutProgress: "auth-signout-progress",
  signoutFailedNote: "auth-signout-failed-note",
  supportRef: "recovery-support-ref", // existing
  live: "auth-live",
} as const;

/** Root id for a gate state (mobile testID ≡ web data-testid). */
export function gateRootId(s: InviteGateState): string {
  switch (s) {
    case "probing":
      return AUTH_IDS.gateProbing;
    case "identity-welcome":
      return AUTH_IDS.gate;
    case "collab-sign-in":
      return AUTH_IDS.gateSignIn;
    case "mismatch":
      return AUTH_IDS.mismatch;
    case "accepted":
      return AUTH_IDS.accepted;
    default:
      return `auth-invite-${s}`; // unavailable-<reason>
  }
}
