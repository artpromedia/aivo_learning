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
