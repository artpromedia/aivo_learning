/**
 * Device command lifecycle (Phase 18) — truthful, evidence-driven states.
 * A device's final state changes only after evidence; live provider
 * failures never fall back to sandbox success; sandbox is explicit and
 * forbidden in production.
 */

export type DeviceCommandState =
  | "queued"
  | "dispatching"
  | "provider_accepted"
  | "delivered"
  | "device_acknowledged"
  | "executing"
  | "completed"
  | "retrying"
  | "timed_out"
  | "failed"
  | "cancelled";

export const DEVICE_COMMAND_STATES: readonly DeviceCommandState[] = [
  "queued",
  "dispatching",
  "provider_accepted",
  "delivered",
  "device_acknowledged",
  "executing",
  "completed",
  "retrying",
  "timed_out",
  "failed",
  "cancelled",
];

export const DEVICE_COMMAND_TERMINALS: readonly DeviceCommandState[] = [
  "completed",
  "timed_out",
  "failed",
  "cancelled",
];

export function isDeviceCommandState(value: string): value is DeviceCommandState {
  return (DEVICE_COMMAND_STATES as readonly string[]).includes(value);
}

/**
 * MDM providers persisted per device at enrollment. NEVER derived from a
 * serial hash; `none` means the device has no external MDM channel (Aivo
 * Pad and BYOD devices use the in-app device agent).
 */
export type MdmProvider = "none" | "jamf" | "workspace_one";

export const MDM_PROVIDERS: readonly MdmProvider[] = ["none", "jamf", "workspace_one"];

export function isMdmProvider(value: string): value is MdmProvider {
  return (MDM_PROVIDERS as readonly string[]).includes(value);
}
