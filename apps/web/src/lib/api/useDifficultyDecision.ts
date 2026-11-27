import * as React from "react";
import { decideDifficulty, decisionConflict, difficultyApprovalStands, type DifficultyFollowUp, type DifficultyChoice, type ProfileRecommendation } from "./recommendation-approvals";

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
export function useDifficultyDecision(rec: Pick<ProfileRecommendation, "id" | "learnerId" | "difficultyDecision"> & { status?: string; followUpResponses?: ProfileRecommendation["followUpResponses"] }) {
  const [choice, setChoice] = React.useState<DifficultyChoice | "">("");
  const [note, setNote] = React.useState("");
  const [state, setState] = React.useState<State>("idle");
  const [skillStrand, setSkillStrand] = React.useState("");
  const [savedFollowUps, setSavedFollowUps] = React.useState<DifficultyFollowUp[]>();
  const followUps = savedFollowUps ?? rec.followUpResponses ?? [];
  const postApproval = difficultyApprovalStands(rec.status);
  const allowed = postApproval ? rec.difficultyDecision?.canRecordFollowUp : rec.difficultyDecision?.canDecide;
  const writing = React.useRef(false);

  async function submit() {
    const decision = postApproval ? "decline" : choice;
    if (!allowed || !decision || writing.current || ["saved", "closed", "forbidden"].includes(state)) return;
    if (decision === "narrower_scope" && !skillStrand.trim()) return;
    writing.current = true;
    setState("busy");
    try {
      const result = await decideDifficulty(rec.id, decision, note, skillStrand.trim());
      if (result.status === "success") {
        const saved = result.data;
        const expected = decision === "decline" ? ["DECLINED"]
          : decision === "accept" ? ["APPROVED", "APPLIED"] : ["AMENDED", "APPLIED"];
        const recordedFollowUps = saved?.followUpResponses;
        const recordedDecline = decision === "decline" && difficultyApprovalStands(saved?.status) &&
          recordedFollowUps?.some(row => row.responseType === "decline" && row.approvalStood);
        const confirmed = saved?.id === rec.id && saved.learnerId === rec.learnerId &&
          (recordedDecline || (!postApproval && expected.includes(saved.status)));
        if (confirmed && recordedDecline) setSavedFollowUps(recordedFollowUps);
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
  return { choice, setChoice, note, setNote, skillStrand, setSkillStrand, followUps, postApproval, allowed, state, submit };
}
