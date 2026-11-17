import { describe, expect, it } from "vitest";
import { LEARNER_STAGE_PARITY_SNAPSHOT as fixture } from "@aivo/tutor-surface-protocol";
import { LEARNER_STAGE_CAPABILITIES, projectLearnerStage } from "../learner-stage-projection.js";
import type { ClientStep } from "../types.js";

const step = { id: fixture.ref.problemId, kind: "mcq", stage: "practice", prompt: fixture.prompt[0].text, choices: [{ t: "2", correct: true }, { t: "3" }], answer: 0, rubric: "private" } as unknown as ClientStep;
const input = { step, sessionId: fixture.ref.sessionId, planVersion: fixture.ref.revision, locale: "en", capabilities: LEARNER_STAGE_CAPABILITIES };
describe("public learner-stage projection shared by web and native", () => {
  it("projects shared fixture labels and identities without private answer fields", () => {
    const result = projectLearnerStage(input);
    expect(result.kind).toBe("snapshot");
    if (result.kind !== "snapshot") throw new Error("expected snapshot");
    expect(result.snapshot.ref).toEqual(fixture.ref);
    expect(result.snapshot.workspace.kind).toBe("choices");
    if (result.snapshot.workspace.kind === "choices" && fixture.workspace.kind === "choices") expect(result.snapshot.workspace.options).toEqual(fixture.workspace.options);
    expect(JSON.stringify(result)).not.toMatch(/correct|rubric|expectedAnswer|"answer"/);
  });
  it("returns compatible fallback for empty, unknown and unnegotiated renderers", () => {
    for (const replacement of [{ ...step, choices: [] }, { ...step, scene: {} }, { ...step, kind: "teach" }]) expect(projectLearnerStage({ ...input, step: replacement as ClientStep }).kind).toBe("unsupported");
    expect(projectLearnerStage({ ...input, capabilities: { ...LEARNER_STAGE_CAPABILITIES, scopedAttemptReceipts: false } }).kind).toBe("unsupported");
    expect(projectLearnerStage({ ...input, capabilities: { ...LEARNER_STAGE_CAPABILITIES, rendererVersions: [2] as unknown as [1] } }).kind).toBe("unsupported");
  });
  it("fails closed for generated unsafe copy or unknown keys", () => {
    expect(projectLearnerStage({ ...input, step: { ...step, prompt: "<svg onload='x'/>" } }).kind).toBe("unsupported");
    expect(projectLearnerStage({ ...input, planVersion: -1 }).kind).toBe("unsupported");
  });
});
