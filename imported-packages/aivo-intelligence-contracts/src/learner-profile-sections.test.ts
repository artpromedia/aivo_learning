import { join } from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import {
  communicationProfileFixture,
  reportedCommunicationFixture,
  selProfileFixture,
} from "./four-area-fixtures.js";
import {
  ACADEMIC_SECTION_KEYS,
  COMMUNICATION_PROFILE_HAS_NO_ACADEMIC_KEYS,
  SEL_PROFILE_HAS_NO_ACADEMIC_KEYS,
  findAcademicKeyPaths,
} from "./learner-profile-sections.js";
import { communicationProfileSchema, reportedCommunicationSchema, selProfileSchema } from "./schema.js";

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * Type-check a snippet next to the real module with the TypeScript compiler
 * (vitest itself never type-checks), returning the diagnostics' messages.
 */
function typeErrors(snippet: string): string[] {
  const fileName = join(__dirname, "__academic_guard_probe__.ts");
  const options: ts.CompilerOptions = {
    strict: true,
    noEmit: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    skipLibCheck: true,
    types: [],
  };
  const host = ts.createCompilerHost(options);
  const getSourceFile = host.getSourceFile.bind(host);
  const fileExists = host.fileExists.bind(host);
  host.getSourceFile = (name, languageVersion, onError, shouldCreate) =>
    name === fileName
      ? ts.createSourceFile(name, snippet, languageVersion)
      : getSourceFile(name, languageVersion, onError, shouldCreate);
  host.fileExists = (name) => name === fileName || fileExists(name);
  const program = ts.createProgram([fileName], options, host);
  return ts
    .getPreEmitDiagnostics(program)
    .filter((d) => d.file?.fileName === fileName)
    .map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));
}

const probe = (typeExpression: string) =>
  typeErrors(`
import type { AssertNoAcademicKeys, CommunicationProfile, SelProfile } from "./learner-profile-sections.js";
type Probe = ${typeExpression};
export const guard: AssertNoAcademicKeys<Probe> = true;
`);

// Each probe builds a full TypeScript program; on a loaded CI runner one takes
// several seconds, so the default 5s per-test budget is too tight.
describe("AssertNoAcademicKeys — compile-time guard", { timeout: 60_000 }, () => {
  it("the shipped guards hold for CommunicationProfile and SelProfile", () => {
    expect(COMMUNICATION_PROFILE_HAS_NO_ACADEMIC_KEYS).toBe(true);
    expect(SEL_PROFILE_HAS_NO_ACADEMIC_KEYS).toBe(true);
    expect(probe("CommunicationProfile")).toEqual([]);
    expect(probe("SelProfile")).toEqual([]);
  });

  it("forbids theta and standardError alongside the other academic keys", () => {
    expect(ACADEMIC_SECTION_KEYS).toEqual(expect.arrayContaining(["theta", "standardError", "score", "percentile"]));
  });

  const violations: Array<[string, string]> = [
    ["top-level score on SEL", "SelProfile & { score: number }"],
    ["top-level gradeLevel on Speech", "CommunicationProfile & { gradeLevel: string }"],
    ["exactGradeEquivalent on Speech", "CommunicationProfile & { exactGradeEquivalent: string }"],
    ["bandLabel on SEL", "SelProfile & { bandLabel: string }"],
    ["targetGrade on SEL", "SelProfile & { targetGrade: string }"],
    ["percentile inside SEL skills[]", "SelProfile & { skills: Array<{ percentile: number }> }"],
    ["theta inside Speech dimensions[]", "CommunicationProfile & { dimensions: Array<{ theta: number }> }"],
    ["standardError nested in evidence", "CommunicationProfile & { evidence: { standardError: number } }"],
    ["any current*Level key (pattern)", "SelProfile & { currentWorkingLevel: string }"],
    ["currentIndependentLevel nested", "{ skills: Array<{ conflict: { currentIndependentLevel: string } }> }"],
  ];
  for (const [name, type] of violations) {
    it(`fails to compile: ${name}`, () => {
      const errors = probe(type);
      expect(errors.length, `${type} should not type-check`).toBeGreaterThan(0);
      expect(errors.join("\n")).toMatch(/not assignable to type 'never'/);
    });
  }
});

describe("findAcademicKeyPaths", () => {
  it("finds keys at any depth, in arrays and open maps", () => {
    expect(
      findAcademicKeyPaths({
        a: { score: 1 },
        list: [{ ok: 1 }, { percentile: 3 }],
        map: { theta: 0.2 },
        currentSupportedLevel: "4",
      }),
    ).toEqual(["$.a.score", "$.list[1].percentile", "$.map.theta", "$.currentSupportedLevel"]);
  });

  it("is empty for the fixtures and for non-objects", () => {
    expect(findAcademicKeyPaths(selProfileFixture)).toEqual([]);
    expect(findAcademicKeyPaths(communicationProfileFixture)).toEqual([]);
    expect(findAcademicKeyPaths(null)).toEqual([]);
    expect(findAcademicKeyPaths("score")).toEqual([]);
  });

  it("does not flag look-alikes (gradeEquivalent, scores, currently)", () => {
    expect(findAcademicKeyPaths({ gradeEquivalent: {}, scores: [], currently: "x", levels: 1 })).toEqual([]);
  });
});

const academicIssue = (result: ReturnType<typeof selProfileSchema.safeParse>) =>
  !result.success && result.error.issues.some((i) => i.message.startsWith("academic key not allowed"));

describe("SelProfile — never a score, grade or emotional age", () => {
  it("accepts the fixture", () => {
    expect(selProfileSchema.safeParse(selProfileFixture).success).toBe(true);
  });

  it("rejects an SEL profile with a `score` key — explicitly as an academic key", () => {
    const bad: Loose = clone(selProfileFixture);
    bad.score = 72;
    const result = selProfileSchema.safeParse(bad);
    expect(result.success).toBe(false);
    expect(academicIssue(result)).toBe(true);
  });

  it("rejects academic keys hidden in the open bySkill count map", () => {
    const bad: Loose = clone(selProfileFixture);
    bad.learnerTaskEvidence.bySkill.score = 3;
    const result = selProfileSchema.safeParse(bad);
    expect(result.success).toBe(false);
    expect(academicIssue(result)).toBe(true);
  });

  it("rejects nested academic keys (skills[].percentile, emotionalAge, iq, diagnosis)", () => {
    for (const key of ["percentile", "emotionalAge", "iq", "diagnosis", "grade"]) {
      const bad: Loose = clone(selProfileFixture);
      bad.skills[0][key] = 1;
      expect(selProfileSchema.safeParse(bad).success, key).toBe(false);
    }
  });

  it("a description is free text, never a bare number or percentage", () => {
    for (const d of ["7", " 4.5 ", "85%", "-1"]) {
      const bad: Loose = clone(selProfileFixture);
      bad.skills[0].description = d;
      expect(selProfileSchema.safeParse(bad).success, d).toBe(false);
    }
    const ok: Loose = clone(selProfileFixture);
    ok.skills[0].description = "Uses 2 calming strategies";
    expect(selProfileSchema.safeParse(ok).success).toBe(true);
  });

  it("a conflict keeps at least two positions; one entry per skill", () => {
    const one: Loose = clone(selProfileFixture);
    one.skills[1].conflict.entries.pop();
    expect(selProfileSchema.safeParse(one).success).toBe(false);
    const dup: Loose = clone(selProfileFixture);
    dup.skills.push(clone(dup.skills[0]));
    expect(selProfileSchema.safeParse(dup).success).toBe(false);
  });

  it("rejects unknown skills, roles and settings", () => {
    const skill: Loose = clone(selProfileFixture);
    skill.skills[0].key = "self_esteem";
    expect(selProfileSchema.safeParse(skill).success).toBe(false);
    const role: Loose = clone(selProfileFixture);
    role.skills[0].sources[0].role = "psychologist";
    expect(selProfileSchema.safeParse(role).success).toBe(false);
  });
});

describe("CommunicationProfile — the measured Speech section", () => {
  it("accepts the fixture", () => {
    expect(communicationProfileSchema.safeParse(communicationProfileFixture).success).toBe(true);
  });

  it("rejects academic keys at any depth", () => {
    const top: Loose = clone(communicationProfileFixture);
    top.exactGradeEquivalent = "3";
    expect(academicIssue(communicationProfileSchema.safeParse(top))).toBe(true);
    const nested: Loose = clone(communicationProfileFixture);
    nested.dimensions[0].theta = -0.4;
    expect(academicIssue(communicationProfileSchema.safeParse(nested))).toBe(true);
    const level: Loose = clone(communicationProfileFixture);
    level.currentIndependentLevel = "4";
    expect(communicationProfileSchema.safeParse(level).success).toBe(false);
  });

  it("a dimension level is a descriptive catalog key — never a number or grade", () => {
    for (const lvl of ["5", "Grade 3", "5.5", "below_grade level"]) {
      const bad: Loose = clone(communicationProfileFixture);
      bad.dimensions[0].level = lvl;
      expect(communicationProfileSchema.safeParse(bad).success, lvl).toBe(false);
    }
  });

  it("gradeEquivalent only when the measure yields one — and only that measure's", () => {
    const ge = { value: "3.2", measureId: communicationProfileFixture.measure.id };
    const noYield: Loose = { ...clone(communicationProfileFixture), gradeEquivalent: ge };
    expect(communicationProfileSchema.safeParse(noYield).success).toBe(false);
    const yields: Loose = clone(noYield);
    yields.measure.yieldsGradeEquivalent = true;
    expect(communicationProfileSchema.safeParse(yields).success).toBe(true);
    const otherMeasure: Loose = clone(yields);
    otherMeasure.gradeEquivalent.measureId = "some-other-measure";
    expect(communicationProfileSchema.safeParse(otherMeasure).success).toBe(false);
  });

  it("honest provenance: measure kinds include observation / self_report / external_assessment", () => {
    for (const kind of ["observation", "self_report", "external_assessment", "dynamic"]) {
      const p: Loose = clone(communicationProfileFixture);
      p.measure.kind = kind;
      expect(communicationProfileSchema.safeParse(p).success, kind).toBe(true);
    }
    const bad: Loose = clone(communicationProfileFixture);
    bad.measure.kind = "iq_test";
    expect(communicationProfileSchema.safeParse(bad).success).toBe(false);
  });

  it("one entry per dimension", () => {
    const dup: Loose = clone(communicationProfileFixture);
    dup.dimensions.push(clone(dup.dimensions[0]));
    expect(communicationProfileSchema.safeParse(dup).success).toBe(false);
  });
});

describe("ReportedCommunication — the 1.0 adult-reported shape", () => {
  it("accepts the fixture and rejects academic keys", () => {
    expect(reportedCommunicationSchema.safeParse(reportedCommunicationFixture).success).toBe(true);
    const bad: Loose = clone(reportedCommunicationFixture);
    bad.bySetting[0].score = 2;
    expect(reportedCommunicationSchema.safeParse(bad).success).toBe(false);
  });
});
