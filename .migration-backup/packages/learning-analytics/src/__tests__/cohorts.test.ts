import { describe, it, expect } from "vitest";
import {
  K_ANONYMITY_MIN,
  SUPPRESSED_TOKEN,
  cohortCellKey,
  parseCohortCellKey,
  isValidCohort,
  suppression,
  suppressValue,
  type CohortDimensions,
} from "../cohorts.js";

const CELL: CohortDimensions = {
  ageBand: "g3_5",
  profile: "supported",
  inputMethod: "switch",
  locale: "es",
  deviceClass: "android_tablet",
  context: "school",
};

describe("cohort cells", () => {
  it("round-trips a valid cohort cell key", () => {
    const key = cohortCellKey(CELL);
    expect(parseCohortCellKey(key)).toEqual(CELL);
  });

  it("rejects a cohort with an out-of-enum value", () => {
    expect(isValidCohort({ ...CELL, profile: "gifted" as never })).toBe(false);
    expect(isValidCohort({ ...CELL, ageBand: "adult" as never })).toBe(false);
    expect(isValidCohort(null)).toBe(false);
  });

  it("accepts every canonical dimension member", () => {
    expect(isValidCohort(CELL)).toBe(true);
    expect(isValidCohort({ ...CELL, profile: "safe_unknown" })).toBe(true);
  });
});

describe("k-anonymity (privacy threshold)", () => {
  it(`suppresses a cell below k=${K_ANONYMITY_MIN}`, () => {
    for (let n = 0; n < K_ANONYMITY_MIN; n++) expect(suppression(n)).toBe("suppressed");
    expect(suppression(K_ANONYMITY_MIN)).toBe("ok");
    expect(suppression(K_ANONYMITY_MIN + 5)).toBe("ok");
  });

  it("suppresses by DISTINCT LEARNER count, not event count", () => {
    // 10 000 events from 3 learners is still 3 learners → suppressed.
    expect(suppressValue(0.42, 3)).toBe(SUPPRESSED_TOKEN);
    expect(suppressValue(0.42, K_ANONYMITY_MIN)).toBe(0.42);
  });

  it("never returns 0 for a suppressed cell (missing is not passing)", () => {
    const v = suppressValue(0, 2);
    expect(v).toBe(SUPPRESSED_TOKEN);
    expect(v).not.toBe(0);
  });
});
