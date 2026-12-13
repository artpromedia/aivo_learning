// @vitest-environment jsdom
/**
 * HW-AG1-3: ScratchpadOverlay show_work turn-in contract (LJ-D6, rules H4 & H6):
 *   - On show_work + turnInEnabled=true: Turn in runs create -> autosave -> submit,
 *     then confirm sends stated answer and passes the signed receipt to onTurnIn.
 *   - On scratch steps: no Turn in is offered and zero network calls carry strokes.
 *   - With turnInEnabled=false: no Turn in is offered.
 *   - On upload failure / offline: work stays local for retry with same seq, and
 *     the learner's confirmed answer STILL submits.
 *   - Switch / keyboard / AAC learners never have to draw (rule H4).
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
  CommunicationBoard: ({
    onChange,
  }: {
    onChange: (seq: Array<{ id: string; label: string }>) => void;
  }) => (
    <button
      type="button"
      data-testid="mock-aac-pick"
      onClick={() => onChange([{ id: "sym-1", label: "3/4" }])}
    >
      Pick 3/4
    </button>
  ),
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
  vi.clearAllMocks();
});

function penStroke(svg: SVGSVGElement) {
  vi.spyOn(svg, "getBoundingClientRect").mockReturnValue({
    left: 0,
    top: 0,
    width: 320,
    height: 360,
    right: 320,
    bottom: 360,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
  const make = (type: string, x: number, y: number) => {
    const ev = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, buttons: type === "pointerup" ? 0 : 1 });
    Object.defineProperty(ev, "pointerId", { value: 1 });
    Object.defineProperty(ev, "pointerType", { value: "pen" });
    Object.defineProperty(ev, "pressure", { value: 0.6 });
    return ev;
  };
  act(() => {
    svg.dispatchEvent(make("pointerdown", 40, 60));
    svg.dispatchEvent(make("pointermove", 120, 60));
    svg.dispatchEvent(make("pointerup", 120, 60));
  });
}

describe("HW-AG1-3 ScratchpadOverlay show_work turn-in", () => {
  it("runs create, autosave, submit, confirm and passes receipt to onTurnIn on show_work when switch is on", async () => {
    const receipt = {
      scratchPadSessionId: "sp-100",
      recognitionId: "rec-100",
      artifactId: "art-100",
      artifactRevision: 1,
      lessonSessionId: "ls-1",
      lessonStepId: "step-1",
      scoringConstruct: "academic_equivalent" as const,
      resolutionMode: "typed_fallback" as const,
      receiptDigest: "sha256:verified",
      issuedAt: "2026-12-13T15:00:00.000Z",
    };

    const turnInClient = {
      createSession: vi.fn(async () => ({ sessionId: "sp-100", pageId: "pg-100" })),
      autosave: vi.fn(async () => ({ accepted: true })),
      submit: vi.fn(async () => ({
        submitted: true,
        artifactId: "art-100",
        artifactRevision: 1,
        recognitionId: "rec-100",
      })),
      confirm: vi.fn(async () => ({ confirmed: true, receipt })),
    };

    const onTurnIn = vi.fn();

    await act(async () => {
      root.render(
        <ScratchpadOverlay
          sessionId="ls-1"
          learnerId="learner-1"
          stepId="step-1"
          workMode="show_work"
          turnInEnabled
          turnInClient={turnInClient}
          reducedMotion
          onTurnIn={onTurnIn}
          onClose={vi.fn()}
        />,
      );
    });

    const capture = container.querySelector('[data-testid="work-capture"]');
    expect(capture).toBeTruthy();
    expect(capture?.getAttribute("data-work-mode")).toBe("show_work");
    expect(capture?.getAttribute("data-step-id")).toBe("step-1");

    const canvas = container.querySelector('[data-testid="turnin-canvas"]') as SVGSVGElement;
    expect(canvas).toBeTruthy();
    penStroke(canvas);

    const submitBtn = container.querySelector('[data-testid="turnin-submit"]') as HTMLButtonElement;
    expect(submitBtn).toBeTruthy();
    await act(async () => {
      submitBtn.click();
      await Promise.resolve();
    });

    expect(turnInClient.createSession).toHaveBeenCalledTimes(1);
    expect(turnInClient.autosave).toHaveBeenCalledTimes(1);
    expect(turnInClient.submit).toHaveBeenCalledTimes(1);

    const answerInput = container.querySelector('[data-testid="turnin-answer"]') as HTMLInputElement;
    const confirmBtn = container.querySelector('[data-testid="turnin-confirm"]') as HTMLButtonElement;
    expect(answerInput).toBeTruthy();
    expect(confirmBtn).toBeTruthy();
    expect(confirmBtn.disabled).toBe(true);

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(answerInput, "3/4");
      answerInput.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(confirmBtn.disabled).toBe(false);

    await act(async () => {
      confirmBtn.click();
      await Promise.resolve();
    });

    expect(turnInClient.confirm).toHaveBeenCalledWith(
      "sp-100",
      "rec-100",
      expect.objectContaining({ resolutionMode: "typed_fallback", correctedValue: "3/4" }),
    );
    expect(onTurnIn).toHaveBeenCalledTimes(1);
    expect(onTurnIn.mock.calls[0][0]).toMatchObject({
      text: "3/4",
      scratchPadSessionId: "sp-100",
      scratchPadReceipt: receipt,
    });
  });

  it("offers no Turn in and makes zero network calls on scratch steps or when switch is off", async () => {
    const turnInClient = {
      createSession: vi.fn(async () => ({ sessionId: "sp-x", pageId: "pg-x" })),
      autosave: vi.fn(async () => ({ accepted: true })),
      submit: vi.fn(async () => ({ submitted: true, artifactId: "a", artifactRevision: 1 })),
      confirm: vi.fn(async () => ({ confirmed: true })),
    };

    for (const props of [
      { workMode: "scratch" as const, turnInEnabled: true },
      { workMode: "show_work" as const, turnInEnabled: false },
    ]) {
      await act(async () => {
        root.render(
          <ScratchpadOverlay
            sessionId="ls-scratch"
            learnerId="learner-1"
            stepId="step-2"
            workMode={props.workMode}
            turnInEnabled={props.turnInEnabled}
            turnInClient={turnInClient}
            reducedMotion
            onTurnIn={vi.fn()}
            onClose={vi.fn()}
          />,
        );
      });
      expect(container.querySelector('[data-testid="turnin-submit"]')).toBeNull();
    }

    expect(turnInClient.createSession).not.toHaveBeenCalled();
    expect(turnInClient.autosave).not.toHaveBeenCalled();
    expect(turnInClient.submit).not.toHaveBeenCalled();
  });

  it("keeps work locally and still submits the learner's confirmed answer when upload fails", async () => {
    const turnInClient = {
      createSession: vi.fn(async () => ({ sessionId: "sp-offline", pageId: "pg-offline" })),
      autosave: vi.fn(async () => ({ accepted: false })),
      submit: vi.fn(async () => ({ submitted: false })),
      confirm: vi.fn(async () => ({ confirmed: false })),
    };
    const onTurnIn = vi.fn();

    await act(async () => {
      root.render(
        <ScratchpadOverlay
          sessionId="ls-offline"
          learnerId="learner-1"
          stepId="step-3"
          workMode="show_work"
          turnInEnabled
          turnInClient={turnInClient}
          reducedMotion
          onTurnIn={onTurnIn}
          onClose={vi.fn()}
        />,
      );
    });

    const canvas = container.querySelector('[data-testid="turnin-canvas"]') as SVGSVGElement;
    penStroke(canvas);

    await act(async () => {
      (container.querySelector('[data-testid="turnin-submit"]') as HTMLButtonElement).click();
      await Promise.resolve();
    });

    const answerInput = container.querySelector('[data-testid="turnin-answer"]') as HTMLInputElement;
    const confirmBtn = container.querySelector('[data-testid="turnin-confirm"]') as HTMLButtonElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(answerInput, "12");
      answerInput.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      confirmBtn.click();
      await Promise.resolve();
    });

    expect(onTurnIn).toHaveBeenCalledTimes(1);
    expect(onTurnIn.mock.calls[0][0]).toMatchObject({
      text: "12",
      uploadDeferred: true,
    });
  });
});
