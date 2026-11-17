import { describe, expect, it } from "vitest";
import { LEARNER_STAGE_CAPABILITIES, isLearnerStageStep, projectLearnerStage } from "../src/learner-stage-projection.js";
import type { ClientStep } from "../src/types.js";

const speak = { id: "say-hola", kind: "speak", prompt: "Say hola", speechTarget: { lang: "es-ES" } } as unknown as ClientStep;
const input = { sessionId: "s-1", step: speak, planVersion: 2, locale: "en", capabilities: LEARNER_STAGE_CAPABILITIES };

describe("learner stage speech projection", () => {
  it("serves a plain speak step as a speech surface in the modelled utterance's language", () => {
    const envelope = projectLearnerStage(input);
    expect(envelope.kind).toBe("snapshot");
    if (envelope.kind !== "snapshot") return;
    expect(envelope.snapshot.workspace).toEqual({ kind: "speech", surfaceId: "say-hola:speech", audioPolicy: "permitted" });
    expect(envelope.snapshot.locale).toBe("es-ES");
    expect(envelope.snapshot.prompt[0]).toMatchObject({ text: "Say hola", lang: "es-ES" });
    expect(JSON.stringify(envelope)).not.toMatch(/answer|expected|correct/i);
  });
  it("stays on the lesson-shell path for a client without voice-ref receipts", () => {
    const capabilities = { ...LEARNER_STAGE_CAPABILITIES, inputKinds: ["selection", "text"] as const, responseModes: ["tap", "type"] as const };
    expect(isLearnerStageStep(speak, capabilities as never)).toBe(false);
    expect(isLearnerStageStep(speak)).toBe(false);
    expect(projectLearnerStage({ ...input, capabilities: capabilities as never })).toMatchObject({ kind: "unsupported", compatibleFallback: "lesson-shell" });
  });
  it("never projects a speak step that carries a scene, studio or teaching model", () => {
    for (const extra of [{ scene: {} }, { domainTask: { schema: "x" } }, { teaching: {} }, { prompt: "  " }]) {
      expect(projectLearnerStage({ ...input, step: { ...speak, ...extra } as ClientStep })).toMatchObject({ kind: "unsupported" });
    }
  });
});
