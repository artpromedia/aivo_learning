import * as React from "react";
import { decideDifficulty, decisionConflict, type DifficultyChoice, type ProfileRecommendation } from "./recommendation-approvals";

export const difficultyChoices: readonly DifficultyChoice[] = ["accept", "smallerStep", "slowerPacing", "extraExamples", "decline"];

export function difficultyBands(rec: Pick<ProfileRecommendation, "proposedValue">) {
  const proposed = rec.proposedValue;
  if (!proposed || typeof proposed !== "object") return null;
  const { from, to } = proposed as { from?: unknown; to?: unknown };
  if ((typeof from !== "number" && typeof from !== "string") || (typeof to !== "number" && typeof to !== "string")) return null;
  return { from: String(from), to: String(to) };
}

type State = "idle" | "busy" | "saved" | "closed" | "forbidden" | "failed";

/** Shared by the web and native controls. A confirmed response must describe
 * the same learner and recommendation, including after a retry. */
export function useDifficultyDecision(rec: Pick<ProfileRecommendation, "id" | "learnerId" | "difficultyDecision">) {
  const [choice, setChoice] = React.useState<DifficultyChoice | "">("");
  const [note, setNote] = React.useState("");
  const [state, setState] = React.useState<State>("idle");
  const writing = React.useRef(false);

  async function submit() {
    if (!rec.difficultyDecision?.canDecide || !choice || writing.current || ["saved", "closed", "forbidden"].includes(state)) return;
    writing.current = true;
    setState("busy");
    try {
      const result = await decideDifficulty(rec.id, choice, note);
      if (result.status === "success") {
        const saved = result.data;
        const expected = choice === "decline" ? ["DECLINED"]
          : choice === "accept" ? ["APPROVED", "APPLIED"] : ["AMENDED", "APPLIED"];
        const confirmed = saved?.id === rec.id && saved.learnerId === rec.learnerId &&
          expected.includes(saved.status);
        setState(confirmed ? "saved" : "failed");
      } else if (decisionConflict(result)) {
        setState("closed");
      } else {
        setState(result.error?.code === "SVC_403" ? "forbidden" : "failed");
      }
    } catch {
      setState("failed");
    } finally {
      writing.current = false;
    }
  }
  return { choice, setChoice, note, setNote, state, submit };
}
