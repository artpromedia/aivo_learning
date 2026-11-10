// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getTutorShell } from "@aivo/lesson-shell";
import { generatePixelSegment } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/pixel.js";
import { uiEventFlowModelSchema } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-ui-model.js";
import { UI_FOCUSES } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-ui-scenarios.js";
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
describe("pixel UI-event studio", () => {
  it.each(UI_FOCUSES)("%s renders action, state, feedback and accessibility and completes an unscored guided flow", focus => {
    const segment = generatePixelSegment({ kind: "ui_event_flow", focus, scenario: "oak-interface", gradeBand: "68" }, { segmentId: "web-ui-" + focus })!;
    const model = uiEventFlowModelSchema.parse(segment.model), onDone = vi.fn();
    expect(pixelTeachingDomain.kinds).toContain("ui_event_flow");
    host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
    act(() => root!.render(<PixelStudio segment={segment} tutor={getTutorShell("pixel")!} interestSlug={null} largeText={false} reducedMotion awaitingNext={false} onDone={onDone} />));
    expect(q("pixel-ui-state")).not.toBeNull();
    expect(q("pixel-ui-event")!.textContent).toBe("");
    expect(q("pixel-ui-focus")!.textContent).toBe("");
    expect(q("pixel-ui-trace")!.querySelectorAll("code")).toHaveLength(0);
    expect(q("pixel-ui-code")!.hasAttribute("open")).toBe(false); click("pixel-ui-code-toggle"); expect(q("pixel-ui-code")!.hasAttribute("open")).toBe(true);
    for (let i = 1; i < model.beats.length; i++) {
      click("teaching-next");
      expect(q("pixel-ui-preview")!.textContent).toBe(model.beats[i]!.state.derived.snapshot.preview);
    }
    const final = model.beats.at(-1)!.state.derived.snapshot;
    expect(q("pixel-ui-event")!.textContent).toBe(final.event ?? "");
    expect(q("pixel-ui-focus")!.textContent).toBe(final.focusPath.join(" → "));
    expect(q("pixel-ui-memory")!.textContent).toBe(JSON.stringify({ count: final.count, mode: final.mode, status: final.status }));
    click("teaching-skip");
    expect(q("pixel-ui-event")!.textContent).toBe("");
    expect(q("pixel-ui-focus")!.textContent).toBe("");
    expect(q("pixel-ui-trace")!.querySelectorAll("code")).toHaveLength(0);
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
