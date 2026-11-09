"use client";

/**
 * Shared loader for the W4 staff decide/author screens: the learner's
 * canonical plan head + its immutable version list, with every honest
 * terminal state kept distinct (loading / not-enabled / permission-denied /
 * no-plan / error). No screen below ever invents a plan or version — they
 * all render exactly one of these states.
 */
import * as React from "react";
import {
  isCanonicalNotEnabled,
  listLearnerPlans,
  listPlanVersions,
  type CanonicalPlanWire,
  type CanonicalVersionSummaryWire,
} from "@/lib/api/iepCanonical";
import { isPermissionDenied } from "./canonicalWire";

export type PlanVersionsState =
  | { status: "loading" }
  | { status: "not_enabled" }
  | { status: "denied" }
  | { status: "no_plan" }
  | { status: "error"; message: string }
  | { status: "ready"; plan: CanonicalPlanWire; versions: CanonicalVersionSummaryWire[] };

export function usePlanVersions(learnerId: string): { state: PlanVersionsState; reload: () => void } {
  const [state, setState] = React.useState<PlanVersionsState>({ status: "loading" });
  const [tick, setTick] = React.useState(0);

  React.useEffect(() => {
    let alive = true;
    setState({ status: "loading" });
    void (async () => {
      const plansResult = await listLearnerPlans(learnerId);
      if (!alive) return;
      if (plansResult.status !== "success") {
        if (isCanonicalNotEnabled(plansResult.error)) return setState({ status: "not_enabled" });
        if (isPermissionDenied(plansResult.error)) return setState({ status: "denied" });
        return setState({ status: "error", message: plansResult.error?.message ?? "Request failed" });
      }
      const plan = (plansResult.data ?? [])[0];
      if (!plan) return setState({ status: "no_plan" });
      const versionsResult = await listPlanVersions(plan.id);
      if (!alive) return;
      if (versionsResult.status !== "success") {
        if (isPermissionDenied(versionsResult.error)) return setState({ status: "denied" });
        return setState({ status: "error", message: versionsResult.error?.message ?? "Request failed" });
      }
      setState({ status: "ready", plan, versions: versionsResult.data ?? [] });
    })();
    return () => {
      alive = false;
    };
  }, [learnerId, tick]);

  const reload = React.useCallback(() => setTick((n) => n + 1), []);
  return { state, reload };
}
