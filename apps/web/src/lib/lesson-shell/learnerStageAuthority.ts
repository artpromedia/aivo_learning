import type { AnswerResponse } from "@aivo/lesson-shell/client";
import { StageAuthorityError } from "@aivo/stage-runtime/learner";
import type { StageCommand, StageReceipt } from "@aivo/tutor-surface-protocol";
import { StageReceiptSchema } from "@aivo/tutor-surface-protocol";

export function stageChoiceResponse(command: Pick<StageCommand, "payload">): { choiceIndex: number } {
  if (command.payload.kind !== "attempt" || command.payload.response.kind !== "selection" || command.payload.response.ids.length !== 1 || !/^option:[0-9]+$/.test(command.payload.response.ids[0])) throw new StageAuthorityError("unsupported", false);
  return { choiceIndex: Number(command.payload.response.ids[0].slice(7)) };
}
/** Wire answer for a stage attempt: a choice index, or a verified speech receipt reference (B10 §2.3; never audio or transcript). */
export function stageAttemptAnswer(command: Pick<StageCommand, "payload">): { response: Record<string, unknown>; inputMode?: "voice"; speech?: { attemptId: string; digest: string } } {
  if (command.payload.kind === "attempt" && command.payload.response.kind === "voice-ref") return { response: { saidAloud: true }, inputMode: "voice", speech: { attemptId: command.payload.response.attemptId, digest: command.payload.response.digest } };
  return { response: stageChoiceResponse(command) };
}
export function stageAttemptReceipt(command: Pick<StageCommand, "ref" | "commandId">, result: AnswerResponse): StageReceipt {
  if (!["correct", "incorrect", "support", "accepted", "recorded"].includes(result.result) || typeof result.advance !== "boolean") throw new StageAuthorityError("conflict", false);
  const receipt = result.receipt;
  if (!receipt || receipt.lessonSessionId !== command.ref.sessionId || receipt.stepId !== command.ref.problemId || receipt.attemptKey !== command.commandId) throw new StageAuthorityError("conflict", false);
  const unreadable = !!result.accessBarrier?.supportKeys.length || (result.responseInterpretation && result.responseInterpretation.status !== "valid" && result.responseInterpretation.status !== "unscored");
  const parsed = StageReceiptSchema.safeParse({ kind: "attempt", result: { ref: command.ref, commandId: command.commandId, receiptId: receipt.receiptId, verdict: unreadable ? "unreadable" : result.result === "correct" ? "correct" : result.result === "incorrect" ? "retry" : "accepted-unscored", advance: !unreadable && result.advance } });
  if (!parsed.success) throw new StageAuthorityError("conflict", false);
  return parsed.data;
}
