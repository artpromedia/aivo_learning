/**
 * Access support settings: the per-learner access and sensory settings the
 * web and mobile clients render from, added for the special-needs fix
 * (Phase 0).
 *
 * WHY A SIBLING TYPE and not more fields on `AccessibilityProfile`: every
 * boolean on `AccessibilityProfile` is, by a drift guard in the web learner
 * setup catalog, a toggle the learner can flip. That is right for "larger
 * text". It is wrong for `photosensitive`, which protects a child from a
 * seizure and must not be one tap away from off, and it is wrong for values
 * that are not toggles at all (a dwell time, a sign language). So these
 * settings live beside the profile, with their own field list, defaults and
 * merge rule, and the learner-setup guard is untouched.
 *
 * Field names match the leaves of `LearnerSupportProfile` in
 * `@aivo/aivo-intelligence-contracts` (access.dwellMs,
 * access.confirmBeforeSubmit, sensory.photosensitive, sensory.lowStimulation,
 * sensory.readAloudRate, communication.signLanguage), so a server maps one to
 * the other without a rename table.
 *
 * ZERO-dependency, like `./index`: no Zod, no React, and no import from
 * `./index` either (which re-exports this module), so there is no cycle to
 * reason about. Zod validation is in `./schema`.
 */

/** Bounds for dwell selection (eye gaze, head pointer), in milliseconds. */
export const MIN_DWELL_MS = 300;
export const MAX_DWELL_MS = 5000;
/** Matches the head-pointer default in `@aivo/aac-bridge`. */
export const DEFAULT_DWELL_MS = 900;

export function clampDwellMs(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_DWELL_MS;
  return Math.max(MIN_DWELL_MS, Math.min(MAX_DWELL_MS, Math.round(value)));
}

/**
 * Bounds for the read-aloud rate. Equal to the TTS speed bounds in `./index`
 * (a test keeps them equal); redeclared here only to keep this module free
 * of imports.
 */
export const MIN_READ_ALOUD_RATE = 0.5;
export const MAX_READ_ALOUD_RATE = 1.5;
export const DEFAULT_READ_ALOUD_RATE = 1;

export function clampReadAloudRate(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_READ_ALOUD_RATE;
  return Math.max(MIN_READ_ALOUD_RATE, Math.min(MAX_READ_ALOUD_RATE, value));
}

/**
 * Sign languages a setup screen can offer by name. The setting itself
 * accepts any well-formed language code (see {@link isSignLanguageCode}), so
 * a family is never limited to this list. Codes are ISO 639-3.
 */
export const COMMON_SIGN_LANGUAGES = [
  { code: "ase", label: "American Sign Language (ASL)" },
  { code: "bfi", label: "British Sign Language (BSL)" },
  { code: "mfs", label: "Mexican Sign Language (LSM)" },
  { code: "ssp", label: "Spanish Sign Language (LSE)" },
  { code: "fsl", label: "French Sign Language (LSF)" },
  { code: "asf", label: "Australian Sign Language (Auslan)" },
] as const;

const SIGN_LANGUAGE_CODE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8}){0,3}$/;

/** A language code such as `ase` or `sgn-US`. Never throws. */
export function isSignLanguageCode(value: unknown): value is string {
  return typeof value === "string" && SIGN_LANGUAGE_CODE.test(value);
}

export interface AccessSupportSettings {
  /**
   * Low-stimulation presentation everywhere in a lesson: no confetti, no
   * decorative animation, no sound effects, no dense backgrounds.
   */
  lowStimulation: boolean;
  /**
   * Photosensitivity. PROTECTIVE: nothing flashes, strobes or
   * auto-plays for this learner. Once on, only an adult turns it off.
   */
  photosensitive: boolean;
  /**
   * Cortical visual impairment presentation: one high-salience colour per
   * target, a plain background, reduced clutter. PROTECTIVE in the same
   * sense: a child who needs it may not be able to find the control to turn
   * it back on.
   */
  cviPresentation: boolean;
  /**
   * The learner uses a screen reader. Clients choose the non-visual twin of
   * an interaction (never a step that can only be completed by sight).
   */
  screenReader: boolean;
  /** Ask "is this your answer?" before any answer is submitted. */
  confirmBeforeSubmit: boolean;
  /** Dwell time before a gaze or head-pointer target selects, ms. */
  dwellMs: number;
  /** Read-aloud rate; 1 is normal speed. */
  readAloudRate: number;
  /** The learner's sign language, as a language code; null when not used. */
  signLanguage: string | null;
}

export const ACCESS_SUPPORT_FIELDS = [
  "lowStimulation",
  "photosensitive",
  "cviPresentation",
  "screenReader",
  "confirmBeforeSubmit",
  "dwellMs",
  "readAloudRate",
  "signLanguage",
] as const satisfies readonly (keyof AccessSupportSettings)[];

/** Applied when nothing is stored for a learner. */
export const ACCESS_SUPPORT_DEFAULTS: AccessSupportSettings = {
  lowStimulation: false,
  photosensitive: false,
  cviPresentation: false,
  screenReader: false,
  confirmBeforeSubmit: false,
  dwellMs: DEFAULT_DWELL_MS,
  readAloudRate: DEFAULT_READ_ALOUD_RATE,
  signLanguage: null,
};

/** Settings whose value is a boolean. */
export const ACCESS_SUPPORT_BOOLEAN_FIELDS = [
  "lowStimulation",
  "photosensitive",
  "cviPresentation",
  "screenReader",
  "confirmBeforeSubmit",
] as const satisfies readonly (keyof AccessSupportSettings)[];
export type AccessSupportBooleanField = (typeof ACCESS_SUPPORT_BOOLEAN_FIELDS)[number];

/**
 * Settings a learner, a device or an assessment may turn ON, and only an
 * adult may turn OFF. Adding protection always wins at once; removing it is
 * an adult's decision.
 */
export const ACCESS_SUPPORT_PROTECTIVE_FIELDS = [
  "photosensitive",
  "cviPresentation",
] as const satisfies readonly AccessSupportBooleanField[];

/**
 * Supports a learner may not turn off by themselves (a plan or an adult
 * required them). Only `true` is representable, as in `RequiredSupportFloor`.
 */
export type AccessSupportFloor = Partial<Record<AccessSupportBooleanField, true>>;

export interface AccessSupportLayers {
  floor: AccessSupportFloor;
  /** The stored settings. */
  persistent: Partial<AccessSupportSettings>;
  /** Session-only choices the learner made just now. */
  session: Partial<AccessSupportSettings>;
}

function isProtective(field: AccessSupportBooleanField): boolean {
  return (ACCESS_SUPPORT_PROTECTIVE_FIELDS as readonly string[]).includes(field);
}

/**
 * Resolve the effective settings: defaults, then persistent, then session;
 * then every floor field and every protective field that is on in the
 * stored settings is forced back on; then the numbers are clamped and a
 * malformed sign-language code is dropped. No ordering of the layers can
 * remove a required or protective support. Never throws.
 */
export function mergeAccessSupportSettings(layers: AccessSupportLayers): AccessSupportSettings {
  const merged: AccessSupportSettings = {
    ...ACCESS_SUPPORT_DEFAULTS,
    ...layers.persistent,
    ...layers.session,
  };
  for (const field of ACCESS_SUPPORT_BOOLEAN_FIELDS) {
    const required = layers.floor[field] === true;
    const protectedOn = isProtective(field) && layers.persistent[field] === true;
    merged[field] = required || protectedOn ? true : merged[field] === true;
  }
  merged.dwellMs = clampDwellMs(merged.dwellMs);
  merged.readAloudRate = clampReadAloudRate(merged.readAloudRate);
  merged.signLanguage = isSignLanguageCode(merged.signLanguage) ? merged.signLanguage : null;
  return merged;
}

/**
 * The settings a learner's patch tries to switch OFF that need an adult: a
 * floor field, or a protective field that is on in the stored settings.
 * Returned in {@link ACCESS_SUPPORT_FIELDS} order so a server can answer
 * `{ error: "adult_approval_required", fields }`. A patch that only adds
 * support returns an empty array.
 */
export function accessSupportClearViolations(
  stored: Partial<AccessSupportSettings>,
  patch: Partial<AccessSupportSettings>,
  floor: AccessSupportFloor = {},
): AccessSupportBooleanField[] {
  const violations: AccessSupportBooleanField[] = [];
  for (const field of ACCESS_SUPPORT_BOOLEAN_FIELDS) {
    if (patch[field] !== false) continue;
    if (floor[field] === true || (isProtective(field) && stored[field] === true)) {
      violations.push(field);
    }
  }
  return violations;
}

/**
 * Whether low-stimulation presentation applies. It applies when the setting
 * is on, and also for a photosensitive learner and under CVI presentation:
 * the same rule `presentationFor` uses on the server, so a client that has
 * only these settings reaches the same answer.
 */
export function lowStimulationApplies(
  settings: Pick<AccessSupportSettings, "lowStimulation" | "photosensitive" | "cviPresentation">,
): boolean {
  return settings.lowStimulation || settings.photosensitive || settings.cviPresentation;
}
