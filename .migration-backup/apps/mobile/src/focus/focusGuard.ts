/**
 * Literal Lesson Focus Guard (Phase 13) — the PURE decision core behind the
 * navigation interceptor. While a Focus session is in a protected state,
 * every way OUT of the protected activity is intercepted: in-app
 * navigation (tabs/rail/back/predictive back), deep links, push-notification
 * routes, external links, role switch, logout, session-expiry routing and
 * relaunch routing (recovery re-engages BEFORE pending route intents are
 * honored — `recoveryPending` blocks routed intents until then).
 *
 * NEVER blocked (accessibility + safety invariants, additive-only):
 *  - the protected activity's own screens (incl. verified completion),
 *  - approved break / read-aloud / AAC / switch scanning — these are
 *    in-session tools, not navigations, and the guard never sees them,
 *  - the scratch pad, calm space and accessibility-support destinations,
 *  - the link-recovery surface (fail-closed routing must never dead-end),
 *  - adult release and EMERGENCY assistance — machine-level actions
 *    (FocusSessionMachine.adultRelease / emergencyRelease) that bypass the
 *    guard entirely; emergency requires no adult auth, ever. The emergency
 *    and adult-recovery DESTINATIONS are additionally in the always-allowed
 *    set, so a learner behind an unverified release can still be routed to
 *    help even when the surface that hosts the in-place panel is gone.
 *
 * A blocked attempt produces a typed event (the surfaces agent renders the
 * supportive card from it — this module renders NOTHING).
 *
 * Pure and dependency-free; node-tested in src/__tests__/focus-guard.test.ts.
 */
import {
  FOCUS_SESSION_PROTECTED_STATES,
  type FocusSessionState,
  type ProtectedSessionType,
} from "./contract.ts";

export type FocusNavAttemptKind =
  | "navigate"
  | "back"
  | "deep_link"
  | "push_route"
  | "external_link"
  | "role_switch"
  | "logout"
  | "session_expiry"
  | "relaunch_route";

export interface FocusNavAttempt {
  kind: FocusNavAttemptKind;
  /** Destination screen id (null when the attempt has none, e.g. logout). */
  targetScreen: string | null;
  /** External URL for external_link attempts. */
  url?: string | null;
}

export interface FocusGuardContext {
  sessionState: FocusSessionState;
  sessionType: ProtectedSessionType | null;
  /** Cold-start recovery still settling → routed intents wait. */
  recoveryPending: boolean;
}

export type FocusGuardDecision =
  | { allow: true }
  | { allow: false; reason: "protected_session" | "recovery_pending"; attempt: FocusNavAttempt };

/**
 * Destinations that are ALWAYS reachable during a protected session —
 * accessibility supports, regulation tools and fail-closed recovery. This
 * list may grow (additive-only) but must never lose an entry that an
 * accessibility path depends on.
 */
export const FOCUS_ALWAYS_ALLOWED_SCREENS: ReadonlySet<string> = new Set([
  "surfaces", // scratch pad (MobileScratchPad lives on LearnerSurfaces)
  "calm", // sensory workspace / breathing (regulation support)
  "special-needs", // accessibility supports the learner depends on
  "link-recovery", // fail-closed link routing must never dead-end
  // Emergency assistance and the adult recovery surface. A release that
  // could not be verified leaves the device possibly still protected; the
  // ONE thing that must never happen then is the learner or the adult being
  // unable to reach help because the guard was still holding the door. These
  // are reachable in every state, with zero network, and are never gated by
  // a flag, a policy, an entitlement or a kill switch.
  "emergency",
  "focus-recovery",
]);

/**
 * Destinations that stay reachable even while cold-start recovery is still
 * settling. Routed intents normally wait for recovery so a deep link cannot
 * outrun re-engagement, but emergency assistance waits for nothing.
 */
export const FOCUS_RECOVERY_PENDING_ALLOWED_SCREENS: ReadonlySet<string> = new Set([
  "emergency",
  "focus-recovery",
  "calm",
  "special-needs",
]);

/** The screens that ARE the protected activity, per session type. */
export function sessionScreensFor(type: ProtectedSessionType | null): ReadonlySet<string> {
  switch (type) {
    case "tutor_lesson":
    case "tutor_homework":
      return new Set(["stage", "tutor", "complete"]);
    case "homework":
      // Tutor hand-off from a homework session enters the stage shell —
      // that continuation stays inside the protected activity.
      return new Set(["homework-session", "stage", "tutor", "complete"]);
    case "quiz":
      return new Set(["quizzes"]);
    case "baseline_assessment":
      // Baseline renders inside parent onboarding (no learner nav shell).
      return new Set(["onboarding"]);
    case "assessment":
      return new Set(["assessment"]);
    default:
      return new Set();
  }
}

export function isFocusProtectedState(state: FocusSessionState): boolean {
  return (FOCUS_SESSION_PROTECTED_STATES as readonly string[]).includes(state);
}

/**
 * The single decision function. Fail-closed: while protected, anything not
 * explicitly allowed is blocked (including attempts with no target).
 */
export function evaluateFocusNavAttempt(
  attempt: FocusNavAttempt,
  ctx: FocusGuardContext,
): FocusGuardDecision {
  // Relaunch ordering: routed intents (deep links, push routes, restored
  // relaunch routes) wait for recovery to re-engage first.
  if (
    ctx.recoveryPending &&
    (attempt.kind === "deep_link" || attempt.kind === "push_route" || attempt.kind === "relaunch_route")
  ) {
    // Emergency and accessibility destinations never wait for recovery.
    if (
      attempt.targetScreen !== null &&
      FOCUS_RECOVERY_PENDING_ALLOWED_SCREENS.has(attempt.targetScreen)
    ) {
      return { allow: true };
    }
    return { allow: false, reason: "recovery_pending", attempt };
  }

  if (!isFocusProtectedState(ctx.sessionState)) return { allow: true };

  switch (attempt.kind) {
    case "external_link":
    case "role_switch":
    case "logout":
    case "session_expiry":
      return { allow: false, reason: "protected_session", attempt };
    case "navigate":
    case "back":
    case "deep_link":
    case "push_route":
    case "relaunch_route": {
      const target = attempt.targetScreen;
      if (!target) return { allow: false, reason: "protected_session", attempt };
      if (FOCUS_ALWAYS_ALLOWED_SCREENS.has(target)) return { allow: true };
      if (sessionScreensFor(ctx.sessionType).has(target)) return { allow: true };
      return { allow: false, reason: "protected_session", attempt };
    }
  }
}
