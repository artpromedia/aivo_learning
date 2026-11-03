/**
 * The regulation-tool registry (design handoff D5, board 3b).
 *
 * PURE MODULE. No React, no DOM, no browser API, no i18n runtime. apps/mobile
 * resolves `@/components/*` to apps/web/src/components through its tsconfig
 * paths and babel alias, so THIS FILE is also the native Calm screen's
 * registry: the two runtimes offer the same nine tools in the same order with
 * the same words, and a tool can never exist on one surface only.
 *
 * What this module is, and is not:
 *
 *   It is a list of plain-language OPTIONS a learner may pick from. Breathing,
 *   sitting with a glow, looking around the room, moving, stretching, sound,
 *   dimming the screen, a symbol board and a way to reach a grown-up.
 *
 *   It is NOT therapy, NOT an intervention, NOT a treatment plan, and it makes
 *   no claim about what any of these will do for anybody. There are no
 *   clinical words here and none may be added: the copy keys resolve to
 *   everyday sentences a nine-year-old can read, and the registry carries no
 *   diagnosis, no support level and no profile data of any kind.
 *
 * Two tools are ESSENTIAL and are returned by every filtered query, in every
 * mode and at every age: the symbol board (`aac_need`) and adult help
 * (`get_my_adult`). A learner who cannot find the way to ask for a person is
 * the one failure this surface is not allowed to have, so the filter is
 * written to be structurally incapable of removing them.
 */
import type {
  LearnerPresentationAgeBand,
  LearnerPresentationMode,
} from "@aivo/learner-ui/presentation";

/**
 * The i18n namespace every label and sub key below is relative to. Both
 * runtimes call their own `useTranslations(REGULATION_I18N_NAMESPACE)` and
 * then `t(tool.labelKey)`, so a key path is written down once.
 */
export const REGULATION_I18N_NAMESPACE = "learner.calm" as const;

/**
 * Tool ids, in board order. These strings are also the closed `tool` property
 * value space of the learner-analytics plane (REGULATION_TOOLS in
 * apps/web/src/lib/learner-analytics.ts): they must stay byte-identical, or
 * an emitted event refuses its whole batch.
 */
export const REGULATION_TOOL_IDS = [
  "breathe",
  "quiet_timer",
  "grounding",
  "move",
  "stretch",
  "calm_audio",
  "low_stim",
  "aac_need",
  "get_my_adult",
] as const;

export type RegulationToolId = (typeof REGULATION_TOOL_IDS)[number];

/** Age register order, youngest first. Mirrors LEARNER_AGE_BANDS. */
export const REGULATION_BAND_ORDER: readonly LearnerPresentationAgeBand[] = [
  "prek2",
  "g35",
  "g68",
  "g912",
] as const;

export interface RegulationTool {
  id: RegulationToolId;
  /** Decoration only. Every surface renders the label WORD beside it. */
  icon: "activity" | "timer" | "eye" | "music" | "moon" | "language" | "user";
  /** Key under REGULATION_I18N_NAMESPACE, e.g. "tools.breathe.label". */
  labelKey: string;
  /** Key under REGULATION_I18N_NAMESPACE for the one-line description. */
  subKey: string;
  /** Youngest register this tool is offered at. Absent means every register. */
  minBand?: LearnerPresentationAgeBand;
  /** Oldest register this tool is offered at. Absent means every register. */
  maxBand?: LearnerPresentationAgeBand;
  /** Presentation modes this tool is offered in. Absent means every mode. */
  modes?: readonly LearnerPresentationMode[];
  /**
   * True when the tool needs nothing from the network, ever. All nine are
   * offline: even adult help, which queues an honest "will send when you are
   * back online" rather than depending on a live connection to be tappable.
   */
  offline: true;
  /** Never removed by any filter. See the module header. */
  essential?: true;
}

/**
 * Modes that deliberately show FEWER choices.
 *
 * `pre_symbolic` and `safe_unknown` both render at the lowest density the
 * presentation contract defines (SAFE_UNKNOWN_DENSITY: showSecondary false,
 * motion budget zero). A nine-item menu is itself a demand, so those two modes
 * get the tools that ask nothing of reading, listing or sequencing: breathe,
 * the quiet glow, move, dimming, the symbol board and adult help. The three
 * left out (a five-item looking game, a stretch sequence and a sound picker)
 * are the ones that ask the learner to read a list and follow it in order.
 *
 * Nothing about a learner's support is removed here. This is a menu of
 * activities, not the support floor, which is never filtered anywhere
 * (see SUPPORT_FLOOR and supportRepresentationForMode).
 */
export const REDUCED_CHOICE_MODES: readonly LearnerPresentationMode[] = [
  "pre_symbolic",
  "safe_unknown",
] as const;

/** Every mode EXCEPT the reduced-choice pair. */
const FULL_CHOICE_MODES: readonly LearnerPresentationMode[] = [
  "standard",
  "supported",
  "low_verbal",
  "non_verbal",
] as const;

/**
 * The nine tools, in the order board 3b lays them out (3x3 on a tablet).
 *
 * Every sub line is a description of what the learner will do, never a promise
 * about how they will feel afterwards.
 */
export const REGULATION_TOOLS: readonly RegulationTool[] = [
  {
    id: "breathe",
    icon: "activity",
    labelKey: "tools.breathe.label",
    subKey: "tools.breathe.sub",
    offline: true,
  },
  {
    id: "quiet_timer",
    icon: "timer",
    labelKey: "tools.quietTimer.label",
    subKey: "tools.quietTimer.sub",
    offline: true,
  },
  {
    id: "grounding",
    icon: "eye",
    labelKey: "tools.grounding.label",
    subKey: "tools.grounding.sub",
    // Naming five things, then four, then three is a listing task. The
    // youngest register reaches the same place with breathe and move, which
    // ask for no counting at all.
    minBand: "g35",
    modes: FULL_CHOICE_MODES,
    offline: true,
  },
  {
    id: "move",
    icon: "activity",
    labelKey: "tools.move.label",
    subKey: "tools.move.sub",
    offline: true,
  },
  {
    id: "stretch",
    icon: "activity",
    labelKey: "tools.stretch.label",
    subKey: "tools.stretch.sub",
    modes: FULL_CHOICE_MODES,
    offline: true,
  },
  {
    id: "calm_audio",
    icon: "music",
    labelKey: "tools.calmAudio.label",
    subKey: "tools.calmAudio.sub",
    modes: FULL_CHOICE_MODES,
    offline: true,
  },
  {
    id: "low_stim",
    icon: "moon",
    labelKey: "tools.lowStim.label",
    subKey: "tools.lowStim.sub",
    offline: true,
  },
  {
    id: "aac_need",
    icon: "language",
    labelKey: "tools.aacNeed.label",
    subKey: "tools.aacNeed.sub",
    offline: true,
    essential: true,
  },
  {
    id: "get_my_adult",
    icon: "user",
    labelKey: "tools.getMyAdult.label",
    subKey: "tools.getMyAdult.sub",
    offline: true,
    essential: true,
  },
];

/** Position of a band in REGULATION_BAND_ORDER, or -1 when it is unknown. */
function bandIndex(band: LearnerPresentationAgeBand | null | undefined): number {
  if (!band) return -1;
  return REGULATION_BAND_ORDER.indexOf(band);
}

export interface RegulationToolsQuery {
  /** The learner's age register, or null when it is genuinely not known. */
  ageBand?: LearnerPresentationAgeBand | null;
  /** The resolved presentation mode, or null when it is genuinely not known. */
  mode?: LearnerPresentationMode | null;
}

/**
 * The tools to offer, in board order.
 *
 * An UNKNOWN band or mode widens rather than narrows: a filter can only ever
 * apply against a value we actually have, so a surface that has not resolved
 * the presentation yet still offers the whole menu instead of guessing at a
 * shorter one. Essential tools bypass every filter.
 */
export function regulationToolsFor(query: RegulationToolsQuery = {}): readonly RegulationTool[] {
  const band = query.ageBand ?? null;
  const mode = query.mode ?? null;
  const at = bandIndex(band);
  return REGULATION_TOOLS.filter((tool) => {
    if (tool.essential) return true;
    if (at >= 0) {
      const min = bandIndex(tool.minBand);
      const max = bandIndex(tool.maxBand);
      if (min >= 0 && at < min) return false;
      if (max >= 0 && at > max) return false;
    }
    if (mode && tool.modes && !tool.modes.includes(mode)) return false;
    return true;
  });
}

/** One tool by id, or null. Used by deep links such as ?tool=get_my_adult. */
export function regulationToolById(id: string | null | undefined): RegulationTool | null {
  if (!id) return null;
  return REGULATION_TOOLS.find((tool) => tool.id === id) ?? null;
}

/** Narrowing guard for an untrusted string (a query parameter, a deep link). */
export function isRegulationToolId(value: unknown): value is RegulationToolId {
  return typeof value === "string" && (REGULATION_TOOL_IDS as readonly string[]).includes(value);
}
