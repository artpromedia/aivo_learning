/**
 * Session 3 acceptance: every migrated AllTutors scene converts to a
 * schema-valid step and scores through the engine with the scene's own
 * deterministic answer rule.
 */
import { describe, expect, it } from "vitest";
import { ALL_TUTORS_SCENES } from "@aivo/content-pack";
import { sceneToStep } from "../src/scene-steps.js";
import { scoreAnswer } from "../src/score.js";
import { getTutorShell } from "../src/registry.js";

describe("sceneToStep", () => {
  it("converts all 31 migrated scenes to schema-valid steps", () => {
    for (const scene of ALL_TUTORS_SCENES) {
      const step = sceneToStep(scene);
      expect(step.id).toBe(`scene-${scene.sceneId}`);
      expect(step.scene?.sceneId).toBe(scene.sceneId);
      expect(step.prompt).toBe(scene.prompt);
    }
  });

  it("maps primitives to their step kinds (code rides order)", () => {
    const kinds = new Map(ALL_TUTORS_SCENES.map((s) => [s.sceneId, sceneToStep(s).kind]));
    expect(kinds.get("nova-add-within-5")).toBe("manipulate");
    expect(kinds.get("pixel-fix-the-bug")).toBe("order");
    expect(kinds.get("cadence-echo-the-beat")).toBe("pads");
    expect(kinds.get("echo-say-it-sun")).toBe("speak");
    expect(kinds.get("harmony-inside-weather")).toBe("checkin");
    expect(kinds.get("vigor-5-frog-jumps")).toBe("move");
    expect(kinds.get("muse-draw-the-wind")).toBe("ink");
  });

  it("scene-backed steps score by the scene's answer rule", () => {
    const beat = sceneToStep(ALL_TUTORS_SCENES.find((s) => s.sceneId === "cadence-echo-the-beat")!);
    const cadence = getTutorShell("cadence")!;
    const right = scoreAnswer({
      step: beat, shell: cadence,
      answer: { sceneResponse: { echoed: [0, 1, 0, 2] } },
      priorAttempts: 0, hintsUsed: 0,
    });
    expect(right.result).toBe("correct");
    const wrong = scoreAnswer({
      step: beat, shell: cadence,
      answer: { sceneResponse: { echoed: [2, 1, 0, 0] } },
      priorAttempts: 0, hintsUsed: 0,
    });
    expect(wrong.result).toBe("incorrect");
    expect(wrong.advance).toBe(false);
  });

  it("gentle tutors stay gentle on scene-backed wrong answers", () => {
    const sort = sceneToStep(ALL_TUTORS_SCENES.find((s) => s.sceneId === "harmony-kind-or-try-again")!);
    const harmony = getTutorShell("harmony")!;
    const wrong = scoreAnswer({
      step: sort, shell: harmony,
      answer: { sceneResponse: { placements: [1, 0, 1, 0] } },
      priorAttempts: 0, hintsUsed: 0,
    });
    expect(wrong).toMatchObject({
      result: "accepted", advance: true, masteryDelta: 0, starsDelta: 0,
      revealHint: null, revealAnotherWay: null,
      responseInterpretation: { version: "gentle-attempt/v1", status: "unscored", reason: "tried" },
    });
    expect(wrong.feedback).not.toMatch(/wrong|fail/i);
  });

  it("move scenes carry their movement target", () => {
    const jumps = sceneToStep(ALL_TUTORS_SCENES.find((s) => s.sceneId === "vigor-5-frog-jumps")!);
    expect(jumps.moves).toBe(5);
    const done = scoreAnswer({
      step: jumps, shell: getTutorShell("vigor")!,
      answer: { count: 5 }, priorAttempts: 0, hintsUsed: 0,
    });
    // Movement lands as accepted — never a correctness verdict (design §3:
    // no wrong states). C7: a tapped count is participation, so it earns no
    // mastery and no star (it used to earn half-weight mastery and a star).
    expect(done.result).toBe("accepted");
    expect(done.advance).toBe(true);
    expect(done.masteryDelta).toBe(0);
    expect(done.starsDelta).toBe(0);
  });
});
