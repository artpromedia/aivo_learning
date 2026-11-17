import type { LearnerSnapshotV1, ScaffoldPatchV1 } from "./learner-stage-v1.js";

export const LEARNER_STAGE_PARITY_SNAPSHOT: LearnerSnapshotV1 = {
  version: 1,
  position: 0,
  ref: { sessionId: "p03-standard-run", problemId: "p03-number-choice", revision: 0 },
  skillId: "number-recognition", locale: "en",
  prompt: [{ id: "number-prompt", text: "Choose a number.", lang: "en" }],
  workspace: { kind: "choices", surfaceId: "number-choices", options: [{ id: "option:0", label: "2" }, { id: "option:1", label: "3" }] },
  allowedActions: ["submit", "help", "replay", "break", "exit"],
};
export const LEARNER_STAGE_PARITY_PATCH: ScaffoldPatchV1 = {
  version: 1, sessionId: "p03-standard-run", problemId: "p03-number-choice", patchId: "p03-hint", decisionId: "p03-decision",
  baseRevision: 0, revision: 1, support: "hint", draftPolicy: "retain",
  prompt: [{ id: "number-prompt-hint", text: "Look at each number before choosing.", lang: "en" }],
};
