import { describe, expect, it } from "vitest";
import { validateCanonicalDraft } from "./gates.js";
import { draftWith, objective, VERIFIED_CCSS } from "../__tests__/helpers.js";
import type { ParsedAuthorityDocument } from "../types.js";

const NOW = "2026-08-11T00:00:00Z";

function parsedStub(): ParsedAuthorityDocument {
  return {
    schemaVersion: 1,
    sourceId: "us-ccss-csp",
    parserVersion: "ccss-csp-parser/1",
    frameworkCode: "US-CCSS",
    jurisdiction: "US",
    locale: "en",
    retrievedAt: NOW,
    statements: [],
  };
}

function ctx(previous = null as ReturnType<typeof draftWith> | null) {
  return { descriptor: VERIFIED_CCSS(), parsed: parsedStub(), previousDraft: previous, nowIso: NOW };
}

const codes = (issues: Array<{ code: string }>) => issues.map((i) => i.code);

describe("normalization gates — every gate fails closed", () => {
  it("passes a well-formed draft", () => {
    expect(validateCanonicalDraft(draftWith([objective("A.1")]), ctx())).toEqual([]);
  });

  it("framework / jurisdiction / locale identity", () => {
    const d = draftWith([objective("A.1")]);
    d.frameworkCode = "UK-NC";
    d.jurisdiction = "GB";
    d.locale = "fr";
    const issues = codes(validateCanonicalDraft(d, ctx()));
    expect(issues).toContain("framework_identity_mismatch");
    expect(issues).toContain("jurisdiction_mismatch");
    expect(issues).toContain("unsupported_locale");
  });

  it("parser/normalizer version drift", () => {
    const d = draftWith([objective("A.1")]);
    d.parserVersion = "ccss-csp-parser/2";
    d.normalizerVersion = "curriculum-sync-normalizer/9";
    const issues = codes(validateCanonicalDraft(d, ctx()));
    expect(issues).toContain("parser_version_drift");
    expect(issues).toContain("normalizer_version_drift");
  });

  it("unlicensed content is unrepresentable as a passing draft", () => {
    const d = draftWith([objective("A.1")]);
    d.license = { ...d.license, licenseIdentifier: "rights-not-established", instructionalUseAllowed: false };
    const issues = codes(validateCanonicalDraft(d, ctx()));
    expect(issues.some((c) => c.startsWith("unlicensed_content:"))).toBe(true);
  });

  it("duplicate upstream ids and objective keys", () => {
    const d = draftWith([objective("A.1"), objective("A.1")]);
    const issues = codes(validateCanonicalDraft(d, ctx()));
    expect(issues).toContain("duplicate_upstream_id");
    expect(issues).toContain("duplicate_objective_key");
  });

  it("missing upstream id and empty statement", () => {
    const d = draftWith([
      objective("A.1", { upstreamId: " ", officialText: "  " }),
    ]);
    const issues = codes(validateCanonicalDraft(d, ctx()));
    expect(issues).toContain("missing_upstream_id");
    expect(issues).toContain("empty_statement");
  });

  it("unknown prerequisite references", () => {
    const d = draftWith([objective("A.1", { prerequisiteKeys: ["ghost-key"] })]);
    expect(codes(validateCanonicalDraft(d, ctx()))).toContain("unknown_prerequisite");
  });

  it("prerequisite cycles", () => {
    const d = draftWith([
      objective("A.1", { prerequisiteKeys: ["a-2"] }),
      objective("A.2", { prerequisiteKeys: ["a-1"] }),
    ]);
    expect(codes(validateCanonicalDraft(d, ctx()))).toContain("prerequisite_cycle");
  });

  it("unresolvable grade bands and normalized-band mismatches", () => {
    const bad = draftWith([objective("A.1", { nativeGradeBands: ["Standard 9"] })]);
    expect(codes(validateCanonicalDraft(bad, ctx()))).toContain("grade_band_unresolvable");

    const lying = draftWith([objective("A.1", { normalizedGradeBands: ["7"] })]);
    expect(codes(validateCanonicalDraft(lying, ctx()))).toContain("normalized_bands_mismatch");
  });

  it("unknown grade scheme fails as scheme-not-mapped", () => {
    const d = draftWith([objective("A.1")]);
    const c = ctx();
    c.descriptor.nativeGradeScheme = "SG-PRIMARY"; // declared, unauthored
    expect(codes(validateCanonicalDraft(d, c))).toContain("grade_scheme_not_mapped");
  });

  it("subject out of descriptor scope", () => {
    const d = draftWith([objective("A.1")]);
    d.subjects[0]!.subject = "music";
    expect(codes(validateCanonicalDraft(d, ctx()))).toContain("subject_out_of_scope");
  });

  it("invalid effective windows", () => {
    const d = draftWith([objective("A.1")]);
    d.subjects[0]!.effectiveFrom = "2027-01-01";
    d.subjects[0]!.effectiveTo = "2026-01-01";
    expect(codes(validateCanonicalDraft(d, ctx()))).toContain("invalid_effective_window");
  });

  it("a subject that disappears from the source fails closed (no silent removal)", () => {
    const previous = draftWith([objective("A.1")]);
    const candidate = draftWith([objective("A.1")]);
    candidate.subjects[0]!.subject = "science";
    candidate.subjects[0]!.title = "Test science";
    const c = ctx(previous);
    c.descriptor.subjectScope = ["math", "science"];
    expect(codes(validateCanonicalDraft(candidate, c))).toContain("subject_disappeared");
  });

  it("unexpected content shrink and growth tripwires", () => {
    const previous = draftWith(
      Array.from({ length: 10 }, (_, i) => objective(`A.${i + 1}`)),
    );
    const shrunk = draftWith([objective("A.1")]);
    expect(codes(validateCanonicalDraft(shrunk, ctx(previous)))).toContain(
      "content_shrink_exceeded",
    );
    const grown = draftWith(Array.from({ length: 50 }, (_, i) => objective(`B.${i + 1}`)));
    expect(codes(validateCanonicalDraft(grown, ctx(previous)))).toContain(
      "content_growth_exceeded",
    );
  });

  it("schema drift", () => {
    const d = draftWith([objective("A.1")]);
    (d as { draftVersion: number }).draftVersion = 2;
    expect(codes(validateCanonicalDraft(d, ctx()))).toContain("schema_drift");
  });

  it("an empty draft cannot pass", () => {
    const d = draftWith([objective("A.1")]);
    d.subjects = [];
    expect(codes(validateCanonicalDraft(d, ctx()))).toContain("empty_draft");
  });
});
