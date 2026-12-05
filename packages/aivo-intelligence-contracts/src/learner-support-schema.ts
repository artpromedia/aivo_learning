/**
 * Zod runtime validation for the learner-support contracts (contracts 1.8.0).
 * Registered in `schema.ts` (`CONTRACT_SCHEMAS`) so the JSON Schema artifacts
 * are generated from these schemas; the AdultAlert routing rule is mirrored
 * for the artifact through `json-schema-refinements.ts`.
 *
 * Every object is `.strict()`. That is how the contracts keep out what they
 * must never carry: a medication or medical note on the health flags (D15),
 * a diagnosis or a raw id on `support_context`, the child's words on an
 * alert (D14).
 */
import { z } from "zod";

import { LEARNER_SAFETY_CATEGORIES } from "./learner-safety.js";
import {
  ACCESS_INPUTS,
  ADULT_ALERT_CONTEXTS,
  ADULT_ALERT_DELIVERY_STATUSES,
  ADULT_ALERT_REASONS,
  ADULT_ALERT_RECIPIENT_ROLES,
  ADULT_ALERT_URGENCIES,
  BREAK_PREFERENCES,
  COMMUNICATION_MODES,
  CONTENT_EXCLUSION_SOURCES,
  CONTENT_TOPICS,
  DEMAND_STYLES,
  EARLY_COMMUNICATION_STAGES,
  EARLY_LEARNING_SOURCES,
  HEARING_STATUSES,
  LEARNER_SUPPORT_PROFILE_VERSION,
  PROMPT_LEVELS,
  READING_LOADS,
  RECEPTIVE_LEVELS,
  REGULATION_SUPPORTS,
  REGULATION_TRIGGERS,
  REPORTED_CATEGORIES,
  SENSORY_SENSITIVITY_LEVELS,
  SESSION_MINUTES_SOURCES,
  SUPPORT_AGE_BANDS,
  SUPPORT_RESPONSE_MODES,
  SUPPORT_TOKENS,
  TRIAL_RESPONSES,
  TRIAL_SETTINGS,
  TRIAL_SOURCES,
  VISION_STATUSES,
  adultAlertIssues,
  type AdultAlert,
  type DomainPlacement,
  type LearnerPresentation,
  type LearnerSupportProfile,
  type SupportContextWire,
  type TrialRecord,
} from "./learner-support.js";

const isoInstant = z.string().datetime({ offset: true });
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const nonEmpty = z.string().min(1);

const choiceLoadSchema = z.union([z.literal(2), z.literal(3), z.literal(4), z.literal(6)]);

const sensitivitiesSchema = z
  .object({
    visual: z.enum(SENSORY_SENSITIVITY_LEVELS),
    auditory: z.enum(SENSORY_SENSITIVITY_LEVELS),
    tactile: z.enum(SENSORY_SENSITIVITY_LEVELS),
    vestibular: z.enum(SENSORY_SENSITIVITY_LEVELS),
    proprioceptive: z.enum(SENSORY_SENSITIVITY_LEVELS),
  })
  .strict();

export const domainPlacementSchema = z
  .object({
    targetGrade: nonEmpty,
    currentInstructionalLevel: nonEmpty,
    currentIndependentLevel: nonEmpty,
    currentSupportedLevel: nonEmpty,
    confidence: z.number().min(0).max(1).nullable(),
    evidenceSources: z.array(z.string()),
    lastUpdatedAt: nonEmpty,
  })
  .strict();

const sectionProvenanceSchema = z
  .object({
    source: nonEmpty,
    recordedAt: isoInstant,
    recordedByRole: nonEmpty,
  })
  .strict();

export const learnerSupportProfileSchema = z
  .object({
    version: z.literal(LEARNER_SUPPORT_PROFILE_VERSION),
    learnerId: nonEmpty,
    communication: z
      .object({
        expressive: z.array(z.enum(COMMUNICATION_MODES)).min(1),
        primary: z.enum(COMMUNICATION_MODES),
        aac: z
          .object({
            system: z.string().nullable(),
            symbolSet: z.string().nullable(),
            gridSize: z.number().int().positive().nullable(),
            vocabularyRef: z.string().nullable(),
          })
          .strict()
          .nullable(),
        signLanguage: z.string().nullable(),
        receptive: z.enum(RECEPTIVE_LEVELS),
        communicationLocale: z.string().nullable(),
        speechOptional: z.boolean(),
        speechIntelligibilitySupport: z.boolean(),
        fluencySupport: z.boolean(),
        vocalTics: z.boolean(),
      })
      .strict(),
    access: z
      .object({
        inputs: z.array(z.enum(ACCESS_INPUTS)).min(1),
        primary: z.enum(ACCESS_INPUTS),
        scanDelayMs: z.number().int().positive().nullable(),
        dwellMs: z.number().int().positive().nullable(),
        minTargetPx: z.number().int().positive().nullable(),
        confirmBeforeSubmit: z.boolean(),
        oneHanded: z.boolean(),
        reviewAt: isoDate.nullable(),
      })
      .strict(),
    sensory: z
      .object({
        vision: z.enum(VISION_STATUSES),
        hearing: z.enum(HEARING_STATUSES),
        sensitivities: sensitivitiesSchema,
        photosensitive: z.boolean(),
        lowStimulation: z.boolean(),
        tactileOutput: z.boolean(),
        readAloudRate: z.number().positive().nullable(),
      })
      .strict(),
    regulation: z
      .object({
        triggers: z.array(z.enum(REGULATION_TRIGGERS)),
        supports: z.array(z.enum(REGULATION_SUPPORTS)),
        breakPreference: z.enum(BREAK_PREFERENCES),
        sessionMinutes: z
          .object({ value: z.number().positive(), source: z.enum(SESSION_MINUTES_SOURCES) })
          .strict(),
        demandStyle: z.enum(DEMAND_STYLES),
      })
      .strict(),
    energy: z
      .object({
        fatigueSensitive: z.boolean(),
        returnToLearn: z
          .object({ maxMinutes: z.number().positive(), until: isoDate })
          .strict()
          .nullable(),
      })
      .strict(),
    healthSafety: z
      .object({
        seizurePlanOnFile: z.boolean(),
        checkWhenUnresponsive: z.boolean(),
      })
      .strict(),
    earlyLearning: z
      .object({
        stage: z.enum(EARLY_COMMUNICATION_STAGES),
        assessedAt: isoInstant,
        source: z.enum(EARLY_LEARNING_SOURCES),
      })
      .strict()
      .nullable(),
    academic: z.record(domainPlacementSchema),
    contentExclusions: z.array(
      z
        .object({
          topic: z.enum(CONTENT_TOPICS),
          source: z.enum(CONTENT_EXCLUSION_SOURCES),
        })
        .strict(),
    ),
    parentAccommodations: z.array(z.enum(SUPPORT_TOKENS)),
    reportedContext: z.object({ categories: z.array(z.enum(REPORTED_CATEGORIES)) }).strict(),
    provenance: z
      .object({
        communication: sectionProvenanceSchema,
        access: sectionProvenanceSchema,
        sensory: sectionProvenanceSchema,
        regulation: sectionProvenanceSchema,
        energy: sectionProvenanceSchema,
        healthSafety: sectionProvenanceSchema,
        earlyLearning: sectionProvenanceSchema,
        academic: sectionProvenanceSchema,
        contentExclusions: sectionProvenanceSchema,
      })
      .strict(),
  })
  .strict()
  .superRefine((profile, ctx) => {
    if (!profile.communication.expressive.includes(profile.communication.primary)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "communication.primary must be one of communication.expressive",
        path: ["communication", "primary"],
      });
    }
    if (!profile.access.inputs.includes(profile.access.primary)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "access.primary must be one of access.inputs",
        path: ["access", "primary"],
      });
    }
  });

export const learnerPresentationSchema = z
  .object({
    choiceLoad: choiceLoadSchema,
    readingLoad: z.enum(READING_LOADS),
    responseModes: z.array(z.enum(SUPPORT_RESPONSE_MODES)).min(1),
    speechRequired: z.boolean(),
    pacing: z.enum(["standard", "extended"]),
    stimulation: z.enum(["standard", "low"]),
    cviPresentation: z.boolean(),
    captionsRequired: z.boolean(),
    audioRequired: z.boolean(),
    confirmBeforeSubmit: z.boolean(),
  })
  .strict();

/** The `support_context` block on a generation request (snake case). */
export const supportContextWireSchema = z
  .object({
    communication_modes: z.array(z.enum(COMMUNICATION_MODES)),
    access_inputs: z.array(z.enum(ACCESS_INPUTS)),
    reading_load: z.enum(READING_LOADS),
    choice_load: choiceLoadSchema,
    low_stimulation: z.boolean(),
    photosensitive: z.boolean(),
    cvi_presentation: z.boolean(),
    sensory_sensitivities: sensitivitiesSchema,
    regulation_triggers: z.array(z.enum(REGULATION_TRIGGERS)),
    demand_style: z.enum(DEMAND_STYLES),
    speech_optional: z.boolean(),
    fluency_support: z.boolean(),
    vocal_tics: z.boolean(),
    content_exclusions: z.array(z.enum(CONTENT_TOPICS)),
    age_band: z.enum(SUPPORT_AGE_BANDS).nullable(),
    early_learning_stage: z.enum(EARLY_COMMUNICATION_STAGES).nullable(),
  })
  .strict();

export const trialRecordSchema = z
  .object({
    learnerId: nonEmpty,
    sessionId: nonEmpty,
    activityId: z.string().nullable(),
    goalId: z.string().nullable(),
    objectiveId: z.string().nullable(),
    skillId: z.string().nullable(),
    taskAnalysisStepId: z.string().nullable(),
    trialIndex: z.number().int().nonnegative(),
    promptLevel: z.enum(PROMPT_LEVELS),
    response: z.enum(TRIAL_RESPONSES),
    latencyMs: z.number().nonnegative().nullable(),
    setting: z.enum(TRIAL_SETTINGS),
    source: z.enum(TRIAL_SOURCES),
    recordedBy: z.object({ role: nonEmpty, userId: nonEmpty }).strict(),
    recordedAt: isoInstant,
  })
  .strict();

export const adultAlertSchema = z
  .object({
    learnerId: nonEmpty,
    reason: z.enum(ADULT_ALERT_REASONS),
    urgency: z.enum(ADULT_ALERT_URGENCIES),
    context: z.enum(ADULT_ALERT_CONTEXTS),
    safetyCategory: z.enum(LEARNER_SAFETY_CATEGORIES).nullable(),
    deliveredTo: z.array(
      z
        .object({
          role: z.enum(ADULT_ALERT_RECIPIENT_ROLES),
          status: z.enum(ADULT_ALERT_DELIVERY_STATUSES),
        })
        .strict(),
    ),
  })
  .strict()
  .superRefine((alert, ctx) => {
    for (const issue of adultAlertIssues(alert)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: issue, path: ["deliveredTo"] });
    }
  });

/**
 * Compile-time: a value each schema accepts is usable as its TypeScript
 * contract (the same direction `SchemaParsesAs` checks in schema.ts).
 */
type ParsesAs<S extends z.ZodTypeAny, T> = [z.output<S>] extends [T] ? true : false;

export const LEARNER_SUPPORT_SCHEMAS_PARSE_AS_CONTRACT_TYPES: {
  DomainPlacement: ParsesAs<typeof domainPlacementSchema, DomainPlacement>;
  LearnerSupportProfile: ParsesAs<typeof learnerSupportProfileSchema, LearnerSupportProfile>;
  LearnerPresentation: ParsesAs<typeof learnerPresentationSchema, LearnerPresentation>;
  SupportContext: ParsesAs<typeof supportContextWireSchema, SupportContextWire>;
  TrialRecord: ParsesAs<typeof trialRecordSchema, TrialRecord>;
  AdultAlert: ParsesAs<typeof adultAlertSchema, AdultAlert>;
} = {
  DomainPlacement: true,
  LearnerSupportProfile: true,
  LearnerPresentation: true,
  SupportContext: true,
  TrialRecord: true,
  AdultAlert: true,
};
