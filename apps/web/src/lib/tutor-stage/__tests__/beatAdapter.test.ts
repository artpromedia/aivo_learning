import { describe, expect, it } from "vitest";
import { responseToTurnSignal, type StageSurfaceResponse } from "../beatAdapter";

describe("responseToTurnSignal", () => {
  it.each([
    { strokeCount: 3, objectCount: 0 },
    { strokeCount: 0, objectCount: 2 },
    { strokeCount: 0, objectCount: 0 },
  ])("keeps scratch-pad work unsure regardless of ink or correctness hints", (counts) => {
    const response: StageSurfaceResponse = {
      kind: "scratch_pad",
      ...counts,
      durationMs: 100,
      description: "Visible work",
    };

    expect(responseToTurnSignal(response, true)).toBe("unsure");
    expect(responseToTurnSignal(response, false)).toBe("unsure");
    expect(responseToTurnSignal(response)).toBe("unsure");
  });
});
