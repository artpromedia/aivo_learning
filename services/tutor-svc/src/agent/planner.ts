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
  type TutorPlanDraftSupplementRef,
  type TutorPlannedAdaptation,
  type TutorPrerequisiteProbe,
  type TutorRepresentationKind,
  type TutorResponseMethod,
  TUTOR_PLAN_PHASE_STAGE,
  TUTOR_REPRESENTATION_KINDS,
} from "@aivo/aivo-intelligence-contracts";
import type { Activity, ContentPack, ResponseMode } from "@aivo/content-pack";
import { SEED_GRAPHS, type SkillGraph } from "@aivo/skill-graphs";
import type { TutorDefinition, TutorFunctioningLevel } from "@aivo/tutor-sdk";
import type { TutorKey } from "@aivo/brand";
import { ADAPTIVE_STATE_DIGEST_SCHEME, adaptiveStateDigest } from "./adaptive-state.js";
import {
  DRAFT_ACTIVITY_ID_PREFIX,
  citedDraftActivityIds,
} from "../content-packs/draft-supplements.js";

/** Planner implementation version — pinned into every plan's provenance.
 *  3.0.0 (PF02/PF03): objective-bound content selection, true response
 *  compatibility, activity-derived representations, honest interest claims. */
export const PLANNER_VERSION = "tutor-learning-planner@3.0.0";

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
  /**
   * PF03: activity ids this learner already saw (prior outcome evidence).
   * Transfer prefers unexposed items; novelty is re-checked at outcome time.
   */
  priorExposedActivityIds?: readonly string[];
  /**
   * Draft (pending human review) supplement layered on `contentPack` by
   * `withDraftSupplements`. Recorded in the plan's content-pack provenance
   * ONLY when a segment or probe actually cites one of its activities; a
   * draft activity cited without this provenance is refused.
   */
  draftSupplement?: TutorPlanDraftSupplementRef | null;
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
  switch_scan: "switch_scan",
  gesture: "gesture",
  manipulation: "manipulation",
  drawing: "drawing",
};

/**
 * Access methods that can operate a SELECTION response (choosing among
 * shown options). They change how the learner selects, not what is
 * measured, so a selection item stays valid under any of them — including
 * AAC symbol selection and switch scanning.
 */
const SELECTION_ACCESS_METHODS: readonly TutorResponseMethod[] = [
  "selection",
  "pointing",
  "aac_symbol",
  "eye_gaze",
  "switch_scan",
  "partner_assisted",
];

function activityLevels(activity: Activity): readonly string[] {
  return activity.adaptations?.functioningLevels ?? [];
}

/** Does this activity serve the session's functioning level? */
function servesLevel(activity: Activity, level: TutorFunctioningLevel): boolean {
  const levels = activityLevels(activity);
  return levels.length === 0 ? level === "STANDARD" : levels.includes(level);
}

function expandResponseMode(mode: ResponseMode): readonly TutorResponseMethod[] {
  const mapped = RESPONSE_MODE_MAP[mode];
  return mapped === "selection" ? SELECTION_ACCESS_METHODS : [mapped];
}

/**
 * The response methods an activity actually accepts at this level, from
 * its authored variant or its type. `null` = a presentational activity
 * (narration/video/audio) that asks for no scored response.
 */
export function activityResponseMethods(
  activity: Activity,
  level: TutorFunctioningLevel,
): TutorResponseMethod[] | null {
  // Presentational activities ask for no scored response and must never
  // block AAC-only, switch-only, or eye-gaze-only learners even if an
  // authored variant carries a default responseMode field.
  if (activity.type === "narration" || activity.type === "video" || activity.type === "audio") {
    return null;
  }
  const variant = activity.adaptations?.variants?.[level as never] as
    | { responseMode?: ResponseMode; responseModes?: ResponseMode[] }
    | undefined;
  if (Array.isArray(variant?.responseModes) && variant.responseModes.length > 0) {
    const expanded = new Set<TutorResponseMethod>();
    for (const mode of variant.responseModes) {
      for (const method of expandResponseMode(mode)) expanded.add(method);
    }
    return [...expanded];
  }
  if (variant?.responseMode) {
    return [...expandResponseMode(variant.responseMode)];
  }
  switch (activity.type) {
    case "multiple_choice":
    case "tap":
    case "match":
      return [...SELECTION_ACCESS_METHODS];
    case "drag_drop":
      return ["manipulation"];
    case "voice":
      return ["verbal", "single_word"];
    case "draw":
      return ["drawing"];
  }
  return null;
}

/**
 * PF02: a TRUE intersection — the activity's accepted methods AND the
 * learner's usable methods, learner preference order kept. Empty means
 * the activity is not usable by this learner; nothing is unioned in.
 */
export function compatibleResponseMethods(
  activity: Activity,
  level: TutorFunctioningLevel,
  learnerMethods: readonly TutorResponseMethod[],
): TutorResponseMethod[] {
  const accepted = activityResponseMethods(activity, level);
  if (accepted === null) return [...learnerMethods];
  return learnerMethods.filter((m) => accepted.includes(m));
}

function variantSupports(activity: Activity, level: TutorFunctioningLevel): string[] {
  const variant = activity.adaptations?.variants?.[level as never] as
    | { supports?: string[] }
    | undefined;
  return variant?.supports ? [...variant.supports] : [];
}

const REPRESENTATION_SET: ReadonlySet<string> = new Set(TUTOR_REPRESENTATION_KINDS);

/**
 * PF03: the representation the learner ACTUALLY sees, from the reviewed
 * activity: an explicit `representation:<kind>` tag wins, otherwise the
 * activity type and its assets decide. Never a phase-ladder label.
 */
export function activityRepresentation(activity: Activity): TutorRepresentationKind {
  for (const tag of activity.tags ?? []) {
    const m = /^representation:(.+)$/.exec(tag);
    if (m && REPRESENTATION_SET.has(m[1]!)) return m[1] as TutorRepresentationKind;
  }
  const hasAssets = (activity.assetRefs?.length ?? 0) > 0;
  switch (activity.type) {
    case "draw":
    case "video":
      return "pictorial";
    case "drag_drop":
      return "interactive";
    case "voice":
    case "narration":
      return hasAssets ? "pictorial" : "verbal";
    case "audio":
      return "audio";
    case "multiple_choice":
    case "tap":
    case "match":
      return hasAssets ? "pictorial" : "symbolic";
  }
  return "symbolic";
}

/** PF03: the reviewed context family tag (`context:<family>`), if any. */
export function activityContextFamily(activity: Activity): string | undefined {
  for (const tag of activity.tags ?? []) {
    const m = /^context:(.+)$/.exec(tag);
    if (m && m[1]) return m[1];
  }
  return undefined;
}

/** Find the graphs backing this tutor, from its declared refs. */
export function graphsForDefinition(def: TutorDefinition): SkillGraph[] {
  const refs = new Set(def.skillGraphRefs);
  return SEED_GRAPHS.filter((g) => refs.has(g.id));
}

/** Direct prerequisites of a skill across the tutor's graphs. */
export function directPrerequisites(skillId: string, graphs: readonly SkillGraph[]): string[] {
  for (const graph of graphs) {
    const skill = graph.skills.find((s) => s.id === skillId);
    if (skill) return [...skill.prerequisites];
  }
  return [];
}

/** Transitive prerequisites of a skill across the tutor's graphs (BFS order). */
export function transitivePrerequisites(skillId: string, graphs: readonly SkillGraph[]): string[] {
  const seen = new Set<string>([skillId]);
  const out: string[] = [];
  const queue = directPrerequisites(skillId, graphs);
  while (queue.length > 0) {
    const next = queue.shift()!;
    if (seen.has(next)) continue;
    seen.add(next);
    out.push(next);
    queue.push(...directPrerequisites(next, graphs));
  }
  return out;
}

/** Plan phase → the content-pack phases that may honestly back it. */
const PHASE_CONTENT: Readonly<Record<TutorPlanPhase, readonly NonNullable<Activity["phase"]>[]>> = {
  prerequisite_check: ["formative_check", "independent_practice", "guided_practice"],
  concept: ["instruction", "reteach"],
  context: ["instruction"],
  worked_example: ["guided_practice", "reteach"],
  guided_practice: ["guided_practice", "reteach"],
  independent_practice: ["independent_practice", "formative_check"],
  application: ["summative"],
  transfer: ["transfer"],
  reflection: ["summative", "independent_practice", "guided_practice", "instruction", "transfer"],
  retrieval: ["formative_check", "independent_practice", "summative"],
};

/**
 * PF03: semantic validation of a plan against the content it cites and
 * the skill graph — not just "the ids and phase names exist". Every
 * activity must exist, teach the segment's skill, belong to a content
 * phase that can back the segment phase, and accept every response method
 * the segment offers; probes/bridges must sit on a real prerequisite.
 */
export function validatePlanAgainstContent(
  plan: TutorLearningPlanV2,
  contentPackOrPacks: ContentPack | readonly ContentPack[],
  graphs: readonly SkillGraph[],
): Array<{ code: string; detail: string; path?: string }> {
  const issues: Array<{ code: string; detail: string; path?: string }> = [];
  const packs = Array.isArray(contentPackOrPacks) ? contentPackOrPacks : [contentPackOrPacks];
  const byId = new Map<string, Activity>();
  for (const pack of packs) {
    for (const a of pack.activities) {
      if (!byId.has(a.id)) byId.set(a.id, a);
    }
  }
  const packLabel = packs.map((p) => `${p.id}@${p.version}`).join(", ");
  const level = plan.functioningLevel as TutorFunctioningLevel;
  const objective = new Set(plan.objective.skillIds);
  const prerequisitesOfObjective = new Set(
    plan.objective.skillIds.flatMap((id) => transitivePrerequisites(id, graphs)),
  );
  for (const segment of plan.segments) {
    const at = `segments.${segment.segmentId}`;
    for (const ref of segment.activityRefs) {
      const activity = byId.get(ref);
      if (!activity) {
        issues.push({ code: "activity_not_in_pack", detail: `"${ref}" is not in ${packLabel}`, path: at });
        continue;
      }
      if (activity.skillId !== segment.skillId) {
        issues.push({
          code: "activity_skill_mismatch",
          detail: `"${ref}" teaches "${activity.skillId}", segment "${segment.segmentId}" claims "${segment.skillId}"`,
          path: at,
        });
      }
      const allowed = PHASE_CONTENT[segment.phase];
      if (!activity.phase || !(allowed.includes(activity.phase) || (segment.phase === "reflection" && activity.freeForm === true))) {
        issues.push({
          code: "activity_phase_mismatch",
          detail: `"${ref}" (${activity.phase ?? "no phase"}) cannot back a ${segment.phase} segment`,
          path: at,
        });
      }
      const accepted = activityResponseMethods(activity, level);
      if (accepted !== null) {
        const unusable = segment.responseMethodOptions.filter((m) => !accepted.includes(m));
        if (unusable.length > 0) {
          issues.push({
            code: "response_method_incompatible",
            detail: `segment "${segment.segmentId}" offers ${unusable.join(", ")} but "${ref}" accepts ${accepted.join(", ")}`,
            path: at,
          });
        }
      }
    }
    if (plan.learnerAccess) {
      const outside = segment.responseMethodOptions.filter((m) => !plan.learnerAccess!.responseMethods.includes(m));
      if (outside.length > 0) {
        issues.push({
          code: "response_method_not_usable",
          detail: `segment "${segment.segmentId}" offers ${outside.join(", ")}, which the learner cannot use`,
          path: at,
        });
      }
    }
    if (
      (segment.objectiveRole === "prerequisite_bridge" || segment.objectiveRole === "prerequisite_probe") &&
      !objective.has(segment.skillId) &&
      !prerequisitesOfObjective.has(segment.skillId)
    ) {
      issues.push({
        code: "bridge_not_a_prerequisite",
        detail: `"${segment.skillId}" is not a graph prerequisite of the objective`,
        path: at,
      });
    }
  }
  return issues;
}

/* ------------------------------ planner ------------------------------- */

/** The content-pack activities one objective skill needs for a full loop. */
interface SkillContent {
  instruction: Activity[];
  guided: Activity[];
  independent: Activity[];
  transfer: Activity[];
  summative: Activity[];
  formative: Activity[];
  reflection: Activity[];
}

/**
 * Draft (pending human review) activities only FILL a phase that reviewed
 * content cannot fill for this learner: when any reviewed activity is
 * usable for a phase, the drafts for that phase are left out.
 */
function preferReviewed(list: Activity[], draftIds: ReadonlySet<string>): Activity[] {
  if (draftIds.size === 0) return list;
  const reviewed = list.filter((a) => !draftIds.has(a.id));
  return reviewed.length > 0 ? reviewed : list;
}

function skillContent(
  usable: readonly Activity[],
  skillId: string,
  draftIds: ReadonlySet<string> = new Set(),
): SkillContent {
  const raw = (phase: Activity["phase"]) => usable.filter((a) => a.skillId === skillId && a.phase === phase);
  const of = (phase: Activity["phase"]) => preferReviewed(raw(phase), draftIds);
  return {
    instruction: of("instruction"),
    guided: of("guided_practice"),
    independent: of("independent_practice"),
    transfer: of("transfer"),
    summative: of("summative"),
    formative: of("formative_check"),
    reflection: preferReviewed(
      [...usable.filter((a) => a.skillId === skillId && a.freeForm === true), ...raw("summative")],
      draftIds,
    ),
  };
}

/** Which required content is missing for a skill (empty = complete loop). */
function missingFor(content: SkillContent): string[] {
  const missing: string[] = [];
  if (content.instruction.length === 0) missing.push("instruction");
  if (content.guided.length === 0) missing.push("guided_practice");
  if (content.independent.length === 0) missing.push("independent_practice");
  if (content.transfer.length === 0) missing.push("transfer");
  if (content.reflection.length === 0) missing.push("reflection (free-form or summative)");
  return missing;
}

/**
 * Compose a `TutorLearningPlanV2`. Throws `PlannerError` when the band is
 * not honestly plannable or the content pack cannot close the loop FOR THE
 * OBJECTIVE — an activity teaching another skill never fills a phase.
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

  // ── Usable activities: this level AND a response the learner can make ──
  const learnerMethods = adaptiveState.responseMethods as readonly TutorResponseMethod[];
  const usable = contentPack.activities.filter(
    (a) => servesLevel(a, level) && compatibleResponseMethods(a, level, learnerMethods).length > 0,
  );
  const draftIds: ReadonlySet<string> = new Set(input.draftSupplement?.activityIds ?? []);

  // ── Objective (PF03: content is selected FOR it, never by phase alone) ─
  const graphs = graphsForDefinition(def);
  const mastery = adaptiveState.skillMastery;
  const requested =
    input.objectiveSkillIds && input.objectiveSkillIds.length > 0
      ? [...new Set(input.objectiveSkillIds)].slice(0, 4)
      : null;
  let objectiveSkillIds: string[];
  if (requested) {
    const gaps = requested
      .map((skillId) => ({ skillId, missing: missingFor(skillContent(usable, skillId, draftIds)) }))
      .filter((g) => g.missing.length > 0);
    if (gaps.length > 0) {
      throw new PlannerError(
        "no_usable_content",
        `content pack "${contentPack.id}@${contentPack.version}" cannot teach the requested objective at level ${level} for this learner's response methods: ` +
          gaps.map((g) => `${g.skillId} lacks ${g.missing.join(", ")}`).join("; "),
        gaps.map((g) => ({
          code: "objective_content_gap",
          detail: `${g.skillId}: missing ${g.missing.join(", ")}`,
          path: `objective.skillIds.${g.skillId}`,
        })),
      );
    }
    objectiveSkillIds = requested;
  } else {
    // The least-mastered skill the pack can teach through the WHOLE loop;
    // pack order breaks ties so plans are deterministic.
    const order = new Map<string, number>();
    usable.forEach((a, i) => { if (!order.has(a.skillId)) order.set(a.skillId, i); });
    const complete = [...order.keys()].filter((id) => missingFor(skillContent(usable, id, draftIds)).length === 0);
    if (complete.length === 0) {
      throw new PlannerError(
        "no_usable_content",
        `content pack "${contentPack.id}@${contentPack.version}" has no skill with a complete instruction → guided → independent → transfer → reflection loop at level ${level} for this learner's response methods`,
        [{ code: "objective_content_gap", detail: `no complete single-skill loop in ${contentPack.id}`, path: "contentPack" }],
      );
    }
    complete.sort((a, b) => (mastery[a] ?? 0) - (mastery[b] ?? 0) || order.get(a)! - order.get(b)!);
    objectiveSkillIds = [complete[0]!];
  }
  const primarySkillId = objectiveSkillIds[0]!;
  const objectiveSkill = graphs
    .flatMap((g) => g.skills)
    .find((s) => s.id === primarySkillId);

  // ── Segments ───────────────────────────────────────────────────────────
  const exposed = new Set(input.priorExposedActivityIds ?? []);
  let seq = 0;
  const makeSegment = (
    phase: TutorPlanPhase,
    activities: Activity[],
    role: NonNullable<TutorPlanSegment["objectiveRole"]>,
    overrides: Partial<TutorPlanSegment> = {},
  ): TutorPlanSegment => {
    seq += 1;
    const lead = activities[0]!;
    // Every activity in a segment teaches the segment's skill and accepts
    // every method the segment offers: an item that shares no usable method
    // with the ones already grouped is left out, never unioned in.
    const sameSkill: Activity[] = [];
    let methods: TutorResponseMethod[] = [...learnerMethods];
    for (const a of activities) {
      if (a.skillId !== lead.skillId) continue;
      const narrowed = methods.filter((m) => compatibleResponseMethods(a, level, learnerMethods).includes(m));
      if (narrowed.length === 0) continue;
      methods = narrowed;
      sameSkill.push(a);
    }
    const family = activityContextFamily(lead);
    return {
      segmentId: `seg-${seq}-${phase}`,
      phase,
      stage: TUTOR_PLAN_PHASE_STAGE[phase],
      skillId: lead.skillId,
      representation: activityRepresentation(lead),
      representationSource: "activity_metadata",
      activityRefs: sameSkill.map((a) => a.id),
      responseMethodOptions: methods,
      supports: variantSupports(lead, level),
      evidenceChannel:
        role === "target" &&
        (phase === "independent_practice" || phase === "application" || phase === "transfer")
          ? "independent"
          : "supported",
      objectiveRole: role,
      ...(family ? { contextFamily: family } : {}),
      ...overrides,
    };
  };

  // Ready (C8): probe a real graph prerequisite when the pack carries a check
  // for it. When no reviewed prerequisite check exists, opening with a target
  // pre-check is deliberate (the contract requires a `prerequisite_check` lead
  // segment and its `prerequisite_probe` role keeps it supported-only so a
  // miss on untaught content never triggers a reteach or lowers standing).
  // Unseen items always lead; repeats set `reexposure: true`.
  const unseenFirst = (list: readonly Activity[]): Activity[] => [
    ...list.filter((a) => !exposed.has(a.id)),
    ...list.filter((a) => exposed.has(a.id)),
  ];
  const prerequisiteIds = directPrerequisites(primarySkillId, graphs);
  const primaryContent = skillContent(usable, primarySkillId, draftIds);
  const prereqChecks = unseenFirst(
    preferReviewed(
      usable.filter((a) => a.phase === "formative_check" && prerequisiteIds.includes(a.skillId)),
      draftIds,
    ),
  );
  const targetFormative = unseenFirst(primaryContent.formative);
  const targetIntroInd = unseenFirst(primaryContent.independent.filter((a) => a.difficulty === "intro"));
  const targetGuided = unseenFirst(primaryContent.guided);
  const probeLead =
    prereqChecks[0] ??
    targetFormative[0] ??
    targetIntroInd[0] ??
    targetGuided[0]!;
  const rawProbeGroup = preferReviewed(
    usable.filter((a) => a.skillId === probeLead.skillId && a.phase === probeLead.phase),
    draftIds,
  );
  const unseenProbeGroup = rawProbeGroup.filter((a) => !exposed.has(a.id));
  const probeGroup = (unseenProbeGroup.length > 0 ? unseenProbeGroup : rawProbeGroup).slice(0, 2);
  const selectedProbes = probeGroup.length > 0 ? probeGroup : [probeLead];
  const prereqSegment = makeSegment(
    "prerequisite_check",
    selectedProbes,
    "prerequisite_probe",
    selectedProbes.every((a) => exposed.has(a.id)) ? { reexposure: true } : {},
  );

  const segments: TutorPlanSegment[] = [prereqSegment];
  const guidedSegmentBySkill = new Map<string, TutorPlanSegment>();
  const conceptSegmentBySkill = new Map<string, TutorPlanSegment>();
  const contextSegments: TutorPlanSegment[] = [];
  const workedSegments: TutorPlanSegment[] = [];
  const taughtFamilies = new Set<string>();

  for (const skillId of objectiveSkillIds) {
    const c = skillContent(usable, skillId, draftIds);
    const concept = makeSegment("concept", [c.instruction[0]!], "target");
    conceptSegmentBySkill.set(skillId, concept);
    const contextLead =
      c.instruction.find((a, i) => i > 0 && (a.type === "narration" || a.type === "video")) ??
      c.instruction[Math.min(1, c.instruction.length - 1)]!;
    const context = makeSegment("context", [contextLead], "target");
    contextSegments.push(context);
    const workedLead = c.guided.find((a) => a.difficulty === "intro") ?? c.guided[0]!;
    const worked = makeSegment("worked_example", [workedLead], "target");
    workedSegments.push(worked);
    const guidedRest = c.guided.filter((a) => a.id !== workedLead.id);
    const guided = makeSegment(
      "guided_practice",
      guidedRest.length > 0 ? guidedRest.slice(0, 2) : [c.guided[0]!],
      "target",
      { masterySignal: { criterion: "answers correctly as support fades", threshold: 0.6 } },
    );
    guidedSegmentBySkill.set(skillId, guided);
    // task-support@v1: an activity that supplies its own answer (declared
    // evidenceClaim recognition / reconstruction) cannot evidence independent
    // generation, so activities without such a claim lead the independent
    // segment, and a segment that can only reconstruct says so.
    const suppliesAnswer = (a: Activity) => a.evidenceClaim?.demand === "reconstruction" || a.evidenceClaim?.demand === "recognition";
    const independentOrdered = [...c.independent].sort((a, b) => Number(suppliesAnswer(a)) - Number(suppliesAnswer(b)));
    const independentLead = independentOrdered[0];
    const independent = makeSegment("independent_practice", independentOrdered.slice(0, 2), "target", {
      masterySignal:
        independentLead && suppliesAnswer(independentLead)
          ? { criterion: `${independentLead.evidenceClaim!.demand === "reconstruction" ? "rebuilds the modelled answer" : "recognises the answer"} without scaffold or hint (not independent generation)`, threshold: 0.8 }
          : { criterion: "solves without scaffold or hint", threshold: 0.8 },
    });
    for (const a of [...c.instruction, ...c.guided, ...c.independent]) {
      const f = activityContextFamily(a);
      if (f) taughtFamilies.add(f);
    }
    const group = [concept, context, worked, guided, independent];
    if (c.summative.length > 0) {
      group.push(
        makeSegment("application", [c.summative[0]!], "target", {
          masterySignal: { criterion: "applies the skill inside the taught context", threshold: 0.8 },
        }),
      );
      const f = activityContextFamily(c.summative[0]!);
      if (f) taughtFamilies.add(f);
    }
    // Transfer: unexposed items first; a reviewed context family that was
    // not taught is described as such, otherwise the descriptor is honest
    // that novelty is unverified until outcome-time exposure checks.
    const transferItems = [
      ...c.transfer.filter((a) => !exposed.has(a.id)),
      ...c.transfer.filter((a) => exposed.has(a.id)),
    ].slice(0, 2);
    const transferFamily = activityContextFamily(transferItems[0]!);
    const novelFamily =
      transferFamily && !taughtFamilies.has(transferFamily) ? transferFamily : undefined;
    group.push(
      makeSegment("transfer", transferItems, "target", {
        novelContextDescriptor: novelFamily
          ? `${novelFamily} — ${transferItems[0]!.title}`
          : `unverified context — ${transferItems[0]!.title}`,
        masterySignal: { criterion: "chooses a working strategy in a new context", threshold: 0.8 },
      }),
    );
    const reflectionLead =
      c.reflection.find((a) => a.freeForm === true) ?? c.reflection[c.reflection.length - 1]!;
    group.push(makeSegment("reflection", [reflectionLead], "target"));
    segments.push(...group);
  }
  const primaryGuided = guidedSegmentBySkill.get(primarySkillId)!;
  const primaryConcept = conceptSegmentBySkill.get(primarySkillId)!;

  // ── Prerequisite probes / misconception hypotheses ─────────────────────
  const prerequisiteProbes: TutorPrerequisiteProbe[] = prerequisiteIds
    .slice(0, 2)
    .map((skillId, i) => ({
      probeId: `probe-${i + 1}`,
      skillId,
      activityRef: unseenFirst(
        preferReviewed(
          usable.filter((a) => a.skillId === skillId && a.phase === "formative_check"),
          draftIds,
        ),
      )[0]?.id,
      onGapSegmentId: primaryConcept.segmentId,
    }));

  const recentIds = new Set(adaptiveState.recentMisconceptions.map((m) => m.misconceptionId));
  const misconceptionHypotheses: TutorMisconceptionHypothesis[] = pedagogyPack.misconceptionTaxonomy
    .filter((entry) =>
      entry.skillAreas.some((prefix) => objectiveSkillIds.some((id) => id.startsWith(prefix))) ||
      recentIds.has(entry.id),
    )
    .map((entry) => ({
      misconceptionId: entry.id,
      skillId: primarySkillId,
      priorLikelihood: recentIds.has(entry.id)
        ? ("high" as const)
        : (mastery[primarySkillId] ?? 0) < 0.5
          ? ("medium" as const)
          : ("low" as const),
      checkSegmentId: primaryGuided.segmentId,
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
  const accessCodes = new Set((adaptiveState.accessProfile?.accommodations ?? []).map((a) => a.code));
  if (accessCodes.has("extended_time") && !adaptiveState.processingPattern?.extraThinkingTimeMs) {
    addAdaptation("extra_processing_time", "Extra time is always on for you.", "accessProfile.accommodations");
  }
  if (level === "SUPPORTED" || accessCodes.has("chunked_instructions")) {
    addAdaptation(
      "chunked_instructions",
      "One step at a time keeps every step clear.",
      level === "SUPPORTED" ? "functioningLevel" : "accessProfile.accommodations",
    );
  }
  if (level === "SUPPORTED") {
    addAdaptation(
      "worked_example_first",
      "Seeing one worked through first makes the next one yours.",
      "functioningLevel",
      workedSegments.map((s) => s.segmentId),
    );
  }
  if (level === "LOW_VERBAL" || accessCodes.has("reduced_choices")) {
    addAdaptation(
      "reduced_choices",
      "Fewer choices keep the focus on the idea.",
      level === "LOW_VERBAL" ? "functioningLevel" : "accessProfile.accommodations",
    );
  }
  if (!learnerMethods.includes("verbal")) {
    addAdaptation(
      "response_method_alternative",
      "You can answer in the ways that work for you — talking is never required.",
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
  // PF03: an interest example is promised ONLY when reviewed content in the
  // context segment is actually tagged for that interest — a label never
  // stands in for changed content.
  const interest = adaptiveState.interests[0];
  const interestKey = interest ? interest.label.trim().toLowerCase() : "";
  const byId = new Map(contentPack.activities.map((a) => [a.id, a]));
  const interestSegments = interest
    ? contextSegments.filter((seg) =>
        seg.activityRefs.some((ref) =>
          (byId.get(ref)?.tags ?? []).some((t) => {
            const tag = t.toLowerCase();
            return tag === `interest:${interestKey}` || tag === interestKey;
          }),
        ),
      )
    : [];
  const interestApplied = interest !== undefined && interestSegments.length > 0;
  if (interestApplied) {
    addAdaptation(
      "interest_context",
      `Today's examples are about ${interest!.label} because you said you like it.`,
      "interests",
      interestSegments.map((s) => s.segmentId),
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

  // ── Draft provenance (pending human review) ───────────────────────────
  const citedActivityIds = [
    ...segments.flatMap((s) => s.activityRefs),
    ...prerequisiteProbes.flatMap((p) => (p.activityRef ? [p.activityRef] : [])),
  ];
  const citedDrafts = citedDraftActivityIds(citedActivityIds, input.draftSupplement);
  const unpinnedDrafts = citedActivityIds.filter(
    (id) =>
      id.startsWith(DRAFT_ACTIVITY_ID_PREFIX) &&
      !(input.draftSupplement?.activityIds ?? []).includes(id),
  );
  const draftSupplement: TutorPlanDraftSupplementRef | undefined =
    citedDrafts.length > 0 && input.draftSupplement
      ? {
          digest: input.draftSupplement.digest,
          activityIds: [...input.draftSupplement.activityIds],
          status: input.draftSupplement.status,
        }
      : undefined;

  // ── Assemble + validate ────────────────────────────────────────────────
  const ladder = pedagogyPack.representationLadder.map((r) => r.kind);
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
          // Attests the REVIEWED base content only; draft activities are
          // pinned separately below.
          contentDigest: contentPack.review?.contentDigest,
          ...(draftSupplement ? { draftSupplement } : {}),
        },
      ],
      curriculumPolicyId: "assignment-first@1",
      pedagogyPackVersion: pedagogyPack.packVersion,
      plannerVersion: PLANNER_VERSION,
      adaptiveStateDigest: adaptiveStateDigest(adaptiveState),
      adaptiveStateDigestScheme: ADAPTIVE_STATE_DIGEST_SCHEME,
      tutorProfileVersion: input.tutorProfileVersion,
    },
    prerequisiteProbes,
    misconceptionHypotheses,
    representationLadder: ladder,
    contextAnchor: interestApplied
      ? { label: interest!.label, interestProvenance: interest!.provenance }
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
      learnerExplanation: interestApplied
        ? `Today's ${bandRegister ? "work" : "lesson"} uses ${interest!.label} examples because you said you like it, and we practice step by step until you can do it on your own.`
        : "We start from what you already know, practice together, then you show it on your own in a brand-new situation.",
      adultExplanation:
        `Plan grounded in ${graphs.map((g) => g.id).join(", ") || "the tutor's skill graphs"}; ` +
        `objective ${objectiveSkillIds.join(", ")}; ` +
        `content pack ${contentPack.id}@${contentPack.version}; pedagogy pack ${pedagogyPack.packVersion}; ` +
        `response methods ${learnerMethods.join(", ")} (${adaptiveState.accessProfile?.responseMethodsSource ?? "level_default"}); ` +
        `adaptations: ${adaptations.map((a) => a.kind).join(", ") || "none"}` +
        (interest && !interestApplied ? "; no reviewed interest-tagged content, so no interest example is claimed" : "") +
        ".",
    },
    learnerAccess: {
      responseMethods: [...learnerMethods],
      requiredAccommodations: (adaptiveState.accessProfile?.accommodations ?? [])
        .filter((a) => a.required)
        .map((a) => a.code),
    },
    createdAt: now.toISOString(),
  };

  const issues = [
    ...validateTutorLearningPlanV2(plan),
    ...validatePlanAgainstContent(plan, contentPack, graphs),
    ...[...new Set(unpinnedDrafts)].map((id) => ({
      code: "draft_without_provenance",
      detail: `"${id}" is draft (pending review) content but the plan carries no draft-supplement provenance for it`,
      path: "provenance.contentPackRefs",
    })),
  ];
  if (issues.length > 0) {
    throw new PlannerError(
      "plan_invalid",
      `composed plan failed contract validation: ${issues.map((i) => i.code).join(", ")}`,
      issues,
    );
  }
  return plan;
}
