/**
 * Honest-label invariants for the family learning-profile view (hard product
 * rules):
 *   1. band calibration NEVER prints as an exact grade — band label only,
 *      exactGradeEquivalent ignored;
 *   2. absent sourceMode ⇒ NO chip at all;
 *   3. "reviewed_bank" is neutral copy; AI-personalized only for explicit
 *      llm_personalized modes.
 * Four-area invariants (2.0):
 *   5. precision is the contracts' point rule only — 5.5 renders only under a
 *      valid point contract, never from exactGradeEquivalent;
 *   6. a missing ELA subdomain is never its sibling's value;
 *   7. exactly four Discovery areas; a 1.0 server goes through the
 *      contracts' single legacy rule; what a 2.0 server did not report has
 *      no state (never a default);
 *   8. coverage chips name server facts; derived chips never invent evidence.
 */
import { describe, it, expect, vi } from "vitest";
import {
  COVERAGE_STATES,
  legacyInferredCoverage,
  resolvePlacementPrecisionDisplay,
  type CoverageState,
  type MeasurementClaim,
} from "@aivo/aivo-intelligence-contracts";
import {
  completeDiscoveryBundleCoverageFixture,
  discoveryBundleCoverageFixture,
  familyLearningProfileViewV2Fixture,
  familyLegacySciencePlacementFixture,
  familyMathPlacementFixture,
  familyReadingPlacementFixture,
} from "@aivo/aivo-intelligence-contracts/fixtures";
import type { FamilyAcademicPlacement } from "@/lib/api/family-learning-profile";
import {
  academicPlacementForArea,
  coverageChipFor,
  discoveryAreasFor,
  discoveryCoverageCount,
  guardianStatusKey,
  isEvidenceStale,
  placementLevelDisplay,
  precisionLabelFor,
  professionalStatusKey,
  sourceChipFor,
  subdomainRows,
  subjectLeaf,
  supportedConditionKeys,
} from "./learning-profile-model";

describe("placementLevelDisplay — band is never an exact grade", () => {
  it("renders the band label for band calibration", () => {
    expect(
      placementLevelDisplay({
        calibration: "band",
        bandLabel: "3-5",
        exactGradeEquivalent: null,
        currentIndependentLevel: "4",
      }),
    ).toEqual({ kind: "band", label: "3-5" });
  });

  it("NEVER falls back to an exact grade for a band placement", () => {
    // Defensive case: even if a buggy server sent an exactGradeEquivalent on
    // a band row, the display must not print it.
    const display = placementLevelDisplay({
      calibration: "band",
      bandLabel: "3-5",
      exactGradeEquivalent: "4.2",
      currentIndependentLevel: "4",
    });
    expect(display).toEqual({ kind: "band", label: "3-5" });
  });

  it("a band without a label is unknown — not a guessed grade", () => {
    expect(
      placementLevelDisplay({
        calibration: "band",
        bandLabel: null,
        exactGradeEquivalent: "4.2",
        currentIndependentLevel: "4",
      }),
    ).toEqual({ kind: "unknown" });
  });

  it("point calibration shows the exact grade equivalent", () => {
    expect(
      placementLevelDisplay({
        calibration: "point",
        bandLabel: null,
        exactGradeEquivalent: "4.2",
        currentIndependentLevel: "4",
      }),
    ).toEqual({ kind: "point", label: "4.2" });
  });

  it("point calibration without an equivalent falls back to the independent level, then unknown", () => {
    expect(
      placementLevelDisplay({
        calibration: "point",
        bandLabel: null,
        exactGradeEquivalent: null,
        currentIndependentLevel: "4",
      }),
    ).toEqual({ kind: "point", label: "4" });
    expect(
      placementLevelDisplay({
        calibration: "point",
        bandLabel: null,
        exactGradeEquivalent: null,
        currentIndependentLevel: null,
      }),
    ).toEqual({ kind: "unknown" });
  });
});

describe("sourceChipFor — chip only with an explicit sourceMode", () => {
  it("renders NO chip when sourceMode is absent (the family-view default)", () => {
    expect(sourceChipFor(undefined)).toBeNull();
    expect(sourceChipFor(null)).toBeNull();
    expect(sourceChipFor("")).toBeNull();
  });

  it("labels reviewed_bank neutrally", () => {
    expect(sourceChipFor("reviewed_bank")).toEqual({ kind: "reviewed_bank" });
    expect(sourceChipFor("reviewed_bank_fallback")).toEqual({ kind: "reviewed_bank" });
  });

  it("labels AI-personalized ONLY for explicit llm_personalized modes", () => {
    expect(sourceChipFor("llm_personalized")).toEqual({ kind: "ai_personalized" });
    expect(sourceChipFor("llm_personalized_uncalibrated_held")).toEqual({
      kind: "ai_personalized",
    });
  });

  it("keeps unknown modes neutral — never an AI claim", () => {
    expect(sourceChipFor("observational")).toEqual({ kind: "other", label: "observational" });
    expect(sourceChipFor("some_future_mode")).toEqual({
      kind: "other",
      label: "some future mode",
    });
  });
});

describe("status leaves", () => {
  it("maps guardian statuses to their leaves (unknown → pending)", () => {
    expect(guardianStatusKey("acknowledged")).toBe("acknowledged");
    expect(guardianStatusKey("changes_requested")).toBe("changesRequested");
    expect(guardianStatusKey("pending")).toBe("pending");
    expect(guardianStatusKey("whatever")).toBe("pending");
  });

  it("maps professional statuses to their leaves (unknown/null → notRequired)", () => {
    expect(professionalStatusKey("pending")).toBe("pending");
    expect(professionalStatusKey("approved")).toBe("approved");
    expect(professionalStatusKey("rejected")).toBe("rejected");
    expect(professionalStatusKey("superseded")).toBe("superseded");
    expect(professionalStatusKey("not_required")).toBe("notRequired");
    expect(professionalStatusKey(null)).toBe("notRequired");
  });
});

describe("subjectLeaf", () => {
  it("maps known subjects and leaves unknown ones to the humanized fallback", () => {
    expect(subjectLeaf("math")).toBe("math");
    expect(subjectLeaf("social_studies")).toBe("socialStudies");
    expect(subjectLeaf("finnish_folklore")).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Four-area invariants 5–8 (family-learning-profile/2.0)
// ---------------------------------------------------------------------------

/** A 1.0 server's placement: no claim, no artifact, no 2.0 block. */
function v1Placement(over: Partial<FamilyAcademicPlacement> = {}): FamilyAcademicPlacement {
  return {
    subjectKey: "math",
    targetGrade: "6",
    currentIndependentLevel: "5",
    currentSupportedLevel: "6",
    currentInstructionalLevel: "5",
    confidence: 0.7,
    evidenceSources: [],
    calibration: "band",
    bandLabel: "4-6",
    exactGradeEquivalent: null,
    precisionReason: null,
    lastUpdatedAt: null,
    ...over,
  };
}

/** A 2.0 point claim of 5.5 on the reporting scale (halves allowed). */
const POINT_5_5: MeasurementClaim = {
  kind: "point",
  value: 5.5,
  lower: 5.1,
  upper: 5.9,
  resolution: 0.5,
  unit: "grade_equivalent",
  bandLabel: "5-6",
  storedPolicyLevel: null,
  reason: "calibrated",
  artifact: null,
};
const TEST_ONLY_ARTIFACT = { artifactId: "cal-math-2026-09", scope: "test_only" as const };
const APPROVED_ARTIFACT = { artifactId: "cal-math-2026-10", scope: "production" as const, approvedAt: "2026-10-01T00:00:00Z" };

describe("precisionLabelFor — invariant 5 (the contracts' point rule, nothing local)", () => {
  it("5.5 renders as a point only under a valid test-only point contract, labelled test-only", () => {
    const label = precisionLabelFor({
      ...familyMathPlacementFixture,
      calibration: "point",
      precision: POINT_5_5,
      calibrationArtifact: TEST_ONLY_ARTIFACT,
    });
    expect(label).toMatchObject({ kind: "point", value: 5.5, lower: 5.1, upper: 5.9, testOnlyContract: true });
    expect(label.labelKey).toBe("pointTestOnly");
  });

  it("an approved production artifact is a plain point; an unapproved one degrades to the claim's band", () => {
    const base = { ...familyMathPlacementFixture, calibration: "point" as const, precision: POINT_5_5 };
    expect(precisionLabelFor({ ...base, calibrationArtifact: APPROVED_ARTIFACT }).labelKey).toBe("point");
    const unapproved = precisionLabelFor({
      ...base,
      calibrationArtifact: { artifactId: "cal-math-2026-10", scope: "production" },
    });
    expect(unapproved).toMatchObject({ kind: "band", bandLabel: "5-6", value: null, reason: "artifact_unapproved" });
    expect(unapproved.labelKey).toBe("band");
  });

  it("5.5 NEVER comes from exactGradeEquivalent — a 1.0 'point' with no claim is not yet measured", () => {
    const label = precisionLabelFor(v1Placement({ calibration: "point", bandLabel: null, exactGradeEquivalent: "5.5" }));
    expect(label).toMatchObject({ kind: "none", value: null, reason: "no_precision" });
    expect(label.labelKey).toBe("none");
    expect(JSON.stringify(label)).not.toContain("5.5");
  });

  it("the claim's value wins even when exactGradeEquivalent disagrees (it is never read)", () => {
    const placement: FamilyAcademicPlacement = {
      ...familyMathPlacementFixture,
      calibration: "point",
      exactGradeEquivalent: "4",
      precision: POINT_5_5,
      calibrationArtifact: TEST_ONLY_ARTIFACT,
    };
    expect(precisionLabelFor(placement).value).toBe(5.5);
  });

  it("a point claim without an artifact, or with non-finite / inverted bounds, never renders a point", () => {
    const base = { ...familyMathPlacementFixture, calibration: "point" as const };
    expect(precisionLabelFor({ ...base, precision: POINT_5_5, calibrationArtifact: null }).kind).toBe("band");
    expect(
      precisionLabelFor({ ...base, precision: { ...POINT_5_5, upper: Number.POSITIVE_INFINITY }, calibrationArtifact: TEST_ONLY_ARTIFACT }).kind,
    ).toBe("band");
    expect(
      precisionLabelFor({ ...base, precision: { ...POINT_5_5, lower: 6, bandLabel: null }, calibrationArtifact: TEST_ONLY_ARTIFACT }),
    ).toMatchObject({ kind: "none", reason: "inverted_bounds" });
  });

  it("1.0 band → range; an explicit unmeasured / legacy claim is never upgraded to a band", () => {
    expect(precisionLabelFor(v1Placement())).toMatchObject({ kind: "band", bandLabel: "4-6", labelKey: "band" });
    expect(precisionLabelFor(familyMathPlacementFixture)).toMatchObject({ kind: "band", bandLabel: "4-6" });
    expect(precisionLabelFor(familyLegacySciencePlacementFixture)).toMatchObject({ kind: "none", reason: "legacy" });
    expect(
      precisionLabelFor({ ...familyMathPlacementFixture, precision: { ...POINT_5_5, kind: "unmeasured", value: null } }),
    ).toMatchObject({ kind: "none", reason: "unmeasured" });
    expect(precisionLabelFor(null)).toMatchObject({ kind: "none", labelKey: "none" });
  });

  it("is exactly the contracts' resolver plus a label leaf", () => {
    const inputs = [
      null,
      v1Placement(),
      v1Placement({ calibration: "point", exactGradeEquivalent: "4.2", bandLabel: null }),
      familyMathPlacementFixture,
      familyLegacySciencePlacementFixture,
      { ...familyMathPlacementFixture, precision: POINT_5_5, calibrationArtifact: TEST_ONLY_ARTIFACT },
      { ...familyMathPlacementFixture, precision: POINT_5_5, calibrationArtifact: APPROVED_ARTIFACT },
    ];
    for (const input of inputs) {
      const { labelKey: _labelKey, ...display } = precisionLabelFor(input);
      expect(display).toEqual(resolvePlacementPrecisionDisplay(input));
    }
  });
});

describe("subdomainRows — invariant 6 (never the sibling's value)", () => {
  it("always [reading, writing]; a missing writing is not yet measured, never reading's", () => {
    const rows = subdomainRows({ academicPlacements: [familyReadingPlacementFixture] });
    expect(rows.map((r) => r.key)).toEqual(["reading", "writing"]);
    expect(rows[0].placement).toBe(familyReadingPlacementFixture);
    expect(rows[0].precision).toMatchObject({ kind: "band", bandLabel: "4" });
    expect(rows[1].placement).toBeNull();
    expect(rows[1].precision).toMatchObject({ kind: "none", labelKey: "none" });
  });

  it("1.0 subject keys resolve through the contracts' vocabulary; the umbrella `ela` key is reading only", () => {
    const umbrella = v1Placement({ subjectKey: "ela", bandLabel: "3-5" });
    const rows = subdomainRows({ academicPlacements: [umbrella, v1Placement({ subjectKey: "science" })] });
    expect(rows[0].placement).toBe(umbrella);
    expect(rows[1].placement).toBeNull();
  });

  it("an exact reading placement wins over the legacy umbrella; writing keeps its own", () => {
    const umbrella = v1Placement({ subjectKey: "ela", bandLabel: "3-5" });
    const reading = v1Placement({ subjectKey: "reading", bandLabel: "4-6" });
    const writing = v1Placement({ subjectKey: "writing", bandLabel: "2-4" });
    const rows = subdomainRows({ academicPlacements: [umbrella, writing, reading] });
    expect(rows.map((r) => r.placement)).toEqual([reading, writing]);
  });

  it("a 2.0 placement is placed by its served baselineArea/subdomain, not its key", () => {
    const outOfBlueprint = { ...familyReadingPlacementFixture, baselineArea: null, subdomain: undefined };
    expect(subdomainRows({ academicPlacements: [outOfBlueprint] })[0].placement).toBeNull();
  });

  it("a 2.0 ELA placement that names no subdomain fills neither row (never assumed to be reading)", () => {
    const noSubdomain = { ...familyReadingPlacementFixture, baselineArea: "ela" as const, subdomain: undefined };
    const rows = subdomainRows({ academicPlacements: [noSubdomain] });
    expect(rows.map((r) => r.placement)).toEqual([null, null]);
  });
});

describe("discoveryAreasFor — invariant 7 (exactly four areas)", () => {
  it("2.0: the served coverage, as served, in DISCOVERY_AREA_KEYS order", () => {
    const rows = discoveryAreasFor(familyLearningProfileViewV2Fixture);
    expect(rows.map((r) => [r.key, r.state, r.reason, r.basis])).toEqual([
      ["math", "provisional", "stopped_stable", "persisted"],
      ["ela", "insufficient", "finalized_early", "persisted"],
      ["speech", "provisional", "external_evidence_governed", "persisted"],
      ["sel", "sufficient", "learner_and_adult_evidence", "persisted"],
    ]);
    expect(rows[0].counts).toEqual({ independent: 6, needed: 4 });
    expect(rows[1].subdomains?.map((s) => [s.key, s.state])).toEqual([
      ["reading", "sufficient"],
      ["writing", "insufficient"],
    ]);
    expect(rows[0].subdomains).toBeNull();
  });

  it("drops an extra area with a console warning, never a fifth tile", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const areas = completeDiscoveryBundleCoverageFixture.areas;
    const rows = discoveryAreasFor({
      ...familyLearningProfileViewV2Fixture,
      discovery: { ...completeDiscoveryBundleCoverageFixture, areas: [{ ...areas[0], key: "science" as never }, ...areas] },
    });
    expect(rows.map((r) => r.key)).toEqual(["math", "ela", "speech", "sel"]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"science"'));
    warn.mockRestore();
  });

  it("an area the server did not report has no state (warned) — never a guessed one, not even 'not started'", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const [math, , speech, sel] = completeDiscoveryBundleCoverageFixture.areas;
    const rows = discoveryAreasFor({
      ...familyLearningProfileViewV2Fixture,
      discovery: { ...completeDiscoveryBundleCoverageFixture, areas: [math, speech, sel] },
    });
    expect(rows.map((r) => r.key)).toEqual(["math", "ela", "speech", "sel"]);
    expect(rows[1]).toMatchObject({ key: "ela", state: null, reason: null, basis: "not_reported", counts: null });
    expect(rows[1].subdomains).toEqual([
      { key: "reading", state: null, reason: null, basis: "not_reported", counts: null },
      { key: "writing", state: null, reason: null, basis: "not_reported", counts: null },
    ]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"ela" not reported'));
    warn.mockRestore();
  });

  it("a served ELA subdomain that is missing is not reported — never its sibling's state or counts", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const [math, ela, speech, sel] = completeDiscoveryBundleCoverageFixture.areas;
    const [reading] = ela.subdomains!;
    const rows = discoveryAreasFor({
      ...familyLearningProfileViewV2Fixture,
      discovery: { ...completeDiscoveryBundleCoverageFixture, areas: [math, { ...ela, subdomains: [reading] }, speech, sel] },
    });
    // The served area state stays as served; only the subdomain is unknown.
    expect(rows[1]).toMatchObject({ key: "ela", state: "insufficient", basis: "persisted" });
    expect(rows[1].subdomains).toEqual([
      { key: "reading", state: "sufficient", reason: "stopped_precise", basis: "persisted", counts: { independent: 5, needed: 4 } },
      { key: "writing", state: null, reason: null, basis: "not_reported", counts: null },
    ]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('subdomain "writing" not reported'));
    warn.mockRestore();
  });

  it("ELA subdomain rows are [reading, writing] whatever order the server sent", () => {
    const [math, ela, speech, sel] = completeDiscoveryBundleCoverageFixture.areas;
    const [reading, writing] = ela.subdomains!;
    const rows = discoveryAreasFor({
      ...familyLearningProfileViewV2Fixture,
      discovery: { ...completeDiscoveryBundleCoverageFixture, areas: [math, { ...ela, subdomains: [writing, reading] }, speech, sel] },
    });
    expect(rows[1].subdomains?.map((s) => [s.key, s.state])).toEqual([
      ["reading", "sufficient"],
      ["writing", "insufficient"],
    ]);
  });

  it("a SERVED legacy-inferred bundle keeps its basis and carries no counts (legacy counts are not evidence volume)", () => {
    const rows = discoveryAreasFor({
      ...familyLearningProfileViewV2Fixture,
      discovery: { ...completeDiscoveryBundleCoverageFixture, basis: "legacy_inferred" },
    });
    expect(rows.map((r) => [r.key, r.state, r.basis, r.counts])).toEqual([
      ["math", "provisional", "legacy_inferred", null],
      ["ela", "insufficient", "legacy_inferred", null],
      ["speech", "provisional", "legacy_inferred", null],
      ["sel", "sufficient", "legacy_inferred", null],
    ]);
    expect(rows[1].subdomains?.map((s) => [s.key, s.basis, s.counts])).toEqual([
      ["reading", "legacy_inferred", null],
      ["writing", "legacy_inferred", null],
    ]);
  });

  it("1.0: the contracts' single legacy rule — academic placements provisional, Speech/SEL never", () => {
    const view = {
      familyViewVersion: "family-learning-profile/1.0",
      academicPlacements: [
        v1Placement({ subjectKey: "math" }),
        v1Placement({ subjectKey: "reading" }),
        v1Placement({ subjectKey: "social" }),
        v1Placement({ subjectKey: "science" }),
        v1Placement({ subjectKey: "social_studies" }),
      ],
    };
    const rows = discoveryAreasFor(view);
    expect(rows.map((r) => [r.key, r.state, r.reason, r.basis])).toEqual([
      ["math", "provisional", "legacy_placement_inferred", "legacy_inferred"],
      // Reading alone is never ELA: writing has no placement, so ELA is not started.
      ["ela", "not_started", "section_pending", "legacy_inferred"],
      ["speech", "not_started", "section_pending", "legacy_inferred"],
      // An academic `social` placement is NEVER an SEL result.
      ["sel", "not_started", "legacy_academic_items_only", "legacy_inferred"],
    ]);
    expect(rows[1].subdomains?.map((s) => [s.key, s.state])).toEqual([
      ["reading", "provisional"],
      ["writing", "not_started"],
    ]);
    // Legacy rows never carry counts: legacy bundles counted nothing.
    expect(rows.every((r) => r.counts === null)).toBe(true);
    // Same states and reasons as the contracts' rule itself.
    const ctx = {
      bundleId: "b",
      coverageBlueprintVersion: "v",
      coverageBlueprintHash: "h",
      status: "complete" as const,
      resumable: false,
      breaksTaken: 0,
      evaluatedAt: "t",
      itemsNeeded: { math: 4, "ela.reading": 4, "ela.writing": 4, speech: 0, sel: 4 },
    };
    const contract = legacyInferredCoverage(view.academicPlacements.map((p) => p.subjectKey), ctx);
    expect(rows.map((r) => [r.state, r.reason])).toEqual(contract.areas.map((a) => [a.state, a.reason]));
  });

  it("a 2.0 view with unusable coverage is 'not reported', not re-inferred as legacy", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const rows = discoveryAreasFor({
      ...familyLearningProfileViewV2Fixture,
      discovery: { areas: "all good" } as never,
    });
    expect(rows.map((r) => r.basis)).toEqual(["not_reported", "not_reported", "not_reported", "not_reported"]);
    expect(rows.map((r) => r.state)).toEqual([null, null, null, null]);
    warn.mockRestore();
  });

  it("the header count only counts sufficient / provisional areas", () => {
    expect(discoveryCoverageCount(discoveryAreasFor(familyLearningProfileViewV2Fixture))).toBe(3);
    expect(
      discoveryCoverageCount(discoveryAreasFor({ ...familyLearningProfileViewV2Fixture, discovery: discoveryBundleCoverageFixture })),
    ).toBe(1);
  });

  it("the header count is unknown (null) when any area was not reported — never a default 'n of 4'", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const [math, ela, speech] = completeDiscoveryBundleCoverageFixture.areas;
    const partial = discoveryAreasFor({
      ...familyLearningProfileViewV2Fixture,
      discovery: { ...completeDiscoveryBundleCoverageFixture, areas: [math, ela, speech] },
    });
    expect(discoveryCoverageCount(partial)).toBeNull();
    const unusable = discoveryAreasFor({ ...familyLearningProfileViewV2Fixture, discovery: { areas: [] } as never });
    expect(discoveryCoverageCount(unusable)).toBeNull();
    warn.mockRestore();
  });
});

describe("coverageChipFor — invariant 8 (server facts, named)", () => {
  it("names each of the eight states with its own label and tone (never red)", () => {
    const expected: Record<CoverageState, [string, string]> = {
      not_started: ["notStarted", "neutral"],
      assessing: ["assessing", "active"],
      sufficient: ["sufficient", "good"],
      provisional: ["provisional", "caution"],
      insufficient: ["insufficient", "caution"],
      inaccessible: ["inaccessible", "attention"],
      unsupported: ["unsupported", "attention"],
      deferred: ["deferred", "attention"],
    };
    for (const state of COVERAGE_STATES) {
      const chip = coverageChipFor({ state });
      expect([chip.kind, chip.state, chip.labelKey, chip.tone]).toEqual([state, state, ...expected[state]]);
      expect(chip.parts).toBeNull();
    }
  });

  it("stale qualifies evidence that exists — never a state that has none", () => {
    expect(coverageChipFor({ state: "sufficient" }, { stale: true })).toMatchObject({ kind: "stale", state: "sufficient", labelKey: "stale", tone: "caution" });
    expect(coverageChipFor({ state: "provisional" }, { stale: true }).kind).toBe("stale");
    for (const state of ["not_started", "assessing", "insufficient", "inaccessible", "unsupported", "deferred"] as const) {
      expect(coverageChipFor({ state }, { stale: true, sourcesDiffer: true }).kind).toBe(state);
    }
  });

  it("sources differ on a counted state; staleness wins when both apply", () => {
    expect(coverageChipFor({ state: "sufficient" }, { sourcesDiffer: true })).toMatchObject({
      kind: "sources_differ",
      labelKey: "sourcesDiffer",
      tone: "attention",
    });
    expect(coverageChipFor({ state: "sufficient" }, { stale: true, sourcesDiffer: true }).kind).toBe("stale");
  });

  it("ELA carries both subdomain states (two-part label), not one averaged word", () => {
    const ela = discoveryAreasFor(familyLearningProfileViewV2Fixture)[1];
    const chip = coverageChipFor(ela);
    expect(chip).toMatchObject({ kind: "insufficient", parts: { reading: "sufficient", writing: "insufficient" } });
    // Under a derived chip the qualifier is named instead.
    expect(coverageChipFor({ state: "provisional", subdomains: ela.subdomains }, { stale: true }).parts).toBeNull();
  });

  it("a subdomain with no served state is its own 'not reported' part — never the sibling's", () => {
    const readingOnly = coverageChipFor({ state: "sufficient", subdomains: [{ key: "reading", state: "sufficient" }] });
    expect(readingOnly).toMatchObject({ kind: "sufficient", parts: { reading: "sufficient", writing: "notReported" } });
    const writingOnly = coverageChipFor({ state: "deferred", subdomains: [{ key: "writing", state: "deferred" }] });
    expect(writingOnly.parts).toEqual({ reading: "notReported", writing: "deferred" });
    const nullWriting = coverageChipFor({
      state: "insufficient",
      subdomains: [
        { key: "reading", state: "sufficient" },
        { key: "writing", state: null },
      ],
    });
    expect(nullWriting.parts).toEqual({ reading: "sufficient", writing: "notReported" });
    // Non-ELA areas (no subdomains) have no parts.
    expect(coverageChipFor({ state: "sufficient", subdomains: [] }).parts).toBeNull();
  });

  it("an area with no served state is 'not reported' (neutral) — no derived chip, no parts, no default", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const [math, , speech, sel] = completeDiscoveryBundleCoverageFixture.areas;
    const ela = discoveryAreasFor({
      ...familyLearningProfileViewV2Fixture,
      discovery: { ...completeDiscoveryBundleCoverageFixture, areas: [math, speech, sel] },
    })[1];
    expect(coverageChipFor(ela, { stale: true, sourcesDiffer: true })).toEqual({
      kind: "not_reported",
      state: null,
      labelKey: "notReported",
      tone: "neutral",
      parts: null,
    });
    warn.mockRestore();
  });

  it("staleness is the server's flag, never a date computation", () => {
    expect(isEvidenceStale(familyLegacySciencePlacementFixture)).toBe(true);
    expect(isEvidenceStale(familyMathPlacementFixture)).toBe(false);
    expect(isEvidenceStale(v1Placement({ lastUpdatedAt: "2019-01-01T00:00:00Z" }))).toBe(false);
    expect(isEvidenceStale(null)).toBe(false);
  });
});

describe("academicPlacementForArea — the area's own academic placement", () => {
  it("finds math by 2.0 baselineArea", () => {
    expect(academicPlacementForArea(familyLearningProfileViewV2Fixture, "math")).toBe(familyMathPlacementFixture);
  });

  it("finds math from a 1.0 subject key (no baselineArea)", () => {
    const p = v1Placement({ subjectKey: "math" });
    expect(academicPlacementForArea({ academicPlacements: [p] }, "math")).toBe(p);
  });

  it("returns null when no placement measures the area", () => {
    expect(academicPlacementForArea({ academicPlacements: [] }, "math")).toBeNull();
  });
});

describe("supportedConditionKeys — supported evidence gates the supported level", () => {
  it("returns the recorded condition keys when supportedEvidence is present", () => {
    expect(supportedConditionKeys(familyMathPlacementFixture)).toEqual(["visual_model_shown"]);
  });

  it("returns null when the placement carries no supportedEvidence (never the 1.0 level)", () => {
    expect(supportedConditionKeys({ ...familyMathPlacementFixture, supportedEvidence: null })).toBeNull();
    expect(supportedConditionKeys(v1Placement())).toBeNull();
    expect(supportedConditionKeys(null)).toBeNull();
  });
});
