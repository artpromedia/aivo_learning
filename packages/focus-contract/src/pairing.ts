/**
 * Learner-device pairing (Phase 6, board 1d — 14 states). Codes are
 * single-use, short-TTL, stored hashed; denial responses are generic
 * (enrollment invariants reused). NOTHING links without explicit parent
 * confirmation.
 */

export type DevicePairingState =
  | "code_minted"
  | "waiting"
  | "device_connected"
  | "parent_confirmed"
  | "entitlement_checked"
  | "setup_pending"
  | "setup_complete"
  | "declined"
  | "expired_code"
  | "denied"
  | "already_linked"
  | "duplicate_hardware"
  | "reassignment_pending"
  | "revoked";

export const DEVICE_PAIRING_STATES: readonly DevicePairingState[] = [
  "code_minted",
  "waiting",
  "device_connected",
  "parent_confirmed",
  "entitlement_checked",
  "setup_pending",
  "setup_complete",
  "declined",
  "expired_code",
  "denied",
  "already_linked",
  "duplicate_hardware",
  "reassignment_pending",
  "revoked",
];

export function isDevicePairingState(value: string): value is DevicePairingState {
  return (DEVICE_PAIRING_STATES as readonly string[]).includes(value);
}

/** Pairing code parameters (server-enforced). */
export const DEVICE_PAIRING_CODE = {
  ttlMinutes: 10,
  singleUse: true,
  /** Human-enterable length; QR carries the same value. */
  length: 8,
} as const;
