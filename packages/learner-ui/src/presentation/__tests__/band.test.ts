// @vitest-environment node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import {
  REGISTER_PROFILES,
  ageBandFromCatalogue,
  ageBandFromGrade,
  catalogueBandForAgeBand,
  contentBandForAgeBand,
  contentBandFromGrade,
  registerFallbackForContentBand,
  resolveRegister,
  scratchPadTierForAgeBand,
  scratchPadTierFromGrade,
  type AgeBand,
} from "../band.js";

const tokens = JSON.parse(
  readFileSync(fileURLToPath(new URL("../../../../design-tokens/tokens.json", import.meta.url)), "utf8"),
) as {
  root: { register: Record<string, Record<string, string | number>> };
  native: { register: Record<string, Record<string, string | number>> };
};

describe("band mapping", () => {
  it("maps every supported grade to its learner age band", () => {
    const expected: Record<string, AgeBand> = {
      PRE_K: "prek2",
      K: "prek2",
      "1": "prek2",
      "2": "prek2",
      "3": "g35",
      "4": "g35",
      "5": "g35",
      "6": "g68",
      "7": "g68",
      "8": "g68",
      "9": "g912",
      "10": "g912",
      "11": "g912",
      "12": "g912",
      ADULT: "g912",
    };

    for (const [grade, ageBand] of Object.entries(expected)) {
      expect(ageBandFromGrade(grade), grade).toBe(ageBand);
      expect(scratchPadTierFromGrade(grade), grade).toBe(scratchPadTierForAgeBand(ageBand));
    }
    for (let grade = 1; grade <= 12; grade += 1) {
      expect(ageBandFromGrade(grade), String(grade)).toBe(expected[String(grade)]);
    }
  });

  it("matches grades case-insensitively and returns null for unknown grades", () => {
    expect(ageBandFromGrade("pre_k")).toBe("prek2");
    expect(ageBandFromGrade("k")).toBe("prek2");
    expect(ageBandFromGrade("adult")).toBe("g912");
    for (const grade of ["", "PreK", "13", "unknown", null, undefined, 0, -1]) {
      expect(ageBandFromGrade(grade), String(grade)).toBeNull();
    }
    for (const grade of ["", "PreK", "13", "unknown", null, undefined, 0, -1]) {
      expect(scratchPadTierFromGrade(grade), String(grade)).toBe("3_5");
    }
  });

  it("maps catalogue, content, and scratch-pad bands", () => {
    const expected = [
      ["K-2", "prek2", "k5", "K_2"],
      ["3-5", "g35", "k5", "3_5"],
      ["6-8", "g68", "6-8", "6_8"],
      ["9-12", "g912", "9-12", "9_12"],
    ] as const;

    for (const [catalogue, ageBand, contentBand, scratchTier] of expected) {
      expect(ageBandFromCatalogue(catalogue)).toBe(ageBand);
      expect(catalogueBandForAgeBand(ageBand)).toBe(catalogue);
      expect(contentBandForAgeBand(ageBand)).toBe(contentBand);
      expect(scratchPadTierForAgeBand(ageBand)).toBe(scratchTier);
    }
    expect(ageBandFromCatalogue(null)).toBeNull();
    expect(ageBandFromCatalogue("PreK")).toBeNull();
    expect(contentBandFromGrade("PRE_K")).toBe("k5");
    expect(contentBandFromGrade("7")).toBe("6-8");
    expect(contentBandFromGrade("ADULT")).toBe("9-12");
    expect(contentBandFromGrade("unknown")).toBeNull();
  });

  it("uses the learner age when known and content fallback when unknown", () => {
    expect(resolveRegister({ learnerAge: "g912", contentBand: "k5" })).toEqual({
      register: "g912",
      content: "k5",
      source: "learner_age",
    });
    expect(resolveRegister({ learnerAge: null, contentBand: "k5" })).toEqual({
      register: "g35",
      content: "k5",
      source: "content_fallback",
    });
    expect(registerFallbackForContentBand("6-8")).toBe("g68");
    expect(registerFallbackForContentBand("9-12")).toBe("g912");
  });

  it("keeps register profiles in parity with register tokens", () => {
    for (const ageBand of Object.keys(REGISTER_PROFILES) as AgeBand[]) {
      const profile = REGISTER_PROFILES[ageBand];
      const root = tokens.root.register[ageBand];
      const native = tokens.native.register[ageBand];
      const px = (value: string | number) =>
        typeof value === "number" ? value : Number.parseFloat(value) * 16;

      expect(profile.density).toBe(ageBand);
      expect(profile.register).toBe(
        ageBand === "g912" ? "studio" : ageBand === "g68" ? "structured" : "concrete",
      );
      expect(profile.audioFirst).toBe(ageBand === "prek2");
      expect(profile.minTargetPx).toBe(px(root.target));
      expect(profile.coachPx).toBe(px(root.coach));
      expect(profile.maxChoices).toBe(Number(root["max-choices"]));
      expect(profile.quietMotion).toBe(root["motion-budget"] === "quiet");
      expect(native.target).toBe(profile.minTargetPx);
      expect(native.coach).toBe(profile.coachPx);
      expect(native.maxChoices).toBe(profile.maxChoices);
    }
  });
});
