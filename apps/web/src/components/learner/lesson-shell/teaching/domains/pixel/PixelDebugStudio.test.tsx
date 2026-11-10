// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getTutorShell } from "@aivo/lesson-shell";
import { generatePixelSegment } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/pixel.js";
import { debugTestModelSchema } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-debug-model.js";
import { DEBUG_FOCUSES } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-debug-scenarios.js";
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
describe("pixel debug studio", () => {
  it.each(DEBUG_FOCUSES)("%s compares fixtures, preserves earlier matches and completes an unscored flow", focus => {
    const segment = generatePixelSegment({ kind: "debug_test", focus, scenario: "shell-check", gradeBand: "prek2" }, { segmentId: "web-debug-" + focus })!;
    const model = debugTestModelSchema.parse(segment.model), onDone = vi.fn();
    expect(pixelTeachingDomain.kinds).toContain("debug_test");
    host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
    act(() => root!.render(<PixelStudio segment={segment} tutor={getTutorShell("pixel")!} interestSlug={null} largeText={false} reducedMotion awaitingNext={false} onDone={onDone} />));
    expect(q("pixel-debug-state")).not.toBeNull();
    expect(q("pixel-debug-program")!.textContent).toContain("if");
    expect(q("pixel-debug-summary")).toBeNull();
    click("teaching-next");
    expect(q("pixel-debug-tests")!.textContent).toContain(model.beats[1]!.state.derived.cases[0]!.actual);
    click("teaching-next");
    expect(q("pixel-debug-summary")!.textContent).toContain("2 of 3");
    click("teaching-next");
    expect(q("pixel-debug-summary")!.textContent).toContain("3 of 3");
    expect(q("pixel-debug-summary")!.textContent).toContain("kept: 2");
    click("teaching-skip");
    expect(q("pixel-debug-summary")).toBeNull();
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
