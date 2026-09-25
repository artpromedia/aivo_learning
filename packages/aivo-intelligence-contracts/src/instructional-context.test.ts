import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { resolveDiscoverySubject } from "./discovery.js";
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
interface GoldenSubjectResolution {
  requested: string;
  recognized: boolean;
  canonical: string | null;
  umbrella: boolean;
  area: string | null;
  subdomain: string | null;
}

const golden = JSON.parse(
  readFileSync(join(__dirname, "..", "schemas", "golden", "instructional-context.cases.json"), "utf8"),
) as {
  version: number;
  contextVersion: string;
  cases: GoldenCase[];
  rejectCases: GoldenRejectCase[];
  subjectResolutions: GoldenSubjectResolution[];
};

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

describe("the request pins the resolved subject (subject_request_mismatch)", () => {
  /** A golden context asked for under another spelling, re-fingerprinted so only the subject rules can fire. */
  const asked = (id: string, subjectRequested: string): SubjectInstructionalContext => {
    const ctx = { ...byId(id), subjectRequested };
    return { ...ctx, fingerprint: computeInstructionalContextFingerprint(ctx) };
  };
  const codes = (ctx: SubjectInstructionalContext) => [...new Set(instructionalContextIssues(ctx).map((i) => i.code))];

  it("the golden subjectResolutions table is exactly resolveDiscoverySubject", () => {
    expect(golden.subjectResolutions.length).toBeGreaterThan(0);
    for (const row of golden.subjectResolutions) {
      const r = resolveDiscoverySubject(row.requested);
      expect(
        {
          requested: row.requested,
          recognized: r.recognized,
          canonical: r.canonical,
          umbrella: r.umbrella,
          area: r.assignment?.area ?? null,
          subdomain: r.assignment?.subdomain ?? null,
        },
        row.requested,
      ).toEqual(row);
    }
  });

  it("every valid golden request resolves to exactly the context's subject, area and subdomain", () => {
    for (const c of golden.cases) {
      const r = resolveDiscoverySubject(c.context.subjectRequested);
      expect(r.recognized, c.id).toBe(true);
      expect([c.context.subjectCanonical, c.context.area, c.context.subdomain], c.id).toEqual([
        r.canonical,
        r.assignment?.area ?? null,
        r.assignment?.subdomain ?? null,
      ]);
    }
  });

  it("rejects a social-studies request carried as SEL, in every spelling", () => {
    for (const spelling of ["social_studies", "social-studies", "Social Studies", "History & Social Studies"]) {
      const ctx = asked("g7-sel-supports", spelling);
      expect(codes(ctx), spelling).toEqual(["subject_request_mismatch"]);
      expect(subjectInstructionalContextSchema.safeParse(ctx).success, spelling).toBe(false);
    }
  });

  it("rejects science carried as Math, an umbrella narrowed to reading and writing widened to the umbrella", () => {
    for (const [id, spelling] of [
      ["g7-math-band5", "science"],
      ["g7-ela-reading-band4", "English Language Arts"],
      ["g7-ela-umbrella-evidenced-minimum", "writing"],
      ["g7-ela-reading-band4", "writing"],
      ["g7-speech-not-assessed", "sel"],
    ] as const) {
      const ctx = asked(id, spelling);
      expect(codes(ctx), `${id} as ${spelling}`).toEqual(["subject_request_mismatch"]);
      const result = subjectInstructionalContextSchema.safeParse(ctx);
      expect(result.success, `${id} as ${spelling}`).toBe(false);
      expect(result.error!.issues.map((i) => i.message.split(":")[0])).toContain("subject_request_mismatch");
    }
  });

  it("accepts every spelling that resolves the same way", () => {
    for (const [id, spelling] of [
      ["g7-math-band5", "Mathematics"],
      ["g7-ela-umbrella-evidenced-minimum", "ELA"],
      ["g7-ela-umbrella-evidenced-minimum", "Reading & Writing"],
      ["g7-sel-supports", "Social-Emotional Learning"],
      ["g7-speech-not-assessed", "speech"],
      ["g7-social-studies-not-sel", "History & Social Studies"],
    ] as const) {
      expect(subjectInstructionalContextSchema.safeParse(asked(id, spelling)).success, `${id} as ${spelling}`).toBe(true);
    }
  });

  it("free text the resolver does not recognize is the resolver's call (unconstrained)", () => {
    expect(resolveDiscoverySubject("Pre-Algebra").recognized).toBe(false);
    expect(codes(asked("g7-math-band5", "Pre-Algebra"))).toEqual([]);
    expect(codes(asked("g7-science-not-applicable", "Earth & Space"))).toEqual([]);
  });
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
    expect(writing.operational.deliveryBandSource).toBe("aggregate_policy");
    expect(writing.operational.deliveryBand).not.toBe(byId("g7-ela-reading-band4").academic.instructionalBand);
  });

  it("delivery keeps today's lesson-path fallback: own band, else the labelled aggregate, enrolled grade only without any placement", () => {
    const aggregate = byId("g7-ela-writing-not-assessed").operational.deliveryBand;
    for (const c of golden.cases) {
      const { operational, governedProfileRevisionId, academic } = c.context;
      if (operational.deliveryBandSource === "subject_placement" || operational.deliveryBandSource === "ela_evidenced_minimum") {
        expect(academic.state, c.id).not.toBe("not_assessed");
        continue;
      }
      if (governedProfileRevisionId === null) {
        // No placement of any kind: the class objective is the only anchor.
        expect(operational.deliveryBandSource, c.id).toBe("enrolled_grade_policy");
      } else {
        // A governed learner whose subject has no band of its own (writing, Speech, SEL,
        // science, social studies) is delivered the aggregate band, labelled. For this
        // learner that is 5, below the enrolled 7: delivery is not raised to the class objective.
        expect(operational.deliveryBandSource, c.id).toBe("aggregate_policy");
        expect(operational.deliveryBand, c.id).toBe(aggregate);
        expect(operational.deliveryBand, c.id).not.toBe(c.context.classObjective.enrolledGrade);
      }
    }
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
