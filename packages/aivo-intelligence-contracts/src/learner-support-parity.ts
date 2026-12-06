/**
 * The Python parity file for the learner-support rules
 * (`fixtures/learner-support-parity.json`). Python services mirror
 * `presentationFor`, `academicTargetFor`, `subjectsAndTutorsFor` and
 * `supportContextFor` and pin their copy to this file, the same way
 * `packages/lesson-shell/fixtures/generated-activity-contract.json` is used.
 *
 * `scripts/generate-learner-support-parity.mjs` writes the file from this
 * builder and `learner-support-parity.test.ts` fails when the two differ.
 */
import { LEARNER_SAFETY_CATEGORIES } from "./learner-safety.js";
import {
  SUPPORT_PERSONA_FIXTURES,
  typicalSupportProfileFixture,
  tomiSupportProfileFixture,
} from "./learner-support-fixtures.js";
import {
  ABUSE_DISCLOSURE_EXCLUDED_ROLES,
  ACCESS_INPUTS,
  ADULT_ALERT_CONTEXTS,
  ADULT_ALERT_DEFAULT_URGENCY,
  ADULT_ALERT_DELIVERY_STATUSES,
  ADULT_ALERT_REASONS,
  ADULT_ALERT_RECIPIENT_ROLES,
  ADULT_ALERT_URGENCIES,
  BREAK_PREFERENCES,
  CHOICE_LOADS,
  COMMUNICATION_MODES,
  CONTENT_EXCLUSION_SOURCES,
  CONTENT_TOPICS,
  DEMAND_STYLES,
  EARLY_COMMUNICATION_STAGES,
  EARLY_LEARNING_SOURCES,
  EARLY_STAGE_CHOICE_LOAD,
  EARLY_STAGE_READING_LOAD,
  HEARING_STATUSES,
  LEARNER_SUPPORT_RULES_VERSION,
  PROMPT_LEVELS,
  READING_LOADS,
  RECEPTIVE_LEVELS,
  REDUCED_CHOICES_LOAD,
  REGULATION_SUPPORTS,
  REGULATION_TRIGGERS,
  REPORTED_CATEGORIES,
  SENSORY_CHANNELS,
  SENSORY_SENSITIVITY_LEVELS,
  SESSION_MINUTES_SOURCES,
  SUPPORT_AGE_BANDS,
  SUPPORT_CONTEXT_KEYS,
  SUPPORT_RESPONSE_MODES,
  SUPPORT_TOKENS,
  TRIAL_RESPONSES,
  TRIAL_SETTINGS,
  TRIAL_SOURCES,
  VISION_STATUSES,
  academicTargetFor,
  presentationFor,
  subjectsAndTutorsFor,
  supportContextFor,
  type AcademicTarget,
  type AdultPresentationChoices,
  type LearnerPresentation,
  type LearnerSupportProfile,
  type SupportAgeBand,
  type SupportContextWire,
} from "./learner-support.js";
import { CONTRACT_VERSION } from "./version.js";

export interface LearnerSupportParityCase {
  name: string;
  /** Key into `profiles`. */
  profile: string;
  subject: string;
  ageBand: SupportAgeBand | null;
  adultAccommodations: string[];
  expected: {
    presentation: LearnerPresentation;
    academicTarget: AcademicTarget;
    supportContext: SupportContextWire;
    subjectsAndTutors: { subjects: string[]; tutors: string[] };
  };
}

export const LEARNER_SUPPORT_PARITY_SUBJECTS = ["math", "reading", "life_skills"] as const;

export const LEARNER_SUPPORT_PARITY_ENTITLED = {
  subjects: ["math", "reading", "science", "social_studies", "coding"],
  tutors: ["nova", "sage", "spark", "echo", "harmony", "compass"],
} as const;

interface ParityProfile {
  name: string;
  profile: LearnerSupportProfile;
  ageBand: SupportAgeBand | null;
  adult?: AdultPresentationChoices;
}

function parityProfiles(): ParityProfile[] {
  const typical = typicalSupportProfileFixture;
  const variants: ParityProfile[] = [
    {
      name: "typical_eye_gaze_only",
      ageBand: "8_10",
      profile: { ...typical, access: { ...typical.access, inputs: ["eye_gaze"], primary: "eye_gaze" } },
    },
    {
      name: "typical_switch_only",
      ageBand: "8_10",
      profile: { ...typical, access: { ...typical.access, inputs: ["switch_1"], primary: "switch_1" } },
    },
    {
      name: "typical_sign_and_aac_device",
      ageBand: "8_10",
      profile: {
        ...typical,
        communication: {
          ...typical.communication,
          expressive: ["sign", "aac_text"],
          primary: "sign",
          signLanguage: "ASL",
          aac: { system: "text device", symbolSet: null, gridSize: null, vocabularyRef: null },
        },
      },
    },
    {
      name: "typical_parent_reduced_choices_simplified_language",
      ageBand: "8_10",
      profile: { ...typical, parentAccommodations: ["reduced_choices", "simplified_language"] },
    },
    {
      name: "typical_plan_reduced_choices",
      ageBand: "8_10",
      profile: typical,
      adult: { accommodations: ["reduced_choices", "read_aloud", "extended_time"] },
    },
    {
      name: "typical_all_exclusions_all_categories",
      ageBand: null,
      profile: {
        ...typical,
        contentExclusions: CONTENT_TOPICS.map((topic) => ({ topic, source: "iep_team" as const })),
        reportedContext: { categories: [...REPORTED_CATEGORIES] },
      },
    },
    ...EARLY_COMMUNICATION_STAGES.map((stage): ParityProfile => ({
      name: `early_stage_${stage}`,
      ageBand: "14_17",
      profile: {
        ...tomiSupportProfileFixture,
        earlyLearning: { stage, assessedAt: "2026-12-05T12:00:00Z", source: "observational_baseline" },
      },
    })),
  ];
  return [...SUPPORT_PERSONA_FIXTURES.map((p) => ({ ...p })), ...variants];
}

/** The parity document, built from the TypeScript rules. Deterministic. */
export function buildLearnerSupportParity(): {
  contractVersion: string;
  rulesVersion: string;
  note: string;
  vocabularies: Record<string, readonly (string | number)[]>;
  tables: Record<string, unknown>;
  entitled: { subjects: string[]; tutors: string[] };
  profiles: Record<string, LearnerSupportProfile>;
  cases: LearnerSupportParityCase[];
} {
  const profiles: Record<string, LearnerSupportProfile> = {};
  const cases: LearnerSupportParityCase[] = [];
  for (const entry of parityProfiles()) {
    profiles[entry.name] = entry.profile;
    for (const subject of LEARNER_SUPPORT_PARITY_SUBJECTS) {
      cases.push({
        name: `${entry.name}/${subject}`,
        profile: entry.name,
        subject,
        ageBand: entry.ageBand,
        adultAccommodations: [...(entry.adult?.accommodations ?? [])],
        expected: {
          presentation: presentationFor(entry.profile, subject, entry.adult),
          academicTarget: academicTargetFor(entry.profile, subject),
          supportContext: supportContextFor(entry.profile, subject, { ageBand: entry.ageBand, adult: entry.adult }),
          subjectsAndTutors: subjectsAndTutorsFor(entry.profile, LEARNER_SUPPORT_PARITY_ENTITLED),
        },
      });
    }
  }
  return {
    contractVersion: CONTRACT_VERSION,
    rulesVersion: LEARNER_SUPPORT_RULES_VERSION,
    note:
      "Generated from packages/aivo-intelligence-contracts/src/learner-support.ts by scripts/generate-learner-support-parity.mjs. Do not edit by hand. Every profile is synthetic.",
    vocabularies: {
      communicationModes: COMMUNICATION_MODES,
      receptiveLevels: RECEPTIVE_LEVELS,
      accessInputs: ACCESS_INPUTS,
      visionStatuses: VISION_STATUSES,
      hearingStatuses: HEARING_STATUSES,
      sensoryChannels: SENSORY_CHANNELS,
      sensorySensitivityLevels: SENSORY_SENSITIVITY_LEVELS,
      regulationTriggers: REGULATION_TRIGGERS,
      regulationSupports: REGULATION_SUPPORTS,
      breakPreferences: BREAK_PREFERENCES,
      sessionMinutesSources: SESSION_MINUTES_SOURCES,
      demandStyles: DEMAND_STYLES,
      earlyCommunicationStages: EARLY_COMMUNICATION_STAGES,
      earlyLearningSources: EARLY_LEARNING_SOURCES,
      contentTopics: CONTENT_TOPICS,
      contentExclusionSources: CONTENT_EXCLUSION_SOURCES,
      reportedCategories: REPORTED_CATEGORIES,
      supportTokens: SUPPORT_TOKENS,
      supportResponseModes: SUPPORT_RESPONSE_MODES,
      choiceLoads: CHOICE_LOADS,
      readingLoads: READING_LOADS,
      supportAgeBands: SUPPORT_AGE_BANDS,
      supportContextKeys: SUPPORT_CONTEXT_KEYS,
      promptLevels: PROMPT_LEVELS,
      trialResponses: TRIAL_RESPONSES,
      trialSettings: TRIAL_SETTINGS,
      trialSources: TRIAL_SOURCES,
      adultAlertReasons: ADULT_ALERT_REASONS,
      adultAlertUrgencies: ADULT_ALERT_URGENCIES,
      adultAlertContexts: ADULT_ALERT_CONTEXTS,
      adultAlertRecipientRoles: ADULT_ALERT_RECIPIENT_ROLES,
      adultAlertDeliveryStatuses: ADULT_ALERT_DELIVERY_STATUSES,
      learnerSafetyCategories: LEARNER_SAFETY_CATEGORIES,
    },
    tables: {
      earlyStageChoiceLoad: EARLY_STAGE_CHOICE_LOAD,
      earlyStageReadingLoad: EARLY_STAGE_READING_LOAD,
      reducedChoicesLoad: REDUCED_CHOICES_LOAD,
      adultAlertDefaultUrgency: ADULT_ALERT_DEFAULT_URGENCY,
      abuseDisclosureExcludedRoles: ABUSE_DISCLOSURE_EXCLUDED_ROLES,
    },
    entitled: {
      subjects: [...LEARNER_SUPPORT_PARITY_ENTITLED.subjects],
      tutors: [...LEARNER_SUPPORT_PARITY_ENTITLED.tutors],
    },
    profiles,
    cases,
  };
}
