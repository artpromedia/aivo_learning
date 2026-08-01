/**
 * AIVO Focus native surface — thin, null-safe wrapper over the iOS Family
 * Controls module (the iOS side of AIVO Focus device protection).
 *
 * PLATFORM DIFFERENCE (deliberate, documented — mirror of lesson-lock):
 *  - iOS 16+ dev/release builds: real Screen Time shielding via
 *    FamilyControls + ManagedSettings + DeviceActivity, plus Guided Access
 *    observation and (supervised devices only) autonomous Single App Mode.
 *    UI copy may claim "Shielding the apps you chose" ONLY after the OS
 *    verified it — and NEVER Single App Mode on unsupervised devices.
 *  - Android: device protection is the lesson-lock module (Lock Task /
 *    screen pinning); this wrapper resolves honest "unavailable" results.
 *  - Expo Go / web preview: module absent → honest "unavailable" no-ops.
 *
 * PRIVACY: the FamilyActivity selection (app/category/website identities)
 * lives ONLY in native App Group storage (group.com.aivolearning.aivo.focus).
 * This surface exposes counts, booleans and timestamps — nothing else — and
 * re-validates every native payload (see src/surface.ts).
 */
import { requireOptionalNativeModule } from "expo-modules-core";

import { createAivoFocusApi, type AivoFocusNativeModule } from "./src/surface";

export type {
  AivoFocusApi,
  AivoFocusErrorCode,
  AivoFocusNativeModule,
  FocusSelectionCounts,
  GuidedAccessState,
  GuidedAccessSubscription,
  IosFocusAuthorizationStatus,
  IosFocusCapability,
  IosFocusCapabilityResult,
  IosFocusCapabilityStatus,
  IosFocusReconciliation,
  IosShieldState,
  IosShieldTestResult,
  IosSingleAppModeResult,
} from "./src/surface";
export {
  AivoFocusError,
  AIVO_FOCUS_ERROR_CODES,
  GUIDED_ACCESS_STATES,
  IOS_FOCUS_AUTHORIZATION_STATUSES,
  IOS_FOCUS_CAPABILITIES,
  IOS_FOCUS_CAPABILITY_STATUSES,
  isAivoFocusErrorCode,
  toAivoFocusError,
} from "./src/surface";

const native = requireOptionalNativeModule<AivoFocusNativeModule>("AivoFocus");

const api = createAivoFocusApi(native);

/** True when the native module is present (iOS dev/release build). */
export const isNativeAvailable = api.isNativeAvailable;
/** Honest capability snapshot — every field comes from an OS query. */
export const getCapability = api.getCapability;
/** FamilyControls AuthorizationCenter request ('child' | 'individual'). */
export const requestAuthorization = api.requestAuthorization;
export const getAuthorizationStatus = api.getAuthorizationStatus;
/** Apple's FamilyActivityPicker; selection persists natively, COUNTS return. */
export const presentActivityPicker = api.presentActivityPicker;
export const getSelectionCounts = api.getSelectionCounts;
export const clearSelection = api.clearSelection;
/** Assert shields + DeviceActivity schedule until the given deadline. */
export const startShieldedInterval = api.startShieldedInterval;
/** Clear shields + schedule with verify-after-clear (rejects if any remain). */
export const stopShieldedInterval = api.stopShieldedInterval;
export const getShieldState = api.getShieldState;
/** Programmatic shield test (assert → verify → extension marker → restore). */
export const runShieldTest = api.runShieldTest;
export const getGuidedAccessState = api.getGuidedAccessState;
export const subscribeGuidedAccess = api.subscribeGuidedAccess;
/** Autonomous Single App Mode — honest E_NOT_SUPERVISED unless the OS engages it. */
export const requestSupervisedSingleAppMode = api.requestSupervisedSingleAppMode;
export const endSupervisedSingleAppMode = api.endSupervisedSingleAppMode;
/** App ↔ extension reconciliation (lazy deadline expiry included). */
export const reconcile = api.reconcile;
