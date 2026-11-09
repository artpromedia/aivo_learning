import { describe, expect, it } from "vitest";
import {
  atomBalance, circuitState, deriveBandValues, designEvaluate, fairTestCheck,
  initialBandConfig, isP4ActivityKind, leverTorque, moonPhase, punnettCells,
} from "../science-engine.js";
import { P4_SCIENCE_SCENES } from "../scenes/index.js";
import { evaluateSceneAnswer } from "../scene-answer.js";
import { projectSceneForClient, SCENE_SERVER_HELD_ANSWER_FIELDS } from "../scene-client.js";

describe("P4 scene solutions", () => {
  it("stores a solving config for every P4 scene and keeps initial state from solving it", () => {
    expect(P4_SCIENCE_SCENES.length).toBeGreaterThanOrEqual(40);
    for (const scene of P4_SCIENCE_SCENES) {
      const activity = scene.bandActivity!;
      expect(isP4ActivityKind(activity.kind)).toBe(true);
      if (!isP4ActivityKind(activity.kind) || scene.answer.kind !== "values") continue;
      expect(scene.answer.solution, scene.sceneId).toBeDefined();
      const solved = deriveBandValues(activity, scene.answer.solution);
      expect(solved, scene.sceneId).not.toBeNull();
      for (const [key, value] of Object.entries(scene.answer.expected)) {
        expect(solved?.[key], `${scene.sceneId}/${key}`).toBe(value);
      }
      const initial = deriveBandValues(activity, initialBandConfig(activity));
      expect(initial, scene.sceneId).not.toBeNull();
      expect(Object.entries(scene.answer.expected).some(([key, value]) => initial?.[key] !== value), scene.sceneId).toBe(true);
      expect(deriveBandValues(activity, null), `${scene.sceneId}/invalid`).toBeNull();
      expect(evaluateSceneAnswer(scene, { values: scene.answer.expected }), scene.sceneId).toBe("incorrect");
      expect(evaluateSceneAnswer(scene, { bandConfig: initialBandConfig(activity) }), `${scene.sceneId}/initial`).toBe("incorrect");
      expect(evaluateSceneAnswer(scene, { bandConfig: scene.answer.solution }), scene.sceneId).toBe("correct");
    }
  });

  it("covers P4 engine edge cases", () => {
    const parallelScene = P4_SCIENCE_SCENES.find((scene) =>
      scene.bandActivity?.kind === "circuit" && scene.bandActivity.layout === "parallel",
    )!;
    if (parallelScene.bandActivity?.kind !== "circuit" || parallelScene.answer.kind !== "values") throw new Error("parallel circuit fixture missing");
    const parallelSolution = structuredClone(parallelScene.answer.solution) as { parts: { main: string[]; a: string[]; b: string[] }; switchesClosed: boolean };
    const branchWithBulb = parallelSolution.parts.a.includes("bulb") ? "a" : "b";
    const branch = parallelSolution.parts[branchWithBulb];
    parallelSolution.parts[branchWithBulb] = branch.map((part) => part === "bulb" ? "gap" : part);
    expect(circuitState(parallelScene.bandActivity, parallelSolution)?.lit).toBeLessThan(2);

    const switchScene = P4_SCIENCE_SCENES.find((scene) =>
      scene.bandActivity?.kind === "circuit" && scene.bandActivity.layout === "series" &&
      scene.answer.kind === "values" &&
      (scene.answer.solution as { parts?: string[] }).parts?.includes("switch"),
    )!;
    if (switchScene.bandActivity?.kind !== "circuit" || switchScene.answer.kind !== "values") throw new Error("switch fixture missing");
    const openSwitch = structuredClone(switchScene.answer.solution) as { parts: string[]; switchesClosed: boolean };
    openSwitch.switchesClosed = false;
    expect(circuitState(switchScene.bandActivity, openSwitch)?.closed).toBe(0);

    const atomsScene = P4_SCIENCE_SCENES.find((scene) => scene.bandActivity?.kind === "atoms")!;
    if (atomsScene.bandActivity?.kind !== "atoms") throw new Error("atoms fixture missing");
    expect(atomBalance(atomsScene.bandActivity, { coefs: [0, 1, 1] })).toBeNull();

    const punnettScene = P4_SCIENCE_SCENES.find((scene) => scene.bandActivity?.kind === "punnett")!;
    if (punnettScene.bandActivity?.kind !== "punnett" || punnettScene.answer.kind !== "values") throw new Error("Punnett fixture missing");
    const cross = structuredClone(punnettScene.answer.solution) as { cells: string[] };
    cross.cells = cross.cells.map((cell) => [...cell].reverse().join(""));
    expect(punnettCells(punnettScene.bandActivity, cross)?.filled).toBe(1);

    const weighted = P4_SCIENCE_SCENES.find((scene) =>
      scene.band === "6-8" && scene.bandActivity?.kind === "design" &&
      scene.bandActivity.weights && scene.answer.kind === "values" && scene.answer.expected.best === 1,
    )!;
    if (weighted.bandActivity?.kind !== "design" || weighted.answer.kind !== "values") throw new Error("weighted design fixture missing");
    expect(designEvaluate(weighted.bandActivity, weighted.answer.solution)?.best).toBe(1);

    const fairScene = P4_SCIENCE_SCENES.find((scene) =>
      scene.band === "6-8" && scene.bandActivity?.kind === "fairtest" &&
      scene.bandActivity.variables.length >= 3 && scene.answer.kind === "values",
    )!;
    if (fairScene.bandActivity?.kind !== "fairtest" || fairScene.answer.kind !== "values") throw new Error("fair-test fixture missing");
    const unfair = structuredClone(fairScene.answer.solution) as { trials: Array<Record<string, number>>; claim: number };
    const nonTest = fairScene.bandActivity.variables.find(({ id }) => id !== fairScene.bandActivity!.testVariable)!;
    unfair.trials[1]![nonTest.id] = (unfair.trials[1]![nonTest.id]! + 1) % nonTest.options.length;
    expect(fairTestCheck(fairScene.bandActivity, unfair)?.fair).toBe(0);

    const eclipse = P4_SCIENCE_SCENES.find((scene) =>
      scene.bandActivity?.kind === "orbit" && scene.bandActivity.mode === "eclipse",
    )!;
    if (eclipse.bandActivity?.kind !== "orbit") throw new Error("eclipse fixture missing");
    expect(moonPhase(eclipse.bandActivity, { position: 0, aligned: false })?.eclipse).toBe(0);

    const lever = P4_SCIENCE_SCENES.find((scene) => scene.bandActivity?.kind === "lever")!;
    if (lever.bandActivity?.kind !== "lever") throw new Error("lever fixture missing");
    const center = Math.floor(lever.bandActivity.positions / 2);
    const balancedLever = {
      ...lever.bandActivity,
      loads: [{ pos: center - 1, weight: 1 }, { pos: center + 1, weight: 1 }],
    };
    expect(leverTorque(balancedLever, { pos: center, weight: 0 })?.balanced).toBe(1);
  });

  it("redacts both expected values and the authorized solution config from clients", () => {
    expect(SCENE_SERVER_HELD_ANSWER_FIELDS.values).toContain("solution");
    for (const scene of P4_SCIENCE_SCENES) {
      const wire = projectSceneForClient(scene);
      expect(wire.answer).toEqual({ kind: "values" });
      expect("solution" in wire.answer).toBe(false);
      expect("expected" in wire.answer).toBe(false);
    }
  });
});
