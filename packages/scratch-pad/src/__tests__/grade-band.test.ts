import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const INPUTS = [
  undefined,
  null,
  "",
  "PRE_K",
  "pre_k",
  "Pre_K",
  "K",
  "k",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
  "ADULT",
  "adult",
  "Adult",
  "0",
  "13",
  "-1",
  "PREK",
  "pre-k",
  "K-2",
  "3-5",
  "6-8",
  "9-12",
  " 3",
  "3 ",
  "03",
  "1.0",
  "ADULTS",
  "g35",
  "prek2",
  "unknown",
] as const;

// Verbatim 4734b0db8 implementation.
function legacyGradeBandToAgeTier(gradeBand: string | undefined | null) {
  switch ((gradeBand ?? "").toUpperCase()) {
    case "PRE_K":
    case "K":
    case "1":
    case "2":
      return "K_2";
    case "3":
    case "4":
    case "5":
      return "3_5";
    case "6":
    case "7":
    case "8":
      return "6_8";
    case "9":
    case "10":
    case "11":
    case "12":
    case "ADULT":
      return "9_12";
    default:
      return "3_5";
  }
}

describe("gradeBandToAgeTier compatibility", () => {
  it("keeps the previous module export set", async () => {
    const module = await import("../grade-band.js");
    expect(Object.keys(module).sort()).toEqual(["gradeBandToAgeTier"]);
  });

  it("remains exported from the package index", () => {
    const index = readFileSync(new URL("../index.ts", import.meta.url), "utf8");
    expect(index).toContain('export { gradeBandToAgeTier } from "./grade-band.js";');
  });

  it.each(INPUTS)("matches the previous mapping for %s in src and dist", async (input) => {
    const source = await import("../grade-band.js");
    const dist = await import("../../dist/grade-band.js");
    const expected = JSON.stringify(legacyGradeBandToAgeTier(input));

    expect(JSON.stringify(source.gradeBandToAgeTier(input))).toBe(expected);
    expect(JSON.stringify(dist.gradeBandToAgeTier(input))).toBe(expected);
  });
});
