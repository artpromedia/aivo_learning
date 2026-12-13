// @vitest-environment jsdom
/**
 * Contract tests for CanvasInk.
 * Design: AIVO Design Program Spec 3 §1, pattern 1 — freeform work area:
 * never drag-only, undo always reachable, controlled strokes model,
 * answer box, truthful saved state.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { CanvasInk, type CanvasInkValue, type CanvasInkProps } from "./CanvasInk.js";
import {
  createHarness,
  createScanSpy,
  installMatchMedia,
  buttonByText,
  click,
  key,
  flush,
  liveText,
  stateOf,
  type Harness,
} from "./test-utils.js";

let h: Harness;

beforeEach(() => {
  installMatchMedia(false);
  h = createHarness();
});

afterEach(() => {
  h.destroy();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const EMPTY: CanvasInkValue = { strokes: [], answerBox: null };

function Controlled({
  initial = EMPTY,
  spy,
  ...rest
}: { initial?: CanvasInkValue; spy?: (v: CanvasInkValue) => void } & Partial<CanvasInkProps>) {
  const [val, setVal] = React.useState(initial);
  return (
    <CanvasInk
      value={val}
      onChange={(n) => {
        spy?.(n);
        setVal(n);
      }}
      {...rest}
    />
  );
}

function canvasEl(): HTMLElement {
  return h.container.querySelector('[role="application"]') as HTMLElement;
}

function svg(): SVGSVGElement {
  return h.container.querySelector("svg") as SVGSVGElement;
}

function tapCanvas(x: number, y: number) {
  act(() => {
    svg().dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: x, clientY: y }));
  });
  act(() => {
    svg().dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: x, clientY: y }));
  });
}

describe("CanvasInk — states", () => {
  it("reaches empty → drawing → answer-boxed → saved", async () => {
    h.render(<Controlled />);
    expect(stateOf(h.container)).toBe("empty");

    // Tap places a dot (tap-to-place parity — never drag-only).
    tapCanvas(50, 50);
    expect(stateOf(h.container)).toBe("drawing");
    expect(h.container.querySelectorAll("[data-ink-stroke]")).toHaveLength(1);

    click(buttonByText(h.container, "Answer box"));
    tapCanvas(100, 100);
    expect(stateOf(h.container)).toBe("answer-boxed");
    expect(h.container.querySelector("[data-answer-box]")).toBeTruthy();

    // Saved is PARENT-confirmed only.
    h.render(<CanvasInk value={{ strokes: [], answerBox: { x: 1, y: 1 } }} onChange={() => {}} saved />);
    expect(stateOf(h.container)).toBe("saved");
    const chip = h.container.querySelector("[data-saved-chip]");
    expect(chip?.textContent).toContain("Saved"); // words, not color alone
    await flush();
    expect(liveText(h.container)).toContain("saved");
  });

  it("save button only ASKS; no saved chip until the caller confirms", () => {
    const onSaveRequest = vi.fn();
    h.render(<Controlled onSaveRequest={onSaveRequest} />);
    click(buttonByText(h.container, "Save my work"));
    expect(onSaveRequest).toHaveBeenCalledTimes(1);
    expect(h.container.querySelector("[data-saved-chip]")).toBeNull();
    expect(stateOf(h.container)).toBe("empty");
  });
});

describe("CanvasInk — keyboard-only completion", () => {
  it("draws a mark, erases it, and places the answer box with keys alone", () => {
    h.render(<Controlled />);
    const canvas = canvasEl();
    act(() => canvas.focus());

    key(canvas, "ArrowRight");
    key(canvas, "ArrowDown");
    key(canvas, "Enter"); // pen mark at cursor
    expect(h.container.querySelectorAll("[data-ink-stroke]")).toHaveLength(1);

    click(buttonByText(h.container, "Eraser")); // buttons are natively keyboard-operable
    key(canvas, "Enter"); // erase at same cursor spot
    expect(h.container.querySelectorAll("[data-ink-stroke]")).toHaveLength(0);

    click(buttonByText(h.container, "Answer box"));
    key(canvas, "ArrowLeft");
    key(canvas, " ");
    expect(stateOf(h.container)).toBe("answer-boxed");
  });

  it("announces placements politely, once per event", async () => {
    h.render(<Controlled />);
    const canvas = canvasEl();
    key(canvas, "Enter");
    await flush();
    expect(liveText(h.container)).toContain("Mark placed.");
    expect(h.container.querySelector('[aria-live="assertive"]')).toBeNull();
  });
});

describe("CanvasInk — undo", () => {
  it("undo is ALWAYS rendered; disabled only when the canvas is truly empty", () => {
    h.render(<Controlled />);
    const undo = buttonByText(h.container, "Undo");
    expect(undo.disabled).toBe(true);
    tapCanvas(10, 10);
    expect(buttonByText(h.container, "Undo").disabled).toBe(false);
    click(buttonByText(h.container, "Undo"));
    expect(h.container.querySelectorAll("[data-ink-stroke]")).toHaveLength(0);
    expect(stateOf(h.container)).toBe("empty");
  });

  it("undoes seeded content (no local history) newest-first", () => {
    const seeded: CanvasInkValue = {
      strokes: [{ id: "s1", color: "primary", points: [{ x: 5, y: 5 }] }],
      answerBox: { x: 20, y: 20 },
    };
    h.render(<Controlled initial={seeded} />);
    click(buttonByText(h.container, "Undo")); // answer box first
    expect(stateOf(h.container)).toBe("drawing");
    click(buttonByText(h.container, "Undo")); // then the stroke
    expect(stateOf(h.container)).toBe("empty");
  });
});

describe("CanvasInk — controlled model survives external re-renders", () => {
  it("keeps strokes when the parent re-renders with unrelated prop changes", () => {
    const seeded: CanvasInkValue = {
      strokes: [{ id: "s1", color: "primary", points: [{ x: 5, y: 5 }, { x: 9, y: 9 }] }],
      answerBox: null,
    };
    const onChange = vi.fn();
    h.render(<CanvasInk value={seeded} onChange={onChange} />);
    expect(h.container.querySelectorAll("[data-ink-stroke]")).toHaveLength(1);
    h.render(<CanvasInk value={seeded} onChange={onChange} labels={{ surface: "Math space" }} />);
    expect(h.container.querySelectorAll("[data-ink-stroke]")).toHaveLength(1);
    expect(stateOf(h.container)).toBe("drawing");
  });
});

describe("CanvasInk — switch-scan seam", () => {
  it("registers every interactive control, including the canvas itself", () => {
    const scan = createScanSpy();
    h.render(<Controlled registerScanTarget={scan.register} onSaveRequest={() => {}} />);
    expect(scan.activeIds()).toEqual(
      expect.arrayContaining([
        "canvas-ink:surface",
        "canvas-ink:pen-primary",
        "canvas-ink:pen-secondary",
        "canvas-ink:eraser",
        "canvas-ink:answer-box",
        "canvas-ink:save",
      ]),
    );
    // Undo joins the cycle only once it can actually do something.
    expect(scan.activeIds()).not.toContain("canvas-ink:undo");
    tapCanvas(10, 10);
    expect(scan.activeIds()).toContain("canvas-ink:undo");
  });

  it("scan activation places a mark through the same path a tap uses", () => {
    const scan = createScanSpy();
    h.render(<Controlled registerScanTarget={scan.register} />);
    scan.activate("canvas-ink:surface");
    expect(h.container.querySelectorAll("[data-ink-stroke]")).toHaveLength(1);
  });
});

describe("CanvasInk — unavailable + reduced motion + no color-only", () => {
  it("unavailable composes UnavailableCard with the alternate FIRST", () => {
    const onAlternate = vi.fn();
    h.render(
      <CanvasInk
        value={EMPTY}
        onChange={() => {}}
        unavailable={{
          toolName: "The drawing space isn't ready right now",
          alternateLabel: "Tell me your answer with words",
          onAlternate,
          icon: "✏️",
          announce: "The drawing space isn't ready. We can use words instead.",
        }}
      />,
    );
    expect(h.container.querySelector('[role="application"]')).toBeNull();
    const first = h.container.querySelector("button") as HTMLButtonElement;
    expect(first.textContent).toBe("Tell me your answer with words");
    click(first);
    expect(onAlternate).toHaveBeenCalledTimes(1);
  });

  it("reduced motion (profile flag) removes tool transitions and the cursor pulse", () => {
    h.render(<Controlled reducedMotion />);
    const pen = buttonByText(h.container, "Purple pen");
    expect(pen.style.transition).toBe("none");
    const cursor = h.container.querySelector("[data-ink-cursor]") as SVGElement;
    expect(cursor.style.animation ?? "").toBe("");
    expect(h.container.querySelector("[data-state]")?.getAttribute("data-reduced-motion")).toBe("true");
  });

  it("reduced motion follows the OS preference too", () => {
    installMatchMedia(true);
    h.render(<Controlled />);
    expect(buttonByText(h.container, "Purple pen").style.transition).toBe("none");
  });

  it("motion path: cursor pulses and active tool animates when motion is allowed", () => {
    h.render(<Controlled />);
    const cursor = h.container.querySelector("[data-ink-cursor]") as SVGElement;
    expect(cursor.style.animation).toContain("aivo-lui-pulse");
    expect(buttonByText(h.container, "Purple pen").style.transition).toContain("transform");
  });

  it("tools are told apart by WORDS (labels + pressed check), never color alone", () => {
    h.render(<Controlled />);
    const pen1 = buttonByText(h.container, "Purple pen");
    const pen2 = buttonByText(h.container, "Teal pen");
    expect(pen1.getAttribute("aria-pressed")).toBe("true");
    expect(pen2.getAttribute("aria-pressed")).toBe("false");
    expect(pen1.textContent).toContain("✓");
    click(pen2);
    expect(buttonByText(h.container, "Teal pen").getAttribute("aria-pressed")).toBe("true");
  });

  it("every control meets the learner hit target", () => {
    h.render(<Controlled onSaveRequest={() => {}} />);
    for (const b of Array.from(h.container.querySelectorAll("button"))) {
      expect((b as HTMLButtonElement).style.minHeight).toBe("var(--learner-hit-target, 48px)");
    }
  });
});

describe("AG1-5 CanvasInk pointer-to-viewBox mapping (MI-02)", () => {
  it("maps centre and all four edges to the exact matching viewBox points across three container widths via getScreenCTM().inverse()", () => {
    const widths = [320, 690, 960];
    const hPx = 220;
    const vbW = 320;
    const vbH = 220;

    for (const containerW of widths) {
      let latest: CanvasInkValue = EMPTY;
      h.render(<Controlled width={vbW} height={vbH} spy={(v) => { latest = v; }} />);
      const el = svg();
      const left = 24;
      const top = 40;
      const scale = Math.min(containerW / vbW, hPx / vbH);
      const offsetX = left + (containerW - vbW * scale) / 2;
      const offsetY = top + (hPx - vbH * scale) / 2;

      el.getBoundingClientRect = () => ({
        left,
        top,
        width: containerW,
        height: hPx,
        right: left + containerW,
        bottom: top + hPx,
        x: left,
        y: top,
        toJSON: () => ({}),
      });
      (el as unknown as { getScreenCTM: () => unknown }).getScreenCTM = () => ({
        a: scale,
        b: 0,
        c: 0,
        d: scale,
        e: offsetX,
        f: offsetY,
        inverse() {
          return {
            a: 1 / scale,
            b: 0,
            c: 0,
            d: 1 / scale,
            e: -offsetX / scale,
            f: -offsetY / scale,
          };
        },
      });

      const probes: Array<{ clientX: number; clientY: number; expected: { x: number; y: number } }> = [
        { clientX: offsetX + (vbW * scale) / 2, clientY: offsetY + (vbH * scale) / 2, expected: { x: 160, y: 110 } },
        { clientX: offsetX, clientY: offsetY + (vbH * scale) / 2, expected: { x: 0, y: 110 } },
        { clientX: offsetX + vbW * scale, clientY: offsetY + (vbH * scale) / 2, expected: { x: 320, y: 110 } },
        { clientX: offsetX + (vbW * scale) / 2, clientY: offsetY, expected: { x: 160, y: 0 } },
        { clientX: offsetX + (vbW * scale) / 2, clientY: offsetY + vbH * scale, expected: { x: 160, y: 220 } },
      ];

      for (const probe of probes) {
        tapCanvas(probe.clientX, probe.clientY);
        const point = latest.strokes[latest.strokes.length - 1]?.points[0];
        expect(point, `width=${containerW} client=(${probe.clientX},${probe.clientY})`).toMatchObject(probe.expected);
      }
    }
  });
});

