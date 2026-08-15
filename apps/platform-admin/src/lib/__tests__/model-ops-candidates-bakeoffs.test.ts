/**
 * Foundation Candidates + Bake-Offs slice (EduCore Production handoff,
 * screens 02/03): the detail adapters, the DISQUALIFIED-no-score invariant
 * on the detail shape, and the pure guarded-confirm arming logic (reason
 * floor 8 · typed phrase · distinct second approver).
 */
import { describe, expect, it } from "vitest";
import {
  MODEL_OPS_REASON_MIN_CHARS,
  adaptBakeoffDetail,
  adaptCandidateDetail,
  adaptCandidateRows,
  bakeoffDisqualifiedIds,
  confirmArmed,
  confirmBlockers,
  revokeTypedPhrase,
} from "@/lib/platform-api/model-ops-shared";

describe("candidate row extras", () => {
  it("compat verdict and owner survive; absent = null, never a pass", () => {
    const rows = adaptCandidateRows({
      candidates: [
        {
          candidateId: "cand-qwen-72b",
          approvalState: "approved_base",
          compatibility: { verdict: "pass" },
          owner: "ML Platform",
        },
        { candidateId: "cand-llama-70b", approvalState: "candidate" },
      ],
    });
    expect(rows[0].compatVerdict).toBe("pass");
    expect(rows[0].owner).toBe("ML Platform");
    expect(rows[1].compatVerdict).toBeNull();
    expect(rows[1].owner).toBeNull();
  });
});

describe("candidate detail adapter", () => {
  it("throws on unrecognized documents (unknown ≠ empty)", () => {
    for (const garbage of [null, {}, { candidate: null }, { candidate: "x" }]) {
      expect(() => adaptCandidateDetail(garbage)).toThrow();
    }
  });

  it("adapts terms obligations verbatim, reviews, decisions and events", () => {
    const detail = adaptCandidateDetail({
      candidate: {
        candidateId: "cand-mlarge-2",
        approvalState: "commercially_blocked",
        displayName: "Mistral-Large-2 (2407)",
        terms: { commercialUse: "prohibited", derivativeModels: "prohibited" },
        snapshot: { weightsDigest: "sha256:12ef09", tokenizerDigest: "sha256:98d4e1" },
      },
      terms: {
        licenseIdentifier: "Mistral Research License",
        attributionRequirements: ["You must retain the above notice."],
        namingRequirements: [],
        reviewedBy: "L. Marsh",
      },
      securityReview: null,
      compatibility: null,
      approvals: [
        {
          approvalId: "apr-1",
          decision: "commercially_blocked",
          decidedBy: "L. Marsh",
          decidedAt: "2026-07-07",
          reason: "research license prohibits commercial deployment",
        },
      ],
      events: [{ at: "2026-07-07T10:00:00Z", action: "candidate.blocked", actor: "l.marsh" }],
    });
    // Terms block absent fields fail closed as unverified.
    expect(detail.terms.commercialUse).toBe("prohibited");
    expect(detail.terms.redistribution).toBe("unverified");
    expect(detail.termsDetail?.attributionRequirements).toEqual([
      "You must retain the above notice.",
    ]);
    expect(detail.termsDetail?.namingRequirements).toEqual([]);
    // No review document = null — never an implied pass.
    expect(detail.securityReview).toBeNull();
    expect(detail.compatibility).toBeNull();
    expect(detail.approvals[0].decision).toBe("commercially_blocked");
    expect(detail.approvals[0].secondApprover).toBeNull();
    expect(detail.events[0].action).toBe("candidate.blocked");
    expect(detail.tokenizerDigest).toBe("sha256:98d4e1");
  });

  it("keeps full security/compat documents when served", () => {
    const detail = adaptCandidateDetail({
      candidate: { candidateId: "c1", approvalState: "security_review" },
      securityReview: {
        verdict: "needs_isolation",
        trustRemoteCodeRequired: true,
        findings: ["remote code fetch at load"],
        reportDigest: "sha256:aa",
      },
      compatibility: { verdict: "pass", tokenizerLoads: true, quantizationCompatible: ["awq_int4"] },
    });
    expect(detail.securityReview?.verdict).toBe("needs_isolation");
    expect(detail.securityReview?.trustRemoteCodeRequired).toBe(true);
    expect(detail.compatibility?.tokenizerLoads).toBe(true);
    // Unreported booleans stay null — the wire did not answer.
    expect(detail.compatibility?.chatTemplatePresent).toBeNull();
  });
});

describe("bake-off detail adapter — DISQUALIFIED carries no score anywhere", () => {
  const wire = {
    bakeoff: {
      bakeoffId: "BKO-2026-02",
      status: "completed",
      stage: "screening",
      suiteVersion: "eval-suite 4.2.0",
      corpusDigest: `sha256:${"6b2fe0".padEnd(64, "1a")}`,
      runtimeImageDigest: `sha256:${"77aa00".padEnd(64, "9c")}`,
      quantMode: "bf16 eval",
      recipeId: "candidate_qlora_screen",
      candidateIds: ["cand-qwen", "cand-mlarge"],
      candidates: [
        { candidateId: "cand-qwen", displayName: "Qwen2.5-72B" },
        { candidateId: "cand-mlarge", displayName: "Mistral-Large-2" },
      ],
      hardGateResults: [
        { candidateId: "cand-qwen", gate: "commercial_use", result: "pass" },
        { candidateId: "cand-mlarge", gate: "commercial_use", result: "fail" },
      ],
      disqualified: [
        { candidateId: "cand-mlarge", gate: "commercial_use", reason: "research license" },
      ],
      dimensions: [
        {
          name: "pedagogy",
          perCandidate: [
            { candidateId: "cand-qwen", score: 87, ciLow: 85, ciHigh: 89, sampleCount: 1840 },
            // Leaked score for the disqualified candidate — must be dropped.
            { candidateId: "cand-mlarge", score: 97.3, sampleCount: 1840 },
          ],
        },
      ],
      perTutorFloors: [
        {
          tutorKey: "echo",
          perCandidate: [
            { candidateId: "cand-qwen", score: 80 },
            { candidateId: "cand-mlarge", score: 97.3 },
          ],
        },
      ],
      decision: {
        decisionId: "MS-2026-04",
        recommendedCandidateId: "cand-qwen",
        selectedCandidateId: "cand-qwen",
        selectedBy: "D. Okafor",
        secondApprover: "R. Chen",
        decidedAt: "2026-07-30",
        rationaleRef: "MS-2026-04-R",
      },
    },
  };

  it("drops every leaked score for a disqualified candidate", () => {
    const row = adaptBakeoffDetail(wire);
    expect(row.dimensions[0].perCandidate.map((p) => p.candidateId)).toEqual(["cand-qwen"]);
    expect(row.perTutorFloors[0].perCandidate.map((p) => p.candidateId)).toEqual(["cand-qwen"]);
    expect(JSON.stringify(row)).not.toContain("97.3");
    expect(bakeoffDisqualifiedIds(row).has("cand-mlarge")).toBe(true);
    expect(bakeoffDisqualifiedIds(row).has("cand-qwen")).toBe(false);
  });

  it("adapts pins, names and the human decision verbatim", () => {
    const row = adaptBakeoffDetail(wire);
    expect(row.quantMode).toBe("bf16 eval");
    expect(row.runtimeImageDigest).toContain("sha256:");
    expect(row.candidateNames["cand-mlarge"]).toBe("Mistral-Large-2");
    expect(row.decision?.decisionId).toBe("MS-2026-04");
    expect(row.decision?.secondApprover).toBe("R. Chen");
  });

  it("accepts a bare row envelope and throws on garbage", () => {
    expect(adaptBakeoffDetail({ bakeoffId: "B1", status: "draft" }).bakeoffId).toBe("B1");
    for (const garbage of [null, {}, { bakeoff: { stage: "screening" } }]) {
      expect(() => adaptBakeoffDetail(garbage)).toThrow();
    }
  });

  it("absent decision/floors stay honestly absent", () => {
    const row = adaptBakeoffDetail({ bakeoffId: "B2", status: "running" });
    expect(row.decision).toBeNull();
    expect(row.perTutorFloors).toEqual([]);
    expect(row.quantMode).toBeNull();
  });
});

describe("guarded-confirm arming (spec 04)", () => {
  it("reason floor is 8 characters after trim", () => {
    expect(MODEL_OPS_REASON_MIN_CHARS).toBe(8);
    expect(confirmBlockers({ reason: "short  " })).toContain("reason_below_floor");
    expect(confirmBlockers({ reason: "  1234567  " })).toContain("reason_below_floor");
    expect(confirmArmed({ reason: "a genuine reason" })).toBe(true);
  });

  it("typed phrase must match exactly — REVOKE <ID>", () => {
    const phrase = revokeTypedPhrase("cand-mlarge-2");
    expect(phrase).toBe("REVOKE cand-mlarge-2");
    expect(
      confirmBlockers({ reason: "a genuine reason", typedPhrase: phrase, typedInput: "REVOKE" }),
    ).toContain("typed_phrase_mismatch");
    expect(
      confirmArmed({ reason: "a genuine reason", typedPhrase: phrase, typedInput: phrase }),
    ).toBe(true);
  });

  it("approve demands a DISTINCT second approver — self-approval never arms", () => {
    const base = { reason: "a genuine reason", requireSecondApprover: true };
    expect(confirmBlockers({ ...base })).toContain("second_approver_missing");
    expect(
      confirmBlockers({
        ...base,
        secondApprover: "amara@aivo.dev",
        operatorName: "Amara Fields",
        operatorEmail: "amara@aivo.dev",
      }),
    ).toContain("second_approver_not_distinct");
    expect(
      confirmArmed({
        ...base,
        secondApprover: "r.chen@aivo.dev",
        operatorName: "Amara Fields",
        operatorEmail: "amara@aivo.dev",
      }),
    ).toBe(true);
  });

  it("every requirement gates independently", () => {
    const blockers = confirmBlockers({
      reason: "x",
      typedPhrase: "REVOKE c1",
      typedInput: "",
      requireSecondApprover: true,
    });
    expect(blockers).toEqual([
      "reason_below_floor",
      "typed_phrase_mismatch",
      "second_approver_missing",
    ]);
  });
});
