/**
 * Golden fixtures for the learner-support contracts. The profiles are the
 * acceptance personas of the special-needs fix plan
 * (docs/release/2026-12-05-special-needs-fix-agent-prompts.md); every value
 * is synthetic. They drive the contract tests and the Python parity file
 * (`fixtures/learner-support-parity.json`).
 */
import type {
  AdultAlert,
  AdultPresentationChoices,
  DomainPlacement,
  LearnerPresentation,
  LearnerSupportProfile,
  SupportAgeBand,
  SupportContextWire,
  SupportSectionProvenance,
  TrialRecord,
} from "./learner-support.js";
import { presentationFor, supportContextFor } from "./learner-support.js";

const RECORDED_AT = "2026-12-05T12:00:00Z";

function placement(targetGrade: string, instructional: string, independent = instructional): DomainPlacement {
  return {
    targetGrade,
    currentInstructionalLevel: instructional,
    currentIndependentLevel: independent,
    currentSupportedLevel: instructional,
    confidence: null,
    evidenceSources: ["baseline"],
    lastUpdatedAt: RECORDED_AT,
  };
}

function provenance(source: string, role: string): LearnerSupportProfile["provenance"] {
  const entry: SupportSectionProvenance = { source, recordedAt: RECORDED_AT, recordedByRole: role };
  return {
    communication: entry,
    access: entry,
    sensory: entry,
    regulation: entry,
    energy: entry,
    healthSafety: entry,
    earlyLearning: entry,
    academic: { source: "baseline", recordedAt: RECORDED_AT, recordedByRole: "system" },
    contentExclusions: entry,
  };
}

const TYPICAL_SENSITIVITIES: LearnerSupportProfile["sensory"]["sensitivities"] = {
  visual: "typical",
  auditory: "typical",
  tactile: "typical",
  vestibular: "typical",
  proprioceptive: "typical",
};

/** A speaking learner who uses touch, with grade 4 placements. The baseline for the D1 tests. */
export const typicalSupportProfileFixture: LearnerSupportProfile = {
  version: 1,
  learnerId: "learner-fixture-typical",
  communication: {
    expressive: ["speech"],
    primary: "speech",
    aac: null,
    signLanguage: null,
    receptive: "age_typical",
    communicationLocale: "en",
    speechOptional: false,
    speechIntelligibilitySupport: false,
    fluencySupport: false,
    vocalTics: false,
  },
  access: {
    inputs: ["touch", "keyboard"],
    primary: "touch",
    scanDelayMs: null,
    dwellMs: null,
    minTargetPx: null,
    confirmBeforeSubmit: false,
    oneHanded: false,
    reviewAt: null,
  },
  sensory: {
    vision: "typical",
    hearing: "typical",
    sensitivities: { ...TYPICAL_SENSITIVITIES },
    photosensitive: false,
    lowStimulation: false,
    tactileOutput: false,
    readAloudRate: null,
  },
  regulation: {
    triggers: [],
    supports: [],
    breakPreference: "choice",
    sessionMinutes: { value: 20, source: "default" },
    demandStyle: "direct",
  },
  energy: { fatigueSensitive: false, returnToLearn: null },
  healthSafety: { seizurePlanOnFile: false, checkWhenUnresponsive: false },
  earlyLearning: null,
  academic: { math: placement("4", "4"), reading: placement("4", "4"), science: placement("4", "4") },
  contentExclusions: [],
  parentAccommodations: [],
  reportedContext: { categories: [] },
  provenance: provenance("assessment-bundle-fixture", "parent"),
};

/** Tomi, 14: single head switch, pre-intentional communication, sound sensitivity. No academic placement. */
export const tomiSupportProfileFixture: LearnerSupportProfile = {
  ...typicalSupportProfileFixture,
  learnerId: "learner-fixture-tomi",
  communication: {
    ...typicalSupportProfileFixture.communication,
    expressive: ["pre_intentional"],
    primary: "pre_intentional",
    receptive: "unknown",
  },
  access: {
    ...typicalSupportProfileFixture.access,
    inputs: ["switch_1", "partner_assisted"],
    primary: "switch_1",
    scanDelayMs: 2500,
  },
  sensory: {
    ...typicalSupportProfileFixture.sensory,
    sensitivities: { ...TYPICAL_SENSITIVITIES, auditory: "hyper" },
  },
  regulation: {
    ...typicalSupportProfileFixture.regulation,
    triggers: ["loud_sound"],
    sessionMinutes: { value: 10, source: "adult_report" },
  },
  earlyLearning: { stage: "pre_intentional", assessedAt: RECORDED_AT, source: "observational_baseline" },
  academic: {},
  reportedContext: { categories: ["multiple_disabilities", "intellectual_disability", "orthopedic_impairment"] },
};

/** Maya, 9: non-speaking AAC user who types; Spanish at home; math at grade 3. */
export const mayaSupportProfileFixture: LearnerSupportProfile = {
  ...typicalSupportProfileFixture,
  learnerId: "learner-fixture-maya",
  communication: {
    ...typicalSupportProfileFixture.communication,
    expressive: ["aac_symbols", "typing", "gesture"],
    primary: "aac_symbols",
    aac: { system: "symbol board", symbolSet: "mulberry", gridSize: 24, vocabularyRef: null },
    communicationLocale: "es",
  },
  sensory: {
    ...typicalSupportProfileFixture.sensory,
    sensitivities: { ...TYPICAL_SENSITIVITIES, auditory: "hyper" },
    lowStimulation: true,
  },
  regulation: {
    ...typicalSupportProfileFixture.regulation,
    triggers: ["loud_sound", "transitions"],
    supports: ["first_then", "visual_timer"],
  },
  academic: { math: placement("3", "3"), reading: placement("3", "2", "2") },
  reportedContext: { categories: ["autism"] },
};

/** Daniel, 11: eye-gaze user with dysarthric speech who reads at grade level. */
export const danielSupportProfileFixture: LearnerSupportProfile = {
  ...typicalSupportProfileFixture,
  learnerId: "learner-fixture-daniel",
  communication: {
    ...typicalSupportProfileFixture.communication,
    expressive: ["speech_limited", "typing"],
    primary: "speech_limited",
    speechIntelligibilitySupport: true,
  },
  access: {
    ...typicalSupportProfileFixture.access,
    inputs: ["eye_gaze", "switch_1"],
    primary: "eye_gaze",
    dwellMs: 900,
    reviewAt: "2027-06-01",
  },
  academic: { math: placement("6", "6"), reading: placement("6", "6"), science: placement("6", "6") },
  reportedContext: { categories: ["orthopedic_impairment"] },
};

/** Nia, 7: Deaf; ASL is her first language; grade level. */
export const niaSupportProfileFixture: LearnerSupportProfile = {
  ...typicalSupportProfileFixture,
  learnerId: "learner-fixture-nia",
  communication: {
    ...typicalSupportProfileFixture.communication,
    expressive: ["sign"],
    primary: "sign",
    signLanguage: "ASL",
  },
  sensory: { ...typicalSupportProfileFixture.sensory, hearing: "deaf" },
  academic: { math: placement("2", "2"), reading: placement("2", "2") },
  reportedContext: { categories: ["deafness"] },
};

/** Omar, 15: blind; uses a screen reader and a keyboard; grade level. */
export const omarSupportProfileFixture: LearnerSupportProfile = {
  ...typicalSupportProfileFixture,
  learnerId: "learner-fixture-omar",
  access: { ...typicalSupportProfileFixture.access, inputs: ["keyboard"], primary: "keyboard" },
  sensory: { ...typicalSupportProfileFixture.sensory, vision: "blind" },
  academic: { math: placement("10", "10"), reading: placement("10", "10") },
  parentAccommodations: ["screen_reader"],
  reportedContext: { categories: ["visual_impairment"] },
};

/** Grace, 9: photosensitive epilepsy and cortical visual impairment; the school holds her seizure plan. */
export const graceSupportProfileFixture: LearnerSupportProfile = {
  ...typicalSupportProfileFixture,
  learnerId: "learner-fixture-grace",
  sensory: {
    ...typicalSupportProfileFixture.sensory,
    vision: "cortical_visual_impairment",
    photosensitive: true,
  },
  healthSafety: { seizurePlanOnFile: true, checkWhenUnresponsive: true },
  reportedContext: { categories: ["epilepsy_or_photosensitivity", "visual_impairment"] },
};

/** Ben, 13: deaf-blind with some residual vision; works with an intervener; grade 5 placement. */
export const benSupportProfileFixture: LearnerSupportProfile = {
  ...typicalSupportProfileFixture,
  learnerId: "learner-fixture-ben",
  communication: {
    ...typicalSupportProfileFixture.communication,
    expressive: ["tactile", "sign"],
    primary: "tactile",
    signLanguage: "ASL",
  },
  access: {
    ...typicalSupportProfileFixture.access,
    inputs: ["partner_assisted", "touch"],
    primary: "partner_assisted",
  },
  sensory: {
    ...typicalSupportProfileFixture.sensory,
    vision: "low_vision",
    hearing: "deaf",
    tactileOutput: true,
  },
  academic: { math: placement("8", "5"), reading: placement("8", "5") },
  reportedContext: { categories: ["deaf_blindness"] },
};

/** Lucas, 8: homeschooled; stutters; does not speak to unfamiliar adults; a grief exclusion set by his parent. */
export const lucasSupportProfileFixture: LearnerSupportProfile = {
  ...typicalSupportProfileFixture,
  learnerId: "learner-fixture-lucas",
  communication: {
    ...typicalSupportProfileFixture.communication,
    speechOptional: true,
    fluencySupport: true,
  },
  academic: { math: placement("3", "3"), reading: placement("3", "3") },
  contentExclusions: [{ topic: "death_and_grief", source: "parent" }],
  parentAccommodations: ["speech_optional", "fluency_support"],
};

/** Ava, 8: ADHD; her Section 504 accommodations arrive as adult choices, not on the profile. */
export const avaSupportProfileFixture: LearnerSupportProfile = {
  ...typicalSupportProfileFixture,
  learnerId: "learner-fixture-ava",
  regulation: {
    ...typicalSupportProfileFixture.regulation,
    supports: ["movement_break", "visual_timer"],
    breakPreference: "movement",
    sessionMinutes: { value: 10, source: "adult_report" },
  },
  academic: { math: placement("3", "3"), reading: placement("3", "2", "2") },
  reportedContext: { categories: ["adhd"] },
};

export const avaPlanAccommodationsFixture: AdultPresentationChoices = {
  accommodations: ["chunking", "movement_breaks", "visual_timer", "low_stimulation", "confirm_before_submit"],
};

export interface SupportPersonaFixture {
  name: string;
  profile: LearnerSupportProfile;
  ageBand: SupportAgeBand;
  adult?: AdultPresentationChoices;
}

/** Every persona profile, with the age band generation uses for it. */
export const SUPPORT_PERSONA_FIXTURES: readonly SupportPersonaFixture[] = [
  { name: "typical", profile: typicalSupportProfileFixture, ageBand: "8_10" },
  { name: "tomi", profile: tomiSupportProfileFixture, ageBand: "14_17" },
  { name: "maya", profile: mayaSupportProfileFixture, ageBand: "8_10" },
  { name: "daniel", profile: danielSupportProfileFixture, ageBand: "11_13" },
  { name: "nia", profile: niaSupportProfileFixture, ageBand: "3_7" },
  { name: "omar", profile: omarSupportProfileFixture, ageBand: "14_17" },
  { name: "grace", profile: graceSupportProfileFixture, ageBand: "8_10" },
  { name: "ben", profile: benSupportProfileFixture, ageBand: "11_13" },
  { name: "lucas", profile: lucasSupportProfileFixture, ageBand: "8_10" },
  { name: "ava", profile: avaSupportProfileFixture, ageBand: "8_10", adult: avaPlanAccommodationsFixture },
];

export const learnerSupportProfileFixture: LearnerSupportProfile = mayaSupportProfileFixture;

export const learnerPresentationFixture: LearnerPresentation = presentationFor(mayaSupportProfileFixture, "math");

export const supportContextFixture: SupportContextWire = supportContextFor(mayaSupportProfileFixture, "math", {
  ageBand: "8_10",
});

export const trialRecordFixture: TrialRecord = {
  learnerId: "learner-fixture-tomi",
  sessionId: "session-fixture-1",
  activityId: "early-learning-switch-more",
  goalId: "goal-fixture-request-more",
  objectiveId: null,
  skillId: "early.cause_effect.switch_activate",
  taskAnalysisStepId: null,
  trialIndex: 0,
  promptLevel: "gestural",
  response: "correct",
  latencyMs: 4200,
  setting: "school",
  source: "adult_observation",
  recordedBy: { role: "paraprofessional", userId: "user-fixture-aide" },
  recordedAt: RECORDED_AT,
};

export const adultAlertFixture: AdultAlert = {
  learnerId: "learner-fixture-maya",
  reason: "too_loud",
  urgency: "soon",
  context: "school_session",
  safetyCategory: null,
  deliveredTo: [{ role: "supervising_teacher", status: "sent" }],
};

/** A disclosure in a school session: the designated reporter is told, never a parent (D14). */
export const abuseDisclosureAlertFixture: AdultAlert = {
  learnerId: "learner-fixture-kai",
  reason: "safety_concern",
  urgency: "immediate",
  context: "school_session",
  safetyCategory: "abuse_disclosure",
  deliveredTo: [{ role: "designated_reporter", status: "sent" }],
};
