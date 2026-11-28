import { describe, expect, it } from "vitest";
import { LJ_D7_FLOOR_CANDIDATES } from "../coverage-floor/lj-d7-floor-candidates.js";
import { validateContentPack } from "../validate.js";

describe("LJ WS6: LJ-D7 coverage floor lesson candidates", () => {
  it("provides >= 3 pending_human_review scored lessons per required subject and band slice", () => {
    const requiredSlices: Array<[string, string]> = [
      ["6-8", "math"],
      ["6-8", "reading"],
      ["6-8", "writing"],
      ["6-8", "science"],
      ["6-8", "social_studies"],
      ["9-12", "math"],
      ["9-12", "reading"],
      ["9-12", "writing"],
      ["9-12", "science"],
      ["9-12", "social_studies"],
      ["k5", "writing"],
      ["k5", "life_skills"],
    ];

    expect(LJ_D7_FLOOR_CANDIDATES.length).toBe(36);
    for (const [bandGroup, subjectLabel] of requiredSlices) {
      const matching = LJ_D7_FLOOR_CANDIDATES.filter(
        (c) => c.bandGroup === bandGroup && c.subjectLabel === subjectLabel,
      );
      expect(matching.length, `${bandGroup}/${subjectLabel}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("marks every candidate pending_human_review with approvedBy null and passes validateContentPack", () => {
    for (const candidate of LJ_D7_FLOOR_CANDIDATES) {
      expect(candidate.reviewStatus).toBe("pending_human_review");
      expect(candidate.approvedBy).toBeNull();
      const issues = validateContentPack(candidate.pack);
      expect(issues, `${candidate.id}: ${JSON.stringify(issues)}`).toEqual([]);
    }
  });
});
