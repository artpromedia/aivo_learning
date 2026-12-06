import { describe, expect, it } from "vitest";
import { mapAccommodations } from "./accommodation-tokens.js";

describe("mapAccommodations (DV7)", () => {
  it("maps canonical plan wording, not exact text", () => {
    const r = mapAccommodations([
      "Extended time (1.5x)",
      "Read aloud of test items (not reading comprehension)",
      "Frequent breaks",
      "Use of a calculator for math computation",
      "Preferential seating in a quiet setting",
      "Large print materials",
    ]);
    expect(r.mapped.map((m) => m.token)).toEqual([
      "extended_time",
      "read_aloud",
      "breaks",
      "calculator",
      "low_stimulation",
      "large_text",
    ]);
    expect(r.mapped[0]!.params).toEqual({ factor: 1.5 });
    expect(r.unmapped).toEqual([]);
  });

  it("reads the time factor in the common spellings", () => {
    const factor = (t: string) => mapAccommodations([t]).mapped[0]?.params.factor;
    expect(factor("Extra time: time and a half")).toBe(1.5);
    expect(factor("Extended time 2x on assessments")).toBe(2);
    expect(factor("Additional time (50 percent)")).toBe(1.5);
    expect(factor("Extended time as needed")).toBeUndefined();
  });

  it("lists wording it cannot map instead of dropping it", () => {
    const r = mapAccommodations(["Check-in with counselor each morning", "Extended time (1.5x)"]);
    expect(r.unmapped).toEqual(["Check-in with counselor each morning"]);
    expect(r.mapped.map((m) => m.token)).toEqual(["extended_time"]);
  });

  it("one wording can set several tokens, and a token is set once", () => {
    const r = mapAccommodations(["Visual schedule with first-then board", "First/then board"]);
    expect(r.mapped.map((m) => m.token).sort()).toEqual(["first_then", "visual_schedule"]);
  });
});

describe("ACCOMMODATION_TOKEN_SEED (DB-10 seed as data)", () => {
  it("every pattern is already normalized and every token is in SUPPORT_TOKENS", async () => {
    const { ACCOMMODATION_TOKEN_SEED } = await import("./accommodation-token-seed.js");
    const { normalizeAccommodationText } = await import("./accommodation-tokens.js");
    const { SUPPORT_TOKENS } = await import("@aivo/aivo-intelligence-contracts");
    for (const row of ACCOMMODATION_TOKEN_SEED) {
      expect(normalizeAccommodationText(row.pattern), row.pattern).toBe(row.pattern);
      expect(SUPPORT_TOKENS as readonly string[]).toContain(row.supportToken);
      expect(row.match).toBe("keyword");
    }
  });

  it("matches on word boundaries, not inside other words", () => {
    expect(mapAccommodations(["Scribed notes provided by teacher"]).unmapped).toEqual(["Scribed notes provided by teacher"]);
    expect(mapAccommodations(["Access to a scribe"]).mapped.map((m) => m.token)).toEqual(["scribe"]);
  });
});
