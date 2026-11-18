/**
 * Enrollment redemption core — pure, dependency-injected, unit-tested under
 * Node (src/__tests__/lesson-lock-enrollment.test.ts). The device wiring
 * (native identity, SecureStore, provisioning extras) lives in enrollment.ts.
 *
 * Contract (docs/devices/aivo-pad-provisioning.md): POST /api/devices/enroll
 * with { code, serial, model } → { status: "success", data: { deviceId,
 * enrollToken } }. The token is delivered EXACTLY ONCE — persisting it is
 * part of a successful redemption, so a save failure is reported as such and
 * the caller must not treat the device as enrolled.
 */

export interface EnrollDeps {
  fetchFn: typeof fetch;
  /** Absolute API origin (from provisioning extras or the app's configured base). */
  apiBase: string;
  identity: { serial: string; model?: string };
  saveCredentials(creds: { deviceId: string; enrollToken: string }): Promise<void>;
}

export type EnrollOutcome =
  | { ok: true; deviceId: string }
  /** denied: the server refused the code (wrong/expired/used) — retrying the
   *  same code is pointless. network: transient — retry later is correct. */
  | { ok: false; reason: "denied" | "network" | "save_failed" };

export async function redeemEnrollmentCode(code: string, deps: EnrollDeps): Promise<EnrollOutcome> {
  let status = 0;
  let body: unknown = null;
  try {
    const res = await deps.fetchFn(`${deps.apiBase.replace(/\/+$/, "")}/api/devices/enroll`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code, serial: deps.identity.serial, model: deps.identity.model }),
    });
    status = res.status;
    body = await res.json().catch(() => null);
  } catch {
    return { ok: false, reason: "network" };
  }
  if (status !== 200) {
    return { ok: false, reason: status >= 500 || status === 429 ? "network" : "denied" };
  }
  const data = (body as { data?: { deviceId?: string; enrollToken?: string } } | null)?.data;
  if (!data?.deviceId || !data.enrollToken) return { ok: false, reason: "denied" };
  try {
    await deps.saveCredentials({ deviceId: data.deviceId, enrollToken: data.enrollToken });
  } catch {
    return { ok: false, reason: "save_failed" };
  }
  return { ok: true, deviceId: data.deviceId };
}

/**
 * The provisioning extras' `aivoEnrollmentKind` for a managed Android
 * (Device Owner) Focus tablet. A code carrying it is redeemed at the Focus
 * door; a code with no kind is the AIVO Pad enrollment above. Contract:
 * docs/devices/aivo-pad-provisioning.md.
 */
export const ENROLLMENT_KIND_FOCUS_MANAGED_ANDROID = "focus_managed_android";

export interface ManagedFocusEnrollDeps extends EnrollDeps {
  /** Native Device Owner state, read when the code is redeemed. */
  isDeviceOwner: boolean;
}

/**
 * Redeem a managed Android Focus enrollment code.
 *
 * Contract: POST /api/devices/focus/enroll with { action: "redeem", code,
 * serial, model, isDeviceOwner } → { status: "success", data: { deviceId,
 * deviceToken, capability } }. The server refuses unless the device reports
 * Device Owner state and the tenant's managed-Android Focus rollout is on
 * (409 / 403: both `denied` here, since the same code on this device cannot
 * succeed without re-provisioning or an admin change). The token is the
 * device's enrollment token and is delivered once, exactly as for a Pad.
 */
export async function redeemManagedFocusEnrollmentCode(
  code: string,
  deps: ManagedFocusEnrollDeps,
): Promise<EnrollOutcome> {
  let status = 0;
  let body: unknown = null;
  try {
    const res = await deps.fetchFn(`${deps.apiBase.replace(/\/+$/, "")}/api/devices/focus/enroll`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: "redeem",
        code,
        serial: deps.identity.serial,
        model: deps.identity.model,
        isDeviceOwner: deps.isDeviceOwner,
      }),
    });
    status = res.status;
    body = await res.json().catch(() => null);
  } catch {
    return { ok: false, reason: "network" };
  }
  if (status !== 200) {
    return { ok: false, reason: status >= 500 || status === 429 ? "network" : "denied" };
  }
  const data = (body as { data?: { deviceId?: string; deviceToken?: string } } | null)?.data;
  if (!data?.deviceId || !data.deviceToken) return { ok: false, reason: "denied" };
  try {
    await deps.saveCredentials({ deviceId: data.deviceId, enrollToken: data.deviceToken });
  } catch {
    return { ok: false, reason: "save_failed" };
  }
  return { ok: true, deviceId: data.deviceId };
}

export interface AutoEnrollDeps extends Omit<EnrollDeps, "apiBase"> {
  /** Fallback API base when the provisioning extras don't carry one. */
  defaultApiBase: string;
  hasCredentials(): Promise<boolean>;
  getExtras(): { enrollmentCode: string; apiBase: string; enrollmentKind?: string } | null;
  clearExtras(): void;
  /** Native Device Owner state; needed only for a managed Focus code. */
  isDeviceOwner?(): boolean;
}

export type AutoEnrollOutcome = "enrolled" | "already_enrolled" | "no_extras" | "denied" | "retry_later";

/**
 * First-launch auto-enroll from the provisioning QR's admin extras.
 *  - the extras' enrollmentKind picks the door: none → AIVO Pad;
 *    focus_managed_android → the managed Focus door; any other value → the
 *    code is not sent anywhere and the extras are kept.
 *  - denied → the single-use code is dead; extras are CLEARED so the device
 *    doesn't hammer a dead code forever (an admin re-enrolls with a new one).
 *  - network/save failures → extras are KEPT; the next launch/foreground
 *    retries.
 */
export async function autoEnrollFromProvisioning(deps: AutoEnrollDeps): Promise<AutoEnrollOutcome> {
  if (await deps.hasCredentials()) return "already_enrolled";
  const extras = deps.getExtras();
  if (!extras) return "no_extras";
  const redeemDeps: EnrollDeps = {
    fetchFn: deps.fetchFn,
    apiBase: extras.apiBase || deps.defaultApiBase,
    identity: deps.identity,
    saveCredentials: deps.saveCredentials,
  };
  const kind = extras.enrollmentKind ?? "";
  let outcome: EnrollOutcome;
  if (kind === "") {
    outcome = await redeemEnrollmentCode(extras.enrollmentCode, redeemDeps);
  } else if (kind === ENROLLMENT_KIND_FOCUS_MANAGED_ANDROID) {
    outcome = await redeemManagedFocusEnrollmentCode(extras.enrollmentCode, {
      ...redeemDeps,
      isDeviceOwner: deps.isDeviceOwner?.() ?? false,
    });
  } else {
    // A kind this build does not know. Redeeming it at another door would
    // enroll the device as the wrong thing, so the code is left unspent and
    // the extras kept for a build that knows the kind.
    return "retry_later";
  }
  if (outcome.ok) {
    deps.clearExtras();
    return "enrolled";
  }
  if (outcome.reason === "denied") {
    deps.clearExtras();
    return "denied";
  }
  return "retry_later";
}
