import { describe, expect, it } from "vitest";

import {
  CARE_TEAM_ROLES,
  CARE_TEAM_V1_ALWAYS_OMITTED_GROUPS,
  FAMILY_VIEW_VERSION_2,
  OMITTED_GROUPS,
  resolvePlacementPrecisionDisplay,
  type CareTeamRole,
  type FamilyAcademicPlacementV2,
  type FamilyCalibrationArtifact,
  type PlacementPrecisionInput,
  type RoleScopedPlacementSummary,
} from "./family-profile.js";
import {
  caregiverPlacementSummaryFixture,
  familyLearningProfileViewV2Fixture,
  familyMathPlacementFixture,
  familyReadingPlacementFixture,
  measurementClaimFixture,
  roleScopedPlacementSummaryFixture,
} from "./four-area-fixtures.js";
import {
  familyAcademicPlacementV2Schema,
  familyLearningProfileViewV2Schema,
  roleScopedPlacementSummarySchema,
} from "./schema.js";
import type { CalibrationArtifactRef, MeasurementClaim } from "./subject-measurement.js";

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const testOnlyRef: CalibrationArtifactRef = {
  artifactId: "msa_math_ge_test_only_01",
  key: "math-grade-equivalent",
  version: "0.1.0",
  digest: `sha256:${"c".repeat(64)}`,
  scope: "test_only",
};
const testOnly: FamilyCalibrationArtifact = { artifactId: testOnlyRef.artifactId, scope: "test_only" };
const production: FamilyCalibrationArtifact = { artifactId: "msa_math_ge_prod_01", scope: "production" };
const approvedProduction: FamilyCalibrationArtifact = { ...production, approvedAt: "2026-09-01T00:00:00Z" };

const pointClaim: MeasurementClaim = {
  kind: "point",
  value: 5.5,
  lower: 5,
  upper: 6,
  resolution: 0.5,
  unit: "grade_equivalent",
  bandLabel: "5-6",
  storedPolicyLevel: null,
  reason: "calibrated",
  artifact: testOnlyRef,
};
const bandOf = (label: string) => ({ kind: "band", bandLabel: label });

describe("resolvePlacementPrecisionDisplay — THE point rule", () => {
  const matrix: Array<[string, PlacementPrecisionInput | null | undefined, Record<string, unknown>]> = [
    // Point: every condition holds.
    [
      "test_only artifact → point + test-only contract",
      { precision: pointClaim, calibrationArtifact: testOnly },
      { kind: "point", value: 5.5, lower: 5, upper: 6, bandLabel: null, testOnlyContract: true, reason: "calibrated" },
    ],
    [
      "approved production artifact → point, not test-only",
      { precision: pointClaim, calibrationArtifact: approvedProduction },
      { kind: "point", value: 5.5, testOnlyContract: false, reason: "calibrated" },
    ],
    // Point claim failing a condition degrades to the claim's band label, or none.
    [
      "point without artifact → band from precision.bandLabel",
      { precision: pointClaim, calibrationArtifact: null },
      { ...bandOf("5-6"), value: null, lower: null, upper: null, testOnlyContract: false, reason: "no_artifact" },
    ],
    [
      "point without artifact and no label → none",
      { precision: { ...pointClaim, bandLabel: null }, calibrationArtifact: null },
      { kind: "none", bandLabel: null, reason: "no_artifact" },
    ],
    [
      "production artifact without approvedAt → not a point",
      { precision: pointClaim, calibrationArtifact: production },
      { ...bandOf("5-6"), reason: "artifact_unapproved" },
    ],
    [
      "production artifact with a blank approvedAt → not a point",
      { precision: pointClaim, calibrationArtifact: { ...production, approvedAt: "  " } },
      { ...bandOf("5-6"), reason: "artifact_unapproved" },
    ],
    [
      "artifact with an empty id → not a point",
      { precision: pointClaim, calibrationArtifact: { artifactId: "", scope: "test_only" } },
      { ...bandOf("5-6"), reason: "no_artifact" },
    ],
    [
      "non-finite upper → not a point",
      { precision: { ...pointClaim, upper: Number.POSITIVE_INFINITY }, calibrationArtifact: testOnly },
      { ...bandOf("5-6"), reason: "non_finite_bounds" },
    ],
    [
      "NaN value → not a point",
      { precision: { ...pointClaim, value: Number.NaN }, calibrationArtifact: testOnly },
      { ...bandOf("5-6"), reason: "non_finite_bounds" },
    ],
    [
      "null lower → not a point",
      { precision: { ...pointClaim, lower: null }, calibrationArtifact: testOnly },
      { ...bandOf("5-6"), reason: "non_finite_bounds" },
    ],
    [
      "value outside its bounds → not a point",
      { precision: { ...pointClaim, value: 6.5 }, calibrationArtifact: testOnly },
      { ...bandOf("5-6"), reason: "inverted_bounds" },
    ],
    // Band claims.
    [
      "policy band → its label",
      { precision: measurementClaimFixture, calibration: "band", bandLabel: "3-7" },
      { ...bandOf("4-6"), reason: "band_claim" },
    ],
    [
      "unvalidated range without a label falls back to the 1.0 band only when calibration === 'band' (the schema rejects it)",
      { precision: { ...pointClaim, kind: "range", value: null, bandLabel: null }, calibration: "band", bandLabel: "4-6" },
      { ...bandOf("4-6"), reason: "band_claim" },
    ],
    [
      "unvalidated range without any label → none (the schema rejects it)",
      { precision: { ...pointClaim, kind: "range", value: null, bandLabel: null }, calibration: "point", bandLabel: "4-6" },
      { kind: "none", reason: "no_band_label" },
    ],
    // Explicit server statements are never upgraded from 1.0 fields.
    [
      "legacy_uncalibrated → none (reason legacy), even with a 1.0 band on the wire",
      {
        precision: { ...measurementClaimFixture, kind: "legacy_uncalibrated", bandLabel: null, storedPolicyLevel: "6" },
        calibration: "band",
        bandLabel: "5-7",
      },
      { kind: "none", bandLabel: null, reason: "legacy" },
    ],
    [
      "unmeasured → none, even with a 1.0 band on the wire",
      { precision: { ...measurementClaimFixture, kind: "unmeasured", bandLabel: null }, calibration: "band", bandLabel: "5-7" },
      { kind: "none", reason: "unmeasured" },
    ],
    // 1.0 servers (no precision on the wire).
    ["1.0 band placement → band", { calibration: "band", bandLabel: " 5-7 " }, { ...bandOf("5-7"), reason: "v1_band" }],
    [
      "1.0 point placement is NEVER a point (no claim, no artifact) and does not borrow its band",
      { calibration: "point", bandLabel: "5" },
      { kind: "none", reason: "no_precision" },
    ],
    ["1.0 band placement without a label → none", { calibration: "band", bandLabel: null }, { kind: "none", reason: "no_precision" }],
    ["no placement → none", null, { kind: "none", reason: "no_precision" }],
    ["undefined placement → none", undefined, { kind: "none", reason: "no_precision" }],
  ];

  for (const [name, input, expected] of matrix) {
    it(name, () => {
      expect(resolvePlacementPrecisionDisplay(input)).toMatchObject(expected);
    });
  }

  it("never reads exactGradeEquivalent (a 1.0 'point' string cannot produce a point)", () => {
    const legacyPoint = { calibration: "point" as const, bandLabel: null, exactGradeEquivalent: "5.5" };
    expect(resolvePlacementPrecisionDisplay(legacyPoint)).toMatchObject({ kind: "none", value: null });
    // …and the answer is identical whatever exactGradeEquivalent says.
    const withClaim = { precision: pointClaim, calibrationArtifact: testOnly };
    expect(resolvePlacementPrecisionDisplay({ ...withClaim, exactGradeEquivalent: "12" } as PlacementPrecisionInput)).toEqual(
      resolvePlacementPrecisionDisplay(withClaim),
    );
  });

  it("only a point carries numbers; only a band carries a label; testOnlyContract only on a point", () => {
    for (const [, input] of matrix) {
      const d = resolvePlacementPrecisionDisplay(input);
      if (d.kind !== "point") {
        expect([d.value, d.lower, d.upper, d.testOnlyContract]).toEqual([null, null, null, false]);
      }
      expect(d.bandLabel !== null).toBe(d.kind === "band");
    }
  });

  it("the fixtures display as bands (no production artifact ships)", () => {
    for (const p of familyLearningProfileViewV2Fixture.academicPlacements) {
      expect(resolvePlacementPrecisionDisplay(p).kind).not.toBe("point");
    }
  });
});

describe("FamilyAcademicPlacementV2 schema", () => {
  const accepted = (mutate: (p: Loose) => void, base: FamilyAcademicPlacementV2 = familyMathPlacementFixture) => {
    const p: Loose = clone(base);
    mutate(p);
    return familyAcademicPlacementV2Schema.safeParse(p).success;
  };
  const withPoint = (p: Loose, artifact: FamilyCalibrationArtifact, ref: CalibrationArtifactRef) => {
    p.precision = { ...clone(pointClaim), artifact: ref };
    p.calibrationArtifact = artifact;
    p.calibration = "point";
    p.exactGradeEquivalent = "5.5";
    p.evidence.sufficiency = "sufficient";
  };

  it("accepts the fixtures", () => {
    expect(accepted(() => {})).toBe(true);
    expect(accepted(() => {}, familyReadingPlacementFixture)).toBe(true);
  });

  // K-T4: the parent report can say which language a placement was measured in.
  it("carries the language a placement was measured in, null when unmeasured, and stays optional", () => {
    expect(accepted((p) => (p.measuredInLanguage = "es"))).toBe(true);
    expect(accepted((p) => (p.measuredInLanguage = null))).toBe(true);
    expect(accepted((p) => delete p.measuredInLanguage)).toBe(true);
    expect(accepted((p) => (p.measuredInLanguage = "Spanish"))).toBe(false);
  });

  it("a point on the wire satisfies THE point rule (UI and server agree)", () => {
    expect(accepted((p) => withPoint(p, testOnly, testOnlyRef))).toBe(true);
    const unapproved = { ...testOnlyRef, artifactId: production.artifactId, scope: "production" as const };
    // The claim schema already refuses an unapproved production point.
    expect(accepted((p) => withPoint(p, production, unapproved))).toBe(false);
  });

  it("1.0 consumers never see a point 2.0 would not render", () => {
    expect(accepted((p) => (p.calibration = "point"))).toBe(false);
    expect(accepted((p) => (p.exactGradeEquivalent = "5"))).toBe(false);
  });

  it("calibrationArtifact is the projection of precision.artifact", () => {
    expect(accepted((p) => (p.calibrationArtifact = testOnly))).toBe(false);
    expect(
      accepted((p) => {
        withPoint(p, testOnly, testOnlyRef);
        p.calibrationArtifact = { ...testOnly, artifactId: "another" };
      }),
    ).toBe(false);
  });

  it("baselineArea follows the subject key; academic `social` is never a Discovery area", () => {
    expect(accepted((p) => (p.baselineArea = "ela"))).toBe(false);
    expect(accepted((p) => (p.baselineArea = "sel"))).toBe(false);
    expect(accepted((p) => ((p.baselineArea = null), (p.baselineScope = "out_of_blueprint")))).toBe(false);
    expect(
      accepted((p) => {
        p.subjectKey = "social";
        p.baselineArea = null;
        p.baselineScope = "out_of_blueprint";
      }),
    ).toBe(true);
    expect(accepted((p) => delete p.subdomain, familyReadingPlacementFixture)).toBe(false);
    expect(accepted((p) => (p.subdomain = "writing"), familyReadingPlacementFixture)).toBe(false);
  });

  it("a legacy umbrella `ela` key is the historical reading key — never writing, never subdomain-less", () => {
    expect(accepted((p) => (p.subjectKey = "ela"), familyReadingPlacementFixture)).toBe(true);
    expect(accepted((p) => ((p.subjectKey = "ela"), (p.subdomain = "writing")), familyReadingPlacementFixture)).toBe(false);
    expect(accepted((p) => ((p.subjectKey = "ela"), delete p.subdomain), familyReadingPlacementFixture)).toBe(false);
  });

  it("in_blueprint exactly for Discovery areas; science is out of blueprint", () => {
    expect(accepted((p) => (p.baselineScope = "out_of_blueprint"))).toBe(false);
    expect(
      accepted((p) => {
        p.subjectKey = "science";
        p.baselineArea = null;
        p.baselineScope = "in_blueprint";
      }),
    ).toBe(false);
  });

  it("staleness is a server flag with its date — never one without the other", () => {
    expect(accepted((p) => (p.evidence.stale = true))).toBe(false);
    expect(accepted((p) => (p.evidence.staleSince = "2026-09-01T00:00:00Z"))).toBe(false);
    expect(accepted((p) => ((p.evidence.stale = true), (p.evidence.staleSince = "2026-09-01T00:00:00Z")))).toBe(true);
  });

  it("θ and SE never reach the family wire", () => {
    expect(accepted((p) => (p.estimate.theta = 0.2))).toBe(false);
    expect(accepted((p) => (p.standardError = 0.7))).toBe(false);
    expect(accepted((p) => (p.precision.theta = 0.2))).toBe(false);
  });

  it("a range placement carries the label its display degrades to — measured evidence never reads as unmeasured", () => {
    const rangePlacement = (bandLabel: string | null): FamilyAcademicPlacementV2 => {
      const p = clone(familyMathPlacementFixture);
      p.precision = { ...p.precision, kind: "range", lower: 4.5, upper: 5.5, unit: "grade_equivalent", bandLabel };
      return p;
    };
    expect(familyAcademicPlacementV2Schema.safeParse(rangePlacement("4.5–5.5")).success).toBe(true);
    expect(resolvePlacementPrecisionDisplay(rangePlacement("4.5–5.5"))).toMatchObject(bandOf("4.5–5.5"));
    expect(familyAcademicPlacementV2Schema.safeParse(rangePlacement(null)).success).toBe(false);
  });

  it("confidence stays on the wire (nullable, deprecated) with its 1.0 type", () => {
    expect(accepted((p) => (p.confidence = 0.75))).toBe(true);
    expect(accepted((p) => delete p.confidence)).toBe(false);
  });
});

describe("FamilyLearningProfileView 2.0 schema", () => {
  const accepted = (mutate: (v: Loose) => void) => {
    const v: Loose = clone(familyLearningProfileViewV2Fixture);
    mutate(v);
    return familyLearningProfileViewV2Schema.safeParse(v).success;
  };

  it("accepts the fixture and pins the 2.0 version", () => {
    expect(accepted(() => {})).toBe(true);
    expect(accepted((v) => (v.familyViewVersion = "family-learning-profile/1.0"))).toBe(false);
    expect(familyLearningProfileViewV2Fixture.familyViewVersion).toBe(FAMILY_VIEW_VERSION_2);
  });

  it("discovery is always the four-area coverage", () => {
    expect(accepted((v) => v.discovery.areas.pop())).toBe(false);
    expect(accepted((v) => delete v.discovery)).toBe(false);
  });

  it("Speech/SEL sections reject academic keys on the wire too", () => {
    expect(accepted((v) => (v.selProfile.score = 1))).toBe(false);
    expect(accepted((v) => (v.communicationProfile.gradeLevel = "3"))).toBe(false);
    expect(accepted((v) => ((v.selProfile = null), (v.communicationProfile = null)))).toBe(true);
  });

  it("the 1.0 evidenceSufficiency key is always present: the synthesis array or null, as the 1.0 wire sends it", () => {
    expect(accepted((v) => delete v.evidenceSufficiency)).toBe(false);
    expect(accepted((v) => (v.evidenceSufficiency = undefined))).toBe(false);
    expect(accepted((v) => (v.evidenceSufficiency = null))).toBe(true);
    expect(accepted((v) => (v.evidenceSufficiency = [{ domain: "reading", level: "adequate" }]))).toBe(true);
    expect(accepted((v) => (v.evidenceSufficiency = "insufficient"))).toBe(false);
  });

  it("the 1.0 adult-reported communication lives on reportedCommunication, not communicationProfile", () => {
    expect(accepted((v) => (v.communicationProfile = v.reportedCommunication))).toBe(false);
  });

  it("newerPendingRevision mirrors newerRevisions.newestPending and is counted", () => {
    const pending = { revisionId: "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d", profileVersion: 8 };
    expect(
      accepted((v) => {
        v.newerPendingRevision = pending;
        v.newerRevisions = { newestPending: { ...pending, createdAt: "2026-09-22T00:00:00Z" }, newerNonGoverningCount: 1 };
      }),
    ).toBe(true);
    expect(accepted((v) => (v.newerPendingRevision = pending))).toBe(false);
    expect(
      accepted((v) => {
        v.newerPendingRevision = pending;
        v.newerRevisions = { newestPending: { ...pending, createdAt: "2026-09-22T00:00:00Z" }, newerNonGoverningCount: 0 };
      }),
    ).toBe(false);
    expect(
      accepted((v) => {
        v.newerPendingRevision = { ...pending, profileVersion: 6 };
        v.newerRevisions = { newestPending: { ...pending, profileVersion: 6, createdAt: "2026-09-22T00:00:00Z" }, newerNonGoverningCount: 1 };
      }),
    ).toBe(false);
  });

  it("authorization names a family audience and a fingerprint", () => {
    expect(accepted((v) => (v.authorization.audience = "teacher"))).toBe(false);
    expect(accepted((v) => (v.authorization.fingerprint = ""))).toBe(false);
    expect(accepted((v) => (v.authorization.audience = "platform_support"))).toBe(true);
  });

  it("one placement per subject key", () => {
    expect(accepted((v) => v.academicPlacements.push(clone(v.academicPlacements[0])))).toBe(false);
  });
});

describe("RoleScopedPlacementSummary schema (care-team DTO)", () => {
  const accepted = (mutate: (s: Loose) => void, base: RoleScopedPlacementSummary = roleScopedPlacementSummaryFixture) => {
    const s: Loose = clone(base);
    mutate(s);
    return roleScopedPlacementSummarySchema.safeParse(s).success;
  };

  it("accepts the teacher and caregiver fixtures", () => {
    expect(accepted(() => {})).toBe(true);
    expect(accepted(() => {}, caregiverPlacementSummaryFixture)).toBe(true);
    expect(CARE_TEAM_ROLES).toEqual(["teacher", "therapist", "caregiver"]);
    expect(OMITTED_GROUPS).toContain("clinical_supports");
  });

  it("rejects five areas, three areas, a science area and a wrong order", () => {
    expect(accepted((s) => s.areas.push({ ...clone(s.areas[3]), key: "science" }))).toBe(false);
    expect(accepted((s) => s.areas.pop())).toBe(false);
    expect(accepted((s) => (s.areas[3] = { ...s.areas[3], key: "science" }))).toBe(false);
    expect(accepted((s) => s.areas.reverse())).toBe(false);
  });

  it("rejects a caregiver summary carrying a class target (or instructional start)", () => {
    expect(accepted((s) => (s.areas[0].classTarget = "7"), caregiverPlacementSummaryFixture)).toBe(false);
    expect(accepted((s) => (s.areas[1].instructionalStart = "4"), caregiverPlacementSummaryFixture)).toBe(false);
  });

  it("a caregiver summary always omits academic_levels", () => {
    expect(
      accepted(
        (s) => (s.omitted = s.omitted.filter((g: string) => g !== "academic_levels")),
        caregiverPlacementSummaryFixture,
      ),
    ).toBe(false);
    // Even with every level already null: the group must be listed so the locked row renders.
    expect(
      accepted((s) => {
        s.role = "caregiver";
        s.authorization.audience = "caregiver";
        for (const a of s.areas) (a.classTarget = null), (a.instructionalStart = null);
      }),
    ).toBe(false);
  });

  it("an omitted group is withheld for any role", () => {
    expect(accepted((s) => s.omitted.push("academic_levels"))).toBe(false); // teacher still has levels
    expect(accepted((s) => s.omitted.push("communication_dimensions"))).toBe(false); // dims still present
    expect(
      accepted((s) => {
        s.omitted.push("academic_levels");
        for (const a of s.areas) (a.classTarget = null), (a.instructionalStart = null);
      }),
    ).toBe(true);
  });

  it("Speech/SEL areas never carry a class target or instructional start (no Speech/SEL grade)", () => {
    expect(accepted((s) => (s.areas[2].classTarget = "7"))).toBe(false);
    expect(accepted((s) => (s.areas[3].instructionalStart = "5"))).toBe(false);
  });

  it("v1: every role always lists independent_vs_supported, guardian_notes and evidence_provenance", () => {
    expect(CARE_TEAM_V1_ALWAYS_OMITTED_GROUPS).toEqual(["independent_vs_supported", "guardian_notes", "evidence_provenance"]);
    expect(accepted((s) => (s.omitted = []))).toBe(false);
    const roles: Array<[CareTeamRole, RoleScopedPlacementSummary]> = [
      ["teacher", roleScopedPlacementSummaryFixture],
      ["therapist", { ...roleScopedPlacementSummaryFixture, role: "therapist", authorization: { audience: "therapist", fingerprint: "9d4e2a7c1b0f3e58" } }],
      ["caregiver", caregiverPlacementSummaryFixture],
    ];
    for (const [role, base] of roles) {
      expect(accepted(() => {}, base), role).toBe(true);
      for (const group of CARE_TEAM_V1_ALWAYS_OMITTED_GROUPS) {
        expect(accepted((s) => (s.omitted = s.omitted.filter((g: string) => g !== group)), base), `${role} without ${group}`).toBe(
          false,
        );
      }
    }
  });

  it("omitted names grant-withheld groups, not absent data: a granted section with no data is not a locked row", () => {
    // Teacher grant includes communication/SEL; the learner simply has neither section yet.
    expect(accepted((s) => ((s.communication = null), (s.sel = null)))).toBe(true);
  });

  it("omitted is a unique subset of OMITTED_GROUPS", () => {
    expect(accepted((s) => s.omitted.push("guardian_notes"))).toBe(false);
    expect(accepted((s) => s.omitted.push("iep_status"))).toBe(false);
  });

  it("the echoed role is the proven audience (?role= never widens)", () => {
    expect(accepted((s) => (s.authorization.audience = "therapist"))).toBe(false);
    expect(accepted((s) => ((s.role = "therapist"), (s.authorization.audience = "therapist")))).toBe(true);
    expect(accepted((s) => (s.role = "guardian"))).toBe(false);
  });

  it("carries no independent/supported levels or guardian notes by shape", () => {
    expect(accepted((s) => (s.areas[0].currentIndependentLevel = "5"))).toBe(false);
    expect(accepted((s) => (s.guardianNotes = "private"))).toBe(false);
  });
});
