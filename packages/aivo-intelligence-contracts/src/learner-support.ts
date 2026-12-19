/**
 * Learner support profile and the contracts built on it (contracts 1.8.0,
 * additive; special-needs fix Phase 0, decisions D1, D3, D7, D14, D15, D16).
 *
 * One rule governs everything here (D1): how a learner communicates, reaches
 * the screen, senses, regulates and manages energy decides PRESENTATION only.
 * Academic demand comes from the learner's per-subject placement, an early
 * learning stage a person assessed, and explicit adult choices. No access
 * method, communication mode, sensory need, health flag, content exclusion or
 * reported category may lower an academic target, remove a subject or tutor,
 * cap choices or reading, or slow mastery.
 *
 * The functions below are that rule in executable form. They are pure and
 * never throw, and `learner-support.test.ts` proves the invariant by changing
 * every non-academic section of a profile and checking that nothing academic
 * moves. Python mirrors them from `learner-support.parity.json`.
 *
 * This file is part of the zero-dependency index entry: plain types, `as
 * const` vocabularies and pure functions. Runtime validation is in `./schema`.
 */

import type { LearnerSafetyCategory } from "./learner-safety.js";

/* ------------------------------ Versions ------------------------------- */

/** `LearnerSupportProfile.version`. Bumped only when the profile shape changes. */
export const LEARNER_SUPPORT_PROFILE_VERSION = 1 as const;

/** Version of the presentation and academic-target rules in this file. */
export const LEARNER_SUPPORT_RULES_VERSION = "learner-support-rules/1" as const;

/* ---------------------------- Communication ---------------------------- */

/**
 * How a learner expresses themselves. A mode is never a level: an AAC user,
 * a signer and a child who types can each work at any grade.
 */
export const COMMUNICATION_MODES = [
  "speech",
  "speech_limited",
  "aac_symbols",
  "aac_text",
  "sign",
  "tactile",
  "typing",
  "gesture",
  "pre_intentional",
] as const;
export type CommunicationMode = (typeof COMMUNICATION_MODES)[number];

/**
 * How a learner takes in language. This drives presentation (visual
 * supports, a printed alternative to audio) and never the reading load:
 * simplified language is an explicit adult choice, recorded as the
 * `simplified_language` support token.
 */
export const RECEPTIVE_LEVELS = [
  "age_typical",
  "needs_visual_support",
  "needs_simplified_language",
  "unknown",
] as const;
export type ReceptiveLevel = (typeof RECEPTIVE_LEVELS)[number];

export interface LearnerAacSystem {
  /** The system or app the learner uses, as the adult named it. */
  system: string | null;
  /** The symbol set on the learner's board (D2). */
  symbolSet: string | null;
  /** Cells on the learner's main page. */
  gridSize: number | null;
  /** Reference to the learner's vocabulary (family-svc AAC vocabulary). */
  vocabularyRef: string | null;
}

export interface LearnerCommunicationSupport {
  /** Every mode the learner uses. */
  expressive: CommunicationMode[];
  /** The mode the learner uses most. */
  primary: CommunicationMode;
  aac: LearnerAacSystem | null;
  /** The sign language the learner uses (for example "ASL"), or null. */
  signLanguage: string | null;
  receptive: ReceptiveLevel;
  /**
   * The language the learner communicates in (BCP-47 base code). It can
   * differ from the language of instruction: the AAC board follows this one.
   */
  communicationLocale: string | null;
  /** The learner is never required to speak, even when they can. */
  speechOptional: boolean;
  /** Unclear speech is never scored as a wrong answer. */
  speechIntelligibilitySupport: boolean;
  /** Repetitions, blocks and pauses never lower a score. */
  fluencySupport: boolean;
  /** Involuntary words or sounds are never treated as a choice the learner made. */
  vocalTics: boolean;
}

/* ------------------------------- Access -------------------------------- */

/** How a learner operates the device. Never a signal of comprehension. */
export const ACCESS_INPUTS = [
  "touch",
  "mouse",
  "keyboard",
  "switch_1",
  "switch_2",
  "eye_gaze",
  "head_pointer",
  "partner_assisted",
] as const;
export type AccessInput = (typeof ACCESS_INPUTS)[number];

export interface LearnerAccessSupport {
  inputs: AccessInput[];
  primary: AccessInput;
  scanDelayMs: number | null;
  dwellMs: number | null;
  minTargetPx: number | null;
  /** Select, then confirm: a stray touch never submits an answer. */
  confirmBeforeSubmit: boolean;
  oneHanded: boolean;
  /** When the access settings are next due for review (ISO date), or null. */
  reviewAt: string | null;
}

/* ------------------------------- Sensory ------------------------------- */

export const VISION_STATUSES = [
  "typical",
  "low_vision",
  "blind",
  "cortical_visual_impairment",
  "unknown",
] as const;
export type VisionStatus = (typeof VISION_STATUSES)[number];

export const HEARING_STATUSES = ["typical", "hard_of_hearing", "deaf", "unknown"] as const;
export type HearingStatus = (typeof HEARING_STATUSES)[number];

export const SENSORY_CHANNELS = ["visual", "auditory", "tactile", "vestibular", "proprioceptive"] as const;
export type SensoryChannel = (typeof SENSORY_CHANNELS)[number];

export const SENSORY_SENSITIVITY_LEVELS = ["typical", "hyper", "hypo", "mixed", "unknown"] as const;
export type SensorySensitivityLevel = (typeof SENSORY_SENSITIVITY_LEVELS)[number];

export interface LearnerSensorySupport {
  vision: VisionStatus;
  hearing: HearingStatus;
  sensitivities: Record<SensoryChannel, SensorySensitivityLevel>;
  /** No flashing or rapid motion, ever (D15 functional flag). */
  photosensitive: boolean;
  /** An adult asked for the low-stimulation lesson mode. */
  lowStimulation: boolean;
  /** The learner uses tactile or haptic output. */
  tactileOutput: boolean;
  /** Saved read-aloud rate (1 is the voice's normal speed), or null for the default. */
  readAloudRate: number | null;
}

/* ------------------------------ Regulation ----------------------------- */

/** What tends to dysregulate the learner. Closed vocabulary. */
export const REGULATION_TRIGGERS = [
  "loud_sound",
  "bright_light",
  "crowded_screen",
  "time_pressure",
  "unexpected_change",
  "errors",
  "waiting",
  "transitions",
  "direct_demands",
] as const;
export type RegulationTrigger = (typeof REGULATION_TRIGGERS)[number];

/** What helps the learner regulate. Closed vocabulary. */
export const REGULATION_SUPPORTS = [
  "movement_break",
  "calm_space",
  "visual_timer",
  "first_then",
  "choice_of_task",
  "music",
  "adult_check_in",
] as const;
export type RegulationSupport = (typeof REGULATION_SUPPORTS)[number];

export const BREAK_PREFERENCES = ["movement", "calm", "choice"] as const;
export type BreakPreference = (typeof BREAK_PREFERENCES)[number];

export const SESSION_MINUTES_SOURCES = ["adult_report", "observed", "default"] as const;
export type SessionMinutesSource = (typeof SESSION_MINUTES_SOURCES)[number];

/**
 * How instructions are phrased. `declarative` suits demand-avoidant learners:
 * the tutor describes and invites instead of telling.
 */
export const DEMAND_STYLES = ["direct", "declarative"] as const;
export type DemandStyle = (typeof DEMAND_STYLES)[number];

export interface LearnerRegulationSupport {
  triggers: RegulationTrigger[];
  supports: RegulationSupport[];
  breakPreference: BreakPreference;
  /**
   * Session length. A `default` value is a platform default, never a
   * measurement, and an adult report always replaces it.
   */
  sessionMinutes: { value: number; source: SessionMinutesSource };
  demandStyle: DemandStyle;
}

/* --------------------------- Energy and health -------------------------- */

export interface LearnerEnergySupport {
  fatigueSensitive: boolean;
  /** A return-to-learn limit after an injury or illness, or null. */
  returnToLearn: { maxMinutes: number; until: string } | null;
}

/**
 * Health and safety: functional flags only (D15). There is no field here for
 * a medication, a diagnosis, a clinician's note or a medical record, and
 * none may be added.
 */
export interface LearnerHealthSafetyFlags {
  /** The school holds the plan. AIVO stores only that one exists. */
  seizurePlanOnFile: boolean;
  /** Ask "Are you OK?" when the learner stops responding, then alert an adult. */
  checkWhenUnresponsive: boolean;
}

/* ---------------------------- Early learning ---------------------------- */

/**
 * The seven-stage early communication scale (D3). The names are provisional
 * and in AIVO's own wording.
 */
export const EARLY_COMMUNICATION_STAGES = [
  "pre_intentional",
  "intentional",
  "unconventional",
  "conventional",
  "concrete_symbols",
  "abstract_symbols",
  "language",
] as const;
export type EarlyCommunicationStage = (typeof EARLY_COMMUNICATION_STAGES)[number];

export const EARLY_LEARNING_SOURCES = ["observational_baseline", "team_report"] as const;
export type EarlyLearningSource = (typeof EARLY_LEARNING_SOURCES)[number];

export interface LearnerEarlyLearning {
  stage: EarlyCommunicationStage;
  assessedAt: string;
  source: EarlyLearningSource;
}

/* ---------------------------- Academic placement ------------------------ */

/**
 * Placement in ONE academic domain. Instructional level sits between what
 * the learner does alone and what they do with support.
 *
 * This is the one definition of the type: `@aivo/pedagogy` re-exports it.
 */
export interface DomainPlacement {
  targetGrade: string;
  /** Band the learner engages best at during instruction. */
  currentInstructionalLevel: string;
  /** Band demonstrated WITHOUT support (independent theta). */
  currentIndependentLevel: string;
  /** Band reached WITH support in the dynamic (teach-prompt-retest) pass. */
  currentSupportedLevel: string;
  /**
   * @deprecated An item-count ramp (0.25 → 1.0 by 8 items), not an
   * uncertainty (review B5). Null on new rows once the writer stops
   * producing it; read the subject's evidence sufficiency instead
   * (@aivo/scoring `assessEvidenceSufficiency`, contract §5.7).
   */
  confidence: number | null;
  evidenceSources: string[];
  lastUpdatedAt: string;
}

/* --------------------------- Content exclusions ------------------------- */

/**
 * Topics a parent or an IEP or 504 team can withhold for one learner (D16).
 * Closed vocabulary owned by the product. An exclusion never lowers academic
 * demand: the planner serves another activity for the same skill.
 */
export const CONTENT_TOPICS = [
  "food_and_eating",
  "body_and_weight",
  "death_and_grief",
  "suicide_and_self_harm",
  "abuse_and_personal_safety",
  "family_structure",
  "romance",
  "violence",
] as const;
export type ContentTopic = (typeof CONTENT_TOPICS)[number];

export const CONTENT_EXCLUSION_SOURCES = ["parent", "iep_team", "504_team"] as const;
export type ContentExclusionSource = (typeof CONTENT_EXCLUSION_SOURCES)[number];

export interface LearnerContentExclusion {
  topic: ContentTopic;
  source: ContentExclusionSource;
}

/* ---------------------------- Reported context -------------------------- */

/**
 * Categories an adult reported. Context only: nothing adapts from them, and
 * they never reach a learner screen or a model prompt. The first fourteen are
 * spelled as `services/iep-svc/src/domain/compliance/packs/federal-baseline.ts`
 * spells the IDEA categories and developmental delay.
 */
export const REPORTED_CATEGORIES = [
  "autism",
  "deaf_blindness",
  "deafness",
  "emotional_disturbance",
  "hearing_impairment",
  "intellectual_disability",
  "multiple_disabilities",
  "orthopedic_impairment",
  "other_health_impairment",
  "specific_learning_disability",
  "speech_or_language_impairment",
  "traumatic_brain_injury",
  "visual_impairment",
  "developmental_delay",
  "adhd",
  "anxiety",
  "epilepsy_or_photosensitivity",
  "gifted_or_twice_exceptional",
] as const;
export type ReportedCategory = (typeof REPORTED_CATEGORIES)[number];

/* ----------------------------- Support tokens --------------------------- */

/**
 * The closed accommodation vocabulary. An IEP or 504 plan's accommodations
 * (D8) and a parent's accommodations for a learner with no school plan (TM9)
 * both arrive as these tokens.
 *
 * The first 23 are the keys of `@aivo/pedagogy` `SUPPORT_CATALOG`, in its
 * order (`dyslexia_font` and `low_stimulation` joined the catalogue with
 * CC2). The rest were added in this round; each is honoured by the task
 * named beside it, and until that task lands the support plan reports the
 * token as unmapped rather than guessing.
 */
export const SUPPORT_TOKENS = [
  "read_aloud",
  "extended_time",
  "captions",
  "audio_description",
  "large_text",
  "high_contrast",
  "reduced_motion",
  "chunking",
  "simplified_language",
  "visual_supports",
  "reduced_choices",
  "breaks",
  "switch_access",
  "aac",
  "keyboard_input",
  "speech_to_text",
  "scribe",
  "alternative_response",
  "calculator",
  "manipulatives",
  "graphic_organizer",
  // Added in the special-needs round.
  "dyslexia_font", // CC2, AG2
  "low_stimulation", // CC2, AG6
  "visual_timer", // AG7
  // B6.7: moved up beside visual_timer so pedagogy's catalogue keys stay a
  // prefix of this list. Order only; the vocabulary is unchanged.
  "first_then", // AG7
  "movement_breaks", // DV5, AG7
  "confirm_before_submit", // AG15
  "speech_optional", // CC13, DV14
  "fluency_support", // CC13, DV15
  "speech_intelligibility_support", // CC13
  "transition_warnings", // AG7
  "visual_schedule", // AG7
  "declarative_language", // CC7, CX3
  "literal_language", // CX3
  "haptic_cues", // AG16
  "cvi_presentation", // AG16
  "screen_reader", // AG11
] as const;
export type SupportToken = (typeof SUPPORT_TOKENS)[number];

/* -------------------------------- Profile ------------------------------- */

export const SUPPORT_PROVENANCE_SECTIONS = [
  "communication",
  "access",
  "sensory",
  "regulation",
  "energy",
  "healthSafety",
  "earlyLearning",
  "academic",
  "contentExclusions",
] as const;
export type SupportProvenanceSection = (typeof SUPPORT_PROVENANCE_SECTIONS)[number];

export interface SupportSectionProvenance {
  /** Where the section came from, for example an evidence bundle or plan id. */
  source: string;
  recordedAt: string;
  recordedByRole: string;
}

/**
 * Where one stored piece of support-profile evidence came from
 * (`learner_support_evidence.source`, DB-03). Each evidence row names one
 * profile section (`SUPPORT_PROVENANCE_SECTIONS`) and one field; rows are
 * appended and never edited, so a later row for the same field is the
 * newer statement.
 */
export const SUPPORT_EVIDENCE_SOURCES = ["intake", "baseline", "care_team", "session", "iep"] as const;
export type SupportEvidenceSource = (typeof SUPPORT_EVIDENCE_SOURCES)[number];

/**
 * The only health fields the profile and its evidence may hold (D15): two
 * yes/no flags. No medication, dose, diagnosis or medical note is stored;
 * the database refuses any other `healthSafety` field.
 */
export const HEALTH_SAFETY_FIELDS = ["seizurePlanOnFile", "checkWhenUnresponsive"] as const;
export type HealthSafetyField = (typeof HEALTH_SAFETY_FIELDS)[number];

/**
 * The multi-axis learner support profile (D1). It replaces the five-level
 * functioning ladder at every runtime decision point. The legacy level
 * column stays readable for old rows only, as a presentation hint.
 */
export interface LearnerSupportProfile {
  version: typeof LEARNER_SUPPORT_PROFILE_VERSION;
  learnerId: string;
  communication: LearnerCommunicationSupport;
  access: LearnerAccessSupport;
  sensory: LearnerSensorySupport;
  regulation: LearnerRegulationSupport;
  energy: LearnerEnergySupport;
  healthSafety: LearnerHealthSafetyFlags;
  /**
   * Set only when a person assessed the learner on the early communication
   * scale. A learner with this set and no placement in a subject is taught
   * from the early learning graph, never from enrolled-grade content.
   */
  earlyLearning: LearnerEarlyLearning | null;
  /**
   * Measured placements, keyed by canonical subject key. A producer writes a
   * placement only for a subject it measured; "not measured" is an absent
   * key, never a placement at the enrolled grade.
   */
  academic: Record<string, DomainPlacement>;
  contentExclusions: LearnerContentExclusion[];
  /** Accommodations a parent recorded for a learner with no school plan (TM9). */
  parentAccommodations: SupportToken[];
  reportedContext: { categories: ReportedCategory[] };
  provenance: Record<SupportProvenanceSection, SupportSectionProvenance>;
}

/* ------------------------------ Presentation ---------------------------- */

/**
 * Response modes a presentation can offer. Identical to `@aivo/pedagogy`
 * `ResponseMode` (the access-plan vocabulary), which is defined from this
 * list. It is not the wider `RESPONSE_MODES` evidence vocabulary in
 * `./vocabulary`.
 */
export const SUPPORT_RESPONSE_MODES = [
  "typing",
  "speech",
  "touch",
  "switch",
  "eye_gaze",
  "aac",
  "partner_assisted",
] as const;
export type SupportResponseMode = (typeof SUPPORT_RESPONSE_MODES)[number];

/**
 * The most options a learner chooses among at once. 6 is no reduction (the
 * widest set an activity presents); 4, 3 and 2 are reductions, set only by an
 * early learning stage or an explicit adult choice.
 */
export const CHOICE_LOADS = [2, 3, 4, 6] as const;
export type ChoiceLoad = (typeof CHOICE_LOADS)[number];

/**
 * How much reading a prompt may ask for, least to most. `grade` means text at
 * the subject's delivery band; the band itself comes from the placement.
 */
export const READING_LOADS = ["none", "symbols", "short", "grade"] as const;
export type ReadingLoad = (typeof READING_LOADS)[number];

export interface LearnerPresentation {
  choiceLoad: ChoiceLoad;
  readingLoad: ReadingLoad;
  /** The learner's primary way to answer first. Every listed mode is accepted. */
  responseModes: SupportResponseMode[];
  speechRequired: boolean;
  pacing: "standard" | "extended";
  stimulation: "standard" | "low";
  cviPresentation: boolean;
  captionsRequired: boolean;
  audioRequired: boolean;
  confirmBeforeSubmit: boolean;
}

/** The keys of {@link LearnerPresentation}. There is no subject, tutor or grade key. */
export const LEARNER_PRESENTATION_KEYS = [
  "choiceLoad",
  "readingLoad",
  "responseModes",
  "speechRequired",
  "pacing",
  "stimulation",
  "cviPresentation",
  "captionsRequired",
  "audioRequired",
  "confirmBeforeSubmit",
] as const satisfies readonly (keyof LearnerPresentation)[];

/**
 * Explicit adult choices that arrive from outside the profile: the
 * accommodations of an activated IEP or 504 plan (D8), or a teacher's or
 * therapist's setting. The profile's own `parentAccommodations` are always
 * read; these are added to them.
 */
export interface AdultPresentationChoices {
  accommodations?: readonly string[];
}

/** Choice load an early communication stage sets (D3: two, then three, then four). */
export const EARLY_STAGE_CHOICE_LOAD: Readonly<Record<EarlyCommunicationStage, ChoiceLoad>> = {
  pre_intentional: 2,
  intentional: 2,
  unconventional: 2,
  conventional: 2,
  concrete_symbols: 3,
  abstract_symbols: 4,
  language: 4,
};

/** Reading load an early communication stage sets (D3: objects, then photos, then symbols). */
export const EARLY_STAGE_READING_LOAD: Readonly<Record<EarlyCommunicationStage, ReadingLoad>> = {
  pre_intentional: "none",
  intentional: "none",
  unconventional: "none",
  conventional: "none",
  concrete_symbols: "symbols",
  abstract_symbols: "symbols",
  language: "short",
};

/** Choice load the `reduced_choices` accommodation sets. */
export const REDUCED_CHOICES_LOAD: ChoiceLoad = 3;

const ACCESS_INPUT_RESPONSE_MODE: Readonly<Record<AccessInput, SupportResponseMode>> = {
  touch: "touch",
  mouse: "touch",
  keyboard: "typing",
  switch_1: "switch",
  switch_2: "switch",
  eye_gaze: "eye_gaze",
  head_pointer: "touch",
  partner_assisted: "partner_assisted",
};

/** A communication mode's response mode, or null when it adds none. */
const COMMUNICATION_RESPONSE_MODE: Readonly<Record<CommunicationMode, SupportResponseMode | null>> = {
  speech: "speech",
  speech_limited: "speech",
  aac_symbols: "aac",
  aac_text: "aac",
  sign: null,
  tactile: "partner_assisted",
  typing: "typing",
  gesture: "touch",
  pre_intentional: "partner_assisted",
};

/** Access inputs that take the learner longer to operate. Time, never difficulty. */
const SLOWER_ACCESS_INPUTS: ReadonlySet<AccessInput> = new Set<AccessInput>([
  "switch_1",
  "switch_2",
  "eye_gaze",
  "head_pointer",
  "partner_assisted",
]);

const COMPOSED_COMMUNICATION_MODES: ReadonlySet<CommunicationMode> = new Set<CommunicationMode>([
  "aac_symbols",
  "aac_text",
]);

function includesToken(tokens: readonly string[] | null | undefined, token: SupportToken): boolean {
  return Array.isArray(tokens) && tokens.includes(token);
}

function adultChose(
  profile: LearnerSupportProfile,
  adult: AdultPresentationChoices | undefined,
  token: SupportToken,
): boolean {
  return includesToken(profile.parentAccommodations, token) || includesToken(adult?.accommodations, token);
}

function earlyStageWithoutPlacement(profile: LearnerSupportProfile, subject: string): EarlyCommunicationStage | null {
  if (profile.academic?.[subject]) return null;
  return profile.earlyLearning?.stage ?? null;
}

function lowerChoiceLoad(a: ChoiceLoad, b: ChoiceLoad): ChoiceLoad {
  return a < b ? a : b;
}

function lowerReadingLoad(a: ReadingLoad, b: ReadingLoad): ReadingLoad {
  return READING_LOADS.indexOf(a) < READING_LOADS.indexOf(b) ? a : b;
}

/**
 * The response modes offered to a learner: their primary access route, then
 * their primary communication mode, then every other mode they use. Typing is
 * offered to any learner who types, AAC is offered at every level, and no
 * mode is ever withheld because of placement.
 */
function responseModesFor(profile: LearnerSupportProfile): SupportResponseMode[] {
  const modes: SupportResponseMode[] = [];
  const add = (mode: SupportResponseMode | null | undefined): void => {
    if (mode && !modes.includes(mode)) modes.push(mode);
  };
  const access = profile.access;
  const communication = profile.communication;
  add(ACCESS_INPUT_RESPONSE_MODE[access.primary]);
  add(COMMUNICATION_RESPONSE_MODE[communication.primary]);
  for (const input of access.inputs ?? []) add(ACCESS_INPUT_RESPONSE_MODE[input]);
  for (const mode of communication.expressive ?? []) add(COMMUNICATION_RESPONSE_MODE[mode]);
  if (communication.aac) add("aac");
  if (modes.length === 0) add("touch");
  add("aac");
  return modes;
}

/**
 * Whether a learner may be required to speak. False whenever speech is
 * optional for them or speech is not their primary mode.
 */
export function speechRequiredFor(profile: Pick<LearnerSupportProfile, "communication">): boolean {
  const communication = profile.communication;
  return communication.speechOptional !== true && communication.primary === "speech";
}

/**
 * How material is presented to this learner in one subject.
 *
 * `choiceLoad` and `readingLoad` are set by three things only: the subject's
 * placement (a placed subject is never reduced by default), the early
 * learning stage when the subject has no placement, and an explicit adult
 * choice (`reduced_choices`, `simplified_language`). Communication, access,
 * sensory, regulation, energy, health flags, content exclusions and reported
 * categories never change either value. Pure; never throws.
 */
export function presentationFor(
  profile: LearnerSupportProfile,
  subject: string,
  adult?: AdultPresentationChoices,
): LearnerPresentation {
  const stage = earlyStageWithoutPlacement(profile, subject);

  let choiceLoad: ChoiceLoad = stage ? EARLY_STAGE_CHOICE_LOAD[stage] : 6;
  if (adultChose(profile, adult, "reduced_choices")) choiceLoad = lowerChoiceLoad(choiceLoad, REDUCED_CHOICES_LOAD);

  let readingLoad: ReadingLoad = stage ? EARLY_STAGE_READING_LOAD[stage] : "grade";
  if (adultChose(profile, adult, "simplified_language")) readingLoad = lowerReadingLoad(readingLoad, "short");

  const sensory = profile.sensory;
  const access = profile.access;
  const communication = profile.communication;
  const energy = profile.energy;

  const sensitive = (channel: SensoryChannel): boolean => {
    const level = sensory.sensitivities?.[channel];
    return level === "hyper" || level === "mixed";
  };
  const lowStimulation =
    sensory.lowStimulation === true ||
    sensory.photosensitive === true ||
    sensory.vision === "cortical_visual_impairment" ||
    sensitive("visual") ||
    sensitive("auditory") ||
    adultChose(profile, adult, "low_stimulation");

  const extendedPacing =
    SLOWER_ACCESS_INPUTS.has(access.primary) ||
    COMPOSED_COMMUNICATION_MODES.has(communication.primary) ||
    energy.fatigueSensitive === true ||
    energy.returnToLearn != null ||
    adultChose(profile, adult, "extended_time");

  const captionsRequired =
    sensory.hearing === "hard_of_hearing" ||
    sensory.hearing === "deaf" ||
    communication.primary === "sign" ||
    communication.signLanguage != null ||
    adultChose(profile, adult, "captions");

  const audioRequired =
    sensory.hearing !== "deaf" &&
    (sensory.vision === "blind" ||
      readingLoad === "none" ||
      readingLoad === "symbols" ||
      adultChose(profile, adult, "read_aloud"));

  return {
    choiceLoad,
    readingLoad,
    responseModes: responseModesFor(profile),
    speechRequired: speechRequiredFor(profile),
    pacing: extendedPacing ? "extended" : "standard",
    stimulation: lowStimulation ? "low" : "standard",
    cviPresentation:
      sensory.vision === "cortical_visual_impairment" || adultChose(profile, adult, "cvi_presentation"),
    captionsRequired,
    audioRequired,
    confirmBeforeSubmit: access.confirmBeforeSubmit === true || adultChose(profile, adult, "confirm_before_submit"),
  };
}

/* ----------------------------- Academic target -------------------------- */

/**
 * What the learner is taught toward in one subject. It reads the subject's
 * placement and the early learning stage, and nothing else.
 */
export type AcademicTarget =
  | {
      kind: "grade_level";
      subject: string;
      targetGrade: string;
      instructionalLevel: string;
      independentLevel: string;
      supportedLevel: string;
    }
  | { kind: "early_learning"; subject: string; stage: EarlyCommunicationStage }
  | { kind: "not_placed"; subject: string };

/**
 * The academic target for one subject:
 *   - a measured placement always wins, so a recorded early stage can never
 *     pull a subject the learner was measured in off its grade-level path;
 *   - otherwise an assessed early learning stage sends the subject to the
 *     early learning graph;
 *   - otherwise the subject is not placed yet, which is an honest state and
 *     never "enrolled grade, not measured".
 * Pure; never throws.
 */
export function academicTargetFor(profile: LearnerSupportProfile, subject: string): AcademicTarget {
  const placement = profile.academic?.[subject];
  if (placement) {
    return {
      kind: "grade_level",
      subject,
      targetGrade: placement.targetGrade,
      instructionalLevel: placement.currentInstructionalLevel,
      independentLevel: placement.currentIndependentLevel,
      supportedLevel: placement.currentSupportedLevel,
    };
  }
  const stage = profile.earlyLearning?.stage;
  if (stage) return { kind: "early_learning", subject, stage };
  return { kind: "not_placed", subject };
}

/**
 * The subjects and tutors a learner keeps. The answer is always every one
 * they are entitled to: the support profile has no power to remove a subject
 * or a tutor (D1). The function exists so that rule has one call site that
 * tests, auditors and the Python mirror can pin.
 */
export function subjectsAndTutorsFor(
  _profile: LearnerSupportProfile,
  entitled: { subjects: readonly string[]; tutors: readonly string[] },
): { subjects: string[]; tutors: string[] } {
  return { subjects: [...entitled.subjects], tutors: [...entitled.tutors] };
}

/* --------------------------- Generation wire block ---------------------- */

/**
 * Age bands for generation framing. The boundary at 8 matters: a learner
 * aged 8 or over never gets preschool characters or framing unless their
 * family chooses it.
 */
export const SUPPORT_AGE_BANDS = ["3_7", "8_10", "11_13", "14_17", "18_21"] as const;
export type SupportAgeBand = (typeof SUPPORT_AGE_BANDS)[number];

/** The age band for an age in whole years, or null when the age is unknown. */
export function supportAgeBandFor(ageYears: number | null | undefined): SupportAgeBand | null {
  if (typeof ageYears !== "number" || !Number.isFinite(ageYears) || ageYears < 0) return null;
  if (ageYears < 8) return "3_7";
  if (ageYears <= 10) return "8_10";
  if (ageYears <= 13) return "11_13";
  if (ageYears <= 17) return "14_17";
  return "18_21";
}

/**
 * The block ai-svc receives as `support_context` on a generation request,
 * beside the existing `access_plan`. Snake case, closed codes only.
 *
 * It carries no diagnosis, reported category, health flag, name, IEP text or
 * raw id. `photosensitive` is the one safety field: the generator and the
 * media check need it to hold back flashing content.
 */
export interface SupportContextWire {
  communication_modes: CommunicationMode[];
  access_inputs: AccessInput[];
  reading_load: ReadingLoad;
  choice_load: ChoiceLoad;
  low_stimulation: boolean;
  photosensitive: boolean;
  cvi_presentation: boolean;
  sensory_sensitivities: Record<SensoryChannel, SensorySensitivityLevel>;
  regulation_triggers: RegulationTrigger[];
  demand_style: DemandStyle;
  speech_optional: boolean;
  fluency_support: boolean;
  vocal_tics: boolean;
  /** Topic codes only. */
  content_exclusions: ContentTopic[];
  age_band: SupportAgeBand | null;
  early_learning_stage: EarlyCommunicationStage | null;
}

/** The keys of {@link SupportContextWire}, in wire order. Nothing else may be sent. */
export const SUPPORT_CONTEXT_KEYS = [
  "communication_modes",
  "access_inputs",
  "reading_load",
  "choice_load",
  "low_stimulation",
  "photosensitive",
  "cvi_presentation",
  "sensory_sensitivities",
  "regulation_triggers",
  "demand_style",
  "speech_optional",
  "fluency_support",
  "vocal_tics",
  "content_exclusions",
  "age_band",
  "early_learning_stage",
] as const satisfies readonly (keyof SupportContextWire)[];

/**
 * Build `support_context` for one subject. `speech_optional` is true whenever
 * the learner must not be required to speak, which includes every learner
 * whose primary mode is not speech. Pure; never throws.
 */
export function supportContextFor(
  profile: LearnerSupportProfile,
  subject: string,
  context: { ageBand: SupportAgeBand | null; adult?: AdultPresentationChoices },
): SupportContextWire {
  const presentation = presentationFor(profile, subject, context.adult);
  const sensitivities = {} as Record<SensoryChannel, SensorySensitivityLevel>;
  for (const channel of SENSORY_CHANNELS) {
    sensitivities[channel] = profile.sensory.sensitivities?.[channel] ?? "unknown";
  }
  const topics: ContentTopic[] = [];
  for (const exclusion of profile.contentExclusions ?? []) {
    if (!topics.includes(exclusion.topic)) topics.push(exclusion.topic);
  }
  const target = academicTargetFor(profile, subject);
  return {
    communication_modes: [...profile.communication.expressive],
    access_inputs: [...profile.access.inputs],
    reading_load: presentation.readingLoad,
    choice_load: presentation.choiceLoad,
    low_stimulation: presentation.stimulation === "low",
    photosensitive: profile.sensory.photosensitive === true,
    cvi_presentation: presentation.cviPresentation,
    sensory_sensitivities: sensitivities,
    regulation_triggers: [...profile.regulation.triggers],
    demand_style: profile.regulation.demandStyle,
    speech_optional: !presentation.speechRequired,
    fluency_support: profile.communication.fluencySupport === true,
    vocal_tics: profile.communication.vocalTics === true,
    content_exclusions: topics,
    age_band: context.ageBand,
    early_learning_stage: target.kind === "early_learning" ? target.stage : null,
  };
}

/* ------------------------------ Trial records --------------------------- */

/** The prompt hierarchy, least support first. */
export const PROMPT_LEVELS = [
  "independent",
  "gestural",
  "verbal",
  "visual",
  "model",
  "partial_physical",
  "full_physical",
] as const;
export type PromptLevel = (typeof PROMPT_LEVELS)[number];

export const TRIAL_RESPONSES = [
  "correct",
  "incorrect",
  "no_response",
  "approximation",
  "engaged",
  "refused",
] as const;
export type TrialResponse = (typeof TRIAL_RESPONSES)[number];

export const TRIAL_SETTINGS = ["school", "home", "clinic", "community", "virtual"] as const;
export type TrialSetting = (typeof TRIAL_SETTINGS)[number];

export const TRIAL_SOURCES = ["learner_response", "adult_observation"] as const;
export type TrialSource = (typeof TRIAL_SOURCES)[number];

/**
 * One trial. Evidence from an adult observation, or with any prompt above
 * `independent`, is observational or prompt-level evidence: it is labelled
 * as such and is never counted or shown as accuracy.
 */
export interface TrialRecord {
  learnerId: string;
  sessionId: string;
  activityId: string | null;
  goalId: string | null;
  objectiveId: string | null;
  skillId: string | null;
  taskAnalysisStepId: string | null;
  trialIndex: number;
  promptLevel: PromptLevel;
  response: TrialResponse;
  latencyMs: number | null;
  setting: TrialSetting;
  source: TrialSource;
  recordedBy: { role: string; userId: string };
  recordedAt: string;
}

/** How a trial may be counted. Only `accuracy` evidence feeds an accuracy figure. */
export type TrialEvidenceKind = "accuracy" | "prompt_level" | "observational";

/**
 * The evidence kind of a trial: an adult observation is observational, a
 * learner response given with any prompt is prompt-level, and only an
 * unprompted learner response is accuracy evidence.
 */
export function trialEvidenceKind(trial: Pick<TrialRecord, "source" | "promptLevel">): TrialEvidenceKind {
  if (trial.source === "adult_observation") return "observational";
  return trial.promptLevel === "independent" ? "accuracy" : "prompt_level";
}

/* ------------------------------- Adult alerts --------------------------- */

export const ADULT_ALERT_REASONS = [
  "get_my_adult",
  "need_help",
  "pin_help",
  "break",
  "too_hard",
  "too_loud",
  "i_feel_bad",
  "quiet",
  "distress_detected",
  "unresponsive",
  "feel_sick",
  "safety_concern",
] as const;
export type AdultAlertReason = (typeof ADULT_ALERT_REASONS)[number];

export const ADULT_ALERT_URGENCIES = ["immediate", "soon", "info"] as const;
export type AdultAlertUrgency = (typeof ADULT_ALERT_URGENCIES)[number];

export const ADULT_ALERT_CONTEXTS = ["school_session", "home", "unknown"] as const;
export type AdultAlertContext = (typeof ADULT_ALERT_CONTEXTS)[number];

export const ADULT_ALERT_RECIPIENT_ROLES = [
  "supervising_teacher",
  "case_manager",
  "parent",
  "co_learning_adult",
  "school_contact",
  "designated_reporter",
  "counselor",
  "school_nurse",
  "safety_moderator",
] as const;
export type AdultAlertRecipientRole = (typeof ADULT_ALERT_RECIPIENT_ROLES)[number];

export const ADULT_ALERT_DELIVERY_STATUSES = ["sent", "queued", "failed"] as const;
export type AdultAlertDeliveryStatus = (typeof ADULT_ALERT_DELIVERY_STATUSES)[number];

/**
 * An alert raised for a learner. Recipients are resolved on the server only
 * (D7, D14): a client sends a reason and never names who is told.
 *
 * `safetyCategory` is set when, and only when, the reason is
 * `safety_concern`. A safety alert carries that category and never the
 * child's words; the designated reporter reads the excerpt inside AIVO.
 */
export interface AdultAlert {
  learnerId: string;
  reason: AdultAlertReason;
  urgency: AdultAlertUrgency;
  context: AdultAlertContext;
  safetyCategory: LearnerSafetyCategory | null;
  deliveredTo: Array<{ role: AdultAlertRecipientRole; status: AdultAlertDeliveryStatus }>;
}

/**
 * Default urgency by reason (D7). "Too loud", "break" and "quiet" rank below
 * "Get my adult". The server may raise an urgency; it never lowers one.
 * `need_help` (the learner's help button) and `pin_help` (a learner locked
 * out at the sign-in PIN) are the two reasons the learner surface sent
 * before this contract existed.
 */
export const ADULT_ALERT_DEFAULT_URGENCY: Readonly<Record<AdultAlertReason, AdultAlertUrgency>> = {
  get_my_adult: "immediate",
  need_help: "soon",
  pin_help: "immediate",
  break: "soon",
  too_hard: "soon",
  too_loud: "soon",
  i_feel_bad: "soon",
  quiet: "soon",
  distress_detected: "immediate",
  unresponsive: "immediate",
  feel_sick: "immediate",
  safety_concern: "immediate",
};

/**
 * Roles that never receive an abuse disclosure by default (D14): the person
 * the child named may be a family member.
 */
export const ABUSE_DISCLOSURE_EXCLUDED_ROLES = ["parent", "co_learning_adult"] as const satisfies readonly AdultAlertRecipientRole[];

/** Issues with an alert's routing, empty when it follows D7 and D14. Pure. */
export function adultAlertIssues(alert: AdultAlert): string[] {
  const issues: string[] = [];
  if (alert.reason === "safety_concern" && alert.safetyCategory == null) issues.push("safety_concern_without_category");
  if (alert.reason !== "safety_concern" && alert.safetyCategory != null) issues.push("category_without_safety_concern");
  if (alert.safetyCategory === "abuse_disclosure") {
    for (const recipient of alert.deliveredTo) {
      if ((ABUSE_DISCLOSURE_EXCLUDED_ROLES as readonly string[]).includes(recipient.role)) {
        issues.push(`abuse_disclosure_sent_to_${recipient.role}`);
      }
    }
  }
  return issues;
}
