import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  caregiverPlacementSummaryFixture,
  communicationProfileFixture,
  discoveryBundleCoverageFixture,
  familyLearningProfileViewV2Fixture,
  measurementClaimFixture,
  roleScopedPlacementSummaryFixture,
  selProfileFixture,
  subjectMeasurementFixture,
} from "./four-area-fixtures.js";
import { REFINED_CONTRACTS } from "./json-schema-refinements.js";

/**
 * The generated JSON Schema artifacts are what the Python twins (ai-svc,
 * brain-svc) validate against, so the four-area invariants must hold at
 * THIS layer too — not only in Zod. Every rule draft-07 can express is
 * exercised here against the checked-in artifact.
 */

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const schemasDir = join(__dirname, "..", "schemas");
const artifact = (name: string): Json => JSON.parse(readFileSync(join(schemasDir, `${name}.schema.json`), "utf8"));

/* -------- strict draft-07 subset validator (tuple items, contains, …) ------- */

const SUPPORTED = new Set([
  "$ref", "$id", "$schema", "$comment", "title", "description", "definitions", "default", "examples",
  "contractVersion", // AIVO artifact annotation, not a validation keyword
  "type", "enum", "const", "pattern", "minLength", "maxLength", "minimum", "maximum",
  "exclusiveMinimum", "exclusiveMaximum", "minItems", "maxItems", "items", "additionalItems", "contains",
  "uniqueItems", "properties", "required", "additionalProperties", "propertyNames",
  "allOf", "anyOf", "oneOf", "not", "if", "then", "else",
]);

const deepEqual = (a: Json, b: Json) => JSON.stringify(a) === JSON.stringify(b);
function typeOf(v: Json): string {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  if (typeof v === "number") return Number.isInteger(v) ? "integer" : "number";
  return typeof v;
}
function resolveRef(root: Json, ref: string): Json {
  if (!ref.startsWith("#/")) throw new Error(`non-local $ref ${ref}`);
  let cur: Json = root;
  for (const raw of ref.slice(2).split("/")) {
    const p = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    if (Array.isArray(cur)) cur = cur[Number(p)];
    else if (cur && typeof cur === "object" && p in cur) cur = (cur as Record<string, Json>)[p];
    else throw new Error(`unresolvable $ref ${ref}`);
    if (cur === undefined) throw new Error(`unresolvable $ref ${ref}`);
  }
  return cur;
}

function validate(root: Json, schema: Json, value: Json): boolean {
  if (schema === true) return true;
  if (schema === false) return false;
  if (typeof schema !== "object" || schema === null || Array.isArray(schema)) throw new Error("schema must be an object");
  const s = schema as Record<string, Json>;
  for (const k of Object.keys(s)) if (!SUPPORTED.has(k)) throw new Error(`unsupported keyword "${k}" — fail closed`);
  if (typeof s.$ref === "string") return validate(root, resolveRef(root, s.$ref), value);

  if (s.type !== undefined) {
    const types = Array.isArray(s.type) ? (s.type as string[]) : [s.type as string];
    const t = typeOf(value);
    if (!types.some((x) => x === t || (x === "number" && t === "integer"))) return false;
  }
  if (Array.isArray(s.enum) && !s.enum.some((e) => deepEqual(e, value))) return false;
  if ("const" in s && !deepEqual(s.const, value)) return false;
  if (typeof value === "string") {
    if (typeof s.pattern === "string" && !new RegExp(s.pattern, "u").test(value)) return false;
    const len = [...value].length;
    if (typeof s.minLength === "number" && len < s.minLength) return false;
    if (typeof s.maxLength === "number" && len > s.maxLength) return false;
  }
  if (typeof value === "number") {
    if (typeof s.minimum === "number" && value < s.minimum) return false;
    if (typeof s.maximum === "number" && value > s.maximum) return false;
    if (typeof s.exclusiveMinimum === "number" && value <= s.exclusiveMinimum) return false;
    if (typeof s.exclusiveMaximum === "number" && value >= s.exclusiveMaximum) return false;
  }
  if (Array.isArray(value)) {
    if (typeof s.minItems === "number" && value.length < s.minItems) return false;
    if (typeof s.maxItems === "number" && value.length > s.maxItems) return false;
    if (s.uniqueItems === true && new Set(value.map((v) => JSON.stringify(v))).size !== value.length) return false;
    if (Array.isArray(s.items)) {
      const tuple = s.items;
      for (const [i, item] of value.entries()) {
        const sub = i < tuple.length ? tuple[i] : s.additionalItems;
        if (sub !== undefined && !validate(root, sub, item)) return false;
      }
    } else if (s.items !== undefined) {
      for (const item of value) if (!validate(root, s.items, item)) return false;
    }
    if (s.contains !== undefined && !value.some((item) => validate(root, s.contains, item))) return false;
  }
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    const obj = value as Record<string, Json>;
    const props = (s.properties ?? {}) as Record<string, Json>;
    for (const [k, sub] of Object.entries(props)) if (k in obj && !validate(root, sub, obj[k])) return false;
    if (Array.isArray(s.required)) for (const r of s.required as string[]) if (!(r in obj)) return false;
    if (s.propertyNames !== undefined) for (const k of Object.keys(obj)) if (!validate(root, s.propertyNames, k)) return false;
    if (s.additionalProperties !== undefined) {
      for (const k of Object.keys(obj)) {
        if (k in props) continue;
        if (s.additionalProperties === false) return false;
        if (s.additionalProperties !== true && !validate(root, s.additionalProperties, obj[k])) return false;
      }
    }
  }
  if (Array.isArray(s.allOf)) for (const sub of s.allOf) if (!validate(root, sub, value)) return false;
  if (Array.isArray(s.anyOf) && !s.anyOf.some((sub) => validate(root, sub, value))) return false;
  if (Array.isArray(s.oneOf) && s.oneOf.filter((sub) => validate(root, sub, value)).length !== 1) return false;
  if (s.not !== undefined && validate(root, s.not, value)) return false;
  if (s.if !== undefined) {
    const branch = validate(root, s.if, value) ? s.then : s.else;
    if (branch !== undefined && !validate(root, branch, value)) return false;
  }
  return true;
}

const accepts = (name: string, value: unknown) => {
  const schema = artifact(name);
  return validate(schema, schema, value as Json);
};
const mutated = <T>(base: T, mutate: (v: Loose) => void): Loose => {
  const v = clone(base) as Loose;
  mutate(v);
  return v;
};

/* ---------------------------------- tests --------------------------------- */

const FOUR_AREA_CONTRACTS = [
  "DiscoveryBundleCoverage",
  "MeasurementClaim",
  "SubjectMeasurement",
  "CommunicationProfile",
  "SelProfile",
  "FamilyLearningProfileView",
  "RoleScopedPlacementSummary",
  "SubjectInstructionalContext",
];

describe("four-area artifacts carry their cross-field refinements", () => {
  it("every V1.6 contract is refined at the JSON layer", () => {
    for (const name of FOUR_AREA_CONTRACTS) expect(REFINED_CONTRACTS).toContain(name);
  });

  it("the fixtures validate against the checked-in artifacts", () => {
    expect(accepts("DiscoveryBundleCoverage", discoveryBundleCoverageFixture)).toBe(true);
    expect(accepts("MeasurementClaim", measurementClaimFixture)).toBe(true);
    expect(accepts("SubjectMeasurement", subjectMeasurementFixture)).toBe(true);
    expect(accepts("CommunicationProfile", communicationProfileFixture)).toBe(true);
    expect(accepts("SelProfile", selProfileFixture)).toBe(true);
    expect(accepts("FamilyLearningProfileView", familyLearningProfileViewV2Fixture)).toBe(true);
    expect(accepts("RoleScopedPlacementSummary", roleScopedPlacementSummaryFixture)).toBe(true);
    expect(accepts("RoleScopedPlacementSummary", caregiverPlacementSummaryFixture)).toBe(true);
  });
});

describe("DiscoveryBundleCoverage.schema.json", () => {
  const rejects = (mutate: (v: Loose) => void) => !accepts("DiscoveryBundleCoverage", mutated(discoveryBundleCoverageFixture, mutate));
  const science = { key: "science", state: "sufficient", reason: "stopped_precise", itemsIndependent: 4, itemsNeeded: 4 };

  it("rejects five areas, three areas, a science area and a wrong order", () => {
    expect(rejects((v) => v.areas.push(science))).toBe(true);
    expect(rejects((v) => v.areas.pop())).toBe(true);
    expect(rejects((v) => (v.areas[3] = science))).toBe(true);
    expect(rejects((v) => v.areas.reverse())).toBe(true);
  });

  it("ELA carries exactly [reading, writing]; other areas carry none", () => {
    expect(rejects((v) => delete v.areas[1].subdomains)).toBe(true);
    expect(rejects((v) => v.areas[1].subdomains.reverse())).toBe(true);
    expect(rejects((v) => (v.areas[2].subdomains = clone(v.areas[1].subdomains)))).toBe(true);
  });

  it("complete ⇒ not resumable; legacy ⇒ only provisional / not_started", () => {
    expect(rejects((v) => (v.status = "complete"))).toBe(true);
    expect(rejects((v) => (v.basis = "legacy_inferred"))).toBe(true);
    expect(
      rejects((v) => {
        v.basis = "legacy_inferred";
        for (const a of v.areas) a.state = "not_started";
        for (const s of v.areas[1].subdomains) s.state = "provisional";
      }),
    ).toBe(false);
  });
});

describe("MeasurementClaim.schema.json", () => {
  const point = {
    kind: "point",
    value: 5.5,
    lower: 5,
    upper: 6,
    resolution: 0.5,
    unit: "grade_equivalent",
    bandLabel: null,
    storedPolicyLevel: null,
    reason: "calibrated",
    artifact: { artifactId: "a1", key: "k", version: "1", digest: `sha256:${"d".repeat(64)}`, scope: "test_only" },
  };
  const claim = (base: object, mutate: (v: Loose) => void = () => {}) => accepts("MeasurementClaim", mutated(base, mutate));

  it("a point needs finite bounds, a unit and an approved-or-test-only artifact", () => {
    expect(claim(point)).toBe(true);
    expect(claim(point, (v) => (v.artifact = null))).toBe(false);
    expect(claim(point, (v) => (v.artifact.scope = "production"))).toBe(false);
    expect(claim(point, (v) => ((v.artifact.scope = "production"), (v.artifact.approvedAt = "2026-09-01T00:00:00Z")))).toBe(true);
    expect(claim(point, (v) => (v.upper = null))).toBe(false);
    expect(claim(point, (v) => (v.unit = null))).toBe(false);
  });

  it("a range carries ordered bounds, a unit and its label (never rendered as \"Not yet measured\")", () => {
    const range = { ...point, kind: "range", value: null, lower: 4.5, upper: 5.5, bandLabel: "4.5–5.5", reason: "se_too_wide" };
    expect(claim(range)).toBe(true);
    expect(claim(range, (v) => (v.bandLabel = null))).toBe(false);
    expect(claim(range, (v) => (v.unit = null))).toBe(false);
    expect(claim(range, (v) => (v.lower = null))).toBe(false);
  });

  it("policy bands carry a label and no numbers; storedPolicyLevel only on legacy", () => {
    expect(claim(measurementClaimFixture, (v) => (v.value = 5))).toBe(false);
    expect(claim(measurementClaimFixture, (v) => ((v.lower = 4), (v.upper = 6)))).toBe(false);
    expect(claim(measurementClaimFixture, (v) => (v.bandLabel = null))).toBe(false);
    expect(claim(measurementClaimFixture, (v) => (v.storedPolicyLevel = "5"))).toBe(false);
    expect(claim(measurementClaimFixture, (v) => ((v.kind = "legacy_uncalibrated"), (v.storedPolicyLevel = "5")))).toBe(true);
  });
});

describe("SubjectMeasurement.schema.json", () => {
  const rejects = (mutate: (v: Loose) => void) => !accepts("SubjectMeasurement", mutated(subjectMeasurementFixture, mutate));
  it("θ only for an estimated basis; ELA per subdomain; nested claim rules", () => {
    expect(rejects((v) => (v.basis = "insufficient"))).toBe(true);
    expect(rejects((v) => ((v.subjectKey = "reading"), (v.area = "ela")))).toBe(true);
    expect(rejects((v) => (v.claim.value = 5))).toBe(true);
    expect(rejects((v) => (v.area = "sel"))).toBe(true);
  });
});

describe("SelProfile / CommunicationProfile artifacts — no academic keys", () => {
  it("rejects a top-level score, a bySkill score and a nested percentile on SEL", () => {
    expect(accepts("SelProfile", mutated(selProfileFixture, (v) => (v.score = 72)))).toBe(false);
    expect(accepts("SelProfile", mutated(selProfileFixture, (v) => (v.learnerTaskEvidence.bySkill.score = 3)))).toBe(false);
    expect(
      accepts("SelProfile", mutated(selProfileFixture, (v) => (v.learnerTaskEvidence.bySkill.currentSupportedLevel = 3))),
    ).toBe(false);
    expect(accepts("SelProfile", mutated(selProfileFixture, (v) => (v.skills[0].percentile = 40)))).toBe(false);
    expect(accepts("SelProfile", mutated(selProfileFixture, (v) => (v.skills[0].description = "7")))).toBe(false);
  });

  it("rejects academic keys and an ungoverned grade equivalent on Speech", () => {
    expect(accepts("CommunicationProfile", mutated(communicationProfileFixture, (v) => (v.gradeLevel = "3")))).toBe(false);
    expect(accepts("CommunicationProfile", mutated(communicationProfileFixture, (v) => (v.dimensions[0].theta = 1)))).toBe(false);
    const ge = { value: "3.2", measureId: communicationProfileFixture.measure.id };
    expect(accepts("CommunicationProfile", mutated(communicationProfileFixture, (v) => (v.gradeEquivalent = ge)))).toBe(false);
    expect(
      accepts(
        "CommunicationProfile",
        mutated(communicationProfileFixture, (v) => ((v.gradeEquivalent = ge), (v.measure.yieldsGradeEquivalent = true))),
      ),
    ).toBe(true);
  });
});

describe("FamilyLearningProfileView.schema.json — nested rules hold on the wire", () => {
  const rejects = (mutate: (v: Loose) => void) =>
    !accepts("FamilyLearningProfileView", mutated(familyLearningProfileViewV2Fixture, mutate));

  it("placements: 1.0 point flag, staleness, blueprint scope, subdomain, claim kind", () => {
    expect(rejects((v) => (v.academicPlacements[0].calibration = "point"))).toBe(true);
    expect(rejects((v) => (v.academicPlacements[0].exactGradeEquivalent = "5"))).toBe(true);
    expect(rejects((v) => (v.academicPlacements[0].evidence.stale = true))).toBe(true);
    expect(rejects((v) => (v.academicPlacements[0].baselineScope = "out_of_blueprint"))).toBe(true);
    expect(rejects((v) => delete v.academicPlacements[1].subdomain)).toBe(true);
    expect(rejects((v) => (v.academicPlacements[1].subjectKey = "ela"))).toBe(false); // umbrella key = reading
    expect(rejects((v) => delete v.academicPlacements[0].baselineArea)).toBe(true);
    expect(rejects((v) => (v.academicPlacements[0].precision.value = 5))).toBe(true);
    expect(rejects((v) => (v.academicPlacements[0].theta = 0.3))).toBe(true);
  });

  it("discovery and the Speech/SEL sections", () => {
    expect(rejects((v) => v.discovery.areas.pop())).toBe(true);
    expect(rejects((v) => (v.discovery.resumable = true))).toBe(true);
    expect(rejects((v) => (v.selProfile.learnerTaskEvidence.bySkill.score = 1))).toBe(true);
    expect(rejects((v) => (v.communicationProfile.score = 1))).toBe(true);
    expect(rejects((v) => ((v.selProfile = null), (v.communicationProfile = null)))).toBe(false);
  });

  it("the 1.0 evidenceSufficiency key is always present (array or null)", () => {
    expect(rejects((v) => delete v.evidenceSufficiency)).toBe(true);
    expect(rejects((v) => (v.evidenceSufficiency = "insufficient"))).toBe(true);
    expect(rejects((v) => (v.evidenceSufficiency = null))).toBe(false);
  });

  it("a range placement without its label is rejected on the wire", () => {
    const toRange = (bandLabel: string | null) => (v: Loose) => {
      const p = v.academicPlacements[0];
      p.precision = { ...p.precision, kind: "range", lower: 4.5, upper: 5.5, unit: "grade_equivalent", bandLabel };
    };
    expect(rejects(toRange("4.5–5.5"))).toBe(false);
    expect(rejects(toRange(null))).toBe(true);
  });
});

describe("RoleScopedPlacementSummary.schema.json", () => {
  const teacherRejects = (mutate: (v: Loose) => void) =>
    !accepts("RoleScopedPlacementSummary", mutated(roleScopedPlacementSummaryFixture, mutate));
  const caregiverRejects = (mutate: (v: Loose) => void) =>
    !accepts("RoleScopedPlacementSummary", mutated(caregiverPlacementSummaryFixture, mutate));

  it("rejects a caregiver summary with a class target / instructional start or without academic_levels", () => {
    expect(caregiverRejects((v) => (v.areas[0].classTarget = "7"))).toBe(true);
    expect(caregiverRejects((v) => (v.areas[1].instructionalStart = "4"))).toBe(true);
    expect(caregiverRejects((v) => (v.omitted = v.omitted.filter((g: string) => g !== "academic_levels")))).toBe(true);
  });

  it("rejects five areas and Speech/SEL levels", () => {
    expect(teacherRejects((v) => v.areas.push(clone(v.areas[3])))).toBe(true);
    expect(teacherRejects((v) => (v.areas[2].classTarget = "7"))).toBe(true);
  });

  it("every role always lists the v1 always-withheld groups", () => {
    const always = ["independent_vs_supported", "guardian_notes", "evidence_provenance"];
    expect(teacherRejects((v) => (v.omitted = []))).toBe(true);
    for (const group of always) {
      expect(teacherRejects((v) => (v.omitted = v.omitted.filter((g: string) => g !== group))), group).toBe(true);
      expect(caregiverRejects((v) => (v.omitted = v.omitted.filter((g: string) => g !== group))), group).toBe(true);
    }
  });

  it("omitted groups are unique and withheld; the role is the proven audience", () => {
    expect(teacherRejects((v) => v.omitted.push("guardian_notes"))).toBe(true);
    expect(teacherRejects((v) => v.omitted.push("academic_levels"))).toBe(true);
    expect(teacherRejects((v) => v.omitted.push("communication_dimensions"))).toBe(true);
    expect(teacherRejects((v) => (v.authorization.audience = "caregiver"))).toBe(true);
  });
});

describe("SubjectInstructionalContext.schema.json — the golden corpus", () => {
  const golden = JSON.parse(
    readFileSync(join(schemasDir, "golden", "instructional-context.cases.json"), "utf8"),
  ) as {
    cases: Array<{ id: string; context: unknown }>;
    rejectCases: Array<{ id: string; rule: string; jsonSchemaRejects: boolean; context: unknown }>;
  };

  for (const c of golden.cases) {
    it(`accepts ${c.id}`, () => {
      expect(accepts("SubjectInstructionalContext", c.context)).toBe(true);
    });
  }
  for (const r of golden.rejectCases) {
    it(`${r.jsonSchemaRejects ? "rejects" : "cannot express (Zod/Python only)"} ${r.id}`, () => {
      expect(accepts("SubjectInstructionalContext", r.context)).toBe(!r.jsonSchemaRejects);
    });
  }
});
