import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { subjectInstructionalContextFixture } from "./four-area-fixtures.js";
import {
  INSTRUCTIONAL_CONTEXT_CONTRACT_VERSION,
  INSTRUCTIONAL_CONTEXT_ISSUE_CODES,
  computeInstructionalContextFingerprint,
  instructionalContextIssues,
  type SubjectInstructionalContext,
} from "./instructional-context.js";
import { subjectInstructionalContextSchema } from "./schema.js";

/**
 * Cross-language parity corpus (contract §2.5): the Python pydantic twin
 * consumes the same file; this suite proves the TypeScript side — Zod, the
 * zero-dependency rules and the fingerprint — agrees with every case.
 */
interface GoldenCase {
  id: string;
  description: string;
  context: SubjectInstructionalContext;
}
interface GoldenRejectCase extends GoldenCase {
  rule: string;
  jsonSchemaRejects: boolean;
}

const golden = JSON.parse(
  readFileSync(join(__dirname, "..", "schemas", "golden", "instructional-context.cases.json"), "utf8"),
) as { version: number; contextVersion: string; cases: GoldenCase[]; rejectCases: GoldenRejectCase[] };

const byId = (id: string) => golden.cases.find((c) => c.id === id)!.context;

describe("golden corpus is well-formed", () => {
  it("pins the context version and has unique ids", () => {
    expect(golden.contextVersion).toBe(INSTRUCTIONAL_CONTEXT_CONTRACT_VERSION);
    const ids = [...golden.cases, ...golden.rejectCases].map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("covers the required learner states", () => {
    const ids = golden.cases.map((c) => c.id);
    for (const required of [
      "g7-math-band5",
      "g7-ela-reading-band4",
      "g7-ela-writing-not-assessed",
      "g7-speech-not-assessed",
      "g7-sel-supports",
      "legacy-uncalibrated-math",
      "g7-science-not-applicable",
    ]) {
      expect(ids).toContain(required);
    }
  });

  it("every reject case names a known rule, and every issue code has a reject case", () => {
    const rules = new Set(golden.rejectCases.map((r) => r.rule));
    for (const rule of rules) expect([...INSTRUCTIONAL_CONTEXT_ISSUE_CODES, "structural"]).toContain(rule);
    for (const code of INSTRUCTIONAL_CONTEXT_ISSUE_CODES) {
      expect(rules.has(code), `no reject case exercises ${code}`).toBe(true);
    }
  });

  it("the TypeScript fixture is byte-equal to the g7-math-band5 case", () => {
    expect(JSON.stringify(byId("g7-math-band5"))).toBe(JSON.stringify(subjectInstructionalContextFixture));
  });
});

describe("every golden context is valid and self-fingerprinted", () => {
  for (const c of golden.cases) {
    it(`${c.id}`, () => {
      const result = subjectInstructionalContextSchema.safeParse(c.context);
      if (!result.success) throw new Error(`${c.id}: ${result.error.message}`);
      expect(instructionalContextIssues(c.context)).toEqual([]);
      expect(computeInstructionalContextFingerprint(c.context)).toBe(c.context.fingerprint);
    });
  }
});

describe("every golden reject case is rejected for exactly its rule", () => {
  for (const r of golden.rejectCases) {
    it(`${r.id} → ${r.rule}`, () => {
      const result = subjectInstructionalContextSchema.safeParse(r.context);
      expect(result.success).toBe(false);
      if (r.rule === "structural") {
        expect(result.error!.issues.some((i) => i.code !== "custom")).toBe(true);
      } else {
        const codes = [...new Set(instructionalContextIssues(r.context).map((i) => i.code))];
        expect(codes).toEqual([r.rule]);
        expect(result.error!.issues.map((i) => i.message.split(":")[0])).toContain(r.rule);
      }
    });
  }
});

describe("the fingerprint", () => {
  it("is independent of key order and excludes the fingerprint field itself", () => {
    const ctx = byId("g7-sel-supports");
    const reordered = Object.fromEntries(Object.entries(ctx).reverse()) as unknown as SubjectInstructionalContext;
    expect(computeInstructionalContextFingerprint(reordered)).toBe(ctx.fingerprint);
    expect(computeInstructionalContextFingerprint({ ...ctx, fingerprint: "sha256:tampered" })).toBe(ctx.fingerprint);
  });

  it("changes with any instructional fact", () => {
    const ctx = byId("g7-math-band5");
    const moved = { ...ctx, operational: { ...ctx.operational, readingDemandBand: "5" as const } };
    expect(computeInstructionalContextFingerprint(moved)).not.toBe(ctx.fingerprint);
  });

  it("is a marked sha256 content digest", () => {
    for (const c of golden.cases) expect(c.context.fingerprint).toMatch(/^sha256:[0-9a-f]{64}$/);
  });
});

describe("contract invariants the corpus demonstrates", () => {
  it("the class objective is never lowered by a measured band", () => {
    for (const c of golden.cases) {
      if (c.context.governedProfileRevisionId === null) continue;
      expect(c.context.classObjective.targetCurriculumGrade).toBe(c.context.classObjective.enrolledGrade);
    }
    expect(byId("g7-math-band5").operational.deliveryBand).toBe("5");
    expect(byId("g7-math-band5").classObjective.targetCurriculumGrade).toBe("7");
  });

  it("Math ≠ ELA for the same learner (subject-specific, never one aggregate)", () => {
    expect(byId("g7-math-band5").academic.instructionalBand).toBe("5");
    expect(byId("g7-ela-reading-band4").academic.instructionalBand).toBe("4");
  });

  it("writing never borrows reading's band", () => {
    const writing = byId("g7-ela-writing-not-assessed");
    expect(writing.academic.instructionalBand).toBeNull();
    expect(writing.missingEvidence).toContain("ela.writing");
    expect(writing.operational.deliveryBandSource).toBe("enrolled_grade_policy");
  });

  it("Speech, SEL, science and social studies carry no academic band", () => {
    for (const id of ["g7-speech-not-assessed", "g7-sel-supports", "g7-science-not-applicable", "g7-social-studies-not-sel"]) {
      const ctx = byId(id);
      expect(ctx.academic.state, id).toBe("not_applicable");
      expect([ctx.academic.independentBand, ctx.academic.instructionalBand, ctx.academic.claimKind], id).toEqual([
        null,
        null,
        null,
      ]);
    }
    expect(byId("g7-social-studies-not-sel").area).toBeNull();
  });

  it("no operational band is fractional", () => {
    for (const c of golden.cases) {
      for (const band of [c.context.operational.deliveryBand, c.context.operational.readingDemandBand]) {
        if (band !== null) expect(band).toMatch(/^(K|[1-9]|1[0-2])$/);
      }
    }
  });
});
