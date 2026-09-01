/**
 * TutorLearningPlanner (14-Tutor Agentic Completeness, Prompt 0A §A).
 *
 * Deterministic, curriculum-grounded plan composition: BEFORE instruction
 * begins, compose a schema-valid `TutorLearningPlanV2` from the tutor's
 * definition, its versioned pedagogy pack, a reviewed content pack, the
 * signed skill graphs, and the consent-minimized `TutorAdaptiveStateV2`.
 *
 * The planner is NOT a model call. Every segment references reviewed
 * content-pack activities; every misconception hypothesis comes from the
 * pedagogy pack's taxonomy; every adaptation cites the adaptive-state
 * field that justified it. The LLM turn agent later acts INSIDE this plan
 * through the existing guard chain — it never authors curriculum.
 *
 * Coverage honesty: composing for a band whose `coverageMatrix` entry is
 * not `"authored"` throws `PlannerError("band_not_authored")` unless the
 * caller explicitly allows scaffold (the same env-gated affordance the
 * deterministic session path uses). A scaffold band never silently plans.
 */
import { randomUUID } from "node:crypto";
import {
  TUTOR_PLAN_CONTRACT_VERSION,
  TUTOR_SUBJECTS,
  validateTutorLearningPlanV2,
  type TutorAdaptiveStateV2,
  type TutorAgentFunctioningLevel,
  type TutorLearningPlanV2,
  type TutorMisconceptionHypothesis,
  type TutorPedagogyPack,
  type TutorPlanPhase,
  type TutorPlanSegment,
  type TutorPlannedAdaptation,
  type TutorPrerequisiteProbe,
  type TutorRepresentationKind,
  type TutorResponseMethod,
  TUTOR_PLAN_PHASE_STAGE,
} from "@aivo/aivo-intelligence-contracts";
import type { Activity, ContentPack, ResponseMode } from "@aivo/content-pack";
import { SEED_GRAPHS, type SkillGraph } from "@aivo/skill-graphs";
import type { TutorDefinition, TutorFunctioningLevel } from "@aivo/tutor-sdk";
import type { TutorKey } from "@aivo/brand";
import { adaptiveStateDigest } from "./adaptive-state.js";

/** Planner implementation version — pinned into every plan's provenance. */
export const PLANNER_VERSION = "tutor-learning-planner@2.0.0";

export type PlannerErrorCode =
  | "band_not_authored"
  | "band_not_declared"
  | "no_usable_content"
  | "plan_invalid";

export class PlannerError extends Error {
  constructor(
    public readonly code: PlannerErrorCode,
    message: string,
    public readonly issues: Array<{ code: string; detail: string; path?: string }> = [],
  ) {
    super(message);
    this.name = "PlannerError";
  }
}

export interface PlannerInput {
  tutorKey: TutorKey;
  def: TutorDefinition;
  pedagogyPack: TutorPedagogyPack;
  contentPack: ContentPack;
  adaptiveState: TutorAdaptiveStateV2;
  tenantId: string;
  learnerId: string;
  /** Versions pinned into provenance. */
  tutorProfileVersion: string;
  /** Objective override (syllabus/holiday-plan driven), else derived. */
  objectiveSkillIds?: string[];
  /** Allow planning a scaffold band (env-gated, mirrors planSession). */
  allowScaffold?: boolean;
  /** Clock override for tests. */
  now?: () => Date;
  /** Id factory override for tests (deterministic plans). */
  idFactory?: () => string;
}

/* ------------------------------ helpers ------------------------------- */

/** ContentPack ResponseMode → contract TutorResponseMethod. */
const RESPONSE_MODE_MAP: Record<ResponseMode, TutorResponseMethod> = {
  verbal: "verbal",
  single_word: "single_word",
  text: "text",
  selection: "selection",
  pointing: "pointing",
  aac_symbol: "aac_symbol",
  eye_gaze: "eye_gaze",
  gesture: "gesture",
  manipulation: "manipulation",
  drawing: "drawing",
};

function activityLevels(activity: Activity): readonly string[] {
  return activity.adaptations?.functioningLevels ?? [];
}

/** Does this activity serve the session's functioning level? */
function servesLevel(activity: Activity, level: TutorFunctioningLevel): boolean {
  const levels = activityLevels(activity);
  return levels.length === 0 ? level === "STANDARD" : levels.includes(level);
}

/**
 * Response methods for a segment: the activity's level variant first, then
 * the learner's own methods, intersected so nothing unusable is offered.
 */
function segmentResponseMethods(
  activity: Activity,
  level: TutorFunctioningLevel,
  learnerMethods: readonly TutorResponseMethod[],
): TutorResponseMethod[] {
  const variant = activity.adaptations?.variants?.[level as never] as
    | { responseMode?: ResponseMode }
    | undefined;
  const fromVariant = variant?.responseMode ? [RESPONSE_MODE_MAP[variant.responseMode]] : [];
  const merged = [...new Set([...fromVariant, ...learnerMethods])];
  return merged.length > 0 ? merged : [...learnerMethods];
}

function variantSupports(activity: Activity, level: TutorFunctioningLevel): string[] {
  const variant = activity.adaptations?.variants?.[level as never] as
    | { supports?: string[] }
    | undefined;
  return variant?.supports ? [...variant.supports] : [];
}

/** Find the graphs backing this tutor, from its declared refs. */
export function graphsForDefinition(def: TutorDefinition): SkillGraph[] {
  const refs = new Set(def.skillGraphRefs);
  return SEED_GRAPHS.filter((g) => refs.has(g.id));
}

/** Direct prerequisites of a skill across the tutor's graphs. */
function directPrerequisites(skillId: string, graphs: readonly SkillGraph[]): string[] {
  for (const graph of graphs) {
    const skill = graph.skills.find((s) => s.id === skillId);
    if (skill) return [...skill.prerequisites];
  }
  return [];
}

/** Representation choice per phase from the pedagogy ladder + state. */
function representationFor(
  phase: TutorPlanPhase,
  ladder: readonly TutorRepresentationKind[],
  level: TutorFunctioningLevel,
): TutorRepresentationKind {
  const first = ladder[0] ?? "pictorial";
  const mid = ladder[Math.min(1, ladder.length - 1)] ?? first;
  const last = ladder[ladder.length - 1] ?? mid;
  // Below-STANDARD levels stay on earlier, more accessible rungs longer.
  const accessible = level === "STANDARD" || level === "SUPPORTED";
  switch (phase) {
    case "prerequisite_check":
    case "concept":
    case "context":
      return first;
    case "worked_example":
    case "guided_practice":
      return accessible ? mid : first;
    // Mastery requires success under MULTIPLE representations, so the
    // independent-channel phases deliberately span two rungs: independent
    // practice at the bridge rung, application/transfer at the target
    // rung (one rung earlier for high-support levels).
    case "independent_practice":
      return accessible ? mid : first;
    case "application":
    case "transfer":
      return accessible ? last : mid;
    case "reflection":
    case "retrieval":
      return mid;
  }
}

/* ------------------------------ planner ------------------------------- */

/**
 * Compose a `TutorLearningPlanV2`. Throws `PlannerError` when the band is
 * not honestly plannable or the content pack cannot close the loop.
 */
export function composeLearningPlan(input: PlannerInput): TutorLearningPlanV2 {
  const now = (input.now ?? (() => new Date()))();
  const newId = input.idFactory ?? randomUUID;
  const { def, pedagogyPack, contentPack, adaptiveState } = input;
  const level = adaptiveState.functioningLevel as TutorFunctioningLevel;

  // ── Coverage honesty gate ──────────────────────────────────────────────
  const band = contentPack.gradeBand;
  if (!def.gradeBands.includes(band)) {
    throw new PlannerError(
      "band_not_declared",
      `tutor ${input.tutorKey} does not declare grade band "${band}"`,
    );
  }
  const coverage = def.coverageMatrix?.[band];
  if (coverage !== "authored" && input.allowScaffold !== true) {
    throw new PlannerError(
      "band_not_authored",
      `grade band "${band}" is ${coverage ?? "undeclared"} for ${input.tutorKey} — refusing to plan production instruction from unproven content`,
    );
  }

  // ── Usable activities (this functioning level only) ────────────────────
  const usable = contentPack.activities.filter((a) => servesLevel(a, level));
  const byPhase = (phase: Activity["phase"]): Activity[] =>
    usable.filter((a) => a.phase === phase);
  const instruction = byPhase("instruction");
  const guided = byPhase("guided_practice");
  const independent = byPhase("independent_practice");
  const formative = byPhase("formative_check");
  const transfer = byPhase("transfer");
  const summative = byPhase("summative");
  if (
    instruction.length === 0 ||
    guided.length === 0 ||
    independent.length === 0 ||
    transfer.length === 0 ||
    summative.length === 0
  ) {
    throw new PlannerError(
      "no_usable_content",
      `content pack "${contentPack.id}" cannot close the loop at level ${level} (needs instruction/guided/independent/transfer/summative activities serving that level)`,
    );
  }

  // ── Objective ──────────────────────────────────────────────────────────
  const graphs = graphsForDefinition(def);
  const mastery = adaptiveState.skillMastery;
  const objectiveSkillIds =
    input.objectiveSkillIds && input.objectiveSkillIds.length > 0
      ? [...input.objectiveSkillIds]
      : (() => {
          // The least-mastered skill that instruction actually teaches;
          // pack order breaks ties so plans are deterministic.
          const taught = [...new Set(instruction.map((a) => a.skillId))];
          taught.sort((a, b) => (mastery[a] ?? 0) - (mastery[b] ?? 0));
          return [taught[0] ?? instruction[0]!.skillId];
        })();
  const primarySkillId = objectiveSkillIds[0]!;
  const objectiveSkill = graphs
    .flatMap((g) => g.skills)
    .find((s) => s.id === primarySkillId);

  // ── Segments ───────────────────────────────────────────────────────────
  const learnerMethods = adaptiveState.responseMethods as readonly TutorResponseMethod[];
  const ladder = pedagogyPack.representationLadder.map((r) => r.kind);
  let seq = 0;
  const makeSegment = (
    phase: TutorPlanPhase,
    activities: Activity[],
    overrides: Partial<TutorPlanSegment> = {},
  ): TutorPlanSegment => {
    seq += 1;
    const lead = activities[0]!;
    return {
      segmentId: `seg-${seq}-${phase}`,
      phase,
      stage: TUTOR_PLAN_PHASE_STAGE[phase],
      skillId: lead.skillId,
      representation: representationFor(phase, ladder, level),
      activityRefs: activities.map((a) => a.id),
      responseMethodOptions: segmentResponseMethods(lead, level, learnerMethods),
      supports: variantSupports(lead, level),
      evidenceChannel:
        phase === "independent_practice" || phase === "application" || phase === "transfer"
          ? "independent"
          : "supported",
      ...overrides,
    };
  };

  // Prerequisite probes prefer activities on actual prerequisite skills.
  const prerequisiteIds = directPrerequisites(primarySkillId, graphs);
  const probeActivities =
    formative.filter((a) => prerequisiteIds.includes(a.skillId)).slice(0, 2)
      .concat(formative.filter((a) => !prerequisiteIds.includes(a.skillId)))
      .slice(0, 2);
  const prereqSegment = makeSegment(
    "prerequisite_check",
    probeActivities.length > 0 ? probeActivities : [formative[0] ?? instruction[0]!],
  );

  const conceptSegment = makeSegment("concept", [instruction[0]!]);
  const contextLead =
    instruction.find((a, i) => i > 0 && (a.type === "narration" || a.type === "video")) ??
    instruction[Math.min(1, instruction.length - 1)]!;
  const contextSegment = makeSegment("context", [contextLead]);

  const workedLead = guided.find((a) => a.difficulty === "intro") ?? guided[0]!;
  const workedSegment = makeSegment("worked_example", [workedLead]);
  const guidedRest = guided.filter((a) => a.id !== workedLead.id);
  const guidedSegment = makeSegment(
    "guided_practice",
    guidedRest.length > 0 ? guidedRest.slice(0, 2) : [guided[0]!],
    { masterySignal: { criterion: "answers correctly as support fades", threshold: 0.6 } },
  );
  const independentSegment = makeSegment("independent_practice", independent.slice(0, 2), {
    masterySignal: { criterion: "solves without scaffold or hint", threshold: 0.8 },
  });
  const applicationSegment = makeSegment("application", [summative[0]!], {
    masterySignal: { criterion: "applies the skill inside the taught context", threshold: 0.8 },
  });

  const taughtFamily = pedagogyPack.transferRules.contextFamilies[0] ?? "taught context";
  const novelFamily =
    pedagogyPack.transferRules.contextFamilies.find((f) => f !== taughtFamily) ??
    "a materially new context";
  const transferSegment = makeSegment("transfer", transfer.slice(0, 2), {
    novelContextDescriptor: `${novelFamily} — ${transfer[0]!.title}`,
    masterySignal: { criterion: "chooses a working strategy in a new context", threshold: 0.8 },
  });

  const reflectionLead =
    usable.find((a) => a.freeForm === true) ?? summative[summative.length - 1]!;
  const reflectionSegment = makeSegment("reflection", [reflectionLead]);

  const segments = [
    prereqSegment,
    conceptSegment,
    contextSegment,
    workedSegment,
    guidedSegment,
    independentSegment,
    applicationSegment,
    transferSegment,
    reflectionSegment,
  ];

  // ── Prerequisite probes / misconception hypotheses ─────────────────────
  const prerequisiteProbes: TutorPrerequisiteProbe[] = prerequisiteIds
    .slice(0, 2)
    .map((skillId, i) => ({
      probeId: `probe-${i + 1}`,
      skillId,
      activityRef: formative.find((a) => a.skillId === skillId)?.id,
      onGapSegmentId: conceptSegment.segmentId,
    }));

  const recentIds = new Set(adaptiveState.recentMisconceptions.map((m) => m.misconceptionId));
  const misconceptionHypotheses: TutorMisconceptionHypothesis[] = pedagogyPack.misconceptionTaxonomy
    .filter((entry) =>
      entry.skillAreas.some((prefix) =>
        objectiveSkillIds.some((id) => id.startsWith(prefix)) ||
        segments.some((s) => s.skillId.startsWith(prefix)),
      ) || recentIds.has(entry.id),
    )
    .map((entry) => ({
      misconceptionId: entry.id,
      skillId: primarySkillId,
      priorLikelihood: recentIds.has(entry.id)
        ? ("high" as const)
        : (mastery[primarySkillId] ?? 0) < 0.5
          ? ("medium" as const)
          : ("low" as const),
      checkSegmentId: guidedSegment.segmentId,
    }))
    .sort((a, b) => {
      const rank = { high: 0, medium: 1, low: 2 } as const;
      return rank[a.priorLikelihood] - rank[b.priorLikelihood];
    })
    .slice(0, 4);

  // ── Planned adaptations (each cites its adaptive-state source) ─────────
  const adaptations: TutorPlannedAdaptation[] = [];
  let adaptationSeq = 0;
  const addAdaptation = (
    kind: TutorPlannedAdaptation["kind"],
    reason: string,
    sourceField: string,
    segmentIds: string[] = [],
  ) => {
    adaptationSeq += 1;
    adaptations.push({ adaptationId: `adapt-${adaptationSeq}`, kind, reason, sourceField, segmentIds });
  };
  if (adaptiveState.processingPattern?.extraThinkingTimeMs) {
    addAdaptation(
      "extra_processing_time",
      "Extra thinking time helps you show what you know.",
      "processingPattern.extraThinkingTimeMs",
    );
  }
  if (level === "SUPPORTED") {
    addAdaptation(
      "chunked_instructions",
      "One step at a time keeps every step clear.",
      "functioningLevel",
    );
    addAdaptation(
      "worked_example_first",
      "Seeing one worked through first makes the next one yours.",
      "functioningLevel",
      [workedSegment.segmentId],
    );
  }
  if (level === "LOW_VERBAL") {
    addAdaptation(
      "reduced_choices",
      "Fewer choices keep the focus on the idea.",
      "functioningLevel",
    );
  }
  if (level === "NON_VERBAL" || level === "PRE_SYMBOLIC") {
    addAdaptation(
      "response_method_alternative",
      "You can answer by touching, moving, or choosing — talking is never required.",
      "responseMethods",
    );
  }
  if (adaptiveState.sensoryNeeds.includes("reduced_motion")) {
    addAdaptation(
      "sensory_reduction",
      "Calm, steady screens help you stay comfortable.",
      "sensoryNeeds",
    );
  }
  const interest = adaptiveState.interests[0];
  if (interest) {
    addAdaptation(
      "interest_context",
      `Today's examples are about ${interest.label} because you said you like it.`,
      "interests",
      [contextSegment.segmentId],
    );
  }
  if (
    adaptiveState.instructionalGradeBand &&
    adaptiveState.enrolledGradeBand &&
    adaptiveState.instructionalGradeBand !== adaptiveState.enrolledGradeBand
  ) {
    addAdaptation(
      "register_shift",
      "The ideas meet you where you are — the way we talk stays your age.",
      "instructionalGradeBand",
    );
  }

  // ── Assemble + validate ────────────────────────────────────────────────
  const bandRegister = pedagogyPack.gradeBandLadder[band as never];
  const plan: TutorLearningPlanV2 = {
    planId: newId(),
    planVersion: 1,
    contractVersion: TUTOR_PLAN_CONTRACT_VERSION,
    tutorKey: input.tutorKey,
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    functioningLevel: level as TutorAgentFunctioningLevel,
    objective: {
      objectiveId: `obj-${primarySkillId}`,
      statement:
        objectiveSkill?.description ??
        `Learn and apply: ${objectiveSkill?.title ?? primarySkillId}`,
      subjectId: TUTOR_SUBJECTS[input.tutorKey][0]!,
      gradeBand: band,
      skillIds: objectiveSkillIds,
      standardRefs: (objectiveSkill?.frameworkRefs ?? []).map((ref) => ({
        framework: ref.framework,
        code: ref.code,
        label: ref.label,
      })),
    },
    provenance: {
      skillGraphRefs: graphs.map((g) => `${g.id}@${g.version}`),
      contentPackRefs: [
        {
          packId: contentPack.id,
          version: contentPack.version,
          contentDigest: contentPack.review?.contentDigest,
        },
      ],
      curriculumPolicyId: "assignment-first@1",
      pedagogyPackVersion: pedagogyPack.packVersion,
      plannerVersion: PLANNER_VERSION,
      adaptiveStateDigest: adaptiveStateDigest(adaptiveState),
      tutorProfileVersion: input.tutorProfileVersion,
    },
    prerequisiteProbes,
    misconceptionHypotheses,
    representationLadder: ladder,
    contextAnchor: interest
      ? { label: interest.label, interestProvenance: interest.provenance }
      : { label: contentPack.title },
    segments,
    plannedAdaptations: adaptations,
    safetyRequirements: pedagogyPack.safetyBoundaries.map((b) => b.rule),
    masteryCriteria: {
      independentSuccessesRequired: 2,
      representationsRequired: Math.min(2, ladder.length),
      transferRequired: true,
      explanationRequired: true,
      retrievalRequired: true,
    },
    transferCriteria: {
      requiresNovelContext: true,
      minTransferItems: 1,
      contextFamilies: [...pedagogyPack.transferRules.contextFamilies],
    },
    retentionSchedule: {
      scheduleVersion: "spaced-2-7@1",
      intervals: [
        { afterDays: 2, skillIds: objectiveSkillIds },
        { afterDays: 7, skillIds: objectiveSkillIds },
      ],
    },
    fallback: {
      kind: "deterministic_lesson",
      contentPackRef: { packId: contentPack.id, version: contentPack.version },
      learnerNote: "We'll keep going with today's planned activities.",
    },
    whyThis: {
      learnerExplanation: interest
        ? `Today's ${bandRegister ? "work" : "lesson"} uses ${interest.label} examples because you said you like it, and we practice step by step until you can do it on your own.`
        : "We start from what you already know, practice together, then you show it on your own in a brand-new situation.",
      adultExplanation:
        `Plan grounded in ${graphs.map((g) => g.id).join(", ") || "the tutor's skill graphs"}; ` +
        `content pack ${contentPack.id}@${contentPack.version}; pedagogy pack ${pedagogyPack.packVersion}; ` +
        `adaptations: ${adaptations.map((a) => a.kind).join(", ") || "none"}.`,
    },
    createdAt: now.toISOString(),
  };

  const issues = validateTutorLearningPlanV2(plan);
  if (issues.length > 0) {
    throw new PlannerError(
      "plan_invalid",
      `composed plan failed contract validation: ${issues.map((i) => i.code).join(", ")}`,
      issues,
    );
  }
  return plan;
}
