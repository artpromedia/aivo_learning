"use client";

import * as React from "react";
import type { UseResultState } from "@/lib/api/useResult";

export interface StaleFallback<T> {
  /** The newest payload the server returned FOR THIS IDENTITY, if any. */
  data: T | undefined;
  /**
   * True when the CURRENT read failed but an earlier one for the same identity
   * succeeded — so what is on screen is real, just possibly out of date.
   */
  stale: boolean;
}

/**
 * Keep the last payload the server returned so a FAILED re-read degrades to
 * "may be out of date" instead of blanking a list the parent was reading
 * (D03 §1 "stale fetch"). `useResult` replaces its state with the error, which
 * is right for a first load and wrong for a refresh after a send.
 *
 * `identity` is what the payload belongs to — the learner+scope of a thread
 * list, a conversation id — and MUST be the same thing the `useResult` call
 * was keyed by. On the render where it changes, `useResult` is still holding
 * the previous subject's data (it resets in its own effect, one render later),
 * so that pass reports nothing at all: one child's threads must never appear,
 * even for a frame, under another child's name.
 */
export function useStaleFallback<T>(r: UseResultState<T>, identity: string): StaleFallback<T> {
  const [held, setHeld] = React.useState<{ identity: string; data: T } | null>(null);
  const seen = React.useRef(identity);
  const switching = seen.current !== identity;

  React.useEffect(() => {
    if (seen.current !== identity) {
      seen.current = identity;
      return;
    }
    if (r.status === "success" && r.data !== undefined) setHeld({ identity, data: r.data });
  }, [r.status, r.data, identity]);

  const fallback = held && held.identity === identity ? held.data : undefined;
  const data = switching ? undefined : (r.data ?? fallback);
  return { data, stale: !switching && r.status === "error" && data !== undefined };
}
