import { expect, it } from "vitest";
import type { AnswerResponse } from "@aivo/lesson-shell/client";
import type { StageCommand } from "@aivo/tutor-surface-protocol";
import { stageAnswerSubmission, stageSupportReceipt, stageAttemptReceipt, stageChoiceResponse } from "../learnerStageAuthority";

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
it("preserves choice and speech wire answers through the spatial-aware adapter", () => {
  expect(stageAnswerSubmission(command)).toEqual({ response: { choiceIndex: 1 } });
  const speech = { attemptId: "speech-attempt", digest: "a".repeat(64) };
  expect(stageAnswerSubmission({ payload: { kind: "attempt", response: { kind: "voice-ref", surfaceId: "surface", ...speech } } })).toEqual({ response: { saidAloud: true }, inputMode: "voice", speech });
});
it("keeps typed spatial confirmation and operation identity in both answer envelopes", () => {
  const operations = [{ kind: "place" as const, objectId: "half", targetId: "fourths", operationId: "move-1" }];
  const value = { version: 1, surfaceId: "surface", operations, answerText: "2" };
  expect(stageAnswerSubmission({ payload: { kind: "attempt", response: { kind: "manipulation", surfaceId: "surface", operations, answerText: "2" } } })).toEqual({ response: { spatial: value }, domainResponse: { schema: "learner-spatial@v1", value } });
});
it("rejects empty selection and spatial operations without delivery identity", () => {
  expect(() => stageAnswerSubmission({ payload: { kind: "attempt", response: { kind: "selection", surfaceId: "surface", ids: [] } } })).toThrow("unsupported");
  expect(() => stageAnswerSubmission({ payload: { kind: "attempt", response: { kind: "manipulation", surfaceId: "surface", operations: [{ kind: "place", objectId: "half", targetId: "fourths" }] } } })).toThrow("unsupported");
});
it("validates support receipts and rejects cross-session/problem/base-revision patches", () => {
  const patch = { version: 1, sessionId: "session", problemId: "problem", patchId: "patch", decisionId: "decision", baseRevision: 0, revision: 1, support: "hint", draftPolicy: "retain" };
  expect(stageSupportReceipt(command, patch)).toMatchObject({ kind: "support", commandId: "operation" });
  for (const changed of [{ sessionId: "other" }, { problemId: "other" }, { baseRevision: 2 }, { workspace: { kind: "unknown" } }]) expect(() => stageSupportReceipt(command, { ...patch, ...changed })).toThrow("conflict");
  expect(stageSupportReceipt(command, { kind: "support-unavailable", reason: "required-support-unmet", practiceOnly: true })).toMatchObject({ kind: "support-unavailable", ref: command.ref, practiceOnly: true });
  expect(() => stageSupportReceipt(command, { kind: "support-unavailable", reason: "invented" })).toThrow("conflict");
});
it("maps speech-surface alternatives to typed_fallback answers without a receipt", () => {
  const typed = { kind: "text" as const, surfaceId: "say:speech", value: "hola" };
  expect(stageAnswerSubmission({ payload: { kind: "attempt", response: typed } })).toEqual({ response: { text: "hola" }, inputMode: "type" });
  expect(stageAnswerSubmission({ payload: { kind: "attempt", response: typed }, authority: { inputMode: "voice" } })).toEqual({ response: { transcript: "hola" }, inputMode: "voice" });
  expect(stageAnswerSubmission({ payload: { kind: "attempt", response: { kind: "selection", surfaceId: "say:speech", ids: ["said-aloud"] } } })).toEqual({ response: { saidAloud: true } });
  for (const answer of [stageAnswerSubmission({ payload: { kind: "attempt", response: typed } }), stageAnswerSubmission({ payload: { kind: "attempt", response: { kind: "selection", surfaceId: "say:speech", ids: ["said-aloud"] } } })]) expect(answer).not.toHaveProperty("speech");
  expect(() => stageAnswerSubmission({ payload: { kind: "attempt", response: { kind: "text", surfaceId: "surface", value: "x" } } })).toThrow("unsupported");
});
