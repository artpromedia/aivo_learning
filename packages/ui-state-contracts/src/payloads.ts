/**
 * IX01 — the six learner/parent wire payloads the frontends build against,
 * FROZEN as TypeScript shapes + one realistic fixture each. The owning route
 * is the single source of truth; a fixture here restates it so web, mobile
 * and Devin's NEXT_PUBLIC_AIVO_CONTRACT_STUBS stubs can render before the
 * services answer, and per-service contract tests (ix01-contract-*.test.ts)
 * pin route-shape ↔ fixture-shape so neither drifts silently.
 *
 * Constraints:
 *   - Field spellings below were read off the routes, not the summaries that
 *     commissioned them; where the two disagreed, the route won.
 *   - This module is deliberately ZERO-import so the service test suites can
 *     load it by relative path without sharing this package's dependencies.
 *   - Fixtures are data, not policy: enum arrays here are the closed sets the
 *     routes emit; adding a member is a contract change, not a fixture edit.
 */

/* =========================================================================
 * 1. GET /api/baseline/:learnerId/placements  (assessment-svc)
 *    services/assessment-svc/src/routes/baseline-run.ts — shipped by BX02
 *    (item 4), frozen by IX01.
 * ========================================================================= */

/** Closed per-subject status set (assessment-svc curriculum-alignment.ts). */
export const BASELINE_PLACEMENT_STATUSES = [
  "placed",
  "insufficient_items",
  "not_measured",
  "observation",
] as const;
export type BaselinePlacementStatus = (typeof BASELINE_PLACEMENT_STATUSES)[number];

export interface BaselineSubjectPlacement {
  /** Canonical subject key (ACADEMIC_PLACEMENT_SUBJECT_KEYS + social/speech). */
  subjectKey: string;
  /** Owning tutor slug; null when the subject maps to no tutor. */
  tutorSlug: string | null;
  status: BaselinePlacementStatus;
  /** Serving band; the enrolled grade for backfills; NEVER a band for SEL/Speech (null). */
  deliveryBand: string | null;
  /** 0..1, only on θ-measured ("placed") rows; null otherwise. */
  confidence: number | null;
  /** independent + supported items the run served for this subject. */
  itemsSeen: number;
}

export interface BaselinePlacementsPayload {
  learnerId: string;
  gradeBand: string | null;
  /** ISO instant of the run's own completion; null before any baseline. */
  baselineCompletedAt: string | null;
  placements: BaselineSubjectPlacement[];
}

/** Frozen by IX01 — GET /api/baseline/:learnerId/placements (BX02). */
export const FIXTURE_BASELINE_PLACEMENTS: BaselinePlacementsPayload = {
  learnerId: "11111111-1111-4111-8111-111111111111",
  gradeBand: "4",
  baselineCompletedAt: "2026-10-01T15:04:05.000Z",
  placements: [
    { subjectKey: "math", tutorSlug: "nova", status: "placed", deliveryBand: "3", confidence: 0.72, itemsSeen: 9 },
    { subjectKey: "reading", tutorSlug: "sage", status: "placed", deliveryBand: "4", confidence: 0.68, itemsSeen: 8 },
    { subjectKey: "writing", tutorSlug: "sage", status: "insufficient_items", deliveryBand: "4", confidence: null, itemsSeen: 2 },
    { subjectKey: "science", tutorSlug: "spark", status: "placed", deliveryBand: "4", confidence: 0.61, itemsSeen: 6 },
    { subjectKey: "coding", tutorSlug: "pixel", status: "not_measured", deliveryBand: "4", confidence: null, itemsSeen: 0 },
    // SEL/Speech: governed observation evidence only — never a band, never a θ.
    { subjectKey: "social", tutorSlug: "harmony", status: "observation", deliveryBand: null, confidence: null, itemsSeen: 0 },
    { subjectKey: "speech", tutorSlug: "echo", status: "not_measured", deliveryBand: null, confidence: null, itemsSeen: 0 },
  ],
};

/* =========================================================================
 * 2. POST /api/learning/lesson-shell/prepare — additive ready fields + typed
 *    non-ready replies (learning-svc)
 *    services/learning-svc/src/routes/lesson-shell.ts — shipped by BX02
 *    (probe), BX03 (intake objective + open topic), frozen by IX01.
 *    servedRole for ADULT surfaces rides quality_gate_result, not this
 *    learner payload; lessonGoal.role is the learner-safe projection.
 * ========================================================================= */

export const LESSON_GOAL_KINDS = ["objective", "practice", "probe"] as const;
export type LessonGoalKind = (typeof LESSON_GOAL_KINDS)[number];

export const SERVED_ROLES = ["target", "bridge", "unbound", "open_topic"] as const;
export type ServedRole = (typeof SERVED_ROLES)[number];

export const LESSON_GOAL_SUPPORTS = ["read_aloud", "visuals", "small_steps"] as const;
export type LessonGoalSupport = (typeof LESSON_GOAL_SUPPORTS)[number];

/**
 * The learner-safe goal card on a ready prepare response. @aivo/lesson-shell
 * marks kind/bridgeKind/plannedSessions optional for pre-BX02 persisted
 * payloads; the route emits all seven keys on every serve, so the frozen
 * wire shape requires them (nullable where the route sends null).
 */
export interface LessonGoalPayload {
  goal: string;
  kind: LessonGoalKind;
  /** Warm-up skill title(s); null when no bridge precedes the target. */
  warmUp: string | null;
  /** How the served lesson relates to the bound objective; null = no contract. */
  role: ServedRole | null;
  supports: LessonGoalSupport[];
  bridgeKind: "warmup" | "foundation" | "modified_curriculum" | null;
  plannedSessions: { low: number; high: number } | null;
}

/** Frozen by IX01 — prepare ready response, lessonGoal (BX02/BX03/WS8-E). */
export const FIXTURE_PREPARE_LESSON_GOAL: LessonGoalPayload = {
  goal: "Put fractions on a number line",
  kind: "objective",
  warmUp: "Equal parts of a whole",
  role: "target",
  supports: ["read_aloud", "small_steps"],
  bridgeKind: "warmup",
  plannedSessions: null,
};

/** Present on a ready prepare ONLY when this session IS the subject's placement probe. */
export interface PlacementProbePayload {
  subjectKey: string;
  /** Why the subject needs a probe (the alignment's backfill status). */
  reason: "insufficient_items" | "not_measured";
  tutorSlug: string;
}

/** Frozen by IX01 — prepare ready response, placementProbe (BX02 item 5). */
export const FIXTURE_PREPARE_PLACEMENT_PROBE: PlacementProbePayload = {
  subjectKey: "coding",
  reason: "not_measured",
  tutorSlug: "pixel",
};

/** HTTP status each typed non-ready prepare reply answers with. */
export const PREPARE_TYPED_REPLY_STATUS = {
  unknown_graph_skill: 422,
  open_topic_disabled: 403,
  open_topic_daily_cap: 429,
  open_topic_unavailable: 503,
  lesson_generation_unavailable: 503,
} as const;
export type PrepareTypedReplyCode = keyof typeof PREPARE_TYPED_REPLY_STATUS;

/** 422 — intake echo named a skill outside this tutor's graphs (BX03 item 3). */
export const FIXTURE_PREPARE_UNKNOWN_GRAPH_SKILL = {
  error: "unknown_graph_skill",
  code: "unknown_graph_skill",
  graphSkillId: "not-a-skill",
  subject: "Math",
} as const;

/** 403 — open-topic kill switch off (BX03 item 7; default OFF). */
export const FIXTURE_PREPARE_OPEN_TOPIC_DISABLED = {
  error: "open_topic_disabled",
  code: "open_topic_disabled",
  retryable: false,
} as const;

/** 429 — the learner's open-topic lessons for the UTC day are used up. */
export const FIXTURE_PREPARE_OPEN_TOPIC_DAILY_CAP = {
  error: "open_topic_daily_cap",
  code: "open_topic_daily_cap",
  retryable: true,
  cap: 2,
} as const;

/** 503 — no authored fallback exists off-graph and generation failed. */
export const FIXTURE_PREPARE_OPEN_TOPIC_UNAVAILABLE = {
  error: "open_topic_unavailable",
  code: "open_topic_unavailable",
  retryable: true,
  reason: "flag_off",
} as const;

/** 503 — llm_required with no generated script: honest "preparing", no session row. */
export const FIXTURE_PREPARE_LESSON_GENERATION_UNAVAILABLE = {
  error: "lesson_generation_unavailable",
  code: "lesson_generation_unavailable",
  retryable: true,
  state: "preparing",
  reason: "generation_failed",
} as const;

/* =========================================================================
 * 3. POST /api/learning/lesson-shell/:sessionId/complete — rewards block
 *    services/learning-svc/src/routes/lesson-shell.ts echoes engagement-svc's
 *    services/engagement-svc/src/routes/internal-engagement.ts LessonRewards
 *    verbatim — shipped by BX04, frozen by IX01.
 *    The key is ABSENT (never null) when the synchronous echo failed; the
 *    outbox delivery still lands the award. `alreadyAwarded` stays on the
 *    internal service envelope and is never echoed to the learner.
 * ========================================================================= */

export interface LessonCompleteRewards {
  /** Server-computed award (engagement-svc XP policy) — never client-posted. */
  xpAwarded: number;
  totalXp: number;
  level: number;
  xpForNext: number;
  levelUp: { from: number; to: number } | null;
  /** Badge display names newly won by this completion. */
  newBadges: string[];
  streak: { current: number; tier: string };
  questsAdvanced: Array<{ questId: string; score: number; completed: boolean }>;
}

/** The completion response's optional rewards key (BX04). */
export interface LessonCompleteRewardsEnvelope {
  rewards?: LessonCompleteRewards;
}

/** Frozen by IX01 — complete response `rewards` (BX04). */
export const FIXTURE_LESSON_COMPLETE_REWARDS: LessonCompleteRewards = {
  xpAwarded: 38,
  totalXp: 420,
  level: 3,
  xpForNext: 180,
  levelUp: { from: 2, to: 3 },
  newBadges: ["Rising Star"],
  streak: { current: 4, tier: "orange" },
  questsAdvanced: [{ questId: "22222222-2222-4222-8222-222222222222", score: 50, completed: false }],
};

/* =========================================================================
 * 4. GET /api/engagement/learners/:learnerId/levels (engagement-svc)
 *    services/engagement-svc/src/routes/levels.ts — shipped by BX04 (item 3),
 *    frozen by IX01. Rows derive live from learning-svc's
 *    progress-to-grade-level under the CALLER's own credentials.
 * ========================================================================= */

export interface EngagementTutorLevel {
  tutorSlug: string;
  subjectKey: string;
  deliveryBand: string | null;
  gradeBand: string | null;
  /** masteredIndependent count from skill-graph evidence (BX01 keying). */
  skillsMastered: number;
  skillsToGrade: number | null;
  caughtUp: boolean;
}

export interface EngagementLevelsPayload {
  learnerId: string;
  /** Sorted by tutorSlug; only subjects that map to a tutor appear. */
  levels: EngagementTutorLevel[];
}

/** Frozen by IX01 — GET /api/engagement/learners/:learnerId/levels (BX04). */
export const FIXTURE_ENGAGEMENT_LEVELS: EngagementLevelsPayload = {
  learnerId: "11111111-1111-4111-8111-111111111111",
  levels: [
    { tutorSlug: "nova", subjectKey: "math", deliveryBand: "3", gradeBand: "4", skillsMastered: 5, skillsToGrade: 7, caughtUp: false },
    { tutorSlug: "sage", subjectKey: "reading", deliveryBand: "4", gradeBand: "4", skillsMastered: 11, skillsToGrade: 0, caughtUp: true },
    { tutorSlug: "spark", subjectKey: "science", deliveryBand: null, gradeBand: "4", skillsMastered: 0, skillsToGrade: null, caughtUp: false },
  ],
};

/* =========================================================================
 * 5. GET /api/learning/lesson-shell/tutors[?learnerId=] (learning-svc)
 *    services/learning-svc/src/routes/lesson-shell.ts — base envelope from
 *    the registry; per-learner readiness shipped by BX03/BX05 (IX01 item 5),
 *    frozen by IX01.
 * ========================================================================= */

export const TUTOR_READINESS_STATES = ["ready", "practice_only", "preparing", "none"] as const;
export type TutorReadinessState = (typeof TUTOR_READINESS_STATES)[number];

export interface TutorReadinessEntry {
  readiness: TutorReadinessState;
  nextLessonTitle: string | null;
  deliveryBand: string | null;
}

/**
 * One tutor card in the `tutors` list (and the `homework` entry). The full
 * definition is owned by @aivo/lesson-shell's TutorShellDefinition registry;
 * IX01 freezes the ENVELOPE and these identity keys the hub renders — the
 * registry may add fields without a contract change (hence the index
 * signature), but may not remove or rename these.
 */
export interface TutorShellCardPayload {
  slug: string;
  name: string;
  emoji: string;
  subject: string;
  [registryOwned: string]: unknown;
}

export interface LessonShellTutorsPayload {
  tutors: TutorShellCardPayload[];
  homework: TutorShellCardPayload;
}

/** With ?learnerId= the same envelope additionally carries the readiness map. */
export interface LessonShellTutorsForLearnerPayload extends LessonShellTutorsPayload {
  learnerId: string;
  /** Keyed by tutor slug — one entry per catalog tutor. */
  readiness: Record<string, TutorReadinessEntry>;
}

/** Frozen by IX01 — GET /api/learning/lesson-shell/tutors (no learnerId). */
export const FIXTURE_LESSON_SHELL_TUTORS: LessonShellTutorsPayload = {
  tutors: [
    { slug: "nova", name: "Nova", emoji: "🔢", subject: "Math" },
    { slug: "sage", name: "Sage", emoji: "📚", subject: "Reading & Writing" },
  ],
  homework: { slug: "homework", name: "Homework help", emoji: "🎒", subject: "Any subject" },
};

/** Frozen by IX01 — GET /api/learning/lesson-shell/tutors?learnerId= (BX03/BX05). */
export const FIXTURE_LESSON_SHELL_TUTORS_FOR_LEARNER: LessonShellTutorsForLearnerPayload = {
  ...FIXTURE_LESSON_SHELL_TUTORS,
  learnerId: "11111111-1111-4111-8111-111111111111",
  readiness: {
    nova: { readiness: "ready", nextLessonTitle: "Put fractions on a number line", deliveryBand: "3" },
    sage: { readiness: "practice_only", nextLessonTitle: "Main idea and details", deliveryBand: "4" },
    pixel: { readiness: "preparing", nextLessonTitle: "Loops that repeat", deliveryBand: "4" },
    muse: { readiness: "none", nextLessonTitle: null, deliveryBand: "4" },
  },
};

/* =========================================================================
 * 6. POST /api/learning/lesson-shell/intake (learning-svc)
 *    services/learning-svc/src/routes/lesson-shell.ts — shipped by BX03
 *    (items 3 + 7), frozen by IX01. A SUGGESTION the client echoes into
 *    prepare, which re-validates it — never an authority.
 * ========================================================================= */

export const INTAKE_STATES = ["resolved", "unresolved", "open_topic"] as const;
export type IntakeState = (typeof INTAKE_STATES)[number];

export interface IntakeResolvedPayload {
  state: "resolved";
  tutorSlug: string;
  graphSkillId: string;
  /** The SKILL's own grade band, not the learner's enrolled grade. */
  gradeTarget: string;
  confidence: "high" | "medium";
  skillTitle: string;
  standardCode: string | null;
}

export interface IntakeUnresolvedPayload {
  state: "unresolved";
  /** "no_graph_skill_match" | "empty_text" | "photo_resolution_unavailable". */
  reason: string;
  /** Detected tutor; absent on the empty-text / photo-only replies. */
  tutorSlug?: string;
  openTopicAvailable: boolean;
}

export interface IntakeOpenTopicPayload {
  state: "open_topic";
  openTopic: {
    subjectText: string;
    /** "general" when detection fell back; display-only. */
    tutorSlug: string;
    gradeTarget: string | null;
    deliveryLevel: string | null;
  };
  /** The tutor prepare must be called with ("general" has no shell of its own). */
  prepareTutorSlug: string;
}

export type IntakePayload = IntakeResolvedPayload | IntakeUnresolvedPayload | IntakeOpenTopicPayload;

/** Frozen by IX01 — intake resolved state (BX03 item 3). */
export const FIXTURE_INTAKE_RESOLVED: IntakeResolvedPayload = {
  state: "resolved",
  tutorSlug: "nova",
  graphSkillId: "ccss-math.3.NF.A.1",
  gradeTarget: "3",
  confidence: "high",
  skillTitle: "Understand fractions as parts of a whole",
  standardCode: "3.NF.A.1",
};

/** Frozen by IX01 — intake unresolved state (BX03 item 3). */
export const FIXTURE_INTAKE_UNRESOLVED: IntakeUnresolvedPayload = {
  state: "unresolved",
  reason: "no_graph_skill_match",
  tutorSlug: "nova",
  openTopicAvailable: false,
};

/** Frozen by IX01 — intake open-topic state (BX03 item 7, kill-switched). */
export const FIXTURE_INTAKE_OPEN_TOPIC: IntakeOpenTopicPayload = {
  state: "open_topic",
  openTopic: {
    subjectText: "the water cycle on mars",
    tutorSlug: "spark",
    gradeTarget: "4",
    deliveryLevel: "4",
  },
  prepareTutorSlug: "spark",
};

/* =========================================================================
 * IX03 additions (2026-10-26) — the BX06/BX07/BX08 payloads FX06–FX09
 * build against, plus the two reads IX03 item 3 added (sections 12–13).
 * Same rules as above: field spellings read off the routes, zero imports,
 * closed enums are contract.
 * ========================================================================= */

/* =========================================================================
 * 7. GET|PATCH /api/teacher/curriculum/versions/:versionId/mappings
 *    (family-svc) services/family-svc/src/routes/curriculum-workspace.ts —
 *    shipped by BX06, frozen by IX03. The teacher's review screen: every
 *    objective with the skill it teaches, how that was decided, whether it
 *    steers lessons, and the review list.
 * ========================================================================= */

export const OBJECTIVE_MAPPING_STATUSES = ["proposed", "confirmed", "unmapped"] as const;
export type ObjectiveMappingStatus = (typeof OBJECTIVE_MAPPING_STATUSES)[number];

/** How a mapping was decided (null on the wire = nothing decided it yet). */
export const OBJECTIVE_MAPPING_SOURCES = ["standard", "model", "teacher"] as const;
export type ObjectiveMappingSource = (typeof OBJECTIVE_MAPPING_SOURCES)[number];

export const OBJECTIVE_MAPPING_ACTIONS = ["confirm", "replace", "no_match"] as const;
export type ObjectiveMappingAction = (typeof OBJECTIVE_MAPPING_ACTIONS)[number];

/** curriculum-svc catalogue verdict on a standard code (curriculum_objective_standards). */
export const STANDARD_VALIDATION_STATUSES = ["pending", "valid", "unrecognized", "invalid"] as const;
export type StandardValidationStatus = (typeof STANDARD_VALIDATION_STATUSES)[number];

/** Which term parser produced the draft (curriculum_versions.parse_mode CHECK). */
export const CURRICULUM_PARSE_MODES = ["model", "heuristic"] as const;
export type CurriculumParseMode = (typeof CURRICULUM_PARSE_MODES)[number];

export interface CurriculumMappingSkillRef {
  graph: string | null;
  skillId: string;
  /** Read from the real skill graph; null when the id is not in a graph. */
  title: string | null;
  gradeBand: string | null;
  standardCode: string | null;
}

export interface CurriculumMappingObjective {
  id: string;
  orderIndex: number;
  text: string;
  standards: Array<{ code: string; validationStatus: StandardValidationStatus }>;
  skillRefs: CurriculumMappingSkillRef[];
  mappingSource: ObjectiveMappingSource | null;
  mappingStatus: ObjectiveMappingStatus;
  /** 0..1 for model proposals; null otherwise. */
  mappingConfidence: number | null;
  /** Does this mapping steer lessons now (confirmed; proposed only under the tenant policy)? */
  steering: boolean;
  /** On the review list (anything not confirmed, except a teacher's explicit no-match). */
  needsReview: boolean;
}

export interface CurriculumMappingUnit {
  id: string;
  termNumber: number;
  orderIndex: number;
  title: string;
  /** YYYY-MM-DD; null until paced. */
  pacingStart: string | null;
  pacingEnd: string | null;
  objectives: CurriculumMappingObjective[];
}

export interface CurriculumMappingSummary {
  total: number;
  confirmed: number;
  proposed: number;
  unmapped: number;
  bySource: { standard: number; model: number; teacher: number; none: number };
  reviewObjectiveIds: string[];
}

export interface CurriculumVersionMappingsPayload {
  versionId: string;
  /** DRAFT | PARSING | NEEDS_REVIEW | APPROVED | PUBLISHED | SCHEDULED | SUPERSEDED | ARCHIVED | REJECTED */
  status: string;
  subject: string;
  gradeLevel: string | null;
  parseMode: CurriculumParseMode | null;
  policy: { proposedMappingsSteer: boolean };
  summary: CurriculumMappingSummary;
  /** === summary.reviewObjectiveIds */
  reviewList: string[];
  units: CurriculumMappingUnit[];
}

/** PATCH 200: the refreshed review payload + the live weekly plans that took the decisions. */
export interface CurriculumVersionMappingsDecidedPayload extends CurriculumVersionMappingsPayload {
  /** Ids of the live weekly plans whose copied objective mapping was synced (not a count). */
  weeklyPlansUpdated: string[];
}

export interface MappingDecision {
  objectiveId: string;
  action: ObjectiveMappingAction;
  /** Required for `replace`: a REAL skill-graph id in the version's subject. */
  skillId?: string;
}

/** PATCH body: 1..200 decisions, one per objective, applied all-or-nothing. */
export interface MappingDecisionsRequest {
  decisions: MappingDecision[];
}

/** HTTP status each typed mapping refusal answers with. */
export const MAPPING_TYPED_REFUSAL_STATUS = {
  nothing_to_confirm: 409,
  unknown_skill: 422,
  skill_subject_mismatch: 422,
} as const;
export type MappingTypedRefusalCode = keyof typeof MAPPING_TYPED_REFUSAL_STATUS;

const FIXTURE_VERSION_ID = "33333333-3333-4333-8333-333333333333";
const FIXTURE_UNIT_ID = "44444444-4444-4444-8444-444444444444";
const FIXTURE_OBJECTIVE_CONFIRMED_ID = "55555555-5555-4555-8555-555555555555";
const FIXTURE_OBJECTIVE_UNMAPPED_ID = "66666666-6666-4666-8666-666666666666";

/** Frozen by IX03 — GET …/mappings (BX06): one confirmed/standard objective, one on the review list. */
export const FIXTURE_CURRICULUM_VERSION_MAPPINGS: CurriculumVersionMappingsPayload = {
  versionId: FIXTURE_VERSION_ID,
  status: "PUBLISHED",
  subject: "math",
  gradeLevel: "4",
  parseMode: "heuristic",
  policy: { proposedMappingsSteer: false },
  summary: {
    total: 2,
    confirmed: 1,
    proposed: 0,
    unmapped: 1,
    bySource: { standard: 1, model: 0, teacher: 0, none: 1 },
    reviewObjectiveIds: [FIXTURE_OBJECTIVE_UNMAPPED_ID],
  },
  reviewList: [FIXTURE_OBJECTIVE_UNMAPPED_ID],
  units: [
    {
      id: FIXTURE_UNIT_ID,
      termNumber: 1,
      orderIndex: 0,
      title: "Place value & operations",
      pacingStart: "2026-10-26",
      pacingEnd: "2026-11-13",
      objectives: [
        {
          id: FIXTURE_OBJECTIVE_CONFIRMED_ID,
          orderIndex: 0,
          text: "Fluently add and subtract multi-digit whole numbers (4.NBT.B.4)",
          standards: [{ code: "4.NBT.B.4", validationStatus: "valid" }],
          skillRefs: [
            {
              graph: "ccss-math-1-8",
              skillId: "ccss-math.4.NBT.B.4",
              title: "Add and subtract multi-digit numbers",
              gradeBand: "4",
              standardCode: "4.NBT.B.4",
            },
          ],
          mappingSource: "standard",
          mappingStatus: "confirmed",
          mappingConfidence: null,
          steering: true,
          needsReview: false,
        },
        {
          id: FIXTURE_OBJECTIVE_UNMAPPED_ID,
          orderIndex: 1,
          text: "Add and subtract fractions that have the same bottom number",
          standards: [],
          skillRefs: [],
          mappingSource: null,
          mappingStatus: "unmapped",
          mappingConfidence: null,
          steering: false,
          needsReview: true,
        },
      ],
    },
  ],
};

/** Frozen by IX03 — PATCH body: the teacher replaces the unmapped objective's skill. */
export const FIXTURE_MAPPING_DECISIONS_REQUEST: MappingDecisionsRequest = {
  decisions: [{ objectiveId: FIXTURE_OBJECTIVE_UNMAPPED_ID, action: "replace", skillId: "ccss-math.4.NF.B.3" }],
};

/** Frozen by IX03 — PATCH 200 after FIXTURE_MAPPING_DECISIONS_REQUEST. */
export const FIXTURE_CURRICULUM_VERSION_MAPPINGS_DECIDED: CurriculumVersionMappingsDecidedPayload = {
  ...FIXTURE_CURRICULUM_VERSION_MAPPINGS,
  summary: {
    total: 2,
    confirmed: 2,
    proposed: 0,
    unmapped: 0,
    bySource: { standard: 1, model: 0, teacher: 1, none: 0 },
    reviewObjectiveIds: [],
  },
  reviewList: [],
  units: [
    {
      ...FIXTURE_CURRICULUM_VERSION_MAPPINGS.units[0]!,
      objectives: [
        FIXTURE_CURRICULUM_VERSION_MAPPINGS.units[0]!.objectives[0]!,
        {
          ...FIXTURE_CURRICULUM_VERSION_MAPPINGS.units[0]!.objectives[1]!,
          skillRefs: [
            {
              graph: "ccss-math-1-8",
              skillId: "ccss-math.4.NF.B.3",
              title: "Add and subtract fractions with like denominators",
              gradeBand: "4",
              standardCode: "4.NF.B.3",
            },
          ],
          mappingSource: "teacher",
          mappingStatus: "confirmed",
          steering: true,
          needsReview: false,
        },
      ],
    },
  ],
  weeklyPlansUpdated: ["99999999-9999-4999-8999-999999999999"],
};

/** 409 — confirm on an objective with no skill to confirm. */
export const FIXTURE_MAPPING_NOTHING_TO_CONFIRM = {
  error: "Nothing to confirm — replace with a skill or mark no-match.",
  code: "nothing_to_confirm",
  objectiveId: FIXTURE_OBJECTIVE_UNMAPPED_ID,
} as const;

/** 422 — replace with an id that is not a real skill-graph skill. */
export const FIXTURE_MAPPING_UNKNOWN_SKILL = {
  error: "skillId must be a real skill-graph skill",
  code: "unknown_skill",
  objectiveId: FIXTURE_OBJECTIVE_UNMAPPED_ID,
  skillId: "made-up.skill",
} as const;

/** 422 — replace with a real skill from another subject's graph. */
export const FIXTURE_MAPPING_SKILL_SUBJECT_MISMATCH = {
  error: "That skill is not in a math graph",
  code: "skill_subject_mismatch",
  objectiveId: FIXTURE_OBJECTIVE_UNMAPPED_ID,
  skillId: "ccss-ela.4.RL.3",
} as const;

/* =========================================================================
 * 8. GET|PUT /api/family/learner-settings/:learnerId — the family's two
 *    alignment settings (family-svc)
 *    services/family-svc/src/routes/parent-dashboard.ts — teacherAlignment
 *    shipped by BX06 (item 8), holidayLearning by BX08 (item 5), defaults by
 *    decision D-28; frozen by IX03. PARENT owner of the learner only.
 *    The route returns the whole learner_settings row around these keys;
 *    only these four are frozen here.
 * ========================================================================= */

export const TEACHER_ALIGNMENT_VALUES = ["on", "off"] as const;
export type TeacherAlignmentValue = (typeof TEACHER_ALIGNMENT_VALUES)[number];

export const HOLIDAY_LEARNING_VALUES = ["automatic", "ask_me", "off"] as const;
export type HolidayLearningValue = (typeof HOLIDAY_LEARNING_VALUES)[number];

export const ALIGNMENT_SETTING_SOURCES = ["learner", "tenant_default", "platform_default"] as const;
export type AlignmentSettingSource = (typeof ALIGNMENT_SETTING_SOURCES)[number];

/** Decision D-28: what an unset learner + unset tenant default resolves to. */
export const PLATFORM_ALIGNMENT_DEFAULTS = { teacherAlignment: "on", holidayLearning: "ask_me" } as const;

export interface LearnerAlignmentSettingsPayload {
  learnerId: string;
  /** The parent's own stored choices; an absent key = follow the default. */
  alignmentPreferences: { teacherAlignment?: TeacherAlignmentValue; holidayLearning?: HolidayLearningValue };
  alignmentEffective: { teacherAlignment: TeacherAlignmentValue; source: AlignmentSettingSource };
  holidayLearningEffective: { holidayLearning: HolidayLearningValue; source: AlignmentSettingSource };
}

/** PUT body — send ONLY this block; `null` clears a key back to the default. */
export interface AlignmentSettingsUpdateRequest {
  alignmentPreferences: {
    teacherAlignment?: TeacherAlignmentValue | null;
    holidayLearning?: HolidayLearningValue | null;
  };
}

/** Frozen by IX03 — the frozen subset of the GET/PUT 200 body. */
export const FIXTURE_LEARNER_ALIGNMENT_SETTINGS: LearnerAlignmentSettingsPayload = {
  learnerId: "11111111-1111-4111-8111-111111111111",
  alignmentPreferences: { holidayLearning: "automatic" },
  alignmentEffective: { teacherAlignment: "on", source: "platform_default" },
  holidayLearningEffective: { holidayLearning: "automatic", source: "learner" },
};

/** Frozen by IX03 — PUT body: holiday learning on automatic, teacher alignment back to the default. */
export const FIXTURE_ALIGNMENT_SETTINGS_UPDATE_REQUEST: AlignmentSettingsUpdateRequest = {
  alignmentPreferences: { holidayLearning: "automatic", teacherAlignment: null },
};

/** 400 — a key or value outside the closed sets; nothing is stored. */
export const FIXTURE_ALIGNMENT_PREFERENCES_INVALID = {
  error: "teacherAlignment must be 'on' or 'off'",
  code: "invalid_alignment_preferences",
  field: "teacherAlignment",
} as const;

/* =========================================================================
 * 9. Break-mode target provenance on the lesson payload (learning-svc)
 *    The learner copy rides `curriculumProvenance` on GET
 *    /api/learning/lesson-shell/:sessionId and the sessions reads, produced
 *    by learnerSessionProvenance (services/holiday-target.ts) — shipped by
 *    BX08, frozen by IX03. The child's copy never carries a level field.
 * ========================================================================= */

export const BREAK_TARGET_MODES = ["holiday_prep", "summer_bridge"] as const;
export type BreakTargetMode = (typeof BREAK_TARGET_MODES)[number];

export const NEXT_TERM_SOURCES = ["teacher_syllabus", "skill_graph"] as const;
export type NextTermSource = (typeof NEXT_TERM_SOURCES)[number];

/** How brain-svc chose the preview band (pacing_engine.py PREVIEW_BASIS_*). */
export const PREVIEW_BASES = ["delivery_level", "enrolled_grade_assumed", "terminal", "unresolvable"] as const;
export type PreviewBasis = (typeof PREVIEW_BASES)[number];

/** Adult-only level fields: dropped from every learner copy of the break blocks. */
export const BREAK_LEVEL_FIELDS = ["previewBand", "deliveryLevel", "enrolledGrade", "capped", "basis"] as const;

/** The child-facing goal line on a break day (adaptive-lesson-planner.ts breakPreviewGoal). */
export const BREAK_PREVIEW_GOAL_PREFIX = "A head start on what's next: ";

export interface LessonBreakProvenancePayload {
  breakTarget: {
    mode: BreakTargetMode;
    nextTermSource: NextTermSource | null;
    breakId: string | null;
    /** YYYY-MM-DD */
    firstSchoolDay: string | null;
  };
  /** Present when the planner walked the preview (BreakPreviewRecord minus the level fields). */
  breakPreview?: { mode: string | null; nextTermSource: string | null; classClaimAllowed: boolean };
}

/**
 * The PERSISTED adult record (lesson_sessions.curriculum_provenance
 * .breakTarget; brain-svc _BREAK_TARGET_PROVENANCE_KEYS). No adult route
 * serves it yet — documented for the teacher/parent views a later prompt adds.
 */
export interface BreakTargetProvenanceAdultRecord {
  mode: BreakTargetMode;
  previewBand: string | null;
  deliveryLevel: string | null;
  enrolledGrade: string | null;
  capped: boolean;
  basis: PreviewBasis | null;
  nextTermSource: NextTermSource | null;
  breakId: string | null;
  firstSchoolDay: string | null;
}

/** Frozen by IX03 — the break blocks inside the learner copy of curriculumProvenance (BX08). */
export const FIXTURE_LESSON_BREAK_PROVENANCE: LessonBreakProvenancePayload = {
  breakTarget: {
    mode: "holiday_prep",
    nextTermSource: "teacher_syllabus",
    breakId: "77777777-7777-4777-8777-777777777777",
    firstSchoolDay: "2026-12-30",
  },
  breakPreview: { mode: "holiday_prep", nextTermSource: "teacher_syllabus", classClaimAllowed: true },
};

/** Frozen by IX03 — the persisted adult break-target record (BX08). */
export const FIXTURE_BREAK_TARGET_PROVENANCE_ADULT: BreakTargetProvenanceAdultRecord = {
  mode: "holiday_prep",
  previewBand: "4",
  deliveryLevel: "3",
  enrolledGrade: "5",
  capped: false,
  basis: "delivery_level",
  nextTermSource: "teacher_syllabus",
  breakId: "77777777-7777-4777-8777-777777777777",
  firstSchoolDay: "2026-12-30",
};

/* =========================================================================
 * 10. answerWithholding on tutor and homework replies (tutor-svc)
 *     POST /api/tutors/homework/session/:sessionId/message
 *     (routes/homework.ts) and POST /api/tutor/session/:sessionId/message
 *     (routes/chat.ts) — shipped by BX07, frozen by IX03. Clients get the
 *     outcome and validator version only — never codes, never the key.
 * 11. The homework help-ladder rung (BX07, server-derived — deriveRung).
 * ========================================================================= */

export const ANSWER_WITHHOLDING_VERSION = "answer-withholding/1" as const;

/** pass: served as written · rewrite: the regenerated reply · block: the deterministic ladder step. */
export const ANSWER_WITHHOLDING_OUTCOMES = ["pass", "rewrite", "block"] as const;
export type AnswerWithholdingOutcome = (typeof ANSWER_WITHHOLDING_OUTCOMES)[number];

/** The required responsible-AI policy verdict on a homework reply (G06). */
export const HOMEWORK_POLICY_OUTCOMES = ["not_applicable", "unavailable", "pass", "deny"] as const;
export type HomeworkPolicyOutcome = (typeof HOMEWORK_POLICY_OUTCOMES)[number];

/**
 * submitted an answer → review_chat; assistant turns already served on this
 * problem 0 → reread, 1–2 → prompt, ≥3 → scaffold (a parallel worked example
 * with a DIFFERENT answer may be shown).
 */
export const HELP_LADDER_RUNGS = ["reread", "prompt", "scaffold", "review_chat"] as const;
export type HelpLadderRung = (typeof HELP_LADDER_RUNGS)[number];

export interface AnswerWithholdingPayload {
  outcome: AnswerWithholdingOutcome;
  version: typeof ANSWER_WITHHOLDING_VERSION;
}

/** Metered (Free) sessions only. */
export interface TutorUsagePayload {
  remainingSeconds: number | null;
  warningLevel?: string;
  exhausted?: boolean;
}

export interface HomeworkHelpReplyPayload {
  response: string;
  /** An aivo-* model id, or "deterministic" — never rendered to the child. */
  model: string;
  messageCount: number;
  integrityGated?: true;
  policyOutcome: HomeworkPolicyOutcome;
  /** "answer-withholding/1" | "responsible-ai-svc" — never rendered. */
  policyEnforcedBy?: string;
  answerWithholding: AnswerWithholdingPayload;
  rung: HelpLadderRung;
  usage?: TutorUsagePayload;
}

/** The safety route (no model call): neither answerWithholding nor rung. */
export interface HomeworkHelpSafetyReplyPayload {
  response: string;
  safetyRoute: true;
  learnerId: string;
  messageCount: number;
}

/** Tutor chat carries no rung (the ladder card is homework-only). */
export interface TutorChatReplyPayload {
  response: string;
  model: string;
  messageCount: number;
  answerWithholding: AnswerWithholdingPayload;
  usage?: TutorUsagePayload;
}

/** Frozen by IX03 — a homework reply that was withheld: the scaffold rung's parallel example. */
export const FIXTURE_HOMEWORK_HELP_REPLY: HomeworkHelpReplyPayload = {
  response: "Here's one like it: 6 × 8 = 48. Now try yours the same way — what's your first step?",
  model: "deterministic",
  messageCount: 8,
  integrityGated: true,
  policyOutcome: "unavailable",
  policyEnforcedBy: "answer-withholding/1",
  answerWithholding: { outcome: "block", version: "answer-withholding/1" },
  rung: "scaffold",
};

/** Frozen by IX03 — the deterministic safety line (never a model call). */
export const FIXTURE_HOMEWORK_HELP_SAFETY_REPLY: HomeworkHelpSafetyReplyPayload = {
  response:
    "Thank you for telling me — that took courage. Some feelings are too big to carry alone, so a grown-up you trust is being told right now, and they will check in with you as soon as they can. Right now, would a calm break together help?",
  safetyRoute: true,
  learnerId: "11111111-1111-4111-8111-111111111111",
  messageCount: 2,
};

/** Frozen by IX03 — a tutor chat reply the server withheld. */
export const FIXTURE_TUTOR_CHAT_REPLY: TutorChatReplyPayload = {
  response: "What do you already know from the problem? Try writing down the numbers or words that matter most.",
  model: "deterministic",
  messageCount: 4,
  answerWithholding: { outcome: "block", version: "answer-withholding/1" },
};

/* =========================================================================
 * 12. GET /api/learning/teacher/classes/:classroomId/objective-coverage
 *     ?subject=&week=YYYY-MM-DD&include=students  (learning-svc)
 *     services/learning-svc/src/routes/teacher-objective-coverage.ts —
 *     NEW in IX03 (FX06 item 3, "taught vs labelled"). Lead teacher or an
 *     active co-teacher only. `deliveryBand` appears ONLY inside that
 *     child's own building_toward cell; the class view gets counts only.
 * ========================================================================= */

export const OBJECTIVE_COVERAGE_STATES = ["taught", "building_toward", "practice_only", "not_started"] as const;
export type ObjectiveCoverageState = (typeof OBJECTIVE_COVERAGE_STATES)[number];

export const OBJECTIVE_COVERAGE_SOURCES = ["weekly_plan", "syllabus_unit"] as const;
export type ObjectiveCoverageSource = (typeof OBJECTIVE_COVERAGE_SOURCES)[number];

export interface ObjectiveCoverageObjective {
  /** `wp:<planId>:<orderIndex>` for a weekly plan; the objective uuid for a syllabus unit. */
  objectiveKey: string;
  objectiveId: string | null;
  text: string;
  mappingStatus: ObjectiveMappingStatus | null;
  steering: boolean;
  /** Class counts — no ids, no levels. */
  counts: Record<ObjectiveCoverageState, number>;
}

export interface ObjectiveCoverageCell {
  objectiveKey: string;
  state: ObjectiveCoverageState;
  /** The child's own delivery band — ONLY on a building_toward cell, else null. */
  deliveryBand: string | null;
  inProgress: boolean;
  /** ISO instant of the session that decided the cell; null when not started. */
  lastSessionAt: string | null;
}

export interface ObjectiveCoverageStudentRow {
  learnerId: string;
  displayName: string;
  cells: ObjectiveCoverageCell[];
}

export interface ObjectiveCoveragePayload {
  classroomId: string;
  subject: string;
  week: { start: string; end: string; timezone: string };
  objectiveSource: ObjectiveCoverageSource | null;
  reason: "no_class_objective_this_week" | null;
  objectives: ObjectiveCoverageObjective[];
  /** false ⇒ students is null: a class display can never render rows. */
  studentRowsVisible: boolean;
  students: ObjectiveCoverageStudentRow[] | null;
}

const FIXTURE_CLASSROOM_ID = "88888888-8888-4888-8888-888888888888";
const FIXTURE_PLAN_ID = "99999999-9999-4999-8999-999999999999";

/** Frozen by IX03 — include=students: one child taught, one building toward it. */
export const FIXTURE_TEACHER_OBJECTIVE_COVERAGE: ObjectiveCoveragePayload = {
  classroomId: FIXTURE_CLASSROOM_ID,
  subject: "math",
  week: { start: "2026-10-26", end: "2026-10-30", timezone: "America/Chicago" },
  objectiveSource: "weekly_plan",
  reason: null,
  objectives: [
    {
      objectiveKey: `wp:${FIXTURE_PLAN_ID}:0`,
      objectiveId: FIXTURE_OBJECTIVE_CONFIRMED_ID,
      text: "Fluently add and subtract multi-digit whole numbers (4.NBT.B.4)",
      mappingStatus: "confirmed",
      steering: true,
      counts: { taught: 1, building_toward: 1, practice_only: 0, not_started: 0 },
    },
  ],
  studentRowsVisible: true,
  students: [
    {
      learnerId: "11111111-1111-4111-8111-111111111111",
      displayName: "Ava",
      cells: [
        { objectiveKey: `wp:${FIXTURE_PLAN_ID}:0`, state: "building_toward", deliveryBand: "3", inProgress: false, lastSessionAt: "2026-10-27T15:04:05.000Z" },
      ],
    },
    {
      learnerId: "12121212-1212-4121-8121-121212121212",
      displayName: "Ben",
      cells: [
        { objectiveKey: `wp:${FIXTURE_PLAN_ID}:0`, state: "taught", deliveryBand: null, inProgress: false, lastSessionAt: "2026-10-27T14:31:00.000Z" },
      ],
    },
  ],
};

/** Frozen by IX03 — no include: the same envelope with counts only. */
export const FIXTURE_CLASS_OBJECTIVE_COVERAGE: ObjectiveCoveragePayload = {
  ...FIXTURE_TEACHER_OBJECTIVE_COVERAGE,
  studentRowsVisible: false,
  students: null,
};

/** Frozen by IX03 — no weekly plan and no paced syllabus unit this week. */
export const FIXTURE_OBJECTIVE_COVERAGE_NO_OBJECTIVE: ObjectiveCoveragePayload = {
  classroomId: FIXTURE_CLASSROOM_ID,
  subject: "math",
  week: { start: "2026-10-26", end: "2026-11-01", timezone: "America/Chicago" },
  objectiveSource: null,
  reason: "no_class_objective_this_week",
  objectives: [],
  studentRowsVisible: false,
  students: null,
};

/* =========================================================================
 * 13. GET /api/tutors/learners/:learnerId/answer-requests?days=7&sessionId=
 *     (tutor-svc) services/tutor-svc/src/routes/answer-requests.ts — NEW in
 *     IX03 (FX09 item 4: "Asked for the answer {n} times; got guidance
 *     instead", n = totals.guidanceServed). Counts only — the child's words
 *     never leave the server. Guardian or the child's teacher only.
 * ========================================================================= */

export const ANSWER_REQUEST_SURFACES = ["homework_chat", "tutor_chat"] as const;
export type AnswerRequestSurface = (typeof ANSWER_REQUEST_SURFACES)[number];

export const ANSWER_REQUEST_CLASSIFIER_VERSION = "answer-request/1" as const;

export interface AnswerRequestTally {
  /** Child turns the deterministic classifier read as "give me the answer". */
  answerRequests: number;
  /** …of those, the ones a reply the server VERIFIED withheld the answer followed
   *  (rewritten / replaced, or a pass re-checked against the problem's key). */
  guidanceServed: number;
  /** …of those, replies whose first draft was rewritten or replaced (adult detail). */
  repliesWithheld: number;
}

export interface AnswerRequestCountsPayload {
  learnerId: string;
  /** ISO instants; days null when a sessionId was given. */
  window: { days: number | null; from: string; to: string };
  classifierVersion: typeof ANSWER_REQUEST_CLASSIFIER_VERSION;
  validatorVersion: typeof ANSWER_WITHHOLDING_VERSION;
  surfaces: AnswerRequestSurface[];
  totals: AnswerRequestTally;
  bySurface: Record<AnswerRequestSurface, AnswerRequestTally & { sessions: number }>;
  sessions: Array<AnswerRequestTally & { sessionId: string; surface: AnswerRequestSurface; startedAt: string }>;
}

/** Frozen by IX03 — ?days=7 over both surfaces. */
export const FIXTURE_ANSWER_REQUEST_COUNTS: AnswerRequestCountsPayload = {
  learnerId: "11111111-1111-4111-8111-111111111111",
  window: { days: 7, from: "2026-10-19T15:00:00.000Z", to: "2026-10-26T15:00:00.000Z" },
  classifierVersion: "answer-request/1",
  validatorVersion: "answer-withholding/1",
  surfaces: ["homework_chat", "tutor_chat"],
  totals: { answerRequests: 7, guidanceServed: 7, repliesWithheld: 6 },
  bySurface: {
    homework_chat: { sessions: 1, answerRequests: 5, guidanceServed: 5, repliesWithheld: 5 },
    tutor_chat: { sessions: 1, answerRequests: 2, guidanceServed: 2, repliesWithheld: 1 },
  },
  sessions: [
    { sessionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", surface: "homework_chat", startedAt: "2026-10-26T14:10:00.000Z", answerRequests: 5, guidanceServed: 5, repliesWithheld: 5 },
    { sessionId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", surface: "tutor_chat", startedAt: "2026-10-25T16:40:00.000Z", answerRequests: 2, guidanceServed: 2, repliesWithheld: 1 },
  ],
};

/** Frozen by IX03 — ?sessionId=: one session row, the other surface all zeros. */
export const FIXTURE_ANSWER_REQUEST_COUNTS_SESSION: AnswerRequestCountsPayload = {
  ...FIXTURE_ANSWER_REQUEST_COUNTS,
  window: { days: null, from: "2026-10-26T14:10:00.000Z", to: "2026-10-26T15:00:00.000Z" },
  totals: { answerRequests: 5, guidanceServed: 5, repliesWithheld: 5 },
  bySurface: {
    homework_chat: { sessions: 1, answerRequests: 5, guidanceServed: 5, repliesWithheld: 5 },
    tutor_chat: { sessions: 0, answerRequests: 0, guidanceServed: 0, repliesWithheld: 0 },
  },
  sessions: [FIXTURE_ANSWER_REQUEST_COUNTS.sessions[0]!],
};
