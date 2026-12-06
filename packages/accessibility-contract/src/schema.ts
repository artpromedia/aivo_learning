/**
 * Zod validation for the accessibility contract: the web BFF entry.
 *
 * Separated from `./index` so the React Native bundle (which imports only the
 * zero-dependency `index`) never pulls in Zod. The schema is built FROM the
 * canonical constants in `./index`, so the validated shape can never drift from
 * the declared type.
 */
import { z } from "zod";
import {
  AAC_INPUT_METHODS,
  ACCESSIBILITY_DEFAULTS,
  ACCESS_SUPPORT_DEFAULTS,
  MAX_AAC_SCAN_DELAY_MS,
  MAX_DWELL_MS,
  MAX_READ_ALOUD_RATE,
  MIN_AAC_SCAN_DELAY_MS,
  MIN_DWELL_MS,
  MIN_READ_ALOUD_RATE,
  isSignLanguageCode,
  type AccessSupportSettings,
  type AccessibilityProfile,
} from "./index.js";

// `satisfies` guarantees, at compile time, that this shape has exactly the keys
// of AccessibilityProfile: add a field to the type without a validator (or
// vice-versa) and the build fails. This is the drift guard.
const shape = {
  reducedMotion: z.boolean(),
  highContrast: z.boolean(),
  largeText: z.boolean(),
  dyslexiaFriendlyFont: z.boolean(),
  visualSupports: z.boolean(),
  audioFirst: z.boolean(),
  captionsAlwaysOn: z.boolean(),
  readAloud: z.boolean(),
  calmAudioCues: z.boolean(),
  hapticsEnabled: z.boolean(),
  quietCelebration: z.boolean(),
  shorterSteps: z.boolean(),
  extraHints: z.boolean(),
  breakReminders: z.boolean(),
  extraWaitTime: z.boolean(),
  keyboardOptimized: z.boolean(),
  aacEnabled: z.boolean(),
  aacInputMethod: z.enum(AAC_INPUT_METHODS),
  aacScanDelayMs: z.number().int().min(MIN_AAC_SCAN_DELAY_MS).max(MAX_AAC_SCAN_DELAY_MS),
} satisfies Record<keyof AccessibilityProfile, z.ZodTypeAny>;

export const AccessibilityProfileSchema = z.object(shape).strict();

/**
 * Partial + strict patch schema for PATCH requests: every field optional,
 * unknown keys rejected. This is the single validator the web accessibility
 * BFF route should use.
 */
export const AccessibilityPatchSchema = z.object(shape).partial().strict();

export type AccessibilityPatch = Partial<AccessibilityProfile>;

/** Apply a validated patch onto a base profile, falling back to defaults. */
export function applyAccessibilityPatch(
  base: AccessibilityProfile | undefined,
  patch: AccessibilityPatch,
): AccessibilityProfile {
  return { ...ACCESSIBILITY_DEFAULTS, ...(base ?? {}), ...patch };
}

/* ---------------------- Access support settings ----------------------- */

// Same drift guard as above: exactly the keys of AccessSupportSettings.
const supportShape = {
  lowStimulation: z.boolean(),
  photosensitive: z.boolean(),
  cviPresentation: z.boolean(),
  screenReader: z.boolean(),
  confirmBeforeSubmit: z.boolean(),
  dwellMs: z.number().int().min(MIN_DWELL_MS).max(MAX_DWELL_MS),
  readAloudRate: z.number().min(MIN_READ_ALOUD_RATE).max(MAX_READ_ALOUD_RATE),
  signLanguage: z
    .string()
    .refine(isSignLanguageCode, { message: "signLanguage must be a language code such as ase" })
    .nullable(),
} satisfies Record<keyof AccessSupportSettings, z.ZodTypeAny>;

export const AccessSupportSettingsSchema = z.object(supportShape).strict();

/** Partial + strict patch schema: every field optional, unknown keys rejected. */
export const AccessSupportPatchSchema = z.object(supportShape).partial().strict();

export type AccessSupportPatch = Partial<AccessSupportSettings>;

/**
 * Apply a validated patch onto stored settings, falling back to defaults.
 * This does not decide WHO may make the change: a route that accepts a
 * learner's patch calls `accessSupportClearViolations` first.
 */
export function applyAccessSupportPatch(
  base: AccessSupportSettings | undefined,
  patch: AccessSupportPatch,
): AccessSupportSettings {
  return { ...ACCESS_SUPPORT_DEFAULTS, ...(base ?? {}), ...patch };
}
