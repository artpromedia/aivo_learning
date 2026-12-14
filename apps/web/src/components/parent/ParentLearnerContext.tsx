"use client";

import * as React from "react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type { Learner, FetchStatus, Result } from "@/lib/contracts/types";

/** Per-user key so two parents sharing a browser profile don't inherit each other's choice. */
const storageKey = (parentId: string) => `aivo_active_learner:${parentId}`;

/** Why the selection is not what the caller asked for. */
export type SelectionNotice = "access.revoked" | null;

interface ParentLearnersValue {
  /** The signed-in parent's user id (the provider's own `parentId`). */
  parentId: string;
  status: FetchStatus;
  /** The roster error code lets each view offer the appropriate recovery action. */
  errorCode?: string;
  learners: Learner[];
  activeLearner?: Learner;
  setActiveLearnerId: (id: string) => void;
  /** Set when the persisted learner is no longer authorized and we fell back. */
  notice: SelectionNotice;
  dismissNotice: () => void;
  reload: () => void;
}

const Ctx = React.createContext<ParentLearnersValue | null>(null);

export function useParentLearners(): ParentLearnersValue {
  const v = React.useContext(Ctx);
  if (!v) throw new Error("useParentLearners must be used within <ParentLearnerProvider>");
  return v;
}

/** The signed-in parent's id, or null outside the parent shell (never throws). */
export function useParentId(): string | null {
  return React.useContext(Ctx)?.parentId ?? null;
}

function readStored(parentId: string): string | undefined {
  try {
    return window.localStorage.getItem(storageKey(parentId)) ?? undefined;
  } catch {
    return undefined;
  }
}

function writeStored(parentId: string, id: string | undefined) {
  try {
    if (id) window.localStorage.setItem(storageKey(parentId), id);
    else window.localStorage.removeItem(storageKey(parentId));
  } catch {
    /* private mode — selection is per-session only, which still works */
  }
}

/**
 * The parent's active learner.
 *
 * The selection PERSISTS: a parent who picks their second child and reloads,
 * follows an emailed link, or comes back tomorrow still sees that child.
 * Previously this was plain `useState`, so every reload silently snapped back
 * to the first learner in the list — and a parent reading a report had no way
 * to tell it had changed under them.
 *
 * Resolution order, all re-checked against the server's authorized list:
 *   1. `?learnerId=` in the URL (a deep link wins, and updates the stored value)
 *   2. the persisted choice for this parent
 *   3. the first authorized learner
 *
 * If the persisted learner is no longer in the authorized list (access ended,
 * learner removed), we fall back to the first authorized learner AND surface
 * `notice: "access.revoked"` so the UI can say so instead of quietly showing a
 * different child's data.
 */
export function ParentLearnerProvider({
  parentId,
  children,
}: {
  parentId: string;
  children: React.ReactNode;
}) {
  const r = useResult(() => api.listLearnersForParent(parentId), [parentId]);
  const [requestedId, setRequestedId] = React.useState<string | undefined>();
  const [notice, setNotice] = React.useState<SelectionNotice>(null);
  const hydrated = React.useRef(false);

  // Hydrate from the deep link first, then storage. Runs after mount so the
  // server-rendered markup and the first client render agree.
  React.useEffect(() => {
    if (hydrated.current) return;
    hydrated.current = true;
    const fromLink = new URLSearchParams(window.location.search).get("learnerId") ?? undefined;
    const initial = fromLink ?? readStored(parentId);
    if (initial) setRequestedId(initial);
    if (fromLink) writeStored(parentId, fromLink);
  }, [parentId]);

  const learners = React.useMemo(() => r.data ?? [], [r.data]);
  const authorized = React.useMemo(
    () => (requestedId ? learners.find((l) => l.id === requestedId) : undefined),
    [learners, requestedId],
  );
  const activeLearner = authorized ?? learners[0];

  // A stored id that the server no longer authorizes is dropped, not honored.
  React.useEffect(() => {
    if (r.status !== "success" || !requestedId || learners.length === 0) return;
    if (authorized) return;
    setNotice("access.revoked");
    setRequestedId(undefined);
    writeStored(parentId, learners[0]?.id);
  }, [r.status, requestedId, authorized, learners, parentId]);

  const setActiveLearnerId = React.useCallback(
    (id: string) => {
      setNotice(null);
      setRequestedId(id);
      writeStored(parentId, id);
    },
    [parentId],
  );

  const value = React.useMemo<ParentLearnersValue>(
    () => ({
      parentId,
      status: r.status,
      errorCode: r.error?.code,
      learners,
      activeLearner,
      setActiveLearnerId,
      notice,
      dismissNotice: () => setNotice(null),
      reload: r.reload,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [parentId, r.status, r.error?.code, r.data, activeLearner, notice, setActiveLearnerId],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/**
 * Learner-scoped read that follows the active-learner context. While the
 * learner list is still resolving it stays in "loading"; once the list has
 * settled with NO learners it resolves to `empty` — so a brand-new parent
 * sees the page's real empty state instead of hanging on a spinner forever
 * (the old pattern gated the fetch on the id with a never-resolving Promise).
 */
export function useActiveLearnerResult<T>(
  fetcher: (learnerId: string) => Promise<Result<T>>,
  empty: T,
  deps: unknown[] = [],
) {
  const { status, activeLearner } = useParentLearners();
  const id = activeLearner?.id ?? "";
  return useResult<T>(
    () => (id ? fetcher(id) : Promise.resolve({ status: "success" as const, data: empty })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id, status, ...deps],
    {
      // GL-F10: while the scope is still resolving there is nothing to fetch,
      // so no request is issued and the hook reports loading — rather than
      // handing it a promise that never settles. Once the scope SETTLES with
      // no learner the fetcher runs and resolves empty, so each view shows
      // its real empty state instead of an endless spinner.
      enabled: Boolean(id) || status !== "loading",
      identity: id,
    },
  );
}
