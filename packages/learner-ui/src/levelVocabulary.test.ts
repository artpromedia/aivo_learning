import { describe, it, expect } from "vitest";
import {
  describeLevel,
  normalizeLevelBand,
  levelBandIndex,
  type LevelPlacementStatus,
  type LevelAudience,
} from "./levelVocabulary.js";

const BANDS = ["PreK", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
const STATUSES: LevelPlacementStatus[] = ["placed", "finding", "observation", "unknown"];
const AUDIENCES: LevelAudience[] = ["learner", "parent"];

describe("normalizeLevelBand", () => {
  it.each([
    ["Grade 3", "3"], ["3", "3"], ["grade-12", "12"], ["K", "K"], ["kindergarten", "K"],
    ["PRE_K", "PreK"], ["PreK", "PreK"], ["g7", "7"],
  ])("%s → %s", (input, out) => expect(normalizeLevelBand(input)).toBe(out));

  it.each([["13"], ["0"], [""], ["band-3"], [null], [3]])("rejects %s", (input) =>
    expect(normalizeLevelBand(input)).toBeNull(),
  );

  it("orders PreK < K < 1..12", () => {
    expect(BANDS.map((b) => levelBandIndex(b))).toEqual([-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
});

describe("describeLevel — full band × status matrix", () => {
  for (const audience of AUDIENCES) {
    for (const status of STATUSES) {
      for (const level of BANDS) {
        for (const grade of BANDS) {
          it(`${audience} ${status} level=${level} grade=${grade}`, () => {
            const d = describeLevel({ deliveryBand: level, gradeBand: grade, placementStatus: status }, audience);
            const caughtUp = levelBandIndex(level)! >= levelBandIndex(grade)!;
            expect(d.caughtUp).toBe(caughtUp);
            if (audience === "learner") {
              // Learner copy never mentions the grade.
              expect(d.primary).toEqual({ key: "levels.learner.level", values: { level } });
            } else if (caughtUp) {
              expect(d.primary).toEqual({ key: "levels.parent.atGrade", values: { grade } });
            } else {
              expect(d.primary).toEqual({ key: "levels.parent.workingToward", values: { level, grade } });
            }
            if (status === "unknown") expect(d.qualifier).toBeNull();
            else expect(d.qualifier?.key).toBe(`levels.status.${audience}.${status}`);
          });
        }
      }
    }
  }
});

describe("describeLevel — missing facts", () => {
  it("learner with no level is finding their level, no duplicate qualifier", () => {
    const d = describeLevel({ deliveryBand: null, gradeBand: "4", placementStatus: "finding" }, "learner");
    expect(d.primary.key).toBe("levels.learner.finding");
    expect(d.qualifier).toBeNull();
  });
  it("parent copy degrades level → grade → not measured", () => {
    expect(describeLevel({ deliveryBand: "2", gradeBand: null }, "parent").primary.key).toBe("levels.parent.levelOnly");
    expect(describeLevel({ deliveryBand: null, gradeBand: "5" }, "parent").primary.key).toBe("levels.parent.gradeOnly");
    expect(describeLevel({ deliveryBand: undefined, gradeBand: undefined }, "parent").primary.key).toBe("levels.parent.notMeasured");
  });
  it("low-confidence placement reads as an early estimate", () => {
    const d = describeLevel({ deliveryBand: "3", gradeBand: "6", placementStatus: "placed", confidence: "low" }, "parent");
    expect(d.qualifier?.key).toBe("levels.status.parent.placedEarly");
  });
  it("unknown status strings never leak", () => {
    const d = describeLevel({ deliveryBand: "3", gradeBand: "6", placementStatus: "bogus" as never }, "parent");
    expect(d.qualifier).toBeNull();
  });
});
