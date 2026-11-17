import type { AttemptEvidence, StageCompletionReceipt as CompletionReceipt, LearnerSnapshotV1, LessonRef, ScaffoldPatchV1, StageCommand, Verdict, WorkspaceDraft } from "@aivo/tutor-surface-protocol";

export type { AttemptEvidence, StageCompletionReceipt as CompletionReceipt, LearnerSnapshotV1, LessonRef, ScaffoldPatchV1, SemanticOperation, StageCommand, StageIdentity, StageReceipt, Verdict, Workspace, WorkspaceDraft } from "@aivo/tutor-surface-protocol";
export type StagePhase = "loading" | "prompting" | "working" | "checking" | "feedback" | "scaffolding" | "walkthrough" | "completing" | "complete" | "paused" | "recovering";
export type CommandStatus = "queued" | "sending" | "receipt-uncertain" | "acknowledged";
export type StageEvent =
  | { type: "SNAPSHOT_RECEIVED"; snapshot: LearnerSnapshotV1 }
  | { type: "DRAFT_UPDATED"; ref: LessonRef; draft: WorkspaceDraft }
  | { type: "ATTEMPT_SUBMITTED"; ref: LessonRef; commandId: string; evidence: AttemptEvidence; authority?: StageCommand["authority"] }
  | { type: "VERDICT_RECEIVED"; ref: LessonRef; commandId: string; verdict: Verdict; receiptId: string; advance?: boolean }
  | { type: "PATCH_RECEIVED"; patch: ScaffoldPatchV1 }
  | { type: "PATCH_ACCEPTED"; patchId: string }
  | { type: "SUPPORT_REQUESTED"; ref: LessonRef; commandId: string; reason: "learner-help" | "verified-difficulty" | "required-support" }
  | { type: "REPRESENTATION_ACCEPTED"; ref: LessonRef; patchId: string }
  | { type: "PRACTICE_REQUESTED"; ref: LessonRef }
  | { type: "ORIGINAL_VIEW_RESTORED"; ref: LessonRef }
  | { type: "WALKTHROUGH_STEP_RETREATED"; ref: LessonRef; cueId: string }
  | { type: "SUPPORT_UNAVAILABLE"; ref: LessonRef; commandId: string; reason: "material-unavailable" | "policy-refused" | "required-support-unmet" | "offline" | "stale"; practiceOnly: boolean }
  | { type: "INTERACTION_STARTED"; ref: LessonRef; interactionId: string; kind: "gesture" | "composition" }
  | { type: "GESTURE_SETTLED"; ref: LessonRef; gestureId: string; outcome: "cancelled" }
  | { type: "GESTURE_SETTLED"; ref: LessonRef; gestureId: string; outcome: "moved"; move?: import("@aivo/tutor-surface-protocol").SpatialMove }
  | { type: "GESTURE_SETTLED"; ref: LessonRef; gestureId: string; outcome: "ink"; draftVersion?: number }
  | { type: "COMPOSITION_SETTLED"; ref: LessonRef; interactionId: string }
  | { type: "WALKTHROUGH_STEP_ADVANCED"; ref: LessonRef; cueId: string }
  | { type: "COMPLETION_REQUESTED"; ref: LessonRef; completionOpId: string }
  | { type: "COMPLETION_CONFIRMED"; completionOpId: string; receipt: CompletionReceipt }
  | { type: "COMMAND_RESTORED"; command: StageCommand; status: CommandStatus }
  | { type: "COMMAND_STATUS_CHANGED"; commandId: string; status: CommandStatus }
  | { type: "COMMAND_NOT_QUEUED"; commandId: string }
  | { type: "CHECKING_DELAY_ELAPSED"; commandId: string }
  | { type: "RECOVERY_TIMEOUT"; commandId: string }
  | { type: "INTERRUPTED"; reason: "offline" | "focus" | "background" | "auth" | "conflict" }
  | { type: "RESUMED" }
  | { type: "ACCOUNT_CHANGED" };
