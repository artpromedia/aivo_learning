/**
 * useResult — tiny hook to consume the mock API uniformly.
 * Gives every screen loading / error / empty / success for free.
 *
 *   const r = useResult(() => api.listConversations(), []);
 *   if (r.status === "loading") return <Loading />;
 *   if (r.status === "error")   return <ErrorState onRetry={r.reload} />;
 *   if (!r.data?.length)        return <EmptyState />;
 *   return <List items={r.data} />;
 *
 * Phase 3: when lib/api swaps mocks for real fetches, this hook is unchanged.
 */
import { useEffect, useState, useCallback } from "react";
import type { Result } from "../contracts/types";

export function useResult<T>(fetcher: () => Promise<Result<T>>, deps: unknown[] = []) {
  const [state, setState] = useState<Result<T>>({ status: "loading" });
  const load = useCallback(() => {
    let alive = true;
    setState({ status: "loading" });
    fetcher().then((r) => { if (alive) setState(r); });
    return () => { alive = false; };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => load(), [load]);
  return { ...state, reload: load };
}
