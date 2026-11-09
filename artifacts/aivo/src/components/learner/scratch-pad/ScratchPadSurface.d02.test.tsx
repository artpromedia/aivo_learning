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
    initialSnapshot,
    sessionId,
    onSubmit,
  }: {
    disabled?: boolean;
    initialSnapshot?: { strokes: unknown[]; objects: unknown[] };
    sessionId: string;
    onSubmit: (snapshot: unknown, stats: { strokeCount: number; objectCount: number; durationMs: number }) => void;
  }) => (
    <div
      data-testid="scratchpad-canvas"
      data-disabled={String(Boolean(disabled))}
      data-session-id={sessionId}
      data-initial-snapshot={initialSnapshot ? JSON.stringify(initialSnapshot) : ""}
    >
      <button
        type="button"
        data-testid="scratchpad-submit"
        disabled={disabled}
        onClick={() =>
          onSubmit(
            {
              strokes: [],
              objects: [
                {
                  id: "work-shape",
                  kind: "shape",
                  x: 12,
                  y: 14,
                  width: 20,
                  height: 20,
                  value: "square",
                  createdAt: "2026-01-01T00:00:00.000Z",
                },
              ],
            },
            { strokeCount: 0, objectCount: 1, durationMs: 100 },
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
    data: { submitted: true, duplicate: false, artifactId: "artifact-1", description: "7 + 2 = 9", recognition: { confidenceBand: "uncertain" } },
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

  it("opens a fresh session and preserves the canvas snapshot for a corrected retry", async () => {
    createScratchPadSession
      .mockResolvedValueOnce({
        status: "success",
        data: { session: { id: "session-1", template: "blank" }, pageId: "page-1", adaptation: {} },
      })
      .mockResolvedValueOnce({
        status: "success",
        data: { session: { id: "session-2", template: "blank" }, pageId: "page-2", adaptation: {} },
      });
    submitScratchPad
      .mockResolvedValueOnce({
        status: "success",
        data: { submitted: true, duplicate: false, artifactId: "artifact-1", description: "first reading", recognition: { confidenceBand: "uncertain" } },
      })
      .mockResolvedValueOnce({
        status: "success",
        data: { submitted: true, duplicate: false, artifactId: "artifact-2", description: "updated work", recognition: { confidenceBand: "recognized" } },
      });
    await render();
    await submit();

    const fix = [...container.querySelectorAll("button")].find((button) => button.textContent?.includes(".fix"));
    expect(fix).toBeTruthy();
    await act(async () => {
      (fix as HTMLButtonElement).click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.querySelector('[data-testid="d02-recognition-confirm"]')).toBeNull();
    expect(container.querySelector('[data-testid="scratchpad-canvas"]')?.getAttribute("data-disabled")).toBe("false");
    expect(createScratchPadSession).toHaveBeenCalledTimes(2);
    expect(container.querySelector('[data-testid="scratchpad-canvas"]')?.getAttribute("data-session-id")).toBe(
      "session-2",
    );
    const restoredSnapshot = container
      .querySelector('[data-testid="scratchpad-canvas"]')
      ?.getAttribute("data-initial-snapshot");
    expect(restoredSnapshot).toContain('"id":"work-shape"');
    expect(restoredSnapshot).toContain('"value":"square"');

    await submit();
    expect(submitScratchPad).toHaveBeenNthCalledWith(1, "session-1");
    expect(submitScratchPad).toHaveBeenNthCalledWith(2, "session-2");
    expect(onCapture.mock.calls[0][0]).toMatchObject({
      sessionId: "session-2",
      recognitionBand: "recognized",
    });
  });

  it.each(["not_recognized", "human_review_recommended"] as const)(
    "offers retry or unchanged submission for %s recognition",
    async (confidenceBand) => {
      submitScratchPad.mockResolvedValue({
        status: "success",
        data: { submitted: true, duplicate: false, artifactId: "artifact-1", description: "drawing", recognition: { confidenceBand } },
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
        recognitionBand: confidenceBand,
        description: "drawing",
      });
    },
  );

  it("keeps a failed submission editable and retries the same session and snapshot", async () => {
    submitScratchPad
      .mockResolvedValueOnce({ status: "error", error: { code: "offline" } })
      .mockResolvedValueOnce({
        status: "success",
        data: { submitted: true, duplicate: false, artifactId: "artifact-1", description: "saved", recognition: { confidenceBand: "recognized" } },
      });
    await render();
    await submit();

    const alert = container.querySelector('[data-testid="d02-scratch-submit-failed"]');
    expect(alert?.getAttribute("role")).toBe("alert");
    expect(alert?.textContent).toContain("redteamD02.scratchPad.submitFailed");
    expect(onCapture).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="scratchpad-canvas"]')?.getAttribute("data-disabled")).toBe("false");

    const retry = [...alert!.querySelectorAll("button")].find((button) => button.textContent?.includes(".tryAgain"));
    expect(retry).toBeTruthy();
    await act(async () => {
      (retry as HTMLButtonElement).click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(submitScratchPad).toHaveBeenNthCalledWith(1, "session-1");
    expect(submitScratchPad).toHaveBeenNthCalledWith(2, "session-1");
    expect(onCapture).toHaveBeenCalledWith(expect.objectContaining({
      kind: "scratch_pad",
      sessionId: "session-1",
      strokeCount: 0,
      objectCount: 1,
      inkStrokes: [],
    }));
  });

  it("shows not-checked for a successful submit without recognition and sends no band", async () => {
    submitScratchPad.mockResolvedValue({
      status: "success",
      data: { submitted: true, duplicate: false, artifactId: "artifact-1", description: "unverified description", recognition: null },
    });
    await render();
    await submit();

    const panel = container.querySelector('[data-testid="d02-scratch-not-checked"]');
    expect(panel?.getAttribute("role")).toBe("group");
    expect(panel?.textContent).toContain("redteamD02.scratchPad.notChecked");
    expect(panel?.textContent).not.toContain("unverified description");
    const send = [...panel!.querySelectorAll("button")].find((button) => button.textContent?.includes(".sendToTutor"));
    await act(async () => (send as HTMLButtonElement).click());

    const capture = onCapture.mock.calls[0][0] as Extract<StageSurfaceResponse, { kind: "scratch_pad" }>;
    expect(capture.sessionId).toBe("session-1");
    expect(capture.description).toBe("unverified description");
    expect(capture).not.toHaveProperty("recognitionBand");
  });

  it("treats duplicate submits as saved but not checked", async () => {
    submitScratchPad.mockResolvedValue({
      status: "success",
      data: { submitted: true, duplicate: true, artifactId: "artifact-1" },
    });
    await render();
    await submit();

    expect(container.querySelector('[data-testid="d02-scratch-not-checked"]')?.textContent).toContain(
      "redteamD02.scratchPad.notChecked",
    );
    expect(onCapture).not.toHaveBeenCalled();
  });

  it("offers a not-saved choice in local mode and sends no session or recognition band", async () => {
    createScratchPadSession.mockResolvedValue({ status: "error", error: { code: "offline" } });
    await render();
    await submit();

    const panel = container.querySelector('[data-testid="d02-scratch-not-saved"]');
    expect(panel?.textContent).toContain("redteamD02.scratchPad.notSaved");
    const send = [...panel!.querySelectorAll("button")].find((button) => button.textContent?.includes(".sendToTutor"));
    await act(async () => (send as HTMLButtonElement).click());

    const capture = onCapture.mock.calls[0][0] as Extract<StageSurfaceResponse, { kind: "scratch_pad" }>;
    expect(capture).not.toHaveProperty("sessionId");
    expect(capture).not.toHaveProperty("recognitionBand");
    expect(submitScratchPad).not.toHaveBeenCalled();
  });
});
