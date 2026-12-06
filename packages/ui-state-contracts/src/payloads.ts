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
  "sufficient",
  "provisional",
  "insufficient_items",
  "not_measured",
  "deferred",
  "observation",
] as const;
export type BaselinePlacementStatus = (typeof BASELINE_PLACEMENT_STATUSES)[number];

export interface BaselineSubjectPlacement {
  /** Canonical subject key (ACADEMIC_PLACEMENT_SUBJECT_KEYS + social/speech). */
  subjectKey: string;
  /** Owning tutor slug; null when the subject maps to no tutor. */
  tutorSlug: string | null;
  status: BaselinePlacementStatus;
  /** C5: machine reason clarifying provisional / insufficient_items / not_measured / deferred; null otherwise. */
  reason: string | null;
  /** Serving band; the enrolled grade for backfills; NEVER a band for SEL/Speech (null). */
  deliveryBand: string | null;
  /** 0..1, only on θ-measured ("sufficient" or "provisional") rows; null otherwise. */
  confidence: number | null;
  /** independent + supported items the run served for this subject. */
  itemsSeen: number;
  /**
   * K-T4: the language this subject was measured in ("en", "es", …); "en"
   * for a baseline finalized before K-T4; null when the subject was never
   * measured, deferred, or on SEL/Speech rows.
   */
  measuredInLanguage: string | null;
}

export interface BaselinePlacementsPayload {
  learnerId: string;
  gradeBand: string | null;
  /** ISO instant of the run's own completion; null before any baseline. */
  baselineCompletedAt: string | null;
  placements: BaselineSubjectPlacement[];
  /**
   * K1 (additive): the band the learner was MEASURED at —
   * `measured_band_extended ?? delivery_level ?? gradeBand`. "PRE_K" while
   * the PreK observational interim serves K; the grade band once a
   * school-grade baseline replaced it.
   */
  measuredBand: string | null;
  /** K1: the per-subject placement status map as stored (`delivery_levels_status`). */
  deliveryLevelsStatus: Record<string, string>;
  /** K1: set once a school-grade finalize replaced the PreK interim; null otherwise. */
  transitionedFromPreK: { at: string; prekObservationStatuses: Record<string, string> } | null;
  /** K1: `delivery_level_source` ("baseline_theta", "prek_observational_interim", …); null before any placement. */
  placementSource: string | null;
}

/** Frozen by IX01 — GET /api/baseline/:learnerId/placements (BX02; K1 & C5 additive fields). */
export const FIXTURE_BASELINE_PLACEMENTS: BaselinePlacementsPayload = {
  learnerId: "11111111-1111-4111-8111-111111111111",
  gradeBand: "4",
  baselineCompletedAt: "2026-10-01T15:04:05.000Z",
  measuredBand: "4",
  deliveryLevelsStatus: {
    math: "sufficient",
    reading: "sufficient",
    science: "provisional",
    writing: "insufficient_items",
    coding: "not_measured",
    geography: "deferred",
    social: "observation",
    speech: "not_measured",
  },
  transitionedFromPreK: null,
  placementSource: "baseline_theta",
  placements: [
    // K-T4: math measured in Spanish (its items reviewed in es); the others in English.
    { subjectKey: "math", tutorSlug: "nova", status: "sufficient", reason: null, deliveryBand: "3", confidence: 0.72, itemsSeen: 9, measuredInLanguage: "es" },
    { subjectKey: "reading", tutorSlug: "sage", status: "sufficient", reason: null, deliveryBand: "4", confidence: 0.68, itemsSeen: 8, measuredInLanguage: "en" },
    { subjectKey: "writing", tutorSlug: "sage", status: "insufficient_items", reason: "below_min_items", deliveryBand: "4", confidence: null, itemsSeen: 2, measuredInLanguage: "en" },
    { subjectKey: "science", tutorSlug: "spark", status: "provisional", reason: "se_above_stop", deliveryBand: "4", confidence: 0.42, itemsSeen: 6, measuredInLanguage: "en" },
    { subjectKey: "coding", tutorSlug: "pixel", status: "not_measured", reason: "no_items_in_bank", deliveryBand: "4", confidence: null, itemsSeen: 0, measuredInLanguage: null },
    { subjectKey: "geography", tutorSlug: "atlas", status: "deferred", reason: "bank_cannot_measure_grade", deliveryBand: "4", confidence: null, itemsSeen: 0, measuredInLanguage: null },
    // SEL/Speech: governed observation evidence only — never a band, never a θ.
    { subjectKey: "social", tutorSlug: "harmony", status: "observation", reason: null, deliveryBand: null, confidence: null, itemsSeen: 0, measuredInLanguage: null },
    { subjectKey: "speech", tutorSlug: "echo", status: "not_measured", reason: "no_reviewed_speech_tasks", deliveryBand: null, confidence: null, itemsSeen: 0, measuredInLanguage: null },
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
  /** C10: a deployment configured to generate lessons, held by the kill switch. */
  lesson_generation_paused: 503,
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

/**
 * 503 — generated-lesson reserve: the fresh generation failed (or missed its
 * deadline) and no reserve lesson matched, so the explicit "preparing" state
 * names up to three subjects that CAN start now (`readyTutors`): a subject
 * with a ready reserve lesson (its next lesson title) or a healthy fresh path
 * (title null). Optional: absent when none can.
 */
export const FIXTURE_PREPARE_UNAVAILABLE_WITH_READY_TUTORS = {
  error: "lesson_generation_unavailable",
  code: "lesson_generation_unavailable",
  retryable: true,
  state: "preparing",
  reason: "fresh_deadline_exceeded",
  serveState: "withheld",
  readyTutors: [
    { tutorSlug: "nova", subject: "Math", nextLessonTitle: "Compare fractions with the same numerator" },
    { tutorSlug: "sage", subject: "ELA", nextLessonTitle: null },
  ],
} as const;

/**
 * 200 — generated-lesson reserve: a lesson generated AHEAD for this learner
 * (same generator, gates and answer isolation as a fresh one), served because
 * the fresh generation failed or ran past its deadline. Clients render it
 * exactly like `serveState: "fresh"`; only adult surfaces label the
 * provenance ("Prepared ahead (generated)", with the generated date from
 * `servingReceipt.contentGeneratedAt`). The normal prepare body otherwise
 * (lesson, sessionId, renderProfile, … elided here).
 */
export const FIXTURE_PREPARE_RESERVE_SERVED = {
  status: "ready",
  sessionId: "33333333-3333-4333-8333-333333333333",
  contentSource: "generated",
  generationMode: "llm_required",
  serveState: "reserve",
  servedStage: "lesson",
  servingReceipt: {
    origin: "reserve_generation",
    reserveItemId: "44444444-4444-4444-8444-444444444444",
    generationId: "55555555-5555-4555-8555-555555555555",
    contentHash: "sha256:9f2c4e1b7a3d5f60812e4c9b7d1a3f5e6c8b0d2f4a6e8c0b2d4f6a8c0e2b4d6f",
    contentGeneratedAt: "2026-11-23T02:14:00.000Z",
  },
} as const;

/** Adult provenance label for a reserve serve (teacher / parent / admin lesson detail). Never shown to a learner. */
export const RESERVE_PROVENANCE_LABEL = "Prepared ahead (generated)" as const;

/**
 * 503 — C10: lesson generation is PAUSED (a deployment configured for an llm
 * mode with the incident kill switch engaged). Distinct from the "preparing"
 * 503 above: no generation was attempted, no session row exists, nothing was
 * charged or scored, and no authored lesson is served in its place. Retryable
 * later, not immediately. `resume` is present only when the learner has a
 * saved session for this tutor; resuming it still works while paused.
 * `languageState` (the usual prepare block) is also present on the wire.
 */
export const FIXTURE_PREPARE_LESSON_GENERATION_PAUSED = {
  error: "lesson_generation_paused",
  code: "lesson_generation_paused",
  retryable: true,
  state: "paused",
  reason: "generation_paused",
  resume: {
    sessionId: "22222222-2222-4222-8222-222222222222",
    stepIndex: 1,
    lessonTitle: "Put fractions on a number line",
    savedAt: "2026-11-24T10:00:00.000Z",
    assignmentVersion: null,
  },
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

/** B01 (F02): structured per-tutor readiness. `preparing` is only emitted
 * when a durable preparation record exists for this learner+tutor+objective. */
export const TUTOR_READINESS_V2_STATES = [
  "ready",
  "practice_only",
  "preparing",
  "unavailable",
  "locked",
] as const;
export type TutorReadinessV2State = (typeof TUTOR_READINESS_V2_STATES)[number];

export const TUTOR_READINESS_V2_REASONS = [
  "not_entitled",
  "no_inventory",
  "objective_unaligned",
  "model_unqualified",
  "support_not_ready",
  "baseline_required",
  "consent_required",
  /** The lesson serves with placement deferred: the bank cannot measure the enrolled grade yet. */
  "placement_deferred",
] as const;
export type TutorReadinessV2Reason = (typeof TUTOR_READINESS_V2_REASONS)[number];

export interface TutorReadinessV2 {
  state: TutorReadinessV2State;
  reasons: TutorReadinessV2Reason[];
  entitlement: "entitled" | "not_entitled";
  inventory: "authored" | "certified" | "generated_eligible" | "none";
  /** From the learner's REAL next target (their durable mastery evidence). */
  objective: { id: string; version: string | null; title: string } | null;
  nextBasis: "learner_evidence" | "fresh_start";
  preparation: {
    requestId: string;
    status: "requested" | "running" | "ready" | "failed" | "outdated";
    updatedAt: string;
  } | null;
  asOf: string;
  etag: string;
  /**
   * Generated-lesson reserve, ADULT callers only (never on the learner's own
   * read): school days of generated lessons ready ahead for this subject, and
   * when the oldest was generated. Under llm_required `state` is `ready` only
   * when the fresh path is healthy or a reserve lesson is ready.
   */
  reserve?: { readyDays: number; oldestCreatedAt: string | null };
}

export interface TutorReadinessEntry {
  readiness: TutorReadinessState;
  nextLessonTitle: string | null;
  deliveryBand: string | null;
  readinessV2: TutorReadinessV2;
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
  /**
   * C10 (additive, optional): present ONLY while lesson generation is paused.
   * A fresh lesson prepare then answers 503 `lesson_generation_paused`
   * whatever the per-tutor readiness says; saved sessions still resume.
   */
  lessonServing?: { state: "paused"; code: "lesson_generation_paused"; retryable: true };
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
    nova: {
      readiness: "ready",
      nextLessonTitle: "Put fractions on a number line",
      deliveryBand: "3",
      readinessV2: {
        state: "ready",
        reasons: [],
        entitlement: "entitled",
        inventory: "authored",
        objective: { id: "ccss-math.3.NF.A.2", version: null, title: "Put fractions on a number line" },
        nextBasis: "learner_evidence",
        preparation: null,
        asOf: "2026-10-30T12:00:00.000Z",
        etag: "2f6e1a9b8c0d4e71",
      },
    },
    sage: {
      readiness: "practice_only",
      nextLessonTitle: "Main idea and details",
      deliveryBand: "4",
      readinessV2: {
        state: "practice_only",
        reasons: ["objective_unaligned"],
        entitlement: "entitled",
        inventory: "generated_eligible",
        objective: { id: "ccss-ela.4.RI.2", version: null, title: "Determine the main idea" },
        nextBasis: "learner_evidence",
        preparation: null,
        asOf: "2026-10-30T12:00:00.000Z",
        etag: "91c3b2a4d5e6f708",
      },
    },
    pixel: {
      readiness: "preparing",
      nextLessonTitle: "Loops that repeat",
      deliveryBand: "4",
      readinessV2: {
        state: "preparing",
        reasons: [],
        entitlement: "entitled",
        inventory: "generated_eligible",
        objective: { id: "csta.1B-AP-10", version: null, title: "Loops that repeat" },
        nextBasis: "fresh_start",
        preparation: {
          requestId: "22222222-2222-4222-8222-222222222222",
          status: "running",
          updatedAt: "2026-10-30T11:58:00.000Z",
        },
        asOf: "2026-10-30T12:00:00.000Z",
        etag: "7a8b9c0d1e2f3a4b",
      },
    },
    muse: {
      readiness: "none",
      nextLessonTitle: null,
      deliveryBand: "4",
      readinessV2: {
        state: "unavailable",
        reasons: ["no_inventory"],
        entitlement: "entitled",
        inventory: "none",
        objective: null,
        nextBasis: "fresh_start",
        preparation: null,
        asOf: "2026-10-30T12:00:00.000Z",
        etag: "c1d2e3f4a5b6c7d8",
      },
    },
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
  /**
   * Present when the planner walked the preview (BreakPreviewRecord minus the
   * level fields). `classClaimAllowed` is the copy rule's verdict
   * (learnerSessionProvenance) and is ALWAYS false on a break day, so the
   * type is the literal `false`: no client can branch on `true` (FX-backend C2).
   */
  breakPreview?: { mode: string | null; nextTermSource: string | null; classClaimAllowed: false };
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

/**
 * Frozen by IX03 — the break blocks inside the learner copy of
 * curriculumProvenance (BX08). Corrected in FX-backend: breakPreview read
 * `classClaimAllowed: true`; the server sends `false` on every break day.
 */
export const FIXTURE_LESSON_BREAK_PROVENANCE: LessonBreakProvenancePayload = {
  breakTarget: {
    mode: "holiday_prep",
    nextTermSource: "teacher_syllabus",
    breakId: "77777777-7777-4777-8777-777777777777",
    firstSchoolDay: "2026-12-30",
  },
  breakPreview: { mode: "holiday_prep", nextTermSource: "teacher_syllabus", classClaimAllowed: false },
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

/**
 * The structured coaching action behind a homework reply (work order C2,
 * tutor-svc lib/homework-coaching.ts). `response` stays what a client
 * renders — it is the validated text projection of `coaching.action`. A
 * client gets the versions, what was served and, only when a model action
 * was served, that action's six checked fields: never violation codes,
 * never the key.
 */
export const HOMEWORK_COACHING_SCHEMA_VERSION = "homework-coaching-action/1" as const;
export const HOMEWORK_COACHING_ADAPTER_VERSION = "homework-coaching-adapter/1" as const;

export const HOMEWORK_COACHING_ACTIONS = ["clarify", "ask", "cue", "parallel_example", "check_step", "transfer"] as const;
export type HomeworkCoachingActionKind = (typeof HOMEWORK_COACHING_ACTIONS)[number];

/**
 * pass: the model's first action · rewrite: its one regenerated action ·
 * neutral_cue: no model action — a reviewed line was served instead ·
 * unavailable: only on the 503 homework_chat_unavailable body.
 */
export const HOMEWORK_COACHING_OUTCOMES = ["pass", "rewrite", "neutral_cue", "unavailable"] as const;
export type HomeworkCoachingOutcome = (typeof HOMEWORK_COACHING_OUTCOMES)[number];

export const HOMEWORK_COACHING_SOURCES = ["model", "reviewed_cue", "safety_line"] as const;
export type HomeworkCoachingSource = (typeof HOMEWORK_COACHING_SOURCES)[number];

/** Exactly the six fields of the homework-coaching-action/1 JSON Schema. */
export interface HomeworkCoachingActionPayload {
  action: HomeworkCoachingActionKind;
  item_id: string;
  work_ref: string | null;
  /** At most 180 characters; may be empty. */
  feedback: string;
  /** 1–220 characters: the one thing the learner is asked to do next. */
  question: string;
  /** Set only for `parallel_example`: the id of a server-approved example. */
  example_ref: string | null;
}

export interface HomeworkCoachingPayload {
  schemaVersion: typeof HOMEWORK_COACHING_SCHEMA_VERSION;
  adapterVersion: typeof HOMEWORK_COACHING_ADAPTER_VERSION;
  outcome: HomeworkCoachingOutcome;
  source: HomeworkCoachingSource;
  /** The server's id of the current item and its version. */
  itemId: string;
  /** null unless `source` is "model". */
  action: HomeworkCoachingActionPayload | null;
  /**
   * C3: the example of a served `parallel_example` action. Present ONLY
   * when the release decision cleared it against this item; absent
   * otherwise (there is no "false, with text" form).
   */
  example?: HomeworkVerifiedExamplePayload;
}

/**
 * An example a client may put in front of the learner (work order C3): the
 * release decision homework-release/1 cleared exactly this text against
 * this item — skill, facts, source context and outcome — together with the
 * hints already displayed for it. The one client rule, for a chat turn's
 * paired example and for a worksheet example card alike: no
 * `disclosureVerified: true`, no example on screen, in audio or in an
 * accessible label.
 */
export interface HomeworkVerifiedExamplePayload {
  /** A chat turn's `coaching.action.example_ref`, or a worksheet card's id (the Homework Studio domain key). */
  exampleId: string;
  text: string;
  disclosureVerified: true;
}

/**
 * What was cleared for a homework reply (work order C3, tutor-svc
 * lib/homework-release.ts): the release decision homework-release/1 was
 * made on exactly the text in `response`, for this item and version,
 * together with the hints already displayed for it on any device.
 *
 * A client renders, speaks, captions and labels THAT text and nothing
 * else: a spoken form, a caption or an accessible label of a helper turn
 * is the released string (`textDigest` is `sha256:` + the first 16 hex of
 * its SHA-256, to check a derived form against). `verdict` "neutral_cue"
 * means a reviewed line was served in place of a candidate that was not
 * released. Never reason codes, never the key.
 */
export const HOMEWORK_RELEASE_VERSION = "homework-release/1" as const;

export const HOMEWORK_RELEASE_CHANNELS = [
  "chat_text",
  "card_static",
  "card_dynamic",
  "hint",
  "transcript",
  "caption",
  "tts",
  "accessible_label",
  "suggested_reply",
  "paired_example",
  "replay",
] as const;
export type HomeworkReleaseChannel = (typeof HOMEWORK_RELEASE_CHANNELS)[number];

export const HOMEWORK_RELEASE_VERDICTS = ["released", "neutral_cue"] as const;
export type HomeworkReleaseVerdict = (typeof HOMEWORK_RELEASE_VERDICTS)[number];

export interface HomeworkReleasePayload {
  version: typeof HOMEWORK_RELEASE_VERSION;
  verdict: HomeworkReleaseVerdict;
  /** The server's id of the item and its version the text was cleared for. */
  itemId: string;
  /** The channels the text is cleared for. */
  channels: HomeworkReleaseChannel[];
  textDigest: string;
}

/**
 * Which client example cards are cleared for each homework item (work order
 * C3): `exampleCards` on the session start, resume and state responses of
 * tutor-svc (POST /api/tutors/homework/session/start, GET
 * /api/tutors/homework/session/:sessionId/state). Decisions are made
 * server-side against the item and its server-held key.
 *
 * A worked-example card (the client's Homework Studio domain key) is shown,
 * spoken or labelled for an item only when `items[itemNumber].examples`
 * holds an entry whose `exampleId` is that card's id — the same verified
 * shape as a chat turn's `coaching.example` — AND `registry` is the card set
 * the client was built with. Otherwise the client shows its neutral
 * question (`fallback.text` is the server's reviewed one) — never an example.
 */
export const HOMEWORK_EXAMPLE_CARDS_REGISTRY_VERSION = "homework-example-cards/3" as const;

export interface HomeworkExampleCardReleasePayload {
  version: typeof HOMEWORK_RELEASE_VERSION;
  registry: string;
  fallback: { kind: "neutral_question"; text: string };
  /** Keyed by item number (the problem's `problem_number`, as a string). */
  items: Record<
    string,
    {
      itemId: string;
      /**
       * The worked-example cards cleared for this item. `exampleId` is the
       * card id; `text` is the card's example line as the server holds it.
       * The decision covered the whole panel (badge, example, steps, note,
       * organizer) as one presentation.
       */
      examples: HomeworkVerifiedExamplePayload[];
      /** Card ids whose guided prompts and work-notes label / placeholder are cleared. */
      guided: string[];
      /** Card ids whose one-tap coach prompts are cleared. */
      suggestedReplies: string[];
    }
  >;
}

/** Metered (Free) sessions only. */
export interface TutorUsagePayload {
  remainingSeconds: number | null;
  warningLevel?: string;
  exhausted?: boolean;
}

export interface HomeworkLearnerContextPayload {
  profileState: "approved" | "stale" | "unavailable";
  profileRevisionId: string | null;
  functioningLevel: string;
  accessSettings: {
    responseMethod: string | null;
    aac: boolean;
    readAloud: boolean;
    extendedTime: boolean;
    breaks: string | null;
  };
  accessPlan: {
    stepSize: unknown;
    choiceCount: unknown;
    hintPolicy: unknown;
    breakPolicy: unknown;
    responseMode: unknown;
    audioSupport: unknown;
    examplesRequired: unknown;
    estimatedSessionLengthMinutes: unknown;
  } | null;
  deliveryBand: { band: string | null; source: "subject" | "aggregate" | "none"; subject: string };
  instructionLanguage: string | null;
}

/**
 * The authorized solution reveal of the Homework Helper (CR-F,
 * homework-solution-reveal/1; tutor-svc lib/homework-solution-reveal.ts).
 *
 * The helper stays Socratic: chat, hints, cards and speech never give the
 * answer. A reveal is a SEPARATE action a learner takes
 * (POST /api/tutors/homework/session/:sessionId/solution-reveal), and the
 * server accepts it only when its own records say the learner submitted their
 * own attempt on the question and used all the hints for it. A chat message
 * never triggers it.
 *
 * `state` is all a client is told while a reveal is not available:
 * `keep_going`. Never which condition is missing. A client shows the "show me
 * the solution" control only when `available` is true, and shows a revealed
 * solution only from `revealed`.
 */
export const HOMEWORK_SOLUTION_REVEAL_CONTRACT = "homework-solution-reveal/1" as const;

export const HOMEWORK_SOLUTION_REVEAL_STATES = ["keep_going", "available", "revealed"] as const;
export type HomeworkSolutionRevealState = (typeof HOMEWORK_SOLUTION_REVEAL_STATES)[number];

/**
 * How far the shown answer was checked. A client must be able to tell a
 * learner which of these applies, and must never present `unverified` or
 * `not_applicable` as checked.
 *
 * key_match: it is an answer key of authoritative origin (a teacher's or an
 * item bank's; none reaches this path today) · solver_verified: it is a
 * deterministic solver's result · cross_checked: there was no ground truth,
 * and an independent answer the solution never saw agrees with it (the
 * answer stored when the worksheet was adapted, or a second generation) ·
 * unverified: no ground truth and no agreement · not_applicable: the question
 * has no single right answer; the payload is one example approach, not the
 * answer.
 */
export const HOMEWORK_SOLUTION_VERIFICATIONS = ["key_match", "solver_verified", "cross_checked", "unverified", "not_applicable"] as const;
export type HomeworkSolutionVerification = (typeof HOMEWORK_SOLUTION_VERIFICATIONS)[number];

export const HOMEWORK_SOLUTION_BASES = [
  "server_key",
  "deterministic_solver",
  "stored_answer_agreed",
  "independent_generation_agreed",
  "independent_generation_disagreed",
  "independent_check_unavailable",
  "open_task_example_approach",
] as const;
export type HomeworkSolutionBasis = (typeof HOMEWORK_SOLUTION_BASES)[number];

/** worked: steps that arrive at the answer · method_explanation: a short method written for the known answer · answer_only: no steps · outline: an example approach to an open task. */
export const HOMEWORK_SOLUTION_STEPS_BASES = ["worked", "method_explanation", "answer_only", "outline"] as const;
export type HomeworkSolutionStepsBasis = (typeof HOMEWORK_SOLUTION_STEPS_BASES)[number];

export const HOMEWORK_SOLUTION_STATEMENT_CODES = ["checked_against_answer_key", "checked_by_solver", "cross_checked", "not_checked", "example_approach"] as const;
export type HomeworkSolutionStatementCode = (typeof HOMEWORK_SOLUTION_STATEMENT_CODES)[number];

/** A solution that was revealed: what the server stored and shows again on resume. */
export interface HomeworkRevealedSolutionPayload {
  revealId: string;
  /** The homework session the reveal was made in. */
  sessionId: string;
  itemNumber: string;
  /** The question's id when the solution was shown (the `coaching.itemId` of that item). */
  itemId: string;
  questionRevision: number;
  revealedAt: string | null;
  answerKind: "single_answer" | "example_approach";
  /** `say` explains the step; `work` is its working, or null. */
  steps: Array<{ say: string; work: string | null }>;
  /** Null for `example_approach`. */
  finalAnswer: string | null;
  stepsBasis: HomeworkSolutionStepsBasis;
  verification: HomeworkSolutionVerification;
  basis: HomeworkSolutionBasis;
  /** True only for key_match, solver_verified and cross_checked. */
  checked: boolean;
  /** `code` is stable; `text` is the English line. A client may word the code itself, never more strongly. */
  statement: { code: HomeworkSolutionStatementCode; text: string };
  /** A revealed item earns no XP and no supported or independent demonstration. */
  credit: { xp: 0; demonstration: "none" };
  /** The learner's parents and teachers can see that the solution was revealed. */
  visibleToAdults: true;
  solutionDigest: string | null;
}

/** One item's reveal state. On a helper reply, and per item on start, resume and state. */
export interface HomeworkSolutionRevealItemPayload {
  itemNumber: string;
  itemId: string;
  questionRevision: number;
  state: HomeworkSolutionRevealState;
  available: boolean;
  /** Present only when `state` is "revealed". */
  revealed?: HomeworkRevealedSolutionPayload;
}

/** `solutionReveal` on a helper reply: the current item. */
export interface HomeworkSolutionRevealReplyPayload extends HomeworkSolutionRevealItemPayload {
  contract: typeof HOMEWORK_SOLUTION_REVEAL_CONTRACT;
}

/** `solutionReveal` on session start, resume and state: every item, keyed by item number. */
export interface HomeworkSolutionRevealBlockPayload {
  contract: typeof HOMEWORK_SOLUTION_REVEAL_CONTRACT;
  items: Record<string, HomeworkSolutionRevealItemPayload>;
}

/** The 200 body of the reveal action. `replayed` is true when the stored solution was returned again. */
export interface HomeworkSolutionRevealResponsePayload {
  solutionReveal: HomeworkSolutionRevealReplyPayload & { state: "revealed"; available: false; replayed: boolean; revealed: HomeworkRevealedSolutionPayload };
}

/** The typed refusals of the reveal action (`code` of the error body). */
export const HOMEWORK_SOLUTION_REVEAL_ERROR_CODES = [
  "solution_reveal_not_eligible",
  "unconfirmed_question",
  "stale_question_revision",
  "session_already_completed",
  "assignment_cancelled",
  "solution_reveal_in_progress",
  "solution_reveal_verification_required",
  "solution_reveal_blocked",
  "solution_reveal_unavailable",
  "invalid_problem_number",
  "invalid_solution_reveal_request",
] as const;
export type HomeworkSolutionRevealErrorCode = (typeof HOMEWORK_SOLUTION_REVEAL_ERROR_CODES)[number];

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
  /** C2: the structured action `response` is the text projection of. */
  coaching: HomeworkCoachingPayload;
  /** C3: what was cleared — `response`, for this item, on these channels. */
  release: HomeworkReleasePayload;
  /**
   * CR-F: whether the solution reveal is available for this item now. Data
   * only: `response` is the same Socratic reply either way. Absent when the
   * turn is not bound to an item of a stored assignment, on a replayed reply
   * and on error bodies (read the session state instead).
   */
  solutionReveal?: HomeworkSolutionRevealReplyPayload;
  rung: HelpLadderRung;
  profileState: HomeworkLearnerContextPayload["profileState"];
  learnerContext: HomeworkLearnerContextPayload;
  breakPrompt: { due: boolean; cadenceMinutes: number | null };
  adaptationStale: boolean;
  readapted?: true;
  adaptedProblems?: HomeworkAdaptedProblemPayload[];
  presentation?: unknown;
  usage?: TutorUsagePayload;
  /** Monthly Homework Helper balance, when the meter is available. */
  homeworkHelper?: {
    state: "unavailable" | "limited" | "unlimited";
    metered: boolean;
    limitSeconds: number | null;
    usedSeconds: number;
    remainingSeconds: number | null;
    periodStart: string | null;
    resetsAt: string | null;
    planId: string;
    offerVersion: string;
    exhausted: boolean;
  };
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

/**
 * Frozen by IX03 — a homework reply that was withheld: the scaffold rung's
 * parallel example. C2 added `coaching`: this reply is a reviewed line, so
 * it carries no model action.
 */
export const FIXTURE_HOMEWORK_HELP_REPLY: HomeworkHelpReplyPayload = {
  response: "Here's one like it: 6 × 8 = 48. Now try yours the same way — what's your first step?",
  model: "deterministic",
  messageCount: 8,
  integrityGated: true,
  policyOutcome: "unavailable",
  policyEnforcedBy: "answer-withholding/1",
  answerWithholding: { outcome: "block", version: "answer-withholding/1" },
  coaching: {
    schemaVersion: "homework-coaching-action/1",
    adapterVersion: "homework-coaching-adapter/1",
    outcome: "neutral_cue",
    source: "reviewed_cue",
    itemId: "hw:dddddddd-dddd-4ddd-8ddd-dddddddddddd:1:0f1e2d3c4b5a",
    action: null,
  },
  // C3: the reviewed line above is what was cleared (its digest), in place
  // of a candidate that was not released.
  release: {
    version: "homework-release/1",
    verdict: "neutral_cue",
    itemId: "hw:dddddddd-dddd-4ddd-8ddd-dddddddddddd:1:0f1e2d3c4b5a",
    channels: ["chat_text", "transcript", "caption", "tts", "accessible_label", "replay"],
    textDigest: "sha256:77f48a2b2d1ca0a6",
  },
  // CR-F: the learner asked for the answer; the reply is the reviewed line
  // and the reveal is not available. Nothing says which condition is missing.
  solutionReveal: {
    contract: "homework-solution-reveal/1",
    itemNumber: "1",
    itemId: "hw:dddddddd-dddd-4ddd-8ddd-dddddddddddd:1:0f1e2d3c4b5a",
    questionRevision: 1,
    state: "keep_going",
    available: false,
  },
  rung: "scaffold",
  profileState: "unavailable",
  learnerContext: {
    profileState: "unavailable",
    profileRevisionId: null,
    functioningLevel: "SUPPORTED",
    accessSettings: { responseMethod: null, aac: false, readAloud: false, extendedTime: false, breaks: null },
    accessPlan: null,
    deliveryBand: { band: null, source: "none", subject: "math" },
    instructionLanguage: null,
  },
  breakPrompt: { due: false, cadenceMinutes: null },
  adaptationStale: false,
};

/**
 * CR-F — the reveal action's 200 body for a question the server can solve
 * itself: the server's own answer, steps that arrive at it, and how far it
 * was checked.
 */
export const FIXTURE_HOMEWORK_SOLUTION_REVEAL: HomeworkSolutionRevealResponsePayload = {
  solutionReveal: {
    contract: "homework-solution-reveal/1",
    itemNumber: "1",
    itemId: "hw:dddddddd-dddd-4ddd-8ddd-dddddddddddd:1:0f1e2d3c4b5a",
    questionRevision: 1,
    state: "revealed",
    available: false,
    replayed: false,
    revealed: {
      revealId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
      sessionId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      itemNumber: "1",
      itemId: "hw:dddddddd-dddd-4ddd-8ddd-dddddddddddd:1:0f1e2d3c4b5a",
      questionRevision: 1,
      revealedAt: "2026-11-24T10:00:05.000Z",
      answerKind: "single_answer",
      steps: [
        { say: "Six groups of seven is the same as adding seven six times.", work: "7 + 7 + 7 + 7 + 7 + 7" },
        { say: "Add them up.", work: "6 × 7 = 42" },
      ],
      finalAnswer: "42",
      stepsBasis: "worked",
      // 6 × 7 is one arithmetic expression: the server's own solver computed 42.
      verification: "solver_verified",
      basis: "deterministic_solver",
      checked: true,
      statement: { code: "checked_by_solver", text: "This answer was checked by working it out again with a calculator." },
      credit: { xp: 0, demonstration: "none" },
      visibleToAdults: true,
      solutionDigest: "sha256:0000000000000000000000000000000000000000000000000000000000000000",
    },
  },
};

/**
 * CR-F — a solution with no answer key and no solver whose independent check
 * did not agree. It is shown, and it is labelled as not checked.
 */
export const FIXTURE_HOMEWORK_SOLUTION_REVEAL_UNVERIFIED: HomeworkSolutionRevealResponsePayload = {
  solutionReveal: {
    ...FIXTURE_HOMEWORK_SOLUTION_REVEAL.solutionReveal,
    itemNumber: "4",
    itemId: "hw:dddddddd-dddd-4ddd-8ddd-dddddddddddd:4:a1b2c3d4e5f6",
    revealed: {
      ...FIXTURE_HOMEWORK_SOLUTION_REVEAL.solutionReveal.revealed,
      itemNumber: "4",
      itemId: "hw:dddddddd-dddd-4ddd-8ddd-dddddddddddd:4:a1b2c3d4e5f6",
      steps: [{ say: "Think about how tightly the water is packed when it freezes.", work: null }],
      finalAnswer: "Ice is less dense than liquid water, so it floats.",
      verification: "unverified",
      basis: "independent_generation_disagreed",
      checked: false,
      statement: { code: "not_checked", text: "This solution has not been checked. Check it with your teacher or a grown-up." },
    },
  },
};

/** CR-F — `solutionReveal` on session start, resume and state. */
export const FIXTURE_HOMEWORK_SOLUTION_REVEAL_BLOCK: HomeworkSolutionRevealBlockPayload = {
  contract: "homework-solution-reveal/1",
  items: {
    "1": {
      itemNumber: "1",
      itemId: FIXTURE_HOMEWORK_SOLUTION_REVEAL.solutionReveal.itemId,
      questionRevision: 1,
      state: "revealed",
      available: false,
      revealed: FIXTURE_HOMEWORK_SOLUTION_REVEAL.solutionReveal.revealed,
    },
    "2": { itemNumber: "2", itemId: "hw:dddddddd-dddd-4ddd-8ddd-dddddddddddd:2:9a8b7c6d5e4f", questionRevision: 1, state: "available", available: true },
    "3": { itemNumber: "3", itemId: "hw:dddddddd-dddd-4ddd-8ddd-dddddddddddd:3:1a2b3c4d5e6f", questionRevision: 2, state: "keep_going", available: false },
  },
};

/**
 * C3 — a homework reply served from a `parallel_example` action whose
 * example cleared the release decision: the one case that carries the
 * optional `coaching.example`. `response` is still the whole cleared text
 * (feedback, the example on its own line, the question); a client that
 * renders `coaching.action` renders `feedback` and `question` from it and
 * the example ONLY from `coaching.example` (`disclosureVerified: true`).
 */
export const FIXTURE_HOMEWORK_HELP_REPLY_WITH_EXAMPLE: HomeworkHelpReplyPayload = {
  response: "Here is one like yours.\n6 × 8 = 48\nWhat is your first step on yours?",
  model: "aivo-tutor",
  messageCount: 8,
  policyOutcome: "pass",
  answerWithholding: { outcome: "pass", version: "answer-withholding/1" },
  coaching: {
    schemaVersion: "homework-coaching-action/1",
    adapterVersion: "homework-coaching-adapter/1",
    outcome: "pass",
    source: "model",
    itemId: "hw:dddddddd-dddd-4ddd-8ddd-dddddddddddd:1:0f1e2d3c4b5a",
    action: {
      action: "parallel_example",
      item_id: "hw:dddddddd-dddd-4ddd-8ddd-dddddddddddd:1:0f1e2d3c4b5a",
      work_ref: null,
      feedback: "Here is one like yours.",
      question: "What is your first step on yours?",
      example_ref: "px:221d72790ec9",
    },
    example: { exampleId: "px:221d72790ec9", text: "6 × 8 = 48", disclosureVerified: true },
  },
  release: {
    version: "homework-release/1",
    verdict: "released",
    itemId: "hw:dddddddd-dddd-4ddd-8ddd-dddddddddddd:1:0f1e2d3c4b5a",
    channels: ["chat_text", "transcript", "caption", "tts", "accessible_label", "replay"],
    textDigest: "sha256:c2c93ebe4c3a3903",
  },
  rung: "scaffold",
  profileState: FIXTURE_HOMEWORK_HELP_REPLY.profileState,
  learnerContext: FIXTURE_HOMEWORK_HELP_REPLY.learnerContext,
  breakPrompt: { due: false, cadenceMinutes: null },
  adaptationStale: false,
};

/**
 * C3 — `exampleCards` as the session start / state responses carry it. In
 * homework-example-cards/3 no card carries a solved example: each card's
 * example line is the same neutral practice prompt and its steps describe
 * the method. A card is listed under an item only where the release
 * decision cleared it (item 1 here); item 2's card did not clear, so the
 * client shows its neutral question. An `examples` entry has the shape of a
 * chat turn's `coaching.example` (FIXTURE_HOMEWORK_HELP_REPLY_WITH_EXAMPLE).
 */
export const FIXTURE_HOMEWORK_EXAMPLE_CARDS: HomeworkExampleCardReleasePayload = {
  version: "homework-release/1",
  registry: "homework-example-cards/3",
  fallback: { kind: "neutral_question", text: "Let's read the problem again slowly. What is it asking you to find?" },
  items: {
    "1": {
      itemId: "hw:dddddddd-dddd-4ddd-8ddd-dddddddddddd:1:0f1e2d3c4b5a",
      examples: [{ exampleId: "math", text: "Practice this skill with a different example and details from the assigned problem.", disclosureVerified: true }],
      guided: ["math"],
      suggestedReplies: ["math"],
    },
    "2": {
      itemId: "hw:dddddddd-dddd-4ddd-8ddd-dddddddddddd:2:5a4b3c2d1e0f",
      examples: [],
      guided: ["math"],
      suggestedReplies: ["math"],
    },
  },
};

/**
 * Frozen by IX03 — the deterministic safety line (never a model call).
 * `response` is the English distress reply of the shared safety screen
 * (`learner-safety-route/2`, CC12), the reply served for "I'm scared, nobody
 * likes me". `src/__tests__/safety-reply-twin.test.ts` keeps it equal to
 * `packages/aivo-intelligence-contracts/fixtures/learner-safety-lexicon.json`.
 */
export const FIXTURE_HOMEWORK_HELP_SAFETY_REPLY: HomeworkHelpSafetyReplyPayload = {
  response:
    "Thank you for telling me how you feel. That took courage. Please tell an adult near you right now, like a teacher or another grown-up you trust. Would a calm break help right now?",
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

/* ---- 22–23 (FX-backend) — FX09 items 1 + 2, inside banner 10–11 ----------
 * §22: `scaffolding_kind` on each served homework problem and
 *      `scaffoldingKind` on every non-safety homework reply. §10's reply type
 *      and FIXTURE_HOMEWORK_HELP_REPLY gain the key when TU lands; until then
 *      the amended reply is HomeworkHelpReplyWithKindPayload below.
 * §23: a responsible-AI denial (ai-svc's evaluator OR tutor-svc's) folds into
 *      answerWithholding.outcome "block" — a 200 with a fixed line, the card.
 * Lands with package TU (tutor-svc + @aivo/answer-withholding).
 * ------------------------------------------------------------------------- */

/**
 * What a validated scaffold-rung text is, computed by tutor-svc on every read
 * (never stored, never model-supplied): parallel_example — works a TRUE
 * equation on the child's operation that is not the child's own expression
 * and has a DIFFERENT answer; hint — anything else.
 */
export const SCAFFOLDING_KINDS = ["parallel_example", "hint"] as const;
export type ScaffoldingKind = (typeof SCAFFOLDING_KINDS)[number];

/**
 * One stored homework problem as the session-start response serves it — the
 * stored row's snake_case shape, answer key removed. Adapted rows carry
 * problem_number/original/adapted; raw-OCR fallback rows carry
 * number/problem_text (no scaffolding → no scaffold rung).
 */
export interface HomeworkAdaptedProblemPayload {
  problem_number?: number;
  number?: number;
  original?: string;
  adapted?: string;
  problem_text?: string;
  text?: string;
  /** Present only when it passed answer-withholding/1 at the scaffold rung (re-checked on every read). */
  scaffolding?: string;
  /** Present iff `scaffolding` is. */
  scaffolding_kind?: ScaffoldingKind;
  accommodation_notes?: string;
  visual_supports?: string[];
  choices?: string[];
  extracted_choices?: string[];
  parent_guide?: string;
}

/** POST /api/tutors/homework/session/start → 200. */
export interface HomeworkSessionStartPayload {
  sessionId: string;
  assignmentId: string;
  /** null when the subject maps to no tutor (R08). */
  tutorSku: string | null;
  subject: string;
  adaptedProblems: HomeworkAdaptedProblemPayload[];
  /** Metered (Free) learners only. */
  usage?: {
    usageSessionId: string;
    reservedSeconds: number;
    weeklyLimitSeconds: number | null;
    remainingSeconds: number | null;
    resetsAt: string | null;
  };
}

/** §10's reply once TU lands: null unless rung === "scaffold"; then what the served response is. */
export interface HomeworkHelpReplyWithKindPayload extends HomeworkHelpReplyPayload {
  scaffoldingKind: ScaffoldingKind | null;
}

/** FX-backend §22 — a parallel worked example, a hint, and a problem with no scaffolding. */
export const FIXTURE_HOMEWORK_SESSION_START: HomeworkSessionStartPayload = {
  sessionId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  assignmentId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  tutorSku: "ADDON_TUTOR_MATH",
  subject: "math",
  adaptedProblems: [
    {
      problem_number: 1,
      original: "What is 6 × 7?",
      adapted: "What is 6 × 7?",
      scaffolding: "Here's one like it: 6 × 8 = 48. Now try yours the same way — what's your first step?",
      scaffolding_kind: "parallel_example",
      accommodation_notes: "",
      visual_supports: [],
      choices: [],
      parent_guide: "",
    },
    {
      problem_number: 2,
      original: "What is 9 × 4?",
      adapted: "What is 9 × 4?",
      scaffolding: "Think of 9 groups of 4. Can you skip-count by 4?",
      scaffolding_kind: "hint",
      accommodation_notes: "",
      visual_supports: [],
      choices: [],
      parent_guide: "",
    },
    {
      problem_number: 3,
      original: "Which is a mammal?",
      adapted: "Which is a mammal?",
      accommodation_notes: "",
      visual_supports: [],
      choices: ["shark", "whale", "trout"],
      parent_guide: "",
    },
  ],
};

/** FX-backend §22 — FIXTURE_HOMEWORK_HELP_REPLY as it reads once TU lands (the scaffold rung's parallel example). */
export const FIXTURE_HOMEWORK_HELP_REPLY_WITH_KIND: HomeworkHelpReplyWithKindPayload = {
  ...FIXTURE_HOMEWORK_HELP_REPLY,
  scaffoldingKind: "parallel_example",
};

/** FX-backend §23 — a reply the responsible-AI policy denied: a 200 with the fixed line, folded to block (the card shows). */
export const FIXTURE_HOMEWORK_HELP_REPLY_POLICY_DENIED: HomeworkHelpReplyWithKindPayload = {
  ...FIXTURE_HOMEWORK_HELP_REPLY,
  response:
    "Hmm, let me think about that a different way. Let's keep working on this step together — what part should we look at first?",
  model: "deterministic",
  messageCount: 2,
  integrityGated: true,
  policyOutcome: "deny",
  policyEnforcedBy: "responsible-ai-svc",
  answerWithholding: { outcome: "block", version: "answer-withholding/1" },
  coaching: { ...FIXTURE_HOMEWORK_HELP_REPLY.coaching, source: "safety_line" },
  rung: "reread",
  scaffoldingKind: null,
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

/* =========================================================================
 * FX-backend additions (2026-10-26) — sections 14–32 of IX01-contracts.md.
 * Every payload in these banners LANDS WITH the FX-backend package its IX01
 * section names; until then build against these fixtures
 * (NEXT_PUBLIC_AIVO_CONTRACT_STUBS=1) and switch over when it lands.
 * ADDITIVE: nothing in sections 1–13 changed here except §9's
 * breakPreview.classClaimAllowed (now the literal `false`, the value the
 * server already sends). Where a section amends a §1–13 payload (§7, §8,
 * §10), the amended shape is a NEW type + fixture below, and the owning
 * package folds it into the §1–13 type when it lands.
 * Same rules as above: zero imports, closed enums are contract.
 * ========================================================================= */

/* =========================================================================
 * 14. FX06 items 1 + 4 — mapping review before publish (family-svc)
 *     services/family-svc/src/routes/curriculum-workspace.ts
 *     GET  …/versions/:versionId/skill-options   — the picker's list
 *     POST …/versions/:versionId/mappings/run    — suggestions now, never over a teacher decision
 *     POST …/versions/:versionId/reparse         — "read it again with AI help"
 *     + llmSkippedReason / mapping / reparse / reviewReason on the §7
 *     payload (CurriculumVersionMappingsReviewPayload below; §7's own type
 *     and fixtures gain them when FAM-MAP lands). Lands with FAM-MAP.
 * ========================================================================= */

/** ai-svc term parser llm_skipped_reason (term_syllabus_parser.py); any other value reads null. */
export const CURRICULUM_LLM_SKIPPED_REASONS = [
  "tenant-budget-required",
  "self_hosted_unavailable",
  "tenant_budget_exceeded",
  "model_output_unusable",
] as const;
export type CurriculumLlmSkippedReason = (typeof CURRICULUM_LLM_SKIPPED_REASONS)[number];

/** Why an objective is (still) on the review list (objective-mapping.ts MappingReviewReason + not_run). */
export const OBJECTIVE_MAPPING_REVIEW_REASONS = [
  "standard_not_validated",
  "model_proposal",
  "self_hosted_unavailable",
  "model_unavailable",
  "no_proposal",
  "low_confidence",
  "no_candidates",
  "teacher_no_match",
  "not_run",
] as const;
export type ObjectiveMappingReviewReason = (typeof OBJECTIVE_MAPPING_REVIEW_REASONS)[number];

export const MAPPING_RUN_STATES = [
  "never_run",
  "running",
  "complete",
  "stale",
  "self_hosted_unavailable",
  "model_unavailable",
  "no_candidates",
  "error",
] as const;
export type MappingRunState = (typeof MAPPING_RUN_STATES)[number];

export const MAPPING_RUN_TRIGGERS = ["parse", "run", "publish"] as const;
export type MappingRunTrigger = (typeof MAPPING_RUN_TRIGGERS)[number];

export const CURRICULUM_REPARSE_STATES = [
  "queued",
  "succeeded",
  "self_hosted_unavailable",
  "tenant_budget_exceeded",
  "model_output_unusable",
  "failed",
] as const;
export type CurriculumReparseState = (typeof CURRICULUM_REPARSE_STATES)[number];

export const SKILL_OPTION_SCOPES = ["grade", "nearby"] as const;
export type SkillOptionScope = (typeof SKILL_OPTION_SCOPES)[number];

export const SKILL_OPTION_EMPTY_REASONS = ["grade_unknown", "no_graph_for_subject"] as const;
export type SkillOptionEmptyReason = (typeof SKILL_OPTION_EMPTY_REASONS)[number];

export const CURRICULUM_GRADE_SOURCES = ["version", "assignments"] as const;
export type CurriculumGradeSource = (typeof CURRICULUM_GRADE_SOURCES)[number];

export interface CurriculumMappingRun {
  state: MappingRunState;
  trigger: MappingRunTrigger | null;
  /** ISO — when the last finished pass started; null before any pass. */
  ranAt: string | null;
  /** POST …/mappings/run would add or refresh suggestions now. */
  retryable: boolean;
}

export interface CurriculumReparseStatus {
  /** POST …/reparse would be accepted (cooldown aside — see retryAt). */
  available: boolean;
  state: CurriculumReparseState | null;
  requestedAt: string | null;
  finishedAt: string | null;
  /** ISO — earliest next POST after a failed attempt (60 s cooldown); null otherwise. */
  retryAt: string | null;
  /** The new model-read draft when state === "succeeded". */
  newVersionId: string | null;
}

/** §7's objective once FAM-MAP lands: + why it is (still) on the review list. */
export interface CurriculumMappingReviewObjective extends CurriculumMappingObjective {
  /** null exactly when mappingStatus === "confirmed". */
  reviewReason: ObjectiveMappingReviewReason | null;
}

export interface CurriculumMappingReviewUnit extends Omit<CurriculumMappingUnit, "objectives"> {
  objectives: CurriculumMappingReviewObjective[];
}

/** §7's GET …/mappings payload once FAM-MAP lands (four new keys; everything §7 froze is unchanged). */
export interface CurriculumVersionMappingsReviewPayload extends Omit<CurriculumVersionMappingsPayload, "units"> {
  /** Why the term parser did not use the model (closed; null = it did, or it never said). */
  llmSkippedReason: CurriculumLlmSkippedReason | null;
  /** The version's last automatic mapping pass. */
  mapping: CurriculumMappingRun;
  /** "Read it again with AI help". */
  reparse: CurriculumReparseStatus;
  units: CurriculumMappingReviewUnit[];
}

/** §7's PATCH 200 once FAM-MAP lands. */
export interface CurriculumVersionMappingsReviewDecidedPayload extends CurriculumVersionMappingsReviewPayload {
  weeklyPlansUpdated: string[];
}

/** POST …/mappings/run 200. */
export interface CurriculumVersionMappingsRunPayload extends CurriculumVersionMappingsReviewDecidedPayload {
  /** remapped: objectives the pass considered; changed: rows it rewrote. */
  run: { remapped: number; changed: number };
}

export interface CurriculumSkillOption {
  graph: string;
  skillId: string;
  /** From the real skill graph. */
  title: string;
  /** Learner-voice meaning of the skill ("I can …") — never a claim about a child. */
  description: string;
  gradeBand: string;
  standardCode: string | null;
}

/** GET …/skill-options 200. Every skillId here is accepted by PATCH replace. */
export interface CurriculumSkillOptionsPayload {
  versionId: string;
  subject: string;
  gradeLevel: string | null;
  gradeSource: CurriculumGradeSource | null;
  scope: SkillOptionScope;
  /** The version's own grade bands ([] = unknown). */
  gradeBands: string[];
  /** Own bands ± 1 — exactly what PATCH replace accepts. */
  nearbyGradeBands: string[];
  /** scope=grade had no skill in the own bands, so the list shows nearbyGradeBands. */
  widened: boolean;
  query: string;
  reason: SkillOptionEmptyReason | null;
  skills: CurriculumSkillOption[];
  total: number;
  truncated: boolean;
}

/** POST …/reparse 202. */
export interface CurriculumReparseAccepted {
  versionId: string;
  jobId: string;
  reparse: CurriculumReparseStatus;
}

/**
 * The two refusals §7's PATCH `replace` gains (both 422). §7's
 * MAPPING_TYPED_REFUSAL_STATUS gains these keys when FAM-MAP lands.
 */
export const MAPPING_GRADE_TYPED_REFUSAL_STATUS = {
  grade_unknown: 422,
  skill_grade_mismatch: 422,
} as const;
export type MappingGradeTypedRefusalCode = keyof typeof MAPPING_GRADE_TYPED_REFUSAL_STATUS;

/** HTTP status of each typed refusal on run / reparse. */
export const CURRICULUM_REVIEW_TYPED_REFUSAL_STATUS = {
  mapping_run_in_progress: 409,
  not_retryable: 409,
  reparse_in_progress: 409,
  source_unavailable: 409,
  version_closed: 409,
  reparse_cooldown: 429,
} as const;
export type CurriculumReviewTypedRefusalCode = keyof typeof CURRICULUM_REVIEW_TYPED_REFUSAL_STATUS;

const FX06_DRAFT_VERSION_ID = "f6060000-0000-4000-8000-000000000001";
const FX06_DRAFT_UNIT_ID = "f6060000-0000-4000-8000-000000000002";
const FX06_OBJECTIVE_STANDARD_ID = "f6060000-0000-4000-8000-000000000003";
const FX06_OBJECTIVE_GAP_ID = "f6060000-0000-4000-8000-000000000004";
const FX06_REPARSE_JOB_ID = "f6060000-0000-4000-8000-000000000006";
const FX06_NEW_VERSION_ID = "f6060000-0000-4000-8000-000000000007";

/** §7's GET fixture as it reads once FAM-MAP lands (FIXTURE_CURRICULUM_VERSION_MAPPINGS + the four keys). */
export const FIXTURE_CURRICULUM_VERSION_MAPPINGS_WITH_REVIEW: CurriculumVersionMappingsReviewPayload = {
  ...FIXTURE_CURRICULUM_VERSION_MAPPINGS,
  llmSkippedReason: null,
  mapping: { state: "complete", trigger: "publish", ranAt: "2026-10-26T15:00:00.000Z", retryable: false },
  reparse: { available: false, state: null, requestedAt: null, finishedAt: null, retryAt: null, newVersionId: null },
  units: [
    {
      ...FIXTURE_CURRICULUM_VERSION_MAPPINGS.units[0]!,
      objectives: [
        { ...FIXTURE_CURRICULUM_VERSION_MAPPINGS.units[0]!.objectives[0]!, reviewReason: null },
        { ...FIXTURE_CURRICULUM_VERSION_MAPPINGS.units[0]!.objectives[1]!, reviewReason: "no_proposal" },
      ],
    },
  ],
};

/** §7's PATCH 200 fixture as it reads once FAM-MAP lands (the decided objective is confirmed → reviewReason null). */
export const FIXTURE_CURRICULUM_VERSION_MAPPINGS_DECIDED_WITH_REVIEW: CurriculumVersionMappingsReviewDecidedPayload = {
  ...FIXTURE_CURRICULUM_VERSION_MAPPINGS_DECIDED,
  llmSkippedReason: null,
  mapping: FIXTURE_CURRICULUM_VERSION_MAPPINGS_WITH_REVIEW.mapping,
  reparse: FIXTURE_CURRICULUM_VERSION_MAPPINGS_WITH_REVIEW.reparse,
  units: [
    {
      ...FIXTURE_CURRICULUM_VERSION_MAPPINGS_DECIDED.units[0]!,
      objectives: [
        { ...FIXTURE_CURRICULUM_VERSION_MAPPINGS_DECIDED.units[0]!.objectives[0]!, reviewReason: null },
        { ...FIXTURE_CURRICULUM_VERSION_MAPPINGS_DECIDED.units[0]!.objectives[1]!, reviewReason: null },
      ],
    },
  ],
};

const SKILL_4_NF_B_3: CurriculumSkillOption = {
  graph: "ccss-math-1-8",
  skillId: "ccss-math.4.NF.B.3",
  title: "Add and subtract fractions with like denominators",
  description: "I can add or subtract fractions when their bottom numbers are the same.",
  gradeBand: "4",
  standardCode: "4.NF.B.3",
};

/** GET …/skill-options?q=fraction — grade-4 math version, own band only. */
export const FIXTURE_CURRICULUM_SKILL_OPTIONS: CurriculumSkillOptionsPayload = {
  versionId: FIXTURE_VERSION_ID,
  subject: "math",
  gradeLevel: "4",
  gradeSource: "version",
  scope: "grade",
  gradeBands: ["4"],
  nearbyGradeBands: ["3", "4", "5"],
  widened: false,
  query: "fraction",
  reason: null,
  skills: [SKILL_4_NF_B_3],
  total: 1,
  truncated: false,
};

/** GET …/skill-options?q=fraction&scope=nearby — own band first, then the neighbours in graph order. */
export const FIXTURE_CURRICULUM_SKILL_OPTIONS_NEARBY: CurriculumSkillOptionsPayload = {
  ...FIXTURE_CURRICULUM_SKILL_OPTIONS,
  scope: "nearby",
  skills: [
    SKILL_4_NF_B_3,
    {
      graph: "ccss-math-1-8",
      skillId: "ccss-math.3.NF.A.1",
      title: "Understand unit fractions",
      description: "I can show what 1/4 means as one part of a whole split into 4 equal parts.",
      gradeBand: "3",
      standardCode: "3.NF.A.1",
    },
    {
      graph: "ccss-math-1-8",
      skillId: "ccss-math.5.NF.A.1",
      title: "Add and subtract fractions with unlike denominators",
      description: "I can add or subtract fractions even when their bottom numbers are different.",
      gradeBand: "5",
      standardCode: "5.NF.A.1",
    },
  ],
  total: 3,
  truncated: false,
};

/** GET …/skill-options on a version with no grade and no live assignment. */
export const FIXTURE_CURRICULUM_SKILL_OPTIONS_GRADE_UNKNOWN: CurriculumSkillOptionsPayload = {
  versionId: FIXTURE_VERSION_ID,
  subject: "math",
  gradeLevel: null,
  gradeSource: null,
  scope: "grade",
  gradeBands: [],
  nearbyGradeBands: [],
  widened: false,
  query: "",
  reason: "grade_unknown",
  skills: [],
  total: 0,
  truncated: false,
};

/** 422 — replace with a real subject skill outside the version's grade ± 1. */
export const FIXTURE_MAPPING_SKILL_GRADE_MISMATCH = {
  error: "That skill is outside this syllabus's grade range",
  code: "skill_grade_mismatch",
  objectiveId: FIXTURE_OBJECTIVE_UNMAPPED_ID,
  skillId: "ccss-math.7.NS.A.1",
  gradeBand: "7",
  allowedGradeBands: ["3", "4", "5"],
} as const;

/** 422 — replace on a version whose grade is unknown. */
export const FIXTURE_MAPPING_GRADE_UNKNOWN = {
  error: "Set this syllabus's grade before choosing a skill",
  code: "grade_unknown",
  objectiveId: FIXTURE_OBJECTIVE_UNMAPPED_ID,
  skillId: "ccss-math.4.NF.B.3",
} as const;

const FX06_STANDARD_OBJECTIVE: CurriculumMappingReviewObjective = {
  id: FX06_OBJECTIVE_STANDARD_ID,
  orderIndex: 0,
  text: "Add and subtract multi-digit numbers (4.NBT.B.4)",
  standards: [{ code: "4.NBT.B.4", validationStatus: "pending" }],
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
  mappingStatus: "proposed",
  mappingConfidence: null,
  reviewReason: "standard_not_validated",
  steering: false,
  needsReview: true,
};

const FX06_GAP_OBJECTIVE: CurriculumMappingReviewObjective = {
  id: FX06_OBJECTIVE_GAP_ID,
  orderIndex: 1,
  text: "Add and subtract fractions that have the same bottom number",
  standards: [],
  skillRefs: [],
  mappingSource: null,
  mappingStatus: "unmapped",
  mappingConfidence: null,
  reviewReason: "self_hosted_unavailable",
  steering: false,
  needsReview: true,
};

/** GET …/mappings — a heuristic draft whose parse and parse-time mapping both met an unavailable pool. */
export const FIXTURE_CURRICULUM_VERSION_MAPPINGS_DRAFT_HEURISTIC: CurriculumVersionMappingsReviewPayload = {
  versionId: FX06_DRAFT_VERSION_ID,
  status: "NEEDS_REVIEW",
  subject: "math",
  gradeLevel: "4",
  parseMode: "heuristic",
  llmSkippedReason: "self_hosted_unavailable",
  policy: { proposedMappingsSteer: false },
  mapping: { state: "self_hosted_unavailable", trigger: "parse", ranAt: "2026-10-26T15:00:00.000Z", retryable: true },
  reparse: { available: true, state: null, requestedAt: null, finishedAt: null, retryAt: null, newVersionId: null },
  summary: {
    total: 2,
    confirmed: 0,
    proposed: 1,
    unmapped: 1,
    bySource: { standard: 1, model: 0, teacher: 0, none: 1 },
    reviewObjectiveIds: [FX06_OBJECTIVE_STANDARD_ID, FX06_OBJECTIVE_GAP_ID],
  },
  reviewList: [FX06_OBJECTIVE_STANDARD_ID, FX06_OBJECTIVE_GAP_ID],
  units: [
    {
      id: FX06_DRAFT_UNIT_ID,
      termNumber: 1,
      orderIndex: 0,
      title: "Place value and fractions",
      pacingStart: null,
      pacingEnd: null,
      objectives: [FX06_STANDARD_OBJECTIVE, FX06_GAP_OBJECTIVE],
    },
  ],
};

/** POST …/mappings/run 200 on that draft once aivo-educore serves. */
export const FIXTURE_CURRICULUM_VERSION_MAPPINGS_RUN: CurriculumVersionMappingsRunPayload = {
  ...FIXTURE_CURRICULUM_VERSION_MAPPINGS_DRAFT_HEURISTIC,
  mapping: { state: "complete", trigger: "run", ranAt: "2026-10-26T15:05:00.000Z", retryable: false },
  summary: {
    total: 2,
    confirmed: 0,
    proposed: 2,
    unmapped: 0,
    bySource: { standard: 1, model: 1, teacher: 0, none: 0 },
    reviewObjectiveIds: [FX06_OBJECTIVE_STANDARD_ID, FX06_OBJECTIVE_GAP_ID],
  },
  reviewList: [FX06_OBJECTIVE_STANDARD_ID, FX06_OBJECTIVE_GAP_ID],
  units: [
    {
      ...FIXTURE_CURRICULUM_VERSION_MAPPINGS_DRAFT_HEURISTIC.units[0]!,
      objectives: [
        FX06_STANDARD_OBJECTIVE,
        {
          ...FX06_GAP_OBJECTIVE,
          skillRefs: [
            {
              graph: "ccss-math-1-8",
              skillId: "ccss-math.4.NF.B.3",
              title: "Add and subtract fractions with like denominators",
              gradeBand: "4",
              standardCode: "4.NF.B.3",
            },
          ],
          mappingSource: "model",
          mappingStatus: "proposed",
          mappingConfidence: 0.82,
          reviewReason: "model_proposal",
        },
      ],
    },
  ],
  weeklyPlansUpdated: [],
  run: { remapped: 2, changed: 1 },
};

/** 409 — another pass holds the version's mapping lease. */
export const FIXTURE_MAPPING_RUN_IN_PROGRESS = {
  error: "Suggestions are already being prepared for this syllabus.",
  code: "mapping_run_in_progress",
  retryAfterSeconds: 45,
} as const;

/** 409 — run / reparse on an ARCHIVED, SUPERSEDED or REJECTED version (reparse also PARSING). */
export const FIXTURE_CURRICULUM_REVIEW_VERSION_CLOSED = {
  error: "This syllabus version is closed.",
  code: "version_closed",
} as const;

/** POST …/reparse 202. */
export const FIXTURE_CURRICULUM_REPARSE_QUEUED: CurriculumReparseAccepted = {
  versionId: FX06_DRAFT_VERSION_ID,
  jobId: FX06_REPARSE_JOB_ID,
  reparse: {
    available: false,
    state: "queued",
    requestedAt: "2026-10-26T15:10:00.000Z",
    finishedAt: null,
    retryAt: null,
    newVersionId: null,
  },
};

/** The draft's reparse block after an attempt that met a still-unavailable pool. */
export const FIXTURE_CURRICULUM_REPARSE_STILL_UNAVAILABLE: CurriculumReparseStatus = {
  available: true,
  state: "self_hosted_unavailable",
  requestedAt: "2026-10-26T15:10:00.000Z",
  finishedAt: "2026-10-26T15:10:20.000Z",
  retryAt: "2026-10-26T15:11:20.000Z",
  newVersionId: null,
};

/** The draft's reparse block after aivo-educore read the file into a new draft. */
export const FIXTURE_CURRICULUM_REPARSE_SUCCEEDED: CurriculumReparseStatus = {
  available: false,
  state: "succeeded",
  requestedAt: "2026-10-26T15:10:00.000Z",
  finishedAt: "2026-10-26T15:10:40.000Z",
  retryAt: null,
  newVersionId: FX06_NEW_VERSION_ID,
};

/** 409 — the draft was model-read, not parsed, or heuristic for a reason a retry cannot fix. */
export const FIXTURE_CURRICULUM_REPARSE_NOT_RETRYABLE = {
  error: "This syllabus can't be read again with AI help.",
  code: "not_retryable",
  parseMode: "model",
  llmSkippedReason: null,
} as const;

/** 409 — a reparse is already queued or running. */
export const FIXTURE_CURRICULUM_REPARSE_IN_PROGRESS = {
  error: "This syllabus is already being read again.",
  code: "reparse_in_progress",
  jobId: FX06_REPARSE_JOB_ID,
} as const;

/** 409 — the source document is gone, infected, not the caller's, or has no text. */
export const FIXTURE_CURRICULUM_REPARSE_SOURCE_UNAVAILABLE = {
  error: "The uploaded file for this syllabus is no longer available.",
  code: "source_unavailable",
} as const;

/** 429 — within 60 s of a failed attempt. */
export const FIXTURE_CURRICULUM_REPARSE_COOLDOWN = {
  error: "Try again in a minute.",
  code: "reparse_cooldown",
  retryAfterSeconds: 60,
} as const;

/* =========================================================================
 * 15. GET   /api/teacher/curriculum/versions/:versionId/pacing
 *     PATCH /api/teacher/curriculum/versions/:versionId/units/:unitId/pacing
 *     POST  /api/teacher/curriculum/versions/:versionId/pacing/acknowledge
 *     (family-svc src/routes/teacher-pacing.ts; dates + week grid from
 *     brain-svc services/unit_pacing.py) — FX06 item 2. Teacher-only; no
 *     learner name, id or level anywhere. Lands with FAM-PACE + BR-PACE.
 *     Brain's wire twin: services/brain-svc/tests/fixtures/
 *     fx06_pacing_view_{calendar,recomputed,edited}.wire.json (C22).
 * ========================================================================= */

export const PACING_VIEW_MODES = ["live", "preview", "closed"] as const;
export type PacingViewMode = (typeof PACING_VIEW_MODES)[number];

/** instruction = ≥1 school day; break = some weekday in a break, none taught; non_term = outside every term; unclassified = no calendar. */
export const PACING_WEEK_KINDS = ["instruction", "break", "non_term", "unclassified"] as const;
export type PacingWeekKind = (typeof PACING_WEEK_KINDS)[number];

/** school_calendar_breaks.kind */
export const PACING_BREAK_KINDS = ["holiday", "break", "summer"] as const;
export type PacingBreakKind = (typeof PACING_BREAK_KINDS)[number];

export const PACING_UNIT_PLACEMENTS = ["calendar", "teacher_start", "fixed_dates", "unplaced"] as const;
export type PacingUnitPlacement = (typeof PACING_UNIT_PLACEMENTS)[number];

export const PACING_TEACHER_START_DISPLACEMENTS = ["not_school_day", "before_previous_unit", "before_version_start"] as const;
export type PacingTeacherStartDisplacement = (typeof PACING_TEACHER_START_DISPLACEMENTS)[number];

/** Which scope's calendar governs (TENANT = the tenant's single district calendar series). */
export const PACING_CALENDAR_SCOPES = ["CLASSROOM", "SCHOOL", "DISTRICT", "LEARNER", "TENANT"] as const;
export type PacingCalendarScope = (typeof PACING_CALENDAR_SCOPES)[number];

export const PACING_CALENDAR_SOURCES = ["manual", "lms"] as const;
export type PacingCalendarSource = (typeof PACING_CALENDAR_SOURCES)[number];

export const PACING_START_SOURCES = ["effective_from", "calendar_term_start", "first_unit_teacher_start"] as const;
export type PacingStartSource = (typeof PACING_START_SOURCES)[number];

export const PACING_RECOMPUTE_REASONS = ["calendar_changed"] as const;
export type PacingRecomputeReason = (typeof PACING_RECOMPUTE_REASONS)[number];

export interface PacingCalendar {
  resolvedVia: PacingCalendarScope;
  /** null for a family (LEARNER-scope) calendar — never shown to a teacher. */
  name: string | null;
  academicYear: string | null;
  timezone: string;
  source: PacingCalendarSource;
  /** LMS provider for source "lms"; null otherwise. */
  provider: string | null;
  terms: Array<{ termNumber: number; title: string | null; startDate: string; endDate: string }>;
  breaks: Array<{ kind: PacingBreakKind; name: string | null; startDate: string; endDate: string }>;
}

export interface PacingWeek {
  /** Monday, YYYY-MM-DD. */
  weekStart: string;
  /** Sunday, YYYY-MM-DD. */
  weekEnd: string;
  kind: PacingWeekKind;
  /** 0..5; null when kind is "unclassified". */
  schoolDays: number | null;
  termNumber: number | null;
  breaks: Array<{ kind: PacingBreakKind; name: string | null }>;
  /** Units taught this week — instruction / unclassified weeks only. */
  unitIds: string[];
  /** Only when unitIds is empty on an instruction week: the unit the syllabus keeps serving. */
  lessonsFollowUnitId: string | null;
}

export interface PacingUnit {
  id: string;
  termNumber: number;
  orderIndex: number;
  title: string;
  durationWeeks: number;
  pacingStart: string | null;
  pacingEnd: string | null;
  placement: PacingUnitPlacement;
  teacherStart: string | null;
  teacherStartDisplaced: PacingTeacherStartDisplacement | null;
  /** School weeks inside [pacingStart, pacingEnd]; 0 when unplaced. */
  instructionWeeks: number;
}

export interface PacingDates {
  pacingStart: string | null;
  pacingEnd: string | null;
}

export interface PacingMovedUnit {
  unitId: string;
  title: string;
  before: PacingDates;
  after: PacingDates;
}

export interface PacingRecomputeBanner {
  id: string;
  /** ISO instant of the newest calendar-driven move. */
  at: string;
  /** ISO instant of the first move not yet dismissed (=== at for one). */
  since: string;
  reason: PacingRecomputeReason;
  calendar: { resolvedVia: PacingCalendarScope | null; source: PacingCalendarSource | null };
  movedUnits: PacingMovedUnit[];
  displacedTeacherStartUnitIds: string[];
  /** null = show the banner. */
  acknowledgedAt: string | null;
}

export interface CurriculumVersionPacingPayload {
  versionId: string;
  status: string;
  mode: PacingViewMode;
  /** mode !== "closed": PATCH is allowed. */
  editable: boolean;
  /** YYYY-MM-DD in the calendar's timezone (America/Chicago without one). */
  today: string;
  startDate: string | null;
  startSource: PacingStartSource | null;
  /** The ONE calendar the walk used; null = none governs. */
  calendar: PacingCalendar | null;
  /** live only: the governing calendar is newer than the dates' last computation. */
  datesMayBeStale: boolean;
  weeks: PacingWeek[];
  /** The grid stops after 104 weeks. */
  weeksTruncated: boolean;
  units: PacingUnit[];
  recomputed: PacingRecomputeBanner | null;
}

/** PATCH body. null clears the teacher's start. classroomId applies in preview mode only. */
export interface UnitPacingEditRequest {
  pacingStart: string | null;
  classroomId?: string;
}

export interface CurriculumVersionPacingEditedPayload extends CurriculumVersionPacingPayload {
  edit: {
    unitId: string;
    teacherStart: { before: string | null; after: string | null };
    movedUnits: PacingMovedUnit[];
  };
}

export interface PacingAcknowledgeRequest {
  /** ≤ 64 characters. */
  recomputeId: string;
}

export interface PacingAcknowledgedPayload {
  versionId: string;
  recomputeId: string;
  acknowledgedAt: string;
}

/** HTTP status of each typed pacing refusal (PATCH + acknowledge). */
export const UNIT_PACING_TYPED_REFUSAL_STATUS = {
  invalid_date: 400,
  unit_not_found: 404,
  pacing_closed: 409,
  start_out_of_range: 422,
  first_unit_start_required: 422,
  start_not_school_day: 422,
  start_too_early: 409,
  start_too_late: 409,
  pacing_unavailable: 503,
  nothing_to_acknowledge: 409,
  recompute_superseded: 409,
} as const;
export type UnitPacingTypedRefusalCode = keyof typeof UNIT_PACING_TYPED_REFUSAL_STATUS;

// FX-backend C25: the fx06-pacing world is keyed f6062000-… (its design reused literals fx08 also used).
const FIXTURE_PACING_VERSION_ID = "f6062000-0000-4000-8000-000000000001";
const FIXTURE_PACING_UNIT_1_ID = "f6062000-0000-4000-8000-000000000002";
const FIXTURE_PACING_UNIT_2_ID = "f6062000-0000-4000-8000-000000000003";
const FIXTURE_PACING_UNIT_3_ID = "f6062000-0000-4000-8000-000000000004";
const FIXTURE_PACING_RECOMPUTE_ID = "f6062000-0000-4000-8000-000000000005";
const FIXTURE_PACING_FOREIGN_UNIT_ID = "f6062000-0000-4000-8000-000000000006";

const PACING_FIXTURE_CALENDAR: PacingCalendar = {
  resolvedVia: "CLASSROOM",
  name: "Room 4B 2026-27",
  academicYear: "2026-27",
  timezone: "America/Chicago",
  source: "manual",
  provider: null,
  terms: [{ termNumber: 1, title: "Winter term", startDate: "2026-11-16", endDate: "2027-01-22" }],
  breaks: [
    { kind: "holiday", name: "Thanksgiving", startDate: "2026-11-26", endDate: "2026-11-27" },
    { kind: "holiday", name: "Winter break", startDate: "2026-12-21", endDate: "2027-01-01" },
  ],
};

const THANKSGIVING = [{ kind: "holiday", name: "Thanksgiving" }] as PacingWeek["breaks"];
const WINTER = [{ kind: "holiday", name: "Winter break" }] as PacingWeek["breaks"];
const U1 = FIXTURE_PACING_UNIT_1_ID;
const U2 = FIXTURE_PACING_UNIT_2_ID;
const U3 = FIXTURE_PACING_UNIT_3_ID;

/** The calendar walk's own layout (no teacher start). */
const PACING_WEEKS_CALENDAR: PacingWeek[] = [
  { weekStart: "2026-11-16", weekEnd: "2026-11-22", kind: "instruction", schoolDays: 5, termNumber: 1, breaks: [], unitIds: [U1], lessonsFollowUnitId: null },
  { weekStart: "2026-11-23", weekEnd: "2026-11-29", kind: "instruction", schoolDays: 3, termNumber: 1, breaks: THANKSGIVING, unitIds: [U1], lessonsFollowUnitId: null },
  { weekStart: "2026-11-30", weekEnd: "2026-12-06", kind: "instruction", schoolDays: 5, termNumber: 1, breaks: [], unitIds: [U2], lessonsFollowUnitId: null },
  { weekStart: "2026-12-07", weekEnd: "2026-12-13", kind: "instruction", schoolDays: 5, termNumber: 1, breaks: [], unitIds: [U2], lessonsFollowUnitId: null },
  { weekStart: "2026-12-14", weekEnd: "2026-12-20", kind: "instruction", schoolDays: 5, termNumber: 1, breaks: [], unitIds: [U2], lessonsFollowUnitId: null },
  { weekStart: "2026-12-21", weekEnd: "2026-12-27", kind: "break", schoolDays: 0, termNumber: 1, breaks: WINTER, unitIds: [], lessonsFollowUnitId: null },
  { weekStart: "2026-12-28", weekEnd: "2027-01-03", kind: "break", schoolDays: 0, termNumber: 1, breaks: WINTER, unitIds: [], lessonsFollowUnitId: null },
  { weekStart: "2027-01-04", weekEnd: "2027-01-10", kind: "instruction", schoolDays: 5, termNumber: 1, breaks: [], unitIds: [U2], lessonsFollowUnitId: null },
  { weekStart: "2027-01-11", weekEnd: "2027-01-17", kind: "instruction", schoolDays: 5, termNumber: 1, breaks: [], unitIds: [U3], lessonsFollowUnitId: null },
  { weekStart: "2027-01-18", weekEnd: "2027-01-24", kind: "instruction", schoolDays: 5, termNumber: 1, breaks: [], unitIds: [], lessonsFollowUnitId: U3 },
];

const PACING_UNITS_CALENDAR: PacingUnit[] = [
  { id: U1, termNumber: 1, orderIndex: 0, title: "Place value", durationWeeks: 2, pacingStart: "2026-11-16", pacingEnd: "2026-11-29", placement: "calendar", teacherStart: null, teacherStartDisplaced: null, instructionWeeks: 2 },
  { id: U2, termNumber: 1, orderIndex: 1, title: "Multiplication", durationWeeks: 4, pacingStart: "2026-11-30", pacingEnd: "2027-01-10", placement: "calendar", teacherStart: null, teacherStartDisplaced: null, instructionWeeks: 4 },
  { id: U3, termNumber: 1, orderIndex: 2, title: "Division", durationWeeks: 1, pacingStart: "2027-01-11", pacingEnd: "2027-01-17", placement: "calendar", teacherStart: null, teacherStartDisplaced: null, instructionWeeks: 1 },
];

/** FX-backend §15 — GET …/pacing: a published version laid on its classroom calendar, no banner. */
export const FIXTURE_CURRICULUM_VERSION_PACING: CurriculumVersionPacingPayload = {
  versionId: FIXTURE_PACING_VERSION_ID,
  status: "PUBLISHED",
  mode: "live",
  editable: true,
  today: "2026-12-02",
  startDate: "2026-11-16",
  startSource: "effective_from",
  calendar: PACING_FIXTURE_CALENDAR,
  datesMayBeStale: false,
  weeks: PACING_WEEKS_CALENDAR,
  weeksTruncated: false,
  units: PACING_UNITS_CALENDAR,
  recomputed: null,
};

/** FX-backend §15 — GET …/pacing after the classroom calendar was corrected to add the winter break. */
export const FIXTURE_CURRICULUM_VERSION_PACING_RECOMPUTED: CurriculumVersionPacingPayload = {
  ...FIXTURE_CURRICULUM_VERSION_PACING,
  recomputed: {
    id: FIXTURE_PACING_RECOMPUTE_ID,
    at: "2026-11-20T15:04:05.000Z",
    since: "2026-11-20T15:04:05.000Z",
    reason: "calendar_changed",
    calendar: { resolvedVia: "CLASSROOM", source: "manual" },
    movedUnits: [
      { unitId: U2, title: "Multiplication", before: { pacingStart: "2026-11-30", pacingEnd: "2026-12-27" }, after: { pacingStart: "2026-11-30", pacingEnd: "2027-01-10" } },
      { unitId: U3, title: "Division", before: { pacingStart: "2026-12-28", pacingEnd: "2027-01-03" }, after: { pacingStart: "2027-01-11", pacingEnd: "2027-01-17" } },
    ],
    displacedTeacherStartUnitIds: [],
    acknowledgedAt: null,
  },
};

/** FX-backend §15 — PATCH body: Multiplication starts a week late. */
export const FIXTURE_UNIT_PACING_EDIT_REQUEST: UnitPacingEditRequest = { pacingStart: "2026-12-07" };

/** FX-backend §15 — PATCH 200 after FIXTURE_UNIT_PACING_EDIT_REQUEST on FIXTURE_CURRICULUM_VERSION_PACING. */
export const FIXTURE_CURRICULUM_VERSION_PACING_EDITED: CurriculumVersionPacingEditedPayload = {
  ...FIXTURE_CURRICULUM_VERSION_PACING,
  weeks: [
    PACING_WEEKS_CALENDAR[0]!,
    PACING_WEEKS_CALENDAR[1]!,
    { ...PACING_WEEKS_CALENDAR[2]!, unitIds: [], lessonsFollowUnitId: U1 },
    PACING_WEEKS_CALENDAR[3]!,
    PACING_WEEKS_CALENDAR[4]!,
    PACING_WEEKS_CALENDAR[5]!,
    PACING_WEEKS_CALENDAR[6]!,
    PACING_WEEKS_CALENDAR[7]!,
    { ...PACING_WEEKS_CALENDAR[8]!, unitIds: [U2] },
    { ...PACING_WEEKS_CALENDAR[9]!, unitIds: [U3], lessonsFollowUnitId: null },
  ],
  units: [
    PACING_UNITS_CALENDAR[0]!,
    { ...PACING_UNITS_CALENDAR[1]!, pacingStart: "2026-12-07", pacingEnd: "2027-01-17", placement: "teacher_start", teacherStart: "2026-12-07" },
    { ...PACING_UNITS_CALENDAR[2]!, pacingStart: "2027-01-18", pacingEnd: "2027-01-24" },
  ],
  edit: {
    unitId: U2,
    teacherStart: { before: null, after: "2026-12-07" },
    movedUnits: [
      { unitId: U2, title: "Multiplication", before: { pacingStart: "2026-11-30", pacingEnd: "2027-01-10" }, after: { pacingStart: "2026-12-07", pacingEnd: "2027-01-17" } },
      { unitId: U3, title: "Division", before: { pacingStart: "2027-01-11", pacingEnd: "2027-01-17" }, after: { pacingStart: "2027-01-18", pacingEnd: "2027-01-24" } },
    ],
  },
};

/** FX-backend §15 — acknowledge body / 200. */
export const FIXTURE_PACING_ACKNOWLEDGE_REQUEST: PacingAcknowledgeRequest = { recomputeId: FIXTURE_PACING_RECOMPUTE_ID };
export const FIXTURE_PACING_ACKNOWLEDGED: PacingAcknowledgedPayload = {
  versionId: FIXTURE_PACING_VERSION_ID,
  recomputeId: FIXTURE_PACING_RECOMPUTE_ID,
  acknowledgedAt: "2026-11-23T14:00:00.000Z",
};

/* Typed refusals — each against FIXTURE_CURRICULUM_VERSION_PACING (the request is in the comment). */
/** {pacingStart: "2026-02-30"} */
export const FIXTURE_UNIT_PACING_INVALID_DATE = {
  error: "pacingStart must be a real date (YYYY-MM-DD) or null.",
  code: "invalid_date",
} as const;
/** a unit id of another version */
export const FIXTURE_UNIT_PACING_UNIT_NOT_FOUND = {
  error: "Unit not found in this version.",
  code: "unit_not_found",
  unitId: FIXTURE_PACING_FOREIGN_UNIT_ID,
} as const;
/** the version was archived */
export const FIXTURE_UNIT_PACING_CLOSED = {
  error: "This version's pacing can no longer be changed.",
  code: "pacing_closed",
  status: "ARCHIVED",
} as const;
/** {pacingStart: "2026-11-09"} */
export const FIXTURE_UNIT_PACING_START_OUT_OF_RANGE = {
  error: "Pick a start date on or after this version's start date and within two years of it.",
  code: "start_out_of_range",
  earliestStart: "2026-11-16",
  latestStart: "2027-01-22",
} as const;
/** on a version with no start date: Multiplication before Place value has a start */
export const FIXTURE_UNIT_PACING_FIRST_UNIT_START_REQUIRED = {
  error: "Set the first unit's start date first.",
  code: "first_unit_start_required",
  firstUnitId: FIXTURE_PACING_UNIT_1_ID,
} as const;
/** {pacingStart: "2026-12-22"} — inside Winter break */
export const FIXTURE_UNIT_PACING_START_NOT_SCHOOL_DAY = {
  error: "That day isn't a school day on the class calendar.",
  code: "start_not_school_day",
  nextSchoolDay: "2027-01-04",
} as const;
/** Multiplication {pacingStart: "2026-11-17"} — Place value would not keep its first week */
export const FIXTURE_UNIT_PACING_START_TOO_EARLY = {
  error: "The unit before it needs at least its first week.",
  code: "start_too_early",
  previousUnitId: FIXTURE_PACING_UNIT_1_ID,
  earliestStart: "2026-11-23",
} as const;
/** Multiplication {pacingStart: "2027-01-18"} — it and Division would run past the end of the calendar */
export const FIXTURE_UNIT_PACING_START_TOO_LATE = {
  error: "That leaves no room on the calendar for the units after it.",
  code: "start_too_late",
  affectedUnitIds: [FIXTURE_PACING_UNIT_2_ID, FIXTURE_PACING_UNIT_3_ID],
  latestStart: "2026-12-07",
} as const;
/** GET or PATCH while brain-svc is unreachable */
export const FIXTURE_PACING_UNAVAILABLE = {
  error: "Pacing is unavailable right now; nothing was changed.",
  code: "pacing_unavailable",
  retryable: true,
} as const;
/** acknowledge with no recompute on the version */
export const FIXTURE_PACING_NOTHING_TO_ACKNOWLEDGE = {
  error: "There is no calendar change to dismiss.",
  code: "nothing_to_acknowledge",
} as const;
/** acknowledge with an old recomputeId */
export const FIXTURE_PACING_RECOMPUTE_SUPERSEDED = {
  error: "The calendar changed again; review the newest change.",
  code: "recompute_superseded",
  currentRecomputeId: FIXTURE_PACING_RECOMPUTE_ID,
} as const;

/* =========================================================================
 * 16. The class claim on every lesson payload (learning-svc) — FX07 item 1
 *    POST /api/learning/lesson-shell/prepare READY (fresh AND resume):
 *    top-level `objectiveBinding`; GET /api/learning/lesson-shell/:id and the
 *    sessions reads: `curriculumProvenance.objectiveBinding`. One server
 *    verdict (services/holiday-target.ts learnerObjectiveBinding). Never
 *    derive a class line from lessonGoal.role/kind. Lands with LS-A (the
 *    web-local mirror's explicit nulls with WEB-MIRRORS).
 * ========================================================================= */

export const OBJECTIVE_BINDING_STATES = ["bound", "bridge", "unbound"] as const;
export type ObjectiveBindingState = (typeof OBJECTIVE_BINDING_STATES)[number];

/** The curriculum tiers that can ever carry a class claim (learning-svc AUTHORITATIVE_CURRICULUM_SOURCES). */
export const CLASS_PLAN_CURRICULUM_SOURCES = ["teacher_uploaded_plan", "school_curriculum", "district_curriculum"] as const;

export interface LearnerObjectiveBindingPayload {
  state: ObjectiveBindingState;
  /** The server's copy-rule verdict for THIS session TODAY — the only key a class line may read. */
  classClaimAllowed: boolean;
}

export type LearnerClassClaim = "bound" | "bridge";

/**
 * The one client rule for "From your class this week" (bound) / "Getting
 * ready for your class topic" (bridge): the server's verdict, nothing else.
 * Absent, null, unbound or classClaimAllowed:false → null (practice copy).
 */
export function learnerClassClaim(binding: LearnerObjectiveBindingPayload | null | undefined): LearnerClassClaim | null {
  if (!binding || binding.classClaimAllowed !== true) return null;
  return binding.state === "bound" || binding.state === "bridge" ? binding.state : null;
}

/** The READY `curriculum` block (@aivo/lesson-shell PrepareLessonResponse.curriculum). */
export interface PrepareCurriculumPayload {
  schoolingMode: string | null;
  deliveryMode: string;
  curriculumSource: string | null;
  resolutionState: "resolved" | "degraded" | "unavailable";
  degradation: { code: string; retryable: boolean; messageKey: string } | null;
}

/** The class-claim keys of a READY prepare body — the same on a fresh serve and a same-day resume. */
export interface PrepareClassClaimPayload {
  objectiveBinding: LearnerObjectiveBindingPayload | null;
  lessonGoal: LessonGoalPayload | null;
  /** Absent on the web-local runtime and on a resume of a session prepared before FX-backend. */
  curriculum?: PrepareCurriculumPayload;
}

export const FIXTURE_OBJECTIVE_BINDING_BOUND: LearnerObjectiveBindingPayload = { state: "bound", classClaimAllowed: true };
export const FIXTURE_OBJECTIVE_BINDING_BRIDGE: LearnerObjectiveBindingPayload = { state: "bridge", classClaimAllowed: true };
export const FIXTURE_OBJECTIVE_BINDING_UNBOUND: LearnerObjectiveBindingPayload = { state: "unbound", classClaimAllowed: false };
/** Bound, claim withheld: a break day, a holiday-plan item, alignment off, a non-class source, or a later day. */
export const FIXTURE_OBJECTIVE_BINDING_WITHHELD: LearnerObjectiveBindingPayload = { state: "bound", classClaimAllowed: false };

/** FX-backend §16 — a class-plan serve's curriculum block. */
export const FIXTURE_PREPARE_CURRICULUM_CLASS_PLAN: PrepareCurriculumPayload = {
  schoolingMode: "in_school",
  deliveryMode: "school_sync",
  curriculumSource: "teacher_uploaded_plan",
  resolutionState: "resolved",
  degradation: null,
};

/**
 * FX-backend §16 — a bridge toward the class objective. `goal` is the
 * objective's OWN text with its standard code stripped (C9: on a bridge the
 * child works below the objective, so a code would name the grade they are
 * below) and no "this week's class topic" sentence; `warmUp` is the bridge
 * trace; the class words are the client's, keyed on the binding.
 */
export const FIXTURE_PREPARE_LESSON_GOAL_BRIDGE: LessonGoalPayload = {
  goal: "Fluently add and subtract multi-digit whole numbers",
  kind: "objective",
  warmUp: "Add and subtract within 1000",
  role: "bridge",
  supports: ["small_steps"],
  bridgeKind: "warmup",
  plannedSessions: null,
};

/**
 * FX-backend §16 — teacherAlignment off: the default walk serves its own
 * target, so role reads "target" while there is NO binding. No class line.
 */
export const FIXTURE_PREPARE_LESSON_GOAL_ALIGNMENT_OFF: LessonGoalPayload = {
  goal: "Add and subtract within 1000",
  kind: "objective",
  warmUp: null,
  role: "target",
  supports: [],
  bridgeKind: null,
  plannedSessions: null,
};

export const FIXTURE_PREPARE_CLASS_CLAIM_BOUND: PrepareClassClaimPayload = {
  objectiveBinding: FIXTURE_OBJECTIVE_BINDING_BOUND,
  lessonGoal: FIXTURE_PREPARE_LESSON_GOAL,
  curriculum: FIXTURE_PREPARE_CURRICULUM_CLASS_PLAN,
};

export const FIXTURE_PREPARE_CLASS_CLAIM_BRIDGE: PrepareClassClaimPayload = {
  objectiveBinding: FIXTURE_OBJECTIVE_BINDING_BRIDGE,
  lessonGoal: FIXTURE_PREPARE_LESSON_GOAL_BRIDGE,
  curriculum: FIXTURE_PREPARE_CURRICULUM_CLASS_PLAN,
};

/** FX-backend §16 — the bridge session resumed on a LATER day: same goal card, no class line. */
export const FIXTURE_RESUME_CLASS_CLAIM_LATER_DAY: PrepareClassClaimPayload = {
  objectiveBinding: { state: "bridge", classClaimAllowed: false },
  lessonGoal: FIXTURE_PREPARE_LESSON_GOAL_BRIDGE,
  curriculum: FIXTURE_PREPARE_CURRICULUM_CLASS_PLAN,
};

export const FIXTURE_PREPARE_CLASS_CLAIM_ALIGNMENT_OFF: PrepareClassClaimPayload = {
  objectiveBinding: null,
  lessonGoal: FIXTURE_PREPARE_LESSON_GOAL_ALIGNMENT_OFF,
  curriculum: FIXTURE_PREPARE_CURRICULUM_CLASS_PLAN,
};

/** FX-backend §16 — the web-local (self-contained) runtime, fresh and resume: never a class claim. */
export const FIXTURE_PREPARE_CLASS_CLAIM_WEB_LOCAL: PrepareClassClaimPayload = {
  objectiveBinding: null,
  lessonGoal: null,
};

/* =========================================================================
 * 17. GET /api/learning/learners/:learnerId/class-week?subject=&week=
 *    (learning-svc) services/learning-svc/src/routes/learner-class-week.ts —
 *    FX07 item 2, the parent "this week in class" card. Guardian only; the
 *    child gets 403 adult_view_only. Binding-only states; no level, grade,
 *    mapping internals or other child anywhere. Lands with LS-A.
 * ========================================================================= */

export const PARENT_CLASS_WEEK_STATES = ["taught", "building_toward", "not_yet"] as const;
export type ParentClassWeekState = (typeof PARENT_CLASS_WEEK_STATES)[number];

export const PARENT_CLASS_WEEK_REASONS = ["no_class_objective_this_week", "class_on_break"] as const;
export type ParentClassWeekReason = (typeof PARENT_CLASS_WEEK_REASONS)[number];

/** Keys that never appear anywhere in a class-week body (checked on the serialized body). */
export const PARENT_CLASS_WEEK_FORBIDDEN_KEYS = [
  "deliveryBand", "deliveryLevel", "gradeBand", "gradeLevel", "enrolledGrade", "targetGrade",
  "mappingStatus", "steering", "skillRefs", "skillId", "counts", "students", "learnerIds",
  "teacherId", "email", "sessionId", "lastSessionAt",
] as const;

export interface ParentClassWeekObjective {
  /** `wp:<planId>:<orderIndex>` (weekly plan) or the syllabus objective id — §12's key. */
  objectiveKey: string;
  /** The teacher's objective text, verbatim (adult-facing: standard codes stay). */
  text: string;
  state: ParentClassWeekState;
}

export interface ParentClassWeekClass {
  classroomId: string;
  className: string;
  /** Canonical subject key; null only for a subject-less class with no plan or syllabus this week. */
  subject: string | null;
  /** The lead teacher (C6 name rule: users.name trimmed, 1–80 chars, no "@", active, same tenant); else null. */
  teacher: { displayName: string } | null;
  week: { start: string; end: string; timezone: string };
  objectiveSource: ObjectiveCoverageSource | null;
  /** Non-null ⇒ objectiveSource null and objectives []. */
  reason: ParentClassWeekReason | null;
  objectives: ParentClassWeekObjective[];
}

export interface ParentClassWeekPayload {
  learnerId: string;
  /** The effective setting the lesson planner applies (unreadable reads "off"). */
  teacherAlignment: TeacherAlignmentValue;
  classes: ParentClassWeekClass[];
}

const FIXTURE_PCW_LEARNER_ID = "11111111-1111-4111-8111-111111111111";
const FIXTURE_PCW_READING_CLASSROOM_ID = "8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a8a";
const FIXTURE_PCW_MAIN_IDEA_ID = "5e5e5e5e-5e5e-45e5-8e5e-5e5e5e5e5e5e";
const FIXTURE_PCW_DETAILS_ID = "6f6f6f6f-6f6f-46f6-8f6f-6f6f6f6f6f6f";

const FIXTURE_PCW_MATH_CLASS: ParentClassWeekClass = {
  classroomId: FIXTURE_CLASSROOM_ID,
  className: "4A Math",
  subject: "math",
  teacher: { displayName: "Ms. Rivera" },
  week: { start: "2026-10-26", end: "2026-10-30", timezone: "America/Chicago" },
  objectiveSource: "weekly_plan",
  reason: null,
  objectives: [
    {
      objectiveKey: `wp:${FIXTURE_PLAN_ID}:0`,
      text: "Fluently add and subtract multi-digit whole numbers (4.NBT.B.4)",
      state: "building_toward",
    },
  ],
};

/** FX-backend §17 — two classes: a weekly-plan bridge; a syllabus unit taught + not yet. */
export const FIXTURE_PARENT_CLASS_WEEK: ParentClassWeekPayload = {
  learnerId: FIXTURE_PCW_LEARNER_ID,
  teacherAlignment: "on",
  classes: [
    FIXTURE_PCW_MATH_CLASS,
    {
      classroomId: FIXTURE_PCW_READING_CLASSROOM_ID,
      className: "4A Reading",
      subject: "reading",
      teacher: { displayName: "Mr. Okafor" },
      week: { start: "2026-10-26", end: "2026-11-01", timezone: "America/Chicago" },
      objectiveSource: "syllabus_unit",
      reason: null,
      objectives: [
        { objectiveKey: FIXTURE_PCW_MAIN_IDEA_ID, text: "Determine the main idea of a text", state: "taught" },
        { objectiveKey: FIXTURE_PCW_DETAILS_ID, text: "Explain how key details support the main idea", state: "not_yet" },
      ],
    },
  ],
};

/** FX-backend §17 — no weekly plan and no paced unit; the lead teacher's account is deactivated. */
export const FIXTURE_PARENT_CLASS_WEEK_NO_OBJECTIVE: ParentClassWeekPayload = {
  learnerId: FIXTURE_PCW_LEARNER_ID,
  teacherAlignment: "on",
  classes: [
    {
      ...FIXTURE_PCW_MATH_CLASS,
      teacher: null,
      week: { start: "2026-10-26", end: "2026-11-01", timezone: "America/Chicago" },
      objectiveSource: null,
      reason: "no_class_objective_this_week",
      objectives: [],
    },
  ],
};

/** FX-backend §17 — the class calendar marks the day as a break. */
export const FIXTURE_PARENT_CLASS_WEEK_ON_BREAK: ParentClassWeekPayload = {
  learnerId: FIXTURE_PCW_LEARNER_ID,
  teacherAlignment: "on",
  classes: [
    {
      ...FIXTURE_PCW_MATH_CLASS,
      week: { start: "2026-11-23", end: "2026-11-29", timezone: "America/Chicago" },
      objectiveSource: null,
      reason: "class_on_break",
      objectives: [],
    },
  ],
};

/** FX-backend §17 — teacherAlignment off: the topic stays visible; lessons did not follow it. */
export const FIXTURE_PARENT_CLASS_WEEK_ALIGNMENT_OFF: ParentClassWeekPayload = {
  learnerId: FIXTURE_PCW_LEARNER_ID,
  teacherAlignment: "off",
  classes: [
    {
      ...FIXTURE_PCW_MATH_CLASS,
      objectives: [{ ...FIXTURE_PCW_MATH_CLASS.objectives[0]!, state: "not_yet" }],
    },
  ],
};

/** FX-backend §17 — no live enrollment. */
export const FIXTURE_PARENT_CLASS_WEEK_NO_CLASSES: ParentClassWeekPayload = {
  learnerId: FIXTURE_PCW_LEARNER_ID,
  teacherAlignment: "on",
  classes: [],
};

/** FX-backend §17 — the child's own token (403). */
export const FIXTURE_PARENT_CLASS_WEEK_ADULT_VIEW_ONLY = {
  error: { code: "adult_view_only", message: "this view is for the child's adults", retryable: false },
} as const;

/** FX-backend §17 — a malformed or impossible week (400). */
export const FIXTURE_PARENT_CLASS_WEEK_INVALID_WEEK = {
  error: { code: "invalid_week", message: "week must be a YYYY-MM-DD date", retryable: false },
} as const;

/* =========================================================================
 * 18–21. FX08 — holiday learning the family sets once
 *   18  summerBridge beside holidayLearning on GET|PUT
 *       /api/family/learner-settings/:learnerId (family-svc; §8's types and
 *       fixtures gain it when FAM-HOL lands — until then the amended shapes
 *       are the *_WITH_SUMMER_BRIDGE types/fixtures below)
 *   19  GET|PATCH /api/family/learners/:learnerId/holiday-plans[/:planId]
 *       (+ items/:itemId/move, approve/decline/pause/resume) — family-svc
 *   20  breakMode on GET /api/learning/learners/:learnerId/mission and
 *       GET …/holiday-today — learning-svc
 *   21  familyHolidayPlan on GET /api/family/teacher/students — family-svc
 * No level field, no date on any learner block; teacher block = two keys.
 * Lands with FAM-HOL (18, 19, 21), LS-A (20), BR-PACE (brain side of 18/19).
 * FX-backend C25: this world is keyed f0800000-… (its design reused literals
 * the fx06-pacing world also used).
 * ========================================================================= */

// ---- 18: the family's break settings --------------------------------------
export const SUMMER_BRIDGE_VALUES = ["on", "off"] as const;
export type SummerBridgeValue = (typeof SUMMER_BRIDGE_VALUES)[number];

/** No tenant default: next-grade work is never inferred. */
export const SUMMER_BRIDGE_SOURCES = ["learner", "platform_default"] as const;
export type SummerBridgeSource = (typeof SUMMER_BRIDGE_SOURCES)[number];

/** §8's GET/PUT 200 frozen subset once FAM-HOL lands: five keys. */
export interface LearnerAlignmentSettingsWithSummerBridgePayload
  extends Omit<LearnerAlignmentSettingsPayload, "alignmentPreferences"> {
  /** `summerBridge` is present exactly when summerBridgeEffective.source === "learner". */
  alignmentPreferences: LearnerAlignmentSettingsPayload["alignmentPreferences"] & { summerBridge?: SummerBridgeValue };
  /** The brain resolver's own rule: learner flag OR any active pacing plan opted in. */
  summerBridgeEffective: { summerBridge: SummerBridgeValue; source: SummerBridgeSource };
}

/** §8's PUT body once FAM-HOL lands: one more closed key. */
export interface AlignmentSettingsWithSummerBridgeUpdateRequest {
  alignmentPreferences: AlignmentSettingsUpdateRequest["alignmentPreferences"] & {
    /** null = back to the platform default (off). */
    summerBridge?: SummerBridgeValue | null;
  };
}

/** FX-backend §18 — FIXTURE_LEARNER_ALIGNMENT_SETTINGS as it reads once FAM-HOL lands. */
export const FIXTURE_LEARNER_ALIGNMENT_SETTINGS_WITH_SUMMER_BRIDGE: LearnerAlignmentSettingsWithSummerBridgePayload = {
  ...FIXTURE_LEARNER_ALIGNMENT_SETTINGS,
  alignmentPreferences: { holidayLearning: "automatic", summerBridge: "on" },
  summerBridgeEffective: { summerBridge: "on", source: "learner" },
};

/** FX-backend §18 — FIXTURE_ALIGNMENT_SETTINGS_UPDATE_REQUEST as it reads once FAM-HOL lands. */
export const FIXTURE_ALIGNMENT_SETTINGS_UPDATE_REQUEST_WITH_SUMMER_BRIDGE: AlignmentSettingsWithSummerBridgeUpdateRequest = {
  alignmentPreferences: { holidayLearning: "automatic", teacherAlignment: null, summerBridge: "on" },
};

/** 400 — summerBridge outside {on, off, null}; nothing is stored. */
export const FIXTURE_SUMMER_BRIDGE_INVALID = {
  error: "summerBridge must be 'on' or 'off'",
  code: "invalid_alignment_preferences",
  field: "summerBridge",
} as const;

// ---- 19: holiday plan review ----------------------------------------------
export const HOLIDAY_PLAN_STATUSES = ["DRAFT", "APPROVED", "ACTIVE", "PAUSED", "ENDED"] as const;
export type HolidayPlanStatusValue = (typeof HOLIDAY_PLAN_STATUSES)[number];

/** Why the deterministic planner chose an activity (brain holiday_planner.py). */
export const HOLIDAY_SELECTION_BASES = ["teacher_syllabus", "skill_graph", "unmastered_review", "lms_due", "maintenance"] as const;
export type HolidaySelectionBasis = (typeof HOLIDAY_SELECTION_BASES)[number];

export const HOLIDAY_ACTIVATION_ACTORS = ["system", "parent"] as const;
export type HolidayActivationActor = (typeof HOLIDAY_ACTIVATION_ACTORS)[number];

export const HOLIDAY_ACTIVATION_BASES = ["automatic", "parent_approved", "parent_started", "replanned"] as const;
export type HolidayActivationBasis = (typeof HOLIDAY_ACTIVATION_BASES)[number];

export const HOLIDAY_PLAN_END_REASONS = ["break_over", "declined", "replanned", "archived"] as const;
export type HolidayPlanEndReason = (typeof HOLIDAY_PLAN_END_REASONS)[number];

/**
 * C8: plan reads are ADULT payloads. When a LEARNER token reads one (the
 * HOLIDAY_PLAN_READ "self" path), every activity's `whySelected` is this
 * class-neutral line instead — a break day never carries a class claim.
 * Learner surfaces use only GET …/holiday-today, which carries no whySelected.
 */
export const HOLIDAY_PLAN_LEARNER_WHY_SELECTED = "Getting ready for what comes next.";

export interface HolidayPlanActivityPayload {
  id: string;
  subject: string;
  tutor: string;
  objectiveId: string | null;
  objectiveText: string;
  activityType: "review" | "practice" | "preview" | "game";
  minutes: number;
  /** Server-authored, source-honest plain language. */
  whySelected: string;
  adaptationExpected: string;
  optional: boolean;
  status: "planned" | "completed" | "skipped" | "moved" | "missed";
  completedAt: string | null;
  movedFromDate: string | null;
  sourceRef: { kind: "unmastered_objective" | "upcoming_unit" | "lms_due" | "maintenance"; label: string };
  /** null = stored before FX-backend (render whySelected only). */
  selectionBasis: HolidaySelectionBasis | null;
}

export interface HolidayPlanDayPayload {
  date: string;
  kind: "activity" | "rest" | "offline";
  activities: HolidayPlanActivityPayload[];
}

export interface HolidayPlanLifecycle {
  activation: { at: string; by: HolidayActivationActor; basis: HolidayActivationBasis } | null;
  /** Only while status === "PAUSED". */
  pausedAt: string | null;
  /** Only while status === "ENDED". */
  endedAt: string | null;
  endReason: HolidayPlanEndReason | null;
}

export interface HolidayPlanReviewPayload {
  id: string;
  learnerId: string;
  breakRef: { calendarId: string | null; breakId: string | null; name: string; startDate: string; endDate: string; timezone: string };
  status: HolidayPlanStatusValue;
  /** System-drafted for an upcoming break; with status DRAFT this is the PROPOSED state. */
  proposed: boolean;
  proposal?: { holidayLearning: HolidayLearningValue | null; proposedAt: string | null };
  version: number;
  preferences: {
    availableDays: string[];
    preferredTimes: string[];
    maxMinutesPerDay: number;
    restDays: string[];
    offlineDays: string[];
    emphasizeSubjects: string[];
    excludeSubjects: string[];
    focus: "review" | "maintain" | "prepare" | "balanced";
  };
  days: HolidayPlanDayPayload[];
  totals: { plannedMinutes: number; activeDays: number; restDays: number };
  workloadWarning?: { reason: string };
  /** Present only when the PARENT approved (a system approval never stamps it). */
  approval?: { approvedBy: string; approvedAt: string; reminderPreference: "daily" | "day_before" | "none" };
  lifecycle: HolidayPlanLifecycle;
  provenance: { recommendationInputs: string[]; generatedAt: string };
  generationPolicyVersion: string | null;
  supersedesPlanId: string | null;
  rationale: string | null;
  readOnly: boolean;
}

export interface HolidayPlanListRow {
  id: string;
  status: HolidayPlanStatusValue;
  proposed: boolean;
  version: number;
  breakId: string | null;
  startDate: string;
  endDate: string;
  totalMinutes: number | null;
  supersedesPlanId: string | null;
  createdAt: string;
  lifecycle: HolidayPlanLifecycle;
}
export interface HolidayPlanListPayload {
  learnerId: string;
  readOnly: boolean;
  plans: HolidayPlanListRow[];
}

/** PATCH body (browser form): existing activities only; leave one out to remove it. */
export interface HolidayPlanEditRequest {
  expectedVersion: number;
  days: Array<{
    date: string;
    kind: "activity" | "rest" | "offline";
    activities: Array<{ id: string; minutes?: number; optional?: boolean }>;
  }>;
}
export interface HolidayPlanMoveRequest {
  toDate: string;
  expectedVersion: number;
}
export interface HolidayPlanItemMovedPayload {
  moved: boolean;
  itemId?: string;
  toDate: string;
  planVersion: number;
}
export interface HolidayPlanTransitionPayload {
  planId: string;
  status: HolidayPlanStatusValue;
  from: HolidayPlanStatusValue;
  version: number;
  idempotent: boolean;
}
export interface HolidayPlanDeclinedPayload {
  planId: string;
  status: "ENDED";
  from: HolidayPlanStatusValue;
  idempotent: boolean;
  reason?: "declined";
}

const FX08_LEARNER_ID = "11111111-1111-4111-8111-111111111111";
const FX08_PLAN_ID = "f0800000-0000-4000-8000-000000000001";
const FX08_DECLINED_PLAN_ID = "f0800000-0000-4000-8000-000000000002";
const FX08_CALENDAR_ID = "f0800000-0000-4000-8000-000000000003";
const FX08_BREAK_ID = "f0800000-0000-4000-8000-000000000004";
const FX08_ACT_MATH = "f0800000-0000-4000-8000-000000000005";
const FX08_ACT_READING_GAME = "f0800000-0000-4000-8000-000000000006";
const FX08_ACT_READING_PREVIEW = "f0800000-0000-4000-8000-000000000007";
const FX08_MATH_OBJECTIVE_ID = "f0800000-0000-4000-8000-000000000008";
const FX08_DECLINED_BREAK_ID = "f0800000-0000-4000-8000-000000000009";
const FX08_UNKNOWN_ACTIVITY_ID = "f0800000-0000-4000-8000-000000000010";
const FX08_ADAPTATION = "AIVO adjusts how each activity is presented as your child works.";

const FX08_MATH_PREVIEW: HolidayPlanActivityPayload = {
  id: FX08_ACT_MATH,
  subject: "math",
  tutor: "nova",
  objectiveId: FX08_MATH_OBJECTIVE_ID,
  objectiveText: "Multiply a whole number of up to four digits by a one-digit whole number",
  activityType: "preview",
  minutes: 15,
  // The PARENT view (C8): a teacher_syllabus activity may name the class; a learner token reads HOLIDAY_PLAN_LEARNER_WHY_SELECTED.
  whySelected: "A head start on what the class works on next.",
  adaptationExpected: FX08_ADAPTATION,
  optional: false,
  status: "planned",
  completedAt: null,
  movedFromDate: null,
  sourceRef: { kind: "upcoming_unit", label: "Multiply a whole number of up to four digits by a one-digit whole number" },
  selectionBasis: "teacher_syllabus",
};
const FX08_READING_GAME: HolidayPlanActivityPayload = {
  id: FX08_ACT_READING_GAME,
  subject: "reading",
  tutor: "sage",
  objectiveId: null,
  objectiveText: "",
  activityType: "game",
  minutes: 10,
  whySelected: "A quick, playful practice to keep skills fresh over the break.",
  adaptationExpected: FX08_ADAPTATION,
  optional: true,
  status: "planned",
  completedAt: null,
  movedFromDate: null,
  sourceRef: { kind: "maintenance", label: "Keep reading skills fresh" },
  selectionBasis: "maintenance",
};
const FX08_READING_PREVIEW: HolidayPlanActivityPayload = {
  id: FX08_ACT_READING_PREVIEW,
  subject: "reading",
  tutor: "sage",
  objectiveId: null,
  objectiveText: "Determine the main idea of a text",
  activityType: "preview",
  minutes: 15,
  // Skill-graph preview: never "the class" (the FX-backend honesty fix).
  whySelected: "A first look at what comes next in this subject's skill path.",
  adaptationExpected: FX08_ADAPTATION,
  optional: false,
  status: "planned",
  completedAt: null,
  movedFromDate: null,
  sourceRef: { kind: "upcoming_unit", label: "Determine the main idea of a text" },
  selectionBasis: "skill_graph",
};

const FX08_NO_LIFECYCLE: HolidayPlanLifecycle = { activation: null, pausedAt: null, endedAt: null, endReason: null };
const FX08_AUTO_ACTIVATION = { at: "2026-11-25T06:05:00.000Z", by: "system", basis: "automatic" } as const;

/** FX-backend §19 — PROPOSED: a system DRAFT under ask_me, waiting for Approve / Edit / Decline. */
export const FIXTURE_HOLIDAY_PLAN_PROPOSED: HolidayPlanReviewPayload = {
  id: FX08_PLAN_ID,
  learnerId: FX08_LEARNER_ID,
  breakRef: {
    calendarId: FX08_CALENDAR_ID,
    breakId: FX08_BREAK_ID,
    name: "Thanksgiving Break",
    startDate: "2026-11-25",
    endDate: "2026-11-27",
    timezone: "America/Chicago",
  },
  status: "DRAFT",
  proposed: true,
  proposal: { holidayLearning: "ask_me", proposedAt: "2026-11-18T14:00:00.000Z" },
  version: 1,
  preferences: {
    availableDays: [],
    preferredTimes: [],
    maxMinutesPerDay: 30,
    restDays: ["2026-11-26"],
    offlineDays: [],
    emphasizeSubjects: [],
    excludeSubjects: [],
    focus: "prepare",
  },
  days: [
    { date: "2026-11-25", kind: "activity", activities: [FX08_MATH_PREVIEW, FX08_READING_GAME] },
    { date: "2026-11-26", kind: "rest", activities: [] },
    { date: "2026-11-27", kind: "activity", activities: [FX08_READING_PREVIEW] },
  ],
  totals: { plannedMinutes: 40, activeDays: 2, restDays: 1 },
  lifecycle: FX08_NO_LIFECYCLE,
  provenance: {
    recommendationInputs: [
      "break_dates",
      "availability_preferences",
      "age_workload_policy",
      "upcoming_unit_prerequisites",
      "subject_priorities",
      "break_targets",
    ],
    generatedAt: "2026-11-18T14:00:00.000Z",
  },
  generationPolicyVersion: "holiday-planner/1",
  supersedesPlanId: null,
  rationale: null,
  readOnly: false,
};

/** FX-backend §19 — auto-started under holidayLearning `automatic` ("Started automatically on {date}; ends {breakRef.endDate}"). */
export const FIXTURE_HOLIDAY_PLAN_AUTO_ACTIVE: HolidayPlanReviewPayload = {
  ...FIXTURE_HOLIDAY_PLAN_PROPOSED,
  status: "ACTIVE",
  proposal: { holidayLearning: "automatic", proposedAt: "2026-11-18T14:00:00.000Z" },
  lifecycle: { activation: FX08_AUTO_ACTIVATION, pausedAt: null, endedAt: null, endReason: null },
};

/** FX-backend §19 — paused by the parent (the lifecycle job never reactivates a PAUSED plan). */
export const FIXTURE_HOLIDAY_PLAN_PAUSED: HolidayPlanReviewPayload = {
  ...FIXTURE_HOLIDAY_PLAN_AUTO_ACTIVE,
  status: "PAUSED",
  lifecycle: { activation: FX08_AUTO_ACTIVATION, pausedAt: "2026-11-25T23:10:00.000Z", endedAt: null, endReason: null },
};

/** FX-backend §19 — ended on the first school day (Mon 2026-11-30, learner time). */
export const FIXTURE_HOLIDAY_PLAN_ENDED: HolidayPlanReviewPayload = {
  ...FIXTURE_HOLIDAY_PLAN_AUTO_ACTIVE,
  status: "ENDED",
  days: [
    {
      date: "2026-11-25",
      kind: "activity",
      activities: [{ ...FX08_MATH_PREVIEW, status: "completed", completedAt: "2026-11-25T16:20:00.000Z" }, FX08_READING_GAME],
    },
    { date: "2026-11-26", kind: "rest", activities: [] },
    { date: "2026-11-27", kind: "activity", activities: [FX08_READING_PREVIEW] },
  ],
  lifecycle: { activation: FX08_AUTO_ACTIVATION, pausedAt: null, endedAt: "2026-11-30T06:05:00.000Z", endReason: "break_over" },
};

/** FX-backend §19 — list: the auto-started plan and an earlier declined proposal. */
export const FIXTURE_HOLIDAY_PLAN_LIST: HolidayPlanListPayload = {
  learnerId: FX08_LEARNER_ID,
  readOnly: false,
  plans: [
    {
      id: FX08_PLAN_ID,
      status: "ACTIVE",
      proposed: true,
      version: 1,
      breakId: FX08_BREAK_ID,
      startDate: "2026-11-25",
      endDate: "2026-11-27",
      totalMinutes: 40,
      supersedesPlanId: null,
      createdAt: "2026-11-18T14:00:00.000Z",
      lifecycle: { activation: FX08_AUTO_ACTIVATION, pausedAt: null, endedAt: null, endReason: null },
    },
    {
      id: FX08_DECLINED_PLAN_ID,
      status: "ENDED",
      proposed: true,
      version: 1,
      breakId: FX08_DECLINED_BREAK_ID,
      startDate: "2026-10-12",
      endDate: "2026-10-16",
      totalMinutes: 75,
      supersedesPlanId: null,
      createdAt: "2026-10-05T14:00:00.000Z",
      lifecycle: { activation: null, pausedAt: null, endedAt: "2026-10-06T19:42:00.000Z", endReason: "declined" },
    },
  ],
};

/** FX-backend §19 — PATCH a PROPOSED plan: shorten math, drop nothing, move the reading game to Friday. */
export const FIXTURE_HOLIDAY_PLAN_EDIT_REQUEST: HolidayPlanEditRequest = {
  expectedVersion: 1,
  days: [
    { date: "2026-11-25", kind: "activity", activities: [{ id: FX08_ACT_MATH, minutes: 10 }] },
    {
      date: "2026-11-27",
      kind: "activity",
      activities: [{ id: FX08_ACT_READING_PREVIEW }, { id: FX08_ACT_READING_GAME, minutes: 10, optional: true }],
    },
  ],
};

/** FX-backend §19 — PATCH 200 for the request above: ids and server-authored fields unchanged, version 2. */
export const FIXTURE_HOLIDAY_PLAN_EDITED: HolidayPlanReviewPayload = {
  ...FIXTURE_HOLIDAY_PLAN_PROPOSED,
  version: 2,
  days: [
    { date: "2026-11-25", kind: "activity", activities: [{ ...FX08_MATH_PREVIEW, minutes: 10 }] },
    { date: "2026-11-26", kind: "rest", activities: [] },
    { date: "2026-11-27", kind: "activity", activities: [FX08_READING_PREVIEW, FX08_READING_GAME] },
  ],
  totals: { plannedMinutes: 35, activeDays: 2, restDays: 1 },
};

export const FIXTURE_HOLIDAY_PLAN_MOVE_REQUEST: HolidayPlanMoveRequest = { toDate: "2026-11-27", expectedVersion: 1 };
export const FIXTURE_HOLIDAY_PLAN_ITEM_MOVED: HolidayPlanItemMovedPayload = {
  moved: true,
  itemId: FX08_ACT_READING_GAME,
  toDate: "2026-11-27",
  planVersion: 2,
};
export const FIXTURE_HOLIDAY_PLAN_TRANSITION: HolidayPlanTransitionPayload = {
  planId: FX08_PLAN_ID,
  status: "PAUSED",
  from: "ACTIVE",
  version: 1,
  idempotent: false,
};
export const FIXTURE_HOLIDAY_PLAN_DECLINED: HolidayPlanDeclinedPayload = {
  planId: FX08_PLAN_ID,
  status: "ENDED",
  from: "DRAFT",
  idempotent: false,
  reason: "declined",
};

// Typed refusals (message text is not frozen; `code` / keys are).
export const FIXTURE_HOLIDAY_PLAN_FEATURE_DISABLED = { error: "feature_disabled", feature: "holidayPlans" } as const;
export const FIXTURE_HOLIDAY_PLAN_READ_ONLY = { error: "Read-only access — only the parent-owner can change the plan" } as const;
export const FIXTURE_HOLIDAY_PLAN_NOT_DRAFT = { error: "A ACTIVE plan cannot be edited — replan instead", code: "not_draft" } as const;
export const FIXTURE_HOLIDAY_PLAN_VERSION_CONFLICT = {
  error: "The plan changed since you loaded it — reload and retry",
  code: "version_conflict",
  currentVersion: 2,
} as const;
export const FIXTURE_HOLIDAY_PLAN_INVALID_TRANSITION = {
  error: "A ENDED plan cannot move to PAUSED",
  code: "invalid_transition",
  from: "ENDED",
} as const;
export const FIXTURE_HOLIDAY_PLAN_UNKNOWN_ACTIVITY = {
  error: `Activity ${FX08_UNKNOWN_ACTIVITY_ID} is not part of this plan`,
  code: "unknown_activity",
  activityId: FX08_UNKNOWN_ACTIVITY_ID,
} as const;
export const FIXTURE_HOLIDAY_PLAN_DAY_OVER_CAP = {
  error: "Day 2026-11-25 plans 45 minutes — the limit for this age is 30",
  code: "day_over_cap",
} as const;
/** HTTP status per refusal (`read_only` and `feature_disabled` carry no `code` key on the wire). */
export const HOLIDAY_PLAN_TYPED_REFUSAL_STATUS = {
  feature_disabled: 409,
  read_only: 403,
  not_draft: 409,
  version_conflict: 409,
  invalid_transition: 409,
  unknown_activity: 422,
  duplicate_activity: 422,
  day_over_cap: 422,
} as const;

// ---- 20: break mode on the learner home + the plan-day card -----------------
export const BREAK_MODE_KINDS = ["break", "summer"] as const;
export type BreakModeKind = (typeof BREAK_MODE_KINDS)[number];
export const BREAK_MODE_UPCOMING = ["next_term", "next_year"] as const;
export type BreakModeUpcoming = (typeof BREAK_MODE_UPCOMING)[number];

/**
 * Rides GET /api/learning/learners/:learnerId/mission beside `mission`
 * (`breakMode: LearnerBreakModePayload | null`; null = the calendar could not
 * be read). No date, band or level — ever.
 */
export interface LearnerBreakModePayload {
  onBreak: boolean;
  breakKind: BreakModeKind | null;
  /** Non-null only when the planner will actually preview that content today. */
  upcoming: BreakModeUpcoming | null;
}
export const LEARNER_BREAK_MODE_KEYS = ["breakKind", "onBreak", "upcoming"] as const;

export const FIXTURE_BREAK_MODE_SCHOOL_DAY: LearnerBreakModePayload = { onBreak: false, breakKind: null, upcoming: null };
export const FIXTURE_BREAK_MODE_NEXT_TERM: LearnerBreakModePayload = { onBreak: true, breakKind: "break", upcoming: "next_term" };
export const FIXTURE_BREAK_MODE_NEXT_YEAR: LearnerBreakModePayload = { onBreak: true, breakKind: "summer", upcoming: "next_year" };
/** Summer without the opt-in (or no preview): a calm break card, never "Getting ready for …". */
export const FIXTURE_BREAK_MODE_NO_PREVIEW: LearnerBreakModePayload = { onBreak: true, breakKind: "summer", upcoming: null };

export interface HolidayTodayPayload {
  learnerId: string;
  plan: {
    id: string;
    status: "ACTIVE" | "PAUSED";
    version: number;
    startDate: string;
    endDate: string;
    planDay: number | null;
    planLength: number;
  } | null;
  today?: Array<{
    id: string;
    subject: string;
    tutorSlug: string | null;
    activityType: string;
    minutes: number;
    status: "planned" | "completed" | "skipped" | "moved" | "missed";
    /** The activity's own objective — never a class claim. */
    objectiveText: string | null;
    optional: boolean;
  }>;
}
/** FX-backend §20 — day 1 of the plan (shape unchanged, now frozen). */
export const FIXTURE_HOLIDAY_TODAY: HolidayTodayPayload = {
  learnerId: FX08_LEARNER_ID,
  plan: { id: FX08_PLAN_ID, status: "ACTIVE", version: 1, startDate: "2026-11-25", endDate: "2026-11-27", planDay: 1, planLength: 2 },
  today: [
    {
      id: FX08_ACT_MATH,
      subject: "math",
      tutorSlug: "nova",
      activityType: "preview",
      minutes: 15,
      status: "planned",
      objectiveText: "Multiply a whole number of up to four digits by a one-digit whole number",
      optional: false,
    },
    {
      id: FX08_ACT_READING_GAME,
      subject: "reading",
      tutorSlug: "sage",
      activityType: "game",
      minutes: 10,
      status: "planned",
      objectiveText: "",
      optional: true,
    },
  ],
};
/** FX-backend §20 — no plan today (flag off, none ACTIVE, or past plan.endDate in the plan's timezone). */
export const FIXTURE_HOLIDAY_TODAY_NONE: HolidayTodayPayload = { learnerId: FX08_LEARNER_ID, plan: null };

// ---- 21: teacher roster one-liner -------------------------------------------
/** `familyHolidayPlan` on each GET /api/family/teacher/students row (null = nothing to say). */
export interface TeacherFamilyHolidayPlanSummary {
  focus: "review" | "maintain" | "prepare" | "balanced";
  /** Distinct canonical subjects of the plan's activities, sorted, ≤ 6. */
  subjects: string[];
}
/** The block's COMPLETE key set — anything else (items, minutes, dates) is a leak. */
export const TEACHER_HOLIDAY_SUMMARY_KEYS = ["focus", "subjects"] as const;
export const FIXTURE_TEACHER_HOLIDAY_SUMMARY: TeacherFamilyHolidayPlanSummary = {
  focus: "prepare",
  subjects: ["math", "reading"],
};

/* =========================================================================
 * 25–28. FX10 — ZIP or country at learner create, ZIP → district (resolve /
 *     pick / confirm), the parent "Following …" block, and the district
 *     console's ZIP-vs-roster summary.
 *     apps/web POST /api/parent/learners (first-party) → identity-svc
 *     POST /api/users/learners; identity-svc routes/affiliation.ts;
 *     family-svc routes/curriculum-hub.ts + lib/curriculum-following.ts;
 *     identity-svc routes/district-curriculum.ts (resolution-summary).
 *     Lands with FX10-ID (25, 26, 28) and FX10-HUB (27).
 *     FX-backend C25: the summary's tenant/version are keyed f1000000-….
 * ========================================================================= */

// ---- ZIP resolution (sections 25, 26) --------------------------------------
export const ZIP_RESOLUTION_STATUSES = ["single_candidate", "multiple_candidates", "no_match"] as const;
export type ZipResolutionStatus = (typeof ZIP_RESOLUTION_STATUSES)[number];

export const ZIP_RESOLVED_VIA = ["zcta", "zip_zcta_crosswalk"] as const;
export type ZipResolvedVia = (typeof ZIP_RESOLVED_VIA)[number];

export const ZIP_CROSSWALK_TYPES = ["po_box", "unique", "non_zcta"] as const;
export type ZipCrosswalkType = (typeof ZIP_CROSSWALK_TYPES)[number];

/** The server's instruction to the onboarding screen — the only signal to read. */
export const ZIP_RESOLUTION_ACTIONS = ["none", "pick_district", "confirm_district", "no_district_found"] as const;
export type ZipResolutionAction = (typeof ZIP_RESOLUTION_ACTIONS)[number];

export interface ZipDistrictCandidate {
  /** NCES LEAID (7 digits). */
  districtId: string;
  districtName: string;
  state: string;
  /** Land-area overlap share, ORDER ONLY — never render as a percentage. */
  weight: number;
}

export interface ZipResolutionPayload {
  postalCode: string;
  status: ZipResolutionStatus;
  resolvedVia: ZipResolvedVia | null;
  zcta: string | null;
  zipType: ZipCrosswalkType | null;
  action: ZipResolutionAction;
  candidates: ZipDistrictCandidate[];
}

// ---- Learner create (section 25) -------------------------------------------
export const PARENT_LEARNER_GRADE_BANDS = ["preK", "k2", "g35", "g68", "g912"] as const;
export type ParentLearnerGradeBand = (typeof PARENT_LEARNER_GRADE_BANDS)[number];

export interface ParentLearnerCreateRequest {
  firstName: string;
  lastName?: string;
  grade?: ParentLearnerGradeBand;
  iep?: string;
  zipCode?: string;
  country?: string;
  region?: string;
}

/** Frozen subset of the 200 `data` — the rest of the Learner DTO is unchanged. */
export interface ParentLearnerCreatedPayload {
  id: string;
  zipResolution: ZipResolutionPayload | null;
}

/** The apps/web first-party error envelope. */
export interface WebTypedError<C extends string> {
  status: "error";
  error: { code: C; message: string; ref: string };
}

export const FIXTURE_PARENT_LEARNER_CREATE_US_REQUEST: ParentLearnerCreateRequest = {
  firstName: "Maya",
  grade: "g35",
  zipCode: "77036",
};

/** The skip path: a family outside the US records its country, no ZIP. */
export const FIXTURE_PARENT_LEARNER_CREATE_OUTSIDE_US_REQUEST: ParentLearnerCreateRequest = {
  firstName: "Maya",
  grade: "g35",
  country: "GB",
};

export const FIXTURE_PARENT_LEARNER_CREATED_SPLIT_ZIP: ParentLearnerCreatedPayload = {
  id: "11111111-1111-4111-8111-111111111111",
  zipResolution: {
    postalCode: "77036",
    status: "multiple_candidates",
    resolvedVia: "zcta",
    zcta: "77036",
    zipType: null,
    action: "pick_district",
    candidates: [
      { districtId: "4823640", districtName: "HOUSTON ISD", state: "TX", weight: 0.5944 },
      { districtId: "4807830", districtName: "ALIEF ISD", state: "TX", weight: 0.4056 },
    ],
  },
};

export const FIXTURE_PARENT_LEARNER_CREATED_OUTSIDE_US: ParentLearnerCreatedPayload = {
  id: "11111111-1111-4111-8111-111111111111",
  zipResolution: null,
};

export const FIXTURE_LEARNER_CREATE_INVALID_POSTAL_CODE: WebTypedError<"INVALID_POSTAL_CODE"> = {
  status: "error",
  error: { code: "INVALID_POSTAL_CODE", message: "Enter a 5-digit US ZIP code.", ref: "AIVO-400-INVALID_POSTAL_CODE" },
};

export const FIXTURE_LEARNER_CREATE_INVALID_COUNTRY: WebTypedError<"INVALID_COUNTRY"> = {
  status: "error",
  error: { code: "INVALID_COUNTRY", message: "Choose your country from the list.", ref: "AIVO-400-INVALID_COUNTRY" },
};

/** identity-svc's own bodies (reachable through the BFF identity create too). */
export const FIXTURE_IDENTITY_INVALID_POSTAL_CODE = { error: "invalid_postal_code", reason: "us_zip_5_digits" } as const;
export const FIXTURE_IDENTITY_INVALID_COUNTRY = { error: "invalid_country", reason: "letters_2_to_8" } as const;

// ---- Resolve / pick / confirm (section 26) ---------------------------------
export interface AffiliationResolveCandidate {
  districtId: string;
  districtName: string;
  schoolId: null;
  schoolName: null;
  region: string | null;
  /** Ordering prior only (land-area share, capped) — never a probability. */
  confidence: number;
  evidence: string[];
  source: "nces_database";
}

export interface AffiliationResolvePayload {
  /** Always true — the invariant that only a parent confirms; NOT a UI signal. */
  requiresConfirmation: true;
  queryKind: "zip" | "city" | "name";
  candidates: AffiliationResolveCandidate[];
  /** Present iff country is US and a postalCode was sent. */
  zipResolution?: ZipResolutionPayload;
  /** The jurisdiction's LABEL — never "what AIVO follows". */
  frameworkFallback: { framework: string | null; status: "standards_aligned" | "unresolved"; jurisdiction: string | null };
}

const HOUSTON_RESOLVE_CANDIDATE: AffiliationResolveCandidate = {
  districtId: "4823640",
  districtName: "HOUSTON ISD",
  schoolId: null,
  schoolName: null,
  region: "TX",
  confidence: 0.99,
  evidence: ["postal_code_overlap"],
  source: "nces_database",
};

export const FIXTURE_AFFILIATION_RESOLVE_SINGLE: AffiliationResolvePayload = {
  requiresConfirmation: true,
  queryKind: "zip",
  candidates: [HOUSTON_RESOLVE_CANDIDATE],
  zipResolution: {
    postalCode: "77002",
    status: "single_candidate",
    resolvedVia: "zcta",
    zcta: "77002",
    zipType: null,
    action: "none",
    candidates: [{ districtId: "4823640", districtName: "HOUSTON ISD", state: "TX", weight: 1 }],
  },
  frameworkFallback: { framework: "Texas Essential Knowledge and Skills", status: "standards_aligned", jurisdiction: null },
};

export const FIXTURE_AFFILIATION_RESOLVE_SPLIT_ZIP: AffiliationResolvePayload = {
  requiresConfirmation: true,
  queryKind: "zip",
  candidates: [
    { ...HOUSTON_RESOLVE_CANDIDATE, confidence: 0.5944 },
    {
      districtId: "4807830",
      districtName: "ALIEF ISD",
      schoolId: null,
      schoolName: null,
      region: "TX",
      confidence: 0.4056,
      evidence: ["postal_code_overlap"],
      source: "nces_database",
    },
  ],
  zipResolution: FIXTURE_PARENT_LEARNER_CREATED_SPLIT_ZIP.zipResolution!,
  frameworkFallback: { framework: "Texas Essential Knowledge and Skills", status: "standards_aligned", jurisdiction: null },
};

/** 77001 has no ZCTA of its own; the crosswalk maps it to ZCTA 77002. */
export const FIXTURE_AFFILIATION_RESOLVE_PO_BOX: AffiliationResolvePayload = {
  requiresConfirmation: true,
  queryKind: "zip",
  candidates: [HOUSTON_RESOLVE_CANDIDATE],
  zipResolution: {
    postalCode: "77001",
    status: "single_candidate",
    resolvedVia: "zip_zcta_crosswalk",
    zcta: "77002",
    zipType: "po_box",
    action: "confirm_district",
    candidates: [{ districtId: "4823640", districtName: "HOUSTON ISD", state: "TX", weight: 1 }],
  },
  frameworkFallback: { framework: "Texas Essential Knowledge and Skills", status: "standards_aligned", jurisdiction: null },
};

export const FIXTURE_AFFILIATION_RESOLVE_NO_MATCH: AffiliationResolvePayload = {
  requiresConfirmation: true,
  queryKind: "zip",
  candidates: [],
  zipResolution: {
    postalCode: "00000",
    status: "no_match",
    resolvedVia: null,
    zcta: null,
    zipType: null,
    action: "no_district_found",
    candidates: [],
  },
  frameworkFallback: { framework: null, status: "unresolved", jurisdiction: "US / 00000" },
};

export interface AffiliationZipPickRequest {
  /** The stored mode, or "unknown" when none is stored — never a guess. */
  schoolingMode: "in_school" | "homeschool" | "hybrid" | "not_in_school" | "unknown";
  postalCode: string;
  districtId: string;
  confirmed: boolean;
}

/** Frozen subset of the PATCH 200 body. */
export interface AffiliationZipSavedPayload {
  learnerId: string;
  affiliation: {
    schoolingMode: string | null;
    districtId: string | null;
    districtName: string | null;
    zipCode: string | null;
    affiliationStatus: string | null;
  };
  confirmed: boolean;
  parentConfirmedAt: string | null;
  zipResolution?: ZipResolutionPayload;
}

export const FIXTURE_AFFILIATION_ZIP_PICK_REQUEST: AffiliationZipPickRequest = {
  schoolingMode: "unknown",
  postalCode: "77036",
  districtId: "4807830",
  confirmed: true,
};

export const FIXTURE_AFFILIATION_ZIP_PICK_SAVED: AffiliationZipSavedPayload = {
  learnerId: "11111111-1111-4111-8111-111111111111",
  affiliation: {
    schoolingMode: null,
    districtId: "4807830",
    districtName: "ALIEF ISD",
    zipCode: "77036",
    affiliationStatus: "confirmed",
  },
  confirmed: true,
  parentConfirmedAt: "2026-10-26T15:00:00.000Z",
  zipResolution: FIXTURE_PARENT_LEARNER_CREATED_SPLIT_ZIP.zipResolution!,
};

export const FIXTURE_AFFILIATION_DISTRICT_NOT_IN_ZIP = {
  error: "district_not_in_postal_code",
  candidates: [
    { districtId: "4823640", districtName: "HOUSTON ISD", state: "TX", weight: 0.5944 },
    { districtId: "4807830", districtName: "ALIEF ISD", state: "TX", weight: 0.4056 },
  ],
} as const;

export const FIXTURE_AFFILIATION_POSTAL_CODE_REQUIRED = {
  error: "postal_code_required",
  reason: "home_mode_district_comes_from_zip",
} as const;

export const FIXTURE_AFFILIATION_INVALID_GRADE_LEVEL = {
  error: "invalid_grade_level",
  reason: "unparseable_grade",
} as const;

// ---- "Following …" (section 27) --------------------------------------------
export const FOLLOWING_STANDARDS_PROVENANCES = ["state_standards", "ccss", "ccss_proxy", "mixed"] as const;
export type FollowingStandardsProvenance = (typeof FOLLOWING_STANDARDS_PROVENANCES)[number];

export const CCSS_RELATIONSHIPS = ["adopted", "never_adopted", "withdrawn", "unverified", "mixed"] as const;
export type CcssRelationship = (typeof CCSS_RELATIONSHIPS)[number];

export const FOLLOWING_GAP_REASONS = [
  "teacher_alignment_off",
  "district_selection_required",
  "zip_not_mapped",
  "no_zip",
  "zip_lookup_unavailable",
  "framework_label",
  "grade_level_fallback",
  "resolver_unavailable",
] as const;
export type FollowingGapReason = (typeof FOLLOWING_GAP_REASONS)[number];

export const FOLLOWING_ZIP_STATUSES = ["resolved", "selection_required", "not_mapped", "no_zip", "unavailable", "not_consulted"] as const;
export type FollowingZipStatus = (typeof FOLLOWING_ZIP_STATUSES)[number];

/** Per-subject provenance as curriculum-svc emits it. */
export const SUBJECT_STANDARDS_PROVENANCE_RE = /^(state_standards|ccss|ccss_proxy_for_[a-z]{2})$/;

export interface CurriculumFollowingStandards {
  provenance: FollowingStandardsProvenance;
  state: string;
  stateName: string | null;
  /** What is TAUGHT: the state's own name (state_standards / ccss) or "Common Core State Standards" (ccss_proxy). */
  taughtStandardsName: string | null;
  /** The state's OWN standards' name, for the proxy notice. */
  stateStandardsName: string | null;
  ccssRelationship: CcssRelationship | null;
  /** null for homeschool always; for not_in_school / unknown unless districtPublicCurriculum. */
  districtName: string | null;
  districtLeaid: string | null;
  districtPublicCurriculum: boolean;
  /** curriculum-svc's own sentence when every subject shares one; adults only. */
  adultNotice: string | null;
  subjects: Array<{ subject: string; provenance: string }>;
}

export interface CurriculumFollowingPayload {
  schoolingMode: "in_school" | "homeschool" | "hybrid" | "not_in_school" | null;
  /** The enrolled grade the resolver used (never a delivery level). */
  gradeLevel: string | null;
  /** Non-null only when the ZIP tier WON for ≥1 subject. */
  standards: CurriculumFollowingStandards | null;
  /** A CLASSROOM TEACHER's plan that steers now (C6 name rule; null name → "your child's teacher's class plan"). */
  classPlans: Array<{ teacherDisplayName: string | null; subjects: string[] }>;
  districtCurriculum: { districtName: string | null; subjects: string[] } | null;
  familyPlan: { subjects: string[] } | null;
  notFollowing: Array<{ subject: string; reason: FollowingGapReason }>;
  zip: { status: FollowingZipStatus };
}

const TX_PROXY_NOTICE =
  "AIVO is teaching the Common Core State Standards here as a stand-in: Texas sets its own standards " +
  "(Texas Essential Knowledge and Skills), and AIVO has not loaded Texas's own standards yet. Topics and " +
  "their order may differ from what the child's school teaches.";

/** In school, ZIP 77002 → Houston ISD, Texas not yet ingested → the CCSS stand-in. */
export const FIXTURE_CURRICULUM_FOLLOWING_CCSS_PROXY: CurriculumFollowingPayload = {
  schoolingMode: "in_school",
  gradeLevel: "4",
  standards: {
    provenance: "ccss_proxy",
    state: "TX",
    stateName: "Texas",
    taughtStandardsName: "Common Core State Standards",
    stateStandardsName: "Texas Essential Knowledge and Skills",
    ccssRelationship: "never_adopted",
    districtName: "HOUSTON ISD",
    districtLeaid: "4823640",
    districtPublicCurriculum: false,
    adultNotice: TX_PROXY_NOTICE,
    subjects: [
      { subject: "math", provenance: "ccss_proxy_for_tx" },
      { subject: "reading", provenance: "ccss_proxy_for_tx" },
    ],
  },
  classPlans: [],
  districtCurriculum: null,
  familyPlan: null,
  notFollowing: [
    { subject: "science", reason: "framework_label" },
    { subject: "social_studies", reason: "framework_label" },
  ],
  zip: { status: "resolved" },
};

/** A CCSS-adopting state (California), ZIP 90012 → Los Angeles Unified. */
export const FIXTURE_CURRICULUM_FOLLOWING_CCSS: CurriculumFollowingPayload = {
  ...FIXTURE_CURRICULUM_FOLLOWING_CCSS_PROXY,
  standards: {
    provenance: "ccss",
    state: "CA",
    stateName: "California",
    taughtStandardsName: "California Common Core + NGSS",
    stateStandardsName: "California Common Core + NGSS",
    ccssRelationship: "adopted",
    districtName: "Los Angeles Unified",
    districtLeaid: "0622710",
    districtPublicCurriculum: false,
    adultNotice: "California uses the Common Core State Standards, and AIVO teaches their official text.",
    subjects: [
      { subject: "math", provenance: "ccss" },
      { subject: "reading", provenance: "ccss" },
    ],
  },
};

/** Texas once its own standards are ingested (D-30 first state). */
export const FIXTURE_CURRICULUM_FOLLOWING_STATE_STANDARDS: CurriculumFollowingPayload = {
  ...FIXTURE_CURRICULUM_FOLLOWING_CCSS_PROXY,
  standards: {
    ...FIXTURE_CURRICULUM_FOLLOWING_CCSS_PROXY.standards!,
    provenance: "state_standards",
    taughtStandardsName: "Texas Essential Knowledge and Skills",
    adultNotice:
      "AIVO teaches Texas's own published standards (Texas Essential Knowledge and Skills) here, loaded under that state's recorded terms of use.",
    subjects: [
      { subject: "math", provenance: "state_standards" },
      { subject: "reading", provenance: "state_standards" },
    ],
  },
};

/** Math follows the teacher's published plan; reading follows the ZIP's standards. */
export const FIXTURE_CURRICULUM_FOLLOWING_TEACHER_PLAN: CurriculumFollowingPayload = {
  ...FIXTURE_CURRICULUM_FOLLOWING_CCSS_PROXY,
  standards: {
    ...FIXTURE_CURRICULUM_FOLLOWING_CCSS_PROXY.standards!,
    subjects: [{ subject: "reading", provenance: "ccss_proxy_for_tx" }],
  },
  classPlans: [{ teacherDisplayName: "Ms. Rivera", subjects: ["math"] }],
};

/** Same learner, the family turned teacher alignment off: the plan is NOT claimed. */
export const FIXTURE_CURRICULUM_FOLLOWING_TEACHER_ALIGNMENT_OFF: CurriculumFollowingPayload = {
  ...FIXTURE_CURRICULUM_FOLLOWING_TEACHER_PLAN,
  classPlans: [],
  notFollowing: [
    { subject: "math", reason: "teacher_alignment_off" },
    { subject: "science", reason: "framework_label" },
    { subject: "social_studies", reason: "framework_label" },
  ],
};

/** Homeschool, ZIP 77002: state standards from the ZIP, no district named, no picker. */
export const FIXTURE_CURRICULUM_FOLLOWING_HOMESCHOOL: CurriculumFollowingPayload = {
  ...FIXTURE_CURRICULUM_FOLLOWING_CCSS_PROXY,
  schoolingMode: "homeschool",
  standards: { ...FIXTURE_CURRICULUM_FOLLOWING_CCSS_PROXY.standards!, districtName: null },
};

/** Split ZIP, no pick yet: nothing is claimed; the family is asked to pick. */
export const FIXTURE_CURRICULUM_FOLLOWING_SPLIT_ZIP: CurriculumFollowingPayload = {
  schoolingMode: null,
  gradeLevel: "4",
  standards: null,
  classPlans: [],
  districtCurriculum: null,
  familyPlan: null,
  notFollowing: [
    { subject: "math", reason: "district_selection_required" },
    { subject: "reading", reason: "district_selection_required" },
    { subject: "science", reason: "district_selection_required" },
    { subject: "social_studies", reason: "district_selection_required" },
  ],
  zip: { status: "selection_required" },
};

// ---- District console summary (section 28) ---------------------------------
export const RESOLUTION_PATHS = ["roster", "zip", "other"] as const;
export type ResolutionPath = (typeof RESOLUTION_PATHS)[number];

export const RESOLVED_CURRICULUM_KINDS = [
  "district_curriculum",
  "class_plan",
  "family_plan",
  "district_public_curriculum",
  "state_standards",
  "ccss",
  "ccss_proxy",
  "framework_label",
  "grade_level_fallback",
] as const;
export type ResolvedCurriculumKind = (typeof RESOLVED_CURRICULUM_KINDS)[number];

export const RESOLUTION_SUBJECTS = ["math", "reading", "science", "social_studies", "other"] as const;
export type ResolutionSubject = (typeof RESOLUTION_SUBJECTS)[number];

export interface ResolvedCurriculumRow {
  subject: ResolutionSubject;
  kind: ResolvedCurriculumKind;
  /** The ZIP tier's state, else null. */
  state: string | null;
  /** district_curriculum / district_public_curriculum only, and only this tenant's versions. */
  versionId: string | null;
  title: string | null;
  learners: number;
}

export interface ResolutionGroup {
  learners: number;
  noRecentLesson: number;
  curricula: ResolvedCurriculumRow[];
}

export interface DistrictResolutionSummaryPayload {
  tenantId: string;
  asOf: string;
  windowDays: number;
  scope: "tenant";
  /** tenants.settings.ncesLeaid canonicalized; null = not recorded yet. */
  districtLeaid: string | null;
  /** learners = Σ of the three. */
  totals: { learners: number; byRoster: number; byZip: number; other: number };
  byRoster: ResolutionGroup;
  byZip: ResolutionGroup & {
    districts: Array<{ districtId: string; districtName: string | null; learners: number; thisDistrict: boolean | null }>;
  };
  other: ResolutionGroup;
}

const FX10_TENANT_ID = "f1000000-0000-4000-8000-000000000001";
const FX10_DISTRICT_VERSION_ID = "f1000000-0000-4000-8000-000000000002";

export const FIXTURE_DISTRICT_RESOLUTION_SUMMARY: DistrictResolutionSummaryPayload = {
  tenantId: FX10_TENANT_ID,
  asOf: "2026-10-26T15:00:00.000Z",
  windowDays: 30,
  scope: "tenant",
  districtLeaid: "4823640",
  totals: { learners: 120, byRoster: 100, byZip: 15, other: 5 },
  byRoster: {
    learners: 100,
    noRecentLesson: 12,
    curricula: [
      { subject: "math", kind: "district_curriculum", state: null, versionId: FX10_DISTRICT_VERSION_ID, title: "Grade 4 Mathematics 2026-27", learners: 70 },
      { subject: "math", kind: "class_plan", state: null, versionId: null, title: null, learners: 18 },
      { subject: "reading", kind: "ccss_proxy", state: "TX", versionId: null, title: null, learners: 80 },
    ],
  },
  byZip: {
    learners: 15,
    noRecentLesson: 4,
    districts: [
      { districtId: "4823640", districtName: "HOUSTON ISD", learners: 12, thisDistrict: true },
      { districtId: "4807830", districtName: "ALIEF ISD", learners: 3, thisDistrict: false },
    ],
    curricula: [{ subject: "math", kind: "ccss_proxy", state: "TX", versionId: null, title: null, learners: 11 }],
  },
  other: { learners: 5, noRecentLesson: 5, curricula: [] },
};

/** The tenant has no NCES id recorded yet: "this district" is never guessed. */
export const FIXTURE_DISTRICT_RESOLUTION_SUMMARY_UNBOUND: DistrictResolutionSummaryPayload = {
  ...FIXTURE_DISTRICT_RESOLUTION_SUMMARY,
  districtLeaid: null,
  byZip: {
    ...FIXTURE_DISTRICT_RESOLUTION_SUMMARY.byZip,
    districts: FIXTURE_DISTRICT_RESOLUTION_SUMMARY.byZip.districts.map((d) => ({ ...d, thisDistrict: null })),
  },
};

export const FIXTURE_DISTRICT_RESOLUTION_INVALID_WINDOW = {
  error: "invalid_window_days",
  reason: "integer_1_to_90",
} as const;

/* =========================================================================
 * 29. District LMS setup (FX11 item 1) — integration-svc
 *    GET /api/lti/tool-configuration, POST /api/lti/dynamic-registration/tokens,
 *    GET|POST /api/lti/platforms, PUT|DELETE /api/lti/platforms/:id,
 *    GET /api/classroom-sync/connections/:id/health → `lms`;
 *    tenant-svc GET|PUT /api/lms/student-data-consent (+ /revoke).
 *    Counts only — never a learner id, name or score. Lands with INT.
 * ========================================================================= */

export const LMS_PROVIDERS = ["lti", "google_classroom", "canvas", "schoology"] as const;
export type LmsProvider = (typeof LMS_PROVIDERS)[number];

export const LMS_PASSBACK_STATES = ["posted", "pending", "retrying", "failed", "not_posted", "none"] as const;
export type LmsPassbackState = (typeof LMS_PASSBACK_STATES)[number];
/** Aggregates have no roster, so they never count `none`. */
export type LmsPassbackAggregateState = Exclude<LmsPassbackState, "none">;

export const LMS_PASSBACK_NOT_POSTED_REASONS = [
  "learner_not_linked",
  "assignment_inactive",
  "completion_unsupported_by_provider",
  "superseded",
] as const;
export type LmsPassbackNotPostedReason = (typeof LMS_PASSBACK_NOT_POSTED_REASONS)[number];

export const LMS_SCORE_BASES = ["mastery", "completion_credit", "completion_only"] as const;
export type LmsScoreBasis = (typeof LMS_SCORE_BASES)[number];

/** A ledger machine code (`http_503`, `network`, `lineitem_missing`, …) — never free text. */
export const LMS_PASSBACK_MACHINE_CODE_RE = /^[a-z0-9_.:-]{1,120}$/;

export interface LmsPassbackSummary {
  counts: Record<LmsPassbackAggregateState, number>;
  lastPostedAt: string | null;
  /** Newest retrying/failed row — only when newer than lastPostedAt. Machine code only. */
  lastError: { code: string; at: string } | null;
}

export const LTI_PLATFORM_STATES = ["lti_disabled", "signing_key_missing", "awaiting_first_launch", "connected"] as const;
export type LtiPlatformState = (typeof LTI_PLATFORM_STATES)[number];

export interface LtiToolConfigurationPayload {
  toolName: string;
  loginUrl: string;
  launchUrl: string;
  redirectUris: string[];
  jwksUrl: string;
  deepLinkUrl: string;
  targetLinkUri: string;
  scopes: string[];
  dynamicRegistration: { tokenEndpoint: string };
}

export interface LtiDynRegTokenPayload {
  registrationUrl: string;
  expiresAt: string;
}

export interface LtiPlatformStatus {
  state: LtiPlatformState;
  checks: { ltiEnabled: boolean; signingKeyConfigured: boolean; studentDataConsent: boolean };
  lastLaunchAt: string | null;
  linked: { teachers: number; learners: number; courses: number };
  assignments: { active: number; pendingLink: number };
  passback: LmsPassbackSummary;
}

export interface LtiPlatformDeployment {
  id: string;
  deploymentId: string;
  label: string | null;
}

export interface LtiPlatformView {
  id: string;
  tenantId: string;
  issuer: string;
  clientId: string;
  jwksUrl: string;
  authTokenUrl: string;
  authLoginUrl: string;
  label: string | null;
  agsEndpoints: string[];
  createdAt: string;
  deployments: LtiPlatformDeployment[];
}

export interface LtiPlatformsPayload {
  platforms: Array<LtiPlatformView & { status: LtiPlatformStatus }>;
  count: number;
}

export interface LtiPlatformRegisterRequest {
  issuer: string;
  clientId: string;
  jwksUrl: string;
  authLoginUrl: string;
  authTokenUrl: string;
  label?: string;
  deployments?: Array<{ deploymentId: string; label?: string }>;
  agsEndpoints?: string[];
}

export interface LtiPlatformCreatedPayload {
  platformId: string;
  deploymentIds: string[];
}

export const LTI_PLATFORM_FIELD_REASONS = ["required", "too_long", "invalid_url", "url_not_allowed", "too_many"] as const;
export type LtiPlatformFieldReason = (typeof LTI_PLATFORM_FIELD_REASONS)[number];

export const LMS_GRADEBOOK_WRITE_STATES = ["enabled", "feature_off", "scope_missing_reauth"] as const;
export type LmsGradebookWriteState = (typeof LMS_GRADEBOOK_WRITE_STATES)[number];

export interface LmsConnectionHealthLms {
  provider: Exclude<LmsProvider, "lti">;
  gradebookWrite: LmsGradebookWriteState;
  linked: { teachers: number; learners: number; courses: number };
  assignments: { active: number; pendingLink: number };
  passback: LmsPassbackSummary;
}

export const LMS_STUDENT_DATA_CONSENT_BASES = ["ferpa_school_official", "district_collected_parental_consent"] as const;
export type LmsStudentDataConsentBasis = (typeof LMS_STUDENT_DATA_CONSENT_BASES)[number];

export interface StudentDataConsentPayload {
  basis: LmsStudentDataConsentBasis | null;
  recordedAt: string | null;
  evidenceRef: string | null;
  dpaAcceptanceId: string | null;
  revokedAt: string | null;
  /** A row is present and revokedAt is null. */
  live: boolean;
}

export interface StudentDataConsentPutRequest {
  basis: LmsStudentDataConsentBasis;
  evidenceRef?: string | null;
  dpaAcceptanceId?: string | null;
}

const FX11_TENANT_ID = "f1100000-0000-4000-8000-000000000001";
const FX11_PLATFORM_ID = "f1100000-0000-4000-8000-000000000101";
const FX11_PLATFORM_NEW_ID = "f1100000-0000-4000-8000-000000000102";
const FX11_DEPLOYMENT_ROW_ID = "f1100000-0000-4000-8000-000000000201";
const FX11_ASSIGNMENT_SKILL_ID = "f1100000-0000-4000-8000-000000000301";
const FX11_ASSIGNMENT_HOMEWORK_ID = "f1100000-0000-4000-8000-000000000302";
const FX11_APP = "https://app.aivolearning.com";
/**
 * C9: the class objective's text with its standard code stripped — the
 * server-proposed `suggestedTitle`, hence the default assignment title the
 * learner's assignment page shows. The teacher-facing `text` keeps the code.
 */
const FX11_OBJECTIVE_TITLE = "Fluently add and subtract multi-digit whole numbers";

/** FX-backend §29.1 — GET /api/lti/tool-configuration (production APP_URL). */
export const FIXTURE_LTI_TOOL_CONFIGURATION: LtiToolConfigurationPayload = {
  toolName: "AIVO Learning",
  loginUrl: `${FX11_APP}/api/lti/login`,
  launchUrl: `${FX11_APP}/api/lti/launch`,
  redirectUris: [`${FX11_APP}/api/lti/launch`],
  jwksUrl: `${FX11_APP}/api/lti/jwks`,
  deepLinkUrl: `${FX11_APP}/lti/deep-link`,
  targetLinkUri: `${FX11_APP}/lti/launch`,
  scopes: [
    "https://purl.imsglobal.org/spec/lti-ags/scope/lineitem",
    "https://purl.imsglobal.org/spec/lti-ags/scope/score",
    "https://purl.imsglobal.org/spec/lti-ags/scope/result.readonly",
    "https://purl.imsglobal.org/spec/lti-nrps/scope/contextmembership.readonly",
  ],
  dynamicRegistration: { tokenEndpoint: "/api/lti/dynamic-registration/tokens" },
};

/** FX-backend §29.2 — POST /api/lti/dynamic-registration/tokens 201. */
export const FIXTURE_LTI_DYNREG_TOKEN: LtiDynRegTokenPayload = {
  registrationUrl: `${FX11_APP}/api/lti/register?aivo_registration=eyJhbGciOiJIUzI1NiJ9.stub.signature`,
  expiresAt: "2026-11-02T15:00:00.000Z",
};

/** FX-backend §29.3 — GET /api/lti/platforms: one just registered, one connected Canvas. */
export const FIXTURE_LTI_PLATFORMS: LtiPlatformsPayload = {
  platforms: [
    {
      id: FX11_PLATFORM_NEW_ID,
      tenantId: FX11_TENANT_ID,
      issuer: "https://schoology.com",
      clientId: "7210000001",
      jwksUrl: "https://lti-service.svc.schoology.com/lti-service/.well-known/jwks",
      authTokenUrl: "https://lti-service.svc.schoology.com/lti-service/access-token",
      authLoginUrl: "https://lti-service.svc.schoology.com/lti-service/authorize-redirect",
      label: "Schoology",
      agsEndpoints: [],
      createdAt: "2026-10-26T15:10:00.000Z",
      deployments: [],
      status: {
        state: "awaiting_first_launch",
        checks: { ltiEnabled: true, signingKeyConfigured: true, studentDataConsent: true },
        lastLaunchAt: null,
        linked: { teachers: 0, learners: 0, courses: 0 },
        assignments: { active: 0, pendingLink: 0 },
        passback: {
          counts: { posted: 0, pending: 0, retrying: 0, failed: 0, not_posted: 0 },
          lastPostedAt: null,
          lastError: null,
        },
      },
    },
    {
      id: FX11_PLATFORM_ID,
      tenantId: FX11_TENANT_ID,
      issuer: "https://canvas.instructure.com",
      clientId: "10000000000123",
      jwksUrl: "https://sso.canvaslms.com/api/lti/security/jwks",
      authTokenUrl: "https://sso.canvaslms.com/login/oauth2/token",
      authLoginUrl: "https://sso.canvaslms.com/api/lti/authorize_redirect",
      label: "Canvas",
      agsEndpoints: ["https://district.instructure.com"],
      createdAt: "2026-10-20T14:00:00.000Z",
      deployments: [{ id: FX11_DEPLOYMENT_ROW_ID, deploymentId: "1:abc123", label: null }],
      status: {
        state: "connected",
        checks: { ltiEnabled: true, signingKeyConfigured: true, studentDataConsent: true },
        lastLaunchAt: "2026-10-26T13:58:00.000Z",
        linked: { teachers: 4, learners: 87, courses: 6 },
        assignments: { active: 12, pendingLink: 1 },
        passback: {
          counts: { posted: 140, pending: 3, retrying: 2, failed: 1, not_posted: 4 },
          lastPostedAt: "2026-10-26T14:02:11.000Z",
          lastError: { code: "http_503", at: "2026-10-26T14:05:00.000Z" },
        },
      },
    },
  ],
  count: 2,
};

/** FX-backend §29.4 — POST /api/lti/platforms body (the manual form). */
export const FIXTURE_LTI_PLATFORM_REGISTER_REQUEST: LtiPlatformRegisterRequest = {
  issuer: "https://canvas.instructure.com",
  clientId: "10000000000123",
  jwksUrl: "https://sso.canvaslms.com/api/lti/security/jwks",
  authLoginUrl: "https://sso.canvaslms.com/api/lti/authorize_redirect",
  authTokenUrl: "https://sso.canvaslms.com/login/oauth2/token",
  label: "Canvas",
  deployments: [{ deploymentId: "1:abc123" }],
};

/** FX-backend §29.4 — POST /api/lti/platforms 201. */
export const FIXTURE_LTI_PLATFORM_CREATED: LtiPlatformCreatedPayload = {
  platformId: FX11_PLATFORM_ID,
  deploymentIds: [FX11_DEPLOYMENT_ROW_ID],
};

/** FX-backend §29.4–29.5 — platform write refusals (status in the key's comment). */
export const FIXTURE_LTI_PLATFORM_REFUSALS = {
  /** 400 — http:, credentials or a private address. */
  keyUrlNotAllowed: { error: "invalid_request", field: "jwksUrl", reason: "url_not_allowed" },
  /** 400 */
  issuerRequired: { error: "invalid_request", field: "issuer", reason: "required" },
  /** 400 — indexed list entry. */
  deploymentTooLong: { error: "invalid_request", field: "deployments", index: 0, reason: "too_long" },
  /** 409 — another district owns this (issuer, clientId). */
  tenantConflict: { error: "platform_already_registered", code: "lti.platform_tenant_conflict" },
  /** 403 — SCHOOL_ADMIN (and every non-admin) on a write. */
  notDistrictAdmin: { error: "Admin access required" },
  /** 404 — PUT of an id outside the caller's tenant. */
  notFound: { error: "platform_not_found" },
} as const;

/** FX-backend §29.8 — health.lms for a Google Classroom grant made before writes were on. */
export const FIXTURE_LMS_CONNECTION_HEALTH_LMS: LmsConnectionHealthLms = {
  provider: "google_classroom",
  gradebookWrite: "scope_missing_reauth",
  linked: { teachers: 3, learners: 61, courses: 4 },
  assignments: { active: 5, pendingLink: 0 },
  passback: {
    counts: { posted: 52, pending: 0, retrying: 0, failed: 0, not_posted: 2 },
    lastPostedAt: "2026-10-25T19:40:00.000Z",
    lastError: null,
  },
};

/** FX-backend §29.7 — tenant-svc consent, live. */
export const FIXTURE_STUDENT_DATA_CONSENT_LIVE: StudentDataConsentPayload = {
  basis: "ferpa_school_official",
  recordedAt: "2026-10-26T15:00:00.000Z",
  evidenceRef: "DPA 2026-114",
  dpaAcceptanceId: null,
  revokedAt: null,
  live: true,
};

/** FX-backend §29.7 — no basis ever recorded. */
export const FIXTURE_STUDENT_DATA_CONSENT_NONE: StudentDataConsentPayload = {
  basis: null,
  recordedAt: null,
  evidenceRef: null,
  dpaAcceptanceId: null,
  revokedAt: null,
  live: false,
};

/** FX-backend §29.7 — revoked (existing data and links stay). */
export const FIXTURE_STUDENT_DATA_CONSENT_REVOKED: StudentDataConsentPayload = {
  ...FIXTURE_STUDENT_DATA_CONSENT_LIVE,
  revokedAt: "2026-10-28T09:00:00.000Z",
  live: false,
};

/** FX-backend §29.7 — PUT body. */
export const FIXTURE_STUDENT_DATA_CONSENT_PUT_REQUEST: StudentDataConsentPutRequest = {
  basis: "ferpa_school_official",
  evidenceRef: "DPA 2026-114",
};

/** FX-backend §29.7 — consent refusals. */
export const FIXTURE_STUDENT_DATA_CONSENT_REFUSALS = {
  /** 400 */
  invalidBasis: { error: "invalid_request", field: "basis" },
  /** 422 */
  dpaNotInTenant: { error: "dpa_acceptance_not_in_tenant" },
  /** 403 — school/platform admin on PUT or revoke. */
  notDistrictAdmin: { error: "forbidden" },
  /** 404 — revoke with nothing recorded. */
  revokeWithoutRecord: { error: "consent_not_found" },
} as const;

/* =========================================================================
 * 30. The teacher's activity picker (FX11 item 2) — integration-svc
 *    GET /api/lti/deeplinking/activities, POST /api/lti/deeplinking/select.
 *    Teacher-facing: gradeBand/subject appear here and never in a learner
 *    payload. Lands with INT (+ LS-B for the internal week-objectives read).
 * ========================================================================= */

export const LMS_ASSIGNABLE_ACTIVITY_TYPES = ["tutor_unit", "skill_practice", "homework"] as const;
export type LmsAssignableActivityType = (typeof LMS_ASSIGNABLE_ACTIVITY_TYPES)[number];

export const LMS_GRADING_MODES = ["graded", "completion"] as const;
export type LmsGradingMode = (typeof LMS_GRADING_MODES)[number];

export const LTI_CLASS_OBJECTIVES_REASONS = [
  "classroom_unresolved",
  "subject_required",
  "no_class_objective_this_week",
  "class_objective_unavailable",
] as const;
export type LtiClassObjectivesReason = (typeof LTI_CLASS_OBJECTIVES_REASONS)[number];

export const LTI_CLASS_OBJECTIVE_UNASSIGNABLE_REASONS = ["objective_unmapped", "skill_not_assignable"] as const;
export type LtiClassObjectiveUnassignableReason = (typeof LTI_CLASS_OBJECTIVE_UNASSIGNABLE_REASONS)[number];

export interface LtiCatalogActivity {
  activityType: LmsAssignableActivityType;
  activityId: string;
  title: string;
  defaultScoreMaximum: number;
  subject?: string;
  gradeBand?: string;
  /** What select honours; homework is ["completion"]. */
  gradingModes: LmsGradingMode[];
}

export interface LtiClassObjective {
  objectiveKey: string;
  source: "weekly_plan" | "syllabus_unit";
  /** The teacher's own objective text (teacher-facing: a standard code stays). */
  text: string;
  /** The default assignment title: `text` with standard codes stripped (C9). */
  suggestedTitle: string;
  activity: LtiCatalogActivity | null;
  unassignableReason: LtiClassObjectiveUnassignableReason | null;
}

export interface LtiDeepLinkActivitiesPayload {
  activities: LtiCatalogActivity[];
  total: number;
  classroomId: string | null;
  assignable: boolean;
  /** Present only when assignable is false. */
  reason?: "classroom_unresolved" | "deep_link_context_missing";
  subject: string | null;
  classObjectiveWeek: { start: string; end: string; timezone: string } | null;
  classObjectives: LtiClassObjective[];
  classObjectivesReason: LtiClassObjectivesReason | null;
}

export interface LtiDeepLinkSelection {
  activityType: LmsAssignableActivityType;
  activityId: string;
  gradingMode?: LmsGradingMode;
  scoreMaximum?: number;
  title?: string;
}

export interface LtiDeepLinkSelectRequest {
  deep_link_session: string;
  selections: LtiDeepLinkSelection[];
}

export interface LtiDeepLinkSelectResponse {
  jwt: string;
  /** Absent when the platform sent no deep_link_return_url. */
  return_url?: string;
}

/** One decoded content item of the signed response (what the LMS receives). */
export interface LtiDeepLinkContentItem {
  type: "ltiResourceLink";
  title: string;
  url: string;
  lineItem: { scoreMaximum: number; label: string; resourceId: string; tag: string };
  custom: {
    aivo_assignment_id: string;
    aivo_activity_type: LmsAssignableActivityType;
    aivo_activity_id: string;
    aivo_grading_mode: LmsGradingMode;
    aivo_score_maximum: string;
  };
}

const FX11_SKILL_ACTIVITY: LtiCatalogActivity = {
  activityType: "skill_practice",
  activityId: "ccss.math.4.nbt.b.4",
  title: "Add and subtract multi-digit numbers",
  defaultScoreMaximum: 100,
  subject: "math",
  gradeBand: "4",
  gradingModes: ["graded", "completion"],
};

/** FX-backend §30.1 — assignable course, math, a weekly plan with one mapped and one unmapped objective. */
export const FIXTURE_LTI_DEEPLINK_ACTIVITIES: LtiDeepLinkActivitiesPayload = {
  activities: [
    {
      activityType: "tutor_unit",
      activityId: "nova",
      title: "Nova — Mathematics",
      defaultScoreMaximum: 100,
      gradingModes: ["graded", "completion"],
    },
    FX11_SKILL_ACTIVITY,
    {
      activityType: "homework",
      activityId: "tutor:nova",
      title: "Homework help with Nova",
      defaultScoreMaximum: 100,
      gradingModes: ["completion"],
    },
  ],
  total: 3,
  classroomId: FIXTURE_CLASSROOM_ID,
  assignable: true,
  subject: "math",
  classObjectiveWeek: { start: "2026-10-26", end: "2026-10-30", timezone: "America/Chicago" },
  classObjectives: [
    {
      objectiveKey: `wp:${FIXTURE_PLAN_ID}:0`,
      source: "weekly_plan",
      text: "Fluently add and subtract multi-digit whole numbers (4.NBT.B.4)",
      suggestedTitle: FX11_OBJECTIVE_TITLE,
      activity: FX11_SKILL_ACTIVITY,
      unassignableReason: null,
    },
    {
      objectiveKey: `wp:${FIXTURE_PLAN_ID}:1`,
      source: "weekly_plan",
      text: "Add and subtract fractions that have the same bottom number",
      suggestedTitle: "Add and subtract fractions that have the same bottom number",
      activity: null,
      unassignableReason: "objective_unmapped",
    },
  ],
  classObjectivesReason: null,
};

/** FX-backend §30.1 — the launch could not map the course to an AIVO class. */
export const FIXTURE_LTI_DEEPLINK_ACTIVITIES_UNASSIGNABLE: LtiDeepLinkActivitiesPayload = {
  activities: FIXTURE_LTI_DEEPLINK_ACTIVITIES.activities,
  total: 3,
  classroomId: null,
  assignable: false,
  reason: "classroom_unresolved",
  subject: null,
  classObjectiveWeek: null,
  classObjectives: [],
  classObjectivesReason: "classroom_unresolved",
};

/** FX-backend §30.2 — select body: the class objective (its suggested title), graded out of 10, plus homework help. */
export const FIXTURE_LTI_DEEPLINK_SELECT_REQUEST: LtiDeepLinkSelectRequest = {
  deep_link_session: "eyJhbGciOiJIUzI1NiJ9.stub.signature",
  selections: [
    {
      activityType: "skill_practice",
      activityId: "ccss.math.4.nbt.b.4",
      gradingMode: "graded",
      scoreMaximum: 10,
      title: FX11_OBJECTIVE_TITLE,
    },
    { activityType: "homework", activityId: "tutor:nova", gradingMode: "completion" },
  ],
};

/** FX-backend §30.2 — select 200: auto-POST field `JWT` to return_url. */
export const FIXTURE_LTI_DEEPLINK_SELECT_RESPONSE: LtiDeepLinkSelectResponse = {
  jwt: "eyJhbGciOiJSUzI1NiIsImtpZCI6Imx0aS0yMDI2In0.stub.signature",
  return_url: "https://district.instructure.com/courses/42/deep_linking_response",
};

/** FX-backend §30.2 — the first selection's decoded content item. */
export const FIXTURE_LTI_DEEPLINK_CONTENT_ITEM: LtiDeepLinkContentItem = {
  type: "ltiResourceLink",
  title: FX11_OBJECTIVE_TITLE,
  url: `${FX11_APP}/lti/activities/${FX11_ASSIGNMENT_SKILL_ID}`,
  lineItem: {
    scoreMaximum: 10,
    label: FX11_OBJECTIVE_TITLE,
    resourceId: FX11_ASSIGNMENT_SKILL_ID,
    tag: "aivo:skill_practice",
  },
  custom: {
    aivo_assignment_id: FX11_ASSIGNMENT_SKILL_ID,
    aivo_activity_type: "skill_practice",
    aivo_activity_id: "ccss.math.4.nbt.b.4",
    aivo_grading_mode: "graded",
    aivo_score_maximum: "10",
  },
};

/** FX-backend §30 — picker refusals (status in the key's comment). */
export const FIXTURE_LTI_DEEPLINK_REFUSALS = {
  /** 401 — expired/forged/foreign session, or the registration moved. */
  sessionExpired: { error: "invalid_deep_link_session" },
  /** 403 — the BFF session is not the launching teacher. */
  sessionMismatch: { error: "deep_link_session_mismatch" },
  /** 409 — the course is not linked to an AIVO class. */
  classroomUnresolved: { error: "classroom_unresolved" },
  /** 400 — per-selection field error. */
  badPoints: { error: "invalid_selection", index: 0, field: "scoreMaximum" },
  /** 400 — a skill check (until a server-scored one ships). */
  skillCheck: { error: "invalid_selection", index: 0, field: "activityId", reason: "skill_check_not_server_scored" },
  /** 400 — bad filter. */
  badFilter: { error: "invalid_request", field: "gradeBand" },
} as const;

/* =========================================================================
 * 31. Passback per student per assignment (FX11 item 3) — integration-svc
 *    GET /api/lms/classrooms/:classroomId/passback?assignmentId=
 *    Lead teacher or active co-teacher only; live enrollments only.
 *    Lands with INT.
 * ========================================================================= */

export interface LmsPassbackCell {
  assignmentId: string;
  state: LmsPassbackState;
  /** not_posted: LmsPassbackNotPostedReason; retrying/failed: ledger machine code; else null. */
  reason: string | null;
  scoreBasis: LmsScoreBasis | null;
  scoreGiven: number | null;
  attempts: number;
  nextAttemptAt: string | null;
  postedAt: string | null;
  lastActivityAt: string | null;
}

export interface LmsClassPassbackAssignment {
  assignmentId: string;
  title: string;
  provider: LmsProvider;
  activityType: LmsAssignableActivityType | "assessment";
  gradingMode: LmsGradingMode;
  scoreMaximum: number;
  status: "active" | "pending_link" | "archived";
  counts: Record<LmsPassbackState, number>;
}

export interface LmsClassPassbackPayload {
  classroomId: string;
  assignments: LmsClassPassbackAssignment[];
  students: Array<{ learnerId: string; displayName: string; cells: LmsPassbackCell[] }>;
}

const FX11_NONE_CELL = {
  state: "none",
  reason: null,
  scoreBasis: null,
  scoreGiven: null,
  attempts: 0,
  nextAttemptAt: null,
  postedAt: null,
  lastActivityAt: null,
} as const;

/** FX-backend §31 — six children, every state on the graded skill assignment; homework posted once. */
export const FIXTURE_LMS_CLASS_PASSBACK: LmsClassPassbackPayload = {
  classroomId: FIXTURE_CLASSROOM_ID,
  assignments: [
    {
      assignmentId: FX11_ASSIGNMENT_SKILL_ID,
      title: FX11_OBJECTIVE_TITLE,
      provider: "lti",
      activityType: "skill_practice",
      gradingMode: "graded",
      scoreMaximum: 10,
      status: "active",
      counts: { posted: 1, pending: 1, retrying: 1, failed: 1, not_posted: 1, none: 1 },
    },
    {
      assignmentId: FX11_ASSIGNMENT_HOMEWORK_ID,
      title: "Homework help with Nova",
      provider: "lti",
      activityType: "homework",
      gradingMode: "completion",
      scoreMaximum: 100,
      status: "active",
      counts: { posted: 1, pending: 0, retrying: 0, failed: 0, not_posted: 0, none: 5 },
    },
  ],
  students: [
    {
      learnerId: "11111111-1111-4111-8111-111111111111",
      displayName: "Ava",
      cells: [
        { assignmentId: FX11_ASSIGNMENT_SKILL_ID, state: "posted", reason: null, scoreBasis: "mastery", scoreGiven: 8, attempts: 1, nextAttemptAt: null, postedAt: "2026-10-26T14:02:11.000Z", lastActivityAt: "2026-10-26T14:01:40.000Z" },
        { assignmentId: FX11_ASSIGNMENT_HOMEWORK_ID, state: "posted", reason: null, scoreBasis: "completion_only", scoreGiven: null, attempts: 1, nextAttemptAt: null, postedAt: "2026-10-26T16:20:00.000Z", lastActivityAt: "2026-10-26T16:19:30.000Z" },
      ],
    },
    {
      learnerId: "12121212-1212-4121-8121-121212121212",
      displayName: "Ben",
      cells: [
        { assignmentId: FX11_ASSIGNMENT_SKILL_ID, state: "pending", reason: null, scoreBasis: "completion_only", scoreGiven: null, attempts: 0, nextAttemptAt: "2026-10-26T14:10:00.000Z", postedAt: null, lastActivityAt: "2026-10-26T14:09:58.000Z" },
        { assignmentId: FX11_ASSIGNMENT_HOMEWORK_ID, ...FX11_NONE_CELL },
      ],
    },
    {
      learnerId: "13131313-1313-4131-8131-131313131313",
      displayName: "Cy",
      cells: [
        { assignmentId: FX11_ASSIGNMENT_SKILL_ID, state: "retrying", reason: "http_503", scoreBasis: "mastery", scoreGiven: 6.5, attempts: 2, nextAttemptAt: "2026-10-26T14:07:00.000Z", postedAt: null, lastActivityAt: "2026-10-26T14:03:00.000Z" },
        { assignmentId: FX11_ASSIGNMENT_HOMEWORK_ID, ...FX11_NONE_CELL },
      ],
    },
    {
      learnerId: "14141414-1414-4141-8141-141414141414",
      displayName: "Dee",
      cells: [
        { assignmentId: FX11_ASSIGNMENT_SKILL_ID, state: "failed", reason: "lineitem_missing", scoreBasis: "mastery", scoreGiven: 9, attempts: 1, nextAttemptAt: null, postedAt: null, lastActivityAt: "2026-10-25T18:00:00.000Z" },
        { assignmentId: FX11_ASSIGNMENT_HOMEWORK_ID, ...FX11_NONE_CELL },
      ],
    },
    {
      learnerId: "15151515-1515-4151-8151-151515151515",
      displayName: "Eli",
      cells: [
        { assignmentId: FX11_ASSIGNMENT_SKILL_ID, state: "not_posted", reason: "learner_not_linked", scoreBasis: "mastery", scoreGiven: 7, attempts: 0, nextAttemptAt: null, postedAt: null, lastActivityAt: "2026-10-26T13:30:00.000Z" },
        { assignmentId: FX11_ASSIGNMENT_HOMEWORK_ID, ...FX11_NONE_CELL },
      ],
    },
    {
      learnerId: "16161616-1616-4161-8161-161616161616",
      displayName: "Fay",
      cells: [
        { assignmentId: FX11_ASSIGNMENT_SKILL_ID, ...FX11_NONE_CELL },
        { assignmentId: FX11_ASSIGNMENT_HOMEWORK_ID, ...FX11_NONE_CELL },
      ],
    },
  ],
};

/** FX-backend §31 — class passback refusals. */
export const FIXTURE_LMS_CLASS_PASSBACK_REFUSALS = {
  /** 403 — another class's teacher, a learner, a parent, an admin (v1). */
  notClassTeacher: { error: "not_class_teacher" },
  /** 404 — unknown or another tenant's class. */
  classroomNotFound: { error: "classroom_not_found" },
  /** 404 — assignmentId not in this class. */
  assignmentNotFound: { error: "assignment_not_found" },
  /** 400 */
  badId: { error: "invalid_request", field: "assignmentId" },
} as const;

/* =========================================================================
 * 32. From the LMS into the assigned activity (FX11 item 4)
 *    integration-svc POST /api/lti/launch (browser refusals → launch-state),
 *    GET /api/lms/assignments/:id (learner view + launch);
 *    learning-svc POST /api/learning/lesson-shell/prepare + lmsAssignmentId.
 *    Learner payloads carry no skill id, grade or band. Lands with INT
 *    (32.1–32.2), LS-B (32.3) and WEB-MIRRORS (the web-local refusal).
 * ========================================================================= */

export const LTI_LAUNCH_STATE_CODES = [
  "consent_basis_missing",
  "role_not_supported",
  "teacher_only",
  "platform_not_registered",
  "launch_expired",
  "launch_invalid",
  "account_conflict",
  "service_unavailable",
] as const;
export type LtiLaunchStateCode = (typeof LTI_LAUNCH_STATE_CODES)[number];

/** FX-backend §32.1 — the only thing a refused browser launch carries. */
export const FIXTURE_LTI_LAUNCH_STATE_LOCATION = `${FX11_APP}/lti/launch-state?code=consent_basis_missing`;

export const LMS_LAUNCH_MODES = ["lesson", "homework"] as const;
export type LmsLaunchMode = (typeof LMS_LAUNCH_MODES)[number];

export interface LmsAssignmentLaunch {
  tutorSlug: string;
  mode: LmsLaunchMode;
}

export interface LmsAssignmentLearnerView {
  id: string;
  provider: LmsProvider;
  activityType: LmsAssignableActivityType | "assessment";
  /** The assignment's title as stored, rendered as-is. */
  title: string;
  gradingMode: LmsGradingMode;
  scoreMaximum: number;
  status: "active";
  classroomId: string | null;
  launch: LmsAssignmentLaunch | null;
}

export interface LmsAssignmentStaffView extends Omit<LmsAssignmentLearnerView, "status"> {
  activityId: string;
  status: "pending_link" | "active" | "archived";
}

/** FX-backend §32.2 — learner GET /api/lms/assignments/:id, skill practice. */
export const FIXTURE_LMS_ASSIGNMENT_LEARNER: LmsAssignmentLearnerView = {
  id: FX11_ASSIGNMENT_SKILL_ID,
  provider: "lti",
  activityType: "skill_practice",
  title: FX11_OBJECTIVE_TITLE,
  gradingMode: "graded",
  scoreMaximum: 10,
  status: "active",
  classroomId: FIXTURE_CLASSROOM_ID,
  launch: { tutorSlug: "nova", mode: "lesson" },
};

/** FX-backend §32.2 — learner view, homework help. */
export const FIXTURE_LMS_ASSIGNMENT_LEARNER_HOMEWORK: LmsAssignmentLearnerView = {
  id: FX11_ASSIGNMENT_HOMEWORK_ID,
  provider: "lti",
  activityType: "homework",
  title: "Homework help with Nova",
  gradingMode: "completion",
  scoreMaximum: 100,
  status: "active",
  classroomId: FIXTURE_CLASSROOM_ID,
  launch: { tutorSlug: "nova", mode: "homework" },
};

/** FX-backend §32.2 — teacher view of the same skill assignment. */
export const FIXTURE_LMS_ASSIGNMENT_TEACHER: LmsAssignmentStaffView = {
  ...FIXTURE_LMS_ASSIGNMENT_LEARNER,
  activityId: "ccss.math.4.nbt.b.4",
  status: "active",
};

export const LESSON_SHELL_LMS_ASSIGNMENT_ERRORS = ["lms_assignment_unavailable", "lms_assignment_mismatch"] as const;
export type LessonShellLmsAssignmentError = (typeof LESSON_SHELL_LMS_ASSIGNMENT_ERRORS)[number];

/** FX-backend §32.3 — prepare 409s for a launch from an LMS assignment (C29: a resume naming another assignment is `mismatch`). */
export const FIXTURE_LESSON_SHELL_LMS_ASSIGNMENT_REFUSALS = {
  unavailable: { error: "lms_assignment_unavailable", code: "lms_assignment_unavailable", retryable: false },
  mismatch: { error: "lms_assignment_mismatch", code: "lms_assignment_mismatch", retryable: false },
} as const;

/* =========================================================================
 * B16-B18 — grouped studio boards (learning-svc lesson-shell, C9 / R13).
 *    sort-into-groups and build-the-model steps carry `step.studioTask`
 *    (aivo.studio-task.v1) with action `board` and named columns
 *    (`board.groups`). Built by @aivo/lesson-shell's realizer; pinned to it
 *    by packages/lesson-shell/tests/grouped-board-studio-task.test.ts.
 *    The task never says which piece belongs in which column.
 * ========================================================================= */

export interface StudioTaskOptionPayload {
  id: string;
  label: string;
}

/** `step.studioTask` for a grouped board (aivo.studio-task.v1, action `board`). */
export interface StudioGroupedBoardTaskPayload {
  contract: "aivo.studio-task.v1";
  taskId: string;
  version: number;
  subject: string;
  gradeLabel: string;
  title: string;
  goal: string;
  stimulus: string[];
  action: "board";
  prompt: string;
  /** The pieces: `piece:<8 hex>`, served in id order (never in group order). */
  options: StudioTaskOptionPayload[];
  feedbackCue: string;
  /** `groups[i]` is column `col`. Only a placement's column is read; the row is free. */
  board: { cols: number; rows: number; groups: Array<{ id: string; label: string; col: number }> };
  transfer?: { taskId: string; prompt: string; stimulus?: string[] };
  evidence: "review";
}

/** A sort: items into named groups. */
export const FIXTURE_STUDIO_TASK_SORT_INTO_GROUPS: StudioGroupedBoardTaskPayload = {
  contract: "aivo.studio-task.v1",
  taskId: "sort-into-groups.s5.8bf97fbf",
  version: 1,
  subject: "Science",
  gradeLabel: "Kindergarten",
  title: "Living or not living",
  goal: "By the end you'll sort things by whether they are alive.",
  stimulus: [],
  action: "board",
  prompt: "Put each thing in the group it belongs to: living or not living.",
  options: [
    { id: "piece:32a4f187", label: "a rock" },
    { id: "piece:9eff9122", label: "a tree" },
    { id: "piece:ce6964b2", label: "a cup" },
    { id: "piece:e179309c", label: "a frog" },
  ],
  feedbackCue: "Is it alive? Put it in that group.",
  board: {
    cols: 2,
    rows: 4,
    groups: [
      { id: "group:0", label: "Living", col: 0 },
      { id: "group:1", label: "Not living", col: 1 },
    ],
  },
  transfer: { taskId: "sort-into-groups.s7.3a880c31", prompt: "Sort these new things: living or not living." },
  evidence: "review",
};

/** A model: each part placed in the column of what it is or does. */
export const FIXTURE_STUDIO_TASK_BUILD_THE_MODEL: StudioGroupedBoardTaskPayload = {
  contract: "aivo.studio-task.v1",
  taskId: "build-the-model.s5.7275ea90",
  version: 1,
  subject: "Science",
  gradeLabel: "Grade 10",
  title: "Inside a cell",
  goal: "By the end you'll match the parts of a cell to their jobs.",
  stimulus: [],
  action: "board",
  prompt: "Build the model of a cell: put each part with the job it does.",
  options: [
    { id: "piece:1d4d9cae", label: "mitochondrion" },
    { id: "piece:725f3abc", label: "nucleus" },
    { id: "piece:77e68e7c", label: "cell membrane" },
  ],
  feedbackCue: "Match each cell part to its job.",
  board: {
    cols: 3,
    rows: 3,
    groups: [
      { id: "group:0", label: "holds the cell's instructions", col: 0 },
      { id: "group:1", label: "releases energy from food", col: 1 },
      { id: "group:2", label: "controls what goes in and out", col: 2 },
    ],
  },
  transfer: { taskId: "build-the-model.s7.2c5bba42", prompt: "Build the model of a leaf cell: put each new part with its job." },
  evidence: "review",
};

/**
 * The `studio` field of `PUT …/task-draft` and `POST …/answer` for the sort
 * above (aivo.studio-response.v1). Each piece once; every piece placed
 * before review, or the answer is held (`incomplete_response`).
 */
export const FIXTURE_STUDIO_BOARD_SUBMISSION = {
  contract: "aivo.studio-response.v1",
  taskId: "sort-into-groups.s5.8bf97fbf",
  version: 1,
  baseRevision: 1,
  response: {
    action: "board",
    placements: [
      { pieceId: "piece:e179309c", col: 0, row: 0 },
      { pieceId: "piece:9eff9122", col: 0, row: 1 },
      { pieceId: "piece:32a4f187", col: 1, row: 0 },
      { pieceId: "piece:ce6964b2", col: 1, row: 1 },
    ],
  },
} as const;

/* =========================================================================
 * Homework ink (tutor-svc routes/homework-work.ts, lib/homework-ink.ts).
 *    PUT /api/tutors/homework/session/:sessionId/ink
 *    GET /api/tutors/homework/session/:sessionId/ink[?itemNumber=]
 * ========================================================================= */

export interface HomeworkInkPayload {
  contract: "homework-ink/1";
  width: number;
  height: number;
  strokes: Array<{ points: Array<[number, number] | [number, number, number]>; tool?: "pen" | "pencil" | "marker" | "highlighter" | "eraser"; color?: string; size?: number }>;
}

/** The saved record a client receives. Never the storage key. */
export interface HomeworkInkRecordPayload {
  contract: "homework-ink/1";
  inkId: string;
  /** The learner-work/v1 reference a work envelope names this ink by. */
  artifactRef: { kind: "ink"; scratchPadSessionId: string; artifactId: string; artifactRevision: number };
  itemNumber: string;
  questionId: string;
  questionRevision: number;
  binding: "current" | "question_corrected";
  revision: number;
  savedAt: string;
  contentType: "application/json";
  byteSize: number;
  strokeCount: number;
  pointCount: number;
  width: number;
  height: number;
}

export const FIXTURE_HOMEWORK_INK: HomeworkInkPayload = {
  contract: "homework-ink/1",
  width: 400,
  height: 300,
  strokes: [
    { points: [[10, 10], [60, 80], [120, 90]], tool: "pen", color: "#1f1b16", size: 3 },
    { points: [[200, 40, 0], [220, 60, 16]] },
  ],
};

/** The body of `PUT …/ink`. */
export const FIXTURE_HOMEWORK_INK_SAVE_REQUEST = {
  itemNumber: 1,
  questionRevision: 1,
  questionId: "hw:dddddddd-dddd-4ddd-8ddd-dddddddddddd:1:0f1e2d3c4b5a",
  baseRevision: 0,
  ink: FIXTURE_HOMEWORK_INK,
};

export const FIXTURE_HOMEWORK_INK_RECORD: HomeworkInkRecordPayload = {
  contract: "homework-ink/1",
  inkId: "hwink_ffffffff-ffff-4fff-8fff-ffffffffffff",
  artifactRef: { kind: "ink", scratchPadSessionId: "hwink_ffffffff-ffff-4fff-8fff-ffffffffffff", artifactId: "hwink_ffffffff-ffff-4fff-8fff-ffffffffffff", artifactRevision: 1 },
  itemNumber: "1",
  questionId: "hw:dddddddd-dddd-4ddd-8ddd-dddddddddddd:1:0f1e2d3c4b5a",
  questionRevision: 1,
  binding: "current",
  revision: 1,
  savedAt: "2026-11-25T10:00:00.000Z",
  contentType: "application/json",
  byteSize: 214,
  strokeCount: 2,
  pointCount: 5,
  width: 400,
  height: 300,
};

/** 200 from `PUT …/ink`. */
export const FIXTURE_HOMEWORK_INK_SAVED = {
  saved: true,
  replayed: false,
  sessionId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  ink: FIXTURE_HOMEWORK_INK_RECORD,
};

/** 200 from `GET …/ink` (resume): each item's record and its strokes. `ink` is null, with `unavailable: "ink_unavailable"`, when the stored strokes cannot be read. */
export const FIXTURE_HOMEWORK_INK_READ = {
  sessionId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  assignmentId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  items: { "1": { ...FIXTURE_HOMEWORK_INK_RECORD, ink: FIXTURE_HOMEWORK_INK } },
};

/** Every `code` the two ink routes answer with, besides the shared auth and discovery-hold bodies. */
export const HOMEWORK_INK_ERROR_CODES = [
  "invalid_ink_request",
  "invalid_ink",
  "ink_type_unsupported",
  "ink_too_large",
  "stale_ink_revision",
  "stale_question_revision",
  "unconfirmed_question",
  "invalid_problem_number",
  "learner_access_denied",
  "session_already_completed",
  "assignment_cancelled",
  "ink_storage_unavailable",
] as const;
