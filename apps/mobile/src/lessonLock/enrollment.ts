/**
 * Device wiring for enrollment redemption: connects the pure enrollmentCore
 * to the native lesson-lock module (provisioning extras + hardware identity),
 * SecureStore credentials, and the app's configured API base.
 *
 * Two entry points:
 *  - autoEnroll(): first-launch redemption of the provisioning QR's admin
 *    extras (the AIVO Pad / QR device-owner path, or a managed Android Focus
 *    tablet when the extras say so). Called by the LessonLockProvider before
 *    it gives up on finding credentials.
 *  - enrollWithCode(code): manual path — a typed or deep-linked one-time code
 *    (BYO devices, the lab, or a Pad whose extras were lost).
 */
import { apiUrl } from "@/lib/api/wire/base";
import {
  getProvisioningExtras,
  clearProvisioningExtras,
  getDeviceIdentity,
  isDeviceOwner,
} from "../../modules/lesson-lock";
import { loadDeviceCredentials, saveDeviceCredentials } from "./deviceEnrollment";
import {
  autoEnrollFromProvisioning,
  redeemEnrollmentCode,
  type AutoEnrollOutcome,
  type EnrollOutcome,
} from "./enrollmentCore";
import { boundFetch } from "../lib/boundFetch";

/** Stable pseudo-serial for platforms with no native identity (iOS/web dev). */
function fallbackIdentity(): { serial: string; model?: string } {
  return { serial: `aivo-js-${Math.random().toString(36).slice(2, 10)}`, model: "unknown" };
}

function identity(): { serial: string; model?: string } {
  return getDeviceIdentity() ?? fallbackIdentity();
}

/** Redeem the provisioning QR's enrollment code, if one is waiting. */
export async function autoEnroll(): Promise<AutoEnrollOutcome> {
  return autoEnrollFromProvisioning({
    fetchFn: boundFetch,
    defaultApiBase: apiUrl(""),
    identity: identity(),
    saveCredentials: saveDeviceCredentials,
    hasCredentials: async () => (await loadDeviceCredentials()) !== null,
    getExtras: getProvisioningExtras,
    clearExtras: clearProvisioningExtras,
    // Read from the native module at redemption time; a managed Focus code
    // (extras' enrollmentKind) reports it to the server, which requires it.
    isDeviceOwner,
  });
}

/** Manual enrollment with a typed / deep-linked one-time code. */
export async function enrollWithCode(code: string): Promise<EnrollOutcome> {
  return redeemEnrollmentCode(code, {
    fetchFn: boundFetch,
    apiBase: apiUrl(""),
    identity: identity(),
    saveCredentials: saveDeviceCredentials,
  });
}
