import * as React from "react";
import { api } from "@mobile/shared";
import type { Session } from "@mobile/shared";

/**
 * Cursor paging over GET /api/family/learners/:id/sessions for the native
 * parent Sessions screen. The rules are the web hook's
 * (apps/web/src/components/parent/views/useOlderSessions.ts), kept in step:
 *
 *   - the first page is `listSessions(id, { limit: PAGE + 1 })`; PAGE rows
 *     show, and older rows exist only when the extra row came back. An older
 *     family-svc ignores the parameters and answers its 20 most recent, so
 *     the screen shows those 20 and no control (no request is ever made);
 *   - each older page is requested with the startsAt and id of the OLDEST
 *     row shown (the last one, rows being in server order, newest first),
 *     sent exactly as received;
 *   - it is appended below, de-duplicated by id, so nothing already on screen
 *     moves or repeats; a page that adds nothing new ends the list (defends
 *     against a backend that honours `limit` but not the cursor).
 *
 * Native adds the deep-link seek: when the route names a session that is not
 * among the rows held, older pages are fetched automatically, at most
 * SEEK_PAGE_BOUND of them per budget, until it is found or the list ends.
 */
export const SESSIONS_PAGE_SIZE = 20;

/**
 * Older pages fetched automatically while looking for a deep-linked session
 * before the screen stops and says so: 5 pages after the first, i.e. the 120
 * most recent sessions (several months of daily lessons). Each page is one
 * sequential round trip the parent waits through behind a loading state, so
 * the bound keeps that wait to a few seconds on a slow network and caps the
 * requests one link can cause. Past it the parent sees an honest "not among
 * the N most recent" state with the older-sessions control, and each press of
 * it grants another bound.
 */
export const SEEK_PAGE_BOUND = 5;

export type OlderSessionsStatus = "idle" | "loading" | "error" | "end";
export type SeekStatus = "none" | "searching" | "found" | "missing" | "bounded" | "error";

/** Merge one older page into the rows held (pure; exported for tests). */
export function mergeOlderPage(held: Session[], page: Session[]): { fresh: Session[]; more: boolean } {
  const seen = new Set(held.map((r) => r.id));
  const fresh = page.slice(0, SESSIONS_PAGE_SIZE).filter((r) => !seen.has(r.id));
  return { fresh, more: page.length > SESSIONS_PAGE_SIZE && fresh.length > 0 };
}

interface OlderState {
  /** The first-page array these older rows continue; a new one resets them. */
  base: Session[] | undefined;
  rows: Session[];
  status: OlderSessionsStatus;
  /** undefined until the first older page answers: the first page decides. */
  hasMore: boolean | undefined;
  /** Rows the latest older page added (for the announcement). */
  lastAdded: number;
  /** Older pages fetched successfully (counts against the seek budget). */
  pages: number;
  /** Older pages the deep-link seek may fetch on its own. */
  budget: number;
}

const INITIAL: Omit<OlderState, "base"> = { rows: [], status: "idle", hasMore: undefined, lastAdded: 0, pages: 0, budget: SEEK_PAGE_BOUND };

export function useOlderSessions({
  learnerId,
  enabled,
  firstPage,
  seekId,
}: {
  learnerId: string;
  /** The same gate the first read used (learner + domain permission). */
  enabled: boolean;
  firstPage: Session[] | undefined;
  /** A session id the route asks for, if any. */
  seekId?: string;
}) {
  // A first page belongs to the learner that was selected when it arrived.
  // At a learner switch the read for the new learner starts one commit
  // later, so for one render the previous learner's page is still in hand
  // under the new learner id: it is not used as this learner's page (no
  // seek step and no cursor from it is sent for the new learner). C8.
  const owners = React.useRef(new WeakMap<Session[], string>());
  if (firstPage && !owners.current.has(firstPage)) owners.current.set(firstPage, learnerId);
  const ownPage = firstPage && owners.current.get(firstPage) === learnerId ? firstPage : undefined;
  return useOlderPages({ learnerId, enabled, firstPage: ownPage, seekId });
}

function useOlderPages({
  learnerId,
  enabled,
  firstPage,
  seekId,
}: {
  learnerId: string;
  enabled: boolean;
  firstPage: Session[] | undefined;
  seekId?: string;
}) {
  const [state, setState] = React.useState<OlderState>({ base: firstPage, ...INITIAL });
  // A new first page (learner switch, reload) starts the older pages over.
  const current = React.useMemo<OlderState>(
    () => (state.base === firstPage ? state : { base: firstPage, ...INITIAL }),
    [state, firstPage],
  );

  const firstRows = React.useMemo(() => (firstPage ?? []).slice(0, SESSIONS_PAGE_SIZE), [firstPage]);
  const firstHasMore = (firstPage?.length ?? 0) > SESSIONS_PAGE_SIZE;
  const rows = React.useMemo(() => [...firstRows, ...current.rows], [firstRows, current.rows]);
  const hasMore = enabled && (current.hasMore ?? firstHasMore);

  // Settles that belong to an earlier first page (or an unmounted screen) are dropped.
  const inFlight = React.useRef<symbol | null>(null);
  React.useEffect(() => {
    inFlight.current = null;
    return () => { inFlight.current = null; };
  }, [firstPage, learnerId]);

  const loadOlder = React.useCallback(async (opts?: { grant?: boolean }) => {
    if (!enabled || !learnerId || current.status === "loading" || inFlight.current || !hasMore) return;
    const oldest = rows[rows.length - 1];
    if (!oldest) return;
    const token = Symbol("older-sessions");
    inFlight.current = token;
    const base = firstPage;
    setState({ ...current, base, status: "loading", budget: opts?.grant ? current.pages + SEEK_PAGE_BOUND : current.budget });
    // strict: an unreachable service or a refusal is an error with a retry,
    // never degraded to an empty page (which would read as the end of the
    // list, or as "this session is not on record" for a deep link).
    let res: Awaited<ReturnType<typeof api.listSessions>>;
    try {
      res = await api.listSessions(learnerId, {
        limit: SESSIONS_PAGE_SIZE + 1,
        before: oldest.startsAt,
        beforeId: oldest.id,
      }, { strict: true });
    } catch (err) {
      // A rejected read must not leave the control stuck loading.
      res = { status: "error", error: { code: "SVC_REJECTED", message: String(err), ref: "AIVO-SESSIONS-OLDER" } };
    }
    if (inFlight.current !== token) return;
    inFlight.current = null;
    setState((prev) => {
      if (prev.base !== base) return prev;
      if (res.status !== "success") return { ...prev, status: "error" };
      const { fresh, more } = mergeOlderPage([...firstRows, ...prev.rows], res.data ?? []);
      return {
        ...prev,
        rows: [...prev.rows, ...fresh],
        status: more ? "idle" : "end",
        hasMore: more,
        lastAdded: fresh.length,
        pages: prev.pages + 1,
      };
    });
  }, [enabled, learnerId, current, hasMore, rows, firstPage, firstRows]);

  const found = !!seekId && rows.some((r) => r.id === seekId);
  const seek: SeekStatus = !seekId || firstPage === undefined
    ? "none"
    : found
      ? "found"
      : current.status === "error"
        ? "error"
        : !hasMore
          ? "missing"
          : current.status === "loading" || current.pages < current.budget
            ? "searching"
            : "bounded";

  // The seek drives itself one page at a time while it is under budget.
  React.useEffect(() => {
    if (seek === "searching" && current.status === "idle") void loadOlder();
  }, [seek, current.status, loadOlder]);

  return {
    rows,
    /** Whether the "older sessions" control is offered at all. */
    showControl: hasMore || current.status === "loading" || current.status === "error",
    status: current.status,
    lastAdded: current.lastAdded,
    /** Older pages loaded so far (re-keys announcements of equal pages). */
    pages: current.pages,
    /** True once an older page has been requested (the end state is then explicit). */
    paged: current.hasMore !== undefined || current.status !== "idle",
    seek,
    loadOlder,
  };
}
