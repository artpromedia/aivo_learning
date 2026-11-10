import { describe, expect, it } from "vitest";
import { teachingVariantSourceLabelKey } from "../src/teaching-source-label.js";

describe("teaching variant source labels", () => {
  it.each([
    ["profile_interest", "fromInterests"],
    ["learner_choice", "youPickedThis"],
    ["plain", null],
  ] as const)("maps %s to its source label", (source, key) => {
    expect(teachingVariantSourceLabelKey(source)).toBe(key);
  });
});
