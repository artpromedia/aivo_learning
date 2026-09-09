"use client";

/**
 * The published learner-facing Focus reading (design handoff D8).
 *
 * ONE poll, many readers. `useLearnerFocusSession` owns the request and
 * publishes what it read here; components that cannot be handed the value as a
 * prop subscribe. The header status chip is the reason this exists: it renders
 * several components away from the client that owns the poll, and threading a
 * prop through that tree would mean editing files this slice does not own.
 *
 * It lives in its own module rather than beside the hook so that suites which
 * mock `useLearnerFocusSession` (the lesson-shell tests do) keep working: they
 * replace the polling module, and the chip still reads a real, empty store,
 * which is exactly the honest answer when nobody is polling.
 *
 * The store holds only what the last completed read SAID. It is cleared when
 * the poll goes away, so a state nobody is refreshing can never linger on
 * screen claiming to be current.
 */
import * as React from "react";
import type { LearnerFocusView, WebFocusSessionSnapshot } from "./guard";

/** One linked device's live session, attributed to that device (F10). */
export interface RemoteFocusDevice {
  deviceId: string;
  deviceName: string;
  platform: string;
  focus: LearnerFocusView;
}

/** Everything one completed read of the focus route says. */
export interface LearnerFocusRead {
  /**
   * Whose focus this reading is about. Empty until a poll owns the store.
   * Carried so a reader that was handed no learner id (the header chip) can
   * still reach a grown-up.
   */
  learnerId: string;
  /**
   * The transport snapshot the navigation guard reads — THIS BROWSER's own
   * session when one exists (audit F10); a linked native device's state can
   * never block or badge this browser. Null when nothing is live here.
   */
  session: WebFocusSessionSnapshot | null;
  /** The learner-facing view for THIS surface, narrowed. Null when none. */
  focus: LearnerFocusView | null;
  /**
   * Linked devices' LIVE sessions, each attributed to its device. This is
   * remote information for a remote-devices panel — never this surface's
   * badge or guard.
   */
  remote: RemoteFocusDevice[];
  /**
   * True when the LAST completed read failed (transport, permission, or a body
   * that carried nothing usable). Surfaces use it to say "we could not check"
   * instead of implying focus is off, and emergency help is never gated on it.
   */
  readFailed: boolean;
  /** False until the first read completes. */
  loaded: boolean;
}

export const EMPTY_LEARNER_FOCUS_READ: LearnerFocusRead = Object.freeze({
  learnerId: "",
  session: null,
  focus: null,
  remote: [],
  readFailed: false,
  loaded: false,
});

let current: LearnerFocusRead = EMPTY_LEARNER_FOCUS_READ;
const listeners = new Set<() => void>();

/** Replace the published reading and wake every reader. */
export function publishLearnerFocus(next: LearnerFocusRead): void {
  current = next;
  for (const listener of [...listeners]) listener();
}

export function subscribeLearnerFocus(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The last published read. Stable identity, so it is safe as a store snapshot. */
export function learnerFocusSnapshot(): LearnerFocusRead {
  return current;
}

/** Reset the published reading. Used on unmount, on learner exit and in tests. */
export function resetLearnerFocusSnapshot(): void {
  publishLearnerFocus(EMPTY_LEARNER_FOCUS_READ);
}

const refreshListeners = new Set<() => void>();

/**
 * Nudge the owning poll to re-read NOW (a browser session just started or
 * settled and the 60s cadence would show it late). No-op when nobody polls.
 */
export function requestLearnerFocusRefresh(): void {
  for (const listener of [...refreshListeners]) listener();
}

export function subscribeLearnerFocusRefresh(listener: () => void): () => void {
  refreshListeners.add(listener);
  return () => {
    refreshListeners.delete(listener);
  };
}

/**
 * Read the published focus state WITHOUT starting a poll. Returns the empty
 * read on the server and before any read completes, so nothing is claimed
 * either way.
 */
export function useLearnerFocusView(): LearnerFocusRead {
  return React.useSyncExternalStore(
    subscribeLearnerFocus,
    learnerFocusSnapshot,
    () => EMPTY_LEARNER_FOCUS_READ,
  );
}
