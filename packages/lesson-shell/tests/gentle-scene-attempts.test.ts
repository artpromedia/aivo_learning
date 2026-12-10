import { describe, expect, it } from "vitest";
import { LITERACY_SCENES, P4_SCIENCE_SCENES } from "@aivo/content-pack/scenes";
import type { SceneResponse } from "@aivo/content-pack/scene-answer";
import { applyAnswer, initShellState } from "../src/machine.js";
import { TUTOR_SHELLS } from "../src/registry.js";
import { sceneToStep } from "../src/scene-steps.js";
import { scoreAnswer } from "../src/score.js";
import { buildSessionSummary } from "../src/summary.js";
import { VIGOR_TEMPLATES } from "../src/templates/vigor.js";
import type { RenderProfile } from "../src/types.js";

const forge = P4_SCIENCE_SCENES.filter((s) => s.tutor === "forge");
const score = (scene: typeof forge[number], sceneResponse: SceneResponse) =>
  scoreAnswer({ step: sceneToStep(scene), shell: TUTOR_SHELLS[scene.tutor === "echo" ? "echo" : "forge"], answer: { sceneResponse }, priorAttempts: 0, hintsUsed: 0 });

describe("gentle attempts on band activities", () => {
  it("Forge validates all registered simulations on the server and ignores claimed results", () => {
    expect(forge.length).toBeGreaterThan(0);
    for (const scene of forge) {
      if (scene.answer.kind !== "values") throw new Error(scene.sceneId);
      expect(score(scene, { values: scene.answer.expected })).toMatchObject({ advance: false, masteryDelta: 0, starsDelta: 0 });
      expect(score(scene, { bandConfig: scene.answer.solution })).toMatchObject({ result: "correct", advance: true, starsDelta: 1 });
    }
  });

  for (const [kind, config] of [
    ["design", { tests: [[1]] }],
    ["lever", { pos: 1, weight: 1 }],
    ["circuit", { parts: ["battery", "wire", "bulb", "gap"], switchesClosed: false }],
    ["linkdiagram", { links: [{ from: "toy", to: "axle" }] }],
  ] as const) {
    it(`accepts a real but unsuccessful Forge ${kind} attempt`, () => {
      const scene = forge.find((s) => s.bandActivity?.kind === kind)!;
      expect(score(scene, { bandConfig: config })).toMatchObject({
        result: "accepted", advance: true, masteryDelta: 0, starsDelta: 0, responseInterpretation: { reason: "tried" },
      });
      expect(score(scene, { bandConfig: {} }).advance).toBe(false);
    });
  }

  it("Echo requires an offered response to each conversation turn", () => {
    const scene = LITERACY_SCENES.find((s) => s.tutor === "echo" && s.answer.kind === "assignments")!;
    expect(score(scene, { assignments: { question: "ask", "follow-up": "follow" } }).result).toBe("correct");
    expect(score(scene, { assignments: { question: "share", "follow-up": "connect" } })).toMatchObject({
      result: "accepted", advance: true, masteryDelta: 0, starsDelta: 0, responseInterpretation: { reason: "tried" },
    });
    expect(score(scene, { assignments: { question: "share" } }).advance).toBe(false);
    expect(score(scene, { assignments: { question: "invented", "follow-up": "connect" } }).advance).toBe(false);
  });

  it("the session summary keeps an unscored try out of the count of missed checks", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const shell = TUTOR_SHELLS.vigor;
    const { lesson, skillCode } = VIGOR_TEMPLATES[0]!;
    const step = lesson.steps.find((s) => s.isCheck && s.choices?.some((c) => c.correct))!;
    const state = { ...initShellState({ now, masteryStart: 50, mode: "lesson" }), stepIndex: lesson.steps.indexOf(step) };
    for (const right of [false, true]) {
      const answer = { choiceIndex: step.choices!.findIndex((c) => Boolean(c.correct) === right) };
      const outcome = scoreAnswer({ step, shell, answer, priorAttempts: 0, hintsUsed: 0 });
      const next = applyAnswer({ state, lesson, step, outcome, now, response: answer, clientEventId: "one", hintsUsedThisStep: 0, skillCode });
      const summary = buildSessionSummary({
        state: next.state, lesson, shell, now, completed: false, learnerId: "synthetic", learnerName: "Example",
        renderProfile: { supports: [] } as unknown as RenderProfile,
      });
      expect(summary.flagsUsed.some((s) => s.includes("show-what-you-know"))).toBe(right);
    }
  });
});
