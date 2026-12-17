// @vitest-environment jsdom
/**
 * InkPanel regression tests:
 * Retains free-draw canvas AND provides a keyboard/switch-accessible equivalent
 * mode (place/remove labeled shape markers, describe drawing, live SR summary).
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";
import { InkPanel } from "./InkPanel";

const TUTOR = {
  slug: "muse" as never,
  name: "Muse",
  emoji: "🎨",
  subject: "Art",
  color: "#DB2777",
  tint: "#FDF2F8",
  border: "#FBCFE8",
  promise: "",
  shell: "Art studio",
};

const SCENE = {
  id: "ink-1",
  primitive: "ink" as const,
  prompt: "Draw a starry night sky",
  greet: "Draw or build your night sky!",
  answer: { kind: "none" as const },
};

describe("InkPanel — free-draw canvas + keyboard/switch accessible equivalent", () => {
  let rendered: IntlRender | null = null;

  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  });

  afterEach(() => {
    rendered?.unmount();
    rendered = null;
    vi.unstubAllGlobals();
  });

  it("retains the free-draw canvas and completes equivalently via keyboard/switch marker builder and description", async () => {
    const onSubmit = vi.fn();
    const sound = { cue: vi.fn(), count: vi.fn(), note: vi.fn() };

    rendered = await renderWithIntl(
      <InkPanel scene={SCENE as never} tutor={TUTOR} awaitingNext={false} sound={sound} onSubmit={onSubmit} />,
    );

    // Free-draw canvas is always retained
    expect(rendered.container.querySelector("canvas")).toBeTruthy();

    // Switch to keyboard & switch builder mode
    const toggle = rendered.container.querySelector('[data-testid="ink-accessible-toggle"]') as HTMLButtonElement;
    await act(async () => {
      toggle.click();
    });
    expect(rendered.container.querySelector('[data-testid="ink-equivalent-mode"]')).toBeTruthy();

    // Choose Star + Left and place marker
    await act(async () => {
      (rendered!.container.querySelector('[data-testid="ink-shape-star"]') as HTMLButtonElement).click();
    });
    await act(async () => {
      (rendered!.container.querySelector('[data-testid="ink-pos-left"]') as HTMLButtonElement).click();
    });
    await act(async () => {
      (rendered!.container.querySelector('[data-testid="ink-place-marker"]') as HTMLButtonElement).click();
    });

    // Live SR summary announces placed marker
    const summary = rendered.container.querySelector('[data-testid="ink-sr-summary"]')!;
    expect(summary.textContent).toContain("Star at Left");
    expect(rendered.container.querySelector('[data-testid="ink-placed-marker-star"]')).toBeTruthy();

    // Describe the drawing
    const textarea = rendered.container.querySelector('[data-testid="ink-description-input"]') as HTMLTextAreaElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
    await act(async () => {
      setter.call(textarea, "A bright star on the left side of the night sky");
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(summary.textContent).toContain("A bright star on the left side of the night sky");

    // Submit preserves equivalent drawing response (and carries no tutor display name)
    expect(rendered.container.textContent).not.toContain("Muse");
    const doneBtn = [...rendered.container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Done, check my work"),
    ) as HTMLButtonElement;
    await act(async () => {
      doneBtn.click();
    });

    expect(onSubmit).toHaveBeenCalledWith(
      {
        sceneResponse: {
          mode: "accessible_equivalent",
          markers: [{ shape: "star", position: "left" }],
          description: "A bright star on the left side of the night sky",
          strokes: 0,
        },
      },
      { hintsUsed: 0 },
    );
  });
});
