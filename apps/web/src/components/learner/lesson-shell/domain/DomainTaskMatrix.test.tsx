// @vitest-environment jsdom
import * as React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/render-with-intl";
import { DomainTaskPanel } from "./index";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { DOMAIN_TASK_SCHEMAS, domainSurfaceVariant } from "@aivo/lesson-shell";
import type { ClientStep, DomainRegister } from "@aivo/lesson-shell";

const routerPush = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: routerPush }) }));

type Assert<T extends true> = T;
type AgeBandToDomainRegister = Assert<AgeBand extends DomainRegister ? true : false>;
type DomainRegisterToAgeBand = Assert<DomainRegister extends AgeBand ? true : false>;
const registerTypeParity: [AgeBandToDomainRegister, DomainRegisterToAgeBand] = [true, true];

const registers = ["prek2", "g35", "g68", "g912"] as const;
const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;
const modes = {
  STANDARD: "standard",
  SUPPORTED: "supported",
  LOW_VERBAL: "low_verbal",
  NON_VERBAL: "non_verbal",
  PRE_SYMBOLIC: "pre_symbolic",
} as const;

const surfaces = [
  { schema: "SAGE-DEC@v1", root: "sage-dec", payload: { target: "cat", words: ["cat", "dog"] }, keys: ["answers", "construct"] },
  { schema: "SAGE-FLU@v1", root: "sage-flu", payload: { passage: "A short sentence." }, keys: ["answers", "construct"] },
  { schema: "SAGE-COMP@v1", root: "sage-comp", payload: { questions: [{ q: "Q1", choices: ["yes", "no"] }, { q: "Q2", choices: ["up", "down"] }] }, keys: ["answers", "construct"] },
  { schema: "SAGE-WRI@v1", root: "sage-wri", payload: { prompt: "Write a sentence." }, keys: ["answers", "construct"] },
  { schema: "ECHO-COMM@v1", root: "echo-comm", payload: { prompt: "Ask", aacBoard: ["want", "break"] }, keys: ["message"] },
  { schema: "PIXEL-CODE@v1", root: "pixel-code", payload: { program: "print(1)", goal: "Run it" }, keys: ["program"] },
  { schema: "MUSE-PROC@v1", root: "muse-proc", payload: { prompt: "Make something" }, keys: ["reflection", "work"] },
  { schema: "SPARK-POE@v1", root: "spark-poe", payload: { observationRows: [{ trial: 1 }] }, keys: ["explanation", "observations", "prediction"] },
  { schema: "CHR-SEQ@v1", root: "chrono-seq", payload: { events: ["B", "A"] }, keys: ["order"] },
  { schema: "CHR-SRC@v1", root: "chrono-src", payload: { sources: [{ id: "a", title: "Source A" }] }, keys: ["comparison", "sourceIds"] },
  { schema: "ATL-MAP@v1", root: "atlas-map", payload: { routeNodes: [{ id: "a", label: "A" }] }, keys: ["route"] },
  { schema: "CAD-BEAT@v1", root: "cadence-beat", payload: { beats: 1 }, keys: ["latencyMs", "tapOffsetsMs"] },
  { schema: "CAD-NOTE@v1", root: "cadence-note", payload: { notes: ["C", "E"], stimulus: { url: "https://example.test/note.mp3" } }, keys: ["noteId"] },
  { schema: "VIG-HLTH@v1", root: "vigor-health", payload: { topic: "Rest", choices: ["early", "late"] }, keys: ["choice", "note", "participation"] },
  { schema: "FRG-OUT@v1", root: "forge", payload: { sections: ["intro"] }, keys: ["build", "revise", "testNote"] },
  { schema: "FRG-PROC@v1", root: "forge", payload: { steps: ["first"] }, keys: ["build", "revise", "testNote"] },
  { schema: "COMP-SEQ@v1", root: "compass-seq", payload: { steps: ["wake", "eat"] }, keys: ["order"] },
  { schema: "HAR-ID@v1", root: "harmony-feelings", payload: { items: [{ id: "f1", label: "happy" }], multiAnswer: true, shareSkippable: true }, keys: ["ids"] },
  { schema: "LING-L@v1", root: "lingua-surface", payload: { prompt: "Listen", targetUtterance: "hola" }, keys: ["text"] },
  { schema: "LING-R@v1", root: "lingua-surface", payload: { prompt: "Read this" }, keys: ["text"] },
  { schema: "LING-S@v1", root: "lingua-surface", payload: { prompt: "Say hola" }, keys: ["text"] },
  { schema: "LING-W@v1", root: "lingua-surface", payload: { prompt: "Write hola" }, keys: ["text"] },
  { schema: "NOVA-RATIO@v1", root: "nova-ratio", payload: { rows: [{ cells: [null] }] }, keys: ["cells"] },
] as const;

const SUPPORT_FIXTURES = resolve(__dirname, "../../../../../../../docs/learning-experience/task-support/fixtures");
const supportFixture = (name: string) => JSON.parse(readFileSync(resolve(SUPPORT_FIXTURES, name), "utf8")) as ClientStep;

function clientStep(schema: string, payload: unknown): ClientStep {
  return {
    id: "matrix",
    kind: "mcq",
    stage: "practice",
    purpose: "practice",
    prompt: "Prompt",
    choices: null,
    hints: [],
    domainTask: { schema, construct: "construct", scored: true, payload },
  } as unknown as ClientStep;
}

const click = async (element: Element) => act(async () => (element as HTMLElement).click());
const byTestId = (container: HTMLElement, id: string) => container.querySelector(`[data-testid="${id}"]`)!;
const buttonsNamed = (container: HTMLElement, name: string) => [...container.querySelectorAll("button")].filter((button) => (button.getAttribute("aria-label") ?? button.textContent?.trim()) === name);

it.each([
  { register: "prek2" as const, mode: "supported" as const, listenCount: 1 },
  { register: "g35" as const, mode: "low_verbal" as const, listenCount: 0 },
])("keeps CHR-SEQ $register audio and keyboard sequencing without an unsupported typing toggle", async ({ register, mode, listenCount }) => {
  const readAloud = vi.fn();
  const onRespond = vi.fn();
  const view = await renderWithIntl(<DomainTaskPanel step={clientStep("CHR-SEQ@v1", { events: ["B", "A"] })} register={register} presentationMode={mode} onRespond={onRespond} readAloud={readAloud} />);
  expect(buttonsNamed(view.container, "Listen to the prompt")).toHaveLength(listenCount);
  expect(view.container.querySelector('[data-testid="domain-typing-toggle"]')).toBeNull();
  expect(buttonsNamed(view.container, "Show typing response")).toHaveLength(0);
  expect(buttonsNamed(view.container, "Hide typing response")).toHaveLength(0);
  if (listenCount) {
    await click(buttonsNamed(view.container, "Listen to the prompt")[0]);
    expect(readAloud).toHaveBeenCalledWith("Prompt");
  }
  await click(view.container.querySelector("ol button")!);
  await act(async () => view.container.querySelector("li")!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })));
  await click(buttonsNamed(view.container, "Check")[0]);
  expect(onRespond).toHaveBeenCalledWith({ order: ["A", "B"] });
  view.unmount();
});

it.each([
  { schema: "CHR-SEQ@v1", payload: { events: ["B", "A"] }, value: { order: ["A", "B"] } },
  { schema: "ATL-MAP@v1", payload: { routeNodes: [{ id: "b", label: "B" }, { id: "a", label: "A" }], textSteps: ["B", "A"] }, value: { route: ["a", "b"] } },
])("renders one list and Check for $schema and preserves tap-tap response values", async ({ schema, payload, value }) => {
  const onRespond = vi.fn();
  const view = await renderWithIntl(<DomainTaskPanel step={clientStep(schema, payload)} register="prek2" presentationMode="supported" onRespond={onRespond} />);
  if (schema === "ATL-MAP@v1") {
    expect(buttonsNamed(view.container, "Check")[0].disabled).toBe(true);
    await click(byTestId(view.container, "atlas-add-a"));
    await click(byTestId(view.container, "atlas-add-b"));
  } else {
    expect(view.container.querySelectorAll("ol")).toHaveLength(1);
    expect(view.container.querySelectorAll("li")).toHaveLength(2);
    await click(buttonsNamed(view.container, "B, 1")[0]);
    await click(buttonsNamed(view.container, "A, 2")[0]);
  }
  expect(buttonsNamed(view.container, "Check")).toHaveLength(1);
  await click(buttonsNamed(view.container, "Check")[0]);
  expect(onRespond).toHaveBeenCalledTimes(1);
  expect(onRespond).toHaveBeenCalledWith(value);
  view.unmount();
});

it("lets single-switch users add Atlas stops through the available-stop scan controls", async () => {
  const onRespond = vi.fn();
  const view = await renderWithIntl(
    <DomainTaskPanel
      step={clientStep("ATL-MAP@v1", {
        routeNodes: [
          { id: "c", label: "Cedar" },
          { id: "a", label: "Amber" },
          { id: "b", label: "Birch" },
        ],
      })}
      register="g35"
      presentationMode="non_verbal"
      onRespond={onRespond}
    />,
  );

  await click(byTestId(view.container, "atlas-add-scan-next"));
  await click(byTestId(view.container, "atlas-add-scan-select"));
  await click(byTestId(view.container, "atlas-add-scan-next"));
  await click(byTestId(view.container, "atlas-add-scan-select"));

  expect(buttonsNamed(view.container, "Check")[0].disabled).toBe(false);
  await click(buttonsNamed(view.container, "Check")[0]);
  expect(onRespond).toHaveBeenCalledWith({ route: ["b", "a"] });
  view.unmount();
});

it("keeps distinct authored ATL-MAP directions and the text-only fallback", async () => {
  const view = await renderWithIntl(<DomainTaskPanel step={clientStep("ATL-MAP@v1", { routeNodes: [{ id: "a", label: "A" }], textSteps: ["Turn left"] })} onRespond={vi.fn()} />);
  expect(view.container.textContent).toContain("Turn left");
  view.unmount();
  const fallback = await renderWithIntl(<DomainTaskPanel step={clientStep("ATL-MAP@v1", { textSteps: ["Turn left"] })} onRespond={vi.fn()} />);
  expect(fallback.container.textContent).toContain("Turn left");
  fallback.unmount();
});

async function enterValue(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")!.set!;
  await act(async () => {
    setter.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

async function completeSurface(container: HTMLElement, schema: string) {
  const choose = async (id: string) => click(byTestId(container, id));
  if (schema === "ATL-MAP@v1" && byTestId(container, "atlas-add-a")) await choose("atlas-add-a");
  if (schema === "SAGE-DEC@v1") {
    if (container.querySelector('[data-testid="sage-word-0"]')) await choose("sage-word-0");
    else await enterValue(container.querySelector("textarea") as HTMLTextAreaElement, "cat");
  }
  if (schema.startsWith("LING-")) await enterValue(container.querySelector('[data-testid="lingua-answer"]') as HTMLInputElement, "hola");
  if (schema === "NOVA-RATIO@v1") await enterValue(container.querySelector("input") as HTMLInputElement, "1.25");
  if (schema === "ECHO-COMM@v1") await choose("echo-symbol-0");
  if (schema === "CAD-BEAT@v1") await choose("cadence-tap");
  if (schema === "CAD-NOTE@v1") await choose("cadence-note-choice-0");
  if (schema === "COMP-SEQ@v1") {
    await choose("compass-card-0");
    await choose("compass-card-0");
  }
  if (schema === "HAR-ID@v1") await choose("harmony-feeling-0");
  await click([...container.querySelectorAll("button")].at(-1)!);
}

describe("domain presentation matrix", () => {
  it("keeps the local register type structurally identical to AgeBand", () => {
    expect(registerTypeParity).toEqual([true, true]);
  });

  it("returns the requested register and level for every schema combination", () => {
    for (const schema of DOMAIN_TASK_SCHEMAS) {
      for (const register of registers) {
        for (const level of levels) {
          const variant = domainSurfaceVariant(schema, register, level);
          expect(variant.register).toBe(register);
          expect(variant.level).toBe(level);
          expect(variant.audioFirst && register !== "prek2").toBe(false);
        }
      }
    }
  });

  it("never reads LING-R aloud and enables switch supports for non-verbal learners", () => {
    expect(domainSurfaceVariant("LING-R@v1", "prek2", "STANDARD").audioFirst).toBe(false);
    expect(domainSurfaceVariant("HAR-ID@v1", "g35", "NON_VERBAL").singleSwitch).toBe(true);
    expect(domainSurfaceVariant("HAR-ID@v1", "g35", "NON_VERBAL").partnerNote).toBe(true);
  });

  it("keeps implicit safe-unknown presentation SUPPORTED without chunking; explicit support still chunks", () => {
    const implicit = domainSurfaceVariant("FRG-OUT@v1", "g35", "SUPPORTED", { safeUnknown: true });
    const explicit = domainSurfaceVariant("FRG-OUT@v1", "g35", "SUPPORTED");
    expect(implicit.level).toBe("SUPPORTED");
    expect(implicit.chunked).toBe(false);
    expect(implicit).toMatchObject({ ...explicit, chunked: false });
    expect(explicit.chunked).toBe(true);
  });

  it("renders every requested schema for all register and presentation-level combinations", async () => {
    for (const surface of surfaces) {
      const onRespond = vi.fn();
      const view = await renderWithIntl(
        <DomainTaskPanel step={clientStep(surface.schema, surface.payload)} register="prek2" presentationMode="standard" onRespond={onRespond} />,
      );
      for (const register of registers) {
        for (const level of levels) {
          await view.rerender(
            <DomainTaskPanel
              step={clientStep(surface.schema, surface.payload)}
              register={register}
              presentationMode={modes[level]}
              onRespond={onRespond}
            />,
          );
          const root = byTestId(view.container, surface.root);
          expect(root.getAttribute("data-register")).toBe(register);
          expect(root.getAttribute("data-level")).toBe(level);
        }
      }
      expect(view.intlErrors).toEqual([]);
      view.unmount();
    }
  });

  it("preserves the existing response keys for each schema", async () => {
    for (const surface of surfaces) {
      const onRespond = vi.fn();
      const view = await renderWithIntl(
        <DomainTaskPanel step={clientStep(surface.schema, surface.payload)} register="g35" presentationMode="standard" onRespond={onRespond} />,
      );
      await completeSurface(view.container, surface.schema);
      expect(onRespond).toHaveBeenCalledTimes(1);
      expect(Object.keys(onRespond.mock.calls[0][0] as object).sort()).toEqual([...surface.keys].sort());
      view.unmount();
    }
  });

  it("keeps SAGE-DEC prek2 audio-first with word tiles and typing disclosed on demand", async () => {
    const onRespond = vi.fn();
    const readAloud = vi.fn();
    const view = await renderWithIntl(
      <DomainTaskPanel
        step={clientStep("SAGE-DEC@v1", { target: "cat", words: ["cat", "dog"] })}
        register="prek2"
        presentationMode="standard"
        readAloud={readAloud}
        onRespond={onRespond}
      />,
    );
    expect(byTestId(view.container, "sage-word-0")).toBeTruthy();
    expect(view.container.querySelector("textarea")).toBeNull();
    await click(byTestId(view.container, "sage-hear-word"));
    expect(readAloud).toHaveBeenCalledWith("cat", { scope: "stimulus" });
    await click(byTestId(view.container, "domain-type-instead"));
    const textbox = view.container.querySelector("textarea")!;
    expect(textbox).toBeTruthy();
    await click(byTestId(view.container, "sage-word-0"));
    expect((textbox as HTMLTextAreaElement).value).toBe("cat");
    await click(byTestId(view.container, "sage-hear-my-choice"));
    expect(readAloud).toHaveBeenLastCalledWith("cat", { scope: "choices" });
    await click([...view.container.querySelectorAll("button")].at(-1)!);
    expect((onRespond.mock.calls[0][0] as { answers: Record<string, string> }).answers.text).toBe("cat");
    view.unmount();
  });

  it("keeps one audio-first Listen and at most one typing toggle for every listed prek2 schema", async () => {
    const samples: Array<[string, unknown]> = [
      ["SAGE-DEC@v1", { target: "cat", words: ["cat", "dog"] }],
      ["SAGE-FLU@v1", { passage: "A short sentence." }],
      ["SAGE-COMP@v1", { questions: [{ q: "Q1", choices: ["yes", "no"] }] }],
      ["SAGE-WRI@v1", { prompt: "Write a sentence." }],
      ["ECHO-COMM@v1", { prompt: "Ask", aacBoard: ["want"] }],
      ["LING-L@v1", { prompt: "Listen", targetUtterance: "hola" }],
      ["LING-R@v1", { prompt: "Read this" }],
      ["LING-S@v1", { prompt: "Say hola" }],
      ["LING-W@v1", { prompt: "Write hola" }],
      ["LANG-SENT@v1", {}],
      ["LANG-TENSE@v1", {}],
    ];
    for (const [schema, payload] of samples) {
      const view = await renderWithIntl(
        <DomainTaskPanel
          step={clientStep(schema, payload)}
          register="prek2"
          presentationMode="low_verbal"
          readAloud={vi.fn()}
          onRespond={vi.fn()}
        />,
      );
      if (schema === "ECHO-COMM@v1") {
        const symbol = [...view.container.querySelectorAll("button")].find((button) => button.textContent?.trim() === "want");
        expect(symbol).toBeTruthy();
        await click(symbol!);
      }
      const controls = view.container.querySelectorAll(
        "[data-testid=domain-audio-first], [data-testid=sage-hear-word], [data-testid=sage-hear-sentence-0], [data-testid=echo-hear-message], [data-testid=lingua-hear]",
      );
      expect(controls.length, schema).toBe(domainSurfaceVariant(schema, "prek2", "LOW_VERBAL").audioFirst ? 1 : 0);
      expect(view.container.querySelectorAll("[data-testid=domain-type-instead], [data-testid=domain-typing-toggle]").length, schema).toBeLessThanOrEqual(1);
      view.unmount();
    }
  });

  it("does not visually present a target word as the prompt in audio-first decoding", async () => {
    const view = await renderWithIntl(
      <DomainTaskPanel
        step={clientStep("SAGE-DEC@v1", { target: "cat", words: ["cat", "dog"] })}
        register="prek2"
        presentationMode="standard"
        readAloud={vi.fn()}
        onRespond={vi.fn()}
      />,
    );
    expect(byTestId(view.container, "domain-prompt").textContent).toBe("Listen, then tap the word you hear");
    expect(byTestId(view.container, "sage-hear-word")).toBeTruthy();
    view.unmount();
  });

  it("uses static word chips and a textarea for the safe-unknown g35 default", async () => {
    const view = await renderWithIntl(
      <DomainTaskPanel step={clientStep("SAGE-DEC@v1", { target: "cat", words: ["cat", "dog"] })} onRespond={vi.fn()} />,
    );
    const root = byTestId(view.container, "sage-dec");
    expect(root.getAttribute("data-register")).toBe("g35");
    expect(view.container.querySelectorAll('[data-testid="sage-word-chip"]')).toHaveLength(2);
    expect(view.container.querySelector('[data-testid="sage-word-0"]')).toBeNull();
    expect(view.container.querySelector("textarea")).toBeTruthy();
    view.unmount();
  });

  it("shows Hear only for LING-L and preserves locale-formatted NOVA-RATIO text", async () => {
    const linguaRead = await renderWithIntl(
      <DomainTaskPanel step={clientStep("LING-R@v1", { prompt: "Read this" })} register="g35" presentationMode="standard" readAloud={vi.fn()} onRespond={vi.fn()} />,
    );
    expect(linguaRead.container.querySelector('[data-testid="lingua-hear"]')).toBeNull();
    linguaRead.unmount();

    const linguaListen = await renderWithIntl(
      <DomainTaskPanel step={clientStep("LING-L@v1", { prompt: "Listen", targetUtterance: "hola" })} register="g35" presentationMode="standard" readAloud={vi.fn()} onRespond={vi.fn()} />,
    );
    expect(linguaListen.container.querySelector('[data-testid="lingua-hear"]')).toBeTruthy();
    linguaListen.unmount();

    const onRespond = vi.fn();
    const ratio = await renderWithIntl(
      <DomainTaskPanel step={clientStep("NOVA-RATIO@v1", { rows: [{ cells: [null] }] })} register="g35" presentationMode="standard" onRespond={onRespond} />,
      { locale: "de" },
    );
    await enterValue(ratio.container.querySelector("input") as HTMLInputElement, "1,25");
    await click([...ratio.container.querySelectorAll("button")].at(-1)!);
    expect(onRespond).toHaveBeenCalledWith({ cells: { "0:0": "1,25" } });
    ratio.unmount();
  });

  it("renders task-support surfaces with register metadata and keyboard-operable choices", async () => {
    const cases = [
      { step: supportFixture("word-problem.client-step.json"), root: "nova-wp" },
      { step: supportFixture("sentence.compose-repeated-tokens.client-step.json"), root: "language-task" },
      { step: supportFixture("tense.produce.client-step.json"), root: "language-task" },
    ];
    for (const { step, root } of cases) {
      for (const register of registers) {
        for (const level of levels) {
          const view = await renderWithIntl(
            <DomainTaskPanel step={step} register={register} presentationMode={modes[level]} onRespond={vi.fn()} />,
          );
          const surface = byTestId(view.container, root);
          expect(surface.getAttribute("data-register")).toBe(register);
          expect(surface.getAttribute("data-level")).toBe(level);
          if (register === "g68" && level === "SUPPORTED") {
            const radios = [...surface.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
            expect(radios.length).toBeGreaterThan(1);
            radios[0].focus();
            await act(async () => radios[0].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));
            expect(document.activeElement).toBe(radios[1]);
            expect(radios[1].getAttribute("aria-checked")).toBe("true");
          }
          view.unmount();
        }
      }
    }
  });

  it("keeps NOVA-WP and LANG response key contracts", async () => {
    const wordProblemRespond = vi.fn(async (_value: unknown) => null);
    const wordProblem = await renderWithIntl(
      <DomainTaskPanel step={supportFixture("word-problem.client-step.json")} register="g68" presentationMode="standard" onRespond={wordProblemRespond} />,
    );
    await click(wordProblem.container.querySelector('[data-testid="nova-wp"] [role="radio"]')!);
    await click([...wordProblem.container.querySelectorAll("button")].find((button) => button.textContent?.trim() === "6. Check")!);
    await click([...wordProblem.container.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Check")!);
    expect(wordProblemRespond).toHaveBeenCalled();
    expect(wordProblemRespond.mock.calls[0][0]).toEqual(expect.objectContaining({ method: "choice", presentationId: "original" }));
    wordProblem.unmount();

    const sentenceRespond = vi.fn(async (_value: unknown) => null);
    const sentence = await renderWithIntl(
      <DomainTaskPanel step={supportFixture("sentence.compose-repeated-tokens.client-step.json")} register="g68" presentationMode="standard" onRespond={sentenceRespond} />,
    );
    await click(byTestId(sentence.container, "lang-method-0"));
    await click([...sentence.container.querySelectorAll("button")].find((button) => button.textContent?.trim() === "The")!);
    await click([...sentence.container.querySelectorAll("button")].find((button) => button.textContent?.trim() === "the")!);
    await click([...sentence.container.querySelectorAll("button")].find((button) => button.textContent?.trim() === "dog")!);
    await click([...sentence.container.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Check")!);
    expect(sentenceRespond.mock.calls[0][0]).toEqual({ method: "tokens", tokens: ["t1", "t2", "t5"] });
    sentence.unmount();

    const tenseRespond = vi.fn(async (_value: unknown) => null);
    const tense = await renderWithIntl(
      <DomainTaskPanel step={supportFixture("tense.produce.client-step.json")} register="g68" presentationMode="standard" onRespond={tenseRespond} />,
    );
    await click(byTestId(tense.container, "lang-method-0"));
    await click([...tense.container.querySelectorAll("button")].find((button) => button.textContent?.trim() === "went")!);
    await click([...tense.container.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Check")!);
    expect(tenseRespond.mock.calls[0][0]).toEqual({ method: "tokens", tokens: ["p4"] });
    tense.unmount();
  });

  it("retains SAGE-COMP answers while navigating chunked questions", async () => {
    const onRespond = vi.fn();
    const view = await renderWithIntl(
      <DomainTaskPanel
        step={clientStep("SAGE-COMP@v1", { questions: [{ q: "First", choices: ["yes", "no"] }, { q: "Second", choices: ["up", "down"] }] })}
        register="g35"
        presentationMode="supported"
        onRespond={onRespond}
      />,
    );
    await click(byTestId(view.container, "sage-answer-0-0"));
    await click(byTestId(view.container, "domain-chunk-next"));
    await click(byTestId(view.container, "sage-answer-1-1"));
    await click(byTestId(view.container, "domain-chunk-back"));
    expect(byTestId(view.container, "sage-answer-0-0").getAttribute("aria-checked")).toBe("true");
    await click(byTestId(view.container, "domain-chunk-next"));
    expect(byTestId(view.container, "sage-answer-1-1").getAttribute("aria-checked")).toBe("true");
    await click([...view.container.querySelectorAll("button")].at(-1)!);
    expect((onRespond.mock.calls[0][0] as { answers: Record<string, string> }).answers).toEqual({ "0": "yes", "1": "down" });
    view.unmount();
  });

  it("scans and appends an ECHO-COMM tile in NON_VERBAL mode", async () => {
    const onRespond = vi.fn();
    const view = await renderWithIntl(
      <DomainTaskPanel
        step={clientStep("ECHO-COMM@v1", { aacBoard: ["want", "break"] })}
        register="g35"
        presentationMode="non_verbal"
        onRespond={onRespond}
      />,
    );
    await click(byTestId(view.container, "echo-symbol-scan-next"));
    await click(byTestId(view.container, "echo-symbol-scan-select"));
    expect(byTestId(view.container, "echo-message-strip").textContent).toBe("break");
    await click([...view.container.querySelectorAll("button")].at(-1)!);
    expect(onRespond).toHaveBeenCalledWith({ message: "break" });
    view.unmount();
  });

  it("supports keyboard and tap-tap sequence reordering for CHR-SEQ and COMP-SEQ", async () => {
    for (const schema of ["CHR-SEQ@v1", "COMP-SEQ@v1"]) {
      const payload = schema === "CHR-SEQ@v1" ? { events: ["B", "A"] } : { steps: ["wake", "eat"] };
      const view = await renderWithIntl(
        <DomainTaskPanel step={clientStep(schema, payload)} register="g35" presentationMode="standard" onRespond={vi.fn()} />,
      );
      const firstLabel = schema === "CHR-SEQ@v1" ? "B" : "wake";
      const secondLabel = schema === "CHR-SEQ@v1" ? "A" : "eat";
      if (schema === "COMP-SEQ@v1") {
        await click(byTestId(view.container, "compass-card-1"));
        await click(byTestId(view.container, "compass-card-0"));
      }
      const sequence = [...view.container.querySelectorAll("section button[aria-pressed]")];
      const first = sequence.find((button) => button.textContent === firstLabel)!;
      const second = sequence.find((button) => button.textContent === secondLabel)!;
      await click(first);
      await click(second);
      expect([...view.container.querySelectorAll("section button[aria-pressed]")].map((button) => button.textContent)).toEqual(
        schema === "CHR-SEQ@v1" ? [secondLabel, firstLabel] : [firstLabel, secondLabel],
      );

      if (schema === "COMP-SEQ@v1") {
        await click(byTestId(view.container, "compass-undo"));
        await click(byTestId(view.container, "compass-card-0"));
      }
      const selectedLabel = schema === "CHR-SEQ@v1" ? secondLabel : firstLabel;
      const selected = [...view.container.querySelectorAll("section button[aria-pressed]")].find((button) => button.textContent === selectedLabel)!;
      await click(selected);
      await act(async () => selected.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })));
      expect([...view.container.querySelectorAll("section button[aria-pressed]")].map((button) => button.textContent)).toEqual(
        schema === "CHR-SEQ@v1" ? [firstLabel, secondLabel] : [secondLabel, firstLabel],
      );
      view.unmount();
    }
  });

  it("keeps the HAR-ID share action skippable and routed to calm", async () => {
    routerPush.mockClear();
    const view = await renderWithIntl(
      <DomainTaskPanel
        step={clientStep("HAR-ID@v1", surfaces.find((surface) => surface.schema === "HAR-ID@v1")!.payload)}
        register="g35"
        presentationMode="standard"
        onRespond={vi.fn()}
      />,
    );
    await click(byTestId(view.container, "harmony-share"));
    expect(routerPush).toHaveBeenCalledWith("/learner/calm?from=harmony");
    expect(byTestId(view.container, "harmony-feeling-0")).toBeTruthy();
    view.unmount();
  });
});
