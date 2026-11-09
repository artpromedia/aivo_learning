import { describe, expect, it } from "vitest";
import { evaluateSceneAnswer, isPlacementComplete } from "../scene-answer.js";
import { sceneSpecSchema, type SceneSpecInput } from "../scene-spec.js";

function scene(overrides: Partial<SceneSpecInput>): ReturnType<typeof sceneSpecSchema.parse> {
  return sceneSpecSchema.parse({
    sceneId: "t",
    tutor: "nova",
    band: "k5",
    theme: "space",
    skill: "K.OA.A.2",
    primitive: "manipulate",
    prompt: "p",
    manipulatives: [{ sprite: "astronaut", group: "a", count: 2 }],
    container: { art: "cargo-bay", slots: 2 },
    answer: { kind: "count", target: 2 },
    scaffolds: [],
    ...overrides,
  } as SceneSpecInput);
}

describe("evaluateSceneAnswer", () => {
  it("choice: value must equal correct (string/number agnostic)", () => {
    const s = scene({ answer: { kind: "choice", options: [4, 5, 6], correct: 5 } });
    expect(evaluateSceneAnswer(s, { value: 5 })).toBe("correct");
    expect(evaluateSceneAnswer(s, { value: "5" })).toBe("correct");
    expect(evaluateSceneAnswer(s, { value: 4 })).toBe("incorrect");
    expect(evaluateSceneAnswer(s, {})).toBe("incorrect");
  });

  it("count: parsed entry must hit the target exactly", () => {
    const s = scene({ answer: { kind: "count", target: 4 } });
    expect(evaluateSceneAnswer(s, { value: "4" })).toBe("correct");
    expect(evaluateSceneAnswer(s, { value: 5 })).toBe("incorrect");
  });

  it("echo: exact pad pattern in order", () => {
    const s = scene({
      primitive: "pads",
      manipulatives: undefined,
      container: undefined,
      answer: { kind: "echo", pattern: [0, 1, 0, 2] },
    });
    expect(evaluateSceneAnswer(s, { echoed: [0, 1, 0, 2] })).toBe("correct");
    expect(evaluateSceneAnswer(s, { echoed: [0, 1, 2, 0] })).toBe("incorrect");
    expect(evaluateSceneAnswer(s, { echoed: [0, 1, 0] })).toBe("incorrect");
  });

  it("goal + none verdicts", () => {
    const g = scene({ primitive: "code", manipulatives: undefined, container: undefined, answer: { kind: "goal" }, code: { seed: ["u", "r"] } });
    // The server simulates the RAW plan on the (default 5×4) board: start
    // [0,3] → goal [2,1] is up-up-right-right in any order.
    expect(evaluateSceneAnswer(g, { plan: ["u", "u", "r", "r"] })).toBe("correct");
    expect(evaluateSceneAnswer(g, { plan: ["r", "u", "r", "u"] })).toBe("correct");
    expect(evaluateSceneAnswer(g, { plan: ["u", "r"] })).toBe("incorrect");
    expect(evaluateSceneAnswer(g, { plan: [] })).toBe("incorrect");
    // A client-asserted verdict is a self-report, never a snapshot (C03).
    expect(evaluateSceneAnswer(g, { reachedGoal: true })).toBe("incorrect");
    expect(evaluateSceneAnswer(g, { reachedGoal: true, plan: ["u"] })).toBe("incorrect");
    expect(evaluateSceneAnswer(g, {})).toBe("incorrect");
    const n = scene({ primitive: "checkin", manipulatives: undefined, container: undefined, answer: { kind: "none" } });
    expect(evaluateSceneAnswer(n, {})).toBe("accepted");
  });
});

describe("isPlacementComplete", () => {
  const sorter = scene({
    manipulatives: undefined,
    container: undefined,
    sources: [
      { label: "🪶", category: "f" },
      { label: "🪨", category: "s" },
      { label: "🤖", category: "x" },
    ],
    zones: [
      { accepts: "f", capacity: 1, bin: true },
      { accepts: "s", capacity: 1, bin: true },
    ],
    answer: { kind: "placement" },
  });

  it("complete when every non-distractor rests in an accepting zone", () => {
    expect(isPlacementComplete(sorter, [0, 1, -1])).toBe(true);
    // Distractor placement position is irrelevant when unplaced.
    expect(isPlacementComplete(sorter, [0, -1, -1])).toBe(false);
    // Wrong bin fails.
    expect(isPlacementComplete(sorter, [1, 0, -1])).toBe(false);
  });

  it("hero scenes complete when all items sit in the container slots", () => {
    const hero = scene({ answer: { kind: "placement" } });
    expect(isPlacementComplete(hero, [0, 1])).toBe(true);
    expect(isPlacementComplete(hero, [0, 0])).toBe(false); // over capacity
    expect(isPlacementComplete(hero, [0, -1])).toBe(false);
  });
});
