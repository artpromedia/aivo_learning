// @vitest-environment jsdom
/**
 * HW-AG1-4: Verify zero coordinates, points, strokes, or rendered ink leave
 * through client logs or analytics during a web ScratchpadOverlay turn-in.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => {
    const t = (key: string) => (ns ? `${ns}.${key}` : key);
    t.raw = (key: string) => key;
    return t;
  },
}));

vi.mock("@aivo/overlay-kit", () => ({
  useFocusTrap: () => React.createRef<HTMLDivElement>(),
}));

vi.mock("@aivo/studio-slices/web/access", () => ({
  CommunicationBoard: () => null,
}));

vi.mock("@/components/learner/access/LearnerAccessInputProvider", () => ({
  useLearnerAccessTarget: () => ({ ref: () => {}, isHighlighted: false }),
}));

vi.mock("@/components/learner/access/WordPredictionBar", () => ({
  WordPredictionBar: () => null,
}));

import { ScratchpadOverlay } from "./ScratchpadOverlay";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  window.localStorage.clear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe("HW-AG1-4 web turn-in client stroke privacy (rule H1)", () => {
  it("never logs coordinates, points, or strokes to console during a full turn-in", async () => {
    const spies = [
      vi.spyOn(console, "log").mockImplementation(() => {}),
      vi.spyOn(console, "info").mockImplementation(() => {}),
      vi.spyOn(console, "warn").mockImplementation(() => {}),
      vi.spyOn(console, "error").mockImplementation(() => {}),
      vi.spyOn(console, "debug").mockImplementation(() => {}),
    ];

    const turnInClient = {
      createSession: vi.fn(async () => ({ sessionId: "sp-wpriv", pageId: "pg-wpriv" })),
      autosave: vi.fn(async () => ({ accepted: true })),
      submit: vi.fn(async () => ({
        submitted: true,
        artifactId: "art-wpriv",
        artifactRevision: 1,
        recognitionId: "rec-wpriv",
      })),
      confirm: vi.fn(async () => ({ confirmed: true })),
    };

    await act(async () => {
      root.render(
        <ScratchpadOverlay
          sessionId="ls-wpriv"
          learnerId="learner-wpriv"
          stepId="step-wpriv"
          workMode="show_work"
          turnInEnabled
          turnInClient={turnInClient}
          reducedMotion
          onTurnIn={vi.fn()}
          onClose={vi.fn()}
        />,
      );
    });

    const canvas = container.querySelector('[data-testid="turnin-canvas"]') as SVGSVGElement;
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 500,
      height: 360,
      right: 500,
      bottom: 360,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const make = (type: string, x: number, y: number) => {
      const ev = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, buttons: type === "pointerup" ? 0 : 1 });
      Object.defineProperty(ev, "pointerId", { value: 1 });
      Object.defineProperty(ev, "pointerType", { value: "pen" });
      Object.defineProperty(ev, "pressure", { value: 0.65 });
      return ev;
    };

    act(() => {
      canvas.dispatchEvent(make("pointerdown", 317, 149));
      canvas.dispatchEvent(make("pointermove", 411, 203));
      canvas.dispatchEvent(make("pointerup", 411, 203));
    });

    await act(async () => {
      (container.querySelector('[data-testid="turnin-submit"]') as HTMLButtonElement).click();
      await Promise.resolve();
    });

    const answerInput = container.querySelector('[data-testid="turnin-answer"]') as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(answerInput, "3/4");
      answerInput.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      (container.querySelector('[data-testid="turnin-confirm"]') as HTMLButtonElement).click();
      await Promise.resolve();
    });

    const allLogged = spies
      .flatMap((s) => s.mock.calls)
      .map((args) => args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "))
      .join("\n");

    expect(allLogged).not.toContain("317");
    expect(allLogged).not.toContain("149");
    expect(allLogged).not.toContain("411");
    expect(allLogged).not.toContain("203");
    expect(allLogged).not.toContain('"strokes"');
    expect(allLogged).not.toContain('"points"');
    expect(allLogged).not.toContain("data:image");
  });
});
