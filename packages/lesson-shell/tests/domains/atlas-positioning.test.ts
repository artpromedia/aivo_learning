import { describe, expect, it } from "vitest";
import { atlasAnswer, atlasExample, atlasStateErrors, atlasStateSchemas, feedbackType, gridPlacement, gridRangeCandidates, gridRef, ATLAS_PUBLIC_CITIES } from "../../src/teaching/domains/atlas.js";

describe("Atlas public geography and exact positioning", () => {
  it("intersects three measured grid ranges without mutating them", () => {
    for (let i = 0; i < 3; i++) {
      const s = atlasExample("atlas_grid_map", "gps_trilateration", i), before = structuredClone(s);
      const candidates = gridRangeCandidates(s.cols, s.rows, s.beacons!);
      expect(candidates).toHaveLength(1);
      expect(atlasAnswer("atlas_grid_map", s)).toBe(gridRef(candidates[0]!));
      expect(atlasStateErrors("atlas_grid_map", s)).toEqual([]);
      expect(s).toEqual(before);
    }
  });
  it("distinguishes empty, ambiguous and inconsistent range intersections", () => {
    expect(() => gridRangeCandidates(3, 3, [])).toThrow("At least one range");
    expect(gridRangeCandidates(3, 3, [{ id: "a", name: "A", col: 1, row: 1, radiusSquared: 1 }])).toHaveLength(4);
    const s = atlasExample("atlas_grid_map", "gps_trilateration");
    s.beacons![0]!.radiusSquared = 1000;
    expect(gridRangeCandidates(s.cols, s.rows, s.beacons!)).toEqual([]);
    expect(atlasStateErrors("atlas_grid_map", s)).not.toEqual([]);
    expect(atlasStateSchemas.atlas_grid_map.safeParse({ ...s, beacons: [{ ...s.beacons![0], radiusSquared: -1 }] }).success).toBe(false);
  });
  it("requires independent, agreeing placement references and hides the missing landmark", () => {
    const s = atlasExample("atlas_grid_map", "mental_map"), before = structuredClone(s);
    expect(s.features).toHaveLength(5);
    expect(s.hiddenFeature).toBe(s.to);
    expect(gridPlacement(s.features, s.placementClues!)).toEqual({ col: 3, row: 2 });
    expect(atlasAnswer("atlas_grid_map", s)).toBe("D3");
    expect(() => gridPlacement(s.features, [])).toThrow();
    expect(() => gridPlacement(s.features, [{ reference: "missing", deltaCol: 0, deltaRow: 0 }])).toThrow();
    s.placementClues![0]!.deltaCol++;
    expect(atlasStateErrors("atlas_grid_map", s)).not.toEqual([]);
    expect(before.features[1]!.name).toBe("York");
  });
  it("uses approximate real city centres without forcing them onto 15-degree intersections", () => {
    expect(ATLAS_PUBLIC_CITIES.map(p => p.name)).toEqual(["London", "Tokyo", "Sydney"]);
    const s = atlasExample("atlas_lat_long", "named_place");
    expect(s.coordinateMode).toBe("continuous");
    expect(atlasStateErrors("atlas_lat_long", s)).toEqual([]);
    expect(atlasStateSchemas.atlas_lat_long.safeParse({ ...s, points: [{ ...s.points[0], lat: 100 }, s.points[1]] }).success).toBe(false);
    expect(atlasStateErrors("atlas_lat_long", { ...s, coordinateMode: "graticule" })).not.toEqual([]);
  });
  it("traces feedback signs rather than treating positive as beneficial", () => {
    expect(feedbackType([], [])).toBe("no closed feedback");
    expect([0, 1, 2].map(i => atlasAnswer("atlas_flow_chain", atlasExample("atlas_flow_chain", "feedback_sign", i)))).toEqual(["amplifying feedback", "balancing feedback", "no closed feedback"]);
    const s = atlasExample("atlas_flow_chain", "feedback_sign");
    expect(() => feedbackType(s.nodes, [{ from: "a", to: "b" }])).toThrow();
    expect(() => feedbackType(s.nodes, [...s.links, s.links[0]!])).toThrow();
  });
});
