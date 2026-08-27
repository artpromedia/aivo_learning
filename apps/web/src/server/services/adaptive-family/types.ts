/**
 * Day-One Adaptive Intelligence — parent family projection wire contracts
 * (design_handoff_aivo_day_one_intelligence PARENT-OVERVIEW-01,
 * PARENT-TIMELINE-04, PARENT-DIGEST-05).
 *
 * PURE TYPES ONLY — no runtime imports, no server access. This module is the
 * single wire contract shared by the projection service, the
 * /api/family/adaptive routes, and the parent-adaptive client components
 * (which `import type` it; verbatimModuleSyntax guarantees full erasure).
 *
 * Honesty rules carried in the shape itself (doc 03):
 *   · every section carries its own DataState — a week with no evidence is
 *     `not-enough-evidence` with an EMPTY list, never a zero count;
 *   · counts that cannot be measured are `null`, never 0;
 *   · user-facing copy is either REAL authored content (lesson titles,
 *     registry tutor/subject names) or an i18n KEY + real params resolved
 *     under the `parentAdaptive` catalog namespace — no embedded prose.
 */
import type { DataState, TutorRef } from "@aivo/adaptive-states";

/** Per-section evidence state. `unavailable` = the source itself failed. */
export type FamilySectionState = Extract<
  DataState,
  "live" | "not-enough-evidence" | "unavailable"
>;

export interface FamilySection<T> {
  state: FamilySectionState;
  /** Empty exactly when state !== "live" — never a fabricated row. */
  items: T[];
}

// ---------------------------------------------------------------------------
// PARENT-OVERVIEW-01 — family overview ("this week")
// ---------------------------------------------------------------------------

export interface CompletedActivityVM {
  sessionId: string;
  tutor: TutorRef;
  /** Real authored lesson title; null when the stored shell lacks one. */
  title: string | null;
  subject: string;
  completedAtISO: string;
}

export interface SkillTouchedVM {
  skillCode: string;
  subject: string;
  /** Real authored lesson title the skill came from. */
  lessonTitle: string | null;
}

export interface RememberedLaterVM {
  checkId: string;
  tutor: TutorRef;
  subject: string;
  /** Source lesson title (real authored content). */
  lessonTitle: string | null;
  /** Real measured delay (lesson completion → recall); null when the source
   *  session is gone — the UI then omits the day count, never invents one. */
  delayDays: number | null;
  respondedAtISO: string;
}

export interface BroughtBackVM {
  checkId: string;
  tutor: TutorRef;
  subject: string;
  lessonTitle: string | null;
  /** True when the supported retry already lifted restored → almost. */
  upgradedToAlmost: boolean;
  /** When the idea comes back for another look; null = not yet scheduled. */
  nextReviewAtISO: string | null;
}

export interface UpcomingReviewVM {
  checkId: string;
  tutor: TutorRef;
  subject: string;
  lessonTitle: string | null;
  /** due = ready now; scheduled = a future date within the lookahead. */
  dueState: "due" | "scheduled";
  scheduledForISO: string;
}

export interface LearnerChoiceVM {
  eventId: string;
  /** The tutor the learner picked (registry identity, real). */
  chosenTutor: TutorRef;
  atISO: string;
}

export interface FamilyOverviewVM {
  learnerFirstName: string;
  weekStartISO: string;
  weekEndISO: string;
  /** Days this week with at least one completed activity; count null when
   *  there is no evidence at all (never rendered as "0 of N measured"). */
  activeDays: { state: FamilySectionState; count: number | null };
  completed: FamilySection<CompletedActivityVM>;
  skillsTouched: FamilySection<SkillTouchedVM>;
  remembered: FamilySection<RememberedLaterVM>;
  broughtBack: FamilySection<BroughtBackVM>;
  upcomingReviews: FamilySection<UpcomingReviewVM>;
  choices: FamilySection<LearnerChoiceVM>;
  asOf: string;
}

// ---------------------------------------------------------------------------
// PARENT-TIMELINE-04 — "why AIVO changed" plan-changes timeline
// ---------------------------------------------------------------------------

/** Row kinds — each maps to catalog keys `parentAdaptive.planChanges.rows.{kind}.*`. */
export type PlanChangeKind =
  | "reviewScheduled"
  | "supportRestored"
  | "reviewVerified"
  | "choiceApplied"
  | "planComposed";

/** What did NOT change — resolved under `parentAdaptive.planChanges.unchanged.*`. */
export type PlanChangeUnchangedKey =
  | "curriculumTarget"
  | "goalsAndSupports"
  | "weekPlan";

export interface PlanChangeRowVM {
  id: string;
  kind: PlanChangeKind;
  /** ICU params for `rows.{kind}.why` — REAL values only (days, subject,
   *  tutor, lesson title, item count). */
  whyParams: Record<string, string | number>;
  /** Evidence freshness — when the underlying real event happened. */
  atISO: string;
  unchangedKey: PlanChangeUnchangedKey;
}

export interface PlanChangesVM {
  learnerFirstName: string;
  rows: PlanChangeRowVM[];
  asOf: string;
}

// ---------------------------------------------------------------------------
// PARENT-DIGEST-05 — weekly digest (WEB RENDER ONLY — email is not claimed)
// ---------------------------------------------------------------------------

export type DigestSectionKey =
  | "celebrations"
  | "newLearning"
  | "rememberedLater"
  | "supportsHelped"
  | "upcoming";

/** One digest line: catalog key under `parentAdaptive.digest.items.{key}` +
 *  real params (authored titles, measured day counts). */
export interface DigestItemVM {
  id: string;
  key:
    | "rememberedSkill"
    | "rememberedSkillNoDays"
    | "activitiesCompleted"
    | "startedSkill"
    | "heldOnto"
    | "heldOntoNoDays"
    | "supportedRetryLanded"
    | "supportBack"
    | "reviewDue"
    | "reviewScheduled";
  params: Record<string, string | number>;
}

export interface DigestSectionVM {
  key: DigestSectionKey;
  state: FamilySectionState;
  items: DigestItemVM[];
}

export interface WeeklyDigestVM {
  learnerFirstName: string;
  weekStartISO: string;
  weekEndISO: string;
  /** Distinct learning days with completed activity; null when none —
   *  the digest never renders a zero as measurement. */
  learningDays: number | null;
  sections: DigestSectionVM[];
  /** EXPLICIT partial/missing-data dimensions: every section key with no
   *  evidence this week. Rendered as its own honest section — never a zero,
   *  never an invented percentage. */
  missing: DigestSectionKey[];
  asOf: string;
}
