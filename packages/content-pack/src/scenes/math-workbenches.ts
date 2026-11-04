import { sceneSpecSchema, type SceneSpec } from "../scene-spec.js";
import type { MathModel } from "../math-workbench.js";

export const P3_MODES = ["ratio", "rational", "equation", "function", "geometry", "statistics", "probability", "trigonometry", "proof"] as const;
export type P3Mode = typeof P3_MODES[number];
export const P3_SKILLS: Record<P3Mode, string | null> = {
  ratio: "ccss.math.7.rp.a.2",
  rational: "ccss.math.7.ns.a.1",
  equation: "ccss.math.6.ee.b.5",
  function: "ccss.math.hsf.if.c.7",
  geometry: "ccss.math.8.g.b.7",
  statistics: "ccss.math.hss.id.a.2",
  probability: null,
  trigonometry: null,
  proof: "ccss.math.hsg.co.b.7",
};

/** Synthetic gallery exemplars, not new serving seeds or curriculum claims. */
export function createP3Scene(mode: P3Mode, band: "6-8" | "9-12", copy: (key: string) => string): SceneSpec {
  const models: Record<P3Mode, MathModel> = {
    ratio: { mode: "ratio", first: 2, second: 3 },
    rational: { mode: "rational", left: -3, right: 5 },
    equation: { mode: "equation", leftCoefficient: 2, leftConstant: 3, rightCoefficient: 1, rightConstant: 7 },
    function: { mode: "function", family: band === "6-8" ? "linear" : "quadratic", points: band === "6-8" ? [[0, 1], [2, 5]] : [[-1, 1], [0, 0], [1, 1]] },
    geometry: { mode: "geometry", shape: "rightTriangle", dimensions: [3, 4, 1] },
    statistics: { mode: "statistics", data: [2, 3, 3, 4, 8], plot: "dot" },
    probability: { mode: "probability", outcomes: 6, favourable: 2, seed: 7 },
    trigonometry: { mode: "trigonometry", radius: 1 },
    proof: { mode: "proof", cards: [
      { id: "conclusion", statement: copy("proofConclusion"), reason: copy("proofReasonConclusion") },
      { id: "side", statement: copy("proofSide"), reason: copy("proofReasonSide") },
      { id: "given", statement: copy("proofGiven"), reason: copy("proofReasonGiven") },
    ] },
  };
  const expected: Record<P3Mode, Record<string, number>> = {
    ratio: { value: 12 }, rational: { value: 2 }, equation: { x: 4 },
    function: band === "6-8" ? { a: 2, b: 1, h: 0, k: 1 } : { a: 1, b: 1, h: 0, k: 0 },
    geometry: { value: 5 }, statistics: { value: 4 }, probability: { value: 0.333 }, trigonometry: { value: 1 }, proof: {},
  };
  return sceneSpecSchema.parse({
    sceneId: `p3-${mode}-${band}`, tutor: "nova", band, theme: "nova-world",
    // Missing skills deliberately do not receive an invented ID. These two
    // fixtures use a related existing skill for schema transport only.
    skill: P3_SKILLS[mode] ?? (mode === "probability" ? "ccss.math.6.sp.b.5" : "ccss.math.8.f.a.1"),
    primitive: "manipulate", variant: "tile", prompt: copy(`${mode}Prompt`),
    greet: copy(`${mode}Prompt`), oops: copy("retry"), nudge: copy(`${mode}Hint`), another: copy(`${mode}Worked`), win: copy("verified"),
    sources: [], zones: [], scaffolds: [],
    bandActivity: { kind: "mathlab", model: models[mode], calculator: "not-allowed", precision: 3 },
    answer: { kind: "values", expected: expected[mode], ...(mode === "proof" ? { proofGraph: { nodes: [
      { id: "given", requires: [] }, { id: "side", requires: [] }, { id: "conclusion", requires: ["given", "side"] },
    ], goals: ["conclusion"] } } : {}) },
  });
}

export const P3_SCENE_EXEMPLARS: readonly SceneSpec[] = P3_MODES.flatMap((mode) =>
  (["6-8", "9-12"] as const).map((band) => createP3Scene(mode, band, (key) => key)),
);
