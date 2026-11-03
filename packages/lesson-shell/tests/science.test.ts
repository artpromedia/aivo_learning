import { describe, expect, it } from "vitest";
import { P5_SCIENCE_SCENES } from "../../content-pack/src/scenes/index.js";
import type { SceneSpec } from "../../content-pack/src/scene-spec.js";
import { correctSceneResponse } from "../src/answer-key.js";
import { TUTOR_SHELLS } from "../src/registry.js";
import { scoreAnswer } from "../src/score.js";
import { sceneToStep } from "../src/scene-steps.js";
import {
  ELEMENTS,
  SCIENCE_MODEL_IDS,
  SCIENCE_MODELS,
  UNIT_TABLE,
  atomCounts,
  convertUnit,
  cancelUnitFractions,
  elementByAtomicNumber,
  elementBySymbol,
  formulaRenderParts,
  getScienceModel,
  initialScienceModelState,
  parseChemNotation,
  speakFormula,
  fromCanonical,
  toCanonical,
} from "../src/index.js";

describe("chemistry notation", () => {
  it("tokenizes formulas, ionic charges, states, and equations", () => {
    expect(parseChemNotation("Fe2(SO4)3")).toEqual([
      { type: "element", symbol: "Fe" }, { type: "count", value: 2 }, { type: "open", value: "(" },
      { type: "element", symbol: "S" }, { type: "element", symbol: "O" }, { type: "count", value: 4 },
      { type: "close", value: ")" }, { type: "count", value: 3 },
    ]);
    expect(parseChemNotation("Na^+")).toContainEqual({ type: "charge", magnitude: 1, sign: "+" });
    expect(parseChemNotation("SO4^2-")).toContainEqual({ type: "charge", magnitude: 2, sign: "-" });
    expect(parseChemNotation("H2O(l)")).toContainEqual({ type: "state", value: "l" });
    expect(parseChemNotation("2H2 + O2 -> 2H2O").map(({ type }) => type)).toEqual([
      "coefficient", "element", "count", "separator", "element", "count", "arrow",
      "coefficient", "element", "count", "element",
    ]);
  });

  it("counts atoms through nested parentheses and leading coefficients", () => {
    expect(atomCounts("Fe2(SO4)3")).toEqual({ Fe: 2, S: 3, O: 12 });
    expect(atomCounts("Ca(OH)2")).toEqual({ Ca: 1, O: 2, H: 2 });
    expect(atomCounts("K4(ON(SO3)2)2")).toEqual({ K: 4, O: 14, N: 2, S: 4 });
    expect(atomCounts("2H2O(l)")).toEqual({ H: 4, O: 2 });
    expect(atomCounts("SO4^2-")).toEqual({ S: 1, O: 4 });
    expect(() => atomCounts("H2 + O2")).toThrow(/one chemical formula/);
  });

  it("speaks notation and produces semantic subscript/superscript render parts", () => {
    expect(speakFormula(parseChemNotation("H2O"))).toBe("H 2 O");
    expect(speakFormula(parseChemNotation("SO4^2-"))).toBe("S O 4 two minus");
    expect(speakFormula(parseChemNotation("H2 + O2 -> H2O"), { plus: "and", yields: "forms" })).toContain("and");
    expect(formulaRenderParts(parseChemNotation("SO4^2-"))).toEqual([
      { text: "S", kind: "plain" }, { text: "O", kind: "plain" },
      { text: "4", kind: "sub" }, { text: "2-", kind: "sup" },
    ]);
  });

  it("rejects malformed chemistry characters and incomplete charges", () => {
    expect(() => parseChemNotation("H₂O")).toThrow(/Unexpected chemistry notation/);
    expect(() => parseChemNotation("Na^x")).toThrow(/Expected charge sign/);
    expect(() => atomCounts("H2)O")).toThrow(/closing parenthesis/);
    expect(() => atomCounts("H(OH")).toThrow(/Unclosed parenthesis/);
    expect(() => atomCounts("")).toThrow(/non-empty/);
  });
});

describe("science units", () => {
  it("round-trips every registered unit through its canonical representation", () => {
    for (const unit of Object.keys(UNIT_TABLE)) {
      const value = unit === "°C" ? 22.5 : 2.5;
      expect(fromCanonical(toCanonical(value, unit), unit), unit).toBeCloseTo(value, 8);
    }
  });

  it("converts equivalent units and refuses cross-dimension conversions", () => {
    expect(convertUnit(1, "atm", "kPa")).toBeCloseTo(101.325, 3);
    expect(convertUnit(2500, "mL", "L")).toBeCloseTo(2.5, 10);
    expect(convertUnit(25, "°C", "K")).toBeCloseTo(298.15, 10);
    expect(convertUnit(2, "M", "mol/L")).toBe(2);
    const molarity = 0.5 / 2;
    expect(Number(molarity.toPrecision(12))).toBe(0.25);
    expect(Number(convertUnit(250, "mmol/L", "mol/L").toPrecision(12))).toBe(0.25);
    expect(() => convertUnit(1, "kPa", "L")).toThrow(/Cannot convert/);
    expect(() => toCanonical(Number.NaN, "Pa")).toThrow(/finite/);
  });

  it("cancels matching and equivalent units by canonical dimension", () => {
    const cancellation = cancelUnitFractions([
      { numerator: "mol", denominator: "L" },
      { numerator: "g", denominator: "mol" },
    ]);
    expect(cancellation.cancelledNumerators.has(0)).toBe(true);
    expect(cancellation.cancelledDenominators.has(1)).toBe(true);
    expect(cancellation.units).toEqual(["mol"]);

    const equivalent = cancelUnitFractions([
      { numerator: "L", denominator: "mL" },
    ]);
    expect(equivalent.units).toEqual(["L / mL"]);
    expect(() =>
      cancelUnitFractions([{ numerator: "g", denominator: "L" }]),
    ).not.toThrow();
  });
});

describe("element data", () => {
  it("contains the first 36 elements with complete physical-property fields", () => {
    expect(ELEMENTS).toHaveLength(36);
    expect(new Set(ELEMENTS.map(({ symbol }) => symbol)).size).toBe(36);
    for (let atomicNumber = 1; atomicNumber <= 36; atomicNumber += 1) {
      const element = elementByAtomicNumber(atomicNumber);
      expect(element?.atomicNumber).toBe(atomicNumber);
      expect(element?.symbol).toMatch(/^[A-Z][a-z]?$/);
      expect(element?.period).toBeGreaterThan(0);
      expect(element?.group).toBeGreaterThan(0);
      expect(element?.commonMassNumber).toBeGreaterThan(0);
      expect(element?.atomicRadiusPm).toBeGreaterThan(0);
      expect(element?.firstIonizationKJmol).toBeGreaterThan(0);
    }
    expect(elementBySymbol("Fe")?.atomicNumber).toBe(26);
    expect(elementBySymbol("Unknown")).toBeUndefined();
  });
});

describe("deterministic science models", () => {
  it("exposes every authored model with bounded controls and declared outputs", () => {
    expect(SCIENCE_MODEL_IDS).toHaveLength(24);
    expect(Object.keys(SCIENCE_MODELS)).toEqual(expect.arrayContaining([
      "ideal-gas", "reaction-rate", "equilibrium-shift", "titration", "solution-concentration",
      "logistic-population", "selection", "diffusion", "photosynthesis-respiration", "homeostasis",
      "energy-pyramid", "motion", "projectile", "energy-conservation", "collision-1d", "circuit",
      "wave", "coulomb-field", "nuclear-decay", "climate-energy-balance", "carbon-cycle", "orbit",
      "stellar-lifecycle", "plate-spreading",
    ]));
    for (const model of Object.values(SCIENCE_MODELS)) {
      expect(model.inputs.length, model.id).toBeGreaterThan(0);
      expect(model.outputs.length, model.id).toBeGreaterThan(0);
      for (const control of model.inputs) {
        expect(control.min, `${model.id}/${control.key}`).toBeLessThan(control.max);
        expect(control.initial, `${model.id}/${control.key}`).toBeGreaterThanOrEqual(control.min);
        expect(control.initial, `${model.id}/${control.key}`).toBeLessThanOrEqual(control.max);
      }
      const state = initialScienceModelState(model);
      expect(model.describe(state), model.id).not.toBe("");
      for (const result of model.outputs) {
        expect(state.outputs, `${model.id}/${result.key}`).toHaveProperty(result.key);
        expect(model.describe(state), `${model.id}/${result.key}`).toContain(result.key);
        expect(model.describe(state), `${model.id}/${result.key}`).toContain(result.unit);
      }
      expect(model.evaluate(), model.id).toEqual(model.evaluate());
    }
  });

  it("matches hand-computed outputs for every model", () => {
    const cases: Array<[string, string, number | string, number?]> = [
      ["ideal-gas", "pressure", 249.434, 0],
      ["reaction-rate", "relativeRate", 1],
      ["equilibrium-shift", "direction", "no shift"],
      ["titration", "pH", 7],
      ["solution-concentration", "concentration", 0.5],
      ["logistic-population", "population", 100],
      ["selection", "nextAlleleFrequency", 0.5],
      ["diffusion", "insideAfterStep", 1.5],
      ["photosynthesis-respiration", "netOxygen", 3],
      ["homeostasis", "bodyTemperatureNext", 38.5],
      ["energy-pyramid", "consumerEnergy", 10],
      ["motion", "position", 10.5],
      ["projectile", "range", 40.789, 2],
      ["energy-conservation", "totalEnergy", 196.133],
      ["collision-1d", "finalVelocity1", 1],
      ["circuit", "equivalentResistance", 60],
      ["wave", "waveSpeed", 300000000],
      ["coulomb-field", "force", 0.215701, 5],
      ["nuclear-decay", "fusionEnergy", 89875517873681.8, 0],
      ["climate-energy-balance", "absorbedSolar", 238],
      ["carbon-cycle", "atmosphereCarbon", 850],
      ["orbit", "period", 1],
      ["stellar-lifecycle", "fate", "white dwarf"],
      ["plate-spreading", "spreadingRate", 1],
    ];

    for (const [id, key, expected, precision] of cases) {
      const actual = getScienceModel(id).evaluate()[key];
      if (typeof expected === "number") expect(actual, `${id}.${key}`).toBeCloseTo(expected, precision ?? 4);
      else expect(actual, `${id}.${key}`).toBe(expected);
    }
  });

  it("covers gas-law variants, dilution, active transport, and stepped projectile position", () => {
    const gas = getScienceModel("ideal-gas");
    expect(gas.evaluate({ lawMode: 1, initialPressure: 100, initialVolume: 2, volume: 1 }).pressure).toBe(200);
    expect(gas.evaluate({ lawMode: 1, initialTemperature: 300, temperature: 450 }).temperature).toBe(300);
    const charles = gas.evaluate({ lawMode: 2, initialPressure: 100, initialVolume: 2, initialTemperature: 300, temperature: 450 });
    expect(charles).toMatchObject({ pressure: 100, volume: 3 });
    const gayLussac = gas.evaluate({ lawMode: 3, initialPressure: 100, initialVolume: 2, initialTemperature: 300, temperature: 450 });
    expect(gayLussac).toMatchObject({ pressure: 150, volume: 2 });

    expect(getScienceModel("solution-concentration").evaluate({
      dilutionMode: 1,
      initialConcentration: 1,
      initialVolume: 2,
      finalVolume: 4,
    }).concentration).toBe(0.5);
    expect(getScienceModel("diffusion").evaluate({ transportMode: 1 }).insideAfterStep).toBe(0.5);

    const projectile = getScienceModel("projectile");
    const position = projectile.step(initialScienceModelState(projectile)).outputs;
    expect(position.positionX).toBeGreaterThan(0);
    expect(position.positionY).toBeGreaterThan(0);
  });

  it("advances time only when step is requested and keeps descriptions complete", () => {
    for (const id of ["logistic-population", "selection", "diffusion", "homeostasis", "motion", "nuclear-decay", "climate-energy-balance", "carbon-cycle"]) {
      const model = getScienceModel(id);
      const before = initialScienceModelState(model);
      const after = model.step(before);
      expect(after.step, id).toBe(before.step + 1);
      expect(after.outputs, id).not.toEqual(before.outputs);
      for (const { key } of model.outputs) expect(model.describe(after), `${id}.${key}`).toContain(key);
    }
    expect(() => getScienceModel("not-a-model")).toThrow(/Unknown science model/);
  });
});

function plausibleWrongResponse(scene: SceneSpec) {
  const answer = scene.answer;
  if (answer.kind === "choice") {
    const wrongOption = answer.options.find((option) => String(option) !== String(answer.correct));
    return { value: wrongOption };
  }
  if (answer.kind === "range") return { value: answer.target + answer.tolerance + 1 };
  if (answer.kind === "values") {
    const key = Object.keys(answer.expected)[0]!;
    return { values: { ...answer.expected, [key]: answer.expected[key]! + 1 } };
  }
  throw new Error(`P5 scene ${scene.sceneId} uses an unsupported answer kind`);
}

describe("P5 Spark scene scoring", () => {
  it("grades every correctSceneResponse correct and a plausible wrong response incorrect", () => {
    for (const scene of P5_SCIENCE_SCENES) {
      const step = sceneToStep(scene);
      const correct = scoreAnswer({
        step,
        shell: TUTOR_SHELLS.spark,
        answer: { sceneResponse: correctSceneResponse(scene) },
        priorAttempts: 0,
        hintsUsed: 0,
      });
      const incorrect = scoreAnswer({
        step,
        shell: TUTOR_SHELLS.spark,
        answer: { sceneResponse: plausibleWrongResponse(scene) },
        priorAttempts: 0,
        hintsUsed: 0,
      });
      expect(correct.result, `${scene.sceneId} correct response`).toBe("correct");
      expect(incorrect.result, `${scene.sceneId} wrong response`).toBe("incorrect");
    }
  });
});
