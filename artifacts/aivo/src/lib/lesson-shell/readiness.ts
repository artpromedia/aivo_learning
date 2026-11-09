/**
 * RT D1 — learner continuity typed adapters (design IMPLEMENTATION-MAP §3).
 *
 * The design-side contracts (LessonReadiness / SyncState / curriculum
 * context) mapped onto the states the backend GENUINELY produces today:
 *
 *  - PrepareStatus (@aivo/lesson-shell PREPARE_STATUSES) stays the wire
 *    vocabulary — nothing here duplicates it; this module only projects it
 *    into the design's entry vocabulary for surfaces and tests.
 *  - AgentProfileState arrives on the agent open response (tutor-svc F06a,
 *    wave-2 contract) and is the ONLY honest basis for "personalized" /
 *    "safe practice" claims about the tutor agent.
 *  - The sync state derives from the durable shell-event outbox plus
 *    navigator.onLine — never a fabricated "synced".
 *
 * DOCUMENTED GAPS (each maps a designed state the backend cannot yet emit;
 * the union member exists so the vocabulary is complete, but no adapter
 * path fabricates it):
 *  - "source_unsupported" as a LESSON-ENTRY state has no producer: an
 *    unreadable/unsupported syllabus upload never gates a lesson (the
 *    selected curriculum keeps serving). The honest producer today is the
 *    weekly-plan record itself (state NEEDS_CORRECTION with
 *    needsCorrection.reason "extraction_failed"), surfaced on the ADULT
 *    sources panel, not the learner shell.
 *  - The design's "safe_practice" ENTRY card (bounded practice offered
 *    instead of a lesson) has no prepare producer either: prepare always
 *    either serves a lesson or gates with a typed status. safe_practice
 *    here derives from a READY lesson whose agent profile state is
 *    non-usable — the lesson runs, personalization claims must not.
 */
import type { PrepareLessonResponse } from "@aivo/lesson-shell/client";

// ---------------------------------------------------------------------------
// Agent brain-profile state (tutor-svc F06a wave-2 contract, on the agent
// open response). Anything other than "usable" means the session runs
// deterministic/bounded practice — surfaces must never imply
// personalization for those states, and profile chips render ONLY from
// "usable".
// ---------------------------------------------------------------------------

export const AGENT_PROFILE_STATES = [
  "usable",
  "stale",
  "not_assessed",
  "unauthorized",
  "unavailable",
] as const;
export type AgentProfileState = (typeof AGENT_PROFILE_STATES)[number];

/** Parse helper: only the closed vocabulary above, never an invented state. */
export function parseAgentProfileState(value: unknown): AgentProfileState | null {
  return typeof value === "string" && (AGENT_PROFILE_STATES as readonly string[]).includes(value)
    ? (value as AgentProfileState)
    : null;
}

// ---------------------------------------------------------------------------
// Sync state (design RT D1 S2/S3): honest outbox truth, never blocks,
// never fakes.
// ---------------------------------------------------------------------------

export type SyncState = "synced" | "syncing" | "offline";

/**
 * "synced" ONLY when we are online and the durable outbox is empty.
 * Queued work while online is "syncing"; offline is offline regardless of
 * queue size (queued or not, nothing is moving).
 */
export function deriveSyncState(online: boolean, pendingCount: number): SyncState {
  if (!online) return "offline";
  return pendingCount > 0 ? "syncing" : "synced";
}

// ---------------------------------------------------------------------------
// Curriculum context (design RT D1 S4 "class plan missing"): grounded /
// general / unavailable with the server's own reason — persisted server
// values, never a client guess.
// ---------------------------------------------------------------------------

export interface CurriculumContext {
  /**
   * grounded  = resolutionState "resolved": lessons are genuinely matched
   *             to the learner's curriculum context;
   * general   = "degraded": practice continues honestly but is NOT labeled
   *             curriculum-aligned;
   * unavailable = the resolver could not answer at all.
   */
  status: "grounded" | "general" | "unavailable";
  /** The server's typed degradation code (adult-facing detail), or null. */
  reason: string | null;
  /** Whether the server said a retry can genuinely change the outcome. */
  retryable: boolean;
  /** The resolved curriculum source name, when the server reported one. */
  source: string | null;
}

/**
 * Absent block ⇒ null: a payload that says nothing about curriculum
 * grounding produces NO context claim (the surface then says nothing).
 */
export function deriveCurriculumContext(
  curriculum: PrepareLessonResponse["curriculum"] | null | undefined,
): CurriculumContext | null {
  if (!curriculum || typeof curriculum !== "object") return null;
  const status =
    curriculum.resolutionState === "resolved"
      ? "grounded"
      : curriculum.resolutionState === "degraded"
        ? "general"
        : "unavailable";
  return {
    status,
    reason: curriculum.degradation?.code ?? null,
    retryable: curriculum.degradation?.retryable === true,
    source: curriculum.curriculumSource ?? null,
  };
}

// ---------------------------------------------------------------------------
// Lesson readiness (design IMPLEMENTATION-MAP §3 LessonReadiness), adapted
// to the codebase's existing PrepareStatus vocabulary.
// ---------------------------------------------------------------------------

/** Saved-session facts a resume restores — stepIndex/stars/masteryStart
 *  come back through prepare's shellState; restore, never restart. */
export interface ResumeProgress {
  sessionId: string;
  stepIndex: number;
  lessonTitle: string;
  savedAt: string;
}

export type SafePracticeReason =
  | "profile_unavailable"
  | "profile_unauthorized"
  | "profile_stale"
  | "profile_not_assessed";

export type LessonReadiness =
  /** Lesson serves; `profileState` is the agent's typed brain-profile
   *  state (null = no agent advertised / open not answered yet). ONLY
   *  "usable" justifies a personalization claim. */
  | { kind: "ready"; profileState: AgentProfileState | null }
  /** A saved partial session exists; entering it RESTORES shellState. */
  | { kind: "resume"; progress: ResumeProgress }
  /** Lesson serves but the agent profile is non-usable: bounded/deterministic
   *  practice. Never silently claims personalization. */
  | { kind: "safe_practice"; reason: SafePracticeReason }
  /** No assessment yet — routes to the baseline runner, never to a fake
   *  default profile. */
  | { kind: "not_assessed" }
  /** Onboarding decision 5: the lesson SERVES (like "ready") at the
   *  enrolled grade's entry level, because the assessment bank cannot
   *  measure that grade yet; placement is retried once it can. Surfaces
   *  must not claim a measured level or personalization from it. */
  | {
      kind: "placement_deferred";
      profileState: AgentProfileState | null;
      deferral: NonNullable<PrepareLessonResponse["placementDeferral"]> | null;
    }
  /** Curriculum context missing: general practice continues honestly. */
  | { kind: "curriculum_missing" }
  /** Designed state with NO lesson-entry producer today (see module doc). */
  | { kind: "source_unsupported"; reason: string }
  /** Recoverable model/tutor outage; retry is the one primary action. */
  | { kind: "model_outage"; retryable: true }
  /** Codebase-specific gates the design does not re-vocabularize
   *  (subscription_needed, weekly_limit_reached, learner_inactive,
   *  missing_brain, content_variant_unavailable). Passed through so no
   *  existing state is lost or re-labeled. */
  | { kind: "gated"; status: PrepareLessonResponse["status"] };

const NON_USABLE_REASON: Record<Exclude<AgentProfileState, "usable">, SafePracticeReason> = {
  unavailable: "profile_unavailable",
  unauthorized: "profile_unauthorized",
  stale: "profile_stale",
  not_assessed: "profile_not_assessed",
};

export function deriveLessonReadiness(
  input: {
    status: PrepareLessonResponse["status"];
    resume?: ResumeProgress | null;
    placementDeferral?: PrepareLessonResponse["placementDeferral"];
  },
  agentProfileState: AgentProfileState | null,
): LessonReadiness {
  switch (input.status) {
    case "placement_deferred":
      // A served lesson whose level was NOT measured: its own kind, so no
      // surface can read it as "ready at your level".
      return { kind: "placement_deferred", profileState: agentProfileState, deferral: input.placementDeferral ?? null };
    case "ready":
      if (agentProfileState && agentProfileState !== "usable") {
        return { kind: "safe_practice", reason: NON_USABLE_REASON[agentProfileState] };
      }
      return { kind: "ready", profileState: agentProfileState };
    case "resume":
      // A resume offer without its saved-session facts is schema-invalid;
      // the shell already treats it as terminal, so the adapter refuses to
      // invent progress and reports the gate instead.
      return input.resume
        ? { kind: "resume", progress: input.resume }
        : { kind: "gated", status: input.status };
    case "baseline_required":
      return { kind: "not_assessed" };
    case "empty_curriculum":
      return { kind: "curriculum_missing" };
    case "tutor_unavailable":
      return { kind: "model_outage", retryable: true };
    default:
      return { kind: "gated", status: input.status };
  }
}
