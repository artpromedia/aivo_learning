import { describe, it, expect } from "vitest";
import { pathPct } from "../LevelChip";

describe("LevelChip path meter (FX02)", () => {
  it("is full when caught up", () => {
    expect(pathPct({ skillsMastered: 3, skillsToGrade: 0, caughtUp: true })).toBe(100);
  });
  it("is mastered / (mastered + to grade)", () => {
    expect(pathPct({ skillsMastered: 6, skillsToGrade: 18, caughtUp: false })).toBe(25);
  });
  it("renders no meter when the server has no count", () => {
    expect(pathPct({ skillsMastered: 0, skillsToGrade: null, caughtUp: false })).toBeNull();
    expect(pathPct({ skillsMastered: 0, skillsToGrade: 0, caughtUp: false })).toBeNull();
  });
});
