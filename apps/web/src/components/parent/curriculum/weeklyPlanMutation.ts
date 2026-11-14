/**
 * One revision-bound weekly-plan write (contract §5). Every correction,
 * retry, withdrawal and conflict choice sends the revision the adult was
 * looking at; a 409 `revision_conflict` is its own outcome — the latest
 * plan is put on screen and nothing is applied until the adult acts again.
 */
import * as React from "react";
import type { Result } from "@/lib/contracts/types";
import { weeklyPlanRevisionConflict, type WeeklyPlan } from "@/lib/api/weekly-plans";

export type PlanMutationState = "idle" | "saving" | "stale" | "failed" | "badDate" | "unavailable";

export interface PlanMutationSink {
  /** The server's latest copy of a plan, from a write or a 409 body. */
  onPlan: (plan: WeeklyPlan) => void;
  /** Re-read the plan list and the effective sources. */
  onReload: () => void;
}

/** The route is not deployed (404/405/501): the action is unavailable, not failed. */
const routeAbsent = (result: Result<unknown>): boolean =>
  result.status === "error" && /^SVC_(404|405|501)$/.test(result.error?.code ?? "");

export function usePlanMutation({ onPlan, onReload }: PlanMutationSink) {
  const [state, setState] = React.useState<PlanMutationState>("idle");
  const busy = React.useRef(false);

  const run = React.useCallback(
    async (write: () => Promise<Result<WeeklyPlan | null>>): Promise<boolean> => {
      if (busy.current) return false;
      busy.current = true;
      setState("saving");
      try {
        const result = await write();
        if (result.status === "success" && result.data) {
          setState("idle");
          onPlan(result.data);
          onReload();
          return true;
        }
        const stale = weeklyPlanRevisionConflict(result);
        if (stale) {
          setState("stale");
          if (stale.plan) onPlan(stale.plan);
          onReload();
          return false;
        }
        const message = result.status === "error" ? String(result.error?.message ?? "") : "";
        setState(routeAbsent(result) ? "unavailable" : /calendar date/i.test(message) ? "badDate" : "failed");
        return false;
      } catch {
        setState("failed");
        return false;
      } finally {
        busy.current = false;
      }
    },
    [onPlan, onReload],
  );

  return { state, run, reset: React.useCallback(() => setState("idle"), []) };
}

/** An unreadable document: kept, but nothing read from it may be shown. */
export const planIsUnreadable = (plan: WeeklyPlan): boolean =>
  plan.needsCorrection?.reason === "extraction_failed";

/** Goals safe to show: none while the file is unread or could not be read. */
export const visibleObjectives = (plan: WeeklyPlan): WeeklyPlan["objectives"] =>
  planIsUnreadable(plan) || plan.status === "processing" || !Array.isArray(plan.objectives) ? [] : plan.objectives;
