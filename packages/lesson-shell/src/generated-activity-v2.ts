/**
 * generated-activity/v2: D7 (DV2-7) contract extensions for Learner Experience V2.
 *
 * Preserves generated-activity/v1 (all 11 @1 templates, fixtures, and readers)
 * completely unchanged while adding:
 *   - 8-slot to 6-beat mapping (`slotToV2Beat`)
 *   - 18 new V2 template IDs (@1) and 11 retained @2 template versions
 *   - Example-gated planner activation (9 example-less tags disabled from planner)
 *   - Two-selection-slot cap enforcement (`selectionSlotCount <= 2`)
 *   - Spark K-5 band validation for `predict-first@2` and `read-the-results@2`
 *   - Muse V2 unscored alternative: `s7` stays `unscored` with `masteryDelta: 0` (V1 Muse unchanged)
 */
import type {
  ActivityBand,
  ActivityCarrier,
  ActivityDemand,
  ActivityEquivalentForm,
  ActivityEvidenceType,
  ActivityRole,
  ActivityTemplateRef,
} from "./generated-activity-contract.js";
import type { LearnerWorkPartKind } from "./learner-work.js";
import {
  ACTIVITY_TEMPLATES,
  activityTemplateTag,
  carrierAvailable,
  planLessonActivities,
  type ActivityTemplate,
  type LessonActivityPlan,
  type LessonActivityPlanInput,
} from "./generated-activity.js";

export const GENERATED_ACTIVITY_CONTRACT_VERSION_V2 = "generated-activity/v2" as const;

export type V2Beat = "start" | "watch" | "together" | "my_turn" | "extra" | "show";

/** D7-B2: Pure mapping from the 8 server slots (`s1`..`s8`) to the 6 V2 learner beats. */
export function slotToV2Beat(slotId: string): V2Beat {
  switch (slotId) {
    case "s1":
    case "s2":
      return "start";
    case "s3":
      return "watch";
    case "s4":
      return "together";
    case "s5":
      return "my_turn";
    case "s6":
      return "extra";
    case "s7":
    case "s8":
    default:
      return "show";
  }
}

export type ActivityScoringV2 = "keyed" | "unscored";

export interface ActivityTemplateV2 {
  id: string;
  version: number;
  title: string;
  bands: readonly ActivityBand[];
  roles: readonly ActivityRole[];
  evidenceType: ActivityEvidenceType;
  demand: ActivityDemand;
  carrier: ActivityCarrier;
  scoring: ActivityScoringV2;
  equivalent: ActivityEquivalentForm;
  partKinds: readonly LearnerWorkPartKind[];
  keyedCriterion: string | null;
  plannerEnabled: boolean;
}

const ALL_BANDS = ["k5", "6-8", "9-12"] as const satisfies readonly ActivityBand[];

/** The 9 tags with zero reviewed examples in Template-crosswalk.csv — disabled from planner output. */
export const V2_PLANNER_DISABLED_TAGS = [
  "build-from-pieces@1",
  "plan-the-steps@1",
  "first-then@1",
  "choose-answer@2",
  "work-it-together@2",
  "build-the-model@2",
  "find-the-evidence@2",
  "explain-your-thinking@2",
  "draw-to-show@2",
] as const;

const PLANNER_DISABLED_SET = new Set<string>(V2_PLANNER_DISABLED_TAGS);

/** 18 new V2 template IDs (`@1`) from Integration/Template-crosswalk.csv. */
export const V2_NEW_TEMPLATES: readonly ActivityTemplateV2[] = [
  { id: "split-into-parts", version: 1, title: "Split into parts", bands: ALL_BANDS, roles: ["guided", "practice", "independent_check"], evidenceType: "model", demand: "manipulation", carrier: "manipulate", scoring: "keyed", equivalent: "choose_per_item", partKinds: ["placement"], keyedCriterion: "Partitions the whole into the keyed equal parts.", plannerEnabled: true },
  { id: "share-out", version: 1, title: "Share out", bands: ALL_BANDS, roles: ["guided", "practice", "independent_check"], evidenceType: "sort", demand: "manipulation", carrier: "manipulate", scoring: "keyed", equivalent: "choose_per_item", partKinds: ["placement"], keyedCriterion: "Distributes items into keyed equal groups.", plannerEnabled: true },
  { id: "place-on-a-line", version: 1, title: "Place on a line", bands: ALL_BANDS, roles: ["guided", "practice", "independent_check"], evidenceType: "sequence", demand: "manipulation", carrier: "manipulate", scoring: "keyed", equivalent: "choose_per_item", partKinds: ["placement"], keyedCriterion: "Places each marker at its keyed position on the line.", plannerEnabled: true },
  { id: "build-from-pieces", version: 1, title: "Build from pieces", bands: ALL_BANDS, roles: ["practice", "independent_check"], evidenceType: "model", demand: "manipulation", carrier: "manipulate", scoring: "keyed", equivalent: "choose_per_item", partKinds: ["placement"], keyedCriterion: "Assembles the keyed pieces into the target structure.", plannerEnabled: false },
  { id: "highlight-in-passage", version: 1, title: "Highlight in passage", bands: ALL_BANDS, roles: ["practice", "independent_check"], evidenceType: "cite_evidence", demand: "manipulation", carrier: "manipulate", scoring: "keyed", equivalent: "choose_per_item", partKinds: ["placement"], keyedCriterion: "Highlights the keyed supporting span in the passage.", plannerEnabled: true },
  { id: "act-in-scene", version: 1, title: "Act in scene", bands: ALL_BANDS, roles: ["practice", "reflection"], evidenceType: "reflect", demand: "reflection", carrier: "reflect", scoring: "unscored", equivalent: "same_controls", partKinds: ["selection"], keyedCriterion: null, plannerEnabled: true },
  { id: "run-the-steps", version: 1, title: "Run the steps", bands: ALL_BANDS, roles: ["guided", "practice", "independent_check"], evidenceType: "sequence", demand: "manipulation", carrier: "order", scoring: "keyed", equivalent: "choose_per_item", partKinds: ["placement"], keyedCriterion: "Steps through the keyed execution sequence.", plannerEnabled: true },
  { id: "fix-the-bug", version: 1, title: "Fix the bug", bands: ALL_BANDS, roles: ["practice", "independent_check"], evidenceType: "model", demand: "manipulation", carrier: "manipulate", scoring: "keyed", equivalent: "choose_per_item", partKinds: ["placement"], keyedCriterion: "Repairs the keyed fault in the steps or model.", plannerEnabled: true },
  { id: "echo-the-rhythm", version: 1, title: "Echo the rhythm", bands: ALL_BANDS, roles: ["practice", "independent_check"], evidenceType: "sequence", demand: "manipulation", carrier: "order", scoring: "keyed", equivalent: "choose_per_item", partKinds: ["placement"], keyedCriterion: "Reproduces the keyed rhythmic pattern.", plannerEnabled: true },
  { id: "find-on-map", version: 1, title: "Find on map", bands: ALL_BANDS, roles: ["practice", "independent_check"], evidenceType: "model", demand: "manipulation", carrier: "manipulate", scoring: "keyed", equivalent: "choose_per_item", partKinds: ["placement"], keyedCriterion: "Locates the keyed feature on the map.", plannerEnabled: true },
  { id: "plan-a-route", version: 1, title: "Plan a route", bands: ALL_BANDS, roles: ["practice", "independent_check"], evidenceType: "sequence", demand: "manipulation", carrier: "order", scoring: "keyed", equivalent: "choose_per_item", partKinds: ["placement"], keyedCriterion: "Orders the keyed route steps from start to goal.", plannerEnabled: true },
  { id: "test-and-improve", version: 1, title: "Test and improve", bands: ALL_BANDS, roles: ["practice", "independent_check"], evidenceType: "investigate", demand: "manipulation", carrier: "manipulate", scoring: "keyed", equivalent: "choose_per_item", partKinds: ["placement"], keyedCriterion: "Adjusts the design to meet the keyed test target.", plannerEnabled: true },
  { id: "plan-the-steps", version: 1, title: "Plan the steps", bands: ALL_BANDS, roles: ["practice", "independent_check"], evidenceType: "sequence", demand: "manipulation", carrier: "order", scoring: "keyed", equivalent: "choose_per_item", partKinds: ["placement"], keyedCriterion: "Orders the keyed plan steps.", plannerEnabled: false },
  { id: "first-then", version: 1, title: "First then", bands: ALL_BANDS, roles: ["guided", "practice"], evidenceType: "sequence", demand: "manipulation", carrier: "order", scoring: "keyed", equivalent: "choose_per_item", partKinds: ["placement"], keyedCriterion: "Orders the first and then sequence.", plannerEnabled: false },
  { id: "listen-and-say", version: 1, title: "Listen and say", bands: ALL_BANDS, roles: ["practice"], evidenceType: "explain", demand: "explanation", carrier: "speak", scoring: "unscored", equivalent: "complete_frame", partKinds: ["typed_step", "artifact", "capture_denied"], keyedCriterion: null, plannerEnabled: true },
  { id: "move-along", version: 1, title: "Move along", bands: ALL_BANDS, roles: ["practice", "reflection"], evidenceType: "reflect", demand: "reflection", carrier: "reflect", scoring: "unscored", equivalent: "same_controls", partKinds: ["selection"], keyedCriterion: null, plannerEnabled: true },
  { id: "make-and-describe", version: 1, title: "Make and describe", bands: ALL_BANDS, roles: ["practice"], evidenceType: "draw", demand: "drawing", carrier: "ink", scoring: "unscored", equivalent: "describe", partKinds: ["artifact", "typed_step", "capture_denied"], keyedCriterion: null, plannerEnabled: true },
  { id: "teach-it-back", version: 1, title: "Teach it back", bands: ALL_BANDS, roles: ["practice"], evidenceType: "explain", demand: "explanation", carrier: "speak", scoring: "unscored", equivalent: "complete_frame", partKinds: ["typed_step", "artifact", "capture_denied"], keyedCriterion: null, plannerEnabled: true },
];

/** 11 retained `@2` template versions (keeping all 11 `@1` templates intact for V1). */
export const V2_RETAINED_TEMPLATES: readonly ActivityTemplateV2[] = [
  { id: "choose-answer", version: 2, title: "Choose the answer", bands: ALL_BANDS, roles: ["warmup", "practice", "independent_check"], evidenceType: "select", demand: "selection", carrier: "mcq", scoring: "keyed", equivalent: "same_controls", partKinds: ["selection"], keyedCriterion: "Chooses the keyed answer.", plannerEnabled: false },
  { id: "work-it-together", version: 2, title: "Work one together", bands: ALL_BANDS, roles: ["guided"], evidenceType: "select", demand: "selection", carrier: "guided", scoring: "keyed", equivalent: "same_controls", partKinds: ["selection"], keyedCriterion: "Completes the modelled example with the keyed answer.", plannerEnabled: false },
  { id: "sort-into-groups", version: 2, title: "Sort into groups", bands: ["k5", "6-8"], roles: ["practice", "independent_check"], evidenceType: "sort", demand: "manipulation", carrier: "manipulate", scoring: "keyed", equivalent: "choose_per_item", partKinds: ["placement"], keyedCriterion: "Places every item in the group it belongs to.", plannerEnabled: true },
  { id: "put-in-order", version: 2, title: "Put in order", bands: ALL_BANDS, roles: ["guided", "practice", "independent_check"], evidenceType: "sequence", demand: "manipulation", carrier: "order", scoring: "keyed", equivalent: "choose_per_item", partKinds: ["placement"], keyedCriterion: "Places every item in the keyed order.", plannerEnabled: true },
  { id: "draw-to-show", version: 2, title: "Draw to show", bands: ["k5", "6-8"], roles: ["practice"], evidenceType: "draw", demand: "drawing", carrier: "ink", scoring: "unscored", equivalent: "describe", partKinds: ["artifact", "typed_step", "capture_denied"], keyedCriterion: null, plannerEnabled: false },
  { id: "find-the-evidence", version: 2, title: "Find the evidence in the passage", bands: ["6-8", "9-12"], roles: ["practice", "independent_check"], evidenceType: "cite_evidence", demand: "selection", carrier: "mcq", scoring: "keyed", equivalent: "same_controls", partKinds: ["selection"], keyedCriterion: "Chooses the passage sentence that supports the claim.", plannerEnabled: false },
  { id: "predict-first", version: 2, title: "Predict before you test", bands: ALL_BANDS, roles: ["warmup"], evidenceType: "investigate", demand: "selection", carrier: "checkin", scoring: "unscored", equivalent: "same_controls", partKinds: ["selection"], keyedCriterion: null, plannerEnabled: true },
  { id: "read-the-results", version: 2, title: "Read the results of the investigation", bands: ALL_BANDS, roles: ["practice", "independent_check"], evidenceType: "investigate", demand: "selection", carrier: "mcq", scoring: "keyed", equivalent: "same_controls", partKinds: ["selection"], keyedCriterion: "Chooses the conclusion the results support.", plannerEnabled: true },
  { id: "explain-your-thinking", version: 2, title: "Explain your thinking", bands: ALL_BANDS, roles: ["practice"], evidenceType: "explain", demand: "explanation", carrier: "speak", scoring: "unscored", equivalent: "complete_frame", partKinds: ["typed_step", "artifact", "capture_denied"], keyedCriterion: null, plannerEnabled: false },
  { id: "build-the-model", version: 2, title: "Build the model", bands: ["6-8", "9-12"], roles: ["practice", "independent_check"], evidenceType: "model", demand: "manipulation", carrier: "manipulate", scoring: "keyed", equivalent: "choose_per_item", partKinds: ["placement"], keyedCriterion: "Matches every part of the model to what it is or does.", plannerEnabled: false },
  { id: "look-back", version: 2, title: "Look back", bands: ALL_BANDS, roles: ["reflection"], evidenceType: "reflect", demand: "reflection", carrier: "reflect", scoring: "unscored", equivalent: "same_controls", partKinds: ["selection"], keyedCriterion: null, plannerEnabled: true },
];

export const V2_NEW_TEMPLATE_IDS: readonly string[] = V2_NEW_TEMPLATES.map((t) => `${t.id}@${t.version}`);
export const V2_RETAINED_V2_TAGS: readonly string[] = V2_RETAINED_TEMPLATES.map((t) => `${t.id}@${t.version}`);

/** All 29 V2-introduced entries (18 new @1 + 11 retained @2). */
export const ACTIVITY_TEMPLATES_V2: readonly ActivityTemplateV2[] = [
  ...V2_NEW_TEMPLATES,
  ...V2_RETAINED_TEMPLATES,
];

/** Look up any V1 (@1) or V2 (18 new @1 + 11 @2) template. */
export function getActivityTemplateV2(ref: ActivityTemplateRef | null | undefined): ActivityTemplateV2 | null {
  if (!ref) return null;
  const v2 = ACTIVITY_TEMPLATES_V2.find((t) => t.id === ref.id && t.version === ref.version);
  if (v2) return v2;
  const v1: ActivityTemplate | undefined = ACTIVITY_TEMPLATES.find((t) => t.id === ref.id && t.version === ref.version);
  if (v1) return { ...v1, plannerEnabled: true };
  return null;
}

export function isV2PlannerEnabledTag(tag: string): boolean {
  if (PLANNER_DISABLED_SET.has(tag)) return false;
  const [id, verStr] = tag.split("@");
  const version = Number(verStr);
  if (!id || !Number.isFinite(version)) return false;
  const tpl = getActivityTemplateV2({ id, version });
  return tpl ? tpl.plannerEnabled : false;
}

/* ------------------------------------------------------------------------ */
/* D7-B4: Two-selection-slot cap                                             */
/* ------------------------------------------------------------------------ */

export const V2_MAX_SELECTION_SLOTS = 2 as const;

export interface LessonActivityPlanV2 extends Omit<LessonActivityPlan, "contractVersion"> {
  contractVersion: typeof GENERATED_ACTIVITY_CONTRACT_VERSION_V2;
}

export function selectionSlotCount(plan: { slots: readonly { id?: string; slotId?: string; template: ActivityTemplateRef | null }[] }): number {
  let count = 0;
  for (const slot of plan.slots) {
    if (!slot.template) continue;
    const tpl = getActivityTemplateV2(slot.template);
    if (tpl && tpl.demand === "selection") {
      count += 1;
    }
  }
  return count;
}

export function validateV2SelectionCap(plan: { slots: readonly { id?: string; slotId?: string; template: ActivityTemplateRef | null }[] }): string[] {
  const problems: string[] = [];
  const count = selectionSlotCount(plan);
  if (count > V2_MAX_SELECTION_SLOTS) {
    problems.push(`V2 plan exceeds two-selection-slot cap (${count} > ${V2_MAX_SELECTION_SLOTS})`);
  }
  for (const slot of plan.slots) {
    if (!slot.template) continue;
    const tag = activityTemplateTag(slot.template);
    if (!isV2PlannerEnabledTag(tag)) {
      const label = slot.id ?? slot.slotId ?? "unknown";
      problems.push(`V2 plan slot ${label} uses planner-disabled template ${tag}`);
    }
  }
  return problems;
}

const V2_MANIPULATION_REPLACEMENTS: readonly ActivityTemplateRef[] = [
  { id: "place-on-a-line", version: 1 },
  { id: "split-into-parts", version: 1 },
  { id: "share-out", version: 1 },
  { id: "sort-into-groups", version: 2 },
  { id: "put-in-order", version: 2 },
];

export type PlanLessonActivitiesV2Result =
  | { eligibleForV2: false; fallbackToV1: true; plan: LessonActivityPlan }
  | { eligibleForV2: true; fallbackToV1: false; plan: LessonActivityPlanV2 };

export function planLessonActivitiesV2(
  input: LessonActivityPlanInput & { mode?: "lesson" | "homework" },
): PlanLessonActivitiesV2Result {
  // Accessible actions count only when the client declared them
  // (`generated_actions`); undeclared support is never assumed delivered, for
  // any access class. Without them an AAC-first plan keeps its access-surface
  // alternates.
  const base = planLessonActivities(input);
  if (input.mode === "homework" || input.tutorSlug === "homework") {
    return { eligibleForV2: false, fallbackToV1: true, plan: base };
  }

  let slots = base.slots.map((slot) => ({ ...slot }));
  // Enforce selectionSlotCount <= 2 by converting excess selection slots (prefer s5, s7, s6, then s4)
  // to keyed V2 manipulation templates that are planner-enabled. Only a
  // replacement whose carrier this learner can reach (access class, tutor and
  // declared accessible actions) is used.
  const reachableReplacements = V2_MANIPULATION_REPLACEMENTS.filter((ref) =>
    carrierAvailable(getActivityTemplateV2(ref)!.carrier, input.accessClass, input.tutorSlug, input.accessibleActions) === null);
  const replacePriority = ["s5", "s7", "s6", "s4"];
  let replacementIdx = 0;
  for (const targetSlotId of replacePriority) {
    if (selectionSlotCount({ slots }) <= V2_MAX_SELECTION_SLOTS) break;
    if (reachableReplacements.length === 0) break;
    const idx = slots.findIndex((s) => s.id === targetSlotId);
    if (idx === -1) continue;
    const slot = slots[idx]!;
    const tpl = getActivityTemplateV2(slot.template);
    if (!tpl || tpl.demand !== "selection") continue;
    const nextRef = reachableReplacements[replacementIdx % reachableReplacements.length]!;
    replacementIdx += 1;
    const nextTpl = getActivityTemplateV2(nextRef)!;
    slots[idx] = {
      ...slot,
      template: nextRef,
      kind: nextTpl.carrier,
      alternateOf: undefined,
    };
  }

  // D7-B6 (approved unscored alternative): For V2 Muse plans, s7 stays unscored
  // (masteryDelta === 0, no keyed scoring); V1 Muse plans remain unchanged.
  if (input.tutorSlug === "muse") {
    const s7Idx = slots.findIndex((s) => s.id === "s7");
    if (s7Idx !== -1) {
      const s7Slot = slots[s7Idx]!;
      slots[s7Idx] = {
        ...s7Slot,
        template: { id: "make-and-describe", version: 1 },
        kind: "reflect",
        alternateOf: undefined,
      };
    }
  }

  // No reachable carrier can bring the plan under the cap (for example an
  // AAC-first learner whose client did not declare accessible actions):
  // fail closed to the V1 plan rather than serve a slot the learner cannot reach.
  if (selectionSlotCount({ slots }) > V2_MAX_SELECTION_SLOTS) {
    return { eligibleForV2: false, fallbackToV1: true, plan: base };
  }

  return {
    eligibleForV2: true,
    fallbackToV1: false,
    plan: {
      ...base,
      contractVersion: GENERATED_ACTIVITY_CONTRACT_VERSION_V2,
      slots,
    },
  };
}

/* ------------------------------------------------------------------------ */
/* D7-B5: Spark K–5 band extension                                           */
/* ------------------------------------------------------------------------ */

export interface PredictFirstV2Input {
  band: ActivityBand;
  tutorSlug: string;
  objects: readonly string[];
  zones: readonly string[];
  scoring: ActivityScoringV2;
}

export function validatePredictFirstV2(input: PredictFirstV2Input): string[] {
  const problems: string[] = [];
  if (input.scoring !== "unscored") {
    problems.push("predict-first@2 must be unscored (predictions are stored separately from observed results)");
  }
  if (input.band === "k5") {
    if (input.tutorSlug !== "spark") {
      problems.push(`predict-first@2 in k5 is restricted to tutor "spark" (got "${input.tutorSlug}")`);
    }
    if (input.objects.length !== 1) {
      problems.push(`predict-first@2 in k5 requires exactly 1 object (got ${input.objects.length})`);
    }
    if (input.zones.length !== 2) {
      problems.push(`predict-first@2 in k5 requires exactly 2 pictured zones (got ${input.zones.length})`);
    }
  }
  return problems;
}

export interface ReadTheResultsV2Input {
  band: ActivityBand;
  tutorSlug: string;
  readings: readonly number[];
  unit: string;
  question: "highest" | "lowest";
}

export function validateReadTheResultsV2(input: ReadTheResultsV2Input): string[] {
  const problems: string[] = [];
  if (!input.unit || !input.unit.trim()) {
    problems.push("read-the-results@2 requires a shared unit");
  }
  if (input.band === "k5") {
    if (input.tutorSlug !== "spark" && input.tutorSlug !== "nova") {
      problems.push(`read-the-results@2 in k5 is restricted to spark or nova (got "${input.tutorSlug}")`);
    }
    if (input.readings.length < 2 || input.readings.length > 4) {
      problems.push(`read-the-results@2 in k5 requires 2–4 readings (got ${input.readings.length})`);
    }
    const maxVal = input.tutorSlug === "nova" ? 20 : 10;
    for (const r of input.readings) {
      if (!Number.isInteger(r) || r < 0 || r > maxVal) {
        problems.push(`read-the-results@2 reading ${r} out of range [0, ${maxVal}] for ${input.tutorSlug}`);
      }
    }
    if (input.readings.length >= 2) {
      const extremum = input.question === "highest" ? Math.max(...input.readings) : Math.min(...input.readings);
      const count = input.readings.filter((r) => r === extremum).length;
      if (count !== 1) {
        problems.push(`read-the-results@2 requires a unique ${input.question} reading (found ${count}-way tie at ${extremum})`);
      }
    }
  }
  return problems;
}

/* ------------------------------------------------------------------------ */
/* D7-B6: Muse scoring rule (`keyed_no_mastery`)                             */
/* ------------------------------------------------------------------------ */

export interface MuseStepV2Input {
  tutorSlug: string;
  slotId: string;
  scoring: ActivityScoringV2;
  masteryDelta: number;
}

export function validateMuseStepV2(input: MuseStepV2Input): string[] {
  const problems: string[] = [];
  if (input.tutorSlug === "muse") {
    if (input.masteryDelta !== 0) {
      problems.push(`Muse steps must have masteryDelta === 0 (got ${input.masteryDelta})`);
    }
    if (input.scoring !== "unscored") {
      problems.push(`Muse V2 slot ${input.slotId} must be unscored (got ${input.scoring})`);
    }
  }
  return problems;
}

export function validateV2ActivityPlan(
  plan: Pick<LessonActivityPlanV2, "contractVersion" | "slots">,
  tutorSlug?: string,
): string[] {
  const problems = validateV2SelectionCap(plan);
  if (tutorSlug === "muse") {
    const s7 = plan.slots.find((s) => s.id === "s7");
    if (s7 && s7.kind !== "reflect") {
      problems.push(`Muse V2 s7 must be unscored reflect (got carrier ${s7.kind})`);
    }
  }
  return problems;
}
