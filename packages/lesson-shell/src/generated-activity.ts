/**
 * generated-activity/v1: the templates a generated lesson is built from.
 *
 * Four pure pieces, shared by the generator, the serving gates and the
 * cache-read path so the three can never disagree:
 *
 *   1. ACTIVITY_CARRIER_CAPABILITIES: the original shared v1 renderer
 *      capabilities. capabilityFor adds negotiated response modes without
 *      changing existing lessons or adding a carrier.
 *   2. ACTIVITY_TEMPLATES: the versioned templates. Each names its carrier,
 *      the evidence it collects, the bands it is written for, whether the
 *      server scores it, and its objective-preserving alternate.
 *   3. `planLessonActivities`: the lesson's slots, chosen from the objective
 *      words, the grade TARGET band, the access class and a seed. The plan is
 *      what the model is asked to fill and what the result is checked against.
 *   4. `realizeGeneratedLesson` / `checkGeneratedActivities`: compile the
 *      model's content into carrier steps with their work contract, and
 *      verify a realized (fresh or cached) lesson against the plan.
 *
 * Nothing here calls a model or a network. Nothing here reads a learner.
 */
import { SCENE_TUTORS, type SceneSpecInput } from "@aivo/content-pack/scene-spec";
import { stableStringify } from "./answer-receipt.js";
import {
  ACTIVITY_PORTFOLIO_DEMANDS,
  GENERATED_ACTIVITY_CONTRACT_VERSION,
  GROUPED_BOARD_TEMPLATES,
  groupedBoardPieceId,
  STUDIO_TASK_CONTRACT,
  STUDIO_TASK_FORBIDDEN_KEYS,
  activityContentSchema,
  type StudioAction,
  type StudioTaskV1,
  type ActivityAlternateReason,
  type ActivityBand,
  type ActivityCarrier,
  type ActivityContent,
  type ActivityDemand,
  type ActivityEquivalentForm,
  type ActivityEvidenceType,
  type ActivityRole,
  type ActivityTemplateRef,
  type StepActivity,
} from "./generated-activity-contract.js";
import { LEARNER_WORK_CONTRACT_VERSION, type LearnerWorkPart, type LearnerWorkPartKind, type LearnerWorkResponseMode } from "./learner-work.js";
import type { Lesson, LessonStage, Step, StepKind } from "./types.js";

export * from "./generated-activity-contract.js";
export * from "./generated-activity-v2.js";

/* ------------------------------------------------------------------------ */
/* 1. What both clients render                                               */
/* ------------------------------------------------------------------------ */

export interface ActivityCarrierCapability {
  carrier: ActivityCarrier;
  /** What the step must carry for the renderer to show a usable control. */
  requires: "choices" | "items" | "scene" | "none";
  /** The renderer each client dispatches this kind to. */
  web: string;
  mobile: string;
  /** Response modes both clients accept on this carrier today. */
  modes: readonly LearnerWorkResponseMode[];
  /** Every control is a button or a field (never drag-only, never a canvas). */
  keyboardOperable: boolean;
  /** Registered as switch-scan / AAC targets on both clients. */
  scanReachable: boolean;
}

const CHOICE_MODES = ["tap", "aac", "switch", "partner", "look"] as const satisfies readonly LearnerWorkResponseMode[];

/**
 * Read from the two dispatchers, not from the prompt:
 *   web     apps/web/src/components/learner/lesson-shell/StepActivity.tsx
 *   mobile  apps/mobile/src/components/lessonShell.tsx (`StepActivity`)
 *
 * Facts this table depends on (pinned by
 * packages/lesson-shell/tests/generated-activity-capabilities.test.ts, which
 * reads both files):
 *   - choices (mcq, guided, checkin, reflect): web ChoiceGrid, mobile
 *     ChoiceList. Each choice is a switch-scan / AAC target on both. With no
 *     `choices` both render an empty group: there is nothing to press;
 *   - order: web OrderList, mobile OrderPicker. Tap to place. Not registered
 *     with the switch scanner on web;
 *   - manipulate: web returns null without `scene`; with a plain
 *     sources + zones scene both run the Stage (StageScene,
 *     StageSceneNative). Band and science activities are a different
 *     renderer per kind and are not used here;
 *   - ink: web returns null without `scene`; with a scene both show a free
 *     canvas (InkPanel, InkCanvasNative) and submit an acknowledgement. The
 *     server lands it as accepted, unscored;
 *   - speak: web SpeakPanel, mobile SpeakCard. Both take speech, typed text
 *     or a "said it aloud" tap. The server saves it with no learning credit
 *     ("qualified_scorer_required").
 * Not carriers: `exit` (an exit with no choices has no control), `pads` and
 * `move` (need an authored scene / count), `intake` (homework only).
 */
export const ACTIVITY_CARRIER_CAPABILITIES: Readonly<Record<ActivityCarrier, ActivityCarrierCapability>> = {
  mcq: { carrier: "mcq", requires: "choices", web: "ChoiceGrid", mobile: "ChoiceList", modes: CHOICE_MODES, keyboardOperable: true, scanReachable: true },
  guided: { carrier: "guided", requires: "choices", web: "ChoiceGrid", mobile: "ChoiceList", modes: CHOICE_MODES, keyboardOperable: true, scanReachable: true },
  checkin: { carrier: "checkin", requires: "choices", web: "ChoiceGrid", mobile: "ChoiceList", modes: CHOICE_MODES, keyboardOperable: true, scanReachable: true },
  reflect: { carrier: "reflect", requires: "choices", web: "ChoiceGrid", mobile: "ChoiceList", modes: CHOICE_MODES, keyboardOperable: true, scanReachable: true },
  order: { carrier: "order", requires: "items", web: "OrderList", mobile: "OrderPicker", modes: ["tap"], keyboardOperable: true, scanReachable: false },
  manipulate: { carrier: "manipulate", requires: "scene", web: "StageScene", mobile: "StageSceneNative", modes: ["tap"], keyboardOperable: true, scanReachable: false },
  ink: { carrier: "ink", requires: "scene", web: "InkPanel", mobile: "InkCanvasNative", modes: ["draw", "pen"], keyboardOperable: false, scanReachable: false },
  speak: { carrier: "speak", requires: "none", web: "SpeakPanel", mobile: "SpeakCard", modes: ["voice", "type", "tap"], keyboardOperable: true, scanReachable: false },
};

/**
 * Why a step cannot be shown as a usable activity by both clients, or null
 * when it can. Reads the stored step only; independent of any plan, so it
 * also judges a lesson written under an older contract.
 */
export function carrierRenderProblem(step: Pick<Step, "kind" | "choices" | "items" | "scene">): string | null {
  if (step.kind === "welcome" || step.kind === "teach") return null;
  // An exit ticket is a choice grid on both clients; without choices it has no control.
  if (step.kind === "exit") return (step.choices?.length ?? 0) >= 2 ? null : `kind "exit" needs at least 2 choices (both clients render nothing to press without them)`;
  const capability = (ACTIVITY_CARRIER_CAPABILITIES as Partial<Record<string, ActivityCarrierCapability>>)[step.kind];
  if (!capability) return `kind "${step.kind}" is not a carrier both clients render for generated lessons`;
  if (capability.requires === "choices" && (step.choices?.length ?? 0) < 2) return `kind "${step.kind}" needs at least 2 choices (both clients render nothing to press without them)`;
  if (capability.requires === "items" && (step.items?.length ?? 0) < 2) return `kind "${step.kind}" needs items to place`;
  if (capability.requires === "scene") {
    if (!step.scene) return `kind "${step.kind}" needs a scene (the web renderer shows nothing without one)`;
    if (step.scene.bandActivity || step.scene.scienceActivity) return `kind "${step.kind}" carries a band or science activity, which is not a generated carrier`;
    if (step.kind === "ink" && step.scene.primitive !== "ink") return `kind "ink" needs an ink scene`;
    if (step.kind === "manipulate" && (step.scene.primitive !== "manipulate" || !step.scene.sources?.length || !step.scene.zones?.length)) {
      return `kind "manipulate" needs a sources + zones scene`;
    }
  }
  return null;
}

/* ------------------------------------------------------------------------ */
/* 2. Templates                                                              */
/* ------------------------------------------------------------------------ */

export const ACTIVITY_ACCESS_CLASSES = ["standard", "reduced_choices", "aac_first"] as const;
export type ActivityAccessClass = (typeof ACTIVITY_ACCESS_CLASSES)[number];

export interface ActivityTemplate {
  id: string;
  version: number;
  /** Adult-facing name. Never shown to a learner. */
  title: string;
  bands: readonly ActivityBand[];
  roles: readonly ActivityRole[];
  evidenceType: ActivityEvidenceType;
  demand: ActivityDemand;
  carrier: ActivityCarrier;
  /** `keyed`: scored by the server against a held key. `unscored`: saved, unassessed. */
  scoring: "keyed" | "unscored";
  equivalent: ActivityEquivalentForm;
  partKinds: readonly LearnerWorkPartKind[];
  /** The rubric criterion of a keyed template. Server-held, adult-facing. */
  keyedCriterion: string | null;
}

const ALL_BANDS = ["k5", "6-8", "9-12"] as const satisfies readonly ActivityBand[];

/**
 * The registry. A template's behaviour is fixed for its (id, version); a
 * change to what it derives or accepts ships as a new version and the old
 * one stays here for as long as stored lessons realized from it are read.
 */
export const ACTIVITY_TEMPLATES: readonly ActivityTemplate[] = [
  {
    id: "choose-answer", version: 1, title: "Choose the answer", bands: ALL_BANDS, roles: ["warmup", "practice", "independent_check"],
    evidenceType: "select", demand: "selection", carrier: "mcq", scoring: "keyed", equivalent: "same_controls", partKinds: ["selection"],
    keyedCriterion: "Chooses the keyed answer.",
  },
  {
    id: "work-it-together", version: 1, title: "Work one together", bands: ALL_BANDS, roles: ["guided"],
    evidenceType: "select", demand: "selection", carrier: "guided", scoring: "keyed", equivalent: "same_controls", partKinds: ["selection"],
    keyedCriterion: "Completes the modelled example with the keyed answer.",
  },
  {
    id: "sort-into-groups", version: 1, title: "Sort into groups", bands: ["k5", "6-8"], roles: ["practice", "independent_check"],
    evidenceType: "sort", demand: "manipulation", carrier: "manipulate", scoring: "keyed", equivalent: "choose_per_item", partKinds: ["placement"],
    keyedCriterion: "Places every item in the group it belongs to.",
  },
  {
    id: "put-in-order", version: 1, title: "Put in order", bands: ALL_BANDS, roles: ["guided", "practice", "independent_check"],
    evidenceType: "sequence", demand: "manipulation", carrier: "order", scoring: "keyed", equivalent: "choose_per_item", partKinds: ["placement"],
    keyedCriterion: "Places every item in the keyed order.",
  },
  {
    id: "draw-to-show", version: 1, title: "Draw to show", bands: ["k5", "6-8"], roles: ["practice"],
    evidenceType: "draw", demand: "drawing", carrier: "ink", scoring: "unscored", equivalent: "describe", partKinds: ["artifact", "typed_step", "capture_denied"],
    keyedCriterion: null,
  },
  {
    id: "find-the-evidence", version: 1, title: "Find the evidence in the passage", bands: ["6-8", "9-12"], roles: ["practice", "independent_check"],
    evidenceType: "cite_evidence", demand: "selection", carrier: "mcq", scoring: "keyed", equivalent: "same_controls", partKinds: ["selection"],
    keyedCriterion: "Chooses the passage sentence that supports the claim.",
  },
  {
    id: "predict-first", version: 1, title: "Predict before you test", bands: ["6-8", "9-12"], roles: ["warmup"],
    evidenceType: "investigate", demand: "selection", carrier: "checkin", scoring: "unscored", equivalent: "same_controls", partKinds: ["selection"],
    keyedCriterion: null,
  },
  {
    id: "read-the-results", version: 1, title: "Read the results of the investigation", bands: ["6-8", "9-12"], roles: ["practice", "independent_check"],
    evidenceType: "investigate", demand: "selection", carrier: "mcq", scoring: "keyed", equivalent: "same_controls", partKinds: ["selection"],
    keyedCriterion: "Chooses the conclusion the results support.",
  },
  {
    id: "explain-your-thinking", version: 1, title: "Explain your thinking", bands: ALL_BANDS, roles: ["practice"],
    evidenceType: "explain", demand: "explanation", carrier: "speak", scoring: "unscored", equivalent: "complete_frame", partKinds: ["typed_step", "artifact", "capture_denied"],
    keyedCriterion: null,
  },
  {
    id: "build-the-model", version: 1, title: "Build the model", bands: ["6-8", "9-12"], roles: ["practice", "independent_check"],
    evidenceType: "model", demand: "manipulation", carrier: "manipulate", scoring: "keyed", equivalent: "choose_per_item", partKinds: ["placement"],
    keyedCriterion: "Matches every part of the model to what it is or does.",
  },
  {
    id: "look-back", version: 1, title: "Look back", bands: ALL_BANDS, roles: ["reflection"],
    evidenceType: "reflect", demand: "reflection", carrier: "reflect", scoring: "unscored", equivalent: "same_controls", partKinds: ["selection"],
    keyedCriterion: null,
  },
];

export function activityTemplateTag(ref: ActivityTemplateRef): string {
  return `${ref.id}@${ref.version}`;
}

/** Parse "id@version"; null when it is not that shape. */
export function parseActivityTemplateTag(tag: unknown): ActivityTemplateRef | null {
  if (typeof tag !== "string") return null;
  const match = /^([a-z][a-z0-9-]{2,40})@(\d{1,3})$/.exec(tag.trim());
  return match ? { id: match[1]!, version: Number(match[2]) } : null;
}

/** The registered template for a reference; null for an unknown id or a version this build does not hold. */
export function getActivityTemplate(ref: ActivityTemplateRef | null | undefined): ActivityTemplate | null {
  if (!ref) return null;
  return ACTIVITY_TEMPLATES.find((t) => t.id === ref.id && t.version === ref.version) ?? null;
}

const EVIDENCE_TEMPLATE: Readonly<Record<Exclude<ActivityEvidenceType, "reflect">, string>> = {
  select: "choose-answer",
  sort: "sort-into-groups",
  sequence: "put-in-order",
  draw: "draw-to-show",
  explain: "explain-your-thinking",
  cite_evidence: "find-the-evidence",
  investigate: "read-the-results",
  model: "build-the-model",
};

function latest(id: string): ActivityTemplate {
  const found = ACTIVITY_TEMPLATES.filter((t) => t.id === id).sort((a, b) => b.version - a.version)[0];
  if (!found) throw new Error(`generated-activity: no template "${id}"`);
  return found;
}

/* ------------------------------------------------------------------------ */
/* 3. The plan                                                               */
/* ------------------------------------------------------------------------ */

export const GENERATED_ACTIVITY_PLAN_VERSION = "generated-activity-plan/1" as const;

export interface ActivitySlot {
  id: string;
  stage: LessonStage;
  kind: StepKind;
  /** Null on the two framing steps (welcome, teach). */
  role: ActivityRole | null;
  template: ActivityTemplateRef | null;
  tier?: "core" | "challenge";
  /** Set when the slot's template stands in for another. */
  alternateOf?: { template: ActivityTemplateRef; reason: ActivityAlternateReason };
}

export interface LessonActivityPlan {
  /** Both renderers implement scanned, non-pointer equivalents. Absent on original v1 plans. */
  accessibleActions?: true;
  version: typeof GENERATED_ACTIVITY_PLAN_VERSION;
  contractVersion: typeof GENERATED_ACTIVITY_CONTRACT_VERSION;
  band: ActivityBand;
  accessClass: ActivityAccessClass;
  /**
   * The grade the lesson's objective belongs to, and the level its words are
   * written at. The band, and so every template, follows `gradeTarget`: a
   * lower `deliveryLevel` simplifies instructions and never the task.
   */
  gradeGoal: { gradeTarget: string; deliveryLevel: string; instructionsSimplified: boolean };
  evidence: { primary: ActivityEvidenceType; secondary: ActivityEvidenceType; source: "objective_text" | "band_default" };
  limits: { maxChoices: number; maxItems: number; maxGroups: number; maxParts: number; maxOrderItems: number };
  /**
   * What the learner's profile selected among the options above. It never
   * changes the objective, the band or the first practice slot (which follow
   * the grade target and the objective's own words): it picks the second
   * practice slot's template, the response method the work contract leads
   * with, how full the support ladder has to be, and a scenario theme.
   */
  profile: {
    responseMode: LearnerWorkResponseMode | null;
    reducedReadingLoad: boolean;
    supportLadder: "standard" | "full";
    interestTheme: string | null;
  };
  /** The step every practice slot's `independentCheck` points to. */
  checkSlotId: string;
  seed: number;
  slots: ActivitySlot[];
}

export interface LessonActivityPlanInput {
  /** Explicitly negotiated at preparation, never inferred from a learner's access needs. */
  accessibleActions?: boolean;
  tutorSlug: string;
  gradeTarget: string;
  deliveryLevel: string;
  accessClass: ActivityAccessClass;
  /** The access plan's choice limit, when one is known. */
  choiceCount?: number | null;
  /** The words the lesson is asked to teach: objective text, skill title, topic. */
  objectiveTexts: readonly (string | null | undefined)[];
  /** Picks among equally suitable templates. Same inputs, same plan. */
  seed: number;
  /** De-identified profile facts that select among the options. Absent: no profile on file. */
  profile?: ActivityProfileInput | null;
}

export interface ActivityProfileInput {
  /** How the learner responds, as a learner-work response mode. */
  responseMode?: LearnerWorkResponseMode | null;
  /** The reading load the learner can carry is well under the grade target. */
  reducedReadingLoad?: boolean;
  /** The learner needs the fuller ladder: two hints and another way on supported practice. */
  fullSupportLadder?: boolean;
  /** A theme the learner enjoys, from a closed vocabulary, for example settings only. */
  interestTheme?: string | null;
}

/** A grade as a number: PK = -1, K = 0, 1..12. Null when unreadable. */
export function activityGradeNumber(grade: string | null | undefined): number | null {
  if (grade == null) return null;
  const raw = String(grade).trim().toUpperCase();
  if (/^(PK|PRE-?K|PREK)$/.test(raw)) return -1;
  if (/^(K|KG|KINDERGARTEN)$/.test(raw)) return 0;
  const match = /(\d{1,2})/.exec(raw);
  if (!match) return null;
  const n = Number(match[1]);
  return n >= 0 && n <= 12 ? n : null;
}

/** The band a grade TARGET belongs to. An unreadable grade is the early band (the simplest carriers). */
export function activityBandForGrade(gradeTarget: string | null | undefined): ActivityBand {
  const n = activityGradeNumber(gradeTarget);
  if (n == null || n <= 5) return "k5";
  return n <= 8 ? "6-8" : "9-12";
}

type SubjectFamily = "text" | "inquiry" | "quantitative" | "expressive";
const FAMILY_BY_TUTOR: Readonly<Record<string, SubjectFamily>> = {
  sage: "text", chrono: "text", atlas: "text", lingua: "text",
  spark: "inquiry", forge: "inquiry",
  nova: "quantitative", pixel: "quantitative",
};

/** Band defaults, in preference order, when the objective words name no kind of evidence. */
const BAND_DEFAULTS: Readonly<Record<ActivityBand, Readonly<Record<SubjectFamily, readonly ActivityEvidenceType[]>>>> = {
  // Early grades: sorting and drawing first.
  k5: {
    text: ["sort", "draw", "sequence"],
    inquiry: ["sort", "draw", "sequence"],
    quantitative: ["sort", "draw", "sequence"],
    expressive: ["draw", "sort", "sequence"],
  },
  // Middle grades: passage evidence and investigations.
  "6-8": {
    text: ["cite_evidence", "sequence"],
    inquiry: ["investigate", "model"],
    quantitative: ["investigate", "sequence"],
    expressive: ["cite_evidence", "sequence", "sort"],
  },
  // Secondary: constructed explanations and models.
  "9-12": {
    text: ["explain", "cite_evidence"],
    inquiry: ["model", "explain"],
    quantitative: ["model", "explain"],
    expressive: ["explain", "sequence"],
  },
};

/** The second practice slot: a different demand from the first, in preference order. */
const SECONDARY_BY_BAND: Readonly<Record<ActivityBand, readonly ActivityEvidenceType[]>> = {
  k5: ["draw", "sort", "explain", "sequence"],
  "6-8": ["explain", "sequence", "model", "sort", "cite_evidence", "investigate"],
  "9-12": ["explain", "model", "cite_evidence", "sequence", "investigate"],
};

/**
 * Words that name a kind of evidence outright. Deliberately narrow: a word
 * that also describes ordinary method ("ratio reasoning", "in order to",
 * "equal groups", "measure") decides nothing, and the band default applies.
 */
const OBJECTIVE_EVIDENCE_PATTERNS: ReadonlyArray<readonly [ActivityEvidenceType, RegExp]> = [
  ["cite_evidence", /\b(?:evidence|cite|citing|quot(?:e|ing)|passage|text(?:ual)?|infer(?:ence)?|main idea|theme|claims?)\b/i],
  ["investigate", /\b(?:investigat\w*|experiment\w*|observ\w*|predict\w*|hypothes\w*|fair test|data)\b/i],
  ["model", /\b(?:models?|modell?ing|simulat\w*|diagram\w*|represent\w*)\b/i],
  ["sort", /\b(?:sort\w*|classif\w*|categori[sz]\w*)\b/i],
  ["sequence", /\b(?:sequenc\w*|timeline|chronolog\w*|procedure|in (?:the )?(?:right |correct )?order)\b(?! to\b)/i],
  ["draw", /\b(?:draw\w*|sketch\w*|illustrat\w*|picture)\b/i],
  ["explain", /\b(?:explain\w*|justif\w*|argu(?:e|es|ing|ment)\w*|interpret\w*|analy[sz]\w*|evaluat\w*|compare)\b/i],
];

/** The kinds of evidence the objective words ask for, in the order the patterns rank them. */
export function inferObjectiveEvidence(objectiveTexts: readonly (string | null | undefined)[]): ActivityEvidenceType[] {
  const text = objectiveTexts.filter((t): t is string => typeof t === "string" && t.trim().length > 0).join(" . ");
  if (!text) return [];
  return OBJECTIVE_EVIDENCE_PATTERNS.filter(([, pattern]) => pattern.test(text)).map(([evidence]) => evidence);
}

/** A reference to ordering in a citation, explanation or prohibition does not
 * make sequencing the learner's task. Accept a direct instruction or a
 * learner capability statement. Unrecognized wording keeps the guided task. */
function asksLearnerToOrder(objective: string): boolean {
  const task = objective.trim().replace(/\s+/g, " ")
    .replace(/^(?:i|we|(?:the )?(?:learners?|students?)) (?:can|will(?: be able to)?) /i, "");
  const action = /^(sequence|put|place|arrange|order) (?:the |these )?(?:steps|events|stages)\b(.*)$/i.exec(task);
  if (!action) return false;
  const tail = action[2]!.replace(/[.!]$/, "").trim();
  const direction = /(?:^| )(?:in sequence|in (?:the )?(?:(?:correct|right|chronological) )?order|from first to last|chronologically)$/i.exec(tail);
  if (!direction && action[1]!.toLowerCase() !== "sequence") return false;
  const context = (direction ? tail.slice(0, direction.index) : tail).trim();
  // The ordering direction must apply to those steps, events or stages.
  // Do not let a second clause or object supply it.
  return !context || (/^(?:of|for|in) [\p{L}\p{N}'’ -]+$/iu.test(context) &&
    !/\b(?:and|but|or|then|not|instead|rather|without)\b/i.test(context));
}

function templateForEvidence(evidence: ActivityEvidenceType): ActivityTemplate {
  return latest(evidence === "reflect" ? "look-back" : EVIDENCE_TEMPLATE[evidence]);
}

function eligibleInBand(evidence: ActivityEvidenceType, band: ActivityBand): boolean {
  if (evidence === "select" || evidence === "reflect") return false;
  return templateForEvidence(evidence).bands.includes(band);
}

function refOf(template: ActivityTemplate): ActivityTemplateRef {
  return { id: template.id, version: template.version };
}

function clampInt(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.trunc(value)));
}

/** Preserve original v1 bindings on cache reads and on older renderers.
 * The scanned controls submit the same ordering, placements or unscored
 * description. They never grant a new method of earning credit. */
function capabilityFor(carrier: ActivityCarrier, accessibleActions?: boolean): ActivityCarrierCapability {
  const original = ACTIVITY_CARRIER_CAPABILITIES[carrier];
  if (accessibleActions !== true || original.scanReachable) return original;
  if (carrier === "order" || carrier === "manipulate") {
    return { ...original, modes: CHOICE_MODES, scanReachable: true };
  }
  if (carrier === "ink" || carrier === "speak") {
    const modes = new Set<LearnerWorkResponseMode>([...original.modes, "type", "aac", "switch", "partner", "look"]);
    return { ...original, modes: [...modes], keyboardOperable: true, scanReachable: true };
  }
  return original;
}

/** Whether a carrier's work surface is there for this access class and tutor. */
export function carrierAvailable(carrier: ActivityCarrier, accessClass: ActivityAccessClass, tutorSlug: string, accessibleActions?: boolean): ActivityAlternateReason | null {
  const capability = capabilityFor(carrier, accessibleActions);
  if (accessClass === "aac_first" && !capability.scanReachable) return "access_surface_unavailable";
  if (capability.requires === "scene" && !(SCENE_TUTORS as readonly string[]).includes(tutorSlug)) return "carrier_unavailable";
  return null;
}

/**
 * The lesson's slots. Deterministic: the same input is the same plan, so the
 * plan can be recomputed when a cached lesson is read back.
 */
export function planLessonActivities(input: LessonActivityPlanInput): LessonActivityPlan {
  const band = activityBandForGrade(input.gradeTarget);
  const family = FAMILY_BY_TUTOR[input.tutorSlug] ?? "expressive";
  const seed = Number.isFinite(input.seed) ? Math.abs(Math.trunc(input.seed)) : 0;

  // The objective's own words decide when they name a kind of evidence the
  // band has a template for; otherwise the band and subject default does.
  const inferred = inferObjectiveEvidence(input.objectiveTexts).find((evidence) => eligibleInBand(evidence, band));
  const defaults = BAND_DEFAULTS[band][family];
  const fromObjective = inferred !== undefined;
  const primary = inferred ?? defaults[seed % defaults.length]!;
  const primaryTemplate = templateForEvidence(primary);

  // LS4 participation (>= 40% of guided, practice and check steps produce):
  // the second practice slot is always a production step — arrangement,
  // manipulation, a drawing or an explanation, never another selection.
  // After a drawing or an explanation it is a keyed one, so the lesson still
  // has a keyed check; after a selection primary it is keyed too, and it
  // becomes the independent check (a selection lesson would otherwise be
  // three taps and one production step).
  const secondaryPool = SECONDARY_BY_BAND[band].filter((evidence) => {
    if (evidence === primary || !eligibleInBand(evidence, band)) return false;
    const candidate = templateForEvidence(evidence);
    if (candidate.demand === primaryTemplate.demand || candidate.demand === "selection") return false;
    return primaryTemplate.scoring === "unscored" || primaryTemplate.demand === "selection" ? candidate.scoring === "keyed" : true;
  });
  // The learner's profile picks among those options. A learner who answers
  // by voice or by typing gets the explanation; a learner who answers by
  // pen gets the drawing where the band has one (plain touch is the neutral
  // default and decides nothing); a learner whose
  // reading load is well under the grade target is not handed a second text
  // to read when another option exists. Without a deciding fact, the seed.
  const profile = input.profile ?? null;
  const responseMode = profile?.responseMode ?? null;
  const readable = profile?.reducedReadingLoad ? secondaryPool.filter((evidence) => evidence !== "cite_evidence") : secondaryPool;
  const options = readable.length > 0 ? readable : secondaryPool;
  const byMethod =
    responseMode === "voice" || responseMode === "type"
      ? options.find((evidence) => evidence === "explain")
      : responseMode === "pen" || responseMode === "draw" || responseMode === "ink"
        ? options.find((evidence) => evidence === "draw")
        : undefined;
  const secondary = byMethod ?? options[Math.floor(seed / 3) % Math.max(1, options.length)] ?? (primary === "sequence" ? "explain" : "sequence");
  const secondaryTemplate = templateForEvidence(secondary);

  // Without a stated limit: three choices for a standard plan, two for a
  // reduced-choice or AAC-first one (the cap those classes are keyed by).
  const defaultChoices = input.accessClass === "standard" ? 3 : 2;
  const maxChoices = clampInt(input.choiceCount ?? defaultChoices, 2, 4);
  const reduced = input.accessClass === "reduced_choices";
  const limits = reduced
    ? { maxChoices, maxItems: 4, maxGroups: 2, maxParts: 3, maxOrderItems: 3 }
    : { maxChoices, maxItems: 6, maxGroups: 3, maxParts: 5, maxOrderItems: 5 };

  const chooseAnswer = latest("choose-answer");
  const slotFor = (template: ActivityTemplate, forced?: ActivitySlot["alternateOf"]): Pick<ActivitySlot, "kind" | "template" | "alternateOf"> => {
    const unavailable = carrierAvailable(template.carrier, input.accessClass, input.tutorSlug, input.accessibleActions);
    if (unavailable) return { kind: chooseAnswer.carrier, template: refOf(chooseAnswer), alternateOf: { template: refOf(template), reason: unavailable } };
    return { kind: template.carrier, template: refOf(template), ...(forced ? { alternateOf: forced } : {}) };
  };

  const investigating = primary === "investigate" || secondary === "investigate";
  // A prediction is the warm-up of an investigation. It sits in the learn
  // stage: a ready-stage check-in is read as the learner's starting
  // confidence, and a prediction is not a feeling.
  const warmup: ActivitySlot = investigating
    ? { id: "s2", stage: "learn", role: "warmup", ...slotFor(latest("predict-first")) }
    : { id: "s2", stage: "ready", role: "warmup", ...slotFor(chooseAnswer) };

  // The check is a FRESH keyed form of the objective. A construct the server
  // cannot score (a drawing, an explanation) is checked through its keyed
  // alternate; the production work itself stays unassessed.
  const check: ActivitySlot =
    primaryTemplate.scoring === "keyed" && primaryTemplate.demand === "selection" && secondaryTemplate.scoring === "keyed" && secondaryTemplate.demand !== "selection"
      ? { id: "s7", stage: "show", role: "independent_check", ...slotFor(secondaryTemplate) }
      : primaryTemplate.scoring === "keyed"
      ? { id: "s7", stage: "show", role: "independent_check", ...slotFor(primaryTemplate) }
      : { id: "s7", stage: "show", role: "independent_check", kind: chooseAnswer.carrier, template: refOf(chooseAnswer), alternateOf: { template: refOf(primaryTemplate), reason: "unscored_construct" } };

  const slots: ActivitySlot[] = [
    { id: "s1", stage: "ready", kind: "welcome", role: null, template: null },
    warmup,
    { id: "s3", stage: "learn", kind: "teach", role: null, template: null },
    { id: "s4", stage: "guided", role: "guided", ...slotFor(latest("work-it-together")) },
    { id: "s5", stage: "practice", role: "practice", tier: "core", ...slotFor(primaryTemplate) },
    { id: "s6", stage: "practice", role: "practice", tier: "challenge", ...slotFor(secondaryTemplate) },
    check,
    { id: "s8", stage: "reflect", role: "reflection", ...slotFor(latest("look-back")) },
  ];

  // Count the actual final carriers, including fallback selection tasks.
  // A worked sequence is appropriate only when the governing objective
  // explicitly asks for ordered steps. Do not convert a prediction, a
  // citation, a guided example for another construct, or a keyed check.
  const objective = input.objectiveTexts.find((value) => value?.trim());
  const guidedOrder = input.accessibleActions === true && selectionSlotCount({ slots }) > 2 &&
    !!objective && asksLearnerToOrder(objective);
  if (guidedOrder) {
    slots[3] = { id: "s4", stage: "guided", role: "guided", ...slotFor(latest("put-in-order")) };
  }
  const accessibleActions = input.accessibleActions === true &&
    (guidedOrder || (input.accessClass === "aac_first" &&
      slots.some(slot => slot.kind === "order" || slot.kind === "manipulate" || slot.kind === "speak" || slot.kind === "ink" ||
        slot.alternateOf?.reason === "carrier_unavailable")));

  return {
    ...(accessibleActions ? { accessibleActions: true as const } : {}),
    version: GENERATED_ACTIVITY_PLAN_VERSION,
    contractVersion: GENERATED_ACTIVITY_CONTRACT_VERSION,
    band,
    accessClass: input.accessClass,
    gradeGoal: {
      gradeTarget: input.gradeTarget,
      deliveryLevel: input.deliveryLevel,
      instructionsSimplified: (() => {
        const target = activityGradeNumber(input.gradeTarget);
        const delivery = activityGradeNumber(input.deliveryLevel);
        return target != null && delivery != null && delivery < target;
      })(),
    },
    evidence: { primary, secondary, source: fromObjective ? "objective_text" : "band_default" },
    limits,
    profile: {
      responseMode,
      reducedReadingLoad: profile?.reducedReadingLoad === true,
      supportLadder: profile?.fullSupportLadder ? "full" : "standard",
      interestTheme: profile?.interestTheme?.trim() || null,
    },
    checkSlotId: check.id,
    seed,
    slots,
  };
}

/** Count the realized response forms, not just distinct demands or requested evidence. */
function selectionSlotCount(plan: Pick<LessonActivityPlan, "slots">): number {
  return plan.slots.filter(slot => getActivityTemplate(slot.template)?.demand === "selection").length;
}

/** The response forms a plan's steps actually ask of the learner (an access alternate counts as what it is: a selection). */
export function activityDemandsOfPlan(plan: LessonActivityPlan): ActivityDemand[] {
  const demands = new Set<ActivityDemand>();
  for (const slot of plan.slots) {
    const template = getActivityTemplate(slot.template);
    if (template) demands.add(template.demand);
  }
  return [...demands];
}

/** Which of drawing, manipulation and explanation a set of plans exercises. */
export function portfolioDemandCoverage(plans: readonly LessonActivityPlan[]): Record<(typeof ACTIVITY_PORTFOLIO_DEMANDS)[number], boolean> {
  const seen = new Set(plans.flatMap((plan) => activityDemandsOfPlan(plan)));
  return { drawing: seen.has("drawing"), manipulation: seen.has("manipulation"), explanation: seen.has("explanation") };
}

/* ------------------------------------------------------------------------ */
/* 4. Realize and check                                                      */
/* ------------------------------------------------------------------------ */

export interface ActivityRealizeContext {
  tutorSlug: string;
  /** The pinned skill; stamped on generated scenes (adult-facing, never shown raw). */
  skillCode: string;
  /** The cell's subject, shown on the studio task. */
  subject: string;
}

type Raw = Record<string, unknown>;

function isRecord(value: unknown): value is Raw {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function hintsOf(step: Raw): string[] {
  return Array.isArray(step.hints) ? step.hints.filter((h): h is string => typeof h === "string" && h.trim().length > 0) : [];
}

const RESPONSE_CHARS: Readonly<Record<ActivityBand, number>> = { k5: 280, "6-8": 600, "9-12": 1200 };

/** The scene a template's carrier needs, compiled from the content. Null when the template has none. */
function sceneFor(template: ActivityTemplate, step: Raw, content: ActivityContent, plan: LessonActivityPlan, ctx: ActivityRealizeContext): SceneSpecInput | null {
  if (template.carrier !== "manipulate" && template.carrier !== "ink") return null;
  const base = {
    sceneId: `gen-${text(step.id)}-${template.id}`,
    tutor: ctx.tutorSlug as SceneSpecInput["tutor"],
    band: plan.band,
    theme: `${ctx.tutorSlug}-world`,
    skill: ctx.skillCode,
    prompt: text(step.prompt),
    scaffolds: [] as string[],
  };
  if (template.id === "draw-to-show") return { ...base, primitive: "ink", answer: { kind: "none" } };
  if (template.id === "sort-into-groups") {
    const items = content.items ?? [];
    const groups = content.groups ?? [];
    return {
      ...base,
      primitive: "manipulate",
      variant: "bin",
      sources: items.map((item) => ({ label: item.label, category: item.group, text: true })),
      zones: groups.map((group) => ({ accepts: group.id, capacity: Math.max(1, items.filter((item) => item.group === group.id).length), label: group.label, bin: true })),
      answer: { kind: "placement" },
    };
  }
  // build-the-model: one slot per part, labelled with what the part is or
  // does. The slots are rotated so slot order never mirrors part order.
  const parts = content.parts ?? [];
  return {
    ...base,
    primitive: "manipulate",
    variant: "tile",
    sources: parts.map((part, index) => ({ label: part.label, category: `p${index}`, text: true })),
    zones: parts.map((_, k) => {
      const index = (k + 1) % parts.length;
      return { accepts: `p${index}`, capacity: 1, label: parts[index]!.role };
    }),
    answer: { kind: "placement" },
  };
}

function starterFor(template: ActivityTemplate, step: Raw, content: ActivityContent): LearnerWorkPart[] {
  const id = text(step.id);
  switch (template.carrier) {
    case "mcq":
    case "guided":
    case "checkin":
    case "reflect":
      return [{ kind: "selection", id: "pick", surfaceId: `${id}:choices`, ids: [] }];
    case "order": {
      const count = Array.isArray(step.items) ? step.items.length : 0;
      return [{ kind: "placement", id: "order", surfaceId: `${id}:order`, operations: [{ kind: "order", objectIds: Array.from({ length: count }, (_, i) => `item:${i}`) }] }];
    }
    case "manipulate":
      return [{ kind: "placement", id: "place", surfaceId: `${id}:scene`, operations: [] }];
    case "ink":
      return [{ kind: "typed_step", id: "caption", text: "" }];
    case "speak":
      return (content.frames ?? []).map((frame, index) => ({ kind: "typed_step" as const, id: `frame-${index + 1}`, text: frame }));
  }
}

const SURFACE_SUFFIX: Readonly<Record<ActivityCarrier, string>> = {
  mcq: "choices", guided: "choices", checkin: "choices", reflect: "choices", order: "order", manipulate: "scene", ink: "ink", speak: "speech",
};

const EQUIVALENT_MODES: Readonly<Record<ActivityEquivalentForm, readonly LearnerWorkResponseMode[]>> = {
  same_controls: CHOICE_MODES,
  choose_per_item: CHOICE_MODES,
  describe: ["type", "voice", "aac", "partner"],
  complete_frame: ["type", "voice", "aac", "switch", "partner"],
};

function maxPartsFor(template: ActivityTemplate, step: Raw, content: ActivityContent): number {
  switch (template.id) {
    case "sort-into-groups":
      return clampInt(content.items?.length ?? 1, 1, 12);
    case "build-the-model":
      return clampInt(content.parts?.length ?? 1, 1, 12);
    case "put-in-order":
      return clampInt(Array.isArray(step.items) ? step.items.length : 1, 1, 12);
    case "draw-to-show":
      return 2;
    case "explain-your-thinking":
      return clampInt(content.frames?.length ?? 1, 1, 3);
    default:
      return 1;
  }
}

/**
 * The work contract of one step: a pure function of the template, the slot
 * and the step's own fields. Used to write the block when a lesson is
 * realized and to re-derive it when a stored lesson is checked.
 */
export function deriveStepActivity(step: Raw, slot: ActivitySlot, content: ActivityContent, plan: LessonActivityPlan): StepActivity | null {
  const template = getActivityTemplate(slot.template);
  if (!template || !slot.role) return null;
  const capability = capabilityFor(template.carrier, plan.accessibleActions);
  const equivalents = plan.accessibleActions && (template.equivalent === "describe" || template.equivalent === "complete_frame")
    ? [...new Set<LearnerWorkResponseMode>([...EQUIVALENT_MODES[template.equivalent], "switch", "look"])]
    : EQUIVALENT_MODES[template.equivalent];
  const id = text(step.id);
  const hints = hintsOf(step);
  const alternate = slot.alternateOf ? getActivityTemplate(slot.alternateOf.template) : null;
  const alternateReason = slot.alternateOf?.reason;
  const choices = Array.isArray(step.choices) ? step.choices.length : 0;
  const reducedValid = Array.isArray(step.reduced) && step.reduced.length >= 2 && step.reduced.length < choices;

  const ladder: StepActivity["supportLadder"] = [];
  if (text(step.simplePrompt)) ladder.push({ rung: "simplify", count: 1 });
  if (hints.length > 0) ladder.push({ rung: "hint", count: clampInt(hints.length, 1, 3) });
  if (reducedValid) ladder.push({ rung: "reduce", count: 1 });
  if (text(step.anotherWay)) ladder.push({ rung: "another_way", count: 1 });
  if (template.id === "explain-your-thinking" && content.frames?.length) ladder.push({ rung: "starter", count: clampInt(content.frames.length, 1, 3) });

  const criteria =
    template.keyedCriterion !== null
      ? [{ id: "keyed", text: template.keyedCriterion }]
      : content.lookFor?.length
        ? content.lookFor.map((line, index) => ({ id: `look-${index + 1}`, text: line }))
        : [{ id: "responds", text: "Gives a response. Never marked wrong." }];

  const leadsToCheck = (slot.role === "guided" || slot.role === "practice") && slot.id !== plan.checkSlotId;
  const mode = plan.profile.responseMode;

  return {
    contractVersion: GENERATED_ACTIVITY_CONTRACT_VERSION,
    template: refOf(template),
    role: slot.role,
    evidenceType: alternate ? alternate.evidenceType : template.evidenceType,
    demand: alternate ? alternate.demand : template.demand,
    responseForm: template.demand,
    alternateOf: alternate && alternateReason ? { template: refOf(alternate), demand: alternate.demand, reason: alternateReason } : null,
    content,
    task: {
      goal: text(step.prompt),
      maxParts: maxPartsFor(template, step, content),
      maxResponseChars: template.id === "explain-your-thinking" ? RESPONSE_CHARS[plan.band] : template.id === "draw-to-show" ? 200 : 0,
    },
    starter: { contractVersion: LEARNER_WORK_CONTRACT_VERSION, parts: starterFor(template, step, content) },
    accessibleEquivalent: {
      form: template.equivalent,
      modes: [...equivalents],
      preferredMode: mode && !capability.modes.includes(mode) && equivalents.includes(mode) ? mode : null,
      prompt: template.id === "draw-to-show" ? (content.describeInstead ?? null) : null,
    },
    responseBinding: {
      surfaceId: `${id}:${SURFACE_SUFFIX[template.carrier]}`,
      carrier: template.carrier,
      partKinds: [...template.partKinds],
      modes: [...capability.modes],
      preferredMode: mode && capability.modes.includes(mode) ? mode : null,
      keyboardOperable: capability.keyboardOperable,
      scoring: template.scoring,
      skip: template.scoring === "unscored",
    },
    rubric: {
      id: `${activityTemplateTag(refOf(template))}/${slot.role}`,
      criteria,
      feedback: { met: text(step.feedbackRight) || null, notYet: hints[0] ?? null },
    },
    supportLadder: ladder,
    independentCheck: leadsToCheck ? { stepId: plan.checkSlotId, fresh: true } : null,
  };
}

export interface RealizedLesson {
  /** The lesson ready for `lessonSchema`; null when it could not be realized. */
  lesson: Raw | null;
  problems: string[];
}

/** Whether a raw lesson already carries realized activity blocks (a stored lesson being read back). */
export function isRealizedLesson(raw: unknown): boolean {
  if (!isRecord(raw) || !Array.isArray(raw.steps)) return false;
  return raw.steps.some((step) => isRecord(step) && isRecord(step.activity) && step.activity.contractVersion === GENERATED_ACTIVITY_CONTRACT_VERSION);
}

/** Practice and transfer must point to one keyed check, including on cache reads. */
function independentCheckProblem(plan: LessonActivityPlan): string | null {
  const checks = plan.slots.filter((slot) => slot.role === "independent_check");
  const check = checks[0];
  const template = getActivityTemplate(check?.template);
  if (
    checks.length !== 1 || !check || typeof plan.checkSlotId !== "string" || !plan.checkSlotId.trim() ||
    check.id !== plan.checkSlotId || plan.slots.filter((slot) => slot.id === check.id).length !== 1 ||
    check.stage !== "show" || template?.scoring !== "keyed" || !template.roles.includes("independent_check") ||
    check.kind !== template.carrier
  ) return "checkSlotId must name the only keyed independent check in the show stage";
  return null;
}

/**
 * Compile a model's lesson into carrier steps. On each activity slot the
 * model writes `"activity": {"template": "<id>@<version>", ...content}`; the
 * realizer replaces it with the full work contract and, where the carrier
 * needs one, the scene. It never invents content: a slot whose content is
 * missing or malformed is a problem, and the lesson is not realized.
 */
export function realizeGeneratedLesson(raw: unknown, plan: LessonActivityPlan, ctx: ActivityRealizeContext): RealizedLesson {
  const problem = independentCheckProblem(plan);
  if (problem) return { lesson: null, problems: [problem] };
  const problems: string[] = [];
  if (!isRecord(raw) || !Array.isArray(raw.steps)) return { lesson: null, problems: ["lesson has no steps array"] };
  const rawSteps = raw.steps as unknown[];
  if (rawSteps.length !== plan.slots.length) {
    return { lesson: null, problems: [`lesson has ${rawSteps.length} steps; the plan has ${plan.slots.length}`] };
  }
  const steps: Raw[] = [];
  plan.slots.forEach((slot, index) => {
    const step = rawSteps[index];
    if (!isRecord(step)) {
      problems.push(`step ${slot.id}: not an object`);
      return;
    }
    if (text(step.id) !== slot.id) problems.push(`step ${slot.id}: id is "${text(step.id)}"`);
    if (step.kind !== slot.kind) problems.push(`step ${slot.id}: kind "${String(step.kind)}" is not the planned "${slot.kind}"`);
    if (step.stage !== slot.stage) problems.push(`step ${slot.id}: stage "${String(step.stage)}" is not the planned "${slot.stage}"`);
    const template = getActivityTemplate(slot.template);
    if (!template) {
      if (step.activity !== undefined) problems.push(`step ${slot.id}: a ${slot.kind} step carries no activity`);
      steps.push(step);
      return;
    }
    if (!isRecord(step.activity)) {
      problems.push(`step ${slot.id}: no activity block`);
      return;
    }
    const { template: tag, ...slots } = step.activity;
    const declared = parseActivityTemplateTag(tag);
    if (!declared || declared.id !== template.id || declared.version !== template.version) {
      problems.push(`step ${slot.id}: activity template "${String(tag)}" is not the planned "${activityTemplateTag(refOf(template))}"`);
      return;
    }
    const content = activityContentSchema.safeParse(slots);
    if (!content.success) {
      // Each refused path with its issue code (`items.0.label:too_big`): codes and
      // field names only, never a value, so a log line says why without the text.
      problems.push(`step ${slot.id}: activity content is malformed (${content.error.issues.map((issue) => (issue.path.length ? `${issue.path.join(".")}:${issue.code}` : issue.code)).join(", ")})`);
      return;
    }
    if (step.scene !== undefined) problems.push(`step ${slot.id}: the scene is compiled from the activity content, not written by the model`);
    const activity = deriveStepActivity(step, slot, content.data, plan);
    if (!activity) {
      problems.push(`step ${slot.id}: no work contract could be derived`);
      return;
    }
    const scene = sceneFor(template, step, content.data, plan, ctx);
    const { scene: _scene, ...rest } = step;
    steps.push({ ...rest, activity, ...(scene ? { scene } : {}) });
  });
  if (problems.length > 0) return { lesson: null, problems };
  const tasks = deriveStudioTasks(steps, plan, studioHeader(raw, plan, ctx));
  return { lesson: { ...raw, steps: steps.map((step) => (tasks.has(text(step.id)) ? { ...step, studioTask: tasks.get(text(step.id)) } : step)) }, problems: [] };
}

/* ------------------------------------------------------------------------ */
/* 5. aivo.studio-task.v1                                                    */
/* ------------------------------------------------------------------------ */

/**
 * Template kind → studio action. Every template has one:
 *   - sort-into-groups and build-the-model are `board` tasks whose columns
 *     are NAMED (`board.groups`): the groups of a sort, and what each part
 *     of a model is or does. The pieces are the items or parts. Only the
 *     column a piece is placed in is read; the row is free, so every board
 *     that keeps the held constraints is accepted;
 *   - `model` (numeric counters) and `observe` (an adult's or a partner's
 *     record of an offscreen demonstration) have no template here. They are
 *     served by the aivo.lesson.v1 studio pipeline (`@aivo/lesson-studio`).
 */
export const STUDIO_ACTION_BY_TEMPLATE: Readonly<Record<string, StudioAction | null>> = {
  "choose-answer": "mark",
  "work-it-together": "mark",
  "find-the-evidence": "mark",
  "read-the-results": "mark",
  "predict-first": "mark",
  "look-back": "mark",
  "put-in-order": "order",
  "explain-your-thinking": "compose",
  "draw-to-show": "sketch",
  "sort-into-groups": "board",
  "build-the-model": "board",
};

/**
 * Templates whose studio projection was added after lessons were already
 * stored under the same template version. A stored step of one of these
 * that carries NO studioTask is a lesson realized before the projection
 * existed: it is read as it was stored (served on the Stage renderer, with
 * no studio task) instead of being refused. A stored studioTask on such a
 * step is still held to exactly what this build derives.
 */
export const STUDIO_TASK_ADDED_LATER: readonly string[] = ["sort-into-groups", "build-the-model"];

/** FNV-1a (32-bit) as 8 hex digits. An identity for content, not a secret. */
function contentHash8(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/** The label a grade TARGET is shown with. */
export function studioGradeLabel(gradeTarget: string): string {
  const n = activityGradeNumber(gradeTarget);
  if (n === null) return `Grade ${String(gradeTarget).trim() || "?"}`;
  if (n < 0) return "Pre-K";
  return n === 0 ? "Kindergarten" : `Grade ${n}`;
}

interface StudioHeader {
  subject: string;
  gradeLabel: string;
  title: string;
  goal: string;
}

function studioHeader(lesson: { title?: unknown; byEnd?: unknown }, plan: LessonActivityPlan, ctx: ActivityRealizeContext): StudioHeader {
  return { subject: ctx.subject.trim(), gradeLabel: studioGradeLabel(plan.gradeGoal.gradeTarget), title: text(lesson.title), goal: text(lesson.byEnd) };
}

/** What the learner is shown to work from: the passage, or the results. */
function stimulusOf(step: Raw): string[] {
  const visual = isRecord(step.visual) ? step.visual : null;
  if (visual?.type === "passage" && Array.isArray(visual.sentences)) return visual.sentences.map(text).filter(Boolean);
  if (visual?.type === "bars" && Array.isArray(visual.bars)) return visual.bars.map((bar) => (isRecord(bar) ? text(bar.label) : "")).filter(Boolean);
  return [];
}

/**
 * Choice options in an order that cannot encode the answer: only the labels
 * are read (never which choice is keyed), and they are ordered by a hash of
 * the label. The id keeps the choice's original index.
 */
function markOptions(stepId: string, choices: unknown): Array<{ id: string; label: string }> {
  const labels = Array.isArray(choices) ? choices.map((choice) => (isRecord(choice) ? text(choice.t) : "")) : [];
  return labels
    .map((label, index) => ({ index, label, rank: contentHash8(`${stepId}|${label}`) }))
    .filter((option) => option.label.length > 0)
    .sort((a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : a.index - b.index))
    .map((option) => ({ id: `option:${option.index}`, label: option.label }));
}

/** One piece of a grouped board: its served id, its label and the scene source it stands for. Server side only. */
export interface GroupedBoardPiece {
  id: string;
  label: string;
  sourceIndex: number;
}

/** One named column of a grouped board: the scene zone it stands for. */
export interface GroupedBoardGroup {
  id: string;
  label: string;
  col: number;
}

/**
 * The pieces and named columns of a grouped board (sort-into-groups,
 * build-the-model), read from the step's compiled scene: the sources are
 * the pieces and the zones, in scene order, are the columns. Null when the
 * step has no such scene.
 *
 * A piece id is a hash of the piece's own label, and the pieces are served
 * ordered by that id. Neither the id nor the order reads
 * which group a piece belongs to, so the projection cannot encode the key
 * (a model that lists its items group by group still serves them mixed).
 * The mapping back to the scene source is recomputed on the server from the
 * stored step; a client never sends or receives a source index.
 */
export function groupedBoardOf(step: { id?: unknown; scene?: unknown }): { pieces: GroupedBoardPiece[]; groups: GroupedBoardGroup[] } | null {
  const scene = isRecord(step.scene) ? step.scene : null;
  if (!scene || scene.primitive !== "manipulate" || !Array.isArray(scene.sources) || !Array.isArray(scene.zones)) return null;
  const pieces = (scene.sources as unknown[])
    .map((source, sourceIndex) => {
      const label = isRecord(source) ? text(source.label) : "";
      return { id: groupedBoardPieceId(label), label, sourceIndex };
    })
    .filter((piece) => piece.label.length > 0)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : a.sourceIndex - b.sourceIndex));
  const groups = (scene.zones as unknown[]).map((zone, col) => ({ id: `group:${col}`, label: isRecord(zone) ? text(zone.label) : "", col }));
  if (pieces.length < 1 || pieces.length > 12 || groups.length < 2 || groups.length > 12 || groups.some((group) => !group.label)) return null;
  if (pieces.length !== (scene.sources as unknown[]).length || new Set(pieces.map((piece) => piece.id)).size !== pieces.length) return null;
  return { pieces, groups };
}

function studioTaskFor(step: Raw, slot: ActivitySlot, plan: LessonActivityPlan, header: StudioHeader): StudioTaskV1 | null {
  const template = getActivityTemplate(slot.template);
  const activity = isRecord(step.activity) ? (step.activity as unknown as StepActivity) : null;
  if (!template || !activity) return null;
  const action = STUDIO_ACTION_BY_TEMPLATE[template.id] ?? null;
  if (!action || !header.title || !header.goal || !header.subject) return null;
  const id = text(step.id);
  const prompt = text(step.prompt);
  if (!prompt) return null;
  const content = activity.content ?? {};
  const hints = hintsOf(step);

  let options: Array<{ id: string; label: string }> = [];
  if (action === "mark") options = markOptions(id, step.choices);
  else if (action === "order") options = (Array.isArray(step.items) ? step.items : []).map((item, index) => ({ id: `item:${index}`, label: isRecord(item) ? text(item.t) : "" })).filter((o) => o.label);
  else if (action === "compose") options = (content.frames ?? []).map((frame, index) => ({ id: `frame-${index + 1}`, label: frame }));
  let board: StudioTaskV1["board"] | undefined;
  if (action === "board") {
    const grouped = groupedBoardOf(step);
    if (!grouped) return null;
    options = grouped.pieces.map(({ id: pieceId, label }) => ({ id: pieceId, label }));
    board = { cols: grouped.groups.length, rows: grouped.pieces.length, groups: grouped.groups.map(({ id: groupId, label, col }) => ({ id: groupId, label, col })) };
  }

  const body: Omit<StudioTaskV1, "taskId" | "transfer"> = {
    contract: STUDIO_TASK_CONTRACT,
    version: template.version,
    subject: header.subject,
    gradeLabel: header.gradeLabel,
    title: header.title,
    goal: header.goal,
    stimulus: stimulusOf(step),
    action,
    prompt,
    options,
    // A hint on a scored task is charged for; it stays on the server's ladder.
    ...(template.scoring === "unscored" && hints.length > 0 ? { hints: hints.slice(0, 3) } : {}),
    // The task in its simplest wording. Never the success feedback.
    feedbackCue: text(step.simplePrompt) || content.describeInstead || prompt,
    ...(template.id === "draw-to-show" && content.describeInstead ? { access: content.describeInstead } : {}),
    ...(board ? { board } : {}),
    // The ceiling: scored by the server, or kept for review (review); a
    // prediction or a reflection never counts (practice).
    evidence: template.scoring === "keyed" || template.demand === "drawing" || template.demand === "explanation" ? "review" : "practice",
  };
  return { ...body, taskId: `${template.id}.${id}.${contentHash8(stableStringify(body))}` };
}

/**
 * The studio task of every step that has one, by step id. Supported
 * practice carries `transfer`: the fresh independent check it leads to.
 */
export function deriveStudioTasks(steps: readonly Raw[], plan: LessonActivityPlan, header: StudioHeader, opts: { storedBeforeProjection?: ReadonlySet<string> } = {}): Map<string, StudioTaskV1> {
  const tasks = new Map<string, StudioTaskV1>();
  plan.slots.forEach((slot, index) => {
    const step = steps[index];
    if (!step || opts.storedBeforeProjection?.has(slot.id)) return;
    const task = studioTaskFor(step, slot, plan, header);
    if (task) tasks.set(slot.id, task);
  });
  const check = tasks.get(plan.checkSlotId);
  if (check) {
    for (const slot of plan.slots) {
      const task = tasks.get(slot.id);
      if (!task || slot.id === plan.checkSlotId || (slot.role !== "guided" && slot.role !== "practice")) continue;
      tasks.set(slot.id, { ...task, transfer: { taskId: check.taskId, prompt: check.prompt, ...(check.stimulus.length > 0 ? { stimulus: check.stimulus } : {}) } });
    }
  }
  return tasks;
}

function forbiddenKeyPaths(value: unknown, path = "studioTask"): string[] {
  if (Array.isArray(value)) return value.flatMap((entry, index) => forbiddenKeyPaths(entry, `${path}[${index}]`));
  if (!isRecord(value)) return [];
  return Object.entries(value).flatMap(([key, entry]) => [
    ...((STUDIO_TASK_FORBIDDEN_KEYS as readonly string[]).includes(key) ? [`${path}.${key}`] : []),
    ...forbiddenKeyPaths(entry, `${path}.${key}`),
  ]);
}

function mentions(haystack: string, label: string): boolean {
  const needle = normalized(label);
  if (!needle) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "u").test(normalized(haystack));
}

/**
 * Why a studio task would give something away, or is not a fresh transfer.
 * Reads the STORED step (which holds the key) to prove the projection does
 * not: no key-bearing field, no cue that names the keyed choice and no
 * other, no ordering served in its keyed order, no transfer that repeats
 * the practice task.
 */
export function studioTaskProblems(task: StudioTaskV1, step: Pick<Step, "choices" | "items" | "answer" | "feedbackRight">): string[] {
  const problems: string[] = forbiddenKeyPaths(task).map((path) => `carries a key-bearing field (${path})`);
  const cues: Array<[string, string]> = [["feedbackCue", task.feedbackCue], ...(task.hints ?? []).map((hint, i): [string, string] => [`hints[${i}]`, hint]), ...(task.access ? [["access", task.access] as [string, string]] : [])];

  const choices = step.choices ?? [];
  const keyed = choices.filter((choice) => choice.correct === true).map((choice) => choice.t);
  if (keyed.length > 0) {
    const others = choices.filter((choice) => choice.correct !== true).map((choice) => choice.t);
    for (const [field, value] of cues) {
      if (keyed.some((label) => mentions(value, label)) && !others.some((label) => mentions(value, label))) problems.push(`${field} names the keyed choice and no other`);
    }
    if (task.hints) problems.push("hints are sent on a scored task (they belong on the charged ladder)");
  }
  if (step.feedbackRight && cues.some(([, value]) => normalized(value) === normalized(step.feedbackRight))) problems.push("a cue is the success feedback");

  if (task.action === "order" && step.items?.length && step.answer?.length) {
    const keyedOrder = step.answer.map((index) => normalized(step.items![index]?.t));
    if (stableStringify(task.options.map((option) => normalized(option.label))) === stableStringify(keyedOrder)) problems.push("the options are served in the keyed order");
  }
  if (task.action === "board" && task.board?.groups) {
    // A grouped board's pieces are named and ordered by a hash of their own
    // label, never by the group they belong to.
    if (task.options.some((option) => !/^piece:[0-9a-f]{8}$/.test(option.id))) problems.push("a board piece id is not the label hash");
    if (task.options.some((option, index) => index > 0 && task.options[index - 1]!.id > option.id)) problems.push("the board pieces are not in id order");
    if (task.board.groups.some((group, index) => group.col !== index || group.id !== `group:${index}`)) problems.push("the board groups are not the columns in order");
  }
  if (task.transfer) {
    if (task.transfer.taskId === task.taskId) problems.push("transfer names the same task");
    if (normalized(task.transfer.prompt) === normalized(task.prompt)) problems.push("transfer repeats the prompt");
    if (task.stimulus.length > 0 && task.transfer.stimulus && stableStringify(task.transfer.stimulus.map(normalized)) === stableStringify(task.stimulus.map(normalized))) problems.push("transfer repeats the stimulus");
  }
  return problems;
}

function normalized(value: string | undefined | null): string {
  return (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function distinct(values: readonly string[]): boolean {
  const seen = values.map(normalized);
  return new Set(seen).size === seen.length && seen.every((v) => v.length > 0);
}

/** The response options a step offers, for the freshness comparison. */
function optionSet(step: Step): string[] {
  const options = [
    ...(step.choices ?? []).map((c) => c.t),
    ...(step.items ?? []).map((i) => i.t),
    ...(step.activity?.content.items ?? []).map((i) => i.label),
    ...(step.activity?.content.parts ?? []).map((p) => p.label),
  ];
  return options.map(normalized).sort();
}

function templateProblems(step: Step, slot: ActivitySlot, template: ActivityTemplate, plan: LessonActivityPlan): string[] {
  const problems: string[] = [];
  const at = (message: string) => problems.push(`step ${step.id}: ${message}`);
  const content = step.activity?.content ?? {};
  const choices = step.choices ?? [];
  const capability = ACTIVITY_CARRIER_CAPABILITIES[template.carrier];

  if (!step.prompt.trim()) at("no prompt (the bounded task has no goal)");
  if (step.prompt.trim().length > 400) at("prompt is longer than 400 characters");

  if (capability.requires === "choices") {
    const minChoices =
      template.scoring === "keyed" && plan.accessClass === "standard" && plan.limits.maxChoices >= 3
        ? 3
        : 2;
    if (choices.length < minChoices) at(`${choices.length} choice(s); at least ${minChoices} are needed`);
    if (choices.length > plan.limits.maxChoices) at(`${choices.length} choices; the plan allows at most ${plan.limits.maxChoices}`);
    if (!distinct(choices.map((c) => c.t))) at("choice labels repeat or are empty");
    const keyed = choices.filter((c) => c.correct === true).length;
    if (template.scoring === "keyed" && keyed !== 1) at(`${keyed} keyed choice(s); exactly 1 is needed`);
    if (template.scoring === "unscored" && keyed !== 0) at("an unscored step must not key a choice");
  }
  if (template.scoring === "keyed") {
    if (!step.simplePrompt?.trim()) at("no simplePrompt (first support rung missing)");
    if (step.hints.filter((h) => h.trim()).length === 0) at("no hint (support ladder is empty)");
    const delta = step.masteryDelta ?? 0;
    if (delta < 6 || delta > 15) at("masteryDelta must be between 6 and 15 on a scored step");
    // The fuller ladder the learner's profile asks for, on supported
    // practice only: the independent check keeps the plain ladder.
    if (plan.profile.supportLadder === "full" && (slot.role === "guided" || slot.role === "practice")) {
      if (step.hints.filter((h) => h.trim()).length < 2) at("the learner's support ladder needs two hints on supported practice");
      if (!step.anotherWay?.trim()) at("the learner's support ladder needs anotherWay on supported practice");
    }
  } else if ((step.masteryDelta ?? 0) > 0) {
    at("an unscored step must not carry masteryDelta (the work stays unassessed)");
  }

  switch (template.id) {
    case "put-in-order": {
      const items = step.items ?? [];
      const answer = step.answer ?? [];
      if (items.length < 3 || items.length > plan.limits.maxOrderItems) at(`${items.length} items to order; 3 to ${plan.limits.maxOrderItems} are allowed`);
      if (!distinct(items.map((i) => i.t))) at("order items repeat or are empty");
      if (slot.role === "guided") {
        if (!plan.accessibleActions || slot.stage !== "guided" || slot.id !== "s4" || slot.alternateOf) at("unplanned guided ordering");
        if (step.hints.length < 2 || !distinct(step.hints) || !step.anotherWay?.trim()) at("guided ordering needs two distinct hints and anotherWay");
        if (choices.length || answer.length !== items.length || new Set(answer).size !== items.length ||
            answer.some(index => !Number.isInteger(index) || index < 0 || index >= items.length)) {
          at("guided ordering needs one complete answer permutation and no choices");
        }
      }
      if (answer.length === items.length && answer.every((v, i) => v === i)) at("the items are listed in the answer order (nothing to order)");
      break;
    }
    case "sort-into-groups": {
      const groups = content.groups ?? [];
      const items = content.items ?? [];
      if (groups.length < 2 || groups.length > plan.limits.maxGroups) at(`${groups.length} groups; 2 to ${plan.limits.maxGroups} are allowed`);
      if (items.length < 4 || items.length > plan.limits.maxItems) at(`${items.length} items to sort; 4 to ${plan.limits.maxItems} are allowed`);
      if (new Set(groups.map((g) => g.id)).size !== groups.length || !distinct(groups.map((g) => g.label))) at("group ids or labels repeat");
      if (!distinct(items.map((i) => i.label))) at("sort items repeat");
      if (items.some((i) => !groups.some((g) => g.id === i.group))) at("an item names a group that does not exist");
      if (groups.some((g) => !items.some((i) => i.group === g.id))) at("a group has no item");
      break;
    }
    case "build-the-model": {
      const parts = content.parts ?? [];
      if (parts.length < 3 || parts.length > plan.limits.maxParts) at(`${parts.length} model parts; 3 to ${plan.limits.maxParts} are allowed`);
      if (!distinct(parts.map((p) => p.label)) || !distinct(parts.map((p) => p.role))) at("model parts or their roles repeat");
      break;
    }
    case "draw-to-show":
      if (!content.lookFor?.length) at("no lookFor (the drawing has no rubric)");
      if (!content.describeInstead) at("no describeInstead (the drawing has no accessible equivalent)");
      break;
    case "explain-your-thinking":
      if (!content.lookFor?.length) at("no lookFor (the explanation has no rubric)");
      if (!content.frames?.length) at("no frames (the explanation has no editable starter)");
      if (step.micSeed) at("an explanation has no modelled utterance to repeat (micSeed)");
      break;
    case "find-the-evidence": {
      const sentences = step.visual?.type === "passage" ? step.visual.sentences.map(normalized) : null;
      if (!sentences || sentences.length < 3) at("no passage of at least 3 sentences");
      else if (choices.some((c) => !sentences.includes(normalized(c.t)))) at("a choice is not a sentence of the passage");
      if (!content.claim) at("no claim for the evidence to support");
      break;
    }
    case "read-the-results":
      if (step.visual?.type !== "bars" || step.visual.bars.length < 2) at("no results to read (a bars visual with at least 2 bars)");
      break;
    case "look-back":
    case "predict-first":
    case "choose-answer":
    case "work-it-together":
      break;
  }

  if (slot.tier === "challenge" ? step.difficultyTier !== "challenge" : step.difficultyTier === "challenge") {
    at(slot.tier === "challenge" ? 'the stretch slot is not tagged difficultyTier "challenge"' : 'only the stretch slot may be tagged difficultyTier "challenge"');
  }
  if (slot.role === "independent_check" ? step.isCheck !== true : step.isCheck === true) {
    at(slot.role === "independent_check" ? "the independent check is not marked isCheck" : "only the independent check may be marked isCheck");
  }
  return problems;
}

/**
 * Check a realized lesson (fresh or read back from the cache) against its
 * plan. Returns every problem found; an empty list means the lesson is the
 * plan's templates, realized exactly as this build derives them.
 */
export function checkGeneratedActivities(lesson: Pick<Lesson, "steps" | "title" | "byEnd">, plan: LessonActivityPlan, ctx: ActivityRealizeContext): string[] {
  const problem = independentCheckProblem(plan);
  if (problem) return [problem];
  const problems: string[] = [];
  // A stored step of a template whose projection came later, stored with no
  // studio task, is read as it was stored: it derives no task and leads no
  // other step's transfer (STUDIO_TASK_ADDED_LATER).
  const storedBeforeProjection = new Set(
    plan.slots.flatMap((slot, index) => {
      const step = lesson.steps[index];
      const template = getActivityTemplate(slot.template);
      return step && template && !step.studioTask && STUDIO_TASK_ADDED_LATER.includes(template.id) ? [slot.id] : [];
    }),
  );
  const studioTasks = deriveStudioTasks(lesson.steps as unknown as Raw[], plan, studioHeader(lesson, plan, ctx), { storedBeforeProjection });
  if (lesson.steps.length !== plan.slots.length) {
    return [`lesson has ${lesson.steps.length} steps; the plan has ${plan.slots.length}`];
  }
  plan.slots.forEach((slot, index) => {
    const step = lesson.steps[index]!;
    const at = (message: string) => problems.push(`step ${slot.id}: ${message}`);
    if (step.id !== slot.id) at(`id is "${step.id}"`);
    if (step.kind !== slot.kind) at(`kind "${step.kind}" is not the planned "${slot.kind}"`);
    if (step.stage !== slot.stage) at(`stage "${step.stage}" is not the planned "${slot.stage}"`);
    const template = getActivityTemplate(slot.template);
    if (!template) {
      if (step.activity) at(`a ${slot.kind} step carries no activity`);
      if (step.studioTask) at(`a ${slot.kind} step carries no studio task`);
      if (slot.kind === "teach" && !step.prompt.trim()) at("the teach step has no text");
      return;
    }
    if (!step.activity) {
      at("no activity block (the step is not a realized template)");
      return;
    }
    const stored = step.activity;
    const registered = getActivityTemplate(stored.template);
    if (!registered) {
      at(`template "${activityTemplateTag(stored.template)}" is not registered in this build`);
      return;
    }
    if (registered.id !== template.id || registered.version !== template.version) {
      at(`template "${activityTemplateTag(stored.template)}" is not the planned "${activityTemplateTag(refOf(template))}"`);
      return;
    }
    const unavailable = carrierAvailable(template.carrier, plan.accessClass, ctx.tutorSlug, plan.accessibleActions);
    if (unavailable) at(`carrier "${template.carrier}" has no work surface for this access class (${unavailable})`);
    if (!template.bands.includes(plan.band)) at(`template "${template.id}" is not written for the ${plan.band} band`);

    const raw = step as unknown as Raw;
    const expected = deriveStepActivity(raw, slot, stored.content, plan);
    if (!expected || stableStringify(expected) !== stableStringify(stored)) at("the stored work contract is not what the template derives");
    const scene = sceneFor(template, raw, stored.content, plan, ctx);
    if (scene ? stableStringify(step.scene ?? null) !== stableStringify(scene) : step.scene !== undefined) at("the stored scene is not what the template compiles");

    // The client projection: exactly what the template derives (absent for
    // a kind with no studio action), and nothing in it gives the key away.
    const expectedTask = studioTasks.get(slot.id) ?? null;
    if (stableStringify(expectedTask) !== stableStringify(step.studioTask ?? null)) at("the stored studioTask is not what the template derives");
    if (step.studioTask) for (const problem of studioTaskProblems(step.studioTask, step)) at(`studioTask ${problem}`);

    problems.push(...templateProblems(step, slot, template, plan));
  });

  // Freshness of the independent check: it does not repeat the task of
  // anything the learner already worked on. For a check the learner answers
  // by placing things (a sort, an order, a model) the things ARE the task,
  // so the same set of items is the same task. For a check answered by
  // choosing, two different questions may share their choices (yes / no),
  // so only the question is compared.
  const check = lesson.steps.find((step) => step.id === plan.checkSlotId);
  if (check) {
    const placed = check.activity?.responseForm === "manipulation";
    const checkOptions = stableStringify(optionSet(check));
    for (const step of lesson.steps) {
      if (step.id === check.id || !step.activity || step.activity.role === "reflection") continue;
      if (normalized(step.prompt) === normalized(check.prompt)) problems.push(`step ${check.id}: the independent check repeats the prompt of ${step.id}`);
      else if (placed && optionSet(step).length > 0 && stableStringify(optionSet(step)) === checkOptions) {
        problems.push(`step ${check.id}: the independent check reuses the items of ${step.id}`);
      }
    }
  }
  return problems;
}

/** A reflect, check-in or exit step with nothing to press: the acknowledge-only reflection. */
export function reflectionInteractionProblem(step: Pick<Step, "kind" | "stage" | "choices">): string | null {
  if (step.kind !== "reflect" && step.kind !== "checkin" && step.kind !== "exit") return null;
  if ((step.choices?.length ?? 0) >= 2) return null;
  return `a ${step.kind} step with no choices has no interaction; an unscored reflection needs explicit choices`;
}
