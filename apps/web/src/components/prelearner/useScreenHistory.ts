import { useEffect, useRef } from "react";
import type { PreparationEntry } from "@aivo/prelearner/controller";
import type { ScreenId } from "@aivo/prelearner";
import type { Flow } from "./UI";

interface Visit {
  instance: string;
  screen: ScreenId;
  requestId: string | null;
  reportId: string | null;
}
/** Back and forward replay read-only navigation. Authorization and each mutation stay with the controller. */
let nextInstance = 0;
export function useScreenHistory(flow: Flow, entry: PreparationEntry) {
  const id = useRef<string | null>(null),
    current = useRef({ flow, entry }),
    restoring = useRef(false);
  current.current = { flow, entry };
  useEffect(() => {
    id.current = String(performance.timeOrigin) + "/" + String(++nextInstance);
    const pop = async (event: PopStateEvent) => {
      const visit = (event.state as { aivoPreparation?: Visit } | null)
        ?.aivoPreparation;
      if (!visit || visit.instance !== id.current) return;
      const { flow: f, entry: e } = current.current;
      if (f.loading) return;
      const a = f.actions;
      restoring.current = true;
      try {
        const editing = f.screen === "R3" || f.screen === "R4";
        if (editing && visit.screen !== "R3" && visit.screen !== "R4") {
          await a.saveExit();
          if (a.getSnapshot().screen !== "R2") {
            // The browser already moved its history index. Return it to the
            // visible form, leaving the unsaved answers and retry controls live.
            window.history.pushState(
              {
                ...window.history.state,
                aivoPreparation: {
                  instance: id.current,
                  screen: f.screen,
                  requestId: f.selectedRequestId,
                  reportId: f.reportId,
                } satisfies Visit,
              },
              "",
            );
            return;
          }
          if (visit.screen === "R2") return;
        }
        switch (visit.screen) {
          case "CO1":
          case "LW1":
          case "R0":
            await a.home();
            break;
          case "CO2":
            if (e.kind === "coordinator") await a.choose();
            break;
          case "CO3":
            if (e.kind === "coordinator" && visit.requestId)
              await a.details(visit.requestId);
            break;
          case "CO4":
            if (e.kind === "coordinator")
              await a.showPlan(visit.reportId ?? undefined);
            break;
          case "R1":
            if (e.kind === "link") {
              await a.home();
              await a.openLink();
            }
            break;
          case "R2":
            if (f.draft) await a.saveExit();
            else if (e.kind === "coordinator") await a.own();
            else if (f.task) await a.revalidate();
            else await a.reload();
            break;
          case "R3":
            if (f.draft) await a.enter();
            else await a.home();
            break;
          case "R4":
            if (f.draft) await a.review();
            else await a.home();
            break;
          // A browser navigation never starts a new learner session, reopens a submission or accepts a link.
          default:
            await a.home();
        }
      } finally {
        restoring.current = false;
      }
    };
    const handle = (e: PopStateEvent) => {
      void pop(e);
    };
    window.addEventListener("popstate", handle);
    return () => window.removeEventListener("popstate", handle);
  }, [flow.actions]);
  useEffect(() => {
    if (!id.current || restoring.current || flow.loading) return;
    const visit: Visit = {
      instance: id.current,
      screen: flow.screen,
      requestId: flow.selectedRequestId,
      reportId: flow.reportId,
    };
    const state = window.history.state ?? {},
      old = state.aivoPreparation as Visit | undefined;
    if (
      old?.instance === visit.instance &&
      old.screen === visit.screen &&
      old.requestId === visit.requestId &&
      old.reportId === visit.reportId
    )
      return;
    // Keep Next's internal router state intact. No response, token, or learner identity is written here.
    if (old?.instance === visit.instance)
      window.history.pushState({ ...state, aivoPreparation: visit }, "");
    else window.history.replaceState({ ...state, aivoPreparation: visit }, "");
  }, [
    flow.actions,
    flow.screen,
    flow.loading,
    flow.selectedRequestId,
    flow.reportId,
  ]);
}
