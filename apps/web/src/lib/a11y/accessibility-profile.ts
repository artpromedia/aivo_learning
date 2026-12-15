/**
 * Web adapter for the shared learner accessibility contract.
 *
 * `@aivo/accessibility-contract` is the single source of truth for the learner
 * accessibility/sensory preference model shared by web and mobile (apps/mobile).
 * This module is the WEB consumer of that contract: it re-uses the canonical
 * field NAMES, value bounds, defaults, and CSS-var mapping so the web learner
 * surfaces render from the exact same shape the mobile client persists — no
 * drifting, ad-hoc web-only preference model.
 *
 * Concretely it:
 *   - validates an untrusted partial preferences payload with the contract's
 *     Zod patch schema (`AccessibilityPatchSchema`), and
 *   - maps the reading-relevant fields onto the canonical `--learner-*` CSS
 *     custom properties via the contract's `accessibilityProfileToCssVars`.
 *
 * Web validation lives here (Zod) rather than in the mobile-safe `index` entry;
 * the schema is built FROM the same constants, so the two clients cannot drift.
 */
import {
  ACCESSIBILITY_DEFAULTS,
  LEARNER_PREF_SCALE,
  accessibilityProfileToCssVars,
  type AccessibilityProfile,
  type LearnerPrefCssVars,
} from "@aivo/accessibility-contract";
import {
  AccessibilityPatchSchema,
  applyAccessibilityPatch,
  type AccessibilityPatch,
} from "@aivo/accessibility-contract/schema";

/**
 * The dyslexia-friendly face vendored in `apps/web/src/app/fonts/` and loaded
 * by `apps/web/src/app/layout.tsx` via `next/font/local` (Atkinson Hyperlegible,
 * SIL Open Font License 1.1).
 */
export const WEB_DYSLEXIA_FONT_STACK =
  'var(--font-atkinson-hyperlegible), "Atkinson Hyperlegible", system-ui, sans-serif';

export type { AccessibilityProfile, AccessibilityPatch, LearnerPrefCssVars };
export { ACCESSIBILITY_DEFAULTS };

/**
 * Validate + coerce an untrusted partial preferences object (e.g. a service
 * response body) into a contract-valid patch. Unknown keys and wrong-typed
 * values are rejected by the strict schema; returns `null` when the payload is
 * not a valid patch at all.
 */
export function parseAccessibilityPatch(input: unknown): AccessibilityPatch | null {
  const parsed = AccessibilityPatchSchema.safeParse(input);
  return parsed.success ? parsed.data : null;
}

/**
 * Merge a validated (or partially-known) patch onto the canonical defaults to
 * get a complete profile the UI can render from. Invalid payloads collapse to
 * pure defaults.
 */
export function resolveAccessibilityProfile(input: unknown): AccessibilityProfile {
  let candidate: unknown = input;
  if (input && typeof input === "object" && !Array.isArray(input)) {
    const picked: Record<string, unknown> = {};
    const record = input as Record<string, unknown>;
    for (const key of Object.keys(ACCESSIBILITY_DEFAULTS)) {
      if (Object.prototype.hasOwnProperty.call(record, key) && record[key] !== undefined) {
        picked[key] = record[key];
      }
    }
    candidate = picked;
  }
  const patch = parseAccessibilityPatch(candidate) ?? {};
  return applyAccessibilityPatch(ACCESSIBILITY_DEFAULTS, patch);
}

/**
 * Reading-preference CSS custom properties for a profile, ready to spread onto
 * a shell's inline `style`. Uses the contract's canonical variable names +
 * scale so web and mobile scale type/spacing identically, then resolves the
 * dyslexia SENTINEL to the web font stack we actually ship (the contract cannot
 * hard-code a web font it can't guarantee is loaded).
 */
export function readingPrefCssVars(
  profile: Pick<AccessibilityProfile, "largeText" | "dyslexiaFriendlyFont">,
): LearnerPrefCssVars {
  const vars = accessibilityProfileToCssVars(profile);
  return remapDyslexiaFont(vars);
}

/**
 * Build inline CSS properties for a learner content surface (lesson shell,
 * stage, Studio, homework, Calm) so `--learner-font-family`,
 * `--learner-letter-spacing`, and `--learner-line-height` are both defined AND
 * applied on the surface itself.
 */
export function readingSurfaceStyle(
  vars: LearnerPrefCssVars,
): Record<string, string | undefined> {
  return {
    ...vars,
    fontFamily: "var(--learner-font-family, inherit)",
    letterSpacing: "var(--learner-letter-spacing, normal)",
    lineHeight: "var(--learner-line-height, inherit)",
  };
}

/** Swap the contract's dyslexia sentinel for the web's loaded font stack. */
function remapDyslexiaFont(vars: LearnerPrefCssVars): LearnerPrefCssVars {
  const out: LearnerPrefCssVars = { ...vars };
  for (const key of Object.keys(out) as (keyof LearnerPrefCssVars)[]) {
    if (out[key] === LEARNER_PREF_SCALE.dyslexiaFontSentinel) {
      out[key] = WEB_DYSLEXIA_FONT_STACK;
    }
  }
  return out;
}
