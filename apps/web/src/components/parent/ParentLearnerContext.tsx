"use client";

import * as React from "react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type { Learner, FetchStatus, Result } from "@/lib/contracts/types";

interface ParentLearnersValue {
  status: FetchStatus;
  learners: Learner[];
  activeLearner?: Learner;
  setActiveLearnerId: (id: string) => void;
  reload: () => void;
}

const Ctx = React.createContext<ParentLearnersValue | null>(null);

export function useParentLearners(): ParentLearnersValue {
  const v = React.useContext(Ctx);
  if (!v) throw new Error("useParentLearners must be used within <ParentLearnerProvider>");
  return v;
}

export function ParentLearnerProvider({
  parentId,
  children,
}: {
  parentId: string;
  children: React.ReactNode;
}) {
  const r = useResult(() => api.listLearnersForParent(parentId), [parentId]);
  const [activeId, setActiveId] = React.useState<string | undefined>();

  const learners = r.data ?? [];
  const activeLearner = learners.find((l) => l.id === activeId) ?? learners[0];

  const value = React.useMemo<ParentLearnersValue>(
    () => ({
      status: r.status,
      learners,
      activeLearner,
      setActiveLearnerId: setActiveId,
      reload: r.reload,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [r.status, r.data, activeId],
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
    () => {
      if (id) return fetcher(id);
      if (status === "loading") return new Promise<never>(() => {});
      return Promise.resolve({ status: "success" as const, data: empty });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id, status, ...deps],
  );
}
