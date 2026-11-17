import { describe, expect, it } from "vitest";
import type { LearnerSnapshotV1 } from "@aivo/tutor-surface-protocol";
import { initialLearnerStageState, reduceLearnerStage } from "../learner/machine.js";
import { stageDraftEvidence } from "../learner/spatial.js";
import { SPEECH_SAID_ALOUD } from "../learner/speech-alternatives.js";

const ref = { sessionId: "s", problemId: "say", revision: 1 };
const snapshot = (audioPolicy: "permitted" | "alternative-required" = "permitted"): LearnerSnapshotV1 => ({ version: 1, ref, position: 0, skillId: "say", locale: "es-ES", prompt: [{ id: "p", text: "Say hola", lang: "es-ES" }], workspace: { kind: "speech", surfaceId: "say:speech", audioPolicy }, allowedActions: ["submit", "help", "replay", "break", "exit"] });
const ready = (s = snapshot()) => reduceLearnerStage(initialLearnerStageState(), { type: "SNAPSHOT_RECEIVED", snapshot: s });

describe("speech surface alternatives", () => {
  it("accepts typed text as a draft and submits it as text evidence, never voice-ref", () => {
    let state = reduceLearnerStage(ready(), { type: "DRAFT_UPDATED", ref, draft: { kind: "text", surfaceId: "say:speech", value: "" } });
    expect(stageDraftEvidence(state.snapshot!.workspace, state.draft)).toBeNull();
    state = reduceLearnerStage(state, { type: "DRAFT_UPDATED", ref, draft: { kind: "text", surfaceId: "say:speech", value: " hola " } });
    const evidence = stageDraftEvidence(state.snapshot!.workspace, state.draft);
    expect(evidence).toEqual({ kind: "text", surfaceId: "say:speech", value: "hola" });
    state = reduceLearnerStage(state, { type: "ATTEMPT_SUBMITTED", ref, commandId: "c1", evidence: evidence! });
    expect(state.pending?.command.payload).toEqual({ kind: "attempt", response: { kind: "text", surfaceId: "say:speech", value: "hola" } });
  });
  it("accepts only the reserved self-attestation as a selection", () => {
    const state = ready();
    expect(reduceLearnerStage(state, { type: "DRAFT_UPDATED", ref, draft: { kind: "selection", surfaceId: "say:speech", ids: ["option:0"] } }).draft).toBeNull();
    const attested = reduceLearnerStage(state, { type: "DRAFT_UPDATED", ref, draft: { kind: "selection", surfaceId: "say:speech", ids: [SPEECH_SAID_ALOUD] } });
    expect(stageDraftEvidence(attested.snapshot!.workspace, attested.draft)).toEqual({ kind: "selection", surfaceId: "say:speech", ids: [SPEECH_SAID_ALOUD] });
  });
  it("keeps alternatives available when the construct requires them, while voice-ref is refused", () => {
    const state = ready(snapshot("alternative-required"));
    expect(reduceLearnerStage(state, { type: "ATTEMPT_SUBMITTED", ref, commandId: "v", evidence: { kind: "voice-ref", surfaceId: "say:speech", attemptId: "a", digest: "b".repeat(64) } }).pending).toBeNull();
    expect(reduceLearnerStage(state, { type: "ATTEMPT_SUBMITTED", ref, commandId: "t", evidence: { kind: "text", surfaceId: "say:speech", value: "hola" } }).pending).not.toBeNull();
  });
  it("refuses over-long or blank text and alternatives on a different surface", () => {
    const state = ready();
    expect(reduceLearnerStage(state, { type: "ATTEMPT_SUBMITTED", ref, commandId: "x", evidence: { kind: "text", surfaceId: "say:speech", value: "a".repeat(401) } }).pending).toBeNull();
    expect(reduceLearnerStage(state, { type: "ATTEMPT_SUBMITTED", ref, commandId: "y", evidence: { kind: "text", surfaceId: "say:speech", value: "   " } }).pending).toBeNull();
    expect(reduceLearnerStage(state, { type: "ATTEMPT_SUBMITTED", ref, commandId: "z", evidence: { kind: "text", surfaceId: "other", value: "hola" } }).pending).toBeNull();
  });
  it("an offline blip before Submit leaves no recovery prompt; a pending command keeps it", () => {
    const offline = reduceLearnerStage(ready(), { type: "INTERRUPTED", reason: "offline" });
    expect(offline.recoveryAvailable).toBe(false);
    const blip = reduceLearnerStage(offline, { type: "RESUMED" });
    expect(blip.recoveryAvailable).toBe(false);
    const queued = reduceLearnerStage(ready(), { type: "ATTEMPT_SUBMITTED", ref, commandId: "c", evidence: { kind: "text", surfaceId: "say:speech", value: "hola" } });
    expect(reduceLearnerStage(reduceLearnerStage(queued, { type: "INTERRUPTED", reason: "offline" }), { type: "RESUMED" }).recoveryAvailable).toBe(true);
  });
});
