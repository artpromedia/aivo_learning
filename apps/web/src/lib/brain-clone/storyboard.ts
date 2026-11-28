/**
 * Brain Clone — explanatory storyboard assembler (prompt §6, §7).
 *
 * Assembles the seven explanatory stages from REAL profile decisions and maps the durable backend
 * state machine onto those stages so that:
 *
 *   • LIVE mode advances the visible stage only when the backend has actually reached it, shows an
 *     indeterminate state for the active stage when exact progress is unknown, and never invents a
 *     percentage.
 *   • REPLAY mode (profile already built before the page loaded) explains how the profile was built,
 *     using explanatory language and NOT implying ongoing computation.
 *
 * The only progress measure exposed is `completedStageCount / totalStages` of explanatory stages.
 */

import { withName } from "./language";
import { narrateStage, type NarrationTranslator } from "./narration";
import { assertInferenceIntegrity } from "./provenance";
import {
  type CloneStatus,
  type Decision,
  type LiveContext,
  type ProfileCategory,
  type StageId,
  type Storyboard,
  type StoryboardStage,
  type VisualSignature,
  type WatchMode,
  STAGE_IDS,
  IN_FLIGHT_STATUSES,
  REVIEWABLE_STATUSES,
  TEACH_READY_STATUSES,
} from "./types";

interface StageMeta {
  title: string;
  /** Caption template, `{name}` substituted. */
  caption: string;
  /** Profile categories revealed in this stage. */
  categories: ProfileCategory[];
}

export const STAGE_META: Record<StageId, StageMeta> = {
  gathering_input: {
    title: "Gathering trusted input",
    caption: "We're bringing together the information that helps AIVO understand how {name} learns.",
    categories: [],
  },
  checking_evidence: {
    title: "Checking and organizing evidence",
    caption:
      "AIVO is separating observed results, family input, educator input, documented supports, and " +
      "areas that still need more evidence.",
    categories: [],
  },
  finding_strengths: {
    title: "Finding strengths and starting points",
    caption: "First, AIVO identifies what {name} already does well and where each subject should begin.",
    categories: ["strengths", "interests", "academic_starting_points"],
  },
  adding_supports: {
    title: "Adding learning supports",
    caption: "Now AIVO is adding the supports that can make learning easier to access.",
    categories: ["communication", "accessibility", "sensory_support", "attention_pacing", "accommodations"],
  },
  calibrating_tutors: {
    title: "Calibrating the tutors",
    caption: "Each AIVO tutor is learning how to teach {name} in a way that fits the same personalized profile.",
    categories: ["tutor_strategies", "curriculum_context", "motivation"],
  },
  creating_brain: {
    title: "Creating the personalized brain",
    caption: "{name}'s AIVO learning brain is taking shape with its own colors and connections.",
    categories: [],
  },
  review_approval: {
    title: "Review and approve",
    caption: "Review what AIVO learned and how it will change lessons before approving it.",
    categories: [],
  },
};

/** Map a durable backend status onto the explanatory stage it corresponds to. */
export const STATUS_TO_STAGE: Partial<Record<CloneStatus, StageId>> = {
  collecting_evidence: "gathering_input",
  validating_evidence: "checking_evidence",
  resolving_conflicts: "checking_evidence",
  identifying_strengths: "finding_strengths",
  estimating_starting_points: "finding_strengths",
  selecting_supports: "adding_supports",
  configuring_tutors: "calibrating_tutors",
  generating_profile: "creating_brain",
  review_required: "review_approval",
  approved: "review_approval",
  amended: "review_approval",
};

/** Choose the honest watch mode. Replay when a profile revision already exists; live while building. */
export function modeForStatus(status: CloneStatus, profileExists: boolean): WatchMode {
  if (REVIEWABLE_STATUSES.includes(status) || TEACH_READY_STATUSES.includes(status)) return "replay";
  if (profileExists && !IN_FLIGHT_STATUSES.includes(status)) return "replay";
  return "live";
}

export interface StoryboardInput {
  learnerFirstName: string;
  mode: WatchMode;
  /** Real profile conclusions, each with provenance. */
  decisions: Decision[];
  visualSignature: VisualSignature;
  localization?: { locale: string; translate: NarrationTranslator };
  /** Present only in live mode — reflects real backend state. */
  live?: LiveContext;
}

function stageIndex(id: StageId): number {
  return STAGE_IDS.indexOf(id) + 1;
}

/** Group decisions into their stage by category. */
function decisionsForStage(id: StageId, decisions: Decision[]): Decision[] {
  const cats = new Set(STAGE_META[id].categories);
  return decisions.filter((d) => cats.has(d.category));
}

/**
 * Compute, for a live build, which stages are reached and which one is the active (indeterminate)
 * stage. Returns the active stage index (1-based) or 0 when the build hasn't started.
 */
function activeIndexFor(live: LiveContext | undefined): number {
  if (!live) return STAGE_IDS.length; // no live context → treat all as reached (defensive)
  const stageId = live.activeStageId ?? STATUS_TO_STAGE[live.status];
  if (!stageId) return 0; // queued / ready_to_build / awaiting → nothing reached yet
  return stageIndex(stageId);
}

/**
 * Assemble the truthful storyboard. Throws if any decision's provenance is internally inconsistent
 * (e.g. an inference masquerading as a human source) — we refuse to render dishonest provenance.
 */
export function buildStoryboard(input: StoryboardInput): Storyboard {
  for (const d of input.decisions) assertInferenceIntegrity(d);

  const name = input.learnerFirstName.trim() || input.localization?.translate("learner") || "your learner";
  const isReplay = input.mode === "replay";
  const buildFinished =
    isReplay ||
    (input.live != null &&
      (REVIEWABLE_STATUSES.includes(input.live.status) || TEACH_READY_STATUSES.includes(input.live.status)));
  const activeIndex = buildFinished ? STAGE_IDS.length : activeIndexFor(input.live);
  const failed = input.live?.failed ?? false;

  const stages: StoryboardStage[] = STAGE_IDS.map((id) => {
    const idx = stageIndex(id);
    const reached = buildFinished ? true : failed ? idx <= activeIndex : idx <= activeIndex;
    const isActive = !buildFinished && !failed && idx === activeIndex && activeIndex > 0;
    const decisions = decisionsForStage(id, input.decisions);
    const regionsIlluminated = reached ? [...new Set(decisions.map((d) => d.category))] : [];
    const stage: StoryboardStage = {
      id,
      index: idx,
      title: input.localization?.translate(`stages.${id}.title`) ?? STAGE_META[id].title,
      caption: input.localization?.translate(`stages.${id}.caption`, { name }) ?? withName(STAGE_META[id].caption, name),
      narration: "", // filled below (needs the assembled stage)
      decisions,
      regionsIlluminated,
      indeterminate: isActive, // active live stage with unknown exact progress
      reached,
    };
    stage.narration = narrateStage(stage, name, input.mode, input.localization);
    return stage;
  });

  // completedStageCount = explanatory stages fully completed (NEVER a percentage).
  const completedStageCount = buildFinished
    ? STAGE_IDS.length
    : failed
      ? Math.max(0, activeIndex - 1)
      : Math.max(0, activeIndex - 1);

  const disclosureMode = isReplay ? "replay" : "live";
  void disclosureMode;

  return {
    mode: input.mode,
    learnerFirstName: name,
    stages,
    visualSignature: input.visualSignature,
    disclosure:
      "This is an AIVO learning profile—not a medical or neurological model. " +
      "You can review and correct what AIVO has learned before it is used.",
    completedStageCount,
    totalStages: STAGE_IDS.length,
    isModelComputationPercent: false,
    live: input.mode === "live" ? input.live : undefined,
  };
}

/**
 * Runtime guard used by tests and the route: the storyboard must never expose a numeric percentage
 * field and must declare itself non-percentage. Returns problems (empty when sound).
 */
export function storyboardTruthProblems(sb: Storyboard): string[] {
  const problems: string[] = [];
  if ((sb as { isModelComputationPercent: boolean }).isModelComputationPercent !== false) {
    problems.push("storyboard claims a model-computation percentage");
  }
  for (const key of Object.keys(sb)) {
    if (/percent|pct|progress(Percent)?$/i.test(key) && key !== "isModelComputationPercent") {
      problems.push(`storyboard exposes a forbidden percentage field: ${key}`);
    }
  }
  if (sb.completedStageCount > sb.totalStages) problems.push("completedStageCount exceeds totalStages");
  return problems;
}
