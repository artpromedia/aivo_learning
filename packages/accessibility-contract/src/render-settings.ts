/**
 * Special-needs fix CC2 (audit CS1, CS3, CS7): the learner's stored
 * settings → the lesson render flags they turn on. ONE rule shared by
 * learning-svc (lesson prepare), the web lesson store (AG2, AG6) and mobile,
 * so a learner gets the same lesson screen whichever surface serves it.
 *
 * Inputs are what is stored today:
 *   - `prefs`: the `learner_accessibility_prefs.prefs` blob. It holds the
 *     {@link AccessibilityProfile} fields and, under their own names, the
 *     {@link AccessSupportSettings} fields (`lowStimulation`,
 *     `photosensitive`, `cviPresentation`, ...). Unknown keys are ignored.
 *   - `sensory`: the learner's `sensory_profiles` row (per-channel
 *     sensitivity `hyper | hypo | typical`, UI `mode`
 *     `standard | calm | high-contrast`), or null.
 *
 * The rule only ever turns a flag ON. Nothing here lowers content, removes
 * a subject, caps choices or reads a diagnosis: these are presentation
 * settings an adult or the learner recorded.
 *
 * Zero dependencies, safe for React Native.
 */
import { lowStimulationApplies, mergeAccessSupportSettings, ACCESS_SUPPORT_FIELDS, type AccessSupportSettings } from "./support-settings.js";

/** The stored sensory profile fields this rule reads. */
export interface StoredSensoryProfile {
  visual?: string | null;
  auditory?: string | null;
  mode?: string | null;
}

/** The render flags a learner's stored settings turn on. */
export interface LearnerRenderSettings {
  /** Render lesson text in the dyslexia-friendly face (CS1). */
  dyslexiaFont: boolean;
  /**
   * Low-stimulation lesson presentation (CS3): no confetti, no decorative
   * animation, no sound effects, no dense backgrounds. A client that honours
   * it also turns positional animation off.
   */
  lowStimulation: boolean;
  /** The learner asked for haptic feedback on supported devices (CS7). */
  hapticsEnabled: boolean;
  /** The learner asked for hints to be offered more readily (CS7). */
  extraHints: boolean;
}

/** The value's own enumerable keys only: an inherited property is not a stored setting. */
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, unknown> = Object.create(null);
  for (const [k, v] of Object.entries(value)) out[k] = v;
  return out;
}

/** The access support settings stored in the prefs blob, by their own names. */
function storedAccessSupport(prefs: Record<string, unknown>): Partial<AccessSupportSettings> {
  const out: Record<string, unknown> = {};
  for (const field of ACCESS_SUPPORT_FIELDS) if (field in prefs) out[field] = prefs[field];
  return out as Partial<AccessSupportSettings>;
}

/**
 * The render flags the learner's stored settings turn on.
 *
 * - `dyslexiaFont`: `dyslexiaFriendlyFont` is on (the contract field). A
 *   blob written under the older key `dyslexiaFont` is honoured too.
 * - `lowStimulation`: the low-stimulation setting, photosensitivity or CVI
 *   presentation ({@link lowStimulationApplies}); a `hyper` visual or
 *   auditory sensitivity; or the `calm` sensory mode. These match
 *   `presentationFor`'s stimulation rule in `@aivo/aivo-intelligence-contracts`.
 * - `hapticsEnabled`, `extraHints`: the learner's own toggles.
 *
 * Never throws: a missing or malformed input turns nothing on.
 */
export function learnerRenderSettings(prefs: unknown, sensory?: StoredSensoryProfile | null): LearnerRenderSettings {
  const p = record(prefs);
  const s = record(sensory);
  const access = mergeAccessSupportSettings({ floor: {}, persistent: storedAccessSupport(p), session: {} });
  const hyper = (v: unknown) => typeof v === "string" && v.trim().toLowerCase() === "hyper";
  const calmMode = typeof s.mode === "string" && s.mode.trim().toLowerCase() === "calm";
  return {
    dyslexiaFont: p.dyslexiaFriendlyFont === true || p.dyslexiaFont === true,
    lowStimulation: lowStimulationApplies(access) || hyper(s.visual) || hyper(s.auditory) || calmMode,
    hapticsEnabled: p.hapticsEnabled === true,
    extraHints: p.extraHints === true,
  };
}
