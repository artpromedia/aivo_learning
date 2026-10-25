import { describe, expect, it } from "vitest";
import {
  LEGACY_SUBJECT_ALIASES,
  SUBJECT_IDS,
  canonicalizeSubject,
} from "@aivo/aivo-intelligence-contracts";
import {
  BASELINE_CORE_V2_GRADE_LADDER,
  DELIVERY_POLICY_V2_SHADOW_VERSION,
  DELIVERY_POLICY_VERSION,
  EXTENDED_GRADE_BANDS,
  GRADE_BANDS,
  GRADE_BAND_GROUPS,
  canonicalSubjectKey,
  gradeBandGroupBounds,
  gradeBandGroupIndex,
  gradeBandGroupOf,
  parseGradeSpan,
  deliveryBandForExtended,
  deliveryLevelFromTheta,
  deliveryLevelsFromThetas,
  gradeBandIndex,
  umbrellaSubjectKeys,
  normalizeExtendedGradeBand,
  normalizeGradeBand,
  projectOperationalBand,
  projectOperationalBandShadowV2,
  projectOperationalBandV2,
  resolveDeliveryPolicyVersion,
} from "../delivery-level.js";

describe("normalizeGradeBand", () => {
  it("accepts canonical bands", () => {
    for (const band of GRADE_BANDS) {
      expect(normalizeGradeBand(band)).toBe(band);
    }
  });

  it("normalizes kindergarten variants", () => {
    for (const v of ["k", "K", "0", "kindergarten", "Kindergarten", "pre-k", "prek"]) {
      expect(normalizeGradeBand(v)).toBe("K");
    }
  });

  it("normalizes numeric, prefixed, ordinal-suffixed and word forms", () => {
    expect(normalizeGradeBand("3")).toBe("3");
    expect(normalizeGradeBand("Grade 3")).toBe("3");
    expect(normalizeGradeBand("grade 12")).toBe("12");
    expect(normalizeGradeBand("Year 4")).toBe("4");
    expect(normalizeGradeBand("g3")).toBe("3");
    expect(normalizeGradeBand("3rd")).toBe("3");
    expect(normalizeGradeBand("1st")).toBe("1");
    expect(normalizeGradeBand("THIRD")).toBe("3");
    expect(normalizeGradeBand("fifth")).toBe("5");
    expect(normalizeGradeBand("Twelfth")).toBe("12");
  });

  it("returns null for unparseable input — never a default", () => {
    for (const v of [null, undefined, "", "  ", "n/a", "elementary", "13", "grade 13", "abc"]) {
      expect(normalizeGradeBand(v)).toBeNull();
    }
  });

  it("never parses a fractional grade — 5.5 is a claim value, not an operational band (contract §5.9)", () => {
    for (const v of ["5.5", "grade 5.5", "5.0", "K.5"]) {
      expect(normalizeGradeBand(v)).toBeNull();
    }
  });
});

describe("deliveryLevelFromTheta", () => {
  it("places on grade at θ ≥ 0.4", () => {
    expect(deliveryLevelFromTheta(0.4, "5")).toBe("5");
    expect(deliveryLevelFromTheta(2.0, "5")).toBe("5");
  });

  it("places one band below for -0.3 ≤ θ < 0.4", () => {
    expect(deliveryLevelFromTheta(0.39, "5")).toBe("4");
    expect(deliveryLevelFromTheta(0.0, "5")).toBe("4");
    expect(deliveryLevelFromTheta(-0.3, "5")).toBe("4");
  });

  it("places two bands below for -1.0 ≤ θ < -0.3", () => {
    expect(deliveryLevelFromTheta(-0.31, "5")).toBe("3");
    expect(deliveryLevelFromTheta(-0.5, "5")).toBe("3");
    expect(deliveryLevelFromTheta(-1.0, "5")).toBe("3");
  });

  it("places three bands below for θ < -1.0", () => {
    expect(deliveryLevelFromTheta(-1.01, "5")).toBe("2");
    expect(deliveryLevelFromTheta(-3.0, "5")).toBe("2");
  });

  it("clamps at K for early grades", () => {
    expect(deliveryLevelFromTheta(-3.0, "2")).toBe("K");
    expect(deliveryLevelFromTheta(-3.0, "K")).toBe("K");
    expect(deliveryLevelFromTheta(-0.5, "1")).toBe("K");
  });

  it("never exceeds the enrolled grade", () => {
    expect(deliveryLevelFromTheta(5.0, "K")).toBe("K");
    expect(deliveryLevelFromTheta(5.0, "12")).toBe("12");
  });

  it("throws on non-finite theta (caller bug, no silent placement)", () => {
    expect(() => deliveryLevelFromTheta(Number.NaN, "5")).toThrow(/finite/);
    expect(() => deliveryLevelFromTheta(Number.POSITIVE_INFINITY, "5")).toThrow(/finite/);
    expect(() => deliveryLevelFromTheta(Number.NEGATIVE_INFINITY, "5")).toThrow(/finite/);
  });
});

describe("projectOperationalBand (delivery-policy/1)", () => {
  it("is exactly deliveryLevelFromTheta's band for every policy class and enrollment", () => {
    for (const enrolled of GRADE_BANDS) {
      for (const theta of [-100, -3, -1.01, -1, -0.5, -0.31, -0.3, 0, 0.39, 0.4, 2, 100]) {
        expect(projectOperationalBand(theta, enrolled).band).toBe(deliveryLevelFromTheta(theta, enrolled));
      }
    }
  });

  it("keeps the source θ and the policy version", () => {
    expect(projectOperationalBand(-0.5, "7")).toEqual({
      band: "5",
      policyVersion: DELIVERY_POLICY_VERSION,
      clampedAtTarget: false,
      clampedAtFloor: false,
      sourceTheta: -0.5,
    });
    expect(DELIVERY_POLICY_VERSION).toBe("delivery-policy/1");
  });

  it("records the target clamp: any θ in the open top class is served at the target", () => {
    for (const theta of [0.4, 3, 100]) {
      expect(projectOperationalBand(theta, "7")).toMatchObject({ band: "7", clampedAtTarget: true, clampedAtFloor: false, sourceTheta: theta });
    }
  });

  it("records the floor clamp: the open bottom class, or the K floor cutting the offset short", () => {
    expect(projectOperationalBand(-100, "7")).toMatchObject({ band: "4", clampedAtFloor: true, clampedAtTarget: false, sourceTheta: -100 });
    expect(projectOperationalBand(-0.5, "1")).toMatchObject({ band: "K", clampedAtFloor: true });
    expect(projectOperationalBand(-0.5, "2")).toMatchObject({ band: "K", clampedAtFloor: false });
  });

  it("deliveryLevelFromTheta's clamp is unchanged at θ = ±100", () => {
    expect(deliveryLevelFromTheta(100, "7")).toBe("7");
    expect(deliveryLevelFromTheta(-100, "7")).toBe("4");
  });

  it("throws on a non-finite θ like the policy always has", () => {
    expect(() => projectOperationalBand(Number.NaN, "5")).toThrow(/finite/);
  });
});

describe("projectOperationalBandShadowV2 (shadow only)", () => {
  const ladderTheta = (grade: number) =>
    (grade - BASELINE_CORE_V2_GRADE_LADDER.anchorGrade) * BASELINE_CORE_V2_GRADE_LADDER.logitsPerGrade;

  it("uses the bank's documented ladder: b = (grade − 4)·0.55", () => {
    expect(BASELINE_CORE_V2_GRADE_LADDER).toEqual({ anchorGrade: 4, logitsPerGrade: 0.55 });
    expect(Object.isFrozen(BASELINE_CORE_V2_GRADE_LADDER)).toBe(true);
  });

  it("reads ladder θ relative to enrollment where v1 reads it as an offset (review S3)", () => {
    // Enrolled Grade 7, ladder ability 5.5: v1 serves grade 7, v2 grade 5.
    const theta = ladderTheta(5.5);
    expect(deliveryLevelFromTheta(theta, "7")).toBe("7");
    const shadow = projectOperationalBandShadowV2(theta, "7", BASELINE_CORE_V2_GRADE_LADDER);
    expect(shadow).toMatchObject({ band: "5", policyVersion: DELIVERY_POLICY_V2_SHADOW_VERSION, sourceTheta: theta });
    // An on-level Grade-2 learner: v1 reads ladder θ −1.1 as "three bands
    // below" (K); v2 reads it as enrollment-relative 0 — the same class v1
    // gives relative θ 0 on the proxy scale (one band below).
    expect(deliveryLevelFromTheta(ladderTheta(2), "2")).toBe("K");
    expect(projectOperationalBandShadowV2(ladderTheta(2), "2", BASELINE_CORE_V2_GRADE_LADDER).band).toBe("1");
    // At the ladder anchor (grade 4) the two policies agree.
    expect(projectOperationalBandShadowV2(ladderTheta(4), "4", BASELINE_CORE_V2_GRADE_LADDER).band).toBe(
      deliveryLevelFromTheta(ladderTheta(4), "4"),
    );
  });

  it("is versioned as the shadow policy, never as the operational one", () => {
    expect(DELIVERY_POLICY_V2_SHADOW_VERSION).toBe("delivery-policy/2");
    expect(DELIVERY_POLICY_V2_SHADOW_VERSION).not.toBe(DELIVERY_POLICY_VERSION);
  });

  it("refuses a ladder without a positive step", () => {
    expect(() => projectOperationalBandShadowV2(0, "7", { anchorGrade: 4, logitsPerGrade: 0 })).toThrow(/ladder/);
  });
});

describe("projectOperationalBandV2 (BX02 item 7 — served only under AIVO_DELIVERY_POLICY=2)", () => {
  const ladderTheta = (grade: number) =>
    (grade - BASELINE_CORE_V2_GRADE_LADDER.anchorGrade) * BASELINE_CORE_V2_GRADE_LADDER.logitsPerGrade;

  it("places a grade-7 learner with grade-3 ability AT grade 3 (v1 serves grade 5)", () => {
    const theta = ladderTheta(3);
    expect(deliveryLevelFromTheta(theta, "7")).toBe("5"); // the v1 misread the audit names
    const v2 = projectOperationalBandV2(theta, "7", BASELINE_CORE_V2_GRADE_LADDER);
    expect(v2).toMatchObject({ band: "3", policyVersion: "delivery-policy/2", sourceTheta: theta });
    expect(v2.clampedAtFloor).toBe(false);
  });

  it("has no 3-band cap: the only floor is K", () => {
    // v1 can never place a 7th grader below grade 4; v2 follows the ability.
    expect(deliveryLevelFromTheta(ladderTheta(1), "7")).toBe("4");
    expect(projectOperationalBandV2(ladderTheta(1), "7", BASELINE_CORE_V2_GRADE_LADDER).band).toBe("1");
    const floored = projectOperationalBandV2(ladderTheta(-5), "7", BASELINE_CORE_V2_GRADE_LADDER);
    expect(floored.band).toBe("K");
    expect(floored.clampedAtFloor).toBe(true);
  });

  it("still clamps above-grade ability to the enrolled band (stretch stays with the upward loop)", () => {
    const v2 = projectOperationalBandV2(ladderTheta(11), "7", BASELINE_CORE_V2_GRADE_LADDER);
    expect(v2.band).toBe("7");
    expect(v2.clampedAtTarget).toBe(true);
  });

  it("agrees with the ability grade at the anchor and on-level learners", () => {
    expect(projectOperationalBandV2(ladderTheta(4), "4", BASELINE_CORE_V2_GRADE_LADDER).band).toBe("4");
    expect(projectOperationalBandV2(ladderTheta(2), "2", BASELINE_CORE_V2_GRADE_LADDER).band).toBe("2");
  });

  it("resolveDeliveryPolicyVersion defaults to 1 and only '2' flips it", () => {
    expect(resolveDeliveryPolicyVersion({})).toBe(1);
    expect(resolveDeliveryPolicyVersion({ AIVO_DELIVERY_POLICY: "" })).toBe(1);
    expect(resolveDeliveryPolicyVersion({ AIVO_DELIVERY_POLICY: "true" })).toBe(1);
    expect(resolveDeliveryPolicyVersion({ AIVO_DELIVERY_POLICY: "2" })).toBe(2);
  });

  it("refuses non-finite θ and a stepless ladder", () => {
    expect(() => projectOperationalBandV2(Number.NaN, "5", BASELINE_CORE_V2_GRADE_LADDER)).toThrow(/finite/);
    expect(() => projectOperationalBandV2(0, "5", { anchorGrade: 4, logitsPerGrade: 0 })).toThrow(/ladder/);
  });
});

describe("gradeBandIndex", () => {
  it("orders K before 1 before 12", () => {
    expect(gradeBandIndex("K")).toBe(0);
    expect(gradeBandIndex("1")).toBe(1);
    expect(gradeBandIndex("12")).toBe(12);
  });
});

describe("canonicalSubjectKey (Wave C, G1)", () => {
  it("maps every producer vocabulary onto one canonical key", () => {
    // brand tutor domains (learning-svc sessions)
    expect(canonicalSubjectKey("Mathematics")).toBe("math");
    expect(canonicalSubjectKey("English Language Arts")).toBe("reading");
    expect(canonicalSubjectKey("Speech & Language Therapy")).toBe("speech");
    expect(canonicalSubjectKey("Life Skills & Executive Function")).toBe("life-skills");
    // ai-svc chapter domains (discovery baseline)
    expect(canonicalSubjectKey("ela")).toBe("reading");
    expect(canonicalSubjectKey("sel")).toBe("social");
    expect(canonicalSubjectKey("executive_function")).toBe("executive-function");
    expect(canonicalSubjectKey("life_skills")).toBe("life-skills");
    // web subject slugs
    expect(canonicalSubjectKey("math")).toBe("math");
    expect(canonicalSubjectKey("reading")).toBe("reading");
    expect(canonicalSubjectKey("social-studies")).toBe("social-studies");
  });

  it("folds Harmony's SEL and Chrono's history spellings to their persisted keys", () => {
    // four-area Discovery alias-drift fix: before this, `social_emotional`
    // slugified to "social-emotional" (a second SEL key) and `history`
    // slugified to "history" (a second social-studies key), so an SEL or
    // social-studies placement could be split across two delivery_levels
    // keys and silently lost.
    expect(canonicalSubjectKey("social_emotional")).toBe("social");
    expect(canonicalSubjectKey("social-emotional")).toBe("social");
    expect(canonicalSubjectKey("Social Emotional")).toBe("social");
    expect(canonicalSubjectKey("history")).toBe("social-studies");
    expect(canonicalSubjectKey("History")).toBe("social-studies");
  });

  it("maps the umbrella tutor domains to their historical placement keys", () => {
    // Sage was "English Language Arts" (→ reading); Compass was
    // "Life Skills & Executive Function" (→ life-skills). The renamed
    // umbrella labels must keep the same keys so persisted delivery_levels
    // and mastery rows still resolve.
    expect(canonicalSubjectKey("Reading & Writing")).toBe("reading");
    expect(canonicalSubjectKey("Executive Function & Life Skills")).toBe("life-skills");
  });

  it("slugifies unknown subjects deterministically and rejects empties", () => {
    expect(canonicalSubjectKey("Marine Biology 101")).toBe("marine-biology-101");
    expect(canonicalSubjectKey("  ")).toBeNull();
    expect(canonicalSubjectKey(null)).toBeNull();
    expect(canonicalSubjectKey(undefined)).toBeNull();
  });
});

describe("canonicalSubjectKey ↔ contracts canonicalizeSubject twin", () => {
  // @aivo/scoring keys per-subject delivery_levels/mastery; the contract's
  // canonicalizeSubject is the wire vocabulary (SubjectId). Scoring recognizes
  // MORE producer spellings (brand/domain labels), but wherever the contract
  // resolves a spelling to a SubjectId, scoring must never contradict it — or
  // a persisted band would key differently from the wire and be lost. The one
  // deliberate divergence is Compass's historical umbrella spellings: the
  // contract's `life` SubjectId is persisted as `life-skills` by scoring.
  const ALLOWED_KEYS: Readonly<Record<string, readonly string[]>> = { life: ["life", "life-skills"] };
  const spellings = [
    ...SUBJECT_IDS,
    ...Object.keys(LEGACY_SUBJECT_ALIASES),
    // the drift-fix spellings the contract does NOT know: scoring extends,
    // never contradicts (canonicalizeSubject returns null for these).
    "social_emotional",
    "history",
  ];

  it("never contradicts the contract on any spelling the contract recognizes", () => {
    for (const spelling of spellings) {
      const contractId = canonicalizeSubject(spelling);
      if (contractId === null) continue; // scoring may recognize more; that is allowed
      const allowed = ALLOWED_KEYS[contractId] ?? [contractId];
      expect(allowed, `canonicalSubjectKey(${spelling})`).toContain(canonicalSubjectKey(spelling));
    }
  });

  it("extends the contract for the SEL/history brand spellings it does not resolve", () => {
    expect(canonicalizeSubject("social_emotional")).toBeNull();
    expect(canonicalizeSubject("history")).toBeNull();
    expect(canonicalSubjectKey("social_emotional")).toBe("social");
    expect(canonicalSubjectKey("history")).toBe("social-studies");
  });
});

describe("umbrellaSubjectKeys", () => {
  it("expands umbrella tutor domains to both constituent curricula", () => {
    expect(umbrellaSubjectKeys("Reading & Writing")).toEqual(["reading", "writing"]);
    expect(umbrellaSubjectKeys("Reading and Writing")).toEqual(["reading", "writing"]);
    expect(umbrellaSubjectKeys("Executive Function & Life Skills")).toEqual([
      "executive-function",
      "life-skills",
    ]);
    expect(umbrellaSubjectKeys("Life Skills & Executive Function")).toEqual([
      "life-skills",
      "executive-function",
    ]);
  });

  it("resolves every non-umbrella label to its single canonical key", () => {
    expect(umbrellaSubjectKeys("Mathematics")).toEqual(["math"]);
    expect(umbrellaSubjectKeys("English Language Arts")).toEqual(["reading"]);
    expect(umbrellaSubjectKeys("writing")).toEqual(["writing"]);
    expect(umbrellaSubjectKeys("  ")).toEqual([]);
    expect(umbrellaSubjectKeys(null)).toEqual([]);
  });
});

describe("deliveryLevelsFromThetas (Wave C, G1)", () => {
  it("maps per-subject thetas to per-subject bands with canonical keys", () => {
    const out = deliveryLevelsFromThetas({ Mathematics: -0.8, ela: 0.5 }, "5");
    expect(out).toEqual({ math: "3", reading: "5" });
  });

  it("skips non-finite thetas without losing the other subjects", () => {
    const out = deliveryLevelsFromThetas({ math: Number.NaN, reading: 0.5 }, "4");
    expect(out).toEqual({ reading: "4" });
  });

  it("clamps every subject to [K, enrolled]", () => {
    const out = deliveryLevelsFromThetas({ math: -9, reading: 9 }, "1");
    expect(out).toEqual({ math: "K", reading: "1" });
  });
});

describe("extended grade bands (GL-A5-4)", () => {
  it("preserves PRE_K instead of flooring or dropping it", () => {
    // The K-12 normalizer floors EVERY pre-K spelling to K (B23/C5 — the
    // underscore form the platform itself stores used to parse to null, so
    // a PRE_K learner got no plan or contract at all). The lossless
    // vocabulary below is where the distinction survives.
    expect(normalizeGradeBand("pre-k")).toBe("K");
    expect(normalizeGradeBand("PRE_K")).toBe("K");
    // The lossless vocabulary keeps the distinction the skill graph authors.
    expect(normalizeExtendedGradeBand("PRE_K")).toBe("PRE_K");
    expect(normalizeExtendedGradeBand("pre-k")).toBe("PRE_K");
    expect(normalizeExtendedGradeBand("PreK")).toBe("PRE_K");
    expect(normalizeExtendedGradeBand("preschool")).toBe("PRE_K");
  });

  it("parses ADULT, which the K-12 normalizer cannot express at all", () => {
    expect(normalizeGradeBand("ADULT")).toBeNull();
    expect(normalizeExtendedGradeBand("ADULT")).toBe("ADULT");
    expect(normalizeExtendedGradeBand("post-secondary")).toBe("ADULT");
  });

  it("agrees with the K-12 normalizer everywhere else", () => {
    for (const input of ["K", "0", "3", "Grade 7", "12th", "twelfth", "Year 4"]) {
      expect(normalizeExtendedGradeBand(input)).toBe(normalizeGradeBand(input));
    }
  });

  it("returns null for unparseable input — never a substituted constant", () => {
    expect(normalizeExtendedGradeBand("")).toBeNull();
    expect(normalizeExtendedGradeBand(null)).toBeNull();
    expect(normalizeExtendedGradeBand("banana")).toBeNull();
    expect(normalizeExtendedGradeBand("13")).toBeNull();
  });

  it("projects to a delivery band EXPLICITLY, at the point of use", () => {
    expect(deliveryBandForExtended("PRE_K")).toBe("K");
    expect(deliveryBandForExtended("ADULT")).toBe("12");
    expect(deliveryBandForExtended("5")).toBe("5");
  });

  it("covers the skill-graphs vocabulary end to end", () => {
    // EXTENDED_GRADE_BANDS must be exactly PRE_K + K-12 + ADULT, the set
    // @aivo/skill-graphs targets content against.
    expect(EXTENDED_GRADE_BANDS[0]).toBe("PRE_K");
    expect(EXTENDED_GRADE_BANDS[EXTENDED_GRADE_BANDS.length - 1]).toBe("ADULT");
    expect(EXTENDED_GRADE_BANDS).toHaveLength(GRADE_BANDS.length + 2);
    for (const band of EXTENDED_GRADE_BANDS) {
      expect(normalizeExtendedGradeBand(band)).toBe(band);
    }
  });
});

describe("PRE_K spellings (B23/C5)", () => {
  it("normalizes every platform PreK spelling to K — a PRE_K learner gets a plan", () => {
    for (const v of ["PRE_K", "pre_k", "PreK", "PK", "pk", "pre k", "Pre K", "preschool"]) {
      expect(normalizeGradeBand(v), v).toBe("K");
    }
  });

  it("keeps PRE_K lossless on the extended vocabulary", () => {
    for (const v of ["PRE_K", "pre_k", "PK", "preschool"]) {
      expect(normalizeExtendedGradeBand(v), v).toBe("PRE_K");
    }
  });
});

describe("grade band groups (B23/C2/C4)", () => {
  it("groups each grade into the platform K-2 / 3-5 / 6-8 / 9-12 vocabulary", () => {
    expect(gradeBandGroupOf("K")).toBe("K-2");
    expect(gradeBandGroupOf("2")).toBe("K-2");
    expect(gradeBandGroupOf("3")).toBe("3-5");
    expect(gradeBandGroupOf("5")).toBe("3-5");
    expect(gradeBandGroupOf("6")).toBe("6-8");
    expect(gradeBandGroupOf("8")).toBe("6-8");
    expect(gradeBandGroupOf("9")).toBe("9-12");
    expect(gradeBandGroupOf("12")).toBe("9-12");
  });

  it("groups PRE_K with K-2 and ADULT with 9-12 (the delivery projections)", () => {
    expect(gradeBandGroupOf("PRE_K")).toBe("K-2");
    expect(gradeBandGroupOf("ADULT")).toBe("9-12");
  });

  it("orders groups and exposes their bounds", () => {
    expect(GRADE_BAND_GROUPS.map(gradeBandGroupIndex)).toEqual([0, 1, 2, 3]);
    expect(gradeBandGroupBounds("K-2")).toEqual({ lo: 0, hi: 2 });
    expect(gradeBandGroupBounds("9-12")).toEqual({ lo: 9, hi: 12 });
  });
});

describe("parseGradeSpan (B23/C2)", () => {
  it("parses single grades and PreK spellings", () => {
    expect(parseGradeSpan("K")).toEqual({ lo: 0, hi: 0 });
    expect(parseGradeSpan("3")).toEqual({ lo: 3, hi: 3 });
    expect(parseGradeSpan("12")).toEqual({ lo: 12, hi: 12 });
    expect(parseGradeSpan("PRE_K")).toEqual({ lo: 0, hi: 0 });
    expect(parseGradeSpan("pre-k")).toEqual({ lo: 0, hi: 0 });
  });

  it("parses inclusive ranges, K endpoints included", () => {
    expect(parseGradeSpan("K-2")).toEqual({ lo: 0, hi: 2 });
    expect(parseGradeSpan("3-5")).toEqual({ lo: 3, hi: 5 });
    expect(parseGradeSpan("K-8")).toEqual({ lo: 0, hi: 8 });
    expect(parseGradeSpan("9-12")).toEqual({ lo: 9, hi: 12 });
    expect(parseGradeSpan("K-12")).toEqual({ lo: 0, hi: 12 });
    expect(parseGradeSpan("5-3")).toEqual({ lo: 3, hi: 5 });
  });

  it("returns null for unparseable spans — a span must say what it is", () => {
    for (const v of [null, undefined, "", "  ", "novice", "elementary", "13", "K-13", "3..5"]) {
      expect(parseGradeSpan(v), String(v)).toBeNull();
    }
  });
});

describe("Harmony subject mapping (B23/C3)", () => {
  it("canonicalises the Harmony registry subject to the persisted SEL key", () => {
    expect(canonicalSubjectKey("Feelings & SEL")).toBe("social");
    expect(canonicalSubjectKey("feelings and sel")).toBe("social");
    expect(umbrellaSubjectKeys("Feelings & SEL")).toEqual(["social"]);
  });
});
