/**
 * Twin test: @aivo/scoring's subject keying and the four-area Discovery
 * vocabulary in @aivo/aivo-intelligence-contracts (1.6.0) must agree.
 *
 * Producers key `delivery_levels` / placements with `canonicalSubjectKey`;
 * every Discovery consumer maps subjects to areas with the contracts'
 * `discoveryAreaForSubject` (through `canonicalizeSubject`). If the two ever
 * disagreed, a placement could land in the wrong Discovery area (or social
 * studies could be read as SEL). Lives here, not in the contracts package,
 * so the frozen contracts package never depends on a logic package.
 */
import {
  DISCOVERY_AREA_SUBJECTS,
  OPERATIONAL_GRADE_BANDS,
  canonicalizeSubject,
  discoveryAreaForSubject,
  resolveDiscoverySubject,
} from "@aivo/aivo-intelligence-contracts";
import { describe, expect, it } from "vitest";

import { GRADE_BANDS, canonicalSubjectKey, umbrellaSubjectKeys } from "../delivery-level.js";

/** Spellings producers and consumers actually use, grouped by the area they must land in. */
const SPELLINGS: Record<"math" | "ela" | "speech" | "sel" | "none", string[]> = {
  math: ["math", "Math", "mathematics", "Mathematics"],
  ela: [
    "reading",
    "Reading",
    "writing",
    "Writing",
    "ela",
    "ELA",
    "english",
    "English Language Arts",
    "english language arts",
    "Reading & Writing",
    "reading and writing",
    "reading_and_writing",
  ],
  speech: ["speech", "Speech", "Speech & Language Therapy", "speech and language therapy", "speech_and_language_therapy"],
  sel: ["sel", "SEL", "social", "Social", "Social-Emotional Learning", "social emotional learning", "social_emotional_learning"],
  none: [
    "social_studies",
    "social-studies",
    "Social Studies",
    "History & Social Studies",
    "history and social studies",
    "science",
    "Science",
    "coding",
    "geography",
    "Life Skills & Executive Function",
    "executive_function",
  ],
};

const areaOf = (s: string | null) => discoveryAreaForSubject(s)?.area ?? null;

describe("canonicalSubjectKey ⇄ contracts canonicalizeSubject agree on the Discovery area", () => {
  for (const [expected, spellings] of Object.entries(SPELLINGS)) {
    for (const spelling of spellings) {
      it(`${JSON.stringify(spelling)} → ${expected}`, () => {
        const want = expected === "none" ? null : expected;
        // The raw spelling (contracts path) …
        expect(areaOf(spelling)).toBe(want);
        // … and the @aivo/scoring key a producer persisted for it land in the same area.
        expect(areaOf(canonicalSubjectKey(spelling))).toBe(want);
      });
    }
  }

  it("scoring keys of the four-area subjects canonicalize into DISCOVERY_AREA_SUBJECTS", () => {
    for (const area of ["math", "ela", "speech", "sel"] as const) {
      for (const spelling of SPELLINGS[area]) {
        const canonical = canonicalizeSubject(canonicalSubjectKey(spelling));
        expect(DISCOVERY_AREA_SUBJECTS[area], spelling).toContain(canonical);
      }
    }
  });

  it("resolveDiscoverySubject names the same canonical subject as the scoring key (umbrellas aside)", () => {
    for (const spelling of Object.values(SPELLINGS).flat()) {
      const resolved = resolveDiscoverySubject(spelling);
      if (!resolved.recognized || resolved.umbrella) continue;
      expect(canonicalizeSubject(canonicalSubjectKey(spelling)), spelling).toBe(resolved.canonical);
    }
    // Every social-studies spelling a producer uses is RECOGNIZED on the contracts side, so an
    // instructional context can never carry it as SEL.
    for (const spelling of ["social_studies", "social-studies", "Social Studies", "History & Social Studies"]) {
      expect(resolveDiscoverySubject(spelling), spelling).toStrictEqual({
        recognized: true,
        canonical: "social-studies",
        umbrella: false,
        assignment: null,
      });
    }
  });

  it("social studies is never SEL on either side", () => {
    for (const spelling of ["social_studies", "Social Studies", "History & Social Studies"]) {
      expect(canonicalSubjectKey(spelling)).toBe("social-studies");
      expect(canonicalizeSubject(canonicalSubjectKey(spelling))).toBe("social-studies");
      expect(areaOf(spelling)).toBeNull();
    }
    expect(canonicalSubjectKey("sel")).toBe("social");
  });

  it("ELA subdomains survive both paths; the umbrella expands to exactly the ELA subjects", () => {
    expect(discoveryAreaForSubject(canonicalSubjectKey("reading"))).toStrictEqual({ area: "ela", subdomain: "reading" });
    expect(discoveryAreaForSubject(canonicalSubjectKey("writing"))).toStrictEqual({ area: "ela", subdomain: "writing" });
    expect(umbrellaSubjectKeys("Reading & Writing")).toEqual([...DISCOVERY_AREA_SUBJECTS.ela]);
    // The umbrella's historical placement key is reading — contracts keeps the raw umbrella area-only.
    expect(canonicalSubjectKey("English Language Arts")).toBe("reading");
    expect(discoveryAreaForSubject("English Language Arts")).toStrictEqual({ area: "ela" });
  });
});

describe("operational grade bands are the same list on both sides", () => {
  it("OPERATIONAL_GRADE_BANDS mirrors GRADE_BANDS exactly", () => {
    expect([...OPERATIONAL_GRADE_BANDS]).toEqual([...GRADE_BANDS]);
  });
});
