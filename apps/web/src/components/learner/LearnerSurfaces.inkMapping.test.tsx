// @vitest-environment jsdom
/**
 * AG1-5 (MI-03): Web InkSurface in LearnerSurfaces.tsx must map pointers through
 * getScreenCTM().inverse() / xMidYMid meet (and/or size viewBox to the measured
 * container) so strokes land directly under the pen at every container width.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { LearnerSurfaces } from "./LearnerSurfaces";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/lib/api/useResult", () => ({
  useResult: () => ({
    status: "success",
    data: {
      inputMethods: [],
      state: "unavailable",
      reason: "none",
      retryable: false,
    },
    reload: () => {},
  }),
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe("AG1-5 web InkSurface pointer-to-viewBox mapping (MI-03)", () => {
  it("maps centre and all four edges to exact viewBox points across three container widths via getScreenCTM().inverse()", () => {
    const widths = [360, 690, 1024];
    const hPx = 300;
    const vbW = 600;
    const vbH = 300;

    for (const containerW of widths) {
      act(() => {
        root.render(<LearnerSurfaces learnerId="learner-1" />);
      });
      const svg = container.querySelector('svg[role="img"]') as SVGSVGElement | null;
      expect(svg).toBeTruthy();

      const left = 16;
      const top = 32;
      const scale = Math.min(containerW / vbW, hPx / vbH);
      const offsetX = left + (containerW - vbW * scale) / 2;
      const offsetY = top + (hPx - vbH * scale) / 2;

      svg!.setPointerCapture = vi.fn();
      svg!.getBoundingClientRect = () => ({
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
      (svg as unknown as { getScreenCTM: () => unknown }).getScreenCTM = () => ({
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

      const probes = [
        { cx: offsetX + (vbW * scale) / 2, cy: offsetY + (vbH * scale) / 2, ex: 300, ey: 150 },
        { cx: offsetX, cy: offsetY + (vbH * scale) / 2, ex: 0, ey: 150 },
        { cx: offsetX + vbW * scale, cy: offsetY + (vbH * scale) / 2, ex: 600, ey: 150 },
        { cx: offsetX + (vbW * scale) / 2, cy: offsetY, ex: 300, ey: 0 },
        { cx: offsetX + (vbW * scale) / 2, cy: offsetY + vbH * scale, ex: 300, ey: 300 },
      ];

      // Draw a stroke connecting all 5 probe points and inspect the resulting <path d="...">.
      act(() => {
        svg!.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: probes[0].cx, clientY: probes[0].cy }));
        for (let i = 1; i < probes.length; i++) {
          svg!.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: probes[i].cx, clientY: probes[i].cy }));
        }
        svg!.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: probes[probes.length - 1].cx, clientY: probes[probes.length - 1].cy }));
      });

      const pathEl = svg!.querySelector("path");
      expect(pathEl, `width=${containerW}`).toBeTruthy();
      const d = pathEl!.getAttribute("d") ?? "";
      const coords = Array.from(d.matchAll(/[ML]\s*([-\d.]+)\s+([-\d.]+)/g)).map((m) => [Number(m[1]), Number(m[2])]);
      expect(coords.length).toBe(probes.length);
      probes.forEach((p, idx) => {
        expect(coords[idx][0], `width=${containerW} probe[${idx}].x`).toBeCloseTo(p.ex, 1);
        expect(coords[idx][1], `width=${containerW} probe[${idx}].y`).toBeCloseTo(p.ey, 1);
      });
    }
  });
});
