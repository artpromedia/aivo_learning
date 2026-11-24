// @vitest-environment jsdom
import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { renderWithIntl } from "@/test/render-with-intl";
import { DomainTaskPanel } from "./index";
import type { ClientStep } from "@aivo/lesson-shell";
import { domainScorerFor } from "../../../../../../../services/learning-svc/src/services/domain-scorers";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

function step(schema: string, payload: unknown, scored = true): ClientStep {
  return {
    id: "s1", kind: "mcq", stage: "practice", purpose: "practice",
    prompt: "p", choices: null, hints: [],
    domainTask: { schema, construct: "c", scored, payload },
  } as unknown as ClientStep;
}

async function panel(
  schema: string,
  payload: unknown,
  scored = true,
  readAloud?: (text: string, opts?: { scope?: string }) => void,
) {
  const onRespond = vi.fn();
  const r = await renderWithIntl(<DomainTaskPanel step={step(schema, payload, scored)} onRespond={onRespond} readAloud={readAloud} />);
  return { ...r, onRespond };
}

const setInput = (el: Element, v: string) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
};
const setArea = (el: Element, v: string) => {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
};
const q = (c: HTMLElement, id: string) => c.querySelector(`[data-testid="${id}"]`)!;
const click = async (el: Element) => { await act(async () => (el as HTMLElement).click()); };
const keyEnter = async (el: Element) => { await act(async () => el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))); };

describe("D03 tutor domain surfaces", () => {
  it("Sage: construct label + submit", async () => {
    const { container, onRespond } = await panel("SAGE-DEC@v1", { words: ["cat", "dog"], target: "Pick a word" });
    expect(q(container, "sage-construct").textContent).toBeTruthy();
    setArea(container.querySelector("textarea")!, "cat");
    await click(container.querySelector("button:last-of-type")!);
    expect(onRespond).toHaveBeenCalled();
    expect(container.querySelectorAll("[data-testid=domain-generic]")).toHaveLength(0);
  });

  it("submits SAGE-COMP answer IDs accepted by the server scorer", async () => {
    const { container, onRespond } = await panel("SAGE-COMP@v1", {
      questions: [{ q: "Where was the seed?", choices: ["In a tree", "Under the soil"] }],
    });
    await click(q(container, "sage-answer-0-1"));
    await click([...container.querySelectorAll("button")].at(-1)!);
    const response = onRespond.mock.calls[0]?.[0] as { answers: Record<string, string> };
    const score = domainScorerFor("SAGE-COMP@v1");
    expect(score).not.toBeNull();
    expect(score!(response, { answers: { "0": "Under the soil" } })).toBe("correct");
  });

  it("EchoComm: AAC board toggles symbols + sends message", async () => {
    const { container, onRespond } = await panel("ECHO-COMM@v1", { prompt: "Ask", aacBoard: ["want", "break"] });
    const board = q(container, "echo-comm");
    const boardLegend = board.querySelector("legend") as HTMLElement;
    expect(boardLegend.textContent).toContain("board");
    expect(boardLegend.style.position).toBe("absolute");
    expect(boardLegend.style.width).toBe("1px");
    expect(boardLegend.style.height).toBe("1px");
    const btns = [...board.querySelectorAll("[role=group] button")];
await click(    btns[0]);
await click(    [...board.querySelectorAll("button")].at(-1)!);
    expect(onRespond).toHaveBeenCalledWith({ message: "want" });
  });

  it("PixelCode: editor + run-unavailable honest note", async () => {
    const { container } = await panel("PIXEL-CODE@v1", { goal: "Draw" });
    expect(q(container, "pixel-run-unavailable")).toBeTruthy();
  });
  it("PixelCode: renders isolated execution result when present", async () => {
    const { container } = await panel("PIXEL-CODE@v1", { program: "print(1)", execution: { status: "ok", stdout: "hi" } });
    expect(q(container, "pixel-run-result").textContent).toContain("hi");
  });

  it("MuseProcess: work + reflection + unscored note", async () => {
    const { container, onRespond } = await panel("MUSE-PROC@v1", { prompt: "Make a thing", unscoredReflection: true }, false);
    expect(q(container, "domain-unscored")).toBeTruthy();
await click(    [...container.querySelectorAll("button")].at(-1)!);
    expect(onRespond).toHaveBeenCalled();
  });

  it("SparkPOE: predict → observe rows → explain", async () => {
    const { container, onRespond } = await panel("SPARK-POE@v1", { observationRows: [{ trial: "1" }] });
    setInput(q(container, "spark-prediction"), "it will float");
await click(    [...container.querySelectorAll("button")].at(-1)!);
    expect(onRespond.mock.calls[0][0].prediction).toBe("it will float");
  });

  it("ChronoSequence: up/down buttons reorder", async () => {
    const { container, onRespond } = await panel("CHR-SEQ@v1", { events: ["B", "A"] });
    await click(q(container, "chrono-seq").querySelector("ol button")!);
    const down = [...q(container, "chrono-seq").querySelectorAll("button")].find((b) => b.textContent === "Move down")!;
await click(    down);
await click(    [...container.querySelectorAll("button")].at(-1)!);
    expect(onRespond).toHaveBeenCalledWith({ order: ["A", "B"] });
  });

  it("ChronoSource: two sources + comparison", async () => {
    const { container, onRespond } = await panel("CHR-SRC@v1", { sources: [{ id: "a", title: "A" }, { id: "b", title: "B" }] });
    expect(q(container, "chrono-src-a")).toBeTruthy();
await click(    [...container.querySelectorAll("button")].at(-1)!);
    expect(onRespond.mock.calls[0][0].sourceIds).toEqual(["a", "b"]);
  });

  it("AtlasMap: text-steps alternative always present", async () => {
    const { container } = await panel("ATL-MAP@v1", { textSteps: ["Go north"] });
    expect(q(container, "atlas-text-steps").textContent).toContain("Go north");
  });

  it("keeps text-only Atlas steps submittable with an empty route", async () => {
    const { container, onRespond } = await panel("ATL-MAP@v1", { textSteps: ["Turn left at the next street."] });
    expect(q(container, "atlas-text-steps").textContent).toContain("Turn left at the next street.");
    expect(container.textContent).not.toContain("Available stops");
    expect(container.textContent).not.toContain("Itinerary");
    expect(q(container, "atlas-clear")).toBeNull();
    expect(q(container, "atlas-undo")).toBeNull();

    const check = [...container.querySelectorAll("button")].at(-1)! as HTMLButtonElement;
    expect(check.disabled).toBe(false);
    await click(check);
    expect(onRespond).toHaveBeenCalledWith({ route: [] });
  });

  it("starts an Atlas itinerary empty instead of preselecting every stop", async () => {
    const { container, onRespond } = await panel("ATL-MAP@v1", {
      routeNodes: [{ id: "home", label: "Home" }, { id: "school", label: "School" }],
    });
    const check = [...q(container, "atlas-map").querySelectorAll("button")].at(-1) as HTMLButtonElement;
    expect(check.disabled).toBe(true);
    await click(q(container, "atlas-add-school"));
    await click(q(container, "atlas-add-home"));
    await click(check);
    expect(onRespond).toHaveBeenCalledWith({ route: ["school", "home"] });
  });

  it("CadenceBeat sends scorer-shaped taps and nullable latency", async () => {
    const { container, onRespond } = await panel("CAD-BEAT@v1", { beats: 2 });
    const tap = q(container, "cadence-tap");
    await keyEnter(tap);
    await keyEnter(tap);
await click(    [...container.querySelectorAll("button")].at(-1)!);
    expect(onRespond.mock.calls[0][0]).toMatchObject({ tapOffsetsMs: expect.any(Array), latencyMs: null });
    const scorer = domainScorerFor("CAD-BEAT@v1");
    expect(scorer).not.toBeNull();
    expect(scorer!(onRespond.mock.calls[0][0], {})).not.toBe("malformed");
  });

  it("CadenceNote sends one scorer-shaped note id", async () => {
    const { container, onRespond } = await panel("CAD-NOTE@v1", { notes: ["C", "E", "G"] });
await click(    q(container, "cadence-note").querySelector("button")!);
await click(    [...container.querySelectorAll("button")].at(-1)!);
    expect(onRespond).toHaveBeenCalledWith({ noteId: "C" });
    const scorer = domainScorerFor("CAD-NOTE@v1");
    expect(scorer).not.toBeNull();
    expect(scorer!(onRespond.mock.calls[0][0], { noteId: "C" })).toBe("correct");
  });

  it("VigorHealth: scenario + unscored participation", async () => {
    const { container, onRespond } = await panel("VIG-HLTH@v1", { topic: "Sleep", choices: ["early", "late"] }, false);
    expect(q(container, "domain-unscored")).toBeTruthy();
await click(    [...container.querySelectorAll("button")].at(-1)!);
    expect(onRespond.mock.calls[0][0].participation).toBe(true);
  });

  it("Forge: build → test → revise", async () => {
    const { container, onRespond } = await panel("FRG-OUT@v1", { sections: ["intro"] });
    setArea(q(container, "forge-test"), "holds");
await click(    [...container.querySelectorAll("button")].at(-1)!);
    expect(onRespond.mock.calls[0][0].testNote).toBe("holds");
  });

  it("CompassSeq: cards + undo", async () => {
    const { container, onRespond } = await panel("COMP-SEQ@v1", { steps: ["wake", "eat"] });
    const comp = q(container, "compass-seq");
    const cardOf = (txt: string) => [...comp.querySelectorAll("[role=group] button")].find((b) => b.textContent === txt)!;
    await click(cardOf("wake"));
    await click(q(container, "compass-undo"));
    await click(cardOf("wake"));
    await click(cardOf("eat"));
    const submit = [...container.querySelectorAll("button")].at(-1)!;
    const checks = [...comp.querySelectorAll("button")].filter((btn) => btn.textContent === submit.textContent);
    expect(checks).toHaveLength(1);
    await click(submit);
    expect(onRespond).toHaveBeenCalledWith({ order: ["wake", "eat"] });
  });

  it("HarmonyFeelings: multi-answer + skippable share routes to calm", async () => {
    const { container, onRespond } = await panel("HAR-ID@v1", { items: [{ id: "f1", label: "happy" }], multiAnswer: true, shareSkippable: true });
    const harm = q(container, "harmony-feelings");
await click(    q(container, "harmony-share"));
    expect(push).toHaveBeenCalledWith("/learner/calm?from=harmony");
await click(    [...harm.querySelectorAll("[role=group] button")][0]);
await click(    [...container.querySelectorAll("button")].at(-1)!);
    expect(onRespond).toHaveBeenCalledWith({ ids: ["f1"] });
    const scorer = domainScorerFor("HAR-ID@v1");
    expect(scorer).not.toBeNull();
    expect(scorer!(onRespond.mock.calls[0][0], { ids: ["f1"] })).toBe("correct");
  });

  it("EchoComm comprehension single-selects and sends a scorer-accepted choice id", async () => {
    const { container, onRespond } = await panel("ECHO-COMM@v1", {
      mode: "comprehension",
      choices: ["hello", "goodbye"],
    });
    const choice = q(container, "echo-comprehension-choice-1");
    expect(choice).toBeTruthy();
    await click(choice);
    await click([...container.querySelectorAll("button")].at(-1)!);
    expect(onRespond).toHaveBeenCalledWith({ choiceId: "goodbye" });
    const scorer = domainScorerFor("ECHO-COMM@v1");
    expect(scorer).not.toBeNull();
    expect(scorer!(onRespond.mock.calls[0][0], { mode: "comprehension", choiceId: "goodbye" })).toBe("correct");
  });

  it("EchoComm comprehension plays its prompt aloud", async () => {
    const readAloud = vi.fn();
    const { container } = await panel("ECHO-COMM@v1", {
      mode: "comprehension",
      prompt: "Listen to this message.",
      choices: ["hello", "goodbye"],
    }, true, readAloud);
    expect(q(container, "echo-hear-prompt")).toBeTruthy();
    await click(q(container, "echo-hear-prompt"));
    expect(readAloud).toHaveBeenCalledWith("Listen to this message.", { scope: "stimulus" });
  });
});
