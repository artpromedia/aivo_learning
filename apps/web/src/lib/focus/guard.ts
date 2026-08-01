/**
 * Focus guard decision + chip derivation for the WEB surfaces. Pure and
 * dependency-free so the lesson shell, the guard card and the parent Focus
 * Center all share ONE reading of the server session truth.
 *
 * The server (lock-session engine + lazy expiry) remains the source of
 * session state: these helpers only interpret the snapshot the server
 * returned — they never extend a session past its localDeadline, so a stale
 * snapshot can only ever UNBLOCK, never strand a child.
 */
import {
  capabilityLabelKey,
  capabilityMayClaimDeviceLock,
  capabilityTruthTier,
  isFocusCapability,
  type FocusCapability,
} from "@aivo/focus-contract";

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
  // guarantees the server agrees on its next read) — never block after it.
  return Number.isFinite(deadline) && deadline > now;
}

export interface FocusGuardDecision {
  /** Block in-shell exit navigation and show the supportive guard card. */
  block: boolean;
}

/**
 * Should the web lesson shell intercept an exit? ONLY while the server says
 * a protected session is live. Absent/failed Focus data means no blocking —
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
  /** True ONLY for verified device-lock-capable tiers — the sole gate for "Device locked". */
  mayClaimDeviceLock: boolean;
  /** Truth-matrix tier 1–5 (null = unavailable) for the dot scale. */
  tier: 1 | 2 | 3 | 4 | 5 | null;
  /** Whole minutes remaining before the local deadline (≥ 0). */
  minutesLeft: number;
  capability: FocusCapability;
}

/**
 * Derive the Focus status chip from a live session — null when no chip may
 * render (no session, settled, past deadline, or an unknown capability
 * value from a newer backend: an unrecognized tier renders NOTHING rather
 * than a guessed claim).
 */
export function focusChipData(
  session: WebFocusSessionSnapshot | null | undefined,
  now: number = Date.now(),
): FocusChipData | null {
  if (!isSessionCurrentlyProtected(session, now) || !session) return null;
  // The chip labels what the platform VERIFIED. A session running without a
  // verified capability is guard-only by definition — never a lock claim.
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
