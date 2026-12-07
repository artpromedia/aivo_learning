/**
 * LJ WS2 Step 0 Contract — Caregiver Construct Crosswalk & Shared Comparison Scale.
 *
 * Rules:
 *   - Every caregiver item defined in `roleInstrument(...)` across all four
 *     assessor roles (`parent`, `caregiver`, `teacher`, `therapist`) MUST have
 *     a crosswalk entry.
 *   - Every entry either names its concrete runtime `consumer` (`disposition: "wired"`)
 *     or explicitly marks the item `"wire"` (Devin wires in WS2) or `"retire"`
 *     (Codex retires from web/mobile instruments in WS2).
 *   - ADR 0009 Rule A holds: caregiver responses NEVER set θ, priors, or
 *     academic placement; comparison scale values feed adult-facing agreement/
 *     disagreement views and subject ordering/item budget only (LJ-D2).
 */
import type { AssessorRole } from "./constructs.js";

export type CrosswalkDisposition = "wired" | "wire" | "retire";

export type CrosswalkScale =
  | "single_choice"
  | "multi_choice"
  | "likert_frequency"
  | "grade_relative"
  | "free_text"
  | "boolean";

export interface CaregiverConstructCrosswalkEntry {
  /** Primary instrument that owns the item. */
  readonly instrument: AssessorRole;
  /** All assessor roles whose instrument renders this item. */
  readonly instruments: readonly AssessorRole[];
  /** Exact `${sectionKey}.${questionId}` key from `roleInstrument(...)`. */
  readonly itemId: string;
  /** Canonical construct code (e.g. `INT-01`, `ACC-SW-01`, `SVC-SLP-01`). */
  readonly construct: string;
  /** Baseline domain or learner profile field this item informs. */
  readonly informs: string;
  /** Response scale of the item. */
  readonly scale: CrosswalkScale;
  /** Runtime consumer path, or null when no runtime reader consumes it yet. */
  readonly consumer: string | null;
  /** Lifecycle action: already wired, must be wired (WS2 Devin), or retire (WS2 Codex). */
  readonly disposition: CrosswalkDisposition;
  /** Brief rationale for wire/retire dispositions. */
  readonly note?: string;
}

export const CAREGIVER_CONSTRUCT_CROSSWALK: readonly CaregiverConstructCrosswalkEntry[] = [
  // --- Education context (parent) ---
  {
    instrument: "parent",
    instruments: ["parent"],
    itemId: "educationContext.EDU-MODE",
    construct: "EDU-MODE",
    informs: "profile.educationContext.schoolingMode",
    scale: "single_choice",
    consumer: "services/identity-svc/src/routes/affiliation.ts",
    disposition: "wired",
  },
  {
    instrument: "parent",
    instruments: ["parent"],
    itemId: "educationContext.EDU-YEAR",
    construct: "EDU-YEAR",
    informs: "profile.educationContext.schoolYear",
    scale: "single_choice",
    consumer: "services/identity-svc/src/routes/affiliation.ts",
    disposition: "wired",
  },
  {
    instrument: "parent",
    instruments: ["parent"],
    itemId: "educationContext.EDU-RHYTHM",
    construct: "EDU-RHYTHM",
    informs: "profile.educationContext.learningRhythm",
    scale: "single_choice",
    consumer: null,
    disposition: "retire",
    note: "Unused schedule-rhythm prompt; scheduling lives in family preferences.",
  },
  {
    instrument: "parent",
    instruments: ["parent"],
    itemId: "educationContext.EDU-FRAME",
    construct: "EDU-FRAME",
    informs: "profile.educationContext.curriculumFramework",
    scale: "single_choice",
    consumer: "services/assessment-svc/src/services/curriculum-alignment.ts",
    disposition: "wired",
  },
  {
    instrument: "parent",
    instruments: ["parent"],
    itemId: "educationContext.EDU-SCHOOL",
    construct: "EDU-SCHOOL",
    informs: "profile.educationContext.schoolAffiliation",
    scale: "free_text",
    consumer: "services/identity-svc/src/routes/affiliation.ts",
    disposition: "wired",
  },
  {
    instrument: "parent",
    instruments: ["parent"],
    itemId: "educationContext.EDU-SUBJECTS",
    construct: "EDU-SUBJECTS",
    informs: "baseline.subjectOrderAndBudget",
    scale: "multi_choice",
    consumer: null,
    disposition: "wire",
    note: "LJ-D2: feed parent-flagged subjects into baseline subject order and item budget.",
  },
  {
    instrument: "parent",
    instruments: ["parent"],
    itemId: "educationContext.EDU-CONFIRM",
    construct: "EDU-CONFIRM",
    informs: "profile.educationContext.confirmed",
    scale: "boolean",
    consumer: "services/identity-svc/src/routes/affiliation.ts",
    disposition: "wired",
  },

  // --- Shared strengths & interests (all 4 roles) ---
  {
    instrument: "parent",
    instruments: ["parent", "caregiver", "teacher", "therapist"],
    itemId: "strengths.STR-01",
    construct: "STR-01",
    informs: "profile.strengths",
    scale: "multi_choice",
    consumer: "services/assessment-svc/src/services/evidence-extractor.ts",
    disposition: "wired",
  },
  {
    instrument: "parent",
    instruments: ["parent", "caregiver", "teacher", "therapist"],
    itemId: "strengths.INT-01",
    construct: "INT-01",
    informs: "profile.interests",
    scale: "multi_choice",
    consumer: "services/assessment-svc/src/services/baseline-access-context.ts",
    disposition: "wired",
  },

  // --- Communication & access (all 4 roles) ---
  {
    instrument: "parent",
    instruments: ["parent", "caregiver", "teacher", "therapist"],
    itemId: "communication.COM-01",
    construct: "COM-01",
    informs: "profile.communicationMode",
    scale: "single_choice",
    consumer: "services/assessment-svc/src/services/baseline-access-context.ts",
    disposition: "wired",
  },
  {
    instrument: "parent",
    instruments: ["parent", "caregiver", "teacher", "therapist"],
    itemId: "communication.COM-AAC-01",
    construct: "COM-AAC-01",
    informs: "profile.aacLayoutAndVocabulary",
    scale: "single_choice",
    consumer: null,
    disposition: "wire",
    note: "B-05: carry AAC layout preference into baseline-access-context and Studio AAC bar.",
  },
  {
    instrument: "parent",
    instruments: ["parent", "caregiver", "teacher", "therapist"],
    itemId: "communication.ACC-01",
    construct: "ACC-01",
    informs: "profile.deviceInteraction",
    scale: "single_choice",
    consumer: "services/assessment-svc/src/services/baseline-access-context.ts",
    disposition: "wired",
  },
  {
    instrument: "parent",
    instruments: ["parent", "caregiver", "teacher", "therapist"],
    itemId: "communication.ACC-SW-01",
    construct: "ACC-SW-01",
    informs: "profile.switchScanTimingMs",
    scale: "single_choice",
    consumer: null,
    disposition: "wire",
    note: "B-05: carry switch timing into render profile and baseline access context.",
  },
  {
    instrument: "parent",
    instruments: ["parent", "caregiver", "teacher", "therapist"],
    itemId: "communication.ACC-PARTNER-01",
    construct: "ACC-PARTNER-01",
    informs: "profile.partnerAssistedPresentation",
    scale: "single_choice",
    consumer: null,
    disposition: "wire",
    note: "B-01/B-05: select partner presentation mode on scored runs without setting PRE_SYMBOLIC.",
  },

  // --- Attention, regulation & sensory (all 4 roles) ---
  {
    instrument: "parent",
    instruments: ["parent", "caregiver", "teacher", "therapist"],
    itemId: "attention.EF-01",
    construct: "EF-01",
    informs: "profile.attentionSpanMinutes",
    scale: "single_choice",
    consumer: "services/assessment-svc/src/services/profile-synthesizer.ts",
    disposition: "wired",
    note: "B-03: must override baseline neutral 15-minute default.",
  },
  {
    instrument: "parent",
    instruments: ["parent", "caregiver", "teacher", "therapist"],
    itemId: "attention.REG-01",
    construct: "REG-01",
    informs: "profile.regulationTriggers",
    scale: "multi_choice",
    consumer: "services/assessment-svc/src/services/evidence-extractor.ts",
    disposition: "wired",
  },
  {
    instrument: "parent",
    instruments: ["parent", "caregiver", "teacher", "therapist"],
    itemId: "attention.REG-04",
    construct: "REG-04",
    informs: "profile.regulation.triggers",
    scale: "multi_choice",
    consumer: "services/assessment-svc/src/services/support-profile.ts",
    disposition: "wired",
  },
  {
    instrument: "parent",
    instruments: ["parent", "caregiver", "teacher", "therapist"],
    itemId: "attention.SEN-01",
    construct: "SEN-01",
    informs: "profile.sensoryProfile",
    scale: "multi_choice",
    consumer: "services/assessment-svc/src/services/baseline-access-context.ts",
    disposition: "wired",
  },

  // --- Home context (parent) ---
  {
    instrument: "parent",
    instruments: ["parent"],
    itemId: "home.ADL-01",
    construct: "ADL-01",
    informs: "profile.lifeSkillsPriorities",
    scale: "multi_choice",
    consumer: null,
    disposition: "wire",
    note: "B-05: wire family daily-living priorities into Compass life-skills planning.",
  },
  {
    instrument: "parent",
    instruments: ["parent"],
    itemId: "home.REG-02",
    construct: "REG-02",
    informs: "profile.calmingStrategies",
    scale: "multi_choice",
    consumer: "services/assessment-svc/src/services/evidence-extractor.ts",
    disposition: "wired",
  },
  {
    instrument: "parent",
    instruments: ["parent"],
    itemId: "home.PRI-01",
    construct: "PRI-01",
    informs: "baseline.subjectOrderAndBudget",
    scale: "multi_choice",
    consumer: null,
    disposition: "wire",
    note: "B-04/B-05/LJ-D2: wire family top priorities into baseline subject budget and parent-vs-baseline view.",
  },
  {
    instrument: "parent",
    instruments: ["parent"],
    itemId: "home.HIS-01",
    construct: "HIS-01",
    informs: "profile.reportedContext",
    scale: "multi_choice",
    consumer: "services/assessment-svc/src/services/evidence-extractor.ts",
    disposition: "wired",
    note: "B-13: visible to parents and authorized staff only; hidden from non-parent caregivers.",
  },

  // --- Direct access-mode fields (parent & caregiver) ---
  {
    instrument: "parent",
    instruments: ["parent", "caregiver"],
    itemId: "communicationMode.mode",
    construct: "COM-MODE",
    informs: "profile.communicationMode",
    scale: "single_choice",
    consumer: "services/assessment-svc/src/services/baseline-access-context.ts",
    disposition: "wired",
    note: "B-01: sole authoritative input for PRE_SYMBOLIC.",
  },
  {
    instrument: "parent",
    instruments: ["parent", "caregiver"],
    itemId: "deviceInteraction.mode",
    construct: "ACC-DEVICE",
    informs: "profile.deviceInteraction",
    scale: "single_choice",
    consumer: "services/assessment-svc/src/services/baseline-access-context.ts",
    disposition: "wired",
    note: "B-01: presentation mode only; must NEVER trigger PRE_SYMBOLIC.",
  },
  {
    instrument: "parent",
    instruments: ["parent", "caregiver"],
    itemId: "responseMethod.method",
    construct: "ACC-RESPONSE",
    informs: "profile.responseMethod",
    scale: "single_choice",
    consumer: "services/assessment-svc/src/services/baseline-access-context.ts",
    disposition: "wired",
  },

  // --- Caregiver routines ---
  {
    instrument: "caregiver",
    instruments: ["caregiver"],
    itemId: "routines.ADL-02",
    construct: "ADL-02",
    informs: "profile.dailyRoutineSupports",
    scale: "multi_choice",
    consumer: null,
    disposition: "wire",
    note: "B-05: feed caregiver routine cues into Compass daily-routine supports.",
  },
  {
    instrument: "caregiver",
    instruments: ["caregiver"],
    itemId: "routines.COM-03",
    construct: "COM-03",
    informs: "profile.communicationCues",
    scale: "multi_choice",
    consumer: null,
    disposition: "wire",
    note: "B-05: carry caregiver communication cues into Speech/AAC presentation context.",
  },
  {
    instrument: "caregiver",
    instruments: ["caregiver"],
    itemId: "routines.REG-02",
    construct: "REG-02",
    informs: "profile.calmingStrategies",
    scale: "multi_choice",
    consumer: "services/assessment-svc/src/services/evidence-extractor.ts",
    disposition: "wired",
  },

  // --- Teacher classroom ---
  {
    instrument: "teacher",
    instruments: ["teacher"],
    itemId: "classroom.APA-01",
    construct: "APA-01",
    informs: "comparison.teacherAcademicObservation",
    scale: "grade_relative",
    consumer: null,
    disposition: "wire",
    note: "B-06/LJ-D2: maps to shared comparison scale and flags subject item budget; never sets theta.",
  },
  {
    instrument: "teacher",
    instruments: ["teacher"],
    itemId: "classroom.APA-02",
    construct: "APA-02",
    informs: "comparison.teacherSubjectConcerns",
    scale: "multi_choice",
    consumer: null,
    disposition: "wire",
    note: "B-04/B-06: informs baseline subject order/budget and adult comparison view.",
  },
  {
    instrument: "teacher",
    instruments: ["teacher"],
    itemId: "classroom.ACM-01",
    construct: "ACM-01",
    informs: "profile.accommodations",
    scale: "multi_choice",
    consumer: "services/assessment-svc/src/services/baseline-access-context.ts",
    disposition: "wired",
  },
  {
    instrument: "teacher",
    instruments: ["teacher"],
    itemId: "classroom.RTI-01",
    construct: "RTI-01",
    informs: "profile.instructionalTier",
    scale: "single_choice",
    consumer: null,
    disposition: "wire",
    note: "B-05: expose classroom intervention tier on adult review context.",
  },
  {
    instrument: "teacher",
    instruments: ["teacher"],
    itemId: "classroom.CTX-01",
    construct: "CTX-01",
    informs: "profile.classroomContextNotes",
    scale: "free_text",
    consumer: null,
    disposition: "retire",
    note: "Unstructured classroom note duplicated by structured ACM-01/APA-02 and teacher notes.",
  },

  // --- Therapist service items ---
  {
    instrument: "therapist",
    instruments: ["therapist"],
    itemId: "service.SVC-01",
    construct: "SVC-01",
    informs: "profile.therapyDisciplines",
    scale: "single_choice",
    consumer: "services/assessment-svc/src/services/speech-sel-producer.ts",
    disposition: "wired",
    note: "B-09: Counseling now maps to canonical 'sel'.",
  },
  {
    instrument: "therapist",
    instruments: ["therapist"],
    itemId: "service.SVC-02",
    construct: "SVC-02",
    informs: "profile.therapyFrequencyAndSetting",
    scale: "single_choice",
    consumer: null,
    disposition: "retire",
    note: "Duplicated by provider service minutes ledger in family-svc/iep-svc.",
  },
  {
    instrument: "therapist",
    instruments: ["therapist"],
    itemId: "service.REG-03",
    construct: "REG-03",
    informs: "profile.selRegulationSupports",
    scale: "multi_choice",
    consumer: "services/assessment-svc/src/services/speech-sel-producer.ts",
    disposition: "wired",
  },
  {
    instrument: "therapist",
    instruments: ["therapist"],
    itemId: "service.ACM-02",
    construct: "ACM-02",
    informs: "profile.accommodations",
    scale: "multi_choice",
    consumer: "services/assessment-svc/src/services/baseline-access-context.ts",
    disposition: "wired",
  },
  {
    instrument: "therapist",
    instruments: ["therapist"],
    itemId: "service.SVC-SLP-01",
    construct: "SVC-SLP-01",
    informs: "baseline.speechFocusAreas",
    scale: "multi_choice",
    consumer: "services/assessment-svc/src/services/speech-sel-producer.ts",
    disposition: "wired",
    note: "B-02: Codex forwards areasOfFocus/challenges/communicationNotes from web & mobile SLP form.",
  },
  {
    instrument: "therapist",
    instruments: ["therapist"],
    itemId: "service.SVC-OT-01",
    construct: "SVC-OT-01",
    informs: "profile.otFineMotorAndSensoryFocus",
    scale: "multi_choice",
    consumer: null,
    disposition: "wire",
    note: "B-05: carry OT focus areas into fine-motor/scratch-pad and sensory profile.",
  },
  {
    instrument: "therapist",
    instruments: ["therapist"],
    itemId: "service.SVC-PT-01",
    construct: "SVC-PT-01",
    informs: "profile.ptMobilityAndMovementSupports",
    scale: "multi_choice",
    consumer: null,
    disposition: "wire",
    note: "B-05: carry PT movement constraints into PE/Vigor and physical-access context.",
  },
  {
    instrument: "therapist",
    instruments: ["therapist"],
    itemId: "service.SVC-BCBA-01",
    construct: "SVC-BCBA-01",
    informs: "profile.behavioralSupportPriorities",
    scale: "multi_choice",
    consumer: null,
    disposition: "wire",
    note: "B-05: carry BCBA support priorities into Harmony/SEL regulation cues.",
  },
  {
    instrument: "therapist",
    instruments: ["therapist"],
    itemId: "service.MEAS-01",
    construct: "MEAS-01",
    informs: "comparison.therapistClinicalObservation",
    scale: "grade_relative",
    consumer: null,
    disposition: "wire",
    note: "B-06: maps to shared comparison scale for adult review; never sets theta.",
  },
];

export const CROSSWALK_BY_ITEM_ID: ReadonlyMap<string, CaregiverConstructCrosswalkEntry> = new Map(
  CAREGIVER_CONSTRUCT_CROSSWALK.map((entry) => [entry.itemId, entry]),
);

// ---------------------------------------------------------------------------
// Shared Parent/Caregiver-vs-Baseline Comparison Scale (B-06)
// ---------------------------------------------------------------------------

export const COMPARISON_SCALE_LEVELS = ["below", "at", "above", "not_sure"] as const;
export type ComparisonScaleLevel = (typeof COMPARISON_SCALE_LEVELS)[number];

const BELOW_TOKENS = new Set([
  "below",
  "below_grade",
  "below grade level",
  "needs_support",
  "needs support",
  "struggling",
  "emerging",
  "approaching",
  "significantly_below",
  "well below grade level",
  "tier_2",
  "tier_3",
]);

const AT_TOKENS = new Set([
  "at",
  "on_grade",
  "on grade level",
  "at_grade",
  "at grade level",
  "meeting",
  "proficient",
  "tier_1",
]);

const ABOVE_TOKENS = new Set([
  "above",
  "above_grade",
  "above grade level",
  "exceeding",
  "advanced",
  "stretching",
]);

const UNSURE_TOKENS = new Set([
  "",
  "not_sure",
  "unsure",
  "not sure",
  "not_observed",
  "not observed",
  "does_not_apply",
  "unknown",
]);

/**
 * Normalize an adult instrument observation (from parent, teacher, therapist,
 * or caregiver role instruments) onto the shared 4-point comparison scale.
 */
export function mapInstrumentResponseToComparisonScale(
  _instrument: AssessorRole,
  rawValue: string | null | undefined,
): ComparisonScaleLevel {
  if (rawValue == null) return "not_sure";
  const normalized = rawValue.trim().toLowerCase().replace(/[\s-]+/g, " ");
  const underscore = normalized.replace(/\s+/g, "_");
  if (UNSURE_TOKENS.has(normalized) || UNSURE_TOKENS.has(underscore)) return "not_sure";
  if (BELOW_TOKENS.has(normalized) || BELOW_TOKENS.has(underscore) || normalized.includes("below")) {
    return "below";
  }
  if (ABOVE_TOKENS.has(normalized) || ABOVE_TOKENS.has(underscore) || normalized.includes("above")) {
    return "above";
  }
  if (AT_TOKENS.has(normalized) || AT_TOKENS.has(underscore) || normalized.includes("on grade")) {
    return "at";
  }
  return "not_sure";
}

/**
 * Map a measured baseline grade level against the learner's enrolled grade
 * onto the exact same 4-point comparison scale for adult-facing review (B-06).
 */
export function mapBaselineGradeDeltaToComparisonScale(
  measuredGrade: number | null | undefined,
  enrolledGrade: number | null | undefined,
): ComparisonScaleLevel {
  if (
    typeof measuredGrade !== "number" ||
    typeof enrolledGrade !== "number" ||
    !Number.isFinite(measuredGrade) ||
    !Number.isFinite(enrolledGrade)
  ) {
    return "not_sure";
  }
  if (measuredGrade < enrolledGrade) return "below";
  if (measuredGrade > enrolledGrade) return "above";
  return "at";
}
