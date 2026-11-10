import { expect, it } from "vitest";
import { atlasExample, atlasAnswer, atlasStateErrors, coordinateRoute, outsideBoundaryZones } from "../../src/teaching/domains/atlas.js";

it("matches four signed waypoints in travel order", () => {
  const s = atlasExample("atlas_lat_long", "coordinate_route");
  expect(atlasAnswer("atlas_lat_long", s)).toBe("London → Tokyo → Sydney → Wellington");
  expect(() => coordinateRoute(s.points, [])).toThrow("four stops");
  expect(() => coordinateRoute(s.points, [...s.routeCoordinates!.slice(0, 3), { lat: 0, lon: 0 }])).toThrow("one matching marker");
  expect(() => coordinateRoute([...s.points, s.points[0]!], s.routeCoordinates!)).toThrow("one matching marker");
  expect(atlasStateErrors("atlas_lat_long", { ...s, routeCoordinates: undefined })).toContain("A coordinate route needs four stops");
});
it("finds a spatial exception and supports antimeridian-crossing zones", () => {
  const s = atlasExample("atlas_lat_long", "belt_outlier");
  expect(atlasAnswer("atlas_lat_long", s)).toBe("Hawaii eruption");
  expect(() => outsideBoundaryZones(s.points, [])).toThrow("zones required");
  expect(() => outsideBoundaryZones(s.points, [{ south: -90, north: 90, west: -180, east: 180 }])).toThrow("Exactly one");
  expect(outsideBoundaryZones([{ name: "east", lat: 0, lon: 175 }, { name: "west", lat: 0, lon: -175 }, { name: "outside", lat: 0, lon: 0 }], [{ south: -10, north: 10, west: 170, east: -170 }])).toBe("outside");
});
