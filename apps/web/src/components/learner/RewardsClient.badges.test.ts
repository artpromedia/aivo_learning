import { describe, it, expect } from "vitest";
import { badgeDisplay } from "./RewardsClient";

describe("badgeDisplay", () => {
  it("maps the completion-rollup badge keys to known presentation meta", () => {
    for (const key of ["first_lesson", "streak_3", "streak_7", "lessons_10", "lessons_25"]) {
      const d = badgeDisplay(key);
      expect(d.known).toBe(true);
      expect(d.emoji.length).toBeGreaterThan(0);
      expect(d.bg.length).toBeGreaterThan(0);
    }
  });

  it("renders an unknown (future) badge key from its real key, never fabricated", () => {
    const d = badgeDisplay("summer_reading-champ");
    expect(d.known).toBe(false);
    expect(d.emoji).toBe("🏅");
    expect(d.fallbackLabel).toBe("Summer Reading Champ");
  });
});
