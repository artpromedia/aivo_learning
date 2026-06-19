import * as React from "react";
import { useResult } from "@mobile/shared";
import type { Result } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";

const ERR = { status: "error" as const, error: { code: "MOCK_5XX", message: "Mock error", ref: "AIVO-5XX-mock" } };

/** Wrap already-resolved content (e.g. i18n-driven pages) as a success Result. */
export function present<T>(data: T): Promise<Result<T>> {
  return Promise.resolve({ status: "success", data });
}

/**
 * Scenario-aware read: every data surface gets loading → empty | error | success
 * for free, driven by the in-app scenario toggle (mirrors NEXT_PUBLIC_MOCK_SCENARIO
 * on web). `empty` is the value returned for the empty scenario.
 */
export function useData<T>(fetcher: () => Promise<Result<T>>, deps: unknown[], empty: T) {
  const { scenario } = useApp();
  const wrapped = React.useCallback(
    () =>
      new Promise<Result<T>>((resolve) => {
        setTimeout(() => {
          if (scenario === "error") resolve(ERR as Result<T>);
          else if (scenario === "empty") resolve({ status: "success", data: empty });
          else fetcher().then(resolve);
        }, 260);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scenario, ...deps],
  );
  return useResult<T>(wrapped, [wrapped]);
}
