// @vitest-environment jsdom
/**
 * HW-AG1-2: Pen behaves like a pen in CanvasInk —
 *   1. Once a pen pointer is seen, touch is ignored for the session.
 *   2. A pen pre-empts an active touch (resting palm) stroke so only the pen stroke records.
 *   3. Pen eraser end (`buttons & 32`) erases strokes without switching the selected tool.
 *   4. Translated i18n labels override every default English string.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { CanvasInk, type CanvasInkLabels, type CanvasInkValue } from "./CanvasInk.js";
import { createHarness, installMatchMedia, type Harness } from "./test-utils.js";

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

function pointerEvent(
  type: "pointerdown" | "pointermove" | "pointerup",
  opts: {
    clientX: number;
    clientY: number;
    pointerId: number;
    pointerType: "pen" | "touch" | "mouse";
    buttons?: number;
    pressure?: number;
  },
): Event {
  const ev = new MouseEvent(type, {
    bubbles: true,
    clientX: opts.clientX,
    clientY: opts.clientY,
    buttons: opts.buttons ?? (type === "pointerup" ? 0 : 1),
  });
  Object.defineProperty(ev, "pointerId", { value: opts.pointerId });
  Object.defineProperty(ev, "pointerType", { value: opts.pointerType });
  Object.defineProperty(ev, "pressure", { value: opts.pressure ?? (opts.pointerType === "pen" ? 0.5 : 0) });
  return ev;
}

describe("HW-AG1-2 CanvasInk pen, palm rejection, eraser end, and i18n labels", () => {
  it("pre-empts an active touch (resting palm) with a pen stroke and ignores touch for the rest of the session", () => {
    let latest: CanvasInkValue = { strokes: [], answerBox: null };
    function Controlled() {
      const [val, setVal] = React.useState<CanvasInkValue>(latest);
      return (
        <CanvasInk
          value={val}
          onChange={(next) => {
            latest = next;
            setVal(next);
          }}
        />
      );
    }

    h.render(<Controlled />);
    const svg = h.container.querySelector("svg") as SVGSVGElement;
    vi.spyOn(svg, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 320,
      height: 220,
      right: 320,
      bottom: 220,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    // Palm touches down first and begins moving...
    act(() => {
      svg.dispatchEvent(pointerEvent("pointerdown", { clientX: 250, clientY: 180, pointerId: 10, pointerType: "touch" }));
      svg.dispatchEvent(pointerEvent("pointermove", { clientX: 255, clientY: 182, pointerId: 10, pointerType: "touch" }));
      // ...then pen touches down and pre-empts the active touch stroke
      svg.dispatchEvent(pointerEvent("pointerdown", { clientX: 40, clientY: 60, pointerId: 20, pointerType: "pen" }));
      svg.dispatchEvent(pointerEvent("pointermove", { clientX: 90, clientY: 60, pointerId: 20, pointerType: "pen" }));
      svg.dispatchEvent(pointerEvent("pointerup", { clientX: 90, clientY: 60, pointerId: 20, pointerType: "pen" }));
      // Palm lifts afterwards — must NOT commit a touch stroke
      svg.dispatchEvent(pointerEvent("pointerup", { clientX: 255, clientY: 182, pointerId: 10, pointerType: "touch" }));
    });

    expect(latest.strokes).toHaveLength(1);
    expect(latest.strokes[0].points[0].pointerType).toBe("pen");
    expect(latest.strokes[0].points[0].x).toBe(40);

    // Subsequent touch in the same session is ignored once pen has been seen
    act(() => {
      svg.dispatchEvent(pointerEvent("pointerdown", { clientX: 200, clientY: 150, pointerId: 11, pointerType: "touch" }));
      svg.dispatchEvent(pointerEvent("pointermove", { clientX: 220, clientY: 150, pointerId: 11, pointerType: "touch" }));
      svg.dispatchEvent(pointerEvent("pointerup", { clientX: 220, clientY: 150, pointerId: 11, pointerType: "touch" }));
    });

    expect(latest.strokes).toHaveLength(1);
  });

  it("maps pen eraser end (buttons & 32) to erase strokes without leaving marks", () => {
    let latest: CanvasInkValue = { strokes: [], answerBox: null };
    function Controlled() {
      const [val, setVal] = React.useState<CanvasInkValue>(latest);
      return (
        <CanvasInk
          value={val}
          onChange={(next) => {
            latest = next;
            setVal(next);
          }}
        />
      );
    }

    h.render(<Controlled />);
    const svg = h.container.querySelector("svg") as SVGSVGElement;
    vi.spyOn(svg, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 320,
      height: 220,
      right: 320,
      bottom: 220,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    // Draw one pen stroke at (80, 80) -> (120, 80)
    act(() => {
      svg.dispatchEvent(pointerEvent("pointerdown", { clientX: 80, clientY: 80, pointerId: 1, pointerType: "pen", buttons: 1 }));
      svg.dispatchEvent(pointerEvent("pointermove", { clientX: 120, clientY: 80, pointerId: 1, pointerType: "pen", buttons: 1 }));
      svg.dispatchEvent(pointerEvent("pointerup", { clientX: 120, clientY: 80, pointerId: 1, pointerType: "pen", buttons: 0 }));
    });
    expect(latest.strokes).toHaveLength(1);

    // Flip pen to eraser end (buttons = 32) and pass over (82, 80)
    act(() => {
      svg.dispatchEvent(pointerEvent("pointerdown", { clientX: 82, clientY: 80, pointerId: 2, pointerType: "pen", buttons: 32 }));
      svg.dispatchEvent(pointerEvent("pointerup", { clientX: 82, clientY: 80, pointerId: 2, pointerType: "pen", buttons: 0 }));
    });

    expect(latest.strokes).toHaveLength(0);
  });

  it("renders caller-supplied translated labels without hardcoded English defaults", () => {
    const esLabels: CanvasInkLabels = {
      surface: "Espacio de dibujo",
      penPrimary: "Lápiz morado",
      penSecondary: "Lápiz verde azulado",
      eraser: "Borrador",
      answerBoxTool: "Cuadro de respuesta",
      undo: "Deshacer",
      save: "Guardar mi trabajo",
      savedChip: "Guardado",
      emptyHint: "Toca el espacio para hacer tu primera marca.",
      keyboardHint: "Las flechas mueven el cursor.",
      answerBoxCaption: "Mi respuesta",
      announceMarkPlaced: "Marca colocada.",
      announceErased: "Marca borrada.",
      announceNothingToErase: "Nada para borrar ahí.",
      announceAnswerBoxPlaced: "Cuadro de respuesta colocado.",
      announceUndo: "Se deshizo el último cambio.",
      announceSaved: "Tu trabajo está guardado.",
    };

    h.render(<CanvasInk value={{ strokes: [], answerBox: null }} onChange={() => {}} labels={esLabels} saved />);
    const text = h.container.textContent ?? "";
    expect(text).toContain("Lápiz morado");
    expect(text).toContain("Borrador");
    expect(text).toContain("Deshacer");
    expect(text).toContain("Guardado");
    expect(text).not.toContain("Purple pen");
    expect(text).not.toContain("Eraser");
    expect(text).not.toContain("Undo");
  });
});
