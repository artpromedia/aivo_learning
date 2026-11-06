import { join } from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import { measurementClaimFixture, subjectMeasurementFixture } from "./four-area-fixtures.js";
import { measurementClaimSchema, subjectMeasurementSchema } from "./schema.js";
import {
  EVIDENCE_SUFFICIENCY_LEVELS,
  MEASUREMENT_CLAIM_KINDS,
  OPERATIONAL_GRADE_BANDS,
  SUPPORT_PROMPT_TYPES,
  type CalibrationArtifactRef,
  type MeasurementClaim,
  type SubjectMeasurement,
} from "./subject-measurement.js";

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

const testOnlyArtifact: CalibrationArtifactRef = {
  artifactId: "msa_math_ge_test_only_01",
  key: "math-grade-equivalent",
  version: "0.1.0",
  digest: `sha256:${"b".repeat(64)}`,
  scope: "test_only",
};

/** A calibrated point claim (test-only artifact, halves allowed). */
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
  artifact: testOnlyArtifact,
};

const claimAccepted = (patch: Partial<MeasurementClaim>, base: MeasurementClaim = pointClaim) =>
  measurementClaimSchema.safeParse({ ...clone(base), ...patch }).success;

describe("vocabulary", () => {
  it("uses the `not_assessed` spelling shared with the pedagogy synthesis", () => {
    expect(EVIDENCE_SUFFICIENCY_LEVELS).toEqual(["sufficient", "provisional", "insufficient", "not_assessed"]);
    expect(EVIDENCE_SUFFICIENCY_LEVELS as readonly string[]).not.toContain("unmeasured");
  });

  it("claim kinds include legacy_uncalibrated and unmeasured", () => {
    expect(MEASUREMENT_CLAIM_KINDS).toEqual(["point", "range", "policy_band", "legacy_uncalibrated", "unmeasured"]);
  });

  it("operational bands are whole grades only — never 5.5", () => {
    expect(OPERATIONAL_GRADE_BANDS).toHaveLength(13);
    expect(OPERATIONAL_GRADE_BANDS as readonly string[]).not.toContain("5.5");
    expect(OPERATIONAL_GRADE_BANDS[0]).toBe("K");
  });
});

describe("MeasurementClaim — precision is honest", () => {
  it("accepts the policy-band fixture and a test-only point", () => {
    expect(measurementClaimSchema.safeParse(measurementClaimFixture).success).toBe(true);
    expect(measurementClaimSchema.safeParse(pointClaim).success).toBe(true);
  });

  it("a point requires a calibration artifact", () => {
    expect(claimAccepted({ artifact: null, resolution: null, value: 5 })).toBe(false);
  });

  it("a production artifact backs a point only once approved", () => {
    const production = { ...testOnlyArtifact, scope: "production" as const };
    expect(claimAccepted({ artifact: production })).toBe(false);
    expect(claimAccepted({ artifact: { ...production, approvedAt: "2026-09-01T00:00:00Z" } })).toBe(true);
  });

  it("a point carries finite, ordered bounds", () => {
    expect(claimAccepted({ lower: null })).toBe(false);
    expect(claimAccepted({ upper: null })).toBe(false);
    expect(claimAccepted({ lower: 5.6 })).toBe(false);
    expect(claimAccepted({ upper: 5.4 })).toBe(false);
    expect(claimAccepted({ upper: Number.POSITIVE_INFINITY })).toBe(false);
    expect(claimAccepted({ value: Number.NaN })).toBe(false);
  });

  it("fractional values only through an artifact whose resolution divides them", () => {
    expect(claimAccepted({ resolution: null })).toBe(false); // 5.5 with no resolution
    expect(claimAccepted({ resolution: 1 })).toBe(false); // 5.5 is not a whole step
    expect(claimAccepted({ value: 5.25, lower: 5, upper: 6 })).toBe(false); // 0.5 does not divide 5.25
    expect(claimAccepted({ value: 5, resolution: null })).toBe(true); // whole value, no resolution
    expect(claimAccepted({ value: 5.3, lower: 5, upper: 6, resolution: 0.1 })).toBe(true); // float-tolerant
  });

  it("value is only for point claims; policy bands, legacy and unmeasured carry no numbers", () => {
    expect(claimAccepted({ value: 5 }, measurementClaimFixture)).toBe(false);
    expect(claimAccepted({ lower: 4, upper: 6 }, measurementClaimFixture)).toBe(false);
    expect(claimAccepted({ unit: "grade_equivalent" }, measurementClaimFixture)).toBe(false);
  });

  it("a policy band carries its label; unmeasured carries none", () => {
    expect(claimAccepted({ bandLabel: null }, measurementClaimFixture)).toBe(false);
    const unmeasured: MeasurementClaim = { ...measurementClaimFixture, kind: "unmeasured", bandLabel: null, reason: "no_evidence" };
    expect(measurementClaimSchema.safeParse(unmeasured).success).toBe(true);
    expect(claimAccepted({ bandLabel: "4-6" }, unmeasured)).toBe(false);
  });

  it("a range carries ordered lower/upper and a unit, never a value", () => {
    const range: MeasurementClaim = { ...pointClaim, kind: "range", value: null, lower: 4.5, upper: 6.5, reason: "se_too_wide" };
    expect(measurementClaimSchema.safeParse(range).success).toBe(true);
    expect(claimAccepted({ lower: 7 }, range)).toBe(false);
    expect(claimAccepted({ unit: null }, range)).toBe(false);
    expect(claimAccepted({ value: 5.5 }, range)).toBe(false);
  });

  it("a range carries its label — the point rule degrades to it, so a labelless range would read as unmeasured", () => {
    const range: MeasurementClaim = { ...pointClaim, kind: "range", value: null, lower: 4.5, upper: 6.5, reason: "se_too_wide" };
    expect(claimAccepted({ bandLabel: "4.5–6.5" }, range)).toBe(true);
    expect(claimAccepted({ bandLabel: null }, range)).toBe(false);
    expect(claimAccepted({ bandLabel: null, artifact: null, resolution: null }, range)).toBe(false);
  });

  it("storedPolicyLevel exactly for legacy_uncalibrated; legacy carries no artifact", () => {
    const legacy: MeasurementClaim = {
      ...measurementClaimFixture,
      kind: "legacy_uncalibrated",
      bandLabel: null,
      storedPolicyLevel: "6",
      reason: "legacy_revision",
    };
    expect(measurementClaimSchema.safeParse(legacy).success).toBe(true);
    expect(claimAccepted({ storedPolicyLevel: null }, legacy)).toBe(false);
    expect(claimAccepted({ artifact: testOnlyArtifact }, legacy)).toBe(false);
    expect(claimAccepted({ storedPolicyLevel: "5" }, measurementClaimFixture)).toBe(false);
  });

  it("a resolution comes from an artifact; digests are marked sha256", () => {
    expect(claimAccepted({ resolution: 0.5 }, measurementClaimFixture)).toBe(false);
    expect(claimAccepted({ artifact: { ...testOnlyArtifact, digest: "b".repeat(64) } })).toBe(false);
  });
});

const measurement = (patch: Partial<SubjectMeasurement>) =>
  subjectMeasurementSchema.safeParse({ ...clone(subjectMeasurementFixture), ...patch }).success;

describe("SubjectMeasurement", () => {
  it("accepts the fixture", () => {
    expect(subjectMeasurementSchema.safeParse(subjectMeasurementFixture).success).toBe(true);
  });

  it("area/subdomain follow the subject key; ELA is per subdomain", () => {
    expect(measurement({ subjectKey: "reading", area: "ela", subdomain: "reading" })).toBe(true);
    expect(measurement({ subjectKey: "writing", area: "ela", subdomain: "writing" })).toBe(true);
    expect(measurement({ subjectKey: "reading", area: "ela" })).toBe(false);
    expect(measurement({ subjectKey: "reading", area: "ela", subdomain: "writing" })).toBe(false);
    expect(measurement({ subjectKey: "reading", area: "math" })).toBe(false);
    expect(measurement({ subjectKey: "math", area: "math", subdomain: "reading" })).toBe(false);
    // An umbrella key never carries its own measurement: evidence is per subdomain.
    expect(measurement({ subjectKey: "ela", area: "ela" })).toBe(false);
  });

  it("an academic `social` measurement is never an SEL (or any Discovery) area", () => {
    expect(measurement({ subjectKey: "social", area: null })).toBe(true);
    expect(measurement({ subjectKey: "social", area: "sel" as never })).toBe(false);
    expect(measurement({ subjectKey: "science", area: null })).toBe(true);
    expect(measurement({ subjectKey: "science", area: "math" })).toBe(false);
  });

  it("below the minimum: basis insufficient and θ/SE null", () => {
    const insufficient = {
      basis: "insufficient" as const,
      theta: null,
      standardError: null,
      sufficiency: { level: "insufficient" as const, reasons: ["below_min_items"], version: "evidence-sufficiency/1" },
    };
    expect(measurement(insufficient)).toBe(true);
    expect(measurement({ ...insufficient, theta: 0.3 })).toBe(false);
    expect(measurement({ ...insufficient, standardError: 0.9 })).toBe(false);
    expect(measurement({ theta: null })).toBe(false); // estimated basis carries θ
  });

  it("a point claim needs an estimated θ with SE and sufficient evidence", () => {
    const withPoint = { claim: pointClaim };
    expect(measurement(withPoint)).toBe(false); // fixture sufficiency is provisional
    const sufficient = { level: "sufficient" as const, reasons: [], version: "evidence-sufficiency/1" };
    expect(measurement({ ...withPoint, sufficiency: sufficient })).toBe(true);
    expect(measurement({ ...withPoint, sufficiency: sufficient, standardError: null })).toBe(false);
  });

  it("supported success never exceeds the attempts and uses known prompt types", () => {
    const ev = subjectMeasurementFixture.supportedEvidence;
    expect(measurement({ supportedEvidence: { ...ev, helped: 3 } })).toBe(false);
    expect(measurement({ supportedEvidence: { ...ev, promptTypes: ["answer_given" as never] } })).toBe(false);
  });

  // K-T4: the record names the language its items were served in.
  it("lineage carries the language the subject was measured in; records without it still parse", () => {
    const lineage = subjectMeasurementFixture.lineage;
    expect(measurement({ lineage: { ...lineage, measuredInLanguage: "es" } })).toBe(true);
    expect(measurement({ lineage: { ...lineage, measuredInLanguage: "en" } })).toBe(true);
    expect("measuredInLanguage" in lineage).toBe(false);
    expect(measurement({ lineage })).toBe(true);
    expect(measurement({ lineage: { ...lineage, measuredInLanguage: "Spanish" } })).toBe(false);
    expect(measurement({ lineage: { ...lineage, measuredInLanguage: "" } })).toBe(false);
  });

  it("the operational band is a whole grade (5.5 is never operational)", () => {
    const op = subjectMeasurementFixture.operational;
    expect(measurement({ operational: { ...op, band: "5.5" as never } })).toBe(false);
    expect(measurement({ operational: { ...op, shadow: { policyVersion: "delivery-policy/2", band: "5.5" as never } } })).toBe(false);
  });

  it("rejects negative SE/information and unknown seed sources", () => {
    expect(measurement({ standardError: -0.1 })).toBe(false);
    expect(measurement({ information: -1 })).toBe(false);
    expect(measurement({ lineage: { ...subjectMeasurementFixture.lineage, seedSource: "guess" as never } })).toBe(false);
  });
});

/**
 * The string-literal members of a type alias exported from a TypeScript
 * source file, read through the compiler's type checker (so a union written
 * as `(typeof X)[number]` resolves too). Pins a producer's vocabulary
 * without a dependency edge from the frozen contracts onto the producer.
 */
function exportedStringUnion(file: string, typeName: string): string[] {
  const program = ts.createProgram([file], {
    strict: true,
    noEmit: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    skipLibCheck: true,
    types: [],
  });
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(file);
  const moduleSymbol = source && checker.getSymbolAtLocation(source);
  if (!moduleSymbol) throw new Error(`cannot load ${file}`);
  const symbol = checker.getExportsOfModule(moduleSymbol).find((s) => s.name === typeName);
  if (!symbol) throw new Error(`${typeName} is not exported from ${file}`);
  const type = checker.getDeclaredTypeOfSymbol(symbol);
  return (type.isUnion() ? type.types : [type]).map((member) => {
    if (!member.isStringLiteral()) throw new Error(`${typeName} is not a union of string literals`);
    return member.value;
  });
}

// The probe builds a full TypeScript program over @aivo/adaptive-baseline; on a
// loaded CI runner that takes several seconds, so the default 5s budget is too tight.
describe("SUPPORT_PROMPT_TYPES twin", { timeout: 60_000 }, () => {
  it("mirrors @aivo/adaptive-baseline SupportPromptType exactly (a new producer prompt type fails here, not in Zod)", () => {
    const producer = join(__dirname, "..", "..", "adaptive-baseline", "src", "index.ts");
    const members = exportedStringUnion(producer, "SupportPromptType");
    expect(members.length).toBeGreaterThan(0);
    expect([...members].sort()).toEqual([...SUPPORT_PROMPT_TYPES].sort());
  });
});
