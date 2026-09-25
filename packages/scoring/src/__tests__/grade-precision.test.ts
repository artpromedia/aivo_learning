/**
 * Grade precision (WS5) — the family-learning-profile/1.0 projection of a
 * measurement claim. An exact grade prints ONLY for a whole-grade point
 * under a validated, applicable scale artifact with finite SE and
 * sufficient evidence; everything else is an honest band — and a band can
 * never be formatted as a grade. The old cut-score registry (any table with
 * a non-empty "validation" string) is gone.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import * as scoring from "../index.js";
import { resolveGradePrecision, type GradePrecisionInput } from "../grade-precision.js";
import { computeScaleArtifactDigest, validateScaleArtifact, type ValidatedScaleArtifact } from "../scale-artifact.js";

const sha256Hex = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const NOW = new Date("2026-09-25T12:00:00Z");

function testOnlyArtifact(): ValidatedScaleArtifact {
  const file = fileURLToPath(new URL("./fixtures/math-grade-equivalent.test-only.json", import.meta.url));
  const r = validateScaleArtifact(JSON.parse(readFileSync(file, "utf8")), { now: NOW, production: false, sha256Hex });
  if (!r.ok) throw new Error(r.errors.join(", "));
  return r.artifact;
}

/** Grade on the fixture's authored ladder → θ. */
const ladder = (grade: number) => (grade - 4) * 0.55;

/** A math measurement the test-only artifact fully covers (point-eligible). */
function calibrated(over: Partial<GradePrecisionInput> = {}): GradePrecisionInput {
  return {
    subjectKey: "math",
    theta: ladder(5.5),
    independentItemCount: 8,
    enrolledBand: "7",
    standardError: 0.2,
    distinctSkills: 3,
    floorBound: false,
    ceilingBound: false,
    converged: true,
    kernelVersion: "aivo-irt-kernel/1.0.0",
    estimatorVersion: "elo-sgd-3pl/1.0.0",
    artifact: testOnlyArtifact(),
    context: {
      bankId: "fixture-bank",
      bankVersion: "v0.0.0-test",
      bankContentHash: `sha256:${"ab".repeat(32)}`,
      contentLanguage: "en",
      now: NOW,
    },
    ...over,
  };
}

describe("resolveGradePrecision — no artifact (every production subject today)", () => {
  it("withholds an exact grade and reports the policy band (1.0 reason kept)", () => {
    const r = resolveGradePrecision({ subjectKey: "reading", theta: -0.4, independentItemCount: 24, enrolledBand: "6" });
    expect(r.calibration).toBe("band");
    expect(r.exactGrade).toBeNull();
    expect(r.exactValue).toBeNull();
    expect(r.reason).toBe("no_validated_cut_scores");
    // Band, not a number: label must contain a range, never a lone grade.
    expect(r.bandLabel).toMatch(/-/);
    expect(r.method).toBe("grade-precision/2.0.0");
    expect(r.cutScoreVersion).toBeNull();
    expect(r.claim).toMatchObject({ kind: "policy_band", reason: "no_artifact", bandLabel: r.bandLabel });
  });

  it("band range widens ±1 around the delivery center, clamped to the enrolled band (unchanged)", () => {
    const r = resolveGradePrecision({ subjectKey: "reading", theta: -0.5, independentItemCount: 4, enrolledBand: "6" });
    expect(r.calibration).toBe("band");
    expect(r.bandMin).toBe("3");
    expect(r.bandMax).toBe("5");
    // The design's flagship label: "Grades 3–5 reading access".
    expect(r.bandLabel).toBe("3-5");
  });

  it("null theta yields NO band — never one centred on the enrolled grade", () => {
    const r = resolveGradePrecision({ subjectKey: "writing", theta: null, independentItemCount: 0, enrolledBand: "7" });
    expect(r).toMatchObject({
      calibration: "band",
      exactGrade: null,
      bandMin: null,
      bandMax: null,
      bandLabel: null,
      reason: "no_theta",
    });
    expect(r.claim).toMatchObject({ kind: "unmeasured", reason: "no_evidence" });
    // Below the item floor is still no θ, still no band.
    const few = resolveGradePrecision({ subjectKey: "writing", theta: undefined, independentItemCount: 2, enrolledBand: "7" });
    expect(few).toMatchObject({ bandLabel: null, reason: "no_theta" });
    expect(few.claim).toMatchObject({ kind: "unmeasured", reason: "insufficient_evidence" });
  });

  it("the cut-score registry is gone — nothing can register a table", () => {
    expect("registerExactGradeCutScores" in scoring).toBe(false);
    expect("clearExactGradeCutScoresForTest" in scoring).toBe(false);
    expect("exactGradeCutScoresFor" in scoring).toBe(false);
  });
});

describe("resolveGradePrecision — with a validated artifact (test-only fixture)", () => {
  it("a 5.5 point travels as exactValue; 1.0 fields show its interval band, never a fake grade", () => {
    const r = resolveGradePrecision(calibrated());
    expect(r.claim).toMatchObject({ kind: "point", value: 5.5, lower: 5, upper: 6 });
    expect(r).toMatchObject({
      calibration: "band",
      exactGrade: null,
      exactValue: 5.5,
      resolution: 0.5,
      bandLabel: "5-6",
      reason: "point_not_whole_grade",
      cutScoreVersion: "math-grade-equivalent-test-only@0.1.0-test",
    });
  });

  it("a whole-grade point prints as the exact grade — NOT clamped to enrollment", () => {
    const r = resolveGradePrecision(calibrated({ theta: ladder(9) }));
    expect(r).toMatchObject({ calibration: "point", exactGrade: "9", exactValue: 9, bandMin: "9", bandMax: "9", bandLabel: "9" });
    expect(r.reason).toBe("validated_scale_artifact");
  });

  it("an omitted standard error blocks the point (it used to pass the gate)", () => {
    const r = resolveGradePrecision(calibrated({ theta: ladder(9), standardError: undefined }));
    expect(r.calibration).toBe("band");
    expect(r.reason).toBe("no_standard_error");
  });

  it("unknown estimate facts fail closed: a caller that cannot vouch for convergence gets a band", () => {
    const r = resolveGradePrecision(calibrated({ theta: ladder(9), converged: undefined }));
    expect(r).toMatchObject({ calibration: "band", exactGrade: null, reason: "not_converged" });
  });

  it("an SE wider than the artifact allows is a band (1.0 reason kept), widened to whole 1.0 grades", () => {
    const r = resolveGradePrecision(calibrated({ standardError: 0.31 }));
    expect(r.claim).toMatchObject({ kind: "range", lower: 4.5, upper: 6.5, bandLabel: "4.5-6.5" });
    expect(r).toMatchObject({ calibration: "band", reason: "standard_error_too_wide", bandMin: "4", bandMax: "7", bandLabel: "4-7" });
  });

  it("too few items for the artifact is a band (1.0 reason kept)", () => {
    const r = resolveGradePrecision(calibrated({ theta: ladder(9), independentItemCount: 5 }));
    expect(r).toMatchObject({ calibration: "band", reason: "insufficient_evidence" });
  });
});

describe("resolveGradePrecision — 1.0 fields stay in the 1.0 vocabulary", () => {
  /** What 1.0 readers (and the family-golden-journey e2e) accept. */
  const V1_LABEL = /^(K|\d+)(-\d+)?$/;

  it("artifact-scale ranges become whole K–12 grades: K for 0, outward for halves, the scale end for an open side", () => {
    const cases: Array<[Partial<GradePrecisionInput>, string, string]> = [
      // [input, claim label (reporting scale, unchanged), 1.0 label]
      [{ theta: -1.9, floorBound: true, enrolledBand: "5" }, "≤1", "K-1"],
      [{ theta: 3.0, standardError: 0.32, enrolledBand: "5" }, "8.5-10.5", "8-11"],
      [{ theta: 100, ceilingBound: true, enrolledBand: "5" }, "≥12", "12"],
    ];
    for (const [over, claimLabel, v1Label] of cases) {
      const r = resolveGradePrecision(calibrated(over));
      expect(r.claim.kind).toBe("range");
      expect(r.claim.bandLabel).toBe(claimLabel);
      expect(r.bandLabel).toBe(v1Label);
      expect(r.bandLabel).toMatch(V1_LABEL);
      expect(r.bandLabel).toBe(r.bandMin === r.bandMax ? r.bandMin : `${r.bandMin}-${r.bandMax}`);
    }
  });

  it("a range with no grade meaning (scale scores) falls back to the 1.0 policy band, never a scale-score label", () => {
    const raw = JSON.parse(
      readFileSync(fileURLToPath(new URL("./fixtures/math-grade-equivalent.test-only.json", import.meta.url)), "utf8"),
    ) as Record<string, unknown>;
    const scaleScore = { ...raw, unit: "scale_score" };
    const v = validateScaleArtifact(
      { ...scaleScore, digest: computeScaleArtifactDigest(scaleScore, sha256Hex) },
      { now: NOW, production: false, sha256Hex },
    );
    if (!v.ok) throw new Error(v.errors.join(", "));
    const r = resolveGradePrecision(calibrated({ artifact: v.artifact, standardError: 0.31 }));
    expect(r.claim).toMatchObject({ kind: "range", unit: "scale_score" });
    expect(r).toMatchObject({ calibration: "band", bandLabel: "6-7", bandMin: "6", bandMax: "7", reason: "standard_error_too_wide" });
  });

  it("the policy band keeps the WS5 1.0 label writers already wrote; the uncapped claim travels in `claim`", () => {
    const r = resolveGradePrecision({ subjectKey: "math", theta: 100, independentItemCount: 8, enrolledBand: "7" });
    expect(r).toMatchObject({ calibration: "band", bandLabel: "6-7", bandMin: "6", bandMax: "7", reason: "no_validated_cut_scores" });
    expect(r.claim).toMatchObject({ kind: "policy_band", bandLabel: "≥6", reason: "no_artifact" });
  });
});
