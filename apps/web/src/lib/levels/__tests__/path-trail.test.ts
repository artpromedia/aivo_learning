import { describe, it, expect } from "vitest";
import { buildPathTrail } from "../pathTrail";

describe("buildPathTrail (FX02)", () => {
  it("marks mastered / current / next from the server bands", () => {
    expect(buildPathTrail("Grade 3", "Grade 5")).toEqual([
      { band: "1", state: "mastered" },
      { band: "2", state: "mastered" },
      { band: "3", state: "current" },
      { band: "4", state: "next" },
      { band: "5", state: "next" },
    ]);
  });
  it("starts at PreK at the bottom and ends on current when caught up", () => {
    expect(buildPathTrail("K", "K")).toEqual([
      { band: "PreK", state: "mastered" },
      { band: "K", state: "current" },
    ]);
  });
  it("is empty when the delivery level is unknown", () => {
    expect(buildPathTrail(null, "Grade 4")).toEqual([]);
    expect(buildPathTrail("band-x", "Grade 4")).toEqual([]);
  });
});
