/**
 * AIVO Focus — pure JS surface over the iOS Family Controls native module.
 *
 * This file has NO imports (no expo-modules-core, no React Native) so it runs
 * under plain `node --experimental-strip-types --test`, the house convention
 * for contract-tested mobile logic (see lessonLockController.ts). index.ts
 * wires it to the real native module via requireOptionalNativeModule.
 *
 * HONESTY CONTRACT (mirrors packages/focus-contract, drift-locked by
 * src/__tests__/aivo-focus-contract.test.ts):
 *  - Nothing here ever claims a verified state without a native/OS answer.
 *    A missing native module (Android / Expo Go / web preview) produces
 *    honest "unavailable"/"module_absent" results — never simulated success.
 *  - Errors are typed (AivoFocusError with a closed code union) and are
 *    never swallowed: actions reject, queries either answer honestly or
 *    reject; unknown native failures map to E_INTERNAL with the original
 *    message preserved.
 *  - PRIVACY: only COUNTS, booleans and timestamps cross this boundary. The
 *    FamilyActivity selection (which apps/categories/websites a parent
 *    picked) stays in native App Group storage; every native payload is
 *    re-built field-by-field here so an over-sharing native layer cannot
 *    leak extra fields to JS or the server.
 */

/** iOS Family Controls authorization outcome (focus-contract capability.ts). */
export type IosFocusAuthorizationStatus =
  | "notDetermined"
  | "approved_child"
  | "approved_individual"
  | "denied"
  | "restricted";

export const IOS_FOCUS_AUTHORIZATION_STATUSES: readonly IosFocusAuthorizationStatus[] = [
  "notDetermined",
  "approved_child",
  "approved_individual",
  "denied",
  "restricted",
];

/**
 * Guided Access observation (focus-contract capability.ts). "configured" is
 * only ever recorded by the parent setup flow — the OS exposes no signal for
 * it, so this module never reports it (detected truth only).
 */
export type GuidedAccessState = "not_configured" | "configured" | "active" | "ended";

export const GUIDED_ACCESS_STATES: readonly GuidedAccessState[] = [
  "not_configured",
  "configured",
  "active",
  "ended",
];

/**
 * The subset of focus-contract FocusCapability values this module can report.
 * "ios_supervised_single_app" is only ever returned after
 * requestSupervisedSingleAppMode() genuinely succeeded — never inferred.
 */
export type IosFocusCapability =
  | "ios_family_controls"
  | "ios_family_controls_guided_access"
  | "ios_supervised_single_app"
  | "unavailable";

export const IOS_FOCUS_CAPABILITIES: readonly IosFocusCapability[] = [
  "ios_family_controls",
  "ios_family_controls_guided_access",
  "ios_supervised_single_app",
  "unavailable",
];

/** Per-device capability lifecycle (focus-contract FocusCapabilityStatus). */
export type IosFocusCapabilityStatus =
  | "setup_incomplete"
  | "permission_required"
  | "testing"
  | "verified"
  | "needs_attention"
  | "unsupported";

export const IOS_FOCUS_CAPABILITY_STATUSES: readonly IosFocusCapabilityStatus[] = [
  "setup_incomplete",
  "permission_required",
  "testing",
  "verified",
  "needs_attention",
  "unsupported",
];

/** Typed error codes for every failure path (never swallowed, never faked). */
export const AIVO_FOCUS_ERROR_CODES = [
  "E_FC_UNAVAILABLE",
  "E_FC_NOT_AUTHORIZED",
  "E_FC_DENIED",
  "E_FC_RESTRICTED",
  "E_FC_NETWORK",
  "E_FC_NO_PASSCODE",
  "E_FC_INVALID_ACCOUNT",
  "E_FC_CONFLICT",
  "E_NO_SELECTION",
  "E_PICKER_DISMISSED",
  "E_SHIELD_FAILED",
  "E_NOT_SUPERVISED",
  "E_EXTENSION_UNAVAILABLE",
  "E_IOS_VERSION",
  "E_NO_ACTIVITY",
  "E_INVALID_ARGUMENT",
  "E_INTERNAL",
] as const;

export type AivoFocusErrorCode = (typeof AIVO_FOCUS_ERROR_CODES)[number];

export class AivoFocusError extends Error {
  readonly code: AivoFocusErrorCode;

  constructor(code: AivoFocusErrorCode, message: string) {
    super(message);
    this.name = "AivoFocusError";
    this.code = code;
  }
}

export function isAivoFocusErrorCode(value: string): value is AivoFocusErrorCode {
  return (AIVO_FOCUS_ERROR_CODES as readonly string[]).includes(value);
}

/**
 * Map any thrown value to a typed AivoFocusError. Known native codes pass
 * through; everything else becomes E_INTERNAL with the message preserved —
 * surfaced, never swallowed.
 */
export function toAivoFocusError(error: unknown): AivoFocusError {
  if (error instanceof AivoFocusError) return error;
  const code = (error as { code?: unknown } | null)?.code;
  const message =
    (error as { message?: unknown } | null)?.message?.toString() ?? String(error);
  if (typeof code === "string" && isAivoFocusErrorCode(code)) {
    return new AivoFocusError(code, message);
  }
  return new AivoFocusError("E_INTERNAL", message);
}

/** FamilyActivity selection COUNTS — the ONLY selection data JS ever sees. */
export interface FocusSelectionCounts {
  apps: number;
  categories: number;
  domains: number;
}

export interface IosFocusCapabilityResult {
  capability: IosFocusCapability;
  status: IosFocusCapabilityStatus;
  authorization: IosFocusAuthorizationStatus;
  guidedAccess: GuidedAccessState;
  /** Counts only; null when no selection is stored. */
  selection: FocusSelectionCounts | null;
  /** iOS 16+ with the FamilyControls stack present. */
  supportsFamilyControls: boolean;
  lastShieldTestAt: number | null;
  lastShieldTestPassed: boolean | null;
}

export interface IosShieldState {
  /** True only when the OS reported shields applied at query time. */
  shieldActive: boolean;
  /** True only when a DeviceActivity schedule is registered right now. */
  scheduleActive: boolean;
  selection: FocusSelectionCounts | null;
  deadlineEpochMs: number | null;
  /** Epoch ms of the OS read-back this answer came from; null = no query. */
  verifiedAt: number | null;
  /** Where this answer came from — "module_absent" is honest unavailability. */
  source: "os_query" | "module_absent";
}

export interface IosShieldTestResult {
  /** True only when assert AND read-back verification both succeeded. */
  passed: boolean;
  shieldAsserted: boolean;
  shieldVerified: boolean;
  /**
   * True when the DeviceActivity monitor extension wrote its App Group
   * marker during the test window; null when the wait timed out (unknown —
   * the extension may still respond later; never coerced to a pass/fail).
   */
  extensionResponded: boolean | null;
  checkedAt: number;
  failureCategory: string | null;
}

export interface IosSingleAppModeResult {
  /** True only when the OS accepted the autonomous Single App Mode request. */
  engaged: boolean;
  verifiedAt: number;
}

export interface IosFocusReconciliation {
  scheduleActive: boolean;
  shieldActive: boolean;
  deadlineEpochMs: number | null;
  lastIntervalStartAt: number | null;
  lastIntervalEndAt: number | null;
  lastShieldAssertAt: number | null;
  lastShieldClearAt: number | null;
  /** True when reconcile found shields past their deadline and cleared them. */
  clearedExpiredShield: boolean;
  checkedAt: number;
}

export interface GuidedAccessSubscription {
  remove(): void;
}

/** Raw shape of the native module (Swift). Payloads are re-validated here. */
export interface AivoFocusNativeModule {
  getCapability(): Promise<Record<string, unknown>>;
  requestAuthorization(mode: string): Promise<string>;
  getAuthorizationStatus(): Promise<string>;
  presentActivityPicker(): Promise<Record<string, unknown>>;
  getSelectionCounts(): Promise<Record<string, unknown> | null>;
  clearSelection(): Promise<void>;
  startShieldedInterval(options: { deadlineEpochMs: number }): Promise<Record<string, unknown>>;
  stopShieldedInterval(): Promise<Record<string, unknown>>;
  getShieldState(): Promise<Record<string, unknown>>;
  runShieldTest(): Promise<Record<string, unknown>>;
  getGuidedAccessState(): Promise<string>;
  requestSupervisedSingleAppMode(): Promise<Record<string, unknown>>;
  endSupervisedSingleAppMode(): Promise<Record<string, unknown>>;
  reconcile(): Promise<Record<string, unknown>>;
  addListener(
    eventName: string,
    listener: (event: Record<string, unknown>) => void,
  ): { remove(): void };
}

export interface AivoFocusApi {
  /** True when the native module is present (iOS dev/release build). */
  isNativeAvailable(): boolean;
  getCapability(): Promise<IosFocusCapabilityResult>;
  requestAuthorization(mode: "child" | "individual"): Promise<IosFocusAuthorizationStatus>;
  getAuthorizationStatus(): Promise<IosFocusAuthorizationStatus>;
  /** Presents Apple's picker; selection persists natively, COUNTS return. */
  presentActivityPicker(): Promise<FocusSelectionCounts>;
  getSelectionCounts(): Promise<FocusSelectionCounts | null>;
  clearSelection(): Promise<void>;
  startShieldedInterval(options: { deadlineEpochMs: number }): Promise<IosShieldState>;
  /** Safe clearing with verify-after-clear; rejects if shields remain. */
  stopShieldedInterval(): Promise<IosShieldState>;
  getShieldState(): Promise<IosShieldState>;
  runShieldTest(): Promise<IosShieldTestResult>;
  getGuidedAccessState(): Promise<GuidedAccessState>;
  subscribeGuidedAccess(callback: (state: GuidedAccessState) => void): GuidedAccessSubscription;
  /** Rejects E_NOT_SUPERVISED unless the OS genuinely engaged it. */
  requestSupervisedSingleAppMode(): Promise<IosSingleAppModeResult>;
  endSupervisedSingleAppMode(): Promise<IosSingleAppModeResult>;
  /** App ↔ extension reconciliation; null when the module is absent. */
  reconcile(): Promise<IosFocusReconciliation | null>;
}

/* ------------------------------------------------------------------ */
/* Sanitizers — every native payload is re-built field by field so     */
/* nothing beyond the declared counts/booleans/timestamps reaches JS.  */
/* ------------------------------------------------------------------ */

function asFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asCount(value: unknown): number {
  const n = asFiniteNumber(value);
  return n === null || n < 0 ? 0 : Math.floor(n);
}

function asBoolean(value: unknown): boolean {
  return value === true;
}

function asBooleanOrNull(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

function sanitizeCounts(raw: unknown): FocusSelectionCounts {
  const record = (raw ?? {}) as Record<string, unknown>;
  return {
    apps: asCount(record.apps),
    categories: asCount(record.categories),
    domains: asCount(record.domains),
  };
}

function sanitizeCountsOrNull(raw: unknown): FocusSelectionCounts | null {
  if (raw === null || raw === undefined) return null;
  return sanitizeCounts(raw);
}

function parseAuthorization(raw: unknown): IosFocusAuthorizationStatus {
  if (
    typeof raw === "string" &&
    (IOS_FOCUS_AUTHORIZATION_STATUSES as readonly string[]).includes(raw)
  ) {
    return raw as IosFocusAuthorizationStatus;
  }
  throw new AivoFocusError(
    "E_INTERNAL",
    `Native reported an unknown authorization status: ${String(raw)}`,
  );
}

function parseGuidedAccess(raw: unknown): GuidedAccessState {
  if (typeof raw === "string" && (GUIDED_ACCESS_STATES as readonly string[]).includes(raw)) {
    return raw as GuidedAccessState;
  }
  throw new AivoFocusError(
    "E_INTERNAL",
    `Native reported an unknown Guided Access state: ${String(raw)}`,
  );
}

function sanitizeCapability(raw: Record<string, unknown>): IosFocusCapabilityResult {
  const capability = raw.capability;
  const status = raw.status;
  if (
    typeof capability !== "string" ||
    !(IOS_FOCUS_CAPABILITIES as readonly string[]).includes(capability)
  ) {
    throw new AivoFocusError(
      "E_INTERNAL",
      `Native reported an unknown capability: ${String(capability)}`,
    );
  }
  if (
    typeof status !== "string" ||
    !(IOS_FOCUS_CAPABILITY_STATUSES as readonly string[]).includes(status)
  ) {
    throw new AivoFocusError(
      "E_INTERNAL",
      `Native reported an unknown capability status: ${String(status)}`,
    );
  }
  return {
    capability: capability as IosFocusCapability,
    status: status as IosFocusCapabilityStatus,
    authorization: parseAuthorization(raw.authorization),
    guidedAccess: parseGuidedAccess(raw.guidedAccess),
    selection: sanitizeCountsOrNull(raw.selection),
    supportsFamilyControls: asBoolean(raw.supportsFamilyControls),
    lastShieldTestAt: asFiniteNumber(raw.lastShieldTestAt),
    lastShieldTestPassed: asBooleanOrNull(raw.lastShieldTestPassed),
  };
}

function sanitizeShieldState(raw: Record<string, unknown>): IosShieldState {
  const verifiedAt = asFiniteNumber(raw.verifiedAt);
  return {
    shieldActive: asBoolean(raw.shieldActive),
    scheduleActive: asBoolean(raw.scheduleActive),
    selection: sanitizeCountsOrNull(raw.selection),
    deadlineEpochMs: asFiniteNumber(raw.deadlineEpochMs),
    verifiedAt,
    // `verifiedAt` is stamped by the native read-back of ManagedSettings.
    // A payload without one was never queried (the iOS 15 literal branches
    // resolve {shieldActive:false} with no read) — and "nobody asked" must
    // never be dressed up as "the OS said clear". The settlement primitive
    // treats "module_absent" as no answer, which routes fail-closed.
    source: verifiedAt === null ? "module_absent" : "os_query",
  };
}

function sanitizeShieldTest(raw: Record<string, unknown>): IosShieldTestResult {
  return {
    passed: asBoolean(raw.passed),
    shieldAsserted: asBoolean(raw.shieldAsserted),
    shieldVerified: asBoolean(raw.shieldVerified),
    extensionResponded: asBooleanOrNull(raw.extensionResponded),
    checkedAt: asFiniteNumber(raw.checkedAt) ?? Date.now(),
    failureCategory: typeof raw.failureCategory === "string" ? raw.failureCategory : null,
  };
}

function sanitizeSingleAppMode(raw: Record<string, unknown>): IosSingleAppModeResult {
  return {
    engaged: asBoolean(raw.engaged),
    verifiedAt: asFiniteNumber(raw.verifiedAt) ?? Date.now(),
  };
}

function sanitizeReconciliation(raw: Record<string, unknown>): IosFocusReconciliation {
  return {
    scheduleActive: asBoolean(raw.scheduleActive),
    shieldActive: asBoolean(raw.shieldActive),
    deadlineEpochMs: asFiniteNumber(raw.deadlineEpochMs),
    lastIntervalStartAt: asFiniteNumber(raw.lastIntervalStartAt),
    lastIntervalEndAt: asFiniteNumber(raw.lastIntervalEndAt),
    lastShieldAssertAt: asFiniteNumber(raw.lastShieldAssertAt),
    lastShieldClearAt: asFiniteNumber(raw.lastShieldClearAt),
    clearedExpiredShield: asBoolean(raw.clearedExpiredShield),
    checkedAt: asFiniteNumber(raw.checkedAt) ?? Date.now(),
  };
}

const MODULE_ABSENT_SHIELD_STATE: IosShieldState = {
  shieldActive: false,
  scheduleActive: false,
  selection: null,
  deadlineEpochMs: null,
  verifiedAt: null,
  source: "module_absent",
};

function unavailable(action: string): AivoFocusError {
  return new AivoFocusError(
    "E_FC_UNAVAILABLE",
    `${action} requires the iOS AivoFocus native module, which is not present ` +
      "on this platform (Android / Expo Go / web preview).",
  );
}

/**
 * Build the typed, null-safe API. `native` is null on Android, Expo Go and
 * web preview — every query then answers honestly and every action rejects
 * with E_FC_UNAVAILABLE.
 */
export function createAivoFocusApi(native: AivoFocusNativeModule | null): AivoFocusApi {
  async function call<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      throw toAivoFocusError(error);
    }
  }

  return {
    isNativeAvailable(): boolean {
      return native !== null;
    },

    async getCapability(): Promise<IosFocusCapabilityResult> {
      if (!native) {
        return {
          capability: "unavailable",
          status: "unsupported",
          authorization: "notDetermined",
          guidedAccess: "not_configured",
          selection: null,
          supportsFamilyControls: false,
          lastShieldTestAt: null,
          lastShieldTestPassed: null,
        };
      }
      return call(async () => sanitizeCapability(await native.getCapability()));
    },

    async requestAuthorization(mode: "child" | "individual"): Promise<IosFocusAuthorizationStatus> {
      if (mode !== "child" && mode !== "individual") {
        throw new AivoFocusError(
          "E_INVALID_ARGUMENT",
          `requestAuthorization mode must be "child" or "individual", got ${String(mode)}`,
        );
      }
      if (!native) throw unavailable("requestAuthorization");
      return call(async () => parseAuthorization(await native.requestAuthorization(mode)));
    },

    async getAuthorizationStatus(): Promise<IosFocusAuthorizationStatus> {
      if (!native) return "notDetermined";
      return call(async () => parseAuthorization(await native.getAuthorizationStatus()));
    },

    async presentActivityPicker(): Promise<FocusSelectionCounts> {
      if (!native) throw unavailable("presentActivityPicker");
      return call(async () => sanitizeCounts(await native.presentActivityPicker()));
    },

    async getSelectionCounts(): Promise<FocusSelectionCounts | null> {
      if (!native) return null;
      return call(async () => sanitizeCountsOrNull(await native.getSelectionCounts()));
    },

    async clearSelection(): Promise<void> {
      if (!native) return;
      return call(async () => {
        await native.clearSelection();
      });
    },

    async startShieldedInterval(options: { deadlineEpochMs: number }): Promise<IosShieldState> {
      const deadline = options?.deadlineEpochMs;
      if (typeof deadline !== "number" || !Number.isFinite(deadline)) {
        throw new AivoFocusError(
          "E_INVALID_ARGUMENT",
          "startShieldedInterval requires a finite deadlineEpochMs",
        );
      }
      if (deadline <= Date.now()) {
        throw new AivoFocusError(
          "E_INVALID_ARGUMENT",
          "startShieldedInterval deadlineEpochMs must be in the future",
        );
      }
      if (!native) throw unavailable("startShieldedInterval");
      return call(async () =>
        sanitizeShieldState(await native.startShieldedInterval({ deadlineEpochMs: deadline })),
      );
    },

    async stopShieldedInterval(): Promise<IosShieldState> {
      // Module absent ⇒ no shield can ever have been asserted on this
      // install; report that honestly instead of pretending a verified clear.
      if (!native) return MODULE_ABSENT_SHIELD_STATE;
      return call(async () => sanitizeShieldState(await native.stopShieldedInterval()));
    },

    async getShieldState(): Promise<IosShieldState> {
      if (!native) return MODULE_ABSENT_SHIELD_STATE;
      return call(async () => sanitizeShieldState(await native.getShieldState()));
    },

    async runShieldTest(): Promise<IosShieldTestResult> {
      if (!native) throw unavailable("runShieldTest");
      return call(async () => sanitizeShieldTest(await native.runShieldTest()));
    },

    async getGuidedAccessState(): Promise<GuidedAccessState> {
      if (!native) return "not_configured";
      return call(async () => parseGuidedAccess(await native.getGuidedAccessState()));
    },

    subscribeGuidedAccess(callback: (state: GuidedAccessState) => void): GuidedAccessSubscription {
      if (!native) {
        // Nothing will ever fire; a no-op subscription keeps callers simple.
        return { remove() {} };
      }
      const subscription = native.addListener("onGuidedAccessChange", (event) => {
        const state = event?.state;
        if (
          typeof state === "string" &&
          (GUIDED_ACCESS_STATES as readonly string[]).includes(state)
        ) {
          callback(state as GuidedAccessState);
        }
        // Malformed events are dropped — never fabricate a state.
      });
      return {
        remove() {
          subscription.remove();
        },
      };
    },

    async requestSupervisedSingleAppMode(): Promise<IosSingleAppModeResult> {
      if (!native) throw unavailable("requestSupervisedSingleAppMode");
      const result = await call(async () =>
        sanitizeSingleAppMode(await native.requestSupervisedSingleAppMode()),
      );
      if (!result.engaged) {
        // Belt and braces: the native layer rejects E_NOT_SUPERVISED itself;
        // if it ever resolves without engaging, refuse to report success.
        throw new AivoFocusError(
          "E_NOT_SUPERVISED",
          "The OS did not engage Single App Mode — this device is not " +
            "supervised or AIVO is not authorized for autonomous Single App Mode.",
        );
      }
      return result;
    },

    async endSupervisedSingleAppMode(): Promise<IosSingleAppModeResult> {
      if (!native) throw unavailable("endSupervisedSingleAppMode");
      return call(async () => sanitizeSingleAppMode(await native.endSupervisedSingleAppMode()));
    },

    async reconcile(): Promise<IosFocusReconciliation | null> {
      if (!native) return null;
      return call(async () => sanitizeReconciliation(await native.reconcile()));
    },
  };
}
