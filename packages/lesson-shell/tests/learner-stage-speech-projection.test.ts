import { describe, expect, it } from "vitest";
import { LEARNER_STAGE_CAPABILITIES, isLearnerStageStep, projectLearnerStage } from "../src/learner-stage-projection.js";
import { NOVA_UNIT_FRACTIONS_PROGRAM, NOVA_UNIT_FRACTIONS_REALIZATIONS, compileTeachingLesson } from "../src/teaching/index.js";
import { projectLessonForClient } from "../src/answer-key.js";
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
  it("leaves the compiled say-it-back step to the lesson shell, because its id cannot name a stage snapshot", () => {
    const realization = NOVA_UNIT_FRACTIONS_REALIZATIONS.find((r) => r.contextId === "neutral.bar")!;
    const lesson = projectLessonForClient(compileTeachingLesson(NOVA_UNIT_FRACTIONS_PROGRAM, realization, { register: "child", evidencedPrerequisites: [], prerequisiteLabels: {} }).template.lesson);
    const sayBack = lesson.steps.find((s) => s.id === "uf-explain~say")!;
    const rehearsal = lesson.steps.find((s) => s.id === "uf-say")!;
    expect(sayBack).toMatchObject({ kind: "speak" });
    expect(isLearnerStageStep(sayBack, LEARNER_STAGE_CAPABILITIES)).toBe(false);
    expect(projectLearnerStage({ ...input, step: sayBack })).toMatchObject({ kind: "unsupported", compatibleFallback: "lesson-shell" });
    // Control: the lesson's other speak step has a protocol id and is still staged.
    expect(rehearsal).toMatchObject({ kind: "speak" });
    expect(isLearnerStageStep(rehearsal, LEARNER_STAGE_CAPABILITIES)).toBe(true);
    expect(projectLearnerStage({ ...input, step: rehearsal }).kind).toBe("snapshot");
  });
  it("stages a step only when every id the snapshot derives from it is a protocol id", () => {
    const withId = (id: string) => ({ ...speak, id }) as ClientStep;
    expect(isLearnerStageStep(withId("say~hola"), LEARNER_STAGE_CAPABILITIES)).toBe(false);
    expect(isLearnerStageStep(withId("say-hola"), LEARNER_STAGE_CAPABILITIES)).toBe(true);
    // Derived ids share the 160-character limit: `<id>:speech` for a speak step, `<id>:choices` for a choice step.
    expect(isLearnerStageStep(withId("s".repeat(153)), LEARNER_STAGE_CAPABILITIES)).toBe(true);
    expect(projectLearnerStage({ ...input, step: withId("s".repeat(153)) }).kind).toBe("snapshot");
    expect(isLearnerStageStep(withId("s".repeat(154)), LEARNER_STAGE_CAPABILITIES)).toBe(false);
    const choice = (id: string) => ({ id, kind: "mcq", prompt: "Pick one", choices: [{ t: "A" }, { t: "B" }] }) as unknown as ClientStep;
    expect(isLearnerStageStep(choice("c".repeat(152)), LEARNER_STAGE_CAPABILITIES)).toBe(true);
    expect(projectLearnerStage({ ...input, step: choice("c".repeat(152)) }).kind).toBe("snapshot");
    expect(isLearnerStageStep(choice("c".repeat(153)), LEARNER_STAGE_CAPABILITIES)).toBe(false);
  });
  it("never projects a speak step that carries a scene, studio or teaching model", () => {
    for (const extra of [{ scene: {} }, { domainTask: { schema: "x" } }, { teaching: {} }, { prompt: "  " }]) {
      expect(projectLearnerStage({ ...input, step: { ...speak, ...extra } as ClientStep })).toMatchObject({ kind: "unsupported" });
    }
  });
});
