/**
 * Adult release + recovery contract (Phase 17). The PRIMARY release
 * mechanism is the adult's authenticated identity — never a reusable
 * shared passcode. Remote release claims success only after the device
 * acknowledged AND the platform release was natively verified.
 */

/** Roles that may release a protected session (server-checked per policy). */
export type FocusReleaseRole =
  | "parent"
  | "caregiver"
  | "teacher"
  | "district_admin"
  | "platform_support";

export const FOCUS_RELEASE_ROLES: readonly FocusReleaseRole[] = [
  "parent",
  "caregiver",
  "teacher",
  "district_admin",
  "platform_support",
];

export function isFocusReleaseRole(value: string): value is FocusReleaseRole {
  return (FOCUS_RELEASE_ROLES as readonly string[]).includes(value);
}

/** How the releasing adult proved their identity. */
export type FocusReleaseMethod =
  | "local_reauth"
  | "local_biometric"
  | "remote_command"
  | "offline_recovery_qr"
  | "legacy_passcode_migration";

export const FOCUS_RELEASE_METHODS: readonly FocusReleaseMethod[] = [
  "local_reauth",
  "local_biometric",
  "remote_command",
  "offline_recovery_qr",
  "legacy_passcode_migration",
];

/**
 * Remote release command lifecycle (Phases 17/18). "Released ✓" renders
 * only at `platform_release_verified` or `completed` — device
 * acknowledgement alone is NOT success.
 */
export type FocusReleaseCommandState =
  | "requested"
  | "delivered"
  | "device_acknowledged"
  | "platform_release_verified"
  | "completed"
  | "timed_out"
  | "failed";

export const FOCUS_RELEASE_COMMAND_STATES: readonly FocusReleaseCommandState[] = [
  "requested",
  "delivered",
  "device_acknowledged",
  "platform_release_verified",
  "completed",
  "timed_out",
  "failed",
];

export const FOCUS_RELEASE_COMMAND_TERMINALS: readonly FocusReleaseCommandState[] = [
  "completed",
  "timed_out",
  "failed",
];

export function isFocusReleaseCommandState(value: string): value is FocusReleaseCommandState {
  return (FOCUS_RELEASE_COMMAND_STATES as readonly string[]).includes(value);
}

/** Attempt throttling defaults (server-enforced; UI mirrors the copy). */
export const FOCUS_RELEASE_THROTTLE = {
  maxAttempts: 3,
  cooldownMinutes: 5,
} as const;

/**
 * Bounded native-release retry policy for the ONE settlement primitive.
 * Bounded on purpose: an unbounded retry loop keeps a child inside a
 * protected device while nobody is told anything. After `maxAttempts` the
 * session settles honestly as UNVERIFIED and routes to recovery_required,
 * where the adult recovery channel and emergency assistance are reachable.
 */
export const FOCUS_RELEASE_RETRY = {
  /** Total native attempts per settlement, including the first. */
  maxAttempts: 3,
  /** Delay before attempt n (index 0 is the first attempt: no delay). */
  backoffMs: [0, 250, 1000],
} as const;

/** Signed offline recovery challenge (QR) parameters. */
export const FOCUS_RECOVERY_QR = {
  ttlMinutes: 10,
  /** Payload is signed server-side and bound to one session — single use. */
  singleUse: true,
} as const;
