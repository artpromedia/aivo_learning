// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  evaluateSceneAnswer,
  P5_SCIENCE_SCENES,
  type SceneResponse,
} from "@aivo/content-pack";
import {
  correctSceneResponse,
  ELEMENTS,
  getScienceModel,
  SCIENCE_MODEL_IDS,
  type SceneSpec,
  type TutorShellIdentity,
} from "@aivo/lesson-shell";
import { ScienceActivity } from "../index";

vi.mock("next-intl", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const messages = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "messages", "en.json"), "utf8"),
  );
  return {
    useLocale: () => "en",
    useMessages: () => messages,
    NextIntlClientProvider: ({ children }: { children: React.ReactNode }) =>
      children,
    useTranslations:
      (namespace: string) =>
      (key: string, values?: Record<string, string | number>) => {
        let node: unknown = messages;
        for (const part of `${namespace}.${key}`.split(".")) {
          node =
            node && typeof node === "object"
              ? (node as Record<string, unknown>)[part]
              : undefined;
        }
        if (typeof node !== "string") return key;
        return node.replace(/\{(\w+)\}/g, (_match, name: string) =>
          String(values?.[name] ?? `{${name}}`),
        );
      },
  };
});

const tutor: TutorShellIdentity = {
  slug: "spark",
  name: "Spark",
  emoji: "✨",
  subject: "Science",
  color: "var(--color-action-primary)",
  tint: "var(--color-action-primary)",
  border: "var(--color-border-default)",
  promise: "Explore together",
  shell: "default",
};
const messages = JSON.parse(
  require("node:fs").readFileSync(
    require("node:path").join(process.cwd(), "messages", "en.json"),
    "utf8",
  ),
);
const translate = (namespace: string, key: string) => {
  let value: unknown = messages;
  for (const part of `${namespace}.${key}`.split(".")) {
    value = (value as Record<string, unknown>)[part];
  }
  return String(value);
};
const t = (key: string, values: Record<string, string | number> = {}) => {
  let value: unknown = messages.learningPatterns.science;
  for (const part of key.split("."))
    value = (value as Record<string, unknown>)[part];
  return String(value).replace(/\{(\w+)\}/g, (_m, name: string) =>
    String(values[name] ?? `{${name}}`),
  );
};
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
const FUNCTIONING_LEVELS = [
  "SUPPORTED",
  "LOW_VERBAL",
  "NON_VERBAL",
  "PRE_SYMBOLIC",
] as const;
const tutorSound = { cue: vi.fn(), count: vi.fn(), note: vi.fn() };
let container: HTMLDivElement;
let root: Root;
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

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
type Driver = (scene: SceneSpec, target: SceneResponse) => Promise<void>;
const clickText = (label: string) => {
  const item = Array.from(container.querySelectorAll("button")).find(
    (button) => button.textContent?.trim() === label,
  );
  if (!item) throw new Error(`Missing button "${label}"`);
  act(() => item.click());
};
const groupFor = (label: string) => {
  const item = Array.from(container.querySelectorAll('[role="group"]')).find(
    (group) => group.getAttribute("aria-label") === label,
  );
  if (!item) throw new Error(`Missing stepper "${label}"`);
  return item;
};
const setStepper = async (label: string, target: number) => {
  const group = groupFor(label);
  const output = group.querySelector("output");
  if (!output) throw new Error(`Missing value for stepper "${label}"`);
  for (
    let attempts = 0;
    Number(output.textContent) !== target && attempts < 2000;
    attempts++
  ) {
    const direction = Number(output.textContent) < target ? "next" : "previous";
    const button = group.querySelector<HTMLButtonElement>(
      `button[aria-label="${translate("learner.lesson.stage.kit", direction)}"]`,
    );
    if (!button || button.disabled) {
      throw new Error(`Cannot reach ${target} with "${label}"`);
    }
    act(() => button.click());
  }
  if (Number(output.textContent) !== target)
    throw new Error(`Stepper "${label}" did not reach ${target}`);
};
const setInput = (label: string, value: number) => {
  const input = Array.from(
    container.querySelectorAll<HTMLInputElement>("input"),
  ).find((item) => item.getAttribute("aria-label") === label);
  if (!input) throw new Error(`Missing input "${label}"`);
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set;
    setter?.call(input, String(value));
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
};
const setQuantity = (value: number) => setInput(t("quantity"), value);
const modelInputLabel = (scene: SceneSpec, key: string) => {
  const activity = scene.scienceActivity;
  if (activity?.kind !== "scilab") throw new Error("Expected Scilab scene");
  const input = getScienceModel(activity.model).inputs.find(
    (item) => item.key === key,
  );
  if (!input) throw new Error(`Missing model input ${key}`);
  return `${t(`models.${activity.model}.inputs.${key}`)} (${input.unit})`;
};

export const drivers: Record<DriverId, Driver> = {
  "scilab-values": async (scene, target) => {
    if (scene.scienceActivity?.kind !== "scilab" || !target.values)
      throw new Error("Invalid Scilab target");
    const model = getScienceModel(scene.scienceActivity.model);
    for (const [key, value] of Object.entries(target.values)) {
      if (key === "answer") {
        setQuantity(value);
        continue;
      }
      const input = model.inputs.find((item) => item.key === key)!;
      if (input.initial !== value)
        await setStepper(modelInputLabel(scene, key), value);
    }
    if (
      scene.scienceActivity.inputs?.some(
        (input) => input.locked && target.values?.[input.key] !== input.initial,
      )
    ) {
      throw new Error("Locked model input is not target-reachable");
    }
  },
  "scilab-range": async (_scene, target) => setQuantity(Number(target.value)),
  atom: async (_scene, target) => {
    for (const key of ["p", "n", "e"] as const) {
      await setStepper(t(`particle.${key}`), Number(target.values?.[key]));
    }
  },
  periodic: async (_scene, target) => {
    const item = container.querySelector<HTMLButtonElement>(
      `[data-element="${target.value}"]`,
    );
    if (!item) throw new Error(`Missing element ${target.value}`);
    act(() => item.click());
  },
  bonding: async (_scene, target) => {
    await setStepper(t("bonds"), Number(target.values?.bonding));
    await setStepper(t("lonePairs"), Number(target.values?.lone));
  },
  "balance-eq": async (scene, target) => {
    if (scene.scienceActivity?.kind !== "balance-eq" || !target.values)
      throw new Error("Invalid equation target");
    const formulas = [
      ...scene.scienceActivity.reactants,
      ...scene.scienceActivity.products,
    ];
    for (const [index, formula] of formulas.entries()) {
      await setStepper(
        t("coefficient", { formula }),
        Number(target.values[`c${index}`]),
      );
    }
  },
  stoich: async (scene, target) => {
    if (scene.scienceActivity?.kind !== "stoich")
      throw new Error("Invalid stoichiometry scene");
    const correctFactor = scene.scienceActivity.factors.findIndex(
      (factor) => !factor.distractor,
    );
    const factorButton = Array.from(container.querySelectorAll("button")).find(
      (button) =>
        button.textContent?.includes(
          scene.scienceActivity!.kind === "stoich"
            ? (scene.scienceActivity.factors[correctFactor]!.numerator
                .formula ??
                scene.scienceActivity.factors[correctFactor]!.numerator.unit)
            : "",
        ),
    );
    if (!factorButton) throw new Error("Missing conversion factor");
    act(() => factorButton.click());
    setInput(t("finalQuantity"), Number(target.values?.quantity ?? 0) * 1000);
    const select = container.querySelector<HTMLSelectElement>(
      `select[aria-label="${scene.scienceActivity.targetUnit} ${t("finalQuantity")}"]`,
    );
    if (select)
      act(() => {
        select.value = "mmol/L";
        select.dispatchEvent(new Event("change", { bubbles: true }));
      });
  },
  punnett: async (_scene, target) => {
    const count = Object.values(target.values ?? {}).reduce(
      (total, value) => total + Number(value),
      0,
    );
    for (let index = 0; index < count; index++) {
      act(() =>
        container
          .querySelector<HTMLButtonElement>(
            `[data-testid="punnett-cell-${index}"]`,
          )!
          .click(),
      );
    }
  },
  pedigree: async (_scene, target) => clickText(String(target.value)),
  codon: async (scene, target) => {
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
    const bases = scene.scienceActivity.template
      .split("")
      .map((base) => complement[base]!);
    for (const [index, base] of bases.entries()) {
      act(() =>
        container
          .querySelector<HTMLButtonElement>(
            `[data-testid="mrna-${index}-${base}"]`,
          )!
          .click(),
      );
    }
    for (const [key, index] of Object.entries(target.values ?? {})) {
      const codonIndex = Number(key.replace("aa", ""));
      act(() =>
        container
          .querySelector<HTMLButtonElement>(
            `[data-testid="amino-${codonIndex}-${aminoAcids[Number(index)]}"]`,
          )!
          .click(),
      );
    }
  },
  vectors: async (_scene, target) => {
    clickText(t("addForce"));
    await setStepper(t("netForceX"), Number(target.values?.netX));
    await setStepper(t("netForceY"), Number(target.values?.netY));
  },
  datasets: async (_scene, target) => {
    const evidence = container.querySelector(
      `[role="group"][aria-label="${t("evidence")}"]`,
    );
    const claim = container.querySelector(
      `[role="group"][aria-label="${t("claim")}"]`,
    );
    const evidenceButton =
      evidence?.querySelectorAll("button")[Number(target.values?.evidence)];
    const claimButton =
      claim?.querySelectorAll("button")[Number(target.values?.claim)];
    if (!evidenceButton || !claimButton)
      throw new Error("Missing dataset evidence/claim option");
    act(() => evidenceButton.click());
    act(() => claimButton.click());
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
  if (kind === "stoich") {
    return { values: { quantity: 0 } };
  }
  if (kind === "scilab-range") {
    return { value: Number(target.value) + 1 };
  }
  const values = { ...(target.values ?? {}) };
  switch (kind) {
    case "scilab-values":
      {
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
      }
      break;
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
  if (kind === "periodic" || kind === "pedigree") {
    return { value: kind === "periodic" ? 3 : "autosomal dominant" };
  }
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
const submitButton = () => {
  const button = Array.from(container.querySelectorAll("button")).find(
    (item) => item.textContent?.trim() === t("check"),
  );
  if (!button) throw new Error("Missing check button");
  return button;
};
const renderScene = (
  scene: SceneSpec,
  onSubmit: (answer: { sceneResponse: SceneResponse }) => Promise<unknown>,
  prefersReducedMotion = false,
  presentationLevel:
    | "STANDARD"
    | "SUPPORTED"
    | "LOW_VERBAL"
    | "NON_VERBAL"
    | "PRE_SYMBOLIC" = "STANDARD",
) => {
  act(() =>
    root.render(
      <ScienceActivity
        scene={scene}
        tutor={tutor}
        awaitingNext={false}
        sound={tutorSound}
        onSubmit={onSubmit as never}
        prefersReducedMotion={prefersReducedMotion}
        presentationLevel={presentationLevel}
      />,
    ),
  );
};
const submittedResponse = (submit: ReturnType<typeof vi.fn>) =>
  submit.mock.calls[0]?.[0].sceneResponse as SceneResponse | undefined;

function performSingleDescriptionAction(kind: DriverId, scene: SceneSpec) {
  const click = (selector: string) => {
    const button = container.querySelector<HTMLButtonElement>(selector);
    if (!button) throw new Error(`Missing one-action control: ${selector}`);
    act(() => button.click());
  };
  const firstStepperIncrement = () =>
    click(`[aria-label="${translate("learner.lesson.stage.kit", "next")}"]`);
  switch (kind) {
    case "scilab-values":
    case "scilab-range":
      clickText(translate("learner.lesson.stage.kit", "step"));
      return "";
    case "atom":
      firstStepperIncrement();
      return "";
    case "periodic":
      click('[data-element="2"]');
      return String(ELEMENTS[1]!.atomicRadiusPm);
    case "bonding":
      firstStepperIncrement();
      return "5";
    case "balance-eq":
      firstStepperIncrement();
      return "2";
    case "stoich":
      click('[data-testid="factor-0"]');
      return "1";
    case "punnett":
      click('[data-testid="punnett-cell-0"]');
      return "1";
    case "pedigree": {
      const activity = scene.scienceActivity;
      if (activity?.kind !== "genetics" || activity.mode !== "pedigree") {
        throw new Error("Invalid pedigree description scene");
      }
      click(
        `[role="group"][aria-label="${t("pedigreeOptions")}"] button:nth-child(2)`,
      );
      return activity.options[1] ?? "";
    }
    case "codon": {
      const activity = scene.scienceActivity;
      if (activity?.kind !== "genetics" || activity.mode !== "codon") {
        throw new Error("Invalid codon description scene");
      }
      const base = ({ A: "U", T: "A", C: "G", G: "C" } as const)[
        activity.template[0] as "A" | "T" | "C" | "G"
      ];
      click(`[data-testid="mrna-0-${base}"]`);
      return base;
    }
    case "vectors":
      clickText(t("addForce"));
      return "10 N";
    case "datasets":
      click(
        `[role="group"][aria-label="${t("evidence")}"] button:nth-child(2)`,
      );
      return `${t("observation")} 2`;
  }
}

describe("science exemplar UI scoring", () => {
  it.each(P5_SCIENCE_SCENES.map((scene) => [scene.sceneId, scene] as const))(
    "%s reaches the canonical answer through the UI",
    async (_id, scene) => {
      const target = correctSceneResponse(scene);
      const submit = vi.fn(
        async ({ sceneResponse }: { sceneResponse: SceneResponse }) => ({
          result: evaluateSceneAnswer(scene, sceneResponse),
          feedback: "Scored",
        }),
      );
      renderScene(scene, submit);
      await drivers[driverFor(scene)](scene, target);
      const button = submitButton();
      await act(async () => {
        button.click();
        await Promise.resolve();
        await Promise.resolve();
      });
      const response = submittedResponse(submit);
      expect(response).toEqual(target);
      expect(evaluateSceneAnswer(scene, response!)).toBe("correct");
    },
  );

  it.each(Object.entries(wrongScenes) as [DriverId, string][])(
    "%s keeps a wrong learner attempt visible",
    async (kind, sceneId) => {
      const scene = P5_SCIENCE_SCENES.find((item) => item.sceneId === sceneId)!;
      const target = wrongTargetFor(kind, correctSceneResponse(scene), scene);
      const submit = vi.fn(
        async ({ sceneResponse }: { sceneResponse: SceneResponse }) => ({
          result: evaluateSceneAnswer(scene, sceneResponse),
          feedback: "Try again",
        }),
      );
      renderScene(scene, submit);
      await drivers[kind](scene, target);
      await act(async () => {
        submitButton().click();
        await Promise.resolve();
        await Promise.resolve();
      });
      const response = submittedResponse(submit);
      expect(evaluateSceneAnswer(scene, response!)).toBe("incorrect");
      if (kind === "scilab-range" || kind === "stoich") {
        const label =
          kind === "scilab-range" ? t("quantity") : t("finalQuantity");
        const input = Array.from(
          container.querySelectorAll<HTMLInputElement>("input"),
        ).find((item) => item.getAttribute("aria-label") === label);
        expect(input?.value).toBe(
          String(
            kind === "stoich"
              ? Number(target.values?.quantity ?? 0) * 1000
              : target.value,
          ),
        );
      } else if (kind === "codon") {
        expect(
          container
            .querySelector('[data-testid="amino-0-Alanine"]')
            ?.getAttribute("aria-pressed"),
        ).toBe("true");
      } else {
        expect(container.textContent).toContain(
          String(Object.values(target.values ?? {})[0] ?? target.value),
        );
      }
    },
  );

  it.each(Object.entries(wrongScenes) as [DriverId, string][])(
    "%s updates the polite description with learner work",
    async (kind, sceneId) => {
      const scene = P5_SCIENCE_SCENES.find((item) => item.sceneId === sceneId)!;
      renderScene(
        scene,
        vi.fn(async () => ({ result: "incorrect", feedback: "Try again" })),
      );
      const liveRegion = container.querySelector<HTMLElement>(
        '[data-testid="science-description"]',
      );
      expect(liveRegion).not.toBeNull();
      const before = liveRegion?.textContent;
      const needle = performSingleDescriptionAction(kind, scene);
      const after = liveRegion?.textContent ?? "";
      expect(after).not.toBe(before);
      if (needle) expect(after).toContain(needle);
      const beforeNumbers = new Set(before?.match(/\d+(?:\.\d+)?/g) ?? []);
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
          target: { output: "1", unit: model.outputs[0]!.unit },
        },
      } as SceneSpec;
      renderScene(scene, async () => ({ result: "correct" }));
      const visual = container.querySelector(
        `[data-testid="scilab-family-visual-${modelId}"]`,
      );
      expect(visual?.querySelector("svg")).not.toBeNull();
      expect(container.textContent).not.toContain("NaN");
      if (modelId === "titration") {
        expect(container.textContent).toContain("pH");
        expect(container.textContent).not.toContain("outputs.pH");
      }
      for (const label of [
        translate("learner.lesson.stage.kit", "step"),
        t("runTrial"),
        translate("learner.lesson.stage.kit", "reset"),
      ]) {
        expect(
          Array.from(container.querySelectorAll("button")).some(
            (item) => item.textContent?.trim() === label,
          ),
        ).toBe(true);
      }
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
          target: { output: "1", unit: model.outputs[0]!.unit },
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
      renderScene(scene, async () => ({ result: "correct" }), true);
      const chart = container.querySelector(
        '[data-testid="scilab-chart-series"]',
      );
      expect(
        container.querySelector('[data-testid="scilab-chart-title"]')
          ?.textContent,
      ).toContain(model.outputs[0]!.unit);
      expect(
        chart?.getAttribute("data-values"),
      ).toBe(String(expectedOutput));
      expect(
        chart?.querySelectorAll('[data-testid^="scilab-axis-tick-"]'),
      ).toHaveLength(4);
      expect(
        chart?.querySelector('[data-testid="scilab-axis-tick-x-start"]')
          ?.getAttribute("stroke"),
      ).toBe("var(--border-default)");
      expect(chart?.querySelector("polyline")?.getAttribute("stroke")).toBe(
        "var(--aivo-primary)",
      );
      expect(
        container.querySelector('[data-testid="scilab-axis-x"]'),
      ).not.toBeNull();
      const run = Array.from(container.querySelectorAll("button")).find(
        (item) => item.textContent?.trim() === t("runTrial"),
      );
      expect(run).toBeTruthy();
      act(() => run?.click());
      expect(
        container
          .querySelector('[data-testid="scilab-chart-series"]')
          ?.getAttribute("data-values"),
      ).toBe(String(expectedOutput));
      expect(
        container
          .querySelector('[data-testid="scilab-chart-series"]')
          ?.getAttribute("aria-label"),
      ).toContain(model.outputs[0]!.unit);
      expect(
        container.querySelector('[data-testid="scilab-axis-x"]')?.textContent,
      ).toBe(t("trial"));
      expect(
        container.querySelector('[data-testid="scilab-axis-y"]')?.textContent,
      ).toContain(model.outputs[0]!.unit);
      expect(
        container.querySelector('[data-testid="scilab-axis-min"]'),
      ).not.toBeNull();
      expect(
        container.querySelector('[data-testid="scilab-axis-max"]'),
      ).not.toBeNull();
      expect(t("outputs.spreadingRate")).toBe("Spreading rate");
      expect(container.textContent).toContain(`${t("trial")} 1`);
      expect(container.textContent).not.toContain(`${t("trial")} 2`);
      expect(container.textContent).not.toContain("NaN");
      expect(container.querySelector('[class*="animate-"]')).toBeNull();
      expect(container.querySelector('[class*="transition-"]')).toBeNull();
      const reset = Array.from(container.querySelectorAll("button")).find(
        (item) =>
          item.textContent?.trim() ===
          translate("learner.lesson.stage.kit", "reset"),
      );
      act(() => reset?.click());
      expect(container.textContent).not.toContain(`${t("trial")} 1`);
    },
  );

  it("renders engine-computed unit cancellation across conversion factors", () => {
    const scene = P5_SCIENCE_SCENES.find(
      (item) => item.scienceActivity?.kind === "stoich",
    )!;
    renderScene(scene, async () => ({ result: "correct" }));
    expect(container.textContent).toContain(
      t("unitCancellation", { units: t("noneYet") }),
    );
    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-testid="factor-0"]')
        ?.click();
      container
        .querySelector<HTMLButtonElement>('[data-testid="factor-1"]')
        ?.click();
    });
    expect(
      Array.from(container.querySelectorAll("s")).some(
        (item) => item.textContent === "mol",
      ),
    ).toBe(true);
    expect(container.textContent).toContain(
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
    renderScene(scene, async () => ({ result: "correct" }));
    const grid = container.querySelector('[role="grid"]');
    expect(grid?.getAttribute("aria-rowcount")).toBe("5");
    expect(grid?.getAttribute("aria-colcount")).toBe("5");
    expect(grid?.querySelectorAll('[role="row"]')).toHaveLength(5);
    expect(grid?.querySelectorAll('[role="columnheader"]')).toHaveLength(5);
    expect(grid?.querySelectorAll('[role="rowheader"]')).toHaveLength(4);
    expect(grid?.querySelectorAll('[role="gridcell"]')).toHaveLength(16);
    expect(
      grid?.querySelector('[role="gridcell"]')?.getAttribute("class"),
    ).toContain("min-w-11");
    expect(
      container.querySelector('[role="region"][tabindex="0"]'),
    ).not.toBeNull();
    const activity = scene.scienceActivity;
    if (activity?.kind !== "genetics" || activity.mode !== "punnett") {
      throw new Error("Expected a Punnett scene");
    }
    const description = container.querySelector(
      '[data-testid="science-description"]',
    )?.textContent;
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
    renderScene(scene, async () => ({ result: "correct" }));
    const diagram = container.querySelector('[data-testid="pedigree-diagram"]');
    const description = container.querySelector(
      '[data-testid="science-description"]',
    );
    expect(diagram?.textContent).toContain("I-1");
    expect(diagram?.textContent).toContain("II-1");
    expect(description?.textContent).toContain("I-1");
    expect(container.textContent).not.toMatch(/\bi\d+\b/i);
    expect(diagram?.querySelectorAll("line").length).toBeGreaterThan(0);
  });

  it("shows stoichiometry factor quantities and the actual starting quantity", () => {
    const scene = P5_SCIENCE_SCENES.find(
      (item) => item.scienceActivity?.kind === "stoich",
    )!;
    renderScene(scene, async () => ({ result: "correct" }));
    expect(
      container.querySelector('[data-testid="factor-0"]')?.textContent,
    ).toMatch(/0\.5.*mol.*NaCl.*2.*L/);
    expect(
      container.querySelector('[data-testid="factor-1"]')?.textContent,
    ).toMatch(/58\.44.*g.*NaCl.*1.*mol.*NaCl/);
    const description = container.querySelector(
      '[data-testid="science-description"]',
    )?.textContent;
    expect(description).toContain("0.5 mol");
    expect(description).not.toContain("0 mol/L");
    expect(container.textContent).toContain(t("finalUnit"));
  });

  it.each(
    Object.entries(wrongScenes).flatMap(([kind, sceneId]) =>
      FUNCTIONING_LEVELS.map((level) => [kind, sceneId, level] as const),
    ),
  )("%s supports the %s functioning variant %s", (_kind, sceneId, level) => {
    const scene = P5_SCIENCE_SCENES.find((item) => item.sceneId === sceneId)!;
    renderScene(
      scene,
      async () => ({ result: "incorrect", feedback: "Try again" }),
      false,
      level,
    );
    expect(
      container.firstElementChild?.getAttribute("data-presentation-level"),
    ).toBe(level);
    if (level === "SUPPORTED") {
      expect(
        container.querySelector('[data-testid="science-worked-example"]'),
      ).not.toBeNull();
      const enabled = Array.from(
        container.querySelectorAll(
          "button:not([data-science-variant-control]), input, select, textarea",
        ),
      ).filter(
        (control) =>
          !("disabled" in control) ||
          !(control as HTMLButtonElement | HTMLInputElement | HTMLSelectElement)
            .disabled,
      );
      expect(enabled).toHaveLength(1);
    } else if (level === "NON_VERBAL") {
      const scan = container.querySelector<HTMLButtonElement>(
        '[data-testid="science-scan-next"]',
      );
      const select = container.querySelector<HTMLButtonElement>(
        '[data-testid="science-scan-select"]',
      );
      expect(scan).not.toBeNull();
      act(() => scan?.click());
      expect(
        container
          .querySelector("[data-science-activity]")
          ?.getAttribute("data-science-scan-index"),
      ).toBe("0");
      expect(
        container.querySelector('[data-science-scan-highlighted="true"]'),
      ).not.toBeNull();
      act(() => select?.click());
    } else if (level === "PRE_SYMBOLIC") {
      expect(container.textContent).toContain(t("preSymbolicFallback"));
      expect(
        container.querySelector('[data-testid="science-check"]'),
      ).toBeNull();
    } else {
      expect(container.querySelectorAll("button").length).toBeGreaterThan(0);
    }
  });
});
