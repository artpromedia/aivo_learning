/**
 * HW-AG1-4: Client analytics sanitizer must strip every coordinate, stroke
 * array, SVG path string, and data URI while preserving counts only.
 */
import { describe, it, expect } from "vitest";
import { sanitizeAnalyticsPayload } from "../analytics.js";

describe("HW-AG1-4 scratch-pad analytics privacy (rule H1)", () => {
  it("strips coordinates, inkStrokes, SVG paths, and image data URIs while keeping counts", () => {
    const clean = sanitizeAnalyticsPayload({
      sessionId: "sp-1",
      strokeCount: 3,
      objectCount: 1,
      durationMs: 4200,
      strokes: [{ id: "s1", points: [{ x: 317, y: 149, t: 0, pointerType: "pen" }] }],
      inkStrokes: [{ points: [{ x: 317, y: 149 }] }],
      points: [{ x: 317, y: 149 }],
      x: 317,
      y: 149,
      pressure: 0.72,
      tiltX: 12,
      tiltY: -6,
      d: "M 317 149 L 411 203",
      path: "M 317 149 L 411 203",
      dataUrl: "data:image/png;base64,iVBORw0KGgo=",
      mode: "M 10 20 L 30 40",
      template: "data:image/svg+xml;base64,PHN2Zz4=",
    });

    expect(clean).toEqual({
      sessionId: "sp-1",
      strokeCount: 3,
      objectCount: 1,
      durationMs: 4200,
    });
    const serialized = JSON.stringify(clean);
    expect(serialized).not.toContain("317");
    expect(serialized).not.toContain("149");
    expect(serialized).not.toContain("411");
    expect(serialized).not.toContain("data:image");
    expect(serialized).not.toContain("M 10 20");
  });
});
