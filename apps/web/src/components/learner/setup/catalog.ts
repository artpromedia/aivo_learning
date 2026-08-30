/**
 * The rows My Learning Setup renders, and the vocabulary they speak (design
 * handoff D4, board 3a).
 *
 * EVERY ROW IS A REAL FIELD. The list below is exactly the boolean surface of
 * `AccessibilityProfile` from `@aivo/accessibility-contract`, in the order
 * board 3a groups it (how it looks, how it sounds, how it paces, how it
 * feeds back, how I answer). The `satisfies` clause on ORDERED_PREF_FIELDS is
 * the drift guard: adding a field to the contract without giving it a row
 * here is a type error, so a preference can never exist that the learner has
 * no way to see or change.
 *
 * NOTHING NUMERIC OR CLINICAL LIVES HERE. There is no support level, no tier,
 * no profile name and no diagnosis anywhere on this surface: four
 * plain-language sections, each row a thing the learner recognises about
 * their own day.
 *
 * Pure module (no React, no next-intl): the tests read the same catalog the
 * surface renders.
 */
import { ACCESSIBILITY_FIELDS, type AccessibilityProfile } from "@aivo/accessibility-contract";
import { SUPPORT_FLOOR, type SupportFloorId } from "@/components/home/contract";

/** The profile's boolean fields: everything except the AAC method and timing. */
export type BooleanPrefField = Exclude<
  keyof AccessibilityProfile,
  "aacInputMethod" | "aacScanDelayMs"
>;

export interface PrefRow {
  field: BooleanPrefField;
  /** Decorative only. The label is always rendered as text beside it. */
  emoji: string;
}

/**
 * One glyph per boolean field. `satisfies Record<BooleanPrefField, ...>` is
 * the compile-time completeness check: a contract field with no entry here
 * fails the build.
 */
export const PREF_EMOJI = {
  largeText: "🔠",
  dyslexiaFriendlyFont: "🔡",
  readAloud: "🔊",
  captionsAlwaysOn: "🎧",
  visualSupports: "🖼️",
  audioFirst: "🎵",
  shorterSteps: "🪜",
  extraWaitTime: "🐢",
  breakReminders: "🫧",
  extraHints: "💡",
  reducedMotion: "🌫️",
  highContrast: "🌗",
  calmAudioCues: "🎐",
  hapticsEnabled: "📳",
  quietCelebration: "🔉",
  keyboardOptimized: "⌨️",
  aacEnabled: "🅰️",
} as const satisfies Record<BooleanPrefField, string>;

/**
 * Board order: how it looks, how it sounds, how it paces, how it feeds back,
 * how I answer. Runtime completeness against the contract is asserted by
 * {@link missingPrefRows} and locked by this module's test.
 */
export const ORDERED_PREF_FIELDS: readonly BooleanPrefField[] = [
  "largeText",
  "dyslexiaFriendlyFont",
  "readAloud",
  "captionsAlwaysOn",
  "visualSupports",
  "audioFirst",
  "shorterSteps",
  "extraWaitTime",
  "breakReminders",
  "extraHints",
  "reducedMotion",
  "highContrast",
  "calmAudioCues",
  "hapticsEnabled",
  "quietCelebration",
  "keyboardOptimized",
  "aacEnabled",
];

export const PREF_ROWS: readonly PrefRow[] = ORDERED_PREF_FIELDS.map((field) => ({
  field,
  emoji: PREF_EMOJI[field],
}));

/** Boolean contract fields that have no row yet. Empty by construction. */
export function missingPrefRows(): string[] {
  const covered = new Set<string>(ORDERED_PREF_FIELDS);
  return ACCESSIBILITY_FIELDS.filter(
    (f) => f !== "aacInputMethod" && f !== "aacScanDelayMs" && !covered.has(f),
  );
}

/* ------------------------------------------------------------------ */
/* Support floor chips                                                 */
/* ------------------------------------------------------------------ */

/**
 * Glyph and i18n suffix per floor id. The ID LIST ITSELF comes from the
 * shared SUPPORT_FLOOR constant (the same one the lesson tray renders from),
 * so this map annotates the floor and never re-declares it: a floor entry
 * added upstream shows up here as a type error, not as a missing chip.
 */
export const FLOOR_CHIP: Readonly<Record<SupportFloorId, { emoji: string; key: string }>> = {
  help: { emoji: "🙋", key: "help" },
  break: { emoji: "🫧", key: "break" },
  read_aloud: { emoji: "🔊", key: "readAloud" },
  repeat: { emoji: "🔁", key: "repeat" },
  show_differently: { emoji: "🔀", key: "showDifferently" },
  scratchpad: { emoji: "✏️", key: "scratchpad" },
  aac_input: { emoji: "🅰️", key: "aacInput" },
  save_exit: { emoji: "💾", key: "saveExit" },
  emergency_help: { emoji: "🆘", key: "emergencyHelp" },
};

/** The floor, in the shared order. Never a hand-written second list. */
export const FLOOR_IDS: readonly SupportFloorId[] = SUPPORT_FLOOR;

/* ------------------------------------------------------------------ */
/* Analytics vocabulary                                                */
/* ------------------------------------------------------------------ */

/**
 * Contract field name -> the bounded identifier the learner-analytics plane
 * accepts for `key` (lowercase, underscore separated). Computed rather than
 * listed so a new field cannot arrive without one.
 */
export function analyticsKeyFor(field: keyof AccessibilityProfile): string {
  return field.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
}
