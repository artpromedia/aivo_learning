"use client";

/**
 * useLearnerFocusSession: lightweight poll of the learner's active Focus
 * session (GET /api/learn/focus/session). Non-breaking by design: any error
 * or missing data resolves to null, so surfaces render exactly as they did
 * before Focus existed. The server stays the source of session state; the
 * poll only refreshes the snapshot (60s, paused while the tab is hidden).
 *
 * D8 adds a PARALLEL reading of the same one request. The response now carries
 * a sibling `learnerFocus` object with the eight learner-facing states and the
 * scope the platform actually verified. It is deliberately kept apart from the
 * transport snapshot: `session.state` is the "active" | "settled" lifecycle
 * that `guardDecision` compares against, and merging the two vocabularies
 * would silently turn every guard decision into "do not block".
 *
 * The reading is also published to the small store in ./focusView, so the
 * header chip can show it without this component's owner passing a prop
 * through a tree of files this slice does not own.
 */
import * as React from "react";
import * as api from "@/lib/api";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import {
  focusStateChangeReason,
  learnerFocusView,
  type LearnerFocusView,
  type WebFocusSessionSnapshot,
} from "./guard";
import {
  EMPTY_LEARNER_FOCUS_READ,
  learnerFocusSnapshot,
  publishLearnerFocus,
  type LearnerFocusRead,
} from "./focusView";

const POLL_MS = 60_000;

export type { LearnerFocusRead } from "./focusView";

/** Which mounted poll currently owns the published store. */
let owner = 0;

/**
 * Poll the focus route and return the whole reading. One request per poll,
 * shared with every `useLearnerFocusView` reader through the store.
 */
export function useLearnerFocusRead(learnerId: string): LearnerFocusRead {
  const [read, setRead] = React.useState<LearnerFocusRead>(EMPTY_LEARNER_FOCUS_READ);

  React.useEffect(() => {
    if (!learnerId) return;
    let alive = true;
    let inFlight = false;
    const mine = ++owner;
    // The state the LAST read saw. A transition needs two readings, so the
    // first one is never reported as a change: the learner did not move
    // between states, this client simply arrived.
    let previous: LearnerFocusView["state"] | null = null;

    const apply = (next: LearnerFocusRead) => {
      setRead(next);
      if (owner === mine) publishLearnerFocus(next);
    };

    const load = async () => {
      if (inFlight) return;
      inFlight = true;
      const res = await api.getLearnerActiveFocusSession(learnerId);
      inFlight = false;
      if (!alive) return;

      if (res.status !== "success" || !res.data) {
        // A failed read is reported as a failed read. It is NOT "focus is
        // off": the guard already fails open on it, and no surface may turn
        // an unknown into a claim.
        previous = null;
        apply({ learnerId, session: null, focus: null, readFailed: true, loaded: true });
        return;
      }

      const active = res.data.active;
      const session: WebFocusSessionSnapshot | null = active
        ? {
            state: active.state,
            sessionType: active.sessionType,
            verifiedCapability: active.verifiedCapability,
            requestedCapability: active.requestedCapability,
            localDeadline: active.localDeadline,
            deviceId: active.deviceId,
          }
        : null;
      const focus = learnerFocusView(res.data.learnerFocus);

      if (focus && previous && previous !== focus.state) {
        const reason = focusStateChangeReason(focus);
        trackLearnerEvent("focus_state_changed", {
          from: previous,
          to: focus.state,
          ...(reason ? { reason } : {}),
        });
      }
      previous = focus ? focus.state : null;
      apply({ learnerId, session, focus, readFailed: false, loaded: true });
    };

    const tick = () => {
      if (document.visibilityState === "visible") void load();
    };
    void load();
    const interval = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      alive = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
      // Whoever polls next owns the store; if nobody does, it is empty rather
      // than holding a state no reader is refreshing.
      if (owner === mine && learnerFocusSnapshot() !== EMPTY_LEARNER_FOCUS_READ) {
        publishLearnerFocus(EMPTY_LEARNER_FOCUS_READ);
      }
    };
  }, [learnerId]);

  return read;
}

/**
 * The transport snapshot alone, for the navigation guard. Unchanged contract:
 * errors and empty answers both resolve to null, so no chip and no guard.
 */
export function useLearnerFocusSession(learnerId: string): WebFocusSessionSnapshot | null {
  return useLearnerFocusRead(learnerId).session;
}
