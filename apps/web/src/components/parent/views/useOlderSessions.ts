"use client";

import * as React from "react";
import type { Session } from "@/lib/contracts/types";
import * as api from "@/lib/api";

/** Rows the parent Sessions view shows per page. */
export const SESSIONS_PAGE_SIZE = 20;

export type OlderSessionsStatus = "idle" | "loading" | "error" | "end";

interface OlderState {
  /** The first-page array these older rows continue; a new one resets them. */
  base: Session[] | undefined;
  rows: Session[];
  status: OlderSessionsStatus;
  /** undefined until the first older page answers: the first page decides. */
  hasMore: boolean | undefined;
  /** Rows the latest older page added (for the status announcement). */
  lastAdded: number;
}

const INITIAL: Omit<OlderState, "base"> = { rows: [], status: "idle", hasMore: undefined, lastAdded: 0 };

/**
 * Cursor paging over GET /api/family/learners/:id/sessions for the parent
 * Sessions view.
 *
 * `firstPage` is the answer to `listSessions(id, { limit: PAGE + 1 })`. It
 * shows PAGE rows; the control exists only when the extra row came back. An
 * older family-svc that ignores the parameters answers 20 rows, so the view
 * shows those 20 and no control — exactly today's behavior.
 *
 * Each older page is requested with the cursor of the OLDEST row shown
 * (startsAt + id), appended in server order (newest first) and de-duplicated
 * by id, so nothing already on screen moves or repeats — a session that
 * starts between two requests is newer than the cursor and never enters an
 * older page. A page that adds nothing new ends the list (defends against a
 * backend that honours `limit` but not the cursor).
 */
export function useOlderSessions(learnerId: string | undefined, firstPage: Session[] | undefined) {
  const [state, setState] = React.useState<OlderState>({ base: firstPage, ...INITIAL });
  // A new first page (learner switch, reload) starts the older pages over.
  const current = React.useMemo<OlderState>(
    () => (state.base === firstPage ? state : { base: firstPage, ...INITIAL }),
    [state, firstPage],
  );

  const firstRows = React.useMemo(() => (firstPage ?? []).slice(0, SESSIONS_PAGE_SIZE), [firstPage]);
  const firstHasMore = (firstPage?.length ?? 0) > SESSIONS_PAGE_SIZE;
  const rows = React.useMemo(() => [...firstRows, ...current.rows], [firstRows, current.rows]);
  const hasMore = current.hasMore ?? firstHasMore;

  // Settles that belong to an earlier first page (or learner) are dropped.
  const inFlight = React.useRef<symbol | null>(null);

  const loadOlder = React.useCallback(async () => {
    if (!learnerId || current.status === "loading" || !hasMore) return;
    const oldest = rows[rows.length - 1];
    if (!oldest) return;
    const token = Symbol("older-sessions");
    inFlight.current = token;
    const base = firstPage;
    setState({ ...current, base, status: "loading" });
    const res = await api.listSessions(learnerId, {
      limit: SESSIONS_PAGE_SIZE + 1,
      before: oldest.startsAt,
      beforeId: oldest.id,
    });
    if (inFlight.current !== token) return;
    inFlight.current = null;
    setState((prev) => {
      if (prev.base !== base) return prev;
      if (res.status !== "success") return { ...prev, status: "error" };
      const page = res.data ?? [];
      const seen = new Set([...firstRows, ...prev.rows].map((r) => r.id));
      const fresh = page.slice(0, SESSIONS_PAGE_SIZE).filter((r) => !seen.has(r.id));
      const more = page.length > SESSIONS_PAGE_SIZE && fresh.length > 0;
      return {
        base,
        rows: [...prev.rows, ...fresh],
        status: more ? "idle" : "end",
        hasMore: more,
        lastAdded: fresh.length,
      };
    });
  }, [learnerId, current, hasMore, rows, firstPage, firstRows]);

  return {
    rows,
    /** Whether the "older sessions" control is offered at all. */
    showControl: hasMore || current.status === "loading" || current.status === "error",
    status: current.status,
    lastAdded: current.lastAdded,
    /** True once an older page has been requested (the end state is then explicit). */
    paged: current.hasMore !== undefined || current.status !== "idle",
    loadOlder,
  };
}
