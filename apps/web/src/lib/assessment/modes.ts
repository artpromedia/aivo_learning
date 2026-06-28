/**
 * Assessment presentation modes (E1).
 *
 * The AIVO assessment instrument (lib/assessment/instrument) is one shared set
 * of questions, but HOW a learner is offered the options must adapt to their
 * access profile: a switch-scanning learner needs the options highlighted one
 * at a time and selected with a switch; a non-verbal learner is assessed
 * observationally; an AAC/picture learner needs symbol-forward tiles; a learner
 * with a scribe/partner has the options operated on their behalf.
 *
 * This module is the PURE, framework-free core of that adaptation:
 *   • derive the mode from the learner's own instrument answers,
 *   • describe how each mode should present options (`modePresentation`),
 *   • build switch-scan items + a real `SwitchScanController` from a question's
 *     options (so SWITCH_SCAN genuinely drives the existing aac-bridge
 *     controller — not a re-implementation), and
 *   • compute the per-mode ARIA semantics for an option.
 *
 * Keeping this here (no React/DOM) means it is unit-tested in CI under Node;
 * the React renderer in components/assessment/AssessmentModeField.tsx consumes
 * it. The Expo app can import it too via the shared `@/` alias.
 */
import { SwitchScanController } from "@aivo/aac-bridge/switch-scan";
import type { AACEvent, AACSessionConfig, SymbolItem } from "@aivo/aac-bridge";

export enum AssessmentMode {
  /** Default chips/buttons, direct selection. */
  STANDARD = "standard",
  /** Simplified layout: fewer options per row, plain language, extra spacing. */
  MODIFIED = "modified",
  /** Symbol/picture-forward tiles for AAC / emergent-literacy learners. */
  PICTURE_BASED = "picture_based",
  /** Options highlighted one at a time, selected with a 1/2-switch. */
  SWITCH_SCAN = "switch_scan",
  /** A partner/scribe operates the controls on the learner's behalf. */
  PARTNER_ASSISTED = "partner_assisted",
  /** Observer records inferred responses; the learner isn't directly selecting. */
  OBSERVATIONAL = "observational",
}

/** Answers map, as stored by the instrument: questionId → optionId | optionId[]. */
export type InstrumentAnswers = Record<string, string | string[] | undefined>;

function single(answers: InstrumentAnswers, id: string): string | undefined {
  const v = answers[id];
  return Array.isArray(v) ? v[0] : v;
}
function many(answers: InstrumentAnswers, id: string): string[] {
  const v = answers[id];
  if (Array.isArray(v)) return v;
  return v ? [v] : [];
}

/**
 * Derive the presentation mode from the learner's access profile, captured by
 * the extended-intake questions in the shared instrument:
 *   responseMethod.method  ∈ typing|voice|touch_select|switch_scan|eye_gaze|partner_response
 *   deviceInteraction.mode ∈ independent|with_prompts|guided|switch_access|eye_gaze|
 *                            partner_assisted|hand_over_hand
 *   communicationMode.mode ∈ verbal|aac_device|sign_language|limited_verbal|non_verbal|pre_symbolic
 *   accommodations.known   (multi) — visual_supports / large_print / read_aloud / …
 *
 * Priority is access-first (the most constraining access need wins) so a learner
 * is never offered a mode they can't operate. Deterministic + side-effect free.
 */
export function deriveAssessmentMode(answers: InstrumentAnswers): AssessmentMode {
  const response = single(answers, "method") ?? single(answers, "responseMethod");
  const device = single(answers, "mode") ?? single(answers, "deviceInteraction");
  const comms = single(answers, "communicationMode");
  const accommodations = new Set([...many(answers, "known"), ...many(answers, "accommodations")]);

  // 1. Switch access is the most specific motor-access route.
  if (response === "switch_scan" || device === "switch_access") {
    return AssessmentMode.SWITCH_SCAN;
  }
  // 2. A partner/scribe operates on the learner's behalf.
  if (response === "partner_response" || device === "partner_assisted" || device === "hand_over_hand") {
    return AssessmentMode.PARTNER_ASSISTED;
  }
  // 3. Non-/pre-symbolic communication or eye-gaze-only → observe + record.
  if (comms === "non_verbal" || comms === "pre_symbolic" || response === "eye_gaze" || device === "eye_gaze") {
    return AssessmentMode.OBSERVATIONAL;
  }
  // 4. AAC / limited-verbal / explicit visual supports → symbol-forward.
  if (comms === "aac_device" || comms === "limited_verbal" || accommodations.has("visual_supports")) {
    return AssessmentMode.PICTURE_BASED;
  }
  // 5. Heavy print/processing accommodations → a simplified, modified layout.
  if (
    accommodations.has("large_print") ||
    accommodations.has("read_aloud") ||
    single(answers, "motorAccess") === "significant_support"
  ) {
    return AssessmentMode.MODIFIED;
  }
  return AssessmentMode.STANDARD;
}

export interface AssessmentModePresentation {
  mode: AssessmentMode;
  /** Drive selection with a SwitchScanController (1/2-switch scanning). */
  scanEnabled: boolean;
  /** Lead with large symbol/picture tiles rather than text chips. */
  pictureForward: boolean;
  /** A partner/proxy operates the controls on the learner's behalf. */
  partnerControlled: boolean;
  /** An observer records inferred responses; learner isn't directly selecting. */
  observerRecorded: boolean;
  /** Simplified layout: fewer options per row, plain language, extra spacing. */
  simplified: boolean;
  /** Options per row in the grid. */
  optionsPerRow: number;
  /** ARIA role-description announced for the option group. */
  ariaRoleDescription: string;
  /** i18n key suffix (under onboarding.assessment.modes.*) for mode instructions. */
  instructionsKey: string;
}

const PRESENTATIONS: Record<AssessmentMode, AssessmentModePresentation> = {
  [AssessmentMode.STANDARD]: {
    mode: AssessmentMode.STANDARD,
    scanEnabled: false,
    pictureForward: false,
    partnerControlled: false,
    observerRecorded: false,
    simplified: false,
    optionsPerRow: 2,
    ariaRoleDescription: "answer options",
    instructionsKey: "modes.standard.instructions",
  },
  [AssessmentMode.MODIFIED]: {
    mode: AssessmentMode.MODIFIED,
    scanEnabled: false,
    pictureForward: false,
    partnerControlled: false,
    observerRecorded: false,
    simplified: true,
    optionsPerRow: 1,
    ariaRoleDescription: "answer options, simplified",
    instructionsKey: "modes.modified.instructions",
  },
  [AssessmentMode.PICTURE_BASED]: {
    mode: AssessmentMode.PICTURE_BASED,
    scanEnabled: false,
    pictureForward: true,
    partnerControlled: false,
    observerRecorded: false,
    simplified: true,
    optionsPerRow: 2,
    ariaRoleDescription: "picture answer choices",
    instructionsKey: "modes.picture.instructions",
  },
  [AssessmentMode.SWITCH_SCAN]: {
    mode: AssessmentMode.SWITCH_SCAN,
    scanEnabled: true,
    pictureForward: true,
    partnerControlled: false,
    observerRecorded: false,
    simplified: true,
    optionsPerRow: 1,
    ariaRoleDescription: "scanning answer choices",
    instructionsKey: "modes.switchScan.instructions",
  },
  [AssessmentMode.PARTNER_ASSISTED]: {
    mode: AssessmentMode.PARTNER_ASSISTED,
    scanEnabled: false,
    pictureForward: true,
    partnerControlled: true,
    observerRecorded: false,
    simplified: true,
    optionsPerRow: 1,
    ariaRoleDescription: "partner-assisted answer choices",
    instructionsKey: "modes.partner.instructions",
  },
  [AssessmentMode.OBSERVATIONAL]: {
    mode: AssessmentMode.OBSERVATIONAL,
    scanEnabled: false,
    pictureForward: true,
    partnerControlled: false,
    observerRecorded: true,
    simplified: true,
    optionsPerRow: 1,
    ariaRoleDescription: "observed responses",
    instructionsKey: "modes.observational.instructions",
  },
};

/** The presentation rules for a mode. */
export function modePresentation(mode: AssessmentMode): AssessmentModePresentation {
  return PRESENTATIONS[mode];
}

export interface ScanItemOptions {
  boardId?: string;
  /** Map an option id to its display label (defaults to the id). */
  labelFor?: (option: string) => string;
  /** Map an option id to an image URL (defaults to ""). */
  imageFor?: (option: string) => string;
}

/**
 * Convert a question's option ids into aac-bridge `SymbolItem`s laid out one per
 * row (single-column scan order), so they can drive a `SwitchScanController`.
 */
export function buildScanItems(options: string[], opts: ScanItemOptions = {}): SymbolItem[] {
  const boardId = opts.boardId ?? "assessment";
  const labelFor = opts.labelFor ?? ((o: string) => o);
  const imageFor = opts.imageFor ?? (() => "");
  return options.map((option, i) => ({
    id: option,
    label: labelFor(option),
    imageUrl: imageFor(option),
    boardId,
    position: { row: i, col: 0 },
  }));
}

/** Default switch-scan session config (1-switch, manual start so the UI controls timing). */
export function defaultScanConfig(overrides: Partial<AACSessionConfig> = {}): AACSessionConfig {
  return {
    method: "switch_1",
    scanDelayMs: 1500,
    dwellTimeMs: 800,
    auditoryFeedback: true,
    highlightStyle: "glow",
    autoStart: false,
    ...overrides,
  };
}

/**
 * Build a real `SwitchScanController` for a question's options. SWITCH_SCAN mode
 * uses this so selection genuinely flows through the audited aac-bridge
 * controller (highlight → switch activate → AACEvent), not a parallel path.
 */
export function createAssessmentScanController(
  options: string[],
  config: Partial<AACSessionConfig> = {},
  itemOpts: ScanItemOptions = {},
): SwitchScanController {
  return new SwitchScanController(defaultScanConfig(config), buildScanItems(options, itemOpts));
}

/**
 * Advance the scanner to `targetIndex` and activate it — returns the AACEvent
 * whose `targetId` is the selected option id. Encapsulates the scan→activate
 * gesture so callers (and tests) don't poke controller internals. The scanner
 * wraps, so this reaches any in-range target from any starting position.
 */
export function scanToOption(controller: SwitchScanController, targetIndex: number): AACEvent {
  let guard = 0;
  // advance() steps the highlight forward (wrapping); activate() reports the
  // current step without moving. Step until the highlight is on the target.
  while ((controller.activate().scanStep ?? -1) !== targetIndex && guard < 10_000) {
    controller.advance();
    guard += 1;
  }
  return controller.activate();
}

export interface OptionAriaState {
  selected: boolean;
}

export interface OptionAria {
  role: "button" | "option" | "img";
  "aria-pressed"?: boolean;
  "aria-selected"?: boolean;
  "aria-disabled"?: boolean;
  "aria-roledescription"?: string;
}

/**
 * Per-mode ARIA semantics for a single option, so assistive tech announces it
 * correctly: a scanning option is `option`/`aria-selected`; a directly-pressable
 * choice is `button`/`aria-pressed`; an observed choice is disabled for direct
 * selection (the observer records it, the learner doesn't press it).
 */
export function ariaForOption(mode: AssessmentMode, state: OptionAriaState): OptionAria {
  const p = modePresentation(mode);
  if (p.scanEnabled) {
    return {
      role: "option",
      "aria-selected": state.selected,
      "aria-roledescription": "scanning option",
    };
  }
  if (p.observerRecorded) {
    return {
      role: "button",
      "aria-pressed": state.selected,
      "aria-disabled": true,
      "aria-roledescription": "observed response",
    };
  }
  if (p.pictureForward) {
    return { role: "button", "aria-pressed": state.selected, "aria-roledescription": "picture choice" };
  }
  return { role: "button", "aria-pressed": state.selected };
}
