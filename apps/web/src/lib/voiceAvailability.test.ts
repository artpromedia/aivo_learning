import { describe, expect, it } from "vitest";
import { voiceAvailabilityFor } from "./voiceAvailability";
import { num } from "./comprehension-language/wordProblem";

describe("voiceAvailabilityFor", () => {
  it("is unknown while the voice list is still loading", () => {
    expect(voiceAvailabilityFor([], "ar")).toBe("unknown");
  });
  it("matches on the base language", () => {
    const voices = [{ lang: "en-US" }, { lang: "de_DE" }, { lang: "ja-JP" }];
    expect(voiceAvailabilityFor(voices, "de")).toBe("available");
    expect(voiceAvailabilityFor(voices, "ja-JP")).toBe("available");
    expect(voiceAvailabilityFor(voices, "hi")).toBe("unavailable");
    expect(voiceAvailabilityFor(voices, "ar-EG")).toBe("unavailable");
  });
});

describe("word-problem number entry", () => {
  it("accepts locale digits and decimal commas", () => {
    expect(num("١٢")).toBe(12);
    expect(num("٢٫٥")).toBe(2.5);
    expect(num("१५")).toBe(15);
    expect(num("１２")).toBe(12);
    expect(num("2,5")).toBe(2.5);
    expect(num("7")).toBe(7);
    expect(num("")).toBeNull();
    expect(num("abc")).toBeNull();
  });
});
