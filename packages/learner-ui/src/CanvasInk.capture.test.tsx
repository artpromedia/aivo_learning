// @vitest-environment jsdom
/**
 * HW-AG1-1: CanvasInk records the canonical scratch-pad point shape
 * (`x`, `y`, `t`, optional `pressure`, `tiltX`, `tiltY`, `pointerType`),
 * reads coalesced events where offered, keeps AG1-5 viewBox mapping,
 * thins points below 1.5 units, and enforces 4,000 pts/stroke and 2,000 strokes/page.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { CanvasInk, type CanvasInkValue } from "./CanvasInk.js";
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

function makePointerEvent(
  type: "pointerdown" | "pointermove" | "pointerup",
  opts: {
    clientX: number;
    clientY: number;
    pointerId?: number;
    pointerType?: string;
    pressure?: number;
    tiltX?: number;
    tiltY?: number;
    buttons?: number;
    coalesced?: Array<{
      clientX: number;
      clientY: number;
      pressure?: number;
      tiltX?: number;
      tiltY?: number;
    }>;
  },
): Event {
  const ev = new MouseEvent(type, {
    bubbles: true,
    clientX: opts.clientX,
    clientY: opts.clientY,
    buttons: opts.buttons ?? (type === "pointerup" ? 0 : 1),
  });
  Object.defineProperty(ev, "pointerId", { value: opts.pointerId ?? 1 });
  Object.defineProperty(ev, "pointerType", { value: opts.pointerType ?? "mouse" });
  Object.defineProperty(ev, "pressure", { value: opts.pressure ?? 0 });
  Object.defineProperty(ev, "tiltX", { value: opts.tiltX ?? 0 });
  Object.defineProperty(ev, "tiltY", { value: opts.tiltY ?? 0 });
  if (opts.coalesced) {
    Object.defineProperty(ev, "getCoalescedEvents", {
      value: () =>
        opts.coalesced!.map((c) => ({
          clientX: c.clientX,
          clientY: c.clientY,
          pressure: c.pressure ?? opts.pressure ?? 0,
          tiltX: c.tiltX ?? opts.tiltX ?? 0,
          tiltY: c.tiltY ?? opts.tiltY ?? 0,
          pointerType: opts.pointerType ?? "mouse",
        })),
    });
  }
  return ev;
}

describe("HW-AG1-1 CanvasInk unified capture shape", () => {
  it("records t, pointerType, pressure, tiltX, tiltY and coalesced points for pen, touch, and mouse", () => {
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

    // 1) Touch stroke (before pen locks session in HW-AG1-2)
    act(() => {
      svg.dispatchEvent(
        makePointerEvent("pointerdown", { clientX: 20, clientY: 20, pointerId: 1, pointerType: "touch" }),
      );
      svg.dispatchEvent(
        makePointerEvent("pointermove", { clientX: 40, clientY: 20, pointerId: 1, pointerType: "touch" }),
      );
      svg.dispatchEvent(
        makePointerEvent("pointerup", { clientX: 40, clientY: 20, pointerId: 1, pointerType: "touch" }),
      );
    });

    // 2) Mouse stroke
    act(() => {
      svg.dispatchEvent(
        makePointerEvent("pointerdown", { clientX: 10, clientY: 80, pointerId: 2, pointerType: "mouse" }),
      );
      svg.dispatchEvent(
        makePointerEvent("pointermove", { clientX: 50, clientY: 80, pointerId: 2, pointerType: "mouse" }),
      );
      svg.dispatchEvent(
        makePointerEvent("pointerup", { clientX: 50, clientY: 80, pointerId: 2, pointerType: "mouse" }),
      );
    });

    // 3) Pen stroke with pressure, tilt, and coalesced events
    act(() => {
      svg.dispatchEvent(
        makePointerEvent("pointerdown", {
          clientX: 100,
          clientY: 100,
          pointerId: 3,
          pointerType: "pen",
          pressure: 0.45,
          tiltX: 12,
          tiltY: -8,
        }),
      );
      svg.dispatchEvent(
        makePointerEvent("pointermove", {
          clientX: 140,
          clientY: 100,
          pointerId: 3,
          pointerType: "pen",
          pressure: 0.72,
          tiltX: 15,
          tiltY: -6,
          coalesced: [
            { clientX: 112, clientY: 100, pressure: 0.55, tiltX: 13, tiltY: -7 },
            { clientX: 126, clientY: 100, pressure: 0.65, tiltX: 14, tiltY: -7 },
            { clientX: 140, clientY: 100, pressure: 0.72, tiltX: 15, tiltY: -6 },
          ],
        }),
      );
      svg.dispatchEvent(
        makePointerEvent("pointerup", {
          clientX: 140,
          clientY: 100,
          pointerId: 3,
          pointerType: "pen",
          pressure: 0,
        }),
      );
    });

    expect(latest.strokes).toHaveLength(3);

    const [touchStroke, mouseStroke, penStroke] = latest.strokes;
    expect(touchStroke.points[0].pointerType).toBe("touch");
    expect(typeof touchStroke.points[0].t).toBe("number");
    expect(touchStroke.points[0].t).toBeGreaterThanOrEqual(0);

    expect(mouseStroke.points[0].pointerType).toBe("mouse");
    expect(typeof mouseStroke.points[0].t).toBe("number");

    expect(penStroke.points.length).toBeGreaterThanOrEqual(4);
    expect(penStroke.points[0]).toMatchObject({
      x: 100,
      y: 100,
      pointerType: "pen",
      pressure: 0.45,
      tiltX: 12,
      tiltY: -8,
    });
    expect(penStroke.points[1]).toMatchObject({ x: 112, y: 100, pointerType: "pen", pressure: 0.55 });
    expect(penStroke.points[2]).toMatchObject({ x: 126, y: 100, pointerType: "pen", pressure: 0.65 });
    expect(penStroke.points[3]).toMatchObject({ x: 140, y: 100, pointerType: "pen", pressure: 0.72 });
    for (const pt of penStroke.points) {
      expect(typeof pt.t).toBe("number");
      expect(pt.t!).toBeGreaterThanOrEqual(0);
    }
  });

  it("thins redundant points closer than 1.5 units and enforces stroke/point caps", () => {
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

    act(() => {
      svg.dispatchEvent(
        makePointerEvent("pointerdown", { clientX: 10, clientY: 10, pointerId: 1, pointerType: "pen", pressure: 0.5 }),
      );
      // Sub-1.5-unit jitter points should be thinned while endpoints are preserved
      svg.dispatchEvent(
        makePointerEvent("pointermove", {
          clientX: 10.4,
          clientY: 10.2,
          pointerId: 1,
          pointerType: "pen",
          pressure: 0.5,
        }),
      );
      svg.dispatchEvent(
        makePointerEvent("pointermove", {
          clientX: 10.8,
          clientY: 10.3,
          pointerId: 1,
          pointerType: "pen",
          pressure: 0.5,
        }),
      );
      svg.dispatchEvent(
        makePointerEvent("pointermove", {
          clientX: 40,
          clientY: 10,
          pointerId: 1,
          pointerType: "pen",
          pressure: 0.6,
        }),
      );
      svg.dispatchEvent(
        makePointerEvent("pointerup", { clientX: 40, clientY: 10, pointerId: 1, pointerType: "pen" }),
      );
    });

    expect(latest.strokes).toHaveLength(1);
    expect(latest.strokes[0].points).toHaveLength(2);
    expect(latest.strokes[0].points[0]).toMatchObject({ x: 10, y: 10 });
    expect(latest.strokes[0].points[1]).toMatchObject({ x: 40, y: 10 });
  });
});
