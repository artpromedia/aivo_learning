import type { ReactNode } from "react";

import type { ResolvedTaskAction } from "./task-actions";
import type { RoleTask } from "@aivo/role-tasks";

/**
 * Role Home Framework: the platform-neutral semantic contract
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
 *     gap G6). Never beside static data.
 *   · The priority inbox is ordered safety → required → due → intervention →
 *     communication → continuation and caps at 3 above the fold. Due labels
 *     render only when the server provided one. A missing deadline is
 *     missing, not invented.
 */

/*
 * The ONLY import this module may carry: the zero-dependency presentation
 * vocabulary (`@aivo/learner-ui/presentation`). That subpath is pure TS with
 * no react, no DOM and no next-intl, exactly like this file, so the native
 * bundle stays clean. Never import the `@aivo/learner-ui` root here: its
 * components are web-DOM React.
 */
import type {
  LearnerPresentationAgeBand,
  LearnerPresentationMode,
  LearnerPresentationProfile,
  SupportFloorId,
  SupportRepresentation,
  SupportRepresentationId,
  SupportRepresentationRecord,
} from "@aivo/learner-ui/presentation";
import {
  catalogueBandForAgeBand,
  isLearnerPresentationProfile,
  LEARNER_PRESENTATION_MODES,
  SAFE_UNKNOWN_DENSITY,
  SUPPORT_FLOOR,
  SUPPORT_REPRESENTATION_IDS,
  supportRepresentationForMode,
} from "@aivo/learner-ui/presentation";

/*
 * Re-exported so every consumer of the presentation contract (web components
 * and, through the `@/` alias, the native screens) has ONE import site for
 * the whole vocabulary. These are re-exports, never re-implementations: the
 * floor, the representation rules and the safe density live in exactly one
 * module.
 */
export type {
  LearnerPresentationMode,
  SupportFloorId,
  SupportRepresentation,
  SupportRepresentationId,
  SupportRepresentationRecord,
};
export {
  LEARNER_PRESENTATION_MODES,
  SAFE_UNKNOWN_DENSITY,
  SUPPORT_FLOOR,
  SUPPORT_REPRESENTATION_IDS,
  supportRepresentationForMode,
};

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
  | "unavailable"
  | "unknown";

export interface FreshnessBadgeState {
  kind: FreshnessKind;
  /** Human time label for `updated`. */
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
  readAt?: Date | null;
  serverGeneratedAt?: string;
  now?: Date;
  locale?: string;
  /** Data is being (re)computed server-side, pipeline lag. */
  processing?: boolean;
  /** Known pipeline delay beyond the normal window. */
  delayed?: boolean;
  /** Offline and showing cached data from this (localized) day label. */
  offlineShowingDay?: string | null;
  /** The read failed and nothing cached is shown. */
  unavailable?: boolean;
}

/** Resolve the one badge a module may show. Live requires a stream, always. */
export function freshnessBadge(input: FreshnessInput): FreshnessBadgeState {
  if (input.unavailable) return { kind: "unavailable", pulse: false };
  if (input.offlineShowingDay)
    return { kind: "offline", day: input.offlineShowingDay, pulse: false };
  if (input.delayed) return { kind: "delayed", pulse: false };
  if (input.processing) return { kind: "processing", pulse: false };
  if (input.streaming === true) return { kind: "live", pulse: true };
  const timestamp = input.readAt ?? (input.serverGeneratedAt ? new Date(input.serverGeneratedAt) : null);
  if (!timestamp || Number.isNaN(timestamp.getTime())) return { kind: "unknown", pulse: false };
  const age = Math.max(0, (input.now ?? new Date()).getTime() - timestamp.getTime());
  if (age < 60_000) return { kind: "updatedJustNow", pulse: false };
  return {
    kind: "updated",
    time: new Intl.DateTimeFormat(input.locale, { hour: "numeric", minute: "2-digit" }).format(timestamp),
    pulse: false,
  };
}

export type SourceState = "pending" | "success" | "empty" | "failed" | "denied";

export function sourceState(result: unknown): SourceState {
  if (!result || typeof result !== "object") return "pending";
  const value = result as { status?: string; data?: unknown; error?: { code?: string } | null };
  if (value.status === "loading" || value.status === "pending") return "pending";
  if (value.status === "denied" || value.error?.code === "SVC_401" || value.error?.code === "SVC_403") return "denied";
  if (value.status === "error" || value.status === "failed") return "failed";
  if (value.status !== "success") return "pending";
  if (value.data == null) return "failed";
  if (Array.isArray(value.data) && value.data.length === 0) return "empty";
  return "success";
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
  taskKind?: string;
  taskAction?: ResolvedTaskAction;
  roleTask?: RoleTask;
  icon?: ReactNode;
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
  disabled?: boolean;
  disabledMessage?: string;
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
/* Primary-action ladders (docs 04–08): top satisfied rung wins        */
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
 * for the first-run rungs. The scattered readiness-source reads stay as the
 * fallback, never the override.
 */
export interface HomeOnboardingProjectionLike {
  stages: Array<{ id: string; status: string }>;
  guardianReviewStatus?: string;
  brainTeachGateStatus?: string;
}

/** A projection stage is satisfied when complete, or explicitly optional. */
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
 * FAILED: the caller's legacy heuristic is the honest fallback. A report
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
    // Both stages must be present to claim an answer: a projection missing
    // either is malformed and falls through to the readiness sources.
    if (parentDone !== null && baselineDone !== null) return !parentDone || !baselineDone;
  }
  if (!sources) return fallback;
  const parent = sources.find((s) => s.type === "parent_report");
  const baseline = sources.find((s) => s.type === "learner_baseline");
  if (!parent || !baseline) return fallback;
  // A finalized baseline whose profile revision awaits human review is DONE
  // for rung-1 purposes: the parent must never be told to re-take it.
  const baselineDone = baseline.status === "complete" || baseline.status === "awaiting_review";
  return parent.status !== "complete" || !baselineDone;
}

/**
 * Doc 04 ladder. "Open learning" NEVER outranks a required review (rungs
 * 2–5): that ordering is the point of the redesign. The optional projection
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
  /** G3a review queue: 0/undefined until the endpoint ships. */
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
  /** G2d: stays false until observation requests ship. */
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
/* Learner mission (doc 05): shared web/native resolver                */
/* ------------------------------------------------------------------ */

export interface LearnerMissionRunLike {
  status: "ready" | "in_progress" | "completed";
}

export type LearnerMissionKind = "continue" | "homeworkFirst" | "start" | "chooseTutor";

export interface LearnerMission<T extends LearnerMissionRunLike> {
  kind: LearnerMissionKind;
  run?: T;
}

/** The due window (D2) inside which real homework outranks a READY lesson. */
export const MISSION_DUE_IMMINENT_MS = 48 * 60 * 60 * 1000;

export interface LearnerMissionOptions {
  /** Caller already decided the due question (kept for existing callers). */
  homeworkDueImminently?: boolean;
  /**
   * A SERVER-provided ISO due timestamp (D2 MissionDTO.dueAt). Absent, null
   * or unparseable means no deadline is known, and nothing is invented from
   * it. A due time already in the past still counts as imminent: the work is
   * waiting. The copy for that case stays calm, never shaming.
   */
  dueAt?: string | null;
  /** Injectable clock (epoch ms) so the rung is deterministic in tests. */
  now?: number;
}

export interface LearnerMissionDueState {
  /** True only when a real dueAt parsed and sits inside the 48h window. */
  imminent: boolean;
  /** ms until the deadline (negative when it has passed); null when unknown. */
  msUntilDue: number | null;
}

/**
 * Pure, total read of the optional dueAt. Anything unparseable is treated as
 * "no deadline known" rather than throwing inside a render path.
 */
export function learnerMissionDueState(
  dueAt: string | null | undefined,
  now: number = Date.now(),
): LearnerMissionDueState {
  if (typeof dueAt !== "string" || dueAt.trim() === "") return { imminent: false, msUntilDue: null };
  const at = Date.parse(dueAt);
  if (!Number.isFinite(at)) return { imminent: false, msUntilDue: null };
  const msUntilDue = at - now;
  return { imminent: msUntilDue <= MISSION_DUE_IMMINENT_MS, msUntilDue };
}

/**
 * An in-progress run always wins. Homework with a server-provided imminent
 * due time may outrank a READY lesson, never an in-progress one. No run at
 * all → tutor chooser (an empty hero is forbidden).
 */
export function resolveLearnerMission<T extends LearnerMissionRunLike>(
  runs: T[],
  options: LearnerMissionOptions = {},
): LearnerMission<T> {
  const inProgress = runs.find((r) => r.status === "in_progress");
  if (inProgress) return { kind: "continue", run: inProgress };
  const due = learnerMissionDueState(options.dueAt, options.now ?? Date.now());
  if (options.homeworkDueImminently || due.imminent) return { kind: "homeworkFirst" };
  const ready = runs.find((r) => r.status === "ready");
  if (ready) return { kind: "start", run: ready };
  return { kind: "chooseTutor" };
}

/* ------------------------------------------------------------------ */
/* Learner density gates (doc 05 board 1n): web port of the native     */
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
   * density: doc 16 forbids loops from Level 3 down, and reduced motion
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
/* Learner presentation contract (Aivo redesign W1 §4/§8/§9, W2 §7/§9) */
/* ------------------------------------------------------------------ */

/**
 * The five support-presentation profiles of the redesign handoff. They are a
 * naming of the existing 1–5 functioning levels (single source of truth:
 * profile changes MUST change composition, not just font size), so both webs
 * of the product read the same dial:
 *   1 standard · 2 supported · 3 low_verbal · 4 non_verbal · 5 pre_symbolic
 */
export type LearnerSupportProfile = LearnerPresentationProfile;

export const SUPPORT_PROFILE_BY_LEVEL: Record<LearnerSupportLevel, LearnerSupportProfile> = {
  1: "standard",
  2: "supported",
  3: "low_verbal",
  4: "non_verbal",
  5: "pre_symbolic",
};

/** The inverse dial, so a mode can be read back onto today's density table. */
export const SUPPORT_LEVEL_BY_PROFILE: Record<LearnerSupportProfile, LearnerSupportLevel> = {
  standard: 1,
  supported: 2,
  low_verbal: 3,
  non_verbal: 4,
  pre_symbolic: 5,
};

/**
 * True for the five known profiles, false for "safe_unknown". A thin
 * narrowing wrapper over the package guard so the resolvers below read as
 * one question: do we actually know this learner's presentation?
 */
export function isKnownSupportProfile(
  mode: LearnerPresentationMode,
): mode is LearnerSupportProfile {
  return isLearnerPresentationProfile(mode);
}

/**
 * Density for a presentation mode. Known modes keep today's exact
 * learnerHomeDensity answers (the mode maps back to its level); safe_unknown
 * returns the shared low-density floor: 72px targets, zero motion, no
 * secondary or tertiary content, no loops.
 */
export function learnerDensityForMode(
  mode: LearnerPresentationMode,
  systemReduceMotion = false,
): LearnerHomeDensity {
  if (!isKnownSupportProfile(mode)) {
    return {
      showSecondary: SAFE_UNKNOWN_DENSITY.showSecondary,
      showTertiary: SAFE_UNKNOWN_DENSITY.showTertiary,
      hitTarget: SAFE_UNKNOWN_DENSITY.hitTarget,
      motionBudget: SAFE_UNKNOWN_DENSITY.motionBudget,
      loopsAllowed: SAFE_UNKNOWN_DENSITY.loopsAllowed,
    };
  }
  return learnerHomeDensity(SUPPORT_LEVEL_BY_PROFILE[mode], systemReduceMotion);
}

export type LearnerAgeBand = LearnerPresentationAgeBand;

/** Adult-facing grade band ("K-2" | "3-5" | "6-8" | "9-12") → age register. */
export function ageBandFromGradeBand(gradeBand: string | null | undefined): LearnerAgeBand {
  switch (gradeBand) {
    case "K-2":
      return "prek2";
    case "6-8":
      return "g68";
    case "9-12":
      return "g912";
    default:
      return "g35";
  }
}

const isLearnerAgeBand = (value: unknown): value is LearnerAgeBand =>
  value === "prek2" || value === "g35" || value === "g68" || value === "g912";

/**
 * The look follows AGE, content follows GRADE. A learner whose DTO carries
 * an `ageBand` (derived from the date of birth by the BFF; never sent
 * without one) presents in that band; a learner without one keeps the grade
 * band's register (ageBandFromGradeBand, unchanged). Content selection keeps
 * reading `gradeBand` directly; only presentation goes through here.
 */
export function presentationAgeBand(
  learner: { ageBand?: string | null; gradeBand?: string | null } | null | undefined,
): LearnerAgeBand {
  const band = learner?.ageBand;
  if (isLearnerAgeBand(band)) return band;
  return ageBandFromGradeBand(learner?.gradeBand);
}

/**
 * The catalogue band ("K-2" | "3-5" | "6-8" | "9-12") whose register the
 * presentation resolver should use: the age band's when the learner has
 * one, else the learner's own grade band. For inputs (such as
 * resolveLearnerPresentation's `gradeBand`) that take a catalogue band.
 */
export function presentationCatalogueBand(
  learner: { ageBand?: string | null; gradeBand?: string | null } | null | undefined,
): string | null {
  const band = learner?.ageBand;
  if (isLearnerAgeBand(band)) return catalogueBandForAgeBand(band);
  return learner?.gradeBand ?? null;
}

export type LearnerNavPlacement = "side" | "bottom" | "none";

export interface LearnerHomePresentation {
  /**
   * The resolved profile, or null when the profile is genuinely unknown
   * (mode "safe_unknown"). Never guessed: an unknown profile is unknown.
   */
  profile: LearnerSupportProfile | null;
  /** The canonical dial, including the safe default. Prefer this over profile. */
  mode: LearnerPresentationMode;
  ageBand: LearnerAgeBand;
  /** Pre-Symbolic replaces the home/lesson composition with the bespoke screen. */
  bespokePreSymbolic: boolean;
  /** App navigation placement (Pre-Symbolic and Non-Verbal show none at all). */
  nav: LearnerNavPlacement;
  /** Recommendation cards on home/discovery: 3 std · 2 supported/low-verbal · 0 else. */
  recCount: 0 | 2 | 3;
  /** Journey strip renders for Standard only. */
  showJourney: boolean;
  /** Mission 6-stage meter hides for Low-Verbal and Non-Verbal. */
  showStageMeter: boolean;
  /** "Recently visited" hides for Pre-K–2, Supported and Low-Verbal. */
  showRecentlyVisited: boolean;
  /** Intent chips ("What do you want to do?") show for Standard + Supported. */
  showIntentChips: boolean;
  /** Full catalog collapses behind "Show all tutors" (unless the ?all=1 view). */
  collapseCatalog: boolean;
  /** AAC Yes/No/Help/Break strip (Non-Verbal home + lesson shell). */
  showAacStrip: boolean;
  /** Mascot in the nav for Pre-K–2 / 3–5 only. */
  showMascot: boolean;
  /** Greeting register: copy itself stays in the message catalogs. */
  greeting: "hi" | "welcomeBack" | "goodMorning";
  greetingExclaim: boolean;
  /** Register CSS variables, in device px (narrow = viewport < 700px). */
  vars: {
    radius: number;
    gap: number;
    h1: number;
    h2: number;
    h3: number;
    sub: number;
    avatar: number;
    tutorAvatar: number;
    /** Minimum interactive target, mirroring learnerDensityForMode(mode). */
    hitTarget: number;
    ctaHeight: number;
    ctaFont: number;
  };
}

/**
 * W1 home/discovery presentation resolver: the single shared contract for
 * how age band + support profile change composition. Pure and total so web
 * and native render from the same answers.
 *
 * The first parameter takes either one of the five known profiles (the shape
 * every existing caller passes) or the D0 "safe_unknown" mode, which is what
 * a failed, timed-out or absent profile read resolves to. safe_unknown is a
 * LOW-density, everything-on home: no recommendations, no journey, no intent
 * chips, no mascot, catalog collapsed, universal supports visible, 72px
 * targets and zero motion.
 */
export function learnerHomePresentation(
  profileOrMode: LearnerPresentationMode,
  ageBand: LearnerAgeBand,
  options: { narrow?: boolean; sideNavCapable?: boolean } = {},
): LearnerHomePresentation {
  const narrow = options.narrow ?? false;
  // Side nav exists on web-kind widths and tablet landscape; tablet portrait
  // and phones use the bottom bar.
  const sideNavCapable = options.sideNavCapable ?? !narrow;
  const prek2 = ageBand === "prek2";
  const hs = ageBand === "g912";

  if (!isKnownSupportProfile(profileOrMode)) {
    return {
      profile: null,
      mode: "safe_unknown",
      ageBand,
      bespokePreSymbolic: false,
      // The bottom bar keeps the universal supports on screen at every width.
      nav: "bottom",
      recCount: 0,
      showJourney: false,
      showStageMeter: false,
      showRecentlyVisited: false,
      showIntentChips: false,
      collapseCatalog: true,
      showAacStrip: true,
      showMascot: false,
      greeting: "hi",
      greetingExclaim: false,
      vars: {
        radius: hs ? 16 : prek2 ? 28 : 22,
        gap: 20,
        h1: (prek2 ? 30 : hs ? 22 : 26) - (narrow ? 3 : 0),
        h2: (prek2 ? 26 : hs ? 20 : 23) - (narrow ? 2 : 0),
        h3: prek2 ? 19 : 16.5,
        sub: 15,
        avatar: prek2 ? 62 : 50,
        tutorAvatar: prek2 ? 84 : narrow ? 62 : 72,
        hitTarget: SAFE_UNKNOWN_DENSITY.hitTarget,
        ctaHeight: 72,
        ctaFont: prek2 ? 21 : 18,
      },
    };
  }

  const profile = profileOrMode;
  const presym = profile === "pre_symbolic";
  const nonverbal = profile === "non_verbal";

  const nav: LearnerNavPlacement =
    presym || nonverbal ? "none" : sideNavCapable ? "side" : "bottom";

  const recCount: 0 | 2 | 3 =
    profile === "standard" ? 3 : profile === "supported" || profile === "low_verbal" ? 2 : 0;

  return {
    profile,
    mode: profile,
    ageBand,
    bespokePreSymbolic: presym,
    nav,
    recCount,
    showJourney: profile === "standard",
    showStageMeter: profile === "standard" || profile === "supported",
    showRecentlyVisited: !prek2 && profile !== "supported" && profile !== "low_verbal",
    showIntentChips: profile === "standard" || profile === "supported",
    collapseCatalog:
      prek2 || profile === "supported" || profile === "low_verbal" || nonverbal,
    showAacStrip: nonverbal,
    showMascot: ageBand === "prek2" || ageBand === "g35",
    greeting: presym ? "hi" : hs ? "welcomeBack" : "goodMorning",
    greetingExclaim: prek2 && !presym,
    vars: {
      radius: hs ? 16 : prek2 ? 28 : 22,
      gap: profile === "supported" || profile === "low_verbal" ? 20 : 16,
      h1: (prek2 ? 30 : hs ? 22 : 26) - (narrow ? 3 : 0),
      h2: (prek2 ? 26 : hs ? 20 : 23) - (narrow ? 2 : 0),
      h3: prek2 ? 19 : 16.5,
      sub: profile === "supported" ? 15 : 13.5,
      avatar: prek2 ? 62 : 50,
      tutorAvatar: prek2 ? 84 : narrow ? 62 : 72,
      hitTarget: HIT_TARGET_BY_LEVEL[SUPPORT_LEVEL_BY_PROFILE[profile]],
      ctaHeight: prek2 || profile === "supported" || profile === "low_verbal" ? 64 : 56,
      ctaFont: prek2 ? 21 : 17.5,
    },
  };
}

export type LessonStageUi = "side" | "top" | "none";

export interface LessonShellPresentation {
  /**
   * The resolved profile, or null when it is genuinely unknown (mode
   * "safe_unknown"). Never guessed.
   */
  profile: LearnerSupportProfile | null;
  /** The canonical dial, including the safe default. Prefer this over profile. */
  mode: LearnerPresentationMode;
  bespokePreSymbolic: boolean;
  /** Full prompt + sub-line vs. the short prompt (Low/Non-Verbal). */
  prompt: "full" | "short";
  /** Stage navigation: side rail · top segments · none. */
  stageUi: LessonStageUi;
  /**
   * How each support is DRAWN, for every id, in every mode. This replaces the
   * retired `hiddenSupportItems` set: rule 6 says a support is re-presented,
   * never removed, so there is no way to express "absent" here.
   */
  supportRepresentation: SupportRepresentationRecord;
  /**
   * Support tray labels collapse to their first word, subs hidden.
   * @deprecated Read `supportRepresentation[id]` instead: "compact" and
   * "iconic" both drop the sub-line. Kept while the tray redesign lands.
   */
  compactSupportLabels: boolean;
  /** Non-Verbal trims choice counts (Nova→2, Spark→2, Harmony→3). */
  trimChoices: boolean;
  showAacStrip: boolean;
  vars: {
    radius: number;
    h2: number;
    sub: number;
    /** Minimum interactive target, mirroring learnerDensityForMode(mode). */
    hitTarget: number;
    ctaHeight: number;
    ctaFont: number;
  };
}

/**
 * W2 lesson-shell presentation resolver (W2 §4.3/§7/§9). `sideNavCapable`
 * mirrors the home rule: web widths + tablet landscape carry the side stage
 * rail; tablet portrait + phones use the top bar where allowed.
 *
 * The first parameter takes either one of the five known profiles (the shape
 * every existing caller passes) or the D0 "safe_unknown" mode. safe_unknown
 * runs the shell at its most supportive setting: short prompt, top stage
 * segments, trimmed choices, AAC strip on, every support at FULL
 * representation, 72px targets.
 */
export function lessonShellPresentation(
  profileOrMode: LearnerPresentationMode,
  ageBand: LearnerAgeBand,
  options: { narrow?: boolean; sideNavCapable?: boolean } = {},
): LessonShellPresentation {
  const sideNavCapable = options.sideNavCapable ?? !(options.narrow ?? false);
  const hs = ageBand === "g912";

  if (!isKnownSupportProfile(profileOrMode)) {
    return {
      profile: null,
      mode: "safe_unknown",
      bespokePreSymbolic: false,
      prompt: "short",
      stageUi: "top",
      supportRepresentation: supportRepresentationForMode("safe_unknown"),
      compactSupportLabels: false,
      trimChoices: true,
      showAacStrip: true,
      vars: {
        radius: 24,
        h2: 24 - (hs ? 2 : 0),
        sub: 15,
        hitTarget: SAFE_UNKNOWN_DENSITY.hitTarget,
        ctaHeight: 72,
        ctaFont: 18,
      },
    };
  }

  const profile = profileOrMode;
  const presym = profile === "pre_symbolic";
  const nonverbal = profile === "non_verbal";
  const lowverbal = profile === "low_verbal";
  const supported = profile === "supported";

  const stageUi: LessonStageUi = nonverbal
    ? "none"
    : sideNavCapable
      ? "side"
      : lowverbal
        ? "none"
        : "top";

  const big = supported || lowverbal;
  return {
    profile,
    mode: profile,
    bespokePreSymbolic: presym,
    prompt: lowverbal || nonverbal ? "short" : "full",
    stageUi,
    supportRepresentation: supportRepresentationForMode(profile),
    compactSupportLabels: lowverbal || nonverbal,
    trimChoices: nonverbal,
    showAacStrip: nonverbal,
    vars: {
      radius: big ? 24 : 20,
      h2: (big ? 24 : 20) - (hs ? 2 : 0),
      sub: supported ? 15 : 13.5,
      hitTarget: HIT_TARGET_BY_LEVEL[SUPPORT_LEVEL_BY_PROFILE[profile]],
      ctaHeight: big || nonverbal ? 60 : 52,
      ctaFont: big ? 18 : 16,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Homework openness: shared web/native filter                         */
/* ------------------------------------------------------------------ */

/**
 * An assignment "waiting" for the learner is one still workable. COMPLETED /
 * FAILED assignments must never count toward "n tasks waiting" banners or
 * drive a support rung (same set the Homework Helper treats as workable).
 *
 * Defensive on purpose: the rows come off the wire unvalidated (`(w) => w`
 * adapters), and this runs inside home-screen RENDER: a row with a missing
 * status must count as "not open", never throw and take the screen down.
 */
export function isOpenHomework(status: string | null | undefined): boolean {
  const s = typeof status === "string" ? status.toUpperCase() : "";
  return s === "READY" || s === "IN_PROGRESS";
}

/* ------------------------------------------------------------------ */
/* Analytics (doc 17): first-party, no-PII, ids only                   */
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

/* ------------------------------------------------------------------ */
/* Homework capture presentation (Aivo redesign W3 §5.1 + §10)         */
/* ------------------------------------------------------------------ */

export interface HomeworkCapturePresentation {
  profile: LearnerSupportProfile;
  /** Low/Non-Verbal: the short capture title ("Add your homework"). */
  shortTitle: boolean;
  /** Capture option subtitles are hidden for Low/Non-Verbal (icon+label only). */
  showOptionSubtitles: boolean;
  /**
   * How many capture options may render, in the canonical order photo →
   * gallery → PDF → type → voice. Non-Verbal keeps only the first 3 (the
   * capture lanes); everyone else keeps the full set (W3 §10).
   */
  maxOptions: 3 | 6;
  /** Whether the typed free-text entry (and voice-into-text) composes at all. */
  showTypedPath: boolean;
  /** Register CSS values in px (W3 §2/§10: --rad / --h2 / --ctah / --ctafs). */
  vars: { radius: number; h2: number; ctaHeight: number; ctaFont: number };
}

/**
 * W3 homework-capture resolver: the single shared contract for how the
 * support profile changes the capture screen's composition (W3 §10 has no
 * age-band axis: the register is fixed child-facing). Pure and total so web
 * and native trim from the same answers, never per-screen hand-coding.
 */
export function homeworkCapturePresentation(
  profile: LearnerSupportProfile,
): HomeworkCapturePresentation {
  const lowverbal = profile === "low_verbal";
  const nonverbal = profile === "non_verbal";
  const big = profile === "supported" || lowverbal;
  return {
    profile,
    shortTitle: lowverbal || nonverbal,
    showOptionSubtitles: !lowverbal && !nonverbal,
    maxOptions: nonverbal ? 3 : 6,
    showTypedPath: !nonverbal,
    vars: {
      radius: big ? 24 : 20,
      h2: big ? 23 : 20,
      ctaHeight: big || nonverbal ? 60 : 52,
      ctaFont: big ? 17.5 : 15.5,
    },
  };
}
