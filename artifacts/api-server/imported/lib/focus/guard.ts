/**
 * Focus guard decision + chip derivation for the WEB surfaces. Pure and
 * dependency-free so the lesson shell, the guard card and the parent Focus
 * Center all share ONE reading of the server session truth.
 *
 * The server (lock-session engine + lazy expiry) remains the source of
 * session state: these helpers only interpret the snapshot the server
 * returned. They never extend a session past its localDeadline, so a stale
 * snapshot can only ever UNBLOCK, never strand a child.
 */
import {
  capabilityLabelKey,
  capabilityMayClaimDeviceLock,
  capabilityTruthTier,
  isFocusCapability,
  isFocusReleaseRole,
  type FocusCapability,
  type FocusReleaseRole,
} from "@aivo/focus-contract";
import type { LearnerFocusWire } from "@/lib/api/wire/focus";

/** The subset of the server FocusSessionView the web guard reads. */
export interface WebFocusSessionSnapshot {
  state: "active" | "settled";
  sessionType: string;
  verifiedCapability: string | null;
  requestedCapability: string;
  localDeadline: string;
  deviceId: string;
}

/** True while the snapshot describes a live protected session (deadline honored). */
export function isSessionCurrentlyProtected(
  session: WebFocusSessionSnapshot | null | undefined,
  now: number = Date.now(),
): boolean {
  if (!session || session.state !== "active") return false;
  const deadline = new Date(session.localDeadline).getTime();
  // Past the local deadline the policy has released the session (lazy expiry
  // guarantees the server agrees on its next read): never block after it.
  return Number.isFinite(deadline) && deadline > now;
}

export interface FocusGuardDecision {
  /** Block in-shell exit navigation and show the supportive guard card. */
  block: boolean;
}

/**
 * Should the web lesson shell intercept an exit? ONLY while the server says
 * a protected session is live. Absent or failed Focus data means no blocking:
 * the guard fails OPEN for navigation (a child is never trapped by a fetch
 * error), while enforcement claims elsewhere fail closed.
 */
export function guardDecision(
  session: WebFocusSessionSnapshot | null | undefined,
  now: number = Date.now(),
): FocusGuardDecision {
  return { block: isSessionCurrentlyProtected(session, now) };
}

export interface FocusChipData {
  /** i18n key for the verified tier label (focus.capability.*). */
  labelKey: string;
  /** True ONLY for verified device-lock-capable tiers: the sole gate for the parent-facing lock claim. */
  mayClaimDeviceLock: boolean;
  /** Truth-matrix tier 1 to 5 (null = unavailable) for the dot scale. */
  tier: 1 | 2 | 3 | 4 | 5 | null;
  /** Whole minutes remaining before the local deadline (≥ 0). */
  minutesLeft: number;
  capability: FocusCapability;
}

/**
 * Derive the legacy capability chip from a live session. Null when no chip may
 * render (no session, settled, past deadline, or an unknown capability value
 * from a newer backend: an unrecognized tier renders NOTHING rather than a
 * guessed claim). Superseded by {@link focusStateChip} wherever the server
 * sends the learner-facing `learnerFocus` view.
 */
export function focusChipData(
  session: WebFocusSessionSnapshot | null | undefined,
  now: number = Date.now(),
): FocusChipData | null {
  if (!isSessionCurrentlyProtected(session, now) || !session) return null;
  // The chip labels what the platform VERIFIED. A session running without a
  // verified capability is guard-only by definition, never a lock claim.
  const raw = session.verifiedCapability ?? "in_app_focus_only";
  if (!isFocusCapability(raw)) return null;
  const capability: FocusCapability = raw;
  const deadline = new Date(session.localDeadline).getTime();
  return {
    labelKey: capabilityLabelKey(capability),
    mayClaimDeviceLock: capabilityMayClaimDeviceLock(capability),
    tier: capabilityTruthTier(capability),
    minutesLeft: Math.max(0, Math.ceil((deadline - now) / 60_000)),
    capability,
  };
}

/**
 * Board-1a dot scale (strength communicated as dots + text, never color
 * alone): tier 1 ●●●●● · tier 2 ●●●●○ · tier 3 ●●●○○ · tier 4 ●●●○○ ·
 * tier 5 ●●○○○ · unavailable ○○○○○.
 */
export function dotsForTier(tier: 1 | 2 | 3 | 4 | 5 | null): number {
  switch (tier) {
    case 1:
      return 5;
    case 2:
      return 4;
    case 3:
    case 4:
      return 3;
    case 5:
      return 2;
    default:
      return 0;
  }
}

// ---------------------------------------------------------------------------
// D8: the eight learner-facing focus states (design board 3g)
// ---------------------------------------------------------------------------

/**
 * What the LEARNER is living through, named for the experience rather than
 * for the protocol step. The server derives these from the focus-contract
 * session machine and sends them on `learnerFocus`; this module only narrows
 * and interprets them.
 */
export const LEARNER_FOCUS_STATES = [
  "engaged",
  "break",
  "released",
  "degraded",
  "recovery_required",
  "quarantine",
  "offline_expiry",
  /**
   * An adult ASKED for the session to end and the device is settling it.
   * Still a LIVE state: protection holds until the release verifies, and no
   * copy may say an adult ended the session yet (audit F11) — that word
   * belongs to adult_release, which only ever describes a SETTLED session.
   */
  "release_requested",
  "adult_release",
  "completed",
  "reconnecting",
] as const;
export type LearnerFocusState = (typeof LEARNER_FOCUS_STATES)[number];

/**
 * How far the protection actually reaches, and therefore the CEILING on what
 * any copy may claim (audit F10: each scope is named for exactly what it is).
 *
 *  · tab            THIS browser tab's guard, and nothing else. The words are
 *                   about staying in this tab, never about the device.
 *  · app            the in-app guard on a native device (in-app focus only):
 *                   AIVO keeps the activity in front inside the app; nothing
 *                   OS-level is changed.
 *  · app_pinned     Android screen pinning: the app is held in front and is
 *                   exitable from the device. Never a device claim.
 *  · apps_shielded  the iOS Family Controls family: apps a grown-up CHOSE are
 *                   shielded while focus runs. AIVO itself is not pinned and
 *                   the device is not locked — describing this as pinning was
 *                   the F10 overstatement this scope exists to end.
 *  · managed_device an adult-managed device (AivoOS, managed lock task,
 *                   supervised single app).
 */
export const LEARNER_FOCUS_SCOPES = ["tab", "app", "app_pinned", "apps_shielded", "managed_device"] as const;
export type LearnerFocusScope = (typeof LEARNER_FOCUS_SCOPES)[number];

/** Closed reasons a session runs with less protection than the policy asked for. */
export const LEARNER_FOCUS_DEGRADED_REASONS = ["capability_not_verified", "capability_downgraded", "lesson_unavailable"] as const;
export type LearnerFocusDegradedReason = (typeof LEARNER_FOCUS_DEGRADED_REASONS)[number];

/** The states that describe a session that is over rather than one running now. */
export const ENDED_FOCUS_STATES = ["released", "offline_expiry", "adult_release", "completed"] as const;

/** The learner-facing view, narrowed: every value here is one this build knows. */
export interface LearnerFocusView {
  state: LearnerFocusState;
  scope: LearnerFocusScope;
  engagedAt: string;
  expiresAt: string;
  /** The adult who asked for the release, by role. Null when nobody did. */
  releasedBy: FocusReleaseRole | null;
  degradedReason: LearnerFocusDegradedReason | null;
  /** When the session settled. Null while it is still running. */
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
 * surfaces render NOTHING rather than a guessed claim, exactly as an
 * unrecognized capability already does. An unknown degradedReason is dropped
 * to null on its own: the state is still true, only the explanation is
 * missing, and a missing explanation is rendered as an absent line.
 */
export function learnerFocusView(wire: LearnerFocusWire | null | undefined): LearnerFocusView | null {
  if (!wire || typeof wire !== "object") return null;
  if (typeof wire.state !== "string" || !isState(wire.state)) return null;
  if (typeof wire.scope !== "string" || !isScope(wire.scope)) return null;
  const releasedBy =
    typeof wire.releasedBy === "string" && isFocusReleaseRole(wire.releasedBy) ? wire.releasedBy : null;
  const degradedReason =
    typeof wire.degradedReason === "string" && isDegradedReason(wire.degradedReason) ? wire.degradedReason : null;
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

/**
 * How long a session that has ENDED stays worth showing.
 *
 * The server states the fact and dates it; only the client can know whether
 * the learner has already seen it end. Half an hour is long enough that a
 * learner who steps away still finds the explanation, and short enough that
 * yesterday's session is not still on screen claiming to be news.
 */
export const ENDED_FOCUS_VISIBLE_MS = 30 * 60_000;

export interface FocusStateChipData {
  state: LearnerFocusState;
  /** The ceiling on the words. Present in every state, not just the live ones. */
  scope: LearnerFocusScope;
  /**
   * Whole minutes before the session's own deadline, and ONLY while
   * protection is genuinely running (engaged or break). Null everywhere else:
   * a session that is paused, blocked or over has no honest countdown.
   */
  minutesLeft: number | null;
  /** True when this describes a session that is over. */
  ended: boolean;
}

function msAt(iso: string): number | null {
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : null;
}

/**
 * Derive the eight-state chip. Null when there is nothing honest to show:
 *
 *  · no view at all (no session, or a vocabulary this build does not know);
 *  · a LIVE state whose window has already closed (lazy expiry means the
 *    server agrees on its next read, so a stale snapshot may never keep
 *    claiming that focus is on);
 *  · an ENDED state older than {@link ENDED_FOCUS_VISIBLE_MS}, or one the
 *    server could not date, because a fact with no date cannot be aged.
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
  // Still running: an ended-only state with no settledAt (an adult release in
  // flight is the real case) is live by definition and keeps its window rule.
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

/**
 * i18n keys, relative to the `learner.focus` namespace. Kept beside the
 * vocabulary so the chip, the state card and the mobile chrome cannot drift
 * into three different names for one state.
 */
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
 * May the copy describe the SCOPE of protection right now?
 *
 * Only while protection is genuinely running. Once it is paused, blocked or
 * over, naming the scope would describe a guard that is not guarding, which
 * is the overclaim this slice exists to prevent.
 */
export function focusScopeIsClaimable(state: LearnerFocusState): boolean {
  return state === "engaged" || state === "break";
}

/**
 * The label the chip wears. Engaged is named by its SCOPE ("Focus on, this
 * tab only"), because the truthful reach of the protection IS the headline
 * and a bare "Focus is on" would let a tab-only session read like a device
 * claim. Every other state is named by the state.
 */
export function focusChipLabelKey(state: LearnerFocusState, scope: LearnerFocusScope): string {
  return state === "engaged" ? FOCUS_SCOPE_LABEL_KEYS[scope] : FOCUS_STATE_LABEL_KEYS[state];
}

/**
 * The closed analytics reason code for arriving in a state, or null when the
 * evidence does not name one. `focus_state_changed` carries the reason only
 * when there IS one: a guessed cause is worse than an absent property.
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
      // Finishing, an adult, or the schedule: the settled row does not say
      // which unless a release rail named a role.
      return view.releasedBy ? "adult_release" : null;
    default:
      return null;
  }
}
