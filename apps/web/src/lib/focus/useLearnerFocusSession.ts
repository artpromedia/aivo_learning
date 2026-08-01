"use client";

/**
 * useLearnerFocusSession — lightweight poll of the learner's active Focus
 * session (GET /api/learn/focus/session). Non-breaking by design: any error
 * or missing data resolves to null, so surfaces render exactly as they did
 * before Focus existed. The server stays the source of session state; the
 * poll only refreshes the snapshot (60s, paused while the tab is hidden).
 */
import * as React from "react";
import * as api from "@/lib/api";
import type { WebFocusSessionSnapshot } from "./guard";

const POLL_MS = 60_000;

export function useLearnerFocusSession(learnerId: string): WebFocusSessionSnapshot | null {
  const [session, setSession] = React.useState<WebFocusSessionSnapshot | null>(null);

  React.useEffect(() => {
    if (!learnerId) return;
    let alive = true;
    let inFlight = false;

    const load = async () => {
      if (inFlight) return;
      inFlight = true;
      const res = await api.getLearnerActiveFocusSession(learnerId);
      inFlight = false;
      if (!alive) return;
      if (res.status === "success" && res.data?.active) {
        const a = res.data.active;
        setSession({
          state: a.state,
          sessionType: a.sessionType,
          verifiedCapability: a.verifiedCapability,
          requestedCapability: a.requestedCapability,
          localDeadline: a.localDeadline,
          deviceId: a.deviceId,
        });
      } else {
        // Errors and empty answers both mean "no chip, no guard" — never a
        // stale claim, never a blocked child on a failed fetch.
        setSession(null);
      }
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
    };
  }, [learnerId]);

  return session;
}
