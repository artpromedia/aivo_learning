// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getTutorShell } from "@aivo/lesson-shell";
import { generatePixelSegment } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/pixel.js";
import { dataStructureModelSchema } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-structure-model.js";
import { STRUCTURE_FOCUSES } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-structure-scenarios.js";
import { PixelStudio } from "./PixelStudio";
import { pixelTeachingDomain } from "./index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("next-intl", async () => {
  const messages = (await import("../../../../../../../messages/en.json")).default;
  return { useTranslations: (ns: string) => (key: string, values?: Record<string, unknown>) => {
    const value = (ns + "." + key).split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], messages);
    if (typeof value !== "string") throw new Error("Missing translation: " + key);
    return Object.entries(values ?? {}).reduce((s, [k, v]) => s.replaceAll("{" + k + "}", String(v)), value);
  } };
});
let root: Root | undefined, host: HTMLDivElement;
const q = (id: string) => host.querySelector<HTMLElement>('[data-testid="' + id + '"]');
const click = (id: string) => { expect(q(id), id).not.toBeNull(); act(() => q(id)!.click()); };
afterEach(() => { act(() => root?.unmount()); host?.remove(); });
describe("pixel structure studio", () => {
  it.each(STRUCTURE_FOCUSES)("%s renders engine-backed storage and completes an unscored guided flow", focus => {
    const segment = generatePixelSegment({ kind: "data_structure", focus, scenario: "shell-tray", gradeBand: "prek2" }, { segmentId: "web-structure-" + focus })!;
    const model = dataStructureModelSchema.parse(segment.model), onDone = vi.fn();
    expect(pixelTeachingDomain.kinds).toContain("data_structure");
    host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
    act(() => root!.render(<PixelStudio segment={segment} tutor={getTutorShell("pixel")!} interestSlug={null} largeText={false} reducedMotion awaitingNext={false} onDone={onDone} />));
    expect(q("pixel-structure-state")).not.toBeNull();
    expect(q("pixel-structure-output")!.textContent).toBe("");
    expect(q("pixel-structure-trace")!.querySelectorAll("code")).toHaveLength(0);
    if (focus === "bit-value") expect(q("pixel-structure-bits")!.textContent).toContain("8");
    if (focus === "encoding") expect(q("pixel-structure-codebooks")).toBeTruthy();
    for (let i = 1; i < model.beats.length; i++) click("teaching-next");
    expect(q("pixel-structure-output")!.textContent).toBe(model.beats.at(-1)!.state.derived.snapshot.output);
    if (focus === "bit-value" || focus === "encoding") expect(q("pixel-structure-bits")).toBeTruthy();
    click("teaching-skip");
    expect(q("pixel-structure-output")!.textContent).toBe("");
    expect(q("pixel-structure-trace")!.querySelectorAll("code")).toHaveLength(0);
    expect(q("teaching-guided-next")!.hasAttribute("disabled")).toBe(true);
    click("teaching-choice-" + (model.guided.correct + 1) % 3);
    expect(q("teaching-hint")!.textContent).toContain(model.guided.choices[(model.guided.correct + 1) % 3]!.feedback);
    click("teaching-choice-" + model.guided.correct);
    expect(q("teaching-guided-right")).not.toBeNull();
    click("teaching-guided-next"); click("teaching-claim-yes");
    expect(host.textContent).toContain(model.misconception.feedbackYes);
    click("teaching-reteach"); click("teaching-next"); click("teaching-your-turn");
    click("teaching-choice-" + model.misconception.fresh.correct); click("teaching-guided-next");
    expect(onDone).not.toHaveBeenCalled();
    click("teaching-done"); click("teaching-done");
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
