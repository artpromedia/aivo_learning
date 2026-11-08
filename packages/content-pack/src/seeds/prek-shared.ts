/**
 * K12-5 PreK pack authoring helpers (B09).
 *
 * Shared by every PRE_K-labelled pack authored on a `k12w5-prek-<subject>`
 * repair graph. The helpers encode the PreK evidence contract once so each
 * pack file holds only its play routine:
 *
 *   - every check is an OBSERVATION recorded on the shared four-state
 *     ladder (`PREK_OBSERVATION_LEVELS` in @aivo/skill-graphs): independent,
 *     prompted, partner-assisted, not observed — unique scores, only
 *     `independent` is the skill demonstrated, and `not observed` is a state
 *     that is never scored as failure;
 *   - nothing is timed or speed-scored; a "quick look" is a presentation
 *     choice, never a criterion;
 *   - every activity is authored for all five functioning levels, and the
 *     LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC variants route through
 *     pointing, eye gaze, reaching, AAC, object exchange or a partner's
 *     hands — no PreK task requires reading or speech;
 *   - the PRE_SYMBOLIC variant is always the facilitator-mediated
 *     real-object form of the routine, which is the primary PreK form.
 *
 * Draft status: these packs sit on `status: "draft"` graphs. The seal is
 * self-asserted; early-childhood specialist review is pending and every
 * pack's release notes say so. `coverageMatrix.PRE_K` stays `scaffold`.
 */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, ContentPack, PackLevelAdaptation, Rubric } from "../types.js";

/** Publish/review date shared by the K12-5 PreK packs (date-gated like every seed). */
export const PREK_K12W5_DATE = "2026-11-08T00:00:00Z";

/** Tag carried by each pack's orientation probe (first lesson: watch, do not test). */
export const PREK_ORIENTATION_TAG = "prek:orientation-probe";

export type PreKLevel = NonNullable<NonNullable<Activity["adaptations"]>["functioningLevels"]>[number];
export const PREK_ALL_LEVELS: readonly PreKLevel[] = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"];

/** Per-level re-authored prompts: [SUPPORTED, LOW_VERBAL, NON_VERBAL, PRE_SYMBOLIC facilitator script]. */
export type PreKCues = [supported: string, lowVerbal: string, nonVerbal: string, preSymbolic: string];

/** Shared rubric criterion: the PreK observation ladder, highest score first. */
export function preKObservationCriterion(what: string, independentCue: string, promptedCue: string): Rubric["criteria"][number] {
  return {
    id: "observation",
    description: `How the learner ${what}. Only Independent counts as the skill demonstrated.`,
    levels: [
      { score: 3, label: "Independent", descriptor: `${independentCue} with no added gesture, model, word or physical help.` },
      { score: 2, label: "Prompted", descriptor: promptedCue },
      { score: 1, label: "Partner-assisted", descriptor: "Completed with hand-under-hand guidance or with a partner carrying part of the action." },
      { score: 0, label: "Not observed", descriptor: "No opportunity, no engagement, or the learner declined. Recorded as a state, never as failure." },
    ],
  };
}

/** Second criterion: what the adult saw, in three observable steps. Never speed, never a count of errors. */
export function preKAccuracyCriterion(id: string, description: string, notYet: string, partly: string, yes: string): Rubric["criteria"][number] {
  return {
    id,
    description,
    levels: [
      { score: 0, label: "Not yet", descriptor: notYet },
      { score: 1, label: "Partly", descriptor: partly },
      { score: 2, label: "Yes", descriptor: yes },
    ],
  };
}

export function preKChoices(labels: readonly string[], correctIndex: number): Activity["choices"] {
  return labels.map((label, index) => ({ id: `choice-${index + 1}`, label, correct: index === correctIndex }));
}

export interface PreKRoutine {
  /** `context:<family>` tag applied to every activity that does not set its own. */
  contextTag: string;
  /** The real, mouth-safe materials the facilitator lays out for the PRE_SYMBOLIC form. */
  realObjects: string;
  /** Optional overrides of the default per-level supports. */
  supports?: Partial<Record<Exclude<PreKLevel, "STANDARD">, [string, string]>>;
}

const DEFAULT_SUPPORTS: Record<Exclude<PreKLevel, "STANDARD">, [string, string]> = {
  SUPPORTED: ["adult reads the prompt aloud and waits", "one object or card at a time"],
  LOW_VERBAL: ["pointing or one word is a complete answer", "adult names the choices before the child answers"],
  NON_VERBAL: ["eye gaze, reaching and AAC count as pointing", "choices stay in fixed positions"],
  PRE_SYMBOLIC: ["record the observation level before any modeling; a pass is always available", "partner may carry part of the action; hand-under-hand is recorded as partner-assisted"],
};

/**
 * Wrap an authored activity with the five-level PreK adaptation block.
 * Selection-type activities answer by pointing (or AAC) at every level;
 * drag/match activities answer by manipulation; the PRE_SYMBOLIC form is
 * always the facilitator's real-object script.
 */
export function preKPlayFactory(routine: PreKRoutine) {
  const supports = { ...DEFAULT_SUPPORTS, ...(routine.supports ?? {}) };
  return function play(activity: Activity, cues: PreKCues, levels: readonly PreKLevel[] = PREK_ALL_LEVELS): Activity {
    const [supported, lowVerbal, nonVerbal, preSymbolic] = cues;
    const mode = activity.type === "drag_drop" || activity.type === "match" ? "manipulation" : "pointing";
    const declared = [...levels];
    const variants: NonNullable<NonNullable<Activity["adaptations"]>["variants"]> = {};
    if (declared.includes("SUPPORTED")) variants.SUPPORTED = { prompt: supported, responseMode: mode, supports: [...supports.SUPPORTED] };
    if (declared.includes("LOW_VERBAL")) variants.LOW_VERBAL = { prompt: lowVerbal, responseMode: mode, supports: [...supports.LOW_VERBAL] };
    if (declared.includes("NON_VERBAL")) variants.NON_VERBAL = { prompt: nonVerbal, responseMode: mode, supports: [...supports.NON_VERBAL] };
    if (declared.includes("PRE_SYMBOLIC")) {
      variants.PRE_SYMBOLIC = {
        prompt: `Facilitator: ${preSymbolic}`,
        responseMode: "manipulation",
        supports: [`${routine.realObjects}; the screen only mirrors the table`, ...supports.PRE_SYMBOLIC],
      };
    }
    return {
      ...activity,
      tags: activity.tags ?? [routine.contextTag],
      adaptations: { functioningLevels: declared, variants },
    };
  };
}

export interface PreKLevelText {
  description: string;
  supports: [string, string, ...string[]];
}

/**
 * Pack-level adaptation statement for all five levels. Response modes are
 * fixed by the PreK contract (no speech required below STANDARD; nothing
 * verbal at NON_VERBAL / PRE_SYMBOLIC); each pack supplies the routine-
 * specific description and supports.
 */
export function preKLevelAdaptations(text: Record<PreKLevel, PreKLevelText>): NonNullable<ContentPack["levelAdaptations"]> {
  const modes: Record<PreKLevel, PackLevelAdaptation["responseModes"]> = {
    STANDARD: ["pointing", "selection", "manipulation", "verbal", "gesture"],
    SUPPORTED: ["pointing", "selection", "manipulation", "gesture"],
    LOW_VERBAL: ["pointing", "single_word", "selection", "manipulation"],
    NON_VERBAL: ["pointing", "eye_gaze", "manipulation", "aac_symbol", "selection"],
    PRE_SYMBOLIC: ["manipulation", "gesture", "eye_gaze"],
  };
  const out: NonNullable<ContentPack["levelAdaptations"]> = {};
  for (const level of PREK_ALL_LEVELS) {
    out[level] = { description: text[level].description, supports: [...text[level].supports], responseModes: modes[level] };
  }
  return out;
}

/** Default adaptations every K12-5 PreK pack shares: three choices, long wait, captions, no motion. */
export const PREK_DEFAULT_ADAPTATIONS: ContentPack["defaultAdaptations"] = {
  maxOnScreenChoices: 3,
  extraThinkingTimeMs: 12000,
  forceSubtitles: true,
  reducedMotion: true,
};

/**
 * Seal a K12-5 PreK pack. The reviewer identity is the curriculum review
 * board (the PR approval is the review of record); the release notes must
 * already state that early-childhood specialist review is pending.
 */
export function sealPreKPack(draft: Omit<ContentPack, "review">, standards: readonly string[], releaseNotes: string): ContentPack {
  if (!/specialist review pending/i.test(releaseNotes)) {
    throw new Error(`K12-5 PreK pack "${draft.id}" release notes must state that specialist review is pending`);
  }
  return sealAuthoredPack(draft, {
    reviewerId: "curriculum-review@aivolearning.com",
    reviewerName: "AIVO Curriculum Review Board",
    reviewedAt: PREK_K12W5_DATE,
    standards: [...standards],
    releaseNotes,
  });
}
