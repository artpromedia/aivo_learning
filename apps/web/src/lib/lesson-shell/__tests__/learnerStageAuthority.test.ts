import { expect, it } from "vitest";
import type { AnswerResponse } from "@aivo/lesson-shell/client";
import type { StageCommand } from "@aivo/tutor-surface-protocol";
import { stageAttemptReceipt, stageChoiceResponse } from "../learnerStageAuthority";

const command: StageCommand = { commandId: "operation", ref: { sessionId: "session", problemId: "problem", revision: 0 }, payload: { kind: "attempt", response: { kind: "selection", surfaceId: "surface", ids: ["option:1"] } } };
const result = { result: "correct", advance: true, receipt: { receiptId: "receipt", lessonSessionId: "session", stepId: "problem", attemptKey: "operation" } } as AnswerResponse;
it("preserves the installed choice index and exact durable receipt identity", () => {
  expect(stageChoiceResponse(command)).toEqual({ choiceIndex: 1 });
  expect(stageAttemptReceipt(command, result)).toEqual({ kind: "attempt", result: { ref: command.ref, commandId: "operation", receiptId: "receipt", verdict: "correct", advance: true } });
});
it("does not infer correctness from an unreadable response", () => {
  const unreadable = { ...result, responseInterpretation: { status: "invalid" } } as unknown as AnswerResponse;
  expect(stageAttemptReceipt(command, unreadable)).toMatchObject({ kind: "attempt", result: { verdict: "unreadable", advance: false } });
});
it("rejects absent, malformed and cross-scope receipts and unknown outcomes", () => {
  for (const invalid of [{ ...result, receipt: undefined }, { ...result, result: "invented" }, { ...result, advance: undefined }, { ...result, receipt: { ...result.receipt, attemptKey: "another-operation" } }, { ...result, receipt: { ...result.receipt, stepId: "another-problem" } }]) expect(() => stageAttemptReceipt(command, invalid as AnswerResponse)).toThrow("conflict");
  expect(() => stageChoiceResponse({ ...command, payload: { kind: "attempt", response: { kind: "selection", surfaceId: "surface", ids: [] } } })).toThrow("unsupported");
});
