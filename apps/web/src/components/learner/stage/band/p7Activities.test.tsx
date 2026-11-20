// @vitest-environment jsdom
import * as React from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { P7_SCENES } from "@aivo/content-pack/scenes";
import { projectSceneForClient } from "@aivo/content-pack/scene-client";
import { evaluateSceneAnswer, type SceneResponse } from "@aivo/content-pack/scene-answer";
import en from "../../../../../messages/en.json";
import { Timeline } from "./Timeline";
import { Casefile } from "./Casefile";
import { Classify } from "./Classify";
import { MapGrid } from "./MapGrid";
import { DataChartTask } from "./DataChartTask";
import { FlowDiagram } from "./FlowDiagram";
import { PixelProgram } from "./PixelProgram";
import { AlgoViz } from "./AlgoViz";
import { BandActivity } from "./index";
import { SimControls } from "../kit";
import LearningPatternsGallery from "@/app/design-system/learning-patterns/LearningPatternsGallery";
import type { P7Props } from "./p7Shared";
import type { SupportLadder } from "./useSupportLadder";

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: (namespace: string) => {
    const lookup = (key: string) => {
      let value: unknown = en;
      for (const part of `${namespace}.${key}`.split(".")) value = value && typeof value === "object" ? (value as Record<string, unknown>)[part] : undefined;
      return value;
    };
    const translate = (key: string, values: Record<string, unknown> = {}) => {
      const value = lookup(key);
      return typeof value === "string" ? value.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? k)) : key;
    };
    translate.has = (key: string) => Boolean(lookup(key));
    return translate;
  },
}));
afterEach(cleanup);
const components = { timeline: Timeline, casefile: Casefile, classify: Classify, mapgrid: MapGrid, datachart: DataChartTask, flow: FlowDiagram, program: PixelProgram, algoviz: AlgoViz };
function setup(id: string, overrides: Partial<P7Props> = {}) {
  const stored = P7_SCENES.find(s => s.sceneId === `p7-${id}`)!;
  const landed = vi.fn().mockResolvedValue("wrong");
  const ladder = { landed, pending: false, resolved: false, hostLanding: null, serverFeedback: () => null, unverifiedMessage: "Waiting" } as unknown as SupportLadder;
  const props: P7Props = { scene: projectSceneForClient(stored), register: "g68", awaitingNext: false, ladder, ...overrides };
  const kind = stored.bandActivity!.kind as keyof typeof components;
  const Component = components[kind];
  const view = render(<Component {...props} />);
  return { ...view, stored, props, landed, user: userEvent.setup() };
}
describe("P7 learner activities", () => {
  it.each([
    ["map-directions", '[role="grid"]'],
    ["program-cards", "table"],
    ["program-text", "textarea"],
    ["program-trace", "pre"],
    ["algo-bubble", "ol"],
  ])("preserves coordinate and code order for %s in RTL", (id, selector) => {
    const { container } = setup(id);
    container.setAttribute("dir", "rtl");
    expect(container.querySelector(selector)?.getAttribute("dir")).toBe("ltr");
  });
  it.each(P7_SCENES.map(s => s.sceneId.replace(/^p7-/, "")))("renders %s with no held key in the DOM", id => {
    const { container } = setup(id);
    expect(container.textContent).not.toMatch(/hiddenTests|accepted|solution/);
    expect(screen.getAllByRole("status").length).toBeGreaterThan(0);
  });
  for (const keyboard of [false, true]) describe(keyboard ? "keyboard only" : "tap then tap", () => {
    const cases = ["timeline-thennow", "casefile-fairness", "classify-land-water", "map-neighborhood", "data-collection", "flow-bill", "program-cards", "algo-binary"];
    it.each(cases)("completes %s and sends the typed response", async id => {
      const { user, stored, landed, container } = setup(id);
      const activate = async (element: HTMLElement) => { if (keyboard) { element.focus(); await user.keyboard("{Enter}"); } else await user.click(element); };
      const radio = (name: string) => screen.getByRole("radio", { name });
      if (id === "timeline-thennow") {
        await activate(radio("Horse cart")); await activate(radio("Then"));
        await activate(radio("Electric bus")); await activate(radio("Now"));
      } else if (id === "casefile-fairness") await activate(radio("Take turns for the same time"));
      else if (id === "classify-land-water") {
        for (const [item, bin] of [["Mountain", "Land"], ["Lake", "Water"], ["Forest", "Land"], ["Ocean", "Water"]]) { await activate(radio(item)); await activate(radio(bin)); }
      } else if (id === "map-neighborhood") {
        const cells = screen.getAllByRole("gridcell");
        if (keyboard) { cells[0].focus(); await user.keyboard("{ArrowRight}{ArrowRight}"); expect(document.activeElement).toBe(cells[2]); } else await activate(cells[2]);
        await activate(screen.getByRole("radio", { name: /Row 1, column 3/ }));
      } else if (id === "data-collection") {
        const input = screen.getByRole("textbox", { name: "How many responses were recorded?" });
        input.focus(); await user.type(input, "18", { skipClick: keyboard }); await activate(radio("Bus"));
      } else if (id === "flow-bill") {
        for (const name of ["Bill introduced", "Committee review", "Both chambers approve", "President signs"]) await activate(radio(name));
      } else if (id === "program-cards") {
        await activate(radio("Move forward")); await activate(radio("Move forward"));
      } else {
        await activate(radio("2: 6"));
        const input = screen.getByRole("textbox", { name: "At which index is the target found?" });
        input.focus(); await user.type(input, "3", { skipClick: keyboard });
      }
      await activate(screen.getByRole("button", { name: "Send answer" }));
      await waitFor(() => expect(landed).toHaveBeenCalledTimes(1));
      const response = landed.mock.calls[0][0] as SceneResponse;
      expect(evaluateSceneAnswer(stored, response)).toBe("correct");
      expect(Object.keys(response)).toEqual([stored.answer.kind === "program" ? "program" : stored.answer.kind === "path" ? "path" : "assigned"]);
      expect(container.textContent).toContain("Keep your work and try another approach.");
      expect(container.querySelector("fieldset")?.style.opacity).toBe("0.7");
    });
  });
  it.each(Object.keys(components))("uses prek2 register targets for %s", kind => {
    const scene = P7_SCENES.find(s => s.bandActivity?.kind === kind)!;
    const { container } = setup(scene.sceneId.replace(/^p7-/, ""), { register: "prek2" });
    const button = container.querySelector<HTMLButtonElement>("button[data-register-target=prek2]")!;
    expect(button.style.minHeight).toContain("--register-prek2-target");
    expect(screen.queryAllByRole("radio").length).toBeLessThanOrEqual(4);
  });
  it("supports one question at a time and single-switch Next/Select", async () => {
    const supported = setup("casefile-dbq", { level: "SUPPORTED" });
    expect(screen.getAllByRole("radiogroup")).toHaveLength(1);
    supported.unmount();
    const { user } = setup("classify-land-water", { level: "NON_VERBAL" });
    await user.click(screen.getByRole("button", { name: "Next choice" }));
    await user.click(screen.getByRole("button", { name: "Select choice" }));
    expect(screen.getByRole("radiogroup", { name: "Choose a destination" })).toBeTruthy();
  });
  it("keeps reduced-motion previews step only and never submits during preview", async () => {
    const { user, landed } = setup("program-debug", { prefersReducedMotion: true });
    await user.click(screen.getByRole("button", { name: "Preview program" }));
    expect((screen.getByRole("button", { name: "Play" }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole("button", { name: "Step" }));
    expect(landed).not.toHaveBeenCalled();
  });
  it("shows map text, handles zoom keys and preserves visible layers", async () => {
    const { user } = setup("map-gis");
    const cell = screen.getAllByRole("gridcell")[0]; cell.focus();
    await user.keyboard("+"); expect(cell.style.minHeight).toContain("* 2");
    await user.click(screen.getByRole("button", { name: "People per square kilometer" }));
    expect(cell.textContent).toContain("People per square kilometer: 5");
    await user.click(screen.getByRole("button", { name: "Show map as text" }));
    expect(screen.queryByRole("grid")).toBeNull();
    expect(screen.getAllByRole("button").some(b => b.textContent?.includes("Row 1, column 1"))).toBe(true);
  });
  it("shows plain-language parser errors and sends text as a parsed program", async () => {
    const { user, landed } = setup("program-text");
    const editor = screen.getByRole("textbox", { name: "Program editor" });
    await user.type(editor, "nope");
    expect(screen.getByText("Check the instruction on line 1.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Send answer" }) as HTMLButtonElement).disabled).toBe(true);
    await user.clear(editor); await user.type(editor, "say x * 2");
    await user.click(screen.getByRole("button", { name: "Send answer" }));
    expect(landed.mock.calls[0][0]).toEqual({ program: [{ op: "say", value: { bin: "*", l: { var: "x" }, r: 2 } }] });
  });
  it("forwards assigned, path and program through the real support ladder", async () => {
    for (const id of ["casefile-fairness", "flow-bill", "program-cards"]) {
      const scene = projectSceneForClient(P7_SCENES.find(s => s.sceneId === `p7-${id}`)!);
      const submit = vi.fn().mockResolvedValue(null);
      const { unmount } = render(<BandActivity scene={scene} learnerAgeBand="g68" tutor={{ slug: "pixel", name: "Pixel", emoji: "P", subject: "Coding", color: "var(--ink)", tint: "var(--card)", border: "var(--border-default)", promise: "", shell: "default" }} awaitingNext={false} sound={{ cue: () => {}, count: () => {}, note: () => {} }} onSubmit={submit} />);
      const user = userEvent.setup();
      if (id === "casefile-fairness") await user.click(screen.getByRole("radio", { name: "Take turns for the same time" }));
      if (id === "flow-bill") await user.click(screen.getByRole("radio", { name: "Bill introduced" }));
      await user.click(screen.getByRole("button", { name: "Send answer" }));
      await waitFor(() => expect(submit).toHaveBeenCalled());
      expect(submit.mock.calls[0][0]).toHaveProperty("sceneResponse");
      unmount();
    }
  });
  it("renders the real 37-card gallery with level, sensory and register controls", () => {
    const scenes = P7_SCENES.map(scene => projectSceneForClient(scene));
    const { container } = render(<LearningPatternsGallery p7Scenes={scenes} initialState={{ pattern: "p7", register: "g68", level: "NON_VERBAL", rm: "1", ls: "1", locale: "en" }} />);
    expect(container.querySelectorAll("article[data-pattern^='p7-']")).toHaveLength(37);
    expect(container.querySelectorAll(".p7-surface[data-level=NON_VERBAL]")).toHaveLength(37);
    expect(document.documentElement.dataset.sensory).toBe("calm");
    expect(container.textContent).not.toMatch(/hiddenTests|accepted|solution/);
  });
  it("edits a nested loop with tap controls without a hidden solution", async () => {
    const { user, landed, stored } = setup("program-pattern");
    await user.click(screen.getByRole("radio", { name: "Repeat" }));
    await user.click(screen.getByRole("radio", { name: "Say value" }));
    await user.click(screen.getByRole("treeitem", { name: "1. Repeat" }));
    const expression = screen.getByRole("textbox", { name: "Expression" });
    await user.clear(expression); await user.type(expression, "3");
    await user.click(screen.getByRole("treeitem", { name: "2. Say value" }));
    await user.click(screen.getByRole("button", { name: "Move into previous block" }));
    await user.click(screen.getByRole("button", { name: "Send answer" }));
    expect(evaluateSceneAnswer(stored, landed.mock.calls[0][0])).toBe("correct");
  });
  it("handles empty and failing previews without claiming a grade", async () => {
    const { user, landed } = setup("program-text", { prefersReducedMotion: true });
    await user.click(screen.getByRole("button", { name: "Preview program" }));
    expect(screen.getByText("No steps yet.")).toBeTruthy();
    await user.type(screen.getByRole("textbox", { name: "Program editor" }), "say 1 / 0");
    await user.click(screen.getByRole("button", { name: "Preview program" }));
    expect(screen.getAllByText("A number cannot be divided by zero.").length).toBeGreaterThan(0);
    expect(landed).not.toHaveBeenCalled();
  });
  it("documents the pre-symbolic route rather than fabricating a score", () => {
    setup("casefile-fairness", { level: "PRE_SYMBOLIC" });
    expect(screen.getByText("Use the picture-choice activity with a support partner.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send answer" })).toBeNull();
  });
  it("keeps simulation controls in sync with externally animated frames", async () => {
    const onStep = vi.fn();
    render(<SimControls register="g68" totalSteps={4} currentStep={2} reducedMotion={false} onStep={onStep} />);
    expect(screen.getByText("Step 3 of 4")).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: "Step" }));
    expect(onStep).toHaveBeenCalledWith(3);
  });
  it("pages prek2 maps without exposing empty accessibility rows", () => {
    setup("map-directions", { register: "prek2" });
    expect(screen.getAllByRole("gridcell")).toHaveLength(4);
    for (const row of screen.getAllByRole("row")) expect(row.querySelector('[role="gridcell"]')).not.toBeNull();
  });
  it("shows empty destination cards, highlights the selected tile and nests placed chips", async () => {
    const { user, container } = setup("timeline-thennow", { register: "prek2" });
    const radio = (name: string) => screen.getByRole("radio", { name });
    expect(container.querySelectorAll(".p7-destination")).toHaveLength(2);
    expect(container.querySelectorAll(".p7-chip")).toHaveLength(0);
    await user.click(radio("Horse cart"));
    expect(radio("Horse cart").getAttribute("aria-checked")).toBe("true");
    await user.click(radio("Then"));
    expect(container.querySelector(".p7-chip")?.textContent).toContain("Horse cart");
    expect(container.querySelector(".p7-destination")?.textContent).toContain("(1)");
  });
  it("renders one numeric prompt and a preview-only test table with readable inputs", () => {
    const map = setup("map-latlon");
    expect(screen.getAllByText("What latitude labels the bottom row?")).toHaveLength(1);
    map.unmount();
    setup("program-text");
    expect(screen.getByRole("columnheader", { name: "Preview result" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Preview result" }).tabIndex).toBe(0);
    expect(screen.getByText("x = 3")).toBeTruthy();
    expect(screen.getAllByText("Not run")).toHaveLength(2);
  });
});
