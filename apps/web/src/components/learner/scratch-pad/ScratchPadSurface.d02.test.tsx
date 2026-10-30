// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRoot, type Root } from "react-dom/client";
import type { RenderableStageBeat, StageSurfaceResponse } from "@/lib/tutor-stage/beatAdapter";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { createScratchPadSession, submitScratchPad } = vi.hoisted(() => ({
  createScratchPadSession: vi.fn(),
  submitScratchPad: vi.fn(),
}));

vi.mock("next-intl", () => ({
  useTranslations: (namespace?: string) => (key: string, values?: Record<string, unknown>) => {
    const full = namespace ? `${namespace}.${key}` : key;
    return values ? `${full}:${JSON.stringify(values)}` : full;
  },
}));

vi.mock("@aivo/learner-ui", () => ({
  UnavailableCard: () => null,
}));

vi.mock("@/lib/api", () => ({
  createScratchPadSession: (...args: unknown[]) => createScratchPadSession(...args),
  autosaveScratchPad: vi.fn(async () => ({ status: "success", data: {} })),
  submitScratchPad: (...args: unknown[]) => submitScratchPad(...args),
}));

vi.mock("./ScratchPadCanvas", () => ({
  ScratchPadCanvas: ({
    disabled,
    onSubmit,
  }: {
    disabled?: boolean;
    onSubmit: (snapshot: unknown, stats: { strokeCount: number; objectCount: number; durationMs: number }) => void;
  }) => (
    <div data-testid="scratchpad-canvas" data-disabled={String(Boolean(disabled))}>
      <button
        type="button"
        data-testid="scratchpad-submit"
        disabled={disabled}
        onClick={() =>
          onSubmit(
            { strokes: [], objects: [] },
            { strokeCount: 1, objectCount: 0, durationMs: 100 },
          )
        }
      >
        Submit work
      </button>
    </div>
  ),
}));

import { ScratchPadSurface } from "./ScratchPadSurface";

const beat = {
  id: "beat-d02",
  narration: "Draw your work.",
  surface: {
    id: "surface-d02",
    type: "scratchpad",
    prompt: "Show your work.",
    accessibility: { altText: "Scratch pad", reduceMotionSafe: true, keyboardAlternative: true },
  },
  renderMode: "scratchpad",
  validationIssues: [],
  isFallback: false,
} as unknown as RenderableStageBeat;

let container: HTMLDivElement;
let root: Root;
let onCapture: ReturnType<typeof vi.fn>;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  onCapture = vi.fn();
  createScratchPadSession.mockResolvedValue({
    status: "success",
    data: { session: { id: "session-1", template: "blank" }, pageId: "page-1", adaptation: {} },
  });
  submitScratchPad.mockResolvedValue({
    status: "success",
    data: { description: "7 + 2 = 9", recognition: { confidenceBand: "uncertain" } },
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

async function render() {
  act(() => {
    root.render(<ScratchPadSurface beat={beat} learnerId="learner-1" onCapture={onCapture} />);
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function submit() {
  const button = container.querySelector('[data-testid="scratchpad-submit"]') as HTMLButtonElement;
  await act(async () => button.click());
}

describe("ScratchPadSurface recognition confirmation", () => {
  it("waits for learner confirmation and passes the uncertain band unchanged", async () => {
    await render();
    await submit();

    const panel = container.querySelector('[data-testid="d02-recognition-confirm"]');
    expect(panel?.getAttribute("role")).toBe("group");
    expect(document.activeElement).toBe(panel);
    expect(panel?.textContent).toContain("7 + 2 = 9");
    expect(onCapture).not.toHaveBeenCalled();

    const yes = [...container.querySelectorAll("button")].find((button) => button.textContent?.includes(".yes"));
    expect(yes).toBeTruthy();
    await act(async () => (yes as HTMLButtonElement).click());

    const capture = onCapture.mock.calls[0][0] as StageSurfaceResponse;
    expect(capture).toMatchObject({
      kind: "scratch_pad",
      recognitionBand: "uncertain",
      description: "7 + 2 = 9",
      inkStrokes: [],
    });
  });

  it("returns to the editable canvas when the learner chooses to fix the reading", async () => {
    await render();
    await submit();

    const fix = [...container.querySelectorAll("button")].find((button) => button.textContent?.includes(".fix"));
    expect(fix).toBeTruthy();
    await act(async () => (fix as HTMLButtonElement).click());

    expect(container.querySelector('[data-testid="d02-recognition-confirm"]')).toBeNull();
    expect(container.querySelector('[data-testid="scratchpad-canvas"]')?.getAttribute("data-disabled")).toBe("false");
    expect(onCapture).not.toHaveBeenCalled();
  });

  it("offers retry or unchanged submission for unreadable recognition", async () => {
    submitScratchPad.mockResolvedValue({
      status: "success",
      data: { description: "drawing", recognition: { confidenceBand: "not_recognized" } },
    });
    await render();
    await submit();

    const panel = container.querySelector('[data-testid="d02-recognition-confirm"]');
    expect(panel?.textContent).toContain("redteamD02.scratchPad.unreadable");
    expect([...panel!.querySelectorAll("button")].map((button) => button.textContent)).toEqual([
      "redteamD02.scratchPad.tryAgain",
      "redteamD02.scratchPad.sendAsIs",
    ]);
    const send = [...panel!.querySelectorAll("button")][1];
    await act(async () => send.click());
    expect((onCapture.mock.calls[0][0] as StageSurfaceResponse)).toMatchObject({
      recognitionBand: "not_recognized",
      description: "drawing",
    });
  });
});
