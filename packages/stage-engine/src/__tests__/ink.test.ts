import { describe, expect, it } from "vitest";
import { isConfidentInkReading, StubInkAssessor, type InkAssessment } from "../ink.js";

describe("StubInkAssessor (ADR-003)", () => {
  it("reports that it did not assess the ink, with no confidence, so the coach falls back to the pad", async () => {
    const assessor = new StubInkAssessor();
    const result = await assessor.assess({ strokes: [{ color: "#000", eraser: false, points: [[0.1, 0.1], [0.2, 0.2]] }], png: null });
    expect(result).toEqual({ status: "not_assessed", reason: "no_recognizer", value: null, confidence: null });
    // Never a confidence of 0 standing in for "nobody looked".
    expect(result.confidence).not.toBe(0);
    expect(isConfidentInkReading(result, 0.5)).toBe(false);
  });
});

describe("isConfidentInkReading", () => {
  it("is true only for an assessed, legible reading at or above the threshold", () => {
    const at = (value: number | string | null, confidence: number): InkAssessment => ({ status: "assessed", value, confidence });
    expect(isConfidentInkReading(at(12, 0.9), 0.5)).toBe(true);
    expect(isConfidentInkReading(at("x", 0.5), 0.5)).toBe(true);
    expect(isConfidentInkReading(at(12, 0.49), 0.5)).toBe(false);
    expect(isConfidentInkReading(at(null, 0.99), 0.5)).toBe(false);
    expect(
      isConfidentInkReading({ status: "not_assessed", reason: "recognizer_unavailable", value: null, confidence: null }, 0),
    ).toBe(false);
  });
});
