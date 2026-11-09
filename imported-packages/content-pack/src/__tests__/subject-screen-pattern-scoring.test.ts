import { describe, expect, it } from "vitest";
import { evaluateSceneAnswer } from "../scene-answer.js";
import { NOVA_EXEMPLARS, novaExemplarScene } from "../nova-exemplars.js";

const copy = {
  prompt: "Synthetic task",
  recovery: "Try another way.",
  complete: "That is correct.",
};

describe("P2 Nova math exemplar scoring", () => {
  for (const exemplar of NOVA_EXEMPLARS.filter(
    ({ activity }) => !["bond", "place"].includes(activity.model.tool),
  )) {
    const scene = novaExemplarScene(exemplar, copy);
    it(`scores ${scene.sceneId} deterministically`, () => {
      expect(evaluateSceneAnswer(scene, { values: scene.answer.expected })).toBe("correct");
      expect(evaluateSceneAnswer(scene, { values: {} })).toBe("incorrect");
    });
  }
});
