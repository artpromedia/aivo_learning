/**
 * C03 — the client scene contract: every scene in the pack projects to a
 * `ClientSceneSpec` that carries the stimulus the Stage renders and NONE of
 * the scoring keys; the stored spec is untouched; and the projected scene
 * cannot satisfy the server rule for any keyed kind.
 */
import { describe, expect, it } from "vitest";
import { evaluateSceneAnswer, shortestCodePlan, simulateCodePlan } from "../scene-answer.js";
import {
  SCENE_SERVER_HELD_ANSWER_FIELDS,
  SCENE_SERVER_HELD_COPY_FIELDS,
  SCENE_VISIBLE_TARGETS,
  projectSceneAnswerForClient,
  projectSceneForClient,
  sceneKeyPaths,
} from "../scene-client.js";
import { ALL_TUTORS_SCENES, BAND_SCENES, SEED_SCENES } from "../scenes/index.js";
import type { SceneAnswer, SceneSpec } from "../scene-spec.js";
import { numericGrammarSchema, validateSceneSpec } from "../scene-spec.js";

const ALL_SCENES: SceneSpec[] = [...SEED_SCENES, ...ALL_TUTORS_SCENES, ...BAND_SCENES];
const KINDS = Object.keys(SCENE_SERVER_HELD_ANSWER_FIELDS) as Array<SceneAnswer["kind"]>;

describe("projectSceneForClient strips every scoring key from every scene in the pack", () => {
  it("covers every answer kind the schema knows", () => {
    const seen = new Set(ALL_SCENES.map((s) => s.answer.kind));
    for (const kind of KINDS) expect(seen.has(kind), `no pack scene with answer kind "${kind}"`).toBe(true);
  });

  it("no server-held field survives, on any scene, at any depth", () => {
    for (const scene of ALL_SCENES) {
      const wire = projectSceneForClient(scene);
      expect(sceneKeyPaths({ scene: wire }), scene.sceneId).toEqual([]);
      for (const field of SCENE_SERVER_HELD_ANSWER_FIELDS[scene.answer.kind]) {
        expect(field in wire.answer, `${scene.sceneId}: answer.${field}`).toBe(false);
      }
      if (scene.bandActivity?.kind === "coordplot") {
        expect("missing" in (wire.bandActivity ?? {}), `${scene.sceneId}: bandActivity.missing`).toBe(false);
      }
    }
  });

  it("holds back the post-verdict and hint copy (win / nudge / another) on every scene; greet and oops stay", () => {
    let authored = 0;
    for (const scene of ALL_SCENES) {
      const wire = projectSceneForClient(scene) as Record<string, unknown>;
      for (const field of SCENE_SERVER_HELD_COPY_FIELDS) {
        if (scene[field] !== undefined) authored += 1;
        expect(field in wire, `${scene.sceneId}: ${field} travelled before the answer`).toBe(false);
      }
      expect(wire.greet, scene.sceneId).toEqual(scene.greet);
      expect(wire.oops, scene.sceneId).toEqual(scene.oops);
      expect(wire.prompt, scene.sceneId).toEqual(scene.prompt);
    }
    expect(authored).toBeGreaterThan(20);
    // The deep scanner names the copy fields on any scene spec, at any depth.
    const balance = ALL_SCENES.find((s) => s.sceneId === "band-balance")!;
    expect(sceneKeyPaths({ steps: [{ scene: balance }] }).sort()).toEqual(
      ["steps[0].scene.answer.expected", "steps[0].scene.win", "steps[0].scene.nudge", "steps[0].scene.another"].sort(),
    );
    expect(sceneKeyPaths({ steps: [{ scene: projectSceneForClient(balance) }] })).toEqual([]);
  });

  it("keeps the stimulus and affordances a renderer needs, byte-for-byte", () => {
    for (const scene of ALL_SCENES) {
      const wire = projectSceneForClient(scene);
      const { answer: _a, bandActivity: _b, win: _w, nudge: _n, another: _an, ...storedRest } = scene;
      const { answer: wireAnswer, bandActivity: wireBand, ...wireRest } = wire;
      expect(wireRest).toEqual(storedRest);
      expect(wireAnswer.kind).toBe(scene.answer.kind);
      for (const field of SCENE_VISIBLE_TARGETS[scene.answer.kind]) {
        expect((wireAnswer as Record<string, unknown>)[field], `${scene.sceneId}: answer.${field} is a visible target`).toEqual(
          (scene.answer as Record<string, unknown>)[field],
        );
      }
      if (scene.answer.kind === "choice") {
        // `reduced` is the reducedChoices accommodation's payload: off the
        // wire by default (a subset guaranteed to contain the key eliminates
        // options), on the wire only under that render flag.
        expect(wireAnswer).toEqual({
          kind: "choice",
          options: scene.answer.options,
          ...(scene.answer.question !== undefined ? { question: scene.answer.question } : {}),
        });
        const accommodated = projectSceneForClient(scene, { reducedChoices: true }).answer;
        expect(accommodated).toEqual({
          kind: "choice",
          options: scene.answer.options,
          ...(scene.answer.question !== undefined ? { question: scene.answer.question } : {}),
          ...(scene.answer.reduced !== undefined ? { reduced: scene.answer.reduced } : {}),
        });
        expect(sceneKeyPaths({ scene: projectSceneForClient(scene, { reducedChoices: true }) })).toEqual([]);
      }
      if (scene.bandActivity && scene.bandActivity.kind !== "coordplot") expect(wireBand).toEqual(scene.bandActivity);
      if (scene.bandActivity?.kind === "coordplot") expect(wireBand).toEqual({ kind: "coordplot", given: scene.bandActivity.given });
    }
  });

  it("does not mutate the stored scene, which still validates and still grades", () => {
    for (const scene of ALL_SCENES) {
      const before = JSON.stringify(scene);
      projectSceneForClient(scene);
      expect(JSON.stringify(scene)).toBe(before);
      expect(validateSceneSpec(scene).ok).toBe(true);
    }
  });

  it("the deep scanner is kind-aware: it flags the key and not the visible target", () => {
    /** The copy paths a STORED scene carries (whichever of win/nudge/another it authors). */
    const copyPaths = (scene: SceneSpec, prefix: string) => SCENE_SERVER_HELD_COPY_FIELDS.filter((f) => scene[f] !== undefined).map((f) => `${prefix}.${f}`);
    const range = ALL_SCENES.find((s) => s.answer.kind === "range")!;
    expect(sceneKeyPaths({ scene: range }).sort()).toEqual(["scene.answer.tolerance", ...copyPaths(range, "scene")].sort());
    expect(sceneKeyPaths({ scene: projectSceneForClient(range) })).toEqual([]);
    const count = ALL_SCENES.find((s) => s.answer.kind === "count")!;
    expect(sceneKeyPaths({ steps: [{ scene: count }] }).sort()).toEqual(["steps[0].scene.answer.target", ...copyPaths(count, "steps[0].scene")].sort());
    const coord = ALL_SCENES.find((s) => s.bandActivity?.kind === "coordplot")!;
    expect(sceneKeyPaths({ scene: coord }).sort()).toEqual(
      ["scene.bandActivity.missing", "scene.answer.expected", ...copyPaths(coord, "scene")].sort(),
    );
    // A `target`/`correct` outside an answer block is not a scene key.
    expect(sceneKeyPaths({ moves: 5, target: 3, correct: true })).toEqual([]);
  });
});

describe("a projected scene cannot be self-graded by a client", () => {
  it("for every keyed kind, the best guess derivable from the wire scene scores incorrect", () => {
    let checked = 0;
    for (const scene of ALL_SCENES) {
      const wire = projectSceneForClient(scene);
      const a = wire.answer as Record<string, unknown>;
      // What an attacker reading the wire scene would submit for each key.
      const guess =
        scene.answer.kind === "choice"
          ? { value: a.correct as number | string | undefined }
          : scene.answer.kind === "count"
            ? { value: a.target as number | undefined }
            : scene.answer.kind === "values"
              ? { values: a.expected as Record<string, number> | undefined }
              : null;
      if (!guess) continue;
      expect(evaluateSceneAnswer(scene, guess), scene.sceneId).toBe("incorrect");
      checked += 1;
    }
    expect(checked).toBeGreaterThan(5);
  });

  it("projectSceneAnswerForClient is exhaustive over the answer union", () => {
    const samples: SceneAnswer[] = [
      { kind: "choice", options: [1, 2], correct: 2 },
      { kind: "count", target: 4 },
      { kind: "placement" },
      { kind: "echo", pattern: [0, 1] },
      { kind: "range", target: 90, tolerance: 3 },
      { kind: "values", expected: { m: 1 } },
      { kind: "sequence", accept: [["a", "b"]] },
      { kind: "assignments", accept: { a: ["b"] }, allowExtra: true },
      { kind: "goal" },
      { kind: "none" },
    ];
    expect(samples.map((s) => projectSceneAnswerForClient(s))).toEqual([
      { kind: "choice", options: [1, 2] },
      { kind: "count" },
      { kind: "placement" },
      { kind: "echo", pattern: [0, 1] },
      { kind: "range", target: 90 },
      { kind: "values" },
      { kind: "sequence" },
      { kind: "assignments" },
      { kind: "goal" },
      { kind: "none" },
    ]);
  });

  it("preserves full numericGrammar on projected range answers, omits it on count, and rejects answer fields in grammar", () => {
    const fullGrammar = {
      version: "numeric/v1" as const,
      decimal: "." as const,
      grouping: "," as const,
      fraction: true,
      exponent: true,
      percent: true,
      canonicalUnit: "cm",
      units: [
        { label: "cm", multiplier: 1 },
        { label: "m", multiplier: 100 },
      ],
    };
    const rangeWithFullGrammar: SceneAnswer = {
      kind: "range",
      target: 0.75,
      tolerance: 0.01,
      numericGrammar: fullGrammar,
    };
    const countWithGrammar: SceneAnswer = {
      kind: "count",
      target: 5,
      numericGrammar: { version: "numeric/v1", decimal: ".", grouping: ",", canonicalUnit: "items" },
    };
    const projectedRange = projectSceneAnswerForClient(rangeWithFullGrammar);
    const projectedCount = projectSceneAnswerForClient(countWithGrammar);

    expect(projectedRange).toEqual({
      kind: "range",
      target: 0.75,
      numericGrammar: fullGrammar,
    });
    expect("tolerance" in projectedRange).toBe(false);
    // Count renderers never consume numericGrammar (whole-integer pad only), so it stays off the wire.
    expect(projectedCount).toEqual({ kind: "count" });
    expect("target" in projectedCount).toBe(false);
    expect("numericGrammar" in projectedCount).toBe(false);
    expect(sceneKeyPaths({ answer: projectedRange })).toEqual([]);
    expect(sceneKeyPaths({ answer: projectedCount })).toEqual([]);

    // Nothing in a NumericGrammar can carry a scoring key: strict schema rejects answer fields.
    expect(numericGrammarSchema.safeParse(fullGrammar).success).toBe(true);
    for (const forbidden of [
      { ...fullGrammar, target: 0.75 },
      { ...fullGrammar, tolerance: 0.01 },
      { ...fullGrammar, expected: { x: 1 } },
      { ...fullGrammar, correct: 1 },
    ]) {
      expect(numericGrammarSchema.safeParse(forbidden).success).toBe(false);
    }
  });
});

describe("goal scenes grade the raw plan on the server", () => {
  it("shortestCodePlan reaches the goal on every code scene, and the seed plan of a debug scene does not", () => {
    const codeScenes = ALL_SCENES.filter((s) => s.answer.kind === "goal");
    expect(codeScenes.length).toBeGreaterThan(0);
    for (const scene of codeScenes) {
      const plan = shortestCodePlan(scene);
      expect(simulateCodePlan(scene, plan).reachedGoal, scene.sceneId).toBe(true);
      expect(evaluateSceneAnswer(scene, { plan }), scene.sceneId).toBe("correct");
      expect(evaluateSceneAnswer(scene, { reachedGoal: true }), `${scene.sceneId}: self-report`).toBe("incorrect");
    }
    const debug = codeScenes.find((s) => s.sceneId === "pixel-fix-the-bug")!;
    expect(evaluateSceneAnswer(debug, { plan: debug.code!.seed! })).toBe("incorrect");
  });

  it("simulates on the authored grid when there is one (walls clamp, no wrap)", () => {
    const authored = ALL_SCENES.find((s) => s.sceneId === "pixel-program-the-robot")!;
    const { grid, path } = simulateCodePlan(authored, ["l", "d", "u", "u", "r", "r"]);
    expect(grid).toEqual({ w: 4, h: 4, start: [0, 3], goal: [2, 1] });
    expect(path[1]).toEqual([0, 3]); // left off the board: clamped
    expect(path[2]).toEqual([0, 3]); // down off the board: clamped
    expect(path[path.length - 1]).toEqual([2, 1]);
  });
});
