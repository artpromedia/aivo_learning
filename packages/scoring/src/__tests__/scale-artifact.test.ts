/**
 * Scale artifacts and the measurement-claim resolver (implementation
 * contract §5.4, §5.8, §5.9; review finding B4).
 *
 * The only calibration used here is the isolated TEST-ONLY fixture under
 * `fixtures/*.test-only.json`; production-scoped variants exist only in
 * memory, to prove what validation refuses. Nothing here certifies
 * psychometric validity — it proves the plumbing refuses to invent a point.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { estimateSubjects, initBaseline, recordResponse, type BaselineItem } from "@aivo/adaptive-baseline";
import { resolvePlacementPrecisionDisplay, type MeasurementClaim } from "@aivo/aivo-intelligence-contracts";
import { measurementClaimSchema } from "@aivo/aivo-intelligence-contracts/schema";
import { describe, expect, it } from "vitest";

import { canonicalSubjectKey, deliveryLevelFromTheta, projectOperationalBand } from "../delivery-level.js";
import { assessEvidenceSufficiency } from "../evidence-sufficiency.js";
import {
  MAX_SE_FOR_EXACT_GRADE,
  MEASUREMENT_CLAIM_VERSION,
  MIN_ITEMS_FOR_EXACT_GRADE,
  SCALE_ARTIFACT_FORMAT,
  canonicalScaleArtifactJson,
  computeScaleArtifactDigest,
  isArtifactApplicable,
  operationalPolicyBand,
  resolveMeasurementClaim,
  scaleArtifactApplicabilityProblems,
  validateScaleArtifact,
  type ClaimEstimate,
  type MeasurementClaimInput,
  type ScaleArtifactApplicabilityContext,
  type ValidatedScaleArtifact,
} from "../scale-artifact.js";

const sha256Hex = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const FIXTURE = fileURLToPath(new URL("./fixtures/math-grade-equivalent.test-only.json", import.meta.url));
type Raw = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const raw = (): Raw => JSON.parse(readFileSync(FIXTURE, "utf8")) as Raw;

const NOW = new Date("2026-09-25T12:00:00Z");
const TEST_CTX = { now: NOW, production: false, sha256Hex };
const PROD_CTX = { ...TEST_CTX, production: true };

/** Recompute the digest after a mutation, so ONLY the mutation is under test. */
const resign = (a: Raw): Raw => ({ ...a, digest: computeScaleArtifactDigest(a, sha256Hex) });

function errorsOf(input: unknown, ctx = TEST_CTX): string[] {
  const r = validateScaleArtifact(input, ctx);
  return r.ok ? [] : r.errors;
}

function testOnlyArtifact(): ValidatedScaleArtifact {
  const r = validateScaleArtifact(raw(), TEST_CTX);
  if (!r.ok) throw new Error(`fixture invalid: ${r.errors.join(", ")}`);
  return r.artifact;
}

/** An approved production-scoped variant — in memory only, never shipped. */
function approvedProductionVariant(): Raw {
  return resign({
    ...raw(),
    scope: "production",
    approval: {
      approvedBy: "psychometrics-owner",
      approvedAt: "2026-09-01T00:00:00Z",
      approvalRefs: ["calibration-study-ref"],
    },
  });
}

/** Grade on the fixture's authored ladder → θ. */
const ladder = (grade: number) => (grade - 4) * 0.55;

const CONTEXT: NonNullable<MeasurementClaimInput["context"]> = {
  bankId: "fixture-bank",
  bankVersion: "v0.0.0-test",
  bankContentHash: `sha256:${"ab".repeat(32)}`,
  contentLanguage: "en",
  now: NOW,
};

function estimate(over: Partial<ClaimEstimate> = {}): ClaimEstimate {
  return {
    subjectKey: "math",
    basis: "estimated",
    theta: ladder(5.5),
    standardError: 0.2,
    independentCount: 8,
    distinctSkills: 3,
    floorBound: false,
    ceilingBound: false,
    converged: true,
    kernelVersion: "aivo-irt-kernel/1.0.0",
    estimatorVersion: "elo-sgd-3pl/1.0.0",
    ...over,
  };
}

const produced: MeasurementClaim[] = [];
function claimFor(
  over: Partial<ClaimEstimate> = {},
  artifact: ValidatedScaleArtifact | null = testOnlyArtifact(),
  extra: Partial<MeasurementClaimInput> = {},
): MeasurementClaim {
  const claim = resolveMeasurementClaim({ estimate: estimate(over), artifact, context: CONTEXT, enrolledBand: "7", ...extra });
  produced.push(claim);
  return claim;
}

describe("validateScaleArtifact", () => {
  it("accepts the test-only fixture outside production — frozen, digest recomputed", () => {
    const r = validateScaleArtifact(raw(), TEST_CTX);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.artifact.scope).toBe("test_only");
    expect(Object.isFrozen(r.artifact)).toBe(true);
    expect(Object.isFrozen(r.artifact.conversion[0])).toBe(true);
    expect(r.artifact.digest).toBe(computeScaleArtifactDigest(raw(), sha256Hex));
  });

  it("production validation REJECTS the test-only fixture (fail closed)", () => {
    expect(errorsOf(raw(), PROD_CTX)).toEqual(["test_only_in_production"]);
  });

  it("rejects an unapproved production artifact, in any environment", () => {
    const unapproved = resign({ ...raw(), scope: "production" });
    expect(errorsOf(unapproved, PROD_CTX)).toContain("production_unapproved");
    expect(errorsOf(unapproved, TEST_CTX)).toContain("production_unapproved");
  });

  it("production requires approval refs; an approved production artifact passes", () => {
    expect(errorsOf(approvedProductionVariant(), PROD_CTX)).toEqual([]);
    const noRefs = approvedProductionVariant();
    const withoutRefs = resign({ ...noRefs, approval: { ...noRefs.approval, approvalRefs: [] } });
    expect(errorsOf(withoutRefs, PROD_CTX)).toContain("field:approval.approvalRefs");
    const noApprover = resign({ ...noRefs, approval: { ...noRefs.approval, approvedBy: " " } });
    expect(errorsOf(noApprover, PROD_CTX)).toContain("field:approval.approvedBy");
  });

  it("rejects a withdrawn artifact (withdrawal sits outside the digest, so the digest still matches)", () => {
    const withdrawn = { ...raw(), withdrawnAt: "2026-09-10T00:00:00Z", withdrawnReason: "superseded" };
    expect(errorsOf(withdrawn)).toEqual(["withdrawn"]);
  });

  it("rejects a digest mismatch — any edit to covered content, or a forged digest", () => {
    const edited = raw();
    edited.conversion[1].value = 12.5;
    expect(errorsOf(edited)).toEqual(["digest_mismatch"]);
    expect(errorsOf({ ...raw(), digest: `sha256:${"0".repeat(64)}` })).toEqual(["digest_mismatch"]);
    expect(errorsOf({ ...raw(), digest: "788ad865" })).toEqual(["field:digest"]);
    expect(errorsOf({ ...raw(), meaning: "a quietly different meaning" })).toEqual(["digest_mismatch"]);
  });

  it("requires strictly monotone knots in θ AND value", () => {
    const flatTheta = resign({ ...raw(), conversion: [{ theta: 0, value: 0 }, { theta: 0, value: 6 }] });
    expect(errorsOf(flatTheta)).toEqual(["conversion_not_strictly_increasing:1"]);
    const falling = resign({ ...raw(), conversion: [{ theta: 0, value: 6 }, { theta: 1, value: 5 }] });
    expect(errorsOf(falling)).toEqual(["conversion_not_strictly_increasing:1"]);
    const single = resign({ ...raw(), conversion: [{ theta: 0, value: 6 }] });
    expect(errorsOf(single)).toEqual(["conversion_too_short"]);
  });

  it("requires finite knots", () => {
    const nan = { ...raw(), conversion: [{ theta: Number.NaN, value: 0 }, { theta: 1, value: 1 }] };
    expect(errorsOf(nan)).toContain("conversion_knot_not_finite:0");
    expect(() => canonicalScaleArtifactJson(nan)).toThrow(/non-finite/);
  });

  it("requires the resolution to divide every knot value", () => {
    const quarter = resign({ ...raw(), conversion: [{ theta: -2.2, value: 0 }, { theta: 4.4, value: 12.25 }] });
    expect(errorsOf(quarter)).toEqual(["resolution_does_not_divide:1"]);
    expect(errorsOf(resign({ ...raw(), resolution: 0 }))).toEqual(["field:resolution"]);
    expect(errorsOf(resign({ ...raw(), resolution: 0.25 }))).toEqual([]);
  });

  it("enforces the validity window", () => {
    expect(errorsOf(raw(), { ...TEST_CTX, now: new Date("2025-12-31T00:00:00Z") })).toEqual(["not_yet_valid"]);
    expect(errorsOf(raw(), { ...TEST_CTX, now: new Date("2027-01-01T00:00:00Z") })).toEqual(["expired"]);
    const inverted = resign({ ...raw(), validTo: "2025-01-01T00:00:00Z" });
    expect(errorsOf(inverted)).toContain("validity_window_inverted");
    expect(errorsOf(resign({ ...raw(), validFrom: "Jan 1 2026" }))).toContain("field:validFrom");
  });

  it("requires a canonical ACADEMIC subject key — never Speech or SEL", () => {
    expect(errorsOf(resign({ ...raw(), subjectKey: "Mathematics" }))).toEqual(["subject_not_canonical"]);
    expect(errorsOf(resign({ ...raw(), subjectKey: "social" }))).toEqual(["subject_not_academic"]);
    expect(errorsOf(resign({ ...raw(), subjectKey: "speech" }))).toEqual(["subject_not_academic"]);
    expect(errorsOf(resign({ ...raw(), subjectKey: "science" }))).toEqual(["subject_not_academic"]);
    expect(errorsOf(resign({ ...raw(), subjectKey: "reading" }))).toEqual([]);
  });

  it("an artifact may only tighten the platform's point gates, never loosen them", () => {
    const loose = resign({
      ...raw(),
      claimRules: { maxStandardError: MAX_SE_FOR_EXACT_GRADE + 0.1, minIndependentItems: MIN_ITEMS_FOR_EXACT_GRADE - 1, intervalZ: 1 },
    });
    expect(errorsOf(loose)).toEqual(["claim_max_se_above_platform_cap", "claim_min_items_below_platform_floor"]);
  });

  it("rejects unknown fields (nothing rides along outside the typed shape)", () => {
    expect(errorsOf(resign({ ...raw(), cutScores: [] }))).toEqual(["unknown_field:cutScores"]);
    expect(errorsOf("not an artifact")).toEqual(["not_an_object"]);
  });
});

describe("canonicalScaleArtifactJson", () => {
  it("is key-order independent and excludes the digest and withdrawal facts", () => {
    const a = raw();
    const reordered = Object.fromEntries(Object.entries(a).reverse());
    expect(canonicalScaleArtifactJson(reordered)).toBe(canonicalScaleArtifactJson(a));
    const json = canonicalScaleArtifactJson(a);
    expect(json).not.toContain('"digest"');
    expect(json).not.toContain("withdrawn");
    expect(json).not.toMatch(/\s{2}|\n/);
  });
});

describe("isArtifactApplicable", () => {
  const ctx = (over: Partial<ScaleArtifactApplicabilityContext> = {}): ScaleArtifactApplicabilityContext => ({
    ...CONTEXT,
    subjectKey: "math",
    enrolledBand: "7",
    kernelVersion: "aivo-irt-kernel/1.0.0",
    estimatorVersion: "aivo-posterior/1.0.0",
    ...over,
  });

  it("applies to a measurement it covers", () => {
    expect(isArtifactApplicable(testOnlyArtifact(), ctx())).toBe(true);
    // Subject spelling is canonicalised the way producers key placements.
    expect(isArtifactApplicable(testOnlyArtifact(), ctx({ subjectKey: "Mathematics" }))).toBe(true);
    expect(canonicalSubjectKey("Mathematics")).toBe("math");
  });

  const cases: Array<[string, Partial<ScaleArtifactApplicabilityContext>, string]> = [
    ["another subject", { subjectKey: "reading" }, "subject_mismatch"],
    ["another bank version", { bankVersion: "v1.0.0" }, "bank_mismatch"],
    ["an unknown bank hash", { bankContentHash: null }, "bank_content_hash_unknown"],
    ["another bank hash", { bankContentHash: `sha256:${"cd".repeat(32)}` }, "bank_content_hash_mismatch"],
    ["another kernel", { kernelVersion: "aivo-irt-kernel/2.0.0" }, "kernel_version_not_covered"],
    ["an unknown estimator", { estimatorVersion: null }, "estimator_version_not_covered"],
    ["a grade outside the population", { enrolledBand: "10" }, "enrolled_grade_outside_population"],
    ["another language", { contentLanguage: "es" }, "content_language_not_covered"],
    ["an unknown language", { contentLanguage: null }, "content_language_not_covered"],
    ["a clock past the window", { now: new Date("2027-02-01T00:00:00Z") }, "expired"],
  ];
  for (const [name, over, problem] of cases) {
    it(`does not apply to ${name}`, () => {
      expect(scaleArtifactApplicabilityProblems(testOnlyArtifact(), ctx(over))).toEqual([problem]);
      expect(isArtifactApplicable(testOnlyArtifact(), ctx(over))).toBe(false);
    });
  }
});

describe("resolveMeasurementClaim — a point only when everything holds", () => {
  it("Math 5.5: a point with a valid, applicable test-only artifact and finite SE ≤ the artifact's cap", () => {
    const claim = claimFor();
    expect(claim).toEqual({
      kind: "point",
      value: 5.5,
      lower: 5,
      upper: 6,
      resolution: 0.5,
      unit: "grade_equivalent",
      bandLabel: "5-6",
      storedPolicyLevel: null,
      reason: "calibrated",
      artifact: {
        artifactId: "msa_math_ge_test_only_01",
        key: "math-grade-equivalent-test-only",
        version: "0.1.0-test",
        digest: raw().digest,
        scope: "test_only",
      },
    });
    // The shared point rule renders it — labelled as a test-only contract.
    const display = resolvePlacementPrecisionDisplay({
      precision: claim,
      calibrationArtifact: { artifactId: claim.artifact!.artifactId, scope: claim.artifact!.scope },
    });
    expect(display).toMatchObject({ kind: "point", value: 5.5, testOnlyContract: true });
  });

  it("SE above the artifact's cap → a range on the artifact's scale, not a point", () => {
    const claim = claimFor({ standardError: 0.31 });
    expect(claim).toMatchObject({ kind: "range", value: null, reason: "se_too_wide", unit: "grade_equivalent" });
    expect(claim.lower!).toBeLessThanOrEqual(5.5);
    expect(claim.upper!).toBeGreaterThanOrEqual(5.5);
    expect(claim.bandLabel).toBe(`${claim.lower}-${claim.upper}`);
  });

  it("an unknown or non-finite SE never passes (the old gate let an omitted SE through)", () => {
    expect(claimFor({ standardError: null })).toMatchObject({ kind: "policy_band", reason: "no_standard_error" });
    expect(claimFor({ standardError: Number.POSITIVE_INFINITY })).toMatchObject({ kind: "policy_band", reason: "no_standard_error" });
  });

  it("production validation rejects the test-only fixture → fail closed to the policy band", () => {
    const r = validateScaleArtifact(raw(), PROD_CTX);
    expect(r.ok).toBe(false);
    const claim = claimFor({}, r.ok ? r.artifact : null);
    expect(claim).toMatchObject({ kind: "policy_band", reason: "no_artifact", value: null, lower: null, artifact: null });
    expect(claim.bandLabel).toBe(operationalPolicyBand(ladder(5.5), "7").label);
  });

  it("an artifact that does not apply (or without the measurement's facts) is never used", () => {
    expect(claimFor({ estimatorVersion: "unknown-estimator/9" })).toMatchObject({ kind: "policy_band", reason: "artifact_not_applicable" });
    expect(claimFor({ subjectKey: "reading" })).toMatchObject({ kind: "policy_band", reason: "artifact_not_applicable" });
    expect(claimFor({}, testOnlyArtifact(), { context: null })).toMatchObject({ kind: "policy_band", reason: "artifact_not_applicable" });
    expect(claimFor({}, testOnlyArtifact(), { enrolledBand: "11" })).toMatchObject({ kind: "policy_band", reason: "artifact_not_applicable" });
  });

  const degraded: Array<[string, Partial<ClaimEstimate>, string]> = [
    ["a floor-bound estimate", { floorBound: true }, "floor_bound"],
    ["a ceiling-bound estimate", { ceilingBound: true }, "ceiling_bound"],
    ["a non-converged estimate", { converged: false }, "not_converged"],
    ["fewer items than the artifact requires", { independentCount: 5 }, "below_artifact_min_items"],
    ["a single distinct skill (provisional evidence)", { distinctSkills: 1 }, "evidence_provisional"],
    ["an interval running off the calibrated range", { theta: ladder(11.8), standardError: 0.2 }, "outside_scale_range"],
  ];
  for (const [name, over, reason] of degraded) {
    it(`${name} → range (${reason})`, () => {
      expect(claimFor(over)).toMatchObject({ kind: "range", value: null, reason });
    });
  }

  it("no θ → unmeasured with no label — never an enrollment-centred band", () => {
    expect(claimFor({ basis: "insufficient", theta: null, standardError: null, independentCount: 3 })).toEqual({
      kind: "unmeasured",
      value: null,
      lower: null,
      upper: null,
      resolution: null,
      unit: null,
      bandLabel: null,
      storedPolicyLevel: null,
      reason: "insufficient_evidence",
      artifact: null,
    });
    expect(claimFor({ basis: "prior_only", theta: null, standardError: null, independentCount: 0 }, null)).toMatchObject({
      kind: "unmeasured",
      reason: "no_evidence",
      bandLabel: null,
    });
  });

  it("no artifact → the operational policy band (the WS5 label, kept) — a label, not an interval", () => {
    const claim = resolveMeasurementClaim({ estimate: estimate({ theta: -0.5 }), artifact: null, enrolledBand: "6" });
    produced.push(claim);
    expect(claim).toMatchObject({ kind: "policy_band", bandLabel: "3-5", value: null, lower: null, upper: null, unit: null });
  });
});

describe("the claim is never clamped to enrollment — only the operational band is", () => {
  it("θ = ±100: the operational band clamps (and says so); the claim does not", () => {
    expect(deliveryLevelFromTheta(100, "7")).toBe("7");
    expect(deliveryLevelFromTheta(-100, "7")).toBe("4");
    expect(projectOperationalBand(100, "7").clampedAtTarget).toBe(true);
    expect(projectOperationalBand(-100, "7").clampedAtFloor).toBe(true);

    const high = claimFor({ theta: 100, ceilingBound: true });
    expect(high).toMatchObject({ kind: "range", reason: "ceiling_bound", lower: 12, upper: 12, bandLabel: "≥12" });
    const low = claimFor({ theta: -100, floorBound: true });
    expect(low).toMatchObject({ kind: "range", reason: "floor_bound", lower: 0, upper: 0, bandLabel: "≤0" });
    // 12 is above the enrolled 7 and 0 below the policy floor 4: reported as measured.
  });

  it("a whole-grade point above enrollment stays above enrollment", () => {
    expect(claimFor({ theta: ladder(9) })).toMatchObject({ kind: "point", value: 9, lower: 8.5, upper: 9.5 });
    expect(deliveryLevelFromTheta(ladder(9), "7")).toBe("7");
  });
});

describe("the kernel's estimate feeds the scoring layers directly", () => {
  it("a SubjectEstimate is a ClaimEstimate and a SufficiencyEvidence (no adapter, no copy)", () => {
    const bank: BaselineItem[] = [-0.5, 0, 0.5, 1, 1.5, 0.2].map((difficulty, i) => ({
      id: `m${i}`,
      skillId: `m-${i % 3}`,
      difficulty,
      modalities: ["visual"],
      lightReading: true,
      subjectId: "Mathematics",
      guessing: 0.2,
    }));
    let state = initBaseline();
    [true, true, false, true, false, true].forEach((correct, i) => {
      state = recordResponse({ state, item: bank[i]!, response: { itemId: bank[i]!.id, correct, responseTimeMs: 1 } });
    });
    const { math } = estimateSubjects(state, bank, { mode: "posterior", keyOf: canonicalSubjectKey });
    expect(math).toBeDefined();
    const sufficiency = assessEvidenceSufficiency(math!);
    expect(sufficiency.level).toBe("provisional"); // six items do not reach SE ≤ 0.5
    const claim = resolveMeasurementClaim({ estimate: math!, artifact: null, enrolledBand: "7" });
    produced.push(claim);
    expect(claim.kind).toBe("policy_band");
  });
});

describe("contract shape", () => {
  it("the artifact format and the claim rules are versioned", () => {
    expect(SCALE_ARTIFACT_FORMAT).toBe("measurement-scale-artifact/1");
    expect(raw().format).toBe(SCALE_ARTIFACT_FORMAT);
    expect(MEASUREMENT_CLAIM_VERSION).toBe("measurement-claim/1");
  });

  it("every claim produced above parses under the contract's MeasurementClaim schema", () => {
    expect(produced.length).toBeGreaterThan(15);
    for (const claim of produced) {
      const parsed = measurementClaimSchema.safeParse(claim);
      expect(parsed.success, JSON.stringify(claim)).toBe(true);
    }
  });
});
