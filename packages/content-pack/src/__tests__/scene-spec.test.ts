// NOTE: deep imports (not "../index.js") so these unit tests stay runnable
// independent of the pack-seed registry gate (same pattern as
// content-pack.test.ts). Scene seeds have their own load-time gate,
// exercised below via the scenes registry import.
import { describe, expect, it } from "vitest";
import {
  SCENE_PRIMITIVES,
  SCENE_PRIMITIVE_TO_STEP_KIND,
  SCENE_TUTORS,
  sceneSpecSchema,
  validateSceneSpec,
  type SceneSpecInput,
} from "../scene-spec.js";
import { SEED_SCENES, findFallbackScene, getSeedScene } from "../scenes/index.js";
import heroFixture from "../scenes/fixtures/add-within-5-space-01.json" with { type: "json" };

/** The 3+2 astronaut scene from SPECS.md §2 — the canonical hero scene. */
const HERO: SceneSpecInput = heroFixture as SceneSpecInput;

function validScene(overrides: Record<string, unknown> = {}): unknown {
  return { ...(JSON.parse(JSON.stringify(HERO)) as Record<string, unknown>), ...overrides };
}

describe("SceneSpec v1 — hero fixture (SPECS §2)", () => {
  it("accepts the 3+2 astronaut scene exactly as authored", () => {
    const result = validateSceneSpec(HERO);
    expect(result.issues).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.scene?.sceneId).toBe("add-within-5-space-01");
    expect(result.scene?.answer).toEqual({ kind: "choice", options: [4, 5, 6], correct: 5 });
    expect(result.scene?.scaffolds).toEqual(["ten-frame", "count-on"]);
  });

  it("round-trips through JSON byte-for-byte", () => {
    const parsed = sceneSpecSchema.parse(HERO);
    const reparsed = sceneSpecSchema.parse(JSON.parse(JSON.stringify(parsed)));
    expect(reparsed).toEqual(parsed);
    // Every authored field survives the trip unchanged.
    expect(JSON.parse(JSON.stringify(reparsed))).toEqual(JSON.parse(JSON.stringify(HERO)));
  });

  it("both dialects express the same scene: topic-dialect sources+zones validate too", () => {
    const topicDialect = validScene({
      sceneId: "add-within-5-space-01-topic",
      manipulatives: undefined,
      container: undefined,
      sources: [
        { label: "🧑‍🚀", category: "a" },
        { label: "🧑‍🚀", category: "a" },
        { label: "🧑‍🚀", category: "a" },
        { label: "🧑‍🚀", category: "b" },
        { label: "🧑‍🚀", category: "b" },
      ],
      zones: [
        { accepts: "*" },
        { accepts: "*" },
        { accepts: "*" },
        { accepts: "*" },
        { accepts: "*" },
      ],
      variant: "ring",
    });
    const result = validateSceneSpec(topicDialect);
    expect(result.issues).toEqual([]);
  });
});

describe("SceneSpec v1 — deterministic answer rules", () => {
  it("rejects a choice answer whose correct value is not an option", () => {
    const result = validateSceneSpec(
      validScene({ answer: { kind: "choice", options: [4, 6], correct: 5 } }),
    );
    expect(result.ok).toBe(false);
    expect(result.issues.join(" ")).toMatch(/correct value must be one of options/);
  });

  it("rejects manipulate scenes with neither dialect's elements", () => {
    const result = validateSceneSpec(
      validScene({ manipulatives: undefined, container: undefined }),
    );
    expect(result.ok).toBe(false);
    expect(result.issues.join(" ")).toMatch(/manipulatives \+ container|sources \+ zones/);
  });

  it("rejects overfilled containers (5 slots cannot hold 6 manipulatives)", () => {
    const result = validateSceneSpec(
      validScene({
        manipulatives: [
          { sprite: "astronaut", group: "a", count: 3 },
          { sprite: "astronaut", group: "b", count: 3 },
        ],
      }),
    );
    expect(result.ok).toBe(false);
    expect(result.issues.join(" ")).toMatch(/5 slots but 6 manipulatives/);
  });

  it("rejects bin capacity overflow but ignores distractors (category 'x')", () => {
    const base = {
      sceneId: "sort-test",
      tutor: "spark",
      band: "k5",
      theme: "ocean",
      skill: "K.PS.1",
      primitive: "manipulate",
      variant: "bin",
      prompt: "Sort them!",
      answer: { kind: "placement" },
      sources: [
        { label: "🪶", category: "f" },
        { label: "🪨", category: "s" },
        { label: "🤖", category: "x" },
      ],
      zones: [
        { accepts: "f", capacity: 1, bin: true, label: "Float" },
        { accepts: "s", capacity: 1, bin: true, label: "Sink" },
      ],
      scaffolds: [],
    };
    expect(validateSceneSpec(base).issues).toEqual([]);
    const overflow = {
      ...base,
      sources: [...base.sources, { label: "🍃", category: "f" }],
    };
    const result = validateSceneSpec(overflow);
    expect(result.ok).toBe(false);
    expect(result.issues.join(" ")).toMatch(/hold 2 items but 3 sources/);
  });

  it("requires a speech block on speak scenes", () => {
    const result = validateSceneSpec(
      validScene({ primitive: "speak", answer: { kind: "none" } }),
    );
    expect(result.ok).toBe(false);
    expect(result.issues.join(" ")).toMatch(/speech block/);
  });

  it("ties goal answers to code scenes and echo answers to pads", () => {
    expect(validateSceneSpec(validScene({ answer: { kind: "goal" } })).ok).toBe(false);
    const pads = validScene({
      primitive: "pads",
      manipulatives: undefined,
      container: undefined,
      answer: { kind: "choice", options: [1, 2], correct: 1 },
    });
    const result = validateSceneSpec(pads);
    expect(result.ok).toBe(false);
    expect(result.issues.join(" ")).toMatch(/echoing the pattern/);
  });

  it("rejects unknown fields (strict boundary for agent-authored scenes)", () => {
    const result = validateSceneSpec(validScene({ pedagogyOverride: "trust me" }));
    expect(result.ok).toBe(false);
  });

  it("never throws on garbage", () => {
    for (const garbage of [null, 7, "scene", [], { primitive: "manipulate" }]) {
      expect(() => validateSceneSpec(garbage)).not.toThrow();
      expect(validateSceneSpec(garbage).ok).toBe(false);
    }
  });
});

describe("SceneSpec v1 — alignment + seeds", () => {
  it("maps every primitive to a step kind", () => {
    for (const primitive of SCENE_PRIMITIVES) {
      expect(SCENE_PRIMITIVE_TO_STEP_KIND[primitive]).toBeTruthy();
    }
  });

  it("declares exactly the 14 canonical tutors", () => {
    expect(SCENE_TUTORS).toHaveLength(14);
    expect(new Set(SCENE_TUTORS).size).toBe(14);
  });

  it("loads every seed scene through the validator", () => {
    expect(SEED_SCENES.length).toBeGreaterThanOrEqual(2);
    expect(getSeedScene("add-within-5-space-01")?.tutor).toBe("nova");
    expect(getSeedScene("missing")).toBeNull();
  });

  it("falls back deterministically by (skill, theme) → skill → tutor", () => {
    expect(findFallbackScene({ skill: "K.OA.A.2", theme: "space" })?.sceneId).toBe(
      "add-within-5-space-01",
    );
    expect(findFallbackScene({ skill: "K.OA.A.2", theme: "dinosaurs" })?.skill).toBe("K.OA.A.2");
    expect(findFallbackScene({ skill: "unknown", tutor: "nova" })?.tutor).toBe("nova");
    expect(findFallbackScene({ skill: "unknown", tutor: "sage" })?.tutor).toBe("sage");
    expect(findFallbackScene({ skill: "unknown" })).toBeNull();
  });
});
