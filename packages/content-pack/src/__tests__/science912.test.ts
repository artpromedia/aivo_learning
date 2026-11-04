import { describe, expect, it } from "vitest";
import { SEED_GRAPHS } from "@aivo/skill-graphs";
import { projectSceneForClient, sceneKeyPaths } from "../scene-client.js";
import {
  sceneBandActivitySchema,
  sceneScienceActivitySchema,
  sceneSpecSchema,
} from "../scene-spec.js";
import { P5_SCIENCE_SCENES } from "../scenes/index.js";
import { P5_SCIENCE_SKILL_GAPS } from "../scenes/science912.js";

const COVERAGE_ROWS: Array<[string, string[]]> = [
  ["cell structure and membrane transport", ["p5-biology-membrane-diffusion"]],
  ["DNA to RNA to protein", ["p5-biology-codon-chain"]],
  [
    "Punnett square and pedigree",
    ["p5-biology-punnett", "p5-biology-pedigree"],
  ],
  ["population and carrying capacity", ["p5-biology-population-capacity"]],
  ["energy pyramids", ["p5-biology-energy-pyramid"]],
  [
    "natural selection and allele frequency",
    ["p5-biology-selection-frequency", "p5-biology-selection-data"],
  ],
  ["photosynthesis and respiration", ["p5-biology-photosynthesis-respiration"]],
  ["homeostasis", ["p5-biology-homeostasis"]],
  [
    "experimental design and variable identification",
    ["p5-biology-variable-design"],
  ],
  ["atom builder and isotopes", ["p5-chemistry-atom-isotope"]],
  ["periodic trends", ["p5-chemistry-periodic-trend"]],
  ["Lewis structures and bonding", ["p5-chemistry-lewis-bonding"]],
  ["three-dimensional shapes", ["p5-chemistry-vsepr-shape"]],
  ["balancing equations", ["p5-chemistry-balance-equation"]],
  ["stoichiometry", ["p5-chemistry-stoichiometry-molarity"]],
  ["gas laws", ["p5-chemistry-gas-law"]],
  [
    "solutions and molarity",
    ["p5-chemistry-stoichiometry-molarity", "p5-chemistry-solutions"],
  ],
  ["pH and titration", ["p5-chemistry-titration"]],
  [
    "reaction rates and equilibrium",
    ["p5-chemistry-reaction-rate", "p5-chemistry-equilibrium"],
  ],
  ["conservation of mass", ["p5-chemistry-balance-equation"]],
  ["position, velocity, and acceleration graphs", ["p5-physics-motion-graphs"]],
  [
    "vectors and projectile motion",
    ["p5-physics-components", "p5-physics-projectile"],
  ],
  ["free-body diagrams", ["p5-physics-free-body"]],
  ["energy conservation", ["p5-physics-energy-conservation"]],
  ["momentum and collisions", ["p5-physics-momentum"]],
  ["waves and the electromagnetic spectrum", ["p5-physics-waves-em"]],
  ["circuits and Ohm's law", ["p5-physics-ohms-law"]],
  ["electric fields", ["p5-physics-coulomb-field"]],
  ["fusion and nuclear decay", ["p5-physics-nuclear-fusion"]],
  ["climate system", ["p5-earth-climate-balance"]],
  ["carbon cycle", ["p5-earth-carbon-cycle"]],
  ["plate tectonics evidence", ["p5-earth-plate-evidence"]],
  ["plate-spreading model", ["p5-earth-plate-spreading-model"]],
  [
    "stellar life cycle and H-R diagram",
    ["p5-earth-stellar-lifecycle", "p5-earth-hr-diagram"],
  ],
  ["orbital motion", ["p5-earth-orbit"]],
  ["human impact data", ["p5-earth-human-impact"]],
];

describe("P5 Spark science 9-12 scene coverage", () => {
  it("registers a unique validated scene for every design coverage row", () => {
    expect(P5_SCIENCE_SCENES).toHaveLength(41);
    const byId = new Map(
      P5_SCIENCE_SCENES.map((scene) => [scene.sceneId, scene]),
    );
    expect(byId.size).toBe(P5_SCIENCE_SCENES.length);

    for (const scene of P5_SCIENCE_SCENES) {
      expect(scene.tutor, scene.sceneId).toBe("spark");
      expect(scene.band, scene.sceneId).toBe("9-12");
      expect(scene.scienceActivity, scene.sceneId).toBeDefined();
    }
    for (const [row, sceneIds] of COVERAGE_ROWS) {
      expect(
        sceneIds.some((sceneId) => byId.has(sceneId)),
        row,
      ).toBe(true);
    }
  });

  it("records only scene standards absent from the skill-graph catalogue", () => {
    const catalogueIds = new Set(
      SEED_GRAPHS.flatMap((graph) => graph.skills.map(({ id }) => id)),
    );
    const missingIds = [
      ...new Set(
        P5_SCIENCE_SCENES.map(({ skill }) => skill).filter(
          (skill) => !catalogueIds.has(skill),
        ),
      ),
    ].sort();
    expect([...P5_SCIENCE_SKILL_GAPS].sort()).toEqual(missingIds);
  });

  it("keeps P3 and legacy bandActivity kinds separate from nine strict scienceActivity kinds", () => {
    expect(
      sceneBandActivitySchema.options.map((option) => option.shape.kind.value),
    ).toEqual([
      "novaMath",
      "mathlab",
      "fracline",
      "angle",
      "balance",
      "coordplot",
      "evidence",
      "funcgraph",
      "fairtest",
      "particles",
      "atoms",
      "forces",
      "wave",
      "circuit",
      "linkdiagram",
      "labeldiagram",
      "design",
      "lever",
      "orbit",
      "punnett",
      "observe",
      "compose",
      "organizer",
      "trace",
      "soundbox",
      "reader",
      "annotate",
      "listen",
      "rehearse",
      "converse",
      "timeline",
      "casefile",
      "classify",
      "mapgrid",
      "datachart",
      "flow",
      "program",
      "algoviz",
    ]);
    const kinds = new Set(
      P5_SCIENCE_SCENES.map(({ scienceActivity }) => scienceActivity?.kind),
    );
    expect(kinds).toEqual(
      new Set([
        "scilab",
        "atom",
        "periodic",
        "bonding",
        "balance-eq",
        "stoich",
        "genetics",
        "vectors",
        "datasets",
      ]),
    );
    for (const scene of P5_SCIENCE_SCENES) {
      const scienceActivity = scene.scienceActivity!;
      expect(sceneScienceActivitySchema.parse(scienceActivity)).toEqual(
        scienceActivity,
      );
      expect(
        sceneScienceActivitySchema.safeParse({
          ...scienceActivity,
          unexpected: true,
        }).success,
      ).toBe(false);
    }
    expect(
      sceneScienceActivitySchema.safeParse({
        kind: "scilab",
        model: "ideal-gas",
        outputKey: "pressure",
        trialsMax: 9,
      }).success,
    ).toBe(false);
    expect(
      sceneScienceActivitySchema.safeParse({ kind: "atom", maxZ: 37 }).success,
    ).toBe(false);
    expect(
      sceneScienceActivitySchema.safeParse({
        kind: "datasets",
        chart: "line",
        columns: [
          { key: "x", label: "X" },
          { key: "y", label: "Y" },
        ],
        rows: [
          [0, 1],
          [1, 2],
        ],
        claims: ["claim"],
        unknown: true,
      }).success,
    ).toBe(false);
    expect(
      sceneScienceActivitySchema.safeParse({
        kind: "datasets",
        chart: "line",
        columns: [
          { key: "x", label: "X" },
          { key: "y", label: "Y" },
        ],
        rows: [
          [0, 1, 2],
          [1, 2, 3],
        ],
        claims: ["claim one", "claim two"],
      }).success,
    ).toBe(false);
  });

  it("allows scienceActivity in place of bandActivity and rejects both together", () => {
    const scene = P5_SCIENCE_SCENES[0]!;
    expect(sceneSpecSchema.safeParse(scene).success).toBe(true);
    expect(
      sceneSpecSchema.safeParse({
        ...scene,
        bandActivity: { kind: "fracline", denominator: 2, numerator: 1 },
      }).success,
    ).toBe(false);
  });

  it("projects each science stimulus without transmitting scene scoring keys", () => {
    for (const scene of P5_SCIENCE_SCENES) {
      const projected = projectSceneForClient(scene);
      expect(projected.scienceActivity, scene.sceneId).toEqual(
        scene.scienceActivity,
      );
      expect(sceneKeyPaths({ scene: projected }), scene.sceneId).toEqual([]);
      expect("correct" in projected.answer, scene.sceneId).toBe(false);
      expect("expected" in projected.answer, scene.sceneId).toBe(false);
    }
  });
});
