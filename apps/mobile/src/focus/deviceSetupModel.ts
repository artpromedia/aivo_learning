/**
 * FocusDeviceSetup pure model (audit F02/F03/F09) — the decision logic of
 * the learner-device setup journey, dependency-free so node tests pin it
 * (src/__tests__/focus-device-setup-model.test.ts).
 *
 * TRUTH RULES:
 *  - A protection test passes ONLY when the OS verified BOTH halves:
 *    engagement reached the requested tier AND the release read back clear.
 *    Ownership/provisioning alone is never a passed test, and a cancelled
 *    pinning confirmation is a distinct, retryable non-pass — never an
 *    error to hide.
 *  - Pairing failures map to distinct learner-safe states (expired/used
 *    code vs declined vs offline); technical enums and tokens never render.
 */
import type { AndroidLockTaskModeState, FocusCapability } from "./contract.ts";

/* ------------------------------- pairing ------------------------------- */

export type FocusPairOutcome = "paired" | "denied" | "network" | "invalid";

/** What the setup flow needs from a pair attempt (provider return shape). */
export interface FocusPairResultView {
  outcome: FocusPairOutcome;
  /** First name only — the "is this the right learner?" confirmation. */
  learnerFirstName: string | null;
}

/**
 * i18n key suffix + retry semantics for a failed pair attempt.
 *  - invalid → the code didn't match (mistyped/expired/used): re-enter.
 *  - denied → the server refused (declined/revoked/limit): a NEW code is
 *    needed from the parent device.
 *  - network → nothing reached the server: the SAME code can be retried.
 */
export function pairFailureView(outcome: Exclude<FocusPairOutcome, "paired">): {
  key: "invalidCode" | "denied" | "offline";
  sameCodeRetry: boolean;
} {
  switch (outcome) {
    case "invalid":
      return { key: "invalidCode", sameCodeRetry: false };
    case "denied":
      return { key: "denied", sameCodeRetry: false };
    case "network":
      return { key: "offline", sameCodeRetry: true };
  }
}

/** Normalize a typed pairing code: uppercase, strip separators/whitespace. */
export function normalizePairingCode(raw: string): string {
  return raw.replace(/[\s-]+/g, "").toUpperCase();
}

/* --------------------------- Android lock test --------------------------- */

export interface AndroidTestInputs {
  /** What was requested: managed lock task (device owner) vs pinning. */
  requestedManaged: boolean;
  /** Engage result — OS-verified fields only. */
  engageVerified: boolean;
  engagedState: AndroidLockTaskModeState | null;
  /** Release result — stop issued without a native throw. */
  releaseReleased: boolean;
  /** Release read-back confirmed LOCK_TASK_MODE_NONE. */
  releaseVerified: boolean;
}

export type AndroidTestFailure =
  | "cancelled_or_pending" // pinning confirmation declined or still on screen
  | "engage_failed" // the OS never reported the requested protection
  | "release_failed"; // protection engaged but would not verifiably release

export interface AndroidTestVerdict {
  /** True ONLY when engage AND release were both OS-verified. */
  passed: boolean;
  /** The tier the OS actually reported during the test (engage side). */
  testedCapability: FocusCapability;
  failure: AndroidTestFailure | null;
}

export function androidTestVerdict(input: AndroidTestInputs): AndroidTestVerdict {
  const testedCapability: FocusCapability =
    input.engagedState === "LOCK_TASK_MODE_LOCKED"
      ? "managed_android_lock_task"
      : input.engagedState === "LOCK_TASK_MODE_PINNED"
        ? "android_screen_pinning"
        : "in_app_focus_only";
  if (!input.engageVerified) {
    // Unmanaged path with no lock reported: the pinning confirmation was
    // declined or is still up — a supported user choice, not a fault.
    const cancellable =
      !input.requestedManaged &&
      (input.engagedState === "LOCK_TASK_MODE_NONE" || input.engagedState === null);
    return {
      passed: false,
      testedCapability,
      failure: cancellable ? "cancelled_or_pending" : "engage_failed",
    };
  }
  if (!input.releaseVerified) {
    // Engaged but not verifiably released — the half of protection that
    // matters most failed; never a pass, and the UI must surface the
    // recovery guidance rather than a shrug.
    return { passed: false, testedCapability, failure: "release_failed" };
  }
  return { passed: true, testedCapability, failure: null };
}

/* ----------------------------- iOS shield test ----------------------------- */

/** Learner-safe i18n key for an iOS shield-test miss (surface result). */
export function iosTestFailureKey(
  failureCategory: string | null,
): "readback" | "schedule" | "extension" | "clear" | "unknown" {
  switch (failureCategory) {
    case "shield_readback_failed":
      return "readback";
    case "monitor_schedule_failed":
      return "schedule";
    case "extension_marker_timeout":
      return "extension";
    case "clear_verify_failed":
      return "clear";
    default:
      return "unknown";
  }
}

/* ------------------------------ setup steps ------------------------------ */

export type SetupStep =
  | { step: "enter_code"; error: ReturnType<typeof pairFailureView> | null }
  | { step: "waiting_confirm"; learnerFirstName: string | null }
  | { step: "protection" }
  | { step: "ready" };

export const INITIAL_SETUP_STEP: SetupStep = { step: "enter_code", error: null };

/** Advance the journey from a pair attempt's result. */
export function afterPairAttempt(result: FocusPairResultView): SetupStep {
  if (result.outcome === "paired") {
    return { step: "waiting_confirm", learnerFirstName: result.learnerFirstName };
  }
  return { step: "enter_code", error: pairFailureView(result.outcome) };
}
