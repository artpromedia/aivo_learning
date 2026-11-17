import { describe, expect, it } from "vitest";
import { FLOW_TRACES, completion, flowRecorder } from "./learner-flow-fixtures.js";
import { ceremonyFromCompletion, reduceRecognition } from "../learner/recognition.js";
import { resolveCapturePolicy } from "../learner/speech.js";
import { StageCommandSchema } from "@aivo/tutor-surface-protocol";

describe("full hosted semantic fixture traces", () => {
  it.each(Object.entries(FLOW_TRACES))("%s has validated commands, evidence and authoritative final state", (name, events) => {
    const replay = flowRecorder();
    for (const event of events) replay.dispatch(event);
    for (const command of replay.commands.values()) expect(StageCommandSchema.safeParse(command).success).toBe(true);
    const state = replay.getSnapshot();
    expect(state.phase).toBe(name === "recognition" ? "complete" : "feedback");
    expect(state.pending).toBeNull();
    expect(state.outcome?.verdict).toBe("correct");
    expect([...replay.commands.values()].filter((command) => command.payload.kind === "attempt")).toHaveLength(name === "scaffold" ? 2 : 1);
    if (name === "numeric") expect([...replay.commands.values()][0].payload).toMatchObject({ response: { kind: "manipulation", answerText: "2", operations: [{ kind: "place", objectId: "half", targetId: "fourths" }] } });
    if (name === "ink") {
      expect([...replay.commands.values()][0].payload).toMatchObject({ response: { kind: "ink-ref", attemptId: "immutable-ink" } });
      expect(JSON.stringify([...replay.commands.values()])).not.toMatch(/points|transcript|audioBase64/);
    }
    if (name === "speech-unavailable") {
      const first = events[0];
      expect(first.type).toBe("SNAPSHOT_RECEIVED");
      if (first.type === "SNAPSHOT_RECEIVED") expect(resolveCapturePolicy({ organizationEnabled: true, consented: true, online: true, engineSupported: false, workspace: first.snapshot.workspace, servedLocale: "en", serviceLocales: ["en"], purpose: "assessed-speech", policyVersion: "v1" })).toEqual({ kind: "disabled", reason: "construct" });
      expect([...replay.commands.values()].every((command) => command.payload.kind !== "attempt" || command.payload.response.kind !== "voice-ref")).toBe(true);
    }
    if (name === "scaffold") { expect(state.snapshot?.ref.revision).toBe(1); expect(state.patchIds).toHaveLength(1); }
    if (name === "recognition") {
      expect(state.completionReceipt).toEqual(completion);
      const ceremony = ceremonyFromCompletion({ sessionId: completion.sessionId, learnerRecognition: { receipt: completion, grant: "pending" } });
      expect(ceremony.kind).toBe("received");
      expect(reduceRecognition(ceremony, { type: "RECOGNITION_READ", completionId: "wrong", grant: {} } as never)).toBe(ceremony);
    }
  });
});
