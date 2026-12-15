// @vitest-environment jsdom
/**
 * Platform Wave 1 follow-up: TutorSurfaceRenderer and SurfaceReceiptReview must
 * accept confirmed `correct: null` receipts with `outcome: "participation"` or
 * `"unreadable"` and `receiptId: null` (DV1-2 / DV1-4 contract).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { TutorStageBeat } from "@/lib/contracts/types";
import { normalizeStageBeats } from "@/lib/tutor-stage/beatAdapter";
import { TutorSurfaceRenderer } from "./TutorSurfaceRenderer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next-intl", () => ({
  useTranslations: () => {
    const t = (key: string) => key;
    t.raw = (key: string) => key;
    return t;
  },
}));

const servedSurfaceId = "b886a0a0-0000-4000-8000-000000000099";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  localStorage.clear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("TutorSurfaceRenderer correct:null surface receipts", () => {
  it("renders participation evidence when server returns confirmed correct:null with receiptId:null", async () => {
    const fetchMock = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}"));
      return Promise.resolve(
        new Response(
          JSON.stringify({
            servedSurfaceId,
            operationId: body.operationId,
            surfaceId: "surface-1",
            learnerId: "learner-1",
            sessionId: "session-1",
            tutorKey: "nova",
            receiptId: null,
            correct: null,
            outcome: "participation",
            participation: "engaged",
            score: 0,
            feedback: "Work recorded",
            misconceptions: [],
            mode: "process",
            verdict: "confirmed",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const [beat] = normalizeStageBeats(
      [
        {
          id: "beat-1",
          type: "math_expression",
          narration: "Show your thinking.",
          prompt: "Write a fraction",
          surface: {
            id: "surface-1",
            type: "math_expression",
            prompt: "Write a fraction",
            scoring: { mode: "process" },
          },
        } as unknown as TutorStageBeat,
      ],
      [{ surfaceId: "surface-1", servedSurfaceId }],
    );

    const onCapture = vi.fn();
    await act(async () => {
      root.render(
        <TutorSurfaceRenderer
          beat={beat}
          onCapture={onCapture}
          context={{
            learnerId: "learner-1",
            lessonSessionId: "session-1",
            tutorKey: "nova",
            actorId: "learner-1",
            actorRole: "LEARNER",
            tenantId: "tenant-1",
          }}
        />,
      );
    });

    const input = container.querySelector("input") as HTMLInputElement;
    expect(input).toBeTruthy();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(input, "3/4");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const form = container.querySelector("form") as HTMLFormElement;
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    const review = container.querySelector('[data-testid="surface-receipt-review"]');
    expect(review).toBeTruthy();
    expect(review!.textContent).toContain("participation");
    expect(review!.textContent).toContain("Work recorded");
    expect(review!.textContent).not.toContain("unknown");
  });
});
