/** C1: drag_drop and match exact pair-by-pair surface scoring. */
import { describe, expect, it } from "vitest";
import { scoreSurfaceResponse, type SurfaceScoringSpec } from "../index.js";

const pairsSpec = (correctPairs: Record<string, string>): SurfaceScoringSpec => ({
  mode: "exact",
  correctPairs,
});

describe("scoreSurfaceResponse pair-by-pair mode (C1)", () => {
  const spec = pairsSpec({
    "item-1": "zone-alpha",
    "item-2": "zone-beta",
    "item-3": "zone-gamma",
  });

  it("scores exact pair maps correct=true, score=1 regardless of key order or whitespace", () => {
    const result = scoreSurfaceResponse(spec, {
      surfaceId: "s-pairs",
      pairs: {
        "item-3": " zone-gamma ",
        "item-1": "ZONE-ALPHA",
        "item-2": "zone-beta",
      },
    });
    expect(result.correct).toBe(true);
    expect(result.score).toBe(1);
    expect(result.mode).toBe("exact");
  });

  it("scores partial pair matches proportionally with correct=false", () => {
    const result = scoreSurfaceResponse(spec, {
      surfaceId: "s-pairs",
      pairs: {
        "item-1": "zone-alpha",
        "item-2": "zone-gamma",
        "item-3": "zone-beta",
      },
    });
    expect(result.correct).toBe(false);
    expect(result.score).toBe(0.33);
  });

  it("refuses extra or missing keys from earning correct=true even when all expected keys match", () => {
    const withExtra = scoreSurfaceResponse(spec, {
      surfaceId: "s-pairs",
      pairs: {
        "item-1": "zone-alpha",
        "item-2": "zone-beta",
        "item-3": "zone-gamma",
        "item-4": "zone-extra",
      },
    });
    expect(withExtra.correct).toBe(false);
    expect(withExtra.score).toBe(1);

    const missingOne = scoreSurfaceResponse(spec, {
      surfaceId: "s-pairs",
      pairs: {
        "item-1": "zone-alpha",
        "item-2": "zone-beta",
      },
    });
    expect(missingOne.correct).toBe(false);
    expect(missingOne.score).toBe(0.67);
  });

  it("accepts a serialized JSON pair map in response.answer when response.pairs is omitted", () => {
    const ok = scoreSurfaceResponse(spec, {
      surfaceId: "s-pairs",
      answer: JSON.stringify({ "item-1": "zone-alpha", "item-2": "zone-beta", "item-3": "zone-gamma" }),
    });
    expect(ok.correct).toBe(true);
    expect(ok.score).toBe(1);

    const malformed = scoreSurfaceResponse(spec, {
      surfaceId: "s-pairs",
      answer: "{not-json}",
    });
    expect(malformed.correct).toBe(false);
    expect(malformed.score).toBe(0);
  });
});
