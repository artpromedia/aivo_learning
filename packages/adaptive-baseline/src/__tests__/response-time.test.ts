/**
 * Response times are stored in the run state as the client sent them and the
 * profile's processing speed is written to an integer column
 * (learner_profiles.processing_speed_ms). A fractional time, or one beyond a
 * 32-bit integer, used to reach that column unchanged through the median and
 * the finalize could then never commit.
 *
 * Pinned here: the one rule for a usable timing (normalizeResponseTimeMs),
 * and that the profile statistic is a whole number within the bound for any
 * run state, including states recorded before answers were normalised.
 */
import { describe, it, expect } from "vitest";
import {
  MAX_RESPONSE_TIME_MS,
  buildLearningProfile,
  initBaseline,
  normalizeResponseTimeMs,
  recordResponse,
  type BaselineItem,
} from "../index.js";

const bank: BaselineItem[] = Array.from({ length: 6 }, (_, i) => ({
  id: `rt${i + 1}`,
  skillId: "math.add.k",
  difficulty: -1 + i * 0.4,
  modalities: ["visual"],
  lightReading: true,
  gradeBand: "K",
}));

/** A run state whose correct answers carry exactly these stored times. */
function stateWithTimes(times: readonly number[]) {
  let s = initBaseline();
  times.forEach((responseTimeMs, i) => {
    s = recordResponse({
      state: s,
      item: bank[i],
      response: { itemId: bank[i].id, correct: true, responseTimeMs },
    });
  });
  return s;
}

describe("normalizeResponseTimeMs", () => {
  it("keeps a whole number of milliseconds within the bound", () => {
    expect(normalizeResponseTimeMs(0)).toBe(0);
    expect(normalizeResponseTimeMs(900)).toBe(900);
    expect(normalizeResponseTimeMs(MAX_RESPONSE_TIME_MS)).toBe(MAX_RESPONSE_TIME_MS);
  });

  it("rounds a fractional time to the nearest millisecond", () => {
    expect(normalizeResponseTimeMs(2345.678)).toBe(2346);
    expect(normalizeResponseTimeMs(0.4)).toBe(0);
  });

  it("answers null for a value that is not a timing", () => {
    for (const v of [undefined, null, "900", Number.NaN, Number.POSITIVE_INFINITY, -1, {}]) {
      expect(normalizeResponseTimeMs(v)).toBeNull();
    }
  });

  it("answers null beyond the bound: a broken clock is not a long answer", () => {
    expect(normalizeResponseTimeMs(MAX_RESPONSE_TIME_MS + 1)).toBeNull();
    expect(normalizeResponseTimeMs(2147483648)).toBeNull();
    // Date.now() minus a "shown at" of 0.
    expect(normalizeResponseTimeMs(1794777218327)).toBeNull();
  });

  it("the bound fits the integer column the statistic is stored in", () => {
    expect(MAX_RESPONSE_TIME_MS).toBeLessThanOrEqual(2147483647);
  });
});

describe("processingSpeedMs for stored run states", () => {
  it("is a whole number when an odd count of stored times is fractional", () => {
    const p = buildLearningProfile(stateWithTimes([2345.678]), bank);
    expect(p.processingSpeedMs).toBe(2346);
    expect(p.processingSpeedSampleCount).toBe(1);
    expect(p.processingSpeedStatus).toBe("measured");
  });

  it("is a whole number for an even count of fractional times", () => {
    const p = buildLearningProfile(stateWithTimes([1000.4, 1001.4]), bank);
    expect(Number.isInteger(p.processingSpeedMs)).toBe(true);
    expect(p.processingSpeedMs).toBe(1001);
  });

  it("leaves a stored time beyond the bound out of the median", () => {
    const p = buildLearningProfile(stateWithTimes([800, 1794777218327, 1200, 1794777218327]), bank);
    expect(p.processingSpeedMs).toBe(1000);
    expect(p.processingSpeedSampleCount).toBe(2);
  });

  it("reports no observed timing when every stored time is beyond the bound", () => {
    const p = buildLearningProfile(stateWithTimes([1794777218327, 2147483648, 1794777218327]), bank);
    expect(p.processingSpeedMs).toBe(0);
    expect(p.processingSpeedSampleCount).toBe(0);
    expect(p.processingSpeedStatus).toBe("not_observed");
  });
});
