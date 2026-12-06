import type { EarlyCommunicationStage, TrialRecord } from "@aivo/aivo-intelligence-contracts";
import { aivoEarlyLearningGraph, EARLY_LEARNING_SKILLS, type EarlyLearningSkill } from "@aivo/skill-graphs";
import type { Activity, AgentReview, ContentPack, GradeBand, LevelVariant, ResponseMode } from "../types.js";
import {
  EARLY_LEARNING_REQUEST_KEYS,
  EARLY_LEARNING_REQUEST_PRACTICE,
  EARLY_LEARNING_SCENARIOS,
  EARLY_LEARNING_TEACHING,
  type EarlyLearningScenario,
  type EarlyLearningSequenceId,
  type EarlyLearningTeaching,
} from "./early-learning-sequences.js";

export type EarlyLearningAgeRegister = keyof typeof EARLY_LEARNING_SCENARIOS;

export interface EarlyLearningActivity extends Activity {
  stage: EarlyCommunicationStage;
  sequenceId: EarlyLearningSequenceId;
}

export interface EarlyLearningSequence {
  skill: EarlyLearningSkill;
  materials: string;
  teaching: EarlyLearningTeaching;
  activities: readonly EarlyLearningActivity[];
  /** Labels for the adult preparing actual objects, their photos, or the
   * learner's own symbols. These are not interactive text-only choices. */
  materialLabels?: readonly string[];
  requestPractice?: typeof EARLY_LEARNING_REQUEST_PRACTICE;
}

export interface EarlyLearningActivityPack extends ContentPack {
  ageRegister: EarlyLearningAgeRegister;
  sequences: Readonly<Record<EarlyLearningSequenceId, EarlyLearningSequence>>;
  activities: EarlyLearningActivity[];
}

const RESPONSE_MODES: ResponseMode[] = [
  "selection", "pointing", "gesture", "eye_gaze", "switch_scan", "manipulation", "aac_symbol",
];

const PHASES = ["instruction", "guided_practice", "transfer"] as const;
const PRE_SYMBOLIC_SEQUENCES: ReadonlySet<EarlyLearningSequenceId> = new Set([
  "causeAndEffect", "contingency", "jointAttention", "objectChoice", "requests",
]);
const AGENT_REVIEW: AgentReview = {
  writer: "codex-cx6-storage-2026-12-06",
  reviewer: "codex-render-cx6-review-20261206",
  reviewedAt: "2026-12-06T22:16:00Z",
  batch: "cx6-early-learning-2026-12-06",
};

function buildSequence(
  register: EarlyLearningAgeRegister,
  sequenceId: EarlyLearningSequenceId,
  scenario: EarlyLearningScenario,
): EarlyLearningSequence {
  const skill = EARLY_LEARNING_SKILLS[sequenceId];
  const teaching: EarlyLearningTeaching = EARLY_LEARNING_TEACHING[sequenceId];
  const prompts = [scenario.show, scenario.try, scenario.apply];
  const activities = PHASES.map((phase, index): EarlyLearningActivity => {
    const evidenceClaim = { demand: "unscored_expression", note: teaching.evidence } as const;
    const nonVerbal: LevelVariant = {
      prompt: scenario.shortPrompts[index]!, type: "narration", choices: [],
      responseMode: teaching.choice?.representation === "symbols" ? "aac_symbol" : "selection",
      responseModes: RESPONSE_MODES,
      supports: [scenario.materials, teaching.errorlessMethod, teaching.promptFading],
      evidenceClaim, scoring: "prompt_level", authoredBy: "agent_checked", agentReview: AGENT_REVIEW,
    };
    const preSymbolic: LevelVariant | undefined = PRE_SYMBOLIC_SEQUENCES.has(sequenceId)
      ? {
          ...nonVerbal,
          responseMode: "gesture",
          supports: [teaching.errorlessMethod, scenario.materials, teaching.promptFading],
          scoring: "observational",
        }
      : undefined;
    return {
      id: `early-learning-${register.replaceAll("_", "-")}-${sequenceId}-${phase}`,
      title: skill.title, skillId: skill.id, stage: skill.stage, sequenceId,
      type: "narration", prompt: prompts[index]!, phase,
      difficulty: phase === "instruction" ? "intro" : "core",
      evidenceClaim, scoring: "prompt_level",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", ...(preSymbolic ? ["PRE_SYMBOLIC" as const] : [])],
        variants: { NON_VERBAL: nonVerbal, ...(preSymbolic ? { PRE_SYMBOLIC: preSymbolic } : {}) },
      },
    };
  });

  return {
    skill, teaching, activities, materials: scenario.materials,
    ...(scenario.options ? { materialLabels: scenario.options } : {}),
    ...(sequenceId === "requests" ? { requestPractice: EARLY_LEARNING_REQUEST_PRACTICE } : {}),
  };
}

function buildPack(register: EarlyLearningAgeRegister, title: string, gradeBand: GradeBand): EarlyLearningActivityPack {
  const scenarios = EARLY_LEARNING_SCENARIOS[register];
  const sequenceIds = Object.keys(EARLY_LEARNING_SKILLS) as EarlyLearningSequenceId[];
  const entries = sequenceIds.map((key) => [key, buildSequence(register, key, scenarios[key])] as const);
  return {
    id: `aivo-early-learning-${register.replaceAll("_", "-")}`,
    title, gradeBand, ageRegister: register,
    subject: "speech", version: "0.1.0-draft", schemaVersion: 1,
    skillGraphRefs: [aivoEarlyLearningGraph.id], publisher: { name: "AIVO" }, license: "Proprietary",
    // Legacy ContentPack requires a timestamp. The draft never enters the published seed registry.
    publishedAt: "2026-12-06T00:00:00Z",
    assets: [], activities: entries.flatMap(([, sequence]) => sequence.activities),
    sequences: Object.fromEntries(entries) as Record<EarlyLearningSequenceId, EarlyLearningSequence>,
  };
}

/** Draft packs for the dedicated stage-based path (CC10). They are excluded
 * from the general seed registry and cannot be served through that registry. */
export const EARLY_LEARNING_ACTIVITY_PACKS: Readonly<Record<EarlyLearningAgeRegister, EarlyLearningActivityPack>> = {
  ages_3_7: buildPack("ages_3_7", "Early learning through art and play", "PRE_K"),
  ages_8_13: buildPack("ages_8_13", "Early learning through a map project", "6"),
  ages_14_21: buildPack("ages_14_21", "Early learning through community activities", "ADULT"),
};

/** An unknown age or one outside the three authored registers has no pack. */
export function getEarlyLearningActivityPack(ageYears: number): EarlyLearningActivityPack | undefined {
  if (!Number.isInteger(ageYears) || ageYears < 3 || ageYears > 21) return undefined;
  const register = ageYears <= 7 ? "ages_3_7" : ageYears <= 13 ? "ages_8_13" : "ages_14_21";
  return EARLY_LEARNING_ACTIVITY_PACKS[register];
}

export { EARLY_LEARNING_REQUEST_KEYS };

/** Binds an adult's recorded observation to the activity they actually saw.
 * The canonical evidence classifier treats all of these as observations,
 * even an independent response. Access assistance can be recorded separately
 * by the caller and must not be mistaken for prompting the answer. */
export function toEarlyLearningTrialRecord(
  activity: EarlyLearningActivity,
  observation: Omit<TrialRecord, "source" | "activityId" | "skillId">,
): TrialRecord {
  return { ...observation, activityId: activity.id, skillId: activity.skillId, source: "adult_observation" };
}
