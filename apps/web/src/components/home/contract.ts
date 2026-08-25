/**
 * Role Home Framework — the platform-neutral semantic contract
 * (design_handoff_home_experience docs 03/11/12/13).
 *
 * Pure types + pure resolvers, no JSX and no react import: apps/mobile
 * consumes this file through its `@/` alias exactly like `lib/api`, so web
 * and native can never drift on task ordering, ladder priority, freshness
 * legality, or density gates. Components render this vocabulary; they never
 * re-derive it.
 *
 * Two invariants live here because every surface must share them:
 *   · "Live" is legal ONLY for a genuinely streaming read (transport flag,
 *     gap G6) — never beside static data.
 *   · The priority inbox is ordered safety → required → due → intervention →
 *     communication → continuation and caps at 3 above the fold. Due labels
 *     render only when the server provided one — a missing deadline is
 *     missing, not invented.
 */

/* ------------------------------------------------------------------ */
/* Freshness vocabulary (doc 13)                                       */
/* ------------------------------------------------------------------ */

export type FreshnessKind =
  | "live"
  | "updatedJustNow"
  | "updated"
  | "processing"
  | "delayed"
  | "offline"
  | "unavailable";

export interface FreshnessBadgeState {
  kind: FreshnessKind;
  /** Human time label for `updated` (pre-localized by the caller). */
  time?: string;
  /** Day label for `offline` ("Saturday"). */
  day?: string;
  /** A pulsing indicator may accompany ONLY `live`. */
  pulse: boolean;
}

export interface FreshnessInput {
  /**
   * True ONLY when the underlying read is a genuine streaming transport
   * (doc 12 G6 `transport: "stream"`). Polled or one-shot reads must pass
   * false no matter how recent the data is.
   */
  streaming?: boolean;
  /** Pre-formatted "9:41 AM"-style label for the last successful read. */
  updatedAtLabel?: string | null;
  /** Data is being (re)computed server-side — pipeline lag. */
  processing?: boolean;
  /** Known pipeline delay beyond the normal window. */
  delayed?: boolean;
  /** Offline and showing cached data from this (localized) day label. */
  offlineShowingDay?: string | null;
  /** The read failed and nothing cached is shown. */
  unavailable?: boolean;
  /** Data landed within the last minute. */
  justNow?: boolean;
}

/** Resolve the one badge a module may show. Live requires a stream — always. */
export function freshnessBadge(input: FreshnessInput): FreshnessBadgeState {
  if (input.unavailable) return { kind: "unavailable", pulse: false };
  if (input.offlineShowingDay)
    return { kind: "offline", day: input.offlineShowingDay, pulse: false };
  if (input.delayed) return { kind: "delayed", pulse: false };
  if (input.processing) return { kind: "processing", pulse: false };
  if (input.streaming === true) return { kind: "live", pulse: true };
  if (input.justNow) return { kind: "updatedJustNow", pulse: false };
  if (input.updatedAtLabel) return { kind: "updated", time: input.updatedAtLabel, pulse: false };
  return { kind: "updatedJustNow", pulse: false };
}

/* ------------------------------------------------------------------ */
/* Priority inbox (docs 02/03)                                         */
/* ------------------------------------------------------------------ */

export const HOME_TASK_CATEGORIES = [
  "safety",
  "required",
  "due",
  "intervention",
  "communication",
  "continuation",
] as const;

export type HomeTaskCategory = (typeof HOME_TASK_CATEGORIES)[number];

/** ≤3 tasks above the fold on every adult home. */
export const HOME_INBOX_CAP = 3;

export interface HomeTask {
  id: string;
  category: HomeTaskCategory;
  /** Emoji signifier (design boards use emoji as signifiers only). */
  icon?: string;
  title: string;
  /** Context line: learner/class · why it matters. */
  context?: string;
  /**
   * Rendered ONLY when the server provided a real deadline. Resolvers must
   * never synthesize this from "usually due" heuristics.
   */
  dueLabel?: string;
  /** Small status chip ("Signature", "Overdue"). */
  statusChip?: string;
  actionLabel: string;
  /** Web route (native uses `screen`). */
  href?: string;
  /** Native screen id (web uses `href`). */
  screen?: string;
}

const CATEGORY_RANK: Record<HomeTaskCategory, number> = Object.fromEntries(
  HOME_TASK_CATEGORIES.map((c, i) => [c, i]),
) as Record<HomeTaskCategory, number>;

/** Stable sort by category rank; ties keep the server/caller order. */
export function orderHomeTasks<T extends { category: HomeTaskCategory }>(tasks: T[]): T[] {
  return tasks
    .map((task, index) => ({ task, index }))
    .sort(
      (a, b) =>
        CATEGORY_RANK[a.task.category] - CATEGORY_RANK[b.task.category] || a.index - b.index,
    )
    .map(({ task }) => task);
}

/** Order + cap for the fold; `totalCount` feeds the "All tasks (n)" link. */
export function aboveFoldTasks<T extends { category: HomeTaskCategory }>(
  tasks: T[],
  cap: number = HOME_INBOX_CAP,
): { visible: T[]; totalCount: number } {
  const ordered = orderHomeTasks(tasks);
  return { visible: ordered.slice(0, cap), totalCount: ordered.length };
}

/* ------------------------------------------------------------------ */
/* Primary-action ladders (docs 04–08) — top satisfied rung wins       */
/* ------------------------------------------------------------------ */

export type ParentPrimaryKind =
  | "baseline"
  | "brainReview"
  | "profileAck"
  | "recommendation"
  | "iepSignature"
  | "meetingSoon"
  | "openLearning"
  | "seeProgress";

/**
 * Minimal structural view of the canonical onboarding projection
 * (assessment-svc `adaptive-onboarding-1.0`; full wire twin in
 * lib/api/onboarding-projection.ts). When present it is the PREFERRED source
 * for the first-run rungs — the scattered readiness-source reads stay as the
 * fallback, never the override.
 */
export interface HomeOnboardingProjectionLike {
  stages: Array<{ id: string; status: string }>;
  guardianReviewStatus?: string;
  brainTeachGateStatus?: string;
}

/** A projection stage is satisfied when complete — or explicitly optional. */
function projectionStageSatisfied(
  projection: HomeOnboardingProjectionLike,
  stageId: string,
): boolean | null {
  const stage = projection.stages.find((s) => s.id === stageId);
  if (!stage) return null; // absent stage = malformed projection, no claim
  return stage.status === "complete" || stage.status === "optional";
}

export interface ParentPrimaryInput {
  /** Learner status is `setup_needed` / baseline incomplete (board 1b). */
  needsBaseline?: boolean;
  brainReviewPending?: boolean;
  profileAckPending?: boolean;
  recommendationPending?: boolean;
  /** A signature is still owed on the current IEP version (server-computed approval state). */
  iepSignatureRequired?: boolean;
  meetingWithinHour?: boolean;
  /** A lesson run is mid-flight or ready. */
  lessonActiveOrReady?: boolean;
  /**
   * Canonical onboarding projection, when the read answered. It may RAISE the
   * brain-review/profile-ack rungs the task feed missed; it never suppresses
   * an open task (a task row is a real pending item regardless of gate state).
   */
  projection?: HomeOnboardingProjectionLike | null;
}

/** The readiness-report source rows the baseline resolver reads. */
export interface ReadinessSourceLike {
  type: string;
  status: string;
}

/**
 * Doc-04 rung-1 truth, shared web/native: whether the required first-run
 * inputs (submitted parent assessment + completed baseline) are still
 * outstanding. The canonical onboarding projection is the PREFERRED source
 * when present (its parent_assessment/baseline stages are derived from the
 * same canonical rows, server-side); the brain-readiness report's required
 * source rows are the next source; `sources: null` means the readiness read
 * FAILED — the caller's legacy heuristic is the honest fallback. A report
 * missing either required row is malformed, and the resolver refuses to
 * guess from it.
 */
export function resolveNeedsBaseline(
  sources: ReadinessSourceLike[] | null,
  fallback: boolean,
  projection?: HomeOnboardingProjectionLike | null,
): boolean {
  if (projection) {
    const parentDone = projectionStageSatisfied(projection, "parent_assessment");
    const baselineDone = projectionStageSatisfied(projection, "baseline");
    // Both stages must be present to claim an answer — a projection missing
    // either is malformed and falls through to the readiness sources.
    if (parentDone !== null && baselineDone !== null) return !parentDone || !baselineDone;
  }
  if (!sources) return fallback;
  const parent = sources.find((s) => s.type === "parent_report");
  const baseline = sources.find((s) => s.type === "learner_baseline");
  if (!parent || !baseline) return fallback;
  // A finalized baseline whose profile revision awaits human review is DONE
  // for rung-1 purposes — the parent must never be told to re-take it.
  const baselineDone = baseline.status === "complete" || baseline.status === "awaiting_review";
  return parent.status !== "complete" || !baselineDone;
}

/**
 * Doc 04 ladder. "Open learning" NEVER outranks a required review (rungs
 * 2–5) — that ordering is the point of the redesign. The optional projection
 * may RAISE the brain-review / profile-ack rungs (a gate the task feed
 * missed); it never lowers a rung another source proved.
 */
export function resolveParentPrimary(input: ParentPrimaryInput): ParentPrimaryKind {
  const p = input.projection ?? null;
  const brainReviewPending =
    input.brainReviewPending === true ||
    p?.brainTeachGateStatus === "pending_review" ||
    p?.brainTeachGateStatus === "approved_stale";
  const profileAckPending =
    input.profileAckPending === true ||
    (p != null &&
      p.guardianReviewStatus === "pending" &&
      p.stages.some((s) => s.id === "profile_review" && s.status === "active"));
  if (input.needsBaseline) return "baseline";
  if (brainReviewPending) return "brainReview";
  if (profileAckPending) return "profileAck";
  if (input.recommendationPending) return "recommendation";
  if (input.iepSignatureRequired) return "iepSignature";
  if (input.meetingWithinHour) return "meetingSoon";
  if (input.lessonActiveOrReady) return "openLearning";
  return "seeProgress";
}

export type TeacherPrimaryKind =
  | "rosterError"
  | "reviewQueue"
  | "supportIntervention"
  | "iepTaskDue"
  | "recommendation"
  | "familyMessage"
  | "classStartingSoon"
  | "snapshotFocus";

export interface TeacherPrimaryInput {
  rosterError?: boolean;
  /** G3a review queue — 0/undefined until the endpoint ships. */
  reviewQueueCount?: number;
  supportIntervention?: boolean;
  iepTaskDue?: boolean;
  recommendationPending?: boolean;
  unreadFamilyMessages?: boolean;
  classStartingSoon?: boolean;
}

export function resolveTeacherPrimary(input: TeacherPrimaryInput): TeacherPrimaryKind {
  if (input.rosterError) return "rosterError";
  if (input.reviewQueueCount != null && input.reviewQueueCount > 0) return "reviewQueue";
  if (input.supportIntervention) return "supportIntervention";
  if (input.iepTaskDue) return "iepTaskDue";
  if (input.recommendationPending) return "recommendation";
  if (input.unreadFamilyMessages) return "familyMessage";
  if (input.classStartingSoon) return "classStartingSoon";
  return "snapshotFocus";
}

export type TherapistPrimaryKind =
  | "accessException"
  | "nextSession"
  | "notesDue"
  | "goalReview"
  | "iepInput"
  | "familyMessage"
  | "scheduleFocus";

export interface TherapistPrimaryInput {
  accessException?: boolean;
  /** Next session starts within ~60 minutes (only when start times exist). */
  sessionWithinHour?: boolean;
  notesDueCount?: number;
  goalAtReviewThreshold?: boolean;
  iepInputRequested?: boolean;
  unreadFamilyMessages?: boolean;
}

export function resolveTherapistPrimary(input: TherapistPrimaryInput): TherapistPrimaryKind {
  if (input.accessException) return "accessException";
  if (input.sessionWithinHour) return "nextSession";
  if (input.notesDueCount != null && input.notesDueCount > 0) return "notesDue";
  if (input.goalAtReviewThreshold) return "goalReview";
  if (input.iepInputRequested) return "iepInput";
  if (input.unreadFamilyMessages) return "familyMessage";
  return "scheduleFocus";
}

export type CaregiverPrimaryKind =
  | "observationRequested"
  | "sharedAssignment"
  | "upcomingSession"
  | "sharedUpdate"
  | "encourage";

export interface CaregiverPrimaryInput {
  /** G2d — stays false until observation requests ship. */
  observationRequested?: boolean;
  sharedAssignmentToday?: boolean;
  upcomingSession?: boolean;
  unreadSharedUpdate?: boolean;
}

export function resolveCaregiverPrimary(input: CaregiverPrimaryInput): CaregiverPrimaryKind {
  if (input.observationRequested) return "observationRequested";
  if (input.sharedAssignmentToday) return "sharedAssignment";
  if (input.upcomingSession) return "upcomingSession";
  if (input.unreadSharedUpdate) return "sharedUpdate";
  return "encourage";
}

/* ------------------------------------------------------------------ */
/* Learner mission (doc 05) — shared web/native resolver               */
/* ------------------------------------------------------------------ */

export interface LearnerMissionRunLike {
  status: "ready" | "in_progress" | "completed";
}

export type LearnerMissionKind = "continue" | "homeworkFirst" | "start" | "chooseTutor";

export interface LearnerMission<T extends LearnerMissionRunLike> {
  kind: LearnerMissionKind;
  run?: T;
}

/**
 * An in-progress run always wins. Homework with a server-provided imminent
 * due time may outrank a READY lesson — never an in-progress one. No run at
 * all → tutor chooser (an empty hero is forbidden).
 */
export function resolveLearnerMission<T extends LearnerMissionRunLike>(
  runs: T[],
  options: { homeworkDueImminently?: boolean } = {},
): LearnerMission<T> {
  const inProgress = runs.find((r) => r.status === "in_progress");
  if (inProgress) return { kind: "continue", run: inProgress };
  if (options.homeworkDueImminently) return { kind: "homeworkFirst" };
  const ready = runs.find((r) => r.status === "ready");
  if (ready) return { kind: "start", run: ready };
  return { kind: "chooseTutor" };
}

/* ------------------------------------------------------------------ */
/* Learner density gates (doc 05 board 1n) — web port of the native    */
/* thresholds in apps/mobile/src/tierTheme.ts (single semantics)       */
/* ------------------------------------------------------------------ */

export type LearnerSupportLevel = 1 | 2 | 3 | 4 | 5;

export interface LearnerHomeDensity {
  showSecondary: boolean;
  showTertiary: boolean;
  /** Minimum hit target in px (≥48 always; up to 96 at level 5). */
  hitTarget: number;
  /** Concurrent-animation budget (Standard 8 → pre-symbolic 0, doc 16). */
  motionBudget: number;
  /**
   * Looping/idle animation (mascot bob) is legal only at Standard/Level-2
   * density — doc 16 forbids loops from Level 3 down, and reduced motion
   * kills them everywhere.
   */
  loopsAllowed: boolean;
}

const HIT_TARGET_BY_LEVEL: Record<LearnerSupportLevel, number> = {
  1: 48,
  2: 56,
  3: 72,
  4: 88,
  5: 96,
};

const MOTION_BUDGET_BY_LEVEL: Record<LearnerSupportLevel, number> = {
  1: 8,
  2: 6,
  3: 4,
  4: 2,
  5: 0,
};

export function learnerHomeDensity(
  level: LearnerSupportLevel,
  systemReduceMotion = false,
): LearnerHomeDensity {
  const motionBudget = systemReduceMotion ? 0 : MOTION_BUDGET_BY_LEVEL[level];
  return {
    showSecondary: level <= 4,
    showTertiary: level <= 2,
    hitTarget: HIT_TARGET_BY_LEVEL[level],
    motionBudget,
    loopsAllowed: !systemReduceMotion && level <= 2,
  };
}

/* ------------------------------------------------------------------ */
/* Homework openness — shared web/native filter                        */
/* ------------------------------------------------------------------ */

/**
 * An assignment "waiting" for the learner is one still workable. COMPLETED /
 * FAILED assignments must never count toward "n tasks waiting" banners or
 * drive a support rung (same set the Homework Helper treats as workable).
 *
 * Defensive on purpose: the rows come off the wire unvalidated (`(w) => w`
 * adapters), and this runs inside home-screen RENDER — a row with a missing
 * status must count as "not open", never throw and take the screen down.
 */
export function isOpenHomework(status: string | null | undefined): boolean {
  const s = typeof status === "string" ? status.toUpperCase() : "";
  return s === "READY" || s === "IN_PROGRESS";
}

/* ------------------------------------------------------------------ */
/* Analytics (doc 17) — first-party, no-PII, ids only                  */
/* ------------------------------------------------------------------ */

export type HomeAnalyticsEvent =
  | { event: "home.viewed"; role: string; platform: "web" | "native"; contextCount?: number }
  | { event: "home.primary.shown"; role: string; actionType: string }
  | { event: "home.primary.acted"; role: string; actionType: string }
  | { event: "home.inbox.shown"; role: string; taskTypes: string[]; totalCount: number }
  | { event: "home.inbox.emptyShown"; role: string; consolidated: boolean }
  | { event: "home.task.opened"; role: string; taskType: string; position: number; category: HomeTaskCategory }
  | { event: "context.switched"; role: string; kind: "learner" | "class" | "caseload" }
  | { event: "home.state.shown"; module: string; kind: "empty" | "partial" | "unavailable" | "offline" | "restricted" | "stale" }
  | { event: "quickaction.used"; id: string };

/**
 * Same first-party posture as `lib/pad-analytics`: events land on the
 * page-scoped queue for a future collector; nothing leaves the page and the
 * closed union above keeps names/free-text out of payloads.
 */
export function trackHomeEvent(event: HomeAnalyticsEvent): void {
  if (typeof window === "undefined") return;
  const w = window as typeof window & { __aivoAnalytics?: unknown[] };
  (w.__aivoAnalytics ??= []).push({ ...event, at: Date.now() });
}
