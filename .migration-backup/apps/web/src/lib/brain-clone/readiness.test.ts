import { describe, it, expect } from "vitest";
import { evaluateReadiness, builtFromSummary, type ReadinessInput } from "./readiness";

const base: ReadinessInput = {
  learnerId: "lrn_1",
  parentAssessmentSubmitted: true,
  learnerBaselineComplete: true,
  consentPresent: true,
};

describe("brain-clone readiness policy (prompt §3)", () => {
  it("parent assessment + learner baseline + consent makes the build eligible", () => {
    const r = evaluateReadiness(base);
    expect(r.eligible).toBe(true);
    expect(r.requiredComplete).toBe(true);
    expect(r.status).toBe("ready_to_build");
    expect(r.blockers).toEqual([]);
  });

  it("missing baseline blocks the build with a plain-language reason", () => {
    const r = evaluateReadiness({ ...base, learnerBaselineComplete: false });
    expect(r.eligible).toBe(false);
    expect(r.status).toBe("awaiting_required_inputs");
    expect(r.blockers.join(" ")).toMatch(/baseline/i);
  });

  it("a finalized baseline awaiting review blocks the build but is NOT 'not taken'", () => {
    const r = evaluateReadiness({
      ...base,
      learnerBaselineComplete: false,
      learnerBaselineAwaitingReview: true,
    });
    // The build stays blocked — only an APPROVED revision may feed it…
    expect(r.eligible).toBe(false);
    expect(r.requiredComplete).toBe(false);
    // …but the source row says done-awaiting-review, and the blocker copy
    // says "waiting for review", never "has not been completed": the parent
    // must not be sent back into the runner for a duplicate session.
    const baseline = r.sources.find((s) => s.type === "learner_baseline");
    expect(baseline?.status).toBe("awaiting_review");
    expect(r.blockers.join(" ")).toMatch(/waiting for review/i);
    expect(r.blockers.join(" ")).not.toMatch(/not been completed/i);
  });

  it("missing consent blocks the build", () => {
    const r = evaluateReadiness({ ...base, consentPresent: false });
    expect(r.eligible).toBe(false);
    expect(r.blockers.join(" ")).toMatch(/consent/i);
  });

  it("accepts an observational/assisted baseline as a complete baseline", () => {
    const r = evaluateReadiness({ ...base, baselineMode: "observational" });
    expect(r.eligible).toBe(true);
    expect(r.sources.find((s) => s.type === "learner_baseline")?.label).toMatch(/observational/i);
  });

  it("pending optional contributors do NOT block the build by default", () => {
    const r = evaluateReadiness({
      ...base,
      contributors: [
        { type: "teacher_report", status: "complete" },
        { type: "therapist_report", status: "pending" },
      ],
    });
    expect(r.eligible).toBe(true);
    expect(r.optionalPending.map((s) => s.type)).toContain("therapist_report");
  });

  it("a district/learner policy can require a specific contribution", () => {
    const r = evaluateReadiness({
      ...base,
      requiredContributions: ["therapist_report"],
      contributors: [{ type: "therapist_report", status: "pending" }],
    });
    expect(r.eligible).toBe(false);
    expect(r.blockers.join(" ")).toMatch(/therapist/i);
  });

  it("excludes unauthorized/expired/invalid evidence and does not count it (prompt §3)", () => {
    const r = evaluateReadiness({
      ...base,
      contributors: [{ type: "teacher_report", status: "complete", excludedReason: "unauthorized" }],
    });
    const teacher = r.sources.find((s) => s.type === "teacher_report");
    expect(teacher?.status).toBe("excluded");
    expect(teacher?.excludedReason).toBe("unauthorized");
    const summary = builtFromSummary(r);
    expect(summary.complete).not.toContain("Teacher input");
    expect(summary.excluded.length).toBe(1);
  });

  it("an existing job's durable status wins over the pre-build status", () => {
    const r = evaluateReadiness({ ...base, jobStatus: "generating_profile" });
    expect(r.status).toBe("generating_profile");
  });

  it("builtFromSummary counts only complete sources", () => {
    const r = evaluateReadiness({
      ...base,
      contributors: [
        { type: "teacher_report", status: "complete" },
        { type: "iep_document", status: "pending" },
      ],
    });
    const summary = builtFromSummary(r);
    // parent + baseline + teacher = 3 complete; IEP pending excluded from count
    expect(summary.count).toBe(3);
    expect(summary.pending).toContain("IEP support information");
  });
});
