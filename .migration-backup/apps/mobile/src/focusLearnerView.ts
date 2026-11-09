/**
 * Learner-facing Focus vocabulary (redesign D8, board 3g) - MOBILE MIRROR of
 * apps/web/src/lib/focus/guard.ts.
 *
 * apps/mobile cannot import that module at runtime: it value-imports
 * @aivo/focus-contract, which has no Metro alias (babel.config.js is
 * toolchain-owned and frozen), so this file carries literal copies of the
 * eight-state vocabulary, the narrowing rules and the chip derivation,
 * following the accepted RN mirror pattern (src/focus/contract.ts,
 * modules/lesson-lock/core.ts).
 *
 * DRIFT-LOCKED: src/__tests__/focus-learner-view.test.ts imports the
 * canonical web module by relative path (node strip-types resolves its
 * @aivo/focus-contract import through apps/web/node_modules) and deep-equals
 * every runtime value and behavior below against it. Change the canonical
 * module FIRST, then this mirror.
 *
 * NO imports - runs under plain `node --experimental-strip-types` (the house
 * convention for contract-tested mobile logic).
 */

/* ------------------------------------------------------------------ */
/* The eight learner-facing states                                      */
/* ------------------------------------------------------------------ */

export const LEARNER_FOCUS_STATES = [
  "engaged",
  "break",
  "released",
  "degraded",
  "recovery_required",
  "quarantine",
  "offline_expiry",
  /** An adult ASKED to end the session; still LIVE until the release
   *  verifies — never "an adult ended it" copy (audit F11). */
  "release_requested",
  "adult_release",
  "completed",
  "reconnecting",
] as const;
export type LearnerFocusState = (typeof LEARNER_FOCUS_STATES)[number];

/** How far the protection actually reaches: the CEILING on what copy may claim. */
export const LEARNER_FOCUS_SCOPES = ["tab", "app", "app_pinned", "apps_shielded", "managed_device"] as const;
export type LearnerFocusScope = (typeof LEARNER_FOCUS_SCOPES)[number];

/** Closed reasons a session runs with less protection than the policy asked for. */
export const LEARNER_FOCUS_DEGRADED_REASONS = [
  "capability_not_verified",
  "capability_downgraded",
  "lesson_unavailable",
] as const;
export type LearnerFocusDegradedReason = (typeof LEARNER_FOCUS_DEGRADED_REASONS)[number];

/** The states that describe a session that is over rather than one running now. */
export const ENDED_FOCUS_STATES = ["released", "offline_expiry", "adult_release", "completed"] as const;

/** Roles that may release a protected session (@aivo/focus-contract release.ts). */
export const FOCUS_RELEASE_ROLES = [
  "parent",
  "caregiver",
  "teacher",
  "district_admin",
  "platform_support",
] as const;
export type FocusReleaseRole = (typeof FOCUS_RELEASE_ROLES)[number];

export function isFocusReleaseRole(value: string): value is FocusReleaseRole {
  return (FOCUS_RELEASE_ROLES as readonly string[]).includes(value);
}

/* ------------------------------------------------------------------ */
/* Wire narrowing                                                       */
/* ------------------------------------------------------------------ */

/**
 * The `learnerFocus` sibling on GET /api/learn/focus/session, structurally
 * (mirror of LearnerFocusWire in apps/web/src/lib/api/wire/focus.ts). Every
 * value arrives as a plain string; this module narrows it.
 */
export interface LearnerFocusWireLike {
  state?: unknown;
  scope?: unknown;
  engagedAt?: unknown;
  expiresAt?: unknown;
  releasedBy?: unknown;
  degradedReason?: unknown;
  settledAt?: unknown;
}

/** The learner-facing view, narrowed: every value here is one this build knows. */
export interface LearnerFocusView {
  state: LearnerFocusState;
  scope: LearnerFocusScope;
  engagedAt: string;
  expiresAt: string;
  releasedBy: FocusReleaseRole | null;
  degradedReason: LearnerFocusDegradedReason | null;
  settledAt: string | null;
}

const isState = (v: string): v is LearnerFocusState =>
  (LEARNER_FOCUS_STATES as readonly string[]).includes(v);
const isScope = (v: string): v is LearnerFocusScope =>
  (LEARNER_FOCUS_SCOPES as readonly string[]).includes(v);
const isDegradedReason = (v: string): v is LearnerFocusDegradedReason =>
  (LEARNER_FOCUS_DEGRADED_REASONS as readonly string[]).includes(v);

/**
 * Narrow the wire object into the vocabulary this build can render.
 *
 * A state or scope word a newer backend invented resolves to null, so the
 * surfaces render NOTHING rather than a guessed claim. An unknown releasedBy
 * or degradedReason drops to null on its own: the state is still true, only
 * the explanation is missing, and a missing explanation renders as an absent
 * line, never a guessed one. Same rules as the canonical web module.
 */
export function learnerFocusView(wire: LearnerFocusWireLike | null | undefined): LearnerFocusView | null {
  if (!wire || typeof wire !== "object") return null;
  if (typeof wire.state !== "string" || !isState(wire.state)) return null;
  if (typeof wire.scope !== "string" || !isScope(wire.scope)) return null;
  const releasedBy =
    typeof wire.releasedBy === "string" && isFocusReleaseRole(wire.releasedBy) ? wire.releasedBy : null;
  const degradedReason =
    typeof wire.degradedReason === "string" && isDegradedReason(wire.degradedReason)
      ? wire.degradedReason
      : null;
  return {
    state: wire.state,
    scope: wire.scope,
    engagedAt: typeof wire.engagedAt === "string" ? wire.engagedAt : "",
    expiresAt: typeof wire.expiresAt === "string" ? wire.expiresAt : "",
    releasedBy,
    degradedReason,
    settledAt: typeof wire.settledAt === "string" ? wire.settledAt : null,
  };
}

/* ------------------------------------------------------------------ */
/* Chip derivation                                                      */
/* ------------------------------------------------------------------ */

/** How long a session that has ENDED stays worth showing (mirror of guard.ts). */
export const ENDED_FOCUS_VISIBLE_MS = 30 * 60_000;

export interface FocusStateChipData {
  state: LearnerFocusState;
  scope: LearnerFocusScope;
  /**
   * Whole minutes before the session's own deadline, ONLY while protection is
   * genuinely running (engaged or break). Null everywhere else: a session that
   * is paused, blocked or over has no honest countdown.
   */
  minutesLeft: number | null;
  ended: boolean;
}

function msAt(iso: string): number | null {
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : null;
}

/**
 * Derive the eight-state chip. Null when there is nothing honest to show: no
 * view, a live state whose window already closed (lazy expiry means the server
 * agrees on its next read), or an ended state older than ENDED_FOCUS_VISIBLE_MS
 * or one the server could not date.
 */
export function focusStateChip(
  view: LearnerFocusView | null | undefined,
  now: number = Date.now(),
): FocusStateChipData | null {
  if (!view) return null;
  const settledAt = view.settledAt ? msAt(view.settledAt) : null;
  if (view.settledAt) {
    // A settled reading normally ages off after ENDED_FOCUS_VISIBLE_MS. The
    // two adult-needed states are EXEMPT: a device whose release was never
    // verified, or a quarantined one, is not "old news" after 30 minutes —
    // hiding the chip would hide the details sheet and the emergency help
    // with it, on exactly the device that still needs an adult.
    const persistent = view.state === "recovery_required" || view.state === "quarantine";
    if (!persistent && (settledAt === null || now - settledAt > ENDED_FOCUS_VISIBLE_MS)) {
      return null;
    }
    return { state: view.state, scope: view.scope, minutesLeft: null, ended: true };
  }
  const expiresAt = msAt(view.expiresAt);
  if (expiresAt === null || expiresAt <= now) return null;
  const running = view.state === "engaged" || view.state === "break" || view.state === "reconnecting";
  return {
    state: view.state,
    scope: view.scope,
    minutesLeft: running ? Math.max(0, Math.ceil((expiresAt - now) / 60_000)) : null,
    ended: false,
  };
}

/* ------------------------------------------------------------------ */
/* i18n keys, relative to the `learner.focus` namespace                 */
/* ------------------------------------------------------------------ */

export const FOCUS_STATE_LABEL_KEYS: Readonly<Record<LearnerFocusState, string>> = Object.freeze({
  engaged: "state.engaged",
  break: "state.break",
  released: "state.released",
  degraded: "state.degraded",
  recovery_required: "state.recovery",
  quarantine: "state.quarantine",
  offline_expiry: "state.offlineExpiry",
  release_requested: "state.releaseRequested",
  adult_release: "state.adultRelease",
  completed: "state.completed",
  reconnecting: "state.reconnecting",
});

export const FOCUS_SCOPE_LABEL_KEYS: Readonly<Record<LearnerFocusScope, string>> = Object.freeze({
  tab: "scope.tab",
  app: "scope.app",
  app_pinned: "scope.appPinned",
  apps_shielded: "scope.appsShielded",
  managed_device: "scope.managedDevice",
});

export const FOCUS_SCOPE_DETAIL_KEYS: Readonly<Record<LearnerFocusScope, string>> = Object.freeze({
  tab: "scope.detail.tab",
  app: "scope.detail.app",
  app_pinned: "scope.detail.appPinned",
  apps_shielded: "scope.detail.appsShielded",
  managed_device: "scope.detail.managedDevice",
});

/**
 * May the copy describe the SCOPE of protection right now? Only while it is
 * genuinely running: a guard that is not guarding has no scope to advertise.
 */
export function focusScopeIsClaimable(state: LearnerFocusState): boolean {
  return state === "engaged" || state === "break";
}

/**
 * The label the chip wears. Engaged is named by its SCOPE ("Focus on, this
 * tab only"), because the truthful reach of the protection IS the headline.
 * Every other state is named by the state.
 */
export function focusChipLabelKey(state: LearnerFocusState, scope: LearnerFocusScope): string {
  return state === "engaged" ? FOCUS_SCOPE_LABEL_KEYS[scope] : FOCUS_STATE_LABEL_KEYS[state];
}

/**
 * The closed analytics reason code for arriving in a state, or null when the
 * evidence does not name one. A guessed cause is worse than an absent prop.
 */
export function focusStateChangeReason(
  view: LearnerFocusView,
): "device_policy" | "recovery" | "quarantine" | "adult_release" | "expired" | "learner_action" | null {
  switch (view.state) {
    case "degraded":
      return "device_policy";
    case "recovery_required":
      return "recovery";
    case "quarantine":
      return "quarantine";
    case "release_requested":
    case "adult_release":
      return "adult_release";
    case "offline_expiry":
      return "expired";
    case "break":
      return "learner_action";
    case "released":
      return view.releasedBy ? "adult_release" : null;
    default:
      return null;
  }
}
