import { describe, expect, it } from "vitest";
import { teachingVariantSourceLabelKey, type TeachingVariantSourceLabelInput } from "../src/teaching-source-label.js";

describe("teaching variant source labels", () => {
  const base: TeachingVariantSourceLabelInput = {
    source: "plain",
    serverVariant: "train_cargo",
    interestVariant: "train_cargo",
    currentVariant: "train_cargo",
    learnerChangedThisSession: false,
  };

  it.each([
    ["plain picture suppresses every source", { ...base, source: "learner_choice", currentVariant: "plain", learnerChangedThisSession: true }, null],
    ["an in-session learner change wins over profile interest", { ...base, source: "profile_interest", currentVariant: "orange", learnerChangedThisSession: true }, "youPickedThis"],
    ["a server learner choice is labeled", { ...base, source: "learner_choice", currentVariant: "orange", serverVariant: "orange" }, "youPickedThis"],
    ["a profile choice is labeled while its server variant is shown", { ...base, source: "profile_interest" }, "fromInterests"],
    ["a profile choice is not labeled after an untracked variant change", { ...base, source: "profile_interest", currentVariant: "orange" }, null],
    ["an interest variant is labeled without a server source", { ...base, source: null }, "fromInterests"],
    ["a different variant is not labeled without a server source", { ...base, source: null, currentVariant: "orange" }, null],
    ["an explicit plain source does not imply an interest choice", { ...base, source: "plain" }, null],
  ] as const)("returns the correct key when %s", (_case, input, expected) => {
    expect(teachingVariantSourceLabelKey(input)).toBe(expected);
  });
});
