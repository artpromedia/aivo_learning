import { fireEvent, render, waitFor } from "@testing-library/react-native";
import {
  evaluateSceneAnswer,
  P5_SCIENCE_SCENES,
  projectSceneForClient,
  type SceneResponse,
} from "@aivo/content-pack";
import {
  correctSceneResponse,
  ELEMENTS,
  getScienceModel,
  SCIENCE_MODEL_IDS,
  type SceneSpec,
  type AnswerResponse,
} from "@aivo/lesson-shell";
import { ScienceActivityNative } from "../../../components/stage/band/science/ScienceActivityNative";
import { tutor } from "../band-native-test-utils";

const messages = require("../../../../../web/messages/en.json");
const t = (key: string, values: Record<string, string | number> = {}) => {
  let value: unknown = messages.learningPatterns.science;
  for (const part of key.split("."))
    value = (value as Record<string, unknown>)[part];
  return String(value).replace(/\{(\w+)\}/g, (_m, name: string) =>
    String(values[name] ?? `{${name}}`),
  );
};
const kit = (key: string) => messages.learner.lesson.stage.kit[key] as string;
const aminoAcids = [
  "Alanine",
  "Arginine",
  "Asparagine",
  "Aspartic acid",
  "Cysteine",
  "Glutamine",
  "Glutamic acid",
  "Glycine",
  "Histidine",
  "Isoleucine",
  "Leucine",
  "Lysine",
  "Methionine",
  "Phenylalanine",
  "Proline",
  "Serine",
  "Threonine",
  "Tryptophan",
  "Tyrosine",
  "Valine",
  "Stop",
];
type DriverId =
  | "scilab-values"
  | "scilab-range"
  | "atom"
  | "periodic"
  | "bonding"
  | "balance-eq"
  | "stoich"
  | "punnett"
  | "pedigree"
  | "codon"
  | "vectors"
  | "datasets";
type ScienceRender = ReturnType<typeof renderScience>;
type Driver = (
  scene: SceneSpec,
  target: SceneResponse,
  ui: ScienceRender,
) => Promise<void>;

function renderScience(
  scene: SceneSpec,
  prefersReducedMotion = false,
  presentationLevel:
    | "STANDARD"
    | "SUPPORTED"
    | "LOW_VERBAL"
    | "NON_VERBAL"
    | "PRE_SYMBOLIC" = "STANDARD",
) {
  const onAnswer = jest.fn(
    async ({ sceneResponse }: { sceneResponse: SceneResponse }) =>
      ({
        result: evaluateSceneAnswer(scene, sceneResponse),
        feedback: "Scored by host",
      }) as unknown as AnswerResponse,
  );
  const api = render(
    <ScienceActivityNative
      scene={projectSceneForClient(scene)}
      tutor={tutor}
      awaitingNext={false}
      prefersReducedMotion={prefersReducedMotion}
      presentationLevel={presentationLevel}
      onAnswer={onAnswer as never}
    />,
  );
  return { ...api, onAnswer };
}

async function setStepper(ui: ScienceRender, label: string, target: number) {
  const increment = ui.getAllByTestId("workbench-stepper-increment");
  const findControl = (node: (typeof increment)[number]) => {
    let parent = node.parent;
    while (parent) {
      if (parent.props.accessibilityRole === "adjustable") return parent;
      parent = parent.parent;
    }
    return null;
  };
  const stepper = increment.find(
    (node) => findControl(node)?.props.accessibilityLabel === label,
  );
  if (!stepper) throw new Error(`Missing stepper "${label}"`);
  const control = findControl(stepper)!;
  const decrement = ui
    .getAllByTestId("workbench-stepper-decrement")
    .find((node) => findControl(node) === control)!;
  for (
    let attempts = 0;
    Number(control.props.accessibilityValue.now) !== target && attempts < 2000;
    attempts++
  ) {
    const button =
      Number(control.props.accessibilityValue.now) < target
        ? stepper
        : decrement;
    if (!button || button.props.accessibilityState?.disabled) {
      throw new Error(`Cannot reach ${target} with "${label}"`);
    }
    fireEvent.press(button);
  }
  expect(Number(control.props.accessibilityValue.now)).toBe(target);
}
const modelInputLabel = (scene: SceneSpec, key: string) => {
  const activity = scene.scienceActivity;
  if (activity?.kind !== "scilab") throw new Error("Expected Scilab scene");
  const input = getScienceModel(activity.model).inputs.find(
    (item) => item.key === key,
  )!;
  return `${t(`models.${activity.model}.inputs.${key}`)} (${input.unit})`;
};

export const drivers: Record<DriverId, Driver> = {
  "scilab-values": async (scene, target, ui) => {
    if (scene.scienceActivity?.kind !== "scilab" || !target.values)
      throw new Error("Invalid Scilab target");
    const model = getScienceModel(scene.scienceActivity.model);
    for (const [key, value] of Object.entries(target.values)) {
      if (key === "answer") {
        fireEvent.changeText(ui.getByLabelText(t("quantity")), String(value));
        continue;
      }
      const input = model.inputs.find((item) => item.key === key)!;
      if (input.initial !== value)
        await setStepper(ui, modelInputLabel(scene, key), value);
    }
  },
  "scilab-range": async (_scene, target, ui) => {
    fireEvent.changeText(
      ui.getByLabelText(t("quantity")),
      String(target.value),
    );
  },
  atom: async (_scene, target, ui) => {
    for (const key of ["p", "n", "e"] as const)
      await setStepper(ui, t(`particle.${key}`), Number(target.values?.[key]));
  },
  periodic: async (_scene, target, ui) =>
    fireEvent.press(ui.getByTestId(`element-${target.value}`)),
  bonding: async (_scene, target, ui) => {
    await setStepper(ui, t("bonds"), Number(target.values?.bonding));
    await setStepper(ui, t("lonePairs"), Number(target.values?.lone));
  },
  "balance-eq": async (scene, target, ui) => {
    if (scene.scienceActivity?.kind !== "balance-eq" || !target.values)
      throw new Error("Invalid equation target");
    const formulas = [
      ...scene.scienceActivity.reactants,
      ...scene.scienceActivity.products,
    ];
    for (const [index, formula] of formulas.entries()) {
      await setStepper(
        ui,
        t("coefficient", { formula }),
        Number(target.values[`c${index}`]),
      );
    }
  },
  stoich: async (scene, target, ui) => {
    if (scene.scienceActivity?.kind !== "stoich")
      throw new Error("Invalid stoichiometry scene");
    const factor = scene.scienceActivity.factors.findIndex(
      (item) => !item.distractor,
    );
    fireEvent.press(ui.getByTestId(`factor-${factor}`));
    fireEvent.changeText(
      ui.getByTestId("workbench-number-input"),
      String(Number(target.values?.quantity ?? 0) * 1000),
    );
    fireEvent.press(ui.getByTestId("quantity-unit-mmol/L"));
  },
  punnett: async (_scene, target, ui) => {
    const count = Object.values(target.values ?? {}).reduce(
      (total, value) => total + Number(value),
      0,
    );
    for (let index = 0; index < count; index++)
      fireEvent.press(ui.getByTestId(`punnett-cell-${index}`));
  },
  pedigree: async (_scene, target, ui) =>
    fireEvent.press(ui.getByTestId(`pedigree-${target.value}`)),
  codon: async (scene, target, ui) => {
    if (
      scene.scienceActivity?.kind !== "genetics" ||
      scene.scienceActivity.mode !== "codon"
    )
      throw new Error("Invalid codon scene");
    const complement: Record<string, string> = {
      A: "U",
      T: "A",
      C: "G",
      G: "C",
    };
    for (const [index, base] of scene.scienceActivity.template
      .split("")
      .map((item) => complement[item]!)
      .entries()) {
      fireEvent.press(ui.getByTestId(`mrna-${index}-${base}`));
    }
    for (const [key, value] of Object.entries(target.values ?? {})) {
      const index = Number(key.replace("aa", ""));
      fireEvent.press(
        ui.getByTestId(`amino-${index}-${aminoAcids[Number(value)]}`),
      );
    }
  },
  vectors: async (_scene, target, ui) => {
    fireEvent.press(ui.getByTestId("force-add"));
    await setStepper(ui, t("netForceX"), Number(target.values?.netX));
    await setStepper(ui, t("netForceY"), Number(target.values?.netY));
  },
  datasets: async (scene, target, ui) => {
    const evidence = Number(target.values?.evidence ?? 0);
    const claim = Number(target.values?.claim ?? 0);
    fireEvent.press(ui.getByTestId(`evidence-${evidence}`));
    const activity = scene.scienceActivity;
    if (activity?.kind !== "datasets") throw new Error("Invalid dataset scene");
    const label = activity.claims[claim]!;
    fireEvent.press(ui.getByTestId(`claim-${claim}`));
  },
};

const driverFor = (scene: SceneSpec): DriverId => {
  const activity = scene.scienceActivity!;
  if (activity.kind === "scilab")
    return scene.answer.kind === "range" ? "scilab-range" : "scilab-values";
  if (activity.kind === "genetics") return activity.mode;
  return activity.kind;
};
const wrongTargetFor = (
  kind: DriverId,
  target: SceneResponse,
  scene: SceneSpec,
): SceneResponse => {
  if (kind === "stoich") return { values: { quantity: 0 } };
  if (kind === "scilab-range") return { value: Number(target.value) + 1 };
  const values = { ...(target.values ?? {}) };
  switch (kind) {
    case "scilab-values": {
      const key = Object.keys(values)[0]!;
      const activity = scene.scienceActivity;
      const input =
        activity?.kind === "scilab"
          ? getScienceModel(activity.model).inputs.find(
              (item) => item.key === key,
            )
          : undefined;
      const current = Number(values[key] ?? 0);
      values[key] =
        input && current - input.step >= input.min
          ? Number((current - input.step).toFixed(8))
          : current + (input?.step ?? 1);
      break;
    }
    case "atom":
      values.n = Number(values.n) + 1;
      break;
    case "bonding":
      values.lone = Number(values.lone) === 0 ? 1 : Number(values.lone) - 1;
      break;
    case "balance-eq":
      values.c1 = Number(values.c1) === 1 ? 2 : 1;
      break;
    case "punnett":
      return { values: { dominant: 2, recessive: 0 } };
    case "codon":
      values.aa0 = 0;
      break;
    case "vectors":
      values.netX = Number(values.netX) + 1;
      break;
    case "datasets":
      values.evidence = 2;
      break;
    default:
      break;
  }
  if (kind === "periodic" || kind === "pedigree")
    return { value: kind === "periodic" ? 3 : "autosomal dominant" };
  return { values };
};
const wrongScenes: Record<DriverId, string> = {
  "scilab-values": "p5-biology-membrane-diffusion",
  atom: "p5-chemistry-atom-isotope",
  periodic: "p5-chemistry-periodic-trend",
  bonding: "p5-chemistry-lewis-bonding",
  "balance-eq": "p5-chemistry-balance-equation",
  stoich: "p5-chemistry-stoichiometry-molarity",
  punnett: "p5-biology-punnett",
  pedigree: "p5-biology-pedigree",
  codon: "p5-biology-codon-chain",
  vectors: "p5-physics-components",
  datasets: "p5-biology-selection-data",
};

function performSingleDescriptionAction(
  kind: DriverId,
  scene: SceneSpec,
  ui: ScienceRender,
) {
  switch (kind) {
    case "scilab-values":
    case "scilab-range":
      fireEvent.press(ui.getByTestId("workbench-sim-step"));
      return "";
    case "atom":
    case "bonding":
    case "balance-eq":
      fireEvent.press(ui.getAllByTestId("workbench-stepper-increment")[0]!);
      return kind === "bonding" ? "5" : kind === "balance-eq" ? "2" : "";
    case "periodic":
      fireEvent.press(ui.getByTestId("element-2"));
      return String(ELEMENTS[1]!.atomicRadiusPm);
    case "stoich":
      fireEvent.press(ui.getByTestId("factor-0"));
      return "";
    case "punnett":
      fireEvent.press(ui.getByTestId("punnett-cell-0"));
      return "1";
    case "pedigree": {
      const activity = scene.scienceActivity;
      if (activity?.kind !== "genetics" || activity.mode !== "pedigree") {
        throw new Error("Invalid pedigree description scene");
      }
      const option = activity.options[1];
      if (option) fireEvent.press(ui.getByTestId(`pedigree-${option}`));
      return option ?? "";
    }
    case "codon": {
      const activity = scene.scienceActivity;
      if (activity?.kind !== "genetics" || activity.mode !== "codon") {
        throw new Error("Invalid codon description scene");
      }
      const base = ({ A: "U", T: "A", C: "G", G: "C" } as const)[
        activity.template[0] as "A" | "T" | "C" | "G"
      ];
      fireEvent.press(ui.getByTestId(`mrna-0-${base}`));
      return base;
    }
    case "vectors":
      fireEvent.press(ui.getByText(t("addForce")));
      return "10 N";
    case "datasets":
      fireEvent.press(ui.getByTestId("evidence-1"));
      return `${t("observation")} 2`;
  }
}

describe("science exemplar UI scoring", () => {
  it.each(P5_SCIENCE_SCENES.map((scene) => [scene.sceneId, scene] as const))(
    "%s reaches the canonical answer through native controls",
    async (_id, scene) => {
      const target = correctSceneResponse(scene);
      const ui = renderScience(scene);
      await drivers[driverFor(scene)](scene, target, ui);
      fireEvent.press(ui.getByTestId("science-check"));
      await waitFor(() => expect(ui.onAnswer).toHaveBeenCalledTimes(1));
      const response = ui.onAnswer.mock.calls[0]![0].sceneResponse;
      expect(response).toEqual(target);
      expect(evaluateSceneAnswer(scene, response)).toBe("correct");
    },
  );

  it.each(Object.entries(wrongScenes) as [DriverId, string][])(
    "%s retains an incorrect learner attempt",
    async (kind, sceneId) => {
      const scene = P5_SCIENCE_SCENES.find((item) => item.sceneId === sceneId)!;
      const target = wrongTargetFor(kind, correctSceneResponse(scene), scene);
      const ui = renderScience(scene);
      await drivers[kind](scene, target, ui);
      const visibleBefore = JSON.stringify(ui.toJSON());
      fireEvent.press(ui.getByTestId("science-check"));
      await waitFor(() => expect(ui.onAnswer).toHaveBeenCalledTimes(1));
      const response = ui.onAnswer.mock.calls[0]![0].sceneResponse;
      expect(evaluateSceneAnswer(scene, response)).toBe("incorrect");
      if (kind === "scilab-range" || kind === "stoich") {
        const input =
          kind === "scilab-range"
            ? ui.getByLabelText(t("quantity"))
            : ui.getByTestId("workbench-number-input");
        expect(input.props.value).toBe(
          String(
            kind === "stoich"
              ? Number(target.values?.quantity ?? 0) * 1000
              : target.value,
          ),
        );
      } else if (kind === "codon") {
        expect(
          ui.getByTestId("amino-0-Alanine").props.accessibilityState.selected,
        ).toBe(true);
      } else {
        expect(JSON.stringify(ui.toJSON())).toContain(
          String(Object.values(target.values ?? {})[0] ?? target.value),
        );
      }
      expect(visibleBefore).not.toBe("");
    },
  );

  it.each(Object.entries(wrongScenes) as [DriverId, string][])(
    "%s updates the polite description with learner work",
    async (kind, sceneId) => {
      const scene = P5_SCIENCE_SCENES.find((item) => item.sceneId === sceneId)!;
      const ui = renderScience(scene);
      const description = () =>
        String(ui.getByTestId("science-description").props.children);
      const before = description();
      const needle = performSingleDescriptionAction(kind, scene, ui);
      const after = description();
      expect(after).not.toBe(before);
      if (needle) expect(after).toContain(needle);
      const beforeNumbers = new Set(before.match(/\d+(?:\.\d+)?/g) ?? []);
      const changedQuantity = (after.match(/\d+(?:\.\d+)?/g) ?? []).some(
        (value) => !beforeNumbers.has(value),
      );
      expect(changedQuantity || !!needle).toBe(true);
    },
  );

  it.each(SCIENCE_MODEL_IDS)(
    "%s renders a family visual and Step, Run, and Reset controls",
    (modelId) => {
      const exemplar = P5_SCIENCE_SCENES.find(
        (scene) => scene.scienceActivity?.kind === "scilab",
      )!;
      const base = exemplar.scienceActivity;
      if (base?.kind !== "scilab") throw new Error("Missing Scilab exemplar");
      const model = getScienceModel(modelId);
      const scene = {
        ...exemplar,
        scienceActivity: {
          ...base,
          model: modelId,
          outputKey: model.outputs[0]!.key,
          target: { value: 1, unit: model.outputs[0]!.unit },
        },
      } as SceneSpec;
      const ui = renderScience(scene);
      expect(ui.getByTestId(`scilab-family-visual-${modelId}`)).toBeTruthy();
      expect(ui.getByTestId("workbench-sim-step")).toBeTruthy();
      expect(ui.getByTestId("science-run-trial")).toBeTruthy();
      expect(ui.getByTestId("science-reset-trials")).toBeTruthy();
      expect(JSON.stringify(ui.toJSON())).not.toContain("NaN");
    },
  );

  it.each(SCIENCE_MODEL_IDS)(
    "%s runs one trial on demand with reduced motion and resets it",
    (modelId) => {
      const exemplar = P5_SCIENCE_SCENES.find(
        (scene) => scene.scienceActivity?.kind === "scilab",
      )!;
      const base = exemplar.scienceActivity;
      if (base?.kind !== "scilab") throw new Error("Missing Scilab exemplar");
      const model = getScienceModel(modelId);
      const scene = {
        ...exemplar,
        scienceActivity: {
          ...base,
          model: modelId,
          outputKey: model.outputs[0]!.key,
          target: { value: 1, unit: model.outputs[0]!.unit },
        },
      } as SceneSpec;
      const inputValues = Object.fromEntries(
        model.inputs.map((input) => [
          input.key,
          base.inputs?.find((item) => item.key === input.key)?.initial ??
            input.initial,
        ]),
      );
      const expectedOutput = model.step(
        {
          step: 0,
          inputs: inputValues,
          outputs: model.evaluate(inputValues),
        },
        inputValues,
      ).outputs[model.outputs[0]!.key];
      const ui = renderScience(scene, true);
      expect(ui.getByTestId("scilab-chart-series").props["data-values"]).toBe(
        String(expectedOutput),
      );
      expect(ui.getByTestId("scilab-axis-x")).toBeTruthy();
      fireEvent.press(ui.getByTestId("science-run-trial"));
      expect(ui.getByTestId("scilab-chart-series").props["data-values"]).toBe(
        String(expectedOutput),
      );
      expect(
        ui.getByTestId("scilab-chart-series").props.accessibilityLabel,
      ).toContain(model.outputs[0]!.unit);
      expect(
        ui.getByTestId("scilab-axis-x").props.children.props.children,
      ).toBe(t("trial"));
      expect(
        ui.getByTestId("scilab-axis-y").props.children.props.children,
      ).toContain(model.outputs[0]!.unit);
      expect(ui.getByTestId("scilab-axis-min")).toBeTruthy();
      expect(ui.getByTestId("scilab-axis-max")).toBeTruthy();
      expect(JSON.stringify(ui.toJSON())).toContain(`${t("trial")} 1`);
      expect(JSON.stringify(ui.toJSON())).not.toContain(`${t("trial")} 2`);
      expect(JSON.stringify(ui.toJSON())).not.toContain("NaN");
      fireEvent.press(ui.getByTestId("science-reset-trials"));
      expect(JSON.stringify(ui.toJSON())).not.toContain(`${t("trial")} 1`);
    },
  );

  it("switches native Scilab models through learner actions", () => {
    const scene = P5_SCIENCE_SCENES.find(
      (item) => item.scienceActivity?.kind === "scilab",
    )!;
    const ui = renderScience(scene);
    fireEvent.press(ui.getByTestId("scilab-model-ideal-gas"));
    expect(ui.getByTestId("scilab-family-visual-ideal-gas")).toBeTruthy();
    fireEvent.press(ui.getByTestId("scilab-model-wave"));
    expect(ui.getByTestId("scilab-family-visual-wave")).toBeTruthy();
  });

  it("exposes a 2D periodic table with directional navigation and trend controls", () => {
    const scene = P5_SCIENCE_SCENES.find(
      (item) => item.scienceActivity?.kind === "periodic",
    )!;
    const ui = renderScience(scene);
    const cell = ui.getByTestId("element-1");
    expect(cell.props.accessibilityActions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "left" }),
        expect.objectContaining({ name: "right" }),
        expect.objectContaining({ name: "up" }),
        expect.objectContaining({ name: "down" }),
        expect.objectContaining({ name: "home" }),
        expect.objectContaining({ name: "end" }),
      ]),
    );
    fireEvent.press(ui.getByTestId("periodic-trend-electronegativity"));
    expect(ui.getByTestId("science-description").props.children).toContain(
      t("trends.electronegativity"),
    );
  });

  it("keeps Scilab free of React Native Animated usage", () => {
    const source = require("node:fs").readFileSync(
      require.resolve(
        "../../../components/stage/band/science/ScilabActivityNative",
      ),
      "utf8",
    ) as string;
    expect(source).not.toMatch(/\bAnimated\b/);
  });

  it("renders engine-computed unit cancellation across conversion factors", () => {
    const scene = P5_SCIENCE_SCENES.find(
      (item) => item.scienceActivity?.kind === "stoich",
    )!;
    const ui = renderScience(scene);
    expect(JSON.stringify(ui.toJSON())).toContain(
      t("unitCancellation", { units: t("noneYet") }),
    );
    fireEvent.press(ui.getByTestId("factor-0"));
    fireEvent.press(ui.getByTestId("factor-1"));
    expect(JSON.stringify(ui.toJSON())).toContain("line-through");
    expect(JSON.stringify(ui.toJSON())).toContain(
      t("unitCancellation", { units: "mol" }),
    );
  });

  it("renders a structurally complete dihybrid Punnett grid", () => {
    const scene = P5_SCIENCE_SCENES.find(
      (item) =>
        item.scienceActivity?.kind === "genetics" &&
        item.scienceActivity.mode === "punnett" &&
        item.scienceActivity.parents[0].length > 2,
    )!;
    const ui = renderScience(scene);
    expect(ui.getByTestId("punnett-grid-corner")).toBeTruthy();
    expect(ui.getAllByTestId(/^punnett-column-header-/)).toHaveLength(4);
    expect(ui.getAllByTestId(/^punnett-row-header-/)).toHaveLength(4);
    expect(ui.getAllByTestId(/^punnett-grid-row-/)).toHaveLength(4);
    expect(ui.getAllByTestId(/^punnett-cell-/)).toHaveLength(16);
    expect(ui.getByTestId("punnett-cell-0").props.style).toEqual(
      expect.objectContaining({ minHeight: 44, minWidth: 44 }),
    );
    expect(JSON.stringify(ui.toJSON())).toContain(
      t("punnettScrollHorizontally"),
    );
    const activity = scene.scienceActivity;
    if (activity?.kind !== "genetics" || activity.mode !== "punnett") {
      throw new Error("Expected a Punnett scene");
    }
    const description = ui.getByTestId("science-description").props.children;
    expect(description).toContain(
      `${activity.traits[0]?.dominantLabel} · ${activity.traits[1]?.dominantLabel}: 0`,
    );
    expect(description).not.toContain("bothDominant");
  });

  it("uses Roman generation notation throughout pedigree visuals and descriptions", () => {
    const scene = P5_SCIENCE_SCENES.find(
      (item) =>
        item.scienceActivity?.kind === "genetics" &&
        item.scienceActivity.mode === "pedigree",
    )!;
    const ui = renderScience(scene);
    const output = JSON.stringify(ui.toJSON());
    expect(output).toContain("I-1");
    expect(output).toContain("II-1");
    expect(output).not.toMatch(/\\bi\\d+\\b/i);
    expect(ui.getByTestId("pedigree-diagram")).toBeTruthy();
    expect(ui.getByTestId("pedigree-individuals")).toBeTruthy();
  });

  it("shows stoichiometry factor quantities and the actual starting quantity", () => {
    const scene = P5_SCIENCE_SCENES.find(
      (item) => item.scienceActivity?.kind === "stoich",
    )!;
    const ui = renderScience(scene);
    const output = JSON.stringify(ui.toJSON());
    expect(output).toMatch(/0\.5.*mol.*NaCl.*2.*L/s);
    expect(output).toMatch(/58\.44.*g.*NaCl.*1.*mol.*NaCl/s);
    expect(ui.getByTestId("science-description").props.children).toContain(
      "0.5 mol",
    );
    expect(ui.getByTestId("science-description").props.children).not.toContain(
      "0 mol/L",
    );
    expect(output).toContain(t("finalUnit"));
  });

  it("converts 250 mL to the canonical 0.25 L answer", async () => {
    const source = P5_SCIENCE_SCENES.find(
      (item) => item.scienceActivity?.kind === "stoich",
    )!;
    const activity = source.scienceActivity;
    if (activity?.kind !== "stoich")
      throw new Error("Missing stoichiometry scene");
    const scene = {
      ...source,
      scienceActivity: { ...activity, targetUnit: "L" },
      answer: { kind: "range", target: 0.25, tolerance: 0.001 },
    } as SceneSpec;
    const ui = renderScience(scene);
    fireEvent.changeText(ui.getByTestId("workbench-number-input"), "250");
    fireEvent.press(ui.getByTestId("quantity-unit-mL"));
    fireEvent.press(ui.getByTestId("science-check"));
    await waitFor(() => expect(ui.onAnswer).toHaveBeenCalledTimes(1));
    const response = ui.onAnswer.mock.calls[0]![0].sceneResponse;
    expect(response).toEqual({ value: 0.25 });
    expect(evaluateSceneAnswer(scene, response)).toBe("correct");
  });

  it.each(
    Object.entries(wrongScenes).flatMap(([kind, sceneId]) =>
      ["SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"].map(
        (level) => [kind, sceneId, level] as const,
      ),
    ),
  )("%s supports the %s functioning variant %s", (_kind, sceneId, level) => {
    const scene = P5_SCIENCE_SCENES.find((item) => item.sceneId === sceneId)!;
    const ui = renderScience(scene, false, level);
    expect(
      ui.getByTestId(`science-variant-${level.toLowerCase()}`),
    ).toBeTruthy();
    if (level === "SUPPORTED") {
      expect(
        ui.getAllByTestId("science-worked-example").length,
      ).toBeGreaterThan(0);
      const enabled = new Set(
        ui
          .getByTestId("science-variant-supported")
          .findAll(
            (button) =>
              button.props.accessibilityRole === "button" &&
              button.props.testID &&
              button.props.testID !== "science-supported-next",
          )
          .filter(
            (button) => button.props.accessibilityState?.disabled !== true,
          )
          .map((button) => button.props.testID),
      );
      expect(enabled.size).toBe(1);
    } else if (level === "NON_VERBAL") {
      fireEvent.press(ui.getByTestId("science-scan-next"));
      expect(
        ui
          .getAllByRole("button")
          .some((button) => button.props.accessibilityState?.selected === true),
      ).toBe(true);
      fireEvent.press(ui.getByTestId("science-scan-select"));
    } else if (level === "PRE_SYMBOLIC") {
      expect(ui.getByText(t("preSymbolicFallback"))).toBeTruthy();
      expect(ui.queryByTestId("science-check")).toBeNull();
    } else {
      expect(ui.getAllByRole("button").length).toBeGreaterThan(0);
    }
  });
});
