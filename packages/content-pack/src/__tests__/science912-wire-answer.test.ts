import { describe, expect, it } from "vitest";
import { correctSceneResponse } from "../../../lesson-shell/src/answer-key.js";
import { evaluateSceneAnswer } from "../scene-answer.js";
import { projectSceneForClient } from "../scene-client.js";
import { P5_SCIENCE_SCENES } from "../scenes/index.js";

const wireAnswerSceneIds = [
  "p5-biology-membrane-diffusion",
  "p5-chemistry-stoichiometry-molarity",
] as const;

describe("P5 computed answers stay server-held on the wire", () => {
  it("projects only the values answer kind and grades exact server answers", () => {
    const scenes = P5_SCIENCE_SCENES.filter((scene) =>
      wireAnswerSceneIds.includes(scene.sceneId as (typeof wireAnswerSceneIds)[number]),
    );
    expect(scenes.map(({ sceneId }) => sceneId).sort()).toEqual([...wireAnswerSceneIds].sort());

    for (const scene of scenes) {
      const answer = projectSceneForClient(scene).answer;
      expect(answer).toEqual({ kind: "values" });
      const wire = JSON.stringify(answer);
      expect(wire).not.toContain("1.5");
      expect(wire).not.toContain("0.25");
      expect(evaluateSceneAnswer(scene, correctSceneResponse(scene))).toBe("correct");
      expect(
        evaluateSceneAnswer(
          scene,
          scene.sceneId === "p5-biology-membrane-diffusion"
            ? { values: { answer: 0 } }
            : { values: { quantity: 0 } },
        ),
      ).toBe("incorrect");
    }
  });
});
