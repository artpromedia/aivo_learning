import type { AnswerResponse } from "@aivo/lesson-shell/client";
import { StageAuthorityError } from "@aivo/stage-runtime/learner";
import type { StageCommand, StageReceipt } from "@aivo/tutor-surface-protocol";
import { StageReceiptSchema } from "@aivo/tutor-surface-protocol";
import { ScaffoldPatchV1Schema } from "@aivo/tutor-surface-protocol";
import { adaptLessonShell, type AdaptLessonResponse } from "@/lib/api/lesson-shell";
import type { LearnerStageCapabilities } from "@aivo/tutor-surface-protocol";

export function stageSupportReceipt(command: StageCommand, value: unknown): StageReceipt {
  const patch = ScaffoldPatchV1Schema.safeParse(value);
  if (patch.success) {
    if (patch.data.sessionId !== command.ref.sessionId || patch.data.problemId !== command.ref.problemId || patch.data.baseRevision !== command.ref.revision || (patch.data.provenance && patch.data.provenance.requestId !== command.commandId)) throw new StageAuthorityError("conflict", false);
    return { kind: "support", commandId: command.commandId, patch: patch.data };
  }
  const unavailable = value as { kind?: unknown; reason?: unknown; practiceOnly?: unknown } | null;
  const receipt = StageReceiptSchema.safeParse({ kind: unavailable?.kind, reason: unavailable?.reason, practiceOnly: unavailable?.practiceOnly, commandId: command.commandId, ref: command.ref });
  if (!receipt.success || receipt.data.kind !== "support-unavailable") throw new StageAuthorityError("conflict", false);
  return receipt.data;
}
export async function requestStageSupport(command: StageCommand, capabilities: LearnerStageCapabilities, signal: AbortSignal, adopt: (result: AdaptLessonResponse, receipt: StageReceipt) => void, refetch: () => void): Promise<StageReceipt> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      adaptLessonShell(command.ref.sessionId, { stepId: command.ref.problemId, requestId: command.commandId, basePlanVersion: command.ref.revision, signal: "explain_another_way", learnerStage: { capabilities } }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new StageAuthorityError("unavailable", true)), 15000); }),
    ]);
    if (signal.aborted) throw new StageAuthorityError("conflict", false);
    if (result.status !== "success" || !result.data) {
      const detail = result.error?.details;
      if (result.error?.code === "SVC_409" || detail?.code === "plan_version_conflict" || detail?.code === "stale_cursor") {
        refetch();
        return { kind: "support-unavailable", ref: command.ref, commandId: command.commandId, reason: "stale", practiceOnly: false };
      }
      throw new StageAuthorityError("unavailable", ["NETWORK", "TIMEOUT", "REQUEST_TIMEOUT", "SERVICE_UNREACHABLE", "SVC_500", "SVC_502", "SVC_503", "SVC_504"].includes(result.error?.code ?? ""));
    }
    const receipt = stageSupportReceipt(command, result.data.learnerStagePatch);
    if (receipt.kind === "support" && receipt.patch.revision !== result.data.planVersion) throw new StageAuthorityError("conflict", false);
    adopt(result.data, receipt);
    return receipt;
  } finally { clearTimeout(timer); }
}

export function stageChoiceResponse(command: Pick<StageCommand, "payload">): { choiceIndex: number } {
  if (command.payload.kind !== "attempt" || command.payload.response.kind !== "selection" || command.payload.response.ids.length !== 1 || !/^option:[0-9]+$/.test(command.payload.response.ids[0])) throw new StageAuthorityError("unsupported", false);
  return { choiceIndex: Number(command.payload.response.ids[0].slice(7)) };
}
/** Wire answer for a stage attempt: a choice index, or a verified speech receipt reference (B10 §2.3; never audio or transcript). */
export function stageAttemptAnswer(command: Pick<StageCommand, "payload">): { response: Record<string, unknown>; inputMode?: "voice"; speech?: { attemptId: string; digest: string } } {
  if (command.payload.kind === "attempt" && command.payload.response.kind === "voice-ref") return { response: { saidAloud: true }, inputMode: "voice", speech: { attemptId: command.payload.response.attemptId, digest: command.payload.response.digest } };
  return { response: stageChoiceResponse(command) };
}
export function stageAnswerSubmission(command: Pick<StageCommand, "payload">): { response: Record<string, unknown>; domainResponse?: { schema: string; value: unknown }; inputMode?: "voice"; speech?: { attemptId: string; digest: string } } {
  if (command.payload.kind === "attempt" && command.payload.response.kind === "manipulation") {
    const response = command.payload.response;
    if (response.operations.some((op) => op.kind !== "place" || !op.operationId)) throw new StageAuthorityError("unsupported", false);
    const value = { version: 1, surfaceId: response.surfaceId, operations: response.operations, ...(response.answerText !== undefined ? { answerText: response.answerText } : {}) };
    // Include the semantic value in canonicalAnswerInput as well as the domain envelope:
    // the installed pending-attempt store must distinguish two different spatial answers.
    return { response: { spatial: value }, domainResponse: { schema: "learner-spatial@v1", value } };
  }
  return stageAttemptAnswer(command);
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
