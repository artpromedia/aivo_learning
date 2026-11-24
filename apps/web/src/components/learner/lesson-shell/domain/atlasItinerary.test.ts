import { describe, expect, it } from "vitest";
import { EMPTY_ATLAS_ITINERARY, reduceAtlasItinerary, sortAtlasStops } from "./atlasItinerary";

describe("Atlas itinerary", () => {
  it("starts empty and sorts stops by their labels", () => {
    expect(EMPTY_ATLAS_ITINERARY.route).toEqual([]);
    expect(sortAtlasStops([{ label: "School" }, { label: "Home" }]).map(({ label }) => label))
      .toEqual(["Home", "School"]);
  });

  it("adds, moves, removes, clears, and undoes one route change", () => {
    let state = EMPTY_ATLAS_ITINERARY;
    state = reduceAtlasItinerary(state, { type: "add", id: "home" });
    state = reduceAtlasItinerary(state, { type: "add", id: "park" });
    state = reduceAtlasItinerary(state, { type: "move", from: 0, to: 1 });
    expect(state.route).toEqual(["park", "home"]);
    state = reduceAtlasItinerary(state, { type: "remove", id: "park" });
    state = reduceAtlasItinerary(state, { type: "clear" });
    expect(state.route).toEqual([]);
    expect(reduceAtlasItinerary(state, { type: "undo" }).route).toEqual(["home"]);
  });
});
