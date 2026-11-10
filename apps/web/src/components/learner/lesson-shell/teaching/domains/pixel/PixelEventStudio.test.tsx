// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getTutorShell } from "@aivo/lesson-shell";
import { generatePixelSegment } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/pixel.js";
import { blockEventsModelSchema } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-event-model.js";
import { EVENT_FOCUSES } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-event-scenarios.js";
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
describe("pixel event studio", () => {
  it.each(EVENT_FOCUSES)("%s renders hats, blocks, sprite and an unscored guided flow", focus => {
    const segment = generatePixelSegment({ kind: "block_events", focus, scenario: "garden-bells", gradeBand: "prek2" }, { segmentId: "web-events-" + focus })!;
    const model = blockEventsModelSchema.parse(segment.model), onDone = vi.fn();
    expect(pixelTeachingDomain.kinds).toContain("block_events");
    host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
    act(() => root!.render(<PixelStudio segment={segment} tutor={getTutorShell("pixel")!} interestSlug={null} largeText={false} reducedMotion awaitingNext={false} onDone={onDone} />));
    expect(q("pixel-event-state")).not.toBeNull();
    expect(q("pixel-sprite")!.textContent).toContain(model.beats[0]!.state.derived.sprite.square);
    expect(host.textContent).toContain("when tap");
    expect(host.textContent).toContain("repeat");
    expect(host.textContent).toContain("else");
    expect(q("pixel-event-console")!.textContent).toBe("");
    click("teaching-next");
    expect(q("pixel-event-trace")!.textContent).toContain("print stars");
    expect(host.querySelector('[aria-current="step"]')).not.toBeNull();
    click("teaching-skip");
    expect(q("pixel-event-console")!.textContent).toBe("");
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
