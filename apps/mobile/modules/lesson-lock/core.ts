/**
 * Lesson Lock structured core — pure result/typing layer between the native
 * Android module and JS callers. NO expo imports so it runs under plain
 * `node --experimental-strip-types` (tested in
 * apps/mobile/src/__tests__/lesson-lock-structured.test.ts); index.ts wires
 * the real native module in.
 *
 * HONESTY CONTRACT (defense in depth, mirrors the Kotlin side):
 *  - `verified` and `capability` are ALWAYS recomputed here from the
 *    OS-queried lockTaskModeState the native layer returns — a native (or
 *    stale/garbled) claim of success is never trusted over the queried state.
 *  - LOCK_TASK_MODE_PINNED is never presented as LOCKED / managed lock task.
 *  - A missing native module yields honest `unavailable` results, never a
 *    simulated success.
 *  - Release failures surface as typed errors (LessonLockReleaseError);
 *    callers re-query via getLockState().
 *
 * String enums below align string-for-string with @aivo/focus-contract
 * (packages/focus-contract/src/capability.ts); the alignment is enforced at
 * runtime by lesson-lock-structured.test.ts.
 *
 * PRIVACY: everything in these results is device-local hardware/OS state —
 * booleans, enum strings, versions, timestamps. No app identities, no usage
 * history, nothing that must not leave the device.
 */

/** Mirror of @aivo/focus-contract AndroidLockTaskModeState. */
export type AndroidLockTaskModeState =
  | "LOCK_TASK_MODE_NONE"
  | "LOCK_TASK_MODE_PINNED"
  | "LOCK_TASK_MODE_LOCKED";

export const ANDROID_LOCK_TASK_MODE_STATES: readonly AndroidLockTaskModeState[] = [
  "LOCK_TASK_MODE_NONE",
  "LOCK_TASK_MODE_PINNED",
  "LOCK_TASK_MODE_LOCKED",
];

/** Mirror of @aivo/focus-contract FocusCapability. */
export type FocusCapability =
  | "aivoos_verified"
  | "managed_android_lock_task"
  | "android_screen_pinning"
  | "ios_family_controls"
  | "ios_family_controls_guided_access"
  | "ios_supervised_single_app"
  | "in_app_focus_only"
  | "unavailable";

export const FOCUS_CAPABILITY_VALUES: readonly FocusCapability[] = [
  "aivoos_verified",
  "managed_android_lock_task",
  "android_screen_pinning",
  "ios_family_controls",
  "ios_family_controls_guided_access",
  "ios_supervised_single_app",
  "in_app_focus_only",
  "unavailable",
];

/** Legacy mode strings (pre-structured API); kept for existing callers. */
export type LessonLockMode = "lock_task" | "screen_pinning" | "unavailable";

/** Typed error codes. E_LESSON_LOCK_START / E_LESSON_LOCK_STOP are the
 *  pre-existing native codes, preserved; the rest are new structured codes. */
export type FocusErrorCode =
  | "E_NO_ACTIVITY"
  | "E_LESSON_LOCK_START"
  | "E_LESSON_LOCK_STOP"
  | "E_LOCK_VERIFY_FAILED"
  | "E_RELEASE_VERIFY_FAILED"
  | "E_MODULE_ABSENT";

export const FOCUS_ERROR_CODES: readonly FocusErrorCode[] = [
  "E_NO_ACTIVITY",
  "E_LESSON_LOCK_START",
  "E_LESSON_LOCK_STOP",
  "E_LOCK_VERIFY_FAILED",
  "E_RELEASE_VERIFY_FAILED",
  "E_MODULE_ABSENT",
];

export interface ProvisioningExtras {
  enrollmentCode: string;
  apiBase: string;
  /**
   * Which redemption door the code is for (`aivoEnrollmentKind` in the admin
   * extras). Absent or empty: the AIVO Pad enrollment.
   */
  enrollmentKind?: string;
}

export interface DeviceIdentity {
  serial: string;
  model: string;
}

/**
 * The owning session's binding, persisted NATIVELY at engage (audit F09) so
 * deadline cleanup does not depend on JavaScript staying alive. The deadline
 * is the session's absolute wall-clock end (epoch ms); null = no native
 * expiry (the caller enforces duration itself).
 */
export interface FocusEngageSessionBinding {
  operationId: string;
  deadlineEpochMs: number | null;
}

/** Structured engage result. lockTaskModeState null = could not be queried. */
export interface FocusEngageResult {
  requestedMode: FocusCapability;
  isDeviceOwner: boolean;
  lockTaskModeState: AndroidLockTaskModeState | null;
  /** OS state satisfies the requested mode — queried, never assumed. */
  verified: boolean;
  capability: FocusCapability;
  errorCode: FocusErrorCode | null;
  recoverable: boolean;
  timestampMs: number;
  deviceIdentity: DeviceIdentity | null;
  androidVersion: string | null;
  appBuild: string | null;
  aivoosVersion: string | null;
  securityPatch: string | null;
}

/**
 * Durable evidence of the last REAL protection self-test, as the native
 * store reports it — already invalidated (null) when the app build,
 * security patch, or device-owner status changed since the test ran.
 * `passed` is whatever the test observed; nothing in this layer upgrades it.
 */
export interface FocusTestEvidence {
  testedAtMs: number;
  passed: boolean;
  capability: FocusCapability | null;
}

/**
 * Point-in-time capability snapshot (audit F09): a plain read available
 * BEFORE any engage and after every cold start. OS identity strings
 * describe the build — they are never management provenance (the server
 * derives that from trusted enrollment).
 */
export interface NativeCapabilitySnapshot {
  isDeviceOwner: boolean;
  lockTaskPermitted: boolean;
  lockTaskModeState: AndroidLockTaskModeState | null;
  offeredCapability: FocusCapability;
  androidVersion: string | null;
  securityPatch: string | null;
  appBuild: string | null;
  aivoosVersion: string | null;
  deviceIdentity: DeviceIdentity | null;
  focusTestEvidence: FocusTestEvidence | null;
  timestampMs: number;
}

/** Outcome of settling the persisted native session against reality. */
export interface NativeReconcileOutcome {
  hadRecord: boolean;
  expired: boolean;
  policyRestored: boolean;
  lockReleased: boolean;
  operationId: string | null;
  lockTaskModeState: AndroidLockTaskModeState | null;
}

/** Structured release result. `released` = stop was issued without a native
 *  throw; `verified` = the OS reports LOCK_TASK_MODE_NONE afterwards. */
export interface FocusReleaseResult {
  released: boolean;
  lockTaskModeState: AndroidLockTaskModeState | null;
  verified: boolean;
  errorCode: FocusErrorCode | null;
  recoverable: boolean;
  timestampMs: number;
}

/**
 * Point-in-time lock state. `capability` is the mechanism this device state
 * supports right now (device owner → managed lock task; other Android →
 * screen pinning; no module → unavailable) — the ENGAGEMENT truth is always
 * `lockTaskModeState`, returned alongside, never this field alone.
 */
export interface LockState {
  isDeviceOwner: boolean;
  lockTaskModeState: AndroidLockTaskModeState | null;
  capability: FocusCapability;
}

/** Managed-provisioning verification (Android Enterprise QR setup flow). */
export interface ManagedProvisioningState {
  isDeviceOwner: boolean;
  adminComponent: string | null;
  lockTaskPermitted: boolean;
}

/** Payload of the native 'lockStateChanged' event. */
export interface LockStateChangedEvent {
  lockTaskModeState: AndroidLockTaskModeState;
  isDeviceOwner: boolean;
  capability: FocusCapability;
  timestampMs: number;
}

/** Native surface (Android module "LessonLock"). Structured functions are
 *  optional so a newer JS bundle degrades honestly on a stale native binary. */
export interface LessonLockNativeModule {
  isDeviceOwner(): boolean;
  isLockTaskActive(): boolean;
  startLessonLock(): Promise<LessonLockMode>;
  stopLessonLock(): Promise<void>;
  getProvisioningExtras(): ProvisioningExtras | null;
  clearProvisioningExtras(): void;
  getDeviceIdentity(): DeviceIdentity;
  engageFocus?(requestedMode: string): Promise<Record<string, unknown>>;
  engageFocusSession?(
    requestedMode: string,
    options: { operationId: string | null; deadlineEpochMs: number | null },
  ): Promise<Record<string, unknown>>;
  releaseFocus?(): Promise<Record<string, unknown>>;
  getLockState?(): Record<string, unknown>;
  verifyManagedProvisioning?(): Record<string, unknown>;
  getCapabilitySnapshot?(): Record<string, unknown>;
  recordFocusTestResult?(passed: boolean, capability: string): Record<string, unknown> | null;
  reconcileNativeSession?(): Promise<Record<string, unknown>>;
  addListener?(
    eventName: "lockStateChanged",
    listener: (event: LockStateChangedEvent) => void,
  ): { remove(): void };
}

/** Typed release failure. Callers re-query the truth via getLockState(). */
export class LessonLockReleaseError extends Error {
  readonly code: FocusErrorCode;

  constructor(code: FocusErrorCode, message: string) {
    super(message);
    this.name = "LessonLockReleaseError";
    this.code = code;
  }
}

/* ------------------------------------------------------------------ */
/* Pure mapping helpers                                                */
/* ------------------------------------------------------------------ */

export function normalizeLockTaskModeState(value: unknown): AndroidLockTaskModeState | null {
  return typeof value === "string" &&
    (ANDROID_LOCK_TASK_MODE_STATES as readonly string[]).includes(value)
    ? (value as AndroidLockTaskModeState)
    : null;
}

export function isFocusErrorCode(value: unknown): value is FocusErrorCode {
  return typeof value === "string" && (FOCUS_ERROR_CODES as readonly string[]).includes(value);
}

/**
 * Capability actually ENGAGED for a queried state. Unknown/NONE →
 * in_app_focus_only (the app keeps running with only its in-app guard).
 * PINNED maps to android_screen_pinning and NEVER to a managed/locked tier.
 */
export function engagedCapabilityFor(
  state: AndroidLockTaskModeState | null,
): FocusCapability {
  switch (state) {
    case "LOCK_TASK_MODE_LOCKED":
      return "managed_android_lock_task";
    case "LOCK_TASK_MODE_PINNED":
      return "android_screen_pinning";
    default:
      return "in_app_focus_only";
  }
}

/** Capability the device state OFFERS right now (see LockState docs). */
export function offeredCapabilityFor(
  state: AndroidLockTaskModeState | null,
  isDeviceOwner: boolean,
): FocusCapability {
  if (state === "LOCK_TASK_MODE_LOCKED") return "managed_android_lock_task";
  if (state === "LOCK_TASK_MODE_PINNED") return "android_screen_pinning";
  return isDeviceOwner ? "managed_android_lock_task" : "android_screen_pinning";
}

/** Does this OS state satisfy the requested mode? Managed/AivoOS requests are
 *  satisfied ONLY by LOCKED — PINNED is never accepted for them. */
export function stateSatisfiesRequest(
  requestedMode: FocusCapability,
  state: AndroidLockTaskModeState | null,
): boolean {
  if (state === null) return false;
  if (requestedMode === "aivoos_verified" || requestedMode === "managed_android_lock_task") {
    return state === "LOCK_TASK_MODE_LOCKED";
  }
  return state !== "LOCK_TASK_MODE_NONE";
}

function errorCodeOf(err: unknown, fallback: FocusErrorCode): FocusErrorCode {
  const code = (err as { code?: unknown } | null)?.code;
  return isFocusErrorCode(code) ? code : fallback;
}

function asBoolean(value: unknown): boolean {
  return value === true;
}

function asStringOrNull(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function asTimestamp(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : Date.now();
}

function asDeviceIdentity(value: unknown): DeviceIdentity | null {
  const raw = value as { serial?: unknown; model?: unknown } | null;
  if (!raw || typeof raw.serial !== "string") return null;
  return { serial: raw.serial, model: typeof raw.model === "string" ? raw.model : "" };
}

/**
 * Reconcile a raw native engage payload into an honest FocusEngageResult:
 * verified + capability are recomputed from the queried lockTaskModeState —
 * a native claim of success with a contradicting (or missing) state is
 * downgraded, never propagated.
 */
export function reconcileEngageResult(
  requestedMode: FocusCapability,
  raw: Record<string, unknown>,
): FocusEngageResult {
  const state = normalizeLockTaskModeState(raw.lockTaskModeState);
  const verified = stateSatisfiesRequest(requestedMode, state);
  const nativeError = isFocusErrorCode(raw.errorCode) ? raw.errorCode : null;
  const errorCode = verified ? null : nativeError ?? "E_LOCK_VERIFY_FAILED";
  return {
    requestedMode,
    isDeviceOwner: asBoolean(raw.isDeviceOwner),
    lockTaskModeState: state,
    verified,
    capability: engagedCapabilityFor(state),
    errorCode,
    recoverable: errorCode !== null,
    timestampMs: asTimestamp(raw.timestampMs),
    deviceIdentity: asDeviceIdentity(raw.deviceIdentity),
    androidVersion: asStringOrNull(raw.androidVersion),
    appBuild: asStringOrNull(raw.appBuild),
    aivoosVersion: asStringOrNull(raw.aivoosVersion),
    securityPatch: asStringOrNull(raw.securityPatch),
  };
}

function asFocusCapability(value: unknown): FocusCapability | null {
  return typeof value === "string" && (FOCUS_CAPABILITY_VALUES as readonly string[]).includes(value)
    ? (value as FocusCapability)
    : null;
}

/** Validate a raw native focus-test evidence map; null when unusable. */
export function normalizeFocusTestEvidence(raw: unknown): FocusTestEvidence | null {
  const obj = raw as Record<string, unknown> | null;
  if (!obj || typeof obj !== "object") return null;
  if (typeof obj.testedAtMs !== "number" || !Number.isFinite(obj.testedAtMs)) return null;
  return {
    testedAtMs: obj.testedAtMs,
    // Anything but an explicit true is a non-pass: garbled evidence must
    // never read as a passed test.
    passed: obj.passed === true,
    capability: asFocusCapability(obj.capability),
  };
}

/**
 * Validate a raw native capability snapshot. The offered capability is
 * recomputed here from the queried state + owner (defense in depth — a
 * garbled native claim never outranks the state it travels with).
 */
export function normalizeCapabilitySnapshot(raw: unknown): NativeCapabilitySnapshot | null {
  const obj = raw as Record<string, unknown> | null;
  if (!obj || typeof obj !== "object") return null;
  const owner = asBoolean(obj.isDeviceOwner);
  const state = normalizeLockTaskModeState(obj.lockTaskModeState);
  return {
    isDeviceOwner: owner,
    lockTaskPermitted: asBoolean(obj.lockTaskPermitted),
    lockTaskModeState: state,
    offeredCapability: offeredCapabilityFor(state, owner),
    androidVersion: asStringOrNull(obj.androidVersion),
    securityPatch: asStringOrNull(obj.securityPatch),
    appBuild: asStringOrNull(obj.appBuild),
    aivoosVersion: asStringOrNull(obj.aivoosVersion),
    deviceIdentity: asDeviceIdentity(obj.deviceIdentity),
    focusTestEvidence: normalizeFocusTestEvidence(obj.focusTestEvidence),
    timestampMs: asTimestamp(obj.timestampMs),
  };
}

/** Validate a raw native reconcile outcome; honest all-false when garbled. */
export function normalizeReconcileOutcome(raw: unknown): NativeReconcileOutcome {
  const obj = (raw ?? {}) as Record<string, unknown>;
  return {
    hadRecord: asBoolean(obj.hadRecord),
    expired: asBoolean(obj.expired),
    policyRestored: asBoolean(obj.policyRestored),
    lockReleased: asBoolean(obj.lockReleased),
    operationId: asStringOrNull(obj.operationId),
    lockTaskModeState: normalizeLockTaskModeState(obj.lockTaskModeState),
  };
}

/** Reconcile a raw native release payload; verified only when NONE. */
export function reconcileReleaseResult(raw: Record<string, unknown>): FocusReleaseResult {
  const state = normalizeLockTaskModeState(raw.lockTaskModeState);
  const verified = state === "LOCK_TASK_MODE_NONE";
  // Keep the module's own typed code when it supplied one: the durable
  // release-attempt ledger records it, and "the OS refused the stop" is a
  // different operator story than "the stop ran but verification failed".
  const nativeError = isFocusErrorCode(raw.errorCode) ? raw.errorCode : null;
  return {
    released: asBoolean(raw.released),
    lockTaskModeState: state,
    verified,
    errorCode: verified ? null : nativeError ?? "E_RELEASE_VERIFY_FAILED",
    recoverable: !verified,
    timestampMs: asTimestamp(raw.timestampMs),
  };
}

/** Validate a raw 'lockStateChanged' payload; null when unusable. */
export function normalizeLockStateEvent(raw: unknown): LockStateChangedEvent | null {
  const obj = raw as Record<string, unknown> | null;
  if (!obj) return null;
  const state = normalizeLockTaskModeState(obj.lockTaskModeState);
  if (state === null) return null;
  return {
    lockTaskModeState: state,
    isDeviceOwner: asBoolean(obj.isDeviceOwner),
    capability: engagedCapabilityFor(state),
    timestampMs: asTimestamp(obj.timestampMs),
  };
}

/* ------------------------------------------------------------------ */
/* Structured operations (native module injected for testability)      */
/* ------------------------------------------------------------------ */

function safeIsDeviceOwner(native: LessonLockNativeModule): boolean {
  try {
    return native.isDeviceOwner() === true;
  } catch {
    return false;
  }
}

/** The mode this device would be asked for (managed when device owner). */
export function inferRequestedMode(native: LessonLockNativeModule | null): FocusCapability {
  if (!native) return "unavailable";
  return safeIsDeviceOwner(native) ? "managed_android_lock_task" : "android_screen_pinning";
}

function moduleAbsentEngageResult(
  requestedMode: FocusCapability,
  capability: FocusCapability,
): FocusEngageResult {
  return {
    requestedMode,
    isDeviceOwner: false,
    lockTaskModeState: null,
    verified: false,
    capability,
    errorCode: "E_MODULE_ABSENT",
    recoverable: false,
    timestampMs: Date.now(),
    deviceIdentity: null,
    androidVersion: null,
    appBuild: null,
    aivoosVersion: null,
    securityPatch: null,
  };
}

/**
 * Structured engage. Never throws:
 *  - no native module → honest { capability: "unavailable", verified: false }
 *  - native module without engageFocus (stale binary) → honest
 *    in_app_focus_only (the app continues; existing call sites keep working
 *    through the legacy path instead)
 *  - native rejection → in_app_focus_only with the typed code preserved
 *
 * When a session binding is provided AND the native binary exposes
 * engageFocusSession, the binding (operationId + absolute deadline) is
 * persisted natively so expiry/cleanup survives a hung or dead JS thread
 * (audit F09). A stale binary silently lacks that safety — the engage still
 * works through engageFocus, and duration enforcement remains JS-side only,
 * exactly as it was before the native layer learned deadlines.
 */
export async function engageFocusWith(
  native: LessonLockNativeModule | null,
  requestedMode?: FocusCapability,
  session?: FocusEngageSessionBinding,
): Promise<FocusEngageResult> {
  const requested = requestedMode ?? inferRequestedMode(native);
  if (!native) return moduleAbsentEngageResult(requested, "unavailable");
  const engageSession = session && typeof native.engageFocusSession === "function"
    ? native.engageFocusSession.bind(native)
    : null;
  const engagePlain =
    typeof native.engageFocus === "function" ? native.engageFocus.bind(native) : null;
  const call = engageSession
    ? () =>
        engageSession(requested, {
          operationId: session?.operationId ?? null,
          deadlineEpochMs: session?.deadlineEpochMs ?? null,
        })
    : engagePlain
      ? () => engagePlain(requested)
      : null;
  if (!call) {
    return {
      ...moduleAbsentEngageResult(requested, "in_app_focus_only"),
      isDeviceOwner: safeIsDeviceOwner(native),
    };
  }
  try {
    const raw = await call();
    return reconcileEngageResult(requested, raw ?? {});
  } catch (err) {
    return {
      requestedMode: requested,
      isDeviceOwner: safeIsDeviceOwner(native),
      lockTaskModeState: null,
      verified: false,
      capability: "in_app_focus_only",
      errorCode: errorCodeOf(err, "E_LESSON_LOCK_START"),
      recoverable: true,
      timestampMs: Date.now(),
      deviceIdentity: null,
      androidVersion: null,
      appBuild: null,
      aivoosVersion: null,
      securityPatch: null,
    };
  }
}

/**
 * Durable capability snapshot (audit F09): a plain read, safe before any
 * engage and after every cold start. Null when the module is absent or the
 * native binary predates the snapshot — callers then compose what they can
 * from getLockState()/verifyManagedProvisioning() and report test evidence
 * as unknown, never as passed.
 */
export function getCapabilitySnapshotWith(
  native: LessonLockNativeModule | null,
): NativeCapabilitySnapshot | null {
  if (!native || typeof native.getCapabilitySnapshot !== "function") return null;
  try {
    return normalizeCapabilitySnapshot(native.getCapabilitySnapshot());
  } catch {
    return null;
  }
}

/**
 * Persist the outcome of a REAL protection self-test. `passed` is forwarded
 * exactly as observed; the native store keys it to the current app build +
 * security patch + device-owner status and invalidates it when they change.
 * Returns the evidence as future snapshots will report it, or null when the
 * native layer cannot store it (absent module / stale binary) — the caller
 * must then treat the test as unrecorded, not as passed.
 */
export function recordFocusTestResultWith(
  native: LessonLockNativeModule | null,
  passed: boolean,
  capability: FocusCapability,
): FocusTestEvidence | null {
  if (!native || typeof native.recordFocusTestResult !== "function") return null;
  try {
    return normalizeFocusTestEvidence(native.recordFocusTestResult(passed, capability));
  } catch {
    return null;
  }
}

/**
 * Ask the native layer to settle its persisted session state against
 * reality (expired deadline → release + policy restore). The honest
 * no-native fallback reports "no record": there is nothing persisted to
 * reconcile where there is no module.
 */
export async function reconcileNativeSessionWith(
  native: LessonLockNativeModule | null,
): Promise<NativeReconcileOutcome> {
  if (!native || typeof native.reconcileNativeSession !== "function") {
    return {
      hadRecord: false,
      expired: false,
      policyRestored: false,
      lockReleased: false,
      operationId: null,
      lockTaskModeState: null,
    };
  }
  try {
    return normalizeReconcileOutcome(await native.reconcileNativeSession());
  } catch {
    return {
      hadRecord: false,
      expired: false,
      policyRestored: false,
      lockReleased: false,
      operationId: null,
      lockTaskModeState: null,
    };
  }
}

/**
 * Structured release. Native failures REJECT with LessonLockReleaseError
 * (typed, never swallowed); the caller re-queries via getLockState(). A
 * resolved result may still carry verified=false when the OS reports the
 * lock is somehow still active — the caller sees the truth.
 */
export async function releaseFocusWith(
  native: LessonLockNativeModule | null,
): Promise<FocusReleaseResult> {
  if (!native) {
    // No native module ⇒ nothing this app engaged natively, but we also
    // cannot query the OS — released (nothing held) yet NOT verified.
    return {
      released: true,
      lockTaskModeState: null,
      verified: false,
      errorCode: "E_MODULE_ABSENT",
      recoverable: false,
      timestampMs: Date.now(),
    };
  }
  if (typeof native.releaseFocus === "function") {
    let raw: Record<string, unknown>;
    try {
      raw = (await native.releaseFocus()) ?? {};
    } catch (err) {
      throw new LessonLockReleaseError(
        errorCodeOf(err, "E_LESSON_LOCK_STOP"),
        (err as Error | null)?.message ?? "Lesson Lock release failed",
      );
    }
    return reconcileReleaseResult(raw);
  }
  // Stale native binary: fall back to the legacy stop, then verify with the
  // real (boolean) OS query the old surface does expose.
  try {
    await native.stopLessonLock();
  } catch (err) {
    throw new LessonLockReleaseError(
      errorCodeOf(err, "E_LESSON_LOCK_STOP"),
      (err as Error | null)?.message ?? "Lesson Lock release failed",
    );
  }
  let stillActive: boolean | null = null;
  try {
    stillActive = native.isLockTaskActive() === true;
  } catch {
    // The verify READ failed. That is not evidence of anything — reporting
    // "not active" here converted an exception into a positive verification,
    // which is exactly the class of lie the settlement primitive exists to
    // refuse. Unknown stays unknown.
    stillActive = null;
  }
  return {
    released: true,
    // The legacy surface cannot distinguish PINNED from LOCKED — report the
    // honest floor: NONE when confirmed inactive, unknown (null) otherwise.
    lockTaskModeState: stillActive === false ? "LOCK_TASK_MODE_NONE" : null,
    verified: stillActive === false,
    errorCode: stillActive === false ? null : "E_RELEASE_VERIFY_FAILED",
    recoverable: stillActive !== false,
    timestampMs: Date.now(),
  };
}

/** Current lock state; honest unavailable fallback when no module. */
export function getLockStateWith(native: LessonLockNativeModule | null): LockState {
  if (!native) {
    return { isDeviceOwner: false, lockTaskModeState: null, capability: "unavailable" };
  }
  if (typeof native.getLockState === "function") {
    try {
      const raw = native.getLockState() ?? {};
      const owner = asBoolean(raw.isDeviceOwner);
      const state = normalizeLockTaskModeState(raw.lockTaskModeState);
      return {
        isDeviceOwner: owner,
        lockTaskModeState: state,
        capability:
          state === null ? "in_app_focus_only" : offeredCapabilityFor(state, owner),
      };
    } catch {
      return { isDeviceOwner: false, lockTaskModeState: null, capability: "unavailable" };
    }
  }
  // Stale native binary: build from the legacy boolean surface. An active
  // lock cannot be classified PINNED vs LOCKED → state stays unknown (null).
  try {
    const owner = safeIsDeviceOwner(native);
    const active = native.isLockTaskActive() === true;
    return {
      isDeviceOwner: owner,
      lockTaskModeState: active ? null : "LOCK_TASK_MODE_NONE",
      capability: owner ? "managed_android_lock_task" : "android_screen_pinning",
    };
  } catch {
    return { isDeviceOwner: false, lockTaskModeState: null, capability: "unavailable" };
  }
}

/** Managed-provisioning verification; all-false fallback when unavailable. */
export function verifyManagedProvisioningWith(
  native: LessonLockNativeModule | null,
): ManagedProvisioningState {
  if (!native) return { isDeviceOwner: false, adminComponent: null, lockTaskPermitted: false };
  if (typeof native.verifyManagedProvisioning === "function") {
    try {
      const raw = native.verifyManagedProvisioning() ?? {};
      return {
        isDeviceOwner: asBoolean(raw.isDeviceOwner),
        adminComponent: asStringOrNull(raw.adminComponent),
        lockTaskPermitted: asBoolean(raw.lockTaskPermitted),
      };
    } catch {
      return { isDeviceOwner: false, adminComponent: null, lockTaskPermitted: false };
    }
  }
  return {
    isDeviceOwner: safeIsDeviceOwner(native),
    adminComponent: null,
    lockTaskPermitted: false,
  };
}

/* ------------------------------------------------------------------ */
/* Legacy API (delegates to the structured path; contract preserved)   */
/* ------------------------------------------------------------------ */

/**
 * LEGACY engage — resolves the MECHANISM string existing callers
 * (LessonLockProvider → lessonLockController) already understand:
 *  - verified LOCKED → "lock_task"; verified PINNED → "screen_pinning"
 *  - engagement attempted without a hard error but not yet OS-confirmed
 *    (e.g. Android's pinning confirmation dialog is still up) → the
 *    mechanism that was attempted, exactly as this API always reported it.
 *    This is the documented legacy-optimistic contract — the VERIFIED truth
 *    lives in engageFocus()/getLockState(), never here.
 *  - hard failure / module absent → "unavailable"
 */
export async function startLessonLockWith(
  native: LessonLockNativeModule | null,
): Promise<LessonLockMode> {
  if (!native) return "unavailable";
  if (typeof native.engageFocus !== "function") {
    // Stale native binary: the original native function keeps the old
    // callers working byte-for-byte.
    try {
      return await native.startLessonLock();
    } catch {
      return "unavailable";
    }
  }
  const requested = inferRequestedMode(native);
  const result = await engageFocusWith(native, requested);
  if (result.lockTaskModeState === "LOCK_TASK_MODE_LOCKED") return "lock_task";
  if (result.lockTaskModeState === "LOCK_TASK_MODE_PINNED") return "screen_pinning";
  if (result.errorCode === "E_LOCK_VERIFY_FAILED") {
    return requested === "managed_android_lock_task" ? "lock_task" : "screen_pinning";
  }
  return "unavailable";
}

/** LEGACY release — never throws into lesson UI (contract preserved). */
export async function stopLessonLockWith(native: LessonLockNativeModule | null): Promise<void> {
  if (!native) return;
  try {
    await releaseFocusWith(native);
  } catch {
    /* legacy contract: releasing must never throw into lesson UI */
  }
}
