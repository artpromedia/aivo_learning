/**
 * BH-06 regression pin: a scene response's `bandConfig` (a nested object
 * the Stage reports alongside its snapshot) must cross the answer request
 * boundary untouched. `answerRequestSchema.response` is a
 * `z.record(z.unknown())`, so nothing below `response` is stripped,
 * coerced or defaulted — this test keeps it that way, and proves the parsed
 * scene response reaches the scorer whole without disturbing the verdict.
 */
import { describe, expect, it } from "vitest";
import { ALL_TUTORS_SCENES } from "@aivo/content-pack";
import { answerRequestSchema, getTutorShell, sceneToStep, scoreAnswer } from "../src/index.js";

const bandConfig = {
  band: "3-5",
  readingLevel: { min: 2, max: 4, unit: "grade" },
  supports: ["read_aloud", "number_line"],
  stimulus: { density: "low", pads: [{ id: 0, tone: 261.63 }, { id: 1, tone: 293.66 }] },
  flags: { reducedMotion: true, partnerAssisted: false, note: null },
};

function request(sceneResponse: Record<string, unknown>) {
  return {
    stepId: "scene-cadence-echo-the-beat",
    response: { sceneResponse },
    hintsUsed: 0,
    clientEventId: "bh06-attempt-1",
  };
}

describe("answerRequestSchema: response.sceneResponse.bandConfig passthrough", () => {
  it("keeps bandConfig deep-equal and unstripped", () => {
    const raw = request({ echoed: [0, 1, 0, 2], bandConfig: structuredClone(bandConfig) });
    const parsed = answerRequestSchema.parse(raw);
    const scene = parsed.response.sceneResponse as Record<string, unknown>;
    expect(scene).toBeDefined();
    expect(Object.keys(scene).sort()).toEqual(["bandConfig", "echoed"]);
    expect(scene.bandConfig).toStrictEqual(bandConfig);
    expect(scene.echoed).toEqual([0, 1, 0, 2]);
    // The whole request body survives too (no field below `response` lost).
    expect(parsed.response).toStrictEqual(raw.response);
  });

  it("keeps an empty or sparse bandConfig as sent (no defaults injected)", () => {
    for (const cfg of [{}, { band: "k-2" }]) {
      const parsed = answerRequestSchema.parse(request({ value: 3, bandConfig: cfg }));
      expect((parsed.response.sceneResponse as Record<string, unknown>).bandConfig).toStrictEqual(cfg);
    }
  });

  it("hands the parsed scene response to the scorer whole: the verdict is unchanged and bandConfig is not mutated", () => {
    const step = sceneToStep(ALL_TUTORS_SCENES.find((s) => s.sceneId === "cadence-echo-the-beat")!);
    const shell = getTutorShell("cadence")!;
    const right = answerRequestSchema.parse(request({ echoed: [0, 1, 0, 2], bandConfig: structuredClone(bandConfig) }));
    const wrong = answerRequestSchema.parse(request({ echoed: [2, 1, 0, 0], bandConfig: structuredClone(bandConfig) }));

    const ok = scoreAnswer({ step, shell, answer: right.response as never, priorAttempts: 0, hintsUsed: 0 });
    expect(ok.result).toBe("correct");
    const miss = scoreAnswer({ step, shell, answer: wrong.response as never, priorAttempts: 0, hintsUsed: 0 });
    expect(miss.result).toBe("incorrect");

    // Scoring reads the snapshot; it never rewrites what the learner sent.
    expect((right.response.sceneResponse as Record<string, unknown>).bandConfig).toStrictEqual(bandConfig);
    expect((wrong.response.sceneResponse as Record<string, unknown>).bandConfig).toStrictEqual(bandConfig);
  });
});
