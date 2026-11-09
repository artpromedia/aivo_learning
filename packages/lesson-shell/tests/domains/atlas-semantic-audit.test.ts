import { expect, it } from "vitest";
import { highestRoute } from "../../src/teaching/domains/atlas-elevation-routes.js";
import { ATLAS_SEMANTIC_OVERRIDES, ATLAS_SEMANTIC_REASONS } from "../../src/teaching/domains/atlas-semantic-audit.js";
import { atlasExample, atlasAnswer, atlasStateErrors, generateAtlasTeachingSegment, positionWord, atlasMisconceptions } from "../../src/teaching/domains/atlas.js";

it("compares peak elevations rather than total climb or the endpoint", () => {
  for (const [i, name] of ["Creek route", "Ridge route", "Valley route"].entries()) expect(atlasAnswer("atlas_elevation", atlasExample("atlas_elevation", "highest_route", i))).toBe(name);
  const routes = [{ name: "High start", profile: [{ distanceKm: 0, metres: 100 }, { distanceKm: 1, metres: 130 }, { distanceKm: 2, metres: 110 }] }, { name: "Big climb", profile: [{ distanceKm: 0, metres: 0 }, { distanceKm: 1, metres: 120 }] }];
  expect(highestRoute(routes)).toBe("High start");
  expect(() => highestRoute([])).toThrow("distinct routes");
  expect(() => highestRoute([{ name: "Empty", profile: [] }, routes[1]!])).toThrow("profiles");
  expect(() => highestRoute([routes[0]!, { ...routes[1]!, name: routes[0]!.name }])).toThrow("distinct routes");
  expect(() => highestRoute([routes[0]!, { name: "Tie", profile: [{ distanceKm: 0, metres: 0 }, { distanceKm: 1, metres: 130 }] }])).toThrow("ambiguous");
  expect(() => highestRoute([routes[0]!, { name: "Backwards", profile: [{ distanceKm: 1, metres: 0 }, { distanceKm: 0, metres: 130 }] }])).toThrow("profiles");
  const invalid = atlasExample("atlas_elevation", "highest_route"); delete invalid.routeProfiles;
  expect(atlasStateErrors("atlas_elevation", invalid)).toContain("Invalid or ambiguous route profiles");
});
for (const [id, spec] of Object.entries(ATLAS_SEMANTIC_OVERRIDES)) it(`semantic repair: ${id}`, () => {
  expect(ATLAS_SEMANTIC_REASONS[id]).toBeTruthy();
  expect(generateAtlasTeachingSegment(spec, { segmentId: "audit" })).not.toBeNull();
});
it("distinguishes between, next to but not between, and neither", () => {
  const a = { col: 1, row: 2 }, b = { col: 2, row: 2 };
  expect(positionWord(a, b, "reference_pair", { col: 3, row: 2 })).toBe("between");
  expect(positionWord(a, b, "reference_pair", { col: 4, row: 4 })).toBe("next to");
  expect(positionWord(a, { col: 5, row: 2 }, "reference_pair", { col: 3, row: 2 })).toBe("neither");
  expect(() => positionWord(a, b, "reference_pair")).toThrow("two reference places");
});
it("teaches both corners of the first-grade left/right route", () => {
  const spec = ATLAS_SEMANTIC_OVERRIDES["1.use-left-right"]!;
  expect(spec.kind).toBe("atlas_route");
  expect(spec.states!.map(s => atlasAnswer("atlas_route", s as Parameters<typeof atlasAnswer<"atlas_route">>[1]))).toEqual(["turn right → turn left", "turn left → turn right", "turn left → turn left"]);
  const segment = generateAtlasTeachingSegment(spec, { segmentId: "two-turns" })!;
  for (const c of segment.model.guided.choices) expect(c.label.split(" → ")).toHaveLength(2);
});
it("isolates ignored weights from an unreversed cost criterion", () => {
  const s = atlasExample("atlas_decision_matrix", "weighted_total");
  s.scores[0] = [4, 2, 3]; s.criteria = [{ name: "access", weight: 3, alternateWeight: 1, higherIsBetter: true }, { name: "cost", weight: 1, alternateWeight: 4, higherIsBetter: false }, { name: "habitat", weight: 2, alternateWeight: 2, higherIsBetter: true }];
  expect(atlasMisconceptions("atlas_decision_matrix", s)).toContainEqual(expect.objectContaining({ misconceptionId: "ignores_weights", label: "10 points" }));
});
