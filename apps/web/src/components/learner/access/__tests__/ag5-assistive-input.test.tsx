// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  GAZE_FRAME_EVENT,
  HEAD_POINTER_FRAME_EVENT,
  LearnerAccessInputProvider,
  useLearnerAccessTarget,
} from "../LearnerAccessInputProvider";
import { WordPredictionBar } from "../WordPredictionBar";
import { applyWordPrediction, predictWords } from "@/lib/a11y/wordPrediction";
import {
  freshLabel,
  freshNames,
  responseCue,
} from "../../../../../../../packages/studio-slices/src/core/servedPresentation";
import {
  CommunicationBoard,
  StudioAccessRegion,
  StudioCommunicationContext,
} from "@aivo/studio-slices/web/access";
import { ScratchpadOverlay } from "@/components/learner/lesson-shell/ScratchpadOverlay";
import { TodayPlanCard } from "@/components/learner/today/TodayPlanCard";
import type { TodayPlanItemVM } from "@aivo/adaptive-states";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: (ns?: string) => (key: string) => {
    const map: Record<string, string> = {
      "learner.lesson.wordPrediction.label": "Word suggestions",
      "learner.lesson.scratchpadTitle": "Scratchpad",
      "learner.lesson.scratchpadHint": "Work it out here",
      "learner.lesson.scratchpadNote": "Saved on this device",
      "learner.lesson.scratchpadDone": "Done",
      "learner.lesson.scratchpadTurnIn.modeLabel": "Scratchpad input mode",
      "learner.lesson.scratchpadTurnIn.drawTab": "Draw",
      "learner.lesson.scratchpadTurnIn.keyboardTab": "Type",
      "learner.lesson.scratchpadTurnIn.aacTab": "AAC board",
      "learner.lesson.scratchpadTurnIn.keyboardLabel": "Write your work",
      "learner.lesson.scratchpadTurnIn.keyboardPlaceholder": "Type your work to turn in...",
      "learner.lesson.scratchpadTurnIn.submit": "Turn in work",
      "learner.lesson.scratchpadTurnIn.turnedIn": "Your work was sent.",
      "learner.lesson.scratchpadTurnIn.drawingFallback": "Scratchpad drawing",
      "learner.today.start": "Start",
      "learner.today.resume": "Keep going",
      "learner.today.whyThis": "Why this?",
      "learner.today.kinds.due": "Classwork",
      "learner.today.required": "Required",
      "learner.today.metaLineNoMinutes": "With Astra",
    };
    const full = ns ? `${ns}.${key}` : key;
    return map[full] ?? full;
  },
}));

vi.mock("@aivo/learner-ui", () => ({
  CanvasInk: () => <div data-testid="mock-canvas-ink" />,
  TutorAvatar: ({ name }: { name: string }) => <span data-testid="mock-avatar">{name}</span>,
}));

vi.mock("@aivo/overlay-kit", () => ({
  useFocusTrap: () => React.useRef<HTMLDivElement | null>(null),
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  vi.useRealTimers();
});

function DwellBox({
  id,
  label,
  onActivate,
}: {
  id: string;
  label: string;
  onActivate: () => void;
}) {
  const access = useLearnerAccessTarget(id, label, onActivate, true);
  return (
    <button
      ref={(el) => {
        if (el) {
          el.getBoundingClientRect = () =>
            ({
              left: 100,
              top: 100,
              right: 220,
              bottom: 160,
              width: 120,
              height: 60,
              x: 100,
              y: 100,
              toJSON: () => ({}),
            }) as DOMRect;
        }
        access.ref(el);
      }}
      type="button"
      data-testid={id}
      data-aac-highlighted={access.isHighlighted ? "true" : undefined}
      data-dwell-active={access.isDwelling ? "true" : undefined}
      onClick={onActivate}
    >
      {label}
    </button>
  );
}

describe("AG5 (AT2) — Studio AAC symbol board wording & board language", () => {
  it("replaces 'Words or AAC' with symbol board wording in servedPresentation", () => {
    expect(freshNames.text).not.toContain("Words or AAC");
    expect(freshNames.text).toBe("Symbol board or keyboard");
    expect(
      freshLabel("text", {
        inputModes: ["aac"],
        focusMode: false,
        chunkSize: 0,
      } as never),
    ).toBe("Symbol board");
    expect(
      freshLabel("text", {
        inputModes: ["aac", "type"],
        focusMode: false,
        chunkSize: 0,
      } as never),
    ).toBe("Symbol board or keyboard");
    expect(responseCue("compose", ["aac", "type"])).toContain("symbol board");
  });

  it("renders CommunicationBoard in the board's own language from StudioCommunicationContext", () => {
    const onChange = vi.fn();
    act(() => {
      root.render(
        <StudioCommunicationContext.Provider
          value={{
            locale: "es",
            aac: true,
            saved: [{ id: "hola", label: "hola" }],
          }}
        >
          <CommunicationBoard fringe={[]} sequence={[]} onChange={onChange} />
        </StudioCommunicationContext.Provider>,
      );
    });

    const board = container.querySelector('[data-aac-board-locale="es"]');
    expect(board).not.toBeNull();
    expect(board?.getAttribute("lang")).toBe("es");
    const tile = container.querySelector<HTMLButtonElement>('[data-aac-symbol-id="hola"]');
    expect(tile).not.toBeNull();
    act(() => {
      tile!.click();
    });
    expect(onChange).toHaveBeenCalledWith([{ id: "hola", label: "hola" }]);
  });
});

describe("AG5 (AT3) — Eye-gaze dwell, head-pointer, and 1-/2-switch scanning across Today & learner controls", () => {
  it("activates a target via @aivo/aac-bridge eye-gaze DwellClickController after profile dwellMs", () => {
    const onActivate = vi.fn();
    act(() => {
      root.render(
        <LearnerAccessInputProvider
          inputMethodOverride="eye_gaze"
          dwellMsOverride={800}
          enabledOverride
        >
          <DwellBox id="gaze-target-1" label="Start math" onActivate={onActivate} />
        </LearnerAccessInputProvider>,
      );
    });

    for (const t of [1000, 1200, 1400, 1600]) {
      act(() => {
        window.dispatchEvent(
          new CustomEvent(GAZE_FRAME_EVENT, {
            detail: { x: 150, y: 120, t, confidence: 0.95, present: true },
          }),
        );
      });
    }
    expect(onActivate).not.toHaveBeenCalled();

    act(() => {
      window.dispatchEvent(
        new CustomEvent(GAZE_FRAME_EVENT, {
          detail: { x: 150, y: 120, t: 1850, confidence: 0.95, present: true },
        }),
      );
    });
    expect(onActivate).toHaveBeenCalledTimes(1);
  });

  it("activates a target via @aivo/aac-bridge HeadPointerController after profile dwellMs", () => {
    const onActivate = vi.fn();
    act(() => {
      root.render(
        <LearnerAccessInputProvider
          inputMethodOverride="head_pointer"
          dwellMsOverride={900}
          enabledOverride
        >
          <DwellBox id="head-target-1" label="Open Calm" onActivate={onActivate} />
        </LearnerAccessInputProvider>,
      );
    });

    for (const [x, y, t] of [
      [150, 120, 2000],
      [152, 122, 2200],
      [151, 121, 2400],
      [150, 120, 2600],
      [151, 121, 2800],
    ] as const) {
      act(() => {
        window.dispatchEvent(
          new CustomEvent(HEAD_POINTER_FRAME_EVENT, {
            detail: { x, y, t, present: true },
          }),
        );
      });
    }
    expect(onActivate).not.toHaveBeenCalled();

    act(() => {
      window.dispatchEvent(
        new CustomEvent(HEAD_POINTER_FRAME_EVENT, {
          detail: { x: 151, y: 121, t: 2950, present: true },
        }),
      );
    });
    expect(onActivate).toHaveBeenCalledTimes(1);
  });

  it("supports 2-switch step scanning on TodayPlanCard without timer drift", () => {
    vi.useFakeTimers();
    const onStart = vi.fn();
    const onWhy = vi.fn();
    const item = {
      id: "plan-1",
      kind: "due",
      itemState: "available",
      required: true,
      title: "Fractions Practice",
      href: "/learner/stage/math",
      whyThis: { summary: "Matches your goal" },
      tutor: { id: "math", name: "Astra", tint: "#EDE9FE", subjectLabel: "Math" },
    } as unknown as TodayPlanItemVM;

    act(() => {
      root.render(
        <LearnerAccessInputProvider
          inputMethodOverride="switch_2"
          scanDelayMsOverride={500}
          enabledOverride
        >
          <TodayPlanCard item={item} onStart={onStart} onWhyThis={onWhy} primary />
        </LearnerAccessInputProvider>,
      );
    });

    // Wait past scanDelayMs: switch_2 must NOT drift on its own timer.
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    const firstHighlighted = container.querySelector('[data-aac-highlighted="true"]');
    // P4: the learner card has no "Why this?" disclosure, so Start is the
    // first (and only) scan target.
    expect(firstHighlighted?.textContent).toContain("Start");

    // ArrowRight steps the scan; with one target it stays on Start, and Space activates it.
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    const secondHighlighted = container.querySelector('[data-aac-highlighted="true"]');
    expect(secondHighlighted?.textContent).toContain("Start");

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    });
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onStart).toHaveBeenCalledWith(item);
  });
});

describe("AG5 (AT7) — Word prediction and ScratchpadOverlay keyboard/switch/AAC turn-in", () => {
  it("predicts prefix completions prioritizing context words and applies them cleanly", () => {
    const words = predictWords("fra", { contextText: "Compare two fractions on the number line" });
    expect(words[0]).toBe("fractions");
    expect(applyWordPrediction("I think fra", "fractions")).toBe("I think fractions ");

    const nextWords = predictWords("because ", { contextText: "The answer is half" });
    expect(nextWords.length).toBeGreaterThan(0);
    expect(applyWordPrediction("because ", nextWords[0]!)).toBe(`because ${nextWords[0]} `);
  });

  it("renders WordPredictionBar chips and updates typed value on click", () => {
    const onChange = vi.fn();
    act(() => {
      root.render(
        <WordPredictionBar value="ans" onChange={onChange} contextText="Find the answer" />,
      );
    });
    const chip = container.querySelector<HTMLButtonElement>('[data-testid="word-prediction-answer"]');
    expect(chip).not.toBeNull();
    act(() => {
      chip!.click();
    });
    expect(onChange).toHaveBeenCalledWith("answer ");
  });

  it("turns in ScratchpadOverlay work via keyboard with word prediction and via AAC symbol board", () => {
    const onTurnIn = vi.fn();
    act(() => {
      root.render(
        <StudioCommunicationContext.Provider
          value={{ locale: "en", aac: true, saved: [{ id: "done", label: "all done" }] }}
        >
          <ScratchpadOverlay
            sessionId="sess-ag5"
            reducedMotion={false}
            contextText="Find the fraction"
            onTurnIn={onTurnIn}
            onClose={vi.fn()}
          />
        </StudioCommunicationContext.Provider>,
      );
    });

    // Switch to Keyboard tab, type, use prediction, and turn in.
    act(() => {
      container.querySelector<HTMLButtonElement>('[data-testid="scratchpad-mode-keyboard"]')?.click();
    });
    const textarea = container.querySelector<HTMLTextAreaElement>(
      '[data-testid="scratchpad-keyboard-input"]',
    )!;
    expect(textarea).not.toBeNull();
    const nativeSetter = Object.getOwnPropertyDescriptor(
      window.HTMLTextAreaElement.prototype,
      "value",
    )?.set;
    act(() => {
      nativeSetter?.call(textarea, "frac");
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const predChip = container.querySelector<HTMLButtonElement>(
      '[data-testid="word-prediction-fraction"]',
    );
    expect(predChip).not.toBeNull();
    act(() => {
      predChip!.click();
    });
    act(() => {
      container.querySelector<HTMLButtonElement>('[data-testid="scratchpad-turn-in-button"]')?.click();
    });
    expect(onTurnIn).toHaveBeenCalledWith(
      expect.objectContaining({
        text: "fraction",
        inputMode: "type",
      }),
    );

    // Switch to AAC tab, compose a symbol, and turn in via AAC.
    onTurnIn.mockClear();
    act(() => {
      container.querySelector<HTMLButtonElement>('[data-testid="scratchpad-mode-aac"]')?.click();
    });
    const symBtn = container.querySelector<HTMLButtonElement>('[data-aac-symbol-id="done"]');
    expect(symBtn).not.toBeNull();
    act(() => {
      symBtn!.click();
    });
    act(() => {
      container.querySelector<HTMLButtonElement>('[data-testid="scratchpad-turn-in-button"]')?.click();
    });
    expect(onTurnIn).toHaveBeenCalledWith(
      expect.objectContaining({
        text: "all done",
        inputMode: "aac",
        aacSymbols: [{ id: "done", label: "all done" }],
      }),
    );
  });

  it("never fabricates 'Scratchpad drawing' text on drawing-only turn-in, and forwards real strokes only when acceptsStrokes is true", () => {
    window.localStorage.setItem(
      "aivo.lesson-scratchpad.v1.sess-draw-only",
      JSON.stringify({ strokes: [{ color: "#111", width: 3, points: [[0, 0], [10, 10]] }], answerBox: null }),
    );
    const onTurnIn = vi.fn();

    // Non-ink step (acceptsStrokes=false): drawing-only keeps Turn-in disabled and never sends fake text.
    act(() => {
      root.render(
        <ScratchpadOverlay
          sessionId="sess-draw-only"
          reducedMotion={false}
          acceptsStrokes={false}
          onTurnIn={onTurnIn}
          onClose={vi.fn()}
        />,
      );
    });
    const turnInBtn = container.querySelector<HTMLButtonElement>('[data-testid="scratchpad-turn-in-button"]')!;
    expect(turnInBtn.disabled).toBe(true);
    act(() => {
      turnInBtn.click();
    });
    expect(onTurnIn).not.toHaveBeenCalled();

    // Ink step (acceptsStrokes=true): forwards strokes with text: null (never "Scratchpad drawing").
    act(() => {
      root.render(
        <ScratchpadOverlay
          sessionId="sess-draw-only"
          reducedMotion={false}
          acceptsStrokes
          onTurnIn={onTurnIn}
          onClose={vi.fn()}
        />,
      );
    });
    const inkTurnInBtn = container.querySelector<HTMLButtonElement>('[data-testid="scratchpad-turn-in-button"]')!;
    expect(inkTurnInBtn.disabled).toBe(false);
    act(() => {
      inkTurnInBtn.click();
    });
    expect(onTurnIn).toHaveBeenCalledTimes(1);
    expect(onTurnIn).toHaveBeenCalledWith(
      expect.objectContaining({
        text: null,
        strokes: [{ color: "#111", width: 3, points: [[0, 0], [10, 10]] }],
      }),
    );
    window.localStorage.removeItem("aivo.lesson-scratchpad.v1.sess-draw-only");
  });

  it("predicts localized words for non-English locales (Spanish and French)", () => {
    const esWords = predictWords("resp", { locale: "es-MX" });
    expect(esWords).toContain("respuesta");
    const frWords = predictWords("rép", { locale: "fr" });
    expect(frWords).toContain("réponse");
    const esStarters = predictWords("", { locale: "es" });
    expect(esStarters).toContain("Yo");
    expect(esStarters).not.toContain("Because");
  });

  it("suppresses StudioAccessRegion's duplicate switch scanner when externalScanner is true (Finding 7)", () => {
    const onButton = vi.fn();
    act(() => {
      root.render(
        <StudioAccessRegion scan="switch_1" externalScanner>
          <button type="button" onClick={onButton}>
            Inner button
          </button>
        </StudioAccessRegion>,
      );
    });
    const region = container.querySelector("[data-studio-access]");
    expect(region?.getAttribute("data-switch-method")).toBeNull();
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    });
    expect(onButton).not.toHaveBeenCalled();
  });
});
