import { describe, expect, it } from "vitest";
import {
  badgeWithinEvidence,
  CLAIM_STATUSES,
  EVIDENCE_AFFIRMATION_ORDER,
  isExpired,
  mayRender,
  RENDERABLE_CLAIM_STATUSES,
  SOC2_STAGES,
  soc2Wording,
  validateRecord,
  type PublicClaimRecord,
} from "./index.js";

const NOW = new Date("2026-08-15T12:00:00Z");

function record(overrides: Partial<PublicClaimRecord> = {}): PublicClaimRecord {
  return {
    claimId: "test-claim",
    category: "security_assurance",
    audience: ["public"],
    surfaces: ["marketing_web"],
    status: "verified",
    publicText: "Example approved text.",
    prohibitedAlternatives: [],
    owner: "trust-and-compliance",
    approvers: ["design-handoff-2026-08-15"],
    evidenceRefs: ["repo:example"],
    evidenceType: "code_control",
    affirmation: "internally_tested",
    independentValidator: null,
    effectiveAt: "2026-08-15",
    verifiedAt: "2026-08-15",
    expiresAt: null,
    nextReviewAt: "2027-02-15",
    locales: ["en"],
    localizedText: { en: ["Example approved text."] },
    disclosure: null,
    reportAvailability: "none",
    sourceSha: "3feaa4928fec75d38be25d75d99e91175a7c93a8",
    ...overrides,
  };
}

describe("status vocabulary", () => {
  it("has the six closed statuses and only two renderable ones", () => {
    expect(CLAIM_STATUSES).toHaveLength(6);
    expect(RENDERABLE_CLAIM_STATUSES).toEqual(["verified", "independently_verified"]);
  });

  it("draft and evidence_pending never render", () => {
    expect(mayRender(record({ status: "draft" }), NOW)).toBe(false);
    expect(mayRender(record({ status: "evidence_pending" }), NOW)).toBe(false);
    expect(mayRender(record({ status: "withdrawn" }), NOW)).toBe(false);
    expect(mayRender(record({ status: "expired" }), NOW)).toBe(false);
  });

  it("an expired verified record does not render", () => {
    const r = record({ expiresAt: "2026-08-01T00:00:00Z" });
    expect(isExpired(r, NOW)).toBe(true);
    expect(mayRender(r, NOW)).toBe(false);
  });
});

describe("SOC 2 wording generator", () => {
  it("covers every stage", () => {
    for (const stage of SOC2_STAGES) {
      const w = soc2Wording(stage);
      expect(w.badge.length).toBeGreaterThan(0);
      expect(w.statement.length).toBeGreaterThan(0);
    }
  });

  it("never lets an in-progress stage claim completion", () => {
    const w = soc2Wording("type2_in_progress");
    expect(w.statement).toContain("in progress");
    expect(w.statement).toContain("No completed SOC 2 report exists today");
    expect(w.prohibited).toContain("SOC 2 certified");
    expect(w.prohibited).toContain("SOC 2 Type II report available");
  });

  it("not_started cannot even claim in progress", () => {
    expect(soc2Wording("not_started").prohibited).toContain("SOC 2 in progress");
  });
});

describe("badge affirmation ceiling", () => {
  it("a badge is never more affirmative than the evidence state", () => {
    const r = record({ affirmation: "in_progress" });
    expect(badgeWithinEvidence(r, "in_progress")).toBe(true);
    expect(badgeWithinEvidence(r, "planned")).toBe(true);
    expect(badgeWithinEvidence(r, "internally_tested")).toBe(false);
    expect(badgeWithinEvidence(r, "independently_verified")).toBe(false);
  });

  it("orders affirmations least to most affirmative", () => {
    expect(EVIDENCE_AFFIRMATION_ORDER[0]).toBe("self_assessed");
    expect(EVIDENCE_AFFIRMATION_ORDER[EVIDENCE_AFFIRMATION_ORDER.length - 1]).toBe("independently_verified");
  });
});

describe("record validation", () => {
  it("accepts a well-formed verified record", () => {
    expect(validateRecord(record())).toEqual([]);
  });

  it("independently_verified requires a validator and an external report", () => {
    const problems = validateRecord(
      record({ status: "independently_verified", independentValidator: null, evidenceType: "code_control" }),
    );
    expect(problems).toContain("independently_verified requires independentValidator");
    expect(problems).toContain("independently_verified requires external_report evidence");
  });

  it("verified requires evidence and a verification date", () => {
    const problems = validateRecord(record({ verifiedAt: null, evidenceRefs: [] }));
    expect(problems).toContain("verified requires verifiedAt");
    expect(problems).toContain("verified requires evidenceRefs");
  });

  it("a renderable claim must carry approved text for each locale", () => {
    const problems = validateRecord(record({ locales: ["en", "es"], localizedText: { en: ["x"] } }));
    expect(problems).toContain("renderable claim missing localizedText for es");
  });

  it("accepts a record with no figures and one whose figures are complete", () => {
    expect(validateRecord(record())).toEqual([]);
    const figures = { source: "the mean of the recorded outcomes", note: "one row per measure", series: { observed: [[1, 2], [3, 4]] } };
    expect(validateRecord(record({ figures, disclosure: "Aivo's own measures." }))).toEqual([]);
    expect(validateRecord(record({ figures, disclosure: null }))).toContain("figures requires a disclosure");
  });

  it("rejects figures without a source, a note or numbers", () => {
    const figures = { source: " ", note: "", series: { observed: [[1, Number.NaN]], empty: [] } };
    const problems = validateRecord(record({ figures }));
    expect(problems).toContain("figures requires a source");
    expect(problems).toContain("figures requires a note");
    expect(problems).toContain("figures series observed must be rows of finite numbers");
    expect(problems).toContain("figures series empty must be rows of finite numbers");
    expect(validateRecord(record({ figures: { source: "s", note: "n", series: {} } }))).toContain("figures requires at least one series");
  });

  it("the independently_verified badge requires independently_verified status", () => {
    const problems = validateRecord(record({ affirmation: "independently_verified" }));
    expect(problems).toContain("affirmation independently_verified requires status independently_verified");
  });
});
