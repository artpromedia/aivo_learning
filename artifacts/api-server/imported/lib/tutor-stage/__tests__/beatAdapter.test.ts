import { describe, expect, it } from "vitest";
import { responseToTurnSignal, type StageSurfaceResponse } from "../beatAdapter";

describe("responseToTurnSignal", () => {
  it.each([
    { strokeCount: 3, objectCount: 0 },
    { strokeCount: 0, objectCount: 2 },
    { strokeCount: 0, objectCount: 0 },
  ])("does not invent a correctness or help signal for scratch-pad work", (counts) => {
    const response: StageSurfaceResponse = {
      kind: "scratch_pad",
      ...counts,
      durationMs: 100,
      description: "Visible work",
    };

    expect(responseToTurnSignal(response, true)).toBeNull();
    expect(responseToTurnSignal(response, false)).toBeNull();
    expect(responseToTurnSignal(response)).toBeNull();
  });
});
