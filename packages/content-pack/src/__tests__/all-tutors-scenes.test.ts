/**
 * Session 3 §1 acceptance: all 31 AllTutors scenes are valid SceneSpec
 * seeds, playable from content-pack, with design copy preserved verbatim
 * (spot-checked here against the design file's DATA() table).
 */
import { describe, expect, it } from "vitest";
import { ALL_TUTORS_SCENES } from "../scenes/index.js";
import { evaluateSceneAnswer, expandedSources, expandedZones } from "../scene-answer.js";
import { SCENE_TUTORS } from "../scene-spec.js";

describe("AllTutors scene migration", () => {
  it("migrates exactly 31 scenes covering all 14 tutors", () => {
    expect(ALL_TUTORS_SCENES).toHaveLength(31);
    const tutors = new Set(ALL_TUTORS_SCENES.map((s) => s.tutor));
    expect([...tutors].sort()).toEqual([...SCENE_TUTORS].sort());
    const ids = new Set(ALL_TUTORS_SCENES.map((s) => s.sceneId));
    expect(ids.size).toBe(31);
  });

  it("covers the full primitive spread of the design file", () => {
    const byPrimitive = new Map<string, number>();
    for (const scene of ALL_TUTORS_SCENES) {
      byPrimitive.set(scene.primitive, (byPrimitive.get(scene.primitive) ?? 0) + 1);
    }
    expect(byPrimitive.get("manipulate")).toBe(24);
    expect(byPrimitive.get("code")).toBe(2);
    expect(byPrimitive.get("speak")).toBe(1);
    expect(byPrimitive.get("checkin")).toBe(1);
    expect(byPrimitive.get("pads")).toBe(1);
    expect(byPrimitive.get("move")).toBe(1);
    expect(byPrimitive.get("ink")).toBe(1);
  });

  it("spot check 1 — Nova 'Add within 5': copy verbatim + follow-up choice", () => {
    const scene = ALL_TUTORS_SCENES.find((s) => s.sceneId === "nova-add-within-5")!;
    expect(scene.prompt).toBe("3 astronauts are on the Moon. 2 more just landed. How many astronauts altogether?");
    expect(scene.win).toBe("5 astronauts — counted like a captain!");
    expect(scene.answer).toEqual({
      kind: "choice",
      options: [4, 5, 6],
      correct: 5,
      question: "How many altogether?",
      // Design reducedChoices subset — keeps the correct option (5).
      reduced: [1, 2],
    });
    expect(evaluateSceneAnswer(scene, { value: 5 })).toBe("correct");
  });

  it("spot check 2 — Sage 'Build a word': distractor letters never need a home", () => {
    const scene = ALL_TUTORS_SCENES.find((s) => s.sceneId === "sage-build-a-word")!;
    expect(scene.greet).toBe("Which letter makes the sss sound? Tap it, then tap the first box.");
    // s→0, u→1, n→2 placed; distractors a/t unplaced ⇒ complete.
    expect(evaluateSceneAnswer(scene, { placements: [0, 1, 2, -1, -1] })).toBe("correct");
    expect(evaluateSceneAnswer(scene, { placements: [0, 2, 1, -1, -1] })).toBe("incorrect");
  });

  it("spot check 3 — Spark 'Sink or float': bins by category with capacity 2", () => {
    const scene = ALL_TUTORS_SCENES.find((s) => s.sceneId === "spark-sink-or-float")!;
    expect(scene.oops).toBe("Careful — is it light, or heavy?");
    expect(evaluateSceneAnswer(scene, { placements: [0, 1, 0, 1] })).toBe("correct");
    expect(evaluateSceneAnswer(scene, { placements: [1, 0, 1, 0] })).toBe("incorrect");
  });

  it("spot check 4 — Cadence 'Echo the beat': drum-clap-drum-bell pattern", () => {
    const scene = ALL_TUTORS_SCENES.find((s) => s.sceneId === "cadence-echo-the-beat")!;
    expect(scene.greet).toBe("Press Hear the beat, then copy me — drum, clap, drum, bell!");
    expect(evaluateSceneAnswer(scene, { echoed: [0, 1, 0, 2] })).toBe("correct");
    expect(evaluateSceneAnswer(scene, { echoed: [0, 1, 2, 0] })).toBe("incorrect");
  });

  it("spot check 5 — Pixel 'Fix the bug': buggy seed plan preserved, goal answer", () => {
    const scene = ALL_TUTORS_SCENES.find((s) => s.sceneId === "pixel-fix-the-bug")!;
    expect(scene.code?.seed).toEqual(["u", "r", "d", "r", "r"]);
    expect(scene.oops).toBe("Not there yet — which step sends Robo the wrong way?");
    // Grid-less scene → the shared default 5×4 board; the buggy seed misses
    // and the corrected plan (server-simulated) reaches the star.
    expect(evaluateSceneAnswer(scene, { plan: scene.code!.seed! })).toBe("incorrect");
    expect(evaluateSceneAnswer(scene, { plan: ["u", "u", "r", "r"] })).toBe("correct");
    expect(evaluateSceneAnswer(scene, { reachedGoal: true })).toBe("incorrect");
  });

  it("spot check 6 — Lingua Spanish scenes: word chips are target language, voice is es-ES", () => {
    const linguaScenes = ALL_TUTORS_SCENES.filter(
      (s) => s.sceneId === "lingua-first-spanish-words" || s.sceneId === "lingua-count-in-spanish",
    );
    expect(linguaScenes).toHaveLength(2);
    for (const scene of linguaScenes) {
      // Target-language words are ALWAYS spoken with the target-language
      // voice, whatever the UI locale is (Lingua locale design).
      expect(scene.targetVoice, scene.sceneId).toBe("es-ES");
      // Every word chip is marked target language; the UI copy is not.
      expect(scene.sources?.map((s) => s.lang), scene.sceneId).toEqual(["es", "es", "es"]);
      expect((scene as unknown as Record<string, unknown>).lang, scene.sceneId).toBeUndefined();
    }
    const words = linguaScenes[0].sources?.map((s) => s.label);
    expect(words).toEqual(["gato", "sol", "agua"]);
  });

  it("no other scene claims a target language (UI-locale content stays unmarked)", () => {
    for (const scene of ALL_TUTORS_SCENES.filter((s) => s.tutor !== "lingua")) {
      expect(scene.targetVoice, scene.sceneId).toBeUndefined();
      for (const source of scene.sources ?? []) {
        expect(source.lang, `${scene.sceneId}/${source.label}`).toBeUndefined();
      }
    }
  });

  it("every manipulate scene has coherent sources/zones for play", () => {
    for (const scene of ALL_TUTORS_SCENES.filter((s) => s.primitive === "manipulate")) {
      expect(expandedSources(scene).length, scene.sceneId).toBeGreaterThan(0);
      expect(expandedZones(scene).length, scene.sceneId).toBeGreaterThan(0);
    }
  });

  it("no scene keeps the design-dialect keys (nothing stays unconverted)", () => {
    for (const scene of ALL_TUTORS_SCENES) {
      const raw = scene as unknown as Record<string, unknown>;
      expect(raw.src, scene.sceneId).toBeUndefined();
      expect(raw.slots, scene.sceneId).toBeUndefined();
      expect(raw.choices, scene.sceneId).toBeUndefined();
      expect(raw.type, scene.sceneId).toBeUndefined();
    }
  });
});
