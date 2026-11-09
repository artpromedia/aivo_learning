/**
 * Three-layer learner preference merge: the rule that lets a learner change
 * their own setup instantly without ever being able to silently remove a
 * support an adult put in place.
 *
 * The layers, lowest to highest:
 *   1. defaults    ACCESSIBILITY_DEFAULTS, everything off.
 *   2. persistent  the stored profile (assessment-svc learner_accessibility_prefs).
 *   3. session     session-only choices the learner made just now.
 * Then the FLOOR is re-applied over the result: every field the floor marks
 * as required is forced back on. Adding support always wins immediately;
 * turning a required support off never takes effect here. The server refuses
 * such a patch separately (see {@link floorViolations}), so the learner gets
 * an honest "an adult needs to say yes" instead of a change that appears to
 * work and quietly reverts.
 *
 * Zero-dependency and framework-free (no Zod, no React) so React Native can
 * import it through the package root exactly like the rest of `./index`.
 */
import { ACCESSIBILITY_DEFAULTS, ACCESSIBILITY_FIELDS, type AccessibilityProfile } from "./index.js";

/**
 * The supports a learner may not turn off by themselves. Only `true` is
 * representable: a floor states what MUST stay on, it never states what must
 * stay off, and there is no way to express "this learner may not have X".
 */
export type RequiredSupportFloor = Partial<Record<keyof AccessibilityProfile, true>>;

/** The three inputs {@link mergeLearnerPreferences} resolves into one profile. */
export interface LearnerPreferenceLayers {
  /** Adult/plan-required supports that cannot be switched off by the learner. */
  floor: RequiredSupportFloor;
  /** The learner's stored profile. */
  persistent: Partial<AccessibilityProfile>;
  /** Session-only choices, cleared when the learner ends the session. */
  session: Partial<AccessibilityProfile>;
}

/** Profile fields whose value is a boolean, so a floor can force them on. */
type BooleanProfileField = {
  [K in keyof AccessibilityProfile]-?: AccessibilityProfile[K] extends boolean ? K : never;
}[keyof AccessibilityProfile];

function isBooleanField(field: keyof AccessibilityProfile): field is BooleanProfileField {
  return typeof ACCESSIBILITY_DEFAULTS[field] === "boolean";
}

/**
 * Resolve the effective profile: defaults, then persistent, then session,
 * then the required-support floor forced back on top.
 *
 * The floor is applied LAST and unconditionally, so no ordering of the other
 * two layers can drop a required support. Non-boolean fields
 * (`aacInputMethod`, `aacScanDelayMs`) are never forced: a floor cannot pin a
 * method or a timing, only the presence of a support.
 */
export function mergeLearnerPreferences(layers: LearnerPreferenceLayers): AccessibilityProfile {
  const merged: AccessibilityProfile = {
    ...ACCESSIBILITY_DEFAULTS,
    ...layers.persistent,
    ...layers.session,
  };

  for (const field of ACCESSIBILITY_FIELDS) {
    if (layers.floor[field] !== true) continue;
    if (!isBooleanField(field)) continue;
    merged[field] = true;
  }

  return merged;
}

/**
 * The required supports a patch tries to switch OFF.
 *
 * Returns the offending keys in {@link ACCESSIBILITY_FIELDS} order (stable and
 * duplicate-free) so a server can answer with
 * `{ error: "adult_approval_required", fields }`. A patch that only adds
 * support, leaves a required field alone, or sets it to `true` again returns
 * an empty array: this reports refusals, never discourages changes.
 */
export function floorViolations(
  patch: Partial<AccessibilityProfile>,
  floor: RequiredSupportFloor,
): (keyof AccessibilityProfile)[] {
  const violations: (keyof AccessibilityProfile)[] = [];

  for (const field of ACCESSIBILITY_FIELDS) {
    if (floor[field] !== true) continue;
    // Strict `=== false`: only an explicit switch-off is a violation. An
    // absent key, a re-affirmed `true`, or a non-boolean field is not.
    if (patch[field] === false) violations.push(field);
  }

  return violations;
}
