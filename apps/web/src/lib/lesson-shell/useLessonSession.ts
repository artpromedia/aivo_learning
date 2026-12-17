"use client";

/**
 * useLessonSession, the client state machine for the Adaptive Lesson Shell
 * (design handoff specs/03 §2).
 *
 *   loading → (systemState | resumeOffer | in-step) ⟲ answer/feedback → complete
 *
 * The server owns pedagogy: scoring, hint ladder, solve-together, adaptive
 * step replacement and mastery all come back from the runtime; this hook owns
 * transport, optimistic UI ordering, retry-safe client event ids, and the
 * per-step feedback presentation state. Components render it purely.
 */
import * as React from "react";
import { isLearnerStageStep } from "@aivo/lesson-shell/client";
import { LearnerStageCapabilitiesSchema, type LearnerStageCapabilities, type LessonRef } from "@aivo/tutor-surface-protocol";
import type { LearnerStagePresentation } from "./useLearnerStageSession";
import { stageAttemptReceipt } from "./learnerStageAuthority";
import type { LessonSupportsWire, SupportDeliveryReport, SupportReconcileResponse } from "@aivo/lesson-shell/client";
import type { Result } from "@/lib/contracts/types";
import type { CompleteLessonShellResult } from "@/lib/api/lesson-shell";
import { trackLearnerEvent } from "@/lib/learner-analytics";

type SupportKey = SupportDeliveryReport["supportKey"];
type SupportUnavailableCause = NonNullable<SupportDeliveryReport["cause"]>;
import { reconcileLessonSupports, reportSupportDelivery } from "@/lib/api/profile-visibility";
import { detectClientCapabilities, prepareClientCapabilities } from "./clientCapabilities";
import { replaceCurrentStep, useRepresentations, type RepresentationScope, type RepresentationState, type StageRepresentationProjector } from "./representations";
import type { RepresentationKind } from "@/lib/api/lesson-representations";
import {
  type LessonGoal,
  AGENT_ACTION_STATUS_KEYS,
  ANSWER_KEY_COLLISION,
  ANSWER_KEY_REUSED,
  answerRequestSchema,
  applySwitchModality,
  canonicalAnswerInput,
  stableStringify,
  isClientShellEventType,
  applyTeachingEvent,
  teachingLedgerOf,
  validateTeachingEvent,
  type TeachingShellEventType,
  type TeachingWire,
  OPT_IN_PREPARE_STATUSES,
  RESUME_UNAVAILABLE_CODE,
  RESUME_UNAVAILABLE_REASONS,
  type AgentStatusActionKind,
  type AnswerRequest,
  type AnswerResponse,
  type AnswerReveal,
  // C03: this hook holds the WIRE lesson (`projectLessonForClient`): no
  // answer key, no scene scoring rule. The client shapes are the only ones
  // it ever sees, so they are what `Lesson` / `Step` mean in this file.
  type ClientLesson as Lesson,
  type LessonExplainerDescriptor,
  type PrepareLessonResponse,
  type ResumeUnavailable,
  type ResumeUnavailableReason,
  type TaskBinding,
  type TaskDraftRequest,
  type TaskSupportResumeState,
  type RenderProfile,
  type ResponseMethod,
  type SessionSummary,
  type ClientStep as Step,
  type StepModality,
  type SwitchModalityRefusal,
  type TutorShellIdentity,
} from "@aivo/lesson-shell/client";
import {
  createLocalStoragePendingAttemptStore,
  readPendingAttemptSafely,
  writePendingAttemptSafely,
  type PendingAttempt,
  type PendingAttemptStore,
} from "./pendingAttemptStore";
import { normalizeStageBeats } from "@/lib/tutor-stage/beatAdapter";
import { discoveryFailure } from "@/lib/discovery-hold";
import { readPrepareRefusal, type PrepareRefusalState } from "./prepareRefusal";
import {
  answerLessonShellStep,
  closeAgentSession,
  completeLessonShellSession,
  type LessonRewards,
  flushLessonShellEventOutbox,
  listLessonShellTutors,
  openAgentSession,
  pendingLessonShellEventCount,
  prepareLessonShell,
  getLessonShellTaskSupportState,
  requestLessonShellTaskSupport,
  saveLessonShellTaskDraft,
  queueLessonShellExplainerEvent,
  sendAgentObservation,
  sendLessonShellEvent,
  sendLessonShellEventDurable,
  sendLessonShellExplainerEvent,
  setLessonShellResponseMethod,
  subscribeLessonShellOutbox,
  typedServiceRefusalCode,
  type AgentObservationInput,
  type AgentObservationReceipt,
  type ShellEventInput,
  type AgentTurnDecision,
  type ExplainerEventBody,
} from "@/lib/api/lesson-shell";
import {
  deriveCurriculumContext,
  deriveSyncState,
  parseAgentProfileState,
  type AgentProfileState,
  type CurriculumContext,
  type SyncState,
} from "@/lib/lesson-shell/readiness";
import { createAgentDecisionApplier, inProgressRetryDelayMs } from "@/lib/lesson-shell/agentDecisionIdempotency";
import { answerNotSent, type AnswerNotSent } from "@/lib/lesson-shell/answerOutcome";
import { matchesTodayPrepare, type TodayStageTarget } from "@/lib/lesson-shell/today-launch";
import { stageReadAloudScope, stepReadAloud, type ReadAloudOptions } from "@/lib/lesson-shell/read-aloud";
import { readAloudPermitted } from "@/lib/comprehension-language/contract";
import { clearTeachingPlanSourceForAgent, publishTeachingPlanSource } from "@/lib/lesson-shell/teachingPlan";
import {
  isStaleTaskBinding,
  newTaskRequestId,
  taskSupportErrorCode,
  type TaskDraftOutcome,
  type TaskSupportOutcome,
} from "@/lib/comprehension-language/taskSupport";
import {
  answerFailureCode,
  answerFailureCurrent,
  answerFailureRetryable,
  attemptSyncFromFailure,
  attemptSyncFromVerdict,
  isAttemptKeyRefusal,
  type AttemptSyncState,
} from "@/lib/lesson-shell/attemptSync";
import {
  COMPLETION_AUTO_RETRY_LIMIT,
  completionRetryDelayMs,
  completionSyncFromFailure,
  type CompletionSyncState,
} from "@/lib/lesson-shell/completionSync";
import { readContentProvenance, type ContentProvenance } from "@/lib/lesson/source-label";
import { pauseForReturn, sendBreakTransition, type BreakSync } from "./redteamD03/engagementRecord";
import { useLessonEngagementLifecycle } from "./redteamD03/useLessonEngagementLifecycle";
import type { LessonEngagementLifecycle } from "./redteamD03/useLessonEngagementLifecycle";
import type { KeyValueStore } from "@/lib/offline/storage";

type SaveForReturn = Awaited<ReturnType<typeof pauseForReturn>>;

export type LessonShellStatus =
  | "loading"
  /** A specs/04 system state (missing brain, baseline, entitlement, …). */
  | "systemState"
  /** A resumable partial session exists, offer keep-going / start-fresh. */
  | "resumeOffer"
  | "inStep"
  /** Completion write in flight. */
  | "saving"
  | "complete"
  /** Completion write failed, honest error + retry, never a fake celebration. */
  | "completeError"
  | "error";

export type StepPhase = "idle" | "right" | "wrong" | "support" | "accepted";

/**
 * One support rung the SERVER served for the current step (C03): the kind
 * `nextStuckSupport` chose ("hint" | "another_way" | "show_me" | "encourage")
 * and its text, read from the STORED step. Scene renderers speak it; the
 * wire scene/step carries no nudge / another / hints copy of its own.
 */
export interface StuckSupport {
  kind: string;
  text: string;
}

/**
 * Closed vocabulary for the learner-visible failures this machine can report.
 * The hook holds the CODE; the rendering surface maps it to copy through its
 * own catalog (web: `learner.lesson.session.error.*`), because a transport
 * message ("Network error", "Request failed (500)") is not something a child
 * should ever be shown, and an English literal in a shared hook is not
 * something nine locales can translate.
 */
export type PrepareResolverErrorCode =
  | "assignment_not_found"
  | "objective_unconfirmed"
  | "not_in_cohort"
  | "holiday_item_not_found"
  | "holiday_plan_not_active"
  | "lesson_generation_unavailable"
  | "content_quarantined"
  | "iep_goal_not_found_or_inactive"
  | "iep_goal_removed_by_amendment"
  | "no_iep_version_in_force"
  | "profile_temporarily_unavailable"
  | "support_undeliverable";

export type LessonSessionErrorCode = "prepare" | "save" | "answer" | "discovery_hold" | "discovery_unavailable" | "lesson_generation_paused" | typeof RESUME_UNAVAILABLE_CODE | PrepareResolverErrorCode;

const PREPARE_RESOLVER_ERROR_CODES: readonly PrepareResolverErrorCode[] = [
  "assignment_not_found",
  "objective_unconfirmed",
  "not_in_cohort",
  "holiday_item_not_found",
  "holiday_plan_not_active",
  "lesson_generation_unavailable",
  "content_quarantined",
  "iep_goal_not_found_or_inactive",
  "iep_goal_removed_by_amendment",
  "no_iep_version_in_force",
  "profile_temporarily_unavailable",
  "support_undeliverable",
];

export function prepareResolverErrorAction(
  code: LessonSessionErrorCode | null,
  refusal?: PrepareRefusalState | null,
): "back" | "retry" | null {
  // The server said the same request will be refused again (a stored
  // rejection of the same lesson): "Try again" would loop, so the way out is
  // back, beside any subjects it named as ready.
  if (code === "lesson_generation_unavailable" && refusal && !refusal.retryable) return "back";
  if (
    code === "lesson_generation_unavailable" ||
    code === "profile_temporarily_unavailable" ||
    code === "support_undeliverable"
  ) {
    return "retry";
  }
  return PREPARE_RESOLVER_ERROR_CODES.includes(code as PrepareResolverErrorCode) ? "back" : null;
}

export type AgentRefusalCode =
  | "iep_goal_not_found_or_inactive"
  | "iep_goal_removed_by_amendment"
  | "no_iep_version_in_force"
  | "profile_temporarily_unavailable"
  | "profile_authority_withdrawn";

export interface AgentRefusalState {
  code: AgentRefusalCode;
  retryable: boolean;
  source: "open" | "observation";
}

const AGENT_REFUSAL_CODES: ReadonlySet<string> = new Set<AgentRefusalCode>([
  "iep_goal_not_found_or_inactive",
  "iep_goal_removed_by_amendment",
  "no_iep_version_in_force",
  "profile_temporarily_unavailable",
  "profile_authority_withdrawn",
]);

export function classifyAgentRefusal(
  error: { code?: string; details?: unknown } | undefined,
  source: "open" | "observation",
): AgentRefusalState | null {
  if (!error) return null;
  const details = error.details as Record<string, unknown> | undefined;
  const nestedError = details?.error && typeof details.error === "object"
    ? (details.error as Record<string, unknown>)
    : undefined;
  const candidates = [
    details?.reason,
    nestedError?.reason,
    details?.code,
    nestedError?.code,
    typeof details?.error === "string" ? details.error : undefined,
    error.code,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && AGENT_REFUSAL_CODES.has(candidate)) {
      const code = candidate as AgentRefusalCode;
      return {
        code,
        retryable: code === "profile_temporarily_unavailable",
        source,
      };
    }
  }
  return null;
}

function readResumeUnavailable(value: unknown): ResumeUnavailable | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as { requestedSessionId?: unknown; reason?: unknown };
  if (
    typeof raw.requestedSessionId !== "string" ||
    typeof raw.reason !== "string" ||
    !RESUME_UNAVAILABLE_REASONS.includes(raw.reason as ResumeUnavailableReason)
  ) return null;
  return {
    requestedSessionId: raw.requestedSessionId,
    reason: raw.reason as ResumeUnavailableReason,
    recovery: { action: "start_fresh" },
  };
}

/**
 * The language the lesson is actually served in, straight from prepare
 * (learning-svc `languageState`). Absent = the server said nothing, so the
 * shell says nothing: content language is never inferred client-side.
 */
export interface LessonLanguageState {
  requestedLocale: string;
  servedLocale: string;
  fallbackApplied: boolean;
}

function readLanguageState(payload: Record<string, unknown>): LessonLanguageState | null {
  const raw = payload.languageState;
  if (!raw || typeof raw !== "object") return null;
  const ls = raw as Record<string, unknown>;
  if (typeof ls.requestedLocale !== "string" || typeof ls.servedLocale !== "string") return null;
  return {
    requestedLocale: ls.requestedLocale,
    servedLocale: ls.servedLocale,
    fallbackApplied: ls.fallbackApplied === true,
  };
}

/**
 * Client presentation state for the pre-lesson explainer (ADR 0017).
 * The SERVER owns the durable ledger (descriptor.playback); this is only
 * how the ready stage presents it right now:
 *  - "hidden": no descriptor, or a resumed session (never re-offered);
 *  - "offer": the poster card with Watch / Skip;
 *  - "playing": the storyboard player is on stage;
 *  - "completed": the settled final frame ("You're ready…") this visit;
 *  - "settled": the quiet one-line reopen state (skipped earlier, or
 *    completed on another device/session, no guilt styling, ever).
 */
export type ExplainerViewState = "hidden" | "offer" | "playing" | "completed" | "settled";

export type SupportsReconcileNotice = "authority_withdrawn" | "temporarily_unavailable" | "failed";

/** Reconcile outcome → learner notice (handoff §7): a refusal never drops the plan in force. */
export function reconcileNotice(res: Result<SupportReconcileResponse>): SupportsReconcileNotice | null {
  if (res.status === "success") {
    const st = res.data?.profileStatus;
    return st === "authority_withdrawn" ? "authority_withdrawn" : st === "temporarily_unavailable" ? "temporarily_unavailable" : null;
  }
  const code = typedServiceRefusalCode(res.status === "error" ? res.error?.details : undefined);
  if (code === "profile_authority_withdrawn") return "authority_withdrawn";
  if (code === "profile_temporarily_unavailable") return "temporarily_unavailable";
  return "failed";
}

export interface LessonSessionView {
  stagePresentation?: LearnerStagePresentation;
  learnerStageCapabilities?: LearnerStageCapabilities | null;
  adoptStageAdaptation?: (result: import("@/lib/api/lesson-shell").AdaptLessonResponse, problemId: string) => boolean;
  representations: RepresentationState;
  status: LessonShellStatus;
  systemState: PrepareLessonResponse["status"] | null;
  /**
   * Onboarding decision 5: set when prepare served this lesson with
   * placement DEFERRED (`placement_deferred`): the assessment bank cannot
   * measure the learner's grade yet, so the lesson runs at the grade's entry
   * level and claims no measured level. Null for every other serve.
   */
  placementDeferral: PrepareLessonResponse["placementDeferral"] | null;
  /** teaching-runtime/v1 refusal after opting into resume_unavailable. */
  resumeUnavailable: ResumeUnavailable | null;
  /** Fresh-prepare fallback when the server does not return the refusal. */
  resumeOutcome: PrepareLessonResponse["resumeOutcome"] | null;
  stateContext: Record<string, string | number | null> | null;
  /** The server-decided support plan for this session; null when none was sent. */
  supports: LessonSupportsWire | null;
  /** Report a support delivery fact (presented/used/unavailable/restored). Never authority. */
  reportSupport: (supportKey: SupportKey, state: "presented" | "used" | "unavailable" | "restored", cause?: SupportUnavailableCause) => void;
  /**
   * teaching-runtime/v1: the server's teaching picture, demonstration cursor
   * and help history for this session (prepare / resume), kept current by
   * `teachingEvent`. Null when the server sent none (older server, or a lesson
   * with no picture choice and nothing recorded yet).
   */
  teaching: TeachingWire | null;
  /**
   * teaching-runtime/v1: record one teaching event (cursor, picture choice,
   * help history, speak reveal). Validated against the shared contract,
   * applied locally at once, and sent through the durable event outbox.
   * Unscored. An invalid payload is dropped (and warned in development).
   */
  teachingEvent: (eventType: TeachingShellEventType, stepId: string | null, payload?: Record<string, unknown>) => void;
  /** Safe-boundary reconcile after a profile change; adopts the server's new plan, keeps work. */
  reconcileSupports: () => Promise<void>;
  /** Why the last reconcile could not adopt a new plan; the plan in force and saved work stay. */
  supportsNotice: SupportsReconcileNotice | null;
  /** D05 §16 progress rows + 409 entry error for the banner. */
  entryProgress: {
    warmup: { skill: string; state: "not_started" | "in_progress" | "done" } | null;
    assignment: { answered: number; total: number } | null;
  } | null;
  entryError: { code: string; currentVersion?: number } | null;
  tutor: TutorShellIdentity | null;
  lesson: Lesson | null;
  /** Persisted serve provenance when the prepare payload carries it (else null, never invented). */
  contentProvenance: ContentProvenance | null;
  renderProfile: RenderProfile | null;
  sessionId: string | null;
  stepIndex: number;
  step: Step | null;
  /** Roadmap stage index 0–5 for the current step. */
  stageIndex: number;
  phase: StepPhase;
  feedback: string | null;
  /**
   * The server-authorized answer reveal for the solve-together state, or
   * null. The wire lesson carries no answer keys (A06); this verdict payload
   * is the ONLY way a renderer learns the right answer, and the server
   * attaches it to a `support` verdict alone. Cleared on advance.
   */
  reveal: AnswerReveal | null;
  /** Hints revealed for the current step, in order. */
  revealedHints: string[];
  anotherWayText: string | null;
  supportPending: "hint" | "another_way" | null;
  supportNotice: {
    control: "hint" | "another_way";
    kind: "none_available" | "failed" | "offline";
  } | null;
  /** Encouragement from the stuck ladder once hints are exhausted. */
  encouragement: string | null;
  /** Show-me rung text (the answer modelled; the learner still taps it). */
  showMeText: string | null;
  /**
   * FX09: the server credited this correct answer as guided practice
   * (`practice: "guided"`, e.g. after show-me), so the card says it was
   * worked together, never "on your own". Cleared on advance.
   */
  workedTogether: boolean;
  stars: number;
  masteryStart: number;
  masteryEst: number;
  breaks: number;
  hintsUsedTotal: number;
  onBreak: boolean;
  /** Undefined until a break transition settles (legacy saved line). */
  breakSync: BreakSync | undefined;
  saveForReturn: SaveForReturn | null;
  chatOpen: boolean;
  /** True right after an answer verdict while the Next button waits. */
  awaitingNext: boolean;
  /** Free-plan weekly pool snapshot. */
  usage: { remainingSeconds: number | null; weeklyLimitSeconds?: number | null; resetsAt?: string | null; exhausted: boolean } | null;
  /** F1: the served content version (null = server sent none). */
  contentVersion: string | null;
  /** F1: live serving status — quarantined → saved-work notice. */
  contentStatus: PrepareLessonResponse["contentStatus"] | null;
  /** task-support@v1: the plan version task answers/supports/drafts bind to (null = server sent none). */
  planVersion: number | null;
  /** task-support@v1 resume state: server drafts + served supports per step. */
  taskSupport: TaskSupportResumeState | null;
  /** C19 stale-work refusal returned the current saved step revision. */
  homeworkRefusalCurrent: { workStepId: string; revision: number | null } | null;
  resume: { sessionId: string; stepIndex: number; lessonTitle: string; savedAt: string } | null;
  lessonGenerationPausedResume: { sessionId: string; stepIndex: number; lessonTitle: string; savedAt?: string } | null;
  /**
   * The server's own account of a lesson it would not serve
   * (`lesson_gate_failed` / `lesson_generation_unavailable`): whether asking
   * again can help, and which other subjects are ready. Null for every other
   * failure and while a lesson is on stage.
   */
  prepareRefusal: PrepareRefusalState | null;
  summary: SessionSummary | null;
  /** BX04 rewards echoed by the complete response; null when the echo failed. */
  rewards: LessonRewards | null;
  completionResult: CompleteLessonShellResult | null;
  /** D03: durable lifecycle sync state, separate from lesson completion. */
  engagement: LessonEngagementLifecycle;
  /** breakReminders flag: nudge after this many steps without a break. */
  breakNudge: boolean;
  /**
   * navigator.onLine mirror (design §3: offline is NOT a gate). False renders
   * the offline banner; nothing else is gated on it, the saved lesson keeps
   * playing while telemetry queues durably and flushes on reconnect.
   */
  online: boolean;
  /**
   * RT D1 sync chip: the HONEST outbox state. "synced" only when online
   * with an empty durable outbox; queued work while online is "syncing";
   * offline is "offline". Never blocks the learner, never fakes "synced".
   */
  syncState: SyncState;
  /**
   * D01 §1 / C04: the sync state of the learner's CURRENT answer attempt,
   * keyed by its stable attempt key — `pending` (on the wire, renders
   * nothing), `awaiting` (sent offline, no verdict; resent on reconnect),
   * `failed` (sent online, response lost; `retryAnswer` resends the SAME
   * key) or `committed` (the server's receipt landed; `credited` only from
   * the server's own verdict fields). Null when no attempt is in play or
   * the runtime returned no receipt (then nothing is claimed).
   */
  attemptSync: AttemptSyncState | null;
  /**
   * P04: the lesson COMPLETION's sync state while it is not yet server-
   * confirmed (saving / retrying / queued / refused — see ./completionSync),
   * or null. The machine retries a retryable completion by itself; the
   * celebration renders only from the summary the server returned.
   */
  completionSync: CompletionSyncState | null;
  /**
   * True while the armed Next FINISHES the lesson (the server's last verdict
   * said `completed`). Derived from that verdict alone — never from the
   * lesson length or any answer key.
   */
  finishArmed: boolean;
  /** The durable event outbox depth behind `syncState` (operator diagnostics). */
  pendingSyncCount: number;
  /**
   * D01 §1: the verdict the server returned for the CURRENT step's last
   * landed attempt, keyed by that attempt's key — so a scene renderer that
   * gave up on its own submission (offline / lost response) can render the
   * verdict a HOST resend (`retryAnswer`, the reconnect) landed for the same
   * snapshot. Cleared on advance and re-prepare. Never a claim by itself: the
   * sync card reads `attemptSync`, not this.
   *
   * Fix 8: `restored: true` when the verdict landed for an attempt the hook
   * rebuilt from the device record after a tab restore / app restart and
   * resent ITSELF (the fix-7 mark carried through) — no renderer of this
   * instance ever held that snapshot, so the Stage applies such a verdict
   * to its fresh board instead of waiting for a snapshot it will never hold.
   * Absent on every verdict of a live send.
   */
  lastAnswer: { submittedAt?: number; attemptKey: string; verdict: AnswerResponse; restored?: boolean } | null;
  /**
   * The agent open response's typed brain-profile state (tutor-svc F06a),
   * or null while unknown (no agent advertised, open unanswered, or an
   * older server without the field). Anything non-usable means the agent
   * runs deterministic/bounded — surfaces must not imply personalization,
   * and profile chips render only from "usable". Adult-facing detail;
   * the learner shell stays calm about it.
   */
  agentProfileState: AgentProfileState | null;
  /**
   * The approved brain-profile revision behind a "usable" agentProfileState,
   * or null. The "Personalized · profile vN" chip renders ONLY when both
   * hold — a persona/profile template version never substitutes for it.
   */
  agentProfileRevision: number | null;
  /**
   * Server-persisted curriculum grounding for this serve (grounded /
   * general / unavailable with the server's own reason), or null when the
   * prepare payload said nothing about curriculum. Adult surfaces render
   * the reason; the learner shell never shows provenance codes.
   */
  curriculumContext: CurriculumContext | null;
  /**
   * @deprecated Read `errorCode` and render it through the surface's own
   * message catalog. This stays only so the native stage keeps compiling
   * while it moves over; it is always null now, because the strings it used
   * to carry were untranslated English and, half the time, raw transport
   * text no learner should read.
   */
  error: string | null;
  /** The learner-visible failure to report right now, or null. */
  errorCode: LessonSessionErrorCode | null;
  /**
   * How the learner answers this session (D1). Null = they have not chosen,
   * and each step keeps offering exactly what it already offered.
   */
  responseMethod: ResponseMethod | null;
  /**
   * False when the last method choice was not acknowledged by the server.
   */
  responseMethodSaved: boolean;
  /**
   * The language state the server reported for this serve, or null when it
   * reported none. `fallbackApplied` is the ONLY honest basis for telling a
   * learner their lesson is not in the language they asked for.
   */
  languageState: LessonLanguageState | null;
  /** The serve's declared target language; absent means keep the device default. */
  targetLanguage: string | null;
  /** Pre-lesson explainer descriptor (ADR 0017). Null = feature off. */
  explainer: LessonExplainerDescriptor | null;
  /** Presentation state for the ready-stage explainer surfaces. */
  explainerView: ExplainerViewState;
  /** WS8 E: the server's learner-safe goal + warm-up chip. Null = no plan. */
  lessonGoal: LessonGoal | null;
  /**
   * Agentic coach utterance (Phase 9): the latest accepted `say` action from
   * the server-advertised agent session, or null. Null whenever the server
   * did not advertise agentic availability, components render it through
   * the coach bubble alongside the deterministic lines; it never replaces a
   * verdict, hint, or feedback string. Cleared on advance.
   */
  agentSay: string | null;
  /**
   * The most recent agent action that REALLY applied (applied:true or
   * "partial"), the single honest source for the shell's AgentStatusLine
   * (design: AIVO Learner Shell spec §2, typed action states). Never set
   * for refused/deterministic turns, so the shell can never announce an
   * action that did not happen.
   */
  agentStatus: { kind: AgentStatusActionKind; appliedAt: number } | null;
  /** Agent-driven break offer awaiting the learner's confirmation
   *  (BreakOfferDialog). The break itself starts only on accept. */
  agentBreakOffer: boolean;
  /** Agent-driven early wrap-up awaiting the learner's confirmation
   *  (EndEarlyDialog). The exit flow runs only on confirm. */
  agentEndEarlyOffer: boolean;
  /**
   * Agent-presented work surface (accepted `present_surface`) currently on
   * stage, or null. Set ONLY after the applier's consent + renderability
   * guards passed, the shell renders it through DomainSurfaceSlot (the
   * SAME TutorSurfaceRenderer path the stage uses) in place of the step
   * area only; the support bar stays. Cleared on dismiss ("back to my
   * step"), on advance and on re-prepare, a stale surface never chases
   * the learner forward.
   */
  agentSurface: { surfaceType: string; spec: Record<string, unknown>; binding?: LessonRef } | null;
  /** Learner-safe typed refusal from openAgentSession / sendAgentObservation
   *  (IEP plan update, authority withdrawal, or temporary profile outage). */
  agentRefusal?: AgentRefusalState | null;
}

export function clientTimingForStep(
  startedAt: number | null,
  now = Date.now(),
): { clientMs?: number } {
  if (startedAt === null) return {};
  return { clientMs: Math.min(3_600_000, Math.max(0, Math.round(now - startedAt))) };
}

export interface LessonSessionActions {
  pendingAttemptCommandId: (response: Record<string, unknown>, fields?: Pick<AnswerRequest, "work" | "studio">) => Promise<string | null>;
  requestRepresentation: (kind: RepresentationKind) => Promise<void>;
  retryRepresentation: () => Promise<void>;
  dismissRepresentation: () => void;
  dismissAgentRefusal?: () => void;
  start: (opts?: { resumeSessionId?: string; startFresh?: boolean }) => void;
  answer: (
    response: Record<string, unknown>,
    /**
     * The shared wire enum, never a hand-narrowed copy of it: the alternative
     * access modes (aac, switch, partner, look) are exactly as valid as tap,
     * and a local literal union here is what used to refuse them.
     */
    inputMode: AnswerRequest["inputMode"],
    opts?: { hintsUsed?: number; domainResponse?: { schema: string; value: unknown }; taskBinding?: TaskBinding; commandId?: string; commandPins?: AnswerRequest["pins"]; speech?: { attemptId: string; digest: string }; work?: NonNullable<AnswerRequest["work"]>; studio?: NonNullable<AnswerRequest["studio"]> },
  ) => Promise<AnswerResponse | AnswerNotSent | null>;
  /**
   * Request a response method; it becomes current only after acknowledgement.
   */
  setResponseMethod: (method: ResponseMethod) => Promise<void>;
  next: () => void;
  /**
   * "I'm stuck": the SERVER's next support rung for the current step
   * (`hint_requested` → nextStuckSupport on the STORED step), which also
   * records the hint level the credit rule runs on. Resolves with the rung
   * so scene renderers (Stage, band interfaces, code grid, pads) can speak
   * it — the wire scene carries no nudge/another copy (C03). Null when
   * nothing was served (offline, no session, or no authored rung).
   */
  /** task-support@v1: ask the SERVER for one declared support (it classifies and records it). */
  requestTaskSupport: (input: { stepId: string; supportId: string; binding: TaskBinding }) => Promise<TaskSupportOutcome>;
  /** task-support@v1: save partial work (never scored) with optimistic concurrency. */
  saveTaskDraft: (input: Omit<TaskDraftRequest, "stage"> & { stage?: TaskDraftRequest["stage"] }) => Promise<TaskDraftOutcome>;
  stuck: () => Promise<StuckSupport | null>;
  /**
   * "Another way": the SERVER's alternate representation for the current
   * step (`another_way_requested`, LIVE), charged as one support rung. The
   * wire step only says whether one exists (`hasAnotherWay`).
   */
  anotherWay: () => Promise<StuckSupport | null>;
  readAloud: (text: string, opts?: ReadAloudOptions) => void;
  recordReadAloud: (scope: NonNullable<ReadAloudOptions["scope"]>) => void;
  startBreak: () => Promise<void>;
  endBreak: () => Promise<void>;
  exitAndSave: () => Promise<SaveForReturn>;
  // ---- Agent offer confirmations (design: AIVO Learner Shell spec §2).
  // The agent only OFFERS; these are the learner's explicit answers.
  /** Accept the agent's break offer, starts the EXISTING break flow. */
  acceptAgentBreak: () => void;
  /** Decline the break offer, honored: no re-offer on this step. */
  declineAgentBreak: () => void;
  /** Confirm the wrap-up. Clears the offer only; the CALLER must run the
   *  existing exit flow including navigation (LessonShellClient.handleExit)
   *  so the learner is never left on a stale stage. */
  confirmAgentEndEarly: () => void;
  /** Keep going, dismisses the wrap-up offer. */
  declineAgentEndEarly: () => void;
  /** "Back to my step": clears the agent-presented surface, the lesson
   *  step (still the same step, untouched) is back on stage. */
  dismissAgentSurface: () => void;
  openChat: (open: boolean) => void;
  reportDiscoveryFailure: (error: { code?: string; details?: unknown } | null | undefined) => boolean;
  logChat: (message: string) => void;
  voiceFallback: () => void;
  stageEvent: (type: string, payload: Record<string, string | number | boolean>) => void;
  retryCompletion: () => void;
  /**
   * P04: the learner leaves a finished lesson the server has not confirmed
   * (retrying / queued / deferred). The machine stops resending and the
   * durable intent is SET ASIDE, not dropped: the queue keeps replaying it
   * in the background and the server's unclaimed-completion sweeper
   * finishes the claim otherwise — but a return to this tutor prepares a
   * new lesson instead of bringing this one back. The surface navigates.
   */
  setAsideCompletion: () => void;
  /**
   * D01 §1: resend the attempt whose response was lost (`attemptSync`
   * `failed` / `awaiting`) with the SAME response and therefore the SAME
   * attempt key — the server replays the committed verdict + receipt or
   * commits the one that never landed; never a second attempt. Resolves
   * like `answer`; `AnswerNotSent` when there is nothing to resend.
   */
  retryAnswer: () => Promise<AnswerResponse | AnswerNotSent | null>;
  /**
   * D01 §1: the learner abandoned the unverified work (a scene's "Change my
   * answer"): forget the sync state and the arguments a retry would resend,
   * so neither "Try again" nor the reconnect resends a snapshot the learner
   * walked away from. The C04 pending key stays on the device — the SAME
   * work sent again still reuses it; different work mints a new one.
   * Fix 4: while that attempt's resend is still on the wire (`pending`),
   * the discard is remembered for it — a failed send then clears the state
   * (nothing to resend), a landed verdict stays committed.
   */
  discardAttempt: () => void;
  dismissBreakNudge: () => void;
  // ---- Explainer actions (ADR 0017). One shared transition semantic for
  // web and mobile; nothing here can touch steps, scoring or mastery.
  /** Explicit learner action: start playback ("Watch preview" / reopen). */
  beginExplainer: () => void;
  /** The final scene settled (≥95%), persist completion, show "You're ready". */
  completeExplainer: (stats: { watchedPct: number; speedUsed: number; captionsOn: boolean }) => void;
  /**
   * Skip, a neutral, first-class path. Persisted; never blocks the lesson.
   * `positionBucket` is the player's real playhead (5 s buckets) so the
   * server ledger records how far an honest "watched, then skipped" got.
   */
  skipExplainer: (fromState: "offer" | "playing" | "paused", positionBucket?: number) => void;
  /** Watch again after completion/skip (never re-blocks anything). */
  replayExplainer: (kind: "full" | "10s" | "in_lesson") => void;
  /** Leave the player without a settled outcome (back to the offer card). */
  closeExplainer: () => void;
  /** Engagement telemetry passthrough (caption toggle, speed, transcript…). */
  logExplainerEvent: (eventType: string, payload: Record<string, unknown>) => void;
}

const LESSON_STAGE_ORDER = ["ready", "learn", "guided", "practice", "show", "reflect"] as const;

/**
 * Apply the server's adaptive continuation to the client lesson copy.
 * Server semantics (learning-svc and the in-process store are identical):
 * `replacementSteps` is the FULL new remainder after the just-answered step,
 * the durable session becomes `[0..stepIndex] + replacementSteps`. The client
 * must mirror that exactly; dropping or duplicating any step desyncs the
 * cursor from the durable session and every later answer 409s out of order.
 */
export function applyReplacementSteps(lesson: Lesson, stepIndex: number, replacementSteps: Step[]): Lesson {
  return {
    ...lesson,
    steps: [...lesson.steps.slice(0, stepIndex + 1), ...replacementSteps],
  };
}

/** C04: an agent observation awaiting (re)delivery. */
interface DeferredObservation {
  binding?: LessonRef;
  agent: { sessionRoute: string; agentSessionId: string };
  observation: AgentObservationInput;
  /** The shell step index the observation was sent for (applier guard). */
  stepIndex: number;
  attempts: number;
  /** Earliest re-delivery (ms epoch) when the server asked us to back off
   *  (429 / 503 with a retry hint); absent = due at the next flush. */
  notBefore?: number;
}
/** Deferred observations kept per hook (oldest evicted beyond this). */
const DEFERRED_OBSERVATION_MAX = 16;
/** Transient-failure retries per observation before it is dropped (poison guard). */
const DEFERRED_OBSERVATION_MAX_ATTEMPTS = 5;
/** Longest back-off a server retry hint can impose on a deferred observation. */
const DEFERRED_OBSERVATION_MAX_BACKOFF_MS = 5 * 60 * 1000;
function deferredObservationKey(entry: DeferredObservation): string {
  const r = entry.observation.receipt;
  return `${entry.agent.agentSessionId}:${r.lessonSessionId}:${r.stepId}:${r.receiptId ?? r.clientEventId}`;
}

/**
 * C04 (fix 1): how a FAILED observation delivery is disposed of. The
 * transport (lib/api/lesson-shell `jsonCall`) reports a thrown fetch as
 * `NETWORK`, a BFF that could not reach the service as
 * `SERVICE_UNREACHABLE`, and every HTTP failure as `SVC_<status>`. A dead
 * socket, a gateway 502/503/504, the tutor service restarting or failing
 * its own write (5xx) and a 429 are all TRANSIENT: the observation carries
 * a receipt the server dedupes its decision on and the applier is once per
 * decisionId, so re-delivery is safe and dropping it loses the agent
 * observation. A definitive refusal (403, 404, 422 unverified_observation,
 * any other 4xx, a mis-configured BFF) is dropped — the server said no and
 * would say no again. `retryAfterMs` is honoured when a body carries one.
 */
export function observationFailureDisposition(
  error: { code?: string; details?: unknown } | undefined,
): { transient: boolean; retryAfterMs: number | null } {
  const code = error?.code ?? "";
  const status = code.startsWith("SVC_") ? Number(code.slice(4)) : NaN;
  const transient = code === "NETWORK" || code === "SERVICE_UNREACHABLE" || status === 429 || (status >= 500 && status <= 599);
  if (!transient) return { transient: false, retryAfterMs: null };
  const details = (error?.details ?? null) as { retryAfterMs?: unknown; error?: { retryAfterMs?: unknown } | unknown } | null;
  const hinted =
    typeof details?.retryAfterMs === "number"
      ? details.retryAfterMs
      : typeof (details?.error as { retryAfterMs?: unknown } | undefined)?.retryAfterMs === "number"
        ? ((details!.error as { retryAfterMs: number }).retryAfterMs)
        : null;
  const retryAfterMs =
    hinted !== null && Number.isFinite(hinted) && hinted > 0 ? Math.min(DEFERRED_OBSERVATION_MAX_BACKOFF_MS, Math.floor(hinted)) : null;
  return { transient: true, retryAfterMs };
}

/** The server refused this attempt key for good: it already names a
 *  DIFFERENT committed attempt (409 idempotency_key_reused) or its receipt
 *  slot is pre-empted (409 attempt_key_collision). Either way no retry of
 *  that key can ever land, so the next submission mints a fresh one. */
function isAttemptKeyReused(error: { code?: string; message?: string; details?: unknown } | undefined): boolean {
  if (!error) return false;
  const spent = (v: unknown) => v === ANSWER_KEY_REUSED || v === ANSWER_KEY_COLLISION;
  if (spent(error.code) || spent(error.message)) return true;
  const details = error.details as { error?: unknown } | undefined;
  return spent(details?.error);
}

// ---- C04 (fix 1 + fix 3): the pending attempt survives a client restart ---
// The attempt key must outlive the hook instance: after a lost `incorrect`
// response and an app restart, resume lands on the same step and the
// learner resubmits the same work — that is STILL attempt #1, so the same
// key must go out (the server replays the committed verdict, never scores
// a second attempt). The record lives in a `PendingAttemptStore`
// (./pendingAttemptStore): the web default is one small per-session record
// in localStorage; a runtime without localStorage (the mobile super-app,
// which consumes this same module) injects its own adapter through
// `options.pendingAttemptStore` (SecureStore-backed on device). Absent /
// blocked storage degrades to the in-memory key, never throws. Cleared the
// moment a verdict lands.
/**
 * D01 §1 (fix 6): the exact send a remembered device record describes —
 * the response parsed back out of the canonical scoped input the key is
 * bound to (C04), the input mode validated against the wire schema, and the
 * hints used — or null when the record predates the metadata or is
 * malformed (then the key is left to C04's rebind on the learner's own
 * resubmission, as before). Nothing is invented: a record that cannot say
 * how the learner answered is not resent on their behalf.
 */
function pendingAttemptAnswerArgs(
  record: PendingAttempt,
): { response: Record<string, unknown>; inputMode: AnswerRequest["inputMode"]; opts?: { hintsUsed?: number; speech?: { attemptId: string; digest: string }; work?: NonNullable<AnswerRequest["work"]>; studio?: NonNullable<AnswerRequest["studio"]> } } | null {
  if (typeof record.inputMode !== "string") return null;
  const mode = answerRequestSchema.shape.inputMode.safeParse(record.inputMode);
  if (!mode.success) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(record.input);
  } catch {
    return null;
  }
  const parsedInput = parsed && typeof parsed === "object" ? parsed as { response?: unknown; work?: unknown; studio?: unknown } : {};
  const response = parsedInput.response;
  if (!response || typeof response !== "object" || Array.isArray(response)) return null;
  const parsedWork = answerRequestSchema.shape.work.safeParse(record.work ?? parsedInput.work);
  const parsedStudio = answerRequestSchema.shape.studio.safeParse(record.studio ?? parsedInput.studio);
  const work = parsedWork.success ? parsedWork.data : undefined;
  const studio = parsedStudio.success ? parsedStudio.data : undefined;
  return {
    response: response as Record<string, unknown>,
    inputMode: mode.data,
    ...(record.hintsUsed !== undefined || record.speech || work || studio ? { opts: {
      ...(record.hintsUsed !== undefined ? { hintsUsed: record.hintsUsed } : {}),
      ...(record.speech ? { speech: record.speech } : {}),
      ...(work ? { work } : {}),
      ...(studio ? { studio } : {}),
    } } : {}),
  };
}

function canonicalAttemptInput(input: {
  stepId: string;
  response: Record<string, unknown>;
  work?: NonNullable<AnswerRequest["work"]>;
  studio?: NonNullable<AnswerRequest["studio"]>;
}): string {
  if (!input.work && !input.studio) return canonicalAnswerInput(input);
  return stableStringify({
    stepId: input.stepId,
    response: input.response ?? null,
    ...(input.work ? { work: input.work } : {}),
    ...(input.studio ? { studio: input.studio } : {}),
  });
}

function eid(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `evt-${Date.now()}-${Math.floor(performance.now() * 1000) % 100000}`;
  }
}

// ---------------------------------------------------------------------------
// Agentic tutor session (Phase 9), pure helpers, unit-tested beside the hook
// ---------------------------------------------------------------------------

/**
 * The agent contract observes only guided/check beats (tutor-svc
 * parseObservation). A shell step maps as: `isCheck` → "check",
 * kind "guided" → "guided"; every other step kind is NOT observed, those
 * beats stay purely deterministic by construction.
 */
export function agentBeatKindFor(step: Step): "guided" | "check" | null {
  if (step.isCheck) return "check";
  if (step.kind === "guided") return "guided";
  return null;
}

/**
 * Build one typed agent observation from REAL shell state, every field is
 * something the lesson already tracked; nothing is invented for the model.
 * The verdict itself is never asserted here: the observation carries the
 * durable-verdict RECEIPT and the server derives correctness, attempts,
 * hints and the miss streak from the row the answer route wrote (A06).
 * Returns null for non-observable beats or an out-of-range cursor (the
 * server would reject those; better to skip honestly than to clamp).
 */
export function buildAgentObservation(args: {
  step: Step;
  stepIndex: number;
  totalSteps: number;
  response: Record<string, unknown>;
  receipt: AgentObservationReceipt;
  secondsOnBeat: number;
}): AgentObservationInput | null {
  const beatKind = agentBeatKindFor(args.step);
  if (!beatKind) return null;
  if (!Number.isInteger(args.stepIndex) || args.stepIndex < 0) return null;
  if (!Number.isInteger(args.totalSteps) || args.stepIndex >= args.totalSteps) return null;
  const r = args.response;
  const learnerResponse =
    typeof r.text === "string"
      ? r.text
      : typeof r.transcript === "string"
        ? r.transcript
        : JSON.stringify(r);
  const nonNeg = (n: number) => (Number.isFinite(n) && n >= 0 ? n : 0);
  return {
    beatIndex: args.stepIndex,
    totalBeats: args.totalSteps,
    beatKind,
    prompt: args.step.prompt,
    learnerResponse,
    secondsOnBeat: nonNeg(args.secondsOnBeat),
    receipt: args.receipt,
  };
}

/**
 * The honest per-action application record, the acknowledgment channel the
 * agent integration reports through today (GAP TAP-12). `applied: true`
 * means a REAL shell mechanic ran; `"partial"` means the intent was surfaced
 * through a lesser existing mechanic (the note says which); `false` +
 * `reason` means the deterministic machine kept authority or there was
 * nothing to apply. The observation wire contract (tutor-svc
 * parseObservation) carries no acknowledgment field today, so this record
 * stays client-side: it is returned to the observation caller and kept on
 * the hook's last-application ref. If the contract ever grows an ack field,
 * attach THIS record to the next observation, never an invented one.
 */
export interface AgentActionApplication {
  applied: boolean | "partial";
  /** Why the action was not (fully) applied. "guard_verdict" = the
   *  deterministic verdict did not authorize the effect (machine authority);
   *  "learner_declined" = the learner already said no to this offer on the
   *  current step, and their choice is honored without re-offering;
   *  switch_modality carries the structural engine's own typed refusal
   *  (no_step / unknown_modality / already_presented / no_variant) through
   *  unchanged; "consent_required" = the surface would capture (mic/camera/
   *  upload) and no capture consent is recorded, refused BEFORE mounting,
   *  never mount-then-block; "surface_unrenderable" = the shell's surface
   *  renderer has no direct renderer for that type (partial: the current
   *  step keeps running, that IS the alternate). */
  reason?:
    | "guard_verdict"
    | "server_plan_only"
    | "deterministic_turn"
    | "empty_text"
    | "no_reteach_text"
    | "learner_declined"
    | "shell_unavailable"
    | "consent_required"
    | "surface_unrenderable"
    | SwitchModalityRefusal;
  /** Honest qualifier: what actually happened (esp. for "partial"). */
  note?: string;
}

/** Shell state snapshot the agent applier judges against (all REAL state). */
export interface AgentShellSnapshot {
  /** The step currently on stage (null before prepare / after completion). */
  step: Step | null;
  /** The in-memory lesson copy (the same one replacementSteps splice into)
   *  and the cursor of the step on stage, the structural engine's inputs
   *  for switch_modality (applySwitchModality reads lesson.steps[stepIndex]). */
  lesson: Lesson | null;
  stepIndex: number;
  /** Render flags in force, a modality a flag already serves is refused
   *  as no_variant by the engine, never re-presented as "new". */
  renderProfile: RenderProfile | null;
  /** True only when a REAL capture consent is recorded for this learner
   *  (the same org-flag ∧ consent signal SpeakPanel's mic switch uses).
   *  Capture-type surfaces (mic/camera/upload) are refused without it,
   *  checked BEFORE mounting, never mount-then-block. */
  captureConsent: boolean;
  /**
   * The deterministic verdict for the step currently on stage, or null when
   * no answer has landed on it yet. Nulled the moment the learner advances,
   * so a late agent decision can never act on a step it was not about.
   * `engineAppliedReplacementSteps` records whether THAT verdict carried the
   * engine's own ADAPT/RETEACH continuation and the client applied it.
   */
  lastVerdict: {
    result: AnswerResponse["result"];
    engineAppliedReplacementSteps: boolean;
  } | null;
  /** True while the machine's advance authorization awaits the Next tap. */
  hasPendingAdvance: boolean;
  typedScaffoldApplied?: boolean;
  /** True when the learner already declined a break offer on the CURRENT
   *  step, a repeat agent offer is refused, never re-shown (design: AIVO
   *  Learner Shell spec §2, confirmed agent actions). */
  breakOfferDeclinedForStep: boolean;
}

/** Existing shell mechanics the applier may trigger, never new pedagogy.
 *  Nullable entries are null when the shell flow is not wired (the applier
 *  then refuses honestly instead of pretending the effect ran). */
export interface AgentShellEffects {
  say: (text: string) => void;
  revealScaffold: (text: string) => void;
  /** PRESENT the break offer (BreakOfferDialog), never starts the break
   *  directly; the break begins only on the learner's explicit accept. */
  offerBreak: (() => void) | null;
  /** PRESENT the wrap-up confirmation (EndEarlyDialog), never exits
   *  directly; the session ends only on the learner's explicit confirm. */
  offerEndEarly: (() => void) | null;
  /** The learner's existing Next transition (consumes the pending advance). */
  tapNext: (() => void) | null;
  /** Swap the CURRENT step's view for the engine's re-presented copy (same
   *  id/kind/choices/answer/scoring/hints, only `presentation` differs),
   *  the hook mirrors the replacementSteps mechanic on the in-memory lesson;
   *  nothing is persisted server-side. */
  applyStepPresentation: ((step: Step) => void) | null;
  /** Mount an agent-presented work surface (DomainSurfaceSlot) through the
   *  shell's EXISTING surface renderer path, only ever called AFTER the
   *  consent and renderability guards passed. */
  presentSurface: ((surface: { surfaceType: string; spec: Record<string, unknown> }) => void) | null;
}

// ---------------------------------------------------------------------------
// present_surface guards (pure, exported for tests)
// ---------------------------------------------------------------------------

/**
 * Does this surface type capture from the learner's device (mic / camera /
 * upload)? Derived from the type NAME because that is the only registry the
 * action carries, conservative on purpose: any capture-suggesting token
 * demands a recorded consent before the surface may mount (never
 * mount-then-block). "voice_response" is the one direct-render type this
 * matches today; unknown capture-ish types are refused for consent BEFORE
 * they would be refused as unrenderable, so a consent gap is never
 * misreported as a rendering gap.
 */
export function surfaceRequiresCaptureConsent(surfaceType: string): boolean {
  return /voice|mic|audio|speech|record|camera|photo|video|upload/i.test(surfaceType);
}

/**
 * Can the shell's EXISTING surface renderer genuinely render this surface?
 * Answered by the same beat adapter TutorSurfaceRenderer consumes
 * (normalizeStageBeats): a type outside its direct-render set, or a spec
 * its validation rejects, normalizes to the typed fallback (isFallback),
 * which for an agent-initiated surface means "do not mount": the current
 * step keeps running as the honest alternate. No parallel registry exists
 * here by construction, one adapter decides for both paths.
 */
export function isAgentSurfaceRenderable(surfaceType: string, spec: Record<string, unknown>): boolean {
  const [beat] = normalizeStageBeats([
    { id: "agent-surface-probe", surface: { ...spec, type: surfaceType } },
  ]);
  return Boolean(beat) && !beat.isFallback;
}

/**
 * Apply ONE accepted agent action through EXISTING shell mechanics only
 * (pure, unit-tested beside the hook; the hook wires real state/effects):
 *
 *   say             → agentSay (the coach-bubble channel; additive, never
 *                     replaces verdict/hint copy),
 *   insert_scaffold → the revealed-hints surface (HintPanel),
 *   offer_break     → confirm-first (design: AIVO Learner Shell spec §2):
 *                     the applier PRESENTS the offer (BreakOfferDialog via
 *                     fx.offerBreak) and reports applied:true for the offer
 *                     itself, honest, because offering IS the action; the
 *                     break starts only through the existing startBreak()
 *                     flow when the learner accepts. A decline is honored
 *                     for the rest of the step: repeat offers on the same
 *                     step refuse with "learner_declined".
 *   end_early       → confirm-first, same shape: the applier PRESENTS the
 *                     wrap-up confirmation (EndEarlyDialog via
 *                     fx.offerEndEarly) and reports applied:true for the
 *                     offer; the existing exit flow (exitAndSave + the
 *                     shell's navigation) runs only on the learner's
 *                     explicit confirm.
 *   advance         → applied ONLY when the deterministic verdict already
 *                     authorized this exact transition (pendingAdvance is set
 *                     solely by an advancing verdict, the server cursor has
 *                     already moved; the Next tap is presentation, not
 *                     pedagogy). The agent then auto-taps the SAME next()
 *                     flow the learner would. Any other state refuses with
 *                     "guard_verdict": the machine stays the authority.
 *   remediate       → honest mapping chosen from what the code actually
 *                     supports (GAP TAP-12):
 *                     (a) The deterministic engine's reteach/adaptation is
 *                         computed server-side inside the answer route
 *                         (planContinuation) and reaches the client ONLY as
 *                         `verdict.replacementSteps`, there is no separate
 *                         client-callable continuation endpoint. The engine
 *                         emits that continuation exactly on an advancing
 *                         miss (`result === "support"` on a failed check);
 *                         a plain "incorrect" (wrong #1 retry) never carries
 *                         it. So "last verdict was a miss" here means
 *                         incorrect OR support, "accepted" (gentle scoring)
 *                         deliberately never remediates, because gentle mode
 *                         does not judge wrongness.
 *                     (b) When that verdict DID carry replacementSteps, the
 *                         hook already spliced them into the lesson, the
 *                         exact structural reteach the agent is asking for
 *                         is live on this client through the engine's own
 *                         mechanic. That is a REAL application: applied:true
 *                         (the note records the engine delivered it).
 *                     (c) When it did not, no structural mechanic is
 *                         client-reachable, so the remediation degrades
 *                         honestly to the existing scaffold surface (the
 *                         action's `focus` text through the hint-reveal
 *                         path) and reports applied:"partial" with a note,
 *                         never a faked structural change, which would
 *                         desync the durable session cursor.
 *   switch_modality → the structural engine (@aivo/lesson-shell
 *                     applySwitchModality, design: AIVO Learner Shell spec
 *                     §2): candidates derive ONLY from what the authored
 *                     template already carries, and the accepted result is a
 *                     re-presented copy of the SAME step (only
 *                     `presentation` differs) swapped in through
 *                     fx.applyStepPresentation, the same in-memory-lesson
 *                     mechanic replacementSteps uses, never persisted. Any
 *                     engine refusal (no_step / unknown_modality /
 *                     already_presented / no_variant) is passed through as
 *                     applied:false with that exact reason, the status line
 *                     stays silent for refusals by construction. Auditory
 *                     re-presentation proceeds without a device-sound probe:
 *                     reliable muted detection does not exist in the shell,
 *                     and the read-aloud path stays learner-triggerable
 *                     either way, no fabricated headphone prompt.
 *   present_surface → guarded mount through the shell's EXISTING surface
 *                     renderer path: a capture-type surface (mic/camera/
 *                     upload, from the type name) with no recorded capture
 *                     consent refuses consent_required BEFORE anything
 *                     mounts; a type the renderer cannot directly render
 *                     acknowledges applied:"partial" with
 *                     surface_unrenderable and mounts NOTHING (the current
 *                     step keeps running, that is the honest alternate);
 *                     only a renderable, consent-clean surface applies, via
 *                     fx.presentSurface (DomainSurfaceSlot → the same
 *                     TutorSurfaceRenderer the stage uses).
 */
export function applyAgentActionThroughShell(
  decision: AgentTurnDecision,
  ctx: AgentShellSnapshot,
  fx: AgentShellEffects,
): AgentActionApplication {
  if (decision.kind !== "action" || !decision.action) {
    return { applied: false, reason: "deterministic_turn" };
  }
  const action = decision.action;
  switch (action.kind) {
    case "say": {
      const text = typeof action.text === "string" ? action.text.trim() : "";
      if (!text) return { applied: false, reason: "empty_text" };
      fx.say(text);
      return { applied: true };
    }
    case "insert_scaffold": {
      const scaffold = typeof action.scaffold === "string" ? action.scaffold.trim() : "";
      if (!scaffold) return { applied: false, reason: "empty_text" };
      fx.revealScaffold(scaffold);
      return { applied: true };
    }
    case "offer_break": {
      if (!fx.offerBreak) return { applied: false, reason: "shell_unavailable" };
      // The learner already said no on this step, honor it, never re-offer.
      if (ctx.breakOfferDeclinedForStep) return { applied: false, reason: "learner_declined" };
      fx.offerBreak();
      return {
        applied: true,
        note: "break offered for learner confirmation, the break starts only on their accept",
      };
    }
    case "end_early": {
      if (!fx.offerEndEarly) return { applied: false, reason: "shell_unavailable" };
      fx.offerEndEarly();
      return {
        applied: true,
        note: "wrap-up offered for learner confirmation, the session ends only on their confirm",
      };
    }
    case "advance": {
      // Advance-eligible means the deterministic verdict already authorized
      // it: pendingAdvance is set ONLY by an advancing verdict, and next()
      // simply consumes it. A wrong answer (or an already-consumed advance)
      // leaves nothing pending, so the agent is refused, the machine
      // remains the authority over step transitions.
      if (!ctx.hasPendingAdvance || !fx.tapNext) {
        return { applied: false, reason: "guard_verdict" };
      }
      fx.tapNext();
      // The action's optional encouragement rides the coach bubble AFTER the
      // advance (advanceTo clears agentSay; saying second lets it land on
      // the new step, matching what the encouragement is for).
      const encouragement =
        typeof action.encouragement === "string" ? action.encouragement.trim() : "";
      if (encouragement) fx.say(encouragement);
      return { applied: true };
    }
    case "remediate": {
      // Only guided/check beats are agent territory (same boundary as the
      // observation mapping), and only a verdict that recorded a miss,
      // incorrect (retry) or support (solve-together rescue), can justify
      // remediation. Anything else: the machine's verdict wins.
      const beatKind = ctx.step ? agentBeatKindFor(ctx.step) : null;
      const verdict = ctx.lastVerdict;
      const missed = verdict?.result === "incorrect" || verdict?.result === "support";
      if (!beatKind || !verdict || !missed) {
        return { applied: false, reason: "guard_verdict" };
      }
      if (ctx.typedScaffoldApplied) return { applied: true, note: "typed learner-stage scaffold already applied" };
      if (verdict.engineAppliedReplacementSteps) {
        // The engine's own ADAPT/RETEACH continuation came with this verdict
        // and the hook already applied it (applyReplacementSteps), the
        // structural reteach the agent wants is genuinely in effect, through
        // the engine's mechanic, so this is a real application.
        return { applied: true, note: "engine reteach continuation already applied from the verdict's replacementSteps" };
      }
      // No structural path is client-reachable for this verdict (an
      // incorrect retry never carries replacementSteps, and no continuation
      // endpoint exists client-side): degrade to the existing scaffold
      // surface with the action's own focus text, and say so.
      const focus = typeof action.focus === "string" ? action.focus.trim() : "";
      if (!focus) return { applied: false, reason: "no_reteach_text" };
      fx.revealScaffold(focus);
      return {
        applied: "partial",
        note: "no client-reachable structural reteach for this verdict; remediation focus surfaced through the existing scaffold (hint-reveal) path",
      };
    }
    case "switch_modality": {
      if (!ctx.lesson || !fx.applyStepPresentation) {
        return { applied: false, reason: "shell_unavailable" };
      }
      const modality = typeof action.modality === "string" ? action.modality : "";
      // The pure structural engine decides: an authored variant genuinely
      // exists (re-presented copy of the SAME step) or a typed refusal.
      const result = applySwitchModality(
        ctx.lesson,
        ctx.stepIndex,
        modality as StepModality,
        ctx.renderProfile,
      );
      if (!result.ok) return { applied: false, reason: result.reason };
      fx.applyStepPresentation(result.step);
      return { applied: true, note: `re-presented via ${result.means}` };
    }
    case "present_surface": {
      if (!fx.presentSurface) return { applied: false, reason: "shell_unavailable" };
      const surfaceType =
        typeof action.surface_type === "string" ? action.surface_type.trim() : "";
      const spec =
        action.spec && typeof action.spec === "object" && !Array.isArray(action.spec)
          ? (action.spec as Record<string, unknown>)
          : {};
      // Consent FIRST (never mount-then-block): capture-type surfaces need a
      // real recorded consent before anything renders.
      if (surfaceRequiresCaptureConsent(surfaceType) && !ctx.captureConsent) {
        return { applied: false, reason: "consent_required" };
      }
      if (!isAgentSurfaceRenderable(surfaceType, spec)) {
        // Partial, with NO mount: the step already on stage keeps running,
        // that IS the alternate. (The hook deliberately does not announce
        // this partial: nothing learner-visible happened.)
        return {
          applied: "partial",
          reason: "surface_unrenderable",
          note: "no direct renderer for this surface type; the current step continues as the alternate, nothing mounted",
        };
      }
      fx.presentSurface({ surfaceType, spec });
      return { applied: true };
    }
    default:
      return { applied: false, reason: "server_plan_only" };
  }
}

export function useLessonSession(options: {
  learnerId: string;
  tutorSlug: string;
  mode?: "lesson" | "homework";
  enabled?: boolean;
  /** `opts.lang` forces a voice locale (target-language words keep their own voice). */
  speak?: (text: string, opts?: { lang?: string }) => void;
  /** Learner stage v1: the stage audio owner performs automatic read-aloud, so this hook's auto effect stands down. */
  stageOwnsAudio?: () => boolean;
  /**
   * True only when a REAL capture consent is recorded for this learner,
   * the same org-flag ∧ consent signal the shell's mic switch
   * (realSpeechCapture) already carries. Gates agent-presented
   * capture-type surfaces (mic/camera/upload): absent consent refuses
   * BEFORE mounting. Default false, never assumed.
   */
  captureConsent?: boolean;
  presentationEnabled?: boolean;
  /** Playback surface for explainer engagement events (default "web"). */
  explainerSurface?: "web" | "phone" | "tablet" | "pad";
  /**
   * Syllabus-sync WS11: launch this parent-approved holiday-plan item
   * through the canonical shell. The SERVER validates the plan is ACTIVE
   * and belongs to the learner (404/409 surface as honest error states);
   * the item's objective becomes the lesson goal and completion auto-marks
   * the item durably before the celebration renders.
   */
  holidayPlanItemId?: string;
  /** D05 assigned / homework entry (§15) — forwarded to prepare; the server
   * validates cohort/status/version and binds the objective. */
  entrySource?: "teacher_assigned" | "homework_upload";
  assignmentId?: string;
  assignmentVersion?: number;
  intakeId?: string;
  /** FX04: intake-resolved graph skill, forwarded to prepare as objectiveGraphSkillId. */
  objectiveGraphSkillId?: string;
  /** FX04: open topic text, forwarded to prepare as openTopic.subjectText. */
  openTopic?: string;
  /**
   * A launcher deep link (`?resume=`): the FIRST prepare asks for exactly this
   * session. The server validates ownership/tutor/status; a refusal surfaces
   * as its own state, never as a silent resume of a different session.
   */
  resumeSessionId?: string;
  todayTarget?: TodayStageTarget | null;
  clientCapabilities?: Partial<ReturnType<typeof detectClientCapabilities>>;
  /**
   * Durable fallback for explainer events: when the live POST fails, the
   * event is handed here (mobile wires its offline outbox; web may too).
   * Absence means best-effort only, never fabricated success either way.
   */
  queueExplainerEvent?: (sessionId: string, body: ExplainerEventBody) => Promise<unknown>;
  /**
   * Durable FIFO transport for teaching events (cursor, picture choice,
   * assistance). Native has no localStorage, so it wires its SecureStore
   * outbox here and every event goes through it, keeping cursor order;
   * absent ⇒ live POST with the web localStorage outbox as fallback.
   */
  queueShellEvent?: (sessionId: string, body: ShellEventInput) => Promise<unknown>;
  /**
   * C04: where the pending attempt key is remembered across a client
   * restart, so a resubmission of the same work after a lost response is
   * STILL the same attempt (the server replays, never scores twice).
   * Default: window.localStorage. A runtime without localStorage (the
   * mobile super-app) injects its own adapter — see
   * createKeyValuePendingAttemptStore in ./pendingAttemptStore. A failing
   * store degrades to the in-memory key and never throws.
   */
  pendingAttemptStore?: PendingAttemptStore;
  /**
   * D01 §1 / C04 contract note: an injected connectivity signal for a
   * runtime without `navigator.onLine` (the mobile super-app). When present
   * it IS the hook's `online`: a lost answer while it reads false is
   * "awaiting verification" (resent with the same key when it flips back),
   * not a failure the learner must retry, and deferred agent observations
   * flush on the flip. The native screen feeds its honest signal here
   * (today its durable outbox depth; a NetInfo-backed source plugs into
   * the same seam). Absent → the web `online`/`offline` window events.
   */
  connectivity?: { online: boolean };
  /**
   * P04: a DURABLE store for the completion intent (write-ahead). `record`
   * persists "this finished lesson still has to be claimed" BEFORE the
   * completion request leaves and resolves true only when it read the
   * intent back; `clear` drops it once the server confirmed. The native
   * stage wires its offline outbox here, whose foreground / app-start flush
   * replays the intent after a kill — the only basis on which the surface
   * may say the lesson is saved on the device. Absent (web): nothing is
   * claimed about the device. `pending` names a lesson of THIS learner /
   * tutor / mode the device finished whose claim the server never confirmed
   * (the app was killed or offline inside it): the machine brings it back
   * and claims it before preparing anything new — unless the learner
   * explicitly starts / resumes / launches a lesson, which prepares and sets
   * the pending one aside (`setAside`: it keeps replaying in the background,
   * it just stops taking over the screen). The store bounds `pending` by age
   * and server refusals, so a completion that cannot land never locks the
   * learner out.
   */
  completionIntentStore?: {
    record: (sessionId: string) => Promise<boolean>;
    clear: (sessionId: string) => Promise<void>;
    pending?: () => Promise<string | null>;
    setAside?: (sessionId: string) => Promise<void>;
  };
  /** D03 native adapter; browser uses its own localStorage implementation. */
  engagementLifecycleStore?: KeyValueStore;
  engagementLifecycleMaxEvents?: number;
  engagementLifecycleIsAccountActive?: (accountId: string) => boolean;
  engagementAccountId?: string;
  engagementTenantId?: string;
  /** HM2 / AG15: called when the learner reaches the idle threshold during an active step. */
  onIdle?: () => void;
  onStageRepresentation?: StageRepresentationProjector;
  stageScaffoldApplied?: () => boolean;
}): LessonSessionView & LessonSessionActions {
  const {
    learnerId,
    tutorSlug,
    mode = "lesson",
    enabled = true,
    speak,
    stageOwnsAudio,
    captureConsent = false,
    stageScaffoldApplied,
    onStageRepresentation,
    presentationEnabled = false,
    explainerSurface = "web",
    queueExplainerEvent,
    queueShellEvent,
    holidayPlanItemId,
    entrySource,
    assignmentId,
    assignmentVersion,
    intakeId,
    objectiveGraphSkillId,
    openTopic,
    resumeSessionId: initialResumeSessionId,
    todayTarget,
    pendingAttemptStore,
    connectivity,
    completionIntentStore,
    engagementLifecycleStore,
    engagementLifecycleMaxEvents,
    engagementLifecycleIsAccountActive,
    engagementAccountId,
    engagementTenantId,
    onIdle,
  } = options;
  const hasTodayTarget = Boolean(todayTarget);
  const targetInvalid = todayTarget?.invalid;
  const requestedLessonId = todayTarget?.lessonId;
  const requestedObjectiveId = todayTarget?.objectiveId;
  const requestedGraphSkillId = todayTarget?.graphSkillId;
  const taskOccurrenceId = todayTarget?.taskOccurrenceId;
  const activationCommandId = todayTarget?.commandId;
  const defaultPendingAttemptStore = React.useMemo(
    () => createLocalStoragePendingAttemptStore(undefined, learnerId),
    [learnerId],
  );
  const injectedOnline = connectivity ? connectivity.online : undefined;

  const [status, setStatus] = React.useState<LessonShellStatus>("loading");
  const [systemState, setSystemState] = React.useState<PrepareLessonResponse["status"] | null>(null);
  const [placementDeferral, setPlacementDeferral] = React.useState<PrepareLessonResponse["placementDeferral"] | null>(null);
  const [resumeUnavailable, setResumeUnavailable] = React.useState<ResumeUnavailable | null>(null);
  const [resumeOutcome, setResumeOutcome] = React.useState<PrepareLessonResponse["resumeOutcome"] | null>(null);
  const [stateContext, setStateContext] = React.useState<Record<string, string | number | null> | null>(null);
  /** D05 entry provenance progress + entry-resolution error (§16). */
  const [entryProgress, setEntryProgress] = React.useState<{
    warmup: { skill: string; state: "not_started" | "in_progress" | "done" } | null;
    assignment: { answered: number; total: number } | null;
  } | null>(null);
  const [entryError, setEntryError] = React.useState<{ code: string; currentVersion?: number } | null>(null);
  const [tutor, setTutor] = React.useState<TutorShellIdentity | null>(null);
  const [lesson, setLesson] = React.useState<Lesson | null>(null);
  const [contentProvenance, setContentProvenance] = React.useState<ContentProvenance | null>(null);
  const [renderProfile, setRenderProfile] = React.useState<RenderProfile | null>(null);
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const authorityScope = React.useRef("");
  authorityScope.current = JSON.stringify([engagementAccountId ?? learnerId, engagementTenantId, learnerId, sessionId]);
  const [stepIndex, setStepIndex] = React.useState(0);
  const [phase, setPhase] = React.useState<StepPhase>("idle");
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [reveal, setReveal] = React.useState<AnswerReveal | null>(null);
  const [revealedHints, setRevealedHints] = React.useState<string[]>([]);
  const [anotherWayText, setAnotherWayText] = React.useState<string | null>(null);
  const [supportPending, setSupportPending] = React.useState<"hint" | "another_way" | null>(null);
  const [supportNotice, setSupportNotice] = React.useState<LessonSessionView["supportNotice"]>(null);
  const [encouragement, setEncouragement] = React.useState<string | null>(null);
  const [showMeText, setShowMeText] = React.useState<string | null>(null);
  const [workedTogether, setWorkedTogether] = React.useState(false);
  const [stars, setStars] = React.useState(0);
  const [masteryStart, setMasteryStart] = React.useState(50);
  const [masteryEst, setMasteryEst] = React.useState(50);
  const [breaks, setBreaks] = React.useState(0);
  const [hintsUsedTotal, setHintsUsedTotal] = React.useState(0);
  const [onBreak, setOnBreak] = React.useState(false);
  const [breakSync, setBreakSync] = React.useState<BreakSync | undefined>(undefined);
  const [saveForReturn, setSaveForReturn] = React.useState<SaveForReturn | null>(null);
  const breakTransitionRef = React.useRef<{ sessionId: string; kind: "break_started" | "break_ended"; clientEventId: string; stepId?: string } | null>(null);
  const breakAttemptRef = React.useRef(0);
  const [chatOpen, setChatOpen] = React.useState(false);
  const [awaitingNext, setAwaitingNext] = React.useState(false);
  const [usage, setUsage] = React.useState<LessonSessionView["usage"]>(null);
  const [contentVersion, setContentVersion] = React.useState<string | null>(null);
  const [contentStatus, setContentStatus] = React.useState<PrepareLessonResponse["contentStatus"] | null>(null);
  const [planVersion, setPlanVersion] = React.useState<number | null>(null);
  const [learnerStageCapabilities, setLearnerStageCapabilities] = React.useState<LearnerStageCapabilities | null>(null);
  const presentationOwned = React.useRef(false);
  const stageBinding = React.useRef<LessonRef | null>(null);
  const [taskSupport, setTaskSupport] = React.useState<TaskSupportResumeState | null>(null);
  const [homeworkRefusalCurrent, setHomeworkRefusalCurrent] = React.useState<{ workStepId: string; revision: number | null } | null>(null);
  const [teaching, setTeaching] = React.useState<TeachingWire | null>(null);
  // task-support@v1 §16: after a stale binding / draft conflict, re-read the
  // session and re-bind; the stale body is never resent.
  const refreshTaskSupportState = React.useCallback(async (id: string) => {
    const r = await getLessonShellTaskSupportState(id);
    if (r.status !== "success" || !r.data) return;
    if (typeof r.data.planVersion === "number") setPlanVersion(r.data.planVersion);
    if (r.data.taskSupport !== undefined) setTaskSupport(r.data.taskSupport ?? null);
  }, []);
  const [resume, setResume] = React.useState<LessonSessionView["resume"]>(null);
  const [lessonGenerationPausedResume, setLessonGenerationPausedResume] = React.useState<LessonSessionView["lessonGenerationPausedResume"]>(null);
  const [prepareRefusal, setPrepareRefusal] = React.useState<PrepareRefusalState | null>(null);
  const [summary, setSummary] = React.useState<SessionSummary | null>(null);
  const [rewards, setRewards] = React.useState<LessonRewards | null>(null);
  const [completionResult, setCompletionResult] = React.useState<{ accountId: string; learnerId: string; result: CompleteLessonShellResult } | null>(null);
  const [breakNudge, setBreakNudge] = React.useState(false);
  // Starts true (matches the server-rendered markup); the connectivity effect
  // corrects it from navigator.onLine right after hydration.
  const [online, setOnline] = React.useState(true);
  // Durable-outbox size mirror for the honest sync chip. 0 until the outbox
  // effect reads the real queue (matching the server-rendered markup).
  const [pendingSyncCount, setPendingSyncCount] = React.useState(0);
  /** P04: the completion's sync state while it is not server-confirmed. */
  const [completionSync, setCompletionSync] = React.useState<CompletionSyncState | null>(null);
  /** P04: the armed Next finishes the lesson (the last verdict said completed). */
  const [finishArmed, setFinishArmed] = React.useState(false);
  /** P04: ONE completion request in flight at a time (double tap, retry timer, reconnect). */
  const completionInFlightRef = React.useRef<Promise<void> | null>(null);
  /** P04: per-session completion bookkeeping (attempts sent, durable intent read back). */
  const completionTrackRef = React.useRef<{ sessionId: string; attempts: number; savedOnDevice: boolean } | null>(null);
  const completionIntentStoreRef = React.useRef(completionIntentStore);
  completionIntentStoreRef.current = completionIntentStore;
  /** D01 §1: the current attempt's sync state, keyed by its attempt key. */
  const [attemptSync, setAttemptSync] = React.useState<AttemptSyncState | null>(null);
  const attemptSyncRef = React.useRef<AttemptSyncState | null>(null);
  attemptSyncRef.current = attemptSync;
  /** D01 §1 (fix 6): bumped when a remembered attempt is re-presented as
   *  awaiting on prepare/resume, so the reconnect effect below re-evaluates
   *  its resend rule without a connectivity flip (the hook mounted online). */
  const [attemptResendTick, setAttemptResendTick] = React.useState(0);
  /** D01 §1: the last landed verdict of the current step, keyed by its attempt key (fix 8: `restored` when it landed for a restored attempt the hook resent itself). */
  const [lastAnswer, setLastAnswer] = React.useState<{ submittedAt?: number; attemptKey: string; verdict: AnswerResponse; restored?: boolean } | null>(null);
  /** Render-assigned mirror of `online` for the async answer path. */
  const onlineRef = React.useRef(true);
  onlineRef.current = online;
  /** The exact arguments of the last send, so a retry resends the SAME
   *  attempt (same response ⇒ same key) — never a re-scored second one. */
  const lastAnswerArgsRef = React.useRef<{
    response: Record<string, unknown>;
    inputMode: AnswerRequest["inputMode"];
    opts?: {
      hintsUsed?: number;
      domainResponse?: { schema: string; value: unknown };
      taskBinding?: TaskBinding;
      commandId?: string;
      commandPins?: AnswerRequest["pins"];
      speech?: { attemptId: string; digest: string };
      work?: NonNullable<AnswerRequest["work"]>;
      studio?: NonNullable<AnswerRequest["studio"]>;
    };
  } | null>(null);
  /** D01 §1 (fix 4): the attempt key the learner walked away from WHILE its
   *  resend was still on the wire ("Change my answer" during the reconnect
   *  resend). When that send fails there is nothing left to resend — the
   *  reconnect must never score work no longer on the board. */
  const discardedKeyRef = React.useRef<string | null>(null);
  /** D01 §1 (fix 5): a generation counter bumped by EVERY `discardAttempt()`
   *  call, so a send that entered `answer()` before the discard — and was
   *  still awaiting the device record when it happened (the pre-`pending`
   *  window: real SecureStore I/O on native) — can tell that the learner
   *  walked away from its work in the meantime and must not re-arm the
   *  reconnect with it. */
  const discardGenRef = React.useRef(0);
  /** D01 §1 (fix 6): bumped by every send, advance and re-prepare, so the
   *  asynchronous device-record read on prepare/resume can tell that the
   *  attempt it remembered has been overtaken by live work in the meantime
   *  (render-assigned refs are stale until React commits; this one is not). */
  const attemptEpochRef = React.useRef(0);
  /** D01 §1 (fix 7): set by `retryAnswer` for the one `answer()` call it
   *  makes, so the hook's OWN resend of a restored attempt (the reconnect,
   *  the card's "Try again") keeps the `restored` mark, while a renderer's
   *  own send of the same work — it then holds the snapshot again — drops it. */
  const hookResendRef = React.useRef(false);
  const [agentProfileState, setAgentProfileState] = React.useState<AgentProfileState | null>(null);
  const [agentProfileRevision, setAgentProfileRevision] = React.useState<number | null>(null);
  const [agentRefusal, setAgentRefusal] = React.useState<AgentRefusalState | null>(null);
  const dismissAgentRefusal = React.useCallback(() => setAgentRefusal(null), []);
  const [curriculumContext, setCurriculumContext] = React.useState<CurriculumContext | null>(null);
  const [errorCode, setErrorCode] = React.useState<LessonSessionErrorCode | null>(null);
  const [responseMethod, setResponseMethodState] = React.useState<ResponseMethod | null>(null);
  const [responseMethodSaved, setResponseMethodSaved] = React.useState(true);
  const responseMethodRequest = React.useRef(0);
  const responseMethodSession = React.useRef(sessionId);
  responseMethodSession.current = sessionId;
  const [languageState, setLanguageState] = React.useState<LessonLanguageState | null>(null);
  const [targetLanguage, setTargetLanguage] = React.useState<string | null>(null);
  const [explainer, setExplainer] = React.useState<LessonExplainerDescriptor | null>(null);
  // Prompt 2: the server-decided support plan for THIS session (null = the
  // server sent none — nothing is invented client-side).
  const [supports, setSupports] = React.useState<LessonSupportsWire | null>(null);
  const [supportsNotice, setSupportsNotice] = React.useState<SupportsReconcileNotice | null>(null);
  const supportsRef = React.useRef<LessonSupportsWire | null>(null);
  supportsRef.current = supports;
  const [lessonGoal, setLessonGoal] = React.useState<LessonGoal | null>(null);
  const [explainerView, setExplainerView] = React.useState<ExplainerViewState>("hidden");
  const [reloadKey, setReloadKey] = React.useState(0);
  const startOptsRef = React.useRef<{ resumeSessionId?: string; startFresh?: boolean }>(
    initialResumeSessionId ? { resumeSessionId: initialResumeSessionId } : {},
  );
  /** P04: the next prepare was requested explicitly by the surface (start()). */
  const explicitStartRef = React.useRef(Boolean(initialResumeSessionId));
  React.useEffect(() => {
    startOptsRef.current = initialResumeSessionId ? { resumeSessionId: initialResumeSessionId } : {};
    explicitStartRef.current = Boolean(initialResumeSessionId);
  }, [initialResumeSessionId]);
  const stepsSinceBreakRef = React.useRef(0);
  const busyRef = React.useRef(false);
  /** C04: the attempt in flight or awaiting a retry. ONE attempt key per
   *  learner attempt (step + response): a transport retry of the SAME
   *  attempt resends the SAME key, so the server replays the committed
   *  verdict + receipt instead of scoring a second attempt. Cleared when a
   *  verdict lands; rebound only for a genuinely different attempt. */
  const pendingAttemptRef = React.useRef<PendingAttempt | null>(null);
  // The device record behind the in-memory key (C04 fix 3: injectable so a
  // runtime without localStorage keeps the attempt across an app restart).
  const pendingStoreRef = React.useRef<PendingAttemptStore>(pendingAttemptStore ?? defaultPendingAttemptStore);
  pendingStoreRef.current = pendingAttemptStore ?? defaultPendingAttemptStore;
  /** C04: agent observations whose delivery died on the network, keyed by
   *  receipt. Retried on reconnect and before the next observation; the
   *  server keys its decision on the receipt and the applier on the
   *  decisionId, so a retried delivery never duplicates an action. */
  const deferredObservationsRef = React.useRef<Map<string, DeferredObservation>>(new Map());
  const deferredFlushInFlightRef = React.useRef(false);
  /** C05 (fix round 4): re-delivery timers of observations the server
   *  answered 202 `in_progress`. Each fires OUTSIDE the per-session
   *  delivery queue when the server's back-off elapses, so a receipt held
   *  by a slow/dead worker neither is polled ahead of its hint nor holds
   *  the learner's next observation hostage. Cleared on unmount. */
  const inProgressTimersRef = React.useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const deliverObservationRef = React.useRef<(entry: DeferredObservation) => Promise<void>>(async () => {});
  React.useEffect(() => {
    const timers = inProgressTimersRef.current;
    return () => {
      for (const t of timers) clearTimeout(t);
      timers.clear();
    };
  }, []);

  // ---- Agentic tutor session (Phase 9) ------------------------------------
  // Server-authoritative discovery: prepare's `agentic` block is the ONLY
  // enable signal. When it is absent or `available: false`, agentRef stays
  // null and this entire slice is inert, the deterministic engine is the
  // whole lesson, exactly as before. Every agent call is best-effort:
  // failures are swallowed (the agent may enrich a lesson, never break one).
  // Platform-neutral by construction: no browser-only APIs, the same hook
  // serves web and the React Native super-app.
  const [agentSay, setAgentSay] = React.useState<string | null>(null);
  /** Status-line record for the last REALLY applied action (spec §2). */
  const [agentStatus, setAgentStatus] = React.useState<LessonSessionView["agentStatus"]>(null);
  /** Confirm-first agent offers: presented, never auto-executed (spec §2). */
  const [agentBreakOffer, setAgentBreakOffer] = React.useState(false);
  const [agentEndEarlyOffer, setAgentEndEarlyOffer] = React.useState(false);
  /** Agent-presented work surface (accepted present_surface) on stage. */
  const [agentSurface, setAgentSurface] = React.useState<LessonSessionView["agentSurface"]>(null);
  /** Step index where the learner declined a break offer, honored: the
   *  applier refuses repeat offers on the same step. */
  const declinedBreakStepRef = React.useRef<number | null>(null);
  /** Render-assigned mirror of stepIndex for the async applier. */
  const stepIndexRef = React.useRef(0);
  const agentRef = React.useRef<{ sessionRoute: string; agentSessionId: string } | null>(null);
  /** Wall-clock when the current step came on stage (secondsOnBeat). */
  const stepStartedAtRef = React.useRef<number | null>(null);
  const supportPendingRef = React.useRef<"hint" | "another_way" | null>(null);
  /** The machine's advance authorization from the last verdict, consumed by
   *  the learner's Next tap, or by the agent's accepted `advance`, which
   *  auto-taps the SAME flow (declared here, before the applier, so the
   *  agent guard reads it directly). */
  const pendingAdvanceRef = React.useRef<{ nextIndex: number | null; completed: boolean } | null>(null);
  /** Deterministic verdict for the step currently on stage, the agent
   *  applier's guard input (nulled on advance / re-prepare). */
  const lastVerdictRef = React.useRef<AgentShellSnapshot["lastVerdict"]>(null);
  /** Mirror of the derived `step` (render-assigned) for the async applier. */
  const stepRef = React.useRef<Step | null>(null);
  /** Render-assigned mirrors of lesson/renderProfile, the structural
   *  engine's inputs must be the state actually on stage when a (possibly
   *  late) switch_modality decision lands. */
  const lessonRef = React.useRef<Lesson | null>(null);
  const renderProfileRef = React.useRef<RenderProfile | null>(null);
  /** The latest per-action application record, the TAP-12 acknowledgment
   *  as reported today (returned to the observation caller and kept here;
   *  the observation wire contract has no ack field to send it on yet). */
  const lastAgentApplicationRef = React.useRef<(AgentActionApplication & { seq: number }) | null>(null);
  /** C05: the per-instance once-only ledger of applied decisions (keyed by
   *  agent session + stable decisionId). Lives with the hook instance that
   *  opened the sessions; a remount re-prepares and opens a new session. */
  const agentDecisionApplierRef = React.useRef(createAgentDecisionApplier());
  /** Latest shell actions for the agent applier, assigned after they are
   *  declared below (same render-assignment pattern as statusRef). */
  const agentShellActionsRef = React.useRef<{
    next: () => void;
  } | null>(null);

  /** Best-effort close; idempotent (the ref is nulled before the wire call). */
  const closeAgentIfOpen = React.useCallback(async (reason: string): Promise<boolean> => {
    const agent = agentRef.current;
    if (!agent) return true;
    agentRef.current = null;
    clearTeachingPlanSourceForAgent(agent.agentSessionId);
    try {
      const result = await closeAgentSession(agent.sessionRoute, agent.agentSessionId, { reason });
      const discoveryGate = result.status === "error" ? discoveryFailure(result.error) : null;
      if (discoveryGate) {
        setErrorCode(discoveryGate === "hold" ? "discovery_hold" : "discovery_unavailable");
        setStatus("error");
        return false;
      }
    } catch {
      // A best-effort close does not block the lesson unless Discovery requires review.
    }
    return true;
  }, []);

  React.useEffect(() => () => {
    clearTeachingPlanSourceForAgent(agentRef.current?.agentSessionId);
  }, []);

  /**
   * Apply ONE accepted agent action, the hook-side wiring around the pure
   * applier (applyAgentActionThroughShell, where the full action→mechanic
   * mapping and the TAP-12 honesty rules are documented and unit-tested).
   * Every effect goes through an EXISTING shell flow; the returned record is
   * the real application acknowledgment (true / false+reason / partial+note)
   * and is kept on lastAgentApplicationRef, the reporting channel that
   * exists today, since the observation wire contract has no ack field.
   */
  const applyAgentAction = React.useCallback(
    (decision: AgentTurnDecision): AgentActionApplication => {
      const actions = agentShellActionsRef.current;
      const application = applyAgentActionThroughShell(
        decision,
        {
          step: stepRef.current,
          lesson: lessonRef.current,
          stepIndex: stepIndexRef.current,
          renderProfile: renderProfileRef.current,
          captureConsent,
          lastVerdict: lastVerdictRef.current,
          hasPendingAdvance: pendingAdvanceRef.current != null,
          typedScaffoldApplied: presentationOwned.current && stageScaffoldApplied?.() === true,
          breakOfferDeclinedForStep: declinedBreakStepRef.current === stepIndexRef.current,
        },
        {
          say: setAgentSay,
          revealScaffold: (text) =>
            setRevealedHints((prev) => (prev.includes(text) ? prev : [...prev, text])),
          // Confirm-first (spec §2): offers are PRESENTED; the real break /
          // exit flows run only from the learner's dialog answer.
          offerBreak: () => setAgentBreakOffer(true),
          offerEndEarly: () => setAgentEndEarlyOffer(true),
          tapNext: actions ? actions.next : null,
          // switch_modality: swap the CURRENT step's view for the engine's
          // re-presented copy, the same in-memory-lesson mechanic the
          // replacementSteps splice uses (never persisted server-side). The
          // id guard drops a decision that raced the learner's own advance:
          // a late re-presentation must never touch a step it wasn't about.
          applyStepPresentation: (nextStep) =>
            setLesson((prev) => {
              if (!prev) return prev;
              const idx = stepIndexRef.current;
              if (prev.steps[idx]?.id !== nextStep.id) return prev;
              return { ...prev, steps: prev.steps.map((s, i) => (i === idx ? nextStep : s)) };
            }),
          // present_surface: the slot mounts through the shell's EXISTING
          // surface renderer path (DomainSurfaceSlot → TutorSurfaceRenderer);
          // guards already passed inside the pure applier.
          presentSurface: (surface) => {
            const binding = stageBinding.current;
            if (binding) setAgentSurface({ ...surface, binding });
          },
        },
      );
      lastAgentApplicationRef.current = { seq: decision.seq, ...application };
      // Status line (spec §2): ONLY a real application announces, an action
      // that was refused (or a deterministic turn) must never be shown as
      // having happened. Set AFTER the effects ran so an advance's status
      // survives advanceTo's per-step resets. A "partial" present_surface is
      // the one partial that mounts NOTHING (the current step continues), so
      // announcing "Setting up your workspace" for it would announce an
      // action that did not happen, it stays silent.
      if ((application.applied === true || application.applied === "partial") && decision.action) {
        const kind = decision.action.kind;
        const visiblyHappened =
          application.applied === true || kind !== "present_surface";
        if (visiblyHappened && kind in AGENT_ACTION_STATUS_KEYS) {
          setAgentStatus({ kind: kind as AgentStatusActionKind, appliedAt: Date.now() });
        }
      }
      return application;
    },
    [captureConsent, stageScaffoldApplied],
  );

  /** C04: deliver ONE observation (fresh or deferred). A network casualty
   *  keeps it deferred for a later retry under the SAME receipt; a served
   *  decision is applied at most once per decisionId; any other refusal
   *  drops it — the server said no, a retry would say no again. */
  const deliverObservation = React.useCallback(
    async (entry: DeferredObservation): Promise<void> => {
      const key = deferredObservationKey(entry);
      const deferred = deferredObservationsRef.current;
      // A DEFERRED entry (attempts > 0) is delivered by exactly one caller:
      // the ordered flush (reconnect / next observation) or the 202 timer
      // below may both find it due at the same moment, so the first one
      // takes it out of the map for the duration of its delivery and the
      // other sees a map that no longer holds this entry and yields. A
      // failure re-defers it (under the same receipt) below.
      if (entry.attempts > 0) {
        if (deferred.get(key) !== entry) return;
        deferred.delete(key);
      }
      const defer = (retryAfterMs: number | null = null): DeferredObservation | null => {
        const attempts = entry.attempts + 1;
        deferred.delete(key);
        if (attempts > DEFERRED_OBSERVATION_MAX_ATTEMPTS) return null;
        const next: DeferredObservation = { ...entry, attempts };
        if (retryAfterMs !== null) next.notBefore = Date.now() + retryAfterMs;
        else delete next.notBefore;
        deferred.set(key, next);
        while (deferred.size > DEFERRED_OBSERVATION_MAX) {
          const oldest = deferred.keys().next().value;
          if (oldest === undefined) break;
          deferred.delete(oldest);
        }
        return next;
      };
      let result: Awaited<ReturnType<typeof sendAgentObservation>>;
      try {
        result = await sendAgentObservation(entry.agent.sessionRoute, entry.agent.agentSessionId, {
          learnerId,
          observation: entry.observation,
        });
      } catch {
        defer();
        return;
      }
      if (result.status !== "success" || !result.data) {
        const discoveryGate = discoveryFailure(result.error);
        if (discoveryGate) {
          deferred.delete(key);
          setErrorCode(discoveryGate === "hold" ? "discovery_hold" : "discovery_unavailable");
          setStatus("error");
          return;
        }
        const refusal = classifyAgentRefusal(result.error, "observation");
        if (refusal) setAgentRefusal(refusal);
        // C04 fix 1: every TRANSIENT failure (dead socket, unreachable
        // service, 5xx, 429) keeps the observation deferred under the
        // same receipt; a definitive refusal drops it.
        const disposition = observationFailureDisposition(result.error);
        if (disposition.transient) defer(disposition.retryAfterMs);
        else deferred.delete(key);
        return;
      }
      setAgentRefusal(null);
      const decision = result.data;
      if (decision.kind === "in_progress") {
        // C05: the server's explicit 202 `in_progress` (another delivery of
        // this receipt still holds the decision claim) is NOT terminal — the
        // observation stays deferred under the same receipt, within the
        // same attempt budget, until the committed decision replays under
        // its stable id. One durable effect, ONE client action, also for
        // the "transport gave up, server didn't" path.
        // Fix round 4: the re-delivery is DEFERRED with the server's clamped
        // back-off as `notBefore` (so an ordered flush never polls the
        // receipt ahead of the hint) and is fired from a timer OUTSIDE this
        // delivery — nothing sleeps inside the per-session queue, so the
        // learner's next observation goes on the wire at once. The budget's
        // FINAL re-delivery waits out the holder's lease remainder so a
        // dead worker's claim is recovered (fix round 3).
        const delay = inProgressRetryDelayMs(decision, {
          attempt: entry.attempts + 1,
          maxAttempts: DEFERRED_OBSERVATION_MAX_ATTEMPTS,
        });
        const next = defer(delay);
        if (!next) return;
        const timers = inProgressTimersRef.current;
        const timer = setTimeout(() => {
          timers.delete(timer);
          // A flush may have re-delivered or replaced this entry meanwhile —
          // then that delivery owns it (the guard at the top yields).
          void deliverObservationRef.current(next).catch(() => {});
        }, delay);
        timers.add(timer);
        return;
      }
      deferred.delete(key);
      // C05: apply a decision at most ONCE per stable decisionId (a
      // lost-response retry or duplicate delivery replays the same id),
      // never for a step the learner already left, never for an agent
      // session that is no longer the open one. Refusals apply nothing.
      if (entry.binding && (!stageBinding.current || entry.binding.sessionId !== stageBinding.current.sessionId || entry.binding.problemId !== stageBinding.current.problemId || entry.binding.revision !== stageBinding.current.revision)) return;
      agentDecisionApplierRef.current.applyOnce(
        decision,
        {
          agentSessionId: entry.agent.agentSessionId,
          sentForStepIndex: entry.stepIndex,
          currentStepIndex: stepIndexRef.current,
          sessionOpen: agentRef.current?.agentSessionId === entry.agent.agentSessionId,
        },
        () => applyAgentAction(decision),
      );
    },
    [applyAgentAction, learnerId],
  );
  deliverObservationRef.current = deliverObservation;

  /** C04: retry every deferred observation in order (reconnect, and before
   *  a new observation so deliveries stay ordered per session). */
  const flushDeferredObservations = React.useCallback(async (): Promise<void> => {
    if (deferredFlushInFlightRef.current) return;
    // An entry the server asked us to back off from (retryAfterMs) stays
    // deferred until it is due; it is neither dropped nor hammered.
    const now = Date.now();
    const pending = [...deferredObservationsRef.current.values()].filter((e) => e.notBefore === undefined || e.notBefore <= now);
    if (pending.length === 0) return;
    deferredFlushInFlightRef.current = true;
    try {
      for (const entry of pending) {
        await deliverObservation(entry);
      }
    } finally {
      deferredFlushInFlightRef.current = false;
    }
  }, [deliverObservation]);

  /** Fire-and-forget: one observation per answer verdict on guided/check
   *  beats, carrying the verdict RECEIPT (never the verdict). The verdict
   *  UI NEVER waits on the agent, an accepted action lands whenever the
   *  turn resolves, and a failure is never fatal: a network casualty is
   *  deferred and retried under the same receipt (C04). */
  const observeForAgent = React.useCallback(
    (args: {
      step: Step;
      stepIndex: number;
      totalSteps: number;
      response: Record<string, unknown>;
      receipt: AgentObservationReceipt;
    }) => {
      const agent = agentRef.current;
      if (!agent) return;
      const observation = buildAgentObservation({
        ...args,
        secondsOnBeat: stepStartedAtRef.current === null
          ? 0
          : Math.max(0, Math.round((Date.now() - stepStartedAtRef.current) / 1000)),
      });
      if (!observation) return;
      const entry: DeferredObservation = { agent, observation, stepIndex: args.stepIndex, attempts: 0, ...(stageBinding.current ? { binding: { ...stageBinding.current } } : {}) };
      void flushDeferredObservations()
        .then(() => deliverObservation(entry))
        .catch(() => {});
    },
    [deliverObservation, flushDeferredObservations],
  );

  const step = lesson?.steps[stepIndex] ?? null;
  const adoptStageAdaptation = React.useCallback((result: import("@/lib/api/lesson-shell").AdaptLessonResponse, problemId: string) => {
    const current = lessonRef.current;
    const index = current?.steps.findIndex((entry) => entry.id === problemId) ?? -1;
    if (!current || index < 0 || stepRef.current?.id !== problemId) return false;
    if (result.replacementSteps) {
      const updated = { ...current, steps: [...current.steps.slice(0, index), ...result.replacementSteps] };
      const cursor = updated.steps.findIndex((entry) => entry.id === result.revision.cursorStepId);
      if (cursor < 0) return false;
      lessonRef.current = updated; setLesson(updated); setStepIndex(cursor);
    }
    setPlanVersion(result.planVersion);
    return true;
  }, []);
  stageBinding.current = sessionId && step ? { sessionId, problemId: step.id, revision: planVersion ?? 0 } : null;
  presentationOwned.current = presentationEnabled && !!learnerStageCapabilities?.scopedAttemptReceipts && planVersion !== null && isLearnerStageStep(step, learnerStageCapabilities) && responseMethod !== "voice" && responseMethod !== "move";
  React.useEffect(() => {
    setAgentSurface((surface) => surface?.binding && (surface.binding.sessionId !== stageBinding.current?.sessionId || surface.binding.problemId !== stageBinding.current?.problemId || surface.binding.revision !== stageBinding.current?.revision) ? null : surface);
  }, [sessionId, step?.id, planVersion]);
  const engagement = useLessonEngagementLifecycle({
    accountId: engagementAccountId ?? learnerId,
    tenantId: engagementTenantId,
    learnerId,
    sessionId,
    stepId: step?.id,
    planVersion,
    contentVersion,
    active: status === "inStep",
    online,
    store: engagementLifecycleStore,
    maxEvents: engagementLifecycleMaxEvents,
    isAccountActive: engagementLifecycleIsAccountActive,
    onIdle,
  });
  const applyRepresentation = React.useCallback((replacement: Step, version: number, scope: RepresentationScope) => {
    const current = lessonRef.current;
    const currentStep = current?.steps[scope.stepIndex];
    if (!current || stepIndexRef.current !== scope.stepIndex || currentStep?.id !== scope.step.id || (currentStep.objectiveRole ?? null) !== (scope.step.objectiveRole ?? null)) return false;
    const updated = replaceCurrentStep(current, scope.stepIndex, replacement);
    lessonRef.current = updated;
    setLesson(updated);
    setPlanVersion(version);
    return true;
  }, []);
  const representationActions = useRepresentations(
    sessionId && step && planVersion !== null
      ? { learnerId, sessionId, step, stepIndex, planVersion, contentVersion }
      : null,
    applyRepresentation,
    eid,
    React.useCallback<StageRepresentationProjector>((delivery, request, scope) => {
      if (!presentationOwned.current) return null;
      const projected = onStageRepresentation?.(delivery, request, scope) ?? null;
      if (projected) setPlanVersion(delivery.planVersion);
      return projected;
    }, [onStageRepresentation]),
  );
  const supportStepIdRef = React.useRef<string | null>(step?.id ?? null);
  supportStepIdRef.current = step?.id ?? null;
  React.useEffect(() => {
    setSupportNotice(null);
  }, [step?.id]);
  // Render assignment (same pattern as statusRef): the async agent applier
  // must judge against the step actually on stage when the decision lands.
  stepRef.current = step;
  stepIndexRef.current = stepIndex;
  lessonRef.current = lesson;
  renderProfileRef.current = renderProfile;
  const stageIndex = step ? Math.max(0, LESSON_STAGE_ORDER.indexOf(step.stage)) : 0;

  // Seed the tutor identity from the backend shell registry
  // (GET /api/lesson-shell/tutors, mirrored by learning-svc) so the loading
  // screen and prepare system-states paint the REAL tutor skin instead of the
  // neutral fallback. A prepare response that carries its own identity wins.
  React.useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void listLessonShellTutors().then((result) => {
      if (cancelled || result.status !== "success" || !result.data) return;
      const shell =
        tutorSlug === "homework"
          ? result.data.homework
          : result.data.tutors.find((t) => t.slug === tutorSlug) ?? null;
      if (shell) setTutor((prev) => prev ?? shell);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, tutorSlug]);

  React.useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setStatus("loading");
    setErrorCode(null);
    setResumeUnavailable(null);
    setResumeOutcome(null);
    setSummary(null);
    setResume(null);
    setLessonGenerationPausedResume(null);
    setPrepareRefusal(null);
    setPhase("idle");
    setFeedback(null);
    setReveal(null);
    setRevealedHints([]);
    setAnotherWayText(null);
    setEncouragement(null);
    setShowMeText(null);
    setWorkedTogether(false);
    setAwaitingNext(false);
    setFinishArmed(false);
    // P04: a re-prepare starts with no completion in play.
    setCompletionSync(null);
    completionTrackRef.current = null;
    // D01 §1: a re-prepare starts with no attempt in play.
    setAttemptSync(null);
    setLastAnswer(null);
    lastAnswerArgsRef.current = null;
    discardedKeyRef.current = null;
    attemptEpochRef.current += 1;
    // Phase 9: a re-prepare supersedes any live agent session from the
    // previous run, close it best-effort (never blocks the new prepare).
    closeAgentIfOpen("superseded");
    setAgentSay(null);
    setAgentStatus(null);
    setAgentBreakOffer(false);
    setAgentEndEarlyOffer(false);
    setAgentSurface(null);
    setResponseMethodState(null);
    setResponseMethodSaved(true);
    responseMethodRequest.current += 1;
    setLanguageState(null);
    setTargetLanguage(null);
    // A re-prepare invalidates the previous open's profile state and the
    // previous serve's curriculum grounding; unknown until the server says.
    setAgentProfileState(null);
    setAgentProfileRevision(null);
    setAgentRefusal(null);
    setCurriculumContext(null);
    declinedBreakStepRef.current = null;
    // D05: a re-prepare (e.g. "Start the latest version" bumps
    // assignmentVersion) clears the changed/withdrawn banner.
    setEntryError(null);

    if (targetInvalid) {
      setSessionId(null);
      setStatus("error");
      setErrorCode("objective_unconfirmed");
      return;
    }

    const prepareAbort = new AbortController();
    const freshOperationKey = () => {
      if (activationCommandId) return activationCommandId;
      const rand =
        typeof globalThis.crypto?.randomUUID === "function"
          ? globalThis.crypto.randomUUID()
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      return `lesson-prep-${rand}`;
    };
    const prepare = (input: Parameters<typeof prepareLessonShell>[0]) =>
      !input.resumeSessionId
        ? prepareLessonShell(input, freshOperationKey(), { signal: prepareAbort.signal, acceptPreparing: true })
        : prepareLessonShell(input);
    const prepareFresh = (resumeSessionId = startOptsRef.current.resumeSessionId ?? (hasTodayTarget ? initialResumeSessionId : undefined)) => prepare({
      learnerId,
      tutorSlug,
      mode,
      ...(holidayPlanItemId ? { holidayPlanItemId } : {}),
      ...(entrySource ? { entrySource, assignmentId, assignmentVersion, intakeId } : {}),
      ...(objectiveGraphSkillId ? { objectiveGraphSkillId } : {}),
      ...(taskOccurrenceId ? { taskOccurrenceId } : {}),
      ...(activationCommandId ? { todayCommandId: activationCommandId } : {}),
      ...(requestedLessonId ? { todayLessonId: requestedLessonId } : {}),
      ...(requestedObjectiveId ? { todayObjectiveId: requestedObjectiveId } : {}),
      ...(openTopic ? { openTopic: { subjectText: openTopic } } : {}),
      clientCapabilities: prepareClientCapabilities(options.clientCapabilities),
      // This client starts a `placement_deferred` serve like `ready` (below),
      // so it opts into the status; an older build never sees it.
      acceptsStatuses: [...OPT_IN_PREPARE_STATUSES],
      ...startOptsRef.current,
      ...(resumeSessionId ? { resumeSessionId } : {}),
    }).then((result) => {
      if (cancelled) return;
      startOptsRef.current = {};
      if (result.status !== "success" || !result.data) {
        const discoveryGate = discoveryFailure(result.error);
        if (discoveryGate) {
          setStatus("error");
          setErrorCode(discoveryGate === "hold" ? "discovery_hold" : "discovery_unavailable");
          return;
        }
        const d = result.error?.details as {
          code?: string;
          reason?: string;
          error?: string | { code?: string; reason?: string; currentVersion?: number; resumeUnavailable?: unknown };
          currentVersion?: number;
          resumeUnavailable?: unknown;
          resume?: { sessionId?: unknown; stepIndex?: unknown; lessonTitle?: unknown; savedAt?: unknown };
        } | undefined;
        const nestedErr = d?.error && typeof d.error === "object" ? d.error : undefined;
        const codeCandidates = [
          d?.reason,
          nestedErr?.reason,
          d?.code,
          nestedErr?.code,
          typeof d?.error === "string" ? d.error : undefined,
          result.error?.code,
        ];
        const code =
          codeCandidates.find((c) => typeof c === "string" && PREPARE_RESOLVER_ERROR_CODES.includes(c as PrepareResolverErrorCode)) ??
          d?.code ??
          nestedErr?.code ??
          (typeof d?.error === "string" ? d.error : undefined) ??
          result.error?.code;
        if (code === "lesson_generation_paused") {
          const pausedResume = d?.resume;
          setLessonGenerationPausedResume(
            typeof pausedResume?.sessionId === "string" &&
              typeof pausedResume.stepIndex === "number" &&
              typeof pausedResume.lessonTitle === "string"
              ? {
                  sessionId: pausedResume.sessionId,
                  stepIndex: pausedResume.stepIndex,
                  lessonTitle: pausedResume.lessonTitle,
                  ...(typeof pausedResume.savedAt === "string" ? { savedAt: pausedResume.savedAt } : {}),
                }
              : null,
          );
          setErrorCode("lesson_generation_paused");
          setStatus("error");
          return;
        }
        if (code === RESUME_UNAVAILABLE_CODE) {
          const refusal = readResumeUnavailable(d?.resumeUnavailable ?? nestedErr?.resumeUnavailable);
          if (refusal) {
            setResumeUnavailable(refusal);
            setErrorCode(RESUME_UNAVAILABLE_CODE);
            setStatus("error");
            return;
          }
        }
        const normalizedCode =
          code === "lesson_gate_failed" || code === "prepare_operation_expired"
            ? "lesson_generation_unavailable"
            : code;
        setPrepareRefusal(
          code === "lesson_gate_failed" || code === "lesson_generation_unavailable"
            ? readPrepareRefusal(result.error?.details, tutorSlug)
            : null,
        );
        setStatus("error");
        setErrorCode(
          PREPARE_RESOLVER_ERROR_CODES.includes(normalizedCode as PrepareResolverErrorCode)
            ? (normalizedCode as PrepareResolverErrorCode)
            : "prepare",
        );
        if (code === "assignment_changed" || code === "assignment_withdrawn") {
          setEntryError({ code, currentVersion: d?.currentVersion ?? nestedErr?.currentVersion });
        }
        return;
      }
      const data = result.data;
      if (hasTodayTarget && !matchesTodayPrepare(data, {
        lessonId: requestedLessonId, objectiveId: requestedObjectiveId, graphSkillId: requestedGraphSkillId,
        taskOccurrenceId, commandId: activationCommandId,
      }, resumeSessionId)) {
        setSessionId(null);
        setStatus("error");
        setErrorCode("objective_unconfirmed");
        return;
      }
      // Keep the registry-seeded skin when prepare carries no identity.
      setTutor((prev) => data.tutor ?? prev);
      setStateContext(data.stateContext ?? null);
      setSupports(data.supports ?? null);
      if (data.status === "resume") {
        setResume(data.resume ?? null);
        setStatus("resumeOffer");
        return;
      }
      // `placement_deferred` SERVES a lesson exactly like `ready` (onboarding
      // decision 5): the bank cannot measure the learner's grade yet, so the
      // lesson runs at the grade's entry level. Treating it as a gate card
      // would rebuild the dead end it exists to remove.
      if (data.status !== "ready" && data.status !== "placement_deferred") {
        const rawStatus = data.status as string;
        const hasUndeliverableReason =
          rawStatus === "support_undeliverable" ||
          data.stateContext?.reason === "support_undeliverable" ||
          Boolean(
            data.supports?.readiness?.reasonCodes?.some(
              (code) => (code as string) === "support_undeliverable",
            ),
          );
        if (hasUndeliverableReason) {
          setSystemState("support_unavailable");
          setStateContext({ ...(data.stateContext ?? {}), reason: "support_undeliverable" });
        } else {
          setSystemState(data.status);
        }
        setPlacementDeferral(null);
        setStatus("systemState");
        return;
      }
      setSystemState(null);
      // The block is the truth on either served status (a server answering a
      // client that did not opt in sends `ready` with the same block).
      setPlacementDeferral(data.placementDeferral ?? null);
      setResumeOutcome(data.resumeOutcome ?? null);
      setResumeUnavailable(null);
      setSessionId(data.sessionId ?? null);
      // How the learner left this session answering (D1). Absent = they never
      // chose, and every step keeps offering exactly what it already offered.
      setResponseMethodState(data.responseMethod ?? null);
      setResponseMethodSaved(true);
      // Served language, straight from the server. A payload without it says
      // nothing about language, so neither does the shell.
      setLanguageState(readLanguageState(data as unknown as Record<string, unknown>));
      setTargetLanguage(typeof data.languages?.targetLanguage === "string" ? data.languages.targetLanguage : null);
      // Lesson source provenance (ADR 0014 Decision 6): read the persisted
      // serve provenance IF the prepare payload carries it, absent keys stay
      // null (nothing is ever invented client-side; the learner line renders
      // only from a real contentSource enum).
      setContentProvenance(readContentProvenance(data as unknown as Record<string, unknown>));
      // RT D1: the serve's persisted curriculum grounding (grounded /
      // general / unavailable + the server's reason). Absent block = the
      // server said nothing, so neither does the shell.
      setCurriculumContext(deriveCurriculumContext(data.curriculum));
      // F1: served-content version + live serving status (quarantine
      // revalidation). Absent = the server said nothing; never invented.
      setContentVersion(typeof data.contentVersion === "string" ? data.contentVersion : null);
      setContentStatus(data.contentStatus ?? null);
      setPlanVersion(typeof data.planVersion === "number" ? data.planVersion : null);
      if (!data.contentVersion && data.sessionId && typeof data.planVersion === "number") {
        void getLessonShellTaskSupportState(data.sessionId).then((result) => {
          if (cancelled || result.status !== "success" || !result.data || result.data.planVersion !== data.planVersion) return;
          if (typeof result.data.contentVersion === "string" && result.data.contentVersion) setContentVersion(result.data.contentVersion);
        }).catch(() => {});
      }
      setTaskSupport(data.taskSupport ?? null);
      // teaching-runtime/v1: present only when the server sent it.
      setTeaching(
        "teachingVariant" in data || "teachingCursor" in data || "teachingAssistance" in data
          ? { teachingVariant: data.teachingVariant ?? null, teachingCursor: data.teachingCursor ?? null, teachingAssistance: data.teachingAssistance ?? {} }
          : null,
      );
      setLesson(data.lesson ?? null);
      setEntryError(null);
      setEntryProgress(data.progress ?? null);
      setRenderProfile(data.renderProfile ?? null);
      setStepIndex(data.stepIndex ?? 0);
      const stageCapabilities = LearnerStageCapabilitiesSchema.safeParse(data.learnerStageCapabilities);
      setLearnerStageCapabilities(stageCapabilities.success ? stageCapabilities.data : null);
      setStars(data.shellState?.stars ?? 0);
      setMasteryStart(data.shellState?.masteryStart ?? 50);
      setMasteryEst(data.shellState?.masteryEst ?? data.shellState?.masteryStart ?? 50);
      setBreaks(data.shellState?.breaks ?? 0);
      setHintsUsedTotal(data.shellState?.hintsUsed ?? 0);
      setUsage(
        data.usage
          ? {
              remainingSeconds: data.usage.remainingSeconds,
              weeklyLimitSeconds: data.usage.weeklyLimitSeconds,
              resetsAt: data.usage.resetsAt,
              exhausted: (data.usage.remainingSeconds ?? 1) <= 0,
            }
          : null,
      );
      // ---- Explainer (ADR 0017): descriptor absent = feature off = nothing
      // renders. The SERVER ledger decides the initial presentation: a fresh
      // ready storyboard is offered on the welcome step only; a settled
      // (completed/skipped) ledger never re-blocks, it collapses to the
      // quiet reopen line; a resumed session (stepIndex > 0) is never
      // re-offered but keeps watch-again reachable via the settled line.
      const ex = data.explainer ?? null;
      setExplainer(ex);
      setLessonGoal(data.lessonGoal ?? null);
      const atWelcome = (data.stepIndex ?? 0) === 0;
      if (!ex) {
        setExplainerView("hidden");
      } else if (ex.playback.state === "completed" || ex.playback.state === "skipped") {
        setExplainerView(atWelcome ? "settled" : "hidden");
      } else if (atWelcome && ex.status === "ready" && ex.script) {
        setExplainerView("offer");
      } else {
        setExplainerView("hidden");
      }
      setStatus("inStep");

      // ---- D01 §1 (fix 6): an attempt this device remembered ------------
      // The C04 record outlives the hook instance (tab restore, app
      // restart). When it names the step now on stage and carries the
      // request metadata, the attempt is re-presented as "awaiting check"
      // (nothing claimed — the verdict never landed here) with the exact
      // send re-armed, so the reconnect effect resends the SAME key by
      // itself: a verdict that did land replays as "already saved", one
      // that never did commits exactly once. A record for another step, or
      // one without the metadata, is left to C04's rebind on the learner's
      // own resubmission, exactly as before. Read asynchronously (SecureStore
      // on native); a live attempt started meanwhile always wins.
      const rememberedSessionId = data.sessionId;
      const rememberedStepId = data.lesson?.steps[data.stepIndex ?? 0]?.id;
      const rememberedEpoch = attemptEpochRef.current;
      if (rememberedSessionId && rememberedStepId) {
        void readPendingAttemptSafely(pendingStoreRef.current, rememberedSessionId).then((record) => {
          if (cancelled || !record || record.stepId !== rememberedStepId || record.refused) return;
          if (busyRef.current || attemptEpochRef.current !== rememberedEpoch) return;
          const args = pendingAttemptAnswerArgs(record);
          if (!args) return;
          pendingAttemptRef.current = record;
          lastAnswerArgsRef.current = args;
          setAttemptSync({
            phase: "awaiting",
            attemptKey: record.clientEventId,
            stepId: record.stepId,
            retries: 0,
            savedOnDevice: true,
            code: null,
            // Fix 7: no renderer of this instance holds the snapshot, so the
            // card presents this attempt whatever the scene's ownership.
            restored: true,
          });
          setAttemptResendTick((n) => n + 1);
        });
      }

      // ---- Agentic session open (Phase 9) --------------------------------
      // The server-returned `agentic` block is the ONLY enable signal, no
      // client-side flag, heuristic or hardcoded route exists. Best-effort:
      // a failed/refused open leaves agentRef null and the lesson fully
      // deterministic, with nothing else changed.
      stepStartedAtRef.current = Date.now();
      pendingAdvanceRef.current = null;
      lastVerdictRef.current = null;
      lastAgentApplicationRef.current = null;
      const agentic = data.agentic;
      if (agentic?.available && agentic.sessionRoute && data.sessionId) {
        const sessionRoute = agentic.sessionRoute;
        const lessonRunId = data.sessionId;
        // F06c item 1: the open body carries ONLY what this client
        // genuinely knows — learnerId, tutorKey, lessonRunId. The widened
        // transport (deliveryLevel/gradeBand/consents) is for callers that
        // HOLD those facts; consent booleans are adult-asserted and are
        // never fabricated here, so the server's fail-closed default
        // (no tutor memory) stands until a consent-holding layer declares.
        void openAgentSession(sessionRoute, {
          learnerId,
          tutorKey: tutorSlug,
          lessonRunId,
        })
          .then((opened) => {
            if (cancelled) return;
            if (opened.status !== "success" || !opened.data?.sessionId) {
              const discoveryGate = opened.status === "error" ? discoveryFailure(opened.error) : null;
              if (discoveryGate) {
                setErrorCode(discoveryGate === "hold" ? "discovery_hold" : "discovery_unavailable");
                setStatus("error");
                return;
              }
              const refusal = classifyAgentRefusal(opened.status === "error" ? opened.error : undefined, "open");
              if (refusal) setAgentRefusal(refusal);
              return;
            }
            setAgentRefusal(null);
            agentRef.current = { sessionRoute, agentSessionId: opened.data.sessionId };
            // RT D01: let the plan surfaces read the server plan for THIS
            // lesson run (memory-only, keyed by the lesson session id).
            publishTeachingPlanSource({
              lessonSessionId: lessonRunId,
              sessionRoute,
              agentSessionId: opened.data.sessionId,
              negotiatedLevel: typeof opened.data.negotiatedLevel === "string" ? opened.data.negotiatedLevel : null,
            });
            // F06a: the typed brain-profile state from the open response.
            // Only the closed vocabulary lands; anything else stays null
            // (unknown) — never an invented "usable".
            const parsedState = parseAgentProfileState(opened.data.profileState);
            setAgentProfileState(parsedState);
            // The version chip claims a revision only for a usable profile
            // with a real numeric revision on the wire — no other source.
            const revision = opened.data.profileRevision;
            setAgentProfileRevision(
              parsedState === "usable" && typeof revision === "number" ? revision : null,
            );
          })
          .catch(() => {});
      }
    });

    // P04: a lesson this device FINISHED whose claim the server never
    // confirmed (the app was killed, or offline, inside the completion)
    // comes back before anything new is prepared: the durable intent names
    // the session and the machine claims it again. The celebration still
    // renders only from the server's summary; offline it is honestly
    // "queued". A store that cannot answer (web) prepares exactly as before.
    const pendingLookup = completionIntentStoreRef.current?.pending;
    // An EXPLICIT launch — start()/resume/start fresh from the surface, or a
    // holiday-plan item — is the learner choosing what to do next: it
    // prepares, and any pending finished lesson is set aside (it keeps
    // replaying in the background), never re-entered over their choice.
    const explicitLaunch = explicitStartRef.current || Boolean(holidayPlanItemId) || hasTodayTarget;
    explicitStartRef.current = false;
    if (!pendingLookup) {
      void prepareFresh();
    } else if (explicitLaunch) {
      const store = completionIntentStoreRef.current;
      void pendingLookup()
        .catch(() => null)
        .then((pendingSessionId) => {
          if (pendingSessionId) void store?.setAside?.(pendingSessionId).catch(() => {});
        });
      void prepareFresh();
    } else {
      void pendingLookup()
        .catch(() => null)
        .then((pendingSessionId) => {
          if (cancelled) return;
          if (!pendingSessionId) {
            void prepareFresh();
            return;
          }
          startOptsRef.current = {};
          setSystemState(null);
          setSessionId(pendingSessionId);
          void finishLessonRef.current?.(pendingSessionId);
        });
    }
    return () => {
      cancelled = true;
      prepareAbort.abort();
    };
  }, [closeAgentIfOpen, enabled, learnerId, mode, reloadKey, tutorSlug, holidayPlanItemId, entrySource, assignmentId, assignmentVersion, intakeId, objectiveGraphSkillId, openTopic, initialResumeSessionId, hasTodayTarget, targetInvalid, requestedLessonId, requestedObjectiveId, requestedGraphSkillId, taskOccurrenceId, activationCommandId]);

  // Auto read-aloud accommodation: speak each new step's prompt. This ONE
  // effect is also the auditory switch_modality mechanic (spec §2): an
  // applied re-presentation sets step.presentation.autoReadAloud, which
  // re-fires this same path once (the dependency below), never a second
  // TTS path. The simplified wording follows the same rule as the visible
  // prompt: a reading re-presentation speaks the simplePrompt it shows.
  React.useEffect(() => {
    if (!step || !speak || status !== "inStep" || stageOwnsAudio?.() || !readAloudPermitted(step)) return;
    if (!renderProfile?.readAloudAuto && !step.presentation?.autoReadAloud) return;
    const simplified = renderProfile?.simplifiedCopy || step.presentation?.simplifiedText;
    const audio = stepReadAloud(step, simplified ? step.simplePrompt ?? step.prompt : step.prompt, false, true);
    if (audio) speak(audio.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step?.id, step?.presentation?.autoReadAloud, status]);

  /**
   * P04: claim the finished lesson on the server. ONE request at a time — a
   * double tap, the retry timer, a reconnect and "Try again" all join the
   * attempt already on the wire instead of racing it (the server claims the
   * session once anyway; this keeps a flaky network from multiplying
   * requests). `background` retries keep the honest error card on screen
   * instead of flashing the saving state.
   */
  const finishLesson = React.useCallback((sid: string, opts?: { background?: boolean }): Promise<void> => {
    const scope = authorityScope.current;
    if (!opts?.background) setStatus("saving");
    if (completionInFlightRef.current) return completionInFlightRef.current;
    const run = (async () => {
      // Phase 9: the lesson complete path closes the agent session too
      // (best-effort + idempotent, so a completeError retry cannot double-close).
      if (!await closeAgentIfOpen("player_done")) return;
      let track = completionTrackRef.current;
      if (!track || track.sessionId !== sid) {
        track = { sessionId: sid, attempts: 0, savedOnDevice: false };
        completionTrackRef.current = track;
        // Write-ahead: the durable intent is recorded BEFORE the request
        // leaves, so an app kill inside the lost-response window still
        // replays the completion on relaunch. "Saved on this device" is
        // claimed only when the store read the intent back.
        const store = completionIntentStoreRef.current;
        if (store) track.savedOnDevice = await store.record(sid).catch(() => false);
      }
      track.attempts += 1;
      if (opts?.background) setCompletionSync((prev) => (prev && prev.sessionId === sid ? { ...prev, inFlight: true } : prev));
      else setCompletionSync(null);
      const done = await completeLessonShellSession(sid).catch(() => null);
      if (scope !== authorityScope.current) return;
      const discoveryGate = done?.status === "error" ? discoveryFailure(done.error) : null;
      if (discoveryGate) {
        setCompletionSync(null);
        setErrorCode(discoveryGate === "hold" ? "discovery_hold" : "discovery_unavailable");
        setStatus("error");
        return;
      }
      if (done && done.status === "success" && done.data) {
        // The server's summary IS the confirmation: only now the celebration.
        setSummary(done.data.summary);
        setRewards(done.data.rewards ?? null);
        setCompletionResult({ accountId: engagementAccountId ?? learnerId, learnerId, result: done.data });
        setCompletionSync(null);
        setErrorCode((code) => (code === "save" ? null : code));
        setStatus("complete");
        completionTrackRef.current = null;
        void completionIntentStoreRef.current?.clear(sid).catch(() => {});
        return;
      }
      const error = done && done.status === "error" ? done.error : { code: "NETWORK", message: "Network error" };
      const failure = completionSyncFromFailure(error, {
        sessionId: sid,
        attempts: track.attempts,
        savedOnDevice: track.savedOnDevice,
        online: onlineRef.current,
      });
      setCompletionSync(failure);
      setStatus("completeError");
      setErrorCode("save");
      // A definitive refusal of the REQUEST can never succeed: drop the
      // durable intent so neither the replay nor a return to this tutor keeps
      // re-sending it. A `deferred` server failure keeps its intent (the
      // server may be fixed) but sets it aside: it must never take over the
      // stage on every return while the server cannot claim it.
      if (failure.phase === "refused") void completionIntentStoreRef.current?.clear(sid).catch(() => {});
      else if (failure.phase === "deferred") void completionIntentStoreRef.current?.setAside?.(sid).catch(() => {});
    })().finally(() => {
      completionInFlightRef.current = null;
    });
    completionInFlightRef.current = run;
    return run;
  }, [closeAgentIfOpen, engagementAccountId, learnerId]);
  const finishLessonRef = React.useRef(finishLesson);
  finishLessonRef.current = finishLesson;

  // P04: reconcile a retryable completion by itself — bounded back-off while
  // online (2 s, 5 s, 15 s, 30 s, then every 60 s), at once when the
  // connectivity signal flips back online, never while offline (the durable
  // outbox, where wired, carries it across that gap and an app restart). A
  // refused completion is never auto-resent: the card's recovery decides.
  const completionOnlineRef = React.useRef(true);
  React.useEffect(() => {
    const cameBackOnline = online && !completionOnlineRef.current;
    completionOnlineRef.current = online;
    if (status !== "completeError" || !sessionId || !completionSync) return;
    if (!completionSync.retryable || completionSync.inFlight || completionSync.sessionId !== sessionId) return;
    if (!online) return;
    // P04: the machine's own resends are bounded (a reconnect still resends
    // at once); past the limit only "Try again" or the durable outbox does.
    if (!cameBackOnline && completionSync.attempts >= COMPLETION_AUTO_RETRY_LIMIT) return;
    const delay = cameBackOnline ? 0 : completionRetryDelayMs(completionSync.attempts);
    const timer = setTimeout(() => {
      void finishLesson(sessionId, { background: true });
    }, delay);
    return () => clearTimeout(timer);
  }, [completionSync, finishLesson, online, sessionId, status]);

  // ---- Offline continuity (design §3: offline is NOT a gate) --------------
  // Mirror navigator.onLine for the banner and flush the durable event outbox
  // on reconnect and on a slow interval (leftovers from earlier visits
  // included). A completion that failed offline is re-run by the completion
  // reconcile effect above the moment `online` flips back; the honest
  // completeError screen stays up until the server truly confirms.
  // D01 §1: an injected connectivity signal (native) is the `online` source;
  // the reconnect flushes the deferred agent observations exactly as the
  // window `online` event does below (the awaiting attempt's resend rides
  // the `online` state itself, further down).
  const hasInjectedConnectivity = injectedOnline !== undefined;
  React.useEffect(() => {
    if (injectedOnline === undefined) return;
    setOnline(injectedOnline);
    if (injectedOnline) void flushDeferredObservations().catch(() => {});
  }, [injectedOnline, flushDeferredObservations]);
  React.useEffect(() => {
    // React Native has a window global without DOM event methods, this
    // shared hook must not throw there (native reads `online` differently).
    if (typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    // An injected signal replaces the window events entirely.
    if (hasInjectedConnectivity) return;
    setOnline(navigator.onLine !== false);
    const flushTick = () => {
      if (navigator.onLine === false) return;
      void flushLessonShellEventOutbox(learnerId);
    };
    const handleOnline = () => {
      setOnline(true);
      flushTick();
      // C04: deferred agent observations ride the same reconnect.
      void flushDeferredObservations().catch(() => {});
      // P04: a completion waiting on the network is resent by the
      // completion reconcile effect when `online` flips (web and native
      // alike) — one path, so a reconnect can never fire two completions.
    };
    const handleOffline = () => setOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    const interval = window.setInterval(flushTick, 30_000);
    flushTick();
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.clearInterval(interval);
    };
  }, [flushDeferredObservations, hasInjectedConnectivity, learnerId]);

  // ---- Honest sync chip source (RT D1 S2/S3) -------------------------------
  // Mirror the durable outbox size: every enqueue, flush and drop notifies
  // through subscribeLessonShellOutbox, so "synced" is only ever claimed
  // over a genuinely empty queue. The try/catch keeps the hook inert where
  // a harness mocks the transport module without these exports (accessing
  // a missing mocked export throws) — pending then stays 0 and the chip
  // derives from connectivity alone.
  React.useEffect(() => {
    try {
      if (typeof pendingLessonShellEventCount !== "function") return;
      const update = () => {
        try {
          setPendingSyncCount(pendingLessonShellEventCount(learnerId));
        } catch {
          // Blocked storage reads degrade to "no queue visible", never a crash.
        }
      };
      update();
      const unsubscribe =
        typeof subscribeLessonShellOutbox === "function"
          ? subscribeLessonShellOutbox(update)
          : undefined;
      return () => {
        unsubscribe?.();
      };
    } catch {
      return;
    }
  }, [learnerId]);

  const syncState = deriveSyncState(online, pendingSyncCount);

  const advanceTo = React.useCallback((nextIndex: number | null, completed: boolean) => {
    setPhase("idle");
    setFeedback(null);
    setReveal(null);
    setRevealedHints([]);
    setAnotherWayText(null);
    setEncouragement(null);
    setShowMeText(null);
    setWorkedTogether(false);
    setAwaitingNext(false);
    setFinishArmed(false);
    // Phase 9: per-step agent bookkeeping resets with the step. The verdict
    // guard clears too, a late agent decision must never act on the step
    // the learner just left. Pending agent offers clear for the same reason
    // (a stale break/wrap-up offer must not chase the learner forward), and
    // so does an agent-presented surface, it belonged to the step it was
    // offered on; agentStatus deliberately survives, the advance status
    // line belongs to the step transition itself and expires on its own
    // timer.
    setAgentSay(null);
    setAgentBreakOffer(false);
    setAgentEndEarlyOffer(false);
    setAgentSurface(null);
    stepStartedAtRef.current = Date.now();
    lastVerdictRef.current = null;
    // C04: an attempt belongs to the step it was made on.
    pendingAttemptRef.current = null;
    attemptEpochRef.current += 1;
    if (sessionId) void writePendingAttemptSafely(pendingStoreRef.current, sessionId, null);
    // D01 §1: so does its sync state and the arguments a retry would resend.
    setAttemptSync(null);
    setLastAnswer(null);
    lastAnswerArgsRef.current = null;
    discardedKeyRef.current = null;
    if (completed || nextIndex == null) {
      if (sessionId) void finishLesson(sessionId);
      return;
    }
    stepsSinceBreakRef.current += 1;
    if (renderProfile?.breakReminders && stepsSinceBreakRef.current > 0 && stepsSinceBreakRef.current % 4 === 0) {
      setBreakNudge(true);
    }
    setStepIndex(nextIndex);
  }, [finishLesson, renderProfile?.breakReminders, sessionId]);

  const pendingAttemptCommandId = React.useCallback(async (response: Record<string, unknown>, fields?: Pick<AnswerRequest, "work" | "studio">) => {
    const scope = authorityScope.current;
    if (!sessionId || !step) return null;
    const pending = pendingAttemptRef.current ?? await pendingStoreRef.current.read(sessionId);
    if (scope !== authorityScope.current) return null;
    return pending?.stepId === step.id && pending.input === canonicalAttemptInput({ stepId: step.id, response, ...fields }) ? pending.clientEventId : null;
  }, [sessionId, step]);

  const answer = React.useCallback(
    async (response: Record<string, unknown>, inputMode: AnswerRequest["inputMode"], opts?: { hintsUsed?: number; domainResponse?: { schema: string; value: unknown }; taskBinding?: TaskBinding; commandId?: string; commandPins?: AnswerRequest["pins"]; speech?: { attemptId: string; digest: string }; work?: NonNullable<AnswerRequest["work"]>; studio?: NonNullable<AnswerRequest["studio"]> }) => {
      const scope = authorityScope.current;
      // Fix 7: consumed on entry whatever happens next, so the mark never
      // leaks onto a later send.
      const submittedAt = Date.now();
      const hookResend = hookResendRef.current;
      hookResendRef.current = false;
      // C03: a refused send is NOT "no verdict landed" — the renderer gets
      // the not-sent sentinel (a no-op), never the offline state (null).
      if (!sessionId || !step) return answerNotSent("no_session");
      if (awaitingNext) return answerNotSent("awaiting_next");
      if (busyRef.current) return answerNotSent("busy");
      engagement.meaningfulInteraction("answer_submitted");
      busyRef.current = true;
      // D01 §1 (fix 5): snapshot the discard generation on entry — a discard
      // that lands while this send is still awaiting the device record below
      // is detected before the state turns `pending`.
      const discardGen = discardGenRef.current;
      try {
        // Fix 6: a live send overtakes any remembered attempt still being read.
        attemptEpochRef.current += 1;
        // One attempt key for the whole verdict: the answer request carries
        // it, the server commits the verdict receipt under `<key>:verdict`
        // and returns that receipt, and the agent observation below cites
        // it. C04: a resubmission of the SAME attempt (same step, same
        // response) after a lost response reuses the pending key — the
        // server then replays the committed verdict + receipt and never
        // scores a second attempt. A different response is a new attempt
        // and mints a new key.
        const input = canonicalAttemptInput({
          stepId: step.id,
          response,
          ...(opts?.work ? { work: opts.work } : {}),
          ...(opts?.studio ? { studio: opts.studio } : {}),
        });
        // C04 fix 1: a fresh hook instance (app restart / remount after a
        // lost response) rebinds to the attempt this session remembered on
        // the device, so the resubmission of the same work is still the
        // same attempt on the server.
        const pendingAttempt = pendingAttemptRef.current ?? (await readPendingAttemptSafely(pendingStoreRef.current, sessionId));
        const clientEventId =
          pendingAttempt && pendingAttempt.stepId === step.id && pendingAttempt.input === input
            ? pendingAttempt.clientEventId
            : opts?.commandId ?? eid();
        // D01 §1 (fix 6): the request metadata rides on the record (not on
        // the key's binding) so a fresh instance can resend the SAME attempt
        // by itself after a tab restore / app restart.
        pendingAttemptRef.current = {
          stepId: step.id,
          input,
          clientEventId,
          inputMode,
          hintsUsed: Math.max(revealedHints.length, opts?.hintsUsed ?? 0),
          ...(opts?.work ? { work: opts.work } : {}),
          ...(opts?.studio ? { studio: opts.studio } : {}),
        };
        // B10: only the receipt reference rides on the record; raw speech/transcript never do.
        if (opts?.speech) pendingAttemptRef.current.speech = { attemptId: opts.speech.attemptId, digest: opts.speech.digest };
        // Remembered BEFORE the request leaves: the lost-response window
        // opens the moment it is sent, and a restart inside it must find it.
        await writePendingAttemptSafely(pendingStoreRef.current, sessionId, pendingAttemptRef.current);
        // D01 §1: the exact send, kept so `retryAnswer` resends the SAME
        // attempt; the sync state starts `pending` (renders nothing) and
        // counts resends of this key. "Saved on this device" is claimed only
        // when the device record really holds this key (read back, never
        // assumed from the write).
        lastAnswerArgsRef.current = { response, inputMode, opts };
        const previousSync = attemptSyncRef.current;
        const retries = previousSync && previousSync.attemptKey === clientEventId ? previousSync.retries + 1 : 0;
        // D01 §1 (fix 7): an attempt rebuilt from the device record (no scene
        // renderer holds its snapshot) keeps its mark across the hook's OWN
        // resends of the same key, so the card keeps presenting it whatever
        // the scene's ownership; a renderer sending the same work itself
        // holds the snapshot again, and a fresh attempt never carries it.
        const restored = hookResend && !!previousSync && previousSync.attemptKey === clientEventId && previousSync.restored === true;
        const savedOnDevice =
          (await readPendingAttemptSafely(pendingStoreRef.current, sessionId))?.clientEventId === clientEventId;
        // D01 §1 (fix 5): "Change my answer" landed while this send was still
        // awaiting the device record (before `pending` rendered, so the
        // renderer could not know a resend was starting). The discard ran
        // against the previous phase and cleared the exact send, and the
        // line above re-armed it — so forget it again and remember the key
        // as discarded: a send that fails then leaves nothing to resend
        // (below), and one that lands stays committed (the server scored it).
        if (discardGenRef.current !== discardGen) {
          discardedKeyRef.current = clientEventId;
          lastAnswerArgsRef.current = null;
        }
        // D01 §1 (fix 5): a new send supersedes a stale answer failure — the
        // legacy "did not save" line must never speak while the answer IS
        // being sent (the failure branch re-sets the code if this send is
        // lost too; a landed verdict clears it as before).
        setErrorCode((code) => (code === "answer" ? null : code));
        setAttemptSync({ phase: "pending", attemptKey: clientEventId, stepId: step.id, retries, ...(restored ? { restored: true } : {}) });
        const result = await answerLessonShellStep(sessionId, {
          stepId: step.id,
          response,
          hintsUsed: Math.max(revealedHints.length, opts?.hintsUsed ?? 0),
          inputMode,
          clientEventId,
          ...clientTimingForStep(stepStartedAtRef.current),
          // D02/D03: a domain surface's structured response — persisted
          // verbatim; unscored while the schema has no scorer.
          ...(opts?.domainResponse ? { domainResponse: opts.domainResponse } : {}),
          // Pin the support plan the learner was actually rendering, so a
          // mid-session profile change is attributed, never back-applied.
          ...(opts?.commandPins ? { pins: opts.commandPins } : supportsRef.current ? { pins: { supportsRevision: supportsRef.current.revision } } : {}),
          ...(opts?.taskBinding ? { taskBinding: opts.taskBinding } : {}),
          ...(opts?.speech ? { speech: { attemptId: opts.speech.attemptId, digest: opts.speech.digest } } : {}),
          ...(opts?.work ? { work: opts.work } : {}),
          ...(opts?.studio ? { studio: opts.studio } : {}),
        });
        if (scope !== authorityScope.current) return answerNotSent("no_session");
        if (result.status !== "success" || !result.data) {
          const answerCode = answerFailureCode(result.error);
          setHomeworkRefusalCurrent(answerCode === "stale_work_revision" ? answerFailureCurrent(result.error) : null);
          if (answerCode === "stale_work_revision" || answerCode === "unknown_work_step" || answerCode === "step_check_action_not_offered" || answerCode === "invalid_step_check") {
            void refreshTaskSupportState(sessionId);
          }
          const discoveryGate = discoveryFailure(result.error);
          if (discoveryGate) {
            setErrorCode(discoveryGate === "hold" ? "discovery_hold" : "discovery_unavailable");
            setStatus("error");
            setAttemptSync(null);
            return null;
          }
          // D01 §1 (fix 4): the learner discarded THIS attempt while it was
          // on the wire ("Change my answer" during the reconnect resend) and
          // the send did not land: there is nothing to resend and no failure
          // to show — a later reconnect must not send the abandoned work.
          // The pending key stays bound to its scoped input (C04), so the
          // same work, if re-submitted, still goes out under the same key.
          if (discardedKeyRef.current === clientEventId) {
            discardedKeyRef.current = null;
            setAttemptSync(null);
            return null;
          }
          // D01 §1: offline → awaiting (resent on reconnect); online → a
          // retryable failure the learner resends with the same key. A key
          // the server refused for good is no longer "saved on this device".
          setAttemptSync(
            attemptSyncFromFailure(result.error, {
              attemptKey: clientEventId,
              stepId: step.id,
              retries,
              online: onlineRef.current,
              savedOnDevice: savedOnDevice && !isAttemptKeyReused(result.error),
              restored,
            }),
          );
          // Answers are never silently queued: the verdict drives the UI, so
          // the learner keeps their response on screen and simply retries —
          // with the SAME attempt key (kept pending above), so a commit that
          // did land is replayed, one that failed (answer_not_saved) is
          // retried, and neither is scored twice. The one exception is the
          // server refusing the key as already spent on a different attempt:
          // that key can never land, so the next submission is a fresh one.
          if (isAttemptKeyReused(result.error)) {
            pendingAttemptRef.current = null;
            void writePendingAttemptSafely(pendingStoreRef.current, sessionId, null);
          } else if (!answerFailureRetryable(result.error) && pendingAttemptRef.current) {
            // D01 §1 (fix 6): a DEFINITIVE refusal (404 / 403 / 400 / a 409
            // other than the key refusals — the server answered, committed
            // nothing, and will answer the same way again) is remembered ON
            // the record: the key stays bound (C04: a later resubmission of
            // the same work still reuses it), but nothing awaits, so a
            // restart must never re-present a refused attempt as "awaiting
            // check" or resend it by itself (the card's exit is the recovery).
            pendingAttemptRef.current = { ...pendingAttemptRef.current, refused: true };
            void writePendingAttemptSafely(pendingStoreRef.current, sessionId, pendingAttemptRef.current);
          }
          // task-support@v1 §16: a stale binding recorded nothing. Re-read
          // the session so the surface re-binds; never resend this body.
          if (isStaleTaskBinding(result.error)) {
            setAttemptSync(null);
            void refreshTaskSupportState(sessionId);
            return answerNotSent("stale_task_binding");
          }
          // A raw transport message ("Network error") is not kid-facing copy,
          // which is why only a CODE leaves this hook.
          setErrorCode("answer");
          // C03: scene renderers read this as "no verdict landed" and show
          // the work as awaiting verification, never as a win.
          return null;
        }
        setHomeworkRefusalCurrent(null);
        const verdict: AnswerResponse = result.data;
        if (opts?.commandId) stageAttemptReceipt({ commandId: opts.commandId, ref: { sessionId, problemId: step.id, revision: opts.commandPins?.planVersion ?? 0 } }, verdict);
        pendingAttemptRef.current = null;
        void writePendingAttemptSafely(pendingStoreRef.current, sessionId, null);
        const interpretation = verdict.responseInterpretation;
        const uninterpretableNumber =
          interpretation?.version === "numeric-interpretation/v1" &&
          interpretation.status !== "valid";
        const unscoredSpeech =
          interpretation?.version === "speech-interpretation/v1" &&
          interpretation.status === "unscored";
        // An answer given while a REQUIRED support was unavailable is an
        // access barrier: never a miss, never stars/mastery, never a reteach.
        const accessBarrier = Boolean(verdict.accessBarrier && verdict.accessBarrier.supportKeys.length > 0);
        const nonJudgmentalInterpretation = uninterpretableNumber || unscoredSpeech || accessBarrier;
        // D01 §1 (fix 4): a discarded attempt whose send DID land is a
        // committed attempt like any other (the server scored it); the
        // discard only ever cancels a resend, never a receipt.
        if (discardedKeyRef.current === clientEventId) discardedKeyRef.current = null;
        setErrorCode(null);
        // D01 §1: "saved" / "verified" only from the receipt and verdict
        // fields the server returned (null when this runtime sent none).
        setAttemptSync(attemptSyncFromVerdict(verdict, { attemptKey: clientEventId, stepId: step.id, retries }));
        // Fix 8: the verdict of a restored attempt the hook resent ITSELF
        // carries the mark, so a Stage holding no snapshot (a tab restore /
        // app restart) still renders it; a live send's verdict never does.
        setLastAnswer({ ...(!restored && !hookResend ? { submittedAt } : {}), attemptKey: clientEventId, verdict, ...(restored ? { restored: true } : {}) });
        if (!nonJudgmentalInterpretation) {
          setStars(verdict.stars);
          setMasteryEst(verdict.masteryEst);
        }
        // D05 §16: the verdict's progress rows replace the prepare snapshot.
        const verdictProgress = (verdict as unknown as { progress?: typeof entryProgress }).progress;
        if (verdictProgress && !nonJudgmentalInterpretation) setEntryProgress(verdictProgress);
        if (verdict.usage) {
          setUsage((prev) => ({
            remainingSeconds: verdict.usage!.remainingSeconds,
            weeklyLimitSeconds: prev?.weeklyLimitSeconds ?? null,
            resetsAt: prev?.resetsAt ?? null,
            exhausted: verdict.usage!.exhausted,
          }));
        }
        const engineAppliedReplacementSteps = Boolean(verdict.replacementSteps && lesson);
        if (verdict.replacementSteps && lesson && !nonJudgmentalInterpretation) {
          setLesson(applyReplacementSteps(lesson, stepIndex, verdict.replacementSteps));
        }
        setFeedback(verdict.feedback);
        setWorkedTogether(verdict.result === "correct" && verdict.practice === "guided");
        // Server-authorized reveal: present only on a support verdict, and
        // absent from older verdicts, which a renderer treats as null.
        setReveal(verdict.reveal ?? null);
        if (verdict.revealHint) setRevealedHints((prev) => (prev.includes(verdict.revealHint!) ? prev : [...prev, verdict.revealHint!]));
        if (verdict.revealAnotherWay) setAnotherWayText(verdict.revealAnotherWay);
        // ---- Agentic observation (Phase 9): one typed observation per
        // answer verdict on guided/check beats, built ONLY from state the
        // shell already tracks. Fire-and-forget, the verdict UI above is
        // already settled and never waits on the agent.
        // TAP-12: the agent applier's guard input, the deterministic
        // verdict for the step still on stage, including whether the
        // engine's own ADAPT/RETEACH continuation was applied above.
        // Recorded BEFORE the observation fires so the decision that comes
        // back is judged against the verdict that prompted it.
        lastVerdictRef.current = nonJudgmentalInterpretation
          ? null
          : { result: verdict.result, engineAppliedReplacementSteps };
        if (lesson && !nonJudgmentalInterpretation) {
          observeForAgent({
            step,
            stepIndex,
            totalSteps: lesson.steps.length,
            response,
            // The durable-verdict receipt (A06): the server resolves it to
            // the verdict row it wrote for this submission and derives every
            // verdict-shaped signal itself; nothing client-scored is sent.
            // C04: the receipt the SERVER returned (original or replayed)
            // is cited verbatim; only a runtime that predates durable
            // receipts leaves the client to name `<key>:verdict` itself.
            receipt: verdict.receipt
              ? {
                  kind: "lesson_shell_step",
                  lessonSessionId: verdict.receipt.lessonSessionId,
                  stepId: verdict.receipt.stepId,
                  clientEventId: verdict.receipt.clientEventId,
                  receiptId: verdict.receipt.receiptId,
                }
              : {
                  kind: "lesson_shell_step",
                  lessonSessionId: sessionId,
                  stepId: step.id,
                  clientEventId: `${clientEventId}:verdict`,
                },
          });
        }
        if (uninterpretableNumber || accessBarrier) {
          pendingAdvanceRef.current = null;
          setPhase("idle");
          setAwaitingNext(false);
          setFinishArmed(false);
          return verdict;
        }
        if (!unscoredSpeech && verdict.result === "incorrect") {
          setPhase("wrong");
          setHintsUsedTotal((h) => h + (verdict.revealHint ? 1 : 0));
          return verdict; // retry same step, no advance
        }
        if (verdict.advance === false) {
          pendingAdvanceRef.current = null;
          setPhase("idle");
          setAwaitingNext(false);
          setFinishArmed(false);
          return verdict;
        }
        setPhase(unscoredSpeech ? "accepted" : verdict.result === "correct" ? "right" : verdict.result === "support" ? "support" : "accepted");
        pendingAdvanceRef.current = { nextIndex: verdict.nextStepIndex, completed: verdict.completed };
        setAwaitingNext(true);
        // P04: the SERVER said this verdict completes the lesson — the armed
        // Next finishes it (surfaces mark that; no answer key involved).
        setFinishArmed(Boolean(verdict.completed));
        // The server's verdict, handed back so a scene renderer can render
        // correctness / credited success / solve-together from it (C03).
        return verdict;
      } finally {
        busyRef.current = false;
      }
    },
    [awaitingNext, engagement.meaningfulInteraction, lesson, observeForAgent, refreshTaskSupportState, revealedHints.length, sessionId, step, stepIndex],
  );

  // D01 §1: resend the lost attempt — same response ⇒ `answer` reuses the
  // pending key ⇒ the server replays or commits ONE attempt. Nothing to
  // resend (no send yet, or the step advanced) is the not-sent sentinel.
  const retryAnswer = React.useCallback(async () => {
    const args = lastAnswerArgsRef.current;
    const sync = attemptSyncRef.current;
    if (!args || !sync || (sync.phase !== "failed" && sync.phase !== "awaiting")) return answerNotSent("no_session");
    // Fix 7: the hook's own resend keeps a restored attempt's mark (consumed
    // on entry by `answer()`).
    hookResendRef.current = true;
    return answer(args.response, args.inputMode, args.opts);
  }, [answer]);

  // D01 §1: the learner walked away from the unverified work ("Change my
  // answer" on a scene): nothing to resend any more, and no failure to show.
  // Fix 4: the discard also counts while the attempt's resend is still on
  // the wire (`pending` — the reconnect resend of the same key): the exact
  // send is forgotten now, and the in-flight key is remembered so that a
  // failure of that send clears the state instead of re-arming the
  // reconnect with work no longer on the board. A verdict that does land
  // stays committed (the server scored it; nothing is hidden).
  const discardAttempt = React.useCallback(() => {
    // Fix 5: every discard bumps the generation, whatever the phase, so a
    // send already inside `answer()` but not yet `pending` sees it too.
    discardGenRef.current += 1;
    const sync = attemptSyncRef.current;
    if (!sync || (sync.phase !== "failed" && sync.phase !== "awaiting" && sync.phase !== "pending")) return;
    lastAnswerArgsRef.current = null;
    if (sync.phase === "pending") {
      discardedKeyRef.current = sync.attemptKey;
      return;
    }
    setAttemptSync(null);
    setErrorCode((code) => (code === "answer" ? null : code));
  }, []);

  // The reconnect resends, with the same key, an attempt that was waiting
  // for the network (`awaiting`) AND a retryable loss that landed while
  // online (`failed`, retryable, not a 409 key refusal): the surface presents
  // that loss as "awaiting check … once you're back online" the moment the
  // device goes offline, and the promise is kept here — one rule for web
  // and native (D01 §1 R1). A failure while online, with no flip, waits for
  // the learner's own tap; a server refusal is never auto-resent.
  const retryAnswerRef = React.useRef(retryAnswer);
  retryAnswerRef.current = retryAnswer;
  // Fix 6: the same rule also runs when a remembered attempt was re-presented
  // as awaiting on prepare/resume (`attemptResendTick`) — the hook may have
  // mounted online, so no flip would otherwise keep the card's promise.
  React.useEffect(() => {
    if (presentationOwned.current) return;
    if (!online) return;
    const sync = attemptSyncRef.current;
    const resendable =
      sync?.phase === "awaiting" ||
      (sync?.phase === "failed" && sync.retryable && !isAttemptKeyRefusal(sync.code));
    if (!resendable) return;
    void retryAnswerRef.current();
  }, [online, attemptResendTick]);

  const next = React.useCallback(() => {
    const pending = pendingAdvanceRef.current;
    if (!pending) return;
    pendingAdvanceRef.current = null;
    advanceTo(pending.nextIndex, pending.completed);
  }, [advanceTo]);

  const stuck = React.useCallback(async (): Promise<StuckSupport | null> => {
    if (!sessionId || !step || supportPendingRef.current !== null) return null;
    engagement.meaningfulInteraction("support_used");
    const requestedStepId = step.id;
    supportPendingRef.current = "hint";
    setSupportPending("hint");
    // Deliberately LIVE (not durable-queued): the server's response carries
    // the next support rung the learner sees right now. Replaying a queued
    // hint_requested later would advance the server ladder invisibly and
    // charge hints nobody saw. Offline, the tap simply does nothing and the
    // banner explains why.
    try {
      const result = await sendLessonShellEvent(sessionId, {
        eventType: "hint_requested",
        stepId: requestedStepId,
        clientEventId: eid(),
      });
      if (supportStepIdRef.current !== requestedStepId) return null;
      if (result.status === "success" && result.data) {
        if (!result.data.support) {
          setSupportNotice({ control: "hint", kind: "none_available" });
          return null;
        }
        const support = result.data.support;
        setSupportNotice(null);
        setHintsUsedTotal((h) => h + (support.kind === "encourage" ? 0 : 1));
        if (support.kind === "another_way") setAnotherWayText(support.text);
        else if (support.kind === "show_me") setShowMeText(support.text);
        else if (support.kind === "encourage") setEncouragement(support.text);
        else setRevealedHints((prev) => (prev.includes(support.text) ? prev : [...prev, support.text]));
        return { kind: support.kind, text: support.text };
      }
      setSupportNotice({
        control: "hint",
        kind: !online || (typeof navigator !== "undefined" && navigator.onLine === false) ? "offline" : "failed",
      });
      return null;
    } catch {
      if (supportStepIdRef.current === requestedStepId) {
        setSupportNotice({
          control: "hint",
          kind: !online || (typeof navigator !== "undefined" && navigator.onLine === false) ? "offline" : "failed",
        });
      }
      return null;
    } finally {
      supportPendingRef.current = null;
      setSupportPending(null);
    }
  }, [engagement.meaningfulInteraction, online, sessionId, step]);

  /** A method becomes current only when the server acknowledges that method. */
  const setResponseMethod = React.useCallback(
    async (method: ResponseMethod) => {
      const request = ++responseMethodRequest.current;
      if (!sessionId) {
        setResponseMethodSaved(false);
        return;
      }
      try {
        const result = await setLessonShellResponseMethod(sessionId, method, eid());
        if (responseMethodRequest.current !== request || responseMethodSession.current !== sessionId) return;
        const accepted = result.status === "success" && result.data?.accepted === true && result.data.method === method;
        if (accepted) {
          if (method !== responseMethod) trackLearnerEvent("response_method_changed", { ...(responseMethod ? { from: responseMethod } : {}), to: method });
          setResponseMethodState(method);
        }
        setResponseMethodSaved(accepted);
      } catch {
        if (responseMethodRequest.current === request && responseMethodSession.current === sessionId) setResponseMethodSaved(false);
      }
    },
    [sessionId, responseMethod],
  );

  const anotherWay = React.useCallback(async (): Promise<StuckSupport | null> => {
    if (!sessionId || !step || supportPendingRef.current !== null) return null;
    engagement.meaningfulInteraction("support_used");
    const requestedStepId = step.id;
    supportPendingRef.current = "another_way";
    setSupportPending("another_way");
    // C03 fix-3: the alternate representation is SERVED by the server from
    // the stored step (the wire step carries `hasAnotherWay` only) and
    // charged as one support rung, so — like `stuck` — this is LIVE, never
    // durable-queued: a replay later would charge a rung nobody saw.
    try {
      const result = await sendLessonShellEvent(sessionId, {
        eventType: "another_way_requested",
        stepId: requestedStepId,
        clientEventId: eid(),
      });
      if (supportStepIdRef.current !== requestedStepId) return null;
      if (result.status === "success" && result.data) {
        if (!result.data.support) {
          setSupportNotice({ control: "another_way", kind: "none_available" });
          return null;
        }
        const support = result.data.support;
        setSupportNotice(null);
        setHintsUsedTotal((h) => h + 1);
        setAnotherWayText(support.text);
        return { kind: support.kind, text: support.text };
      }
      setSupportNotice({
        control: "another_way",
        kind: !online || (typeof navigator !== "undefined" && navigator.onLine === false) ? "offline" : "failed",
      });
      return null;
    } catch {
      if (supportStepIdRef.current === requestedStepId) {
        setSupportNotice({
          control: "another_way",
          kind: !online || (typeof navigator !== "undefined" && navigator.onLine === false) ? "offline" : "failed",
        });
      }
      return null;
    } finally {
      supportPendingRef.current = null;
      setSupportPending(null);
    }
  }, [engagement.meaningfulInteraction, online, sessionId, step]);

  const recordReadAloud = React.useCallback((scope: NonNullable<ReadAloudOptions["scope"]>) => {
    if (sessionId && step?.id && readAloudPermitted(step)) {
      void sendLessonShellEventDurable(sessionId, {
        eventType: "read_aloud_requested",
        stepId: step.id,
        payload: { scope },
        clientEventId: eid(),
      }, learnerId);
    }
  }, [learnerId, sessionId, step]);

  const readAloud = React.useCallback(
    (text: string, opts?: ReadAloudOptions) => {
      if (!speak || !text.trim() || !readAloudPermitted(step)) return;
      speak(text, opts?.lang ? { lang: opts.lang } : undefined);
      recordReadAloud(opts?.scope ?? stageReadAloudScope(step, text));
    },
    [recordReadAloud, speak, step],
  );

  const sendBreak = React.useCallback(async (kind: "break_started" | "break_ended") => {
    if (!sessionId) {
      setBreakSync("failed");
      return;
    }
    let transition = breakTransitionRef.current;
    if (!transition || transition.sessionId !== sessionId || transition.kind !== kind) {
      transition = { sessionId, kind, clientEventId: eid(), stepId: step?.id };
      breakTransitionRef.current = transition;
    }
    setBreakSync(undefined);
    const attempt = ++breakAttemptRef.current;
    const result = await sendBreakTransition({ ...transition, accountId: learnerId });
    if (breakTransitionRef.current === transition && breakAttemptRef.current === attempt) setBreakSync(result);
  }, [learnerId, sessionId, step?.id]);

  const startBreak = React.useCallback(async () => {
    const isRetry = breakTransitionRef.current?.sessionId === sessionId && breakTransitionRef.current?.kind === "break_started";
    engagement.pause("break");
    setOnBreak(true);
    setBreakNudge(false);
    if (!isRetry) setBreaks((b) => b + 1);
    stepsSinceBreakRef.current = 0;
    await sendBreak("break_started");
  }, [engagement.pause, sendBreak, sessionId]);

  const endBreak = React.useCallback(async () => {
    engagement.resume("break");
    setOnBreak(false);
    await sendBreak("break_ended");
  }, [engagement.resume, sendBreak]);

  const exitAndSave = React.useCallback(async () => {
    engagement.pause("exit");
    setSaveForReturn(null);
    const result: SaveForReturn = sessionId ? await pauseForReturn(sessionId) : { state: "refused", code: "NO_SESSION" };
    setSaveForReturn(result);
    if (result.state === "confirmed") closeAgentIfOpen("abandoned");
    return result;
  }, [closeAgentIfOpen, engagement.pause, sessionId]);

  // Keep the agent applier pointed at the CURRENT shell actions (render
  // assignment, the same pattern as statusRef below). This exists because
  // applyAgentAction is declared before next; the agent must reuse that
  // exact flow, never a parallel implementation. (startBreak/exitAndSave
  // left this ref with the confirm-first offers: the agent no longer
  // triggers them, only the learner's dialog answer does.)
  agentShellActionsRef.current = { next };

  // ---- Agent offer confirmations (design: AIVO Learner Shell spec §2) ----
  // The agent may only OFFER a break or an early wrap-up; these callbacks
  // are the learner's explicit answers, and they reuse the EXISTING flows.
  const acceptAgentBreak = React.useCallback(() => {
    setAgentBreakOffer(false);
    void startBreak().catch(() => {});
  }, [startBreak]);

  const declineAgentBreak = React.useCallback(() => {
    setAgentBreakOffer(false);
    // Honor the decline for the rest of this step, the applier refuses
    // repeat offer_break actions with "learner_declined".
    declinedBreakStepRef.current = stepIndexRef.current;
  }, []);

  const confirmAgentEndEarly = React.useCallback(() => {
    // Clears the offer only; the CALLER runs the existing exit flow
    // including navigation (LessonShellClient.handleExit) so the learner
    // is never left on a stale stage.
    setAgentEndEarlyOffer(false);
  }, []);

  const declineAgentEndEarly = React.useCallback(() => {
    setAgentEndEarlyOffer(false);
  }, []);

  /** "Back to my step": clearing the surface puts the SAME lesson step back
   *  on stage, nothing about the step, cursor or scoring ever moved. */
  const dismissAgentSurface = React.useCallback(() => {
    setAgentSurface(null);
  }, []);

  const logChat = React.useCallback(
    (message: string) => {
      if (!sessionId) return;
      void sendLessonShellEventDurable(sessionId, {
        eventType: "chat_message",
        stepId: step?.id,
        payload: { length: message.length },
        clientEventId: eid(),
      }, learnerId);
    },
    [learnerId, sessionId, step?.id],
  );

  const voiceFallback = React.useCallback(() => {
    if (!sessionId) return;
    void sendLessonShellEventDurable(sessionId, {
      eventType: "voice_fallback_used",
      stepId: step?.id,
      clientEventId: eid(),
    }, learnerId);
  }, [learnerId, sessionId, step?.id]);

  /**
   * LearnerEvent stream sink (Session 4): stage_* events, persisted per session.
   *
   * C04: the `/event` routes accept the CLIENT vocabulary only
   * (`CLIENT_SHELL_EVENT_TYPES`); a runtime-owned type (`scaffold_applied`,
   * `response_submitted`, the verdicts, lifecycle rows) is a guaranteed 400
   * that the durable sender never queues. A component emitting one is a
   * defect in that component, so it is refused here — loudly in development,
   * silently in production — instead of being cast past the wire type and
   * posted for the server to refuse and the `void` to drop.
   */
  const stageEvent = React.useCallback(
    (type: string, payload: Record<string, string | number | boolean>) => {
      if (!sessionId) return;
      if (type.startsWith("stage_")) engagement.meaningfulInteraction("stage_input");
      if (!isClientShellEventType(type)) {
        if (process.env.NODE_ENV !== "production") {
          console.warn(`[lesson-shell] learner event "${type}" is not a client-postable shell event type; not sent`);
        }
        return;
      }
      void sendLessonShellEventDurable(sessionId, {
        eventType: type,
        stepId: step?.id,
        payload,
        clientEventId: eid(),
      }, learnerId);
    },
    [engagement.meaningfulInteraction, learnerId, sessionId, step?.id],
  );

  // ---- Explainer slice (ADR 0017) -----------------------------------------
  // Events are engagement-only, idempotent on clientEventId, and can never
  // fail the learner: a failed POST hands the event to the durable outbox
  // (the injected one when wired, mobile's SecureStore queue, else the web
  // localStorage outbox) and the UI proceeds, with no fake server confirmation.
  const explainerRef = React.useRef(explainer);
  explainerRef.current = explainer;
  const sendExplainerEventSafe = React.useCallback(
    (eventType: string, payload: Record<string, unknown>) => {
      const ex = explainerRef.current;
      if (!sessionId || !ex) return;
      const body: ExplainerEventBody = {
        eventType,
        explainerId: ex.explainerId,
        payload: { ...payload, surface: explainerSurface },
        clientEventId: eid(),
      };
      const handOff = () => {
        if (queueExplainerEvent) void queueExplainerEvent(sessionId, body).catch(() => {});
        else queueLessonShellExplainerEvent(sessionId, body, learnerId);
      };
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        handOff();
        return;
      }
      void sendLessonShellExplainerEvent(sessionId, body).then(
        (result) => {
          if (result.status === "success" && result.data?.playback) {
            setExplainer((prev) => (prev ? { ...prev, playback: result.data!.playback } : prev));
          } else {
            handOff();
          }
        },
        () => handOff(),
      );
    },
    [explainerSurface, learnerId, queueExplainerEvent, sessionId],
  );

  const beginExplainer = React.useCallback(() => {
    setExplainerView("playing");
    sendExplainerEventSafe("explainer_played", { positionBucket: 0 });
  }, [sendExplainerEventSafe]);

  const completeExplainer = React.useCallback(
    (stats: { watchedPct: number; speedUsed: number; captionsOn: boolean }) => {
      setExplainerView("completed");
      sendExplainerEventSafe("explainer_completed", {
        watchedPct: Math.max(0, Math.min(100, Math.round(stats.watchedPct))),
        speedUsed: stats.speedUsed,
        captionsOn: stats.captionsOn,
      });
    },
    [sendExplainerEventSafe],
  );

  const skipExplainer = React.useCallback(
    (fromState: "offer" | "playing" | "paused", positionBucket = 0) => {
      setExplainerView("settled");
      // C03: the REAL playhead bucket travels with the skip (offer skips are
      // at 0 by construction), never a constant 0 that reads as "unreached".
      const bucket = Number.isFinite(positionBucket) ? Math.max(0, Math.floor(positionBucket)) : 0;
      sendExplainerEventSafe("explainer_skipped", { fromState, positionBucket: bucket });
    },
    [sendExplainerEventSafe],
  );

  const replayExplainer = React.useCallback(
    (kind: "full" | "10s" | "in_lesson") => {
      setExplainerView("playing");
      sendExplainerEventSafe("explainer_replayed", { kind });
    },
    [sendExplainerEventSafe],
  );

  const closeExplainer = React.useCallback(() => {
    setExplainerView((view) => (view === "playing" ? "offer" : view));
  }, []);

  const logExplainerEvent = React.useCallback(
    (eventType: string, payload: Record<string, unknown>) => {
      sendExplainerEventSafe(eventType, payload);
    },
    [sendExplainerEventSafe],
  );

  const start = React.useCallback((opts?: { resumeSessionId?: string; startFresh?: boolean }) => {
    startOptsRef.current = opts ?? {};
    explicitStartRef.current = true;
    setReloadKey((k) => k + 1);
  }, []);

  const retryCompletion = React.useCallback(() => {
    if (sessionId && status === "completeError") void finishLesson(sessionId);
  }, [finishLesson, sessionId, status]);

  const setAsideCompletion = React.useCallback(() => {
    const sid = completionSync?.sessionId ?? sessionId;
    if (!sid || status !== "completeError") return;
    // Stop the machine's own resends for this lesson; the durable intent
    // stays queued (background replay + server sweeper), set aside so a
    // return to this tutor prepares a new lesson.
    setCompletionSync(null);
    completionTrackRef.current = null;
    void completionIntentStoreRef.current?.setAside?.(sid).catch(() => {});
  }, [completionSync?.sessionId, sessionId, status]);

  const reportedSupportRef = React.useRef<Set<string>>(new Set());
  const reportSupport = React.useCallback<LessonSessionView["reportSupport"]>(
    (supportKey, state, cause) => {
      const plan = supportsRef.current;
      if (!sessionId || !plan) return;
      const stepId = lesson?.steps[stepIndex]?.id;
      // presented/restored are reported once per step; used/unavailable every time.
      const dedupe = `${plan.revision}:${supportKey}:${state}:${stepId ?? ""}`;
      if ((state === "presented" || state === "restored") && reportedSupportRef.current.has(dedupe)) return;
      reportedSupportRef.current.add(dedupe);
      void reportSupportDelivery(sessionId, {
        supportKey,
        state,
        ...(state === "unavailable" ? { cause: cause ?? "other_system_fault" } : {}),
        ...(stepId ? { stepId } : {}),
        supportsRevision: plan.revision,
        clientEventId: `sup-${supportKey}-${state}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      }).catch(() => {});
    },
    [sessionId, lesson, stepIndex],
  );
  const reportDiscoveryFailure = React.useCallback<LessonSessionActions["reportDiscoveryFailure"]>((error) => {
    const gate = discoveryFailure(error);
    if (!gate) return false;
    setErrorCode(gate === "hold" ? "discovery_hold" : "discovery_unavailable");
    setStatus("error");
    return true;
  }, []);
  const clientCapabilitiesRef = React.useRef(options.clientCapabilities);
  clientCapabilitiesRef.current = options.clientCapabilities;
  const reconcileSupports = React.useCallback(async () => {
    if (!sessionId) return;
    const res = await reconcileLessonSupports(sessionId, {
      clientCapabilities: { ...detectClientCapabilities(), ...clientCapabilitiesRef.current },
    });
    const notice = reconcileNotice(res);
    setSupportsNotice(notice);
    if (!notice && res.status === "success" && res.data?.supports) setSupports(res.data.supports);
  }, [sessionId]);
  const requestTaskSupport = React.useCallback<LessonSessionActions["requestTaskSupport"]>(
    async (input) => {
      if (!sessionId) return { kind: "unavailable" };
      engagement.meaningfulInteraction("support_used");
      const r = await requestLessonShellTaskSupport(sessionId, { ...input, requestId: newTaskRequestId() });
      if (r.status === "success" && r.data?.accepted) return { kind: "served", served: r.data };
      if (isStaleTaskBinding(r.error)) {
        void refreshTaskSupportState(sessionId);
        return { kind: "stale" };
      }
      return { kind: "unavailable" };
    },
    [engagement.meaningfulInteraction, sessionId, refreshTaskSupportState],
  );

  const teachingEvent = React.useCallback<LessonSessionView["teachingEvent"]>(
    (eventType, stepId, payload = {}) => {
      if (!sessionId) return;
      const checked = validateTeachingEvent(eventType, stepId, payload);
      if (!checked.ok) {
        if (process.env.NODE_ENV !== "production") {
          console.warn(`[lesson-shell] teaching event "${eventType}" not sent: ${checked.issues.join("; ")}`);
        }
        return;
      }
      setTeaching((prev) => {
        const ledger = applyTeachingEvent(
          teachingLedgerOf({ teaching: prev ? { variant: prev.teachingVariant, cursor: prev.teachingCursor, assistance: prev.teachingAssistance } : undefined }),
          eventType,
          stepId,
          checked.payload,
          new Date().toISOString(),
        );
        return { teachingVariant: ledger.variant, teachingCursor: ledger.cursor, teachingAssistance: ledger.assistance };
      });
      const body: ShellEventInput = {
        eventType,
        ...(stepId ? { stepId } : {}),
        payload: checked.payload,
        clientEventId: eid(),
      };
      if (!queueShellEvent) {
        void sendLessonShellEventDurable(sessionId, body, learnerId);
        return;
      }
      // Every event goes through the FIFO outbox, so a later cursor can never
      // reach the server ahead of an earlier one still waiting to replay.
      void queueShellEvent(sessionId, body).catch(() => {});
    },
    [learnerId, queueShellEvent, sessionId],
  );

  const saveTaskDraft = React.useCallback<LessonSessionActions["saveTaskDraft"]>(
    async (input) => {
      if (!sessionId) return { kind: "local_only" };
      const r = await saveLessonShellTaskDraft(sessionId, { ...input, stage: input.stage ?? null });
      if (r.status === "success" && r.data?.saved) return { kind: "saved", revision: r.data.revision };
      const code = taskSupportErrorCode(r.error);
      if (code === "draft_conflict" || code === "stale_cursor" || code === "stale_task_binding") {
        void refreshTaskSupportState(sessionId);
        return { kind: code === "stale_task_binding" ? "stale" : "conflict" };
      }
      return { kind: "local_only" };
    },
    [sessionId, refreshTaskSupportState],
  );

  return {
    adoptStageAdaptation,
    ...representationActions,
    learnerStageCapabilities,
    status,
    systemState,
    placementDeferral,
    resumeUnavailable,
    resumeOutcome,
    stateContext,
    supports,
    reportSupport,
    reportDiscoveryFailure,
    teaching,
    teachingEvent,
    reconcileSupports,
    supportsNotice,
    entryProgress,
    entryError,
    tutor,
    lesson,
    contentProvenance,
    renderProfile,
    sessionId,
    stepIndex,
    step,
    stageIndex,
    phase,
    feedback,
    reveal,
    revealedHints,
    anotherWayText,
    supportPending,
    supportNotice,
    encouragement,
    showMeText,
    workedTogether,
    stars,
    masteryStart,
    masteryEst,
    breaks,
    hintsUsedTotal,
    onBreak,
    breakSync,
    saveForReturn,
    chatOpen,
    awaitingNext,
    usage,
    contentVersion,
    contentStatus,
    planVersion,
    taskSupport,
    homeworkRefusalCurrent,
    resume,
    lessonGenerationPausedResume,
    prepareRefusal,
    summary,
    rewards,
    completionResult: completionResult?.accountId === (engagementAccountId ?? learnerId) && completionResult.learnerId === learnerId ? completionResult.result : null,
    engagement,
    breakNudge,
    online,
    syncState,
    attemptSync,
    completionSync,
    finishArmed,
    pendingSyncCount,
    lastAnswer,
    agentProfileState,
    agentProfileRevision,
    curriculumContext,
    // Deprecated and deliberately inert: the copy for a failure lives in the
    // rendering surface's catalog now, keyed by errorCode.
    error: null,
    errorCode,
    responseMethod,
    responseMethodSaved,
    languageState,
    targetLanguage,
    explainer,
    explainerView,
    lessonGoal,
    agentSay,
    agentStatus,
    agentBreakOffer,
    agentEndEarlyOffer,
    agentSurface,
    agentRefusal,
    dismissAgentRefusal,
    start,
    pendingAttemptCommandId,
    answer,
    setResponseMethod,
    next,
    stuck,
    anotherWay,
    readAloud,
    recordReadAloud,
    requestTaskSupport,
    saveTaskDraft,
    startBreak,
    endBreak,
    exitAndSave,
    acceptAgentBreak,
    declineAgentBreak,
    confirmAgentEndEarly,
    declineAgentEndEarly,
    dismissAgentSurface,
    openChat: setChatOpen,
    logChat,
    voiceFallback,
    stageEvent,
    retryCompletion,
    setAsideCompletion,
    retryAnswer,
    discardAttempt,
    dismissBreakNudge: () => setBreakNudge(false),
    beginExplainer,
    completeExplainer,
    skipExplainer,
    replayExplainer,
    closeExplainer,
    logExplainerEvent,
  };
}
