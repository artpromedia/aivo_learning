/**
 * generated-activity/v1 in the generation pipeline: the plan a cell is
 * generated and validated under, and the serve state of a lesson response.
 *
 * The templates, the planner, the realizer and the check are pure and live
 * in @aivo/lesson-shell (`generated-activity.ts`), so the generator, the
 * serving gates and the cache-read path share one definition. This module
 * binds them to a `LeveledCell`:
 *
 *   - `activityPlanForCell`: the plan, from the cell alone. No learner id,
 *     no clock, no randomness: the same cell is the same plan, which is what
 *     lets a cached lesson be re-checked against the plan it was written for.
 *   - `activityPlanDigest`: the plan's identity, bound into the grounding
 *     key so a lesson written under one plan is never read under another.
 *   - `lessonServeState`: fresh, cached, authored or withheld.
 */
import {
  GENERATED_ACTIVITY_CONTRACT_VERSION_V2,
  planLessonActivities,
  planLessonActivitiesV2,
  validateV2ActivityPlan,
  type ActivityAccessClass,
  type ExperienceVersion,
  type LessonActivityPlan,
} from "@aivo/lesson-shell";
import { sha256Hex, stableStringify } from "@aivo/aivo-intelligence-contracts";
import type { LessonInstructionContract } from "@aivo/pedagogy";
import { activityProfileFor, type GenerationLearnerContext } from "./generation-learner-context.js";

/** The cell fields the plan reads. A subset of `LeveledCell`, kept structural to avoid an import cycle. */
export interface ActivityPlanCell {
  /** Set only for renderers that declared the complete accessible controls. */
  accessibleActions?: true;
  tutorSlug: string;
  skillCode: string;
  topic: string;
  gradeTarget: string;
  deliveryLevel: string;
  accessPlanClass: ActivityAccessClass;
  instructionContract?: LessonInstructionContract | null;
  /** The de-identified learner context the lesson is generated for, when one was built. */
  learnerContext?: GenerationLearnerContext | null;
  /** D7-B3/B4/B7: Resolved experience version for this prepare cell ("v1" default). */
  experienceVersion?: ExperienceVersion;
}

/** FNV-1a over the cell's public coordinates. Stable across processes. */
export function activitySeedFor(cell: Pick<ActivityPlanCell, "tutorSlug" | "skillCode" | "gradeTarget">): number {
  const text = `${cell.tutorSlug}|${cell.skillCode}|${cell.gradeTarget}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

/**
 * The words the plan reads the objective from: the same three the
 * objective-alignment gate reads. The class objective counts only when the
 * lesson teaches it; a bridge or practice lesson is planned for its own
 * target skill.
 */
function objectiveTextsFor(cell: ActivityPlanCell): Array<string | null> {
  const c = cell.instructionContract ?? null;
  return [
    c && c.curriculum.targetStatus === "validated" ? c.curriculum.objectiveText : null,
    c?.skills.targetSkill?.title ?? null,
    cell.topic,
  ];
}

/**
 * The plan for a cell. `seed` is for tests and offline tooling that want to
 * see the other equally suitable plans; serving always uses the cell's own.
 *
 * The choice limit comes from the instruction contract (whose access
 * fingerprint is part of the cache key), else from the learner context
 * (whose fingerprint is part of the key too). A cell with neither is keyed
 * by access class only, so its limit is the class's, never one learner's.
 *
 * The learner context selects among the plan's options (second practice
 * slot, leading response method, support ladder, scenario theme). It never
 * selects the band or the first practice slot: those follow the grade
 * target and the objective.
 */
export function activityPlanForCell(cell: ActivityPlanCell, opts: { seed?: number } = {}): LessonActivityPlan {
  const input = {
    accessibleActions: cell.accessibleActions === true,
    tutorSlug: cell.tutorSlug,
    gradeTarget: cell.gradeTarget,
    deliveryLevel: cell.deliveryLevel,
    accessClass: cell.accessPlanClass,
    choiceCount: cell.instructionContract?.access.choiceCount ?? cell.learnerContext?.supports.choiceCount ?? null,
    objectiveTexts: objectiveTextsFor(cell),
    seed: opts.seed ?? activitySeedFor(cell),
    profile: activityProfileFor({
      access: cell.instructionContract
        ? {
            responseMode: cell.instructionContract.access.responseModes[0] ?? null,
            readingDemand: cell.instructionContract.access.readingDemand,
            hintPolicy: cell.instructionContract.access.hintPolicy,
          }
        : null,
      context: cell.learnerContext ?? null,
      gradeTarget: cell.gradeTarget,
    }),
  };
  if (cell.experienceVersion === "v2") {
    const v2 = planLessonActivitiesV2(input);
    if (v2.eligibleForV2) {
      const problems = validateV2ActivityPlan(v2.plan, cell.tutorSlug);
      if (problems.length === 0) {
        return v2.plan as unknown as LessonActivityPlan;
      }
    }
  }
  return planLessonActivities(input);
}

/**
 * The experience version a cell's plan is actually realized under. A V2 cell
 * whose V2 plan is ineligible or invalid is planned as V1 (above), so its
 * reserve fill, refill and claim must key on V1 too: V1 content stored under
 * V2 keys is refused by the V2 claim and never found by the V1 fallback.
 */
export function effectiveExperienceVersionForCell(cell: ActivityPlanCell): ExperienceVersion {
  if (cell.experienceVersion !== "v2") return "v1";
  // A V2 plan is returned cast to the V1 plan type, so compare the wire value.
  return String(activityPlanForCell(cell).contractVersion) === GENERATED_ACTIVITY_CONTRACT_VERSION_V2 ? "v2" : "v1";
}

/**
 * The cell a reserve fill, refill, claim and fresh generation key on. A V2
 * request carries the client's generated-actions capability before its
 * version is resolved, so an AAC-first client that declares it keeps V2, and
 * one that does not is planned, and keyed, as V1. A V1 cell keeps the keys it
 * had: no capability (generation adds it for a capable renderer).
 */
export function reserveCellForRequest<C extends ActivityPlanCell>(
  cell: C,
  requested: ExperienceVersion,
  declaresGeneratedActions: boolean,
): C & { experienceVersion: ExperienceVersion } {
  const { accessibleActions: _declared, ...base } = cell;
  const v1Cell = { ...base, experienceVersion: "v1" } as C & { experienceVersion: ExperienceVersion };
  if (requested !== "v2") return v1Cell;
  const v2Cell = {
    ...base,
    ...(declaresGeneratedActions ? { accessibleActions: true as const } : {}),
    experienceVersion: "v2",
  } as C & { experienceVersion: ExperienceVersion };
  return effectiveExperienceVersionForCell(v2Cell) === "v2" ? v2Cell : v1Cell;
}

/** sha256:<hex> over the whole plan. */
export function activityPlanDigest(plan: LessonActivityPlan): string {
  return `sha256:${sha256Hex(stableStringify(plan))}`;
}

/** What a serve record keeps about its plan: versions and template tags, no content. */
export interface ActivityPlanSummary {
  version: string;
  contractVersion: string;
  digest: string;
  band: string;
  accessClass: string;
  evidence: LessonActivityPlan["evidence"];
  /** `<slot id>:<template id>@<version>` for every activity slot, with `~<alternate of>` where one applies. */
  templates: string[];
}

export function activityPlanSummary(plan: LessonActivityPlan): ActivityPlanSummary {
  return {
    version: plan.version,
    contractVersion: plan.contractVersion,
    digest: activityPlanDigest(plan),
    band: plan.band,
    accessClass: plan.accessClass,
    evidence: plan.evidence,
    templates: plan.slots.flatMap((slot) =>
      slot.template
        ? [`${slot.id}:${slot.template.id}@${slot.template.version}${slot.alternateOf ? `~${slot.alternateOf.template.id}@${slot.alternateOf.template.version}` : ""}`]
        : [],
    ),
  };
}

/**
 * How a lesson response got its content:
 *   - `fresh`: a model wrote it for this request and every gate passed;
 *   - `cached`: a stored generated artifact (a cache hit or a promoted
 *     script), re-checked on this read. No inference ran;
 *   - `authored`: an authored template, including an authored fallback and a
 *     certified variant;
 *   - `withheld`: nothing was served. Generation was required and what came
 *     back was refused, so the learner got an explicit "preparing" state;
 *   - `reserve`: a lesson generated AHEAD for this learner (the
 *     generated-lesson reserve), served because the fresh generation failed
 *     or ran past its deadline. An ordinary generated lesson in every other
 *     respect; no inference ran for this request.
 */
export const LESSON_SERVE_STATES = ["fresh", "cached", "authored", "withheld", "reserve"] as const;
export type LessonServeState = (typeof LESSON_SERVE_STATES)[number];

export function lessonServeState(input: {
  contentSource: "generated" | "authored" | "authored_variant" | "authored_fallback" | null;
  /** The serving receipt's origin, for generated content. */
  origin?: "fresh_generation" | "cached_artifact" | "reserve_generation" | null;
}): LessonServeState {
  if (input.contentSource === null) return "withheld";
  if (input.contentSource !== "generated") return "authored";
  if (input.origin === "reserve_generation") return "reserve";
  // A generated serve with no recorded origin is a stored artifact from
  // before serving receipts: never reported as a fresh inference.
  return input.origin === "fresh_generation" ? "fresh" : "cached";
}
