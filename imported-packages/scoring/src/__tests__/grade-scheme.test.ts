/**
 * GL-A4-3 — jurisdiction grade-band schemes.
 *
 * The bug these lock down: international curriculum was compiled into the
 * served snapshot with native band labels ("Year-1", "Primary-3",
 * "Grade-1") that no normalizer understood, so it was present and
 * unroutable. These tests assert the labels resolve, that the SAME label
 * resolves DIFFERENTLY per scheme (the reason a table beats a regex), and
 * that an unresolvable input is reported as one of two distinct honest
 * failures rather than a substituted band.
 */
import { describe, expect, it } from "vitest";

import {
  GRADE_SCHEMES,
  UNMAPPED_SCHEME_CODES,
  bandForEntryAge,
  bandsForSchemeLabel,
  describeSchemeMapping,
  gradeSchemeRegistryJson,
  isSchemeMapped,
  resolveSchemeGradeBand,
} from "../grade-scheme.js";
import { normalizeGradeBand } from "../delivery-level.js";

describe("bandForEntryAge", () => {
  it("anchors the US ladder at Kindergarten age 5", () => {
    expect(bandForEntryAge(5)).toBe("K");
    expect(bandForEntryAge(6)).toBe("1");
    expect(bandForEntryAge(11)).toBe("6");
    expect(bandForEntryAge(17)).toBe("12");
  });

  it("preserves the bands outside K-12 instead of clamping into it", () => {
    expect(bandForEntryAge(3)).toBe("PRE_K");
    expect(bandForEntryAge(4)).toBe("PRE_K");
    expect(bandForEntryAge(18)).toBe("ADULT");
  });

  it("returns null for an age that is not a schooling age", () => {
    expect(bandForEntryAge(2)).toBeNull();
    expect(bandForEntryAge(120)).toBeNull();
    expect(bandForEntryAge(Number.NaN)).toBeNull();
  });
});

describe("the labels that were silently dropped before this existed", () => {
  // Each of these is a band spelling that appears in the SERVED snapshot and
  // that normalizeGradeBand returns null for.
  const cases: Array<[string, string, string]> = [
    ["Year-1", "GB-KS", "K"],
    ["Primary-3", "NG-BASIC", "3"],
    ["Grade-1", "AE-CYCLE", "1"],
  ];

  it.each(cases)("%s under %s resolves to %s", (label, scheme, expected) => {
    // Precondition: this is exactly the input the old normalizer dropped.
    expect(normalizeGradeBand(label)).toBeNull();

    const resolved = resolveSchemeGradeBand(label, scheme);
    expect(resolved.status).toBe("resolved");
    if (resolved.status !== "resolved") return;
    expect(resolved.bands).toEqual([expected]);
    expect(resolved.basis).toBe("age-anchored");
  });
});

describe("the same native label means different things per scheme", () => {
  it("England Year 1 is a year behind Australia's and New Zealand matches England", () => {
    // This is the whole reason the registry is a per-scheme table: a regex
    // that maps "Year N" to grade N is wrong for England.
    expect(bandsForSchemeLabel("Year 1", "GB-KS")).toEqual(["K"]);
    expect(bandsForSchemeLabel("Year 1", "AU-YEARS")).toEqual(["1"]);
    expect(bandsForSchemeLabel("Year 1", "NZ-LEVELS")).toEqual(["K"]);
  });

  it("Nigeria's secondary ladders continue past primary without restarting", () => {
    expect(bandsForSchemeLabel("Primary 6", "NG-BASIC")).toEqual(["6"]);
    expect(bandsForSchemeLabel("JSS 1", "NG-BASIC")).toEqual(["7"]);
    expect(bandsForSchemeLabel("SSS 3", "NG-BASIC")).toEqual(["12"]);
    // The 9-year "Basic" continuum overlays Primary 1-6 + JSS 1-3.
    expect(bandsForSchemeLabel("Basic 9", "NG-BASIC")).toEqual(["9"]);
  });
});

describe("spans stay spans", () => {
  it("a multi-year band reports every band it covers, not a collapsed pick", () => {
    // UAE Cycle 1 is Grades 1-4. Collapsing it to "1" would silently lose
    // three quarters of the content's reach.
    expect(bandsForSchemeLabel("Cycle 1", "AE-CYCLE")).toEqual(["1", "2", "3", "4"]);
    expect(bandsForSchemeLabel("KS2", "GB-KS")).toEqual(["2", "3", "4", "5"]);
  });

  it("the K-12 span used by the platform-wide seed packs covers the ladder", () => {
    const bands = bandsForSchemeLabel("K-12", "US-K12");
    expect(bands).not.toBeNull();
    expect(bands![0]).toBe("K");
    expect(bands![bands!.length - 1]).toBe("12");
    expect(bands).toHaveLength(13);
  });
});

describe("spelling tolerance never bridges two different bands", () => {
  it("accepts hyphen, space, underscore and case variants of one label", () => {
    for (const spelling of ["Year-1", "year 1", "YEAR_1", "  Year1  ", "y1"]) {
      expect(bandsForSchemeLabel(spelling, "GB-KS")).toEqual(["K"]);
    }
  });

  it("does not let tolerance merge distinct bands", () => {
    expect(bandsForSchemeLabel("Year 1", "GB-KS")).toEqual(["K"]);
    expect(bandsForSchemeLabel("Year 11", "GB-KS")).toEqual(["10"]);
  });
});

describe("honest absence — two distinct failures, never a substitution", () => {
  it("a declared-but-unauthored scheme is reported as such", () => {
    // Singapore has a framework in the registry but its P1 entry age is
    // genuinely ambiguous, so no table was authored rather than guessed.
    const resolved = resolveSchemeGradeBand("Primary 1", "SG-PRIMARY");
    expect(resolved.status).toBe("scheme-not-mapped");
    expect(isSchemeMapped("SG-PRIMARY")).toBe(false);
    expect(UNMAPPED_SCHEME_CODES).toContain("SG-PRIMARY");
  });

  it("a bad label inside a mapped scheme is a different failure", () => {
    const resolved = resolveSchemeGradeBand("Year 99", "GB-KS");
    expect(resolved.status).toBe("label-not-recognized");
    if (resolved.status !== "label-not-recognized") return;
    // The caller is told what WOULD have worked, so a data error is fixable.
    expect(resolved.knownLabels).toContain("Year 1");
  });

  it("never returns a band for an input it did not understand", () => {
    for (const [label, scheme] of [
      ["", "GB-KS"],
      [null, "GB-KS"],
      ["Year 1", ""],
      ["Year 1", null],
      ["nonsense", "NG-BASIC"],
    ] as Array<[string | null, string | null]>) {
      expect(bandsForSchemeLabel(label, scheme)).toBeNull();
    }
  });
});

describe("every mapping can show its work", () => {
  it("explains the basis and refuses to claim content alignment", () => {
    const description = describeSchemeMapping("Year-1", "GB-KS");
    expect(description).toContain("GB-KS");
    expect(description).toContain("age 5");
    expect(description).toContain("K");
    // The honesty clause is part of the explanation, not a doc comment.
    expect(description).toContain("content alignment is not claimed");
  });

  it("has no explanation to give for something it did not resolve", () => {
    expect(describeSchemeMapping("Year 1", "SG-PRIMARY")).toBeNull();
  });
});

describe("registry integrity", () => {
  it("every entry maps to at least one band and is internally consistent", () => {
    for (const scheme of GRADE_SCHEMES.values()) {
      expect(scheme.entries.length).toBeGreaterThan(0);
      expect(scheme.source.length).toBeGreaterThan(20);
      for (const entry of scheme.entries) {
        expect(entry.bands.length).toBeGreaterThan(0);
        expect(entry.exitAge).toBeGreaterThanOrEqual(entry.entryAge);
        // A span's band count matches the years it covers.
        expect(entry.bands.length).toBe(
          bandsForSchemeLabel(entry.label, scheme.code)!.length,
        );
      }
    }
  });

  it("a mapped scheme is never also listed as unmapped", () => {
    for (const code of UNMAPPED_SCHEME_CODES) {
      expect(isSchemeMapped(code)).toBe(false);
    }
  });

  it("the emitted artifact round-trips the registry", () => {
    const json = gradeSchemeRegistryJson();
    expect(json.basis).toBe("age-anchored");
    expect(json.schemes).toHaveLength(GRADE_SCHEMES.size);
    const gb = json.schemes.find((s) => s.code === "GB-KS")!;
    const year1 = gb.entries.find((e) => e.label === "Year 1")!;
    expect(year1.bands).toEqual(["K"]);
    expect(year1.aliases).toContain("y1");
  });
});
