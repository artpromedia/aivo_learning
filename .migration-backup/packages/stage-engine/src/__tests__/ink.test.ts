import { describe, expect, it } from "vitest";
import { StubInkAssessor } from "../ink.js";

describe("StubInkAssessor (ADR-003)", () => {
  it("always yields confidence 0 so the coach falls back to the pad", async () => {
    const assessor = new StubInkAssessor();
    const result = await assessor.assess();
    expect(result).toEqual({ value: null, confidence: 0 });
  });
});
