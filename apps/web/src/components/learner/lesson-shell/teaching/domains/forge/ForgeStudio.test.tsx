// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getTutorShell } from "@aivo/lesson-shell";
import { generateForgeSegment } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/forge";
import type { ForgeModel } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/forge-schema";
import { getTeachingStudioForKind } from "../registry";
import type { TeachingStudioProps } from "../../TeachingStudio";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("next-intl", async () => {
  const fs = await import("node:fs"), path = await import("node:path");
  const messages = JSON.parse(fs.readFileSync(path.join(process.cwd(), "messages", "en.json"), "utf8"));
  return { useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
    let text = [...(ns?.split(".") ?? []), ...key.split(".")].reduce((cur, p) => cur?.[p], messages) ?? key;
    for (const [k, v] of Object.entries(vals ?? {})) text = text.replaceAll(`{${k}}`, String(v));
    return text;
  } };
});
let root: Root | undefined, host: HTMLDivElement;
const q = (id: string) => host.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
const click = (id: string) => act(() => q(id).click());
afterEach(() => { act(() => root?.unmount()); host?.remove(); window.sessionStorage.clear(); });
const SPECS = {
  forge_design_cycle: { focus: "iterate", scenario: "water-filter", gradeBand: "68" },
  forge_structure: { focus: "truss", scenario: "king-post-60", gradeBand: "912" },
  forge_mechanism: { focus: "lever", scenario: "crowbar", gradeBand: "68" },
  forge_circuit: { focus: "led_resistor", scenario: "red-led-5v", gradeBand: "68" },
} as const;
function render(kind: keyof typeof SPECS, overrides: Partial<TeachingStudioProps> = {}) {
  const segment = generateForgeSegment(SPECS[kind], { segmentId: `web-${kind}` })!;
  const Studio = getTeachingStudioForKind(kind)!;
  const props: TeachingStudioProps = { segment, tutor: getTutorShell("forge")!, interestSlug: null, largeText: false, reducedMotion: true, awaitingNext: false, onDone: vi.fn(), ...overrides };
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  act(() => root!.render(<Studio {...props} />));
  return { props, model: segment.model as unknown as ForgeModel };
}

describe("ForgeStudio", () => {
  for (const kind of Object.keys(SPECS) as (keyof typeof SPECS)[]) it(`renders ${kind} from the engine and completes its guided check`, () => {
    const { props, model } = render(kind);
    expect(q("teaching-caption").textContent).toBe(model.beats[0]!.caption);
    expect(q("forge-figure").getAttribute("aria-label")).toBe(model.beats[0]!.state.derived.figure.alt);
    expect(q("forge-rows").querySelectorAll("tr")).toHaveLength(model.beats[0]!.state.derived.rows.length);
    click("teaching-skip");
    expect(q("forge-verdict")).toBeNull();
    for (const row of model.guided.state.derived.rows) expect(row.result).toBe(false);
    const wrong = (model.guided.correct + 1) % 3;
    click(`teaching-choice-${wrong}`);
    expect(q("teaching-hint").textContent).toContain(model.guided.choices[wrong]!.feedback!);
    expect(q("teaching-guided-next").disabled).toBe(true);
    click(`teaching-choice-${model.guided.correct}`);
    expect(q("teaching-guided-right").textContent).toContain(model.guided.right);
    click("teaching-guided-next");
    expect(q("teaching-studio").dataset.stage).toBe("misconception");
    click("teaching-claim-yes"); click("teaching-reteach");
    expect(q("teaching-caption").textContent).toBe(model.misconception.reteach[0]!.caption);
    expect(props.onDone).not.toHaveBeenCalled();
  });
  it("offers a static all-steps view, resumes the cursor and finishes without scoring", () => {
    const { props, model } = render("forge_mechanism", { cursorKey: "forge-cursor" });
    act(() => [...host.querySelectorAll("button")].find(b => /all steps/i.test(b.textContent ?? ""))!.click());
    expect(q("teaching-static").querySelectorAll("li")).toHaveLength(model.beats.length + model.misconception.reteach.length);
    act(() => [...host.querySelectorAll("button")].find(b => /one step/i.test(b.textContent ?? ""))!.click());
    click("teaching-next");
    expect(JSON.parse(window.sessionStorage.getItem("forge-cursor")!).beat).toBe(1);
    click("teaching-skip"); click(`teaching-choice-${model.guided.correct}`); click("teaching-guided-next");
    click("teaching-claim-no"); click("teaching-reteach");
    for (let i = 1; i < model.misconception.reteach.length; i++) click("teaching-next");
    click("teaching-your-turn"); click(`teaching-choice-${model.misconception.fresh.correct}`); click("teaching-guided-next");
    click("teaching-done"); click("teaching-done");
    expect(props.onDone).toHaveBeenCalledTimes(1);
  });
  it("applies an interest theme only with a plain route", () => {
    const base = generateForgeSegment({ focus: "lever", scenario: "seesaw-books", gradeBand: "35" }, { segmentId: "web-theme" })!;
    const theme = (base.model as unknown as ForgeModel).themes!.find(v => v.variant !== "plain")!;
    const [from, to] = Object.entries(theme.nouns)[0]!;
    render("forge_mechanism", { segment: base, interestSlug: theme.variant });
    expect(q("teaching-caption").textContent).toContain(to);
    click("teaching-use-plain");
    expect(q("teaching-caption").textContent).toContain(from);
  });
});
